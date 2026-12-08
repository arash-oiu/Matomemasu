import type { Emiten } from '../types';

const IDB_NAME = 'matomemasu_durable_v1';
const IDB_STORE = 'kv';
const IDB_VERSION = 1;

export const COMPACT_EMITEN_KEYS = {
  CUSTOM: 'bursalog_emitens_custom_v1',
  PRICES: 'bursalog_emiten_prices_v1',
  LEGACY: 'bursalog_emitens_v1',
} as const;

type CompactPriceTuple = [
  lastPrice: number,
  prevClose: number,
  changePct: number,
  priceUpdatedAt?: string,
  priceSource?: Emiten['priceSource'],
  marketCap?: number,
];

let idbPromise: Promise<IDBDatabase | null> | null = null;

function openDurableDb(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) {
    return Promise.resolve(null);
  }
  if (!idbPromise) {
    idbPromise = new Promise((resolve) => {
      let settled = false;
      const finish = (db: IDBDatabase | null) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        resolve(db);
      };
      const timer = window.setTimeout(() => finish(null), 1500);
      try {
        const req = window.indexedDB.open(IDB_NAME, IDB_VERSION);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(IDB_STORE)) {
            db.createObjectStore(IDB_STORE);
          }
        };
        req.onsuccess = () => finish(req.result);
        req.onerror = () => finish(null);
        req.onblocked = () => finish(null);
      } catch {
        finish(null);
      }
    });
  }
  return idbPromise;
}

export async function mirrorToIndexedDb(key: string, value: unknown): Promise<void> {
  try {
    const db = await openDurableDb();
    if (!db) return;
    await new Promise<void>((resolve) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put({ value, updatedAt: Date.now() }, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
    });
  } catch {
    // Ignore IDB errors (e.g. private mode restrictions)
  }
}

export async function readFromIndexedDb<T>(key: string): Promise<T | undefined> {
  try {
    const db = await openDurableDb();
    if (!db) return undefined;
    return await new Promise<T | undefined>((resolve) => {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get(key);
      req.onsuccess = () => {
        const record = req.result as { value?: T; updatedAt?: number } | undefined;
        resolve(record && 'value' in record ? record.value : undefined);
      };
      req.onerror = () => resolve(undefined);
    });
  } catch {
    return undefined;
  }
}

export function hasLocalStorageKey(key: string): boolean {
  try {
    return window.localStorage.getItem(key) !== null;
  } catch {
    return false;
  }
}

export function readStorage<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (raw === null) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

/**
 * Synchronously writes JSON to localStorage with automatic QuotaExceededError recovery
 * (evicting bulky non-critical price caches first) and optionally mirrors critical user
 * data to IndexedDB so trades & settings survive browser storage pressure.
 */
export function writeStorage<T>(
  key: string,
  value: T,
  options: { mirrorIdb?: boolean } = {}
): boolean {
  const serialized = JSON.stringify(value);
  let ok = false;

  try {
    window.localStorage.setItem(key, serialized);
    ok = true;
  } catch {
    // Attempt automatic quota recovery by removing bulky replaceable emiten caches
    try {
      window.localStorage.removeItem(COMPACT_EMITEN_KEYS.LEGACY);
      if (key !== COMPACT_EMITEN_KEYS.PRICES) {
        window.localStorage.removeItem(COMPACT_EMITEN_KEYS.PRICES);
      }
      window.localStorage.setItem(key, serialized);
      ok = true;
    } catch {
      ok = false;
    }
  }

  if (options.mirrorIdb) {
    void mirrorToIndexedDb(key, value);
  }

  return ok;
}

/**
 * Loads emitens by merging built-in IDX emitens with compact persisted custom emitens
 * and cached live prices (seamlessly migrating legacy full-list bursalog_emitens_v1).
 */
