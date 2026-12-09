import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CandlestickSeries,
  ColorType,
  CrosshairMode,
  HistogramSeries,
  LineSeries,
  LineStyle,
  PriceScaleMode,
  createChart,
  createSeriesMarkers,
  type IChartApi,
  type IPriceLine,
  type ISeriesApi,
  type ISeriesMarkersPluginApi,
  type LineWidth,
  type SeriesMarker,
  type Time,
} from 'lightweight-charts';
import {
  Activity,
  AlertCircle,
  AlignJustify,
  ArrowDownRight,
  ArrowUpDown,
  ArrowUpRight,
  Bookmark,
  BookmarkPlus,
  Check,
  ChevronDown,
  Clock,
  Copy,
  Eraser,
  Eye,
  EyeOff,
  GitCommitVertical,
  Layers,
  Loader2,
  Lock,
  Magnet,
  Maximize2,
  Minimize2,
  Minus,
  MousePointer2,
  MoveUpRight,
  PanelRightClose,
  PanelRightOpen,
  Pencil,
  Pin,
  Plus,
  Redo2,
  RefreshCw,
  RotateCcw,
  Ruler,
  Scan,
  Search,
  Signal,
  SlidersHorizontal,
  Square,
  StickyNote,
  Trash2,
  TrendingUp,
  Type,
  Undo2,
  Unlock,
  X,
} from 'lucide-react';
import type {
  ComputedTrade,
  DailyWatchlist,
  Emiten,
  PortfolioHolding,
  StockUniverseCategory,
  TradeAction,
  UniverseColor,
  WatchlistCategory,
} from '../types';
import {
  DEFAULT_CHART_INDICATORS,
  RSI_STYLE_META,
  SMA_PERIODS,
  SMA_STYLE_META,
  VOLUME_MA_STYLE_META,
  VWAP_STYLE_META,
  computeAnchoredVwapBandsSeries,
  computeRsiSeries,
  computeSmaSeries,
  computeVolumeMaSeries,
  computeVwapSummary,
  detectRsiDivergences,
  type ChartCandle,
  type ChartIndicatorConfig,
  type RsiDivergenceSignal,
  type SmaPeriod,
  type VwapBandSnapshot,
} from '../utils/chartIndicators';
import {
  VwapBandFillPrimitive,
  type BandPoint,
  type BandSegment,
  type VwapFillBand,
} from '../utils/vwapBandPrimitive';
import { RsiDivergencePrimitive } from '../utils/rsiDivergencePrimitive';
import {
  ChartDrawingPrimitive,
  DRAWING_COLORS,
  roundToIdxTickSize,
  type ChartDrawing,
  type DrawingAnchor,
  type DrawingLineStyle,
  type DrawingToolType,
} from '../utils/chartDrawingPrimitive';
import { formatPct } from '../utils/portfolioEngine';
import {
  PRIORITY_META,
  PRIORITY_TIERS,
  getPriorityMeta,
  getPriorityOrder,
  normalizeWatchlistCategory,
} from '../utils/watchlistPriority';
import { EmitenLogo } from './EmitenLogo';
import { useLanguage } from '../contexts/LanguageContext';

export type ChartTimeframe = '15m' | '30m' | '1h' | '1d' | '1wk' | '1mo';

const TIMEFRAMES: Array<{
  id: ChartTimeframe;
  label: string;
  shortcutCode: string;
  descId: string;
  descEn: string;
}> = [
  { id: '15m', label: '15m', shortcutCode: '15', descId: '15 Menit', descEn: '15 Min' },
  { id: '30m', label: '30m', shortcutCode: '30', descId: '30 Menit', descEn: '30 Min' },
  { id: '1h', label: '1H', shortcutCode: '1H', descId: '1 Jam', descEn: '1 Hour' },
  { id: '1d', label: '1D', shortcutCode: '1D', descId: 'Daily (Harian)', descEn: 'Daily' },
  { id: '1wk', label: '1W', shortcutCode: '1W', descId: '1 Minggu', descEn: '1 Week' },
  { id: '1mo', label: '1M', shortcutCode: '1M', descId: '1 Bulan', descEn: '1 Month' },
];

function resolveTimeframeShortcut(raw: string): ChartTimeframe | null {
  const code = raw.trim().toUpperCase().replace(/\s+/g, '');
  if (!code) return null;
  switch (code) {
    case '15':
    case '15M':
      return '15m';
    case '30':
    case '30M':
      return '30m';
    case '1H':
    case 'H':
    case '60':
    case '60M':
      return '1h';
    case '1D':
    case 'D':
    case 'DAILY':
      return '1d';
    case '1W':
    case '1WK':
    case 'W':
    case 'WEEK':
    case 'WEEKLY':
      return '1wk';
    case '1M':
    case '1MO':
    case 'M':
    case 'MONTH':
    case 'MONTHLY':
      return '1mo';
    default:
      return null;
  }
}

const INDICATORS_STORAGE_KEY = 'bursalog_chart_indicators_v1';
const SCALE_MODE_STORAGE_KEY = 'bursalog_chart_scale_v1';
const RIGHT_SIDEBAR_COLLAPSED_KEY = 'bursalog_chart_right_sidebar_collapsed_v1';
const SIDEBAR_PREFS_STORAGE_KEY = 'bursalog_chart_sidebar_prefs_v1';
const DRAWINGS_STORAGE_KEY = 'bursalog_chart_drawings_v1';
const STAY_IN_DRAW_MODE_KEY = 'matomemasu_chart_stay_in_draw_mode_v1';
const DRAWING_LINE_STYLE_KEY = 'matomemasu_chart_drawing_line_style_v1';
const TICKER_NOTES_STORAGE_KEY = 'matomemasu_chart_ticker_notes_v1';
const TICKER_NOTES_OPEN_KEY = 'matomemasu_chart_ticker_notes_open_v1';

const RSI_PERIOD_PRESETS = [7, 9, 14, 21] as const;
const VOLUME_MA_PERIOD_PRESETS = [10, 20, 50] as const;

type ChartPriceScaleMode = 'normal' | 'logarithmic';

function loadPriceScaleMode(): ChartPriceScaleMode {
  try {
    const raw = window.localStorage.getItem(SCALE_MODE_STORAGE_KEY);
    return raw === 'logarithmic' ? 'logarithmic' : 'normal';
  } catch {
    return 'normal';
  }
}

function loadRightSidebarCollapsed(): boolean {
  try {
    const raw = window.localStorage.getItem(RIGHT_SIDEBAR_COLLAPSED_KEY);
    return raw ? JSON.parse(raw) === true : false;
  } catch {
    return false;
  }
}

const DRAWINGS_SYNC_EVENT = 'matomemasu:chart-drawings-updated';
const TICKER_NOTES_SYNC_EVENT = 'matomemasu:chart-ticker-notes-updated';

interface TickerChartNote {
  text: string;
  updatedAt: string;
}

function loadStayInDrawMode(): boolean {
  try {
    return window.localStorage.getItem(STAY_IN_DRAW_MODE_KEY) === 'true';
  } catch {
    return false;
  }
}

function loadDrawingLineStyle(): DrawingLineStyle {
  try {
    const raw = window.localStorage.getItem(DRAWING_LINE_STYLE_KEY);
    if (raw === 'dashed' || raw === 'dotted' || raw === 'solid') return raw;
    return 'solid';
  } catch {
    return 'solid';
  }
}

function loadTickerNotesOpen(): boolean {
  try {
    return window.localStorage.getItem(TICKER_NOTES_OPEN_KEY) === 'true';
  } catch {
    return false;
  }
}

