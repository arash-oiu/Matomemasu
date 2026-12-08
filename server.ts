import crypto from 'crypto';
import express from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production';

// Strict 4-letter IDX ticker pattern (prevents SSRF / path injection)
const IDX_TICKER_REGEX = /^[A-Z]{4}$/;
const MAX_TICKERS_PER_REQUEST = 80;

// Private Google Access Control (Owner + Invited Google Accounts)
const OWNER_EMAIL = 'aquaades629@gmail.com';
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_INVITED_EMAILS = 50;
const INVITES_FILE_PATH = path.resolve(__dirname, '.matomemasu-invites.json');

const FIREBASE_PROJECT_ID: string = (() => {
  try {
    const cfgPath = path.resolve(__dirname, 'firebase-applet-config.json');
    if (!fs.existsSync(cfgPath)) return '';
    const parsed = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as { projectId?: string };
    return typeof parsed.projectId === 'string' ? parsed.projectId.trim() : '';
  } catch {
    return '';
  }
})();

function normalizeEmail(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const cleaned = raw.trim().toLowerCase();
  if (cleaned.length === 0 || cleaned.length > 254 || !EMAIL_REGEX.test(cleaned)) {
    return null;
  }
  return cleaned;
}

function loadEnvAllowedEmails(): string[] {
  const raw = process.env.ALLOWED_GOOGLE_EMAILS || '';
  return raw
    .split(',')
    .map((s) => normalizeEmail(s))
    .filter((e): e is string => Boolean(e) && e !== OWNER_EMAIL);
}

function loadStoredInvitedEmails(): Set<string> {
  const result = new Set<string>(loadEnvAllowedEmails());
  try {
    if (fs.existsSync(INVITES_FILE_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(INVITES_FILE_PATH, 'utf8')) as unknown;
      if (Array.isArray(parsed)) {
        for (const item of parsed) {
          const email = normalizeEmail(item);
          if (email && email !== OWNER_EMAIL) result.add(email);
        }
      }
    }
  } catch {
    // fallback to env + in-memory set
  }
  return result;
}

const invitedEmailSet = loadStoredInvitedEmails();

function persistInvitedEmails(): void {
  try {
    const list = Array.from(invitedEmailSet).sort();
    fs.writeFileSync(INVITES_FILE_PATH, JSON.stringify(list, null, 2), 'utf8');
  } catch {
    // ignore read-only filesystem errors; in-memory set still active
  }
}

function getInvitedEmailsList(): string[] {
  return Array.from(invitedEmailSet).sort();
}

function isEmailAuthorized(email: string): boolean {
  const normalized = email.trim().toLowerCase();
  return normalized === OWNER_EMAIL || invitedEmailSet.has(normalized);
}

// Cryptographic Firebase ID Token verification using Google's official RS256 X.509 certificates
let cachedGoogleCerts: { certs: Record<string, string>; expiresAt: number } | null = null;

async function getGoogleSecureTokenCerts(forceRefresh = false): Promise<Record<string, string>> {
  if (!forceRefresh && cachedGoogleCerts && Date.now() < cachedGoogleCerts.expiresAt) {
    return cachedGoogleCerts.certs;
  }
  const response = await fetch(
    'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com',
    { signal: AbortSignal.timeout(6000) }
  );
  if (!response.ok) {
    throw new Error('Failed to fetch Google public certificates');
  }
  const certs = (await response.json()) as Record<string, string>;
  const cacheControl = response.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const maxAgeSec = maxAgeMatch ? Math.max(60, Math.min(86400, Number(maxAgeMatch[1]))) : 3600;
  cachedGoogleCerts = { certs, expiresAt: Date.now() + maxAgeSec * 1000 };
  return certs;
}

interface VerifiedGoogleUser {
  uid: string;
  email: string;
  name?: string;
}

async function verifyFirebaseIdToken(idToken: string): Promise<VerifiedGoogleUser | null> {
  if (!FIREBASE_PROJECT_ID || !idToken || idToken.length > 8192) return null;
  const parts = idToken.split('.');
  if (parts.length !== 3) return null;

  try {
    const [headerB64, payloadB64, sigB64] = parts;
    const header = JSON.parse(Buffer.from(headerB64, 'base64url').toString('utf8')) as {
      alg?: string;
      kid?: string;
    };
    if (header.alg !== 'RS256' || typeof header.kid !== 'string' || !header.kid) {
      return null;
    }

    let certs = await getGoogleSecureTokenCerts(false);
    let certPem = certs[header.kid];
    if (!certPem) {
      certs = await getGoogleSecureTokenCerts(true);
      certPem = certs[header.kid];
    }
    if (!certPem) return null;

    const verifier = crypto.createVerify('RSA-SHA256');
    verifier.update(`${headerB64}.${payloadB64}`);
    verifier.end();
    const signatureValid = verifier.verify(certPem, Buffer.from(sigB64, 'base64url'));
    if (!signatureValid) return null;

    const payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as {
      aud?: string;
      iss?: string;
      sub?: string;
      exp?: number;
      iat?: number;
      email?: string;
      email_verified?: boolean;
      name?: string;
    };

    const nowSec = Math.floor(Date.now() / 1000);
    if (
      payload.aud !== FIREBASE_PROJECT_ID ||
      payload.iss !== `https://securetoken.google.com/${FIREBASE_PROJECT_ID}` ||
      typeof payload.sub !== 'string' ||
      payload.sub.length === 0 ||
      typeof payload.exp !== 'number' ||
      payload.exp <= nowSec ||
      typeof payload.iat !== 'number' ||
      payload.iat > nowSec + 300 ||
      payload.email_verified !== true
    ) {
      return null;
    }

    const email = normalizeEmail(payload.email);
    if (!email) return null;

    return {
      uid: payload.sub,
      email,
      name: typeof payload.name === 'string' ? payload.name : undefined,
    };
  } catch {
    return null;
  }
}

function extractBearerToken(req: express.Request): string | null {
  const authHeader = req.headers.authorization;
  if (typeof authHeader !== 'string' || !authHeader.startsWith('Bearer ')) {
    return null;
  }
  return authHeader.slice(7).trim() || null;
}

interface CachedQuote {
  ticker: string;
  price: number;
  prevClose: number;
  change: number;
  changePct: number;
  dayHigh: number;
  dayLow: number;
  volume: number;
  marketTime: string;
  fetchedAt: string;
  wibDate: string;
  source: 'live' | 'cache';
}

const quoteCache = new Map<string, CachedQuote>();
let lastAutoSyncWibDate = '';
let lastAutoSyncAt = '';

interface CachedLogo {
  buffer: Buffer | null;
  contentType: string;
  fetchedAt: number;
}

const logoCache = new Map<string, CachedLogo>();
const LOGO_CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const LOGO_MAX_BYTES = 512 * 1024;

interface SyncedIdxEmiten {
  ticker: string;
  name: string;
  price: number;
  prevClose: number;
  changePct: number;
  marketCap?: number;
  board: 'Utama' | 'Pengembangan';
  fetchedAt: string;
  source: 'live' | 'cache';
}

let cachedFullIdxSync: {
  items: SyncedIdxEmiten[];
  fetchedAt: number;
  wibDate: string;
  wibTime: string;
} | null = null;

const FULL_IDX_SYNC_TTL_MS = 15 * 60 * 1000;

// Load full known IDX ticker universe from bundled JSON so non-screener IDX stocks also sync live prices
const KNOWN_IDX_TICKERS: string[] = (() => {
  try {
    const jsonPath = path.resolve(__dirname, 'src', 'data', 'idxEmitensFull.json');
    if (!fs.existsSync(jsonPath)) return [];
    const parsed = JSON.parse(fs.readFileSync(jsonPath, 'utf8')) as Array<{ ticker?: string }>;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((item) => String(item?.ticker || '').trim().toUpperCase())
      .filter((t) => IDX_TICKER_REGEX.test(t));
  } catch {
    return [];
  }
})();

