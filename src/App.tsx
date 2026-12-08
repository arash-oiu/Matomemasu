import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import {
  BookOpen,
  Calculator,
  CandlestickChart,
  Check,
  Clock,
  Cloud,
  Database,
  Download,
  Eye,
  EyeOff,
  FileSpreadsheet,
  FileText,
  Globe,
  Home,
  LayoutDashboard,
  Menu,
  Moon,
  NotebookPen,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  RefreshCw,
  Settings,
  Signal,
  SlidersHorizontal,
  Sun,
  Wallet,
  X,
} from 'lucide-react';
import type {
  ActiveTab,
  AutoStampDutyConfig,
  BrokerSettings,
  DailyReflection,
  DailyWatchlist,
  Emiten,
  EquityAdjustment,
  PortfolioHolding,
  ReminderSettings,
  StockUniverseCategory,
  StudyCaseEntry,
  ThesisEntry,
  TradeAction,
  TradeRecord,
  UniverseColor,
  WatchlistCategory,
  WatchlistItem,
} from './types';
import { INITIAL_IDX_EMITENS } from './data/idxEmitens';
import {
  DEFAULT_AUTO_STAMP_DUTY,
  DEFAULT_BROKER_SETTINGS,
  DEFAULT_REMINDER_SETTINGS,
  INITIAL_DAILY_REFLECTIONS,
  INITIAL_DAILY_WATCHLISTS,
  INITIAL_EQUITY_ADJUSTMENTS,
  INITIAL_SAMPLE_TRADES,
  INITIAL_STOCK_UNIVERSE,
  INITIAL_STUDY_CASES,
} from './data/sampleData';
import {
  computePortfolio,
  getWibCurrentTimeString,
  getWibTodayDateString,
} from './utils/portfolioEngine';
import { exportToExcel, exportToPdf } from './utils/exportUtils';
import { DashboardView } from './components/DashboardView';
import { JournalRecapView } from './components/JournalRecapView';
import { AdjustmentsView } from './components/AdjustmentsView';
import { EmitenDatabaseView } from './components/EmitenDatabaseView';
import { ChartView, type ChartTimeframe } from './components/ChartView';
import { ScreeningView } from './components/ScreeningView';
import { TradeCalculatorView } from './components/TradeCalculatorView';
import { JournalingView } from './components/JournalingView';
import { SettingsView } from './components/SettingsView';
import { TradeModal } from './components/TradeModal';
import { BrandLogo } from './components/BrandLogo';
import { AppFooter } from './components/AppFooter';
import { HomeView } from './components/HomeView';
import { GoogleDriveSyncModal } from './components/GoogleDriveSyncModal';
import { PrivateAuthGate } from './components/PrivateAuthGate';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';
import { LanguageProvider, useLanguage } from './contexts/LanguageContext';
import type { User } from 'firebase/auth';
import {
  CHART_STORAGE_KEYS,
  addInvitedGoogleEmail,
  checkPrivateAccess,
  getDriveAccessToken,
  removeInvitedGoogleEmail,
  signInWithGoogleAccount,
  signInWithGoogleDrive,
  signOutGoogleDrive,
  subscribeAuthUser,
  type MatomemasuCloudBackupPayload,
} from './services/googleDriveSync';

import {
  hasLocalStorageKey,
  loadStoredEmitens,
  readFromIndexedDb,
  readStorage,
  saveCompactEmitens,
  writeStorage,
} from './utils/persistentStorage';
import {
  normalizeDailyWatchlists,
  normalizeStockUniverse,
  normalizeWatchlistCategory,
} from './utils/watchlistPriority';

const STORAGE_KEYS = {
  TRADES: 'bursalog_trades_v1',
  EMITENS: 'bursalog_emitens_v1',
  REFLECTIONS: 'bursalog_reflections_v1',
  WATCHLISTS: 'bursalog_watchlists_v1',
  STOCK_UNIVERSE: 'bursalog_stock_universe_v1',
  STUDY_CASES: 'bursalog_study_cases_v1',
  THESES: 'bursalog_theses_v1',
  REMINDER: 'bursalog_reminder_v1',
  BROKER: 'bursalog_broker_v1',
  ADJUSTMENTS: 'bursalog_adjustments_v1',
  AUTO_STAMP_DUTY: 'bursalog_auto_stamp_duty_v1',
  LAST_SYNC_DATE: 'bursalog_last_sync_date_v1',
  LAST_SYNC_LABEL: 'bursalog_last_sync_label_v1',
  LAST_NOTIF_DATE: 'bursalog_last_notif_date_v1',
  THEME: 'bursalog_theme_v1',
  SIDEBAR_COLLAPSED: 'bursalog_sidebar_collapsed_v1',
  HIDE_AMOUNTS: 'bursalog_hide_amounts_v1',
  WORKSPACE_TABS: 'bursalog_workspace_tabs_v1',
} as const;

type WorkspaceMenuView = Exclude<ActiveTab, 'home'>;

interface WorkspaceTab {
  id: string;
  view: WorkspaceMenuView;
  ticker?: string;
  timeframe?: ChartTimeframe;
}

const VALID_WORKSPACE_VIEWS: readonly WorkspaceMenuView[] = [
  'dashboard',
  'journal',
  'adjustments',
  'journaling',
  'emitens',
  'chart',
  'screening',
  'calculator',
  'settings',
];

const DEFAULT_CHART_TICKERS = [
  'BBCA',
  'BBRI',
  'BMRI',
  'TLKM',
  'ASII',
  'ANTM',
  'ADRO',
  'BREN',
  'BBNI',
  'ICBP',
];

const MAX_WORKSPACE_TABS = 12;