function loadSavedTickerNotesMap(): Record<string, TickerChartNote> {
  try {
    const raw = window.localStorage.getItem(TICKER_NOTES_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, TickerChartNote>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function saveTickerNoteAtomic(
  ticker: string,
  text: string,
  sourceId: string
): TickerChartNote | null {
  const trimmed = text.trim();
  const entry: TickerChartNote | null = trimmed
    ? { text, updatedAt: new Date().toISOString() }
    : null;
  try {
    const latest = loadSavedTickerNotesMap();
    if (entry) {
      latest[ticker] = entry;
    } else {
      delete latest[ticker];
    }
    window.localStorage.setItem(TICKER_NOTES_STORAGE_KEY, JSON.stringify(latest));
    window.dispatchEvent(
      new CustomEvent(TICKER_NOTES_SYNC_EVENT, {
        detail: { ticker, note: entry, sourceId },
      })
    );
  } catch {
    // ignore storage quota errors
  }
  return entry;
}

function loadSavedDrawingsMap(): Record<string, ChartDrawing[]> {
  try {
    const raw = window.localStorage.getItem(DRAWINGS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, ChartDrawing[]>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function saveTickerDrawingsAtomic(
  ticker: string,
  nextList: ChartDrawing[],
  sourceId: string
): void {
  try {
    const latest = loadSavedDrawingsMap();
    if (nextList.length > 0) {
      latest[ticker] = nextList;
    } else {
      delete latest[ticker];
    }
    window.localStorage.setItem(DRAWINGS_STORAGE_KEY, JSON.stringify(latest));
    window.dispatchEvent(
      new CustomEvent(DRAWINGS_SYNC_EVENT, {
        detail: { ticker, drawings: nextList, sourceId },
      })
    );
  } catch {
    // ignore storage quota errors
  }
}

type SidebarSortMode =
  | 'default'
  | 'alpha_asc'
  | 'alpha_desc'
  | 'category'
  | 'change_desc'
  | 'change_asc';

interface ChartSidebarPrefs {
  watchlistOpen?: boolean;
  stockverseOpen?: boolean;
  selectedWatchlistDate?: string;
  selectedUniverseId?: string;
  watchlistSort?: SidebarSortMode;
  stockverseSort?: SidebarSortMode;
}

const VALID_SIDEBAR_SORTS: readonly SidebarSortMode[] = [
  'default',
  'alpha_asc',
  'alpha_desc',
  'category',
  'change_desc',
  'change_asc',
];

function loadChartSidebarPrefs(tabId?: string): ChartSidebarPrefs {
  try {
    const raw = window.localStorage.getItem(SIDEBAR_PREFS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as {
      last?: ChartSidebarPrefs;
      byTab?: Record<string, ChartSidebarPrefs>;
    };
    if (!parsed || typeof parsed !== 'object') return {};
    const fromTab = tabId && parsed.byTab ? parsed.byTab[tabId] : undefined;
    return fromTab ?? parsed.last ?? {};
  } catch {
    return {};
  }
}

function saveChartSidebarPrefs(prefs: ChartSidebarPrefs, tabId?: string): void {
  try {
    const raw = window.localStorage.getItem(SIDEBAR_PREFS_STORAGE_KEY);
    let parsed: { last?: ChartSidebarPrefs; byTab?: Record<string, ChartSidebarPrefs> } = {};
    if (raw) {
      const candidate = JSON.parse(raw);
      if (candidate && typeof candidate === 'object') {
        parsed = candidate;
      }
    }
    const nextByTab: Record<string, ChartSidebarPrefs> = { ...(parsed.byTab ?? {}) };
    if (tabId) {
      nextByTab[tabId] = prefs;
      // Keep storage bounded to recent 24 tabs
      const keys = Object.keys(nextByTab);
      if (keys.length > 24) {
        for (const k of keys.slice(0, keys.length - 24)) {
          delete nextByTab[k];
        }
      }
    }
    window.localStorage.setItem(
      SIDEBAR_PREFS_STORAGE_KEY,
      JSON.stringify({ last: prefs, byTab: nextByTab })
    );
  } catch {
    // ignore storage quota errors
  }
}

// Priority metadata & ordering shared via ../utils/watchlistPriority (S, A, B, C, D, E, F)

interface ChartApiResponse {
  ticker: string;
  timeframe: ChartTimeframe;
  intraday: boolean;
  candles: ChartCandle[];
  meta?: {
    price: number;
    prevClose: number;
    change: number;
    changePct: number;
    marketTime?: string | null;
  };
  fetchedAt?: string;
  fromCache?: boolean;
  error?: string;
}

interface CrosshairReadout {
  candle: ChartCandle;
  changePct: number;
  smaValues: Partial<Record<SmaPeriod, number>>;
  qVwap?: VwapBandSnapshot;
  yVwap?: VwapBandSnapshot;
  rsi?: number;
  volumeMa?: number;
}

interface ChartViewProps {
  emitens: Emiten[];
  holdings: PortfolioHolding[];
  trades: ComputedTrade[];
  dailyWatchlists: DailyWatchlist[];
  stockUniverse: StockUniverseCategory[];
  selectedTicker: string;
  onSelectTicker: (ticker: string) => void;
  tabId?: string;
  isVisible?: boolean;
  initialTimeframe?: ChartTimeframe;
  onTimeframeChange?: (timeframe: ChartTimeframe) => void;
  isDark: boolean;
  hideAmounts?: boolean;
  onQuickTrade?: (ticker: string, action: TradeAction) => void;
  onSyncTickerPriority?: (
    ticker: string,
    category: WatchlistCategory,
    preferredWatchlistDate?: string
  ) => void;
  onAddWatchlistItem: (
    date: string,
    ticker: string,
    category: WatchlistCategory,
    note: string
  ) => void;
  onUpdateWatchlistItem?: (
    date: string,
    itemId: string,
    updates: { category?: WatchlistCategory; note?: string }
  ) => void;
  onDeleteWatchlistItem: (date: string, itemId: string) => void;
  onAddUniverseItem: (
    categoryId: string,
    ticker: string,
    category: WatchlistCategory,
    note: string
  ) => void;
  onUpdateUniverseItem?: (
    categoryId: string,
    itemId: string,
    updates: { category?: WatchlistCategory; note?: string }
  ) => void;
  onDeleteUniverseItem: (categoryId: string, itemId: string) => void;
  onSaveUniverseCategory: (
    data: { name: string; description: string; color: UniverseColor },
    existingId?: string
  ) => string;
  marketFeedConnected?: boolean;
  isCheckingMarketFeed?: boolean;
  onCheckMarketFeed?: () => void;
  onReportMarketFeedStatus?: (connected: boolean) => void;
  onSyncQuotes?: (
    updates: Record<
      string,
      { price: number; prevClose: number; changePct: number; fetchedAt?: string }
    >
  ) => void;
}

type SidebarListSection = 'search' | 'watchlist' | 'stockverse';

function getTodayWibDateString(): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '00';
  return `${get('year')}-${get('month')}-${get('day')}`;
}

function loadIndicatorConfig(): ChartIndicatorConfig {
  try {
    const raw = window.localStorage.getItem(INDICATORS_STORAGE_KEY);
    if (!raw) return DEFAULT_CHART_INDICATORS;
    const parsed = JSON.parse(raw) as Partial<ChartIndicatorConfig>;
    return {
      sma: {
        ...DEFAULT_CHART_INDICATORS.sma,
        ...(parsed.sma ?? {}),
      },
      quarterlyVwap:
        typeof parsed.quarterlyVwap === 'boolean'
          ? parsed.quarterlyVwap
          : DEFAULT_CHART_INDICATORS.quarterlyVwap,
      quarterlyVwapSd1:
        typeof parsed.quarterlyVwapSd1 === 'boolean'
          ? parsed.quarterlyVwapSd1
          : DEFAULT_CHART_INDICATORS.quarterlyVwapSd1,
      quarterlyVwapSd2:
        typeof parsed.quarterlyVwapSd2 === 'boolean'
          ? parsed.quarterlyVwapSd2
          : DEFAULT_CHART_INDICATORS.quarterlyVwapSd2,
      yearlyVwap:
        typeof parsed.yearlyVwap === 'boolean'
          ? parsed.yearlyVwap
          : DEFAULT_CHART_INDICATORS.yearlyVwap,
      yearlyVwapSd1:
        typeof parsed.yearlyVwapSd1 === 'boolean'
          ? parsed.yearlyVwapSd1
          : DEFAULT_CHART_INDICATORS.yearlyVwapSd1,
      yearlyVwapSd2:
        typeof parsed.yearlyVwapSd2 === 'boolean'
          ? parsed.yearlyVwapSd2
          : DEFAULT_CHART_INDICATORS.yearlyVwapSd2,
      showRsi:
        typeof parsed.showRsi === 'boolean'
          ? parsed.showRsi
          : DEFAULT_CHART_INDICATORS.showRsi,
      showRsiDivergence:
        typeof parsed.showRsiDivergence === 'boolean'
          ? parsed.showRsiDivergence
          : DEFAULT_CHART_INDICATORS.showRsiDivergence,
      rsiPeriod:
        typeof parsed.rsiPeriod === 'number' &&
        Number.isFinite(parsed.rsiPeriod) &&
        parsed.rsiPeriod >= 2 &&
        parsed.rsiPeriod <= 50
          ? Math.round(parsed.rsiPeriod)
          : DEFAULT_CHART_INDICATORS.rsiPeriod,
      showVolume:
        typeof parsed.showVolume === 'boolean'
          ? parsed.showVolume
          : DEFAULT_CHART_INDICATORS.showVolume,
      showVolumeMa:
        typeof parsed.showVolumeMa === 'boolean'
          ? parsed.showVolumeMa
          : DEFAULT_CHART_INDICATORS.showVolumeMa,
      volumeMaPeriod:
        typeof parsed.volumeMaPeriod === 'number' &&
        Number.isFinite(parsed.volumeMaPeriod) &&
        parsed.volumeMaPeriod >= 2 &&
        parsed.volumeMaPeriod <= 200
          ? Math.round(parsed.volumeMaPeriod)
          : DEFAULT_CHART_INDICATORS.volumeMaPeriod,
      showAvgPriceLine:
        typeof parsed.showAvgPriceLine === 'boolean'
          ? parsed.showAvgPriceLine
          : DEFAULT_CHART_INDICATORS.showAvgPriceLine,
      showTradeMarkers:
        typeof parsed.showTradeMarkers === 'boolean'
          ? parsed.showTradeMarkers
          : DEFAULT_CHART_INDICATORS.showTradeMarkers,
    };
  } catch {
    return DEFAULT_CHART_INDICATORS;
  }
}

function formatVolumeCompact(vol: number): string {
  if (!Number.isFinite(vol) || vol <= 0) return '0';
  if (vol >= 1_000_000_000) return `${(vol / 1_000_000_000).toFixed(2)} M`;
  if (vol >= 1_000_000) return `${(vol / 1_000_000).toFixed(2)} Jt`;
  if (vol >= 1_000) return `${(vol / 1_000).toFixed(1)} Rb`;
  return String(Math.round(vol));
}

function formatPriceNumber(value: number): string {
  if (!Number.isFinite(value)) return '—';
  return Math.round(value).toLocaleString('id-ID', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  });
}

function formatCandleTimeLabel(candle: ChartCandle, intraday: boolean): string {
  if (!intraday || typeof candle.time !== 'number') {
    return candle.wibDate;
  }
  const dt = new Date(candle.time * 1000);
  const hh = String(dt.getUTCHours()).padStart(2, '0');
  const mm = String(dt.getUTCMinutes()).padStart(2, '0');
  return `${candle.wibDate} ${hh}:${mm} WIB`;
}

function calcDiffPct(currentPrice: number, vwapValue: number | null | undefined): number | null {
  if (!vwapValue || !Number.isFinite(vwapValue) || vwapValue <= 0) return null;
  if (!Number.isFinite(currentPrice) || currentPrice <= 0) return null;
  return ((currentPrice - vwapValue) / vwapValue) * 100;
}

export const ChartView: React.FC<ChartViewProps> = ({
  emitens,
  holdings,
  trades,
  dailyWatchlists,
  stockUniverse,
  selectedTicker,
  onSelectTicker,
  onAddWatchlistItem,
  onUpdateWatchlistItem,
  onDeleteWatchlistItem,
  onAddUniverseItem,
  onUpdateUniverseItem,
  onDeleteUniverseItem,
  onSaveUniverseCategory,
  onSyncTickerPriority,
  tabId,
  isVisible = true,
  initialTimeframe = '1d',
  onTimeframeChange,
  marketFeedConnected = true,
  isCheckingMarketFeed = false,
  onCheckMarketFeed,
  onReportMarketFeedStatus,
  onSyncQuotes,
}) => {
  const { tr } = useLanguage();
  const onReportFeedStatusRef = useRef(onReportMarketFeedStatus);
  onReportFeedStatusRef.current = onReportMarketFeedStatus;
  const onSyncQuotesRef = useRef(onSyncQuotes);
  onSyncQuotesRef.current = onSyncQuotes;

  const [liveSidebarQuotes, setLiveSidebarQuotes] = useState<
    Record<string, { price: number; prevClose: number; changePct: number }>
  >({});
  const [timeframe, setTimeframeState] = useState<ChartTimeframe>(initialTimeframe);
  const setTimeframe = useCallback(
    (nextTf: ChartTimeframe) => {
      setTimeframeState(nextTf);
      onTimeframeChange?.(nextTf);
    },
    [onTimeframeChange]
  );
  const [indicatorConfig, setIndicatorConfig] = useState<ChartIndicatorConfig>(() =>
    loadIndicatorConfig()
  );
  const [priceScaleMode, setPriceScaleMode] = useState<ChartPriceScaleMode>(() =>
    loadPriceScaleMode()
  );
  const [indicatorModalOpen, setIndicatorModalOpen] = useState(false);
  const [isChartFullscreen, setIsChartFullscreen] = useState(false);
  const [fullscreenSidebarOpen, setFullscreenSidebarOpen] = useState(false);
  const [timeframePopupOpen, setTimeframePopupOpen] = useState(false);
  const [timeframeInput, setTimeframeInput] = useState('');
  const [timeframeHighlightIdx, setTimeframeHighlightIdx] = useState(0);
  const [timeframeError, setTimeframeError] = useState<string | null>(null);
  const timeframeInputRef = useRef<HTMLInputElement | null>(null);
  const [tickerPopupOpen, setTickerPopupOpen] = useState(false);
  const [tickerInput, setTickerInput] = useState('');
  const [tickerHighlightIdx, setTickerHighlightIdx] = useState(0);
  const tickerInputRef = useRef<HTMLInputElement | null>(null);
  const tickerItemRefs = useRef<Map<number, HTMLButtonElement>>(new Map());

  // Quick-add to Watchlist Harian / Stockverse popover state
  const [savePopoverOpen, setSavePopoverOpen] = useState(false);
  const [saveTargetTab, setSaveTargetTab] = useState<'watchlist' | 'stockverse'>('watchlist');
  const [saveWatchlistDate, setSaveWatchlistDate] = useState<string>(() => getTodayWibDateString());
  const [saveUniverseId, setSaveUniverseId] = useState<string>(() => stockUniverse[0]?.id ?? '');
  const [saveNewCategoryName, setSaveNewCategoryName] = useState('');
  const [saveCreatingCategory, setSaveCreatingCategory] = useState(false);
  const [savePriority, setSavePriority] = useState<WatchlistCategory>('S');
  const [saveNote, setSaveNote] = useState('');
  const savePopoverRef = useRef<HTMLDivElement | null>(null);
  const [openSidebarPriorityKey, setOpenSidebarPriorityKey] = useState<string | null>(null);

  // Right sidebar state: collapsible rail + search + Watchlist Harian dropdown + Stockverse dropdown + ArrowUp/Down nav
  const initialSidebarPrefs = useMemo(() => loadChartSidebarPrefs(tabId), [tabId]);
  const [rightSidebarCollapsed, setRightSidebarCollapsed] = useState<boolean>(() =>
    loadRightSidebarCollapsed()
  );
  const [sidebarSearch, setSidebarSearch] = useState('');
  const [watchlistOpen, setWatchlistOpen] = useState<boolean>(
    () => initialSidebarPrefs.watchlistOpen ?? true
  );
  const [stockverseOpen, setStockverseOpen] = useState<boolean>(
    () => initialSidebarPrefs.stockverseOpen ?? true
  );
  const [activeSidebarSection, setActiveSidebarSection] = useState<SidebarListSection | null>(null);
  const activeSidebarRowIdxRef = useRef<number>(-1);
  const sidebarRowRefs = useRef<Map<string, HTMLElement>>(new Map());
  const sidebarSearchInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        RIGHT_SIDEBAR_COLLAPSED_KEY,
        JSON.stringify(rightSidebarCollapsed)
      );
    } catch {
      // ignore
    }
  }, [rightSidebarCollapsed]);

  const sortedWatchlists = useMemo(
    () => [...dailyWatchlists].sort((a, b) => b.date.localeCompare(a.date)),
    [dailyWatchlists]
  );

  const [selectedWatchlistDate, setSelectedWatchlistDate] = useState<string>(() => {
    const saved = initialSidebarPrefs.selectedWatchlistDate;
    if (saved && sortedWatchlists.some((w) => w.date === saved)) return saved;
    return sortedWatchlists[0]?.date ?? '';
  });
  const [selectedUniverseId, setSelectedUniverseId] = useState<string>(() => {
    const saved = initialSidebarPrefs.selectedUniverseId;
    if (saved && (saved === 'ALL' || stockUniverse.some((c) => c.id === saved))) {
      return saved;
    }
    return 'ALL';
  });
  const [watchlistSort, setWatchlistSort] = useState<SidebarSortMode>(() => {
    const saved = initialSidebarPrefs.watchlistSort;
    return saved && VALID_SIDEBAR_SORTS.includes(saved) ? saved : 'default';
  });
  const [stockverseSort, setStockverseSort] = useState<SidebarSortMode>(() => {
    const saved = initialSidebarPrefs.stockverseSort;
    return saved && VALID_SIDEBAR_SORTS.includes(saved) ? saved : 'default';
  });

  // Persist sidebar category, watchlist date, sort & collapse states so switching menus or reloading never resets them
  useEffect(() => {
    saveChartSidebarPrefs(
      {
        watchlistOpen,
        stockverseOpen,
        selectedWatchlistDate,
        selectedUniverseId,
        watchlistSort,
        stockverseSort,
      },
      tabId
    );
  }, [
    tabId,
    watchlistOpen,
    stockverseOpen,
    selectedWatchlistDate,
    selectedUniverseId,
    watchlistSort,
    stockverseSort,
  ]);

  // Keep selectedWatchlistDate synced if watchlists update
  useEffect(() => {
    if (sortedWatchlists.length === 0) {
      if (selectedWatchlistDate !== '') setSelectedWatchlistDate('');
      return;
    }
    if (!sortedWatchlists.some((w) => w.date === selectedWatchlistDate)) {
      setSelectedWatchlistDate(sortedWatchlists[0].date);
    }
  }, [sortedWatchlists, selectedWatchlistDate]);

  // Keep selectedUniverseId synced if categories update
  useEffect(() => {
    if (
      selectedUniverseId !== 'ALL' &&
      !stockUniverse.some((cat) => cat.id === selectedUniverseId)
    ) {
      setSelectedUniverseId('ALL');
    }
  }, [stockUniverse, selectedUniverseId]);

  // Chart API data state
  const [candles, setCandles] = useState<ChartCandle[]>([]);
  const [dailyCandlesForVwap, setDailyCandlesForVwap] = useState<ChartCandle[]>([]);
  const dailyCandlesCacheRef = useRef<Map<string, ChartCandle[]>>(new Map());
  const [isIntraday, setIsIntraday] = useState(false);
  const [chartMeta, setChartMeta] = useState<ChartApiResponse['meta']>(undefined);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [hoveredReadout, setHoveredReadout] = useState<CrosshairReadout | null>(null);

  // Lightweight Charts refs
  const chartContainerRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const candleSeriesRef = useRef<ISeriesApi<'Candlestick'> | null>(null);
  const volumeSeriesRef = useRef<ISeriesApi<'Histogram'> | null>(null);
  const volumeMaSeriesRef = useRef<ISeriesApi<'Line'> | null>(null);
  const smaSeriesRefs = useRef<Partial<Record<SmaPeriod, ISeriesApi<'Line'>>>>({});
  const qVwapSeriesRef = useRef<ISeriesApi<'Line'> | null>(null);
  const qVwapBandRefs = useRef<{
    upper1: ISeriesApi<'Line'> | null;
    lower1: ISeriesApi<'Line'> | null;
    upper2: ISeriesApi<'Line'> | null;
    lower2: ISeriesApi<'Line'> | null;
  }>({ upper1: null, lower1: null, upper2: null, lower2: null });
  const yVwapSeriesRef = useRef<ISeriesApi<'Line'> | null>(null);
  const yVwapBandRefs = useRef<{
    upper1: ISeriesApi<'Line'> | null;
    lower1: ISeriesApi<'Line'> | null;
    upper2: ISeriesApi<'Line'> | null;
    lower2: ISeriesApi<'Line'> | null;
  }>({ upper1: null, lower1: null, upper2: null, lower2: null });
  const avgPriceLineRef = useRef<IPriceLine | null>(null);
  const markersPluginRef = useRef<ISeriesMarkersPluginApi<Time> | null>(null);
  const vwapBandFillRef = useRef<VwapBandFillPrimitive | null>(null);
  const drawingPrimitiveRef = useRef<ChartDrawingPrimitive | null>(null);
  const priceDivergencePrimitiveRef = useRef<RsiDivergencePrimitive | null>(null);

  // Synced RSI Sub-pane refs
  const rsiContainerRef = useRef<HTMLDivElement | null>(null);
  const rsiChartRef = useRef<IChartApi | null>(null);
  const rsiSeriesRef = useRef<ISeriesApi<'Line'> | null>(null);
  const rsiDivergencePrimitiveRef = useRef<RsiDivergencePrimitive | null>(null);
  const syncingRangeRef = useRef(false);

  // Interactive Drawing Tools state (persisted per ticker)
  const [drawingsByTicker, setDrawingsByTicker] = useState<Record<string, ChartDrawing[]>>(() =>
    loadSavedDrawingsMap()
  );
  const [activeTool, setActiveTool] = useState<DrawingToolType>('cursor');
  const [stayInDrawMode, setStayInDrawMode] = useState<boolean>(() => loadStayInDrawMode());
  const [shiftMeasureHeld, setShiftMeasureHeld] = useState(false);
  const effectiveTool: DrawingToolType = shiftMeasureHeld ? 'measure' : activeTool;
  const [drawingColor, setDrawingColor] = useState<string>(DRAWING_COLORS[0].value);
  const [drawingLineWidth, setDrawingLineWidth] = useState<number>(2);
  const [drawingLineStyle, setDrawingLineStyle] = useState<DrawingLineStyle>(() =>
    loadDrawingLineStyle()
  );
  const [colorMenuOpen, setColorMenuOpen] = useState(false);
  const [lineStyleMenuOpen, setLineStyleMenuOpen] = useState(false);
  const [toolbarMenuTop, setToolbarMenuTop] = useState<number>(120);
  const toolbarScrollRef = useRef<HTMLDivElement | null>(null);
  const [magnetEnabled, setMagnetEnabled] = useState(false);
  const [ctrlMagnetHeld, setCtrlMagnetHeld] = useState(false);
  const effectiveMagnet = magnetEnabled || ctrlMagnetHeld;
  const [drawingsVisible, setDrawingsVisible] = useState(true);
  const [selectedDrawingId, setSelectedDrawingId] = useState<string | null>(null);
  const [draftDrawing, setDraftDrawing] = useState<ChartDrawing | null>(null);
  const [undoStack, setUndoStack] = useState<ChartDrawing[][]>([]);
  const [redoStack, setRedoStack] = useState<ChartDrawing[][]>([]);
  const [hoveringMovable, setHoveringMovable] = useState(false);
  const [isDraggingDrawing, setIsDraggingDrawing] = useState(false);
  const [pendingTextAnchor, setPendingTextAnchor] = useState<{
    anchor: DrawingAnchor;
    x: number;
    y: number;
  } | null>(null);
  const [pendingTextValue, setPendingTextValue] = useState('');
  const [editingDrawing, setEditingDrawing] = useState<{
    id: string;
    type: ChartDrawing['type'];
    text: string;
    price: string;
    targetPrice: string;
    stopPrice: string;
  } | null>(null);
  const [tickerNotesByTicker, setTickerNotesByTicker] = useState<
    Record<string, TickerChartNote>
  >(() => loadSavedTickerNotesMap());
  const [tickerNotesOpen, setTickerNotesOpen] = useState<boolean>(() => loadTickerNotesOpen());
  const dragHandleRef = useRef<{
    drawingId: string;
    handleIndex: number;
    snapshot: ChartDrawing[];
    moved: boolean;
  } | null>(null);
  const dragBodyRef = useRef<{
    drawingId: string;
    startLogical: number;
    startPrice: number;
    initialPoints: DrawingAnchor[];
    snapshot: ChartDrawing[];
    moved: boolean;
  } | null>(null);
  const brushDraftRef = useRef<ChartDrawing | null>(null);
  const lastBrushScreenRef = useRef<{ x: number; y: number } | null>(null);
  const shiftMeasureDragStartRef = useRef<{ x: number; y: number } | null>(null);
  const drawingSyncSourceIdRef = useRef<string>(
    tabId || `chart-${Math.random().toString(36).slice(2, 9)}`
  );
  const candlesRef = useRef<ChartCandle[]>([]);

  useEffect(() => {
    candlesRef.current = candles;
  }, [candles]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STAY_IN_DRAW_MODE_KEY, String(stayInDrawMode));
    } catch {
      // ignore
    }
  }, [stayInDrawMode]);

  useEffect(() => {
    try {
      window.localStorage.setItem(TICKER_NOTES_OPEN_KEY, String(tickerNotesOpen));
    } catch {
      // ignore
    }
  }, [tickerNotesOpen]);

  // Keep drawings & per-ticker notes synced in real time across multiple open Chart tabs and browser windows (zero overwrite)
  useEffect(() => {
    const handleSamePageSync = (event: Event) => {
      const detail = (
        event as CustomEvent<{ ticker?: string; drawings?: ChartDrawing[]; sourceId?: string }>
      ).detail;
      if (!detail || !detail.ticker || detail.sourceId === drawingSyncSourceIdRef.current) return;
      const targetTicker = detail.ticker;
      const syncedList = Array.isArray(detail.drawings) ? detail.drawings : [];
      setDrawingsByTicker((prev) => ({
        ...prev,
        [targetTicker]: syncedList,
      }));
    };

    const handleNotesSync = (event: Event) => {
      const detail = (
        event as CustomEvent<{
          ticker?: string;
          note?: TickerChartNote | null;
          sourceId?: string;
        }>
      ).detail;
      if (!detail || !detail.ticker || detail.sourceId === drawingSyncSourceIdRef.current) return;
      const targetTicker = detail.ticker;
      setTickerNotesByTicker((prev) => {
        const next = { ...prev };
        if (detail.note) {
          next[targetTicker] = detail.note;
        } else {
          delete next[targetTicker];
        }
        return next;
      });
    };

    const handleCrossWindowStorage = (event: StorageEvent) => {
      if (event.key === DRAWINGS_STORAGE_KEY) {
        setDrawingsByTicker(loadSavedDrawingsMap());
      } else if (event.key === TICKER_NOTES_STORAGE_KEY) {
        setTickerNotesByTicker(loadSavedTickerNotesMap());
      }
    };

    window.addEventListener(DRAWINGS_SYNC_EVENT, handleSamePageSync);
    window.addEventListener(TICKER_NOTES_SYNC_EVENT, handleNotesSync);
    window.addEventListener('storage', handleCrossWindowStorage);
    return () => {
      window.removeEventListener(DRAWINGS_SYNC_EVENT, handleSamePageSync);
      window.removeEventListener(TICKER_NOTES_SYNC_EVENT, handleNotesSync);
      window.removeEventListener('storage', handleCrossWindowStorage);
    };
  }, []);

  // Persist indicator preferences
  useEffect(() => {
    try {
      window.localStorage.setItem(INDICATORS_STORAGE_KEY, JSON.stringify(indicatorConfig));
    } catch {
      // ignore
    }
  }, [indicatorConfig]);

  // Persist arithmetic / logarithmic price scale mode
  useEffect(() => {
    try {
      window.localStorage.setItem(SCALE_MODE_STORAGE_KEY, priceScaleMode);
    } catch {
      // ignore
    }
  }, [priceScaleMode]);

  // Close indicator popout on Escape
  useEffect(() => {
    if (!isVisible || !indicatorModalOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIndicatorModalOpen(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isVisible, indicatorModalOpen]);

  const normalizedTicker = (selectedTicker || 'BBCA').toUpperCase();

  const emitenMap = useMemo(() => {
    const map = new Map<string, Emiten>();
    for (const e of emitens) map.set(e.ticker, e);
    return map;
  }, [emitens]);

  const currentEmiten = emitenMap.get(normalizedTicker);

  const activeHolding = useMemo(
    () => holdings.find((h) => h.ticker === normalizedTicker) ?? null,
    [holdings, normalizedTicker]
  );

  // Filtered emitens for Right Sidebar search
  const searchResults = useMemo(() => {
    const q = sidebarSearch.trim().toLowerCase();
    if (!q) return [];
    return emitens
      .filter(
        (e) =>
          e.ticker.toLowerCase().includes(q) ||
          e.name.toLowerCase().includes(q) ||
          e.sector.toLowerCase().includes(q)
      )
      .sort((a, b) => {
        const aExact = a.ticker.toLowerCase() === q ? 1 : 0;
        const bExact = b.ticker.toLowerCase() === q ? 1 : 0;
        if (aExact !== bExact) return bExact - aExact;
        const aStarts = a.ticker.toLowerCase().startsWith(q) ? 1 : 0;
        const bStarts = b.ticker.toLowerCase().startsWith(q) ? 1 : 0;
        if (aStarts !== bStarts) return bStarts - aStarts;
        return a.ticker.localeCompare(b.ticker);
      })
      .slice(0, 60);
  }, [emitens, sidebarSearch]);

  const activeDailyWatchlist = useMemo(
    () => sortedWatchlists.find((w) => w.date === selectedWatchlistDate) ?? null,
    [sortedWatchlists, selectedWatchlistDate]
  );

  const getSidebarQuote = useCallback(
    (ticker: string): { price: number; changePct: number } => {
      const upper = ticker.toUpperCase();
      if (upper === normalizedTicker && chartMeta && (timeframe === '1d' || isIntraday)) {
        return { price: chartMeta.price, changePct: chartMeta.changePct };
      }
      const live = liveSidebarQuotes[upper];
      if (live) {
        return { price: live.price, changePct: live.changePct };
      }
      const em = emitenMap.get(upper);
      return {
        price: em?.lastPrice ?? 0,
        changePct: em?.changePct ?? 0,
      };
    },
    [normalizedTicker, chartMeta, timeframe, isIntraday, liveSidebarQuotes, emitenMap]
  );

  const sortSidebarList = useCallback(
    <T extends { ticker: string }>(
      items: T[],
      mode: SidebarSortMode,
      getCategory: (item: T) => WatchlistCategory
    ): T[] => {
      if (mode === 'default') return items;
      return [...items].sort((a, b) => {
        if (mode === 'alpha_asc') return a.ticker.localeCompare(b.ticker);
        if (mode === 'alpha_desc') return b.ticker.localeCompare(a.ticker);
        if (mode === 'category') {
          const rankDiff = getPriorityOrder(getCategory(a)) - getPriorityOrder(getCategory(b));
          return rankDiff !== 0 ? rankDiff : a.ticker.localeCompare(b.ticker);
        }
        const aChange = getSidebarQuote(a.ticker).changePct;
        const bChange = getSidebarQuote(b.ticker).changePct;
        if (mode === 'change_desc') {
          return bChange !== aChange ? bChange - aChange : a.ticker.localeCompare(b.ticker);
        }
        // change_asc (tertinggi turun / lowest changePct first)
        return aChange !== bChange ? aChange - bChange : a.ticker.localeCompare(b.ticker);
      });
    },
    [getSidebarQuote]
  );

  const sortedWatchlistItems = useMemo(
    () =>
      sortSidebarList(
        activeDailyWatchlist?.items ?? [],
        watchlistSort,
        (item) => item.category
      ),
    [activeDailyWatchlist, watchlistSort, sortSidebarList]
  );

  const stockverseItems = useMemo(() => {
    const categories =
      selectedUniverseId === 'ALL'
        ? stockUniverse
        : stockUniverse.filter((c) => c.id === selectedUniverseId);

    const byTicker = new Map<
      string,
      {
        id: string;
        ticker: string;
        categoryName: string;
        extraCategoryCount: number;
        priority: WatchlistCategory;
        note: string;
        entries: Array<{ categoryId: string; itemId: string }>;
      }
    >();

    for (const cat of categories) {
      for (const item of cat.items) {
        const key = item.ticker.trim().toUpperCase();
        const existing = byTicker.get(key);
        if (!existing) {
          byTicker.set(key, {
            id: item.id,
            ticker: key,
            categoryName: cat.name,
            extraCategoryCount: 0,
            priority: item.category,
            note: item.note,
            entries: [{ categoryId: cat.id, itemId: item.id }],
          });
        } else {
          existing.extraCategoryCount += 1;
          existing.entries.push({ categoryId: cat.id, itemId: item.id });
          // Keep the higher-conviction priority rank across categories
          if (getPriorityOrder(item.category) < getPriorityOrder(existing.priority)) {
            existing.priority = normalizeWatchlistCategory(item.category);
          }
          if (!existing.note && item.note) {
            existing.note = item.note;
          }
        }
      }
    }

    const list = Array.from(byTicker.values()).map((entry) => ({
      id: entry.id,
      ticker: entry.ticker,
      categoryName:
        entry.extraCategoryCount > 0
          ? `${entry.categoryName} +${entry.extraCategoryCount}`
          : entry.categoryName,
      priority: entry.priority,
      note: entry.note,
      entries: entry.entries,
    }));

    return sortSidebarList(list, stockverseSort, (item) => item.priority);
  }, [stockUniverse, selectedUniverseId, stockverseSort, sortSidebarList]);

  // Fetch OHLCV candles from Express /api/chart/:ticker (with race-condition guard for rapid ↑/↓ nav)
  const fetchSeqRef = useRef(0);
  const fetchChartData = useCallback(
    async (ticker: string, tf: ChartTimeframe, forceRefresh = false) => {
      const seq = ++fetchSeqRef.current;
      setIsLoading(true);
      setErrorMsg(null);
      const cachedDaily = dailyCandlesCacheRef.current.get(ticker);
      if (tf === '1d') {
        setDailyCandlesForVwap(cachedDaily ?? []);
      }
      try {
        const url = `/api/chart/${encodeURIComponent(ticker)}?timeframe=${tf}${
          forceRefresh ? '&refresh=1' : ''
        }`;
        const response = await fetch(url, { cache: 'no-store' });
        const data = (await response.json()) as ChartApiResponse;
        if (seq !== fetchSeqRef.current) return;
        if (!response.ok || !Array.isArray(data.candles) || data.candles.length === 0) {
          throw new Error(data.error || 'Data chart historis belum tersedia untuk emiten ini.');
        }
        setCandles(data.candles);
        setIsIntraday(Boolean(data.intraday));
        setChartMeta(data.meta);
        setHoveredReadout(null);
        if (!data.fromCache) {
          onReportFeedStatusRef.current?.(true);
        }

        // Sync fresh chart price & daily changePct directly into the right sidebar & app emitens
        if (data.meta && (tf === '1d' || Boolean(data.intraday))) {
          const upper = ticker.toUpperCase();
          const freshQuote = {
            price: data.meta.price,
            prevClose: data.meta.prevClose,
            changePct: data.meta.changePct,
          };
          setLiveSidebarQuotes((prev) => {
            const cur = prev[upper];
            if (
              cur &&
              cur.price === freshQuote.price &&
              cur.prevClose === freshQuote.prevClose &&
              cur.changePct === freshQuote.changePct
            ) {
              return prev;
            }
            return { ...prev, [upper]: freshQuote };
          });
          onSyncQuotesRef.current?.({
            [upper]: { ...freshQuote, fetchedAt: data.fetchedAt },
          });
        }

        if (tf === '1d') {
          dailyCandlesCacheRef.current.set(ticker, data.candles);
          setDailyCandlesForVwap(data.candles);
        }
      } catch (err) {
        if (seq !== fetchSeqRef.current) return;
        const msg = err instanceof Error ? err.message : 'Gagal memuat data chart.';
        setErrorMsg(msg);
        setCandles([]);
        onReportFeedStatusRef.current?.(false);
      } finally {
        if (seq === fetchSeqRef.current) {
          setIsLoading(false);
        }
      }
    },
    []
  );

  useEffect(() => {
    void fetchChartData(normalizedTicker, timeframe, false);
  }, [normalizedTicker, timeframe, fetchChartData]);

  // One-shot batch sync of latest delayed quotes for all tickers displayed in the right sidebar (Watchlist + Stockverse)
  const sidebarTickersKey = useMemo(() => {
    const set = new Set<string>();
    for (const item of activeDailyWatchlist?.items ?? []) {
      set.add(item.ticker.toUpperCase());
    }
    for (const cat of stockUniverse) {
      for (const item of cat.items) {
        set.add(item.ticker.toUpperCase());
      }
    }
    return Array.from(set).sort().join(',');
  }, [activeDailyWatchlist, stockUniverse]);

  const sidebarSyncSeqRef = useRef(0);
  const syncSidebarQuotes = useCallback(async (tickersCsv: string, forceRefresh = false) => {
    const tickers = tickersCsv
      .split(',')
      .map((t) => t.trim().toUpperCase())
      .filter((t) => /^[A-Z]{4}$/.test(t));
    if (tickers.length === 0) return;

    const seq = ++sidebarSyncSeqRef.current;
    const mergedUpdates: Record<
      string,
      { price: number; prevClose: number; changePct: number; fetchedAt?: string }
    > = {};

    const CHUNK_SIZE = 80;
    for (let i = 0; i < tickers.length; i += CHUNK_SIZE) {
      const chunk = tickers.slice(i, i + CHUNK_SIZE);
      try {
        const res = forceRefresh
          ? await fetch('/api/prices/refresh', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ tickers: chunk }),
            })
          : await fetch(`/api/prices?tickers=${encodeURIComponent(chunk.join(','))}`);
        if (!res.ok) continue;
        const payload = (await res.json()) as {
          quotes?: Record<
            string,
            { price: number; prevClose: number; changePct: number; fetchedAt?: string }
          >;
        };
        const quotes = payload.quotes ?? {};
        for (const [sym, q] of Object.entries(quotes)) {
          if (q && Number.isFinite(q.price) && q.price > 0) {
            mergedUpdates[sym.toUpperCase()] = {
              price: q.price,
              prevClose: q.prevClose,
              changePct: q.changePct,
              fetchedAt: q.fetchedAt,
            };
          }
        }
      } catch {
        // ignore failed chunk
      }
    }

    if (seq !== sidebarSyncSeqRef.current) return;
    if (Object.keys(mergedUpdates).length > 0) {
      setLiveSidebarQuotes((prev) => {
        const next = { ...prev };
        for (const [sym, q] of Object.entries(mergedUpdates)) {
          next[sym] = { price: q.price, prevClose: q.prevClose, changePct: q.changePct };
        }
        return next;
      });
      onSyncQuotesRef.current?.(mergedUpdates);
      onReportFeedStatusRef.current?.(true);
    }
  }, []);

  useEffect(() => {
    if (!isVisible || !sidebarTickersKey) return;
    void syncSidebarQuotes(sidebarTickersKey, false);
  }, [isVisible, sidebarTickersKey, syncSidebarQuotes]);

  // Keep saveUniverseId synced with available categories
  useEffect(() => {
    if (stockUniverse.length === 0) {
      setSaveUniverseId('');
    } else if (!stockUniverse.some((c) => c.id === saveUniverseId)) {
      setSaveUniverseId(stockUniverse[0].id);
    }
  }, [stockUniverse, saveUniverseId]);

  // Close Quick-Add Watchlist/Stockverse popover on click outside or Escape
  useEffect(() => {
    if (!isVisible || !savePopoverOpen) return;
    const handleMouseDown = (e: MouseEvent) => {
      if (savePopoverRef.current && !savePopoverRef.current.contains(e.target as Node)) {
        setSavePopoverOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSavePopoverOpen(false);
    };
    document.addEventListener('mousedown', handleMouseDown);
    window.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleMouseDown);
      window.removeEventListener('keydown', handleKey);
    };
  }, [isVisible, savePopoverOpen]);

  const savedWatchlistEntries = useMemo(() => {
    const entries: Array<{
      date: string;
      itemId: string;
      category: WatchlistCategory;
      note: string;
    }> = [];
    for (const wl of sortedWatchlists) {
      const match = wl.items.find((item) => item.ticker.trim().toUpperCase() === normalizedTicker);
      if (match) {
        entries.push({
          date: wl.date,
          itemId: match.id,
          category: match.category,
          note: match.note,
        });
      }
    }
    return entries;
  }, [sortedWatchlists, normalizedTicker]);

  const savedUniverseEntries = useMemo(() => {
    const entries: Array<{
      categoryId: string;
      categoryName: string;
      itemId: string;
      category: WatchlistCategory;
      note: string;
    }> = [];
    for (const cat of stockUniverse) {
      const match = cat.items.find((item) => item.ticker.trim().toUpperCase() === normalizedTicker);
      if (match) {
        entries.push({
          categoryId: cat.id,
          categoryName: cat.name,
          itemId: match.id,
          category: match.category,
          note: match.note,
        });
      }
    }
    return entries;
  }, [stockUniverse, normalizedTicker]);

  const isTickerInAnyList = useMemo(
    () => ({
      inWatchlist: savedWatchlistEntries.length > 0,
      inStockverse: savedUniverseEntries.length > 0,
      any: savedWatchlistEntries.length > 0 || savedUniverseEntries.length > 0,
    }),
    [savedWatchlistEntries, savedUniverseEntries]
  );

  // Active synced priority for the currently viewed ticker (reflects Watchlist Harian + Stockverse immediately)
  const activeTickerPriority = useMemo<WatchlistCategory | null>(() => {
    const inSelectedWl = savedWatchlistEntries.find((e) => e.date === selectedWatchlistDate);
    if (inSelectedWl) return normalizeWatchlistCategory(inSelectedWl.category);
    if (savedWatchlistEntries.length > 0) return normalizeWatchlistCategory(savedWatchlistEntries[0].category);
    if (savedUniverseEntries.length > 0) return normalizeWatchlistCategory(savedUniverseEntries[0].category);
    return null;
  }, [savedWatchlistEntries, savedUniverseEntries, selectedWatchlistDate]);

  const handleQuickPrioritySelect = useCallback(
    (cat: WatchlistCategory) => {
      const targetDate = activeDailyWatchlist?.date || selectedWatchlistDate || getTodayWibDateString();
      setSavePriority(cat);
      if (onSyncTickerPriority) {
        onSyncTickerPriority(normalizedTicker, cat, targetDate);
        return;
      }
      if (savedWatchlistEntries.length > 0 && onUpdateWatchlistItem) {
        for (const entry of savedWatchlistEntries) {
          onUpdateWatchlistItem(entry.date, entry.itemId, { category: cat });
        }
      }
      if (savedUniverseEntries.length > 0 && onUpdateUniverseItem) {
        for (const entry of savedUniverseEntries) {
          onUpdateUniverseItem(entry.categoryId, entry.itemId, { category: cat });
        }
      }
      if (savedWatchlistEntries.length === 0 && savedUniverseEntries.length === 0) {
        onAddWatchlistItem(targetDate, normalizedTicker, cat, '');
      }
    },
    [
      activeDailyWatchlist?.date,
      selectedWatchlistDate,
      normalizedTicker,
      onSyncTickerPriority,
      savedWatchlistEntries,
      savedUniverseEntries,
      onUpdateWatchlistItem,
      onUpdateUniverseItem,
      onAddWatchlistItem,
    ]
  );

  // Detect whether the current ticker already exists in the targeted Save Popover destination
  const activeTargetSavedEntry = useMemo(() => {
    if (saveTargetTab === 'watchlist') {
      const targetDate = saveWatchlistDate || getTodayWibDateString();
      const match = savedWatchlistEntries.find((e) => e.date === targetDate);
      return match ? { kind: 'watchlist' as const, ...match } : null;
    }
    if (saveCreatingCategory) return null;
    const match = savedUniverseEntries.find((e) => e.categoryId === saveUniverseId);
    return match ? { kind: 'stockverse' as const, ...match } : null;
  }, [
    saveTargetTab,
    saveWatchlistDate,
    saveUniverseId,
    saveCreatingCategory,
    savedWatchlistEntries,
    savedUniverseEntries,
  ]);

  // Keep savePriority & saveNote synchronized with the existing entry whenever target/ticker changes
  useEffect(() => {
    if (!savePopoverOpen) return;
    if (activeTargetSavedEntry) {
      setSavePriority(activeTargetSavedEntry.category);
      setSaveNote(activeTargetSavedEntry.note);
    }
  }, [
    savePopoverOpen,
    normalizedTicker,
    saveTargetTab,
    saveWatchlistDate,
    saveUniverseId,
    activeTargetSavedEntry?.itemId,
    activeTargetSavedEntry?.category,
  ]);

  // Keyboard ArrowUp / ArrowDown navigation for active right-sidebar list
  useEffect(() => {
    if (!isVisible || !activeSidebarSection) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
      if (indicatorModalOpen || savePopoverOpen || timeframePopupOpen || tickerPopupOpen) return;

      const activeEl = document.activeElement as HTMLElement | null;
      const tag = activeEl?.tagName?.toLowerCase() ?? '';
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return;

      const effectiveSection: SidebarListSection =
        sidebarSearch.trim().length > 0 ? 'search' : activeSidebarSection;

      const listTickers: string[] =
        effectiveSection === 'search'
          ? searchResults.map((em) => em.ticker)
          : effectiveSection === 'watchlist'
            ? sortedWatchlistItems.map((item) => item.ticker)
            : stockverseItems.map((item) => item.ticker);

      if (listTickers.length === 0) return;

      e.preventDefault();

      let currentIdx = activeSidebarRowIdxRef.current;
      if (
        currentIdx < 0 ||
        currentIdx >= listTickers.length ||
        listTickers[currentIdx] !== normalizedTicker
      ) {
        currentIdx = listTickers.findIndex((t) => t === normalizedTicker);
      }

      const delta = e.key === 'ArrowDown' ? 1 : -1;
      const nextIdx =
        currentIdx === -1
          ? delta > 0
            ? 0
            : listTickers.length - 1
          : Math.max(0, Math.min(listTickers.length - 1, currentIdx + delta));

      if (nextIdx === currentIdx && listTickers[nextIdx] === normalizedTicker) return;

      activeSidebarRowIdxRef.current = nextIdx;
      const nextTicker = listTickers[nextIdx];
      onSelectTicker(nextTicker);

      const rowEl = sidebarRowRefs.current.get(`${effectiveSection}:${nextIdx}`);
      if (rowEl) {
        rowEl.focus({ preventScroll: true });
        rowEl.scrollIntoView({ block: 'nearest' });
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    isVisible,
    activeSidebarSection,
    indicatorModalOpen,
    savePopoverOpen,
    timeframePopupOpen,
    tickerPopupOpen,
    sidebarSearch,
    searchResults,
    sortedWatchlistItems,
    stockverseItems,
    normalizedTicker,
    onSelectTicker,
  ]);

  // Lock background page scroll while chart box is in fullscreen mode
  useEffect(() => {
    if (!isChartFullscreen || !isVisible) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [isChartFullscreen, isVisible]);

  // Auto-focus input when Timeframe Shortcut Popup opens (triggered via 'T' key)
  useEffect(() => {
    if (!timeframePopupOpen) return;
    const raf = window.requestAnimationFrame(() => {
      timeframeInputRef.current?.focus();
      timeframeInputRef.current?.select();
    });
    return () => window.cancelAnimationFrame(raf);
  }, [timeframePopupOpen]);

  const filteredTimeframeOptions = useMemo(() => {
    const q = timeframeInput.trim().toUpperCase();
    if (!q) return TIMEFRAMES;
    const exactId = resolveTimeframeShortcut(q);
    return TIMEFRAMES.filter(
      (tf) =>
        tf.id === exactId ||
        tf.shortcutCode.toUpperCase().includes(q) ||
        tf.label.toUpperCase().includes(q) ||
        tf.descId.toUpperCase().includes(q) ||
        tf.descEn.toUpperCase().includes(q)
    );
  }, [timeframeInput]);

  useEffect(() => {
    setTimeframeHighlightIdx(0);
  }, [timeframeInput, timeframePopupOpen]);

  const applyTimeframeFromPopup = useCallback(
    (nextTf: ChartTimeframe) => {
      setTimeframe(nextTf);
      setTimeframePopupOpen(false);
      setTimeframeInput('');
      setTimeframeError(null);
    },
    [setTimeframe]
  );

  // Auto-focus & place caret at end when Quick Ticker Switcher opens ('/' or direct A-Z typing)
  useEffect(() => {
    if (!tickerPopupOpen) return;
    const raf = window.requestAnimationFrame(() => {
      const el = tickerInputRef.current;
      if (!el) return;
      el.focus();
      const len = el.value.length;
      el.setSelectionRange(len, len);
    });
    return () => window.cancelAnimationFrame(raf);
  }, [tickerPopupOpen]);

  const quickTickerMatches = useMemo(() => {
    const raw = tickerInput.trim();
    const upper = raw.toUpperCase();
    const lower = raw.toLowerCase();

    const matches: Array<{
      ticker: string;
      name: string;
      sector: string;
      price?: number;
      changePct?: number;
      isCustomDirect?: boolean;
      score: number;
    }> = [];

    if (!raw) {
      // Show active portfolio holdings first, then watchlist/emitens
      const seen = new Set<string>();
      for (const h of holdings) {
        const tk = h.ticker.toUpperCase();
        if (seen.has(tk)) continue;
        seen.add(tk);
        const em = emitens.find((e) => e.ticker.toUpperCase() === tk);
        const live = liveSidebarQuotes[tk];
        matches.push({
          ticker: tk,
          name: em?.name ?? h.name ?? tk,
          sector: em?.sector ?? h.sector ?? 'Portofolio',
          price: live?.price ?? em?.lastPrice ?? h.currentPrice,
          changePct: live?.changePct ?? em?.changePct ?? h.dailyChangePct,
          score: 0,
        });
      }
      for (const em of emitens) {
        if (matches.length >= 12) break;
        const tk = em.ticker.toUpperCase();
        if (seen.has(tk)) continue;
        seen.add(tk);
        const live = liveSidebarQuotes[tk];
        matches.push({
          ticker: tk,
          name: em.name,
          sector: em.sector,
          price: live?.price ?? em.lastPrice,
          changePct: live?.changePct ?? em.changePct,
          score: 1,
        });
      }
      return matches;
    }

    let hasExact = false;
    for (const em of emitens) {
      const tk = em.ticker.toUpperCase();
      let score = 99;
      if (tk === upper) {
        score = 0;
        hasExact = true;
      } else if (tk.startsWith(upper)) {
        score = 1;
      } else if (tk.includes(upper)) {
        score = 2;
      } else if (em.name.toLowerCase().includes(lower)) {
        score = 3;
      } else if (
        em.sector.toLowerCase().includes(lower) ||
        em.group.toLowerCase().includes(lower)
      ) {
        score = 4;
      } else {
        continue;
      }
      const live = liveSidebarQuotes[tk];
      matches.push({
        ticker: tk,
        name: em.name,
        sector: em.sector,
        price: live?.price ?? em.lastPrice,
        changePct: live?.changePct ?? em.changePct,
        score,
      });
    }

    matches.sort((a, b) => a.score - b.score || a.ticker.localeCompare(b.ticker));
    const top = matches.slice(0, 12);

    if (!hasExact && /^[A-Z]{4}$/.test(upper)) {
      top.unshift({
        ticker: upper,
        name: tr(`Buka langsung chart ${upper}`, `Open ${upper} chart directly`),
        sector: "JCI'S",
        isCustomDirect: true,
        score: -1,
      });
    }

    return top;
  }, [tickerInput, emitens, holdings, liveSidebarQuotes, tr]);

  useEffect(() => {
    setTickerHighlightIdx(0);
  }, [tickerInput, tickerPopupOpen]);

  useEffect(() => {
    if (!tickerPopupOpen) return;
    const el = tickerItemRefs.current.get(tickerHighlightIdx);
    el?.scrollIntoView({ block: 'nearest' });
  }, [tickerHighlightIdx, tickerPopupOpen]);

  const applyTickerFromPopup = useCallback(
    (nextTicker: string) => {
      const clean = nextTicker.trim().toUpperCase();
      if (!/^[A-Z]{4}$/.test(clean)) return;
      onSelectTicker(clean);
      setTickerPopupOpen(false);
      setTickerInput('');
    },
    [onSelectTicker]
  );

  // Ensure daily historical candles (range=max) are available for VWAP summary even on intraday timeframes
  useEffect(() => {
    if (timeframe === '1d') return;
    const cached = dailyCandlesCacheRef.current.get(normalizedTicker);
    if (cached && cached.length > 0) {
      setDailyCandlesForVwap(cached);
      return;
    }
    let cancelled = false;
    setDailyCandlesForVwap([]);
    void (async () => {
      try {
        const res = await fetch(`/api/chart/${encodeURIComponent(normalizedTicker)}?timeframe=1d`);
        if (!res.ok) return;
        const data = (await res.json()) as ChartApiResponse;
        if (!cancelled && Array.isArray(data.candles) && data.candles.length > 0) {
          dailyCandlesCacheRef.current.set(normalizedTicker, data.candles);
          setDailyCandlesForVwap(data.candles);
        }
      } catch {
        // ignore background summary error
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [normalizedTicker, timeframe]);

  // Compute VWAP summary table (Current, Prev, Q1-Q4 current year, and Y-VWAP <= 2020)
  const vwapSummary = useMemo(
    () => computeVwapSummary(dailyCandlesForVwap),
    [dailyCandlesForVwap]
  );

  // Compute all active indicator series & lookup maps for live crosshair readout
  const computedIndicators = useMemo(() => {
    const smaSeriesMap: Record<SmaPeriod, Array<{ time: Time; value: number }>> = {
      3: [],
      5: [],
      10: [],
      20: [],
      60: [],
      100: [],
      200: [],
    };
    const smaLookup: Record<SmaPeriod, Map<string | number, number>> = {
      3: new Map(),
      5: new Map(),
      10: new Map(),
      20: new Map(),
      60: new Map(),
      100: new Map(),
      200: new Map(),
    };

    for (const period of SMA_PERIODS) {
      if (indicatorConfig.sma[period]) {
        const pts = computeSmaSeries(candles, period);
        smaSeriesMap[period] = pts.map((p) => ({ time: p.time as Time, value: p.value }));
        const map = smaLookup[period];
        for (const p of pts) map.set(p.time, p.value);
      }
    }

    const qBandsRaw = indicatorConfig.quarterlyVwap
      ? computeAnchoredVwapBandsSeries(candles, 'quarter')
      : null;
    const yBandsRaw = indicatorConfig.yearlyVwap
      ? computeAnchoredVwapBandsSeries(candles, 'year')
      : null;

    const toLineData = (pts: Array<{ time: string | number; value: number }>) =>
      pts.map((p) => ({ time: p.time as Time, value: p.value }));

    const qVwapSeries = qBandsRaw
      ? {
          vwap: toLineData(qBandsRaw.vwap),
          upper1: toLineData(qBandsRaw.upper1),
          lower1: toLineData(qBandsRaw.lower1),
          upper2: toLineData(qBandsRaw.upper2),
          lower2: toLineData(qBandsRaw.lower2),
        }
      : { vwap: [], upper1: [], lower1: [], upper2: [], lower2: [] };

    const yVwapSeries = yBandsRaw
      ? {
          vwap: toLineData(yBandsRaw.vwap),
          upper1: toLineData(yBandsRaw.upper1),
          lower1: toLineData(yBandsRaw.lower1),
          upper2: toLineData(yBandsRaw.upper2),
          lower2: toLineData(yBandsRaw.lower2),
        }
      : { vwap: [], upper1: [], lower1: [], upper2: [], lower2: [] };

    const qVwapLookup = new Map<string | number, VwapBandSnapshot>();
    if (qBandsRaw) {
      for (let i = 0; i < qBandsRaw.vwap.length; i += 1) {
        qVwapLookup.set(qBandsRaw.vwap[i].time, {
          vwap: qBandsRaw.vwap[i].value,
          upper1: qBandsRaw.upper1[i].value,
          lower1: qBandsRaw.lower1[i].value,
          upper2: qBandsRaw.upper2[i].value,
          lower2: qBandsRaw.lower2[i].value,
        });
      }
    }

    const yVwapLookup = new Map<string | number, VwapBandSnapshot>();
    if (yBandsRaw) {
      for (let i = 0; i < yBandsRaw.vwap.length; i += 1) {
        yVwapLookup.set(yBandsRaw.vwap[i].time, {
          vwap: yBandsRaw.vwap[i].value,
          upper1: yBandsRaw.upper1[i].value,
          lower1: yBandsRaw.lower1[i].value,
          upper2: yBandsRaw.upper2[i].value,
          lower2: yBandsRaw.lower2[i].value,
        });
      }
    }

    const buildSegmentedBands = (
      bands: ReturnType<typeof computeAnchoredVwapBandsSeries> | null,
      upperKey: 'upper1' | 'upper2',
      lowerKey: 'lower1' | 'lower2'
    ): BandSegment[] => {
      if (!bands || bands.vwap.length === 0) return [];
      const segments: BandSegment[] = [];
      let currentKey = '';
      let currentSeg: BandPoint[] = [];
      let segStartIdx = 0;
      for (let i = 0; i < bands.vwap.length; i += 1) {
        const key = bands.anchorKeys[i];
        if (key !== currentKey) {
          if (currentSeg.length >= 2) {
            segments.push({
              startIdx: segStartIdx,
              endIdx: segStartIdx + currentSeg.length - 1,
              points: currentSeg,
            });
          }
          currentKey = key;
          currentSeg = [];
          segStartIdx = i;
        }
        currentSeg.push({
          logicalIndex: i,
          upper: bands[upperKey][i].value,
          lower: bands[lowerKey][i].value,
        });
      }
      if (currentSeg.length >= 2) {
        segments.push({
          startIdx: segStartIdx,
          endIdx: segStartIdx + currentSeg.length - 1,
          points: currentSeg,
        });
      }
      return segments;
    };

    const qFillSegments = {
      sd1: buildSegmentedBands(qBandsRaw, 'upper1', 'lower1'),
      sd2: buildSegmentedBands(qBandsRaw, 'upper2', 'lower2'),
    };
    const yFillSegments = {
      sd1: buildSegmentedBands(yBandsRaw, 'upper1', 'lower1'),
      sd2: buildSegmentedBands(yBandsRaw, 'upper2', 'lower2'),
    };

    const rsiRaw = indicatorConfig.showRsi
      ? computeRsiSeries(candles, indicatorConfig.rsiPeriod)
      : [];
    const rsiLookup = new Map<string | number, number>();
    for (const p of rsiRaw) rsiLookup.set(p.time, p.value);

    const rsiDivergences: RsiDivergenceSignal[] =
      indicatorConfig.showRsi && indicatorConfig.showRsiDivergence
        ? detectRsiDivergences(candles, indicatorConfig.rsiPeriod)
        : [];

    // Pad initial bars with whitespace points so RSI logical indices align 1:1 with main candlestick bars
    const rsiPaddedData: Array<{ time: Time; value?: number }> = candles.map((c) => {
      const val = rsiLookup.get(c.time);
      return val !== undefined ? { time: c.time as Time, value: val } : { time: c.time as Time };
    });

    const volumeMaRaw =
      indicatorConfig.showVolume && indicatorConfig.showVolumeMa
        ? computeVolumeMaSeries(candles, indicatorConfig.volumeMaPeriod)
        : [];
    const volumeMaSeries = volumeMaRaw.map((p) => ({ time: p.time as Time, value: p.value }));
    const volumeMaLookup = new Map<string | number, number>();
    for (const p of volumeMaRaw) volumeMaLookup.set(p.time, p.value);

    const candleByTime = new Map<string | number, { candle: ChartCandle; prevClose: number }>();
    for (let i = 0; i < candles.length; i += 1) {
      const c = candles[i];
      const prevClose = i > 0 ? candles[i - 1].close : c.open;
      candleByTime.set(c.time, { candle: c, prevClose });
    }

    return {
      smaSeriesMap,
      smaLookup,
      qVwapSeries,
      yVwapSeries,
      qFillSegments,
      yFillSegments,
      qVwapLookup,
      yVwapLookup,
      rsiPaddedData,
      rsiLookup,
      rsiDivergences,
      volumeMaSeries,
      volumeMaLookup,
      candleByTime,
    };
  }, [
    candles,
    indicatorConfig.sma,
    indicatorConfig.quarterlyVwap,
    indicatorConfig.yearlyVwap,
    indicatorConfig.showRsi,
    indicatorConfig.showRsiDivergence,
    indicatorConfig.rsiPeriod,
    indicatorConfig.showVolume,
    indicatorConfig.showVolumeMa,
    indicatorConfig.volumeMaPeriod,
  ]);

  // Keep latest indicator lookup in a ref for crosshair subscription
  const indicatorLookupRef = useRef(computedIndicators);
  useEffect(() => {
    indicatorLookupRef.current = computedIndicators;
  }, [computedIndicators]);

  // Compute latest candle readout as default when crosshair is not hovering
  const latestReadout = useMemo<CrosshairReadout | null>(() => {
    if (candles.length === 0) return null;
    const last = candles[candles.length - 1];
    const prevClose = candles.length > 1 ? candles[candles.length - 2].close : last.open;
    const changePct = prevClose > 0 ? ((last.close - prevClose) / prevClose) * 100 : 0;
    const smaValues: Partial<Record<SmaPeriod, number>> = {};
    for (const period of SMA_PERIODS) {
      const v = computedIndicators.smaLookup[period].get(last.time);
      if (v !== undefined) smaValues[period] = v;
    }
    return {
      candle: last,
      changePct,
      smaValues,
      qVwap: computedIndicators.qVwapLookup.get(last.time),
      yVwap: computedIndicators.yVwapLookup.get(last.time),
      rsi: computedIndicators.rsiLookup.get(last.time),
      volumeMa: computedIndicators.volumeMaLookup.get(last.time),
    };
  }, [candles, computedIndicators]);

  const activeReadout = hoveredReadout ?? latestReadout;

  const tickerDrawings = useMemo(
    () => drawingsByTicker[normalizedTicker] ?? [],
    [drawingsByTicker, normalizedTicker]
  );
  const tickerDrawingsRef = useRef<ChartDrawing[]>(tickerDrawings);
  useEffect(() => {
    tickerDrawingsRef.current = tickerDrawings;
  }, [tickerDrawings]);

  const selectedDrawing = useMemo(
    () => tickerDrawings.find((d) => d.id === selectedDrawingId) ?? null,
    [tickerDrawings, selectedDrawingId]
  );

  const activeTickerNote = useMemo(
    () => tickerNotesByTicker[normalizedTicker] ?? null,
    [tickerNotesByTicker, normalizedTicker]
  );

  const handleUpdateTickerNote = useCallback(
    (nextText: string) => {
      const saved = saveTickerNoteAtomic(normalizedTicker, nextText, drawingSyncSourceIdRef.current);
      setTickerNotesByTicker((prev) => {
        const copy = { ...prev };
        if (saved) {
          copy[normalizedTicker] = saved;
        } else {
          delete copy[normalizedTicker];
        }
        return copy;
      });
    },
    [normalizedTicker]
  );

  // Clear transient drawing selection / draft / undo & redo stack when switching ticker
  useEffect(() => {
    setSelectedDrawingId(null);
    setDraftDrawing(null);
    setPendingTextAnchor(null);
    setEditingDrawing(null);
    setUndoStack([]);
    setRedoStack([]);
    setColorMenuOpen(false);
    setHoveringMovable(false);
    setIsDraggingDrawing(false);
  }, [normalizedTicker]);

  const commitTickerDrawings = useCallback(
    (nextList: ChartDrawing[], pushUndoSnapshot?: ChartDrawing[]) => {
      const snapshot = pushUndoSnapshot ?? (drawingsByTicker[normalizedTicker] ?? []);
      setUndoStack((prev) => [...prev.slice(-24), snapshot]);
      setRedoStack([]);
      setDrawingsByTicker((prev) => ({
        ...prev,
        [normalizedTicker]: nextList,
      }));
      saveTickerDrawingsAtomic(normalizedTicker, nextList, drawingSyncSourceIdRef.current);
    },
    [drawingsByTicker, normalizedTicker]
  );

  const handleUndoDrawing = useCallback(() => {
    setUndoStack((prev) => {
      if (prev.length === 0) return prev;
      const previous = prev[prev.length - 1];
      const currentSnapshot = tickerDrawingsRef.current;
      setRedoStack((rPrev) => [...rPrev.slice(-24), currentSnapshot]);
      setDrawingsByTicker((map) => ({
        ...map,
        [normalizedTicker]: previous,
      }));
      saveTickerDrawingsAtomic(normalizedTicker, previous, drawingSyncSourceIdRef.current);
      setSelectedDrawingId(null);
      setDraftDrawing(null);
      setEditingDrawing(null);
      return prev.slice(0, -1);
    });
  }, [normalizedTicker]);

  const handleRedoDrawing = useCallback(() => {
    setRedoStack((prev) => {
      if (prev.length === 0) return prev;
      const nextState = prev[prev.length - 1];
      const currentSnapshot = tickerDrawingsRef.current;
      setUndoStack((uPrev) => [...uPrev.slice(-24), currentSnapshot]);
      setDrawingsByTicker((map) => ({
        ...map,
        [normalizedTicker]: nextState,
      }));
      saveTickerDrawingsAtomic(normalizedTicker, nextState, drawingSyncSourceIdRef.current);
      setSelectedDrawingId(null);
      setDraftDrawing(null);
      setEditingDrawing(null);
      return prev.slice(0, -1);
    });
  }, [normalizedTicker]);

  const handleDeleteSelectedDrawing = useCallback(
    (ignoreLock = false) => {
      if (!selectedDrawingId) return;
      const current = drawingsByTicker[normalizedTicker] ?? [];
      const target = current.find((d) => d.id === selectedDrawingId);
      if (!target) return;
      if (target.locked && !ignoreLock) return;
      const next = current.filter((d) => d.id !== selectedDrawingId);
      if (next.length !== current.length) {
        commitTickerDrawings(next, current);
        setSelectedDrawingId(null);
        setEditingDrawing(null);
      }
    },
    [selectedDrawingId, drawingsByTicker, normalizedTicker, commitTickerDrawings]
  );

  const handleClearAllDrawings = useCallback(() => {
    const current = drawingsByTicker[normalizedTicker] ?? [];
    if (current.length === 0) return;
    commitTickerDrawings([], current);
    setSelectedDrawingId(null);
    setDraftDrawing(null);
    setEditingDrawing(null);
  }, [drawingsByTicker, normalizedTicker, commitTickerDrawings]);

  const handleSelectDrawingColor = useCallback(
    (color: string) => {
      setDrawingColor(color);
      setColorMenuOpen(false);
      if (selectedDrawingId) {
        const current = drawingsByTicker[normalizedTicker] ?? [];
        const target = current.find((d) => d.id === selectedDrawingId);
        if (target && !target.locked) {
          const next = current.map((d) => (d.id === selectedDrawingId ? { ...d, color } : d));
          commitTickerDrawings(next, current);
        }
      }
    },
    [selectedDrawingId, drawingsByTicker, normalizedTicker, commitTickerDrawings]
  );

  const handleSelectDrawingLineWidth = useCallback(
    (lineWidth: number) => {
      setDrawingLineWidth(lineWidth);
      if (selectedDrawingId) {
        const current = drawingsByTicker[normalizedTicker] ?? [];
        const target = current.find((d) => d.id === selectedDrawingId);
        if (target && !target.locked) {
          const next = current.map((d) => (d.id === selectedDrawingId ? { ...d, lineWidth } : d));
          commitTickerDrawings(next, current);
        }
      }
    },
    [selectedDrawingId, drawingsByTicker, normalizedTicker, commitTickerDrawings]
  );

  const handleSelectDrawingLineStyle = useCallback(
    (lineStyle: DrawingLineStyle) => {
      setDrawingLineStyle(lineStyle);
      setLineStyleMenuOpen(false);
      try {
        window.localStorage.setItem(DRAWING_LINE_STYLE_KEY, lineStyle);
      } catch {
        // ignore storage quota errors
      }
      if (selectedDrawingId) {
        const current = drawingsByTicker[normalizedTicker] ?? [];
        const target = current.find((d) => d.id === selectedDrawingId);
        if (target && !target.locked) {
          const next = current.map((d) => (d.id === selectedDrawingId ? { ...d, lineStyle } : d));
          commitTickerDrawings(next, current);
        }
      }
    },
    [selectedDrawingId, drawingsByTicker, normalizedTicker, commitTickerDrawings]
  );

  const handleToggleLockSelectedDrawing = useCallback(() => {
    if (!selectedDrawingId) return;
    const current = drawingsByTicker[normalizedTicker] ?? [];
    const next = current.map((d) =>
      d.id === selectedDrawingId ? { ...d, locked: !d.locked } : d
    );
    commitTickerDrawings(next, current);
  }, [selectedDrawingId, drawingsByTicker, normalizedTicker, commitTickerDrawings]);

  const handleCloneSelectedDrawing = useCallback(() => {
    if (!selectedDrawingId) return;
    const primitive = drawingPrimitiveRef.current;
    const current = drawingsByTicker[normalizedTicker] ?? [];
    const target = current.find((d) => d.id === selectedDrawingId);
    if (!target) return;

    const clonedPoints = target.points.map((pt) => {
      if (target.type === 'hline') {
        const bump = Math.max(1, pt.price * 0.015);
        return { ...pt, price: roundToIdxTickSize(pt.price + bump) };
      }
      if (primitive) {
        return primitive.shiftAnchorByDelta(pt, 3, 0, { lockPrice: true });
      }
      return { ...pt };
    });

    const cloned: ChartDrawing = {
      ...target,
      id: `drw-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      locked: false,
      points: clonedPoints,
    };
    commitTickerDrawings([...current, cloned], current);
    setSelectedDrawingId(cloned.id);
    setDrawingsVisible(true);
  }, [selectedDrawingId, drawingsByTicker, normalizedTicker, commitTickerDrawings]);

  const handleOpenEditDrawing = useCallback((drawing: ChartDrawing) => {
    setEditingDrawing({
      id: drawing.id,
      type: drawing.type,
      text: drawing.text ?? '',
      price: drawing.points[0] ? String(Math.round(drawing.points[0].price)) : '',
      targetPrice: drawing.points[1] ? String(Math.round(drawing.points[1].price)) : '',
      stopPrice: drawing.points[2] ? String(Math.round(drawing.points[2].price)) : '',
    });
  }, []);

  const handleSaveEditDrawing = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      if (!editingDrawing) return;
      const current = drawingsByTicker[normalizedTicker] ?? [];
      const next = current.map((d) => {
        if (d.id !== editingDrawing.id) return d;
        const trimmedText = editingDrawing.text.trim();
        let nextPoints = d.points;
        if (d.type === 'hline') {
          const parsed = Number(editingDrawing.price.replace(/[^\d.]/g, ''));
          if (Number.isFinite(parsed) && parsed > 0) {
            nextPoints = [{ ...d.points[0], price: roundToIdxTickSize(parsed) }];
          }
        } else if (d.type === 'riskreward' && d.points.length >= 3) {
          const p0 = Number(editingDrawing.price.replace(/[^\d.]/g, ''));
          const p1 = Number(editingDrawing.targetPrice.replace(/[^\d.]/g, ''));
          const p2 = Number(editingDrawing.stopPrice.replace(/[^\d.]/g, ''));
          nextPoints = [
            Number.isFinite(p0) && p0 > 0
              ? { ...d.points[0], price: roundToIdxTickSize(p0) }
              : d.points[0],
            Number.isFinite(p1) && p1 > 0
              ? { ...d.points[1], price: roundToIdxTickSize(p1) }
              : d.points[1],
            Number.isFinite(p2) && p2 > 0
              ? { ...d.points[2], price: roundToIdxTickSize(p2) }
              : d.points[2],
          ];
        }
        return {
          ...d,
          text: trimmedText || (d.type === 'text' ? d.text : undefined),
          points: nextPoints,
        };
      });
      commitTickerDrawings(next, current);
      setEditingDrawing(null);
    },
    [editingDrawing, drawingsByTicker, normalizedTicker, commitTickerDrawings]
  );

  const handlePlaceNoteOnChart = useCallback(() => {
    const raw = activeTickerNote?.text?.trim();
    const list = candlesRef.current;
    if (!raw || list.length === 0) return;
    const firstLine = raw.split(/\r?\n/).find((ln) => ln.trim().length > 0)?.trim() ?? raw;
    const clipped = firstLine.length > 48 ? `${firstLine.slice(0, 45)}...` : firstLine;
    const anchorCandle = list[Math.max(0, list.length - 6)];
    const newDrawing: ChartDrawing = {
      id: `drw-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      type: 'text',
      color: drawingColor,
      lineWidth: 1.5,
      points: [
        {
          time: anchorCandle.time,
          price: roundToIdxTickSize(anchorCandle.high * 1.015),
        },
      ],
      text: clipped,
    };
    const current = drawingsByTicker[normalizedTicker] ?? [];
    commitTickerDrawings([...current, newDrawing], current);
    setDrawingsVisible(true);
    setSelectedDrawingId(newDrawing.id);
  }, [activeTickerNote, drawingColor, drawingsByTicker, normalizedTicker, commitTickerDrawings]);

  // Keyboard shortcuts for chart workflow:
  // 'T' opens quick Timeframe popup; '/' or A-Z opens Ticker Switcher;
  // Alt+H/V/T/J/R/F/M/P/B/N activates drawing tools; Alt+L locks selected; Alt+C toggles Notes;
  // Ctrl+D duplicates selected; Ctrl+Z undoes; Ctrl+Y / Ctrl+Shift+Z redoes; Del removes unlocked selected.
  useEffect(() => {
    if (!isVisible) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const activeEl = document.activeElement as HTMLElement | null;
      const tag = activeEl?.tagName?.toLowerCase() ?? '';
      const isEditable =
        tag === 'input' ||
        tag === 'textarea' ||
        tag === 'select' ||
        Boolean(activeEl?.isContentEditable);

      if (e.key === 'Escape' && editingDrawing) {
        e.preventDefault();
        setEditingDrawing(null);
        return;
      }

      if (e.key === 'Escape' && tickerPopupOpen) {
        e.preventDefault();
        setTickerPopupOpen(false);
        setTickerInput('');
        return;
      }

      if (e.key === 'Escape' && timeframePopupOpen) {
        e.preventDefault();
        setTimeframePopupOpen(false);
        setTimeframeInput('');
        setTimeframeError(null);
        return;
      }

      // Ctrl+K / Cmd+K opens quick Ticker Switcher from anywhere on ChartView
      if (
        (e.ctrlKey || e.metaKey) &&
        !e.altKey &&
        e.key.toLowerCase() === 'k' &&
        !indicatorModalOpen &&
        !savePopoverOpen &&
        !pendingTextAnchor &&
        !editingDrawing
      ) {
        e.preventDefault();
        setTimeframePopupOpen(false);
        setTickerInput('');
        setTickerPopupOpen(true);
        return;
      }

      // Alt+C toggles per-ticker Catatan switch even while focused inside chart
      if (
        e.altKey &&
        !e.ctrlKey &&
        !e.metaKey &&
        e.key.toLowerCase() === 'c' &&
        !indicatorModalOpen &&
        !savePopoverOpen
      ) {
        e.preventDefault();
        setTickerNotesOpen((prev) => !prev);
        return;
      }

      if (isEditable) return;

      // TradingView-style Alt+Key drawing tool shortcuts
      if (
        e.altKey &&
        !e.ctrlKey &&
        !e.metaKey &&
        !indicatorModalOpen &&
        !savePopoverOpen &&
        !pendingTextAnchor &&
        !editingDrawing
      ) {
        const k = e.key.toLowerCase();
        const altToolMap: Record<string, DrawingToolType> = {
          h: 'hline',
          v: 'vline',
          t: 'trendline',
          j: 'ray',
          r: 'rect',
          f: 'fib',
          m: 'measure',
          p: 'riskreward',
          b: 'brush',
          n: 'text',
        };
        if (altToolMap[k]) {
          e.preventDefault();
          setActiveTool(altToolMap[k]);
          setDraftDrawing(null);
          setPendingTextAnchor(null);
          setDrawingsVisible(true);
          return;
        }
        if (k === 'l' && selectedDrawingId) {
          e.preventDefault();
          handleToggleLockSelectedDrawing();
          return;
        }
      }

      // Press 'T' anywhere in ChartView (normal or fullscreen) to open quick Timeframe shortcut popup
      if (
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey &&
        e.key.toLowerCase() === 't' &&
        !indicatorModalOpen &&
        !savePopoverOpen &&
        !pendingTextAnchor &&
        !editingDrawing &&
        !tickerPopupOpen
      ) {
        e.preventDefault();
        setTimeframeInput('');
        setTimeframeError(null);
        setTimeframePopupOpen(true);
        return;
      }

      // Press '/' or type any letter A-Z (except 'T') anywhere in ChartView (normal or fullscreen) to switch ticker instantly
      if (
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey &&
        !indicatorModalOpen &&
        !savePopoverOpen &&
        !pendingTextAnchor &&
        !editingDrawing &&
        !timeframePopupOpen &&
        !tickerPopupOpen &&
        (e.key === '/' || (/^[a-zA-Z]$/.test(e.key) && e.key.toLowerCase() !== 't'))
      ) {
        e.preventDefault();
        setTickerInput(e.key === '/' ? '' : e.key.toUpperCase());
        setTickerPopupOpen(true);
        return;
      }

      if (e.key === 'Escape') {
        if (savePopoverOpen) {
          setSavePopoverOpen(false);
          return;
        }
        if (colorMenuOpen || lineStyleMenuOpen) {
          setColorMenuOpen(false);
          setLineStyleMenuOpen(false);
          return;
        }
        if (pendingTextAnchor) {
          setPendingTextAnchor(null);
          return;
        }
        if (draftDrawing) {
          setDraftDrawing(null);
          return;
        }
        if (activeTool !== 'cursor') {
          setActiveTool('cursor');
          return;
        }
        if (selectedDrawingId) {
          setSelectedDrawingId(null);
          return;
        }
        if (isChartFullscreen) {
          setIsChartFullscreen(false);
        }
        return;
      }

      if ((e.key === 'Delete' || e.key === 'Backspace') && selectedDrawingId) {
        e.preventDefault();
        handleDeleteSelectedDrawing(false);
        return;
      }

      // Ctrl/Cmd+D duplicates selected drawing
      if ((e.metaKey || e.ctrlKey) && !e.altKey && e.key.toLowerCase() === 'd' && selectedDrawingId) {
        e.preventDefault();
        handleCloneSelectedDrawing();
        return;
      }

      // Ctrl/Cmd+Y or Ctrl/Cmd+Shift+Z redoes drawing
      if (
        (e.metaKey || e.ctrlKey) &&
        !e.altKey &&
        (e.key.toLowerCase() === 'y' || (e.key.toLowerCase() === 'z' && e.shiftKey))
      ) {
        if (redoStack.length > 0) {
          e.preventDefault();
          handleRedoDrawing();
        }
        return;
      }

      // Ctrl/Cmd+Z undoes drawing
      if ((e.metaKey || e.ctrlKey) && !e.altKey && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        if (undoStack.length > 0) {
          e.preventDefault();
          handleUndoDrawing();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    isVisible,
    tickerPopupOpen,
    timeframePopupOpen,
    indicatorModalOpen,
    savePopoverOpen,
    colorMenuOpen,
    lineStyleMenuOpen,
    isChartFullscreen,
    pendingTextAnchor,
    editingDrawing,
    draftDrawing,
    activeTool,
    selectedDrawingId,
    undoStack.length,
    redoStack.length,
    handleDeleteSelectedDrawing,
    handleUndoDrawing,
    handleRedoDrawing,
    handleCloneSelectedDrawing,
    handleToggleLockSelectedDrawing,
  ]);

  // Hold Ctrl to temporarily enable Magnet High/Low snap, and hold Shift to temporarily activate Price & Bar Range Ruler
  useEffect(() => {
    if (!isVisible) {
      setCtrlMagnetHeld(false);
      setShiftMeasureHeld(false);
      return;
    }
    const isEditableTarget = (target: EventTarget | null): boolean => {
      const el = target as HTMLElement | null;
      if (!el) return false;
      const tag = el.tagName?.toLowerCase() ?? '';
      return tag === 'input' || tag === 'textarea' || tag === 'select' || el.isContentEditable;
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Control') {
        setCtrlMagnetHeld(true);
      }
      if (e.key === 'Shift' && !isEditableTarget(e.target) && !pendingTextAnchor) {
        setShiftMeasureHeld(true);
      }
    };
    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'Control') {
        setCtrlMagnetHeld(false);
      }
      if (e.key === 'Shift') {
        setShiftMeasureHeld(false);
      }
    };
    const handleBlur = () => {
      setCtrlMagnetHeld(false);
      setShiftMeasureHeld(false);
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', handleBlur);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', handleBlur);
    };
  }, [isVisible, pendingTextAnchor]);

  const effectiveMagnetRef = useRef<boolean>(effectiveMagnet);
  const lastCrosshairPointerRef = useRef<{ time: Time; y: number } | null>(null);

  // Keep native crosshair in Normal mode so VWAP/SMA line series never hijack magnet snapping.
  // Instead, snap crosshair exclusively to the hovered candlestick's High (cursor above) or Low (cursor below).
  useEffect(() => {
    effectiveMagnetRef.current = effectiveMagnet;
    const chart = chartRef.current;
    const candleSeries = candleSeriesRef.current;
    if (!chart) return;

    chart.applyOptions({
      crosshair: {
        mode: CrosshairMode.Normal,
      },
    });

    const lastPointer = lastCrosshairPointerRef.current;
    if (!candleSeries || !lastPointer) return;

    if (effectiveMagnet) {
      const entry = indicatorLookupRef.current.candleByTime.get(lastPointer.time as string | number);
      if (entry) {
        const highY = candleSeries.priceToCoordinate(entry.candle.high);
        const lowY = candleSeries.priceToCoordinate(entry.candle.low);
        if (highY !== null && lowY !== null) {
          const midY = (highY + lowY) / 2;
          const snappedPrice = lastPointer.y <= midY ? entry.candle.high : entry.candle.low;
          chart.setCrosshairPosition(snappedPrice, lastPointer.time, candleSeries);
        }
      }
    } else {
      const rawPrice = candleSeries.coordinateToPrice(lastPointer.y);
      if (rawPrice !== null && Number.isFinite(rawPrice)) {
        chart.setCrosshairPosition(roundToIdxTickSize(rawPrice), lastPointer.time, candleSeries);
      }
    }
  }, [effectiveMagnet]);

  // Convert pointer coordinates into a candle-anchored DrawingAnchor
  // With Magnet active: cursor above candle midpoint snaps to High; cursor below midpoint snaps to Low
  const resolvePointerAnchor = useCallback(
    (
      clientX: number,
      clientY: number,
      forceMagnet = false
    ): { anchor: DrawingAnchor; x: number; y: number } | null => {
      const container = chartContainerRef.current;
      const primitive = drawingPrimitiveRef.current;
      const series = candleSeriesRef.current;
      if (!container || !primitive || !series) return null;

      const rect = container.getBoundingClientRect();
      const x = clientX - rect.left;
      const y = clientY - rect.top;
      const anchor = primitive.screenToAnchor(x, y);
      if (!anchor) return null;

      if ((effectiveMagnet || forceMagnet) && !anchor.futureBarOffset) {
        const entry = indicatorLookupRef.current.candleByTime.get(anchor.time);
        if (entry) {
          const { candle } = entry;
          const highY = series.priceToCoordinate(candle.high);
          const lowY = series.priceToCoordinate(candle.low);
          if (highY !== null && lowY !== null) {
            // Smaller screen Y is higher on the chart (above candle -> High); larger Y is lower (below candle -> Low)
            const midY = (highY + lowY) / 2;
            anchor.price = y <= midY ? candle.high : candle.low;
          } else {
            const midPrice = (candle.high + candle.low) / 2;
            anchor.price = anchor.price >= midPrice ? candle.high : candle.low;
          }
        }
      }

      return { anchor, x, y };
    },
    [effectiveMagnet]
  );

  // Sync chart pan/drag lock when freehand brush or Hold-Shift Measure shortcut is active
  useEffect(() => {
    const chart = chartRef.current;
    if (!chart) return;
    chart.applyOptions({
      handleScroll: {
        pressedMouseMove: activeTool !== 'brush' && !shiftMeasureHeld,
      },
    });
  }, [activeTool, shiftMeasureHeld]);

  // Sync drawings, active draft, selection, and visibility into ChartDrawingPrimitive
  useEffect(() => {
    const primitive = drawingPrimitiveRef.current;
    if (!primitive) return;
    primitive.setState(tickerDrawings, draftDrawing, selectedDrawingId, drawingsVisible);
  }, [tickerDrawings, draftDrawing, selectedDrawingId, drawingsVisible]);

  // Clear or reflect anchored price preview when tool changes or text popover is open
  useEffect(() => {
    const primitive = drawingPrimitiveRef.current;
    if (!primitive) return;
    if (pendingTextAnchor && !isLoading) {
      primitive.setHoverPricePreview({
        price: pendingTextAnchor.anchor.price,
        color: drawingColor,
      });
      return;
    }
    if (effectiveTool === 'cursor' || effectiveTool === 'vline' || Boolean(draftDrawing) || isLoading) {
      primitive.setHoverPricePreview(null);
    }
  }, [effectiveTool, draftDrawing, pendingTextAnchor, drawingColor, isLoading]);

  // Keep candle timestamps synced inside ChartDrawingPrimitive for timeframe switches
  useEffect(() => {
    const primitive = drawingPrimitiveRef.current;
    if (!primitive) return;
    primitive.setCandleTimes(candles.map((c) => c.time));
  }, [candles]);

  const handleCanvasPointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      setColorMenuOpen(false);
      setLineStyleMenuOpen(false);
      if (e.button !== 0 || isLoading || candlesRef.current.length === 0) return;
      const container = chartContainerRef.current;
      const primitive = drawingPrimitiveRef.current;
      if (!container || !primitive) return;

      const rect = container.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;

      // Ignore clicks on the right price axis or bottom time axis
      if (x > rect.width - 68 || y > rect.height - 26) return;

      const toolForPointer: DrawingToolType =
        e.shiftKey || shiftMeasureHeld
          ? 'measure'
          : draftDrawing?.type === 'measure'
            ? 'measure'
            : activeTool;

      if (toolForPointer === 'cursor') {
        const hit = primitive.hitTestDrawing(x, y);
        if (hit) {
          setSelectedDrawingId(hit.drawingId);
          setEditingDrawing(null);
          const target = tickerDrawings.find((d) => d.id === hit.drawingId);
          if (target && !target.locked) {
            if (hit.handleIndex !== null) {
              e.preventDefault();
              e.stopPropagation();
              dragHandleRef.current = {
                drawingId: hit.drawingId,
                handleIndex: hit.handleIndex,
                snapshot: tickerDrawings,
                moved: false,
              };
              setIsDraggingDrawing(true);
              chartRef.current?.applyOptions({ handleScroll: { pressedMouseMove: false } });
            } else {
              // Full-object Body Drag
              const rawStart = primitive.screenToRawPosition(x, y);
              if (rawStart) {
                e.preventDefault();
                e.stopPropagation();
                dragBodyRef.current = {
                  drawingId: hit.drawingId,
                  startLogical: rawStart.logical,
                  startPrice: rawStart.price,
                  initialPoints: target.points.map((pt) => ({ ...pt })),
                  snapshot: tickerDrawings,
                  moved: false,
                };
                setIsDraggingDrawing(true);
                chartRef.current?.applyOptions({ handleScroll: { pressedMouseMove: false } });
              }
            }
          }
        } else {
          setSelectedDrawingId(null);
          setEditingDrawing(null);
        }
        return;
      }

      const resolved = resolvePointerAnchor(e.clientX, e.clientY, e.ctrlKey);
      if (!resolved) return;

      // Single-click tools: Horizontal Line, Vertical Line, Text Note
      if (toolForPointer === 'hline' || toolForPointer === 'vline') {
        e.preventDefault();
        const newDrawing: ChartDrawing = {
          id: `drw-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          type: toolForPointer,
          color: drawingColor,
          lineWidth: drawingLineWidth,
          lineStyle: drawingLineStyle,
          points: [resolved.anchor],
        };
        commitTickerDrawings([...tickerDrawings, newDrawing], tickerDrawings);
        setSelectedDrawingId(newDrawing.id);
        if (!stayInDrawMode) {
          setActiveTool('cursor');
        }
        return;
      }

      if (toolForPointer === 'text') {
        e.preventDefault();
        setPendingTextAnchor({
          anchor: resolved.anchor,
          x: Math.max(12, Math.min(rect.width - 230, resolved.x)),
          y: Math.max(12, Math.min(rect.height - 90, resolved.y)),
        });
        setPendingTextValue('');
        return;
      }

      // Freehand Brush tool
      if (toolForPointer === 'brush') {
        e.preventDefault();
        const draft: ChartDrawing = {
          id: `drw-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          type: 'brush',
          color: drawingColor,
          lineWidth: drawingLineWidth,
          lineStyle: drawingLineStyle,
          points: [resolved.anchor],
        };
        brushDraftRef.current = draft;
        lastBrushScreenRef.current = { x: resolved.x, y: resolved.y };
        setDraftDrawing(draft);
        return;
      }

      // Two-way Risk/Reward tool: 1st click sets Entry, 2nd click sets Target + mirrored Stop Loss (all 3 handles draggable up/down)
      if (toolForPointer === 'riskreward') {
        e.preventDefault();
        if (!draftDrawing) {
          const entry = resolved.anchor;
          const step = Math.max(1, entry.price * 0.03);
          const draft: ChartDrawing = {
            id: `drw-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            type: 'riskreward',
            color: '#10B981',
            lineWidth: 1.6,
            points: [
              entry,
              { ...entry, price: roundToIdxTickSize(entry.price + step * 2) },
              { ...entry, price: Math.max(1, roundToIdxTickSize(entry.price - step)) },
            ],
          };
          setDraftDrawing(draft);
        } else {
          const entry = draftDrawing.points[0];
          const target = resolved.anchor;
          const delta = target.price - entry.price;
          const mirroredRisk =
            Math.abs(delta) > 0.01 ? delta * 0.5 : Math.max(1, entry.price * 0.02);
          const stop: DrawingAnchor = {
            time: target.time,
            futureBarOffset: target.futureBarOffset,
            price: Math.max(1, roundToIdxTickSize(entry.price - mirroredRisk)),
          };
          const completed: ChartDrawing = {
            ...draftDrawing,
            points: [entry, target, stop],
          };
          setDraftDrawing(null);
          commitTickerDrawings([...tickerDrawings, completed], tickerDrawings);
          setSelectedDrawingId(completed.id);
          if (!stayInDrawMode) {
            setActiveTool('cursor');
          }
        }
        return;
      }

      // Two-point tools: Trendline, Ray, Rect, Fib, Measure (including Hold-Shift Measure shortcut)
      e.preventDefault();
      setDrawingsVisible(true);
      if (!draftDrawing) {
        const draft: ChartDrawing = {
          id: `drw-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          type: toolForPointer,
          color: drawingColor,
          lineWidth: drawingLineWidth,
          lineStyle: drawingLineStyle,
          points: [resolved.anchor, resolved.anchor],
        };
        if (toolForPointer === 'measure' && (e.shiftKey || shiftMeasureHeld)) {
          shiftMeasureDragStartRef.current = { x: resolved.x, y: resolved.y };
        } else {
          shiftMeasureDragStartRef.current = null;
        }
        setDraftDrawing(draft);
      } else {
        shiftMeasureDragStartRef.current = null;
        const completed: ChartDrawing = {
          ...draftDrawing,
          points: [draftDrawing.points[0], resolved.anchor],
        };
        setDraftDrawing(null);
        commitTickerDrawings([...tickerDrawings, completed], tickerDrawings);
        setSelectedDrawingId(completed.id);
        if (!e.shiftKey && !shiftMeasureHeld && !stayInDrawMode) {
          setActiveTool('cursor');
        }
      }
    },
    [
      isLoading,
      activeTool,
      stayInDrawMode,
      shiftMeasureHeld,
      drawingColor,
      drawingLineWidth,
      drawingLineStyle,
      draftDrawing,
      tickerDrawings,
      resolvePointerAnchor,
      commitTickerDrawings,
    ]
  );

  const handleCanvasDoubleClick = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      if (effectiveTool !== 'cursor' || isLoading || candlesRef.current.length === 0) return;
      const container = chartContainerRef.current;
      const primitive = drawingPrimitiveRef.current;
      if (!container || !primitive) return;

      const rect = container.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      if (x > rect.width - 68 || y > rect.height - 26) return;

      const hit = primitive.hitTestDrawing(x, y);
      if (!hit) return;
      const target = tickerDrawings.find((d) => d.id === hit.drawingId);
      if (!target) return;

      setSelectedDrawingId(target.id);
      if (
        !target.locked &&
        (target.type === 'text' ||
          target.type === 'hline' ||
          target.type === 'vline' ||
          target.type === 'trendline' ||
          target.type === 'ray' ||
          target.type === 'rect' ||
          target.type === 'riskreward')
      ) {
        e.preventDefault();
        e.stopPropagation();
        handleOpenEditDrawing(target);
      }
    },
    [effectiveTool, isLoading, tickerDrawings, handleOpenEditDrawing]
  );

  const handleCanvasPointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (e.ctrlKey !== ctrlMagnetHeld) {
        setCtrlMagnetHeld(e.ctrlKey);
      }
      if (!pendingTextAnchor && e.shiftKey !== shiftMeasureHeld) {
        setShiftMeasureHeld(e.shiftKey);
      }

      // Dragging an anchor handle of a selected drawing
      if (dragHandleRef.current) {
        const resolved = resolvePointerAnchor(e.clientX, e.clientY, e.ctrlKey);
        if (!resolved) return;
        dragHandleRef.current.moved = true;
        const { drawingId, handleIndex } = dragHandleRef.current;
        setDrawingsByTicker((prev) => {
          const list = prev[normalizedTicker] ?? [];
          return {
            ...prev,
            [normalizedTicker]: list.map((d) => {
              if (d.id !== drawingId) return d;
              const nextPoints = [...d.points];
              nextPoints[handleIndex] = resolved.anchor;
              // Keep right edge aligned when dragging Target (1) or Stop Loss (2) of Risk/Reward
              if (d.type === 'riskreward' && nextPoints.length >= 3) {
                if (handleIndex === 1) {
                  nextPoints[2] = {
                    ...nextPoints[2],
                    time: resolved.anchor.time,
                    futureBarOffset: resolved.anchor.futureBarOffset,
                  };
                } else if (handleIndex === 2) {
                  nextPoints[1] = {
                    ...nextPoints[1],
                    time: resolved.anchor.time,
                    futureBarOffset: resolved.anchor.futureBarOffset,
                  };
                }
              }
              return { ...d, points: nextPoints };
            }),
          };
        });
        return;
      }

      // Full-object Body Drag
      if (dragBodyRef.current) {
        const container = chartContainerRef.current;
        const primitive = drawingPrimitiveRef.current;
        if (!container || !primitive) return;
        const rect = container.getBoundingClientRect();
        const rawNow = primitive.screenToRawPosition(e.clientX - rect.left, e.clientY - rect.top);
        if (!rawNow) return;
        const { drawingId, startLogical, startPrice, initialPoints } = dragBodyRef.current;
        const deltaLogical = rawNow.logical - startLogical;
        const deltaPrice = rawNow.price - startPrice;
        if (Math.abs(deltaLogical) < 0.25 && Math.abs(deltaPrice) < 0.5) return;
        dragBodyRef.current.moved = true;

        setDrawingsByTicker((prev) => {
          const list = prev[normalizedTicker] ?? [];
          return {
            ...prev,
            [normalizedTicker]: list.map((d) => {
              if (d.id !== drawingId) return d;
              const lockTime = d.type === 'hline';
              const lockPrice = d.type === 'vline';
              const shifted = initialPoints.map((pt) =>
                primitive.shiftAnchorByDelta(pt, deltaLogical, deltaPrice, {
                  lockPrice,
                  lockTime,
                })
              );
              return { ...d, points: shifted };
            }),
          };
        });
        return;
      }

      // Freehand brush stroke recording
      if (brushDraftRef.current) {
        const resolved = resolvePointerAnchor(e.clientX, e.clientY, e.ctrlKey);
        if (!resolved) return;
        const last = lastBrushScreenRef.current;
        if (last && Math.hypot(resolved.x - last.x, resolved.y - last.y) < 5) return;
        lastBrushScreenRef.current = { x: resolved.x, y: resolved.y };
        const updated: ChartDrawing = {
          ...brushDraftRef.current,
          points: [...brushDraftRef.current.points, resolved.anchor],
        };
        brushDraftRef.current = updated;
        setDraftDrawing(updated);
        return;
      }

      // Live preview for 2-point & Risk/Reward tools after first click (also works if Shift released mid-measure)
      if (
        draftDrawing &&
        (effectiveTool !== 'cursor' || draftDrawing.type === 'measure') &&
        activeTool !== 'brush'
      ) {
        const resolved = resolvePointerAnchor(e.clientX, e.clientY, e.ctrlKey);
        if (!resolved) return;
        if (draftDrawing.type === 'riskreward') {
          setDraftDrawing((prev) => {
            if (!prev) return null;
            const entry = prev.points[0];
            const target = resolved.anchor;
            const delta = target.price - entry.price;
            const mirroredRisk =
              Math.abs(delta) > 0.01 ? delta * 0.5 : Math.max(1, entry.price * 0.02);
            const stop: DrawingAnchor = {
              time: target.time,
              futureBarOffset: target.futureBarOffset,
              price: Math.max(1, roundToIdxTickSize(entry.price - mirroredRisk)),
            };
            return { ...prev, points: [entry, target, stop] };
          });
        } else {
          setDraftDrawing((prev) =>
            prev ? { ...prev, points: [prev.points[0], resolved.anchor] } : null
          );
        }
        return;
      }

      const moveTool: DrawingToolType = !pendingTextAnchor && e.shiftKey ? 'measure' : effectiveTool;

      // Live hover price badge on right price axis when a price-based drawing tool is armed
      if (
        moveTool !== 'cursor' &&
        moveTool !== 'vline' &&
        !draftDrawing &&
        !pendingTextAnchor &&
        !isLoading &&
        candlesRef.current.length > 0
      ) {
        const container = chartContainerRef.current;
        const primitive = drawingPrimitiveRef.current;
        if (container && primitive) {
          const rect = container.getBoundingClientRect();
          const x = e.clientX - rect.left;
          const y = e.clientY - rect.top;
          if (x >= 0 && y >= 0 && x <= rect.width - 68 && y <= rect.height - 26) {
            const resolved = resolvePointerAnchor(e.clientX, e.clientY, e.ctrlKey);
            primitive.setHoverPricePreview(
              resolved
                ? {
                    price: resolved.anchor.price,
                    color: moveTool === 'measure' || moveTool === 'riskreward' ? '#10B981' : drawingColor,
                  }
                : null
            );
          } else {
            primitive.setHoverPricePreview(null);
          }
        }
      } else if (!pendingTextAnchor) {
        drawingPrimitiveRef.current?.setHoverPricePreview(null);
      }

      // Cursor hover affordance over unlocked drawings
      if (moveTool === 'cursor' && drawingsVisible && tickerDrawingsRef.current.length > 0) {
        const container = chartContainerRef.current;
        const primitive = drawingPrimitiveRef.current;
        if (container && primitive) {
          const rect = container.getBoundingClientRect();
          const x = e.clientX - rect.left;
          const y = e.clientY - rect.top;
          if (x <= rect.width - 68 && y <= rect.height - 26) {
            const hit = primitive.hitTestDrawing(x, y);
            const hitDrawing = hit
              ? tickerDrawingsRef.current.find((d) => d.id === hit.drawingId)
              : null;
            const nextHover = Boolean(hitDrawing && !hitDrawing.locked);
            if (nextHover !== hoveringMovable) {
              setHoveringMovable(nextHover);
            }
          } else if (hoveringMovable) {
            setHoveringMovable(false);
          }
        }
      } else if (hoveringMovable) {
        setHoveringMovable(false);
      }
    },
    [
      activeTool,
      effectiveTool,
      drawingColor,
      isLoading,
      drawingsVisible,
      hoveringMovable,
      ctrlMagnetHeld,
      shiftMeasureHeld,
      pendingTextAnchor,
      draftDrawing,
      normalizedTicker,
      resolvePointerAnchor,
    ]
  );

  const handleCanvasPointerUp = useCallback(
    (e?: React.PointerEvent<HTMLDivElement>) => {
      if (dragHandleRef.current) {
        const { snapshot, moved } = dragHandleRef.current;
        dragHandleRef.current = null;
        setIsDraggingDrawing(false);
        if (moved) {
          setUndoStack((prev) => [...prev.slice(-24), snapshot]);
          setRedoStack([]);
          saveTickerDrawingsAtomic(
            normalizedTicker,
            tickerDrawingsRef.current,
            drawingSyncSourceIdRef.current
          );
        }
        chartRef.current?.applyOptions({
          handleScroll: { pressedMouseMove: activeTool !== 'brush' && !shiftMeasureHeld },
        });
      }

      if (dragBodyRef.current) {
        const { snapshot, moved } = dragBodyRef.current;
        dragBodyRef.current = null;
        setIsDraggingDrawing(false);
        if (moved) {
          setUndoStack((prev) => [...prev.slice(-24), snapshot]);
          setRedoStack([]);
          saveTickerDrawingsAtomic(
            normalizedTicker,
            tickerDrawingsRef.current,
            drawingSyncSourceIdRef.current
          );
        }
        chartRef.current?.applyOptions({
          handleScroll: { pressedMouseMove: activeTool !== 'brush' && !shiftMeasureHeld },
        });
      }

      if (brushDraftRef.current) {
        const finished = brushDraftRef.current;
        brushDraftRef.current = null;
        lastBrushScreenRef.current = null;
        setDraftDrawing(null);
        if (finished.points.length >= 2) {
          commitTickerDrawings([...tickerDrawings, finished], tickerDrawings);
          setSelectedDrawingId(finished.id);
        }
      }

      // Support Shift + Click-and-Drag measurement: if dragged >= 14px, complete cleanly on release
      if (shiftMeasureDragStartRef.current && draftDrawing?.type === 'measure' && e) {
        const start = shiftMeasureDragStartRef.current;
        shiftMeasureDragStartRef.current = null;
        const resolved = resolvePointerAnchor(e.clientX, e.clientY, e.ctrlKey);
        if (resolved && Math.hypot(resolved.x - start.x, resolved.y - start.y) >= 14) {
          const completed: ChartDrawing = {
            ...draftDrawing,
            points: [draftDrawing.points[0], resolved.anchor],
          };
          setDraftDrawing(null);
          commitTickerDrawings([...tickerDrawings, completed], tickerDrawings);
          setSelectedDrawingId(completed.id);
        }
      } else {
        shiftMeasureDragStartRef.current = null;
      }
    },
    [
      activeTool,
      shiftMeasureHeld,
      draftDrawing,
      tickerDrawings,
      normalizedTicker,
      commitTickerDrawings,
      resolvePointerAnchor,
    ]
  );

  const handleConfirmPendingText = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      if (!pendingTextAnchor) return;
      const trimmed = pendingTextValue.trim();
      if (trimmed) {
        const newDrawing: ChartDrawing = {
          id: `drw-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          type: 'text',
          color: drawingColor,
          lineWidth: 1.5,
          points: [pendingTextAnchor.anchor],
          text: trimmed,
        };
        commitTickerDrawings([...tickerDrawings, newDrawing], tickerDrawings);
        setSelectedDrawingId(newDrawing.id);
      }
      setPendingTextAnchor(null);
      setPendingTextValue('');
      if (!stayInDrawMode) {
        setActiveTool('cursor');
      }
    },
    [
      pendingTextAnchor,
      pendingTextValue,
      drawingColor,
      stayInDrawMode,
      tickerDrawings,
      commitTickerDrawings,
    ]
  );

  // Compute Recap Track trade markers matched to current candles
  const tradeMarkers = useMemo<SeriesMarker<Time>[]>(() => {
    if (!indicatorConfig.showTradeMarkers || candles.length === 0) return [];
    const tickerTrades = trades.filter((t) => t.ticker === normalizedTicker);
    if (tickerTrades.length === 0) return [];

    const dateToCandle = new Map<string, ChartCandle>();
    for (const c of candles) {
      dateToCandle.set(c.wibDate, c);
    }

    const firstDate = candles[0].wibDate;
    const lastDate = candles[candles.length - 1].wibDate;

    const matched: Array<{ sortIdx: number; marker: SeriesMarker<Time> }> = [];

    for (const trade of tickerTrades) {
      if (trade.date < firstDate || trade.date > lastDate) continue;
      let targetCandle = dateToCandle.get(trade.date);
      if (!targetCandle) {
        for (let i = candles.length - 1; i >= 0; i -= 1) {
          if (candles[i].wibDate <= trade.date) {
            targetCandle = candles[i];
            break;
          }
        }
      }
      if (!targetCandle) continue;

      const idx = candles.indexOf(targetCandle);
      const isBuy = trade.action === 'BELI';
      matched.push({
        sortIdx: idx,
        marker: {
          time: targetCandle.time as Time,
          position: isBuy ? 'belowBar' : 'aboveBar',
          color: isBuy ? 'rgb(12, 148, 86)' : 'rgb(223, 63, 66)',
          shape: isBuy ? 'arrowUp' : 'arrowDown',
          text: `${isBuy ? 'B' : 'J'} ${trade.lots}L @${formatPriceNumber(trade.price)}`,
        },
      });
    }

    matched.sort((a, b) => a.sortIdx - b.sortIdx);
    return matched.map((m) => m.marker);
  }, [indicatorConfig.showTradeMarkers, candles, trades, normalizedTicker]);

  // Initialize TradingView Lightweight Chart instance once
  useEffect(() => {
    const container = chartContainerRef.current;
    if (!container) return;

    const chart = createChart(container, {
      width: container.clientWidth || 800,
      height: container.clientHeight || 520,
      layout: {
        background: { type: ColorType.Solid, color: '#000000' },
        textColor: '#D4D4D8',
        fontFamily: 'Inter, ui-sans-serif, system-ui, sans-serif',
        fontSize: 11,
      },
      grid: {
        vertLines: { color: '#18181B' },
        horzLines: { color: '#18181B' },
      },
      crosshair: {
        mode: CrosshairMode.Normal,
        vertLine: {
          color: '#71717A',
          style: LineStyle.Dashed,
          labelBackgroundColor: '#5B21B6',
        },
        horzLine: {
          color: '#71717A',
          style: LineStyle.Dashed,
          labelBackgroundColor: '#5B21B6',
        },
      },
      rightPriceScale: {
        borderColor: '#27272A',
        minimumWidth: 68,
        scaleMargins: { top: 0.08, bottom: 0.22 },
        mode:
          priceScaleMode === 'logarithmic'
            ? PriceScaleMode.Logarithmic
            : PriceScaleMode.Normal,
      },
      timeScale: {
        borderColor: '#27272A',
        timeVisible: false,
        secondsVisible: false,
        rightOffset: 6,
      },
      localization: {
        locale: 'id-ID',
        priceFormatter: (price: number) => formatPriceNumber(roundToIdxTickSize(price)),
      },
    });

    const indicatorPriceFormat = {
      type: 'custom' as const,
      minMove: 1,
      formatter: (price: number) => formatPriceNumber(price),
    };

    const candleSeries = chart.addSeries(CandlestickSeries, {
      upColor: 'rgb(12, 148, 86)',
      downColor: 'rgb(223, 63, 66)',
      borderVisible: true,
      borderUpColor: 'rgb(12, 148, 86)',
      borderDownColor: 'rgb(223, 63, 66)',
      wickUpColor: 'rgb(12, 148, 86)',
      wickDownColor: 'rgb(223, 63, 66)',
      priceLineColor: '#38BDF8',
      priceFormat: {
        type: 'custom',
        minMove: 1,
        formatter: (price: number) => formatPriceNumber(roundToIdxTickSize(price)),
      },
    });

    const vwapBandFill = new VwapBandFillPrimitive();
    candleSeries.attachPrimitive(vwapBandFill);

    const priceDivergencePrimitive = new RsiDivergencePrimitive('price');
    candleSeries.attachPrimitive(priceDivergencePrimitive);

    const drawingPrimitive = new ChartDrawingPrimitive();
    candleSeries.attachPrimitive(drawingPrimitive);

    const volumeSeries = chart.addSeries(HistogramSeries, {
      priceFormat: { type: 'volume' },
      priceScaleId: 'volume',
      priceLineVisible: false,
      lastValueVisible: false,
    });
    const volumeMaSeries = chart.addSeries(LineSeries, {
      color: VOLUME_MA_STYLE_META.color,
      lineWidth: VOLUME_MA_STYLE_META.lineWidth as LineWidth,
      priceFormat: { type: 'volume' },
      priceScaleId: 'volume',
      priceLineVisible: false,
      lastValueVisible: false,
      crosshairMarkerVisible: true,
      crosshairMarkerRadius: 3,
    });
    chart.priceScale('volume').applyOptions({
      scaleMargins: { top: 0.82, bottom: 0 },
    });

    const smaRefs: Partial<Record<SmaPeriod, ISeriesApi<'Line'>>> = {};
    for (const period of SMA_PERIODS) {
      const meta = SMA_STYLE_META[period];
      smaRefs[period] = chart.addSeries(LineSeries, {
        color: meta.color,
        lineWidth: meta.lineWidth as LineWidth,
        priceFormat: indicatorPriceFormat,
        priceLineVisible: false,
        lastValueVisible: true,
        crosshairMarkerVisible: true,
        crosshairMarkerRadius: 3,
        title: '',
      });
    }

    const qVwapSeries = chart.addSeries(LineSeries, {
      color: VWAP_STYLE_META.quarterly.color,
      lineWidth: VWAP_STYLE_META.quarterly.lineWidth as LineWidth,
      priceFormat: indicatorPriceFormat,
      priceLineVisible: false,
      lastValueVisible: true,
      crosshairMarkerVisible: true,
      crosshairMarkerRadius: 3,
      title: '',
    });

    const createBandSeries = (
      color: string,
      lineStyle: LineStyle,
      lineWidth: LineWidth,
      title: string
    ) =>
      chart.addSeries(LineSeries, {
        color,
        lineWidth,
        lineStyle,
        priceFormat: indicatorPriceFormat,
        priceLineVisible: false,
        lastValueVisible: false,
        crosshairMarkerVisible: false,
        title,
      });

    const qVwapBands = {
      upper1: createBandSeries(VWAP_STYLE_META.quarterly.sd1Color, LineStyle.Dashed, 1, ''),
      lower1: createBandSeries(VWAP_STYLE_META.quarterly.sd1Color, LineStyle.Dashed, 1, ''),
      upper2: createBandSeries(VWAP_STYLE_META.quarterly.sd2Color, LineStyle.Dotted, 1, ''),
      lower2: createBandSeries(VWAP_STYLE_META.quarterly.sd2Color, LineStyle.Dotted, 1, ''),
    };

    const yVwapSeries = chart.addSeries(LineSeries, {
      color: VWAP_STYLE_META.yearly.color,
      lineWidth: VWAP_STYLE_META.yearly.lineWidth as LineWidth,
      priceFormat: indicatorPriceFormat,
      priceLineVisible: false,
      lastValueVisible: true,
      crosshairMarkerVisible: true,
      crosshairMarkerRadius: 3,
      title: '',
    });

    const yVwapBands = {
      upper1: createBandSeries(VWAP_STYLE_META.yearly.sd1Color, LineStyle.Dashed, 1, ''),
      lower1: createBandSeries(VWAP_STYLE_META.yearly.sd1Color, LineStyle.Dashed, 1, ''),
      upper2: createBandSeries(VWAP_STYLE_META.yearly.sd2Color, LineStyle.Dotted, 1, ''),
      lower2: createBandSeries(VWAP_STYLE_META.yearly.sd2Color, LineStyle.Dotted, 1, ''),
    };

    const markersPlugin = createSeriesMarkers(candleSeries, []);

    let lastCrosshairKey: string | number | null = null;
    let crosshairRafId: number | null = null;
    let pendingReadout: CrosshairReadout | null | undefined = undefined;

    const scheduleReadoutUpdate = (next: CrosshairReadout | null) => {
      pendingReadout = next;
      if (crosshairRafId !== null) return;
      crosshairRafId = window.requestAnimationFrame(() => {
        crosshairRafId = null;
        if (pendingReadout !== undefined) {
          const val = pendingReadout;
          pendingReadout = undefined;
          setHoveredReadout(val);
        }
      });
    };

    chart.subscribeCrosshairMove((param) => {
      const rsiChart = rsiChartRef.current;
      const rsiSeries = rsiSeriesRef.current;
      if (!param.time) {
        lastCrosshairPointerRef.current = null;
        if (lastCrosshairKey !== null) {
          lastCrosshairKey = null;
          scheduleReadoutUpdate(null);
        }
        rsiChart?.clearCrosshairPosition();
        return;
      }

      const key = param.time as string | number;

      // Track real pointer position:
      // - Magnet active: snap strictly to candlestick High (cursor above) or Low (cursor below)
      // - Magnet inactive: snap crosshair vertically to official JCI'S Fraksi Harga ticks (1/2/5/10/25)
      if (param.point) {
        if (param.sourceEvent) {
          lastCrosshairPointerRef.current = { time: param.time, y: param.point.y };
        }
        const magnetActive = effectiveMagnetRef.current || Boolean(param.sourceEvent?.ctrlKey);
        if (magnetActive) {
          const candleEntry = indicatorLookupRef.current.candleByTime.get(key);
          if (candleEntry) {
            const highY = candleSeries.priceToCoordinate(candleEntry.candle.high);
            const lowY = candleSeries.priceToCoordinate(candleEntry.candle.low);
            if (highY !== null && lowY !== null) {
              const midY = (highY + lowY) / 2;
              const snappedPrice =
                param.point.y <= midY ? candleEntry.candle.high : candleEntry.candle.low;
              chart.setCrosshairPosition(snappedPrice, param.time, candleSeries);
            }
          }
        } else {
          const rawPrice = candleSeries.coordinateToPrice(param.point.y);
          if (rawPrice !== null && Number.isFinite(rawPrice)) {
            chart.setCrosshairPosition(roundToIdxTickSize(rawPrice), param.time, candleSeries);
          }
        }
      }

      if (key === lastCrosshairKey) return;
      lastCrosshairKey = key;

      const lookup = indicatorLookupRef.current;
      const entry = lookup.candleByTime.get(key);
      if (!entry) {
        scheduleReadoutUpdate(null);
        rsiChart?.clearCrosshairPosition();
        return;
      }
      const { candle, prevClose } = entry;
      const changePct = prevClose > 0 ? ((candle.close - prevClose) / prevClose) * 100 : 0;
      const smaValues: Partial<Record<SmaPeriod, number>> = {};
      for (const period of SMA_PERIODS) {
        const val = lookup.smaLookup[period].get(key);
        if (val !== undefined) smaValues[period] = val;
      }
      const rsiVal = lookup.rsiLookup.get(key);
      if (rsiChart && rsiSeries && rsiVal !== undefined) {
        rsiChart.setCrosshairPosition(rsiVal, param.time, rsiSeries);
      } else {
        rsiChart?.clearCrosshairPosition();
      }
      scheduleReadoutUpdate({
        candle,
        changePct,
        smaValues,
        qVwap: lookup.qVwapLookup.get(key),
        yVwap: lookup.yVwapLookup.get(key),
        rsi: rsiVal,
        volumeMa: lookup.volumeMaLookup.get(key),
      });
    });

    // Keep RSI sub-pane horizontal zoom & pan synced 1:1 with main chart
    chart.timeScale().subscribeVisibleLogicalRangeChange((range) => {
      if (syncingRangeRef.current || !range || !rsiChartRef.current) return;
      syncingRangeRef.current = true;
      try {
        rsiChartRef.current.timeScale().setVisibleLogicalRange(range);
      } finally {
        syncingRangeRef.current = false;
      }
    });

    chartRef.current = chart;
    candleSeriesRef.current = candleSeries;
    volumeSeriesRef.current = volumeSeries;
    volumeMaSeriesRef.current = volumeMaSeries;
    smaSeriesRefs.current = smaRefs;
    qVwapSeriesRef.current = qVwapSeries;
    qVwapBandRefs.current = qVwapBands;
    yVwapSeriesRef.current = yVwapSeries;
    yVwapBandRefs.current = yVwapBands;
    markersPluginRef.current = markersPlugin;
    vwapBandFillRef.current = vwapBandFill;
    priceDivergencePrimitiveRef.current = priceDivergencePrimitive;
    priceDivergencePrimitive.setDivergences(indicatorLookupRef.current.rsiDivergences);
    drawingPrimitiveRef.current = drawingPrimitive;

    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const { width, height } = entry.contentRect;
        if (width > 0 && height > 0) {
          chart.applyOptions({ width: Math.floor(width), height: Math.floor(height) });
        }
      }
    });
    resizeObserver.observe(container);

    // Scroll wheel over the right price scale zooms the vertical price range
    // (scroll up = expand price intervals / stretch candles; scroll down = widen price range / compress candles).
    const handlePriceAxisWheel = (e: WheelEvent) => {
      const rect = container.getBoundingClientRect();
      const priceScale = chart.priceScale('right');
      const rightScaleWidth = priceScale.width();
      if (rightScaleWidth <= 0) return;

      const timeScaleHeight = chart.timeScale().height();
      const localX = e.clientX - rect.left;
      const localY = e.clientY - rect.top;

      const isOverRightPriceAxis =
        localX >= rect.width - rightScaleWidth &&
        localX <= rect.width &&
        localY >= 0 &&
        localY <= rect.height - timeScaleHeight;

      if (!isOverRightPriceAxis) return;

      const rawDelta =
        e.deltaMode === 1
          ? e.deltaY * 32
          : e.deltaMode === 2
            ? e.deltaY * 400
            : e.deltaY;
      if (!Number.isFinite(rawDelta) || rawDelta === 0) return;
      if (Math.abs(e.deltaX) > Math.abs(e.deltaY) * 1.5) return;

      // Prevent Lightweight Charts from zooming the time scale and prevent page scroll
      e.preventDefault();
      e.stopPropagation();

      const opts = priceScale.options();
      if (
        opts.mode === PriceScaleMode.Percentage ||
        opts.mode === PriceScaleMode.IndexedTo100
      ) {
        return;
      }

      const range = priceScale.getVisibleRange();
      if (!range || !Number.isFinite(range.from) || !Number.isFinite(range.to)) return;

      const rawSpan = range.to - range.from;
      if (rawSpan <= 0) return;

      const clampedDelta = Math.max(-240, Math.min(240, rawDelta));
      const scaleFactor = Math.exp(clampedDelta * 0.0012);

      if (opts.mode === PriceScaleMode.Logarithmic) {
        // Match Lightweight Charts v5 log formula so setVisibleRange operates accurately in log-space
        let logicalOffset = 4;
        let coordOffset = 0.0001;
        if (rawSpan < 1 && rawSpan >= 1e-15) {
          const digits = Math.ceil(Math.abs(Math.log10(rawSpan)));
          logicalOffset = 4 + digits;
          coordOffset = 1 / Math.pow(10, logicalOffset);
        }
        const toLogCoord = (p: number) => {
          const m = Math.abs(p);
          if (m < 1e-15) return 0;
          const v = Math.log10(m + coordOffset) + logicalOffset;
          return p < 0 ? -v : v;
        };

        const logFrom = toLogCoord(range.from);
        const logTo = toLogCoord(range.to);
        const logSpan = logTo - logFrom;
        if (!Number.isFinite(logSpan) || logSpan <= 0) return;

        const logMid = (logFrom + logTo) / 2;
        const nextLogSpan = Math.min(4, Math.max(0.002, logSpan * scaleFactor));
        const nextHalf = nextLogSpan / 2;
        let nextFrom = logMid - nextHalf;
        let nextTo = logMid + nextHalf;

        if (range.from > 0 && nextFrom < logicalOffset) {
          nextFrom = logicalOffset;
          nextTo = Math.max(nextTo, nextFrom + 0.002);
        }

        priceScale.setVisibleRange({ from: nextFrom, to: nextTo });
        return;
      }

      const mid = (range.from + range.to) / 2;
      const minSpan = Math.max(1, Math.abs(mid) * 0.002);
      const maxSpan = Math.max(Math.abs(mid) * 20, 500_000);
      const nextSpan = Math.min(maxSpan, Math.max(minSpan, rawSpan * scaleFactor));
      const nextHalf = nextSpan / 2;

      let nextFrom = mid - nextHalf;
      let nextTo = mid + nextHalf;

      if (range.from >= 0 && nextFrom < 0) {
        nextFrom = 0;
        nextTo = Math.max(nextTo, minSpan);
      }

      priceScale.setVisibleRange({ from: nextFrom, to: nextTo });
    };

    container.addEventListener('wheel', handlePriceAxisWheel, { passive: false, capture: true });

    return () => {
      container.removeEventListener('wheel', handlePriceAxisWheel, { capture: true });
      if (crosshairRafId !== null) {
        window.cancelAnimationFrame(crosshairRafId);
      }
      resizeObserver.disconnect();
      avgPriceLineRef.current = null;
      volumeMaSeriesRef.current = null;
      markersPluginRef.current = null;
      vwapBandFillRef.current = null;
      priceDivergencePrimitiveRef.current = null;
      drawingPrimitiveRef.current = null;
      chart.remove();
      chartRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Initialize & sync dedicated RSI Sub-pane chart when indicatorConfig.showRsi is enabled
  useEffect(() => {
    if (!indicatorConfig.showRsi) return;
    const container = rsiContainerRef.current;
    if (!container) return;

    const rsiChart = createChart(container, {
      width: container.clientWidth || 800,
      height: container.clientHeight || 132,
      layout: {
        background: { type: ColorType.Solid, color: '#000000' },
        textColor: '#A1A1AA',
        fontFamily: 'Inter, ui-sans-serif, system-ui, sans-serif',
        fontSize: 10,
      },
      grid: {
        vertLines: { color: '#18181B' },
        horzLines: { color: '#141417' },
      },
      crosshair: {
        mode: CrosshairMode.Normal,
        vertLine: {
          color: '#71717A',
          style: LineStyle.Dashed,
          labelVisible: false,
        },
        horzLine: {
          color: '#71717A',
          style: LineStyle.Dashed,
          labelBackgroundColor: '#4C1D95',
        },
      },
      rightPriceScale: {
        borderColor: '#27272A',
        minimumWidth: 68,
        scaleMargins: { top: 0.1, bottom: 0.1 },
      },
      timeScale: {
        borderColor: '#27272A',
        visible: false,
        rightOffset: 6,
      },
      localization: {
        locale: 'id-ID',
        priceFormatter: (v: number) => v.toFixed(1),
      },
    });

    const rsiSeries = rsiChart.addSeries(LineSeries, {
      color: RSI_STYLE_META.color,
      lineWidth: RSI_STYLE_META.lineWidth as LineWidth,
      priceLineVisible: false,
      lastValueVisible: true,
      crosshairMarkerVisible: true,
      crosshairMarkerRadius: 3,
      autoscaleInfoProvider: () => ({
        priceRange: { minValue: 5, maxValue: 95 },
      }),
    });

    rsiSeries.createPriceLine({
      price: 70,
      color: RSI_STYLE_META.overboughtColor,
      lineWidth: 1,
      lineStyle: LineStyle.Dashed,
      axisLabelVisible: true,
      title: '70',
    });
    rsiSeries.createPriceLine({
      price: 50,
      color: RSI_STYLE_META.midlineColor,
      lineWidth: 1,
      lineStyle: LineStyle.Dotted,
      axisLabelVisible: false,
      title: '',
    });
    rsiSeries.createPriceLine({
      price: 30,
      color: RSI_STYLE_META.oversoldColor,
      lineWidth: 1,
      lineStyle: LineStyle.Dashed,
      axisLabelVisible: true,
      title: '30',
    });

    // Two-way horizontal zoom/pan sync back to main chart
    rsiChart.timeScale().subscribeVisibleLogicalRangeChange((range) => {
      if (syncingRangeRef.current || !range || !chartRef.current) return;
      syncingRangeRef.current = true;
      try {
        chartRef.current.timeScale().setVisibleLogicalRange(range);
      } finally {
        syncingRangeRef.current = false;
      }
    });

    rsiChart.subscribeCrosshairMove((param) => {
      const mainChart = chartRef.current;
      const candleSeries = candleSeriesRef.current;
      if (!param.time) {
        mainChart?.clearCrosshairPosition();
        return;
      }
      const entry = indicatorLookupRef.current.candleByTime.get(param.time as string | number);
      if (mainChart && candleSeries && entry) {
        mainChart.setCrosshairPosition(entry.candle.close, param.time, candleSeries);
      }
    });

    const rsiDivergencePrimitive = new RsiDivergencePrimitive('rsi');
    rsiSeries.attachPrimitive(rsiDivergencePrimitive);

    rsiChartRef.current = rsiChart;
    rsiSeriesRef.current = rsiSeries;
    rsiDivergencePrimitiveRef.current = rsiDivergencePrimitive;

    // Immediately populate current RSI data, divergence overlays & align range with main chart
    const initialRsiData = indicatorLookupRef.current.rsiPaddedData;
    if (initialRsiData.length > 0) {
      rsiSeries.setData(initialRsiData);
    }
    rsiDivergencePrimitive.setDivergences(indicatorLookupRef.current.rsiDivergences);
    const mainRange = chartRef.current?.timeScale().getVisibleLogicalRange();
    if (mainRange) {
      syncingRangeRef.current = true;
      try {
        rsiChart.timeScale().setVisibleLogicalRange(mainRange);
      } finally {
        syncingRangeRef.current = false;
      }
    }

    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const { width, height } = entry.contentRect;
        if (width > 0 && height > 0) {
          rsiChart.applyOptions({ width: Math.floor(width), height: Math.floor(height) });
        }
      }
    });
    resizeObserver.observe(container);

    return () => {
      resizeObserver.disconnect();
      rsiDivergencePrimitiveRef.current = null;
      rsiSeriesRef.current = null;
      rsiChart.remove();
      rsiChartRef.current = null;
    };
  }, [indicatorConfig.showRsi]);

  // Resync chart canvas dimensions smoothly whenever this kept-alive tab becomes visible again
  useEffect(() => {
    if (!isVisible) return;
    const raf = window.requestAnimationFrame(() => {
      const mainEl = chartContainerRef.current;
      if (mainEl && chartRef.current && mainEl.clientWidth > 0 && mainEl.clientHeight > 0) {
        chartRef.current.applyOptions({
          width: Math.floor(mainEl.clientWidth),
          height: Math.floor(mainEl.clientHeight),
        });
      }
      const rsiEl = rsiContainerRef.current;
      if (rsiEl && rsiChartRef.current && rsiEl.clientWidth > 0 && rsiEl.clientHeight > 0) {
        rsiChartRef.current.applyOptions({
          width: Math.floor(rsiEl.clientWidth),
          height: Math.floor(rsiEl.clientHeight),
        });
      }
    });
    return () => window.cancelAnimationFrame(raf);
  }, [isVisible]);

  // Keep RSI series data, divergence lines, and horizontal range synced whenever candles or RSI settings change
  useEffect(() => {
    priceDivergencePrimitiveRef.current?.setDivergences(computedIndicators.rsiDivergences);
    rsiDivergencePrimitiveRef.current?.setDivergences(computedIndicators.rsiDivergences);
    if (!indicatorConfig.showRsi || !rsiSeriesRef.current || !rsiChartRef.current) return;
    rsiSeriesRef.current.setData(computedIndicators.rsiPaddedData);
    const mainRange = chartRef.current?.timeScale().getVisibleLogicalRange();
    if (mainRange) {
      syncingRangeRef.current = true;
      try {
        rsiChartRef.current.timeScale().setVisibleLogicalRange(mainRange);
      } finally {
        syncingRangeRef.current = false;
      }
    }
  }, [
    indicatorConfig.showRsi,
    computedIndicators.rsiPaddedData,
    computedIndicators.rsiDivergences,
  ]);

  // Sync arithmetic / logarithmic price scale mode on the right axis
  useEffect(() => {
    const chart = chartRef.current;
    if (!chart) return;
    chart.priceScale('right').applyOptions({
      mode:
        priceScaleMode === 'logarithmic'
          ? PriceScaleMode.Logarithmic
          : PriceScaleMode.Normal,
    });
  }, [priceScaleMode]);

  // Sync candles, volume, and time scale when data or volume visibility changes
  useEffect(() => {
    const chart = chartRef.current;
    const candleSeries = candleSeriesRef.current;
    const volumeSeries = volumeSeriesRef.current;
    if (!chart || !candleSeries || !volumeSeries) return;

    chart.timeScale().applyOptions({
      timeVisible: isIntraday,
      secondsVisible: false,
    });

    chart.priceScale('right').applyOptions({
      scaleMargins: indicatorConfig.showVolume
        ? { top: 0.08, bottom: 0.22 }
        : { top: 0.08, bottom: 0.08 },
    });

    candleSeries.setData(
      candles.map((c) => ({
        time: c.time as Time,
        open: c.open,
        high: c.high,
        low: c.low,
        close: c.close,
      }))
    );

    if (indicatorConfig.showVolume) {
      volumeSeries.setData(
        candles.map((c) => ({
          time: c.time as Time,
          value: c.volume,
          color:
            c.close >= c.open
              ? 'rgb(12, 148, 86)'
              : 'rgb(223, 63, 66)',
        }))
      );
    } else {
      volumeSeries.setData([]);
    }

    let rafId: number | null = null;
    if (candles.length > 0) {
      const visibleBars =
        timeframe === '1d' ? 120 : timeframe === '1wk' ? 104 : timeframe === '1mo' ? 60 : 100;
      if (candles.length > visibleBars) {
        chart.timeScale().setVisibleLogicalRange({
          from: candles.length - visibleBars,
          to: candles.length + 5,
        });
      } else {
        chart.timeScale().fitContent();
      }

      // Immediately re-enable vertical auto-scale so switching from e.g. Rp 4.000 to Rp 400
      // always snaps the Y-axis straight to the new ticker's price range (even after manual Y-drag)
      chart.priceScale('right').setAutoScale(true);
      chart.priceScale('volume').setAutoScale(true);

      // Re-confirm after indicator series (SMA/VWAP/AvgPriceLine) finish syncing in the same commit
      rafId = window.requestAnimationFrame(() => {
        chart.priceScale('right').setAutoScale(true);
        chart.priceScale('volume').setAutoScale(true);
      });
    }

    return () => {
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
      }
    };
  }, [candles, isIntraday, indicatorConfig.showVolume, timeframe, normalizedTicker]);

  // Sync Volume MA line series on the shared volume price scale (without resetting zoom)
  useEffect(() => {
    const volumeMaSeries = volumeMaSeriesRef.current;
    if (!volumeMaSeries) return;
    if (indicatorConfig.showVolume && indicatorConfig.showVolumeMa) {
      volumeMaSeries.setData(computedIndicators.volumeMaSeries);
      volumeMaSeries.applyOptions({ visible: true });
    } else {
      volumeMaSeries.setData([]);
      volumeMaSeries.applyOptions({ visible: false });
    }
  }, [
    computedIndicators.volumeMaSeries,
    indicatorConfig.showVolume,
    indicatorConfig.showVolumeMa,
  ]);

  // Sync SMA 3, 5, 10, 20, 60, 100, 200 & Quarterly/Yearly VWAP series + shaded SD channels
  useEffect(() => {
    for (const period of SMA_PERIODS) {
      const series = smaSeriesRefs.current[period];
      if (!series) continue;
      if (indicatorConfig.sma[period]) {
        series.setData(computedIndicators.smaSeriesMap[period]);
        series.applyOptions({ visible: true });
      } else {
        series.setData([]);
        series.applyOptions({ visible: false });
      }
    }

    const applyLineData = (
      series: ISeriesApi<'Line'> | null,
      visible: boolean,
      data: Array<{ time: Time; value: number }>
    ) => {
      if (!series) return;
      if (visible) {
        series.setData(data);
        series.applyOptions({ visible: true });
      } else {
        series.setData([]);
        series.applyOptions({ visible: false });
      }
    };

    applyLineData(
      qVwapSeriesRef.current,
      indicatorConfig.quarterlyVwap,
      computedIndicators.qVwapSeries.vwap
    );
    applyLineData(
      qVwapBandRefs.current.upper1,
      indicatorConfig.quarterlyVwap && indicatorConfig.quarterlyVwapSd1,
      computedIndicators.qVwapSeries.upper1
    );
    applyLineData(
      qVwapBandRefs.current.lower1,
      indicatorConfig.quarterlyVwap && indicatorConfig.quarterlyVwapSd1,
      computedIndicators.qVwapSeries.lower1
    );
    applyLineData(
      qVwapBandRefs.current.upper2,
      indicatorConfig.quarterlyVwap && indicatorConfig.quarterlyVwapSd2,
      computedIndicators.qVwapSeries.upper2
    );
    applyLineData(
      qVwapBandRefs.current.lower2,
      indicatorConfig.quarterlyVwap && indicatorConfig.quarterlyVwapSd2,
      computedIndicators.qVwapSeries.lower2
    );

    applyLineData(
      yVwapSeriesRef.current,
      indicatorConfig.yearlyVwap,
      computedIndicators.yVwapSeries.vwap
    );
    applyLineData(
      yVwapBandRefs.current.upper1,
      indicatorConfig.yearlyVwap && indicatorConfig.yearlyVwapSd1,
      computedIndicators.yVwapSeries.upper1
    );
    applyLineData(
      yVwapBandRefs.current.lower1,
      indicatorConfig.yearlyVwap && indicatorConfig.yearlyVwapSd1,
      computedIndicators.yVwapSeries.lower1
    );
    applyLineData(
      yVwapBandRefs.current.upper2,
      indicatorConfig.yearlyVwap && indicatorConfig.yearlyVwapSd2,
      computedIndicators.yVwapSeries.upper2
    );
    applyLineData(
      yVwapBandRefs.current.lower2,
      indicatorConfig.yearlyVwap && indicatorConfig.yearlyVwapSd2,
      computedIndicators.yVwapSeries.lower2
    );

    if (vwapBandFillRef.current) {
      const activeFillBands: VwapFillBand[] = [];
      if (indicatorConfig.yearlyVwap && indicatorConfig.yearlyVwapSd2) {
        activeFillBands.push({
          segments: computedIndicators.yFillSegments.sd2,
          fillColor: VWAP_STYLE_META.yearly.sd2Fill,
        });
      }
      if (indicatorConfig.yearlyVwap && indicatorConfig.yearlyVwapSd1) {
        activeFillBands.push({
          segments: computedIndicators.yFillSegments.sd1,
          fillColor: VWAP_STYLE_META.yearly.sd1Fill,
        });
      }
      if (indicatorConfig.quarterlyVwap && indicatorConfig.quarterlyVwapSd2) {
        activeFillBands.push({
          segments: computedIndicators.qFillSegments.sd2,
          fillColor: VWAP_STYLE_META.quarterly.sd2Fill,
        });
      }
      if (indicatorConfig.quarterlyVwap && indicatorConfig.quarterlyVwapSd1) {
        activeFillBands.push({
          segments: computedIndicators.qFillSegments.sd1,
          fillColor: VWAP_STYLE_META.quarterly.sd1Fill,
        });
      }
      vwapBandFillRef.current.setBands(activeFillBands);
    }
  }, [
    computedIndicators,
    indicatorConfig.sma,
    indicatorConfig.quarterlyVwap,
    indicatorConfig.quarterlyVwapSd1,
    indicatorConfig.quarterlyVwapSd2,
    indicatorConfig.yearlyVwap,
    indicatorConfig.yearlyVwapSd1,
    indicatorConfig.yearlyVwapSd2,
  ]);

  // Sync Average Price horizontal line & Recap Track Buy/Sell markers
  useEffect(() => {
    const candleSeries = candleSeriesRef.current;
    if (!candleSeries) return;

    if (avgPriceLineRef.current) {
      candleSeries.removePriceLine(avgPriceLineRef.current);
      avgPriceLineRef.current = null;
    }

    if (indicatorConfig.showAvgPriceLine && activeHolding && candles.length > 0) {
      avgPriceLineRef.current = candleSeries.createPriceLine({
        price: Math.round(activeHolding.avgPrice),
        color: '#38BDF8',
        lineWidth: 1,
        lineStyle: LineStyle.Dashed,
        axisLabelVisible: true,
        title: `Avg ${formatPriceNumber(Math.round(activeHolding.avgPrice))}`,
      });
    }

    if (markersPluginRef.current) {
      markersPluginRef.current.setMarkers(tradeMarkers);
    }
  }, [indicatorConfig.showAvgPriceLine, activeHolding, candles.length, tradeMarkers]);

  const toggleSma = (period: SmaPeriod) => {
    setIndicatorConfig((prev) => ({
      ...prev,
      sma: { ...prev.sma, [period]: !prev.sma[period] },
    }));
  };

  const setAllSma = (enabled: boolean) => {
    setIndicatorConfig((prev) => ({
      ...prev,
      sma: {
        3: enabled,
        5: enabled,
        10: enabled,
        20: enabled,
        60: enabled,
        100: enabled,
        200: enabled,
      },
    }));
  };

  const activeIndicatorCount = useMemo(() => {
    const smaCount = SMA_PERIODS.filter((p) => indicatorConfig.sma[p]).length;
    return (
      smaCount +
      (indicatorConfig.quarterlyVwap ? 1 : 0) +
      (indicatorConfig.yearlyVwap ? 1 : 0)
    );
  }, [indicatorConfig]);

  const headerPrice = chartMeta?.price ?? currentEmiten?.lastPrice ?? 0;
  const headerChangePct = chartMeta?.changePct ?? currentEmiten?.changePct ?? 0;
  const headerChangeRp =
    chartMeta?.change ??
    (currentEmiten ? currentEmiten.lastPrice - currentEmiten.prevClose : 0);
  const isPositiveHeader = headerChangePct >= 0;

  const handleSaveTickerToList = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanNote = saveNote.trim();
    if (saveTargetTab === 'watchlist') {
      const targetDate = saveWatchlistDate || getTodayWibDateString();
      onAddWatchlistItem(targetDate, normalizedTicker, savePriority, cleanNote);
      setSelectedWatchlistDate(targetDate);
      setWatchlistOpen(true);
      setSaveNote('');
      setSavePopoverOpen(false);
      return;
    }

    // Stockverse target
    let targetCategoryId = saveUniverseId;
    if (saveCreatingCategory || !targetCategoryId) {
      const trimmedName = saveNewCategoryName.trim();
      if (!trimmedName) return;
      targetCategoryId = onSaveUniverseCategory({
        name: trimmedName,
        description: '',
        color: 'blue',
      });
      setSaveUniverseId(targetCategoryId);
      setSaveNewCategoryName('');
      setSaveCreatingCategory(false);
    }

    onAddUniverseItem(targetCategoryId, normalizedTicker, savePriority, cleanNote);
    setStockverseOpen(true);
    setSaveNote('');
    setSavePopoverOpen(false);
  };

  const handleOpenSavePopover = (preferTarget?: 'watchlist' | 'stockverse') => {
    if (!savePopoverOpen) {
      if (preferTarget === 'stockverse') {
        setSaveTargetTab('stockverse');
        setSaveCreatingCategory(stockUniverse.length === 0);
        // Smartly pre-select another Stockverse category where the ticker is not yet saved
        const anotherUnsavedCat = stockUniverse.find(
          (cat) => !savedUniverseEntries.some((e) => e.categoryId === cat.id)
        );
        const anotherDifferentCat =
          selectedUniverseId !== 'ALL'
            ? stockUniverse.find((cat) => cat.id !== selectedUniverseId)
            : undefined;
        const targetCat =
          anotherUnsavedCat ?? anotherDifferentCat ?? stockUniverse[0];
        if (targetCat) {
          setSaveUniverseId(targetCat.id);
          const existingInTarget = savedUniverseEntries.find(
            (e) => e.categoryId === targetCat.id
          );
          if (existingInTarget) {
            setSavePriority(existingInTarget.category);
            setSaveNote(existingInTarget.note);
          } else {
            setSaveNote('');
          }
        }
      } else {
        const preferStockverse =
          (activeSidebarSection === 'stockverse' && savedUniverseEntries.length > 0) ||
          (savedWatchlistEntries.length === 0 && savedUniverseEntries.length > 0);
        if (preferStockverse) {
          setSaveTargetTab('stockverse');
          const preferredCat =
            (selectedUniverseId !== 'ALL' &&
              savedUniverseEntries.find((e) => e.categoryId === selectedUniverseId)) ||
            savedUniverseEntries[0];
          if (preferredCat) {
            setSaveUniverseId(preferredCat.categoryId);
            setSavePriority(preferredCat.category);
            setSaveNote(preferredCat.note);
          }
        } else {
          setSaveTargetTab('watchlist');
          const preferredWl =
            savedWatchlistEntries.find((e) => e.date === selectedWatchlistDate) ||
            savedWatchlistEntries[0];
          if (preferredWl) {
            setSaveWatchlistDate(preferredWl.date);
            setSavePriority(preferredWl.category);
            setSaveNote(preferredWl.note);
          } else {
            setSaveWatchlistDate(selectedWatchlistDate || getTodayWibDateString());
          }
        }
      }
    }
    setSavePopoverOpen((prev) => !prev);
  };

  const renderLineStylePreview = (style: DrawingLineStyle) => (
    <svg
      viewBox="0 0 20 8"
      aria-hidden="true"
      className="h-2.5 w-4 shrink-0"
    >
      <line
        x1="1"
        y1="4"
        x2="19"
        y2="4"
        stroke="currentColor"
        strokeWidth={style === 'dotted' ? 2.4 : 2}
        strokeLinecap="round"
        strokeDasharray={
          style === 'dashed' ? '4.5 3' : style === 'dotted' ? '0.6 3.8' : undefined
        }
      />
    </svg>
  );

  const renderSavePopoverPanel = (positionClassName: string) => (
    <div
      onPointerDown={(e) => e.stopPropagation()}
      onDoubleClick={(e) => e.stopPropagation()}
      onWheel={(e) => e.stopPropagation()}
      className={`absolute w-80 max-w-[calc(100vw-24px)] rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xl dark:border-slate-700 dark:bg-slate-900 ${positionClassName}`}
    >
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <EmitenLogo ticker={normalizedTicker} name={currentEmiten?.name} size="xs" />
          <span className="text-xs font-bold text-slate-900 dark:text-white">
            {tr(`Simpan ${normalizedTicker}`, `Save ${normalizedTicker}`)}
          </span>
        </div>
        <button
          type="button"
          onClick={() => setSavePopoverOpen(false)}
          aria-label="Tutup"
          className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Destination Switcher: Watchlist Harian vs Stockverse */}
      <div className="mb-3 grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
        <button
          type="button"
          onClick={() => setSaveTargetTab('watchlist')}
          className={`inline-flex items-center justify-center gap-1.5 rounded-md py-1.5 text-xs font-semibold transition-colors ${
            saveTargetTab === 'watchlist'
              ? 'bg-white text-[#5B21B6] shadow-xs dark:bg-slate-700 dark:text-violet-300'
              : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
          }`}
        >
          <Bookmark className="h-3.5 w-3.5" />
          <span>{tr('Watchlist Harian', 'Daily Watchlist')}</span>
        </button>
        <button
          type="button"
          onClick={() => setSaveTargetTab('stockverse')}
          className={`inline-flex items-center justify-center gap-1.5 rounded-md py-1.5 text-xs font-semibold transition-colors ${
            saveTargetTab === 'stockverse'
              ? 'bg-white text-purple-700 shadow-xs dark:bg-slate-700 dark:text-purple-300'
              : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
          }`}
        >
          <Layers className="h-3.5 w-3.5" />
          <span>Stockverse</span>
        </button>
      </div>

      <form onSubmit={handleSaveTickerToList} className="space-y-2.5">
        {saveTargetTab === 'watchlist' ? (
          <div>
            <label className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-400">
              {tr('Tanggal Watchlist', 'Watchlist Date')}
            </label>
            <input
              type="date"
              value={saveWatchlistDate}
              onChange={(e) => setSaveWatchlistDate(e.target.value)}
              required
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 font-mono text-xs text-slate-900 focus:border-[#5B21B6] focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:focus:border-violet-400 dark:focus:bg-slate-900"
            />
          </div>
        ) : (
          <div>
            <div className="mb-1 flex items-center justify-between">
              <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
                {tr('Kategori Stockverse', 'Stockverse Category')}
              </label>
              {stockUniverse.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSaveCreatingCategory((prev) => !prev)}
                  className="text-[10px] font-semibold text-[#5B21B6] hover:underline dark:text-violet-400"
                >
                  {saveCreatingCategory
                    ? tr('Pilih kategori ada', 'Use existing')
                    : tr('+ Kategori baru', '+ New category')}
                </button>
              )}
            </div>
            {stockUniverse.length > 0 && !saveCreatingCategory ? (
              <select
                value={saveUniverseId}
                onChange={(e) => setSaveUniverseId(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:border-[#5B21B6] focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:focus:border-violet-400 dark:focus:bg-slate-900"
              >
                {stockUniverse.map((cat) => {
                  const alreadyInCat = savedUniverseEntries.some(
                    (entry) => entry.categoryId === cat.id
                  );
                  return (
                    <option
                      key={cat.id}
                      value={cat.id}
                      className="bg-white text-slate-900 dark:bg-slate-900 dark:text-slate-100"
                    >
                      {cat.name} ({cat.items.length})
                      {alreadyInCat ? ' ✓' : ''}
                    </option>
                  );
                })}
              </select>
            ) : (
              <input
                type="text"
                value={saveNewCategoryName}
                onChange={(e) => setSaveNewCategoryName(e.target.value)}
                placeholder={tr('Nama kategori baru (misal: Swing)...', 'New category name...')}
                required
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-900 focus:border-[#5B21B6] focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:focus:border-violet-400 dark:focus:bg-slate-900"
              />
            )}
          </div>
        )}

        <div>
          <div className="mb-1 flex items-center justify-between">
            <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
              {tr('Prioritas', 'Priority')}
            </label>
            {activeTargetSavedEntry && (
              <span className="text-[10px] font-medium text-emerald-600 dark:text-emerald-400">
                {tr('Klik langsung ubah', 'Instant update')}
              </span>
            )}
          </div>
          <div className="grid grid-cols-7 gap-1">
            {PRIORITY_TIERS.map((cat) => {
              const meta = PRIORITY_META[cat];
              const active = normalizeWatchlistCategory(savePriority) === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    setSavePriority(cat);
                    if (activeTargetSavedEntry) {
                      if (onSyncTickerPriority) {
                        onSyncTickerPriority(
                          normalizedTicker,
                          cat,
                          activeTargetSavedEntry.kind === 'watchlist'
                            ? activeTargetSavedEntry.date
                            : selectedWatchlistDate || getTodayWibDateString()
                        );
                      } else if (activeTargetSavedEntry.kind === 'watchlist') {
                        onUpdateWatchlistItem?.(
                          activeTargetSavedEntry.date,
                          activeTargetSavedEntry.itemId,
                          { category: cat }
                        );
                      } else {
                        onUpdateUniverseItem?.(
                          activeTargetSavedEntry.categoryId,
                          activeTargetSavedEntry.itemId,
                          { category: cat }
                        );
                      }
                    }
                  }}
                  className={`inline-flex items-center justify-center gap-1 rounded-lg border py-1.5 text-[11px] font-bold transition-colors ${
                    active
                      ? meta.activeBtnClass
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                  }`}
                >
                  <span className={`h-2 w-2 rounded-full ${meta.dotClass}`} />
                  <span>{meta.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <label className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-400">
            {tr('Catatan (Opsional)', 'Note (Optional)')}
          </label>
          <input
            type="text"
            value={saveNote}
            onChange={(e) => setSaveNote(e.target.value)}
            placeholder={tr('Setup, area beli, katalis...', 'Setup, entry area, catalyst...')}
            className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-900 focus:border-[#5B21B6] focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:focus:border-violet-400 dark:focus:bg-slate-900"
          />
        </div>

        <button
          type="submit"
          className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#5B21B6] px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#4C1D95]"
        >
          {activeTargetSavedEntry ? (
            <Check className="h-3.5 w-3.5" />
          ) : (
            <Plus className="h-3.5 w-3.5" />
          )}
          <span>
            {saveTargetTab === 'watchlist'
              ? activeTargetSavedEntry
                ? tr(`Perbarui ${normalizedTicker} di Watchlist`, `Update ${normalizedTicker} in Watchlist`)
                : tr(`Simpan ${normalizedTicker} ke Watchlist`, `Save ${normalizedTicker} to Watchlist`)
              : activeTargetSavedEntry
                ? tr(`Perbarui ${normalizedTicker} di Stockverse`, `Update ${normalizedTicker} in Stockverse`)
                : tr(`Simpan ${normalizedTicker} ke Stockverse`, `Save ${normalizedTicker} to Stockverse`)}
          </span>
        </button>
      </form>

      {/* Existing Watchlist / Stockverse memberships with 1-click priority switcher & delete */}
      {isTickerInAnyList.any && (
        <div className="mt-3 border-t border-slate-200 pt-2.5 dark:border-slate-800">
          <div className="mb-1.5 flex items-center justify-between">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              {tr('Tersimpan di', 'Saved in')}
            </span>
            <span className="font-mono text-[10px] text-slate-400 dark:text-slate-500">
              {savedWatchlistEntries.length + savedUniverseEntries.length}{' '}
              {tr('daftar', 'lists')}
            </span>
          </div>
          <div className="max-h-48 space-y-1.5 overflow-y-auto pr-0.5">
            {savedWatchlistEntries.map((entry) => (
              <div
                key={`wl-${entry.date}-${entry.itemId}`}
                className="space-y-1.5 rounded-lg bg-slate-50 px-2 py-1.5 text-[11px] dark:bg-slate-800/80"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-1.5">
                    <Bookmark className="h-3 w-3 shrink-0 text-[#5B21B6] dark:text-violet-400" />
                    <span className="truncate font-medium text-slate-700 dark:text-slate-200">
                      Watchlist{' '}
                      <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400">
                        {entry.date}
                      </span>
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => onDeleteWatchlistItem(entry.date, entry.itemId)}
                    title={tr(
                      `Hapus ${normalizedTicker} dari Watchlist ${entry.date}`,
                      `Remove ${normalizedTicker} from Watchlist ${entry.date}`
                    )}
                    className="inline-flex shrink-0 items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-semibold text-rose-600 transition-colors hover:bg-rose-500/10 dark:text-rose-400"
                  >
                    <Trash2 className="h-3 w-3" />
                    <span>{tr('Hapus', 'Remove')}</span>
                  </button>
                </div>
                <div className="grid grid-cols-7 gap-1">
                  {PRIORITY_TIERS.map((cat) => {
                    const meta = PRIORITY_META[cat];
                    const isCurrent = normalizeWatchlistCategory(entry.category) === cat;
                    return (
                      <button
                        key={cat}
                        type="button"
                        aria-pressed={isCurrent}
                        onClick={() => {
                          if (onSyncTickerPriority) {
                            onSyncTickerPriority(normalizedTicker, cat, entry.date);
                          } else {
                            onUpdateWatchlistItem?.(entry.date, entry.itemId, {
                              category: cat,
                            });
                          }
                          setSavePriority(cat);
                        }}
                        className={`rounded border px-1 py-0.5 text-[10px] font-bold transition-colors ${
                          isCurrent
                            ? meta.activeBtnClass
                            : 'border-slate-200 bg-white text-slate-500 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400'
                        }`}
                      >
                        {meta.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}

            {savedUniverseEntries.map((entry) => (
              <div
                key={`sv-${entry.categoryId}-${entry.itemId}`}
                className="space-y-1.5 rounded-lg bg-slate-50 px-2 py-1.5 text-[11px] dark:bg-slate-800/80"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-1.5">
                    <Layers className="h-3 w-3 shrink-0 text-purple-600 dark:text-purple-400" />
                    <span className="truncate font-medium text-slate-700 dark:text-slate-200">
                      {entry.categoryName}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      onDeleteUniverseItem(entry.categoryId, entry.itemId)
                    }
                    title={tr(
                      `Hapus ${normalizedTicker} dari ${entry.categoryName}`,
                      `Remove ${normalizedTicker} from ${entry.categoryName}`
                    )}
                    className="inline-flex shrink-0 items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-semibold text-rose-600 transition-colors hover:bg-rose-500/10 dark:text-rose-400"
                  >
                    <Trash2 className="h-3 w-3" />
                    <span>{tr('Hapus', 'Remove')}</span>
                  </button>
                </div>
                <div className="grid grid-cols-7 gap-1">
                  {PRIORITY_TIERS.map((cat) => {
                    const meta = PRIORITY_META[cat];
                    const isCurrent = normalizeWatchlistCategory(entry.category) === cat;
                    return (
                      <button
                        key={cat}
                        type="button"
                        aria-pressed={isCurrent}
                        onClick={() => {
                          if (onSyncTickerPriority) {
                            onSyncTickerPriority(
                              normalizedTicker,
                              cat,
                              selectedWatchlistDate || getTodayWibDateString()
                            );
                          } else {
                            onUpdateUniverseItem?.(entry.categoryId, entry.itemId, {
                              category: cat,
                            });
                          }
                          setSavePriority(cat);
                        }}
                        className={`rounded border px-1 py-0.5 text-[10px] font-bold transition-colors ${
                          isCurrent
                            ? meta.activeBtnClass
                            : 'border-slate-200 bg-white text-slate-500 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400'
                        }`}
                      >
                        {meta.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );

  const renderInlineDiffPct = (vwapValue: number | null | undefined) => {
    const diff = calcDiffPct(headerPrice, vwapValue);
    if (diff === null) return null;
    const isUp = diff >= 0;
    return (
      <span
        className={`font-semibold tabular-nums ${
          isUp ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
        }`}
      >
        ({isUp ? '+' : ''}
        {diff.toFixed(2)}%)
      </span>
    );
  };

  const renderSidebarTickerRow = (
    section: SidebarListSection,
    rowIndex: number,
    ticker: string,
    subtitle: string,
    badge?: { label: string; cls: string },
    priorityControl?: {
      rowKey: string;
      current: WatchlistCategory;
      onChange: (next: WatchlistCategory) => void;
    }
  ) => {
    const em = emitenMap.get(ticker);
    const isSelected = ticker === normalizedTicker;
    const isActiveSectionRow =
      isSelected &&
      activeSidebarSection === section &&
      (activeSidebarRowIdxRef.current === -1 || activeSidebarRowIdxRef.current === rowIndex);
    const { price, changePct } = getSidebarQuote(ticker);
    const refKey = `${section}:${rowIndex}`;
    const isPickerOpen = priorityControl ? openSidebarPriorityKey === priorityControl.rowKey : false;
    const activePriorityMeta = priorityControl
      ? getPriorityMeta(priorityControl.current)
      : null;

    return (
      <div
        key={`${section}-${rowIndex}-${ticker}`}
        className={`rounded-lg transition-colors ${
          isSelected
            ? isActiveSectionRow
              ? 'bg-[#5B21B6]/14 ring-1 ring-[#5B21B6]/50 dark:bg-violet-400/18 dark:ring-violet-400/55'
              : 'bg-[#5B21B6]/10 ring-1 ring-[#5B21B6]/30 dark:bg-violet-400/12 dark:ring-violet-400/30'
            : 'hover:bg-slate-100/80 dark:hover:bg-slate-800/80'
        }`}
      >
        <div className="flex w-full items-center justify-between gap-1.5 px-2.5 py-2">
          <button
            ref={(el) => {
              if (el) sidebarRowRefs.current.set(refKey, el);
              else sidebarRowRefs.current.delete(refKey);
            }}
            type="button"
            onClick={() => {
              setActiveSidebarSection(section);
              activeSidebarRowIdxRef.current = rowIndex;
              onSelectTicker(ticker);
            }}
            onFocus={() => {
              setActiveSidebarSection(section);
              activeSidebarRowIdxRef.current = rowIndex;
            }}
            className="flex min-w-0 flex-1 items-center gap-2 text-left focus:outline-none"
          >
            <EmitenLogo ticker={ticker} name={em?.name} size="xs" />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-1">
                <span
                  className={`text-xs font-bold ${
                    isSelected
                      ? 'text-[#5B21B6] dark:text-violet-300'
                      : 'text-slate-900 dark:text-white'
                  }`}
                >
                  {ticker}
                </span>
                {badge && !priorityControl && (
                  <span className={`rounded px-1 py-0.5 text-[9px] font-semibold ${badge.cls}`}>
                    {badge.label}
                  </span>
                )}
                {badge && priorityControl && section === 'stockverse' && (
                  <span className={`max-w-[82px] truncate rounded px-1 py-0.5 text-[9px] font-semibold ${badge.cls}`}>
                    {badge.label}
                  </span>
                )}
              </div>
              <p className="truncate text-[10px] text-slate-500 dark:text-slate-400">{subtitle}</p>
            </div>
          </button>

          {priorityControl && activePriorityMeta && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setOpenSidebarPriorityKey((prev) =>
                  prev === priorityControl.rowKey ? null : priorityControl.rowKey
                );
              }}
              title={tr('Klik untuk ubah Prioritas', 'Click to change Priority')}
              className={`shrink-0 rounded px-1.5 py-0.5 text-[9px] font-bold transition-all hover:ring-1 hover:ring-current ${activePriorityMeta.badgeCls}`}
            >
              {activePriorityMeta.label}
            </button>
          )}

          <button
            type="button"
            tabIndex={-1}
            onClick={() => {
              setActiveSidebarSection(section);
              activeSidebarRowIdxRef.current = rowIndex;
              onSelectTicker(ticker);
            }}
            className="shrink-0 text-right tabular-nums focus:outline-none"
          >
            <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
              {price > 0 ? formatPriceNumber(price) : '—'}
            </p>
            <p
              className={`text-[10px] font-semibold ${
                changePct >= 0
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-rose-600 dark:text-rose-400'
              }`}
            >
              {formatPct(changePct)}
            </p>
          </button>
        </div>

        {priorityControl && isPickerOpen && (
          <div className="grid grid-cols-7 gap-1 border-t border-slate-200/70 px-2 pb-2 pt-1.5 dark:border-slate-700/70">
            {PRIORITY_TIERS.map((cat) => {
              const meta = PRIORITY_META[cat];
              const isCurrent = normalizeWatchlistCategory(priorityControl.current) === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  aria-pressed={isCurrent}
                  onClick={(e) => {
                    e.stopPropagation();
                    priorityControl.onChange(cat);
                    setOpenSidebarPriorityKey(null);
                  }}
                  className={`rounded border px-1 py-1 text-[10px] font-bold transition-colors ${
                    isCurrent
                      ? meta.activeBtnClass
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
                  }`}
                >
                  {meta.label}
                </button>
              );
            })}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="flex flex-col gap-4 xl:flex-row xl:items-start">
      {/* Left Main Chart Column */}
      <div className="min-w-0 flex-1 space-y-3.5">
        {/* Top Active Emiten Header Card (search moved to right sidebar; active portfolio removed) */}
        <div className="td-card-interactive rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            {/* Left: Active Emiten Display + Live Price */}
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-2.5">
                <EmitenLogo
                  ticker={normalizedTicker}
                  name={currentEmiten?.name}
                  size="md"
                />
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h2 className="text-base font-bold tracking-tight text-slate-900 dark:text-white">
                      {normalizedTicker}
                    </h2>
                    {currentEmiten?.sector && (
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                        {currentEmiten.sector}
                      </span>
                    )}
                  </div>
                  <p className="max-w-[260px] truncate text-xs text-slate-500 dark:text-slate-400">
                    {currentEmiten?.name ?? `${normalizedTicker} Tbk`}
                  </p>
                </div>
              </div>

              <div className="h-7 w-px bg-slate-200 max-sm:hidden dark:bg-slate-800" />

              {/* Live Price Block + Market Feed Signal */}
              <div className="flex items-center gap-2.5 tabular-nums">
                <span className="text-xl font-bold tracking-tight text-slate-900 dark:text-white">
                  Rp {formatPriceNumber(headerPrice)}
                </span>
                <span
                  className={`inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 text-xs font-semibold ${
                    isPositiveHeader
                      ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-400'
                      : 'bg-rose-500/12 text-rose-700 dark:text-rose-400'
                  }`}
                >
                  {isPositiveHeader ? (
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  ) : (
                    <ArrowDownRight className="h-3.5 w-3.5" />
                  )}
                  <span>
                    {headerChangeRp >= 0 ? '+' : ''}
                    {formatPriceNumber(Math.round(headerChangeRp))} ({formatPct(headerChangePct)})
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => onCheckMarketFeed?.()}
                  disabled={isCheckingMarketFeed}
                  title={
                    marketFeedConnected
                      ? tr(
                          'Terhubung ke data harga terkini (delay 10–15 menit dari sumber) — klik untuk cek ulang',
                          'Connected to delayed market price feed (10–15 min delay) — click to recheck'
                        )
                      : tr(
                          'Tidak terhubung ke sumber data harga terkini — klik untuk coba lagi',
                          'Disconnected from delayed market price source — click to retry'
                        )
                  }
                  aria-label={
                    marketFeedConnected
                      ? tr('Sinyal data harga terhubung', 'Market data signal connected')
                      : tr('Sinyal data harga terputus', 'Market data signal disconnected')
                  }
                  className={`inline-flex h-6 w-6 items-center justify-center rounded-md border transition-colors ${
                    marketFeedConnected
                      ? 'border-emerald-300 bg-emerald-50 text-emerald-600 hover:bg-emerald-100 dark:border-emerald-700/80 dark:bg-emerald-950/60 dark:text-emerald-400 dark:hover:bg-emerald-950'
                      : 'border-rose-300 bg-rose-50 text-rose-600 hover:bg-rose-100 dark:border-rose-700/80 dark:bg-rose-950/60 dark:text-rose-400 dark:hover:bg-rose-950'
                  } ${isCheckingMarketFeed ? 'animate-pulse cursor-wait' : ''}`}
                >
                  <Signal className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {/* Right: Quick Add to Watchlist/Stockverse + Timeframe Selector + Indicators + Refresh + Quick Trade */}
            <div className="flex flex-wrap items-center gap-2">
              {/* Quick Add to Watchlist / Stockverse button + anchored popover (left of timeframe switch) */}
              <div ref={isChartFullscreen ? undefined : savePopoverRef} className="relative">
                <button
                  type="button"
                  onClick={() => handleOpenSavePopover()}
                  title={tr(
                    `Simpan atau hapus ${normalizedTicker} dari Watchlist Harian & Stockverse`,
                    `Save or remove ${normalizedTicker} from Daily Watchlist & Stockverse`
                  )}
                  aria-expanded={savePopoverOpen}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                    savePopoverOpen || isTickerInAnyList.any
                      ? 'border-[#5B21B6]/45 bg-[#5B21B6]/10 text-[#5B21B6] hover:bg-[#5B21B6]/15 dark:border-violet-400/50 dark:bg-violet-400/15 dark:text-violet-300'
                      : 'border-slate-200 bg-white text-slate-700 hover:border-[#5B21B6]/50 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
                  }`}
                >
                  <BookmarkPlus className="h-3.5 w-3.5" />
                  <span>{tr('Simpan', 'Save')}</span>
                  {isTickerInAnyList.any && (
                    <Check className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
                  )}
                </button>

                {!isChartFullscreen &&
                  savePopoverOpen &&
                  renderSavePopoverPanel('left-0 top-full z-40 mt-2 sm:left-auto sm:right-0')}
              </div>

              <div className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50 p-0.5 dark:border-slate-700 dark:bg-slate-800/80">
                {TIMEFRAMES.map((tf) => {
                  const active = timeframe === tf.id;
                  return (
                    <button
                      key={tf.id}
                      type="button"
                      onClick={() => setTimeframe(tf.id)}
                      title={tr(tf.descId, tf.descEn)}
                      className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-colors ${
                        active
                          ? 'bg-[#5B21B6] text-white shadow-xs dark:bg-violet-500 dark:text-white'
                          : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                      }`}
                    >
                      {tf.label}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => setIndicatorModalOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:border-[#5B21B6]/50 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                <SlidersHorizontal className="h-3.5 w-3.5 text-[#5B21B6] dark:text-violet-400" />
                <span>{tr('Indikator', 'Indicators')}</span>
                <span className="rounded bg-[#5B21B6]/10 px-1.5 py-0.5 text-[10px] font-bold text-[#5B21B6] tabular-nums dark:bg-violet-400/15 dark:text-violet-300">
                  {activeIndicatorCount}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  void fetchChartData(normalizedTicker, timeframe, true);
                  if (sidebarTickersKey) {
                    void syncSidebarQuotes(sidebarTickersKey, true);
                  }
                }}
                disabled={isLoading}
                title={tr('Segarkan data chart & harga sidebar', 'Refresh chart & sidebar quotes')}
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`} />
              </button>
            </div>
          </div>

          {/* Direct 7-Tier Priority (S, A, B, C, D, E, F) Quick Bar (synced instantly with Watchlist Harian, Stockverse & Journaling) */}
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5 dark:border-slate-800">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                {tr('Prioritas:', 'Priority:')}
              </span>
              <div
                role="group"
                aria-label={tr('Pilih prioritas emiten', 'Select stock priority')}
                className="inline-flex flex-wrap items-center gap-1"
              >
                {PRIORITY_TIERS.map((cat) => {
                  const meta = PRIORITY_META[cat];
                  const isActive = activeTickerPriority === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      aria-pressed={isActive}
                      onClick={() => handleQuickPrioritySelect(cat)}
                      className={`inline-flex min-w-[36px] items-center justify-center gap-1.5 rounded-md border px-2.5 py-1 text-[11px] font-bold whitespace-nowrap transition-all ${
                        isActive
                          ? `${meta.activeBtnClass} shadow-2xs`
                          : 'border-slate-200 bg-slate-50/80 text-slate-600 hover:border-slate-300 hover:bg-white hover:text-slate-900 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-300 dark:hover:border-slate-600 dark:hover:bg-slate-800'
                      }`}
                    >
                      <span className={`h-2 w-2 rounded-full ${meta.dotClass}`} />
                      <span>{meta.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
              {isTickerInAnyList.any ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                  <span>
                    {tr('Tersinkron di', 'Synced in')}{' '}
                    {[
                      isTickerInAnyList.inWatchlist ? 'Watchlist' : null,
                      isTickerInAnyList.inStockverse ? 'Stockverse' : null,
                    ]
                      .filter(Boolean)
                      .join(' & ')}
                  </span>
                </>
              ) : (
                <span>
                  {tr(
                    'Klik salah satu untuk otomatis simpan ke Watchlist',
                    'Click any option to save to Watchlist automatically'
                  )}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Main Chart Card (supports Fullscreen Focus Overlay) */}
        <div
          className={
            isChartFullscreen
              ? `fixed inset-y-0 left-0 z-50 flex flex-col overflow-hidden bg-white dark:bg-slate-900 ${
                  fullscreenSidebarOpen ? 'right-0 lg:right-[300px]' : 'right-0'
                }`
              : 'td-card-interactive overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900'
          }
        >
          {/* Live OHLCV + SMA + Q-VWAP Q1-Q4 Current Year & Y-VWAP 2019-2025 Legend Header */}
          <div className="flex shrink-0 flex-wrap items-start justify-between gap-2 border-b border-slate-100 bg-slate-50/70 px-4 py-2.5 dark:border-slate-800 dark:bg-slate-900/90">
            <div className="min-w-0 flex-1 space-y-1.5">
              {activeReadout ? (
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs tabular-nums">
                  {isChartFullscreen && (
                    <button
                      type="button"
                      onClick={() => {
                        setTickerInput('');
                        setTickerPopupOpen(true);
                      }}
                      title={tr(
                        'Klik atau tekan / (atau langsung ketik kode emiten) untuk ganti saham · Tekan T untuk timeframe',
                        'Click or press / (or type any ticker) to switch stock · Press T for timeframe'
                      )}
                      className="inline-flex items-center gap-1.5 rounded bg-[#5B21B6]/12 px-2 py-0.5 font-mono text-[11px] font-bold text-[#5B21B6] transition-colors hover:bg-[#5B21B6]/20 dark:bg-violet-400/15 dark:text-violet-300 dark:hover:bg-violet-400/25"
                    >
                      <span>{normalizedTicker}</span>
                      <span className="opacity-50">·</span>
                      <span>
                        {TIMEFRAMES.find((t) => t.id === timeframe)?.shortcutCode ?? '1D'}
                      </span>
                    </button>
                  )}
                  <span className="font-semibold text-slate-700 dark:text-slate-200">
                    {formatCandleTimeLabel(activeReadout.candle, isIntraday)}
                  </span>
                  <span className="text-slate-500 dark:text-slate-400">
                    O{' '}
                    <strong className="font-semibold text-slate-800 dark:text-slate-100">
                      {formatPriceNumber(activeReadout.candle.open)}
                    </strong>
                  </span>
                  <span className="text-slate-500 dark:text-slate-400">
                    H{' '}
                    <strong className="font-semibold text-emerald-600 dark:text-emerald-400">
                      {formatPriceNumber(activeReadout.candle.high)}
                    </strong>
                  </span>
                  <span className="text-slate-500 dark:text-slate-400">
                    L{' '}
                    <strong className="font-semibold text-rose-600 dark:text-rose-400">
                      {formatPriceNumber(activeReadout.candle.low)}
                    </strong>
                  </span>
                  <span className="text-slate-500 dark:text-slate-400">
                    C{' '}
                    <strong
                      className={`font-semibold ${
                        activeReadout.candle.close >= activeReadout.candle.open
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {formatPriceNumber(activeReadout.candle.close)}
                    </strong>
                  </span>
                  <span
                    className={`font-semibold ${
                      activeReadout.changePct >= 0
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-rose-600 dark:text-rose-400'
                    }`}
                  >
                    ({formatPct(activeReadout.changePct)})
                  </span>
                  <span className="text-slate-500 dark:text-slate-400">
                    Vol{' '}
                    <strong className="font-semibold text-slate-700 dark:text-slate-200">
                      {formatVolumeCompact(activeReadout.candle.volume)}
                    </strong>
                  </span>
                  {indicatorConfig.showVolume && indicatorConfig.showVolumeMa && (
                    <span className="inline-flex items-center gap-1 text-slate-500 dark:text-slate-400">
                      <span
                        className="inline-block h-2 w-2 rounded-full"
                        style={{ backgroundColor: VOLUME_MA_STYLE_META.color }}
                      />
                      <span>Vol MA {indicatorConfig.volumeMaPeriod}</span>
                      <strong className="font-semibold text-amber-600 dark:text-amber-400">
                        {activeReadout.volumeMa !== undefined
                          ? formatVolumeCompact(activeReadout.volumeMa)
                          : '—'}
                      </strong>
                    </span>
                  )}
                </div>
              ) : (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {normalizedTicker}.JK · {timeframe.toUpperCase()}
                </p>
              )}

              {/* Active SMA Live Values Row */}
              {activeReadout && SMA_PERIODS.some((p) => indicatorConfig.sma[p]) && (
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] tabular-nums">
                  {SMA_PERIODS.filter((p) => indicatorConfig.sma[p]).map((period) => {
                    const meta = SMA_STYLE_META[period];
                    const val = activeReadout.smaValues[period];
                    return (
                      <span key={period} className="inline-flex items-center gap-1 font-medium">
                        <span
                          className="inline-block h-2 w-2 rounded-full"
                          style={{ backgroundColor: meta.color }}
                        />
                        <span className="text-slate-500 dark:text-slate-400">{meta.label}:</span>
                        <span className="font-semibold text-slate-800 dark:text-slate-100">
                          {val !== undefined ? formatPriceNumber(val) : '—'}
                        </span>
                      </span>
                    );
                  })}
                </div>
              )}

              {/* Q-VWAP Q1–Q4 Current Year & Y-VWAP 2019–2025 with % Diff vs Current Price (highlight when |diff| < 30%) */}
              {vwapSummary && (
                <div className="space-y-1.5 border-t border-slate-200/70 pt-1.5 text-[11px] tabular-nums dark:border-slate-800">
                  {/* Q-VWAP Q1–Q4 Tahun Ini */}
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="inline-flex items-center gap-1 font-bold text-slate-700 dark:text-slate-200">
                      <span
                        className="inline-block h-2 w-2 rounded-full border border-slate-400/90 dark:border-slate-500"
                        style={{ backgroundColor: VWAP_STYLE_META.quarterly.color }}
                      />
                      <span>Q-VWAP {vwapSummary.latestYear}:</span>
                    </span>
                    {vwapSummary.currentYearQuarters.map((qItem, idx) => {
                      const diff = calcDiffPct(headerPrice, qItem.value);
                      const isNearVwap = diff !== null && Math.abs(diff) < 30;
                      return (
                        <React.Fragment key={qItem.label}>
                          {idx > 0 && !isNearVwap && (
                            <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">
                              ·
                            </span>
                          )}
                          <span
                            title={
                              isNearVwap
                                ? tr(
                                    'Jarak harga terhadap Q-VWAP kurang dari ±30%',
                                    'Price distance to Q-VWAP is within ±30%'
                                  )
                                : undefined
                            }
                            className={`inline-flex items-center gap-1 transition-colors ${
                              isNearVwap
                                ? 'rounded-md border border-amber-400 bg-amber-100/95 px-1.5 py-0.5 shadow-[0_0_0_1px_rgba(245,158,11,0.28)] dark:border-amber-400/90 dark:bg-amber-400/20 dark:shadow-[0_0_10px_rgba(251,191,36,0.32)]'
                                : ''
                            }`}
                          >
                            {isNearVwap && (
                              <span
                                aria-hidden="true"
                                className="h-1.5 w-1.5 shrink-0 rounded-full bg-amber-500 dark:bg-amber-300"
                              />
                            )}
                            <span
                              className={`font-semibold ${
                                isNearVwap
                                  ? 'text-amber-900 dark:text-amber-200'
                                  : 'text-slate-500 dark:text-slate-400'
                              }`}
                            >
                              Q{qItem.quarter}
                            </span>
                            <span
                              className={`font-bold ${
                                isNearVwap
                                  ? 'text-slate-950 dark:text-white'
                                  : 'font-semibold text-slate-800 dark:text-slate-100'
                              }`}
                            >
                              {qItem.value !== null ? formatPriceNumber(qItem.value) : '—'}
                            </span>
                            {renderInlineDiffPct(qItem.value)}
                          </span>
                        </React.Fragment>
                      );
                    })}
                  </div>

                  {/* Y-VWAP 2019 – 2025 */}
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="inline-flex items-center gap-1 font-bold text-purple-700 dark:text-purple-300">
                      <span
                        className="inline-block h-2 w-2 rounded-full"
                        style={{ backgroundColor: VWAP_STYLE_META.yearly.color }}
                      />
                      <span>Y-VWAP:</span>
                    </span>
                    {vwapSummary.years2019To2025.map((yItem, idx) => {
                      const diff = calcDiffPct(headerPrice, yItem.value);
                      const isNearVwap = diff !== null && Math.abs(diff) < 30;
                      return (
                        <React.Fragment key={yItem.year}>
                          {idx > 0 && !isNearVwap && (
                            <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">
                              ·
                            </span>
                          )}
                          <span
                            title={
                              isNearVwap
                                ? tr(
                                    'Jarak harga terhadap Y-VWAP kurang dari ±30%',
                                    'Price distance to Y-VWAP is within ±30%'
                                  )
                                : undefined
                            }
                            className={`inline-flex items-center gap-1 transition-colors ${
                              isNearVwap
                                ? 'rounded-md border border-amber-400 bg-amber-100/95 px-1.5 py-0.5 shadow-[0_0_0_1px_rgba(245,158,11,0.28)] dark:border-amber-400/90 dark:bg-amber-400/20 dark:shadow-[0_0_10px_rgba(251,191,36,0.32)]'
                                : ''
                            }`}
                          >
                            {isNearVwap && (
                              <span
                                aria-hidden="true"
                                className="h-1.5 w-1.5 shrink-0 rounded-full bg-amber-500 dark:bg-amber-300"
                              />
                            )}
                            <span
                              className={`font-semibold ${
                                isNearVwap
                                  ? 'text-amber-900 dark:text-amber-200'
                                  : 'text-purple-700/80 dark:text-purple-300/90'
                              }`}
                            >
                              {yItem.year}
                            </span>
                            <span
                              className={`font-bold ${
                                isNearVwap
                                  ? 'text-slate-950 dark:text-white'
                                  : 'font-semibold text-slate-800 dark:text-slate-100'
                              }`}
                            >
                              {yItem.value !== null ? formatPriceNumber(yItem.value) : '—'}
                            </span>
                            {renderInlineDiffPct(yItem.value)}
                          </span>
                        </React.Fragment>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              {/* Fullscreen Stockverse Save Icon (simpan emiten ke Stockverse lain / Watchlist) */}
              {isChartFullscreen && (
                <div ref={savePopoverRef} className="relative">
                  <button
                    type="button"
                    onClick={() => handleOpenSavePopover('stockverse')}
                    aria-expanded={savePopoverOpen}
                    aria-label={tr(
                      `Simpan ${normalizedTicker} ke Stockverse lain`,
                      `Save ${normalizedTicker} to another Stockverse`
                    )}
                    title={tr(
                      `Simpan ${normalizedTicker} ke Stockverse lain atau Watchlist`,
                      `Save ${normalizedTicker} to another Stockverse or Watchlist`
                    )}
                    className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-semibold whitespace-nowrap transition-colors ${
                      savePopoverOpen || savedUniverseEntries.length > 0
                        ? 'border-[#5B21B6]/50 bg-[#5B21B6]/10 text-[#5B21B6] hover:bg-[#5B21B6]/18 dark:border-violet-400/60 dark:bg-violet-500/15 dark:text-violet-300 dark:hover:bg-violet-500/25'
                        : 'border-slate-200 bg-white text-slate-600 hover:border-[#5B21B6]/45 hover:bg-slate-100 hover:text-[#5B21B6] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700 dark:hover:text-white'
                    }`}
                  >
                    <Layers className="h-3.5 w-3.5 shrink-0" />
                    <Plus className="-ml-0.5 h-2.5 w-2.5 shrink-0" />
                    {savedUniverseEntries.length > 0 && (
                      <Check className="h-2.5 w-2.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                    )}
                  </button>
                  {savePopoverOpen &&
                    renderSavePopoverPanel(
                      'right-0 top-full z-[65] mt-2 max-h-[calc(100vh-80px)] overflow-y-auto'
                    )}
                </div>
              )}

              {/* Practical Per-Ticker Text Note Switch (works in both Default & Fullscreen charting) */}
              <button
                type="button"
                role="switch"
                aria-checked={tickerNotesOpen}
                onClick={() => setTickerNotesOpen((prev) => !prev)}
                title={tr(
                  `Switch Catatan Teks ${normalizedTicker} (Alt+C) — otomatis tersimpan per emiten di mode normal & layar penuh`,
                  `${normalizedTicker} Text Notes Switch (Alt+C) — auto-saved per ticker in default & fullscreen mode`
                )}
                className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-[11px] font-medium whitespace-nowrap transition-colors ${
                  tickerNotesOpen
                    ? 'border-[#5B21B6] bg-[#5B21B6]/10 text-[#5B21B6] dark:border-violet-400/70 dark:bg-violet-500/15 dark:text-violet-300'
                    : activeTickerNote?.text?.trim()
                      ? 'border-amber-300/90 bg-amber-50/80 text-amber-800 hover:bg-amber-100/80 dark:border-amber-500/50 dark:bg-amber-500/12 dark:text-amber-300 dark:hover:bg-amber-500/20'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
                }`}
              >
                <StickyNote className="h-3 w-3 shrink-0" />
                <span>{tr('Teks', 'Notes')}</span>
                <span
                  aria-hidden="true"
                  className={`relative inline-flex h-3.5 w-6 shrink-0 items-center rounded-full transition-colors ${
                    tickerNotesOpen
                      ? 'bg-[#5B21B6] dark:bg-violet-400'
                      : 'bg-slate-300 dark:bg-slate-600'
                  }`}
                >
                  <span
                    className={`inline-block h-2.5 w-2.5 rounded-full bg-white shadow-xs transition-transform ${
                      tickerNotesOpen ? 'translate-x-3 dark:bg-slate-950' : 'translate-x-0.5'
                    }`}
                  />
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  chartRef.current?.priceScale('right').setAutoScale(true);
                  chartRef.current?.priceScale('volume').setAutoScale(true);
                  chartRef.current?.timeScale().fitContent();
                }}
                title={tr('Reset tampilan zoom chart', 'Reset chart zoom')}
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium whitespace-nowrap text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
              >
                <Scan className="h-3 w-3" />
                <span>Fit</span>
              </button>
              {isChartFullscreen && (
                <button
                  type="button"
                  onClick={() => setFullscreenSidebarOpen((prev) => !prev)}
                  aria-pressed={fullscreenSidebarOpen}
                  title={
                    fullscreenSidebarOpen
                      ? tr(
                          'Sembunyikan sidebar Watchlist & Stockverse',
                          'Hide Watchlist & Stockverse sidebar'
                        )
                      : tr(
                          'Tampilkan sidebar Watchlist & Stockverse',
                          'Show Watchlist & Stockverse sidebar'
                        )
                  }
                  aria-label={
                    fullscreenSidebarOpen
                      ? tr('Sembunyikan sidebar kanan', 'Hide right sidebar')
                      : tr('Tampilkan sidebar kanan', 'Show right sidebar')
                  }
                  className={`inline-flex items-center justify-center rounded-md border p-1.5 transition-colors ${
                    fullscreenSidebarOpen
                      ? 'border-[#5B21B6] bg-[#5B21B6]/12 text-[#5B21B6] hover:bg-[#5B21B6]/20 dark:border-violet-400/70 dark:bg-violet-500/18 dark:text-violet-300 dark:hover:bg-violet-500/25'
                      : 'border-slate-200 bg-white text-slate-600 hover:border-[#5B21B6]/45 hover:bg-slate-100 hover:text-[#5B21B6] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700 dark:hover:text-white'
                  }`}
                >
                  {fullscreenSidebarOpen ? (
                    <PanelRightClose className="h-3.5 w-3.5" />
                  ) : (
                    <PanelRightOpen className="h-3.5 w-3.5" />
                  )}
                </button>
              )}
              <button
                type="button"
                onClick={() => setIsChartFullscreen((prev) => !prev)}
                aria-pressed={isChartFullscreen}
                title={
                  isChartFullscreen
                    ? tr(
                        'Keluar dari mode layar penuh (Esc) · Tekan T untuk ganti timeframe',
                        'Exit fullscreen (Esc) · Press T to switch timeframe'
                      )
                    : tr(
                        'Perbesar kotak chart layar penuh · Tekan T untuk ganti timeframe',
                        'Expand chart fullscreen · Press T to switch timeframe'
                      )
                }
                aria-label={
                  isChartFullscreen
                    ? tr('Keluar dari layar penuh', 'Exit fullscreen')
                    : tr('Layar penuh chart', 'Fullscreen chart')
                }
                className={`inline-flex items-center justify-center rounded-md border p-1.5 transition-colors ${
                  isChartFullscreen
                    ? 'border-[#5B21B6] bg-[#5B21B6] text-white hover:bg-[#4C1D95] dark:border-violet-400 dark:bg-violet-500 dark:text-white dark:hover:bg-violet-400'
                    : 'border-slate-200 bg-white text-slate-600 hover:border-[#5B21B6]/45 hover:bg-slate-100 hover:text-[#5B21B6] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700 dark:hover:text-white'
                }`}
              >
                {isChartFullscreen ? (
                  <Minimize2 className="h-3.5 w-3.5" />
                ) : (
                  <Maximize2 className="h-3.5 w-3.5" />
                )}
              </button>
            </div>
          </div>

          {/* Chart Canvas & Left Vertical Drawing Toolbar + Synced RSI Sub-pane */}
          <div className={`flex w-full bg-black ${isChartFullscreen ? 'min-h-0 flex-1' : ''}`}>
            {/* Left Vertical Drawing Toolbar (outer non-overflowing shell so floating popovers are never clipped) */}
            <div className="relative z-20 flex w-10 shrink-0 flex-col border-r border-zinc-800/90 bg-[#070709] select-none">
              <div
                ref={toolbarScrollRef}
                className="flex flex-1 flex-col items-center gap-1 overflow-y-auto py-2"
              >
                {(
                  [
                    {
                      id: 'cursor' as DrawingToolType,
                      icon: MousePointer2,
                      label: tr(
                        'Kursor / Pilih, Geser Objek & Titik (Esc)',
                        'Cursor / Select, Move Object & Handles (Esc)'
                      ),
                    },
                    {
                      id: 'trendline' as DrawingToolType,
                      icon: TrendingUp,
                      label: tr('Garis Tren — 2 klik (Alt+T)', 'Trendline — 2 clicks (Alt+T)'),
                    },
                    {
                      id: 'ray' as DrawingToolType,
                      icon: MoveUpRight,
                      label: tr('Sinar Tren / Ray — 2 klik (Alt+J)', 'Trend Ray — 2 clicks (Alt+J)'),
                    },
                    {
                      id: 'hline' as DrawingToolType,
                      icon: Minus,
                      label: tr('Garis Horizontal S/R — 1 klik (Alt+H)', 'Horizontal S/R Line — 1 click (Alt+H)'),
                    },
                    {
                      id: 'vline' as DrawingToolType,
                      icon: GitCommitVertical,
                      label: tr('Garis Vertikal Waktu — 1 klik (Alt+V)', 'Vertical Time Line — 1 click (Alt+V)'),
                    },
                    {
                      id: 'rect' as DrawingToolType,
                      icon: Square,
                      label: tr('Kotak Zona Supply/Demand — 2 klik (Alt+R)', 'Supply/Demand Zone Box — 2 clicks (Alt+R)'),
                    },
                    {
                      id: 'fib' as DrawingToolType,
                      icon: AlignJustify,
                      label: tr('Fibonacci Retracement — 2 klik (Alt+F)', 'Fibonacci Retracement — 2 clicks (Alt+F)'),
                    },
                    {
                      id: 'measure' as DrawingToolType,
                      icon: Ruler,
                      label: tr(
                        'Pengukur Rentang Harga & Bar (Alt+M atau tahan Shift)',
                        'Price & Bar Range Ruler (Alt+M or hold Shift)'
                      ),
                    },
                    {
                      id: 'riskreward' as DrawingToolType,
                      icon: ArrowUpDown,
                      label: tr(
                        'Pengukur Risk / Reward (Alt+P)',
                        'Risk / Reward Position Tool (Alt+P)'
                      ),
                    },
                    {
                      id: 'brush' as DrawingToolType,
                      icon: Pencil,
                      label: tr('Kuas Bebas / Freehand (Alt+B)', 'Freehand Brush (Alt+B)'),
                    },
                    {
                      id: 'text' as DrawingToolType,
                      icon: Type,
                      label: tr('Catatan Teks di Chart — 1 klik (Alt+N)', 'Text Annotation — 1 click (Alt+N)'),
                    },
                  ] as const
                ).map((tool) => {
                  const Icon = tool.icon;
                  const active = effectiveTool === tool.id;
                  return (
                    <button
                      key={tool.id}
                      type="button"
                      onClick={() => {
                        setActiveTool(tool.id);
                        setDraftDrawing(null);
                        setPendingTextAnchor(null);
                        setColorMenuOpen(false);
                        setLineStyleMenuOpen(false);
                        if (tool.id !== 'cursor') {
                          setDrawingsVisible(true);
                        }
                      }}
                      title={tool.label}
                      className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-md transition-colors ${
                        active
                          ? 'bg-violet-500/25 text-violet-300 ring-1 ring-violet-400/60'
                          : 'text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                    </button>
                  );
                })}

                <div className="my-1 h-px w-6 shrink-0 bg-zinc-800" />

                {/* Drawing Color Picker Trigger */}
                <button
                  type="button"
                  onClick={(e) => {
                    const topOffset = Math.max(
                      8,
                      e.currentTarget.offsetTop - (toolbarScrollRef.current?.scrollTop ?? 0)
                    );
                    setToolbarMenuTop(topOffset);
                    setLineStyleMenuOpen(false);
                    setColorMenuOpen((prev) => !prev);
                  }}
                  title={tr('Warna Gambar', 'Drawing Color')}
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-md transition-colors ${
                    colorMenuOpen
                      ? 'bg-zinc-800 text-zinc-100 ring-1 ring-violet-400/50'
                      : 'text-zinc-400 hover:bg-zinc-800'
                  }`}
                >
                  <span
                    className="h-3.5 w-3.5 rounded-full border border-white/50 shadow-xs"
                    style={{ backgroundColor: drawingColor }}
                  />
                </button>

                {/* Drawing Line Style Picker Trigger (Solid / Dashed / Dotted) */}
                <button
                  type="button"
                  onClick={(e) => {
                    const topOffset = Math.max(
                      8,
                      e.currentTarget.offsetTop - (toolbarScrollRef.current?.scrollTop ?? 0)
                    );
                    setToolbarMenuTop(topOffset);
                    setColorMenuOpen(false);
                    setLineStyleMenuOpen((prev) => !prev);
                  }}
                  aria-expanded={lineStyleMenuOpen}
                  title={tr(
                    `Gaya Garis: ${
                      drawingLineStyle === 'dashed'
                        ? 'Putus-putus'
                        : drawingLineStyle === 'dotted'
                          ? 'Titik-titik'
                          : 'Garis Penuh'
                    }`,
                    `Line Style: ${
                      drawingLineStyle === 'dashed'
                        ? 'Dashed'
                        : drawingLineStyle === 'dotted'
                          ? 'Dotted'
                          : 'Solid'
                    }`
                  )}
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-md transition-colors ${
                    lineStyleMenuOpen || drawingLineStyle !== 'solid'
                      ? 'bg-violet-500/25 text-violet-300 ring-1 ring-violet-400/55'
                      : 'text-zinc-300 hover:bg-zinc-800 hover:text-white'
                  }`}
                >
                  {renderLineStylePreview(drawingLineStyle)}
                </button>

                {/* Stay in Drawing Mode Toggle */}
                <button
                  type="button"
                  onClick={() => setStayInDrawMode((prev) => !prev)}
                  aria-pressed={stayInDrawMode}
                  title={
                    stayInDrawMode
                      ? tr(
                          'Stay in Drawing Mode AKTIF — tool tetap aktif setelah menggambar (klik untuk matikan)',
                          'Stay in Drawing Mode ON — keeps tool active after drawing (click to turn off)'
                        )
                      : tr(
                          'Stay in Drawing Mode — tahan tool tetap aktif untuk menggambar berulang tanpa klik ulang',
                          'Stay in Drawing Mode — keep drawing tool active for continuous drawing'
                        )
                  }
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-md transition-colors ${
                    stayInDrawMode
                      ? 'bg-violet-500/25 text-violet-300 ring-1 ring-violet-400/60'
                      : 'text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100'
                  }`}
                >
                  <Pin className="h-3.5 w-3.5" />
                </button>

                {/* Magnet High/Low Snap Toggle (also auto-enabled while holding Ctrl) */}
                <button
                  type="button"
                  onClick={() => setMagnetEnabled((prev) => !prev)}
                  title={tr(
                    'Magnet High/Low — di atas candle tempel ke High, di bawah ke Low (tahan Ctrl untuk aktif cepat)',
                    'High/Low Magnet — above candle snaps to High, below snaps to Low (hold Ctrl for quick snap)'
                  )}
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-md transition-colors ${
                    effectiveMagnet
                      ? 'bg-amber-500/20 text-amber-400 ring-1 ring-amber-400/50'
                      : 'text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100'
                  }`}
                >
                  <Magnet className="h-3.5 w-3.5" />
                </button>

                {/* Show / Hide All Drawings Toggle */}
                <button
                  type="button"
                  onClick={() => setDrawingsVisible((prev) => !prev)}
                  title={
                    drawingsVisible
                      ? tr('Sembunyikan semua gambar', 'Hide all drawings')
                      : tr('Tampilkan semua gambar', 'Show all drawings')
                  }
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-md transition-colors ${
                    !drawingsVisible
                      ? 'bg-zinc-800 text-zinc-500'
                      : 'text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100'
                  }`}
                >
                  {drawingsVisible ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                </button>

                {/* Undo Drawing */}
                <button
                  type="button"
                  onClick={handleUndoDrawing}
                  disabled={undoStack.length === 0}
                  title={tr('Urungkan gambar terakhir (Ctrl+Z)', 'Undo last drawing (Ctrl+Z)')}
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-zinc-400 transition-colors hover:bg-zinc-800 hover:text-zinc-100 disabled:cursor-not-allowed disabled:opacity-30"
                >
                  <Undo2 className="h-3.5 w-3.5" />
                </button>

                {/* Redo Drawing */}
                <button
                  type="button"
                  onClick={handleRedoDrawing}
                  disabled={redoStack.length === 0}
                  title={tr('Ulangi gambar (Ctrl+Y)', 'Redo drawing (Ctrl+Y)')}
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-zinc-400 transition-colors hover:bg-zinc-800 hover:text-zinc-100 disabled:cursor-not-allowed disabled:opacity-30"
                >
                  <Redo2 className="h-3.5 w-3.5" />
                </button>

                {/* Delete Selected Drawing */}
                {selectedDrawing && (
                  <button
                    type="button"
                    onClick={() => handleDeleteSelectedDrawing(false)}
                    disabled={Boolean(selectedDrawing.locked)}
                    title={
                      selectedDrawing.locked
                        ? tr('Gambar terkunci — buka kunci dulu untuk menghapus', 'Drawing is locked — unlock first to delete')
                        : tr('Hapus gambar terpilih (Del)', 'Delete selected drawing (Del)')
                    }
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-rose-500/20 text-rose-400 transition-colors hover:bg-rose-500/30 disabled:cursor-not-allowed disabled:opacity-35"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}

                {/* Clear All Drawings for Ticker */}
                {tickerDrawings.length > 0 && (
                  <button
                    type="button"
                    onClick={handleClearAllDrawings}
                    title={tr(
                      `Hapus semua gambar ${normalizedTicker} (${tickerDrawings.length})`,
                      `Clear all ${normalizedTicker} drawings (${tickerDrawings.length})`
                    )}
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-zinc-400 transition-colors hover:bg-rose-500/20 hover:text-rose-400"
                  >
                    <Eraser className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              {/* Floating Drawing Color Picker Popover */}
              {colorMenuOpen && (
                <div
                  style={{ top: toolbarMenuTop }}
                  className="absolute left-full z-40 ml-1.5 flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900/95 p-1.5 shadow-xl backdrop-blur-sm"
                >
                  {DRAWING_COLORS.map((swatch) => (
                    <button
                      key={swatch.id}
                      type="button"
                      onClick={() => handleSelectDrawingColor(swatch.value)}
                      title={swatch.label}
                      className={`h-5 w-5 rounded-full border transition-transform hover:scale-110 ${
                        drawingColor === swatch.value
                          ? 'scale-110 border-white ring-2 ring-violet-400/80'
                          : 'border-white/30'
                      }`}
                      style={{ backgroundColor: swatch.value }}
                    />
                  ))}
                </div>
              )}

              {/* Floating Drawing Line Style Popover (Solid / Dashed / Dotted) */}
              {lineStyleMenuOpen && (
                <div
                  style={{ top: toolbarMenuTop }}
                  className="absolute left-full z-40 ml-1.5 flex min-w-[144px] flex-col gap-0.5 rounded-lg border border-zinc-700 bg-zinc-900/95 p-1.5 shadow-xl backdrop-blur-sm"
                >
                  {(
                    [
                      {
                        id: 'solid' as DrawingLineStyle,
                        label: tr('Garis Penuh', 'Solid Line'),
                      },
                      {
                        id: 'dashed' as DrawingLineStyle,
                        label: tr('Putus-putus', 'Dashed Line'),
                      },
                      {
                        id: 'dotted' as DrawingLineStyle,
                        label: tr('Titik-titik', 'Dotted Line'),
                      },
                    ] as const
                  ).map((st) => {
                    const isCurrent = drawingLineStyle === st.id;
                    return (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => handleSelectDrawingLineStyle(st.id)}
                        className={`flex items-center justify-between gap-2.5 rounded-md px-2 py-1.5 text-[11px] font-medium whitespace-nowrap transition-colors ${
                          isCurrent
                            ? 'bg-violet-500/25 text-violet-200'
                            : 'text-zinc-300 hover:bg-zinc-800 hover:text-white'
                        }`}
                      >
                        <span className="inline-flex items-center gap-2">
                          {renderLineStylePreview(st.id)}
                          <span>{st.label}</span>
                        </span>
                        {isCurrent && <Check className="h-3 w-3 shrink-0 text-violet-300" />}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Right Column: Main Candlestick Canvas + Synced RSI Sub-Pane */}
            <div
              className={`flex min-w-0 flex-1 flex-col bg-black ${
                isChartFullscreen ? 'min-h-0' : ''
              }`}
            >
              <div
                onPointerDown={handleCanvasPointerDown}
                onPointerMove={handleCanvasPointerMove}
                onPointerUp={handleCanvasPointerUp}
                onPointerLeave={() => {
                  setHoveringMovable(false);
                  if (!pendingTextAnchor) {
                    drawingPrimitiveRef.current?.setHoverPricePreview(null);
                  }
                  handleCanvasPointerUp();
                }}
                onDoubleClick={handleCanvasDoubleClick}
                className={`relative w-full bg-black ${
                  isChartFullscreen
                    ? 'min-h-0 flex-1'
                    : indicatorConfig.showRsi
                      ? 'h-[400px] sm:h-[448px]'
                      : 'h-[480px] sm:h-[540px]'
                } ${
                  effectiveTool !== 'cursor'
                    ? 'cursor-crosshair'
                    : isDraggingDrawing
                      ? 'cursor-grabbing'
                      : hoveringMovable
                        ? 'cursor-grab'
                        : ''
                }`}
              >
                <div ref={chartContainerRef} className="h-full w-full" />

                {/* Floating Selected Drawing Style & Action Toolbar */}
                {selectedDrawing &&
                  effectiveTool === 'cursor' &&
                  !draftDrawing &&
                  !editingDrawing &&
                  !isLoading &&
                  !errorMsg && (
                    <div
                      onPointerDown={(e) => e.stopPropagation()}
                      onDoubleClick={(e) => e.stopPropagation()}
                      className="absolute top-2 left-2 z-20 flex flex-wrap items-center gap-1 rounded-lg border border-zinc-700/90 bg-zinc-950/92 px-2 py-1 text-[11px] text-zinc-200 shadow-xl backdrop-blur-sm"
                    >
                      {/* Quick Color Swatches */}
                      {selectedDrawing.type !== 'riskreward' && selectedDrawing.type !== 'measure' && (
                        <>
                          <div className="flex items-center gap-1 pr-1">
                            {DRAWING_COLORS.map((swatch) => (
                              <button
                                key={swatch.id}
                                type="button"
                                disabled={Boolean(selectedDrawing.locked)}
                                onClick={() => handleSelectDrawingColor(swatch.value)}
                                title={swatch.label}
                                className={`h-3.5 w-3.5 rounded-full border transition-transform hover:scale-110 disabled:cursor-not-allowed disabled:opacity-40 ${
                                  selectedDrawing.color === swatch.value
                                    ? 'scale-110 border-white ring-1 ring-violet-400'
                                    : 'border-white/30'
                                }`}
                                style={{ backgroundColor: swatch.value }}
                              />
                            ))}
                          </div>
                          <span className="h-3.5 w-px bg-zinc-700/80" />
                        </>
                      )}

                      {/* Line Width (1px / 2px / 3px) */}
                      {(selectedDrawing.type === 'trendline' ||
                        selectedDrawing.type === 'ray' ||
                        selectedDrawing.type === 'hline' ||
                        selectedDrawing.type === 'vline' ||
                        selectedDrawing.type === 'rect' ||
                        selectedDrawing.type === 'brush') && (
                        <>
                          <div className="flex items-center gap-0.5">
                            {[1, 2, 3].map((w) => {
                              const currentW = Math.round(selectedDrawing.lineWidth);
                              const activeW =
                                (w === 1 && currentW <= 1) ||
                                (w === 2 && currentW === 2) ||
                                (w === 3 && currentW >= 3);
                              return (
                                <button
                                  key={w}
                                  type="button"
                                  disabled={Boolean(selectedDrawing.locked)}
                                  onClick={() => handleSelectDrawingLineWidth(w)}
                                  title={tr(`Ketebalan ${w}px`, `${w}px thickness`)}
                                  className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
                                    activeW
                                      ? 'bg-violet-500/25 text-violet-300'
                                      : 'text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100'
                                  }`}
                                >
                                  {w}px
                                </button>
                              );
                            })}
                          </div>
                          <span className="h-3.5 w-px bg-zinc-700/80" />
                        </>
                      )}

                      {/* Line Style (Solid / Dashed / Dotted) */}
                      {(selectedDrawing.type === 'trendline' ||
                        selectedDrawing.type === 'ray' ||
                        selectedDrawing.type === 'hline' ||
                        selectedDrawing.type === 'vline' ||
                        selectedDrawing.type === 'rect' ||
                        selectedDrawing.type === 'brush' ||
                        selectedDrawing.type === 'fib') && (
                        <>
                          <div className="flex items-center gap-0.5">
                            {(
                              [
                                { id: 'solid' as DrawingLineStyle, title: tr('Garis Penuh', 'Solid') },
                                { id: 'dashed' as DrawingLineStyle, title: tr('Putus-putus', 'Dashed') },
                                { id: 'dotted' as DrawingLineStyle, title: tr('Titik-titik', 'Dotted') },
                              ] as const
                            ).map((st) => {
                              const isCurrent = (selectedDrawing.lineStyle ?? 'solid') === st.id;
                              return (
                                <button
                                  key={st.id}
                                  type="button"
                                  disabled={Boolean(selectedDrawing.locked)}
                                  onClick={() => handleSelectDrawingLineStyle(st.id)}
                                  title={st.title}
                                  className={`inline-flex items-center justify-center rounded px-1.5 py-1 transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
                                    isCurrent
                                      ? 'bg-violet-500/25 text-violet-300'
                                      : 'text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100'
                                  }`}
                                >
                                  {renderLineStylePreview(st.id)}
                                </button>
                              );
                            })}
                          </div>
                          <span className="h-3.5 w-px bg-zinc-700/80" />
                        </>
                      )}

                      {/* Edit Label / Exact Price Button */}
                      {(selectedDrawing.type === 'text' ||
                        selectedDrawing.type === 'hline' ||
                        selectedDrawing.type === 'vline' ||
                        selectedDrawing.type === 'trendline' ||
                        selectedDrawing.type === 'ray' ||
                        selectedDrawing.type === 'rect' ||
                        selectedDrawing.type === 'riskreward') && (
                        <button
                          type="button"
                          disabled={Boolean(selectedDrawing.locked)}
                          onClick={() => handleOpenEditDrawing(selectedDrawing)}
                          title={tr(
                            'Edit label teks / harga presisi (atau klik 2x objek)',
                            'Edit text label / exact price (or double-click object)'
                          )}
                          className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-medium whitespace-nowrap text-zinc-300 transition-colors hover:bg-zinc-800 hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          <Type className="h-3 w-3" />
                          <span>
                            {selectedDrawing.type === 'riskreward'
                              ? tr('Harga', 'Prices')
                              : selectedDrawing.type === 'hline'
                                ? tr('Label/Harga', 'Label/Price')
                                : tr('Label', 'Label')}
                          </span>
                        </button>
                      )}

                      {/* Duplicate / Clone Button */}
                      <button
                        type="button"
                        onClick={handleCloneSelectedDrawing}
                        title={tr('Duplikat objek (Ctrl+D)', 'Clone drawing (Ctrl+D)')}
                        className="inline-flex h-6 w-6 items-center justify-center rounded text-zinc-300 transition-colors hover:bg-zinc-800 hover:text-white"
                      >
                        <Copy className="h-3 w-3" />
                      </button>

                      {/* Lock / Unlock Button */}
                      <button
                        type="button"
                        onClick={handleToggleLockSelectedDrawing}
                        title={
                          selectedDrawing.locked
                            ? tr('Buka kunci gambar (Alt+L)', 'Unlock drawing (Alt+L)')
                            : tr('Kunci posisi gambar (Alt+L)', 'Lock drawing position (Alt+L)')
                        }
                        className={`inline-flex h-6 items-center gap-1 rounded px-1.5 text-[10px] font-semibold transition-colors ${
                          selectedDrawing.locked
                            ? 'bg-amber-500/20 text-amber-300 hover:bg-amber-500/30'
                            : 'text-zinc-300 hover:bg-zinc-800 hover:text-white'
                        }`}
                      >
                        {selectedDrawing.locked ? (
                          <>
                            <Lock className="h-3 w-3" />
                            <span>{tr('Terkunci', 'Locked')}</span>
                          </>
                        ) : (
                          <Unlock className="h-3 w-3" />
                        )}
                      </button>

                      {/* Delete Button */}
                      <button
                        type="button"
                        disabled={Boolean(selectedDrawing.locked)}
                        onClick={() => handleDeleteSelectedDrawing(false)}
                        title={
                          selectedDrawing.locked
                            ? tr('Buka kunci dulu untuk menghapus', 'Unlock first to delete')
                            : tr('Hapus gambar (Del)', 'Delete drawing (Del)')
                        }
                        className="inline-flex h-6 w-6 items-center justify-center rounded text-rose-400 transition-colors hover:bg-rose-500/20 disabled:cursor-not-allowed disabled:opacity-35"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  )}

                {/* Active Drawing Tool / Shift-Measure / Ctrl-Magnet Hint Pill */}
                {(effectiveTool !== 'cursor' || ctrlMagnetHeld || draftDrawing) &&
                  !isLoading &&
                  !errorMsg && (
                    <div className="pointer-events-none absolute top-2 left-2 z-10 flex items-center gap-2 rounded-md border border-zinc-700/80 bg-zinc-950/85 px-2.5 py-1 text-[11px] text-zinc-200 backdrop-blur-xs">
                      {effectiveTool !== 'cursor' || draftDrawing ? (
                        <>
                          {shiftMeasureHeld && activeTool !== 'measure' ? (
                            <Ruler className="h-3 w-3 text-sky-400" />
                          ) : (
                            <span
                              className="inline-block h-2 w-2 rounded-full"
                              style={{ backgroundColor: drawingColor }}
                            />
                          )}
                          <span className="font-medium">
                            {effectiveTool === 'hline' || effectiveTool === 'vline'
                              ? tr('Klik 1 titik pada chart', 'Click 1 point on chart')
                              : effectiveTool === 'text'
                                ? tr('Klik posisi untuk menulis catatan', 'Click a spot to place note')
                                : effectiveTool === 'brush'
                                  ? tr('Klik & tahan untuk menggambar bebas', 'Click & drag to sketch freely')
                                  : effectiveTool === 'riskreward'
                                    ? draftDrawing
                                      ? tr(
                                          'Klik titik Target — lalu geser titik hijau/merah atas & bawah',
                                          'Click Target point — then drag green/red handles up & down'
                                        )
                                      : tr('Klik titik Entry pada chart', 'Click Entry point on chart')
                                    : draftDrawing
                                      ? tr('Klik titik ke-2 atau lepas tarikan untuk selesai', 'Click 2nd point or release drag to finish')
                                      : shiftMeasureHeld
                                        ? tr(
                                            'Pengukur Rentang Harga & Bar (Shift ditahan) — klik/tarik pada chart',
                                            'Price & Bar Range Ruler (Shift held) — click or drag on chart'
                                          )
                                        : tr('Klik titik awal pada chart', 'Click starting point on chart')}
                          </span>
                          {stayInDrawMode && (
                            <span className="rounded bg-sky-500/20 px-1 py-0.5 text-[10px] font-semibold text-sky-300">
                              {tr('Berlanjut', 'Stay')}
                            </span>
                          )}
                          {effectiveMagnet && (
                            <span className="rounded bg-amber-500/20 px-1 py-0.5 text-[10px] font-semibold text-amber-300">
                              {ctrlMagnetHeld ? 'Magnet Ctrl' : 'High/Low'}
                            </span>
                          )}
                          <span className="text-zinc-500">· Esc</span>
                        </>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 font-semibold text-amber-300">
                          <Magnet className="h-3 w-3" />
                          <span>{tr('Magnet High/Low aktif (Ctrl ditahan)', 'High/Low Magnet active (Ctrl held)')}</span>
                        </span>
                      )}
                    </div>
                  )}

                {/* Inline Edit Drawing Label & Exact Price Popover */}
                {editingDrawing && (
                  <form
                    onSubmit={handleSaveEditDrawing}
                    onPointerDown={(e) => e.stopPropagation()}
                    onDoubleClick={(e) => e.stopPropagation()}
                    className="absolute top-2 left-2 z-30 flex w-64 flex-col gap-2 rounded-lg border border-zinc-700 bg-zinc-950/95 p-2.5 shadow-2xl backdrop-blur-sm"
                  >
                    <div className="flex items-center justify-between text-[11px] font-semibold text-zinc-200">
                      <span>
                        {editingDrawing.type === 'riskreward'
                          ? tr('Atur Harga Presisi R:R', 'Edit Exact R:R Prices')
                          : editingDrawing.type === 'hline'
                            ? tr('Edit Garis Horizontal', 'Edit Horizontal Line')
                            : tr('Edit Label Objek', 'Edit Object Label')}
                      </span>
                      <button
                        type="button"
                        onClick={() => setEditingDrawing(null)}
                        className="rounded p-0.5 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    {editingDrawing.type !== 'riskreward' && (
                      <label className="flex flex-col gap-1">
                        <span className="text-[10px] font-medium text-zinc-400">
                          {tr('Teks / Label', 'Text / Label')}
                        </span>
                        <input
                          type="text"
                          autoFocus
                          value={editingDrawing.text}
                          onChange={(e) =>
                            setEditingDrawing((prev) =>
                              prev ? { ...prev, text: e.target.value } : null
                            )
                          }
                          placeholder={tr(
                            'Contoh: Support Kuat, Area Demand...',
                            'e.g., Strong Support, Demand Zone...'
                          )}
                          className="w-full rounded-md border border-zinc-700 bg-zinc-900 px-2 py-1 text-xs text-white placeholder-zinc-500 focus:border-sky-400 focus:outline-none"
                        />
                      </label>
                    )}

                    {editingDrawing.type === 'hline' && (
                      <label className="flex flex-col gap-1">
                        <span className="text-[10px] font-medium text-zinc-400">
                          {tr('Harga Presisi (Rp · Fraksi JCI\'S)', 'Exact Price (Rp · IDX Tick)')}
                        </span>
                        <input
                          type="number"
                          min={1}
                          step={1}
                          value={editingDrawing.price}
                          onChange={(e) =>
                            setEditingDrawing((prev) =>
                              prev ? { ...prev, price: e.target.value } : null
                            )
                          }
                          className="w-full rounded-md border border-zinc-700 bg-zinc-900 px-2 py-1 font-mono text-xs tabular-nums text-white focus:border-sky-400 focus:outline-none"
                        />
                      </label>
                    )}

                    {editingDrawing.type === 'riskreward' && (
                      <div className="grid grid-cols-3 gap-1.5">
                        <label className="flex flex-col gap-1">
                          <span className="text-[10px] font-medium text-zinc-400">Entry</span>
                          <input
                            type="number"
                            autoFocus
                            min={1}
                            value={editingDrawing.price}
                            onChange={(e) =>
                              setEditingDrawing((prev) =>
                                prev ? { ...prev, price: e.target.value } : null
                              )
                            }
                            className="w-full rounded-md border border-zinc-700 bg-zinc-900 px-1.5 py-1 font-mono text-xs tabular-nums text-white focus:border-sky-400 focus:outline-none"
                          />
                        </label>
                        <label className="flex flex-col gap-1">
                          <span className="text-[10px] font-medium text-emerald-400">Target</span>
                          <input
                            type="number"
                            min={1}
                            value={editingDrawing.targetPrice}
                            onChange={(e) =>
                              setEditingDrawing((prev) =>
                                prev ? { ...prev, targetPrice: e.target.value } : null
                              )
                            }
                            className="w-full rounded-md border border-zinc-700 bg-zinc-900 px-1.5 py-1 font-mono text-xs tabular-nums text-emerald-300 focus:border-emerald-400 focus:outline-none"
                          />
                        </label>
                        <label className="flex flex-col gap-1">
                          <span className="text-[10px] font-medium text-rose-400">Stop</span>
                          <input
                            type="number"
                            min={1}
                            value={editingDrawing.stopPrice}
                            onChange={(e) =>
                              setEditingDrawing((prev) =>
                                prev ? { ...prev, stopPrice: e.target.value } : null
                              )
                            }
                            className="w-full rounded-md border border-zinc-700 bg-zinc-900 px-1.5 py-1 font-mono text-xs tabular-nums text-rose-300 focus:border-rose-400 focus:outline-none"
                          />
                        </label>
                      </div>
                    )}

                    <div className="flex items-center justify-end gap-1.5 pt-0.5">
                      <button
                        type="button"
                        onClick={() => setEditingDrawing(null)}
                        className="rounded px-2 py-0.5 text-[11px] font-medium text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200"
                      >
                        {tr('Batal', 'Cancel')}
                      </button>
                      <button
                        type="submit"
                        className="rounded bg-sky-600 px-2.5 py-0.5 text-[11px] font-semibold text-white hover:bg-sky-500"
                      >
                        {tr('Simpan', 'Save')}
                      </button>
                    </div>
                  </form>
                )}

                {/* Per-Ticker Practical Text Note Floating Panel (Default & Fullscreen) */}
                {tickerNotesOpen && (
                  <div
                    onPointerDown={(e) => e.stopPropagation()}
                    onDoubleClick={(e) => e.stopPropagation()}
                    onWheel={(e) => e.stopPropagation()}
                    className="absolute top-2.5 right-[74px] z-20 flex w-[268px] flex-col rounded-lg border border-zinc-700/90 bg-zinc-950/94 shadow-2xl backdrop-blur-md sm:w-[300px]"
                  >
                    <div className="flex items-center justify-between border-b border-zinc-800 px-2.5 py-1.5">
                      <div className="flex min-w-0 items-center gap-1.5">
                        <StickyNote className="h-3.5 w-3.5 shrink-0 text-sky-400" />
                        <span className="truncate text-xs font-semibold text-zinc-100">
                          {tr(`Catatan ${normalizedTicker}`, `${normalizedTicker} Notes`)}
                        </span>
                        {activeTickerNote?.updatedAt && (
                          <span className="font-mono text-[10px] tabular-nums text-zinc-500">
                            ·{' '}
                            {new Date(activeTickerNote.updatedAt).toLocaleTimeString('id-ID', {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => setTickerNotesOpen(false)}
                        title={tr('Tutup panel catatan (Alt+C)', 'Close notes panel (Alt+C)')}
                        className="rounded p-0.5 text-zinc-400 transition-colors hover:bg-zinc-800 hover:text-zinc-100"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    <textarea
                      value={activeTickerNote?.text ?? ''}
                      onChange={(e) => handleUpdateTickerNote(e.target.value)}
                      rows={5}
                      placeholder={tr(
                        `Tulis rencana trading, area S/R, katalis, atau catatan penting ${normalizedTicker}...`,
                        `Write trading plan, S/R levels, catalysts, or key notes for ${normalizedTicker}...`
                      )}
                      className="w-full resize-y bg-transparent px-2.5 py-2 text-xs leading-relaxed text-zinc-100 placeholder-zinc-500 focus:outline-none"
                    />

                    <div className="flex flex-wrap items-center justify-between gap-1 border-t border-zinc-800/90 px-2 py-1.5">
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            const priceText =
                              latestReadout?.candle.close !== undefined
                                ? `@ Rp ${formatPriceNumber(latestReadout.candle.close)} (${
                                    TIMEFRAMES.find((t) => t.id === timeframe)?.shortcutCode ?? '1D'
                                  })`
                                : '';
                            if (!priceText) return;
                            const prev = activeTickerNote?.text ?? '';
                            const sep = prev.trim().length > 0 && !prev.endsWith('\n') ? '\n' : '';
                            handleUpdateTickerNote(`${prev}${sep}${priceText} `);
                          }}
                          title={tr('Sisipkan harga & timeframe saat ini', 'Insert current price & timeframe')}
                          className="rounded border border-zinc-700/80 bg-zinc-900 px-1.5 py-0.5 font-mono text-[10px] font-medium text-zinc-300 transition-colors hover:border-sky-500/60 hover:text-sky-300"
                        >
                          + {tr('Harga', 'Price')}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const prev = activeTickerNote?.text ?? '';
                            const sep = prev.trim().length > 0 && !prev.endsWith('\n') ? '\n' : '';
                            handleUpdateTickerNote(`${prev}${sep}S: \nR: \nPlan: `);
                          }}
                          title={tr('Sisipkan template Support / Resist / Plan', 'Insert Support / Resist / Plan template')}
                          className="rounded border border-zinc-700/80 bg-zinc-900 px-1.5 py-0.5 font-mono text-[10px] font-medium text-zinc-300 transition-colors hover:border-sky-500/60 hover:text-sky-300"
                        >
                          + S/R
                        </button>
                        {activeTickerNote?.text?.trim() && candles.length > 0 && (
                          <button
                            type="button"
                            onClick={handlePlaceNoteOnChart}
                            title={tr(
                              'Tempel baris pertama catatan ke kanvas chart sebagai label teks',
                              'Pin first line of note onto chart canvas as text label'
                            )}
                            className="rounded border border-sky-500/40 bg-sky-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-sky-300 transition-colors hover:bg-sky-500/25"
                          >
                            {tr('Ke Chart', 'Pin Chart')}
                          </button>
                        )}
                      </div>
                      {activeTickerNote?.text?.trim() ? (
                        <button
                          type="button"
                          onClick={() => handleUpdateTickerNote('')}
                          title={tr(`Hapus catatan ${normalizedTicker}`, `Clear ${normalizedTicker} note`)}
                          className="rounded px-1.5 py-0.5 text-[10px] font-medium text-zinc-400 transition-colors hover:bg-rose-500/15 hover:text-rose-400"
                        >
                          {tr('Hapus', 'Clear')}
                        </button>
                      ) : (
                        <span className="text-[10px] text-zinc-500">
                          {tr('Auto-simpan', 'Auto-save')}
                        </span>
                      )}
                    </div>
                  </div>
                )}

                {/* Inline Text Annotation Popover */}
                {pendingTextAnchor && (
                  <form
                    onSubmit={handleConfirmPendingText}
                    onPointerDown={(e) => e.stopPropagation()}
                    style={{
                      left: `${pendingTextAnchor.x}px`,
                      top: `${pendingTextAnchor.y}px`,
                    }}
                    className="absolute z-30 flex w-56 flex-col gap-1.5 rounded-lg border border-zinc-700 bg-zinc-950/95 p-2 shadow-2xl backdrop-blur-sm"
                  >
                    <input
                      type="text"
                      autoFocus
                      value={pendingTextValue}
                      onChange={(e) => setPendingTextValue(e.target.value)}
                      placeholder={tr('Tulis catatan harga / pola...', 'Write price / pattern note...')}
                      className="w-full rounded-md border border-zinc-700 bg-zinc-900 px-2 py-1 text-xs text-white placeholder-zinc-500 focus:border-sky-400 focus:outline-none"
                    />
                    <div className="flex items-center justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setPendingTextAnchor(null);
                          setPendingTextValue('');
                        }}
                        className="rounded px-2 py-0.5 text-[11px] font-medium text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200"
                      >
                        {tr('Batal', 'Cancel')}
                      </button>
                      <button
                        type="submit"
                        className="rounded bg-sky-600 px-2.5 py-0.5 text-[11px] font-semibold text-white hover:bg-sky-500"
                      >
                        {tr('Simpan', 'Save')}
                      </button>
                    </div>
                  </form>
                )}

                {isLoading && (
                  <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 bg-black/80 backdrop-blur-[1px]">
                    <Loader2 className="h-6 w-6 animate-spin text-sky-400" />
                    <p className="text-xs font-medium text-slate-300">
                      {tr(
                        `Memuat data candlestick ${normalizedTicker}...`,
                        `Loading ${normalizedTicker} candlestick data...`
                      )}
                    </p>
                  </div>
                )}

                {!isLoading && errorMsg && (
                  <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 bg-black/95 px-6 text-center">
                    <AlertCircle className="h-8 w-8 text-rose-500" />
                    <div>
                      <p className="text-sm font-semibold text-white">
                        {tr('Data chart belum dapat dimuat', 'Unable to load chart data')}
                      </p>
                      <p className="mt-1 text-xs text-slate-400">{errorMsg}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void fetchChartData(normalizedTicker, timeframe, true)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#5B21B6] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#4C1D95]"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      <span>{tr('Coba Lagi', 'Retry')}</span>
                    </button>
                  </div>
                )}
              </div>

              {/* Synchronized RSI Oscillator Sub-Pane */}
              {indicatorConfig.showRsi && (
                <div
                  className={`relative shrink-0 w-full border-t border-zinc-800/90 bg-black ${
                    isChartFullscreen ? 'h-[144px]' : 'h-[132px]'
                  }`}
                >
                  <div className="pointer-events-none absolute top-1.5 left-2.5 z-10 flex items-center gap-2 text-[11px] tabular-nums">
                    <span className="inline-flex items-center gap-1 font-semibold text-zinc-300">
                      <span
                        className="inline-block h-2 w-2 rounded-full"
                        style={{ backgroundColor: RSI_STYLE_META.color }}
                      />
                      <span>RSI ({indicatorConfig.rsiPeriod})</span>
                    </span>
                    <span
                      className={`font-bold ${
                        activeReadout?.rsi !== undefined
                          ? activeReadout.rsi >= 70
                            ? 'text-rose-400'
                            : activeReadout.rsi <= 30
                              ? 'text-emerald-400'
                              : 'text-violet-300'
                          : 'text-zinc-500'
                      }`}
                    >
                      {activeReadout?.rsi !== undefined ? activeReadout.rsi.toFixed(2) : '—'}
                    </span>
                    {activeReadout?.rsi !== undefined && activeReadout.rsi >= 70 && (
                      <span className="rounded bg-rose-500/20 px-1 py-0.2 text-[10px] font-semibold text-rose-300">
                        OB
                      </span>
                    )}
                    {activeReadout?.rsi !== undefined && activeReadout.rsi <= 30 && (
                      <span className="rounded bg-emerald-500/20 px-1 py-0.2 text-[10px] font-semibold text-emerald-300">
                        OS
                      </span>
                    )}
                    {indicatorConfig.showRsiDivergence &&
                      (() => {
                        const latestDiv =
                          computedIndicators.rsiDivergences.length > 0
                            ? computedIndicators.rsiDivergences[
                                computedIndicators.rsiDivergences.length - 1
                              ]
                            : null;
                        if (!latestDiv || latestDiv.confirmedBarsAgo > 15) return null;
                        const isBull = latestDiv.type === 'bullish';
                        return (
                          <span
                            className={`rounded px-1.5 py-0.2 text-[10px] font-bold ${
                              isBull
                                ? 'bg-emerald-500/22 text-emerald-300'
                                : 'bg-rose-500/22 text-rose-300'
                            }`}
                          >
                            {isBull ? 'Bull Div' : 'Bear Div'}
                            {latestDiv.confirmedBarsAgo === 0
                              ? ` · ${tr('Baru', 'New')}`
                              : ` · ${latestDiv.confirmedBarsAgo}b`}
                          </span>
                        );
                      })()}
                  </div>
                  <div ref={rsiContainerRef} className="h-full w-full" />
                </div>
              )}
            </div>
          </div>

          {/* Quick Indicator Toggle Strip */}
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-slate-100 bg-slate-50/70 px-4 py-2.5 dark:border-slate-800 dark:bg-slate-900/90">
            <div className="flex flex-wrap items-center gap-1.5">
              {/* SMA Master + Individual Period Switches (3, 5, 10, 20, 60, 100, 200) matching VWAP style */}
              {(() => {
                const enabledSmaCount = SMA_PERIODS.filter((p) => indicatorConfig.sma[p]).length;
                const anySmaEnabled = enabledSmaCount > 0;
                return (
                  <div className="inline-flex flex-wrap items-center rounded-md border border-slate-200/90 bg-white/80 p-0.5 dark:border-slate-700/80 dark:bg-slate-800/60">
                    <button
                      type="button"
                      onClick={() => setAllSma(!anySmaEnabled)}
                      title={
                        anySmaEnabled
                          ? tr(
                              'Matikan semua SMA (3, 5, 10, 20, 60, 100, 200)',
                              'Turn off all SMAs (3, 5, 10, 20, 60, 100, 200)'
                            )
                          : tr(
                              'Aktifkan semua SMA (3, 5, 10, 20, 60, 100, 200)',
                              'Turn on all SMAs (3, 5, 10, 20, 60, 100, 200)'
                            )
                      }
                      className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-semibold transition-colors ${
                        anySmaEnabled
                          ? 'bg-[#5B21B6] text-white dark:bg-violet-500/25 dark:text-violet-200'
                          : 'text-slate-400 hover:text-slate-700 dark:text-slate-500 dark:hover:text-slate-300'
                      }`}
                    >
                      <span>SMA</span>
                    </button>
                    {SMA_PERIODS.map((period) => {
                      const enabled = indicatorConfig.sma[period];
                      const meta = SMA_STYLE_META[period];
                      return (
                        <button
                          key={period}
                          type="button"
                          onClick={() => toggleSma(period)}
                          aria-pressed={enabled}
                          title={`${meta.label} (${enabled ? 'ON' : 'OFF'})`}
                          className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold tabular-nums transition-colors ${
                            enabled
                              ? 'bg-slate-800/15 text-slate-900 dark:bg-white/15 dark:text-white'
                              : 'text-slate-400 hover:text-slate-600 dark:text-slate-500 dark:hover:text-slate-300'
                          }`}
                        >
                          <span
                            className="inline-block h-1.5 w-1.5 rounded-full"
                            style={{
                              backgroundColor: meta.color,
                              opacity: enabled ? 1 : 0.3,
                            }}
                          />
                          <span>{period}</span>
                        </button>
                      );
                    })}
                  </div>
                );
              })()}

              <span className="mx-0.5 h-4 w-px bg-slate-200 dark:bg-slate-700" />

              {/* Q-VWAP (White) + SD ±1 / ±2 quick group */}
              <div className="inline-flex items-center rounded-md border border-slate-200/90 bg-white/80 p-0.5 dark:border-slate-700/80 dark:bg-slate-800/60">
                <button
                  type="button"
                  onClick={() =>
                    setIndicatorConfig((prev) => ({ ...prev, quarterlyVwap: !prev.quarterlyVwap }))
                  }
                  title="Quarterly Anchored VWAP — Putih (reset tiap awal kuartal)"
                  className={`inline-flex items-center gap-1.5 rounded px-2 py-0.5 text-[11px] font-semibold transition-colors ${
                    indicatorConfig.quarterlyVwap
                      ? 'bg-slate-900 text-white dark:bg-slate-700 dark:text-white'
                      : 'text-slate-400 hover:text-slate-700 dark:text-slate-500 dark:hover:text-slate-300'
                  }`}
                >
                  <span
                    className="inline-block h-2 w-2 rounded-full border border-slate-400/80"
                    style={{
                      backgroundColor: VWAP_STYLE_META.quarterly.color,
                      opacity: indicatorConfig.quarterlyVwap ? 1 : 0.4,
                    }}
                  />
                  <span>Q-VWAP</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setIndicatorConfig((prev) => ({
                      ...prev,
                      quarterlyVwap: true,
                      quarterlyVwapSd1: prev.quarterlyVwap ? !prev.quarterlyVwapSd1 : true,
                    }))
                  }
                  title="Q-VWAP Standard Deviation +1 / -1"
                  className={`rounded px-1.5 py-0.5 text-[10px] font-semibold transition-colors ${
                    indicatorConfig.quarterlyVwap && indicatorConfig.quarterlyVwapSd1
                      ? 'bg-slate-800/15 text-slate-900 dark:bg-white/15 dark:text-white'
                      : 'text-slate-400 hover:text-slate-600 dark:text-slate-500 dark:hover:text-slate-300'
                  }`}
                >
                  ±1
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setIndicatorConfig((prev) => ({
                      ...prev,
                      quarterlyVwap: true,
                      quarterlyVwapSd2: prev.quarterlyVwap ? !prev.quarterlyVwapSd2 : true,
                    }))
                  }
                  title="Q-VWAP Standard Deviation +2 / -2"
                  className={`rounded px-1.5 py-0.5 text-[10px] font-semibold transition-colors ${
                    indicatorConfig.quarterlyVwap && indicatorConfig.quarterlyVwapSd2
                      ? 'bg-slate-800/15 text-slate-900 dark:bg-white/15 dark:text-white'
                      : 'text-slate-400 hover:text-slate-600 dark:text-slate-500 dark:hover:text-slate-300'
                  }`}
                >
                  ±2
                </button>
              </div>

              {/* Y-VWAP (Purple) + SD ±1 / ±2 quick group */}
              <div className="inline-flex items-center rounded-md border border-slate-200/90 bg-white/80 p-0.5 dark:border-slate-700/80 dark:bg-slate-800/60">
                <button
                  type="button"
                  onClick={() =>
                    setIndicatorConfig((prev) => ({ ...prev, yearlyVwap: !prev.yearlyVwap }))
                  }
                  title="Yearly Anchored VWAP — Ungu (reset tiap awal tahun)"
                  className={`inline-flex items-center gap-1.5 rounded px-2 py-0.5 text-[11px] font-semibold transition-colors ${
                    indicatorConfig.yearlyVwap
                      ? 'bg-purple-100 text-purple-900 dark:bg-purple-950/70 dark:text-purple-200'
                      : 'text-slate-400 hover:text-slate-700 dark:text-slate-500 dark:hover:text-slate-300'
                  }`}
                >
                  <span
                    className="inline-block h-2 w-2 rounded-full"
                    style={{
                      backgroundColor: VWAP_STYLE_META.yearly.color,
                      opacity: indicatorConfig.yearlyVwap ? 1 : 0.35,
                    }}
                  />
                  <span>Y-VWAP</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setIndicatorConfig((prev) => ({
                      ...prev,
                      yearlyVwap: true,
                      yearlyVwapSd1: prev.yearlyVwap ? !prev.yearlyVwapSd1 : true,
                    }))
                  }
                  title="Y-VWAP Standard Deviation +1 / -1"
                  className={`rounded px-1.5 py-0.5 text-[10px] font-semibold transition-colors ${
                    indicatorConfig.yearlyVwap && indicatorConfig.yearlyVwapSd1
                      ? 'bg-purple-500/20 text-purple-800 dark:text-purple-300'
                      : 'text-slate-400 hover:text-slate-600 dark:text-slate-500 dark:hover:text-slate-300'
                  }`}
                >
                  ±1
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setIndicatorConfig((prev) => ({
                      ...prev,
                      yearlyVwap: true,
                      yearlyVwapSd2: prev.yearlyVwap ? !prev.yearlyVwapSd2 : true,
                    }))
                  }
                  title="Y-VWAP Standard Deviation +2 / -2"
                  className={`rounded px-1.5 py-0.5 text-[10px] font-semibold transition-colors ${
                    indicatorConfig.yearlyVwap && indicatorConfig.yearlyVwapSd2
                      ? 'bg-purple-500/20 text-purple-800 dark:text-purple-300'
                      : 'text-slate-400 hover:text-slate-600 dark:text-slate-500 dark:hover:text-slate-300'
                  }`}
                >
                  ±2
                </button>
              </div>

              {/* RSI + Divergence Quick Toggle Chip */}
              <div className="inline-flex items-center rounded-md border border-slate-200/90 bg-white/80 p-0.5 dark:border-slate-700/80 dark:bg-slate-800/60">
                <button
                  type="button"
                  onClick={() =>
                    setIndicatorConfig((prev) => ({ ...prev, showRsi: !prev.showRsi }))
                  }
                  title={`Relative Strength Index (RSI ${indicatorConfig.rsiPeriod})`}
                  className={`inline-flex items-center gap-1.5 rounded px-2 py-0.5 text-[11px] font-semibold transition-colors ${
                    indicatorConfig.showRsi
                      ? 'bg-violet-500/15 text-violet-800 dark:bg-violet-500/25 dark:text-violet-200'
                      : 'text-slate-400 hover:text-slate-700 dark:text-slate-500 dark:hover:text-slate-300'
                  }`}
                >
                  <span
                    className="inline-block h-2 w-2 rounded-full"
                    style={{
                      backgroundColor: RSI_STYLE_META.color,
                      opacity: indicatorConfig.showRsi ? 1 : 0.35,
                    }}
                  />
                  <span>RSI {indicatorConfig.rsiPeriod}</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setIndicatorConfig((prev) => {
                      const nextDiv = !prev.showRsiDivergence;
                      return {
                        ...prev,
                        showRsi: nextDiv ? true : prev.showRsi,
                        showRsiDivergence: nextDiv,
                      };
                    })
                  }
                  title={tr(
                    'Garis Bullish & Bearish Divergence RSI (standar TradingView 5L/5R)',
                    'RSI Bullish & Bearish Divergence lines (TradingView 5L/5R standard)'
                  )}
                  className={`rounded px-1.5 py-0.5 text-[10px] font-semibold transition-colors ${
                    indicatorConfig.showRsi && indicatorConfig.showRsiDivergence
                      ? 'bg-emerald-500/15 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300'
                      : 'text-slate-400 hover:text-slate-600 dark:text-slate-500 dark:hover:text-slate-300'
                  }`}
                >
                  Div
                </button>
              </div>
            </div>

            {/* Price Scale Mode Switch: Arithmetic vs Logarithmic */}
            <div className="flex items-center gap-1.5">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                {tr('Skala', 'Scale')}
              </span>
              <div
                role="group"
                aria-label={tr('Skala Harga Chart', 'Chart Price Scale')}
                className="inline-flex items-center rounded-md border border-slate-200 bg-white p-0.5 dark:border-slate-700 dark:bg-slate-800"
              >
                <button
                  type="button"
                  onClick={() => setPriceScaleMode('normal')}
                  aria-pressed={priceScaleMode === 'normal'}
                  title={tr(
                    'Skala Aritmatik / Linear (jarak harga rupiah sama rata)',
                    'Arithmetic / Linear scale (equal rupiah price spacing)'
                  )}
                  className={`rounded px-2 py-0.5 text-[11px] font-semibold transition-colors ${
                    priceScaleMode === 'normal'
                      ? 'bg-[#5B21B6] text-white shadow-xs dark:bg-violet-500 dark:text-white'
                      : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                  }`}
                >
                  {tr('Aritmatik', 'Linear')}
                </button>
                <button
                  type="button"
                  onClick={() => setPriceScaleMode('logarithmic')}
                  aria-pressed={priceScaleMode === 'logarithmic'}
                  title={tr(
                    'Skala Logaritmik (jarak persentase perubahan harga sama rata)',
                    'Logarithmic scale (equal percentage change spacing)'
                  )}
                  className={`rounded px-2 py-0.5 text-[11px] font-semibold transition-colors ${
                    priceScaleMode === 'logarithmic'
                      ? 'bg-[#5B21B6] text-white shadow-xs dark:bg-violet-500 dark:text-white'
                      : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                  }`}
                >
                  {tr('Logaritmik', 'Log')}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Mobile/Tablet backdrop when Watchlist & Stockverse sidebar is opened in fullscreen */}
      {isChartFullscreen && fullscreenSidebarOpen && (
        <div
          aria-hidden="true"
          onClick={() => setFullscreenSidebarOpen(false)}
          className="fixed inset-0 z-[52] bg-slate-950/45 backdrop-blur-[1px] lg:hidden"
        />
      )}

      {/* Right Sidebar Panel: Collapsible rail matching Left Sidebar (Search + Watchlist Harian + Stockverse) */}
      <aside
        className={
          isChartFullscreen && fullscreenSidebarOpen
            ? 'fixed inset-y-0 right-0 z-[55] flex w-[300px] max-w-[88vw] shrink-0 flex-col bg-white shadow-2xl lg:shadow-none dark:bg-slate-900'
            : `w-full shrink-0 transition-[width] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] xl:sticky xl:top-20 ${
                rightSidebarCollapsed ? 'xl:w-[58px]' : 'xl:w-[300px]'
              }`
        }
      >
        {rightSidebarCollapsed && !(isChartFullscreen && fullscreenSidebarOpen) ? (
          <div className="td-card-interactive flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white p-2 xl:flex-col xl:items-center xl:py-3 dark:border-slate-800 dark:bg-slate-900">
            <button
              type="button"
              onClick={() => setRightSidebarCollapsed(false)}
              title={tr('Perluas sidebar kanan', 'Expand right sidebar')}
              aria-label={tr('Perluas sidebar kanan', 'Expand right sidebar')}
              aria-expanded={false}
              className="group relative flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-[#5B21B6] dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-violet-300"
            >
              <PanelRightOpen className="h-4 w-4" />
              <span className="pointer-events-none invisible absolute right-full z-50 mr-3 hidden whitespace-nowrap rounded-md bg-slate-900 px-2.5 py-1 text-xs font-medium text-white opacity-0 shadow-md transition-all duration-150 group-hover:visible group-hover:opacity-100 xl:block dark:bg-slate-700">
                {tr('Perluas Panel', 'Expand Panel')}
              </span>
            </button>

            <div className="hidden h-px w-6 bg-slate-200 xl:block dark:bg-slate-800" />

            <div className="flex items-center gap-1.5 xl:flex-col">
              <button
                type="button"
                onClick={() => {
                  setRightSidebarCollapsed(false);
                  window.setTimeout(() => sidebarSearchInputRef.current?.focus(), 180);
                }}
                title={tr("Cari Emiten JCI'S", "Search JCI'S Stocks")}
                aria-label={tr("Cari Emiten JCI'S", "Search JCI'S Stocks")}
                className="group relative flex h-9 w-9 items-center justify-center rounded-lg text-slate-600 transition-colors hover:bg-slate-100 hover:text-[#5B21B6] dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-violet-300"
              >
                <Search className="h-4 w-4" />
                <span className="pointer-events-none invisible absolute right-full z-50 mr-3 hidden whitespace-nowrap rounded-md bg-slate-900 px-2.5 py-1 text-xs font-medium text-white opacity-0 shadow-md transition-all duration-150 group-hover:visible group-hover:opacity-100 xl:block dark:bg-slate-700">
                  {tr("Cari Emiten JCI'S", "Search JCI'S Stocks")}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setWatchlistOpen(true);
                  setRightSidebarCollapsed(false);
                }}
                title={tr('Watchlist Harian', 'Daily Watchlist')}
                aria-label={tr('Watchlist Harian', 'Daily Watchlist')}
                className="group relative flex h-9 w-9 items-center justify-center rounded-lg text-[#5B21B6] transition-colors hover:bg-[#5B21B6]/10 dark:text-violet-400 dark:hover:bg-violet-400/15"
              >
                <Bookmark className="h-4 w-4" />
                <span className="pointer-events-none invisible absolute right-full z-50 mr-3 hidden whitespace-nowrap rounded-md bg-slate-900 px-2.5 py-1 text-xs font-medium text-white opacity-0 shadow-md transition-all duration-150 group-hover:visible group-hover:opacity-100 xl:block dark:bg-slate-700">
                  {tr('Watchlist Harian', 'Daily Watchlist')} ({activeDailyWatchlist?.items.length ?? 0})
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setStockverseOpen(true);
                  setRightSidebarCollapsed(false);
                }}
                title="Stockverse"
                aria-label="Stockverse"
                className="group relative flex h-9 w-9 items-center justify-center rounded-lg text-purple-600 transition-colors hover:bg-purple-500/10 dark:text-purple-400 dark:hover:bg-purple-400/15"
              >
                <Layers className="h-4 w-4" />
                <span className="pointer-events-none invisible absolute right-full z-50 mr-3 hidden whitespace-nowrap rounded-md bg-slate-900 px-2.5 py-1 text-xs font-medium text-white opacity-0 shadow-md transition-all duration-150 group-hover:visible group-hover:opacity-100 xl:block dark:bg-slate-700">
                  Stockverse ({stockverseItems.length})
                </span>
              </button>
            </div>
          </div>
        ) : (
        <div
          className={
            isChartFullscreen && fullscreenSidebarOpen
              ? 'flex h-full min-h-0 flex-col overflow-hidden border-l border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900'
              : 'td-card-interactive flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white xl:max-h-[calc(100vh-6.5rem)] dark:border-slate-800 dark:bg-slate-900'
          }
        >
          {/* Search Emiten Box */}
          <div className="border-b border-slate-200 p-3 dark:border-slate-800">
            <div className="mb-2 flex items-center justify-between gap-2">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                {tr("Cari Emiten JCI'S", "Search JCI'S Stocks")}
              </p>
              <div className="flex items-center gap-1.5">
                <span
                  title={tr(
                    'Klik emiten lalu tekan tombol panah ↑ / ↓ di keyboard untuk pindah cepat',
                    'Click any stock then press ↑ / ↓ arrow keys to switch quickly'
                  )}
                  className="font-mono text-[10px] text-slate-400 dark:text-slate-500"
                >
                  ↑↓ {tr('Navigasi', 'Nav')}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    isChartFullscreen
                      ? setFullscreenSidebarOpen(false)
                      : setRightSidebarCollapsed(true)
                  }
                  title={tr('Ciutkan sidebar kanan', 'Collapse right sidebar')}
                  aria-label={tr('Ciutkan sidebar kanan', 'Collapse right sidebar')}
                  aria-expanded={true}
                  className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
                >
                  <PanelRightClose className="h-4 w-4" />
                </button>
              </div>
            </div>
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                ref={sidebarSearchInputRef}
                type="text"
                value={sidebarSearch}
                onChange={(e) => setSidebarSearch(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowDown' && searchResults.length > 0) {
                    e.preventDefault();
                    setActiveSidebarSection('search');
                    activeSidebarRowIdxRef.current = 0;
                    onSelectTicker(searchResults[0].ticker);
                    sidebarRowRefs.current.get('search:0')?.focus({ preventScroll: true });
                  }
                }}
                placeholder={tr('Ketik kode / nama saham...', 'Type ticker or company...')}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pl-8 pr-8 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#5B21B6] focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:focus:border-violet-400 dark:focus:bg-slate-900"
              />
              {sidebarSearch && (
                <button
                  type="button"
                  onClick={() => setSidebarSearch('')}
                  aria-label="Hapus pencarian"
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:bg-slate-200 hover:text-slate-700 dark:hover:bg-slate-700 dark:hover:text-slate-200"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Sidebar Body: Either Search Results OR Watchlist Harian + Stockverse Dropdown Lists */}
          <div className="min-h-0 flex-1 divide-y divide-slate-100 overflow-y-auto dark:divide-slate-800">
            {sidebarSearch.trim().length > 0 ? (
              <div className="p-2">
                <div className="mb-1.5 flex items-center justify-between px-1.5">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    {tr('Hasil Pencarian', 'Search Results')}
                  </span>
                  <span className="text-[10px] font-medium text-slate-400 tabular-nums">
                    {searchResults.length}
                  </span>
                </div>
                {searchResults.length > 0 ? (
                  <div className="space-y-0.5">
                    {searchResults.map((em, idx) =>
                      renderSidebarTickerRow('search', idx, em.ticker, em.name)
                    )}
                  </div>
                ) : (
                  <p className="px-2 py-6 text-center text-xs text-slate-500 dark:text-slate-400">
                    {tr('Emiten tidak ditemukan.', 'No matching stock found.')}
                  </p>
                )}
              </div>
            ) : (
              <>
                {/* Dropdown 1: Watchlist Harian */}
                <div className="p-2.5">
                  <button
                    type="button"
                    onClick={() => setWatchlistOpen((prev) => !prev)}
                    className="flex w-full items-center justify-between rounded-lg px-1.5 py-1 text-left transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/70"
                  >
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-100">
                      <Bookmark className="h-3.5 w-3.5 text-[#5B21B6] dark:text-violet-400" />
                      <span>{tr('Watchlist Harian', 'Daily Watchlist')}</span>
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 tabular-nums dark:bg-slate-800 dark:text-slate-300">
                        {activeDailyWatchlist?.items.length ?? 0}
                      </span>
                    </span>
                    <ChevronDown
                      className={`h-3.5 w-3.5 text-slate-400 transition-transform ${
                        watchlistOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>

                  {watchlistOpen && (
                    <div className="mt-2 space-y-2">
                      {sortedWatchlists.length > 0 ? (
                        <>
                          <select
                            value={selectedWatchlistDate}
                            onChange={(e) => setSelectedWatchlistDate(e.target.value)}
                            aria-label="Pilih tanggal Watchlist Harian"
                            className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-[#5B21B6] focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:focus:border-violet-400 dark:focus:bg-slate-900"
                          >
                            {sortedWatchlists.map((wl) => (
                              <option
                                key={wl.date}
                                value={wl.date}
                                className="bg-white text-slate-900 dark:bg-slate-900 dark:text-slate-100"
                              >
                                {wl.date} ({wl.items.length} saham)
                              </option>
                            ))}
                          </select>

                          {/* Watchlist Sorting Control */}
                          <div className="relative flex items-center">
                            <ArrowUpDown className="pointer-events-none absolute left-2.5 h-3 w-3 text-slate-400 dark:text-slate-500" />
                            <select
                              value={watchlistSort}
                              onChange={(e) => setWatchlistSort(e.target.value as SidebarSortMode)}
                              aria-label={tr('Urutkan Watchlist Harian', 'Sort Daily Watchlist')}
                              className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-7 pr-2.5 text-[11px] font-medium text-slate-700 focus:border-[#5B21B6] focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:focus:border-violet-400 dark:focus:bg-slate-900"
                            >
                              <option
                                value="default"
                                className="bg-white text-slate-900 dark:bg-slate-900 dark:text-slate-100"
                              >
                                {tr('Urutkan: Default', 'Sort: Default')}
                              </option>
                              <option
                                value="alpha_asc"
                                className="bg-white text-slate-900 dark:bg-slate-900 dark:text-slate-100"
                              >
                                {tr('Abjad (A → Z)', 'Alphabetical (A → Z)')}
                              </option>
                              <option
                                value="alpha_desc"
                                className="bg-white text-slate-900 dark:bg-slate-900 dark:text-slate-100"
                              >
                                {tr('Abjad (Z → A)', 'Alphabetical (Z → A)')}
                              </option>
                              <option
                                value="category"
                                className="bg-white text-slate-900 dark:bg-slate-900 dark:text-slate-100"
                              >
                                {tr('Kategori (S · A · B · C · D · E · F)', 'Category (S · A · B · C · D · E · F)')}
                              </option>
                              <option
                                value="change_desc"
                                className="bg-white text-slate-900 dark:bg-slate-900 dark:text-slate-100"
                              >
                                {tr('Perubahan: Tertinggi Naik (% ↑)', 'Change: Top Gainers (% ↑)')}
                              </option>
                              <option
                                value="change_asc"
                                className="bg-white text-slate-900 dark:bg-slate-900 dark:text-slate-100"
                              >
                                {tr('Perubahan: Tertinggi Turun (% ↓)', 'Change: Top Losers (% ↓)')}
                              </option>
                            </select>
                          </div>

                          {sortedWatchlistItems.length > 0 ? (
                            <div
                              className={
                                isChartFullscreen && fullscreenSidebarOpen
                                  ? 'space-y-0.5 pr-0.5'
                                  : 'max-h-56 space-y-0.5 overflow-y-auto pr-0.5'
                              }
                            >
                              {sortedWatchlistItems.map((item, idx) => {
                                const badgeMeta = getPriorityMeta(item.category);
                                const em = emitenMap.get(item.ticker);
                                const wlDate = activeDailyWatchlist?.date ?? selectedWatchlistDate;
                                return renderSidebarTickerRow(
                                  'watchlist',
                                  idx,
                                  item.ticker,
                                  item.note || em?.name || `${item.ticker} Tbk`,
                                  {
                                    label: badgeMeta.label,
                                    cls: badgeMeta.badgeCls,
                                  },
                                  (onSyncTickerPriority || onUpdateWatchlistItem) && wlDate
                                    ? {
                                        rowKey: `wl:${wlDate}:${item.id}`,
                                        current: item.category,
                                        onChange: (nextCat) => {
                                          if (onSyncTickerPriority) {
                                            onSyncTickerPriority(item.ticker, nextCat, wlDate);
                                          } else {
                                            onUpdateWatchlistItem?.(wlDate, item.id, {
                                              category: nextCat,
                                            });
                                          }
                                        },
                                      }
                                    : undefined
                                );
                              })}
                            </div>
                          ) : (
                            <p className="px-2 py-3 text-center text-[11px] text-slate-400 dark:text-slate-500">
                              {tr('Belum ada saham di tanggal ini.', 'No stocks on this date.')}
                            </p>
                          )}
                        </>
                      ) : (
                        <p className="px-2 py-3 text-center text-[11px] text-slate-400 dark:text-slate-500">
                          {tr(
                            'Belum ada Watchlist Harian. Tambahkan di menu Journaling.',
                            'No Daily Watchlist yet. Add one in Journaling.'
                          )}
                        </p>
                      )}
                    </div>
                  )}
                </div>

                {/* Dropdown 2: Stockverse (Stock Universe) */}
                <div className="p-2.5">
                  <button
                    type="button"
                    onClick={() => setStockverseOpen((prev) => !prev)}
                    className="flex w-full items-center justify-between rounded-lg px-1.5 py-1 text-left transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/70"
                  >
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-100">
                      <Layers className="h-3.5 w-3.5 text-purple-600 dark:text-purple-400" />
                      <span>Stockverse</span>
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 tabular-nums dark:bg-slate-800 dark:text-slate-300">
                        {stockverseItems.length}
                      </span>
                    </span>
                    <ChevronDown
                      className={`h-3.5 w-3.5 text-slate-400 transition-transform ${
                        stockverseOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>

                  {stockverseOpen && (
                    <div className="mt-2 space-y-2">
                      {stockUniverse.length > 0 ? (
                        <>
                          <select
                            value={selectedUniverseId}
                            onChange={(e) => setSelectedUniverseId(e.target.value)}
                            aria-label="Pilih kategori Stockverse"
                            className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-[#5B21B6] focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:focus:border-violet-400 dark:focus:bg-slate-900"
                          >
                            <option
                              value="ALL"
                              className="bg-white text-slate-900 dark:bg-slate-900 dark:text-slate-100"
                            >
                              {tr('Semua Kategori Stockverse', 'All Stockverse Categories')}
                            </option>
                            {stockUniverse.map((cat) => (
                              <option
                                key={cat.id}
                                value={cat.id}
                                className="bg-white text-slate-900 dark:bg-slate-900 dark:text-slate-100"
                              >
                                {cat.name} ({cat.items.length})
                              </option>
                            ))}
                          </select>

                          {/* Stockverse Sorting Control */}
                          <div className="relative flex items-center">
                            <ArrowUpDown className="pointer-events-none absolute left-2.5 h-3 w-3 text-slate-400 dark:text-slate-500" />
                            <select
                              value={stockverseSort}
                              onChange={(e) => setStockverseSort(e.target.value as SidebarSortMode)}
                              aria-label={tr('Urutkan Stockverse', 'Sort Stockverse')}
                              className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-7 pr-2.5 text-[11px] font-medium text-slate-700 focus:border-[#5B21B6] focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:focus:border-violet-400 dark:focus:bg-slate-900"
                            >
                              <option
                                value="default"
                                className="bg-white text-slate-900 dark:bg-slate-900 dark:text-slate-100"
                              >
                                {tr('Urutkan: Default', 'Sort: Default')}
                              </option>
                              <option
                                value="alpha_asc"
                                className="bg-white text-slate-900 dark:bg-slate-900 dark:text-slate-100"
                              >
                                {tr('Abjad (A → Z)', 'Alphabetical (A → Z)')}
                              </option>
                              <option
                                value="alpha_desc"
                                className="bg-white text-slate-900 dark:bg-slate-900 dark:text-slate-100"
                              >
                                {tr('Abjad (Z → A)', 'Alphabetical (Z → A)')}
                              </option>
                              <option
                                value="category"
                                className="bg-white text-slate-900 dark:bg-slate-900 dark:text-slate-100"
                              >
                                {tr('Kategori (S · A · B · C · D · E · F)', 'Category (S · A · B · C · D · E · F)')}
                              </option>
                              <option
                                value="change_desc"
                                className="bg-white text-slate-900 dark:bg-slate-900 dark:text-slate-100"
                              >
                                {tr('Perubahan: Tertinggi Naik (% ↑)', 'Change: Top Gainers (% ↑)')}
                              </option>
                              <option
                                value="change_asc"
                                className="bg-white text-slate-900 dark:bg-slate-900 dark:text-slate-100"
                              >
                                {tr('Perubahan: Tertinggi Turun (% ↓)', 'Change: Top Losers (% ↓)')}
                              </option>
                            </select>
                          </div>

                          {stockverseItems.length > 0 ? (
                            <div
                              className={
                                isChartFullscreen && fullscreenSidebarOpen
                                  ? 'space-y-0.5 pr-0.5'
                                  : 'max-h-64 space-y-0.5 overflow-y-auto pr-0.5'
                              }
                            >
                              {stockverseItems.map((item, idx) => {
                                const em = emitenMap.get(item.ticker);
                                return renderSidebarTickerRow(
                                  'stockverse',
                                  idx,
                                  item.ticker,
                                  item.note || em?.name || `${item.ticker} Tbk`,
                                  {
                                    label: item.categoryName,
                                    cls: 'bg-purple-500/12 text-purple-700 dark:text-purple-300',
                                  },
                                  (onSyncTickerPriority || onUpdateUniverseItem) && item.entries.length > 0
                                    ? {
                                        rowKey: `sv:${selectedUniverseId}:${item.ticker}`,
                                        current: item.priority,
                                        onChange: (nextCat) => {
                                          if (onSyncTickerPriority) {
                                            onSyncTickerPriority(
                                              item.ticker,
                                              nextCat,
                                              selectedWatchlistDate || getTodayWibDateString()
                                            );
                                          } else {
                                            for (const entry of item.entries) {
                                              onUpdateUniverseItem?.(entry.categoryId, entry.itemId, {
                                                category: nextCat,
                                              });
                                            }
                                          }
                                        },
                                      }
                                    : undefined
                                );
                              })}
                            </div>
                          ) : (
                            <p className="px-2 py-3 text-center text-[11px] text-slate-400 dark:text-slate-500">
                              {tr('Belum ada saham di kategori ini.', 'No stocks in this category.')}
                            </p>
                          )}
                        </>
                      ) : (
                        <p className="px-2 py-3 text-center text-[11px] text-slate-400 dark:text-slate-500">
                          {tr(
                            'Belum ada kategori Stockverse. Buat di menu Journaling.',
                            'No Stockverse categories yet. Create one in Journaling.'
                          )}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
        )}
      </aside>

      {/* Indikator Configuration Modal Popout (closes on click outside backdrop or Escape) */}
      {indicatorModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-[2px]"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setIndicatorModalOpen(false);
          }}
        >
          <div className="w-full max-w-lg overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  {tr('Pengaturan Indikator Chart', 'Chart Indicator Settings')}
                </h2>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  {tr(
                    'Aktifkan SMA dan Anchored VWAP sesuai strategi analisis Anda.',
                    'Toggle SMA and Anchored VWAP overlays for your chart analysis.'
                  )}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIndicatorModalOpen(false)}
                aria-label="Tutup"
                className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="max-h-[70vh] space-y-5 overflow-y-auto px-5 py-4">
              {/* SMA Section */}
              <div>
                <div className="mb-2.5 flex items-center justify-between">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Simple Moving Average (SMA)
                  </h3>
                  <div className="flex items-center gap-2 text-[11px] font-semibold">
                    <button
                      type="button"
                      onClick={() => setAllSma(true)}
                      className="text-[#5B21B6] hover:underline dark:text-violet-400"
                    >
                      {tr('Aktifkan Semua', 'Enable All')}
                    </button>
                    <span className="text-slate-300 dark:text-slate-700">·</span>
                    <button
                      type="button"
                      onClick={() => setAllSma(false)}
                      className="text-slate-500 hover:underline dark:text-slate-400"
                    >
                      {tr('Matikan Semua', 'Disable All')}
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {SMA_PERIODS.map((period) => {
                    const active = indicatorConfig.sma[period];
                    const meta = SMA_STYLE_META[period];
                    return (
                      <button
                        key={period}
                        type="button"
                        onClick={() => toggleSma(period)}
                        className={`flex items-center justify-between rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ${
                          active
                            ? 'border-[#5B21B6]/50 bg-[#5B21B6]/5 text-slate-900 dark:border-violet-400/50 dark:bg-violet-400/10 dark:text-white'
                            : 'border-slate-200 bg-white text-slate-500 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400 dark:hover:bg-slate-800'
                        }`}
                      >
                        <span className="inline-flex items-center gap-2">
                          <span
                            className="inline-block h-2.5 w-2.5 rounded-full"
                            style={{ backgroundColor: meta.color }}
                          />
                          <span>{meta.label}</span>
                        </span>
                        {active && (
                          <Check className="h-3.5 w-3.5 text-[#5B21B6] dark:text-violet-400" />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Anchored VWAP Section */}
              <div>
                <h3 className="mb-2.5 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Anchored VWAP & Standard Deviation (HLC3)
                </h3>
                <div className="space-y-2.5">
                  {/* Quarterly VWAP (White) card + SD bands */}
                  <div
                    className={`rounded-xl border transition-colors ${
                      indicatorConfig.quarterlyVwap
                        ? 'border-slate-400 bg-slate-100/80 dark:border-slate-600 dark:bg-slate-800/70'
                        : 'border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() =>
                        setIndicatorConfig((prev) => ({
                          ...prev,
                          quarterlyVwap: !prev.quarterlyVwap,
                        }))
                      }
                      className="flex w-full items-center justify-between px-3.5 py-2.5 text-left"
                    >
                      <div className="flex items-center gap-3">
                        <span
                          className="inline-block h-3 w-3 shrink-0 rounded-full border border-slate-400/90"
                          style={{ backgroundColor: VWAP_STYLE_META.quarterly.color }}
                        />
                        <div>
                          <p className="text-xs font-bold text-slate-900 dark:text-white">
                            Quarterly VWAP (Q-VWAP · Putih)
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            {tr(
                              'Reset otomatis tiap awal kuartal (Jan, Apr, Jul, Okt)',
                              'Resets automatically at the start of each calendar quarter'
                            )}
                          </p>
                        </div>
                      </div>
                      <div
                        className={`flex h-5 w-5 items-center justify-center rounded-md border ${
                          indicatorConfig.quarterlyVwap
                            ? 'border-slate-900 bg-slate-900 text-white dark:border-white dark:bg-white dark:text-slate-900'
                            : 'border-slate-300 dark:border-slate-600'
                        }`}
                      >
                        {indicatorConfig.quarterlyVwap && <Check className="h-3.5 w-3.5" />}
                      </div>
                    </button>

                    <div className="flex flex-wrap items-center gap-2 border-t border-slate-200/80 px-3.5 py-2 dark:border-slate-700/70">
                      <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                        Standard Deviation:
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setIndicatorConfig((prev) => ({
                            ...prev,
                            quarterlyVwap: true,
                            quarterlyVwapSd1: prev.quarterlyVwap ? !prev.quarterlyVwapSd1 : true,
                          }))
                        }
                        className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                          indicatorConfig.quarterlyVwap && indicatorConfig.quarterlyVwapSd1
                            ? 'border-slate-500 bg-white text-slate-900 dark:border-slate-400 dark:bg-slate-900 dark:text-white'
                            : 'border-slate-200 bg-white/70 text-slate-500 hover:bg-white dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-400'
                        }`}
                      >
                        <span className="inline-block w-3 border-t border-dashed border-slate-700 dark:border-white" />
                        <span>SD +1 / -1</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setIndicatorConfig((prev) => ({
                            ...prev,
                            quarterlyVwap: true,
                            quarterlyVwapSd2: prev.quarterlyVwap ? !prev.quarterlyVwapSd2 : true,
                          }))
                        }
                        className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                          indicatorConfig.quarterlyVwap && indicatorConfig.quarterlyVwapSd2
                            ? 'border-slate-500 bg-white text-slate-900 dark:border-slate-400 dark:bg-slate-900 dark:text-white'
                            : 'border-slate-200 bg-white/70 text-slate-500 hover:bg-white dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-400'
                        }`}
                      >
                        <span className="inline-block w-3 border-t border-dotted border-slate-700 dark:border-white" />
                        <span>SD +2 / -2</span>
                      </button>
                    </div>
                  </div>

                  {/* Yearly VWAP (Purple) card + SD bands */}
                  <div
                    className={`rounded-xl border transition-colors ${
                      indicatorConfig.yearlyVwap
                        ? 'border-purple-300 bg-purple-50/70 dark:border-purple-700/60 dark:bg-purple-950/30'
                        : 'border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() =>
                        setIndicatorConfig((prev) => ({ ...prev, yearlyVwap: !prev.yearlyVwap }))
                      }
                      className="flex w-full items-center justify-between px-3.5 py-2.5 text-left"
                    >
                      <div className="flex items-center gap-3">
                        <span
                          className="inline-block h-3 w-3 shrink-0 rounded-full"
                          style={{ backgroundColor: VWAP_STYLE_META.yearly.color }}
                        />
                        <div>
                          <p className="text-xs font-bold text-slate-900 dark:text-white">
                            Yearly VWAP (Y-VWAP · Ungu)
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            {tr(
                              'Reset otomatis setiap awal tahun kalender (1 Januari)',
                              'Resets automatically at the start of each calendar year'
                            )}
                          </p>
                        </div>
                      </div>
                      <div
                        className={`flex h-5 w-5 items-center justify-center rounded-md border ${
                          indicatorConfig.yearlyVwap
                            ? 'border-purple-600 bg-purple-600 text-white'
                            : 'border-slate-300 dark:border-slate-600'
                        }`}
                      >
                        {indicatorConfig.yearlyVwap && <Check className="h-3.5 w-3.5" />}
                      </div>
                    </button>

                    <div className="flex flex-wrap items-center gap-2 border-t border-purple-200/60 px-3.5 py-2 dark:border-purple-800/40">
                      <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                        Standard Deviation:
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setIndicatorConfig((prev) => ({
                            ...prev,
                            yearlyVwap: true,
                            yearlyVwapSd1: prev.yearlyVwap ? !prev.yearlyVwapSd1 : true,
                          }))
                        }
                        className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                          indicatorConfig.yearlyVwap && indicatorConfig.yearlyVwapSd1
                            ? 'border-purple-400 bg-white text-purple-800 dark:border-purple-600 dark:bg-purple-950/60 dark:text-purple-300'
                            : 'border-slate-200 bg-white/70 text-slate-500 hover:bg-white dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-400'
                        }`}
                      >
                        <span className="inline-block w-3 border-t border-dashed border-purple-500" />
                        <span>SD +1 / -1</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setIndicatorConfig((prev) => ({
                            ...prev,
                            yearlyVwap: true,
                            yearlyVwapSd2: prev.yearlyVwap ? !prev.yearlyVwapSd2 : true,
                          }))
                        }
                        className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                          indicatorConfig.yearlyVwap && indicatorConfig.yearlyVwapSd2
                            ? 'border-purple-400 bg-white text-purple-800 dark:border-purple-600 dark:bg-purple-950/60 dark:text-purple-300'
                            : 'border-slate-200 bg-white/70 text-slate-500 hover:bg-white dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-400'
                        }`}
                      >
                        <span className="inline-block w-3 border-t border-dotted border-purple-500" />
                        <span>SD +2 / -2</span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {/* Momentum Oscillator: RSI */}
              <div>
                <h3 className="mb-2.5 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  {tr('Osilator Momentum (RSI)', 'Momentum Oscillator (RSI)')}
                </h3>
                <div
                  className={`rounded-xl border transition-colors ${
                    indicatorConfig.showRsi
                      ? 'border-violet-300 bg-violet-50/70 dark:border-violet-700/60 dark:bg-violet-950/30'
                      : 'border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() =>
                      setIndicatorConfig((prev) => ({ ...prev, showRsi: !prev.showRsi }))
                    }
                    className="flex w-full items-center justify-between px-3.5 py-2.5 text-left"
                  >
                    <div className="flex items-center gap-3">
                      <span
                        className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-violet-500/15 text-violet-600 dark:text-violet-300"
                      >
                        <Activity className="h-3.5 w-3.5" />
                      </span>
                      <div>
                        <p className="text-xs font-bold text-slate-900 dark:text-white">
                          Relative Strength Index (RSI · Wilder)
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          {tr(
                            'Panel RSI sinkron di bawah chart dengan garis Overbought 70 & Oversold 30',
                            'Synced RSI sub-pane below price chart with Overbought 70 & Oversold 30 levels'
                          )}
                        </p>
                      </div>
                    </div>
                    <div
                      className={`flex h-5 w-5 items-center justify-center rounded-md border ${
                        indicatorConfig.showRsi
                          ? 'border-violet-600 bg-violet-600 text-white'
                          : 'border-slate-300 dark:border-slate-600'
                      }`}
                    >
                      {indicatorConfig.showRsi && <Check className="h-3.5 w-3.5" />}
                    </div>
                  </button>

                  <div className="flex flex-wrap items-center gap-2 border-t border-violet-200/60 px-3.5 py-2 dark:border-violet-800/40">
                    <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      {tr('Periode RSI:', 'RSI Period:')}
                    </span>
                    {RSI_PERIOD_PRESETS.map((p) => {
                      const active = indicatorConfig.rsiPeriod === p;
                      return (
                        <button
                          key={p}
                          type="button"
                          onClick={() =>
                            setIndicatorConfig((prev) => ({
                              ...prev,
                              showRsi: true,
                              rsiPeriod: p,
                            }))
                          }
                          className={`rounded-md border px-2.5 py-1 font-mono text-[11px] font-semibold transition-colors ${
                            active
                              ? 'border-violet-500 bg-violet-600 text-white'
                              : 'border-slate-200 bg-white/80 text-slate-600 hover:bg-white dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-300'
                          }`}
                        >
                          {p}
                        </button>
                      );
                    })}
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      setIndicatorConfig((prev) => {
                        const nextDiv = !prev.showRsiDivergence;
                        return {
                          ...prev,
                          showRsi: nextDiv ? true : prev.showRsi,
                          showRsiDivergence: nextDiv,
                        };
                      })
                    }
                    className="flex w-full items-center justify-between border-t border-violet-200/60 px-3.5 py-2 text-left transition-colors hover:bg-violet-100/40 dark:border-violet-800/40 dark:hover:bg-violet-900/20"
                  >
                    <div>
                      <p className="text-xs font-semibold text-slate-900 dark:text-white">
                        {tr(
                          'Deteksi Bullish & Bearish Divergence (5L/5R)',
                          'Bullish & Bearish Divergence Overlay (5L/5R)'
                        )}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {tr(
                          'Gambar garis hijau (Bull) & merah (Bear) otomatis di chart harga dan panel RSI ala TradingView',
                          'Automatically plots TradingView-style Bull (green) & Bear (red) lines on both price and RSI panes'
                        )}
                      </p>
                    </div>
                    <div
                      className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ${
                        indicatorConfig.showRsi && indicatorConfig.showRsiDivergence
                          ? 'border-emerald-600 bg-emerald-600 text-white'
                          : 'border-slate-300 dark:border-slate-600'
                      }`}
                    >
                      {indicatorConfig.showRsi && indicatorConfig.showRsiDivergence && (
                        <Check className="h-3.5 w-3.5" />
                      )}
                    </div>
                  </button>
                </div>
              </div>

              {/* Overlay Volume & Jurnal */}
              <div>
                <h3 className="mb-2.5 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  {tr('Overlay Volume & Jurnal', 'Volume & Journal Overlays')}
                </h3>
                <div className="space-y-2">
                  {/* Histogram Volume + MA Volume (default 20) */}
                  <div className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900/60">
                    <button
                      type="button"
                      onClick={() =>
                        setIndicatorConfig((prev) => ({ ...prev, showVolume: !prev.showVolume }))
                      }
                      className="flex w-full items-center justify-between px-3.5 py-2.5 text-left transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/70"
                    >
                      <div>
                        <p className="text-xs font-semibold text-slate-900 dark:text-white">
                          {tr('Histogram Volume', 'Volume Histogram')}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          {tr(
                            'Tampilkan batang volume transaksi di bagian bawah chart',
                            'Display volume histogram bars along the bottom of the chart'
                          )}
                        </p>
                      </div>
                      <div
                        className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ${
                          indicatorConfig.showVolume
                            ? 'border-[#5B21B6] bg-[#5B21B6] text-white dark:border-violet-500 dark:bg-violet-500 dark:text-white'
                            : 'border-slate-300 dark:border-slate-600'
                        }`}
                      >
                        {indicatorConfig.showVolume && <Check className="h-3.5 w-3.5" />}
                      </div>
                    </button>

                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/80 px-3.5 py-2 dark:border-slate-800">
                      <button
                        type="button"
                        onClick={() =>
                          setIndicatorConfig((prev) => ({
                            ...prev,
                            showVolume: true,
                            showVolumeMa: !prev.showVolumeMa,
                          }))
                        }
                        className="inline-flex items-center gap-2 text-left"
                      >
                        <span
                          className={`flex h-4 w-4 items-center justify-center rounded border ${
                            indicatorConfig.showVolume && indicatorConfig.showVolumeMa
                              ? 'border-amber-500 bg-amber-500 text-slate-950'
                              : 'border-slate-300 dark:border-slate-600'
                          }`}
                        >
                          {indicatorConfig.showVolume && indicatorConfig.showVolumeMa && (
                            <Check className="h-3 w-3" />
                          )}
                        </span>
                        <span
                          className="inline-block h-2 w-2 rounded-full"
                          style={{ backgroundColor: VOLUME_MA_STYLE_META.color }}
                        />
                        <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                          {tr('MA Volume', 'Volume MA')}
                        </span>
                      </button>

                      <div className="flex items-center gap-1.5">
                        <span className="text-[11px] text-slate-500 dark:text-slate-400">
                          {tr('Length:', 'Length:')}
                        </span>
                        {VOLUME_MA_PERIOD_PRESETS.map((p) => {
                          const active =
                            indicatorConfig.showVolume &&
                            indicatorConfig.showVolumeMa &&
                            indicatorConfig.volumeMaPeriod === p;
                          return (
                            <button
                              key={p}
                              type="button"
                              onClick={() =>
                                setIndicatorConfig((prev) => ({
                                  ...prev,
                                  showVolume: true,
                                  showVolumeMa: true,
                                  volumeMaPeriod: p,
                                }))
                              }
                              className={`rounded-md border px-2 py-0.5 font-mono text-[11px] font-semibold transition-colors ${
                                active
                                  ? 'border-amber-500 bg-amber-500 text-slate-950'
                                  : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                              }`}
                            >
                              {p}
                            </button>
                          );
                        })}
                        <input
                          type="number"
                          min={2}
                          max={200}
                          value={indicatorConfig.volumeMaPeriod}
                          onChange={(e) => {
                            const val = Number(e.target.value);
                            if (Number.isFinite(val)) {
                              setIndicatorConfig((prev) => ({
                                ...prev,
                                showVolume: true,
                                showVolumeMa: true,
                                volumeMaPeriod: Math.max(2, Math.min(200, Math.round(val))),
                              }));
                            }
                          }}
                          aria-label={tr('Panjang MA Volume', 'Volume MA Length')}
                          className="w-14 rounded-md border border-slate-200 bg-white px-2 py-0.5 text-center font-mono text-[11px] font-semibold text-slate-800 focus:border-amber-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                        />
                      </div>
                    </div>
                  </div>

                  {[
                    {
                      key: 'showAvgPriceLine' as const,
                      title: tr('Garis Harga Average', 'Average Price Line'),
                      desc: tr(
                        'Garis horizontal otomatis sesuai average posisi saat ini',
                        'Horizontal dashed line at your current average price'
                      ),
                    },
                    {
                      key: 'showTradeMarkers' as const,
                      title: tr('Marker Beli / Jual (Recap Track)', 'Buy / Sell Markers (Recap Track)'),
                      desc: tr(
                        'Panah hijau/merah di candle sesuai histori transaksi Anda',
                        'Green/red arrows on candles matching your logged trades'
                      ),
                    },
                  ].map((item) => {
                    const active = indicatorConfig[item.key];
                    return (
                      <button
                        key={item.key}
                        type="button"
                        onClick={() =>
                          setIndicatorConfig((prev) => ({ ...prev, [item.key]: !prev[item.key] }))
                        }
                        className="flex w-full items-center justify-between rounded-xl border border-slate-200 px-3.5 py-2.5 text-left transition-colors hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/70"
                      >
                        <div>
                          <p className="text-xs font-semibold text-slate-900 dark:text-white">
                            {item.title}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            {item.desc}
                          </p>
                        </div>
                        <div
                          className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ${
                            active
                              ? 'border-[#5B21B6] bg-[#5B21B6] text-white dark:border-violet-500 dark:bg-violet-500 dark:text-white'
                              : 'border-slate-300 dark:border-slate-600'
                          }`}
                        >
                          {active && <Check className="h-3.5 w-3.5" />}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50 px-5 py-3.5 dark:border-slate-800 dark:bg-slate-900/80">
              <button
                type="button"
                onClick={() => setIndicatorConfig(DEFAULT_CHART_INDICATORS)}
                className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-600 transition-colors hover:bg-slate-200/70 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>{tr('Reset Default', 'Reset Defaults')}</span>
              </button>
              <button
                type="button"
                onClick={() => setIndicatorModalOpen(false)}
                className="rounded-lg bg-[#5B21B6] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#4C1D95]"
              >
                {tr('Selesai', 'Done')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Quick Keyboard Timeframe Switcher Popup (press 'T') */}
      {timeframePopupOpen && (
        <div
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) {
              setTimeframePopupOpen(false);
              setTimeframeInput('');
              setTimeframeError(null);
            }
          }}
          className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-label={tr('Ganti Timeframe Cepat', 'Quick Timeframe Switcher')}
        >
          <div className="w-full max-w-sm overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <Clock className="h-4 w-4 text-[#5B21B6] dark:text-violet-400" />
                <span className="text-sm font-semibold text-slate-900 dark:text-white">
                  {tr('Ganti Timeframe', 'Change Timeframe')}
                </span>
                <span className="rounded border border-slate-200 bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400">
                  T
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setTimeframePopupOpen(false);
                  setTimeframeInput('');
                  setTimeframeError(null);
                }}
                aria-label={tr('Tutup', 'Close')}
                className="flex h-7 w-7 items-center justify-center rounded-md text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                const direct = resolveTimeframeShortcut(timeframeInput);
                if (direct) {
                  applyTimeframeFromPopup(direct);
                  return;
                }
                const picked = filteredTimeframeOptions[timeframeHighlightIdx];
                if (picked) {
                  applyTimeframeFromPopup(picked.id);
                  return;
                }
                setTimeframeError(
                  tr(
                    'Kode tidak dikenali. Ketik: 15, 30, 1H, 1D, 1W, atau 1M.',
                    'Unknown code. Type: 15, 30, 1H, 1D, 1W, or 1M.'
                  )
                );
              }}
              className="p-4"
            >
              <input
                ref={timeframeInputRef}
                type="text"
                value={timeframeInput}
                onChange={(e) => {
                  setTimeframeInput(e.target.value);
                  setTimeframeError(null);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowDown') {
                    e.preventDefault();
                    if (filteredTimeframeOptions.length > 0) {
                      setTimeframeHighlightIdx((prev) => (prev + 1) % filteredTimeframeOptions.length);
                    }
                  } else if (e.key === 'ArrowUp') {
                    e.preventDefault();
                    if (filteredTimeframeOptions.length > 0) {
                      setTimeframeHighlightIdx(
                        (prev) =>
                          (prev - 1 + filteredTimeframeOptions.length) %
                          filteredTimeframeOptions.length
                      );
                    }
                  } else if (e.key === 'Escape') {
                    e.preventDefault();
                    setTimeframePopupOpen(false);
                    setTimeframeInput('');
                    setTimeframeError(null);
                  }
                }}
                placeholder={tr(
                  'Ketik kode: 15, 30, 1H, 1D, 1W, 1M lalu Enter',
                  'Type code: 15, 30, 1H, 1D, 1W, 1M then Enter'
                )}
                autoComplete="off"
                spellCheck={false}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 font-mono text-sm font-semibold uppercase tracking-wide text-slate-900 placeholder:font-sans placeholder:text-xs placeholder:font-normal placeholder:normal-case placeholder:tracking-normal placeholder:text-slate-400 focus:border-[#5B21B6] focus:outline-none focus:ring-2 focus:ring-[#5B21B6]/20 dark:border-slate-700 dark:bg-slate-950 dark:text-white dark:focus:border-violet-400"
              />

              {timeframeError && (
                <p className="mt-2 text-xs font-medium text-rose-600 dark:text-rose-400">
                  {timeframeError}
                </p>
              )}

              <div className="mt-3 grid grid-cols-2 gap-1.5">
                {(filteredTimeframeOptions.length > 0 ? filteredTimeframeOptions : TIMEFRAMES).map(
                  (tf, idx) => {
                    const isCurrent = timeframe === tf.id;
                    const isHighlighted =
                      filteredTimeframeOptions.length > 0 && idx === timeframeHighlightIdx;
                    return (
                      <button
                        key={tf.id}
                        type="button"
                        onClick={() => applyTimeframeFromPopup(tf.id)}
                        className={`flex items-center justify-between rounded-lg border px-2.5 py-2 text-left transition-colors ${
                          isHighlighted
                            ? 'border-[#5B21B6] bg-[#5B21B6]/12 text-[#5B21B6] dark:border-violet-400 dark:bg-violet-400/15 dark:text-violet-200'
                            : isCurrent
                              ? 'border-[#5B21B6]/40 bg-slate-50 text-slate-900 dark:border-violet-400/40 dark:bg-slate-800 dark:text-white'
                              : 'border-slate-200 bg-white text-slate-700 hover:border-[#5B21B6]/40 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
                        }`}
                      >
                        <span className="text-xs font-medium">
                          {tr(tf.descId, tf.descEn)}
                        </span>
                        <span
                          className={`rounded px-1.5 py-0.5 font-mono text-[11px] font-bold ${
                            isCurrent
                              ? 'bg-[#5B21B6] text-white dark:bg-violet-500 dark:text-white'
                              : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200'
                          }`}
                        >
                          {tf.shortcutCode}
                        </span>
                      </button>
                    );
                  }
                )}
              </div>

              <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2.5 text-[11px] text-slate-500 dark:border-slate-800 dark:text-slate-400">
                <span>{tr('Enter: Terapkan · ↑↓: Pilih', 'Enter: Apply · ↑↓: Select')}</span>
                <span>Esc: {tr('Tutup', 'Close')}</span>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Quick Keyboard Ticker Switcher Popup (press '/', Ctrl+K, or type A-Z directly on chart) */}
      {tickerPopupOpen && (
        <div
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) {
              setTickerPopupOpen(false);
              setTickerInput('');
            }
          }}
          className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-label={tr('Ganti Emiten Cepat', 'Quick Stock Switcher')}
        >
          <div className="w-full max-w-md overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <Search className="h-4 w-4 text-[#5B21B6] dark:text-violet-400" />
                <span className="text-sm font-semibold text-slate-900 dark:text-white">
                  {tr('Ganti Emiten Cepat', 'Quick Stock Switcher')}
                </span>
                <span className="rounded border border-slate-200 bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400">
                  /
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setTickerPopupOpen(false);
                  setTickerInput('');
                }}
                aria-label={tr('Tutup', 'Close')}
                className="flex h-7 w-7 items-center justify-center rounded-md text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                const picked = quickTickerMatches[tickerHighlightIdx];
                if (picked) {
                  applyTickerFromPopup(picked.ticker);
                  return;
                }
                const direct = tickerInput.trim().toUpperCase();
                if (/^[A-Z]{4}$/.test(direct)) {
                  applyTickerFromPopup(direct);
                }
              }}
              className="p-4"
            >
              <input
                ref={tickerInputRef}
                type="text"
                value={tickerInput}
                onChange={(e) => setTickerInput(e.target.value.toUpperCase())}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowDown') {
                    e.preventDefault();
                    if (quickTickerMatches.length > 0) {
                      setTickerHighlightIdx((prev) => (prev + 1) % quickTickerMatches.length);
                    }
                  } else if (e.key === 'ArrowUp') {
                    e.preventDefault();
                    if (quickTickerMatches.length > 0) {
                      setTickerHighlightIdx(
                        (prev) =>
                          (prev - 1 + quickTickerMatches.length) % quickTickerMatches.length
                      );
                    }
                  } else if (e.key === 'Escape') {
                    e.preventDefault();
                    setTickerPopupOpen(false);
                    setTickerInput('');
                  }
                }}
                placeholder={tr(
                  'Ketik kode saham 4 huruf (misal BBCA, BBRI, TLKM)...',
                  'Type 4-letter ticker (e.g. BBCA, BBRI, TLKM)...'
                )}
                autoComplete="off"
                spellCheck={false}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 font-mono text-sm font-semibold uppercase tracking-wider text-slate-900 placeholder:font-sans placeholder:text-xs placeholder:font-normal placeholder:normal-case placeholder:tracking-normal placeholder:text-slate-400 focus:border-[#5B21B6] focus:outline-none focus:ring-2 focus:ring-[#5B21B6]/20 dark:border-slate-700 dark:bg-slate-950 dark:text-white dark:focus:border-violet-400"
              />

              <div className="mt-3 max-h-72 space-y-1 overflow-y-auto pr-0.5">
                {quickTickerMatches.length > 0 ? (
                  quickTickerMatches.map((item, idx) => {
                    const isHighlighted = idx === tickerHighlightIdx;
                    const isCurrent = item.ticker === normalizedTicker;
                    const pct = item.changePct;
                    return (
                      <button
                        key={item.ticker}
                        ref={(el) => {
                          if (el) tickerItemRefs.current.set(idx, el);
                          else tickerItemRefs.current.delete(idx);
                        }}
                        type="button"
                        onMouseEnter={() => setTickerHighlightIdx(idx)}
                        onClick={() => applyTickerFromPopup(item.ticker)}
                        className={`flex w-full items-center justify-between gap-2.5 rounded-lg border px-2.5 py-2 text-left transition-colors ${
                          isHighlighted
                            ? 'border-[#5B21B6] bg-[#5B21B6]/12 dark:border-violet-400 dark:bg-violet-400/15'
                            : 'border-transparent bg-slate-50/70 hover:bg-slate-100 dark:bg-slate-800/50 dark:hover:bg-slate-800'
                        }`}
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <EmitenLogo ticker={item.ticker} name={item.name} size="sm" />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="font-mono text-xs font-bold text-slate-900 dark:text-white">
                                {item.ticker}
                              </span>
                              {isCurrent && (
                                <span className="rounded bg-[#5B21B6]/15 px-1 py-0.5 text-[9px] font-semibold text-[#5B21B6] dark:bg-violet-400/20 dark:text-violet-300">
                                  {tr('Aktif', 'Active')}
                                </span>
                              )}
                            </div>
                            <div className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                              {item.name} · {item.sector}
                            </div>
                          </div>
                        </div>
                        {typeof item.price === 'number' && item.price > 0 && (
                          <div className="shrink-0 text-right font-mono tabular-nums">
                            <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                              {item.price.toLocaleString('id-ID')}
                            </div>
                            {typeof pct === 'number' && Number.isFinite(pct) && (
                              <div
                                className={`text-[10px] font-semibold ${
                                  pct > 0
                                    ? 'text-emerald-600 dark:text-emerald-400'
                                    : pct < 0
                                      ? 'text-rose-600 dark:text-rose-400'
                                      : 'text-slate-400'
                                }`}
                              >
                                {pct > 0 ? '+' : ''}
                                {pct.toFixed(2)}%
                              </div>
                            )}
                          </div>
                        )}
                      </button>
                    );
                  })
                ) : (
                  <p className="py-6 text-center text-xs text-slate-500 dark:text-slate-400">
                    {tr(
                      'Tidak ditemukan. Ketik tepat 4 huruf kapital (misal TLKM) lalu tekan Enter.',
                      'No match. Type any 4-letter ticker (e.g. TLKM) and press Enter.'
                    )}
                  </p>
                )}
              </div>

              <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2.5 text-[11px] text-slate-500 dark:border-slate-800 dark:text-slate-400">
                <span>{tr('Enter: Buka Chart · ↑↓: Pilih', 'Enter: Open Chart · ↑↓: Select')}</span>
                <span>{tr('T: Timeframe · Esc: Tutup', 'T: Timeframe · Esc: Close')}</span>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
