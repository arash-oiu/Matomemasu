import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpDown,
  BellRing,
  CandlestickChart,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Layers,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Settings2,
  SlidersHorizontal,
  Trash2,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import type {
  DailyWatchlist,
  Emiten,
  StockUniverseCategory,
  WatchlistCategory,
} from '../types';
import { useLanguage } from '../contexts/LanguageContext';
import { EmitenLogo } from './EmitenLogo';
import {
  getPriorityMeta,
  getPriorityOrder,
  normalizeWatchlistCategory,
  PRIORITY_TIERS,
} from '../utils/watchlistPriority';
import {
  SMA_PERIODS,
  SMA_STYLE_META,
  type SmaPeriod,
} from '../utils/chartIndicators';

export const SCREENER_SMA_PERIODS = [3, 5, 10, 15, 20, 30, 50, 60, 100, 200] as const;
export type ScreenerSmaPeriod = (typeof SCREENER_SMA_PERIODS)[number];

export const FOUR_HORSEMEN_PERIODS: readonly ScreenerSmaPeriod[] = [3, 5, 10, 20] as const;
export const THREE_MUSKETEERS_PERIODS: readonly ScreenerSmaPeriod[] = [60, 100, 200] as const;
export const CORE_SMA_COLUMNS: readonly ScreenerSmaPeriod[] = [3, 5, 10, 20, 60, 100, 200] as const;
const PAGE_SIZE_OPTIONS = [20, 50, 100] as const;

export interface ScreenerRsiDivergence {
  type: 'bullish' | 'bearish';
  startDate: string;
  endDate: string;
  startPrice: number;
  endPrice: number;
  startRsi: number;
  endRsi: number;
  barsAgo: number;
  confirmedBarsAgo: number;
}

export interface ScreenerSmaSnapshot {
  ticker: string;
  price: number;
  prevClose: number;
  changePct: number;
  prevCandleClose: number | null;
  wibDate: string;
  barsCount: number;
  smas: Record<number, number | null>;
  prevSmas: Record<number, number | null>;
  rsi14?: number | null;
  prevRsi14?: number | null;
  rsiDivergence?: ScreenerRsiDivergence | null;
  fetchedAt: string;
  source: 'live' | 'cache';
}

type RsiPresetMode =
  | 'none'
  | 'oversold'
  | 'rebound'
  | 'bullish'
  | 'overbought'
  | 'bull_div'
  | 'bear_div'
  | 'any_div'
  | 'custom';

type SmaOperand = { kind: 'price' } | { kind: 'sma'; period: ScreenerSmaPeriod };
type SmaOperator = 'gte' | 'gt' | 'lte' | 'lt' | 'cross_up' | 'cross_down' | 'near';

interface SmaRule {
  id: string;
  left: SmaOperand;
  operator: SmaOperator;
  rightPeriod: ScreenerSmaPeriod;
  nearPct: number;
}

const DEFAULT_MAGNET_PERIODS: Record<SmaPeriod, boolean> = {
  3: false,
  5: false,
  10: false,
  20: true,
  60: false,
  100: false,
  200: false,
};

type SortKey =
  | 'horsemen'
  | 'magnet'
  | 'ticker'
  | 'priority'
  | 'price'
  | 'rsi'
  | 'divergence'
  | 'sma3'
  | 'sma5'
  | 'sma10'
  | 'sma20'
  | 'sma60'
  | 'sma100'
  | 'sma200';
type SortDirection = 'asc' | 'desc';

interface ScreeningViewProps {
  emitens: Emiten[];
  stockUniverse: StockUniverseCategory[];
  dailyWatchlists: DailyWatchlist[];
  onOpenChart: (ticker: string) => void;
  onSyncTickerPriority: (ticker: string, category: WatchlistCategory) => void;
  onOpenStockverse: () => void;
  onNotify?: (message: string) => void;
}

interface StockverseTickerMeta {
  ticker: string;
  name: string;
  sector: string;
  priority: WatchlistCategory;
  universeNames: string[];
}

function evaluateSmaRule(snap: ScreenerSmaSnapshot, rule: SmaRule): boolean {
  const rightVal = snap.smas[rule.rightPeriod] ?? null;
  if (rightVal === null || rightVal <= 0) return false;

  const leftVal =
    rule.left.kind === 'price' ? snap.price : (snap.smas[rule.left.period] ?? null);
  if (leftVal === null || leftVal <= 0) return false;

  if (rule.operator === 'gte') {
    return leftVal >= rightVal;
  }
  if (rule.operator === 'gt') {
    return leftVal > rightVal;
  }
  if (rule.operator === 'lte') {
    return leftVal <= rightVal;
  }
  if (rule.operator === 'lt') {
    return leftVal < rightVal;
  }
  if (rule.operator === 'near') {
    const tol = Number.isFinite(rule.nearPct) && rule.nearPct > 0 ? rule.nearPct : 2.5;
    const diffPct = Math.abs(((leftVal - rightVal) / rightVal) * 100);
    return diffPct <= tol;
  }

  const prevRight = snap.prevSmas[rule.rightPeriod] ?? null;
  const prevLeft =
    rule.left.kind === 'price'
      ? snap.prevCandleClose
      : (snap.prevSmas[rule.left.period] ?? null);
  if (prevLeft === null || prevRight === null) return false;

  if (rule.operator === 'cross_up') {
    return prevLeft <= prevRight && leftVal > rightVal;
  }
  return prevLeft >= prevRight && leftVal < rightVal;
}

function matchesFourHorsemen(snap: ScreenerSmaSnapshot | null): boolean {
  if (!snap) return false;
  return FOUR_HORSEMEN_PERIODS.every((period) => {
    const smaVal = snap.smas[period];
    return typeof smaVal === 'number' && smaVal > 0 && snap.price >= smaVal;
  });
}

function isPerfectFourHorsemenOrder(snap: ScreenerSmaSnapshot | null): boolean {
  if (!snap || !matchesFourHorsemen(snap)) return false;
  const s3 = snap.smas[3] ?? 0;
  const s5 = snap.smas[5] ?? 0;
  const s10 = snap.smas[10] ?? 0;
  const s20 = snap.smas[20] ?? 0;
  return snap.price >= s3 && s3 >= s5 && s5 >= s10 && s10 >= s20;
}

/**
 * Ranks how closely a stock matches the 4Horsemen alignment:
 * 1) Count of Price >= SMA [3, 5, 10, 20] (0..4)
 * 2) Stacked bullish order pairs: (s3 >= s5) + (s5 >= s10) + (s10 >= s20) (0..3)
 * 3) Average % distance above the 4 SMAs
 */
function getFourHorsemenFitScore(snap: ScreenerSmaSnapshot | null): number {
  if (!snap) return -1e6;
  const s3 = snap.smas[3];
  const s5 = snap.smas[5];
  const s10 = snap.smas[10];
  const s20 = snap.smas[20];
  if (
    typeof s3 !== 'number' ||
    typeof s5 !== 'number' ||
    typeof s10 !== 'number' ||
    typeof s20 !== 'number'
  ) {
    return -1e5;
  }

  let priceAboveCount = 0;
  let totalDistPct = 0;
  for (const smaVal of [s3, s5, s10, s20]) {
    if (snap.price >= smaVal) priceAboveCount += 1;
    if (smaVal > 0) totalDistPct += ((snap.price - smaVal) / smaVal) * 100;
  }

  let stackOrderCount = 0;
  if (s3 >= s5) stackOrderCount += 1;
  if (s5 >= s10) stackOrderCount += 1;
  if (s10 >= s20) stackOrderCount += 1;

  const avgDistPct = totalDistPct / 4;
  return priceAboveCount * 10000 + stackOrderCount * 1000 + avgDistPct;
}

function matchesThreeMusketeers(snap: ScreenerSmaSnapshot | null): boolean {
  if (!snap) return false;
  return THREE_MUSKETEERS_PERIODS.every((period) => {
    const smaVal = snap.smas[period];
    return typeof smaVal === 'number' && smaVal > 0 && snap.price > smaVal;
  });
}

function isPerfectThreeMusketeersOrder(snap: ScreenerSmaSnapshot | null): boolean {
  if (!snap || !matchesThreeMusketeers(snap)) return false;
  const s60 = snap.smas[60] ?? 0;
  const s100 = snap.smas[100] ?? 0;
  const s200 = snap.smas[200] ?? 0;
  return snap.price > s60 && s60 > s100 && s100 > s200;
}

function getThreeMusketeersFitScore(snap: ScreenerSmaSnapshot | null): number {
  if (!snap) return -1e6;
  const s60 = snap.smas[60];
  const s100 = snap.smas[100];
  const s200 = snap.smas[200];
  if (
    typeof s60 !== 'number' ||
    typeof s100 !== 'number' ||
    typeof s200 !== 'number'
  ) {
    return -1e5;
  }

  let priceAboveCount = 0;
  let totalDistPct = 0;
  for (const smaVal of [s60, s100, s200]) {
    if (snap.price > smaVal) priceAboveCount += 1;
    if (smaVal > 0) totalDistPct += ((snap.price - smaVal) / smaVal) * 100;
  }

  let stackOrderCount = 0;
  if (s60 > s100) stackOrderCount += 1;
  if (s100 > s200) stackOrderCount += 1;

  const avgDistPct = totalDistPct / 3;
  return priceAboveCount * 10000 + stackOrderCount * 1000 + avgDistPct;
}

function getSmaDistancePct(price: number, smaVal: number | null): number | null {
  if (smaVal === null || smaVal <= 0 || !Number.isFinite(price) || price <= 0) return null;
  return ((price - smaVal) / smaVal) * 100;
}

function getMagnetTargetPeriods(selected: Record<SmaPeriod, boolean>): SmaPeriod[] {
  return SMA_PERIODS.filter((p) => selected[p]);
}

function getMagnetMetrics(
  snap: ScreenerSmaSnapshot | null,
  tolerancePct: number,
  selectedPeriods: Record<SmaPeriod, boolean>
): {
  matched: boolean;
  withinCount: number;
  requiredCount: number;
  validCount: number;
  avgAbsDistPct: number | null;
} {
  const periods = getMagnetTargetPeriods(selectedPeriods);
  const requiredCount = periods.length;

  if (!snap || requiredCount === 0) {
    return {
      matched: false,
      withinCount: 0,
      requiredCount,
      validCount: 0,
      avgAbsDistPct: null,
    };
  }

  const absDistances: number[] = [];
  let withinCount = 0;

  for (const period of periods) {
    const dist = getSmaDistancePct(snap.price, snap.smas[period] ?? null);
    if (dist !== null) {
      const absDist = Math.abs(dist);
      absDistances.push(absDist);
      if (absDist <= tolerancePct) {
        withinCount += 1;
      }
    }
  }

  const validCount = absDistances.length;
  if (validCount === 0) {
    return {
      matched: false,
      withinCount: 0,
      requiredCount,
      validCount: 0,
      avgAbsDistPct: null,
    };
  }

  const matched = validCount === requiredCount && withinCount === requiredCount;
  const avgAbsDistPct = absDistances.reduce((sum, v) => sum + v, 0) / absDistances.length;

  return {
    matched,
    withinCount,
    requiredCount,
    validCount,
    avgAbsDistPct,
  };
}

function getMagnetFitScore(
  snap: ScreenerSmaSnapshot | null,
  tolerancePct: number,
  selectedPeriods: Record<SmaPeriod, boolean>
): number {
  if (!snap) return -1e6;
  const metrics = getMagnetMetrics(snap, tolerancePct, selectedPeriods);
  if (metrics.avgAbsDistPct === null) return -1e5;
  return metrics.withinCount * 10000 - metrics.avgAbsDistPct * 100;
}

function matchesRsiPreset(
  snap: ScreenerSmaSnapshot | null,
  mode: RsiPresetMode,
  customMin: number,
  customMax: number
): boolean {
  if (mode === 'none') return true;
  if (!snap) return false;
  if (mode === 'bull_div') return snap.rsiDivergence?.type === 'bullish';
  if (mode === 'bear_div') return snap.rsiDivergence?.type === 'bearish';
  if (mode === 'any_div') return Boolean(snap.rsiDivergence);

  if (typeof snap.rsi14 !== 'number' || !Number.isFinite(snap.rsi14)) return false;
  const rsi = snap.rsi14;
  switch (mode) {
    case 'oversold':
      return rsi <= 30;
    case 'rebound': {
      const prev = snap.prevRsi14;
      return typeof prev === 'number' && Number.isFinite(prev) && prev <= 30 && rsi > 30;
    }
    case 'bullish':
      return rsi >= 50 && rsi <= 70;
    case 'overbought':
      return rsi >= 70;
    case 'custom': {
      const low = Math.min(customMin, customMax);
      const high = Math.max(customMin, customMax);
      return rsi >= low && rsi <= high;
    }
    default:
      return true;
  }
}

function getDivergenceSortScore(snap: ScreenerSmaSnapshot | null): number {
  const div = snap?.rsiDivergence;
  if (!div) return -1000;
  const base = div.type === 'bullish' ? 2000 : 1000;
  return base - div.confirmedBarsAgo * 10;
}

function formatPriceId(val: number | null): string {
  if (val === null || !Number.isFinite(val)) return '—';
  return `Rp ${Math.round(val).toLocaleString('id-ID')}`;
}