function makeWorkspaceTabId(view: WorkspaceMenuView): string {
  return `tab-${view}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

function formatTimeframeBadge(tf?: ChartTimeframe): string {
  switch (tf) {
    case '15m':
      return '15m';
    case '30m':
      return '30m';
    case '1h':
      return '1H';
    case '1wk':
      return '1W';
    case '1mo':
      return '1M';
    default:
      return '1D';
  }
}

function loadInitialWorkspaceTabs(): { tabs: WorkspaceTab[]; activeId: string } {
  const fallback: WorkspaceTab = { id: 'tab-dashboard-default', view: 'dashboard' };
  try {
    const raw = readStorage<{ tabs?: WorkspaceTab[]; activeId?: string } | null>(
      STORAGE_KEYS.WORKSPACE_TABS,
      null
    );
    if (raw && Array.isArray(raw.tabs) && raw.tabs.length > 0) {
      const validTabs = raw.tabs
        .filter(
          (t): t is WorkspaceTab =>
            Boolean(t) &&
            typeof t.id === 'string' &&
            VALID_WORKSPACE_VIEWS.includes(t.view)
        )
        .slice(0, MAX_WORKSPACE_TABS)
        .map((t) =>
          t.view === 'chart'
            ? {
                ...t,
                ticker: (t.ticker || 'BBCA').trim().toUpperCase(),
                timeframe: t.timeframe || '1d',
              }
            : { id: t.id, view: t.view }
        );
      if (validTabs.length > 0) {
        const activeId =
          raw.activeId && validTabs.some((t) => t.id === raw.activeId)
            ? raw.activeId
            : validTabs[0].id;
        return { tabs: validTabs, activeId };
      }
    }
  } catch {
    // ignore corrupted workspace tabs
  }
  return { tabs: [fallback], activeId: fallback.id };
}

function formatWibClockHMS(): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Jakarta',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(new Date());
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '00';
  return `${get('hour')}:${get('minute')}:${get('second')}`;
}

const WibLiveClock: React.FC<{ variant: 'collapsed' | 'expanded' }> = React.memo(({ variant }) => {
  const [clock, setClock] = useState<string>(() => formatWibClockHMS());

  useEffect(() => {
    const timer = window.setInterval(() => {
      setClock(formatWibClockHMS());
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  if (variant === 'collapsed') {
    return (
      <div
        title={`${clock} WIB`}
        className="group relative flex flex-col items-center justify-center rounded-lg py-1 text-slate-700 dark:text-slate-300"
      >
        <Clock className="h-3.5 w-3.5 text-[#5B21B6] transition-transform duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-[1.15] dark:text-violet-400" />
        <span className="mt-1 font-mono text-[10px] font-semibold tracking-tight tabular-nums text-slate-700 dark:text-slate-200">
          {clock}
        </span>
        <span className="pointer-events-none invisible absolute left-full z-50 ml-3 translate-x-1 scale-95 whitespace-nowrap rounded-md bg-slate-900 px-2.5 py-1 font-mono text-xs font-medium text-white opacity-0 shadow-md transition-all duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:visible group-hover:translate-x-0 group-hover:scale-100 group-hover:opacity-100 dark:bg-slate-700">
          {clock} WIB
        </span>
      </div>
    );
  }

  return (
    <div className="flex min-w-0 items-center gap-2">
      <Clock className="h-3.5 w-3.5 shrink-0 text-[#5B21B6] dark:text-violet-400" />
      <div className="flex items-baseline gap-1">
        <span className="font-mono text-xs font-semibold tabular-nums text-slate-900 dark:text-slate-100">
          {clock}
        </span>
        <span className="text-[10px] font-medium text-slate-400 dark:text-slate-500">WIB</span>
      </div>
    </div>
  );
});

interface QuoteApiResponse {
  quotes?: Record<
    string,
    {
      ticker: string;
      price: number;
      prevClose: number;
      changePct: number;
      fetchedAt: string;
      source: 'live' | 'cache';
    }
  >;
  wibDate?: string;
  wibTime?: string;
}

const NAV_ITEMS: Array<{
  id: ActiveTab;
  labelId: string;
  labelEn: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'home', labelId: 'Home', labelEn: 'Home', icon: Home },
  { id: 'dashboard', labelId: 'Dashboard', labelEn: 'Dashboard', icon: LayoutDashboard },
  { id: 'journal', labelId: 'Recap Track', labelEn: 'Recap Track', icon: BookOpen },
  { id: 'adjustments', labelId: 'Penyesuaian', labelEn: 'Adjustments', icon: Wallet },
  { id: 'journaling', labelId: 'Journaling', labelEn: 'Journaling', icon: NotebookPen },
  { id: 'emitens', labelId: 'Database', labelEn: 'Database', icon: Database },
  { id: 'chart', labelId: 'Chart', labelEn: 'Chart', icon: CandlestickChart },
  { id: 'screening', labelId: 'Screening', labelEn: 'Screening', icon: SlidersHorizontal },
  { id: 'calculator', labelId: 'Kalkulator', labelEn: 'Calculator', icon: Calculator },
  { id: 'settings', labelId: 'Pengaturan', labelEn: 'Settings', icon: Settings },
];

const SIDEBAR_NAV_ITEMS = NAV_ITEMS.filter(
  (item) => item.id !== 'home' && item.id !== 'settings'
);

function AppShell() {
  const { language, toggleLanguage, tr } = useLanguage();
  const initialWorkspace = useMemo(() => loadInitialWorkspaceTabs(), []);
  const [isHomeView, setIsHomeView] = useState<boolean>(true);
  const [workspaceMounted, setWorkspaceMounted] = useState<boolean>(false);
  const [workspaceTabs, setWorkspaceTabs] = useState<WorkspaceTab[]>(initialWorkspace.tabs);
  const [activeWorkspaceTabId, setActiveWorkspaceTabId] = useState<string>(
    initialWorkspace.activeId
  );
  const [visitedTabIds, setVisitedTabIds] = useState<string[]>([initialWorkspace.activeId]);
  const [newTabMenuOpen, setNewTabMenuOpen] = useState(false);
  const newTabMenuRef = useRef<HTMLDivElement | null>(null);
  const lastChartTabIdRef = useRef<string | null>(
    initialWorkspace.tabs.find((t) => t.view === 'chart')?.id ?? null
  );
  const lastChartTickerRef = useRef<string>(
    initialWorkspace.tabs.find((t) => t.view === 'chart')?.ticker ?? 'BBCA'
  );
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() =>
    readStorage<boolean>(STORAGE_KEYS.SIDEBAR_COLLAPSED, false)
  );
  const [hideAmounts, setHideAmounts] = useState<boolean>(() =>
    readStorage<boolean>(STORAGE_KEYS.HIDE_AMOUNTS, false)
  );

  const [isDark, setIsDark] = useState<boolean>(() =>
    readStorage<boolean>(STORAGE_KEYS.THEME, false)
  );

  const [trades, setTrades] = useState<TradeRecord[]>(() =>
    readStorage<TradeRecord[]>(STORAGE_KEYS.TRADES, INITIAL_SAMPLE_TRADES)
  );

  const [emitens, setEmitens] = useState<Emiten[]>(() =>
    loadStoredEmitens(INITIAL_IDX_EMITENS)
  );

  const [reflections, setReflections] = useState<DailyReflection[]>(() =>
    readStorage<DailyReflection[]>(STORAGE_KEYS.REFLECTIONS, INITIAL_DAILY_REFLECTIONS)
  );

  const [dailyWatchlists, setDailyWatchlists] = useState<DailyWatchlist[]>(() =>
    normalizeDailyWatchlists(
      readStorage<DailyWatchlist[]>(STORAGE_KEYS.WATCHLISTS, INITIAL_DAILY_WATCHLISTS)
    )
  );

  const [stockUniverse, setStockUniverse] = useState<StockUniverseCategory[]>(() =>
    normalizeStockUniverse(
      readStorage<StockUniverseCategory[]>(STORAGE_KEYS.STOCK_UNIVERSE, INITIAL_STOCK_UNIVERSE)
    )
  );

  const [studyCases, setStudyCases] = useState<StudyCaseEntry[]>(() =>
    readStorage<StudyCaseEntry[]>(STORAGE_KEYS.STUDY_CASES, INITIAL_STUDY_CASES)
  );

  const [theses, setTheses] = useState<ThesisEntry[]>(() =>
    readStorage<ThesisEntry[]>(STORAGE_KEYS.THESES, [])
  );

  const [reminderSettings, setReminderSettings] = useState<ReminderSettings>(() => ({
    ...DEFAULT_REMINDER_SETTINGS,
    ...readStorage<Partial<ReminderSettings>>(STORAGE_KEYS.REMINDER, DEFAULT_REMINDER_SETTINGS),
  }));

  const [brokerSettings, setBrokerSettings] = useState<BrokerSettings>(() => ({
    ...DEFAULT_BROKER_SETTINGS,
    ...readStorage<Partial<BrokerSettings>>(STORAGE_KEYS.BROKER, DEFAULT_BROKER_SETTINGS),
  }));

  const [adjustments, setAdjustments] = useState<EquityAdjustment[]>(() =>
    readStorage<EquityAdjustment[]>(STORAGE_KEYS.ADJUSTMENTS, INITIAL_EQUITY_ADJUSTMENTS)
  );

  const [autoStampDuty, setAutoStampDuty] = useState<AutoStampDutyConfig>(() => ({
    ...DEFAULT_AUTO_STAMP_DUTY,
    ...readStorage<Partial<AutoStampDutyConfig>>(
      STORAGE_KEYS.AUTO_STAMP_DUTY,
      DEFAULT_AUTO_STAMP_DUTY
    ),
  }));

  const [isSyncingPrices, setIsSyncingPrices] = useState(false);
  const [marketFeedConnected, setMarketFeedConnected] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : false
  );
  const [isCheckingFeed, setIsCheckingFeed] = useState(false);
  const [lastPriceSyncLabel, setLastPriceSyncLabel] = useState<string>(() =>
    readStorage<string>(STORAGE_KEYS.LAST_SYNC_LABEL, "Harga referensi JCI'S")
  );
  const [toastMessage, setToastMessage] = useState<string>('');

  // Trade Modal state
  const [tradeModalOpen, setTradeModalOpen] = useState(false);
  const [editingTrade, setEditingTrade] = useState<TradeRecord | null>(null);
  const [presetTicker, setPresetTicker] = useState<string | undefined>(undefined);
  const [presetAction, setPresetAction] = useState<TradeAction | undefined>(undefined);

  // Calculator preload state
  const [preloadedHolding, setPreloadedHolding] = useState<PortfolioHolding | null>(null);

  // Private Google Sign-In Gate & Google Drive Cloud Sync state
  const [authStatus, setAuthStatus] = useState<
    'checking' | 'unauthenticated' | 'unauthorized' | 'authorized'
  >('checking');
  const [isOwner, setIsOwner] = useState(false);
  const [invitedEmails, setInvitedEmails] = useState<string[]>([]);
  const [authError, setAuthError] = useState<string | null>(null);
  const [isAccountSigningIn, setIsAccountSigningIn] = useState(false);

  const [driveModalOpen, setDriveModalOpen] = useState(false);
  const [driveUser, setDriveUser] = useState<User | null>(null);
  const [driveHasToken, setDriveHasToken] = useState(false);
  const [isDriveSigningIn, setIsDriveSigningIn] = useState(false);
  const [cloudSyncVersion, setCloudSyncVersion] = useState(0);

  const toastTimerRef = useRef<number | null>(null);
  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      setToastMessage('');
    }, 3600);
  }, []);

  const activeWorkspaceTab = useMemo<WorkspaceTab>(() => {
    return workspaceTabs.find((t) => t.id === activeWorkspaceTabId) ?? workspaceTabs[0];
  }, [workspaceTabs, activeWorkspaceTabId]);

  const activeTab: ActiveTab = isHomeView ? 'home' : activeWorkspaceTab.view;

  // Keep workspace & visited tabs mounted (keep-alive) so switching menus/tabs never reloads or resets filters/categories
  useEffect(() => {
    if (!isHomeView) {
      setWorkspaceMounted(true);
      setVisitedTabIds((prev) =>
        prev.includes(activeWorkspaceTab.id) ? prev : [...prev, activeWorkspaceTab.id]
      );
    }
  }, [isHomeView, activeWorkspaceTab.id]);

  // Clean up closed tab IDs from visitedTabIds
  useEffect(() => {
    const openIds = new Set(workspaceTabs.map((t) => t.id));
    setVisitedTabIds((prev) => {
      const next = prev.filter((id) => openIds.has(id));
      return next.length === prev.length ? prev : next;
    });
  }, [workspaceTabs]);

  // Persist open workspace tabs locally so multi-tab layout survives page reloads
  useEffect(() => {
    try {
      window.localStorage.setItem(
        STORAGE_KEYS.WORKSPACE_TABS,
        JSON.stringify({ tabs: workspaceTabs, activeId: activeWorkspaceTabId })
      );
    } catch {
      // ignore storage quota errors
    }
  }, [workspaceTabs, activeWorkspaceTabId]);

  // Close "+ New Tab" dropdown on click outside or Escape
  useEffect(() => {
    if (!newTabMenuOpen) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (newTabMenuRef.current && !newTabMenuRef.current.contains(e.target as Node)) {
        setNewTabMenuOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setNewTabMenuOpen(false);
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [newTabMenuOpen]);

  // Track last active chart tab & ticker
  useEffect(() => {
    if (!isHomeView && activeWorkspaceTab.view === 'chart') {
      lastChartTabIdRef.current = activeWorkspaceTab.id;
      if (activeWorkspaceTab.ticker) {
        lastChartTickerRef.current = activeWorkspaceTab.ticker;
      }
    }
  }, [isHomeView, activeWorkspaceTab]);

  const openNewChartTab = useCallback(
    (ticker?: string, timeframe: ChartTimeframe = '1d') => {
      setIsHomeView(false);
      setNewTabMenuOpen(false);
      if (workspaceTabs.length >= MAX_WORKSPACE_TABS) {
        const targetChartTab =
          workspaceTabs.find((t) => t.id === lastChartTabIdRef.current && t.view === 'chart') ??
          workspaceTabs.find((t) => t.view === 'chart');
        if (targetChartTab && ticker) {
          const clean = ticker.trim().toUpperCase();
          setWorkspaceTabs((prev) =>
            prev.map((t) => (t.id === targetChartTab.id ? { ...t, ticker: clean } : t))
          );
          setActiveWorkspaceTabId(targetChartTab.id);
          lastChartTabIdRef.current = targetChartTab.id;
          lastChartTickerRef.current = clean;
          return;
        }
        showToast(
          tr(
            `Maksimal ${MAX_WORKSPACE_TABS} tab terbuka. Tutup salah satu tab terlebih dahulu.`,
            `Maximum ${MAX_WORKSPACE_TABS} open tabs reached. Close a tab first.`
          )
        );
        return;
      }

      const openChartTickers = new Set(
        workspaceTabs.filter((t) => t.view === 'chart' && t.ticker).map((t) => t.ticker as string)
      );
      const nextTicker = ticker
        ? ticker.trim().toUpperCase()
        : DEFAULT_CHART_TICKERS.find((t) => !openChartTickers.has(t)) ??
          lastChartTickerRef.current ??
          'BBCA';

      const newTab: WorkspaceTab = {
        id: makeWorkspaceTabId('chart'),
        view: 'chart',
        ticker: nextTicker,
        timeframe,
      };
      setWorkspaceTabs((prev) => [...prev, newTab]);
      setActiveWorkspaceTabId(newTab.id);
      lastChartTabIdRef.current = newTab.id;
      lastChartTickerRef.current = nextTicker;
    },
    [workspaceTabs, showToast, tr]
  );

  const setActiveTab = useCallback(
    (tab: ActiveTab) => {
      setNewTabMenuOpen(false);
      if (tab === 'home') {
        setIsHomeView(true);
        return;
      }
      setIsHomeView(false);
      if (tab === 'chart') {
        const preferredChart =
          workspaceTabs.find((t) => t.id === lastChartTabIdRef.current && t.view === 'chart') ??
          workspaceTabs.find((t) => t.view === 'chart');
        if (preferredChart) {
          setActiveWorkspaceTabId(preferredChart.id);
          return;
        }
        openNewChartTab(lastChartTickerRef.current || 'BBCA');
        return;
      }

      const existing = workspaceTabs.find((t) => t.view === tab);
      if (existing) {
        setActiveWorkspaceTabId(existing.id);
        return;
      }

      if (workspaceTabs.length >= MAX_WORKSPACE_TABS) {
        showToast(
          tr(
            `Maksimal ${MAX_WORKSPACE_TABS} tab terbuka. Tutup salah satu tab terlebih dahulu.`,
            `Maximum ${MAX_WORKSPACE_TABS} open tabs reached. Close a tab first.`
          )
        );
        return;
      }

      const newTab: WorkspaceTab = {
        id: makeWorkspaceTabId(tab),
        view: tab,
      };
      setWorkspaceTabs((prev) => [...prev, newTab]);
      setActiveWorkspaceTabId(newTab.id);
    },
    [workspaceTabs, openNewChartTab, showToast, tr]
  );

  const openChartForTicker = useCallback(
    (ticker: string) => {
      const clean = ticker.trim().toUpperCase();
      if (!clean) return;
      setIsHomeView(false);
      setNewTabMenuOpen(false);
      const existingSameTicker = workspaceTabs.find(
        (t) => t.view === 'chart' && t.ticker === clean
      );
      if (existingSameTicker) {
        setActiveWorkspaceTabId(existingSameTicker.id);
        lastChartTabIdRef.current = existingSameTicker.id;
        lastChartTickerRef.current = clean;
        return;
      }
      openNewChartTab(clean);
    },
    [workspaceTabs, openNewChartTab]
  );

  const updateChartTab = useCallback(
    (tabId: string, patch: { ticker?: string; timeframe?: ChartTimeframe }) => {
      const normalizedTicker = patch.ticker ? patch.ticker.trim().toUpperCase() : undefined;
      if (normalizedTicker) {
        lastChartTickerRef.current = normalizedTicker;
      }
      setWorkspaceTabs((prev) =>
        prev.map((t) =>
          t.id === tabId
            ? {
                ...t,
                ...(normalizedTicker ? { ticker: normalizedTicker } : {}),
                ...(patch.timeframe ? { timeframe: patch.timeframe } : {}),
              }
            : t
        )
      );
    },
    []
  );

  const closeWorkspaceTab = useCallback(
    (tabId: string) => {
      setWorkspaceTabs((prev) => {
        if (prev.length <= 1) {
          const only = prev[0];
          if (only && only.view !== 'dashboard') {
            const replacement: WorkspaceTab = {
              id: makeWorkspaceTabId('dashboard'),
              view: 'dashboard',
            };
            setActiveWorkspaceTabId(replacement.id);
            return [replacement];
          }
          return prev;
        }
        const idx = prev.findIndex((t) => t.id === tabId);
        if (idx === -1) return prev;
        const next = prev.filter((t) => t.id !== tabId);
        if (activeWorkspaceTabId === tabId) {
          const nextActive = next[Math.max(0, idx - 1)] ?? next[0];
          if (nextActive) setActiveWorkspaceTabId(nextActive.id);
        }
        return next;
      });
    },
    [activeWorkspaceTabId]
  );

  // Verify Google Sign-In & Private Access allowlist on server whenever Firebase Auth state changes
  useEffect(() => {
    let cancelled = false;
    const unsubscribe = subscribeAuthUser((user) => {
      if (cancelled) return;
      setDriveUser(user);
      setDriveHasToken(Boolean(user && getDriveAccessToken()));

      if (!user) {
        setAuthStatus('unauthenticated');
        setIsOwner(false);
        setInvitedEmails([]);
        return;
      }

      setAuthStatus('checking');
      setAuthError(null);

      void checkPrivateAccess(user)
        .then((result) => {
          if (cancelled) return;
          if (result.authorized) {
            setAuthStatus('authorized');
            setIsOwner(result.isOwner);
            setInvitedEmails(result.invitedEmails ?? []);
          } else {
            setAuthStatus('unauthorized');
            setIsOwner(false);
            setInvitedEmails([]);
          }
        })
        .catch((err) => {
          if (cancelled) return;
          setAuthError(err instanceof Error ? err.message : String(err));
          setAuthStatus('unauthenticated');
          setIsOwner(false);
          setInvitedEmails([]);
        });
    });

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, []);

  const handleAccountSignIn = useCallback(async () => {
    setIsAccountSigningIn(true);
    setAuthError(null);
    try {
      await signInWithGoogleAccount();
    } catch (err) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code)
          : '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setAuthError(tr('Login Google dibatalkan.', 'Google sign-in was cancelled.'));
      } else {
        setAuthError(
          tr(
            'Gagal masuk dengan Google. Pastikan popup browser tidak diblokir.',
            'Failed to sign in with Google. Please allow browser popups.'
          )
        );
      }
    } finally {
      setIsAccountSigningIn(false);
    }
  }, [tr]);

  const handleSwitchAccount = useCallback(async () => {
    setAuthError(null);
    await signOutGoogleDrive();
    setDriveUser(null);
    setDriveHasToken(false);
    setAuthStatus('unauthenticated');
    await handleAccountSignIn();
  }, [handleAccountSignIn]);

  const handleAddInvitedEmail = useCallback(
    async (email: string) => {
      const updated = await addInvitedGoogleEmail(email);
      setInvitedEmails(updated);
      showToast(
        tr(
          `Email ${email} berhasil diundang ke Matomemasu.`,
          `${email} has been invited to Matomemasu.`
        )
      );
    },
    [showToast, tr]
  );

  const handleRemoveInvitedEmail = useCallback(
    async (email: string) => {
      const updated = await removeInvitedGoogleEmail(email);
      setInvitedEmails(updated);
      showToast(
        tr(
          `Akses untuk ${email} telah dicabut.`,
          `Access for ${email} has been revoked.`
        )
      );
    },
    [showToast, tr]
  );

  const handleDriveSignIn = useCallback(async (): Promise<boolean> => {
    setIsDriveSigningIn(true);
    try {
      const { user } = await signInWithGoogleDrive();
      setDriveUser(user);
      setDriveHasToken(true);
      showToast(
        tr(
          `Google Drive terhubung (${user.email ?? user.displayName ?? 'Google'}).`,
          `Google Drive connected (${user.email ?? user.displayName ?? 'Google'}).`
        )
      );
      return true;
    } catch (err) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code)
          : '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        showToast(tr('Login Google dibatalkan.', 'Google sign-in cancelled.'));
      } else {
        showToast(
          tr(
            'Gagal menghubungkan Google Drive. Pastikan popup browser tidak diblokir.',
            'Failed to connect Google Drive. Please allow browser popups.'
          )
        );
      }
      return false;
    } finally {
      setIsDriveSigningIn(false);
    }
  }, [showToast, tr]);

  const handleDriveSignOut = useCallback(async (): Promise<void> => {
    try {
      await signOutGoogleDrive();
    } finally {
      setDriveUser(null);
      setDriveHasToken(false);
      setDriveModalOpen(false);
      setAuthStatus('unauthenticated');
      showToast(tr('Anda telah keluar dari akun Google.', 'Signed out of Google account.'));
    }
  }, [showToast, tr]);

  const buildLocalBackupPayload = useCallback((): MatomemasuCloudBackupPayload => {
    const chartIndicators = readStorage<unknown>(CHART_STORAGE_KEYS.INDICATORS, undefined);
    const chartDrawings = readStorage<Record<string, unknown[]> | undefined>(
      CHART_STORAGE_KEYS.DRAWINGS,
      undefined
    );
    let chartScaleMode: string | undefined;
    try {
      const rawScale = window.localStorage.getItem(CHART_STORAGE_KEYS.SCALE_MODE);
      if (rawScale) chartScaleMode = rawScale;
    } catch {
      // ignore
    }

    return {
      version: 1,
      appName: 'Matomemasu',
      exportedAt: new Date().toISOString(),
      trades,
      reflections,
      dailyWatchlists,
      stockUniverse,
      studyCases,
      theses,
      adjustments,
      autoStampDuty,
      brokerSettings,
      reminderSettings,
      customEmitens: emitens.filter((e) => e.isCustom),
      chartIndicators,
      chartDrawings,
      chartScaleMode,
    };
  }, [
    trades,
    reflections,
    dailyWatchlists,
    stockUniverse,
    studyCases,
    theses,
    adjustments,
    autoStampDuty,
    brokerSettings,
    reminderSettings,
    emitens,
  ]);

  const handleApplyCloudBackup = useCallback((payload: MatomemasuCloudBackupPayload) => {
    if (Array.isArray(payload.trades)) setTrades(payload.trades);
    if (Array.isArray(payload.reflections)) setReflections(payload.reflections);
    if (Array.isArray(payload.dailyWatchlists)) {
      setDailyWatchlists(normalizeDailyWatchlists(payload.dailyWatchlists));
    }
    if (Array.isArray(payload.stockUniverse)) {
      setStockUniverse(normalizeStockUniverse(payload.stockUniverse));
    }
    if (Array.isArray(payload.studyCases)) setStudyCases(payload.studyCases);
    if (Array.isArray(payload.theses)) setTheses(payload.theses);
    if (Array.isArray(payload.adjustments)) setAdjustments(payload.adjustments);
    if (payload.autoStampDuty && typeof payload.autoStampDuty === 'object') {
      setAutoStampDuty({ ...DEFAULT_AUTO_STAMP_DUTY, ...payload.autoStampDuty });
    }
    if (payload.brokerSettings && typeof payload.brokerSettings === 'object') {
      setBrokerSettings({ ...DEFAULT_BROKER_SETTINGS, ...payload.brokerSettings });
    }
    if (payload.reminderSettings && typeof payload.reminderSettings === 'object') {
      setReminderSettings({ ...DEFAULT_REMINDER_SETTINGS, ...payload.reminderSettings });
    }
    if (Array.isArray(payload.customEmitens)) {
      setEmitens((prev) => {
        const map = new Map<string, Emiten>();
        for (const base of INITIAL_IDX_EMITENS) {
          const existing = prev.find((p) => p.ticker === base.ticker);
          map.set(base.ticker, existing ? { ...base, lastPrice: existing.lastPrice, prevClose: existing.prevClose, changePct: existing.changePct, priceUpdatedAt: existing.priceUpdatedAt, priceSource: existing.priceSource } : base);
        }
        for (const custom of payload.customEmitens) {
          if (custom && typeof custom.ticker === 'string') {
            map.set(custom.ticker.toUpperCase(), { ...custom, ticker: custom.ticker.toUpperCase(), isCustom: true });
          }
        }
        return Array.from(map.values()).sort((a, b) => a.ticker.localeCompare(b.ticker));
      });
    }

    try {
      if (payload.chartIndicators !== undefined) {
        window.localStorage.setItem(
          CHART_STORAGE_KEYS.INDICATORS,
          JSON.stringify(payload.chartIndicators)
        );
      }
      if (payload.chartDrawings !== undefined) {
        window.localStorage.setItem(
          CHART_STORAGE_KEYS.DRAWINGS,
          JSON.stringify(payload.chartDrawings)
        );
      } else {
        window.localStorage.removeItem(CHART_STORAGE_KEYS.DRAWINGS);
      }
      if (typeof payload.chartScaleMode === 'string') {
        window.localStorage.setItem(CHART_STORAGE_KEYS.SCALE_MODE, payload.chartScaleMode);
      }
    } catch {
      // ignore quota errors
    }

    setCloudSyncVersion((v) => v + 1);
  }, []);

  const handleExportLocalBackup = useCallback(() => {
    const payload = buildLocalBackupPayload();
    const json = JSON.stringify(payload, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `matomemasu-backup-${getWibTodayDateString()}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast(
      tr(
        'File cadangan (.json) berhasil diunduh. Simpan di folder Drive C / Data D pilihan Anda.',
        'Backup file (.json) downloaded. Save it to your preferred local folder.'
      )
    );
  }, [buildLocalBackupPayload, showToast, tr]);

  const handleImportLocalBackup = useCallback(
    (payload: MatomemasuCloudBackupPayload) => {
      handleApplyCloudBackup(payload);
      showToast(
        tr(
          'Data dari file cadangan (.json) berhasil dimuat ke Matomemasu.',
          'Backup file (.json) data restored to Matomemasu.'
        )
      );
    },
    [handleApplyCloudBackup, showToast, tr]
  );

  // Sync dark mode class on <html>
  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark);
    try {
      window.localStorage.setItem(STORAGE_KEYS.THEME, JSON.stringify(isDark));
    } catch {
      // ignore quota errors
    }
  }, [isDark]);

  // Smooth theme transition (View Transitions API when supported, CSS crossfade fallback)
  const themeTransitionTimerRef = useRef<number | null>(null);
  const applyThemeWithTransition = useCallback((nextDark: boolean) => {
    const doc = document as Document & {
      startViewTransition?: (cb: () => void) => { finished: Promise<void> };
    };
    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (!prefersReducedMotion && typeof doc.startViewTransition === 'function') {
      doc.startViewTransition(() => {
        document.documentElement.classList.toggle('dark', nextDark);
        flushSync(() => {
          setIsDark(nextDark);
        });
      });
      return;
    }

    document.documentElement.classList.add('theme-transitioning');
    setIsDark(nextDark);
    if (themeTransitionTimerRef.current) {
      window.clearTimeout(themeTransitionTimerRef.current);
    }
    themeTransitionTimerRef.current = window.setTimeout(() => {
      document.documentElement.classList.remove('theme-transitioning');
    }, 420);
  }, []);

  // Persist sidebar collapsed preference
  useEffect(() => {
    try {
      window.localStorage.setItem(
        STORAGE_KEYS.SIDEBAR_COLLAPSED,
        JSON.stringify(sidebarCollapsed)
      );
    } catch {
      // ignore quota errors
    }
  }, [sidebarCollapsed]);

  // Persist hide monetary amounts preference
  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.HIDE_AMOUNTS, JSON.stringify(hideAmounts));
    } catch {
      // ignore quota errors
    }
  }, [hideAmounts]);

  // Track initial mount & external cross-tab syncs to avoid overwriting IndexedDB/storage with defaults
  const didMountStorageRef = useRef(false);
  const skipNextWriteRef = useRef<Set<string>>(new Set());

  // On mount, recover any missing localStorage keys from durable IndexedDB backup
  useEffect(() => {
    let cancelled = false;
    const recoverFromIdb = async () => {
      const tryRecover = async <T,>(
        key: string,
        apply: (val: T) => void,
        validator: (val: unknown) => val is T
      ) => {
        if (hasLocalStorageKey(key)) return;
        const saved = await readFromIndexedDb<unknown>(key);
        if (cancelled || saved === undefined || !validator(saved)) return;
        skipNextWriteRef.current.add(key);
        writeStorage(key, saved);
        apply(saved);
      };

      await Promise.all([
        tryRecover<TradeRecord[]>(STORAGE_KEYS.TRADES, setTrades, Array.isArray),
        tryRecover<BrokerSettings>(
          STORAGE_KEYS.BROKER,
          (val) => setBrokerSettings({ ...DEFAULT_BROKER_SETTINGS, ...val }),
          (v): v is BrokerSettings => Boolean(v && typeof v === 'object')
        ),
        tryRecover<EquityAdjustment[]>(STORAGE_KEYS.ADJUSTMENTS, setAdjustments, Array.isArray),
        tryRecover<AutoStampDutyConfig>(
          STORAGE_KEYS.AUTO_STAMP_DUTY,
          (val) => setAutoStampDuty({ ...DEFAULT_AUTO_STAMP_DUTY, ...val }),
          (v): v is AutoStampDutyConfig => Boolean(v && typeof v === 'object')
        ),
        tryRecover<DailyReflection[]>(STORAGE_KEYS.REFLECTIONS, setReflections, Array.isArray),
        tryRecover<DailyWatchlist[]>(
          STORAGE_KEYS.WATCHLISTS,
          (val) => setDailyWatchlists(normalizeDailyWatchlists(val)),
          Array.isArray
        ),
        tryRecover<StockUniverseCategory[]>(
          STORAGE_KEYS.STOCK_UNIVERSE,
          (val) => setStockUniverse(normalizeStockUniverse(val)),
          Array.isArray
        ),
        tryRecover<StudyCaseEntry[]>(STORAGE_KEYS.STUDY_CASES, setStudyCases, Array.isArray),
        tryRecover<ThesisEntry[]>(STORAGE_KEYS.THESES, setTheses, Array.isArray),
        tryRecover<ReminderSettings>(
          STORAGE_KEYS.REMINDER,
          (val) => setReminderSettings({ ...DEFAULT_REMINDER_SETTINGS, ...val }),
          (v): v is ReminderSettings => Boolean(v && typeof v === 'object')
        ),
      ]);
    };

    void recoverFromIdb().finally(() => {
      if (!cancelled) {
        didMountStorageRef.current = true;
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // Cross-tab / PWA-vs-browser synchronization so edits in another window never get reverted
  useEffect(() => {
    const handleStorageSync = (e: StorageEvent) => {
      if (!e.key || e.newValue === null) return;
      try {
        const parsed: unknown = JSON.parse(e.newValue);
        switch (e.key) {
          case STORAGE_KEYS.TRADES:
            if (Array.isArray(parsed)) {
              skipNextWriteRef.current.add(STORAGE_KEYS.TRADES);
              setTrades(parsed as TradeRecord[]);
            }
            break;
          case STORAGE_KEYS.BROKER:
            if (parsed && typeof parsed === 'object') {
              skipNextWriteRef.current.add(STORAGE_KEYS.BROKER);
              setBrokerSettings({ ...DEFAULT_BROKER_SETTINGS, ...(parsed as Partial<BrokerSettings>) });
            }
            break;
          case STORAGE_KEYS.ADJUSTMENTS:
            if (Array.isArray(parsed)) {
              skipNextWriteRef.current.add(STORAGE_KEYS.ADJUSTMENTS);
              setAdjustments(parsed as EquityAdjustment[]);
            }
            break;
          case STORAGE_KEYS.AUTO_STAMP_DUTY:
            if (parsed && typeof parsed === 'object') {
              skipNextWriteRef.current.add(STORAGE_KEYS.AUTO_STAMP_DUTY);
              setAutoStampDuty({
                ...DEFAULT_AUTO_STAMP_DUTY,
                ...(parsed as Partial<AutoStampDutyConfig>),
              });
            }
            break;
          case STORAGE_KEYS.REFLECTIONS:
            if (Array.isArray(parsed)) {
              skipNextWriteRef.current.add(STORAGE_KEYS.REFLECTIONS);
              setReflections(parsed as DailyReflection[]);
            }
            break;
          case STORAGE_KEYS.WATCHLISTS:
            if (Array.isArray(parsed)) {
              skipNextWriteRef.current.add(STORAGE_KEYS.WATCHLISTS);
              setDailyWatchlists(normalizeDailyWatchlists(parsed as DailyWatchlist[]));
            }
            break;
          case STORAGE_KEYS.STOCK_UNIVERSE:
            if (Array.isArray(parsed)) {
              skipNextWriteRef.current.add(STORAGE_KEYS.STOCK_UNIVERSE);
              setStockUniverse(normalizeStockUniverse(parsed as StockUniverseCategory[]));
            }
            break;
          case STORAGE_KEYS.STUDY_CASES:
            if (Array.isArray(parsed)) {
              skipNextWriteRef.current.add(STORAGE_KEYS.STUDY_CASES);
              setStudyCases(parsed as StudyCaseEntry[]);
            }
            break;
          case STORAGE_KEYS.THESES:
            if (Array.isArray(parsed)) {
              skipNextWriteRef.current.add(STORAGE_KEYS.THESES);
              setTheses(parsed as ThesisEntry[]);
            }
            break;
          case STORAGE_KEYS.REMINDER:
            if (parsed && typeof parsed === 'object') {
              skipNextWriteRef.current.add(STORAGE_KEYS.REMINDER);
              setReminderSettings({
                ...DEFAULT_REMINDER_SETTINGS,
                ...(parsed as Partial<ReminderSettings>),
              });
            }
            break;
        }
      } catch {
        // ignore malformed cross-tab value
      }
    };

    window.addEventListener('storage', handleStorageSync);
    return () => window.removeEventListener('storage', handleStorageSync);
  }, []);

  const persistDomainKey = useCallback(
    <T,>(key: string, value: T) => {
      if (!didMountStorageRef.current) return;
      if (skipNextWriteRef.current.has(key)) {
        skipNextWriteRef.current.delete(key);
        return;
      }
      const ok = writeStorage(key, value, { mirrorIdb: true });
      if (!ok) {
        showToast(
          tr(
            'Penyimpanan browser hampir penuh — data tetap dicadangkan ke memori perangkat.',
            'Browser storage is nearly full — data is safely mirrored to device storage.'
          )
        );
      }
    },
    [showToast, tr]
  );

  // Persist domain state (with quota recovery & IndexedDB mirroring)
  useEffect(() => {
    persistDomainKey(STORAGE_KEYS.TRADES, trades);
  }, [trades, persistDomainKey]);

  useEffect(() => {
    if (!didMountStorageRef.current) return;
    saveCompactEmitens(emitens, INITIAL_IDX_EMITENS);
  }, [emitens]);

  useEffect(() => {
    persistDomainKey(STORAGE_KEYS.REFLECTIONS, reflections);
  }, [reflections, persistDomainKey]);

  useEffect(() => {
    persistDomainKey(STORAGE_KEYS.WATCHLISTS, dailyWatchlists);
  }, [dailyWatchlists, persistDomainKey]);

  useEffect(() => {
    persistDomainKey(STORAGE_KEYS.STOCK_UNIVERSE, stockUniverse);
  }, [stockUniverse, persistDomainKey]);

  useEffect(() => {
    persistDomainKey(STORAGE_KEYS.STUDY_CASES, studyCases);
  }, [studyCases, persistDomainKey]);

  useEffect(() => {
    persistDomainKey(STORAGE_KEYS.THESES, theses);
  }, [theses, persistDomainKey]);

  useEffect(() => {
    persistDomainKey(STORAGE_KEYS.REMINDER, reminderSettings);
  }, [reminderSettings, persistDomainKey]);

  useEffect(() => {
    persistDomainKey(STORAGE_KEYS.BROKER, brokerSettings);
  }, [brokerSettings, persistDomainKey]);

  useEffect(() => {
    persistDomainKey(STORAGE_KEYS.ADJUSTMENTS, adjustments);
  }, [adjustments, persistDomainKey]);

  useEffect(() => {
    persistDomainKey(STORAGE_KEYS.AUTO_STAMP_DUTY, autoStampDuty);
  }, [autoStampDuty, persistDomainKey]);

  // Compute portfolio summary (synced with deposits, withdrawals, expenses & auto stamp duty)
  const summary = useMemo(
    () =>
      computePortfolio(
        trades,
        emitens,
        brokerSettings.initialCapital,
        adjustments,
        autoStampDuty
      ),
    [trades, emitens, brokerSettings.initialCapital, adjustments, autoStampDuty]
  );

  const heldLotsByTicker = useMemo(() => {
    const map: Record<string, number> = {};
    for (const h of summary.holdings) {
      map[h.ticker] = h.lots;
    }
    return map;
  }, [summary.holdings]);

  const existingTradeTags = useMemo(() => {
    const seen = new Set<string>();
    const result: string[] = [];
    for (const t of trades) {
      for (const tag of t.tags ?? []) {
        const lower = tag.toLowerCase();
        if (!seen.has(lower)) {
          seen.add(lower);
          result.push(tag);
        }
      }
    }
    return result;
  }, [trades]);

  // Sync IDX prices from backend (/api/prices or /api/prices/refresh)
  const syncPricesFromServer = useCallback(
    async (tickersToSync: string[], forceRefresh: boolean, silent = false) => {
      const uniqueTickers = Array.from(
        new Set(tickersToSync.map((t) => t.trim().toUpperCase()).filter((t) => /^[A-Z]{4}$/.test(t)))
      ).slice(0, 60);

      if (uniqueTickers.length === 0) return;

      setIsSyncingPrices(true);
      try {
        const response = forceRefresh
          ? await fetch('/api/prices/refresh', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ tickers: uniqueTickers }),
            })
          : await fetch(`/api/prices?tickers=${encodeURIComponent(uniqueTickers.join(','))}`);

        if (!response.ok) {
          throw new Error('Gagal menghubungi layanan harga');
        }

        const data = (await response.json()) as QuoteApiResponse;
        const quotes = data.quotes ?? {};
        const updatedCount = Object.keys(quotes).length;

        if (updatedCount > 0) {
          setMarketFeedConnected(true);
          setEmitens((prev) =>
            prev.map((em) => {
              const q = quotes[em.ticker];
              if (!q) return em;
              return {
                ...em,
                lastPrice: q.price,
                prevClose: q.prevClose,
                changePct: q.changePct,
                priceUpdatedAt: q.fetchedAt,
                priceSource: q.source,
              };
            })
          );

          const label = `${data.wibDate ?? getWibTodayDateString()} · ${data.wibTime ?? getWibCurrentTimeString()}`;
          setLastPriceSyncLabel(label);
          try {
            window.localStorage.setItem(STORAGE_KEYS.LAST_SYNC_DATE, JSON.stringify(data.wibDate ?? getWibTodayDateString()));
            window.localStorage.setItem(STORAGE_KEYS.LAST_SYNC_LABEL, JSON.stringify(label));
          } catch {
            // ignore
          }
          if (!silent) {
            showToast(`Harga ${updatedCount} emiten JCI'S berhasil diperbarui.`);
          }
        } else {
          setMarketFeedConnected(false);
          if (!silent) {
            showToast('Harga bursa sementara tidak tersedia, menggunakan harga terakhir tersimpan.');
          }
        }
      } catch {
        setMarketFeedConnected(false);
        if (!silent) {
          showToast('Gagal sinkronisasi harga live. Menggunakan data harga terakhir tersimpan.');
        }
      } finally {
        setIsSyncingPrices(false);
      }
    },
    [showToast]
  );

  // Sync ALL 970+ IDX stocks from Yahoo Finance (screener + batch quote) via server-side endpoint
  const syncAllIdxEmitensFromServer = useCallback(
    async (additionalTickers?: string[]) => {
      setIsSyncingPrices(true);
      try {
        const safeAdditional = Array.isArray(additionalTickers) ? additionalTickers : [];
        const extraTickers = Array.from(
          new Set([...emitens.map((e) => e.ticker), ...safeAdditional])
        );
        const response = await fetch('/api/emitens/sync', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ force: true, extraTickers }),
        });

        if (!response.ok) {
          throw new Error("Gagal menyinkronkan seluruh emiten JCI'S");
        }

        const data = (await response.json()) as {
          emitens?: Array<{
            ticker: string;
            name: string;
            price: number;
            prevClose: number;
            changePct: number;
            marketCap?: number;
            board: 'Utama' | 'Pengembangan';
            fetchedAt: string;
            source: 'live' | 'cache';
          }>;
          count?: number;
          wibDate?: string;
          wibTime?: string;
        };

        const synced = data.emitens ?? [];
        if (synced.length > 0) {
          setMarketFeedConnected(true);
          const syncedMap = new Map(synced.map((s) => [s.ticker, s]));
          setEmitens((prev) => {
            const nextMap = new Map<string, Emiten>();
            for (const em of prev) {
              const fresh = syncedMap.get(em.ticker);
              if (fresh) {
                nextMap.set(em.ticker, {
                  ...em,
                  lastPrice: fresh.price,
                  prevClose: fresh.prevClose,
                  changePct: fresh.changePct,
                  marketCap: fresh.marketCap ?? em.marketCap,
                  priceUpdatedAt: fresh.fetchedAt,
                  priceSource: fresh.source,
                });
              } else {
                nextMap.set(em.ticker, em);
              }
            }
            // Add any newly listed IDX tickers not yet in local database
            for (const fresh of synced) {
              if (!nextMap.has(fresh.ticker)) {
                nextMap.set(fresh.ticker, {
                  ticker: fresh.ticker,
                  name: fresh.name,
                  sector: 'Perindustrian',
                  subsector: 'Industri & Jasa',
                  group: 'Independen / Swasta',
                  board: fresh.board,
                  lastPrice: fresh.price,
                  prevClose: fresh.prevClose,
                  changePct: fresh.changePct,
                  marketCap: fresh.marketCap,
                  priceUpdatedAt: fresh.fetchedAt,
                  priceSource: fresh.source,
                });
              }
            }
            return Array.from(nextMap.values()).sort((a, b) => a.ticker.localeCompare(b.ticker));
          });

          const label = `${data.wibDate ?? getWibTodayDateString()} · ${data.wibTime ?? getWibCurrentTimeString()}`;
          setLastPriceSyncLabel(label);
          try {
            window.localStorage.setItem(
              STORAGE_KEYS.LAST_SYNC_DATE,
              JSON.stringify(data.wibDate ?? getWibTodayDateString())
            );
            window.localStorage.setItem(STORAGE_KEYS.LAST_SYNC_LABEL, JSON.stringify(label));
          } catch {
            // ignore
          }
          showToast(
            tr(
              `${synced.length} emiten JCI'S berhasil disinkronkan dari Yahoo Finance.`,
              `${synced.length} JCI'S stocks synced from Yahoo Finance.`
            )
          );
        } else {
          setMarketFeedConnected(false);
          showToast(
            tr(
              "Sinkronisasi seluruh JCI'S sementara tidak tersedia.",
              "Full JCI'S market sync temporarily unavailable."
            )
          );
        }
      } catch {
        setMarketFeedConnected(false);
        showToast(
          tr(
            "Gagal sinkronisasi semua emiten JCI'S. Menggunakan harga tersimpan.",
            "Failed to sync all JCI'S stocks. Using saved quotes."
          )
        );
      } finally {
        setIsSyncingPrices(false);
      }
    },
    [emitens, showToast, tr]
  );

  // Verify live connection to the 10-15m delayed market price source (Yahoo Finance)
  const checkMarketFeedStatus = useCallback(
    async (forceRefresh = false, notify = false) => {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        setMarketFeedConnected(false);
        if (notify) {
          showToast(
            tr(
              'Perangkat sedang offline — tidak terhubung ke sumber data harga terkini.',
              'Device is offline — disconnected from live delayed market feed.'
            )
          );
        }
        return;
      }

      if (notify) setIsCheckingFeed(true);
      try {
        const res = await fetch(`/api/feed-status${forceRefresh ? '?refresh=1' : ''}`, {
          cache: 'no-store',
        });
        if (!res.ok) {
          setMarketFeedConnected(false);
          if (notify) {
            showToast(
              tr(
                'Sinyal data harga terputus dari sumber (delay 10–15 menit).',
                'Market price feed signal disconnected.'
              )
            );
          }
          return;
        }
        const data = (await res.json()) as { connected?: boolean };
        const isConnected = Boolean(data.connected);
        setMarketFeedConnected(isConnected);
        if (notify) {
          showToast(
            isConnected
              ? tr(
                  'Terhubung ke data harga terkini (delay 10–15 menit dari Yahoo Finance).',
                  'Connected to delayed market price feed (10–15 min delay from Yahoo Finance).'
                )
              : tr(
                  'Tidak terhubung ke sumber data harga terkini.',
                  'Disconnected from delayed market price source.'
                )
          );
        }
      } catch {
        setMarketFeedConnected(false);
        if (notify) {
          showToast(
            tr(
              'Gagal terhubung ke sumber data harga terkini.',
              'Failed to connect to delayed market price source.'
            )
          );
        }
      } finally {
        if (notify) setIsCheckingFeed(false);
      }
    },
    [showToast, tr]
  );

  const handleManualCheckMarketFeed = useCallback(() => {
    void checkMarketFeedStatus(true, true);
  }, [checkMarketFeedStatus]);

  // Sync fresh quotes fetched by ChartView (chart meta + right sidebar batch) directly into emitens
  const handleSyncQuotesFromChart = useCallback(
    (
      updates: Record<
        string,
        { price: number; prevClose: number; changePct: number; fetchedAt?: string }
      >
    ) => {
      const keys = Object.keys(updates);
      if (keys.length === 0) return;
      setEmitens((prev) => {
        let changed = false;
        const next = prev.map((em) => {
          const u = updates[em.ticker];
          if (!u || !Number.isFinite(u.price) || u.price <= 0) return em;
          if (
            em.lastPrice === u.price &&
            em.prevClose === u.prevClose &&
            em.changePct === u.changePct
          ) {
            return em;
          }
          changed = true;
          return {
            ...em,
            lastPrice: u.price,
            prevClose: u.prevClose > 0 ? u.prevClose : em.prevClose,
            changePct: u.changePct,
            priceUpdatedAt: u.fetchedAt ?? new Date().toISOString(),
            priceSource: 'live' as const,
          };
        });
        return changed ? next : prev;
      });
    },
    []
  );

  // Check feed connectivity once on authorized mount & when device goes online/offline (no distracting auto-refresh loop)
  const initialFeedCheckedRef = useRef(false);
  useEffect(() => {
    if (authStatus !== 'authorized') return;
    if (!initialFeedCheckedRef.current) {
      initialFeedCheckedRef.current = true;
      void checkMarketFeedStatus(false, false);
    }

    const handleOnline = () => {
      void checkMarketFeedStatus(true, false);
    };
    const handleOffline = () => {
      setMarketFeedConnected(false);
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [authStatus, checkMarketFeedStatus]);

  const handleImportEmitens = useCallback(
    (importedList: Emiten[]) => {
      if (importedList.length === 0) return;
      const existingSet = new Set(emitens.map((e) => e.ticker));
      let addedCount = 0;
      let updatedCount = 0;
      for (const item of importedList) {
        if (existingSet.has(item.ticker)) {
          updatedCount += 1;
        } else {
          addedCount += 1;
        }
      }
      setEmitens((prev) => {
        const map = new Map<string, Emiten>(prev.map((e) => [e.ticker, e]));
        for (const item of importedList) {
          const existing = map.get(item.ticker);
          if (existing) {
            map.set(item.ticker, {
              ...existing,
              name: item.name || existing.name,
              sector: item.sector || existing.sector,
              subsector: item.subsector || existing.subsector,
              board: item.board || existing.board,
            });
          } else {
            map.set(item.ticker, item);
          }
        }
        return Array.from(map.values()).sort((a, b) => a.ticker.localeCompare(b.ticker));
      });
      showToast(
        tr(
          `Impor selesai: ${addedCount} emiten baru ditambahkan, ${updatedCount} diperbarui. Menyinkronkan harga Yahoo Finance...`,
          `Import complete: ${addedCount} new stocks added, ${updatedCount} updated. Syncing Yahoo Finance prices...`
        )
      );
      void syncAllIdxEmitensFromServer(importedList.map((i) => i.ticker));
    },
    [emitens, showToast, syncAllIdxEmitensFromServer, tr]
  );

  // Automatic daily stock price sync on mount & every 30 min check (only when authorized)
  useEffect(() => {
    if (authStatus !== 'authorized' || !brokerSettings.autoUpdatePricesDaily) return;

    const runAutoSync = () => {
      const todayWib = getWibTodayDateString();
      const lastDate = readStorage<string>(STORAGE_KEYS.LAST_SYNC_DATE, '');
      const portfolioTickers = summary.holdings.map((h) => h.ticker);
      const priorityTickers = Array.from(
        new Set([
          ...portfolioTickers,
          'BBCA', 'BBRI', 'BMRI', 'BBNI', 'BRIS', 'ASII', 'TLKM', 'ADRO',
          'ICBP', 'INDF', 'BREN', 'TPIA', 'AMMN', 'ANTM', 'GOTO', 'UNTR',
        ])
      );

      if (lastDate !== todayWib) {
        void syncPricesFromServer(priorityTickers, false, true);
      }
    };

    runAutoSync();
    const interval = window.setInterval(runAutoSync, 30 * 60 * 1000);
    return () => window.clearInterval(interval);
  }, [authStatus, brokerSettings.autoUpdatePricesDaily, summary.holdings, syncPricesFromServer]);

  // Compute daily journal streak & reminder trigger
  const { journalStreak, shouldShowDailyReminder } = useMemo(() => {
    const loggedDates = new Set<string>([
      ...trades.map((t) => t.date),
      ...reflections.map((r) => r.date),
      ...dailyWatchlists.map((w) => w.date),
      ...studyCases.map((s) => s.date),
      ...theses.map((th) => th.date),
    ]);

    const sortedDates = Array.from(loggedDates).sort().reverse();
    let streak = 0;
    if (sortedDates.length > 0) {
      // Count consecutive logged days from the most recent entry
      streak = 1;
      for (let i = 1; i < sortedDates.length; i++) {
        const prevMs = new Date(`${sortedDates[i - 1]}T00:00:00Z`).getTime();
        const currMs = new Date(`${sortedDates[i]}T00:00:00Z`).getTime();
        const diffDays = Math.round((prevMs - currMs) / (24 * 60 * 60 * 1000));
        if (diffDays <= 3) {
          // Allow weekend gap (Fri -> Mon = 3 days) for stock trading days
          streak += 1;
        } else {
          break;
        }
      }
    }

    const todayWib = getWibTodayDateString();
    const nowTimeWib = getWibCurrentTimeString();
    const weekdayShort = new Intl.DateTimeFormat('en-US', {
      timeZone: 'Asia/Jakarta',
      weekday: 'short',
    }).format(new Date());
    const dayMap: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
    const todayDayNum = dayMap[weekdayShort] ?? 1;

    const alreadyLoggedToday = loggedDates.has(todayWib);
    const isScheduledDay = reminderSettings.days.includes(todayDayNum);
    const isPastReminderTime = nowTimeWib >= reminderSettings.timeWib;
    const isDismissedToday = reminderSettings.lastDismissedDate === todayWib;

    const showReminder =
      reminderSettings.enabled &&
      isScheduledDay &&
      isPastReminderTime &&
      !alreadyLoggedToday &&
      !isDismissedToday;

    return { journalStreak: streak, shouldShowDailyReminder: showReminder };
  }, [trades, reflections, dailyWatchlists, studyCases, theses, reminderSettings]);

  // Fire optional daily browser notification once per day when due (only when authorized)
  useEffect(() => {
    if (authStatus !== 'authorized' || !shouldShowDailyReminder || !reminderSettings.browserNotifications) return;
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    if (Notification.permission !== 'granted') return;

    const todayWib = getWibTodayDateString();
    const lastNotif = readStorage<string>(STORAGE_KEYS.LAST_NOTIF_DATE, '');
    if (lastNotif === todayWib) return;

    new Notification('Pengingat Jurnal Trading — Matomemasu', {
      body: 'Waktunya recap transaksi beli/jual dan refleksi pasar saham hari ini.',
    });
    try {
      window.localStorage.setItem(STORAGE_KEYS.LAST_NOTIF_DATE, JSON.stringify(todayWib));
    } catch {
      // ignore
    }
  }, [authStatus, shouldShowDailyReminder, reminderSettings.browserNotifications]);

  // Handlers (persist immediately & synchronously alongside state update so reload never drops edits)
  const handleSaveTrade = (tradeData: Omit<TradeRecord, 'id'>, existingId?: string) => {
    if (existingId) {
      setTrades((prev) => {
        const next = prev.map((t) => (t.id === existingId ? { ...tradeData, id: existingId } : t));
        writeStorage(STORAGE_KEYS.TRADES, next, { mirrorIdb: true });
        return next;
      });
      showToast(`Transaksi ${tradeData.ticker} diperbarui.`);
    } else {
      const newTrade: TradeRecord = {
        ...tradeData,
        id: `trd-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      };
      setTrades((prev) => {
        const next = [...prev, newTrade];
        writeStorage(STORAGE_KEYS.TRADES, next, { mirrorIdb: true });
        return next;
      });
      // Ensure ticker exists in emiten DB
      setEmitens((prev) => {
        if (prev.some((e) => e.ticker === tradeData.ticker)) return prev;
        return [
          ...prev,
          {
            ticker: tradeData.ticker,
            name: `${tradeData.ticker} Tbk`,
            sector: 'Keuangan',
            subsector: 'Lainnya',
            group: 'Independen / Swasta',
            board: 'Utama',
            lastPrice: tradeData.price,
            prevClose: tradeData.price,
            changePct: 0,
            priceSource: 'manual',
            isCustom: true,
          },
        ];
      });
      showToast(`${tradeData.action} ${tradeData.lots} lot ${tradeData.ticker} berhasil dicatat.`);
    }
  };

  const handleDeleteTrade = (id: string) => {
    setTrades((prev) => {
      const next = prev.filter((t) => t.id !== id);
      writeStorage(STORAGE_KEYS.TRADES, next, { mirrorIdb: true });
      return next;
    });
    showToast('Catatan transaksi dihapus.');
  };

  const handleSaveEmiten = (emiten: Emiten) => {
    setEmitens((prev) => {
      const exists = prev.some((e) => e.ticker === emiten.ticker);
      if (exists) {
        return prev.map((e) => (e.ticker === emiten.ticker ? emiten : e));
      }
      return [emiten, ...prev];
    });
    showToast(`Data emiten ${emiten.ticker} disimpan.`);
  };

  const handleSaveReflection = (refData: Omit<DailyReflection, 'id' | 'createdAt'>) => {
    const next: DailyReflection = {
      ...refData,
      id: `ref-${Date.now()}`,
      createdAt: new Date().toISOString(),
    };
    setReflections((prev) => [next, ...prev]);
    showToast('Refleksi harian disimpan. Disiplin jurnal terjaga!');
  };

  const handleDeleteReflection = (id: string) => {
    setReflections((prev) => prev.filter((r) => r.id !== id));
  };

  const formatWatchlistCategoryLabel = useCallback(
    (category: WatchlistCategory) => normalizeWatchlistCategory(category),
    []
  );

  const handleSyncTickerPriority = useCallback(
    (ticker: string, category: WatchlistCategory, preferredWatchlistDate?: string) => {
      const cleanTicker = ticker.trim().toUpperCase();
      if (!cleanTicker) return;
      const now = new Date().toISOString();

      const existsInWatchlist = dailyWatchlists.some((w) =>
        w.items.some((item) => item.ticker.trim().toUpperCase() === cleanTicker)
      );
      const existsInUniverse = stockUniverse.some((cat) =>
        cat.items.some((item) => item.ticker.trim().toUpperCase() === cleanTicker)
      );

      if (existsInWatchlist) {
        setDailyWatchlists((prev) =>
          prev.map((w) => {
            const hasTicker = w.items.some(
              (item) => item.ticker.trim().toUpperCase() === cleanTicker
            );
            if (!hasTicker) return w;
            return {
              ...w,
              updatedAt: now,
              items: w.items.map((item) =>
                item.ticker.trim().toUpperCase() === cleanTicker
                  ? { ...item, category, updatedAt: now }
                  : item
              ),
            };
          })
        );
      }

      if (existsInUniverse) {
        setStockUniverse((prev) =>
          prev.map((cat) => {
            const hasTicker = cat.items.some(
              (item) => item.ticker.trim().toUpperCase() === cleanTicker
            );
            if (!hasTicker) return cat;
            return {
              ...cat,
              updatedAt: now,
              items: cat.items.map((item) =>
                item.ticker.trim().toUpperCase() === cleanTicker
                  ? { ...item, category, updatedAt: now }
                  : item
              ),
            };
          })
        );
      }

      const catLabel = formatWatchlistCategoryLabel(category);

      if (!existsInWatchlist && !existsInUniverse) {
        const targetDate = preferredWatchlistDate || getWibTodayDateString();
        setDailyWatchlists((prev) => {
          const newItem = {
            id: `wl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            ticker: cleanTicker,
            category,
            note: '',
            createdAt: now,
            updatedAt: now,
          };
          const hasDate = prev.some((w) => w.date === targetDate);
          if (hasDate) {
            return prev.map((w) =>
              w.date === targetDate
                ? { ...w, items: [newItem, ...w.items], updatedAt: now }
                : w
            );
          }
          return [{ date: targetDate, items: [newItem], updatedAt: now }, ...prev];
        });
        showToast(
          tr(
            `${cleanTicker} disimpan ke Watchlist ${targetDate} (${catLabel}).`,
            `${cleanTicker} saved to Watchlist ${targetDate} (${catLabel}).`
          )
        );
        return;
      }

      showToast(
        tr(
          `Prioritas ${cleanTicker} disinkronkan ke ${catLabel}.`,
          `${cleanTicker} priority synced to ${catLabel}.`
        )
      );
    },
    [dailyWatchlists, stockUniverse, formatWatchlistCategoryLabel, showToast, tr]
  );

  const handleAddWatchlistItem = (
    date: string,
    ticker: string,
    category: WatchlistCategory,
    note: string
  ) => {
    const cleanTicker = ticker.trim().toUpperCase();
    if (!cleanTicker) return;
    const now = new Date().toISOString();
    const targetList = dailyWatchlists.find((w) => w.date === date);
    const wasExisting = Boolean(
      targetList?.items.some((i) => i.ticker.trim().toUpperCase() === cleanTicker)
    );
    setDailyWatchlists((prev) => {
      const exists = prev.some((w) => w.date === date);
      const nextWatchlists = exists
        ? prev.map((w) => {
            if (w.date !== date) {
              const hasTickerOtherDate = w.items.some(
                (i) => i.ticker.trim().toUpperCase() === cleanTicker
              );
              if (!hasTickerOtherDate) return w;
              return {
                ...w,
                updatedAt: now,
                items: w.items.map((item) =>
                  item.ticker.trim().toUpperCase() === cleanTicker
                    ? { ...item, category, updatedAt: now }
                    : item
                ),
              };
            }
            const existingItem = w.items.find(
              (i) => i.ticker.trim().toUpperCase() === cleanTicker
            );
            if (existingItem) {
              return {
                ...w,
                updatedAt: now,
                items: w.items.map((item) =>
                  item.id === existingItem.id
                    ? {
                        ...item,
                        ticker: cleanTicker,
                        category,
                        note: note !== '' ? note : item.note,
                        updatedAt: now,
                      }
                    : item
                ),
              };
            }
            const newItem = {
              id: `wl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              ticker: cleanTicker,
              category,
              note,
              createdAt: now,
              updatedAt: now,
            };
            return {
              ...w,
              items: [newItem, ...w.items],
              updatedAt: now,
            };
          })
        : [
            {
              date,
              items: [
                {
                  id: `wl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                  ticker: cleanTicker,
                  category,
                  note,
                  createdAt: now,
                  updatedAt: now,
                },
              ],
              updatedAt: now,
            },
            ...prev.map((w) => {
              const hasTickerOtherDate = w.items.some(
                (i) => i.ticker.trim().toUpperCase() === cleanTicker
              );
              if (!hasTickerOtherDate) return w;
              return {
                ...w,
                updatedAt: now,
                items: w.items.map((item) =>
                  item.ticker.trim().toUpperCase() === cleanTicker
                    ? { ...item, category, updatedAt: now }
                    : item
                ),
              };
            }),
          ];
      return nextWatchlists;
    });
    // Also keep matching Stockverse entries synchronized with the selected priority
    setStockUniverse((prev) =>
      prev.map((cat) => {
        const hasTicker = cat.items.some((i) => i.ticker.trim().toUpperCase() === cleanTicker);
        if (!hasTicker) return cat;
        return {
          ...cat,
          updatedAt: now,
          items: cat.items.map((item) =>
            item.ticker.trim().toUpperCase() === cleanTicker
              ? { ...item, category, updatedAt: now }
              : item
          ),
        };
      })
    );
    const catLabel = formatWatchlistCategoryLabel(category);
    showToast(
      wasExisting
        ? tr(
            `${cleanTicker} di watchlist ${date} diperbarui ke ${catLabel}.`,
            `${cleanTicker} in ${date} watchlist updated to ${catLabel}.`
          )
        : tr(
            `${cleanTicker} ditambahkan ke watchlist ${date} (${catLabel}).`,
            `${cleanTicker} added to ${date} watchlist (${catLabel}).`
          )
    );
  };

  const handleUpdateWatchlistItem = (
    date: string,
    itemId: string,
    updates: { category?: WatchlistCategory; note?: string }
  ) => {
    const now = new Date().toISOString();
    const matchedItem = dailyWatchlists
      .find((w) => w.date === date)
      ?.items.find((i) => i.id === itemId);
    const cleanTicker = matchedItem?.ticker?.trim().toUpperCase() ?? '';
    setDailyWatchlists((prev) =>
      prev.map((w) => {
        if (w.date === date) {
          return {
            ...w,
            updatedAt: now,
            items: w.items.map((item) =>
              item.id === itemId ? { ...item, ...updates, updatedAt: now } : item
            ),
          };
        }
        if (updates.category && cleanTicker) {
          const hasTicker = w.items.some((i) => i.ticker.trim().toUpperCase() === cleanTicker);
          if (!hasTicker) return w;
          return {
            ...w,
            updatedAt: now,
            items: w.items.map((item) =>
              item.ticker.trim().toUpperCase() === cleanTicker
                ? { ...item, category: updates.category!, updatedAt: now }
                : item
            ),
          };
        }
        return w;
      })
    );
    if (updates.category && cleanTicker) {
      setStockUniverse((prev) =>
        prev.map((cat) => {
          const hasTicker = cat.items.some((i) => i.ticker.trim().toUpperCase() === cleanTicker);
          if (!hasTicker) return cat;
          return {
            ...cat,
            updatedAt: now,
            items: cat.items.map((item) =>
              item.ticker.trim().toUpperCase() === cleanTicker
                ? { ...item, category: updates.category!, updatedAt: now }
                : item
            ),
          };
        })
      );
    }
    if (updates.category) {
      const catLabel = formatWatchlistCategoryLabel(updates.category);
      showToast(
        cleanTicker
          ? tr(
              `Prioritas ${cleanTicker} disinkronkan ke ${catLabel}.`,
              `${cleanTicker} priority synced to ${catLabel}.`
            )
          : tr(`Prioritas diubah ke ${catLabel}.`, `Priority changed to ${catLabel}.`)
      );
    }
  };

  const handleDeleteWatchlistItem = (date: string, itemId: string) => {
    const now = new Date().toISOString();
    setDailyWatchlists((prev) =>
      prev.map((w) =>
        w.date === date
          ? {
              ...w,
              updatedAt: now,
              items: w.items.filter((item) => item.id !== itemId),
            }
          : w
      )
    );
    showToast(tr('Emiten dihapus dari Watchlist Harian.', 'Stock removed from Daily Watchlist.'));
  };

  const handleSaveUniverseCategory = (
    data: { name: string; description: string; color: UniverseColor },
    existingId?: string
  ): string => {
    const now = new Date().toISOString();
    if (existingId) {
      setStockUniverse((prev) =>
        prev.map((cat) => (cat.id === existingId ? { ...cat, ...data, updatedAt: now } : cat))
      );
      showToast(
        tr(`Kategori "${data.name}" diperbarui.`, `Category "${data.name}" updated.`)
      );
      return existingId;
    }
    const newId = `uni-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const next: StockUniverseCategory = {
      id: newId,
      name: data.name,
      description: data.description,
      color: data.color,
      items: [],
      createdAt: now,
      updatedAt: now,
    };
    setStockUniverse((prev) => [...prev, next]);
    showToast(
      tr(`Kategori universe "${data.name}" dibuat.`, `Universe category "${data.name}" created.`)
    );
    return newId;
  };

  const handleDuplicateUniverseCategory = (
    sourceCategoryId: string,
    overrides?: { name?: string; description?: string; color?: UniverseColor }
  ): string | null => {
    const source = stockUniverse.find((cat) => cat.id === sourceCategoryId);
    if (!source) return null;

    const now = new Date().toISOString();
    const newId = `uni-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

    let nextName = overrides?.name?.trim();
    if (!nextName) {
      const existingNames = new Set(stockUniverse.map((c) => c.name.trim().toLowerCase()));
      const baseLabel = `${source.name} (${tr('Salinan', 'Copy')})`;
      if (!existingNames.has(baseLabel.toLowerCase())) {
        nextName = baseLabel;
      } else {
        let idx = 2;
        while (existingNames.has(`${source.name} (${tr('Salinan', 'Copy')} ${idx})`.toLowerCase())) {
          idx += 1;
        }
        nextName = `${source.name} (${tr('Salinan', 'Copy')} ${idx})`;
      }
    }

    const copiedItems: WatchlistItem[] = source.items.map((item, idx) => ({
      ...item,
      id: `uitem-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
    }));

    const duplicated: StockUniverseCategory = {
      id: newId,
      name: nextName,
      description:
        overrides?.description !== undefined ? overrides.description.trim() : source.description,
      color: overrides?.color ?? source.color,
      items: copiedItems,
      createdAt: now,
      updatedAt: now,
    };

    setStockUniverse((prev) => {
      const sourceIdx = prev.findIndex((c) => c.id === sourceCategoryId);
      if (sourceIdx === -1) return [...prev, duplicated];
      const next = [...prev];
      next.splice(sourceIdx + 1, 0, duplicated);
      return next;
    });

    showToast(
      tr(
        `Kategori "${source.name}" disalin menjadi "${nextName}" (${copiedItems.length} emiten).`,
        `Category "${source.name}" duplicated as "${nextName}" (${copiedItems.length} stocks).`
      )
    );
    return newId;
  };

  const handleDeleteUniverseCategory = (categoryId: string) => {
    setStockUniverse((prev) => prev.filter((c) => c.id !== categoryId));
    showToast(tr('Kategori universe dihapus.', 'Universe category deleted.'));
  };

  const handleAddUniverseItem = (
    categoryId: string,
    ticker: string,
    category: WatchlistCategory,
    note: string
  ) => {
    const cleanTicker = ticker.trim().toUpperCase();
    if (!cleanTicker) return;
    const now = new Date().toISOString();
    const targetCat = stockUniverse.find((cat) => cat.id === categoryId);
    const wasExisting = Boolean(
      targetCat?.items.some((i) => i.ticker.trim().toUpperCase() === cleanTicker)
    );
    setStockUniverse((prev) =>
      prev.map((cat) => {
        if (cat.id !== categoryId) {
          const hasTickerOtherCat = cat.items.some(
            (i) => i.ticker.trim().toUpperCase() === cleanTicker
          );
          if (!hasTickerOtherCat) return cat;
          return {
            ...cat,
            updatedAt: now,
            items: cat.items.map((item) =>
              item.ticker.trim().toUpperCase() === cleanTicker
                ? { ...item, category, updatedAt: now }
                : item
            ),
          };
        }
        const existingItem = cat.items.find(
          (i) => i.ticker.trim().toUpperCase() === cleanTicker
        );
        if (existingItem) {
          return {
            ...cat,
            updatedAt: now,
            items: cat.items.map((item) =>
              item.id === existingItem.id
                ? {
                    ...item,
                    ticker: cleanTicker,
                    category,
                    note: note !== '' ? note : item.note,
                    updatedAt: now,
                  }
                : item
            ),
          };
        }
        const newItem = {
          id: `ui-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          ticker: cleanTicker,
          category,
          note,
          createdAt: now,
          updatedAt: now,
        };
        return {
          ...cat,
          updatedAt: now,
          items: [newItem, ...cat.items],
        };
      })
    );
    // Keep matching Watchlist Harian entries synchronized with the selected priority
    setDailyWatchlists((prev) =>
      prev.map((w) => {
        const hasTicker = w.items.some((i) => i.ticker.trim().toUpperCase() === cleanTicker);
        if (!hasTicker) return w;
        return {
          ...w,
          updatedAt: now,
          items: w.items.map((item) =>
            item.ticker.trim().toUpperCase() === cleanTicker
              ? { ...item, category, updatedAt: now }
              : item
          ),
        };
      })
    );
    const catLabel = formatWatchlistCategoryLabel(category);
    showToast(
      wasExisting
        ? tr(
            `${cleanTicker} di Stockverse diperbarui ke ${catLabel}.`,
            `${cleanTicker} in Stockverse updated to ${catLabel}.`
          )
        : tr(
            `${cleanTicker} ditambahkan ke Stockverse (${catLabel}).`,
            `${cleanTicker} added to Stockverse (${catLabel}).`
          )
    );
  };

  const handleUpdateUniverseItem = (
    categoryId: string,
    itemId: string,
    updates: { category?: WatchlistCategory; note?: string }
  ) => {
    const now = new Date().toISOString();
    const matchedItem = stockUniverse
      .find((cat) => cat.id === categoryId)
      ?.items.find((i) => i.id === itemId);
    const cleanTicker = matchedItem?.ticker?.trim().toUpperCase() ?? '';
    setStockUniverse((prev) =>
      prev.map((cat) => {
        if (cat.id === categoryId) {
          return {
            ...cat,
            updatedAt: now,
            items: cat.items.map((item) =>
              item.id === itemId ? { ...item, ...updates, updatedAt: now } : item
            ),
          };
        }
        if (updates.category && cleanTicker) {
          const hasTicker = cat.items.some((i) => i.ticker.trim().toUpperCase() === cleanTicker);
          if (!hasTicker) return cat;
          return {
            ...cat,
            updatedAt: now,
            items: cat.items.map((item) =>
              item.ticker.trim().toUpperCase() === cleanTicker
                ? { ...item, category: updates.category!, updatedAt: now }
                : item
            ),
          };
        }
        return cat;
      })
    );
    if (updates.category && cleanTicker) {
      setDailyWatchlists((prev) =>
        prev.map((w) => {
          const hasTicker = w.items.some((i) => i.ticker.trim().toUpperCase() === cleanTicker);
          if (!hasTicker) return w;
          return {
            ...w,
            updatedAt: now,
            items: w.items.map((item) =>
              item.ticker.trim().toUpperCase() === cleanTicker
                ? { ...item, category: updates.category!, updatedAt: now }
                : item
            ),
          };
        })
      );
    }
    if (updates.category) {
      const catLabel = formatWatchlistCategoryLabel(updates.category);
      showToast(
        cleanTicker
          ? tr(
              `Prioritas ${cleanTicker} disinkronkan ke ${catLabel}.`,
              `${cleanTicker} priority synced to ${catLabel}.`
            )
          : tr(`Prioritas diubah ke ${catLabel}.`, `Priority changed to ${catLabel}.`)
      );
    }
  };

  const handleDeleteUniverseItem = (categoryId: string, itemId: string) => {
    const now = new Date().toISOString();
    setStockUniverse((prev) =>
      prev.map((cat) =>
        cat.id === categoryId
          ? {
              ...cat,
              updatedAt: now,
              items: cat.items.filter((item) => item.id !== itemId),
            }
          : cat
      )
    );
    showToast(tr('Emiten dihapus dari Stockverse.', 'Stock removed from Stockverse.'));
  };

  const handleSaveStudyCase = (
    entry: Omit<StudyCaseEntry, 'id' | 'createdAt' | 'updatedAt'>,
    existingId?: string
  ) => {
    const now = new Date().toISOString();
    const normalizedTickers = Array.from(
      new Set(
        [...(entry.tickers ?? []), entry.ticker]
          .map((t) => t.trim().toUpperCase())
          .filter(Boolean)
      )
    );
    const primaryTicker = normalizedTickers[0] ?? entry.ticker.trim().toUpperCase();
    const normalizedEntry: Omit<StudyCaseEntry, 'id' | 'createdAt' | 'updatedAt'> = {
      ...entry,
      ticker: primaryTicker,
      tickers: normalizedTickers,
    };
    const tickerLabel = normalizedTickers.join(', ') || primaryTicker;
    if (existingId) {
      setStudyCases((prev) =>
        prev.map((s) => (s.id === existingId ? { ...s, ...normalizedEntry, updatedAt: now } : s))
      );
      showToast(
        tr(`Study case ${tickerLabel} diperbarui.`, `${tickerLabel} study case updated.`)
      );
    } else {
      const next: StudyCaseEntry = {
        ...normalizedEntry,
        id: `sc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        createdAt: now,
        updatedAt: now,
      };
      setStudyCases((prev) => [next, ...prev]);
      showToast(tr(`Study case ${tickerLabel} disimpan.`, `${tickerLabel} study case saved.`));
    }
  };

  const handleDeleteStudyCase = (id: string) => {
    setStudyCases((prev) => prev.filter((s) => s.id !== id));
    showToast(tr('Study case dihapus.', 'Study case deleted.'));
  };

  const handleSaveThesis = (
    entry: Omit<ThesisEntry, 'id' | 'createdAt' | 'updatedAt'>,
    existingId?: string
  ) => {
    const now = new Date().toISOString();
    const normalizedTickers = Array.from(
      new Set(entry.tickers.map((t) => t.trim().toUpperCase()).filter(Boolean))
    );
    const normalizedEntry: Omit<ThesisEntry, 'id' | 'createdAt' | 'updatedAt'> = {
      ...entry,
      tickers: normalizedTickers,
    };
    const tickerLabel = normalizedTickers.join(', ');
    if (existingId) {
      setTheses((prev) =>
        prev.map((th) => (th.id === existingId ? { ...th, ...normalizedEntry, updatedAt: now } : th))
      );
      showToast(
        tickerLabel
          ? tr(`Thesis ${tickerLabel} diperbarui.`, `${tickerLabel} thesis updated.`)
          : tr('Thesis diperbarui.', 'Thesis updated.')
      );
    } else {
      const next: ThesisEntry = {
        ...normalizedEntry,
        id: `th-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        createdAt: now,
        updatedAt: now,
      };
      setTheses((prev) => [next, ...prev]);
      showToast(
        tickerLabel
          ? tr(`Thesis ${tickerLabel} disimpan.`, `${tickerLabel} thesis saved.`)
          : tr('Thesis disimpan.', 'Thesis saved.')
      );
    }
  };

  const handleDeleteThesis = (id: string) => {
    setTheses((prev) => prev.filter((th) => th.id !== id));
    showToast(tr('Thesis dihapus.', 'Thesis deleted.'));
  };

  const openNewTradeModal = (ticker?: string, action?: TradeAction) => {
    setEditingTrade(null);
    setPresetTicker(ticker);
    setPresetAction(action);
    setTradeModalOpen(true);
  };

  const openEditTradeModal = (trade: TradeRecord) => {
    setEditingTrade(trade);
    setPresetTicker(undefined);
    setPresetAction(undefined);
    setTradeModalOpen(true);
  };

  const handleUpdateBrokerSettings = (
    next: BrokerSettings,
    applyToExistingTrades: boolean
  ) => {
    writeStorage(STORAGE_KEYS.BROKER, next, { mirrorIdb: true });
    setBrokerSettings(next);
    if (applyToExistingTrades) {
      setTrades((prev) => {
        const updated = prev.map((t) => ({
          ...t,
          feePct: t.action === 'BELI' ? next.buyFeePct : next.sellFeePct,
        }));
        writeStorage(STORAGE_KEYS.TRADES, updated, { mirrorIdb: true });
        return updated;
      });
      showToast(
        tr(
          `Fee diperbarui (${next.buyFeePct}% beli / ${next.sellFeePct}% jual) & diterapkan ke seluruh transaksi.`,
          `Fees updated (${next.buyFeePct}% buy / ${next.sellFeePct}% sell) & applied to all trades.`
        )
      );
    } else {
      showToast(
        tr(
          `Pengaturan sekuritas diperbarui (${next.buyFeePct}% beli / ${next.sellFeePct}% jual).`,
          `Broker settings updated (${next.buyFeePct}% buy / ${next.sellFeePct}% sell).`
        )
      );
    }
  };

  const handleSaveAdjustment = (
    data: Omit<EquityAdjustment, 'id'>,
    existingId?: string
  ) => {
    if (existingId) {
      setAdjustments((prev) => {
        const next = prev.map((item) => (item.id === existingId ? { ...data, id: existingId } : item));
        writeStorage(STORAGE_KEYS.ADJUSTMENTS, next, { mirrorIdb: true });
        return next;
      });
      showToast(tr('Catatan penyesuaian diperbarui & disinkronkan ke ekuitas.', 'Adjustment updated & synced to equity.'));
    } else {
      const nextItem: EquityAdjustment = {
        ...data,
        id: `adj-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      };
      setAdjustments((prev) => {
        const next = [nextItem, ...prev];
        writeStorage(STORAGE_KEYS.ADJUSTMENTS, next, { mirrorIdb: true });
        return next;
      });
      const actionLabel =
        data.type === 'DEPOSIT'
          ? 'Deposit'
          : data.type === 'WITHDRAW'
            ? 'Withdraw'
            : tr('Pengeluaran', 'Expense');
      showToast(
        tr(
          `${actionLabel} berhasil dicatat & disinkronkan ke ekuitas.`,
          `${actionLabel} recorded & synced to equity.`
        )
      );
    }
  };

  const handleDeleteAdjustment = (id: string) => {
    setAdjustments((prev) => {
      const next = prev.filter((item) => item.id !== id);
      writeStorage(STORAGE_KEYS.ADJUSTMENTS, next, { mirrorIdb: true });
      return next;
    });
    showToast(tr('Catatan penyesuaian dihapus & ekuitas diperbarui.', 'Adjustment deleted & equity updated.'));
  };

  const handleUpdateAutoStampDuty = (config: AutoStampDutyConfig) => {
    writeStorage(STORAGE_KEYS.AUTO_STAMP_DUTY, config, { mirrorIdb: true });
    setAutoStampDuty(config);
    showToast(
      config.enabled
        ? tr(
            `Bea materai otomatis aktif (Rp ${config.feeAmount.toLocaleString('id-ID')} untuk transaksi > Rp ${config.thresholdAmount.toLocaleString('id-ID')}).`,
            `Auto stamp duty enabled (Rp ${config.feeAmount.toLocaleString('id-ID')} for trades > Rp ${config.thresholdAmount.toLocaleString('id-ID')}).`
          )
        : tr('Aturan bea materai otomatis dinonaktifkan.', 'Auto stamp duty disabled.')
    );
  };

  const handleUpdateInitialCapital = (newInitialCapital: number) => {
    const normalized = Math.max(0, Math.round(newInitialCapital));
    setBrokerSettings((prev) => {
      const next = { ...prev, initialCapital: normalized };
      writeStorage(STORAGE_KEYS.BROKER, next, { mirrorIdb: true });
      return next;
    });
    showToast(
      tr(
        `Modal awal RDN diperbarui menjadi Rp ${normalized.toLocaleString('id-ID')}.`,
        `Initial RDN capital updated to Rp ${normalized.toLocaleString('id-ID')}.`
      )
    );
  };

  const handleResetAdjustmentsOnly = () => {
    writeStorage(STORAGE_KEYS.ADJUSTMENTS, [], { mirrorIdb: true });
    setAdjustments([]);
    showToast(tr('Riwayat penyesuaian ekuitas berhasil dikosongkan.', 'Adjustment history cleared.'));
  };

  const handleResetEquityToAmount = (newInitialCapital: number) => {
    const normalized = Math.max(0, Math.round(newInitialCapital));
    writeStorage(STORAGE_KEYS.ADJUSTMENTS, [], { mirrorIdb: true });
    setAdjustments([]);
    setBrokerSettings((prev) => {
      const next = { ...prev, initialCapital: normalized };
      writeStorage(STORAGE_KEYS.BROKER, next, { mirrorIdb: true });
      return next;
    });
    showToast(
      tr(
        `Ekuitas direset ke modal awal Rp ${normalized.toLocaleString('id-ID')}.`,
        `Equity reset to initial capital Rp ${normalized.toLocaleString('id-ID')}.`
      )
    );
  };

  const handleResetAllAdjustmentsAndRules = () => {
    writeStorage(STORAGE_KEYS.ADJUSTMENTS, [], { mirrorIdb: true });
    writeStorage(STORAGE_KEYS.AUTO_STAMP_DUTY, DEFAULT_AUTO_STAMP_DUTY, { mirrorIdb: true });
    setAdjustments([]);
    setAutoStampDuty(DEFAULT_AUTO_STAMP_DUTY);
    setBrokerSettings((prev) => {
      const next = { ...prev, initialCapital: DEFAULT_BROKER_SETTINGS.initialCapital };
      writeStorage(STORAGE_KEYS.BROKER, next, { mirrorIdb: true });
      return next;
    });
    showToast(
      tr(
        'Penyesuaian, modal awal, dan aturan bea materai dikembalikan ke pengaturan awal.',
        'Adjustments, initial capital, and stamp duty rules restored to defaults.'
      )
    );
  };

  const handleResetToSampleData = () => {
    setTrades(INITIAL_SAMPLE_TRADES);
    setReflections(INITIAL_DAILY_REFLECTIONS);
    setDailyWatchlists(INITIAL_DAILY_WATCHLISTS);
    setStockUniverse(INITIAL_STOCK_UNIVERSE);
    setStudyCases(INITIAL_STUDY_CASES);
    setTheses([]);
    setAdjustments(INITIAL_EQUITY_ADJUSTMENTS);
    setAutoStampDuty(DEFAULT_AUTO_STAMP_DUTY);
    showToast(
      tr('Data sampel saham Indonesia dimuat ulang.', 'Indonesian stock sample data restored.')
    );
  };

  const handleClearAllTrades = () => {
    setTrades([]);
    setReflections([]);
    setDailyWatchlists([]);
    setStockUniverse([]);
    setStudyCases([]);
    setTheses([]);
    showToast(
      tr('Jurnal dikosongkan. Siap mencatat transaksi baru.', 'Journal cleared. Ready for new trades.')
    );
  };

  const isDriveConnected = Boolean(driveUser && driveHasToken);

  // Enforce private Google Sign-In gate before rendering any workspace UI or data
  if (authStatus !== 'authorized') {
    return (
      <>
        <PrivateAuthGate
          status={authStatus}
          userEmail={driveUser?.email ?? null}
          errorMessage={authError}
          isSigningIn={isAccountSigningIn}
          isDark={isDark}
          onToggleTheme={() => applyThemeWithTransition(!isDark)}
          onSignIn={() => void handleAccountSignIn()}
          onSwitchAccount={() => void handleSwitchAccount()}
        />
        <OfflineIndicator />
      </>
    );
  }

  return (
    <>
      {isHomeView && (
        <div key="home" className="animate-page-pop">
          <HomeView
            isDark={isDark}
            onToggleTheme={() => applyThemeWithTransition(!isDark)}
            onNavigate={(tab) => setActiveTab(tab)}
            isDriveConnected={isDriveConnected}
            driveUserEmail={driveUser?.email ?? null}
            onOpenDriveSync={() => setDriveModalOpen(true)}
            stats={{
              emitenCount: emitens.length,
              tradeCount: trades.length,
              watchlistCount: dailyWatchlists.length,
              stockverseCount: stockUniverse.length,
            }}
          />
        </div>
      )}

      {(workspaceMounted || !isHomeView) && (
        <div
          className={
            isHomeView
              ? 'hidden'
              : 'app-brand-bg min-h-screen text-slate-900 dark:text-slate-100'
          }
          aria-hidden={isHomeView}
        >
          <div className="flex min-h-screen">
        {/* Desktop Sidebar (248px expanded / 68px icon-only rail) */}
        <aside
          className={`app-chrome-sidebar sticky top-0 z-40 hidden h-screen shrink-0 flex-col justify-between border-r border-[#5B21B6]/22 backdrop-blur-md transition-[width] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] lg:flex dark:border-[#5B21B6]/30 ${
            sidebarCollapsed ? 'w-[68px]' : 'w-[248px]'
          }`}
        >
          <div>
            {/* Brand Wordmark + Collapse/Expand Icon */}
            <div
              className={`flex h-16 items-center border-b border-[#5B21B6]/18 transition-[padding] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] dark:border-[#5B21B6]/25 ${
                sidebarCollapsed ? 'justify-center px-2' : 'justify-between px-4 pl-5'
              }`}
            >
              <button
                type="button"
                onClick={() => setActiveTab('home')}
                tabIndex={sidebarCollapsed ? -1 : 0}
                aria-hidden={sidebarCollapsed}
                className={`group inline-flex items-center gap-2.5 overflow-hidden text-left whitespace-nowrap transition-all duration-[250ms] ease-[cubic-bezier(0.16,1,0.3,1)] ${
                  sidebarCollapsed
                    ? 'pointer-events-none max-w-0 -translate-x-2 opacity-0'
                    : 'max-w-[172px] translate-x-0 opacity-100'
                }`}
              >
                <span className="transition-transform duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-[1.08]">
                  <BrandLogo size="md" />
                </span>
                <span className="text-base font-bold tracking-tight text-[#5B21B6] transition-transform duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] origin-left group-hover:scale-[1.03] dark:text-white">
                  Matomemasu
                </span>
              </button>
              <button
                type="button"
                onClick={() => setSidebarCollapsed((prev) => !prev)}
                title={
                  sidebarCollapsed
                    ? tr('Perluas menu samping', 'Expand sidebar')
                    : tr('Ciutkan menu (hanya ikon)', 'Collapse sidebar (icons only)')
                }
                aria-label={
                  sidebarCollapsed
                    ? tr('Perluas menu samping', 'Expand sidebar')
                    : tr('Ciutkan menu (hanya ikon)', 'Collapse sidebar (icons only)')
                }
                aria-expanded={!sidebarCollapsed}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-500 transition-all duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] hover:scale-[1.08] hover:bg-slate-100 hover:text-slate-900 active:scale-95 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
              >
                {sidebarCollapsed ? (
                  <PanelLeftOpen className="h-4 w-4 transition-transform duration-200" />
                ) : (
                  <PanelLeftClose className="h-4 w-4 transition-transform duration-200" />
                )}
              </button>
            </div>

            {/* Primary Navigation */}
            <nav className="space-y-1 p-3" aria-label={tr('Navigasi utama', 'Main navigation')}>
              {SIDEBAR_NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const isActive = activeTab === item.id;
                const label = tr(item.labelId, item.labelEn);
                const openChartCount =
                  item.id === 'chart'
                    ? workspaceTabs.filter((t) => t.view === 'chart').length
                    : 0;
                return (
                  <div key={item.id} className="group/nav relative flex items-center">
                    <button
                      type="button"
                      onClick={() => setActiveTab(item.id)}
                      title={sidebarCollapsed ? label : undefined}
                      aria-label={label}
                      className={`group relative flex w-full items-center rounded-lg py-2.5 text-sm font-medium whitespace-nowrap transition-all duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                        sidebarCollapsed ? 'justify-center px-0' : 'gap-3 px-3'
                      } ${
                        item.id === 'chart' && !sidebarCollapsed ? 'pr-9' : ''
                      } ${
                        isActive
                          ? 'bg-[#5B21B6] text-white shadow-[0_6px_16px_-6px_rgba(91,33,182,0.55)] dark:bg-violet-400/15 dark:text-violet-300 dark:shadow-none'
                          : 'text-slate-700 hover:bg-[#5B21B6]/10 hover:text-[#5B21B6] dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100'
                      }`}
                    >
                      <Icon
                        className={`shrink-0 transition-transform duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-[1.15] ${
                          sidebarCollapsed ? 'h-[18px] w-[18px]' : 'h-4 w-4'
                        }`}
                      />
                      <span
                        className={`truncate origin-left transition-all duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                          sidebarCollapsed
                            ? 'pointer-events-none max-w-0 -translate-x-2 opacity-0'
                            : 'max-w-[140px] translate-x-0 opacity-100 group-hover:translate-x-0.5 group-hover:scale-[1.04]'
                        }`}
                      >
                        {label}
                      </span>
                      {!sidebarCollapsed && openChartCount > 1 && (
                        <span
                          className={`ml-auto rounded px-1.5 py-0.5 font-mono text-[10px] font-bold tabular-nums ${
                            isActive
                              ? 'bg-white/20 text-white dark:bg-violet-400/20 dark:text-violet-300'
                              : 'bg-[#5B21B6]/14 text-[#5B21B6] dark:bg-violet-400/20 dark:text-violet-300'
                          }`}
                        >
                          {openChartCount}
                        </span>
                      )}
                      {sidebarCollapsed && (
                        <span className="pointer-events-none invisible absolute left-full z-50 ml-3 translate-x-1 scale-95 rounded-md bg-slate-900 px-2.5 py-1 text-xs font-medium text-white opacity-0 shadow-md transition-all duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:visible group-hover:translate-x-0 group-hover:scale-100 group-hover:opacity-100 dark:bg-slate-700">
                          {label}
                        </span>
                      )}
                    </button>
                    {item.id === 'chart' && !sidebarCollapsed && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          openNewChartTab();
                        }}
                        title={tr('Buka tab Chart baru', 'Open new Chart tab')}
                        aria-label={tr('Buka tab Chart baru', 'Open new Chart tab')}
                        className={`absolute right-1.5 flex h-6 w-6 items-center justify-center rounded-md transition-colors ${
                          isActive
                            ? 'text-white/80 hover:bg-white/20 hover:text-white dark:text-violet-300/80 dark:hover:bg-violet-400/20 dark:hover:text-violet-200'
                            : 'text-slate-500 hover:bg-[#5B21B6]/15 hover:text-[#5B21B6] dark:text-slate-500 dark:hover:bg-violet-400/20 dark:hover:text-violet-300'
                        }`}
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                );
              })}
            </nav>

            {/* Quick Export Section */}
            <div className="mx-3 mt-4 border-t border-[#5B21B6]/18 pt-4 dark:border-[#5B21B6]/25">
              <div
                className={`overflow-hidden px-3 text-xs font-medium text-slate-500 whitespace-nowrap transition-all duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] dark:text-slate-400 ${
                  sidebarCollapsed ? 'max-h-0 pb-0 opacity-0' : 'max-h-8 pb-2 opacity-100'
                }`}
              >
                {tr('Ekspor Laporan', 'Export Reports')}
              </div>
              <button
                type="button"
                onClick={() => {
                  exportToExcel(summary);
                  showToast(
                    tr('File Excel (.xlsx) berhasil diunduh.', 'Excel file (.xlsx) downloaded.')
                  );
                }}
                title={sidebarCollapsed ? tr('Unduh Excel (.xlsx)', 'Download Excel (.xlsx)') : undefined}
                aria-label={tr('Unduh Excel (.xlsx)', 'Download Excel (.xlsx)')}
                className={`group relative flex w-full items-center rounded-lg py-2 text-xs font-medium text-slate-700 whitespace-nowrap transition-all duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white ${
                  sidebarCollapsed ? 'justify-center px-0' : 'gap-2.5 px-3'
                }`}
              >
                <FileSpreadsheet className="h-4 w-4 shrink-0 text-emerald-700 transition-transform duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-[1.15] dark:text-emerald-400" />
                <span
                  className={`truncate origin-left transition-all duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                    sidebarCollapsed
                      ? 'pointer-events-none max-w-0 -translate-x-2 opacity-0'
                      : 'max-w-[165px] translate-x-0 opacity-100 group-hover:translate-x-0.5 group-hover:scale-[1.04]'
                  }`}
                >
                  {tr('Unduh Excel (.xlsx)', 'Download Excel (.xlsx)')}
                </span>
                {sidebarCollapsed && (
                  <span className="pointer-events-none invisible absolute left-full z-50 ml-3 translate-x-1 scale-95 whitespace-nowrap rounded-md bg-slate-900 px-2.5 py-1 text-xs font-medium text-white opacity-0 shadow-md transition-all duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:visible group-hover:translate-x-0 group-hover:scale-100 group-hover:opacity-100 dark:bg-slate-700">
                    {tr('Unduh Excel (.xlsx)', 'Download Excel (.xlsx)')}
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={() => {
                  exportToPdf(summary);
                  showToast(tr('File PDF (.pdf) berhasil diunduh.', 'PDF file (.pdf) downloaded.'));
                }}
                title={sidebarCollapsed ? tr('Unduh PDF (.pdf)', 'Download PDF (.pdf)') : undefined}
                aria-label={tr('Unduh PDF (.pdf)', 'Download PDF (.pdf)')}
                className={`group relative mt-1 flex w-full items-center rounded-lg py-2 text-xs font-medium text-slate-700 whitespace-nowrap transition-all duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white ${
                  sidebarCollapsed ? 'justify-center px-0' : 'gap-2.5 px-3'
                }`}
              >
                <FileText className="h-4 w-4 shrink-0 text-rose-700 transition-transform duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-[1.15] dark:text-rose-400" />
                <span
                  className={`truncate origin-left transition-all duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                    sidebarCollapsed
                      ? 'pointer-events-none max-w-0 -translate-x-2 opacity-0'
                      : 'max-w-[165px] translate-x-0 opacity-100 group-hover:translate-x-0.5 group-hover:scale-[1.04]'
                  }`}
                >
                  {tr('Unduh PDF (.pdf)', 'Download PDF (.pdf)')}
                </span>
                {sidebarCollapsed && (
                  <span className="pointer-events-none invisible absolute left-full z-50 ml-3 translate-x-1 scale-95 whitespace-nowrap rounded-md bg-slate-900 px-2.5 py-1 text-xs font-medium text-white opacity-0 shadow-md transition-all duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:visible group-hover:translate-x-0 group-hover:scale-100 group-hover:opacity-100 dark:bg-slate-700">
                    {tr('Unduh PDF (.pdf)', 'Download PDF (.pdf)')}
                  </span>
                )}
              </button>

              {/* Live Clock (HH:MM:SS) & Data Sync */}
              <div
                className={`mt-4 border-t border-[#5B21B6]/18 pt-3.5 dark:border-[#5B21B6]/25 ${
                  sidebarCollapsed ? 'flex flex-col items-center gap-2' : ''
                }`}
              >
                {sidebarCollapsed ? (
                  <>
                    <WibLiveClock variant="collapsed" />
                    <button
                      type="button"
                      onClick={() => void syncAllIdxEmitensFromServer()}
                      disabled={isSyncingPrices}
                      title={tr('Sinkronisasi & update data harga', 'Sync & update price data')}
                      aria-label={tr('Sinkronisasi & update data harga', 'Sync & update price data')}
                      className="group relative flex h-8 w-8 items-center justify-center rounded-lg border border-[#5B21B6]/20 bg-white/65 text-[#5B21B6] transition-all duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] hover:border-[#5B21B6]/45 hover:bg-[#5B21B6]/10 disabled:cursor-wait disabled:opacity-60 dark:border-[#5B21B6]/35 dark:bg-black/45 dark:text-violet-400 dark:hover:border-violet-400/50 dark:hover:bg-violet-400/15"
                    >
                      <RefreshCw
                        className={`h-3.5 w-3.5 transition-transform duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                          isSyncingPrices ? 'animate-spin' : 'group-hover:scale-[1.15] group-hover:rotate-45'
                        }`}
                      />
                      <span className="pointer-events-none invisible absolute left-full z-50 ml-3 translate-x-1 scale-95 whitespace-nowrap rounded-md bg-slate-900 px-2.5 py-1 text-xs font-medium text-white opacity-0 shadow-md transition-all duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:visible group-hover:translate-x-0 group-hover:scale-100 group-hover:opacity-100 dark:bg-slate-700">
                        {isSyncingPrices
                          ? tr('Menyinkronkan data...', 'Syncing data...')
                          : tr('Sinkronisasi Data', 'Sync Data')}
                      </span>
                    </button>
                  </>
                ) : (
                  <div className="flex items-center justify-between gap-2 rounded-lg border border-[#5B21B6]/18 bg-white/55 px-3 py-2 dark:border-[#5B21B6]/28 dark:bg-black/40">
                    <WibLiveClock variant="expanded" />
                    <button
                      type="button"
                      onClick={() => void syncAllIdxEmitensFromServer()}
                      disabled={isSyncingPrices}
                      title={tr('Sinkronisasi & update data harga terbaru', 'Sync & update latest price data')}
                      aria-label={tr('Sinkronisasi & update data harga terbaru', 'Sync & update latest price data')}
                      className="group flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-[#5B21B6]/20 bg-white/80 text-[#5B21B6] transition-all duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] hover:border-[#5B21B6]/45 hover:bg-[#5B21B6]/10 disabled:cursor-wait disabled:opacity-60 dark:border-[#5B21B6]/35 dark:bg-slate-900/80 dark:text-violet-400 dark:hover:border-violet-400/50 dark:hover:bg-violet-400/15"
                    >
                      <RefreshCw
                        className={`h-3.5 w-3.5 transition-transform duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                          isSyncingPrices ? 'animate-spin' : 'group-hover:scale-[1.15] group-hover:rotate-45'
                        }`}
                      />
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </aside>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-50 flex lg:hidden">
            <div
              className="fixed inset-0 bg-slate-950/50 backdrop-blur-[1px]"
              onClick={() => setMobileMenuOpen(false)}
            />
            <aside className="app-chrome-sidebar relative z-10 flex w-64 flex-col justify-between border-r border-[#5B21B6]/22 shadow-xl dark:border-[#5B21B6]/30">
              <div>
                <div className="flex h-14 items-center justify-between border-b border-[#5B21B6]/18 px-5 dark:border-[#5B21B6]/25">
                  <div className="inline-flex items-center gap-2.5">
                    <BrandLogo size="sm" />
                    <span className="text-base font-bold tracking-tight text-[#5B21B6] dark:text-white">
                      Matomemasu
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                    aria-label="Tutup menu"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
                <nav className="space-y-1 p-3">
                  {SIDEBAR_NAV_ITEMS.map((item) => {
                    const Icon = item.icon;
                    const isActive = activeTab === item.id;
                    const label = tr(item.labelId, item.labelEn);
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          setActiveTab(item.id);
                          setMobileMenuOpen(false);
                        }}
                        className={`group flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                          isActive
                            ? 'bg-[#5B21B6] text-white shadow-[0_6px_16px_-6px_rgba(91,33,182,0.55)] dark:bg-violet-400/15 dark:text-violet-300 dark:shadow-none'
                            : 'text-slate-700 hover:bg-[#5B21B6]/10 hover:text-[#5B21B6] dark:text-slate-300 dark:hover:bg-slate-800'
                        }`}
                      >
                        <Icon className="h-4 w-4 shrink-0 transition-transform duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-[1.15]" />
                        <span className="origin-left transition-transform duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:translate-x-0.5 group-hover:scale-[1.04]">
                          {label}
                        </span>
                      </button>
                    );
                  })}
                </nav>
                <div className="mx-3 mt-3 border-t border-slate-200 pt-3 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => {
                      exportToExcel(summary);
                      setMobileMenuOpen(false);
                    }}
                    className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-300"
                  >
                    <FileSpreadsheet className="h-4 w-4 text-emerald-700 dark:text-emerald-400" />
                    <span>{tr('Unduh Excel (.xlsx)', 'Download Excel (.xlsx)')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      exportToPdf(summary);
                      setMobileMenuOpen(false);
                    }}
                    className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-300"
                  >
                    <FileText className="h-4 w-4 text-rose-700 dark:text-rose-400" />
                    <span>{tr('Unduh PDF (.pdf)', 'Download PDF (.pdf)')}</span>
                  </button>

                  {/* Live Clock (HH:MM:SS) & Data Sync */}
                  <div className="mt-3 border-t border-slate-200 pt-3 dark:border-slate-800">
                    <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-200/90 bg-slate-50/80 px-3 py-2 dark:border-slate-800 dark:bg-slate-950/60">
                      <WibLiveClock variant="expanded" />
                      <button
                        type="button"
                        onClick={() => void syncAllIdxEmitensFromServer()}
                        disabled={isSyncingPrices}
                        title={tr('Sinkronisasi & update data harga terbaru', 'Sync & update latest price data')}
                        aria-label={tr('Sinkronisasi & update data harga terbaru', 'Sync & update latest price data')}
                        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-slate-200 bg-white text-[#5B21B6] transition-colors hover:border-[#5B21B6]/40 hover:bg-[#5B21B6]/10 disabled:cursor-wait disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-violet-400 dark:hover:border-violet-400/50 dark:hover:bg-violet-400/15"
                      >
                        <RefreshCw
                          className={`h-3.5 w-3.5 ${isSyncingPrices ? 'animate-spin' : ''}`}
                        />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </aside>
          </div>
        )}

        {/* Main Workspace Viewport */}
        <div className="flex min-w-0 flex-1 flex-col">
          {/* Top Bar: Logo + Multi-Tab Workspace Strip on left, Shortcuts + Primary CTA on right */}
          <header className="app-chrome-header sticky top-0 z-30 flex h-14 items-center justify-between gap-2.5 border-b border-[#5B21B6]/22 px-3 backdrop-blur-md sm:h-16 sm:px-5 dark:border-[#5B21B6]/30">
            <div className="flex min-w-0 flex-1 items-center gap-2">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 lg:hidden dark:text-slate-300 dark:hover:bg-slate-800"
                aria-label={tr('Buka navigasi', 'Open navigation')}
              >
                <Menu className="h-5 w-5" />
              </button>

              {/* Compact Brand Logo anchor beside tabs (shown on mobile & when desktop sidebar is collapsed) */}
              <button
                type="button"
                onClick={() => setActiveTab('home')}
                title="Matomemasu"
                className={`shrink-0 items-center gap-1.5 rounded-lg px-1.5 py-1 text-sm font-bold tracking-tight text-[#5B21B6] transition-colors hover:bg-[#5B21B6]/10 dark:text-white dark:hover:bg-slate-800 ${
                  sidebarCollapsed ? 'inline-flex' : 'inline-flex lg:hidden'
                }`}
              >
                <BrandLogo size="sm" />
                <span className="hidden sm:inline">Matomemasu</span>
              </button>

              <div
                className={`h-5 w-px shrink-0 bg-slate-200 dark:bg-slate-700 ${
                  sidebarCollapsed ? 'block' : 'block lg:hidden'
                }`}
              />

              {/* Multi-Tab Workspace Bar (Menus + Multiple Independent Charts) */}
              <div
                role="tablist"
                aria-label={tr('Tab workspace terbuka', 'Open workspace tabs')}
                className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto py-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
              >
                {workspaceTabs.map((tab) => {
                  const navMeta = NAV_ITEMS.find((n) => n.id === tab.view);
                  const TabIcon = navMeta?.icon ?? LayoutDashboard;
                  const isCurrent = tab.id === activeWorkspaceTab.id;
                  const menuLabel = navMeta
                    ? tr(navMeta.labelId, navMeta.labelEn)
                    : tab.view;
                  const tabTitle =
                    tab.view === 'chart'
                      ? `${tab.ticker ?? 'BBCA'}`
                      : menuLabel;
                  const canClose = workspaceTabs.length > 1 || tab.view !== 'dashboard';

                  return (
                    <div
                      key={tab.id}
                      role="tab"
                      aria-selected={isCurrent}
                      onAuxClick={(e) => {
                        if (e.button === 1 && canClose) {
                          e.preventDefault();
                          closeWorkspaceTab(tab.id);
                        }
                      }}
                      className={`group inline-flex h-8 shrink-0 items-center gap-1 rounded-lg border pl-2.5 pr-1 text-xs font-semibold whitespace-nowrap transition-all ${
                        isCurrent
                          ? 'border-[#5B21B6] bg-[#5B21B6] text-white shadow-[0_4px_12px_-4px_rgba(91,33,182,0.55)] dark:border-violet-400/45 dark:bg-violet-400/15 dark:text-violet-300 dark:shadow-none'
                          : 'border-[#5B21B6]/15 bg-slate-100/85 text-slate-700 hover:border-[#5B21B6]/35 hover:bg-[#5B21B6]/10 hover:text-[#5B21B6] dark:border-transparent dark:bg-slate-800/70 dark:text-slate-400 dark:hover:border-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-100'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setIsHomeView(false);
                          setActiveWorkspaceTabId(tab.id);
                        }}
                        className="inline-flex items-center gap-1.5 py-1 focus:outline-none"
                        title={
                          tab.view === 'chart'
                            ? `Chart ${tab.ticker ?? 'BBCA'} (${formatTimeframeBadge(tab.timeframe)})`
                            : menuLabel
                        }
                      >
                        <TabIcon className="h-3.5 w-3.5 shrink-0" />
                        <span>{tabTitle}</span>
                        {tab.view === 'chart' && (
                          <span
                            className={`rounded px-1 py-0.5 font-mono text-[9px] font-bold leading-none ${
                              isCurrent
                                ? 'bg-white/20 text-white dark:bg-violet-400/20 dark:text-violet-200'
                                : 'bg-[#5B21B6]/12 text-[#5B21B6] dark:bg-slate-700 dark:text-slate-400'
                            }`}
                          >
                            {formatTimeframeBadge(tab.timeframe)}
                          </span>
                        )}
                      </button>
                      {canClose ? (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            closeWorkspaceTab(tab.id);
                          }}
                          title={tr('Tutup tab', 'Close tab')}
                          aria-label={tr(`Tutup tab ${tabTitle}`, `Close ${tabTitle} tab`)}
                          className={`ml-0.5 flex h-5 w-5 items-center justify-center rounded transition-colors ${
                            isCurrent
                              ? 'text-white/80 hover:bg-white/20 hover:text-white dark:text-violet-300/70 dark:hover:bg-violet-400/20 dark:hover:text-violet-200'
                              : 'text-slate-500 opacity-75 hover:bg-[#5B21B6]/15 hover:text-[#5B21B6] hover:opacity-100 dark:text-slate-500 dark:hover:bg-slate-700 dark:hover:text-slate-200'
                          }`}
                        >
                          <X className="h-3 w-3" />
                        </button>
                      ) : (
                        <span className="w-1.5" />
                      )}
                    </div>
                  );
                })}
              </div>

              {/* "+" New Tab Menu Trigger (Anchored outside scrollable strip so dropdown never clips) */}
              <div ref={newTabMenuRef} className="relative shrink-0">
                <button
                  type="button"
                  onClick={() => setNewTabMenuOpen((prev) => !prev)}
                  title={tr('Buka tab baru (Chart atau Menu)', 'Open new tab (Chart or Menu)')}
                  aria-label={tr('Buka tab baru', 'Open new tab')}
                  aria-expanded={newTabMenuOpen}
                  className={`flex h-8 w-8 items-center justify-center rounded-lg border transition-colors ${
                    newTabMenuOpen
                      ? 'border-[#5B21B6]/40 bg-[#5B21B6]/10 text-[#5B21B6] dark:border-violet-400/50 dark:bg-violet-400/15 dark:text-violet-300'
                      : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white'
                  }`}
                >
                  <Plus className="h-4 w-4" />
                </button>

                {newTabMenuOpen && (
                  <div className="absolute left-0 top-full z-50 mt-2 w-56 rounded-xl border border-slate-200 bg-white p-1.5 shadow-2xl dark:border-slate-700 dark:bg-slate-900">
                    <button
                      type="button"
                      onClick={() => openNewChartTab()}
                      className="flex w-full items-center justify-between gap-2 rounded-lg bg-[#5B21B6]/10 px-2.5 py-2 text-left text-xs font-semibold text-[#5B21B6] transition-colors hover:bg-[#5B21B6]/18 dark:bg-violet-400/15 dark:text-violet-300 dark:hover:bg-violet-400/25"
                    >
                      <span className="inline-flex items-center gap-2">
                        <CandlestickChart className="h-3.5 w-3.5" />
                        <span>{tr('Tab Chart Baru', 'New Chart Tab')}</span>
                      </span>
                      <Plus className="h-3.5 w-3.5" />
                    </button>

                    <div className="my-1.5 border-t border-slate-100 dark:border-slate-800" />
                    <div className="px-2 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                      {tr('Buka Menu', 'Open Menu')}
                    </div>

                    <div className="space-y-0.5">
                      {NAV_ITEMS.filter(
                        (item): item is (typeof NAV_ITEMS)[number] & { id: WorkspaceMenuView } =>
                          item.id !== 'home' && item.id !== 'chart'
                      ).map((item) => {
                        const Icon = item.icon;
                        const label = tr(item.labelId, item.labelEn);
                        const isOpenInBar = workspaceTabs.some((t) => t.view === item.id);
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => setActiveTab(item.id)}
                            className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
                          >
                            <span className="inline-flex items-center gap-2">
                              <Icon className="h-3.5 w-3.5 text-slate-400 dark:text-slate-500" />
                              <span>{label}</span>
                            </span>
                            {isOpenInBar && (
                              <Check className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              {/* Top-right Header Shortcuts: Market Feed Signal, Privacy Eye, Language, Theme, Settings */}
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => void checkMarketFeedStatus(true, true)}
                  disabled={isCheckingFeed}
                  title={
                    marketFeedConnected
                      ? tr(
                          'Terhubung ke data harga terkini (delay 10–15 menit dari Yahoo Finance) — klik untuk cek ulang',
                          'Connected to delayed market price feed (10–15 min delay from Yahoo Finance) — click to recheck'
                        )
                      : tr(
                          'Tidak terhubung ke sumber data harga terkini — klik untuk cek koneksi ulang',
                          'Disconnected from delayed market price source — click to retry'
                        )
                  }
                  aria-label={
                    marketFeedConnected
                      ? tr('Sinyal data harga terhubung (delay 10–15 menit)', 'Market price feed connected (10–15m delay)')
                      : tr('Sinyal data harga terputus', 'Market price feed disconnected')
                  }
                  className={`relative flex h-9 w-9 items-center justify-center rounded-lg border transition-colors ${
                    marketFeedConnected
                      ? 'border-emerald-300 bg-emerald-50 text-emerald-600 hover:bg-emerald-100 dark:border-emerald-700/80 dark:bg-emerald-950/50 dark:text-emerald-400 dark:hover:bg-emerald-950/80'
                      : 'border-rose-300 bg-rose-50 text-rose-600 hover:bg-rose-100 dark:border-rose-700/80 dark:bg-rose-950/50 dark:text-rose-400 dark:hover:bg-rose-950/80'
                  } ${isCheckingFeed ? 'animate-pulse cursor-wait' : ''}`}
                >
                  <Signal className="h-4 w-4" />
                  <span
                    className={`absolute right-1.5 top-1.5 h-2 w-2 rounded-full ring-2 ring-white dark:ring-slate-900 ${
                      marketFeedConnected ? 'bg-emerald-500' : 'bg-rose-500'
                    }`}
                  />
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setHideAmounts((prev) => {
                      const next = !prev;
                      showToast(
                        next
                          ? tr(
                              'Nominal portofolio & P&L disembunyikan.',
                              'Portfolio & P&L monetary values hidden.'
                            )
                          : tr(
                              'Nominal portofolio & P&L ditampilkan.',
                              'Portfolio & P&L monetary values shown.'
                            )
                      );
                      return next;
                    });
                  }}
                  title={
                    hideAmounts
                      ? tr('Tampilkan nominal uang (Porto & P&L)', 'Show monetary values (Portfolio & P&L)')
                      : tr('Sembunyikan nominal uang (Porto & P&L)', 'Hide monetary values (Portfolio & P&L)')
                  }
                  aria-label={
                    hideAmounts
                      ? tr('Tampilkan nominal uang', 'Show monetary values')
                      : tr('Sembunyikan nominal uang', 'Hide monetary values')
                  }
                  aria-pressed={hideAmounts}
                  className={`flex h-9 w-9 items-center justify-center rounded-lg border transition-colors ${
                    hideAmounts
                      ? 'border-[#5B21B6] bg-[#5B21B6]/10 text-[#5B21B6] dark:border-violet-400 dark:bg-violet-400/15 dark:text-violet-300'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white'
                  }`}
                >
                  {hideAmounts ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    toggleLanguage();
                    showToast(
                      language === 'id'
                        ? 'Language switched to English.'
                        : 'Bahasa diubah ke Bahasa Indonesia.'
                    );
                  }}
                  title={tr('Ganti Bahasa (ID / EN)', 'Switch Language (ID / EN)')}
                  aria-label={tr('Ganti Bahasa', 'Switch Language')}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  <Globe className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" />
                  <span className="font-mono uppercase">{language}</span>
                </button>

                <button
                  type="button"
                  onClick={() => applyThemeWithTransition(!isDark)}
                  title={
                    isDark
                      ? tr('Beralih ke Light Mode', 'Switch to Light Mode')
                      : tr('Beralih ke Dark Mode', 'Switch to Dark Mode')
                  }
                  aria-label={
                    isDark
                      ? tr('Beralih ke Light Mode', 'Switch to Light Mode')
                      : tr('Beralih ke Dark Mode', 'Switch to Dark Mode')
                  }
                  className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
                >
                  {isDark ? (
                    <Sun className="h-4 w-4 text-amber-400" />
                  ) : (
                    <Moon className="h-4 w-4 text-slate-600" />
                  )}
                </button>

                <PWAInstallButton
                  variant="topbar"
                  onInstalled={() =>
                    showToast(
                      tr(
                        'Matomemasu berhasil diinstall di perangkat ini!',
                        'Matomemasu installed on this device!'
                      )
                    )
                  }
                />

                <button
                  type="button"
                  onClick={() => setDriveModalOpen(true)}
                  title={
                    isDriveConnected && driveUser?.email
                      ? tr(
                          `Google Drive terhubung (${driveUser.email}) — klik untuk sinkronisasi`,
                          `Google Drive connected (${driveUser.email}) — click to sync`
                        )
                      : tr(
                          'Sinkronisasi Google Drive lintas perangkat',
                          'Google Drive cross-device sync'
                        )
                  }
                  aria-label={tr('Sinkronisasi Google Drive', 'Google Drive Sync')}
                  className={`relative flex h-9 w-9 items-center justify-center rounded-lg border transition-colors ${
                    isDriveConnected
                      ? 'border-emerald-300 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:border-emerald-700/80 dark:bg-emerald-950/50 dark:text-emerald-400 dark:hover:bg-emerald-950/80'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white'
                  }`}
                >
                  <Cloud className="h-4 w-4" />
                  {isDriveConnected && (
                    <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-slate-900" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('settings')}
                  title={tr('Buka Pengaturan', 'Open Settings')}
                  aria-label={tr('Buka Pengaturan', 'Open Settings')}
                  className={`flex h-9 w-9 items-center justify-center rounded-lg border transition-colors ${
                    activeTab === 'settings'
                      ? 'border-[#5B21B6] bg-[#5B21B6]/10 text-[#5B21B6] dark:border-violet-400 dark:bg-violet-400/15 dark:text-violet-300'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white'
                  }`}
                >
                  <Settings className="h-4 w-4" />
                </button>
              </div>

              <button
                type="button"
                onClick={handleExportLocalBackup}
                title={tr(
                  'Simpan file cadangan seluruh data Matomemasu (.json)',
                  'Save full Matomemasu backup file (.json)'
                )}
                className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#5B21B6] px-3.5 text-xs font-semibold text-white transition-colors hover:bg-[#4C1D95] sm:px-4"
              >
                <Download className="h-3.5 w-3.5" />
                <span>{tr('Simpan JSON', 'Save JSON')}</span>
              </button>
            </div>
          </header>

          {/* Main Content (Keep-Alive per open tab so switching menus/charts never resets state or reloads) */}
          <main
            className={`mx-auto w-full flex-1 px-4 py-6 sm:px-6 lg:px-8 ${
              activeTab === 'chart' ? 'max-w-[1480px]' : 'max-w-[1320px]'
            }`}
          >
            {workspaceTabs.map((tab) => {
              const isCurrent = tab.id === activeWorkspaceTab.id;
              const shouldMount = isCurrent || visitedTabIds.includes(tab.id);
              if (!shouldMount) return null;

              return (
                <div
                  key={tab.id}
                  className={isCurrent ? 'block' : 'hidden'}
                  aria-hidden={!isCurrent}
                >
                  {tab.view === 'dashboard' && (
                    <DashboardView
                      summary={summary}
                      hideAmounts={hideAmounts}
                      isSyncingPrices={isSyncingPrices}
                      lastPriceSyncLabel={lastPriceSyncLabel}
                      onRefreshPrices={() =>
                        void syncPricesFromServer(
                          Array.from(
                            new Set([
                              ...summary.holdings.map((h) => h.ticker),
                              'BBCA', 'BBRI', 'BMRI', 'BBNI', 'ASII', 'TLKM', 'ADRO', 'BREN', 'ICBP', 'ANTM',
                            ])
                          ),
                          true
                        )
                      }
                      onQuickTrade={(ticker, action) => openNewTradeModal(ticker, action)}
                      onOpenCalculatorForHolding={(holding) => {
                        setPreloadedHolding(holding);
                        setActiveTab('calculator');
                      }}
                      onOpenChart={openChartForTicker}
                      onOpenNewTrade={() => openNewTradeModal()}
                      journalStreak={journalStreak}
                      shouldShowDailyReminder={shouldShowDailyReminder}
                      reminderTimeWib={reminderSettings.timeWib}
                      onGoToReminder={() => setActiveTab('journaling')}
                      onDismissReminderToday={() =>
                        setReminderSettings((prev) => ({
                          ...prev,
                          lastDismissedDate: getWibTodayDateString(),
                        }))
                      }
                    />
                  )}

                  {tab.view === 'journal' && (
                    <JournalRecapView
                      summary={summary}
                      hideAmounts={hideAmounts}
                      onAddTrade={() => openNewTradeModal()}
                      onEditTrade={(trade) => openEditTradeModal(trade)}
                      onDeleteTrade={handleDeleteTrade}
                    />
                  )}

                  {tab.view === 'adjustments' && (
                    <AdjustmentsView
                      summary={summary}
                      adjustments={adjustments}
                      autoStampDuty={autoStampDuty}
                      hideAmounts={hideAmounts}
                      onSaveAdjustment={handleSaveAdjustment}
                      onDeleteAdjustment={handleDeleteAdjustment}
                      onUpdateAutoStampDuty={handleUpdateAutoStampDuty}
                      onUpdateInitialCapital={handleUpdateInitialCapital}
                      onResetAdjustmentsOnly={handleResetAdjustmentsOnly}
                      onResetEquityToAmount={handleResetEquityToAmount}
                      onResetAllAdjustmentsAndRules={handleResetAllAdjustmentsAndRules}
                    />
                  )}

                  {tab.view === 'emitens' && (
                    <EmitenDatabaseView
                      emitens={emitens}
                      isSyncingPrices={isSyncingPrices}
                      lastPriceSyncLabel={lastPriceSyncLabel}
                      onSyncAllIdxEmitens={() => void syncAllIdxEmitensFromServer()}
                      onSaveEmiten={handleSaveEmiten}
                      onImportEmitens={handleImportEmitens}
                      onQuickBuy={(ticker) => openNewTradeModal(ticker, 'BELI')}
                      onOpenChart={openChartForTicker}
                    />
                  )}

                  {tab.view === 'chart' && (
                    <ChartView
                      key={`${tab.id}-${cloudSyncVersion}`}
                      tabId={tab.id}
                      isVisible={!isHomeView && isCurrent}
                      emitens={emitens}
                      holdings={summary.holdings}
                      trades={summary.computedTrades}
                      dailyWatchlists={dailyWatchlists}
                      stockUniverse={stockUniverse}
                      selectedTicker={tab.ticker ?? 'BBCA'}
                      onSelectTicker={(nextTicker) =>
                        updateChartTab(tab.id, { ticker: nextTicker })
                      }
                      initialTimeframe={tab.timeframe ?? '1d'}
                      onTimeframeChange={(nextTf) =>
                        updateChartTab(tab.id, { timeframe: nextTf })
                      }
                      isDark={isDark}
                      hideAmounts={hideAmounts}
                      onQuickTrade={(ticker, action) => openNewTradeModal(ticker, action)}
                      onSyncTickerPriority={handleSyncTickerPriority}
                      onAddWatchlistItem={handleAddWatchlistItem}
                      onUpdateWatchlistItem={handleUpdateWatchlistItem}
                      onDeleteWatchlistItem={handleDeleteWatchlistItem}
                      onAddUniverseItem={handleAddUniverseItem}
                      onUpdateUniverseItem={handleUpdateUniverseItem}
                      onDeleteUniverseItem={handleDeleteUniverseItem}
                      onSaveUniverseCategory={handleSaveUniverseCategory}
                      marketFeedConnected={marketFeedConnected}
                      isCheckingMarketFeed={isCheckingFeed}
                      onCheckMarketFeed={handleManualCheckMarketFeed}
                      onReportMarketFeedStatus={setMarketFeedConnected}
                      onSyncQuotes={handleSyncQuotesFromChart}
                    />
                  )}

                  {tab.view === 'screening' && (
                    <ScreeningView
                      emitens={emitens}
                      stockUniverse={stockUniverse}
                      dailyWatchlists={dailyWatchlists}
                      onOpenChart={openChartForTicker}
                      onSyncTickerPriority={handleSyncTickerPriority}
                      onOpenStockverse={() => setActiveTab('journaling')}
                      onNotify={showToast}
                    />
                  )}

                  {tab.view === 'calculator' && (
                    <TradeCalculatorView
                      holdings={summary.holdings}
                      brokerSettings={brokerSettings}
                      preloadedHolding={preloadedHolding}
                    />
                  )}

                  {tab.view === 'journaling' && (
                    <JournalingView
                      emitens={emitens}
                      computedTrades={summary.computedTrades}
                      hideAmounts={hideAmounts}
                      onEditTrade={(trade) => openEditTradeModal(trade)}
                      onAddTrade={() => openNewTradeModal()}
                      reflections={reflections}
                      onSaveReflection={handleSaveReflection}
                      onDeleteReflection={handleDeleteReflection}
                      dailyWatchlists={dailyWatchlists}
                      onAddWatchlistItem={handleAddWatchlistItem}
                      onUpdateWatchlistItem={handleUpdateWatchlistItem}
                      onDeleteWatchlistItem={handleDeleteWatchlistItem}
                      stockUniverse={stockUniverse}
                      onSaveUniverseCategory={handleSaveUniverseCategory}
                      onDuplicateUniverseCategory={handleDuplicateUniverseCategory}
                      onDeleteUniverseCategory={handleDeleteUniverseCategory}
                      onAddUniverseItem={handleAddUniverseItem}
                      onUpdateUniverseItem={handleUpdateUniverseItem}
                      onDeleteUniverseItem={handleDeleteUniverseItem}
                      studyCases={studyCases}
                      onSaveStudyCase={handleSaveStudyCase}
                      onDeleteStudyCase={handleDeleteStudyCase}
                      theses={theses}
                      onSaveThesis={handleSaveThesis}
                      onDeleteThesis={handleDeleteThesis}
                      onQuickBuy={(ticker) => openNewTradeModal(ticker, 'BELI')}
                      journalStreak={journalStreak}
                      reminderSettings={reminderSettings}
                      onOpenReminderSettings={() => setActiveTab('settings')}
                    />
                  )}

                  {tab.view === 'settings' && (
                    <SettingsView
                      isDark={isDark}
                      onChangeTheme={(dark) => {
                        applyThemeWithTransition(dark);
                        showToast(
                          dark
                            ? tr('Dark Mode diaktifkan.', 'Dark Mode enabled.')
                            : tr('Light Mode diaktifkan.', 'Light Mode enabled.')
                        );
                      }}
                      brokerSettings={brokerSettings}
                      onUpdateBrokerSettings={handleUpdateBrokerSettings}
                      reminderSettings={reminderSettings}
                      onUpdateReminderSettings={setReminderSettings}
                      onResetToSampleData={handleResetToSampleData}
                      onClearAllTrades={handleClearAllTrades}
                      isDriveConnected={isDriveConnected}
                      driveUserEmail={driveUser?.email ?? null}
                      onOpenDriveSync={() => setDriveModalOpen(true)}
                      onExportLocalBackup={handleExportLocalBackup}
                      onImportLocalBackup={handleImportLocalBackup}
                      onNotify={showToast}
                      authUserEmail={driveUser?.email ?? null}
                      authUserName={driveUser?.displayName ?? null}
                      authUserPhoto={driveUser?.photoURL ?? null}
                      isOwner={isOwner}
                      invitedEmails={invitedEmails}
                      onAddInvitedEmail={handleAddInvitedEmail}
                      onRemoveInvitedEmail={handleRemoveInvitedEmail}
                      onSignOutAccount={handleDriveSignOut}
                    />
                  )}
                </div>
              );
            })}
          </main>

          {/* Workspace Footer */}
          <AppFooter />
        </div>
      </div>
        </div>
      )}

      {/* Add / Edit Trade Modal */}
      <TradeModal
        isOpen={tradeModalOpen}
        onClose={() => setTradeModalOpen(false)}
        onSave={handleSaveTrade}
        emitens={emitens}
        holdings={summary.holdings}
        brokerSettings={brokerSettings}
        editingTrade={editingTrade}
        presetTicker={presetTicker}
        presetAction={presetAction}
        heldLotsByTicker={heldLotsByTicker}
        existingTags={existingTradeTags}
      />

      {/* Google Drive Cloud Sync Modal */}
      <GoogleDriveSyncModal
        isOpen={driveModalOpen}
        onClose={() => setDriveModalOpen(false)}
        user={driveUser}
        hasAccessToken={driveHasToken}
        isSigningIn={isDriveSigningIn}
        onSignIn={handleDriveSignIn}
        onSignOut={handleDriveSignOut}
        buildLocalBackupPayload={buildLocalBackupPayload}
        onApplyCloudBackup={handleApplyCloudBackup}
        onNotify={showToast}
      />

      <OfflineIndicator />

      {/* Feedback Toast */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 rounded-lg border border-slate-700 bg-slate-900 px-4 py-2.5 text-xs font-medium text-white shadow-lg dark:border-slate-700 dark:bg-slate-800"
        >
          {toastMessage}
        </div>
      )}
    </>
  );
}

export default function App() {
  return (
    <LanguageProvider>
      <AppShell />
    </LanguageProvider>
  );
}