async function fetchYahooCrumb(): Promise<{ cookie: string; crumb: string } | null> {
  const ua = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36';
  try {
    const r0 = await fetch('https://fc.yahoo.com', {
      headers: { 'User-Agent': ua },
      redirect: 'manual',
      signal: AbortSignal.timeout(6000),
    });
    const setCookies =
      typeof r0.headers.getSetCookie === 'function'
        ? r0.headers.getSetCookie()
        : [r0.headers.get('set-cookie')].filter((v): v is string => Boolean(v));
    const cookie = setCookies.map((c) => c.split(';')[0]).join('; ');
    const r1 = await fetch('https://query2.finance.yahoo.com/v1/test/getcrumb', {
      headers: { 'User-Agent': ua, Cookie: cookie },
      signal: AbortSignal.timeout(6000),
    });
    if (!r1.ok) return null;
    const crumb = (await r1.text()).trim();
    if (!crumb) return null;
    return { cookie, crumb };
  } catch {
    return null;
  }
}

async function fetchFullIdxUniverseFromYahoo(
  forceRefresh: boolean,
  extraTickers: string[] = []
): Promise<{
  items: SyncedIdxEmiten[];
  wibDate: string;
  wibTime: string;
  fromCache: boolean;
}> {
  if (
    !forceRefresh &&
    cachedFullIdxSync &&
    Date.now() - cachedFullIdxSync.fetchedAt < FULL_IDX_SYNC_TTL_MS
  ) {
    return {
      items: cachedFullIdxSync.items.map((item) => ({ ...item, source: 'cache' })),
      wibDate: cachedFullIdxSync.wibDate,
      wibTime: cachedFullIdxSync.wibTime,
      fromCache: true,
    };
  }

  const auth = await fetchYahooCrumb();
  const { wibDate, wibTime } = getWibDateAndHour();
  if (!auth) {
    if (cachedFullIdxSync) {
      return {
        items: cachedFullIdxSync.items.map((item) => ({ ...item, source: 'cache' })),
        wibDate: cachedFullIdxSync.wibDate,
        wibTime: cachedFullIdxSync.wibTime,
        fromCache: true,
      };
    }
    return { items: [], wibDate, wibTime, fromCache: false };
  }

  const ua = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36';
  const fetchedAtIso = new Date().toISOString();
  const map = new Map<string, SyncedIdxEmiten>();
  let offset = 0;
  let total = 1;
  const PAGE_SIZE = 250;

  while (offset < total && offset < 1250) {
    try {
      const response = await fetch(
        `https://query2.finance.yahoo.com/v1/finance/screener?crumb=${encodeURIComponent(auth.crumb)}`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'User-Agent': ua,
            Cookie: auth.cookie,
          },
          body: JSON.stringify({
            size: PAGE_SIZE,
            offset,
            sortField: 'intradaymarketcap',
            sortType: 'DESC',
            quoteType: 'EQUITY',
            query: {
              operator: 'AND',
              operands: [{ operator: 'eq', operands: ['region', 'id'] }],
            },
          }),
          signal: AbortSignal.timeout(8000),
        }
      );

      if (!response.ok) break;
      const payload = (await response.json()) as {
        finance?: {
          result?: Array<{
            total?: number;
            quotes?: Array<{
              symbol?: string;
              longName?: string;
              shortName?: string;
              regularMarketPrice?: number;
              regularMarketPreviousClose?: number;
              regularMarketDayHigh?: number;
              regularMarketDayLow?: number;
              regularMarketVolume?: number;
              regularMarketTime?: number;
              marketCap?: number;
            }>;
          }>;
        };
      };

      const res = payload?.finance?.result?.[0];
      const quotes = res?.quotes ?? [];
      if (quotes.length === 0) break;
      total = res?.total ?? quotes.length;

      for (const q of quotes) {
        const sym = String(q.symbol || '')
          .replace(/\.JK$/i, '')
          .toUpperCase();
        if (!IDX_TICKER_REGEX.test(sym)) continue;

        const price = Math.round(
          Number(q.regularMarketPrice) || Number(q.regularMarketPreviousClose) || 0
        );
        if (price <= 0) continue;

        const prevClose = Math.round(Number(q.regularMarketPreviousClose) || price);
        const change = price - prevClose;
        const changePct = prevClose > 0 ? Number(((change / prevClose) * 100).toFixed(2)) : 0;
        const rawName = String(q.longName || q.shortName || `${sym} Tbk`)
          .replace(/^PT\.?\s+/i, '')
          .trim();
        const mcap = Number(q.marketCap) || 0;
        const board: 'Utama' | 'Pengembangan' = mcap >= 1_000_000_000_000 ? 'Utama' : 'Pengembangan';

        map.set(sym, {
          ticker: sym,
          name: rawName,
          price,
          prevClose,
          changePct,
          marketCap: mcap > 0 ? Math.round(mcap) : undefined,
          board,
          fetchedAt: fetchedAtIso,
          source: 'live',
        });

        // Warm individual quoteCache as well
        quoteCache.set(sym, {
          ticker: sym,
          price,
          prevClose,
          change,
          changePct,
          dayHigh: Math.round(q.regularMarketDayHigh ?? price),
          dayLow: Math.round(q.regularMarketDayLow ?? price),
          volume: Math.round(q.regularMarketVolume ?? 0),
          marketTime: q.regularMarketTime
            ? new Date(q.regularMarketTime * 1000).toISOString()
            : fetchedAtIso,
          fetchedAt: fetchedAtIso,
          wibDate,
          source: 'live',
        });
      }

      offset += quotes.length;
    } catch {
      break;
    }
  }

  // Step 2: Batch-fetch remaining IDX tickers (Pemantauan Khusus, recent IPOs, low-cap, custom imported)
  // that Yahoo Screener omits using Yahoo's /v7/finance/quote endpoint in chunks of 50.
  const remainingTickers = Array.from(
    new Set([...KNOWN_IDX_TICKERS, ...extraTickers])
  ).filter((tk) => IDX_TICKER_REGEX.test(tk) && !map.has(tk));

  const QUOTE_CHUNK_SIZE = 50;
  for (let i = 0; i < remainingTickers.length; i += QUOTE_CHUNK_SIZE) {
    const chunk = remainingTickers.slice(i, i + QUOTE_CHUNK_SIZE);
    const symbolsParam = chunk.map((tk) => `${tk}.JK`).join(',');
    try {
      const response = await fetch(
        `https://query2.finance.yahoo.com/v7/finance/quote?symbols=${encodeURIComponent(symbolsParam)}&crumb=${encodeURIComponent(auth.crumb)}`,
        {
          method: 'GET',
          headers: {
            'User-Agent': ua,
            Cookie: auth.cookie,
          },
          signal: AbortSignal.timeout(8000),
        }
      );
      if (!response.ok) continue;
      const payload = (await response.json()) as {
        quoteResponse?: {
          result?: Array<{
            symbol?: string;
            longName?: string;
            shortName?: string;
            regularMarketPrice?: number;
            regularMarketPreviousClose?: number;
            regularMarketDayHigh?: number;
            regularMarketDayLow?: number;
            regularMarketVolume?: number;
            regularMarketTime?: number;
            marketCap?: number;
          }>;
        };
      };
      const results = payload?.quoteResponse?.result ?? [];
      for (const q of results) {
        const sym = String(q.symbol || '')
          .replace(/\.JK$/i, '')
          .toUpperCase();
        if (!IDX_TICKER_REGEX.test(sym) || map.has(sym)) continue;

        const price = Math.round(
          Number(q.regularMarketPrice) || Number(q.regularMarketPreviousClose) || 0
        );
        if (price <= 0) continue;

        const prevClose = Math.round(Number(q.regularMarketPreviousClose) || price);
        const change = price - prevClose;
        const changePct = prevClose > 0 ? Number(((change / prevClose) * 100).toFixed(2)) : 0;
        const rawName = String(q.longName || q.shortName || `${sym} Tbk`)
          .replace(/^PT\.?\s+/i, '')
          .trim();
        const mcap = Number(q.marketCap) || 0;
        const board: 'Utama' | 'Pengembangan' = mcap >= 1_000_000_000_000 ? 'Utama' : 'Pengembangan';

        map.set(sym, {
          ticker: sym,
          name: rawName,
          price,
          prevClose,
          changePct,
          marketCap: mcap > 0 ? Math.round(mcap) : undefined,
          board,
          fetchedAt: fetchedAtIso,
          source: 'live',
        });

        quoteCache.set(sym, {
          ticker: sym,
          price,
          prevClose,
          change,
          changePct,
          dayHigh: Math.round(q.regularMarketDayHigh ?? price),
          dayLow: Math.round(q.regularMarketDayLow ?? price),
          volume: Math.round(q.regularMarketVolume ?? 0),
          marketTime: q.regularMarketTime
            ? new Date(q.regularMarketTime * 1000).toISOString()
            : fetchedAtIso,
          fetchedAt: fetchedAtIso,
          wibDate,
          source: 'live',
        });
      }
    } catch {
      // ignore failed chunk and continue remaining chunks
    }
  }

  const items = Array.from(map.values()).sort((a, b) => a.ticker.localeCompare(b.ticker));
  if (items.length > 0) {
    lastMarketFeedOkAt = Date.now();
    cachedFullIdxSync = {
      items,
      fetchedAt: Date.now(),
      wibDate,
      wibTime,
    };
  }
  return { items, wibDate, wibTime, fromCache: false };
}

