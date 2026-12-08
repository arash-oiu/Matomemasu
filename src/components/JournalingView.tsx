import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Bell,
  BookMarked,
  Calendar,
  Check,
  CheckCircle2,
  Copy,
  Eye,
  Flame,
  FolderPlus,
  Layers,
  LayoutGrid,
  LayoutList,
  Lightbulb,
  NotebookPen,
  Pencil,
  Plus,
  Search,
  Settings,
  ShieldCheck,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import type {
  ComputedTrade,
  DailyReflection,
  DailyWatchlist,
  Emiten,
  ReminderSettings,
  StockUniverseCategory,
  StudyCaseEntry,
  ThesisEntry,
  ThesisHorizon,
  TradeRecord,
  UniverseColor,
  WatchlistCategory,
  WatchlistItem,
} from '../types';
import {
  formatPct,
  formatRupiah,
  formatSignedRupiah,
  getWibTodayDateString,
} from '../utils/portfolioEngine';
import {
  DEFAULT_STUDY_CASE_TAGS,
  REMOVED_LEGACY_TAGS,
  getTagBadgeClass,
  normalizeTag,
} from '../utils/tagStyles';
import {
  PRIORITY_META,
  PRIORITY_ORDER,
  PRIORITY_TIERS,
  getPriorityMeta,
  normalizeWatchlistCategory,
} from '../utils/watchlistPriority';
import { EmitenLogo } from './EmitenLogo';
import { EmitenCombobox } from './EmitenCombobox';
import { useLanguage } from '../contexts/LanguageContext';

type JournalingSubTab = 'reflection' | 'trades' | 'watchlist' | 'studycase';
type NotesSubMode = 'reflection' | 'thesis';
type WatchlistMode = 'daily' | 'universe';
type WatchlistViewMode = 'list' | 'gallery';

const getStudyCaseTickers = (entry: StudyCaseEntry): string[] =>
  Array.from(
    new Set(
      [...(entry.tickers ?? []), entry.ticker]
        .map((t) => t.trim().toUpperCase())
        .filter(Boolean)
    )
  );

const THESIS_HORIZONS: readonly ThesisHorizon[] = ['Short', 'Swing', 'Invest'];
const THESIS_HORIZON_META: Record<
  ThesisHorizon,
  { labelId: string; labelEn: string; badgeCls: string }
> = {
  Short: {
    labelId: 'Jangka Pendek',
    labelEn: 'Short-term',
    badgeCls:
      'border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-700/70 dark:bg-amber-950/40 dark:text-amber-300',
  },
  Swing: {
    labelId: 'Swing',
    labelEn: 'Swing',
    badgeCls:
      'border-violet-300 bg-violet-50 text-[#5B21B6] dark:border-violet-700/70 dark:bg-violet-950/40 dark:text-violet-300',
  },
  Invest: {
    labelId: 'Investasi',
    labelEn: 'Investing',
    badgeCls:
      'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-700/70 dark:bg-emerald-950/40 dark:text-emerald-300',
  },
};

interface JournalingViewProps {
  emitens: Emiten[];
  computedTrades: ComputedTrade[];
  hideAmounts?: boolean;
  onEditTrade: (trade: TradeRecord) => void;
  onAddTrade: () => void;
  reflections: DailyReflection[];
  onSaveReflection: (reflection: Omit<DailyReflection, 'id' | 'createdAt'>) => void;
  onDeleteReflection: (id: string) => void;
  dailyWatchlists: DailyWatchlist[];
  onAddWatchlistItem: (date: string, ticker: string, category: WatchlistCategory, note: string) => void;
  onUpdateWatchlistItem: (
    date: string,
    itemId: string,
    updates: { category?: WatchlistCategory; note?: string }
  ) => void;
  onDeleteWatchlistItem: (date: string, itemId: string) => void;
  stockUniverse: StockUniverseCategory[];
  onSaveUniverseCategory: (
    data: { name: string; description: string; color: UniverseColor },
    existingId?: string
  ) => string;
  onDuplicateUniverseCategory: (
    sourceCategoryId: string,
    overrides?: { name?: string; description?: string; color?: UniverseColor }
  ) => string | null;
  onDeleteUniverseCategory: (categoryId: string) => void;
  onAddUniverseItem: (
    categoryId: string,
    ticker: string,
    category: WatchlistCategory,
    note: string
  ) => void;
  onUpdateUniverseItem: (
    categoryId: string,
    itemId: string,
    updates: { category?: WatchlistCategory; note?: string }
  ) => void;
  onDeleteUniverseItem: (categoryId: string, itemId: string) => void;
  studyCases: StudyCaseEntry[];
  onSaveStudyCase: (
    entry: Omit<StudyCaseEntry, 'id' | 'createdAt' | 'updatedAt'>,
    existingId?: string
  ) => void;
  onDeleteStudyCase: (id: string) => void;
  theses: ThesisEntry[];
  onSaveThesis: (
    entry: Omit<ThesisEntry, 'id' | 'createdAt' | 'updatedAt'>,
    existingId?: string
  ) => void;
  onDeleteThesis: (id: string) => void;
  onQuickBuy: (ticker: string) => void;
  journalStreak: number;
  reminderSettings: ReminderSettings;
  onOpenReminderSettings: () => void;
}

const WATCHLIST_CATEGORIES = PRIORITY_TIERS;
const CATEGORY_META = PRIORITY_META;

const UNIVERSE_COLOR_META: Record<
  UniverseColor,
  { labelId: string; labelEn: string; dotClass: string; ringClass: string }
> = {
  blue: { labelId: 'Biru', labelEn: 'Blue', dotClass: 'bg-blue-600', ringClass: 'ring-blue-600' },
  emerald: { labelId: 'Hijau', labelEn: 'Green', dotClass: 'bg-emerald-500', ringClass: 'ring-emerald-500' },
  amber: { labelId: 'Amber', labelEn: 'Amber', dotClass: 'bg-amber-500', ringClass: 'ring-amber-500' },
  indigo: { labelId: 'Indigo', labelEn: 'Indigo', dotClass: 'bg-indigo-500', ringClass: 'ring-indigo-500' },
  rose: { labelId: 'Merah', labelEn: 'Rose', dotClass: 'bg-rose-500', ringClass: 'ring-rose-500' },
  slate: { labelId: 'Abu', labelEn: 'Slate', dotClass: 'bg-slate-500', ringClass: 'ring-slate-500' },
};