function formatSmaNumber(val: number | null): string {
  if (val === null || !Number.isFinite(val)) return '—';
  if (val >= 1000) {
    return Math.round(val).toLocaleString('id-ID');
  }
  return val.toLocaleString('id-ID', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 1,
  });
}

function formatSignedPct(val: number | null): string {
  if (val === null || !Number.isFinite(val)) return '—';
  const sign = val > 0 ? '+' : '';
  return `${sign}${val.toFixed(2)}%`;
}

export const ScreeningView: React.FC<ScreeningViewProps> = ({
  emitens,
  stockUniverse,
  dailyWatchlists,
  onOpenChart,
  onSyncTickerPriority,
  onOpenStockverse,
  onNotify,
}) => {
  const { tr } = useLanguage();

  const [selectedUniverseId, setSelectedUniverseId] = useState<string>('ALL');
  const [priorityFilter, setPriorityFilter] = useState<'ALL' | WatchlistCategory>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [fourHorsemenEnabled, setFourHorsemenEnabled] = useState<boolean>(false);
  const [threeMusketeersEnabled, setThreeMusketeersEnabled] = useState<boolean>(false);
  const [smaMagnetEnabled, setSmaMagnetEnabled] = useState<boolean>(false);
  const [magnetTolerancePct, setMagnetTolerancePct] = useState<number>(3);
  const [magnetPeriods, setMagnetPeriods] = useState<Record<SmaPeriod, boolean>>(
    DEFAULT_MAGNET_PERIODS
  );
  const [rsiPreset, setRsiPreset] = useState<RsiPresetMode>('none');
  const [rsiCustomMin, setRsiCustomMin] = useState<number>(35);
  const [rsiCustomMax, setRsiCustomMax] = useState<number>(55);
  const [rsiOptionsOpen, setRsiOptionsOpen] = useState(false);
  const [rules, setRules] = useState<SmaRule[]>([]);
  const [sortKey, setSortKey] = useState<SortKey>('priority');
  const [sortDir, setSortDir] = useState<SortDirection>('asc');
  const [pageSize, setPageSize] = useState<number>(20);
  const [currentPage, setCurrentPage] = useState(1);

  const [snapshotsByTicker, setSnapshotsByTicker] = useState<
    Record<string, ScreenerSmaSnapshot>
  >({});
  const snapshotsRef = useRef<Record<string, ScreenerSmaSnapshot>>({});
  snapshotsRef.current = snapshotsByTicker;

  const [isScanning, setIsScanning] = useState(false);
  const [scanProgress, setScanProgress] = useState<{ done: number; total: number } | null>(null);
  const scanRunIdRef = useRef(0);
  const [scanError, setScanError] = useState<string | null>(null);
  const [failedTickers, setFailedTickers] = useState<string[]>([]);
  const [lastUpdatedLabel, setLastUpdatedLabel] = useState<string | null>(null);
  const [truncatedNotice, setTruncatedNotice] = useState(false);
  const [smaOptionsOpen, setSmaOptionsOpen] = useState(false);

  const emitenLookup = useMemo(() => {
    const map = new Map<string, Emiten>();
    for (const em of emitens) {
      map.set(em.ticker.trim().toUpperCase(), em);
    }
    return map;
  }, [emitens]);

  useEffect(() => {
    if (
      selectedUniverseId !== 'ALL' &&
      !stockUniverse.some((cat) => cat.id === selectedUniverseId)
    ) {
      setSelectedUniverseId('ALL');
    }
  }, [selectedUniverseId, stockUniverse]);

  const universeTickersMeta = useMemo<StockverseTickerMeta[]>(() => {
    const categoriesToUse =
      selectedUniverseId === 'ALL'
        ? stockUniverse
        : stockUniverse.filter((cat) => cat.id === selectedUniverseId);

    const priorityFallbackMap = new Map<string, WatchlistCategory>();
    for (const wl of dailyWatchlists) {
      for (const item of wl.items) {
        const clean = item.ticker.trim().toUpperCase();
        if (!priorityFallbackMap.has(clean)) {
          priorityFallbackMap.set(clean, normalizeWatchlistCategory(item.category));
        }
      }
    }

    const byTicker = new Map<string, StockverseTickerMeta>();
    for (const cat of categoriesToUse) {
      for (const item of cat.items) {
        const ticker = item.ticker.trim().toUpperCase();
        if (!/^[A-Z]{4}$/.test(ticker)) continue;
        const itemPriority = normalizeWatchlistCategory(
          item.category ?? priorityFallbackMap.get(ticker) ?? 'B'
        );
        const existing = byTicker.get(ticker);
        if (existing) {
          if (!existing.universeNames.includes(cat.name)) {
            existing.universeNames.push(cat.name);
          }
          if (getPriorityOrder(itemPriority) < getPriorityOrder(existing.priority)) {
            existing.priority = itemPriority;
          }
        } else {
          const em = emitenLookup.get(ticker);
          byTicker.set(ticker, {
            ticker,
            name: em?.name ?? ticker,
            sector: em?.sector ?? '-',
            priority: itemPriority,
            universeNames: [cat.name],
          });
        }
      }
    }

    return Array.from(byTicker.values());
  }, [selectedUniverseId, stockUniverse, dailyWatchlists, emitenLookup]);

  const universeTickersList = useMemo(
    () => universeTickersMeta.map((m) => m.ticker),
    [universeTickersMeta]
  );

  const runSmaScan = useCallback(
    async (tickersToScan: string[], forceRefresh: boolean) => {
      if (tickersToScan.length === 0) return;
      const runId = ++scanRunIdRef.current;
      const CHUNK_SIZE = 20;

      setIsScanning(true);
      setScanError(null);
      setFailedTickers([]);
      setTruncatedNotice(false);
      setScanProgress({ done: 0, total: tickersToScan.length });

      let totalLoaded = 0;
      const aggregatedFailed: string[] = [];

      try {
        for (let i = 0; i < tickersToScan.length; i += CHUNK_SIZE) {
          if (scanRunIdRef.current !== runId) return;
          const chunk = tickersToScan.slice(i, i + CHUNK_SIZE);

          const res = await fetch('/api/screener/sma', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              tickers: chunk,
              forceRefresh,
            }),
          });

          if (!res.ok) {
            const errPayload = (await res.json().catch(() => null)) as { error?: string } | null;
            throw new Error(
              errPayload?.error ||
                tr('Gagal memuat data SMA dari server.', 'Failed to fetch SMA data from server.')
            );
          }

          const payload = (await res.json()) as {
            results?: Record<string, ScreenerSmaSnapshot>;
            failed?: string[];
            truncated?: boolean;
            wibTime?: string;
          };

          if (scanRunIdRef.current !== runId) return;

          if (payload.results) {
            totalLoaded += Object.keys(payload.results).length;
            setSnapshotsByTicker((prev) => ({
              ...prev,
              ...payload.results,
            }));
          }
          if (Array.isArray(payload.failed) && payload.failed.length > 0) {
            aggregatedFailed.push(...payload.failed);
            setFailedTickers([...aggregatedFailed]);
          }
          if (payload.truncated) {
            setTruncatedNotice(true);
          }
          if (payload.wibTime) {
            setLastUpdatedLabel(payload.wibTime);
          }
          setScanProgress({
            done: Math.min(i + chunk.length, tickersToScan.length),
            total: tickersToScan.length,
          });
        }

        if (forceRefresh && onNotify && scanRunIdRef.current === runId) {
          onNotify(
            tr(
              `Data SMA diperbarui untuk ${totalLoaded} emiten Stockverse.`,
              `SMA data updated for ${totalLoaded} Stockverse stocks.`
            )
          );
        }
      } catch (err) {
        if (scanRunIdRef.current !== runId) return;
        const msg =
          err instanceof Error
            ? err.message
            : tr('Gagal terhubung ke layanan data pasar.', 'Failed to connect to market data service.');
        setScanError(msg);
      } finally {
        if (scanRunIdRef.current === runId) {
          setIsScanning(false);
          setScanProgress(null);
        }
      }
    },
    [onNotify, tr]
  );

  useEffect(() => {
    if (universeTickersList.length === 0) return;
    const missing = universeTickersList.filter((t) => {
      const snap = snapshotsRef.current[t];
      if (!snap) return true;
      return (
        !Object.prototype.hasOwnProperty.call(snap.smas, 60) ||
        !Object.prototype.hasOwnProperty.call(snap, 'rsi14') ||
        !Object.prototype.hasOwnProperty.call(snap, 'rsiDivergence')
      );
    });
    if (missing.length > 0) {
      void runSmaScan(missing, false);
    }
  }, [universeTickersList, runSmaScan]);

  const handleToggleFourHorsemen = () => {
    setFourHorsemenEnabled((prev) => {
      const next = !prev;
      if (next) {
        setSortKey('horsemen');
        setSortDir('desc');
      } else if (!threeMusketeersEnabled && sortKey === 'horsemen') {
        if (smaMagnetEnabled) {
          setSortKey('magnet');
          setSortDir('desc');
        } else {
          setSortKey('priority');
          setSortDir('asc');
        }
      }
      return next;
    });
  };

  const handleToggleThreeMusketeers = () => {
    setThreeMusketeersEnabled((prev) => {
      const next = !prev;
      if (next) {
        setSortKey('horsemen');
        setSortDir('desc');
      } else if (!fourHorsemenEnabled && sortKey === 'horsemen') {
        if (smaMagnetEnabled) {
          setSortKey('magnet');
          setSortDir('desc');
        } else {
          setSortKey('priority');
          setSortDir('asc');
        }
      }
      return next;
    });
  };

  const enabledMagnetPeriods = useMemo(
    () => getMagnetTargetPeriods(magnetPeriods),
    [magnetPeriods]
  );
  const allMagnetPeriodsSelected = enabledMagnetPeriods.length === SMA_PERIODS.length;

  const handleToggleMagnetPeriod = (period: SmaPeriod) => {
    setMagnetPeriods((prev) => ({ ...prev, [period]: !prev[period] }));
  };

  const handleToggleAllMagnetPeriods = () => {
    const nextVal = !allMagnetPeriodsSelected;
    setMagnetPeriods({
      3: nextVal,
      5: nextVal,
      10: nextVal,
      20: nextVal,
      60: nextVal,
      100: nextVal,
      200: nextVal,
    });
  };

  const handleToggleSmaMagnet = () => {
    setSmaMagnetEnabled((prev) => {
      const next = !prev;
      if (next) {
        if (!fourHorsemenEnabled && !threeMusketeersEnabled) {
          setSortKey('magnet');
          setSortDir('desc');
        }
      } else if (sortKey === 'magnet') {
        if (fourHorsemenEnabled || threeMusketeersEnabled) {
          setSortKey('horsemen');
          setSortDir('desc');
        } else {
          setSortKey('priority');
          setSortDir('asc');
        }
      }
      return next;
    });
  };

  const handleToggleRsiPreset = (mode: Exclude<RsiPresetMode, 'none'>) => {
    setRsiPreset((prev) => {
      const next: RsiPresetMode = prev === mode ? 'none' : mode;
      if (next !== 'none') {
        if (!fourHorsemenEnabled && !threeMusketeersEnabled && !smaMagnetEnabled) {
          if (next === 'bull_div' || next === 'bear_div' || next === 'any_div') {
            setSortKey('divergence');
            setSortDir('desc');
          } else {
            setSortKey('rsi');
            setSortDir(next === 'oversold' || next === 'rebound' ? 'asc' : 'desc');
          }
        }
      } else if (sortKey === 'rsi' || sortKey === 'divergence') {
        if (fourHorsemenEnabled || threeMusketeersEnabled) {
          setSortKey('horsemen');
          setSortDir('desc');
        } else if (smaMagnetEnabled) {
          setSortKey('magnet');
          setSortDir('desc');
        } else {
          setSortKey('priority');
          setSortDir('asc');
        }
      }
      return next;
    });
  };

  const handleAddRule = () => {
    setRules((prev) => [
      ...prev,
      {
        id: `rule-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        left: { kind: 'price' },
        operator: 'gte',
        rightPeriod: 20,
        nearPct: 2.5,
      },
    ]);
  };

  const handleUpdateRule = (ruleId: string, patch: Partial<SmaRule>) => {
    setRules((prev) => prev.map((r) => (r.id === ruleId ? { ...r, ...patch } : r)));
  };

  const handleRemoveRule = (ruleId: string) => {
    setRules((prev) => prev.filter((r) => r.id !== ruleId));
  };

  // Extra SMA periods referenced in custom rules beyond core [3, 5, 10, 20, 60, 100, 200]
  const extraRulePeriods = useMemo<ScreenerSmaPeriod[]>(() => {
    const extra = new Set<ScreenerSmaPeriod>();
    for (const r of rules) {
      if (r.left.kind === 'sma' && !CORE_SMA_COLUMNS.includes(r.left.period)) {
        extra.add(r.left.period);
      }
      if (!CORE_SMA_COLUMNS.includes(r.rightPeriod)) {
        extra.add(r.rightPeriod);
      }
    }
    return Array.from(extra).sort((a, b) => a - b);
  }, [rules]);

  // Summary metrics across selected Stockverse scope
  const summaryStats = useMemo(() => {
    let loaded = 0;
    let horsemenCount = 0;
    let musketeersCount = 0;
    const bullDivTickers: Array<{ ticker: string; div: ScreenerRsiDivergence }> = [];
    const bearDivTickers: Array<{ ticker: string; div: ScreenerRsiDivergence }> = [];
    for (const meta of universeTickersMeta) {
      const snap = snapshotsByTicker[meta.ticker];
      if (!snap) continue;
      loaded += 1;
      if (matchesFourHorsemen(snap)) horsemenCount += 1;
      if (matchesThreeMusketeers(snap)) musketeersCount += 1;
      if (snap.rsiDivergence?.type === 'bullish') {
        bullDivTickers.push({ ticker: meta.ticker, div: snap.rsiDivergence });
      } else if (snap.rsiDivergence?.type === 'bearish') {
        bearDivTickers.push({ ticker: meta.ticker, div: snap.rsiDivergence });
      }
    }
    const sortDivList = (
      a: { ticker: string; div: ScreenerRsiDivergence },
      b: { ticker: string; div: ScreenerRsiDivergence }
    ) => {
      if (a.div.confirmedBarsAgo !== b.div.confirmedBarsAgo) {
        return a.div.confirmedBarsAgo - b.div.confirmedBarsAgo;
      }
      return a.ticker.localeCompare(b.ticker);
    };
    bullDivTickers.sort(sortDivList);
    bearDivTickers.sort(sortDivList);
    return {
      totalScope: universeTickersMeta.length,
      loaded,
      horsemenCount,
      musketeersCount,
      bullDivTickers,
      bearDivTickers,
    };
  }, [universeTickersMeta, snapshotsByTicker]);

  // Filter & sort rows
  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    const matched = universeTickersMeta
      .filter((meta) => {
        if (priorityFilter !== 'ALL' && meta.priority !== priorityFilter) return false;
        if (
          q &&
          !meta.ticker.toLowerCase().includes(q) &&
          !meta.name.toLowerCase().includes(q)
        ) {
          return false;
        }
        const snap = snapshotsByTicker[meta.ticker] ?? null;

        if (fourHorsemenEnabled && !matchesFourHorsemen(snap)) {
          return false;
        }
        if (threeMusketeersEnabled && !matchesThreeMusketeers(snap)) {
          return false;
        }
        if (
          smaMagnetEnabled &&
          !getMagnetMetrics(snap, magnetTolerancePct, magnetPeriods).matched
        ) {
          return false;
        }
        if (rsiPreset !== 'none' && !matchesRsiPreset(snap, rsiPreset, rsiCustomMin, rsiCustomMax)) {
          return false;
        }
        if (rules.length > 0) {
          if (!snap) return false;
          if (!rules.every((rule) => evaluateSmaRule(snap, rule))) return false;
        }
        return true;
      })
      .map((meta) => ({
        meta,
        snap: snapshotsByTicker[meta.ticker] ?? null,
      }));

    matched.sort((a, b) => {
      const dir = sortDir === 'asc' ? 1 : -1;
      switch (sortKey) {
        case 'horsemen': {
          const getScore = (snap: ScreenerSmaSnapshot | null) => {
            if (fourHorsemenEnabled && threeMusketeersEnabled) {
              return getFourHorsemenFitScore(snap) + getThreeMusketeersFitScore(snap);
            }
            if (threeMusketeersEnabled) {
              return getThreeMusketeersFitScore(snap);
            }
            return getFourHorsemenFitScore(snap);
          };
          const sa = getScore(a.snap);
          const sb = getScore(b.snap);
          if (sa !== sb) return (sa - sb) * dir;
          return getPriorityOrder(a.meta.priority) - getPriorityOrder(b.meta.priority);
        }
        case 'magnet': {
          const sa = getMagnetFitScore(a.snap, magnetTolerancePct, magnetPeriods);
          const sb = getMagnetFitScore(b.snap, magnetTolerancePct, magnetPeriods);
          if (sa !== sb) return (sa - sb) * dir;
          return getPriorityOrder(a.meta.priority) - getPriorityOrder(b.meta.priority);
        }
        case 'ticker':
          return a.meta.ticker.localeCompare(b.meta.ticker) * dir;
        case 'priority': {
          const cmp = getPriorityOrder(a.meta.priority) - getPriorityOrder(b.meta.priority);
          return cmp !== 0 ? cmp * dir : a.meta.ticker.localeCompare(b.meta.ticker);
        }
        case 'price':
          return ((a.snap?.price ?? -1) - (b.snap?.price ?? -1)) * dir;
        case 'rsi': {
          const ra =
            typeof a.snap?.rsi14 === 'number'
              ? a.snap.rsi14
              : sortDir === 'asc'
                ? 999
                : -999;
          const rb =
            typeof b.snap?.rsi14 === 'number'
              ? b.snap.rsi14
              : sortDir === 'asc'
                ? 999
                : -999;
          if (ra !== rb) return (ra - rb) * dir;
          return getPriorityOrder(a.meta.priority) - getPriorityOrder(b.meta.priority);
        }
        case 'divergence': {
          const sa = getDivergenceSortScore(a.snap);
          const sb = getDivergenceSortScore(b.snap);
          if (sa !== sb) return (sa - sb) * dir;
          return getPriorityOrder(a.meta.priority) - getPriorityOrder(b.meta.priority);
        }
        case 'sma3': {
          const da = a.snap ? getSmaDistancePct(a.snap.price, a.snap.smas[3] ?? null) ?? -999 : -999;
          const db = b.snap ? getSmaDistancePct(b.snap.price, b.snap.smas[3] ?? null) ?? -999 : -999;
          return (da - db) * dir;
        }
        case 'sma5': {
          const da = a.snap ? getSmaDistancePct(a.snap.price, a.snap.smas[5] ?? null) ?? -999 : -999;
          const db = b.snap ? getSmaDistancePct(b.snap.price, b.snap.smas[5] ?? null) ?? -999 : -999;
          return (da - db) * dir;
        }
        case 'sma10': {
          const da = a.snap ? getSmaDistancePct(a.snap.price, a.snap.smas[10] ?? null) ?? -999 : -999;
          const db = b.snap ? getSmaDistancePct(b.snap.price, b.snap.smas[10] ?? null) ?? -999 : -999;
          return (da - db) * dir;
        }
        case 'sma20': {
          const da = a.snap ? getSmaDistancePct(a.snap.price, a.snap.smas[20] ?? null) ?? -999 : -999;
          const db = b.snap ? getSmaDistancePct(b.snap.price, b.snap.smas[20] ?? null) ?? -999 : -999;
          return (da - db) * dir;
        }
        case 'sma60': {
          const da = a.snap ? getSmaDistancePct(a.snap.price, a.snap.smas[60] ?? null) ?? -999 : -999;
          const db = b.snap ? getSmaDistancePct(b.snap.price, b.snap.smas[60] ?? null) ?? -999 : -999;
          return (da - db) * dir;
        }
        case 'sma100': {
          const da = a.snap ? getSmaDistancePct(a.snap.price, a.snap.smas[100] ?? null) ?? -999 : -999;
          const db = b.snap ? getSmaDistancePct(b.snap.price, b.snap.smas[100] ?? null) ?? -999 : -999;
          return (da - db) * dir;
        }
        case 'sma200': {
          const da = a.snap ? getSmaDistancePct(a.snap.price, a.snap.smas[200] ?? null) ?? -999 : -999;
          const db = b.snap ? getSmaDistancePct(b.snap.price, b.snap.smas[200] ?? null) ?? -999 : -999;
          return (da - db) * dir;
        }
        default:
          return 0;
      }
    });

    return matched;
  }, [
    universeTickersMeta,
    priorityFilter,
    searchQuery,
    snapshotsByTicker,
    fourHorsemenEnabled,
    threeMusketeersEnabled,
    smaMagnetEnabled,
    magnetTolerancePct,
    magnetPeriods,
    rsiPreset,
    rsiCustomMin,
    rsiCustomMax,
    rules,
    sortKey,
    sortDir,
  ]);

  useEffect(() => {
    setCurrentPage(1);
  }, [
    selectedUniverseId,
    priorityFilter,
    searchQuery,
    fourHorsemenEnabled,
    threeMusketeersEnabled,
    smaMagnetEnabled,
    magnetTolerancePct,
    magnetPeriods,
    rsiPreset,
    rsiCustomMin,
    rsiCustomMax,
    rules,
    sortKey,
    sortDir,
    pageSize,
  ]);

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedRows = useMemo(
    () => filteredRows.slice((safePage - 1) * pageSize, safePage * pageSize),
    [filteredRows, safePage, pageSize]
  );

  const toggleSort = (nextKey: SortKey) => {
    if (sortKey === nextKey) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(nextKey);
      setSortDir(nextKey === 'ticker' || nextKey === 'priority' ? 'asc' : 'desc');
    }
  };

  const getFourHorsemenStatus = (snap: ScreenerSmaSnapshot | null) => {
    if (!snap) {
      return {
        label: tr('Memuat...', 'Loading...'),
        cls: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400',
      };
    }

    if (!fourHorsemenEnabled && !threeMusketeersEnabled && smaMagnetEnabled) {
      const m = getMagnetMetrics(snap, magnetTolerancePct, magnetPeriods);
      if (m.requiredCount === 0) {
        return {
          label: tr('Pilih SMA', 'Select SMA'),
          cls: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400',
        };
      }
      if (m.avgAbsDistPct === null) {
        return {
          label: tr('Memuat...', 'Loading...'),
          cls: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400',
        };
      }
      const avgLabel = `±${m.avgAbsDistPct.toFixed(2)}%`;
      if (m.matched && m.avgAbsDistPct <= magnetTolerancePct * 0.5) {
        return {
          label: `Magnet ${avgLabel}`,
          cls: 'bg-emerald-500/14 text-emerald-700 dark:text-emerald-300',
        };
      }
      if (m.matched) {
        return {
          label: `${m.withinCount}/${m.requiredCount} (${avgLabel})`,
          cls: 'bg-violet-500/14 text-[#5B21B6] dark:text-violet-300',
        };
      }
      return {
        label: `${m.withinCount}/${m.requiredCount} SMA`,
        cls: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
      };
    }

    if (threeMusketeersEnabled && !fourHorsemenEnabled) {
      if (isPerfectThreeMusketeersOrder(snap)) {
        return {
          label: tr('3Musketeer Sempurna', 'Perfect 3Musketeer'),
          cls: 'bg-emerald-500/14 text-emerald-700 dark:text-emerald-300',
        };
      }
      if (matchesThreeMusketeers(snap)) {
        return {
          label: tr('Lolos 3Musketeer', '3Musketeer Fit'),
          cls: 'bg-violet-500/14 text-[#5B21B6] dark:text-violet-300',
        };
      }
      let countAbove = 0;
      let validCount = 0;
      for (const period of THREE_MUSKETEERS_PERIODS) {
        const val = snap.smas[period];
        if (typeof val === 'number' && val > 0) {
          validCount += 1;
          if (snap.price > val) countAbove += 1;
        }
      }
      if (validCount > 0 && countAbove === 0) {
        return {
          label: tr('Di bawah 3Musketeer', 'Below 3Musketeer'),
          cls: 'bg-rose-500/14 text-rose-700 dark:text-rose-400',
        };
      }
      return {
        label: `${countAbove}/${validCount || 3} SMA`,
        cls: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
      };
    }

    if (fourHorsemenEnabled && threeMusketeersEnabled) {
      if (isPerfectFourHorsemenOrder(snap) && isPerfectThreeMusketeersOrder(snap)) {
        return {
          label: tr('4H + 3M Sempurna', 'Perfect 4H + 3M'),
          cls: 'bg-emerald-500/14 text-emerald-700 dark:text-emerald-300',
        };
      }
      if (matchesFourHorsemen(snap) && matchesThreeMusketeers(snap)) {
        return {
          label: tr('Lolos 4H + 3M', '4H + 3M Fit'),
          cls: 'bg-violet-500/14 text-[#5B21B6] dark:text-violet-300',
        };
      }
    }

    if (isPerfectFourHorsemenOrder(snap)) {
      return {
        label: tr('4Horsemen Sempurna', 'Perfect 4Horsemen'),
        cls: 'bg-emerald-500/14 text-emerald-700 dark:text-emerald-300',
      };
    }
    if (matchesFourHorsemen(snap)) {
      return {
        label: tr('Lolos 4Horsemen', '4Horsemen Fit'),
        cls: 'bg-violet-500/14 text-[#5B21B6] dark:text-violet-300',
      };
    }

    let countAbove = 0;
    let validCount = 0;
    for (const period of FOUR_HORSEMEN_PERIODS) {
      const val = snap.smas[period];
      if (typeof val === 'number' && val > 0) {
        validCount += 1;
        if (snap.price >= val) countAbove += 1;
      }
    }

    if (validCount > 0 && countAbove === 0) {
      return {
        label: tr('Di bawah 4Horsemen', 'Below 4Horsemen'),
        cls: 'bg-rose-500/14 text-rose-700 dark:text-rose-400',
      };
    }

    return {
      label: `${countAbove}/${validCount || 4} SMA`,
      cls: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
    };
  };

  const totalUniqueUniverseStocks = useMemo(() => {
    const set = new Set<string>();
    for (const cat of stockUniverse) {
      for (const item of cat.items) {
        const clean = item.ticker.trim().toUpperCase();
        if (/^[A-Z]{4}$/.test(clean)) set.add(clean);
      }
    }
    return set.size;
  }, [stockUniverse]);

  const hasActiveFilters =
    fourHorsemenEnabled ||
    threeMusketeersEnabled ||
    smaMagnetEnabled ||
    rsiPreset !== 'none' ||
    rules.length > 0 ||
    priorityFilter !== 'ALL' ||
    searchQuery.trim() !== '';

  const activeRsiSummaryLabel = (() => {
    switch (rsiPreset) {
      case 'oversold':
        return 'Oversold (≤ 30)';
      case 'rebound':
        return tr('Rebound (Cross ↗ 30)', 'Rebound (Cross ↗ 30)');
      case 'bullish':
        return 'Bullish Momentum (50–70)';
      case 'overbought':
        return 'Overbought (≥ 70)';
      case 'bull_div':
        return 'Bullish Divergence';
      case 'bear_div':
        return 'Bearish Divergence';
      case 'any_div':
        return tr('Semua Divergence', 'All Divergences');
      case 'custom': {
        const low = Math.min(rsiCustomMin, rsiCustomMax);
        const high = Math.max(rsiCustomMin, rsiCustomMax);
        return `Custom (${low}–${high})`;
      }
      default:
        return null;
    }
  })();

  const handleResetAllFilters = () => {
    setFourHorsemenEnabled(false);
    setThreeMusketeersEnabled(false);
    setSmaMagnetEnabled(false);
    setRsiPreset('none');
    setRules([]);
    setPriorityFilter('ALL');
    setSearchQuery('');
    if (
      sortKey === 'horsemen' ||
      sortKey === 'magnet' ||
      sortKey === 'rsi' ||
      sortKey === 'divergence'
    ) {
      setSortKey('priority');
      setSortDir('asc');
    }
  };

  return (
    <div className="space-y-4">
      {/* Page Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="h-5 w-5 text-[#5B21B6] dark:text-violet-400" />
            <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white">
              {tr('Screening SMA & RSI Stockverse', 'Stockverse SMA & RSI Screening')}
            </h1>
          </div>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            {tr(
              "Pantau SMA 3, 5, 10, 20, 60, 100, 200 dan RSI 14 untuk emiten pilihan di Stockverse JCI'S Anda.",
              "Track SMA 3, 5, 10, 20, 60, 100, 200 and RSI 14 across your JCI'S Stockverse watchlist."
            )}
          </p>
        </div>

        <div className="flex items-center gap-2">
          {lastUpdatedLabel && (
            <span className="hidden font-mono text-[11px] text-slate-500 sm:inline dark:text-slate-400">
              {tr('Diperbarui', 'Updated')} {lastUpdatedLabel}
            </span>
          )}
          <button
            type="button"
            onClick={() => void runSmaScan(universeTickersList, true)}
            disabled={isScanning || universeTickersList.length === 0}
            className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 transition-colors hover:border-[#5B21B6]/40 hover:text-[#5B21B6] disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-violet-400/50 dark:hover:text-violet-300"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isScanning ? 'animate-spin' : ''}`} />
            <span>
              {isScanning
                ? scanProgress && scanProgress.total > 0
                  ? tr(
                      `Memindai ${scanProgress.done}/${scanProgress.total}...`,
                      `Scanning ${scanProgress.done}/${scanProgress.total}...`
                    )
                  : tr('Memindai SMA...', 'Scanning SMA...')
                : tr('Perbarui Data SMA', 'Refresh SMA Data')}
            </span>
          </button>
        </div>
      </div>

      {/* Empty Stockverse Guard */}
      {totalUniqueUniverseStocks === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center dark:border-slate-800 dark:bg-slate-900">
          <Layers className="mx-auto h-9 w-9 text-[#5B21B6]/70 dark:text-violet-400" />
          <h2 className="mt-3 text-base font-semibold text-slate-900 dark:text-white">
            {tr('Stockverse Anda masih kosong', 'Your Stockverse is still empty')}
          </h2>
          <p className="mx-auto mt-1 max-w-md text-xs text-slate-500 dark:text-slate-400">
            {tr(
              'Tambahkan emiten pilihan ke kategori Stockverse di menu Journaling terlebih dahulu agar screening SMA bekerja ringan & terfokus pada saham pilihan Anda.',
              'Add candidate stocks to your Stockverse categories in Journaling first so SMA screening stays fast and focused on your curated universe.'
            )}
          </p>
          <button
            type="button"
            onClick={onOpenStockverse}
            className="mt-4 inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#5B21B6] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#4C1D95] dark:bg-violet-600 dark:hover:bg-violet-500"
          >
            <Layers className="h-3.5 w-3.5" />
            <span>{tr('Kelola Stockverse di Journaling', 'Manage Stockverse in Journaling')}</span>
          </button>
        </div>
      ) : (
        <>
          {/* Summary Metric Strip */}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-900">
              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                {tr('Cakupan Stockverse', 'Stockverse Scope')}
              </div>
              <div className="mt-1 flex items-baseline gap-2">
                <span className="font-mono text-xl font-bold tabular-nums text-slate-900 dark:text-white">
                  {summaryStats.totalScope}
                </span>
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  {tr('emiten', 'stocks')}
                </span>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-900">
              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                {tr('Ditampilkan', 'Shown')}
              </div>
              <div className="mt-1 flex items-baseline gap-2">
                <span className="font-mono text-xl font-bold tabular-nums text-[#5B21B6] dark:text-violet-300">
                  {filteredRows.length}
                </span>
                <span className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                  / {summaryStats.totalScope}
                </span>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-900">
              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                {tr('Lolos 4Horsemen (≥ 3,5,10,20)', '4Horsemen (Price ≥ 3,5,10,20)')}
              </div>
              <div className="mt-1 flex items-baseline gap-2">
                <span className="font-mono text-xl font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                  {summaryStats.horsemenCount}
                </span>
                <span className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                  {summaryStats.loaded > 0
                    ? `${Math.round((summaryStats.horsemenCount / summaryStats.loaded) * 100)}%`
                    : '—'}
                </span>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-900">
              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                {tr('Lolos 3Musketeer (> 60,100,200)', '3Musketeer (Price > 60,100,200)')}
              </div>
              <div className="mt-1 flex items-baseline gap-2">
                <span className="font-mono text-xl font-bold tabular-nums text-slate-900 dark:text-white">
                  {summaryStats.musketeersCount}
                </span>
                <span className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                  {summaryStats.loaded > 0
                    ? `${Math.round((summaryStats.musketeersCount / summaryStats.loaded) * 100)}%`
                    : '—'}
                </span>
              </div>
            </div>
          </div>

          {/* Filter & 4Horsemen Preset Surface */}
          <div className="space-y-3.5 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            {/* Scope & Search Controls */}
            <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
              <div className="md:col-span-5">
                <label
                  htmlFor="screener-stockverse-select"
                  className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400"
                >
                  {tr('Sumber Stockverse', 'Stockverse Source')}
                </label>
                <select
                  id="screener-stockverse-select"
                  value={selectedUniverseId}
                  onChange={(e) => setSelectedUniverseId(e.target.value)}
                  className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-medium text-slate-800 focus:border-[#5B21B6] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                >
                  <option value="ALL">
                    {tr(
                      `Semua Stockverse (${totalUniqueUniverseStocks} emiten unik)`,
                      `All Stockverse (${totalUniqueUniverseStocks} unique stocks)`
                    )}
                  </option>
                  {stockUniverse.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.name} ({cat.items.length})
                    </option>
                  ))}
                </select>
              </div>

              <div className="md:col-span-3">
                <label
                  htmlFor="screener-priority-select"
                  className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400"
                >
                  {tr('Filter Prioritas', 'Priority Filter')}
                </label>
                <select
                  id="screener-priority-select"
                  value={priorityFilter}
                  onChange={(e) =>
                    setPriorityFilter(
                      e.target.value === 'ALL'
                        ? 'ALL'
                        : normalizeWatchlistCategory(e.target.value)
                    )
                  }
                  className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-medium text-slate-800 focus:border-[#5B21B6] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                >
                  <option value="ALL">{tr('Semua Prioritas (S–F)', 'All Priorities (S–F)')}</option>
                  {PRIORITY_TIERS.map((tier) => (
                    <option key={tier} value={tier}>
                      Prioritas {tier}
                    </option>
                  ))}
                </select>
              </div>

              <div className="md:col-span-4">
                <label
                  htmlFor="screener-search-input"
                  className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400"
                >
                  {tr('Cari Kode / Nama Emiten', 'Search Ticker / Company')}
                </label>
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    id="screener-search-input"
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={tr('Contoh: BBCA, Bank...', 'e.g. BBCA, Bank...')}
                    className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 pl-8 pr-3 text-xs text-slate-800 placeholder:text-slate-400 focus:border-[#5B21B6] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  />
                </div>
              </div>
            </div>

            {/* Preset Screening Box (4Horsemen Switch) */}
            <div className="border-t border-slate-100 pt-3 dark:border-slate-800">
              <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  {tr('Preset Screening', 'Screening Preset')}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleAddRule}
                    className="inline-flex h-7 items-center gap-1 rounded-md border border-[#5B21B6]/30 bg-[#5B21B6]/8 px-2.5 text-[11px] font-semibold text-[#5B21B6] transition-colors hover:bg-[#5B21B6]/15 dark:border-violet-400/35 dark:bg-violet-400/15 dark:text-violet-300 dark:hover:bg-violet-400/25"
                  >
                    <Plus className="h-3 w-3" />
                    <span>{tr('Tambah Kondisi SMA', 'Add SMA Rule')}</span>
                  </button>
                  {hasActiveFilters && (
                    <button
                      type="button"
                      onClick={handleResetAllFilters}
                      className="inline-flex h-7 items-center gap-1 rounded-md border border-slate-200 px-2.5 text-[11px] font-medium text-slate-600 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                    >
                      <RotateCcw className="h-3 w-3" />
                      <span>{tr('Reset', 'Reset')}</span>
                    </button>
                  )}
                </div>
              </div>

              {/* SMA Preset Box with Option Icon */}
              <div className="rounded-lg border border-slate-200 bg-slate-50/75 dark:border-slate-800 dark:bg-slate-800/40">
                <button
                  type="button"
                  onClick={() => setSmaOptionsOpen((prev) => !prev)}
                  aria-expanded={smaOptionsOpen}
                  aria-label={tr('Buka opsi preset SMA', 'Toggle SMA preset options')}
                  className="flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left transition-colors hover:bg-slate-100/70 dark:hover:bg-slate-800/70"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="text-sm font-bold text-slate-900 dark:text-white">
                      SMA
                    </span>
                    {(fourHorsemenEnabled || threeMusketeersEnabled || smaMagnetEnabled) && (
                      <span className="truncate font-mono text-[11px] font-semibold text-[#5B21B6] dark:text-violet-300">
                        ·{' '}
                        {[
                          fourHorsemenEnabled ? '4Horsemen' : null,
                          threeMusketeersEnabled ? '3Musketeer' : null,
                          smaMagnetEnabled ? `SMA Magnet (±${magnetTolerancePct}%)` : null,
                        ]
                          .filter(Boolean)
                          .join(' & ')}{' '}
                        {tr('aktif', 'active')}
                      </span>
                    )}
                  </div>

                  <span
                    className={`inline-flex h-7 items-center gap-1 rounded-md border px-2 text-[11px] font-medium transition-colors ${
                      smaOptionsOpen
                        ? 'border-[#5B21B6]/40 bg-[#5B21B6]/10 text-[#5B21B6] dark:border-violet-400/50 dark:bg-violet-400/15 dark:text-violet-300'
                        : 'border-slate-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                    }`}
                  >
                    <Settings2 className="h-3.5 w-3.5" />
                    <ChevronDown
                      className={`h-3 w-3 transition-transform duration-150 ${
                        smaOptionsOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </span>
                </button>

                {smaOptionsOpen && (
                  <div className="divide-y divide-slate-200/80 border-t border-slate-200/80 dark:divide-slate-700/80 dark:border-slate-700/80">
                    {/* Option 1: 4Horsemen */}
                    <div className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-bold text-slate-900 dark:text-white">
                            4Horsemen
                          </span>
                          <span className="font-mono text-[11px] font-medium text-slate-500 dark:text-slate-400">
                            · Price ≥ SMA 3, 5, 10, 20
                          </span>
                        </div>
                        <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                          {tr(
                            'Aktifkan untuk menyaring dan mengurutkan emiten yang paling cocok dengan Price ≥ SMA 3, 5, 10, dan 20.',
                            'Enable to filter and rank stocks best matching Price ≥ SMA 3, 5, 10, and 20.'
                          )}
                        </p>
                      </div>

                      <button
                        type="button"
                        role="switch"
                        aria-checked={fourHorsemenEnabled}
                        aria-label="Toggle 4Horsemen screening"
                        onClick={handleToggleFourHorsemen}
                        className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border transition-colors focus:outline-none focus:ring-2 focus:ring-[#5B21B6]/35 ${
                          fourHorsemenEnabled
                            ? 'border-[#5B21B6] bg-[#5B21B6] dark:border-violet-500 dark:bg-violet-500'
                            : 'border-slate-300 bg-slate-200 dark:border-slate-600 dark:bg-slate-700'
                        }`}
                      >
                        <span
                          className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-sm transition-transform ${
                            fourHorsemenEnabled ? 'translate-x-6' : 'translate-x-1'
                          }`}
                        />
                      </button>
                    </div>

                    {/* Option 2: 3Musketeer */}
                    <div className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-bold text-slate-900 dark:text-white">
                            3Musketeer
                          </span>
                          <span className="font-mono text-[11px] font-medium text-slate-500 dark:text-slate-400">
                            · Price &gt; SMA 60, 100, 200
                          </span>
                        </div>
                        <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                          {tr(
                            'Aktifkan untuk menyaring dan mengurutkan emiten yang paling cocok dengan Price > SMA 60, 100, dan 200.',
                            'Enable to filter and rank stocks best matching Price > SMA 60, 100, and 200.'
                          )}
                        </p>
                      </div>

                      <button
                        type="button"
                        role="switch"
                        aria-checked={threeMusketeersEnabled}
                        aria-label="Toggle 3Musketeer screening"
                        onClick={handleToggleThreeMusketeers}
                        className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border transition-colors focus:outline-none focus:ring-2 focus:ring-[#5B21B6]/35 ${
                          threeMusketeersEnabled
                            ? 'border-[#5B21B6] bg-[#5B21B6] dark:border-violet-500 dark:bg-violet-500'
                            : 'border-slate-300 bg-slate-200 dark:border-slate-600 dark:bg-slate-700'
                        }`}
                      >
                        <span
                          className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-sm transition-transform ${
                            threeMusketeersEnabled ? 'translate-x-6' : 'translate-x-1'
                          }`}
                        />
                      </button>
                    </div>

                    {/* Option 3: SMA Magnet (Tight ±% Proximity with Charting-style SMA Switches) */}
                    <div className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-bold text-slate-900 dark:text-white">
                            SMA Magnet
                          </span>
                          <span className="font-mono text-[11px] font-medium text-slate-500 dark:text-slate-400">
                            · |Price − SMA| ≤ ±{magnetTolerancePct}%
                            {enabledMagnetPeriods.length > 0
                              ? ` (${enabledMagnetPeriods.join(', ')})`
                              : ''}
                          </span>
                        </div>
                        <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                          {tr(
                            'Pilih SMA satu per satu atau klik SMA untuk aktifkan semua sekaligus (baik + maupun − dalam batas ±%).',
                            'Toggle SMAs one by one or click SMA to enable all at once (either + or − within ±%).'
                          )}
                        </p>
                        <div className="mt-2 flex flex-wrap items-center gap-2">
                          {/* Charting-style Master + Individual SMA Switches */}
                          <div className="inline-flex flex-wrap items-center rounded-md border border-slate-200 bg-white p-0.5 dark:border-slate-700 dark:bg-slate-900">
                            <button
                              type="button"
                              onClick={handleToggleAllMagnetPeriods}
                              title={
                                allMagnetPeriodsSelected
                                  ? tr(
                                      'Matikan semua SMA (3, 5, 10, 20, 60, 100, 200)',
                                      'Turn off all SMAs (3, 5, 10, 20, 60, 100, 200)'
                                    )
                                  : tr(
                                      'Aktifkan semua SMA (3, 5, 10, 20, 60, 100, 200)',
                                      'Turn on all SMAs (3, 5, 10, 20, 60, 100, 200)'
                                    )
                              }
                              className={`inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-semibold transition-colors ${
                                allMagnetPeriodsSelected
                                  ? 'bg-[#5B21B6] text-white dark:bg-violet-500/30 dark:text-violet-200'
                                  : enabledMagnetPeriods.length > 0
                                    ? 'bg-[#5B21B6]/12 text-[#5B21B6] dark:bg-violet-500/20 dark:text-violet-300'
                                    : 'text-slate-400 hover:text-slate-700 dark:text-slate-500 dark:hover:text-slate-300'
                              }`}
                            >
                              <span>SMA</span>
                            </button>
                            {SMA_PERIODS.map((period) => {
                              const active = magnetPeriods[period];
                              const meta = SMA_STYLE_META[period];
                              return (
                                <button
                                  key={period}
                                  type="button"
                                  onClick={() => handleToggleMagnetPeriod(period)}
                                  aria-pressed={active}
                                  title={`${meta.label} (${active ? 'ON' : 'OFF'})`}
                                  className={`inline-flex items-center gap-1 rounded px-2 py-1 font-mono text-[11px] font-semibold tabular-nums transition-colors ${
                                    active
                                      ? 'bg-slate-800/12 text-slate-900 dark:bg-white/15 dark:text-white'
                                      : 'text-slate-400 hover:text-slate-600 dark:text-slate-500 dark:hover:text-slate-300'
                                  }`}
                                >
                                  <span
                                    className="inline-block h-1.5 w-1.5 rounded-full"
                                    style={{
                                      backgroundColor: meta.color,
                                      opacity: active ? 1 : 0.3,
                                    }}
                                  />
                                  <span>{period}</span>
                                </button>
                              );
                            })}
                          </div>

                          <div className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-0.5 dark:border-slate-700 dark:bg-slate-900">
                            <span className="font-mono text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                              ±
                            </span>
                            <input
                              type="number"
                              aria-label={tr(
                                'Batas toleransi persen SMA Magnet',
                                'SMA Magnet percentage tolerance'
                              )}
                              min={0.5}
                              max={15}
                              step={0.5}
                              value={magnetTolerancePct}
                              onChange={(e) => {
                                const parsed = Number(e.target.value);
                                setMagnetTolerancePct(
                                  Number.isFinite(parsed) && parsed > 0
                                    ? Math.min(25, Math.max(0.25, parsed))
                                    : 3
                                );
                              }}
                              className="h-6 w-12 bg-transparent text-right font-mono text-[11px] font-semibold text-slate-900 focus:outline-none dark:text-white"
                            />
                            <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                              %
                            </span>
                          </div>

                          {smaMagnetEnabled && enabledMagnetPeriods.length === 0 && (
                            <span className="text-[11px] font-medium text-amber-600 dark:text-amber-400">
                              {tr('Pilih minimal 1 SMA.', 'Select at least 1 SMA.')}
                            </span>
                          )}
                        </div>
                      </div>

                      <button
                        type="button"
                        role="switch"
                        aria-checked={smaMagnetEnabled}
                        aria-label="Toggle SMA Magnet screening"
                        onClick={handleToggleSmaMagnet}
                        className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border transition-colors focus:outline-none focus:ring-2 focus:ring-[#5B21B6]/35 ${
                          smaMagnetEnabled
                            ? 'border-[#5B21B6] bg-[#5B21B6] dark:border-violet-500 dark:bg-violet-500'
                            : 'border-slate-300 bg-slate-200 dark:border-slate-600 dark:bg-slate-700'
                        }`}
                      >
                        <span
                          className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-sm transition-transform ${
                            smaMagnetEnabled ? 'translate-x-6' : 'translate-x-1'
                          }`}
                        />
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* RSI (14) Preset Box with Option Icon */}
              <div className="mt-2.5 rounded-lg border border-slate-200 bg-slate-50/75 dark:border-slate-800 dark:bg-slate-800/40">
                <button
                  type="button"
                  onClick={() => setRsiOptionsOpen((prev) => !prev)}
                  aria-expanded={rsiOptionsOpen}
                  aria-label={tr('Buka opsi preset RSI', 'Toggle RSI preset options')}
                  className="flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left transition-colors hover:bg-slate-100/70 dark:hover:bg-slate-800/70"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="text-sm font-bold text-slate-900 dark:text-white">
                      RSI
                    </span>
                    <span className="font-mono text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      (14)
                    </span>
                    {activeRsiSummaryLabel && (
                      <span className="truncate font-mono text-[11px] font-semibold text-[#5B21B6] dark:text-violet-300">
                        · {activeRsiSummaryLabel} {tr('aktif', 'active')}
                      </span>
                    )}
                  </div>

                  <span
                    className={`inline-flex h-7 items-center gap-1 rounded-md border px-2 text-[11px] font-medium transition-colors ${
                      rsiOptionsOpen
                        ? 'border-[#5B21B6]/40 bg-[#5B21B6]/10 text-[#5B21B6] dark:border-violet-400/50 dark:bg-violet-400/15 dark:text-violet-300'
                        : 'border-slate-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                    }`}
                  >
                    <Settings2 className="h-3.5 w-3.5" />
                    <ChevronDown
                      className={`h-3 w-3 transition-transform duration-150 ${
                        rsiOptionsOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </span>
                </button>

                {rsiOptionsOpen && (
                  <div className="divide-y divide-slate-200/80 border-t border-slate-200/80 dark:divide-slate-700/80 dark:border-slate-700/80">
                    {/* RSI Option 1: Oversold */}
                    <div className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-bold text-slate-900 dark:text-white">
                            RSI Oversold
                          </span>
                          <span className="font-mono text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                            · RSI 14 ≤ 30
                          </span>
                        </div>
                        <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                          {tr(
                            'Saring emiten di zona jenuh jual (oversold) untuk mencari kandidat buy on weakness.',
                            'Filter stocks in the oversold zone to spot buy-on-weakness candidates.'
                          )}
                        </p>
                      </div>

                      <button
                        type="button"
                        role="switch"
                        aria-checked={rsiPreset === 'oversold'}
                        aria-label="Toggle RSI Oversold screening"
                        onClick={() => handleToggleRsiPreset('oversold')}
                        className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border transition-colors focus:outline-none focus:ring-2 focus:ring-[#5B21B6]/35 ${
                          rsiPreset === 'oversold'
                            ? 'border-[#5B21B6] bg-[#5B21B6] dark:border-violet-500 dark:bg-violet-500'
                            : 'border-slate-300 bg-slate-200 dark:border-slate-600 dark:bg-slate-700'
                        }`}
                      >
                        <span
                          className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-sm transition-transform ${
                            rsiPreset === 'oversold' ? 'translate-x-6' : 'translate-x-1'
                          }`}
                        />
                      </button>
                    </div>

                    {/* RSI Option 2: Rebound Cross Above 30 */}
                    <div className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-bold text-slate-900 dark:text-white">
                            RSI Rebound
                          </span>
                          <span className="font-mono text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                            · RSI 14 Cross ↗ 30
                          </span>
                        </div>
                        <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                          {tr(
                            'Emiten yang RSI 14-nya baru keluar memotong ke atas level 30 dari area oversold.',
                            'Stocks whose RSI 14 just crossed above 30 out of the oversold zone.'
                          )}
                        </p>
                      </div>

                      <button
                        type="button"
                        role="switch"
                        aria-checked={rsiPreset === 'rebound'}
                        aria-label="Toggle RSI Rebound screening"
                        onClick={() => handleToggleRsiPreset('rebound')}
                        className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border transition-colors focus:outline-none focus:ring-2 focus:ring-[#5B21B6]/35 ${
                          rsiPreset === 'rebound'
                            ? 'border-[#5B21B6] bg-[#5B21B6] dark:border-violet-500 dark:bg-violet-500'
                            : 'border-slate-300 bg-slate-200 dark:border-slate-600 dark:bg-slate-700'
                        }`}
                      >
                        <span
                          className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-sm transition-transform ${
                            rsiPreset === 'rebound' ? 'translate-x-6' : 'translate-x-1'
                          }`}
                        />
                      </button>
                    </div>

                    {/* RSI Option 3: Bullish Momentum (Sweet Spot 50-70) */}
                    <div className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-bold text-slate-900 dark:text-white">
                            RSI Bullish Momentum
                          </span>
                          <span className="font-mono text-[11px] font-medium text-[#5B21B6] dark:text-violet-300">
                            · RSI 14: 50 – 70
                          </span>
                        </div>
                        <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                          {tr(
                            'Zona momentum bullish sehat dan belum jenuh beli — cocok digabung dengan 4Horsemen atau 3Musketeer.',
                            'Healthy bullish momentum zone before overbought — pairs well with 4Horsemen or 3Musketeer.'
                          )}
                        </p>
                      </div>

                      <button
                        type="button"
                        role="switch"
                        aria-checked={rsiPreset === 'bullish'}
                        aria-label="Toggle RSI Bullish Momentum screening"
                        onClick={() => handleToggleRsiPreset('bullish')}
                        className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border transition-colors focus:outline-none focus:ring-2 focus:ring-[#5B21B6]/35 ${
                          rsiPreset === 'bullish'
                            ? 'border-[#5B21B6] bg-[#5B21B6] dark:border-violet-500 dark:bg-violet-500'
                            : 'border-slate-300 bg-slate-200 dark:border-slate-600 dark:bg-slate-700'
                        }`}
                      >
                        <span
                          className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-sm transition-transform ${
                            rsiPreset === 'bullish' ? 'translate-x-6' : 'translate-x-1'
                          }`}
                        />
                      </button>
                    </div>

                    {/* RSI Option 4: Overbought */}
                    <div className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-bold text-slate-900 dark:text-white">
                            RSI Overbought
                          </span>
                          <span className="font-mono text-[11px] font-medium text-rose-600 dark:text-rose-400">
                            · RSI 14 ≥ 70
                          </span>
                        </div>
                        <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                          {tr(
                            'Pantau emiten dengan momentum ekstrem di zona jenuh beli untuk evaluasi take profit atau potensi pullback.',
                            'Spot strongly extended stocks in the overbought zone to review take-profit or pullback risk.'
                          )}
                        </p>
                      </div>

                      <button
                        type="button"
                        role="switch"
                        aria-checked={rsiPreset === 'overbought'}
                        aria-label="Toggle RSI Overbought screening"
                        onClick={() => handleToggleRsiPreset('overbought')}
                        className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border transition-colors focus:outline-none focus:ring-2 focus:ring-[#5B21B6]/35 ${
                          rsiPreset === 'overbought'
                            ? 'border-[#5B21B6] bg-[#5B21B6] dark:border-violet-500 dark:bg-violet-500'
                            : 'border-slate-300 bg-slate-200 dark:border-slate-600 dark:bg-slate-700'
                        }`}
                      >
                        <span
                          className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-sm transition-transform ${
                            rsiPreset === 'overbought' ? 'translate-x-6' : 'translate-x-1'
                          }`}
                        />
                      </button>
                    </div>

                    {/* RSI Option 5: Regular Bullish Divergence */}
                    <div className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-bold text-slate-900 dark:text-white">
                            RSI Bullish Divergence
                          </span>
                          <span className="font-mono text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                            · Harga LL · RSI HL (5L/5R)
                          </span>
                          {summaryStats.bullDivTickers.length > 0 && (
                            <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 font-mono text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                              {summaryStats.bullDivTickers.length} {tr('emiten', 'stocks')}
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                          {tr(
                            'Harga membentuk Lower Low tetapi RSI 14 membentuk Higher Low (standar TradingView 5L/5R) — indikasi potensi reversal naik.',
                            'Price forms a Lower Low while RSI 14 forms a Higher Low (TradingView 5L/5R standard) — potential bullish reversal.'
                          )}
                        </p>
                      </div>

                      <button
                        type="button"
                        role="switch"
                        aria-checked={rsiPreset === 'bull_div'}
                        aria-label="Toggle RSI Bullish Divergence screening"
                        onClick={() => handleToggleRsiPreset('bull_div')}
                        className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border transition-colors focus:outline-none focus:ring-2 focus:ring-[#5B21B6]/35 ${
                          rsiPreset === 'bull_div'
                            ? 'border-emerald-600 bg-emerald-600 dark:border-emerald-500 dark:bg-emerald-500'
                            : 'border-slate-300 bg-slate-200 dark:border-slate-600 dark:bg-slate-700'
                        }`}
                      >
                        <span
                          className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-sm transition-transform ${
                            rsiPreset === 'bull_div' ? 'translate-x-6' : 'translate-x-1'
                          }`}
                        />
                      </button>
                    </div>

                    {/* RSI Option 6: Regular Bearish Divergence */}
                    <div className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-bold text-slate-900 dark:text-white">
                            RSI Bearish Divergence
                          </span>
                          <span className="font-mono text-[11px] font-medium text-rose-600 dark:text-rose-400">
                            · Harga HH · RSI LH (5L/5R)
                          </span>
                          {summaryStats.bearDivTickers.length > 0 && (
                            <span className="rounded bg-rose-500/15 px-1.5 py-0.5 font-mono text-[10px] font-bold text-rose-700 dark:text-rose-300">
                              {summaryStats.bearDivTickers.length} {tr('emiten', 'stocks')}
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                          {tr(
                            'Harga membentuk Higher High tetapi RSI 14 membentuk Lower High (standar TradingView 5L/5R) — peringatan pelemahan tren.',
                            'Price forms a Higher High while RSI 14 forms a Lower High (TradingView 5L/5R standard) — bearish exhaustion warning.'
                          )}
                        </p>
                      </div>

                      <button
                        type="button"
                        role="switch"
                        aria-checked={rsiPreset === 'bear_div'}
                        aria-label="Toggle RSI Bearish Divergence screening"
                        onClick={() => handleToggleRsiPreset('bear_div')}
                        className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border transition-colors focus:outline-none focus:ring-2 focus:ring-[#5B21B6]/35 ${
                          rsiPreset === 'bear_div'
                            ? 'border-rose-600 bg-rose-600 dark:border-rose-500 dark:bg-rose-500'
                            : 'border-slate-300 bg-slate-200 dark:border-slate-600 dark:bg-slate-700'
                        }`}
                      >
                        <span
                          className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-sm transition-transform ${
                            rsiPreset === 'bear_div' ? 'translate-x-6' : 'translate-x-1'
                          }`}
                        />
                      </button>
                    </div>

                    {/* RSI Option 7: All Divergences */}
                    <div className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-bold text-slate-900 dark:text-white">
                            {tr('Semua RSI Divergence', 'All RSI Divergences')}
                          </span>
                          <span className="font-mono text-[11px] font-medium text-[#5B21B6] dark:text-violet-300">
                            · Bullish / Bearish (5L/5R)
                          </span>
                        </div>
                        <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                          {tr(
                            'Tampilkan semua emiten yang sedang memiliki sinyal RSI Bullish maupun Bearish Divergence terbaru.',
                            'Show all stocks currently exhibiting either a fresh Bullish or Bearish RSI Divergence.'
                          )}
                        </p>
                      </div>

                      <button
                        type="button"
                        role="switch"
                        aria-checked={rsiPreset === 'any_div'}
                        aria-label="Toggle All RSI Divergences screening"
                        onClick={() => handleToggleRsiPreset('any_div')}
                        className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border transition-colors focus:outline-none focus:ring-2 focus:ring-[#5B21B6]/35 ${
                          rsiPreset === 'any_div'
                            ? 'border-[#5B21B6] bg-[#5B21B6] dark:border-violet-500 dark:bg-violet-500'
                            : 'border-slate-300 bg-slate-200 dark:border-slate-600 dark:bg-slate-700'
                        }`}
                      >
                        <span
                          className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-sm transition-transform ${
                            rsiPreset === 'any_div' ? 'translate-x-6' : 'translate-x-1'
                          }`}
                        />
                      </button>
                    </div>

                    {/* RSI Option 8: Custom Range */}
                    <div className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-bold text-slate-900 dark:text-white">
                            RSI Custom Range
                          </span>
                          <span className="font-mono text-[11px] font-medium text-slate-500 dark:text-slate-400">
                            · {Math.min(rsiCustomMin, rsiCustomMax)} – {Math.max(rsiCustomMin, rsiCustomMax)}
                          </span>
                        </div>
                        <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                          {tr(
                            'Atur batas bawah dan atas RSI 14 sesuai gaya trading Anda (misal 35–45 untuk pullback).',
                            'Define your own min and max RSI 14 band (e.g. 35–45 for pullback entries).'
                          )}
                        </p>
                        <div className="mt-2 flex flex-wrap items-center gap-2">
                          <div className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2 py-0.5 dark:border-slate-700 dark:bg-slate-900">
                            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                              Min
                            </span>
                            <input
                              type="number"
                              aria-label={tr('Batas bawah RSI 14', 'RSI 14 minimum')}
                              min={0}
                              max={100}
                              step={1}
                              value={rsiCustomMin}
                              onChange={(e) => {
                                const parsed = Number(e.target.value);
                                setRsiCustomMin(
                                  Number.isFinite(parsed)
                                    ? Math.min(100, Math.max(0, Math.round(parsed)))
                                    : 0
                                );
                              }}
                              className="h-6 w-12 bg-transparent text-right font-mono text-[11px] font-semibold text-slate-900 focus:outline-none dark:text-white"
                            />
                          </div>
                          <span className="font-mono text-[11px] text-slate-400">–</span>
                          <div className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2 py-0.5 dark:border-slate-700 dark:bg-slate-900">
                            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                              Max
                            </span>
                            <input
                              type="number"
                              aria-label={tr('Batas atas RSI 14', 'RSI 14 maximum')}
                              min={0}
                              max={100}
                              step={1}
                              value={rsiCustomMax}
                              onChange={(e) => {
                                const parsed = Number(e.target.value);
                                setRsiCustomMax(
                                  Number.isFinite(parsed)
                                    ? Math.min(100, Math.max(0, Math.round(parsed)))
                                    : 100
                                );
                              }}
                              className="h-6 w-12 bg-transparent text-right font-mono text-[11px] font-semibold text-slate-900 focus:outline-none dark:text-white"
                            />
                          </div>
                        </div>
                      </div>

                      <button
                        type="button"
                        role="switch"
                        aria-checked={rsiPreset === 'custom'}
                        aria-label="Toggle RSI Custom Range screening"
                        onClick={() => handleToggleRsiPreset('custom')}
                        className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border transition-colors focus:outline-none focus:ring-2 focus:ring-[#5B21B6]/35 ${
                          rsiPreset === 'custom'
                            ? 'border-[#5B21B6] bg-[#5B21B6] dark:border-violet-500 dark:bg-violet-500'
                            : 'border-slate-300 bg-slate-200 dark:border-slate-600 dark:bg-slate-700'
                        }`}
                      >
                        <span
                          className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-sm transition-transform ${
                            rsiPreset === 'custom' ? 'translate-x-6' : 'translate-x-1'
                          }`}
                        />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Optional Custom Combinable SMA Rules */}
            {rules.length > 0 && (
              <div className="space-y-2 border-t border-slate-100 pt-3 dark:border-slate-800">
                <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  {tr(
                    'Kondisi Tambahan (semua kondisi harus terpenuhi / AND)',
                    'Additional Conditions (all rules must match / AND)'
                  )}
                </div>
                <div className="space-y-2">
                  {rules.map((rule, idx) => (
                    <div
                      key={rule.id}
                      className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 bg-slate-50/75 px-3 py-2 dark:border-slate-800 dark:bg-slate-800/40"
                    >
                      <span className="w-10 font-mono text-[11px] font-semibold text-slate-400 dark:text-slate-500">
                        {idx === 0 && !fourHorsemenEnabled ? 'IF' : 'AND'}
                      </span>

                      <select
                        aria-label={tr('Indikator kiri', 'Left operand')}
                        value={rule.left.kind === 'price' ? 'price' : String(rule.left.period)}
                        onChange={(e) => {
                          const val = e.target.value;
                          if (val === 'price') {
                            handleUpdateRule(rule.id, { left: { kind: 'price' } });
                          } else {
                            handleUpdateRule(rule.id, {
                              left: {
                                kind: 'sma',
                                period: Number(val) as ScreenerSmaPeriod,
                              },
                            });
                          }
                        }}
                        className="h-8 rounded-md border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-800 focus:border-[#5B21B6] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                      >
                        <option value="price">{tr('Harga Terkini', 'Current Price')}</option>
                        {SCREENER_SMA_PERIODS.map((p) => (
                          <option key={p} value={p}>
                            SMA {p}
                          </option>
                        ))}
                      </select>

                      <select
                        aria-label={tr('Operator perbandingan', 'Comparison operator')}
                        value={rule.operator}
                        onChange={(e) =>
                          handleUpdateRule(rule.id, {
                            operator: e.target.value as SmaOperator,
                          })
                        }
                        className="h-8 rounded-md border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-800 focus:border-[#5B21B6] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                      >
                        <option value="gte">{tr('Di atas / Sama (≥)', 'Above / Equal (≥)')}</option>
                        <option value="gt">{tr('Di atas (>)', 'Above (>)')}</option>
                        <option value="lte">{tr('Di bawah / Sama (≤)', 'Below / Equal (≤)')}</option>
                        <option value="lt">{tr('Di bawah (<)', 'Below (<)')}</option>
                        <option value="cross_up">{tr('Cross ke atas (↗)', 'Crosses above (↗)')}</option>
                        <option value="cross_down">{tr('Cross ke bawah (↘)', 'Crosses below (↘)')}</option>
                        <option value="near">{tr('Dekat (±%)', 'Near (±%)')}</option>
                      </select>

                      <select
                        aria-label={tr('Target SMA kanan', 'Target SMA period')}
                        value={String(rule.rightPeriod)}
                        onChange={(e) =>
                          handleUpdateRule(rule.id, {
                            rightPeriod: Number(e.target.value) as ScreenerSmaPeriod,
                          })
                        }
                        className="h-8 rounded-md border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-800 focus:border-[#5B21B6] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                      >
                        {SCREENER_SMA_PERIODS.map((p) => (
                          <option key={p} value={p}>
                            SMA {p}
                          </option>
                        ))}
                      </select>

                      {rule.operator === 'near' && (
                        <div className="inline-flex items-center gap-1">
                          <span className="text-[11px] text-slate-500 dark:text-slate-400">±</span>
                          <input
                            type="number"
                            min={0.5}
                            max={15}
                            step={0.5}
                            value={rule.nearPct}
                            onChange={(e) => {
                              const parsed = Number(e.target.value);
                              handleUpdateRule(rule.id, {
                                nearPct: Number.isFinite(parsed) && parsed > 0 ? parsed : 2.5,
                              });
                            }}
                            className="h-8 w-16 rounded-md border border-slate-200 bg-white px-2 text-right font-mono text-xs text-slate-800 focus:border-[#5B21B6] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                          />
                          <span className="text-[11px] text-slate-500 dark:text-slate-400">%</span>
                        </div>
                      )}

                      <button
                        type="button"
                        onClick={() => handleRemoveRule(rule.id)}
                        title={tr('Hapus kondisi', 'Remove rule')}
                        aria-label={tr('Hapus kondisi', 'Remove rule')}
                        className="ml-auto flex h-7 w-7 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40 dark:hover:text-rose-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Warning / Error Banners */}
          {scanError && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800 dark:border-rose-800/70 dark:bg-rose-950/35 dark:text-rose-200">
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>{scanError}</span>
              </div>
              <button
                type="button"
                onClick={() => void runSmaScan(universeTickersList, true)}
                className="rounded-md border border-rose-300 bg-white px-2.5 py-1 font-semibold text-rose-700 hover:bg-rose-100 dark:border-rose-700 dark:bg-slate-900 dark:text-rose-300"
              >
                {tr('Coba Lagi', 'Retry')}
              </button>
            </div>
          )}

          {(truncatedNotice || failedTickers.length > 0) && (
            <div className="flex flex-wrap items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-800 dark:border-amber-800/70 dark:bg-amber-950/30 dark:text-amber-200">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>
                {truncatedNotice
                  ? tr(
                      'Pemindaian dibatasi maksimal 120 emiten per permintaan agar tetap ringan. Pilih kategori Stockverse spesifik untuk cakupan penuh.',
                      'Scan capped at 120 stocks per request for speed. Select a specific Stockverse category for full coverage.'
                    )
                  : tr(
                      `Sebagian data belum tersedia dari Yahoo Finance: ${failedTickers.join(', ')}.`,
                      `Some tickers were unavailable from Yahoo Finance: ${failedTickers.join(', ')}.`
                    )}
              </span>
            </div>
          )}

          {/* RSI Divergence Alert Banner */}
          {(summaryStats.bullDivTickers.length > 0 || summaryStats.bearDivTickers.length > 0) && (
            <div className="rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900">
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex items-center gap-2">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#5B21B6]/10 text-[#5B21B6] dark:bg-violet-500/20 dark:text-violet-300">
                    <BellRing className="h-4 w-4" />
                  </span>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-bold text-slate-900 dark:text-white">
                        {tr('Alert RSI (14) Divergence Terdeteksi', 'RSI (14) Divergence Alert')}
                      </span>
                      <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                        · TradingView 5L/5R
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {tr(
                        'Klik kode emiten untuk langsung melihat garis divergence pada chart, atau filter tabel di sebelah kanan.',
                        'Click any ticker to inspect divergence lines on the chart, or quick-filter the table on the right.'
                      )}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {summaryStats.bullDivTickers.length > 0 && (
                    <button
                      type="button"
                      onClick={() => handleToggleRsiPreset('bull_div')}
                      className={`inline-flex h-7 items-center gap-1 rounded-md border px-2.5 text-[11px] font-semibold transition-colors ${
                        rsiPreset === 'bull_div'
                          ? 'border-emerald-600 bg-emerald-600 text-white dark:border-emerald-500 dark:bg-emerald-500'
                          : 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:border-emerald-800/70 dark:bg-emerald-950/40 dark:text-emerald-300 dark:hover:bg-emerald-950/70'
                      }`}
                    >
                      <TrendingUp className="h-3 w-3" />
                      <span>
                        {summaryStats.bullDivTickers.length} Bullish
                      </span>
                    </button>
                  )}
                  {summaryStats.bearDivTickers.length > 0 && (
                    <button
                      type="button"
                      onClick={() => handleToggleRsiPreset('bear_div')}
                      className={`inline-flex h-7 items-center gap-1 rounded-md border px-2.5 text-[11px] font-semibold transition-colors ${
                        rsiPreset === 'bear_div'
                          ? 'border-rose-600 bg-rose-600 text-white dark:border-rose-500 dark:bg-rose-500'
                          : 'border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100 dark:border-rose-800/70 dark:bg-rose-950/40 dark:text-rose-300 dark:hover:bg-rose-950/70'
                      }`}
                    >
                      <TrendingDown className="h-3 w-3" />
                      <span>
                        {summaryStats.bearDivTickers.length} Bearish
                      </span>
                    </button>
                  )}
                  {(rsiPreset === 'bull_div' ||
                    rsiPreset === 'bear_div' ||
                    rsiPreset === 'any_div') && (
                    <button
                      type="button"
                      onClick={() => setRsiPreset('none')}
                      className="inline-flex h-7 items-center rounded-md border border-slate-200 bg-slate-50 px-2 text-[11px] font-medium text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                    >
                      {tr('Tampilkan Semua', 'Show All')}
                    </button>
                  )}
                </div>
              </div>

              <div className="mt-2.5 flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-2.5 dark:border-slate-800">
                {summaryStats.bullDivTickers.slice(0, 10).map(({ ticker, div }) => (
                  <button
                    key={`bull-alert-${ticker}`}
                    type="button"
                    onClick={() => onOpenChart(ticker)}
                    title={`Bullish Divergence (${div.startDate} → ${div.endDate}) · Harga ${formatPriceId(div.startPrice)} → ${formatPriceId(div.endPrice)} · RSI ${div.startRsi.toFixed(1)} → ${div.endRsi.toFixed(1)}`}
                    className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50/80 px-2 py-0.5 font-mono text-[11px] font-semibold text-emerald-800 transition-colors hover:border-emerald-400 hover:bg-emerald-100 dark:border-emerald-800/70 dark:bg-emerald-950/40 dark:text-emerald-300 dark:hover:bg-emerald-950/70"
                  >
                    <TrendingUp className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
                    <span>{ticker}</span>
                    <span className="text-[10px] font-normal text-emerald-700/80 dark:text-emerald-400/80">
                      {div.confirmedBarsAgo === 0
                        ? tr('Baru', 'New')
                        : `${div.confirmedBarsAgo}h`}
                    </span>
                  </button>
                ))}
                {summaryStats.bullDivTickers.length > 10 && (
                  <button
                    type="button"
                    onClick={() => handleToggleRsiPreset('bull_div')}
                    className="rounded-md bg-emerald-500/10 px-2 py-0.5 font-mono text-[10px] font-semibold text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-300"
                  >
                    +{summaryStats.bullDivTickers.length - 10} Bullish
                  </button>
                )}

                {summaryStats.bearDivTickers.slice(0, 10).map(({ ticker, div }) => (
                  <button
                    key={`bear-alert-${ticker}`}
                    type="button"
                    onClick={() => onOpenChart(ticker)}
                    title={`Bearish Divergence (${div.startDate} → ${div.endDate}) · Harga ${formatPriceId(div.startPrice)} → ${formatPriceId(div.endPrice)} · RSI ${div.startRsi.toFixed(1)} → ${div.endRsi.toFixed(1)}`}
                    className="inline-flex items-center gap-1 rounded-md border border-rose-200 bg-rose-50/80 px-2 py-0.5 font-mono text-[11px] font-semibold text-rose-800 transition-colors hover:border-rose-400 hover:bg-rose-100 dark:border-rose-800/70 dark:bg-rose-950/40 dark:text-rose-300 dark:hover:bg-rose-950/70"
                  >
                    <TrendingDown className="h-3 w-3 text-rose-600 dark:text-rose-400" />
                    <span>{ticker}</span>
                    <span className="text-[10px] font-normal text-rose-700/80 dark:text-rose-400/80">
                      {div.confirmedBarsAgo === 0
                        ? tr('Baru', 'New')
                        : `${div.confirmedBarsAgo}h`}
                    </span>
                  </button>
                ))}
                {summaryStats.bearDivTickers.length > 10 && (
                  <button
                    type="button"
                    onClick={() => handleToggleRsiPreset('bear_div')}
                    className="rounded-md bg-rose-500/10 px-2 py-0.5 font-mono text-[10px] font-semibold text-rose-700 hover:bg-rose-500/20 dark:text-rose-300"
                  >
                    +{summaryStats.bearDivTickers.length - 10} Bearish
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Results Table */}
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-2.5 dark:border-slate-800">
              <div className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                {filteredRows.length > 0 ? (
                  <>
                    {tr('Menampilkan', 'Showing')}{' '}
                    <strong className="text-slate-800 dark:text-slate-200">
                      {(safePage - 1) * pageSize + 1}–
                      {Math.min(safePage * pageSize, filteredRows.length)}
                    </strong>{' '}
                    {tr('dari', 'of')}{' '}
                    <strong className="text-slate-800 dark:text-slate-200">
                      {filteredRows.length}
                    </strong>{' '}
                    {tr('emiten', 'stocks')}
                  </>
                ) : (
                  <span>
                    0 {tr('emiten', 'stocks')}
                  </span>
                )}
              </div>

              {/* Page Size Switch (20 / 50 / 100) */}
              <div className="flex shrink-0 items-center gap-2">
                <span className="whitespace-nowrap text-xs font-medium text-slate-500 dark:text-slate-400">
                  {tr('Tampil:', 'Show:')}
                </span>
                <div
                  className="inline-flex items-center gap-0.5 rounded-lg bg-slate-100 p-1 dark:bg-slate-800"
                  role="group"
                  aria-label={tr('Jumlah emiten per halaman', 'Stocks per page')}
                >
                  {PAGE_SIZE_OPTIONS.map((size) => {
                    const active = pageSize === size;
                    return (
                      <button
                        key={size}
                        type="button"
                        onClick={() => setPageSize(size)}
                        className={`min-w-[34px] whitespace-nowrap rounded-md px-2 py-1 font-mono text-xs font-semibold tabular-nums transition-colors ${
                          active
                            ? 'bg-white text-[#5B21B6] shadow-xs dark:bg-slate-700 dark:text-violet-300'
                            : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                        }`}
                      >
                        {size}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[1240px] border-collapse text-left">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-400">
                    <th className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => toggleSort('ticker')}
                        className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white"
                      >
                        <span>{tr('Emiten & Stockverse', 'Stock & Stockverse')}</span>
                        <ArrowUpDown className="h-3 w-3" />
                      </button>
                    </th>
                    <th className="px-3 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => toggleSort('price')}
                        className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white"
                      >
                        <span>{tr('Harga', 'Price')}</span>
                        <ArrowUpDown className="h-3 w-3" />
                      </button>
                    </th>
                    <th className="px-3 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => toggleSort('rsi')}
                        className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white"
                      >
                        <span>RSI 14</span>
                        <ArrowUpDown className="h-3 w-3" />
                      </button>
                    </th>
                    <th className="px-3 py-3">
                      <button
                        type="button"
                        onClick={() => toggleSort('divergence')}
                        className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white"
                      >
                        <span>Divergence</span>
                        <ArrowUpDown className="h-3 w-3" />
                      </button>
                    </th>
                    {CORE_SMA_COLUMNS.map((period) => (
                      <th key={period} className="px-3 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => toggleSort(`sma${period}` as SortKey)}
                          className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white"
                        >
                          <span>SMA {period}</span>
                          <ArrowUpDown className="h-3 w-3" />
                        </button>
                      </th>
                    ))}
                    {extraRulePeriods.map((period) => (
                      <th key={period} className="px-3 py-3 text-right">
                        SMA {period}
                      </th>
                    ))}
                    {(fourHorsemenEnabled || threeMusketeersEnabled || smaMagnetEnabled) && (
                      <th className="px-3 py-3">
                        <button
                          type="button"
                          onClick={() =>
                            toggleSort(
                              fourHorsemenEnabled || threeMusketeersEnabled ? 'horsemen' : 'magnet'
                            )
                          }
                          className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white"
                        >
                          <span>
                            {!fourHorsemenEnabled && !threeMusketeersEnabled && smaMagnetEnabled
                              ? 'SMA Magnet'
                              : threeMusketeersEnabled && !fourHorsemenEnabled
                                ? '3Musketeer'
                                : fourHorsemenEnabled && threeMusketeersEnabled
                                  ? '4H & 3M'
                                  : '4Horsemen'}
                          </span>
                          <ArrowUpDown className="h-3 w-3" />
                        </button>
                      </th>
                    )}
                    <th className="px-3 py-3">
                      <button
                        type="button"
                        onClick={() => toggleSort('priority')}
                        className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white"
                      >
                        <span>{tr('Prioritas', 'Priority')}</span>
                        <ArrowUpDown className="h-3 w-3" />
                      </button>
                    </th>
                    <th className="px-4 py-3 text-right">{tr('Aksi', 'Action')}</th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-slate-100 text-xs dark:divide-slate-800/80">
                  {isScanning && summaryStats.loaded === 0 ? (
                    Array.from({ length: Math.min(6, Math.max(3, universeTickersMeta.length)) }).map(
                      (_, idx) => (
                        <tr key={`skeleton-${idx}`} className="animate-pulse">
                          <td className="px-4 py-3.5">
                            <div className="flex items-center gap-2.5">
                              <div className="h-8 w-8 rounded-lg bg-slate-200 dark:bg-slate-800" />
                              <div className="space-y-1.5">
                                <div className="h-3.5 w-16 rounded bg-slate-200 dark:bg-slate-800" />
                                <div className="h-2.5 w-32 rounded bg-slate-100 dark:bg-slate-800/60" />
                              </div>
                            </div>
                          </td>
                          <td className="px-3 py-3.5 text-right">
                            <div className="ml-auto h-3.5 w-16 rounded bg-slate-200 dark:bg-slate-800" />
                          </td>
                          <td className="px-3 py-3.5 text-right">
                            <div className="ml-auto h-3.5 w-12 rounded bg-slate-200 dark:bg-slate-800" />
                          </td>
                          <td className="px-3 py-3.5">
                            <div className="h-5 w-20 rounded bg-slate-200 dark:bg-slate-800" />
                          </td>
                          {CORE_SMA_COLUMNS.map((period) => (
                            <td key={period} className="px-3 py-3.5 text-right">
                              <div className="ml-auto h-3.5 w-14 rounded bg-slate-200 dark:bg-slate-800" />
                            </td>
                          ))}
                          {extraRulePeriods.map((period) => (
                            <td key={period} className="px-3 py-3.5 text-right">
                              <div className="ml-auto h-3.5 w-14 rounded bg-slate-200 dark:bg-slate-800" />
                            </td>
                          ))}
                          {(fourHorsemenEnabled || threeMusketeersEnabled || smaMagnetEnabled) && (
                            <td className="px-3 py-3.5">
                              <div className="h-5 w-24 rounded bg-slate-200 dark:bg-slate-800" />
                            </td>
                          )}
                          <td className="px-3 py-3.5">
                            <div className="h-7 w-14 rounded bg-slate-200 dark:bg-slate-800" />
                          </td>
                          <td className="px-4 py-3.5 text-right">
                            <div className="ml-auto h-7 w-16 rounded bg-slate-200 dark:bg-slate-800" />
                          </td>
                        </tr>
                      )
                    )
                  ) : filteredRows.length === 0 ? (
                    <tr>
                      <td
                        colSpan={
                          6 +
                          CORE_SMA_COLUMNS.length +
                          extraRulePeriods.length +
                          (fourHorsemenEnabled || threeMusketeersEnabled || smaMagnetEnabled ? 1 : 0)
                        }
                        className="px-4 py-12 text-center"
                      >
                        <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                          {tr(
                            'Tidak ada emiten Stockverse yang memenuhi kriteria saat ini.',
                            'No Stockverse stocks match your active filters.'
                          )}
                        </p>
                        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                          {tr(
                            'Coba matikan switch preset SMA/RSI, ubah filter prioritas, atau perluas kategori Stockverse.',
                            'Try toggling off SMA/RSI preset switches, adjusting priority filter, or expanding Stockverse scope.'
                          )}
                        </p>
                        {hasActiveFilters && (
                          <button
                            type="button"
                            onClick={handleResetAllFilters}
                            className="mt-3 inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                            <span>{tr('Tampilkan Semua Emiten Stockverse', 'Show All Stockverse Stocks')}</span>
                          </button>
                        )}
                      </td>
                    </tr>
                  ) : (
                    paginatedRows.map(({ meta, snap }) => {
                      const status = getFourHorsemenStatus(snap);
                      const pMeta = getPriorityMeta(meta.priority);
                      const periodsToRender = [...CORE_SMA_COLUMNS, ...extraRulePeriods];

                      return (
                        <tr
                          key={meta.ticker}
                          className="transition-colors hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
                        >
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-2.5">
                              <EmitenLogo ticker={meta.ticker} name={meta.name} size="sm" />
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => onOpenChart(meta.ticker)}
                                    className="font-mono text-xs font-bold text-slate-900 hover:text-[#5B21B6] dark:text-white dark:hover:text-violet-300"
                                  >
                                    {meta.ticker}
                                  </button>
                                  <span className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                                    · {meta.universeNames.join(', ')}
                                  </span>
                                </div>
                                <div className="max-w-[230px] truncate text-[11px] text-slate-500 dark:text-slate-400">
                                  {meta.name}
                                </div>
                              </div>
                            </div>
                          </td>

                          <td className="px-3 py-3 text-right font-mono tabular-nums">
                            {snap ? (
                              <div>
                                <div className="font-semibold text-slate-900 dark:text-white">
                                  {formatPriceId(snap.price)}
                                </div>
                                <div
                                  className={`inline-flex items-center gap-0.5 text-[11px] font-medium ${
                                    snap.changePct > 0
                                      ? 'text-emerald-600 dark:text-emerald-400'
                                      : snap.changePct < 0
                                        ? 'text-rose-600 dark:text-rose-400'
                                        : 'text-slate-500 dark:text-slate-400'
                                  }`}
                                >
                                  {snap.changePct > 0 && <TrendingUp className="h-3 w-3" />}
                                  {snap.changePct < 0 && <TrendingDown className="h-3 w-3" />}
                                  <span>{formatSignedPct(snap.changePct)}</span>
                                </div>
                              </div>
                            ) : (
                              <span className="text-slate-400">—</span>
                            )}
                          </td>

                          <td className="px-3 py-3 text-right font-mono tabular-nums">
                            {typeof snap?.rsi14 === 'number' && Number.isFinite(snap.rsi14) ? (
                              (() => {
                                const rsiVal = snap.rsi14;
                                const prevRsiVal = snap.prevRsi14;
                                const delta =
                                  typeof prevRsiVal === 'number' && Number.isFinite(prevRsiVal)
                                    ? Number((rsiVal - prevRsiVal).toFixed(1))
                                    : null;
                                const isCrossUp30 =
                                  typeof prevRsiVal === 'number' &&
                                  Number.isFinite(prevRsiVal) &&
                                  prevRsiVal <= 30 &&
                                  rsiVal > 30;
                                const valueCls =
                                  rsiVal <= 30
                                    ? 'text-emerald-600 dark:text-emerald-400'
                                    : rsiVal >= 70
                                      ? 'text-rose-600 dark:text-rose-400'
                                      : rsiVal >= 50
                                        ? 'text-[#5B21B6] dark:text-violet-300'
                                        : 'text-slate-700 dark:text-slate-200';
                                return (
                                  <div>
                                    <div className={`font-semibold ${valueCls}`}>
                                      {rsiVal.toFixed(1)}
                                    </div>
                                    <div className="text-[10px] text-slate-500 dark:text-slate-400">
                                      {isCrossUp30 ? (
                                        <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                                          ↗ Cross 30
                                        </span>
                                      ) : rsiVal <= 30 ? (
                                        <span className="text-emerald-600/90 dark:text-emerald-400/90">
                                          Oversold
                                        </span>
                                      ) : rsiVal >= 70 ? (
                                        <span className="text-rose-600/90 dark:text-rose-400/90">
                                          Overbought
                                        </span>
                                      ) : delta !== null ? (
                                        <span
                                          className={
                                            delta > 0
                                              ? 'text-emerald-600 dark:text-emerald-400'
                                              : delta < 0
                                                ? 'text-rose-600 dark:text-rose-400'
                                                : 'text-slate-400'
                                          }
                                        >
                                          {delta > 0 ? `+${delta.toFixed(1)}` : delta.toFixed(1)}
                                        </span>
                                      ) : (
                                        '—'
                                      )}
                                    </div>
                                  </div>
                                );
                              })()
                            ) : (
                              <span className="text-slate-400">—</span>
                            )}
                          </td>

                          <td className="px-3 py-3">
                            {snap?.rsiDivergence ? (
                              (() => {
                                const div = snap.rsiDivergence;
                                const isBull = div.type === 'bullish';
                                const freshness =
                                  div.confirmedBarsAgo === 0
                                    ? tr('Hari ini', 'Today')
                                    : tr(
                                        `${div.confirmedBarsAgo}h lalu`,
                                        `${div.confirmedBarsAgo}d ago`
                                      );
                                return (
                                  <button
                                    type="button"
                                    onClick={() => onOpenChart(meta.ticker)}
                                    title={`${isBull ? 'Regular Bullish Divergence' : 'Regular Bearish Divergence'} (${div.startDate} → ${div.endDate}) · Harga ${formatPriceId(div.startPrice)} → ${formatPriceId(div.endPrice)} · RSI ${div.startRsi.toFixed(1)} → ${div.endRsi.toFixed(1)}`}
                                    className="group text-left"
                                  >
                                    <span
                                      className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap transition-colors ${
                                        isBull
                                          ? 'bg-emerald-500/14 text-emerald-700 group-hover:bg-emerald-500/22 dark:text-emerald-300'
                                          : 'bg-rose-500/14 text-rose-700 group-hover:bg-rose-500/22 dark:text-rose-300'
                                      }`}
                                    >
                                      {isBull ? (
                                        <TrendingUp className="h-3 w-3" />
                                      ) : (
                                        <TrendingDown className="h-3 w-3" />
                                      )}
                                      <span>{isBull ? 'Bullish Div' : 'Bearish Div'}</span>
                                    </span>
                                    <div className="mt-0.5 font-mono text-[10px] text-slate-500 whitespace-nowrap dark:text-slate-400">
                                      {isBull ? 'LL / HL' : 'HH / LH'} · {freshness}
                                    </div>
                                  </button>
                                );
                              })()
                            ) : (
                              <span className="font-mono text-slate-400">—</span>
                            )}
                          </td>

                          {periodsToRender.map((period) => {
                            const smaVal = snap?.smas[period] ?? null;
                            const distPct = snap ? getSmaDistancePct(snap.price, smaVal) : null;
                            const isMagnetHit =
                              smaMagnetEnabled &&
                              distPct !== null &&
                              Math.abs(distPct) <= magnetTolerancePct &&
                              Boolean(magnetPeriods[period as SmaPeriod]);
                            return (
                              <td
                                key={period}
                                className="px-3 py-3 text-right font-mono tabular-nums"
                              >
                                {smaVal !== null ? (
                                  <div>
                                    <div className="text-slate-700 dark:text-slate-200">
                                      {formatSmaNumber(smaVal)}
                                    </div>
                                    <div
                                      className={`text-[11px] ${isMagnetHit ? 'font-bold underline decoration-dotted underline-offset-2' : ''} ${
                                        distPct !== null && distPct >= 0
                                          ? 'text-emerald-600 dark:text-emerald-400'
                                          : distPct !== null && distPct < 0
                                            ? 'text-rose-600 dark:text-rose-400'
                                            : 'text-slate-400'
                                      }`}
                                    >
                                      {formatSignedPct(distPct)}
                                    </div>
                                  </div>
                                ) : (
                                  <span className="text-slate-400">—</span>
                                )}
                              </td>
                            );
                          })}

                          {(fourHorsemenEnabled || threeMusketeersEnabled || smaMagnetEnabled) && (
                            <td className="px-3 py-3">
                              <span
                                className={`inline-flex items-center rounded-md px-2 py-1 text-[11px] font-semibold whitespace-nowrap ${status.cls}`}
                              >
                                {status.label}
                              </span>
                            </td>
                          )}

                          <td className="px-3 py-3">
                            <select
                              aria-label={tr(
                                `Ubah prioritas ${meta.ticker}`,
                                `Change priority for ${meta.ticker}`
                              )}
                              value={meta.priority}
                              onChange={(e) =>
                                onSyncTickerPriority(
                                  meta.ticker,
                                  normalizeWatchlistCategory(e.target.value)
                                )
                              }
                              className={`h-7 rounded-md border border-transparent px-2 font-mono text-[11px] font-bold focus:border-[#5B21B6] focus:outline-none ${pMeta.badgeCls}`}
                            >
                              {PRIORITY_TIERS.map((tier) => (
                                <option
                                  key={tier}
                                  value={tier}
                                  className="bg-white text-slate-900 dark:bg-slate-900 dark:text-slate-100"
                                >
                                  {tier}
                                </option>
                              ))}
                            </select>
                          </td>

                          <td className="px-4 py-3 text-right">
                            <button
                              type="button"
                              onClick={() => onOpenChart(meta.ticker)}
                              className="inline-flex h-7 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 text-[11px] font-semibold text-slate-700 whitespace-nowrap transition-colors hover:border-[#5B21B6]/50 hover:text-[#5B21B6] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-violet-400/50 dark:hover:text-violet-300"
                            >
                              <CandlestickChart className="h-3.5 w-3.5" />
                              <span>Chart</span>
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {filteredRows.length > 0 && (
              <div className="flex flex-col items-center justify-between gap-3 border-t border-slate-200 px-5 py-3.5 text-xs text-slate-500 sm:flex-row dark:border-slate-800 dark:text-slate-400">
                <div className="font-mono tabular-nums">
                  {tr('Menampilkan', 'Showing')}{' '}
                  <strong className="text-slate-800 dark:text-slate-200">
                    {(safePage - 1) * pageSize + 1}–
                    {Math.min(safePage * pageSize, filteredRows.length)}
                  </strong>{' '}
                  {tr('dari', 'of')}{' '}
                  <strong className="text-slate-800 dark:text-slate-200">
                    {filteredRows.length}
                  </strong>{' '}
                  {tr('emiten', 'stocks')}
                </div>

                {totalPages > 1 && (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={safePage <= 1}
                      onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                    >
                      <ChevronLeft className="h-3.5 w-3.5" />
                      <span>{tr('Sebelumnya', 'Prev')}</span>
                    </button>
                    <span className="px-2 font-mono text-xs tabular-nums text-slate-700 dark:text-slate-300">
                      {safePage} / {totalPages}
                    </span>
                    <button
                      type="button"
                      disabled={safePage >= totalPages}
                      onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                    >
                      <span>{tr('Berikutnya', 'Next')}</span>
                      <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
};