// Live upstream market-feed connectivity tracking (Yahoo Finance 10-15m delayed IDX data)
let lastMarketFeedOkAt = 0;
let lastMarketFeedProbe: {
  connected: boolean;
  checkedAt: number;
  lastSuccessAt: string | null;
} | null = null;

async function checkUpstreamMarketFeed(forceProbe = false): Promise<{
  connected: boolean;
  source: string;
  delayMinutes: string;
  checkedAt: string;
  lastSuccessAt: string | null;
}> {
  const now = Date.now();

  // Reuse recent verified upstream success (< 45s) unless explicitly force-probed
  if (!forceProbe && lastMarketFeedOkAt > 0 && now - lastMarketFeedOkAt < 45_000) {
    const lastSuccessAt = new Date(lastMarketFeedOkAt).toISOString();
    return {
      connected: true,
      source: 'Yahoo Finance',
      delayMinutes: '10–15',
      checkedAt: new Date(now).toISOString(),
      lastSuccessAt,
    };
  }

  // Reuse recent cached probe (< 45s) unless force-probed
  if (!forceProbe && lastMarketFeedProbe && now - lastMarketFeedProbe.checkedAt < 45_000) {
    return {
      connected: lastMarketFeedProbe.connected,
      source: 'Yahoo Finance',
      delayMinutes: '10–15',
      checkedAt: new Date(lastMarketFeedProbe.checkedAt).toISOString(),
      lastSuccessAt: lastMarketFeedProbe.lastSuccessAt,
    };
  }

  // Perform a lightweight live probe to Yahoo Finance (BBCA.JK)
  let connected = false;
  try {
    const response = await fetch(
      'https://query1.finance.yahoo.com/v8/finance/chart/BBCA.JK?interval=1d&range=1d',
      {
        method: 'GET',
        headers: {
          'User-Agent': 'Mozilla/5.0 (compatible; MatomemasuIDX/1.0)',
          Accept: 'application/json',
        },
        signal: AbortSignal.timeout(5000),
      }
    );
    if (response.ok) {
      const payload = (await response.json()) as {
        chart?: {
          result?: Array<{
            meta?: { regularMarketPrice?: number };
          }>;
        };
      };
      const price = payload?.chart?.result?.[0]?.meta?.regularMarketPrice;
      if (typeof price === 'number' && Number.isFinite(price) && price > 0) {
        connected = true;
        lastMarketFeedOkAt = Date.now();
      }
    }
  } catch {
    connected = false;
  }

  const checkedAtMs = Date.now();
  const lastSuccessAt = lastMarketFeedOkAt > 0 ? new Date(lastMarketFeedOkAt).toISOString() : null;
  lastMarketFeedProbe = {
    connected,
    checkedAt: checkedAtMs,
    lastSuccessAt,
  };

  return {
    connected,
    source: 'Yahoo Finance',
    delayMinutes: '10–15',
    checkedAt: new Date(checkedAtMs).toISOString(),
    lastSuccessAt,
  };
}

function getWibDateAndHour(): { wibDate: string; wibTime: string; hour: number; minute: number; dayOfWeek: number } {
  const now = new Date();
  const wibFormatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
  const parts = wibFormatter.formatToParts(now);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '00';
  const wibDate = `${get('year')}-${get('month')}-${get('day')}`;
  const hour = Number(get('hour'));
  const minute = Number(get('minute'));
  const wibTime = `${get('hour')}:${get('minute')}:${get('second')} WIB`;

  // Compute day of week in Asia/Jakarta
  const weekdayShort = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Jakarta',
    weekday: 'short',
  }).format(now);
  const dayMap: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
  const dayOfWeek = dayMap[weekdayShort] ?? 1;

  return { wibDate, wibTime, hour, minute, dayOfWeek };
}

const wibDateFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Jakarta',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

function epochToWibDate(epochSeconds: number): string {
  const parts = wibDateFormatter.formatToParts(new Date(epochSeconds * 1000));
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '00';
  return `${get('year')}-${get('month')}-${get('day')}`;
}

function isCacheFresh(entry: CachedQuote): boolean {
  const { wibDate, hour, dayOfWeek } = getWibDateAndHour();
  if (entry.wibDate !== wibDate) return false;

  const ageMs = Date.now() - new Date(entry.fetchedAt).getTime();
  const isTradingDay = dayOfWeek >= 1 && dayOfWeek <= 5;
  const isMarketHours = isTradingDay && hour >= 9 && hour < 17;

  // Keep sidebar & chart quotes fresh (1m during market hours, 10m after close)
  const ttlMs = isMarketHours ? 60 * 1000 : 10 * 60 * 1000;
  return ageMs < ttlMs;
}