export const JournalingView: React.FC<JournalingViewProps> = ({
  emitens,
  computedTrades,
  hideAmounts = false,
  onEditTrade,
  onAddTrade,
  reflections,
  onSaveReflection,
  onDeleteReflection,
  dailyWatchlists,
  onAddWatchlistItem,
  onUpdateWatchlistItem,
  onDeleteWatchlistItem,
  stockUniverse,
  onSaveUniverseCategory,
  onDuplicateUniverseCategory,
  onDeleteUniverseCategory,
  onAddUniverseItem,
  onUpdateUniverseItem,
  onDeleteUniverseItem,
  studyCases,
  onSaveStudyCase,
  onDeleteStudyCase,
  theses,
  onSaveThesis,
  onDeleteThesis,
  onQuickBuy,
  journalStreak,
  reminderSettings,
  onOpenReminderSettings,
}) => {
  const { tr } = useLanguage();
  const todayWib = getWibTodayDateString();
  const [subTab, setSubTab] = useState<JournalingSubTab>('reflection');
  const [notesMode, setNotesMode] = useState<NotesSubMode>('reflection');
  const [watchlistMode, setWatchlistMode] = useState<WatchlistMode>('daily');
  const [watchlistViewMode, setWatchlistViewMode] = useState<WatchlistViewMode>('list');
  const [selectedGalleryId, setSelectedGalleryId] = useState<string | null>(null);
  const [lastPriorityUpdatedId, setLastPriorityUpdatedId] = useState<string | null>(null);

  useEffect(() => {
    if (!lastPriorityUpdatedId) return;
    const timer = window.setTimeout(() => setLastPriorityUpdatedId(null), 1600);
    return () => window.clearTimeout(timer);
  }, [lastPriorityUpdatedId]);

  // Trade Journal & Tags state
  const [tradeTagFilter, setTradeTagFilter] = useState<string>('ALL');
  const [tradeSearch, setTradeSearch] = useState('');

  const emitenMap = useMemo(() => {
    const map = new Map<string, Emiten>();
    for (const e of emitens) map.set(e.ticker, e);
    return map;
  }, [emitens]);

  const tradesByDate = useMemo(() => {
    const map = new Map<string, ComputedTrade[]>();
    for (const t of computedTrades) {
      const list = map.get(t.date) ?? [];
      list.push(t);
      map.set(t.date, list);
    }
    return map;
  }, [computedTrades]);

  const tradeTagCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const t of computedTrades) {
      for (const tag of t.tags ?? []) {
        counts.set(tag, (counts.get(tag) ?? 0) + 1);
      }
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .map(([tag, count]) => ({ tag, count }));
  }, [computedTrades]);

  const filteredJournalTrades = useMemo(() => {
    const q = tradeSearch.trim().toLowerCase();
    return [...computedTrades]
      .reverse()
      .filter((t) => {
        if (tradeTagFilter !== 'ALL' && !(t.tags ?? []).includes(tradeTagFilter)) return false;
        if (!q) return true;
        const tagsStr = (t.tags ?? []).join(' ');
        const hay = `${t.ticker} ${t.emitenName} ${t.strategy} ${t.psychology} ${tagsStr} ${t.notes}`.toLowerCase();
        return hay.includes(q);
      });
  }, [computedTrades, tradeTagFilter, tradeSearch]);

  // ---------------------------------------------------------------------------
  // 1. Daily Reflection State
  // ---------------------------------------------------------------------------
  const [refDate, setRefDate] = useState(todayWib);
  const [ihsgMood, setIhsgMood] = useState<DailyReflection['ihsgMood']>('Sideways');
  const [followedPlan, setFollowedPlan] = useState(true);
  const [managedRisk, setManagedRisk] = useState(true);
  const [noFomo, setNoFomo] = useState(true);
  const [refNote, setRefNote] = useState('');
  const [moodFilter, setMoodFilter] = useState<'ALL' | DailyReflection['ihsgMood']>('ALL');

  const reflectionStats = useMemo(() => {
    const total = reflections.length;
    if (total === 0) return { total: 0, avgDisciplinePct: 0, perfectDays: 0 };
    let totalChecks = 0;
    let perfectDays = 0;
    for (const r of reflections) {
      const score = [r.followedPlan, r.managedRisk, r.noFomo].filter(Boolean).length;
      totalChecks += score;
      if (score === 3) perfectDays += 1;
    }
    return {
      total,
      avgDisciplinePct: Math.round((totalChecks / (total * 3)) * 100),
      perfectDays,
    };
  }, [reflections]);

  const filteredReflections = useMemo(() => {
    if (moodFilter === 'ALL') return reflections;
    return reflections.filter((r) => r.ihsgMood === moodFilter);
  }, [reflections, moodFilter]);

  const handleReflectionSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!refNote.trim()) return;
    onSaveReflection({
      date: refDate,
      ihsgMood,
      followedPlan,
      managedRisk,
      noFomo,
      note: refNote.trim(),
    });
    setRefNote('');
  };

  // ---------------------------------------------------------------------------
  // 2A. Daily Watchlist State
  // ---------------------------------------------------------------------------
  const sortedWatchlists = useMemo(
    () => [...dailyWatchlists].sort((a, b) => b.date.localeCompare(a.date)),
    [dailyWatchlists]
  );

  const [watchlistDate, setWatchlistDate] = useState<string>(() => {
    const hasToday = dailyWatchlists.some((w) => w.date === todayWib);
    if (hasToday) return todayWib;
    return sortedWatchlists[0]?.date ?? todayWib;
  });

  const activeWatchlist = useMemo(
    () => dailyWatchlists.find((w) => w.date === watchlistDate) ?? null,
    [dailyWatchlists, watchlistDate]
  );

  const [wlTicker, setWlTicker] = useState('');
  const [wlCategory, setWlCategory] = useState<WatchlistCategory>('S');
  const [wlNote, setWlNote] = useState('');
  const [wlCategoryFilter, setWlCategoryFilter] = useState<'ALL' | WatchlistCategory>('ALL');

  const [editingWlItemId, setEditingWlItemId] = useState<string | null>(null);
  const [editingWlNote, setEditingWlNote] = useState('');

  const watchlistItems = activeWatchlist?.items ?? [];

  const wlCounts = useMemo(() => {
    const counts: Record<'all' | WatchlistCategory, number> = {
      all: watchlistItems.length,
      S: 0,
      A: 0,
      B: 0,
      C: 0,
      D: 0,
      E: 0,
      F: 0,
    };
    for (const item of watchlistItems) {
      counts[normalizeWatchlistCategory(item.category)] += 1;
    }
    return counts;
  }, [watchlistItems]);

  const filteredWatchlistItems = useMemo(() => {
    const list =
      wlCategoryFilter === 'ALL'
        ? watchlistItems
        : watchlistItems.filter(
            (item) => normalizeWatchlistCategory(item.category) === wlCategoryFilter
          );
    return [...list].sort(
      (a, b) =>
        PRIORITY_ORDER[normalizeWatchlistCategory(a.category)] -
        PRIORITY_ORDER[normalizeWatchlistCategory(b.category)]
    );
  }, [watchlistItems, wlCategoryFilter]);

  const handleAddWatchlistSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!wlTicker) return;
    onAddWatchlistItem(watchlistDate, wlTicker, wlCategory, wlNote.trim());
    setWlTicker('');
    setWlNote('');
  };

  const startEditingWatchlistNote = (item: WatchlistItem) => {
    setEditingWlItemId(item.id);
    setEditingWlNote(item.note);
  };

  const saveEditingWatchlistNote = (itemId: string) => {
    onUpdateWatchlistItem(watchlistDate, itemId, { note: editingWlNote.trim() });
    setEditingWlItemId(null);
    setEditingWlNote('');
  };

  // ---------------------------------------------------------------------------
  // 2B. Stock Universe (Custom Categories) State
  // ---------------------------------------------------------------------------
  const [selectedUniverseId, setSelectedUniverseId] = useState<string>(
    () => stockUniverse[0]?.id ?? ''
  );

  const activeUniverse = useMemo(() => {
    if (stockUniverse.length === 0) return null;
    return stockUniverse.find((u) => u.id === selectedUniverseId) ?? stockUniverse[0];
  }, [stockUniverse, selectedUniverseId]);

  // Create / Edit / Duplicate Category form
  const [catFormOpen, setCatFormOpen] = useState(false);
  const [editingCatId, setEditingCatId] = useState<string | null>(null);
  const [copyingCatId, setCopyingCatId] = useState<string | null>(null);
  const [catName, setCatName] = useState('');
  const [catDesc, setCatDesc] = useState('');
  const [catColor, setCatColor] = useState<UniverseColor>('blue');

  // Add item to active universe category
  const [uniTicker, setUniTicker] = useState('');
  const [uniConviction, setUniConviction] = useState<WatchlistCategory>('S');
  const [uniNote, setUniNote] = useState('');
  const [uniFilter, setUniFilter] = useState<'ALL' | WatchlistCategory>('ALL');
  const [uniSearch, setUniSearch] = useState('');

  // Inline note edit for universe item
  const [editingUniItemId, setEditingUniItemId] = useState<string | null>(null);
  const [editingUniNote, setEditingUniNote] = useState('');

  const universeItems = activeUniverse?.items ?? [];

  const uniCounts = useMemo(() => {
    const counts: Record<'all' | WatchlistCategory, number> = {
      all: universeItems.length,
      S: 0,
      A: 0,
      B: 0,
      C: 0,
      D: 0,
      E: 0,
      F: 0,
    };
    for (const item of universeItems) {
      counts[normalizeWatchlistCategory(item.category)] += 1;
    }
    return counts;
  }, [universeItems]);

  const filteredUniverseItems = useMemo(() => {
    const q = uniSearch.trim().toLowerCase();
    const list = universeItems.filter((item) => {
      if (uniFilter !== 'ALL' && normalizeWatchlistCategory(item.category) !== uniFilter) {
        return false;
      }
      if (!q) return true;
      const em = emitenMap.get(item.ticker);
      return (
        item.ticker.toLowerCase().includes(q) ||
        item.note.toLowerCase().includes(q) ||
        (em?.name.toLowerCase().includes(q) ?? false) ||
        (em?.sector.toLowerCase().includes(q) ?? false)
      );
    });
    return [...list].sort(
      (a, b) =>
        PRIORITY_ORDER[normalizeWatchlistCategory(a.category)] -
        PRIORITY_ORDER[normalizeWatchlistCategory(b.category)]
    );
  }, [universeItems, uniFilter, uniSearch, emitenMap]);

  const totalUniverseStocks = useMemo(() => {
    const uniqueTickers = new Set<string>();
    for (const cat of stockUniverse) {
      for (const item of cat.items) {
        uniqueTickers.add(item.ticker.trim().toUpperCase());
      }
    }
    return uniqueTickers.size;
  }, [stockUniverse]);

  const copyingSourceCategory = useMemo(
    () => (copyingCatId ? stockUniverse.find((c) => c.id === copyingCatId) ?? null : null),
    [copyingCatId, stockUniverse]
  );

  const openNewCategoryForm = () => {
    setEditingCatId(null);
    setCopyingCatId(null);
    setCatName('');
    setCatDesc('');
    setCatColor('blue');
    setCatFormOpen(true);
  };

  const openEditCategoryForm = (cat: StockUniverseCategory) => {
    setEditingCatId(cat.id);
    setCopyingCatId(null);
    setCatName(cat.name);
    setCatDesc(cat.description);
    setCatColor(cat.color);
    setCatFormOpen(true);
  };

  const openCopyCategoryForm = (cat: StockUniverseCategory) => {
    const existingNames = new Set(stockUniverse.map((c) => c.name.trim().toLowerCase()));
    const baseLabel = `${cat.name} (${tr('Salinan', 'Copy')})`;
    let suggestedName = baseLabel;
    if (existingNames.has(baseLabel.toLowerCase())) {
      let idx = 2;
      while (existingNames.has(`${cat.name} (${tr('Salinan', 'Copy')} ${idx})`.toLowerCase())) {
        idx += 1;
      }
      suggestedName = `${cat.name} (${tr('Salinan', 'Copy')} ${idx})`;
    }
    setEditingCatId(null);
    setCopyingCatId(cat.id);
    setCatName(suggestedName);
    setCatDesc(cat.description);
    setCatColor(cat.color);
    setCatFormOpen(true);
  };

  const handleSaveCategorySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!catName.trim()) return;
    if (copyingCatId) {
      const copiedId = onDuplicateUniverseCategory(copyingCatId, {
        name: catName.trim(),
        description: catDesc.trim(),
        color: catColor,
      });
      if (copiedId) {
        setSelectedUniverseId(copiedId);
        setUniFilter('ALL');
        setUniSearch('');
      }
    } else {
      const savedId = onSaveUniverseCategory(
        { name: catName.trim(), description: catDesc.trim(), color: catColor },
        editingCatId ?? undefined
      );
      setSelectedUniverseId(savedId);
    }
    setCatFormOpen(false);
    setEditingCatId(null);
    setCopyingCatId(null);
    setCatName('');
    setCatDesc('');
  };

  const handleAddUniverseItemSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeUniverse || !uniTicker) return;
    onAddUniverseItem(activeUniverse.id, uniTicker, uniConviction, uniNote.trim());
    setUniTicker('');
    setUniNote('');
  };

  const startEditingUniNote = (item: WatchlistItem) => {
    setEditingUniItemId(item.id);
    setEditingUniNote(item.note);
  };

  const saveEditingUniNote = (itemId: string) => {
    if (!activeUniverse) return;
    onUpdateUniverseItem(activeUniverse.id, itemId, { note: editingUniNote.trim() });
    setEditingUniItemId(null);
    setEditingUniNote('');
  };

  // ---------------------------------------------------------------------------
  // 1B. Investment / Trading Thesis State (inside Catatan sub-menu)
  // ---------------------------------------------------------------------------
  const [thEditingId, setThEditingId] = useState<string | null>(null);
  const [thTickers, setThTickers] = useState<string[]>([]);
  const [thDate, setThDate] = useState(todayWib);
  const [thTitle, setThTitle] = useState('');
  const [thHorizon, setThHorizon] = useState<ThesisHorizon>('Swing');
  const [thContent, setThContent] = useState('');
  const [thTags, setThTags] = useState<string[]>([]);
  const [thTagInput, setThTagInput] = useState('');
  const [thSearchQuery, setThSearchQuery] = useState('');
  const [thTickerFilter, setThTickerFilter] = useState('ALL');
  const [thHorizonFilter, setThHorizonFilter] = useState<'ALL' | ThesisHorizon>('ALL');
  const [thTagFilter, setThTagFilter] = useState('ALL');

  const thesisTickers = useMemo(() => {
    const set = new Set<string>();
    for (const th of theses) {
      for (const t of th.tickers) {
        const clean = t.trim().toUpperCase();
        if (clean) set.add(clean);
      }
    }
    return Array.from(set).sort();
  }, [theses]);

  const thesisTagCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const th of theses) {
      for (const tag of th.tags ?? []) {
        counts.set(tag, (counts.get(tag) ?? 0) + 1);
      }
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .map(([tag, count]) => ({ tag, count }));
  }, [theses]);

  // ---------------------------------------------------------------------------
  // 3. Emiten Study Case State (supports 1 or more emitens per study case)
  // ---------------------------------------------------------------------------
  const [scEditingId, setScEditingId] = useState<string | null>(null);
  const [scTickers, setScTickers] = useState<string[]>([]);
  const [scDate, setScDate] = useState(todayWib);
  const [scTitle, setScTitle] = useState('');
  const [scContent, setScContent] = useState('');
  const [scTags, setScTags] = useState<string[]>([]);
  const [scTagInput, setScTagInput] = useState('');
  const [scSearchQuery, setScSearchQuery] = useState('');
  const [scTickerFilter, setScTickerFilter] = useState('ALL');
  const [scTagFilter, setScTagFilter] = useState('ALL');

  const studyCaseTickers = useMemo(() => {
    const set = new Set<string>();
    for (const s of studyCases) {
      for (const t of getStudyCaseTickers(s)) {
        set.add(t);
      }
    }
    return Array.from(set).sort();
  }, [studyCases]);

  const studyCaseTagCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const s of studyCases) {
      for (const tag of s.tags ?? []) {
        counts.set(tag, (counts.get(tag) ?? 0) + 1);
      }
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .map(([tag, count]) => ({ tag, count }));
  }, [studyCases]);

  const MAX_SC_TAGS = 15;

  const presetScTagOptions = useMemo(() => {
    const combined: string[] = [];
    const seen = new Set<string>();
    const existingAll = [
      ...studyCaseTagCounts.map((item) => item.tag),
      ...thesisTagCounts.map((item) => item.tag),
    ];
    for (const candidate of [...DEFAULT_STUDY_CASE_TAGS, ...existingAll]) {
      const clean = normalizeTag(candidate);
      const lower = clean.toLowerCase();
      if (!clean || seen.has(lower) || REMOVED_LEGACY_TAGS.has(lower)) continue;
      seen.add(lower);
      combined.push(clean);
    }
    return combined.slice(0, 24);
  }, [studyCaseTagCounts, thesisTagCounts]);

  const handleAddThTag = (raw: string) => {
    const clean = normalizeTag(raw);
    if (!clean) return;
    setThTags((prev) => {
      if (prev.length >= MAX_SC_TAGS) return prev;
      if (prev.some((t) => t.toLowerCase() === clean.toLowerCase())) return prev;
      return [...prev, clean];
    });
    setThTagInput('');
  };

  const handleToggleThTag = (target: string) => {
    const clean = normalizeTag(target);
    if (!clean) return;
    setThTags((prev) => {
      const exists = prev.some((t) => t.toLowerCase() === clean.toLowerCase());
      if (exists) {
        return prev.filter((t) => t.toLowerCase() !== clean.toLowerCase());
      }
      if (prev.length >= MAX_SC_TAGS) return prev;
      return [...prev, clean];
    });
  };

  const handleRemoveThTag = (target: string) => {
    setThTags((prev) => prev.filter((t) => t !== target));
  };

  const filteredTheses = useMemo(() => {
    const q = thSearchQuery.trim().toLowerCase();
    return theses.filter((entry) => {
      const tickers = entry.tickers.map((t) => t.trim().toUpperCase()).filter(Boolean);
      if (thTickerFilter !== 'ALL' && !tickers.includes(thTickerFilter)) return false;
      if (thHorizonFilter !== 'ALL' && (entry.horizon ?? 'Swing') !== thHorizonFilter) return false;
      if (thTagFilter !== 'ALL' && !(entry.tags ?? []).includes(thTagFilter)) return false;
      if (!q) return true;
      const tickerMatch = tickers.some((t) => {
        const em = emitenMap.get(t);
        return t.toLowerCase().includes(q) || (em?.name.toLowerCase().includes(q) ?? false);
      });
      const tagsStr = (entry.tags ?? []).join(' ').toLowerCase();
      return (
        tickerMatch ||
        entry.title.toLowerCase().includes(q) ||
        entry.content.toLowerCase().includes(q) ||
        tagsStr.includes(q)
      );
    });
  }, [theses, thTickerFilter, thHorizonFilter, thTagFilter, thSearchQuery, emitenMap]);

  const handleThesisSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!thTitle.trim() || !thContent.trim()) return;
    const pendingTag = normalizeTag(thTagInput);
    const finalTags =
      pendingTag &&
      thTags.length < MAX_SC_TAGS &&
      !thTags.some((t) => t.toLowerCase() === pendingTag.toLowerCase())
        ? [...thTags, pendingTag]
        : thTags;

    onSaveThesis(
      {
        tickers: thTickers,
        title: thTitle.trim(),
        date: thDate,
        horizon: thHorizon,
        content: thContent.trim(),
        tags: finalTags,
      },
      thEditingId ?? undefined
    );
    setThEditingId(null);
    setThTickers([]);
    setThTitle('');
    setThHorizon('Swing');
    setThContent('');
    setThTags([]);
    setThTagInput('');
    setThDate(todayWib);
  };

  const handleEditThesis = (entry: ThesisEntry) => {
    setThEditingId(entry.id);
    setThTickers(entry.tickers.map((t) => t.trim().toUpperCase()).filter(Boolean));
    setThDate(entry.date);
    setThTitle(entry.title);
    setThHorizon(entry.horizon ?? 'Swing');
    setThContent(entry.content);
    setThTags(entry.tags ?? []);
    setThTagInput('');
  };

  const handleCancelEditThesis = () => {
    setThEditingId(null);
    setThTickers([]);
    setThDate(todayWib);
    setThTitle('');
    setThHorizon('Swing');
    setThContent('');
    setThTags([]);
    setThTagInput('');
  };

  const handleAddScTag = (raw: string) => {
    const clean = normalizeTag(raw);
    if (!clean) return;
    setScTags((prev) => {
      if (prev.length >= MAX_SC_TAGS) return prev;
      if (prev.some((t) => t.toLowerCase() === clean.toLowerCase())) return prev;
      return [...prev, clean];
    });
    setScTagInput('');
  };

  const handleToggleScTag = (target: string) => {
    const clean = normalizeTag(target);
    if (!clean) return;
    setScTags((prev) => {
      const exists = prev.some((t) => t.toLowerCase() === clean.toLowerCase());
      if (exists) {
        return prev.filter((t) => t.toLowerCase() !== clean.toLowerCase());
      }
      if (prev.length >= MAX_SC_TAGS) return prev;
      return [...prev, clean];
    });
  };

  const handleRemoveScTag = (target: string) => {
    setScTags((prev) => prev.filter((t) => t !== target));
  };

  const filteredStudyCases = useMemo(() => {
    const q = scSearchQuery.trim().toLowerCase();
    return studyCases.filter((entry) => {
      const entryTickers = getStudyCaseTickers(entry);
      if (scTickerFilter !== 'ALL' && !entryTickers.includes(scTickerFilter)) return false;
      if (scTagFilter !== 'ALL' && !(entry.tags ?? []).includes(scTagFilter)) return false;
      if (!q) return true;
      const tickerMatch = entryTickers.some((t) => {
        const em = emitenMap.get(t);
        return t.toLowerCase().includes(q) || (em?.name.toLowerCase().includes(q) ?? false);
      });
      const tagsStr = (entry.tags ?? []).join(' ').toLowerCase();
      return (
        tickerMatch ||
        entry.title.toLowerCase().includes(q) ||
        entry.content.toLowerCase().includes(q) ||
        tagsStr.includes(q)
      );
    });
  }, [studyCases, scTickerFilter, scTagFilter, scSearchQuery, emitenMap]);

  const handleStudyCaseSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (scTickers.length === 0 || !scTitle.trim() || !scContent.trim()) return;
    const pendingTag = normalizeTag(scTagInput);
    const finalTags =
      pendingTag &&
      scTags.length < MAX_SC_TAGS &&
      !scTags.some((t) => t.toLowerCase() === pendingTag.toLowerCase())
        ? [...scTags, pendingTag]
        : scTags;

    onSaveStudyCase(
      {
        ticker: scTickers[0],
        tickers: scTickers,
        date: scDate,
        title: scTitle.trim(),
        content: scContent.trim(),
        tags: finalTags,
      },
      scEditingId ?? undefined
    );
    setScEditingId(null);
    setScTickers([]);
    setScTitle('');
    setScContent('');
    setScTags([]);
    setScTagInput('');
    setScDate(todayWib);
  };

  const handleEditStudyCase = (entry: StudyCaseEntry) => {
    setScEditingId(entry.id);
    setScTickers(getStudyCaseTickers(entry));
    setScDate(entry.date);
    setScTitle(entry.title);
    setScContent(entry.content);
    setScTags(entry.tags ?? []);
    setScTagInput('');
  };

  const handleCancelEditStudyCase = () => {
    setScEditingId(null);
    setScTickers([]);
    setScDate(todayWib);
    setScTitle('');
    setScContent('');
    setScTags([]);
    setScTagInput('');
  };

  const totalWatchlistTickersToday = activeWatchlist?.items.length ?? 0;

  return (
    <div className="space-y-6">
      {/* Top Sub-Navigation Bar */}
      <div className="td-card-interactive flex flex-col justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center dark:border-slate-800 dark:bg-slate-900">
        <div className="inline-flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
          <button
            type="button"
            onClick={() => setSubTab('reflection')}
            className={`inline-flex items-center gap-2 rounded-md px-3.5 py-2 text-xs font-semibold transition-colors ${
              subTab === 'reflection'
                ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-white'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
            }`}
          >
            <NotebookPen className="h-3.5 w-3.5 text-[#5B21B6] dark:text-violet-400" />
            <span>{tr('Catatan', 'Notes')}</span>
            <span className="font-mono text-[11px] tabular-nums opacity-70">
              ({reflections.length + theses.length})
            </span>
          </button>

          <button
            type="button"
            onClick={() => setSubTab('trades')}
            className={`inline-flex items-center gap-2 rounded-md px-3.5 py-2 text-xs font-semibold transition-colors ${
              subTab === 'trades'
                ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-white'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
            }`}
          >
            <Tag className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
            <span>{tr('Jurnal Trade & Tag', 'Trade Journal & Tags')}</span>
            <span className="font-mono text-[11px] tabular-nums opacity-70">
              ({computedTrades.length})
            </span>
          </button>

          <button
            type="button"
            onClick={() => setSubTab('watchlist')}
            className={`inline-flex items-center gap-2 rounded-md px-3.5 py-2 text-xs font-semibold transition-colors ${
              subTab === 'watchlist'
                ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-white'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
            }`}
          >
            <Eye className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
            <span>{tr('Watchlist & Universe', 'Watchlist & Universe')}</span>
            <span className="font-mono text-[11px] tabular-nums opacity-70">
              ({totalWatchlistTickersToday + totalUniverseStocks})
            </span>
          </button>

          <button
            type="button"
            onClick={() => setSubTab('studycase')}
            className={`inline-flex items-center gap-2 rounded-md px-3.5 py-2 text-xs font-semibold transition-colors ${
              subTab === 'studycase'
                ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-white'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
            }`}
          >
            <BookMarked className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
            <span>{tr('Study Case Emiten', 'Stock Study Cases')}</span>
            <span className="font-mono text-[11px] tabular-nums opacity-70">
              ({studyCases.length})
            </span>
          </button>
        </div>

        <div className="flex items-center gap-4 text-xs text-slate-500 dark:text-slate-400">
          <div className="inline-flex items-center gap-1.5 font-mono tabular-nums">
            <Flame className="h-3.5 w-3.5 text-amber-500" />
            <span className="font-semibold text-slate-900 dark:text-white">
              {journalStreak} {tr('hari', 'days')}
            </span>
            <span>{tr('streak', 'streak')}</span>
          </div>
          <button
            type="button"
            onClick={onOpenReminderSettings}
            className="inline-flex items-center gap-1.5 font-medium text-[#5B21B6] hover:underline dark:text-violet-400"
          >
            <Bell className="h-3.5 w-3.5" />
            <span>
              {reminderSettings.enabled
                ? `${reminderSettings.timeWib} WIB`
                : tr('Pengingat nonaktif', 'Reminder off')}
            </span>
          </button>
        </div>
      </div>

      {/* =================================================================== */}
      {/* TAB 1: CATATAN (REFLEKSI HARIAN & THESIS SWITCH VIEW)               */}
      {/* =================================================================== */}
      {subTab === 'reflection' && (
        <div className="space-y-6">
          {/* Mode Switch Header: Refleksi Harian vs Thesis */}
          <section className="td-card-interactive flex flex-col justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center dark:border-slate-800 dark:bg-slate-900">
            <div className="inline-flex w-fit items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
              <button
                type="button"
                onClick={() => setNotesMode('reflection')}
                className={`inline-flex items-center gap-2 rounded-md px-3.5 py-2 text-xs font-semibold transition-colors ${
                  notesMode === 'reflection'
                    ? 'bg-white text-[#5B21B6] shadow-xs dark:bg-slate-700 dark:text-violet-300'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                <NotebookPen className="h-3.5 w-3.5" />
                <span>{tr('Refleksi Harian', 'Daily Reflection')}</span>
                <span className="font-mono text-[11px] tabular-nums opacity-75">
                  ({reflections.length})
                </span>
              </button>

              <button
                type="button"
                onClick={() => setNotesMode('thesis')}
                className={`inline-flex items-center gap-2 rounded-md px-3.5 py-2 text-xs font-semibold transition-colors ${
                  notesMode === 'thesis'
                    ? 'bg-white text-[#5B21B6] shadow-xs dark:bg-slate-700 dark:text-violet-300'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                <Lightbulb className="h-3.5 w-3.5" />
                <span>Thesis</span>
                <span className="font-mono text-[11px] tabular-nums opacity-75">
                  ({theses.length})
                </span>
              </button>
            </div>

            <p className="text-xs text-slate-500 dark:text-slate-400">
              {notesMode === 'reflection'
                ? tr(
                    'Evaluasi penutupan pasar & checklist disiplin harian',
                    'End-of-day market review & daily discipline checklist'
                  )
                : tr(
                    'Tesis & hipotesis trading/investasi — dapat memilih lebih dari 1 emiten',
                    'Trading & investing thesis notes — link one or multiple stocks'
                  )}
            </p>
          </section>

          {notesMode === 'reflection' && (
            <>
              <section className="td-card-interactive grid grid-cols-1 divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4 lg:divide-x dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
            <div className="p-5">
              <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
                <Flame className="h-3.5 w-3.5 text-amber-500" />
                <span>{tr('Streak Jurnal Aktif', 'Active Journal Streak')}</span>
              </div>
              <div className="mt-2 font-mono text-2xl font-semibold tracking-tight tabular-nums text-slate-900 dark:text-white">
                {journalStreak} {tr('hari', 'days')}
              </div>
              <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                {tr('Konsistensi catatan hari bursa', 'Trading day logging streak')}
              </div>
            </div>

            <div className="p-5">
              <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
                <NotebookPen className="h-3.5 w-3.5 text-[#5B21B6] dark:text-violet-400" />
                <span>{tr('Total Catatan Refleksi', 'Total Reflections')}</span>
              </div>
              <div className="mt-2 font-mono text-2xl font-semibold tracking-tight tabular-nums text-slate-900 dark:text-white">
                {reflectionStats.total}
              </div>
              <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                {reflectionStats.perfectDays}{' '}
                {tr('hari disiplin penuh (3/3)', 'full discipline days (3/3)')}
              </div>
            </div>

            <div className="p-5">
              <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                <span>{tr('Rata-rata Disiplin', 'Avg. Discipline Score')}</span>
              </div>
              <div
                className={`mt-2 font-mono text-2xl font-semibold tracking-tight tabular-nums ${
                  reflectionStats.avgDisciplinePct >= 75
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : reflectionStats.avgDisciplinePct >= 50
                      ? 'text-amber-700 dark:text-amber-400'
                      : 'text-slate-900 dark:text-white'
                }`}
              >
                {reflectionStats.avgDisciplinePct}%
              </div>
              <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                {tr('Plan, batas risiko & bebas FOMO', 'Plan, risk limit & no FOMO')}
              </div>
            </div>

            <div className="flex flex-col justify-between p-5">
              <div>
                <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
                  <Bell className="h-3.5 w-3.5 text-[#5B21B6] dark:text-violet-400" />
                  <span>{tr('Pengingat Harian', 'Daily Reminder')}</span>
                </div>
                <div className="mt-2 font-mono text-xl font-semibold tracking-tight tabular-nums text-slate-900 dark:text-white">
                  {reminderSettings.enabled
                    ? `${reminderSettings.timeWib} WIB`
                    : tr('Nonaktif', 'Disabled')}
                </div>
              </div>
              <button
                type="button"
                onClick={onOpenReminderSettings}
                className="mt-2 inline-flex w-fit items-center gap-1.5 text-xs font-semibold text-[#5B21B6] transition-colors hover:underline dark:text-violet-400"
              >
                <Settings className="h-3.5 w-3.5" />
                <span>{tr('Atur jadwal di Pengaturan', 'Configure in Settings')}</span>
              </button>
            </div>
          </section>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <section className="td-card-interactive rounded-xl border border-slate-200 bg-white p-6 lg:col-span-5 dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-start gap-3 border-b border-slate-200 pb-4 dark:border-slate-800">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#5B21B6]/10 text-[#5B21B6] dark:bg-violet-500/15 dark:text-violet-400">
                  <NotebookPen className="h-4 w-4" />
                </div>
                <div>
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                    {tr('Catat Refleksi Harian', 'Log Daily Reflection')}
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    {tr(
                      'Evaluasi penutupan pasar meski sedang "No Trade Day" agar disiplin tetap terjaga.',
                      'Log end-of-day market reviews even on No Trade Days to stay disciplined.'
                    )}
                  </p>
                </div>
              </div>

              <form onSubmit={handleReflectionSubmit} className="mt-5 space-y-4">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-300">
                      <Calendar className="h-3.5 w-3.5 text-slate-400" />
                      <span>{tr('Tanggal Evaluasi', 'Review Date')}</span>
                    </label>
                    <input
                      type="date"
                      value={refDate}
                      onChange={(e) => setRefDate(e.target.value)}
                      required
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 focus:border-[#5B21B6] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                    />
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                      {tr('Kondisi Pasar / IHSG', 'Market / JCI Mood')}
                    </label>
                    <div className="grid grid-cols-3 gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
                      {(['Bullish', 'Sideways', 'Bearish'] as const).map((mood) => (
                        <button
                          key={mood}
                          type="button"
                          onClick={() => setIhsgMood(mood)}
                          className={`rounded-md py-1.5 text-xs font-semibold transition-colors ${
                            ihsgMood === mood
                              ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-white'
                              : 'text-slate-600 dark:text-slate-400'
                          }`}
                        >
                          {mood}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div>
                  <div className="mb-2 text-xs font-medium text-slate-700 dark:text-slate-300">
                    {tr('Checklist Disiplin Hari Ini', "Today's Discipline Checklist")}
                  </div>
                  <div className="space-y-2">
                    <label className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-slate-200 px-3.5 py-2.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-slate-800/40">
                      <input
                        type="checkbox"
                        checked={followedPlan}
                        onChange={(e) => setFollowedPlan(e.target.checked)}
                        className="h-4 w-4 rounded accent-[#5B21B6]"
                      />
                      <span>{tr('Ikuti Trading Plan', 'Followed Trading Plan')}</span>
                    </label>
                    <label className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-slate-200 px-3.5 py-2.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-slate-800/40">
                      <input
                        type="checkbox"
                        checked={managedRisk}
                        onChange={(e) => setManagedRisk(e.target.checked)}
                        className="h-4 w-4 rounded accent-[#5B21B6]"
                      />
                      <span>{tr('Jaga Batas Risiko & Cut Loss', 'Respected Risk & Stop Loss')}</span>
                    </label>
                    <label className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-slate-200 px-3.5 py-2.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-slate-800/40">
                      <input
                        type="checkbox"
                        checked={noFomo}
                        onChange={(e) => setNoFomo(e.target.checked)}
                        className="h-4 w-4 rounded accent-[#5B21B6]"
                      />
                      <span>{tr('Tidak FOMO / Kejar Harga', 'No FOMO / Chasing Entries')}</span>
                    </label>
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                    {tr('Catatan Evaluasi Harian', 'Daily Evaluation Notes')}
                  </label>
                  <textarea
                    rows={4}
                    value={refNote}
                    onChange={(e) => setRefNote(e.target.value)}
                    required
                    placeholder={tr(
                      'Apa yang berjalan baik hari ini? Kesalahan yang harus dihindari?',
                      'What worked well today? Mistakes to avoid?'
                    )}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#5B21B6] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </div>

                <div className="flex justify-end">
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#5B21B6] px-5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#4C1D95]"
                  >
                    <Check className="h-3.5 w-3.5" />
                    <span>{tr('Simpan Refleksi Harian', 'Save Daily Reflection')}</span>
                  </button>
                </div>
              </form>
            </section>

            <section className="td-card-interactive rounded-xl border border-slate-200 bg-white p-6 lg:col-span-7 dark:border-slate-800 dark:bg-slate-900">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4 dark:border-slate-800">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                    {tr('Riwayat Refleksi', 'Reflection History')} ({filteredReflections.length})
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    {tr(
                      'Tinjau pola psikologi dan kedisiplinan trading dari waktu ke waktu',
                      'Review trading psychology patterns and execution discipline over time'
                    )}
                  </p>
                </div>

                <div className="inline-flex items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
                  {(['ALL', 'Bullish', 'Sideways', 'Bearish'] as const).map((option) => (
                    <button
                      key={option}
                      type="button"
                      onClick={() => setMoodFilter(option)}
                      className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-colors ${
                        moodFilter === option
                          ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-white'
                          : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                      }`}
                    >
                      {option === 'ALL' ? tr('Semua', 'All') : option}
                    </button>
                  ))}
                </div>
              </div>

              {filteredReflections.length > 0 ? (
                <div className="mt-2 divide-y divide-slate-200/80 dark:divide-slate-800/80">
                  {filteredReflections.map((r) => {
                    const score = [r.followedPlan, r.managedRisk, r.noFomo].filter(Boolean).length;
                    return (
                      <article key={r.id} className="flex items-start justify-between gap-4 py-4">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs">
                            <span className="font-mono font-semibold text-slate-900 dark:text-white">
                              {r.date}
                            </span>
                            <span className="text-slate-300 dark:text-slate-600">·</span>
                            <span
                              className={`font-semibold ${
                                r.ihsgMood === 'Bullish'
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : r.ihsgMood === 'Bearish'
                                    ? 'text-rose-700 dark:text-rose-400'
                                    : 'text-amber-700 dark:text-amber-400'
                              }`}
                            >
                              IHSG {r.ihsgMood}
                            </span>
                            <span className="text-slate-300 dark:text-slate-600">·</span>
                            <span className="inline-flex items-center gap-1 font-mono tabular-nums text-slate-600 dark:text-slate-400">
                              <CheckCircle2
                                className={`h-3.5 w-3.5 ${
                                  score === 3
                                    ? 'text-emerald-600 dark:text-emerald-400'
                                    : 'text-slate-400'
                                }`}
                              />
                              {tr('Disiplin', 'Discipline')} {score}/3
                            </span>
                          </div>

                          <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                            {r.note}
                          </p>

                          <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-500 dark:text-slate-400">
                            <span
                              className={
                                r.followedPlan
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : 'line-through opacity-60'
                              }
                            >
                              {r.followedPlan ? '✓' : '×'} {tr('Trading Plan', 'Trading Plan')}
                            </span>
                            <span
                              className={
                                r.managedRisk
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : 'line-through opacity-60'
                              }
                            >
                              {r.managedRisk ? '✓' : '×'} {tr('Batas Risiko', 'Risk Limit')}
                            </span>
                            <span
                              className={
                                r.noFomo
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : 'line-through opacity-60'
                              }
                            >
                              {r.noFomo ? '✓' : '×'} {tr('Bebas FOMO', 'No FOMO')}
                            </span>
                          </div>

                          {(tradesByDate.get(r.date)?.length ?? 0) > 0 && (
                            <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-2.5 dark:border-slate-800/80">
                              <span className="text-[11px] font-medium text-slate-400">
                                {tr('Trade hari ini:', 'Trades this day:')}
                              </span>
                              {(tradesByDate.get(r.date) ?? []).map((trd) => (
                                <span
                                  key={trd.id}
                                  className="inline-flex flex-wrap items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50/80 px-2 py-1 text-[11px] dark:border-slate-800 dark:bg-slate-950/60"
                                >
                                  <EmitenLogo ticker={trd.ticker} name={trd.emitenName} size="xs" />
                                  <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                                    {trd.ticker}
                                  </span>
                                  <span
                                    className={`font-mono text-[10px] font-bold ${
                                      trd.action === 'BELI'
                                        ? 'text-emerald-700 dark:text-emerald-400'
                                        : 'text-rose-700 dark:text-rose-400'
                                    }`}
                                  >
                                    {trd.action}
                                  </span>
                                  {(trd.tags ?? []).map((tag) => (
                                    <button
                                      key={tag}
                                      type="button"
                                      onClick={() => {
                                        setTradeTagFilter(tag);
                                        setSubTab('trades');
                                      }}
                                      className={`rounded border px-1.5 py-0.5 text-[10px] font-medium transition-opacity hover:opacity-80 ${getTagBadgeClass(
                                        tag
                                      )}`}
                                    >
                                      #{tag}
                                    </button>
                                  ))}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={() => onDeleteReflection(r.id)}
                          className="shrink-0 rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-700 dark:hover:bg-rose-950/40 dark:hover:text-rose-400"
                          aria-label={tr('Hapus refleksi', 'Delete reflection')}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </article>
                    );
                  })}
                </div>
              ) : (
                <div className="py-12 text-center text-xs text-slate-500 dark:text-slate-400">
                  {moodFilter === 'ALL'
                    ? tr(
                        'Belum ada catatan refleksi harian. Mulai tulis evaluasi pertama Anda di sebelah kiri.',
                        'No daily reflections yet. Write your first market review on the left.'
                      )
                    : tr(
                        `Belum ada catatan refleksi untuk kondisi pasar ${moodFilter}.`,
                        `No reflection entries found for ${moodFilter} market conditions.`
                      )}
                </div>
              )}
            </section>
          </div>
            </>
          )}

          {notesMode === 'thesis' && (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              <section className="td-card-interactive rounded-xl border border-slate-200 bg-white p-6 lg:col-span-5 dark:border-slate-800 dark:bg-slate-900">
                <div className="flex items-start justify-between gap-2 border-b border-slate-200 pb-4 dark:border-slate-800">
                  <div className="flex items-start gap-3">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#5B21B6]/10 text-[#5B21B6] dark:bg-violet-500/15 dark:text-violet-400">
                      <Lightbulb className="h-4 w-4" />
                    </div>
                    <div>
                      <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                        {thEditingId
                          ? tr('Edit Thesis', 'Edit Thesis')
                          : tr('Tulis Thesis Baru', 'New Thesis Note')}
                      </h2>
                      <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                        {tr(
                          'Susun hipotesis katalis, tema sektor, atau tesis saham (bisa pilih lebih dari 1 emiten)',
                          'Write catalyst hypotheses, sector themes, or stock theses (supports multiple stocks)'
                        )}
                      </p>
                    </div>
                  </div>
                  {thEditingId && (
                    <button
                      type="button"
                      onClick={handleCancelEditThesis}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"
                      aria-label={tr('Batal edit', 'Cancel edit')}
                    >
                      <X className="h-4 w-4" />
                    </button>
                  )}
                </div>

                <form onSubmit={handleThesisSubmit} className="mt-5 space-y-4">
                  <div>
                    <div className="mb-1.5 flex items-center justify-between gap-2">
                      <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                        {tr('Emiten Terkait (Bisa > 1 Emiten)', 'Linked Stocks (Multi-Select)')}
                      </label>
                      {thTickers.length > 0 && (
                        <span className="font-mono text-[11px] font-semibold text-[#5B21B6] dark:text-violet-400">
                          {thTickers.length} {tr('dipilih', 'selected')}
                        </span>
                      )}
                    </div>
                    <EmitenCombobox
                      emitens={emitens}
                      value=""
                      excludeTickers={thTickers}
                      keepOpenOnSelect
                      onChange={(ticker) =>
                        setThTickers((prev) => (prev.includes(ticker) ? prev : [...prev, ticker]))
                      }
                      placeholder={tr(
                        'Tambah 1 atau lebih emiten dari Database JCI...',
                        'Add 1 or more stocks from JCI Database...'
                      )}
                    />
                    {thTickers.length > 0 && (
                      <div className="mt-2 flex flex-wrap items-center gap-1.5">
                        {thTickers.map((ticker) => {
                          const em = emitenMap.get(ticker);
                          return (
                            <span
                              key={ticker}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-[#5B21B6]/30 bg-[#5B21B6]/8 px-2 py-1 text-xs font-semibold text-[#5B21B6] dark:border-violet-400/35 dark:bg-violet-400/12 dark:text-violet-300"
                            >
                              <EmitenLogo ticker={ticker} name={em?.name} size="xs" />
                              <span className="font-mono">{ticker}</span>
                              <button
                                type="button"
                                onClick={() =>
                                  setThTickers((prev) => prev.filter((t) => t !== ticker))
                                }
                                aria-label={tr(`Hapus ${ticker}`, `Remove ${ticker}`)}
                                className="rounded p-0.5 opacity-70 transition-opacity hover:bg-[#5B21B6]/15 hover:opacity-100 dark:hover:bg-violet-400/20"
                              >
                                <X className="h-3 w-3" />
                              </button>
                            </span>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                    <div className="sm:col-span-2">
                      <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                        {tr('Judul Thesis', 'Thesis Title')}
                      </label>
                      <input
                        type="text"
                        value={thTitle}
                        onChange={(e) => setThTitle(e.target.value)}
                        required
                        placeholder={tr(
                          'Contoh: Rotasi Bank Besar Menjelang RUPS & Dividen',
                          'Example: Big Bank Rotation Ahead of AGM & Dividends'
                        )}
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#5B21B6] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                      />
                    </div>

                    <div>
                      <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                        {tr('Tanggal', 'Date')}
                      </label>
                      <input
                        type="date"
                        value={thDate}
                        onChange={(e) => setThDate(e.target.value)}
                        required
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900 focus:border-[#5B21B6] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                      {tr('Horison Waktu', 'Time Horizon')}
                    </label>
                    <div className="grid grid-cols-3 gap-1.5 rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
                      {THESIS_HORIZONS.map((horizon) => {
                        const active = thHorizon === horizon;
                        return (
                          <button
                            key={horizon}
                            type="button"
                            onClick={() => setThHorizon(horizon)}
                            className={`rounded-md py-1.5 text-xs font-semibold transition-colors ${
                              active
                                ? 'bg-white text-[#5B21B6] shadow-xs dark:bg-slate-700 dark:text-violet-300'
                                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                            }`}
                          >
                            {tr(THESIS_HORIZON_META[horizon].labelId, THESIS_HORIZON_META[horizon].labelEn)}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Custom Tags for Thesis */}
                  <div>
                    <div className="mb-1.5 flex items-center justify-between gap-2">
                      <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-300">
                        <Tag className="h-3.5 w-3.5 text-slate-400" />
                        <span>{tr('Tag Custom (Opsional)', 'Custom Tags (Optional)')}</span>
                      </label>
                      <span className="font-mono text-[11px] text-slate-400">
                        {thTags.length}/{MAX_SC_TAGS}
                      </span>
                    </div>

                    <div className="mb-2 flex flex-wrap items-center gap-1.5">
                      {presetScTagOptions.map((preset) => {
                        const isSelected = thTags.some(
                          (t) => t.toLowerCase() === preset.toLowerCase()
                        );
                        return (
                          <button
                            key={preset}
                            type="button"
                            onClick={() => handleToggleThTag(preset)}
                            aria-pressed={isSelected}
                            className={`rounded-md border px-2 py-1 text-[11px] font-semibold transition-colors ${
                              isSelected
                                ? 'border-[#5B21B6] bg-[#5B21B6] text-white shadow-2xs dark:border-violet-400 dark:bg-violet-500 dark:text-white'
                                : 'border-slate-200 bg-slate-50 text-slate-600 hover:border-[#5B21B6]/50 hover:bg-[#5B21B6]/5 hover:text-[#5B21B6] dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-300 dark:hover:border-violet-500/60 dark:hover:text-violet-300'
                            }`}
                          >
                            {isSelected ? '✓ ' : '+ '}
                            {preset}
                          </button>
                        );
                      })}
                    </div>

                    {thTags.filter(
                      (tag) => !presetScTagOptions.some((p) => p.toLowerCase() === tag.toLowerCase())
                    ).length > 0 && (
                      <div className="mb-2 flex flex-wrap items-center gap-1.5">
                        {thTags
                          .filter(
                            (tag) =>
                              !presetScTagOptions.some((p) => p.toLowerCase() === tag.toLowerCase())
                          )
                          .map((tag) => (
                            <span
                              key={tag}
                              className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs font-medium ${getTagBadgeClass(
                                tag
                              )}`}
                            >
                              <span>#{tag}</span>
                              <button
                                type="button"
                                onClick={() => handleRemoveThTag(tag)}
                                aria-label={tr(`Hapus tag ${tag}`, `Remove tag ${tag}`)}
                                className="ml-0.5 rounded p-0.5 opacity-70 transition-opacity hover:opacity-100"
                              >
                                <X className="h-3 w-3" />
                              </button>
                            </span>
                          ))}
                      </div>
                    )}

                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={thTagInput}
                        onChange={(e) => setThTagInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ',') {
                            e.preventDefault();
                            handleAddThTag(thTagInput);
                          } else if (e.key === 'Backspace' && !thTagInput && thTags.length > 0) {
                            handleRemoveThTag(thTags[thTags.length - 1]);
                          }
                        }}
                        placeholder={tr(
                          'Tambah tag sendiri (misal: Komoditas, Turnaround) lalu Enter...',
                          'Add custom tag & press Enter...'
                        )}
                        maxLength={24}
                        disabled={thTags.length >= MAX_SC_TAGS}
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-[#5B21B6] focus:outline-none disabled:opacity-50 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                      />
                      <button
                        type="button"
                        onClick={() => handleAddThTag(thTagInput)}
                        disabled={!normalizeTag(thTagInput) || thTags.length >= MAX_SC_TAGS}
                        className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>{tr('Tambah', 'Add')}</span>
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                      {tr('Isi Thesis & Skenario Invalidasi', 'Thesis & Invalidation Plan')}
                    </label>
                    <textarea
                      rows={6}
                      value={thContent}
                      onChange={(e) => setThContent(e.target.value)}
                      required
                      placeholder={tr(
                        'Tuliskan asumsi utama, katalis, target valuasi/teknikal, serta kondisi apa yang menggugurkan thesis ini...',
                        'Write key assumptions, catalysts, price targets, and what would invalidate this thesis...'
                      )}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm leading-relaxed text-slate-900 focus:border-[#5B21B6] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                    />
                  </div>

                  <div className="flex items-center justify-end gap-2">
                    {thEditingId && (
                      <button
                        type="button"
                        onClick={handleCancelEditThesis}
                        className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                      >
                        {tr('Batal', 'Cancel')}
                      </button>
                    )}
                    <button
                      type="submit"
                      disabled={!thTitle.trim() || !thContent.trim()}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#5B21B6] px-5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#4C1D95] disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <Check className="h-3.5 w-3.5" />
                      <span>
                        {thEditingId
                          ? tr('Perbarui Thesis', 'Update Thesis')
                          : tr('Simpan Thesis', 'Save Thesis')}
                      </span>
                    </button>
                  </div>
                </form>
              </section>

              <section className="td-card-interactive rounded-xl border border-slate-200 bg-white p-6 lg:col-span-7 dark:border-slate-800 dark:bg-slate-900">
                <div className="flex flex-col justify-between gap-3 border-b border-slate-200 pb-4 sm:flex-row sm:items-center dark:border-slate-800">
                  <div>
                    <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                      {tr('Arsip Thesis', 'Thesis Archive')} ({filteredTheses.length})
                    </h2>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                      {tr(
                        'Kumpulan hipotesis, skenario makro/sektor, dan tesis per keranjang emiten',
                        'Your hypothesis log across single or multi-stock baskets'
                      )}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <div className="relative">
                      <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                      <input
                        type="text"
                        value={thSearchQuery}
                        onChange={(e) => setThSearchQuery(e.target.value)}
                        placeholder={tr('Cari thesis...', 'Search thesis...')}
                        className="w-40 rounded-lg border border-slate-300 bg-white py-1.5 pl-8 pr-2.5 text-xs text-slate-900 focus:border-[#5B21B6] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                      />
                    </div>

                    <select
                      value={thTickerFilter}
                      onChange={(e) => setThTickerFilter(e.target.value)}
                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-800 focus:border-[#5B21B6] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
                    >
                      <option value="ALL">{tr('Semua Emiten', 'All Stocks')}</option>
                      {thesisTickers.map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                  <div className="inline-flex items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
                    {(['ALL', ...THESIS_HORIZONS] as const).map((option) => (
                      <button
                        key={option}
                        type="button"
                        onClick={() => setThHorizonFilter(option)}
                        className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-colors ${
                          thHorizonFilter === option
                            ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-white'
                            : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                        }`}
                      >
                        {option === 'ALL'
                          ? tr('Semua Horison', 'All Horizons')
                          : tr(
                              THESIS_HORIZON_META[option].labelId,
                              THESIS_HORIZON_META[option].labelEn
                            )}
                      </button>
                    ))}
                  </div>
                </div>

                {thesisTagCounts.length > 0 && (
                  <div className="mt-3 flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setThTagFilter('ALL')}
                      className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
                        thTagFilter === 'ALL'
                          ? 'border-[#5B21B6] bg-[#5B21B6] text-white dark:border-violet-500 dark:bg-violet-500 dark:text-white'
                          : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
                      }`}
                    >
                      {tr('Semua Tag', 'All Tags')}
                    </button>
                    {thesisTagCounts.map(({ tag, count }) => {
                      const active = thTagFilter === tag;
                      return (
                        <button
                          key={tag}
                          type="button"
                          onClick={() => setThTagFilter((prev) => (prev === tag ? 'ALL' : tag))}
                          className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs font-medium transition-colors ${
                            active
                              ? 'border-[#5B21B6] bg-[#5B21B6] text-white dark:border-violet-500 dark:bg-violet-500 dark:text-white'
                              : `${getTagBadgeClass(tag)} hover:opacity-90`
                          }`}
                        >
                          <span>#{tag}</span>
                          <span className="font-mono text-[10px] opacity-75">({count})</span>
                        </button>
                      );
                    })}
                  </div>
                )}

                {filteredTheses.length > 0 ? (
                  <div className="mt-4 space-y-4">
                    {filteredTheses.map((entry) => {
                      const entryTickers = entry.tickers
                        .map((t) => t.trim().toUpperCase())
                        .filter(Boolean);
                      const isBeingEdited = thEditingId === entry.id;
                      const entryTags = entry.tags ?? [];
                      const horizon = entry.horizon ?? 'Swing';
                      const horizonMeta = THESIS_HORIZON_META[horizon];
                      return (
                        <article
                          key={entry.id}
                          className={`rounded-xl border p-5 transition-colors ${
                            isBeingEdited
                              ? 'border-[#5B21B6] bg-[#5B21B6]/[0.03] dark:border-violet-400 dark:bg-violet-400/5'
                              : 'border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950/50'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span
                                  className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold ${horizonMeta.badgeCls}`}
                                >
                                  {tr(horizonMeta.labelId, horizonMeta.labelEn)}
                                </span>
                                <span className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                                  {entry.date}
                                </span>
                              </div>

                              {entryTickers.length > 0 && (
                                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                                  {entryTickers.map((t) => {
                                    const em = emitenMap.get(t);
                                    return (
                                      <button
                                        key={t}
                                        type="button"
                                        onClick={() =>
                                          setThTickerFilter((prev) => (prev === t ? 'ALL' : t))
                                        }
                                        className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-xs transition-colors hover:border-[#5B21B6]/40 dark:border-slate-700 dark:bg-slate-900"
                                      >
                                        <EmitenLogo ticker={t} name={em?.name} size="xs" />
                                        <span className="font-mono font-bold text-[#5B21B6] dark:text-violet-400">
                                          {t}
                                        </span>
                                        {entryTickers.length === 1 && em && (
                                          <span className="text-[11px] text-slate-500 dark:text-slate-400">
                                            {em.name}
                                          </span>
                                        )}
                                      </button>
                                    );
                                  })}
                                </div>
                              )}

                              <h3 className="mt-2 text-sm font-semibold text-slate-900 dark:text-white">
                                {entry.title}
                              </h3>

                              {entryTags.length > 0 && (
                                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                                  {entryTags.map((tag) => (
                                    <button
                                      key={tag}
                                      type="button"
                                      onClick={() =>
                                        setThTagFilter((prev) => (prev === tag ? 'ALL' : tag))
                                      }
                                      className={`rounded-md border px-2 py-0.5 text-[11px] font-medium transition-opacity hover:opacity-85 ${getTagBadgeClass(
                                        tag
                                      )}`}
                                    >
                                      #{tag}
                                    </button>
                                  ))}
                                </div>
                              )}
                            </div>

                            <div className="flex shrink-0 items-center gap-1">
                              <button
                                type="button"
                                onClick={() => handleEditThesis(entry)}
                                className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                                aria-label={tr('Edit thesis', 'Edit thesis')}
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onDeleteThesis(entry.id)}
                                className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-700 dark:hover:bg-rose-950/40 dark:hover:text-rose-400"
                                aria-label={tr('Hapus thesis', 'Delete thesis')}
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>

                          <div className="mt-3 border-t border-slate-100 pt-3 dark:border-slate-800/80">
                            <p className="whitespace-pre-line text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                              {entry.content}
                            </p>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                ) : (
                  <div className="py-14 text-center text-xs text-slate-500 dark:text-slate-400">
                    {tr(
                      'Belum ada catatan thesis yang cocok. Tulis thesis pertama Anda di panel kiri.',
                      'No matching thesis notes yet. Write your first thesis on the left.'
                    )}
                  </div>
                )}
              </section>
            </div>
          )}
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB 1B: JURNAL TRADE & CUSTOM TAGS                                  */}
      {/* =================================================================== */}
      {subTab === 'trades' && (
        <div className="space-y-5">
          <section className="td-card-interactive rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
              <div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  {tr('Jurnal Transaksi & Tag Custom', 'Trade Journal & Custom Tags')}
                </h2>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  {tr(
                    'Tinjau catatan evaluasi setiap eksekusi dan kelompokkan transaksi dengan tag seperti Swing, Scalping, atau Investing.',
                    'Review execution notes and categorize individual trades with custom tags like Swing, Scalping, or Investing.'
                  )}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative min-w-[210px] flex-1 sm:flex-initial">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={tradeSearch}
                    onChange={(e) => setTradeSearch(e.target.value)}
                    placeholder={tr('Cari emiten, tag, catatan...', 'Search ticker, tag, notes...')}
                    className="w-full rounded-lg border border-slate-300 bg-white py-1.5 pl-8 pr-3 text-xs text-slate-900 focus:border-[#5B21B6] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
                <button
                  type="button"
                  onClick={onAddTrade}
                  className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#5B21B6] px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#4C1D95]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>{tr('Catat Trade', 'Log Trade')}</span>
                </button>
              </div>
            </div>

            {tradeTagCounts.length > 0 && (
              <div className="mt-4 flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-3.5 dark:border-slate-800/80">
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  <Tag className="h-3 w-3" />
                  <span>{tr('Tag:', 'Tags:')}</span>
                </span>
                <button
                  type="button"
                  onClick={() => setTradeTagFilter('ALL')}
                  className={`rounded-md border px-2 py-0.5 text-[11px] font-medium transition-colors ${
                    tradeTagFilter === 'ALL'
                      ? 'border-[#5B21B6] bg-[#5B21B6] text-white dark:border-violet-500 dark:bg-violet-500 dark:text-white'
                      : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                  }`}
                >
                  {tr('Semua', 'All')} ({computedTrades.length})
                </button>
                {tradeTagCounts.map(({ tag, count }) => {
                  const active = tradeTagFilter === tag;
                  return (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => setTradeTagFilter(active ? 'ALL' : tag)}
                      className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium transition-colors ${
                        active
                          ? 'border-[#5B21B6] bg-[#5B21B6] text-white dark:border-violet-500 dark:bg-violet-500 dark:text-white'
                          : `${getTagBadgeClass(tag)} hover:opacity-85`
                      }`}
                    >
                      <span>#{tag}</span>
                      <span className="font-mono text-[10px] opacity-75">({count})</span>
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          {filteredJournalTrades.length > 0 ? (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {filteredJournalTrades.map((t) => {
                const isBuy = t.action === 'BELI';
                return (
                  <article
                    key={t.id}
                    className="td-card-interactive flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex min-w-0 items-center gap-3">
                          <EmitenLogo ticker={t.ticker} name={t.emitenName} size="md" />
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-mono text-sm font-bold text-slate-900 dark:text-white">
                                {t.ticker}
                              </span>
                              <span
                                className={`font-mono text-[11px] font-bold ${
                                  isBuy
                                    ? 'text-emerald-700 dark:text-emerald-400'
                                    : 'text-rose-700 dark:text-rose-400'
                                }`}
                              >
                                {t.action}
                              </span>
                              <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
                                {hideAmounts ? '•••' : t.lots.toLocaleString('id-ID')} lot @{' '}
                                {formatRupiah(t.price)}
                              </span>
                            </div>
                            <div className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">
                              {t.date} · {t.time} WIB · {t.strategy} · {t.psychology}
                            </div>
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-2">
                          {t.realizedPnl !== null && (
                            <div className="text-right font-mono text-xs tabular-nums">
                              <div
                                className={`font-semibold ${
                                  hideAmounts
                                    ? 'text-slate-500 dark:text-slate-400'
                                    : t.realizedPnl >= 0
                                      ? 'text-emerald-700 dark:text-emerald-400'
                                      : 'text-rose-700 dark:text-rose-400'
                                }`}
                              >
                                {hideAmounts ? 'Rp ••••••' : formatSignedRupiah(t.realizedPnl, true)}
                              </div>
                              <div className="text-[10px] text-slate-500 dark:text-slate-400">
                                {hideAmounts ? '•••%' : formatPct(t.realizedPnlPct ?? 0)}
                              </div>
                            </div>
                          )}
                          <button
                            type="button"
                            onClick={() => onEditTrade(t)}
                            title={tr('Edit transaksi & tag', 'Edit trade & tags')}
                            className="rounded-lg border border-slate-200 p-1.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* Custom Tags Row */}
                      <div className="mt-3 flex flex-wrap items-center gap-1.5">
                        {t.tags && t.tags.length > 0 ? (
                          t.tags.map((tag) => (
                            <button
                              key={tag}
                              type="button"
                              onClick={() => setTradeTagFilter(tradeTagFilter === tag ? 'ALL' : tag)}
                              className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium transition-opacity hover:opacity-80 ${getTagBadgeClass(
                                tag
                              )}`}
                            >
                              <span>#{tag}</span>
                            </button>
                          ))
                        ) : (
                          <button
                            type="button"
                            onClick={() => onEditTrade(t)}
                            className="inline-flex items-center gap-1 rounded-md border border-dashed border-slate-300 px-2 py-0.5 text-[11px] font-medium text-slate-500 transition-colors hover:border-[#5B21B6] hover:text-[#5B21B6] dark:border-slate-700 dark:text-slate-400 dark:hover:border-violet-400 dark:hover:text-violet-300"
                          >
                            <Plus className="h-3 w-3" />
                            <span>{tr('Tambah Tag', 'Add Tag')}</span>
                          </button>
                        )}
                      </div>

                      {t.notes && (
                        <p className="mt-3 whitespace-pre-line text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                          {t.notes}
                        </p>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          ) : (
            <div className="td-card-interactive rounded-xl border border-slate-200 bg-white px-6 py-12 text-center text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
              {tradeTagFilter !== 'ALL' || tradeSearch
                ? tr(
                    'Tidak ada transaksi yang cocok dengan filter tag atau pencarian saat ini.',
                    'No trades match the current tag filter or search.'
                  )
                : tr(
                    'Belum ada transaksi tercatat. Catat transaksi pertama Anda dan tambahkan tag custom.',
                    'No trades logged yet. Log your first trade and attach custom tags.'
                  )}
            </div>
          )}
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB 2: WATCHLIST HARIAN & STOCK UNIVERSE (PER KATEGORI)             */}
      {/* =================================================================== */}
      {subTab === 'watchlist' && (
        <div className="space-y-6">
          {/* Watchlist Mode Switcher Header */}
          <section className="td-card-interactive flex flex-col justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5 lg:flex-row lg:items-center dark:border-slate-800 dark:bg-slate-900">
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400">
                {watchlistMode === 'daily' ? (
                  <Eye className="h-4 w-4" />
                ) : (
                  <Layers className="h-4 w-4" />
                )}
              </div>
              <div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  {watchlistMode === 'daily'
                    ? tr('Watchlist Emiten Harian', 'Daily Stock Watchlist')
                    : tr('Stock Universe (Watchlist per Kategori)', 'Stock Universe (By Category)')}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {watchlistMode === 'daily'
                    ? tr(
                        'Pantauan harian terhubung ke Database JCI dengan prioritas S, A, B, C, dan D',
                        'Daily radar linked to JCI Database with S, A, B, C, and D priority tiers'
                      )
                    : tr(
                        'Kelompokkan saham pilihan ke dalam kategori custom sebagai Stock Universe pribadi Anda',
                        'Organize curated stocks into custom categories as your personal Stock Universe'
                      )}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {/* Switch between Watchlist Harian & Stock Universe */}
              <div className="inline-flex items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
                <button
                  type="button"
                  onClick={() => {
                    setWatchlistMode('daily');
                    setSelectedGalleryId(null);
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                    watchlistMode === 'daily'
                      ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-white'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                  }`}
                >
                  <Calendar className="h-3.5 w-3.5" />
                  <span>{tr('Watchlist Harian', 'Daily Watchlist')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setWatchlistMode('universe');
                    setSelectedGalleryId(null);
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                    watchlistMode === 'universe'
                      ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-white'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                  }`}
                >
                  <Layers className="h-3.5 w-3.5" />
                  <span>{tr('Stock Universe', 'Stock Universe')}</span>
                  <span className="font-mono text-[11px] tabular-nums opacity-70">
                    ({stockUniverse.length})
                  </span>
                </button>
              </div>

              {/* Shortcut View Toggle: List Detail vs Gallery */}
              <div
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 p-1 dark:border-slate-700 dark:bg-slate-800/80"
                role="group"
                aria-label={tr('Pilihan tampilan watchlist', 'Watchlist view mode')}
              >
                <button
                  type="button"
                  onClick={() => setWatchlistViewMode('list')}
                  title={tr('Tampilan List Detail', 'Detailed List View')}
                  className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                    watchlistViewMode === 'list'
                      ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-white'
                      : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                  }`}
                >
                  <LayoutList className="h-3.5 w-3.5" />
                  <span>{tr('List', 'List')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setWatchlistViewMode('gallery')}
                  title={tr('Tampilan Gallery (Logo, Ticker & Kategori)', 'Gallery View (Logo, Ticker & Category)')}
                  className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                    watchlistViewMode === 'gallery'
                      ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-white'
                      : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                  }`}
                >
                  <LayoutGrid className="h-3.5 w-3.5" />
                  <span>{tr('Gallery', 'Gallery')}</span>
                </button>
              </div>

              {watchlistMode === 'daily' && (
                <>
                  <label className="flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950">
                    <Calendar className="h-3.5 w-3.5 text-slate-400" />
                    <input
                      type="date"
                      value={watchlistDate}
                      onChange={(e) => setWatchlistDate(e.target.value)}
                      className="bg-transparent font-mono text-xs font-semibold text-slate-900 focus:outline-none dark:text-white"
                    />
                  </label>

                  {watchlistDate !== todayWib && (
                    <button
                      type="button"
                      onClick={() => setWatchlistDate(todayWib)}
                      className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                    >
                      {tr('Hari Ini', 'Today')}
                    </button>
                  )}
                </>
              )}
            </div>
          </section>

          {/* --------------------------------------------------------------- */}
          {/* MODE A: WATCHLIST HARIAN                                        */}
          {/* --------------------------------------------------------------- */}
          {watchlistMode === 'daily' && (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              {/* Left Column (4 cols): Add Emiten Form + Saved Dates History */}
              <div className="space-y-6 lg:col-span-4">
                <section className="td-card-interactive rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
                  <div className="border-b border-slate-200 pb-3.5 dark:border-slate-800">
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                      {tr('Tambah Emiten ke Watchlist', 'Add Stock to Watchlist')}
                    </h3>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                      {tr(
                        'Pilih emiten dari Database JCI dan tentukan prioritasnya',
                        'Pick a stock from JCI Database and assign its priority'
                      )}
                    </p>
                  </div>

                  <form onSubmit={handleAddWatchlistSubmit} className="mt-4 space-y-4">
                    <div>
                      <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                        {tr('Emiten (Database JCI)', 'Stock (JCI Database)')}
                      </label>
                      <EmitenCombobox
                        emitens={emitens}
                        value={wlTicker}
                        onChange={setWlTicker}
                        excludeTickers={watchlistItems.map((i) => i.ticker)}
                      />
                    </div>

                    <div>
                      <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                        {tr('Prioritas Watchlist', 'Watchlist Priority')}
                      </label>
                      <div className="flex flex-wrap gap-1.5">
                        {WATCHLIST_CATEGORIES.map((cat) => {
                          const meta = CATEGORY_META[cat];
                          const isSelected = wlCategory === cat;
                          return (
                            <button
                              key={cat}
                              type="button"
                              onClick={() => setWlCategory(cat)}
                              className={`flex min-w-[44px] flex-1 items-center justify-center gap-1.5 rounded-lg border px-2 py-2 text-xs font-bold transition-colors ${
                                isSelected
                                  ? meta.activeBtnClass
                                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400 dark:hover:bg-slate-800'
                              }`}
                            >
                              <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${meta.dotClass}`} />
                              <span>{meta.label}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div>
                      <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                        {tr('Catatan Emiten', 'Stock Notes')}
                      </label>
                      <textarea
                        rows={3}
                        value={wlNote}
                        onChange={(e) => setWlNote(e.target.value)}
                        placeholder={tr(
                          'Area beli, level support/resistance, katalis, atau alasan masuk watchlist...',
                          'Entry zone, support/resistance levels, catalyst, or setup thesis...'
                        )}
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#5B21B6] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={!wlTicker}
                      className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#5B21B6] px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#4C1D95] disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>{tr('Tambahkan ke Watchlist', 'Add to Watchlist')}</span>
                    </button>
                  </form>
                </section>

                {/* Saved Watchlist Dates */}
                {sortedWatchlists.length > 0 && (
                  <section className="td-card-interactive rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                    <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                      {tr('Arsip Tanggal Watchlist', 'Saved Watchlist Dates')} ({sortedWatchlists.length})
                    </h3>
                    <div className="mt-3 space-y-1.5">
                      {sortedWatchlists.slice(0, 8).map((wl) => {
                        const isCurrent = wl.date === watchlistDate;
                        const prioCount = wl.items.filter(
                          (i) => normalizeWatchlistCategory(i.category) === 'S'
                        ).length;
                        return (
                          <button
                            key={wl.date}
                            type="button"
                            onClick={() => setWatchlistDate(wl.date)}
                            className={`flex w-full items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left transition-colors ${
                              isCurrent
                                ? 'border-[#5B21B6] bg-[#5B21B6]/[0.06] text-[#5B21B6] dark:border-violet-400 dark:bg-violet-400/10 dark:text-violet-300'
                                : 'border-slate-200/80 text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-slate-800/60'
                            }`}
                          >
                            <span className="font-mono text-xs font-semibold tabular-nums">
                              {wl.date}
                            </span>
                            <span className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                              {wl.items.length} {tr('emiten', 'stocks')}
                              {prioCount > 0 ? ` · ${prioCount} S` : ''}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </section>
                )}
              </div>

              {/* Right Column (8 cols): Daily Watchlist Entries */}
              <section className="td-card-interactive rounded-xl border border-slate-200 bg-white p-6 lg:col-span-8 dark:border-slate-800 dark:bg-slate-900">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4 dark:border-slate-800">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                      {tr('Daftar Watchlist Harian', 'Daily Watchlist Entries')} ·{' '}
                      <span className="font-mono text-xs font-normal text-slate-500 dark:text-slate-400">
                        {watchlistDate}
                      </span>
                    </h3>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                      {tr(
                        'Klik tombol pada tiap emiten untuk memindahkan prioritas S, A, B, C, D, E, atau F',
                        'Click any tier button on an entry to update priority S, A, B, C, D, E, or F'
                      )}
                    </p>
                  </div>

                  <div className="inline-flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
                    <button
                      type="button"
                      onClick={() => setWlCategoryFilter('ALL')}
                      className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-colors ${
                        wlCategoryFilter === 'ALL'
                          ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-white'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      {tr('Semua', 'All')} ({wlCounts.all})
                    </button>
                    {WATCHLIST_CATEGORIES.map((cat) => {
                      const meta = CATEGORY_META[cat];
                      const count = wlCounts[cat];
                      return (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => setWlCategoryFilter(cat)}
                          className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold transition-colors ${
                            wlCategoryFilter === cat
                              ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-white'
                              : 'text-slate-600 dark:text-slate-400'
                          }`}
                        >
                          <span className={`h-2 w-2 rounded-full ${meta.dotClass}`} />
                          <span>{meta.label}</span>
                          <span className="font-mono text-[11px] tabular-nums opacity-75">
                            ({count})
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {filteredWatchlistItems.length > 0 ? (
                  watchlistViewMode === 'gallery' ? (
                    <div className="mt-4 space-y-4">
                      {/* Compact Gallery Grid: Logo + Ticker + Category Color */}
                      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5">
                        {filteredWatchlistItems.map((item) => {
                          const em = emitenMap.get(item.ticker);
                          const meta = getPriorityMeta(item.category);
                          const isSelected = selectedGalleryId === item.id;
                          return (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() =>
                                setSelectedGalleryId((prev) => (prev === item.id ? null : item.id))
                              }
                              className={`group relative flex flex-col items-center justify-center overflow-hidden rounded-xl border px-3 pb-3.5 pt-5 text-center transition-all ${
                                meta.galleryCardClass
                              } ${
                                isSelected
                                  ? 'ring-2 ring-[#5B21B6] ring-offset-1 dark:ring-violet-400 dark:ring-offset-slate-900'
                                  : ''
                              }`}
                            >
                              <div className={`absolute left-0 right-0 top-0 h-1.5 ${meta.accentBarClass}`} />
                              <EmitenLogo ticker={item.ticker} name={em?.name} size="lg" />
                              <div className="mt-2.5 font-mono text-sm font-bold tracking-tight text-slate-900 dark:text-white">
                                {item.ticker}
                              </div>
                              <div
                                className={`mt-1 inline-flex items-center gap-1.5 text-[11px] font-bold ${meta.galleryTextClass}`}
                              >
                                <span className={`h-2 w-2 rounded-full ${meta.dotClass}`} />
                                <span>{meta.label}</span>
                              </div>
                            </button>
                          );
                        })}
                      </div>

                      {/* Optional Quick Detail Inspector when a Gallery tile is clicked */}
                      {(() => {
                        const selectedItem = watchlistItems.find(
                          (i) => i.id === selectedGalleryId
                        );
                        if (!selectedItem) return null;
                        const em = emitenMap.get(selectedItem.ticker);
                        return (
                          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-950/60">
                            <div className="space-y-3">
                              <div className="flex min-w-0 items-center justify-between gap-3">
                                <div className="flex min-w-0 flex-1 items-center gap-2.5">
                                  <EmitenLogo ticker={selectedItem.ticker} name={em?.name} size="sm" />
                                  <div className="min-w-0 flex-1">
                                    <div className="flex min-w-0 items-center gap-2">
                                      <span className="shrink-0 font-mono text-xs font-bold text-slate-900 dark:text-white">
                                        {selectedItem.ticker}
                                      </span>
                                      {em && (
                                        <span className="truncate text-xs text-slate-500 dark:text-slate-400">
                                          {em.name} ·{' '}
                                          <span className="font-mono font-semibold tabular-nums text-slate-700 dark:text-slate-300">
                                            {formatRupiah(em.lastPrice)}
                                          </span>
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => setSelectedGalleryId(null)}
                                  className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-slate-400 hover:bg-slate-200/70 hover:text-slate-700 dark:hover:bg-slate-800"
                                  aria-label={tr('Tutup detail', 'Close details')}
                                >
                                  <X className="h-3.5 w-3.5" />
                                </button>
                              </div>
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  {WATCHLIST_CATEGORIES.map((cat) => {
                                    const catMeta = CATEGORY_META[cat];
                                    const active =
                                      normalizeWatchlistCategory(selectedItem.category) === cat;
                                    return (
                                      <button
                                        key={cat}
                                        type="button"
                                        aria-pressed={active}
                                        onClick={() => {
                                          onUpdateWatchlistItem(watchlistDate, selectedItem.id, {
                                            category: cat,
                                          });
                                          setLastPriorityUpdatedId(selectedItem.id);
                                        }}
                                        className={`inline-flex h-7 items-center gap-1.5 whitespace-nowrap rounded-md border px-2.5 text-[11px] font-bold transition-colors ${
                                          active
                                            ? catMeta.activeBtnClass
                                            : 'border-slate-200 bg-white text-slate-500 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400'
                                        }`}
                                      >
                                        <span className={`h-2 w-2 rounded-full ${catMeta.dotClass}`} />
                                        <span>{catMeta.label}</span>
                                      </button>
                                    );
                                  })}
                                </div>
                                <div className="ml-auto flex shrink-0 items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => onQuickBuy(selectedItem.ticker)}
                                    className="inline-flex h-7 items-center whitespace-nowrap rounded-md border border-[#5B21B6]/30 px-2 text-[11px] font-semibold text-[#5B21B6] hover:bg-[#5B21B6]/10 dark:border-violet-400/30 dark:text-violet-400"
                                  >
                                    + {tr('Beli', 'Buy')}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      onDeleteWatchlistItem(watchlistDate, selectedItem.id);
                                      setSelectedGalleryId(null);
                                    }}
                                    className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-400 hover:bg-rose-50 hover:text-rose-700 dark:hover:bg-rose-950/40 dark:hover:text-rose-400"
                                    aria-label={tr('Hapus', 'Delete')}
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              </div>
                            </div>
                            {selectedItem.note && (
                              <p className="mt-2.5 border-t border-slate-200/80 pt-2.5 whitespace-pre-line text-xs leading-relaxed text-slate-700 dark:border-slate-800 dark:text-slate-300">
                                {selectedItem.note}
                              </p>
                            )}
                          </div>
                        );
                      })()}
                    </div>
                  ) : (
                    <div className="mt-4 space-y-3">
                      {filteredWatchlistItems.map((item) => {
                      const em = emitenMap.get(item.ticker);
                      const meta = getPriorityMeta(item.category);
                      const isEditing = editingWlItemId === item.id;
                      const isJustUpdated = lastPriorityUpdatedId === item.id;

                      return (
                        <div
                          key={item.id}
                          className={`relative overflow-hidden rounded-xl border bg-white py-4 pl-4 pr-4 transition-all dark:bg-slate-950/50 ${
                            isJustUpdated
                              ? 'border-[#5B21B6] ring-2 ring-[#5B21B6]/30 dark:border-violet-400 dark:ring-violet-400/35'
                              : 'border-slate-200 dark:border-slate-800'
                          }`}
                        >
                          <div className={`absolute bottom-0 left-0 top-0 w-1.5 ${meta.accentBarClass}`} />

                          <div className="space-y-3">
                            <div className="flex min-w-0 items-center gap-3">
                              <EmitenLogo ticker={item.ticker} name={em?.name} size="md" />
                              <div className="min-w-0 flex-1">
                                <div className="flex min-w-0 items-center gap-x-2">
                                  <span className="shrink-0 font-mono text-sm font-bold text-slate-900 dark:text-white">
                                    {item.ticker}
                                  </span>
                                  {em && (
                                    <span className="truncate text-xs text-slate-500 dark:text-slate-400">
                                      {em.name}
                                    </span>
                                  )}
                                </div>
                                {em && (
                                  <div className="mt-0.5 flex min-w-0 items-center gap-x-2 text-xs text-slate-500 dark:text-slate-400">
                                    <span className="shrink-0 font-mono font-semibold tabular-nums text-slate-800 dark:text-slate-200">
                                      {formatRupiah(em.lastPrice)}
                                    </span>
                                    <span
                                      className={`shrink-0 font-mono text-[11px] font-medium tabular-nums ${
                                        em.changePct > 0
                                          ? 'text-emerald-700 dark:text-emerald-400'
                                          : em.changePct < 0
                                            ? 'text-rose-700 dark:text-rose-400'
                                            : 'text-slate-500'
                                      }`}
                                    >
                                      {formatPct(em.changePct)}
                                    </span>
                                    <span className="shrink-0">·</span>
                                    <span className="truncate">{em.sector}</span>
                                  </div>
                                )}
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-1.5">
                                {WATCHLIST_CATEGORIES.map((cat) => {
                                  const catMeta = CATEGORY_META[cat];
                                  const active = normalizeWatchlistCategory(item.category) === cat;
                                  return (
                                    <button
                                      key={cat}
                                      type="button"
                                      aria-pressed={active}
                                      onClick={() => {
                                        onUpdateWatchlistItem(watchlistDate, item.id, { category: cat });
                                        setLastPriorityUpdatedId(item.id);
                                      }}
                                      className={`inline-flex h-7 items-center gap-1.5 whitespace-nowrap rounded-md border px-2.5 text-[11px] font-bold transition-colors ${
                                        active
                                          ? catMeta.activeBtnClass
                                          : 'border-slate-200 text-slate-500 hover:bg-slate-50 dark:border-slate-800 dark:text-slate-400 dark:hover:bg-slate-800'
                                      }`}
                                    >
                                      <span className={`h-2 w-2 rounded-full ${catMeta.dotClass}`} />
                                      <span>{catMeta.label}</span>
                                    </button>
                                  );
                                })}
                              </div>

                              <div className="ml-auto flex shrink-0 items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => onQuickBuy(item.ticker)}
                                  className="inline-flex h-7 items-center whitespace-nowrap rounded-md border border-[#5B21B6]/30 px-2 text-[11px] font-semibold text-[#5B21B6] transition-colors hover:bg-[#5B21B6]/10 dark:border-violet-400/30 dark:text-violet-400 dark:hover:bg-violet-400/10"
                                >
                                  + {tr('Beli', 'Buy')}
                                </button>

                                <button
                                  type="button"
                                  onClick={() => startEditingWatchlistNote(item)}
                                  className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                                  aria-label={tr('Edit catatan emiten', 'Edit stock note')}
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                </button>

                                <button
                                  type="button"
                                  onClick={() => onDeleteWatchlistItem(watchlistDate, item.id)}
                                  className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-700 dark:hover:bg-rose-950/40 dark:hover:text-rose-400"
                                  aria-label={tr('Hapus dari watchlist', 'Remove from watchlist')}
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </div>
                          </div>

                          <div className="mt-3 border-t border-slate-100 pt-2.5 dark:border-slate-800/80">
                            {isEditing ? (
                              <div className="space-y-2">
                                <textarea
                                  rows={2}
                                  value={editingWlNote}
                                  onChange={(e) => setEditingWlNote(e.target.value)}
                                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-[#5B21B6] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                                />
                                <div className="flex justify-end gap-2">
                                  <button
                                    type="button"
                                    onClick={() => setEditingWlItemId(null)}
                                    className="rounded-md border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-600 dark:border-slate-700 dark:text-slate-300"
                                  >
                                    {tr('Batal', 'Cancel')}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => saveEditingWatchlistNote(item.id)}
                                    className="rounded-md bg-[#5B21B6] px-3 py-1 text-xs font-semibold text-white hover:bg-[#4C1D95]"
                                  >
                                    {tr('Simpan Catatan', 'Save Note')}
                                  </button>
                                </div>
                              </div>
                            ) : item.note ? (
                              <p className="whitespace-pre-line text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                                {item.note}
                              </p>
                            ) : (
                              <button
                                type="button"
                                onClick={() => startEditingWatchlistNote(item)}
                                className="text-xs italic text-slate-400 hover:text-slate-600 dark:text-slate-500 dark:hover:text-slate-300"
                              >
                                {tr('+ Tambahkan catatan untuk emiten ini...', '+ Add note for this stock...')}
                              </button>
                            )}
                          </div>
                        </div>
                      );
                      })}
                    </div>
                  )
                ) : (
                  <div className="py-14 text-center text-xs text-slate-500 dark:text-slate-400">
                    {wlCategoryFilter === 'ALL'
                      ? tr(
                          `Belum ada emiten di watchlist tanggal ${watchlistDate}. Pilih emiten di panel kiri untuk memulai.`,
                          `No stocks in watchlist for ${watchlistDate}. Select a stock on the left to begin.`
                        )
                      : tr(
                          `Belum ada emiten pada prioritas ${CATEGORY_META[wlCategoryFilter].label} untuk tanggal ini.`,
                          `No stocks in priority tier ${CATEGORY_META[wlCategoryFilter].label} for this date.`
                        )}
                  </div>
                )}
              </section>
            </div>
          )}

          {/* --------------------------------------------------------------- */}
          {/* MODE B: STOCK UNIVERSE (WATCHLIST PER KATEGORI)                 */}
          {/* --------------------------------------------------------------- */}
          {watchlistMode === 'universe' && (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              {/* Left Column (4 cols): Category List + Create/Edit Category + Add Stock */}
              <div className="space-y-6 lg:col-span-4">
                {/* Category Manager Card */}
                <section className="td-card-interactive rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                  <div className="flex items-center justify-between gap-2 border-b border-slate-200 pb-3.5 dark:border-slate-800">
                    <div>
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                        {tr('Kategori Stock Universe', 'Stock Universe Categories')}
                      </h3>
                      <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                        {stockUniverse.length} {tr('kategori', 'categories')} · {totalUniverseStocks}{' '}
                        {tr('emiten', 'stocks')}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={openNewCategoryForm}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#5B21B6] px-2.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#4C1D95]"
                    >
                      <FolderPlus className="h-3.5 w-3.5" />
                      <span>{tr('Kategori Baru', 'New Category')}</span>
                    </button>
                  </div>

                  {/* Inline Create / Edit / Duplicate Category Form */}
                  {catFormOpen && (
                    <form
                      onSubmit={handleSaveCategorySubmit}
                      className="mt-4 space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-950/60"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                          {copyingSourceCategory
                            ? tr(
                                `Salin Kategori "${copyingSourceCategory.name}"`,
                                `Duplicate "${copyingSourceCategory.name}"`
                              )
                            : editingCatId
                              ? tr('Edit Kategori', 'Edit Category')
                              : tr('Buat Kategori Universe Baru', 'Create New Category')}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setCatFormOpen(false);
                            setCopyingCatId(null);
                            setEditingCatId(null);
                          }}
                          className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      {copyingSourceCategory && (
                        <div className="rounded-lg border border-[#5B21B6]/25 bg-[#5B21B6]/[0.06] px-2.5 py-1.5 text-[11px] text-[#5B21B6] dark:border-violet-400/30 dark:bg-violet-400/10 dark:text-violet-300">
                          {tr(
                            `Menyalin ${copyingSourceCategory.items.length} emiten beserta status prioritas & catatannya ke kategori baru yang terpisah.`,
                            `Copies ${copyingSourceCategory.items.length} stocks with their priority tiers & notes into a separate new category.`
                          )}
                        </div>
                      )}

                      <div>
                        <label className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-400">
                          {tr('Nama Kategori', 'Category Name')}
                        </label>
                        <input
                          type="text"
                          value={catName}
                          onChange={(e) => setCatName(e.target.value)}
                          required
                          autoFocus
                          placeholder={tr(
                            'Contoh: Core Blue Chip, Dividend, Swing...',
                            'e.g. Core Blue Chip, Dividend, Swing...'
                          )}
                          className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-[#5B21B6] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                        />
                      </div>

                      <div>
                        <label className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-400">
                          {tr('Deskripsi Singkat (Opsional)', 'Short Description (Optional)')}
                        </label>
                        <input
                          type="text"
                          value={catDesc}
                          onChange={(e) => setCatDesc(e.target.value)}
                          placeholder={tr(
                            'Kriteria saham yang masuk ke kategori ini',
                            'Criteria for stocks in this category'
                          )}
                          className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-[#5B21B6] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                        />
                      </div>

                      <div>
                        <label className="mb-1.5 block text-[11px] font-medium text-slate-600 dark:text-slate-400">
                          {tr('Warna Penanda', 'Accent Color')}
                        </label>
                        <div className="flex items-center gap-2">
                          {(Object.keys(UNIVERSE_COLOR_META) as UniverseColor[]).map((cKey) => {
                            const cm = UNIVERSE_COLOR_META[cKey];
                            const selected = catColor === cKey;
                            return (
                              <button
                                key={cKey}
                                type="button"
                                onClick={() => setCatColor(cKey)}
                                title={tr(cm.labelId, cm.labelEn)}
                                className={`h-6 w-6 rounded-full ${cm.dotClass} transition-transform ${
                                  selected
                                    ? `scale-110 ring-2 ring-offset-2 dark:ring-offset-slate-950 ${cm.ringClass}`
                                    : 'opacity-70 hover:opacity-100'
                                }`}
                              />
                            );
                          })}
                        </div>
                      </div>

                      <div className="flex justify-end gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => {
                            setCatFormOpen(false);
                            setCopyingCatId(null);
                            setEditingCatId(null);
                          }}
                          className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-600 dark:border-slate-700 dark:text-slate-300"
                        >
                          {tr('Batal', 'Cancel')}
                        </button>
                        <button
                          type="submit"
                          className="rounded-lg bg-[#5B21B6] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#4C1D95]"
                        >
                          {copyingSourceCategory
                            ? tr('Salin Kategori', 'Duplicate Category')
                            : editingCatId
                              ? tr('Simpan', 'Save')
                              : tr('Buat', 'Create')}
                        </button>
                      </div>
                    </form>
                  )}

                  {/* Category List */}
                  {stockUniverse.length > 0 ? (
                    <div className="mt-3.5 space-y-1.5">
                      {stockUniverse.map((cat) => {
                        const isSelected = activeUniverse?.id === cat.id;
                        const colorMeta = UNIVERSE_COLOR_META[cat.color] ?? UNIVERSE_COLOR_META.blue;
                        return (
                          <div
                            key={cat.id}
                            className={`group flex items-center justify-between gap-2 rounded-lg border px-3 py-2.5 transition-colors ${
                              isSelected
                                ? 'border-[#5B21B6] bg-[#5B21B6]/[0.06] dark:border-violet-400 dark:bg-violet-400/10'
                                : 'border-slate-200/80 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/50'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedUniverseId(cat.id);
                                setUniFilter('ALL');
                                setUniSearch('');
                              }}
                              className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                            >
                              <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${colorMeta.dotClass}`} />
                              <div className="min-w-0">
                                <div
                                  className={`truncate text-xs font-semibold ${
                                    isSelected
                                      ? 'text-[#5B21B6] dark:text-violet-300'
                                      : 'text-slate-800 dark:text-slate-200'
                                  }`}
                                >
                                  {cat.name}
                                </div>
                                <div className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                                  {cat.items.length} {tr('emiten', 'stocks')}
                                </div>
                              </div>
                            </button>

                            <div className="flex shrink-0 items-center gap-0.5">
                              <button
                                type="button"
                                onClick={() => openCopyCategoryForm(cat)}
                                title={tr('Salin menjadi kategori baru', 'Duplicate as new category')}
                                className="rounded p-1 text-slate-400 hover:bg-[#5B21B6]/10 hover:text-[#5B21B6] dark:hover:bg-violet-400/15 dark:hover:text-violet-300"
                                aria-label={tr('Salin kategori', 'Duplicate category')}
                              >
                                <Copy className="h-3 w-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => openEditCategoryForm(cat)}
                                title={tr('Edit kategori', 'Edit category')}
                                className="rounded p-1 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700 dark:hover:bg-slate-700 dark:hover:text-slate-200"
                                aria-label={tr('Edit kategori', 'Edit category')}
                              >
                                <Pencil className="h-3 w-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onDeleteUniverseCategory(cat.id)}
                                title={tr('Hapus kategori', 'Delete category')}
                                className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-700 dark:hover:bg-rose-950/40 dark:hover:text-rose-400"
                                aria-label={tr('Hapus kategori', 'Delete category')}
                              >
                                <Trash2 className="h-3 w-3" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="py-6 text-center text-xs text-slate-500 dark:text-slate-400">
                      {tr(
                        'Belum ada kategori Stock Universe. Klik "Kategori Baru" untuk membuat.',
                        'No Stock Universe categories yet. Click "New Category" to create one.'
                      )}
                    </div>
                  )}
                </section>

                {/* Add Stock to Active Universe Category */}
                {activeUniverse && (
                  <section className="td-card-interactive rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
                    <div className="border-b border-slate-200 pb-3.5 dark:border-slate-800">
                      <div className="flex items-center gap-2">
                        <span
                          className={`h-2.5 w-2.5 shrink-0 rounded-full ${
                            (UNIVERSE_COLOR_META[activeUniverse.color] ?? UNIVERSE_COLOR_META.blue)
                              .dotClass
                          }`}
                        />
                        <h3 className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                          {tr('Tambah ke', 'Add to')} {activeUniverse.name}
                        </h3>
                      </div>
                      <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                        {tr(
                          'Pilih emiten dari Database JCI untuk dimasukkan ke kategori ini',
                          'Select a stock from JCI Database to add into this category'
                        )}
                      </p>
                    </div>

                    <form onSubmit={handleAddUniverseItemSubmit} className="mt-4 space-y-4">
                      <div>
                        <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                          {tr('Emiten (Database JCI)', 'Stock (JCI Database)')}
                        </label>
                        <EmitenCombobox
                          emitens={emitens}
                          value={uniTicker}
                          onChange={setUniTicker}
                          excludeTickers={activeUniverse.items.map((i) => i.ticker)}
                        />
                      </div>

                      <div>
                        <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                          {tr('Prioritas', 'Priority')}
                        </label>
                        <div className="flex flex-wrap gap-1.5">
                          {WATCHLIST_CATEGORIES.map((cat) => {
                            const meta = CATEGORY_META[cat];
                            const isSelected = uniConviction === cat;
                            return (
                              <button
                                key={cat}
                                type="button"
                                onClick={() => setUniConviction(cat)}
                                className={`flex min-w-[44px] flex-1 items-center justify-center gap-1.5 rounded-lg border px-2 py-2 text-xs font-bold transition-colors ${
                                  isSelected
                                    ? meta.activeBtnClass
                                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400 dark:hover:bg-slate-800'
                                }`}
                              >
                                <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${meta.dotClass}`} />
                                <span>{meta.label}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div>
                        <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                          {tr('Catatan / Alasan Masuk Universe', 'Notes / Universe Thesis')}
                        </label>
                        <textarea
                          rows={3}
                          value={uniNote}
                          onChange={(e) => setUniNote(e.target.value)}
                          placeholder={tr(
                            'Fundamental, karakter pergerakan, valuasi wajar, atau rencana pantauan...',
                            'Fundamentals, price character, fair value zone, or monitoring notes...'
                          )}
                          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#5B21B6] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                        />
                      </div>

                      <button
                        type="submit"
                        disabled={!uniTicker}
                        className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#5B21B6] px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#4C1D95] disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>{tr('Tambahkan ke Kategori', 'Add to Category')}</span>
                      </button>
                    </form>
                  </section>
                )}
              </div>

              {/* Right Column (8 cols): Active Universe Category Stocks */}
              <section className="td-card-interactive rounded-xl border border-slate-200 bg-white p-6 lg:col-span-8 dark:border-slate-800 dark:bg-slate-900">
                {activeUniverse ? (
                  <>
                    <div className="flex flex-col justify-between gap-3 border-b border-slate-200 pb-4 dark:border-slate-800">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="flex items-start gap-2.5">
                          <span
                            className={`mt-1.5 h-3 w-3 shrink-0 rounded-full ${
                              (UNIVERSE_COLOR_META[activeUniverse.color] ?? UNIVERSE_COLOR_META.blue)
                                .dotClass
                            }`}
                          />
                          <div>
                            <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                              {activeUniverse.name}
                            </h3>
                            {activeUniverse.description && (
                              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                                {activeUniverse.description}
                              </p>
                            )}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => openCopyCategoryForm(activeUniverse)}
                            title={tr(
                              'Salin seluruh emiten kategori ini menjadi kategori baru',
                              'Duplicate all stocks in this category into a new standalone category'
                            )}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:border-[#5B21B6]/50 hover:bg-[#5B21B6]/[0.06] hover:text-[#5B21B6] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:border-violet-400/50 dark:hover:bg-violet-400/10 dark:hover:text-violet-300"
                          >
                            <Copy className="h-3.5 w-3.5" />
                            <span>{tr('Salin Kategori', 'Duplicate')}</span>
                          </button>

                          <div className="relative">
                            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                            <input
                              type="text"
                              value={uniSearch}
                              onChange={(e) => setUniSearch(e.target.value)}
                              placeholder={tr('Cari emiten...', 'Search stocks...')}
                              className="w-44 rounded-lg border border-slate-300 bg-white py-1.5 pl-8 pr-2.5 text-xs text-slate-900 focus:border-[#5B21B6] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                            />
                          </div>
                        </div>
                      </div>

                      {/* Conviction Filter Tabs */}
                      <div className="inline-flex w-fit flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
                        <button
                          type="button"
                          onClick={() => setUniFilter('ALL')}
                          className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-colors ${
                            uniFilter === 'ALL'
                              ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-white'
                              : 'text-slate-600 dark:text-slate-400'
                          }`}
                        >
                          {tr('Semua', 'All')} ({uniCounts.all})
                        </button>
                        {WATCHLIST_CATEGORIES.map((cat) => {
                          const meta = CATEGORY_META[cat];
                          return (
                            <button
                              key={cat}
                              type="button"
                              onClick={() => setUniFilter(cat)}
                              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold transition-colors ${
                                uniFilter === cat
                                  ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-white'
                                  : 'text-slate-600 dark:text-slate-400'
                              }`}
                            >
                              <span className={`h-2 w-2 rounded-full ${meta.dotClass}`} />
                              <span>{meta.label}</span>
                              <span className="font-mono text-[11px] tabular-nums opacity-75">
                                ({uniCounts[cat]})
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {filteredUniverseItems.length > 0 ? (
                      watchlistViewMode === 'gallery' ? (
                        <div className="mt-4 space-y-4">
                          {/* Compact Gallery Grid: Logo + Ticker + Category Color */}
                          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5">
                            {filteredUniverseItems.map((item) => {
                              const em = emitenMap.get(item.ticker);
                              const meta = getPriorityMeta(item.category);
                              const isSelected = selectedGalleryId === item.id;
                              return (
                                <button
                                  key={item.id}
                                  type="button"
                                  onClick={() =>
                                    setSelectedGalleryId((prev) =>
                                      prev === item.id ? null : item.id
                                    )
                                  }
                                  className={`group relative flex flex-col items-center justify-center overflow-hidden rounded-xl border px-3 pb-3.5 pt-5 text-center transition-all ${
                                    meta.galleryCardClass
                                  } ${
                                    isSelected
                                      ? 'ring-2 ring-[#5B21B6] ring-offset-1 dark:ring-violet-400 dark:ring-offset-slate-900'
                                      : ''
                                  }`}
                                >
                                  <div
                                    className={`absolute left-0 right-0 top-0 h-1.5 ${meta.accentBarClass}`}
                                  />
                                  <EmitenLogo ticker={item.ticker} name={em?.name} size="lg" />
                                  <div className="mt-2.5 font-mono text-sm font-bold tracking-tight text-slate-900 dark:text-white">
                                    {item.ticker}
                                  </div>
                                  <div
                                    className={`mt-1 inline-flex items-center gap-1.5 text-[11px] font-bold ${meta.galleryTextClass}`}
                                  >
                                    <span className={`h-2 w-2 rounded-full ${meta.dotClass}`} />
                                    <span>{meta.label}</span>
                                  </div>
                                </button>
                              );
                            })}
                          </div>

                          {/* Optional Quick Detail Inspector when a Gallery tile is clicked */}
                          {(() => {
                            const selectedItem = universeItems.find(
                              (i) => i.id === selectedGalleryId
                            );
                            if (!selectedItem) return null;
                            const em = emitenMap.get(selectedItem.ticker);
                            return (
                              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-950/60">
                                <div className="space-y-3">
                                  <div className="flex min-w-0 items-center justify-between gap-3">
                                    <div className="flex min-w-0 flex-1 items-center gap-2.5">
                                      <EmitenLogo
                                        ticker={selectedItem.ticker}
                                        name={em?.name}
                                        size="sm"
                                      />
                                      <div className="min-w-0 flex-1">
                                        <div className="flex min-w-0 items-center gap-2">
                                          <span className="shrink-0 font-mono text-xs font-bold text-slate-900 dark:text-white">
                                            {selectedItem.ticker}
                                          </span>
                                          {em && (
                                            <span className="truncate text-xs text-slate-500 dark:text-slate-400">
                                              {em.name} ·{' '}
                                              <span className="font-mono font-semibold tabular-nums text-slate-700 dark:text-slate-300">
                                                {formatRupiah(em.lastPrice)}
                                              </span>
                                            </span>
                                          )}
                                        </div>
                                      </div>
                                    </div>
                                    <button
                                      type="button"
                                      onClick={() => setSelectedGalleryId(null)}
                                      className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-slate-400 hover:bg-slate-200/70 hover:text-slate-700 dark:hover:bg-slate-800"
                                      aria-label={tr('Tutup detail', 'Close details')}
                                    >
                                      <X className="h-3.5 w-3.5" />
                                    </button>
                                  </div>
                                  <div className="flex flex-wrap items-center justify-between gap-2">
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      {WATCHLIST_CATEGORIES.map((cat) => {
                                        const catMeta = CATEGORY_META[cat];
                                        const active =
                                          normalizeWatchlistCategory(selectedItem.category) === cat;
                                        return (
                                          <button
                                            key={cat}
                                            type="button"
                                            aria-pressed={active}
                                            onClick={() => {
                                              onUpdateUniverseItem(
                                                activeUniverse.id,
                                                selectedItem.id,
                                                { category: cat }
                                              );
                                              setLastPriorityUpdatedId(selectedItem.id);
                                            }}
                                            className={`inline-flex h-7 items-center gap-1.5 whitespace-nowrap rounded-md border px-2.5 text-[11px] font-bold transition-colors ${
                                              active
                                                ? catMeta.activeBtnClass
                                                : 'border-slate-200 bg-white text-slate-500 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400'
                                            }`}
                                          >
                                            <span
                                              className={`h-2 w-2 rounded-full ${catMeta.dotClass}`}
                                            />
                                            <span>{catMeta.label}</span>
                                          </button>
                                        );
                                      })}
                                    </div>
                                    <div className="ml-auto flex shrink-0 items-center gap-1.5">
                                      <button
                                        type="button"
                                        onClick={() =>
                                          onAddWatchlistItem(
                                            todayWib,
                                            selectedItem.ticker,
                                            selectedItem.category,
                                            selectedItem.note
                                          )
                                        }
                                        className="inline-flex h-7 items-center gap-1 whitespace-nowrap rounded-md border border-emerald-500/30 px-2 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-50 dark:border-emerald-500/40 dark:text-emerald-400"
                                      >
                                        <ArrowRight className="h-3 w-3" />
                                        <span>{tr('Harian', 'Daily')}</span>
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => onQuickBuy(selectedItem.ticker)}
                                        className="inline-flex h-7 items-center whitespace-nowrap rounded-md border border-[#5B21B6]/30 px-2 text-[11px] font-semibold text-[#5B21B6] hover:bg-[#5B21B6]/10 dark:border-violet-400/30 dark:text-violet-400"
                                      >
                                        + {tr('Beli', 'Buy')}
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          onDeleteUniverseItem(activeUniverse.id, selectedItem.id);
                                          setSelectedGalleryId(null);
                                        }}
                                        className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-400 hover:bg-rose-50 hover:text-rose-700 dark:hover:bg-rose-950/40 dark:hover:text-rose-400"
                                        aria-label={tr('Hapus', 'Delete')}
                                      >
                                        <Trash2 className="h-3.5 w-3.5" />
                                      </button>
                                    </div>
                                  </div>
                                </div>
                                {selectedItem.note && (
                                  <p className="mt-2.5 border-t border-slate-200/80 pt-2.5 whitespace-pre-line text-xs leading-relaxed text-slate-700 dark:border-slate-800 dark:text-slate-300">
                                    {selectedItem.note}
                                  </p>
                                )}
                              </div>
                            );
                          })()}
                        </div>
                      ) : (
                        <div className="mt-4 space-y-3">
                          {filteredUniverseItems.map((item) => {
                          const em = emitenMap.get(item.ticker);
                          const meta = getPriorityMeta(item.category);
                          const isEditing = editingUniItemId === item.id;
                          const isJustUpdated = lastPriorityUpdatedId === item.id;

                          return (
                            <div
                              key={item.id}
                              className={`relative overflow-hidden rounded-xl border bg-white py-4 pl-4 pr-4 transition-all dark:bg-slate-950/50 ${
                                isJustUpdated
                                  ? 'border-[#5B21B6] ring-2 ring-[#5B21B6]/30 dark:border-violet-400 dark:ring-violet-400/35'
                                  : 'border-slate-200 dark:border-slate-800'
                              }`}
                            >
                              <div
                                className={`absolute bottom-0 left-0 top-0 w-1.5 ${meta.accentBarClass}`}
                              />

                              <div className="space-y-3">
                                <div className="flex min-w-0 items-center gap-3">
                                  <EmitenLogo ticker={item.ticker} name={em?.name} size="md" />
                                  <div className="min-w-0 flex-1">
                                    <div className="flex min-w-0 items-center gap-x-2">
                                      <span className="shrink-0 font-mono text-sm font-bold text-slate-900 dark:text-white">
                                        {item.ticker}
                                      </span>
                                      {em && (
                                        <span className="truncate text-xs text-slate-500 dark:text-slate-400">
                                          {em.name}
                                        </span>
                                      )}
                                    </div>
                                    {em && (
                                      <div className="mt-0.5 flex min-w-0 items-center gap-x-2 text-xs text-slate-500 dark:text-slate-400">
                                        <span className="shrink-0 font-mono font-semibold tabular-nums text-slate-800 dark:text-slate-200">
                                          {formatRupiah(em.lastPrice)}
                                        </span>
                                        <span
                                          className={`shrink-0 font-mono text-[11px] font-medium tabular-nums ${
                                            em.changePct > 0
                                              ? 'text-emerald-700 dark:text-emerald-400'
                                              : em.changePct < 0
                                                ? 'text-rose-700 dark:text-rose-400'
                                                : 'text-slate-500'
                                          }`}
                                        >
                                          {formatPct(em.changePct)}
                                        </span>
                                        <span className="shrink-0">·</span>
                                        <span className="truncate">{em.sector}</span>
                                      </div>
                                    )}
                                  </div>
                                </div>

                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    {WATCHLIST_CATEGORIES.map((cat) => {
                                      const catMeta = CATEGORY_META[cat];
                                      const active =
                                        normalizeWatchlistCategory(item.category) === cat;
                                      return (
                                        <button
                                          key={cat}
                                          type="button"
                                          aria-pressed={active}
                                          onClick={() => {
                                            onUpdateUniverseItem(activeUniverse.id, item.id, {
                                              category: cat,
                                            });
                                            setLastPriorityUpdatedId(item.id);
                                          }}
                                          className={`inline-flex h-7 items-center gap-1.5 whitespace-nowrap rounded-md border px-2.5 text-[11px] font-bold transition-colors ${
                                            active
                                              ? catMeta.activeBtnClass
                                              : 'border-slate-200 text-slate-500 hover:bg-slate-50 dark:border-slate-800 dark:text-slate-400 dark:hover:bg-slate-800'
                                          }`}
                                        >
                                          <span className={`h-2 w-2 rounded-full ${catMeta.dotClass}`} />
                                          <span>{catMeta.label}</span>
                                        </button>
                                      );
                                    })}
                                  </div>

                                  <div className="ml-auto flex shrink-0 items-center gap-1.5">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        onAddWatchlistItem(
                                          todayWib,
                                          item.ticker,
                                          item.category,
                                          item.note
                                        )
                                      }
                                      title={tr(
                                        'Masukkan ke Watchlist Harian hari ini',
                                        "Send to today's Daily Watchlist"
                                      )}
                                      className="inline-flex h-7 items-center gap-1 whitespace-nowrap rounded-md border border-emerald-500/30 px-2 text-[11px] font-semibold text-emerald-700 transition-colors hover:bg-emerald-50 dark:border-emerald-500/40 dark:text-emerald-400 dark:hover:bg-emerald-950/40"
                                    >
                                      <ArrowRight className="h-3 w-3" />
                                      <span>{tr('Harian', 'Daily')}</span>
                                    </button>

                                    <button
                                      type="button"
                                      onClick={() => onQuickBuy(item.ticker)}
                                      className="inline-flex h-7 items-center whitespace-nowrap rounded-md border border-[#5B21B6]/30 px-2 text-[11px] font-semibold text-[#5B21B6] transition-colors hover:bg-[#5B21B6]/10 dark:border-violet-400/30 dark:text-violet-400 dark:hover:bg-violet-400/10"
                                    >
                                      + {tr('Beli', 'Buy')}
                                    </button>

                                    <button
                                      type="button"
                                      onClick={() => startEditingUniNote(item)}
                                      className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                                      aria-label={tr('Edit catatan emiten', 'Edit stock note')}
                                    >
                                      <Pencil className="h-3.5 w-3.5" />
                                    </button>

                                    <button
                                      type="button"
                                      onClick={() => onDeleteUniverseItem(activeUniverse.id, item.id)}
                                      className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-700 dark:hover:bg-rose-950/40 dark:hover:text-rose-400"
                                      aria-label={tr('Hapus dari kategori', 'Remove from category')}
                                    >
                                      <Trash2 className="h-3.5 w-3.5" />
                                    </button>
                                  </div>
                                </div>
                              </div>

                              <div className="mt-3 border-t border-slate-100 pt-2.5 dark:border-slate-800/80">
                                {isEditing ? (
                                  <div className="space-y-2">
                                    <textarea
                                      rows={2}
                                      value={editingUniNote}
                                      onChange={(e) => setEditingUniNote(e.target.value)}
                                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-[#5B21B6] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                                    />
                                    <div className="flex justify-end gap-2">
                                      <button
                                        type="button"
                                        onClick={() => setEditingUniItemId(null)}
                                        className="rounded-md border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-600 dark:border-slate-700 dark:text-slate-300"
                                      >
                                        {tr('Batal', 'Cancel')}
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => saveEditingUniNote(item.id)}
                                        className="rounded-md bg-[#5B21B6] px-3 py-1 text-xs font-semibold text-white hover:bg-[#4C1D95]"
                                      >
                                        {tr('Simpan Catatan', 'Save Note')}
                                      </button>
                                    </div>
                                  </div>
                                ) : item.note ? (
                                  <p className="whitespace-pre-line text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                                    {item.note}
                                  </p>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => startEditingUniNote(item)}
                                    className="text-xs italic text-slate-400 hover:text-slate-600 dark:text-slate-500 dark:hover:text-slate-300"
                                  >
                                    {tr(
                                      '+ Tambahkan catatan untuk emiten ini...',
                                      '+ Add note for this stock...'
                                    )}
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                          })}
                        </div>
                      )
                    ) : (
                      <div className="py-14 text-center text-xs text-slate-500 dark:text-slate-400">
                        {tr(
                          `Belum ada emiten yang cocok di kategori "${activeUniverse.name}". Tambahkan emiten dari panel kiri.`,
                          `No matching stocks in "${activeUniverse.name}" yet. Add stocks from the left panel.`
                        )}
                      </div>
                    )}
                  </>
                ) : (
                  <div className="flex flex-col items-center justify-center py-16 text-center">
                    <Layers className="h-8 w-8 text-slate-300 dark:text-slate-600" />
                    <p className="mt-3 text-sm font-medium text-slate-700 dark:text-slate-300">
                      {tr(
                        'Belum ada kategori Stock Universe',
                        'No Stock Universe categories yet'
                      )}
                    </p>
                    <p className="mt-1 max-w-sm text-xs text-slate-500 dark:text-slate-400">
                      {tr(
                        'Buat kategori seperti Core Blue Chip, Dividend Play, atau Swing Momentum untuk membangun daftar saham pilihan Anda sendiri.',
                        'Create categories like Core Blue Chip, Dividend Play, or Swing Momentum to build your personal stock universe.'
                      )}
                    </p>
                    <button
                      type="button"
                      onClick={openNewCategoryForm}
                      className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-[#5B21B6] px-4 py-2 text-xs font-semibold text-white hover:bg-[#4C1D95]"
                    >
                      <FolderPlus className="h-3.5 w-3.5" />
                      <span>{tr('Buat Kategori Pertama', 'Create First Category')}</span>
                    </button>
                  </div>
                )}
              </section>
            </div>
          )}
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB 3: STUDY CASE EMITEN                                            */}
      {/* =================================================================== */}
      {subTab === 'studycase' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <section className="td-card-interactive rounded-xl border border-slate-200 bg-white p-6 lg:col-span-5 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-start justify-between gap-2 border-b border-slate-200 pb-4 dark:border-slate-800">
              <div className="flex items-start gap-3">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-indigo-500/10 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-400">
                  <BookMarked className="h-4 w-4" />
                </div>
                <div>
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                    {scEditingId
                      ? tr('Edit Study Case Emiten', 'Edit Stock Study Case')
                      : tr('Catat Study Case Emiten', 'New Stock Study Case')}
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    {tr(
                      'Pilih 1 atau lebih emiten dari Database JCI lalu dokumentasikan riset, pola harga, atau evaluasi mendalam',
                      'Pick 1 or more stocks from JCI Database and record your thesis, chart patterns, or deep-dive notes'
                    )}
                  </p>
                </div>
              </div>
              {scEditingId && (
                <button
                  type="button"
                  onClick={handleCancelEditStudyCase}
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"
                  aria-label={tr('Batal edit', 'Cancel edit')}
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>

            <form onSubmit={handleStudyCaseSubmit} className="mt-5 space-y-4">
              <div>
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    {tr('Pilih Emiten (Bisa > 1 Emiten)', 'Select Stocks (Multi-Select)')}
                  </label>
                  {scTickers.length > 0 && (
                    <span className="font-mono text-[11px] font-semibold text-[#5B21B6] dark:text-violet-400">
                      {scTickers.length} {tr('dipilih', 'selected')}
                    </span>
                  )}
                </div>
                <EmitenCombobox
                  emitens={emitens}
                  value=""
                  excludeTickers={scTickers}
                  keepOpenOnSelect
                  onChange={(ticker) =>
                    setScTickers((prev) => (prev.includes(ticker) ? prev : [...prev, ticker]))
                  }
                  placeholder={tr(
                    'Tambah 1 atau lebih emiten dari Database JCI...',
                    'Add 1 or more stocks from JCI Database...'
                  )}
                />
                {scTickers.length > 0 && (
                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
                    {scTickers.map((ticker) => {
                      const em = emitenMap.get(ticker);
                      return (
                        <span
                          key={ticker}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-[#5B21B6]/30 bg-[#5B21B6]/8 px-2 py-1 text-xs font-semibold text-[#5B21B6] dark:border-violet-400/35 dark:bg-violet-400/12 dark:text-violet-300"
                        >
                          <EmitenLogo ticker={ticker} name={em?.name} size="xs" />
                          <span className="font-mono">{ticker}</span>
                          <button
                            type="button"
                            onClick={() =>
                              setScTickers((prev) => prev.filter((t) => t !== ticker))
                            }
                            aria-label={tr(`Hapus ${ticker}`, `Remove ${ticker}`)}
                            className="rounded p-0.5 opacity-70 transition-opacity hover:bg-[#5B21B6]/15 hover:opacity-100 dark:hover:bg-violet-400/20"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </span>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div className="sm:col-span-2">
                  <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                    {tr('Judul / Topik Study Case', 'Study Case Title / Topic')}
                  </label>
                  <input
                    type="text"
                    value={scTitle}
                    onChange={(e) => setScTitle(e.target.value)}
                    required
                    placeholder={tr(
                      'Contoh: Karakter Rebound MA50 & Foreign Flow',
                      'Example: MA50 Rebound Behavior & Foreign Flow'
                    )}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#5B21B6] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                    {tr('Tanggal', 'Date')}
                  </label>
                  <input
                    type="date"
                    value={scDate}
                    onChange={(e) => setScDate(e.target.value)}
                    required
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900 focus:border-[#5B21B6] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </div>
              </div>

              {/* Custom Tags for Study Case (Multi-Select Presets + Free Input) */}
              <div>
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-300">
                    <Tag className="h-3.5 w-3.5 text-slate-400" />
                    <span>{tr('Tag Custom (Opsional)', 'Custom Tags (Optional)')}</span>
                  </label>
                  <span className="font-mono text-[11px] text-slate-400">
                    {scTags.length}/{MAX_SC_TAGS}
                  </span>
                </div>

                <div className="mb-2 flex flex-wrap items-center gap-1.5">
                  {presetScTagOptions.map((preset) => {
                    const isSelected = scTags.some(
                      (t) => t.toLowerCase() === preset.toLowerCase()
                    );
                    return (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => handleToggleScTag(preset)}
                        aria-pressed={isSelected}
                        className={`rounded-md border px-2 py-1 text-[11px] font-semibold transition-colors ${
                          isSelected
                            ? 'border-[#5B21B6] bg-[#5B21B6] text-white shadow-2xs dark:border-violet-400 dark:bg-violet-500 dark:text-white'
                            : 'border-slate-200 bg-slate-50 text-slate-600 hover:border-[#5B21B6]/50 hover:bg-[#5B21B6]/5 hover:text-[#5B21B6] dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-300 dark:hover:border-violet-500/60 dark:hover:text-violet-300'
                        }`}
                      >
                        {isSelected ? '✓ ' : '+ '}
                        {preset}
                      </button>
                    );
                  })}
                </div>

                {scTags.filter(
                  (tag) => !presetScTagOptions.some((p) => p.toLowerCase() === tag.toLowerCase())
                ).length > 0 && (
                  <div className="mb-2 flex flex-wrap items-center gap-1.5">
                    {scTags
                      .filter(
                        (tag) =>
                          !presetScTagOptions.some((p) => p.toLowerCase() === tag.toLowerCase())
                      )
                      .map((tag) => (
                        <span
                          key={tag}
                          className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs font-medium ${getTagBadgeClass(
                            tag
                          )}`}
                        >
                          <span>#{tag}</span>
                          <button
                            type="button"
                            onClick={() => handleRemoveScTag(tag)}
                            aria-label={tr(`Hapus tag ${tag}`, `Remove tag ${tag}`)}
                            className="ml-0.5 rounded p-0.5 opacity-70 transition-opacity hover:opacity-100"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </span>
                      ))}
                  </div>
                )}

                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={scTagInput}
                    onChange={(e) => setScTagInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ',') {
                        e.preventDefault();
                        handleAddScTag(scTagInput);
                      } else if (e.key === 'Backspace' && !scTagInput && scTags.length > 0) {
                        handleRemoveScTag(scTags[scTags.length - 1]);
                      }
                    }}
                    placeholder={tr(
                      'Tambah tag sendiri (misal: Breakout, Katalis) lalu Enter...',
                      'Add your own custom tag & press Enter...'
                    )}
                    maxLength={24}
                    disabled={scTags.length >= MAX_SC_TAGS}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-[#5B21B6] focus:outline-none disabled:opacity-50 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                  <button
                    type="button"
                    onClick={() => handleAddScTag(scTagInput)}
                    disabled={!normalizeTag(scTagInput) || scTags.length >= MAX_SC_TAGS}
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>{tr('Tambah', 'Add')}</span>
                  </button>
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  {tr('Catatan Study Case', 'Study Case Notes')}
                </label>
                <textarea
                  rows={7}
                  value={scContent}
                  onChange={(e) => setScContent(e.target.value)}
                  required
                  placeholder={tr(
                    'Catat apa saja tentang emiten ini: perilaku harga saat earnings/dividen, pola akumulasi, katalis fundamental, risiko utama, atau pelajaran dari trade sebelumnya...',
                    'Document anything about this stock: price behavior around earnings/dividends, accumulation patterns, fundamental catalysts, key risks, or lessons learned...'
                  )}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm leading-relaxed text-slate-900 focus:border-[#5B21B6] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
              </div>

              <div className="flex items-center justify-end gap-2">
                {scEditingId && (
                  <button
                    type="button"
                    onClick={handleCancelEditStudyCase}
                    className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                  >
                    {tr('Batal', 'Cancel')}
                  </button>
                )}
                <button
                  type="submit"
                  disabled={scTickers.length === 0 || !scTitle.trim() || !scContent.trim()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#5B21B6] px-5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#4C1D95] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Check className="h-3.5 w-3.5" />
                  <span>
                    {scEditingId
                      ? tr('Perbarui Study Case', 'Update Study Case')
                      : tr('Simpan Study Case', 'Save Study Case')}
                  </span>
                </button>
              </div>
            </form>
          </section>

          <section className="td-card-interactive rounded-xl border border-slate-200 bg-white p-6 lg:col-span-7 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex flex-col justify-between gap-3 border-b border-slate-200 pb-4 sm:flex-row sm:items-center dark:border-slate-800">
              <div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  {tr('Arsip Study Case Emiten', 'Stock Study Case Archive')} ({filteredStudyCases.length})
                </h2>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  {tr(
                    'Kumpulan catatan riset dan pembelajaran khusus per emiten',
                    'Your dedicated research notes and playbook per stock'
                  )}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={scSearchQuery}
                    onChange={(e) => setScSearchQuery(e.target.value)}
                    placeholder={tr('Cari catatan...', 'Search notes...')}
                    className="w-40 rounded-lg border border-slate-300 bg-white py-1.5 pl-8 pr-2.5 text-xs text-slate-900 focus:border-[#5B21B6] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </div>

                <select
                  value={scTickerFilter}
                  onChange={(e) => setScTickerFilter(e.target.value)}
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-800 focus:border-[#5B21B6] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
                >
                  <option value="ALL">{tr('Semua Emiten', 'All Stocks')}</option>
                  {studyCaseTickers.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {studyCaseTagCounts.length > 0 && (
              <div className="mt-3 flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setScTagFilter('ALL')}
                  className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
                    scTagFilter === 'ALL'
                      ? 'border-[#5B21B6] bg-[#5B21B6] text-white dark:border-violet-500 dark:bg-violet-500 dark:text-white'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
                  }`}
                >
                  {tr('Semua Tag', 'All Tags')}
                </button>
                {studyCaseTagCounts.map(({ tag, count }) => {
                  const active = scTagFilter === tag;
                  return (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => setScTagFilter((prev) => (prev === tag ? 'ALL' : tag))}
                      className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs font-medium transition-colors ${
                        active
                          ? 'border-[#5B21B6] bg-[#5B21B6] text-white dark:border-violet-500 dark:bg-violet-500 dark:text-white'
                          : `${getTagBadgeClass(tag)} hover:opacity-90`
                      }`}
                    >
                      <span>#{tag}</span>
                      <span className="font-mono text-[10px] opacity-75">({count})</span>
                    </button>
                  );
                })}
              </div>
            )}

            {filteredStudyCases.length > 0 ? (
              <div className="mt-4 space-y-4">
                {filteredStudyCases.map((entry) => {
                  const entryTickers = getStudyCaseTickers(entry);
                  const primaryTicker = entryTickers[0] ?? entry.ticker;
                  const primaryEmiten = emitenMap.get(primaryTicker);
                  const isBeingEdited = scEditingId === entry.id;
                  const entryTags = entry.tags ?? [];
                  return (
                    <article
                      key={entry.id}
                      className={`rounded-xl border p-5 transition-colors ${
                        isBeingEdited
                          ? 'border-[#5B21B6] bg-[#5B21B6]/[0.03] dark:border-violet-400 dark:bg-violet-400/5'
                          : 'border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950/50'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex min-w-0 items-start gap-3">
                          {entryTickers.length <= 1 ? (
                            <EmitenLogo
                              ticker={primaryTicker}
                              name={primaryEmiten?.name}
                              size="md"
                            />
                          ) : (
                            <div className="flex -space-x-2 pt-0.5">
                              {entryTickers.slice(0, 3).map((t) => (
                                <EmitenLogo
                                  key={t}
                                  ticker={t}
                                  name={emitenMap.get(t)?.name}
                                  size="sm"
                                />
                              ))}
                            </div>
                          )}
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              {entryTickers.length <= 1 ? (
                                <>
                                  <span className="font-mono text-xs font-bold text-[#5B21B6] dark:text-violet-400">
                                    {primaryTicker}
                                  </span>
                                  {primaryEmiten && (
                                    <span className="truncate text-xs text-slate-500 dark:text-slate-400">
                                      {primaryEmiten.name}
                                    </span>
                                  )}
                                </>
                              ) : (
                                entryTickers.map((t) => {
                                  const em = emitenMap.get(t);
                                  return (
                                    <button
                                      key={t}
                                      type="button"
                                      onClick={() =>
                                        setScTickerFilter((prev) => (prev === t ? 'ALL' : t))
                                      }
                                      className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[11px] font-mono font-bold text-[#5B21B6] transition-colors hover:border-[#5B21B6]/40 dark:border-slate-700 dark:bg-slate-900 dark:text-violet-400"
                                    >
                                      <EmitenLogo ticker={t} name={em?.name} size="xs" />
                                      <span>{t}</span>
                                    </button>
                                  );
                                })
                              )}
                              <span className="text-slate-300 dark:text-slate-600">·</span>
                              <span className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                                {entry.date}
                              </span>
                            </div>
                            <h3 className="mt-1 text-sm font-semibold text-slate-900 dark:text-white">
                              {entry.title}
                            </h3>
                            {entryTags.length > 0 && (
                              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                                {entryTags.map((tag) => (
                                  <button
                                    key={tag}
                                    type="button"
                                    onClick={() =>
                                      setScTagFilter((prev) => (prev === tag ? 'ALL' : tag))
                                    }
                                    className={`rounded-md border px-2 py-0.5 text-[11px] font-medium transition-opacity hover:opacity-85 ${getTagBadgeClass(
                                      tag
                                    )}`}
                                  >
                                    #{tag}
                                  </button>
                                ))}
                              </div>
                            )}
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleEditStudyCase(entry)}
                            className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                            aria-label={tr('Edit study case', 'Edit study case')}
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteStudyCase(entry.id)}
                            className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-700 dark:hover:bg-rose-950/40 dark:hover:text-rose-400"
                            aria-label={tr('Hapus study case', 'Delete study case')}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      <div className="mt-3 border-t border-slate-100 pt-3 dark:border-slate-800/80">
                        <p className="whitespace-pre-line text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                          {entry.content}
                        </p>
                      </div>
                    </article>
                  );
                })}
              </div>
            ) : (
              <div className="py-14 text-center text-xs text-slate-500 dark:text-slate-400">
                {tr(
                  'Belum ada catatan study case yang cocok. Pilih emiten di panel kiri untuk mulai mencatat.',
                  'No matching study case notes yet. Pick a stock on the left to start documenting.'
                )}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
};