export function loadStoredEmitens(baseEmitens: Emiten[]): Emiten[] {
  const baseMap = new Map<string, Emiten>();
  for (const e of baseEmitens) {
    baseMap.set(e.ticker, e);
  }

  const hasCompact =
    hasLocalStorageKey(COMPACT_EMITEN_KEYS.CUSTOM) ||
    hasLocalStorageKey(COMPACT_EMITEN_KEYS.PRICES);

  if (hasCompact) {
    const customList = readStorage<Emiten[]>(COMPACT_EMITEN_KEYS.CUSTOM, []);
    const priceMap = readStorage<Record<string, CompactPriceTuple>>(
      COMPACT_EMITEN_KEYS.PRICES,
      {}
    );

    const map = new Map<string, Emiten>(baseMap);

    for (const c of customList) {
      if (!c || typeof c.ticker !== 'string') continue;
      const ticker = c.ticker.toUpperCase();
      const base = map.get(ticker);
      map.set(ticker, {
        ...base,
        ...c,
        ticker,
        marketCap: c.marketCap ?? base?.marketCap,
      });
    }

    for (const [ticker, tuple] of Object.entries(priceMap)) {
      const existing = map.get(ticker);
      if (!existing || !Array.isArray(tuple) || tuple.length < 3) continue;
      const [lastPrice, prevClose, changePct, priceUpdatedAt, priceSource, marketCap] = tuple;
      if (Number.isFinite(lastPrice) && lastPrice > 0) {
        map.set(ticker, {
          ...existing,
          lastPrice,
          prevClose: Number.isFinite(prevClose) && prevClose > 0 ? prevClose : existing.prevClose,
          changePct: Number.isFinite(changePct) ? changePct : existing.changePct,
          priceUpdatedAt: priceUpdatedAt ?? existing.priceUpdatedAt,
          priceSource: priceSource ?? existing.priceSource,
          marketCap: marketCap ?? existing.marketCap,
        });
      }
    }

    // Free up bloated legacy key if it still lingers
    try {
      window.localStorage.removeItem(COMPACT_EMITEN_KEYS.LEGACY);
    } catch {
      // ignore
    }

    return Array.from(map.values()).sort((a, b) => a.ticker.localeCompare(b.ticker));
  }

  // Migrate legacy full emiten list if present
  const legacySaved = readStorage<Emiten[] | null>(COMPACT_EMITEN_KEYS.LEGACY, null);
  if (!legacySaved || legacySaved.length === 0) {
    return baseEmitens;
  }

  const map = new Map<string, Emiten>(baseMap);
  for (const s of legacySaved) {
    if (!s || typeof s.ticker !== 'string') continue;
    const base = map.get(s.ticker);
    map.set(s.ticker, {
      ...s,
      marketCap: s.marketCap ?? base?.marketCap,
      board:
        !s.isCustom && base?.board === 'Pemantauan Khusus'
          ? 'Pemantauan Khusus'
          : s.board,
      sector:
        !s.isCustom && s.sector === 'Perindustrian' && base && base.sector !== 'Perindustrian'
          ? base.sector
          : s.sector,
      subsector:
        !s.isCustom && s.sector === 'Perindustrian' && base && base.sector !== 'Perindustrian'
          ? base.subsector
          : s.subsector,
    });
  }

  const merged = Array.from(map.values()).sort((a, b) => a.ticker.localeCompare(b.ticker));
  // Immediately migrate to compact format and reclaim ~400KB of localStorage quota
  saveCompactEmitens(merged, baseEmitens);
  return merged;
}

/**
 * Persists only custom/metadata-edited emitens and delta live prices (~90% smaller than
 * serializing all 976+ static IDX stocks), preventing localStorage quota exhaustion.
 */
export function saveCompactEmitens(emitens: Emiten[], baseEmitens: Emiten[]): void {
  const baseMap = new Map<string, Emiten>();
  for (const e of baseEmitens) {
    baseMap.set(e.ticker, e);
  }

  const customOrModified: Emiten[] = [];
  const priceDeltas: Record<string, CompactPriceTuple> = {};

  for (const em of emitens) {
    const base = baseMap.get(em.ticker);
    if (
      !base ||
      em.isCustom ||
      em.name !== base.name ||
      em.sector !== base.sector ||
      em.subsector !== base.subsector ||
      em.group !== base.group ||
      em.board !== base.board
    ) {
      customOrModified.push(em);
    }

    if (
      !base ||
      em.lastPrice !== base.lastPrice ||
      em.prevClose !== base.prevClose ||
      em.changePct !== base.changePct ||
      em.priceUpdatedAt !== base.priceUpdatedAt ||
      (em.marketCap !== undefined && em.marketCap !== base.marketCap)
    ) {
      priceDeltas[em.ticker] = [
        em.lastPrice,
        em.prevClose,
        em.changePct,
        em.priceUpdatedAt,
        em.priceSource,
        em.marketCap,
      ];
    }
  }

  try {
    window.localStorage.removeItem(COMPACT_EMITEN_KEYS.LEGACY);
  } catch {
    // ignore
  }
  writeStorage(COMPACT_EMITEN_KEYS.CUSTOM, customOrModified, { mirrorIdb: true });
  writeStorage(COMPACT_EMITEN_KEYS.PRICES, priceDeltas);
}