async function fetchYahooIdxQuote(ticker: string): Promise<CachedQuote | null> {
  if (!IDX_TICKER_REGEX.test(ticker)) {
    return null;
  }

  // Hardcoded host and path pattern — ticker already strictly validated as 4 uppercase letters
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${ticker}.JK?interval=1d&range=5d`;
  try {
    const response = await fetch(url, {
      method: 'GET',
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; BursaLogIDX/1.0)',
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(7000),
    });

    if (!response.ok) {
      return null;
    }

    const payload = (await response.json()) as {
      chart?: {
        result?: Array<{
          meta?: {
            regularMarketPrice?: number;
            chartPreviousClose?: number;
            previousClose?: number;
            regularMarketDayHigh?: number;
            regularMarketDayLow?: number;
            regularMarketVolume?: number;
            regularMarketTime?: number;
          };
          timestamp?: number[];
          indicators?: {
            quote?: Array<{
              close?: Array<number | null>;
              high?: Array<number | null>;
              low?: Array<number | null>;
              volume?: Array<number | null>;
            }>;
          };
        }>;
      };
    };

    const result = payload?.chart?.result?.[0];
    const meta = result?.meta;
    if (!meta) return null;

    // Deduplicate daily closes by WIB trading date (matching /api/chart/:ticker 1:1)
    const rawTimestamps = result?.timestamp ?? [];
    const rawCloses = result?.indicators?.quote?.[0]?.close ?? [];
    const dailyCloseByDate = new Map<string, number>();
    for (let i = 0; i < rawCloses.length; i++) {
      const c = rawCloses[i];
      if (typeof c !== 'number' || !Number.isFinite(c) || c <= 0) continue;
      const ts = rawTimestamps[i];
      const dateKey = typeof ts === 'number' && Number.isFinite(ts) ? epochToWibDate(ts) : `idx-${i}`;
      dailyCloseByDate.set(dateKey, c);
    }
    // Yahoo Finance often leaves today's close[] as null even while meta.regularMarketPrice is live/updated.
    // Upsert meta.regularMarketPrice on its WIB trading date so prevClose resolves to yesterday's close (not 2 days ago).
    if (
      typeof meta.regularMarketPrice === 'number' &&
      Number.isFinite(meta.regularMarketPrice) &&
      meta.regularMarketPrice > 0 &&
      typeof meta.regularMarketTime === 'number' &&
      Number.isFinite(meta.regularMarketTime)
    ) {
      dailyCloseByDate.set(epochToWibDate(meta.regularMarketTime), meta.regularMarketPrice);
    }
    const dailyCloses = Array.from(dailyCloseByDate.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([, closeVal]) => closeVal);

    const rawPrice =
      typeof meta.regularMarketPrice === 'number' && meta.regularMarketPrice > 0
        ? meta.regularMarketPrice
        : dailyCloses[dailyCloses.length - 1];

    if (!rawPrice || !Number.isFinite(rawPrice)) return null;

    // Prefer exact previous trading day close (avoid 5-day chartPreviousClose mismatch vs charting)
    const prevClose =
      typeof meta.previousClose === 'number' && meta.previousClose > 0
        ? meta.previousClose
        : dailyCloses.length >= 2
          ? dailyCloses[dailyCloses.length - 2]
          : typeof meta.chartPreviousClose === 'number' && meta.chartPreviousClose > 0
            ? meta.chartPreviousClose
            : rawPrice;

    const price = Math.round(rawPrice);
    const roundedPrev = Math.round(prevClose);
    const change = price - roundedPrev;
    const changePct = roundedPrev > 0 ? Number(((change / roundedPrev) * 100).toFixed(2)) : 0;

    const { wibDate } = getWibDateAndHour();
    const marketTime = meta.regularMarketTime
      ? new Date(meta.regularMarketTime * 1000).toISOString()
      : new Date().toISOString();

    const quote: CachedQuote = {
      ticker,
      price,
      prevClose: roundedPrev,
      change,
      changePct,
      dayHigh: Math.round(meta.regularMarketDayHigh ?? price),
      dayLow: Math.round(meta.regularMarketDayLow ?? price),
      volume: Math.round(meta.regularMarketVolume ?? 0),
      marketTime,
      fetchedAt: new Date().toISOString(),
      wibDate,
      source: 'live',
    };

    lastMarketFeedOkAt = Date.now();
    quoteCache.set(ticker, quote);
    return quote;
  } catch {
    return null;
  }
}

async function fetchTickersBatch(tickers: string[], forceRefresh: boolean): Promise<{
  quotes: Record<string, CachedQuote>;
  failed: string[];
}> {
  const cleanTickers = Array.from(
    new Set(
      tickers
        .map((t) => String(t).trim().toUpperCase())
        .filter((t) => IDX_TICKER_REGEX.test(t))
    )
  ).slice(0, MAX_TICKERS_PER_REQUEST);

  const quotes: Record<string, CachedQuote> = {};
  const toFetch: string[] = [];

  for (const ticker of cleanTickers) {
    const cached = quoteCache.get(ticker);
    if (!forceRefresh && cached && isCacheFresh(cached)) {
      quotes[ticker] = { ...cached, source: 'cache' };
    } else {
      toFetch.push(ticker);
    }
  }

  const failed: string[] = [];
  const CONCURRENCY = 6;

  for (let i = 0; i < toFetch.length; i += CONCURRENCY) {
    const chunk = toFetch.slice(i, i + CONCURRENCY);
    const results = await Promise.all(chunk.map((t) => fetchYahooIdxQuote(t)));
    results.forEach((quote, idx) => {
      const ticker = chunk[idx];
      if (quote) {
        quotes[ticker] = quote;
      } else {
        const stale = quoteCache.get(ticker);
        if (stale) {
          quotes[ticker] = { ...stale, source: 'cache' };
        } else {
          failed.push(ticker);
        }
      }
    });
  }

  return { quotes, failed };
}

// Default flagship tickers to keep warm on daily server schedule
const CORE_DAILY_TICKERS = [
  'BBCA', 'BBRI', 'BMRI', 'BBNI', 'BRIS', 'ASII', 'TLKM', 'ADRO',
  'ICBP', 'INDF', 'UNTR', 'BREN', 'TPIA', 'AMMN', 'ANTM', 'GOTO',
  'KLBF', 'AMRT', 'PTBA', 'ITMG', 'PANI', 'BSDE',
];

async function runDailyScheduledRefreshIfNeeded() {
  const { wibDate, hour, minute, dayOfWeek } = getWibDateAndHour();
  const isWeekday = dayOfWeek >= 1 && dayOfWeek <= 5;
  const isAfterMarketClose = hour > 16 || (hour === 16 && minute >= 15);

  if (lastAutoSyncWibDate !== wibDate && (isAfterMarketClose || !isWeekday || lastAutoSyncWibDate === '')) {
    const tracked = Array.from(new Set([...CORE_DAILY_TICKERS, ...quoteCache.keys()])).slice(0, MAX_TICKERS_PER_REQUEST);
    await fetchTickersBatch(tracked, true);
    lastAutoSyncWibDate = wibDate;
    lastAutoSyncAt = new Date().toISOString();
  }
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '100kb' }));

  app.get('/api/health', (_req, res) => {
    const { wibDate, wibTime } = getWibDateAndHour();
    res.json({
      status: 'ok',
      wibDate,
      wibTime,
      cachedTickers: quoteCache.size,
      lastAutoSyncAt,
    });
  });

  // Real-time connectivity check for 10-15m delayed IDX price feed (Yahoo Finance)
  app.get('/api/feed-status', async (req, res) => {
    const forceProbe = req.query.refresh === '1';
    const status = await checkUpstreamMarketFeed(forceProbe);
    res.setHeader('Cache-Control', 'no-store');
    res.json(status);
  });

  // Verify Google Sign-In token & check private access authorization
  app.get('/api/access/check', async (req, res) => {
    const token = extractBearerToken(req);
    if (!token) {
      res.status(401).json({ error: 'Token autentikasi Google diperlukan.' });
      return;
    }
    const verified = await verifyFirebaseIdToken(token);
    if (!verified) {
      res.status(401).json({ error: 'Sesi Google tidak valid atau telah kedaluwarsa.' });
      return;
    }
    const isOwner = verified.email === OWNER_EMAIL;
    const authorized = isEmailAuthorized(verified.email);
    res.json({
      authorized,
      isOwner,
      email: verified.email,
      invitedEmails: isOwner ? getInvitedEmailsList() : [],
    });
  });

  // Owner-only: add an invited Google email
  app.post('/api/access/invites', async (req, res) => {
    const token = extractBearerToken(req);
    const verified = token ? await verifyFirebaseIdToken(token) : null;
    if (!verified) {
      res.status(401).json({ error: 'Autentikasi Google diperlukan.' });
      return;
    }
    if (verified.email !== OWNER_EMAIL) {
      res.status(403).json({ error: 'Hanya pemilik aplikasi yang dapat mengundang akun Google.' });
      return;
    }

    const body = req.body as { email?: unknown } | undefined;
    const email = normalizeEmail(body?.email);
    if (!email) {
      res.status(400).json({ error: 'Format alamat email Google tidak valid.' });
      return;
    }
    if (email === OWNER_EMAIL) {
      res.status(400).json({ error: 'Email pemilik sudah otomatis memiliki akses penuh.' });
      return;
    }
    if (invitedEmailSet.size >= MAX_INVITED_EMAILS && !invitedEmailSet.has(email)) {
      res.status(400).json({ error: `Maksimal ${MAX_INVITED_EMAILS} email undangan.` });
      return;
    }

    invitedEmailSet.add(email);
    persistInvitedEmails();
    res.json({ invitedEmails: getInvitedEmailsList() });
  });

  // Owner-only: remove an invited Google email
  app.delete('/api/access/invites', async (req, res) => {
    const token = extractBearerToken(req);
    const verified = token ? await verifyFirebaseIdToken(token) : null;
    if (!verified) {
      res.status(401).json({ error: 'Autentikasi Google diperlukan.' });
      return;
    }
    if (verified.email !== OWNER_EMAIL) {
      res.status(403).json({ error: 'Hanya pemilik aplikasi yang dapat menghapus undangan.' });
      return;
    }

    const body = req.body as { email?: unknown } | undefined;
    const email = normalizeEmail(body?.email);
    if (!email || email === OWNER_EMAIL) {
      res.status(400).json({ error: 'Alamat email tidak valid atau tidak dapat dihapus.' });
      return;
    }

    invitedEmailSet.delete(email);
    persistInvitedEmails();
    res.json({ invitedEmails: getInvitedEmailsList() });
  });

  app.get('/api/logo/:ticker', async (req, res) => {
    const ticker = String(req.params.ticker || '').trim().toUpperCase();
    if (!IDX_TICKER_REGEX.test(ticker)) {
      res.status(400).end();
      return;
    }

    const cached = logoCache.get(ticker);
    if (cached && Date.now() - cached.fetchedAt < LOGO_CACHE_TTL_MS) {
      if (!cached.buffer) {
        res.status(404).end();
        return;
      }
      res.setHeader('Content-Type', cached.contentType);
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.send(cached.buffer);
      return;
    }

    // Hardcoded host & strict 4-letter ticker pattern prevents SSRF/path traversal
    const upstreamUrl = `https://assets.stockbit.com/logos/companies/${ticker}.png`;
    try {
      const response = await fetch(upstreamUrl, {
        method: 'GET',
        headers: {
          'User-Agent': 'Mozilla/5.0 (compatible; BursaLogIDX/1.0)',
          Accept: 'image/png,image/webp,image/*;q=0.8',
        },
        signal: AbortSignal.timeout(5000),
      });

      const contentType = response.headers.get('content-type') || '';
      if (!response.ok || !contentType.startsWith('image/')) {
        logoCache.set(ticker, { buffer: null, contentType: '', fetchedAt: Date.now() });
        res.status(404).end();
        return;
      }

      const arrayBuffer = await response.arrayBuffer();
      if (arrayBuffer.byteLength === 0 || arrayBuffer.byteLength > LOGO_MAX_BYTES) {
        logoCache.set(ticker, { buffer: null, contentType: '', fetchedAt: Date.now() });
        res.status(404).end();
        return;
      }

      const buffer = Buffer.from(arrayBuffer);
      // Bound cache size to avoid unbounded memory growth
      if (logoCache.size > 300) {
        const firstKey = logoCache.keys().next().value;
        if (firstKey) logoCache.delete(firstKey);
      }
      logoCache.set(ticker, { buffer, contentType, fetchedAt: Date.now() });

      res.setHeader('Content-Type', contentType);
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.send(buffer);
    } catch {
      res.status(404).end();
    }
  });

  app.get('/api/prices', async (req, res) => {
    const rawTickers = typeof req.query.tickers === 'string' ? req.query.tickers : '';
    const requested = rawTickers
      .split(',')
      .map((s) => s.trim().toUpperCase())
      .filter((s) => IDX_TICKER_REGEX.test(s));

    if (requested.length === 0) {
      res.status(400).json({ error: 'Parameter tickers wajib diisi (contoh: BBCA,BBRI)' });
      return;
    }

    const { quotes, failed } = await fetchTickersBatch(requested, false);
    const { wibDate, wibTime } = getWibDateAndHour();

    res.json({
      quotes,
      failed,
      wibDate,
      wibTime,
      updatedAt: new Date().toISOString(),
    });
  });

  app.post('/api/prices/refresh', async (req, res) => {
    const body = req.body as { tickers?: unknown };
    if (!body || !Array.isArray(body.tickers)) {
      res.status(400).json({ error: 'Body harus berisi array tickers yang valid.' });
      return;
    }

    const requested = body.tickers
      .filter((item): item is string => typeof item === 'string')
      .map((s) => s.trim().toUpperCase())
      .filter((s) => IDX_TICKER_REGEX.test(s));

    if (requested.length === 0) {
      res.status(400).json({ error: 'Tidak ada kode emiten 4 huruf yang valid.' });
      return;
    }

    const { quotes, failed } = await fetchTickersBatch(requested, true);
    const { wibDate, wibTime } = getWibDateAndHour();

    res.json({
      quotes,
      failed,
      wibDate,
      wibTime,
      updatedAt: new Date().toISOString(),
    });
  });

  app.post('/api/emitens/sync', async (req, res) => {
    const body = req.body as { force?: unknown; extraTickers?: unknown } | undefined;
    const force = body?.force === true;
    const extraTickers = Array.isArray(body?.extraTickers)
      ? body.extraTickers
          .filter((item): item is string => typeof item === 'string')
          .map((s) => s.trim().toUpperCase())
          .filter((s) => IDX_TICKER_REGEX.test(s))
          .slice(0, 1200)
      : [];
    const result = await fetchFullIdxUniverseFromYahoo(force, extraTickers);
    res.json({
      emitens: result.items,
      count: result.items.length,
      wibDate: result.wibDate,
      wibTime: result.wibTime,
      fromCache: result.fromCache,
      updatedAt: new Date().toISOString(),
    });
  });

  // Historical OHLCV candles from Yahoo Finance for interactive IDX charting
  const chartCache = new Map<
    string,
    {
      fetchedAt: number;
      wibDate: string;
      payload: {
        ticker: string;
        timeframe: string;
        intraday: boolean;
        candles: Array<{
          time: string | number;
          wibDate: string;
          open: number;
          high: number;
          low: number;
          close: number;
          volume: number;
        }>;
        meta: {
          price: number;
          prevClose: number;
          change: number;
          changePct: number;
          marketTime: string;
        };
        fetchedAt: string;
      };
    }
  >();

  const CHART_TIMEFRAME_MAP: Record<
    string,
    { interval: string; range?: string; period1?: number; intraday: boolean }
  > = {
    '15m': { interval: '15m', range: '60d', intraday: true },
    '30m': { interval: '30m', range: '60d', intraday: true },
    '1h': { interval: '60m', range: '730d', intraday: true },
    // Use explicit period1 (2019-01-01) so Yahoo keeps true 1d / 1wk candles, keeps chart light & fast,
    // warms SMA 200 before 2020, and covers Y-VWAP 2020 & 2019
    '1d': { interval: '1d', period1: Math.floor(Date.UTC(2019, 0, 1) / 1000), intraday: false },
    '1wk': { interval: '1wk', period1: Math.floor(Date.UTC(2019, 0, 1) / 1000), intraday: false },
    '1mo': { interval: '1mo', range: 'max', intraday: false },
  };

  app.get('/api/chart/:ticker', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const ticker = String(req.params.ticker || '').trim().toUpperCase();
    if (!IDX_TICKER_REGEX.test(ticker)) {
      res.status(400).json({ error: 'Kode emiten harus 4 huruf kapital (contoh: BBCA).' });
      return;
    }

    const rawTf = typeof req.query.timeframe === 'string' ? req.query.timeframe.trim() : '1d';
    const tfKey = Object.prototype.hasOwnProperty.call(CHART_TIMEFRAME_MAP, rawTf) ? rawTf : '1d';
    const tfSpec = CHART_TIMEFRAME_MAP[tfKey];
    const forceRefresh = req.query.refresh === '1';

    const cacheKey = `${ticker}:${tfKey}`;
    const cached = chartCache.get(cacheKey);
    const { wibDate: todayWibDate, hour, dayOfWeek } = getWibDateAndHour();
    const isMarketHours = dayOfWeek >= 1 && dayOfWeek <= 5 && hour >= 9 && hour < 17;
    const ttlMs = isMarketHours ? 60 * 1000 : 10 * 60 * 1000;

    if (
      !forceRefresh &&
      cached &&
      cached.wibDate === todayWibDate &&
      Date.now() - cached.fetchedAt < ttlMs
    ) {
      res.json({ ...cached.payload, fromCache: true });
      return;
    }

    const period2 = Math.floor(Date.now() / 1000);
    const rangeParams =
      typeof tfSpec.period1 === 'number'
        ? `period1=${tfSpec.period1}&period2=${period2}`
        : `range=${tfSpec.range ?? '5y'}`;
    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${ticker}.JK?interval=${tfSpec.interval}&${rangeParams}`;
    try {
      const response = await fetch(url, {
        method: 'GET',
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
          Accept: 'application/json',
        },
        signal: AbortSignal.timeout(9000),
      });

      if (!response.ok) {
        if (cached) {
          res.json({ ...cached.payload, fromCache: true });
          return;
        }
        res.status(502).json({ error: `Gagal memuat data chart ${ticker} dari Yahoo Finance.` });
        return;
      }

      const raw = (await response.json()) as {
        chart?: {
          result?: Array<{
            meta?: {
              regularMarketPrice?: number;
              previousClose?: number;
              chartPreviousClose?: number;
              regularMarketDayHigh?: number;
              regularMarketDayLow?: number;
              regularMarketVolume?: number;
              regularMarketTime?: number;
            };
            timestamp?: number[];
            indicators?: {
              quote?: Array<{
                open?: Array<number | null>;
                high?: Array<number | null>;
                low?: Array<number | null>;
                close?: Array<number | null>;
                volume?: Array<number | null>;
              }>;
            };
          }>;
        };
      };

      const result = raw?.chart?.result?.[0];
      const timestamps = result?.timestamp ?? [];
      const quote = result?.indicators?.quote?.[0];
      if (!result || !quote || timestamps.length === 0) {
        res.status(404).json({ error: `Data chart historis untuk ${ticker} belum tersedia.` });
        return;
      }

      const meta = result.meta;
      const regPrice =
        typeof meta?.regularMarketPrice === 'number' &&
        Number.isFinite(meta.regularMarketPrice) &&
        meta.regularMarketPrice > 0
          ? meta.regularMarketPrice
          : null;
      const regDayHigh =
        typeof meta?.regularMarketDayHigh === 'number' &&
        Number.isFinite(meta.regularMarketDayHigh) &&
        meta.regularMarketDayHigh > 0
          ? meta.regularMarketDayHigh
          : null;
      const regDayLow =
        typeof meta?.regularMarketDayLow === 'number' &&
        Number.isFinite(meta.regularMarketDayLow) &&
        meta.regularMarketDayLow > 0
          ? meta.regularMarketDayLow
          : null;
      const regDayVol =
        typeof meta?.regularMarketVolume === 'number' &&
        Number.isFinite(meta.regularMarketVolume) &&
        meta.regularMarketVolume >= 0
          ? Math.round(meta.regularMarketVolume)
          : null;
      const regWibDate =
        typeof meta?.regularMarketTime === 'number' && Number.isFinite(meta.regularMarketTime)
          ? epochToWibDate(meta.regularMarketTime)
          : null;

      const opens = quote.open ?? [];
      const highs = quote.high ?? [];
      const lows = quote.low ?? [];
      const closes = quote.close ?? [];
      const volumes = quote.volume ?? [];

      const dedupMap = new Map<
        string | number,
        {
          time: string | number;
          wibDate: string;
          open: number;
          high: number;
          low: number;
          close: number;
          volume: number;
        }
      >();

      const isValidPrice = (val: number | null | undefined): val is number =>
        typeof val === 'number' && Number.isFinite(val) && val > 0;

      for (let i = 0; i < timestamps.length; i += 1) {
        const ts = timestamps[i];
        if (typeof ts !== 'number' || !Number.isFinite(ts)) continue;

        const wibDate = epochToWibDate(ts);
        const isLatestBar =
          i === timestamps.length - 1 ||
          (tfKey === '1d' && regWibDate !== null && wibDate === regWibDate);

        let o = opens[i];
        let h = highs[i];
        let l = lows[i];
        let c = closes[i];
        const v = volumes[i];

        // Yahoo Finance frequently leaves today's close (or partial OHLC) as null on IDX daily/weekly bars
        // even while meta.regularMarketPrice & dayHigh/dayLow are already updated.
        if (isLatestBar && regPrice !== null) {
          if (!isValidPrice(c)) {
            c = regPrice;
          }
          if (!isValidPrice(o)) {
            o = regPrice;
          }
          if (!isValidPrice(h)) {
            h = Math.max(o, c, regDayHigh ?? 0);
          }
          if (!isValidPrice(l)) {
            l = Math.min(o, c, regDayLow ?? Infinity);
          }
        }

        if (!isValidPrice(o) || !isValidPrice(h) || !isValidPrice(l) || !isValidPrice(c)) {
          continue;
        }

        // Shift intraday timestamps by +7h so Lightweight Charts displays WIB clock directly on axis
        const timeKey: string | number = tfSpec.intraday ? ts + 7 * 3600 : wibDate;
        let safeHigh = Math.max(o, h, l, c);
        let safeLow = Math.min(o, h, l, c);
        let safeClose = c;
        let safeVol = typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.round(v) : 0;

        if (tfKey === '1d' && regPrice !== null && regWibDate !== null && wibDate === regWibDate) {
          safeClose = regPrice;
          safeHigh = Math.max(safeHigh, safeClose, regDayHigh ?? safeHigh);
          safeLow = Math.min(safeLow, safeClose, regDayLow ?? safeLow);
          if (safeVol === 0 && regDayVol !== null) {
            safeVol = regDayVol;
          }
        }

        dedupMap.set(timeKey, {
          time: timeKey,
          wibDate,
          open: Number(o.toFixed(2)),
          high: Number(safeHigh.toFixed(2)),
          low: Number(safeLow.toFixed(2)),
          close: Number(safeClose.toFixed(2)),
          volume: safeVol,
        });
      }

      const candles = Array.from(dedupMap.values()).sort((a, b) => {
        if (typeof a.time === 'number' && typeof b.time === 'number') {
          return a.time - b.time;
        }
        return String(a.time).localeCompare(String(b.time));
      });

      // Fallback safety net: if Yahoo omitted today's 1d timestamp entirely while meta.regularMarketTime is newer
      if (tfKey === '1d' && regPrice !== null && regWibDate !== null && candles.length > 0) {
        const tail = candles[candles.length - 1];
        if (regWibDate > tail.wibDate) {
          const synHigh = Math.max(regPrice, regDayHigh ?? regPrice);
          const synLow = Math.min(regPrice, regDayLow ?? regPrice);
          candles.push({
            time: regWibDate,
            wibDate: regWibDate,
            open: Number(regPrice.toFixed(2)),
            high: Number(synHigh.toFixed(2)),
            low: Number(synLow.toFixed(2)),
            close: Number(regPrice.toFixed(2)),
            volume: regDayVol ?? 0,
          });
        }
      }

      if (candles.length === 0) {
        res.status(404).json({ error: `Tidak ada candlestick valid untuk ${ticker}.` });
        return;
      }

      const lastCandle = candles[candles.length - 1];
      let prevTradingDayClose = candles.length >= 2 ? candles[candles.length - 2].close : lastCandle.close;
      if (tfSpec.intraday) {
        for (let i = candles.length - 2; i >= 0; i--) {
          if (candles[i].wibDate !== lastCandle.wibDate) {
            prevTradingDayClose = candles[i].close;
            break;
          }
        }
      }
      const price = Math.round(regPrice ?? lastCandle.close);
      const prevClose = Math.round(
        typeof meta?.previousClose === 'number' && meta.previousClose > 0
          ? meta.previousClose
          : prevTradingDayClose
      );
      const change = price - prevClose;
      const changePct = prevClose > 0 ? Number(((change / prevClose) * 100).toFixed(2)) : 0;

      const fetchedAtIso = new Date().toISOString();
      const marketTimeIso = meta?.regularMarketTime
        ? new Date(meta.regularMarketTime * 1000).toISOString()
        : fetchedAtIso;

      const payload = {
        ticker,
        timeframe: tfKey,
        intraday: tfSpec.intraday,
        candles,
        meta: {
          price,
          prevClose,
          change,
          changePct,
          marketTime: marketTimeIso,
        },
        fetchedAt: fetchedAtIso,
      };

      // Keep server quoteCache synchronized with fresh daily/intraday chart quotes
      if (tfKey === '1d' || tfSpec.intraday) {
        quoteCache.set(ticker, {
          ticker,
          price,
          prevClose,
          change,
          changePct,
          dayHigh: Math.round(lastCandle.high),
          dayLow: Math.round(lastCandle.low),
          volume: Math.round(lastCandle.volume),
          marketTime: marketTimeIso,
          fetchedAt: fetchedAtIso,
          wibDate: todayWibDate,
          source: 'live',
        });
      }

      if (chartCache.size > 120) {
        const oldestKey = chartCache.keys().next().value;
        if (oldestKey) chartCache.delete(oldestKey);
      }
      lastMarketFeedOkAt = Date.now();
      chartCache.set(cacheKey, { fetchedAt: Date.now(), wibDate: todayWibDate, payload });

      res.json({ ...payload, fromCache: false });
    } catch {
      if (cached) {
        res.json({ ...cached.payload, fromCache: true });
        return;
      }
      res.status(502).json({ error: `Koneksi ke Yahoo Finance untuk chart ${ticker} timeout.` });
    }
  });

  // Lightweight Stockverse SMA Screener Cache & Endpoint
  const SCREENER_SMA_PERIODS = [3, 5, 10, 15, 20, 30, 50, 60, 100, 200] as const;
  const MAX_SCREENER_TICKERS = 120;
  const SCREENER_CONCURRENCY = 6;

  interface ScreenerSmaSnapshot {
    ticker: string;
    price: number;
    prevClose: number;
    changePct: number;
    prevCandleClose: number | null;
    wibDate: string;
    barsCount: number;
    smas: Record<number, number | null>;
    prevSmas: Record<number, number | null>;
    fetchedAt: string;
    source: 'live' | 'cache';
  }

  const screenerSmaCache = new Map<
    string,
    { fetchedAtMs: number; wibDate: string; snapshot: ScreenerSmaSnapshot }
  >();

  function computeSmaSliceAverage(values: number[], endExclusive: number, period: number): number | null {
    if (endExclusive < period || period <= 0) return null;
    let sum = 0;
    for (let i = endExclusive - period; i < endExclusive; i += 1) {
      sum += values[i];
    }
    return Number((sum / period).toFixed(2));
  }

  function buildScreenerSnapshotFromSeries(
    ticker: string,
    closes: number[],
    price: number,
    prevClose: number,
    wibDate: string,
    fetchedAt: string,
    source: 'live' | 'cache'
  ): ScreenerSmaSnapshot | null {
    if (closes.length === 0 || !Number.isFinite(price) || price <= 0) {
      return null;
    }

    const smas: Record<number, number | null> = {};
    const prevSmas: Record<number, number | null> = {};
    const total = closes.length;
    for (const period of SCREENER_SMA_PERIODS) {
      smas[period] = computeSmaSliceAverage(closes, total, period);
      prevSmas[period] = computeSmaSliceAverage(closes, total - 1, period);
    }

    const safePrevClose = prevClose > 0 ? prevClose : price;
    const changePct =
      safePrevClose > 0 ? Number((((price - safePrevClose) / safePrevClose) * 100).toFixed(2)) : 0;

    return {
      ticker,
      price: Math.round(price),
      prevClose: Math.round(safePrevClose),
      changePct,
      prevCandleClose: total >= 2 ? Number(closes[total - 2].toFixed(2)) : null,
      wibDate,
      barsCount: total,
      smas,
      prevSmas,
      fetchedAt,
      source,
    };
  }

  async function fetchScreenerSmaForTicker(
    ticker: string,
    forceRefresh: boolean,
    todayWibDate: string,
    ttlMs: number
  ): Promise<ScreenerSmaSnapshot | null> {
    if (!IDX_TICKER_REGEX.test(ticker)) return null;

    if (!forceRefresh) {
      const cachedScreener = screenerSmaCache.get(ticker);
      if (
        cachedScreener &&
        cachedScreener.wibDate === todayWibDate &&
        Date.now() - cachedScreener.fetchedAtMs < ttlMs
      ) {
        return { ...cachedScreener.snapshot, source: 'cache' };
      }

      // Reuse already-warm daily chart cache if available and fresh
      const cachedDailyChart = chartCache.get(`${ticker}:1d`);
      if (
        cachedDailyChart &&
        cachedDailyChart.wibDate === todayWibDate &&
        Date.now() - cachedDailyChart.fetchedAt < ttlMs &&
        cachedDailyChart.payload.candles.length > 0
      ) {
        const candles = cachedDailyChart.payload.candles;
        const closes = candles.map((c) => c.close);
        const snap = buildScreenerSnapshotFromSeries(
          ticker,
          closes,
          cachedDailyChart.payload.meta.price,
          cachedDailyChart.payload.meta.prevClose,
          candles[candles.length - 1].wibDate,
          cachedDailyChart.payload.fetchedAt,
          'cache'
        );
        if (snap) {
          screenerSmaCache.set(ticker, {
            fetchedAtMs: cachedDailyChart.fetchedAt,
            wibDate: todayWibDate,
            snapshot: snap,
          });
          return snap;
        }
      }
    }

    // Hardcoded host & validated 4-letter ticker prevents SSRF/path injection; 2y daily warms SMA 200 cleanly
    const urls = [
      `https://query1.finance.yahoo.com/v8/finance/chart/${ticker}.JK?interval=1d&range=2y`,
      `https://query2.finance.yahoo.com/v8/finance/chart/${ticker}.JK?interval=1d&range=2y`,
    ];

    try {
      let response: Response | null = null;
      for (let attempt = 0; attempt < urls.length; attempt += 1) {
        try {
          const res = await fetch(urls[attempt], {
            method: 'GET',
            headers: {
              'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
              Accept: 'application/json',
            },
            signal: AbortSignal.timeout(8000),
          });
          if (res.ok) {
            response = res;
            break;
          }
          if (attempt === 0 && (res.status === 429 || res.status >= 500)) {
            await new Promise((resolve) => setTimeout(resolve, 250));
          } else {
            response = res;
          }
        } catch {
          if (attempt === 0) {
            await new Promise((resolve) => setTimeout(resolve, 250));
          }
        }
      }

      if (!response || !response.ok) {
        const stale = screenerSmaCache.get(ticker);
        return stale ? { ...stale.snapshot, source: 'cache' } : null;
      }

      const raw = (await response.json()) as {
        chart?: {
          result?: Array<{
            meta?: {
              regularMarketPrice?: number;
              previousClose?: number;
              regularMarketDayHigh?: number;
              regularMarketDayLow?: number;
              regularMarketVolume?: number;
              regularMarketTime?: number;
            };
            timestamp?: number[];
            indicators?: {
              quote?: Array<{
                close?: Array<number | null>;
              }>;
            };
          }>;
        };
      };

      const result = raw?.chart?.result?.[0];
      const timestamps = result?.timestamp ?? [];
      const rawCloses = result?.indicators?.quote?.[0]?.close ?? [];
      if (!result || timestamps.length === 0) {
        const stale = screenerSmaCache.get(ticker);
        return stale ? { ...stale.snapshot, source: 'cache' } : null;
      }

      const meta = result.meta;
      const regPrice =
        typeof meta?.regularMarketPrice === 'number' &&
        Number.isFinite(meta.regularMarketPrice) &&
        meta.regularMarketPrice > 0
          ? meta.regularMarketPrice
          : null;
      const regWibDate =
        typeof meta?.regularMarketTime === 'number' && Number.isFinite(meta.regularMarketTime)
          ? epochToWibDate(meta.regularMarketTime)
          : null;

      const byWibDate = new Map<string, number>();
      for (let i = 0; i < timestamps.length; i += 1) {
        const ts = timestamps[i];
        if (typeof ts !== 'number' || !Number.isFinite(ts)) continue;
        const wibDate = epochToWibDate(ts);
        let closeVal = rawCloses[i];
        const isLatestBar =
          i === timestamps.length - 1 || (regWibDate !== null && wibDate === regWibDate);
        if (isLatestBar && regPrice !== null) {
          if (typeof closeVal !== 'number' || !Number.isFinite(closeVal) || closeVal <= 0) {
            closeVal = regPrice;
          }
        }
        if (typeof closeVal === 'number' && Number.isFinite(closeVal) && closeVal > 0) {
          if (regPrice !== null && regWibDate !== null && wibDate === regWibDate) {
            closeVal = regPrice;
          }
          byWibDate.set(wibDate, Number(closeVal.toFixed(2)));
        }
      }

      const sortedEntries = Array.from(byWibDate.entries()).sort((a, b) =>
        a[0].localeCompare(b[0])
      );
      if (regPrice !== null && regWibDate !== null && sortedEntries.length > 0) {
        const lastDate = sortedEntries[sortedEntries.length - 1][0];
        if (regWibDate > lastDate) {
          sortedEntries.push([regWibDate, Number(regPrice.toFixed(2))]);
        }
      }

      if (sortedEntries.length === 0) {
        const stale = screenerSmaCache.get(ticker);
        return stale ? { ...stale.snapshot, source: 'cache' } : null;
      }

      const closes = sortedEntries.map((entry) => entry[1]);
      const lastEntry = sortedEntries[sortedEntries.length - 1];
      const prevTradingDayClose =
        closes.length >= 2 ? closes[closes.length - 2] : lastEntry[1];
      const price = Math.round(regPrice ?? lastEntry[1]);
      // Note: do NOT fall back to chartPreviousClose on range=2y (it reflects the close from 2 years ago)
      const prevClose = Math.round(
        typeof meta?.previousClose === 'number' && meta.previousClose > 0
          ? meta.previousClose
          : prevTradingDayClose
      );
      const fetchedAtIso = new Date().toISOString();
      const marketTimeIso = meta?.regularMarketTime
        ? new Date(meta.regularMarketTime * 1000).toISOString()
        : fetchedAtIso;

      const snapshot = buildScreenerSnapshotFromSeries(
        ticker,
        closes,
        price,
        prevClose,
        lastEntry[0],
        fetchedAtIso,
        'live'
      );

      if (!snapshot) return null;

      if (screenerSmaCache.size > 260) {
        const oldestKey = screenerSmaCache.keys().next().value;
        if (oldestKey) screenerSmaCache.delete(oldestKey);
      }
      screenerSmaCache.set(ticker, {
        fetchedAtMs: Date.now(),
        wibDate: todayWibDate,
        snapshot,
      });

      // Keep quoteCache in sync as well
      const change = snapshot.price - snapshot.prevClose;
      quoteCache.set(ticker, {
        ticker,
        price: snapshot.price,
        prevClose: snapshot.prevClose,
        change,
        changePct: snapshot.changePct,
        dayHigh: Math.round(meta?.regularMarketDayHigh ?? snapshot.price),
        dayLow: Math.round(meta?.regularMarketDayLow ?? snapshot.price),
        volume: Math.round(meta?.regularMarketVolume ?? 0),
        marketTime: marketTimeIso,
        fetchedAt: fetchedAtIso,
        wibDate: todayWibDate,
        source: 'live',
      });
      lastMarketFeedOkAt = Date.now();

      return snapshot;
    } catch {
      const stale = screenerSmaCache.get(ticker);
      return stale ? { ...stale.snapshot, source: 'cache' } : null;
    }
  }

  app.post('/api/screener/sma', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const body = req.body as { tickers?: unknown; forceRefresh?: unknown } | undefined;
    const rawTickers = Array.isArray(body?.tickers) ? body.tickers : [];
    const uniqueValid: string[] = [];
    const seen = new Set<string>();

    for (const item of rawTickers) {
      if (typeof item !== 'string') continue;
      const clean = item.trim().toUpperCase();
      if (!IDX_TICKER_REGEX.test(clean) || seen.has(clean)) continue;
      seen.add(clean);
      uniqueValid.push(clean);
    }

    if (uniqueValid.length === 0) {
      res.status(400).json({ error: 'Daftar kode emiten (4 huruf kapital) wajib diisi.' });
      return;
    }

    const truncated = uniqueValid.length > MAX_SCREENER_TICKERS;
    const targetTickers = uniqueValid.slice(0, MAX_SCREENER_TICKERS);
    const forceRefresh = body?.forceRefresh === true;

    const { wibDate, wibTime, hour, dayOfWeek } = getWibDateAndHour();
    const isMarketHours = dayOfWeek >= 1 && dayOfWeek <= 5 && hour >= 9 && hour < 17;
    const ttlMs = isMarketHours ? 60 * 1000 : 10 * 60 * 1000;

    const results: Record<string, ScreenerSmaSnapshot> = {};
    const failed: string[] = [];

    for (let i = 0; i < targetTickers.length; i += SCREENER_CONCURRENCY) {
      const chunk = targetTickers.slice(i, i + SCREENER_CONCURRENCY);
      const settled = await Promise.all(
        chunk.map(async (ticker) => ({
          ticker,
          snapshot: await fetchScreenerSmaForTicker(ticker, forceRefresh, wibDate, ttlMs),
        }))
      );
      for (const entry of settled) {
        if (entry.snapshot) {
          results[entry.ticker] = entry.snapshot;
        } else {
          failed.push(entry.ticker);
        }
      }
    }

    res.json({
      results,
      failed,
      truncated,
      maxTickers: MAX_SCREENER_TICKERS,
      periods: SCREENER_SMA_PERIODS,
      wibDate,
      wibTime,
      fetchedAt: new Date().toISOString(),
    });
  });

  const httpServer = http.createServer(app);

  if (!IS_PROD) {
    const { createServer } = await import('vite');
    const disableHmr = process.env.DISABLE_HMR === 'true';
    const vite = await createServer({
      server: {
        middlewareMode: true,
        hmr: !disableHmr,
        ws: { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(
      express.static(distDir, {
        setHeaders: (res, filePath) => {
          const base = path.basename(filePath);
          if (
            base === 'sw.js' ||
            base === 'registerSW.js' ||
            base === 'manifest.webmanifest' ||
            base === 'index.html'
          ) {
            res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
          }
        },
      })
    );
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`BursaLog server listening on http://0.0.0.0:${PORT}`);
    // Schedule automatic daily price sync check every 30 minutes
    setInterval(() => {
      void runDailyScheduledRefreshIfNeeded();
    }, 30 * 60 * 1000);
  });
}

void startServer();
