import type {
  DailyWatchlist,
  StockUniverseCategory,
  WatchlistCategory,
  WatchlistItem,
} from '../types';

export const PRIORITY_TIERS: readonly WatchlistCategory[] = [
  'S',
  'A',
  'B',
  'C',
  'D',
  'E',
  'F',
] as const;

export const PRIORITY_ORDER: Record<WatchlistCategory, number> = {
  S: 0,
  A: 1,
  B: 2,
  C: 3,
  D: 4,
  E: 5,
  F: 6,
};

export interface PriorityTierMeta {
  id: WatchlistCategory;
  label: string;
  badgeCls: string;
  dotClass: string;
  accentBarClass: string;
  activeBtnClass: string;
  galleryCardClass: string;
  galleryTextClass: string;
}

export const PRIORITY_META: Record<WatchlistCategory, PriorityTierMeta> = {
  S: {
    id: 'S',
    label: 'S',
    badgeCls: 'bg-violet-500/14 text-violet-700 dark:text-violet-300',
    dotClass: 'bg-violet-500',
    accentBarClass: 'bg-violet-500',
    activeBtnClass:
      'border-violet-500 bg-violet-50 text-violet-800 dark:border-violet-400/70 dark:bg-violet-950/60 dark:text-violet-300',
    galleryCardClass:
      'border-violet-300/90 bg-violet-50/40 hover:border-violet-500 dark:border-violet-800/80 dark:bg-violet-950/25 dark:hover:border-violet-500',
    galleryTextClass: 'text-violet-700 dark:text-violet-300',
  },
  A: {
    id: 'A',
    label: 'A',
    badgeCls: 'bg-emerald-500/14 text-emerald-700 dark:text-emerald-400',
    dotClass: 'bg-emerald-500',
    accentBarClass: 'bg-emerald-500',
    activeBtnClass:
      'border-emerald-500 bg-emerald-50 text-emerald-800 dark:border-emerald-500/70 dark:bg-emerald-950/50 dark:text-emerald-300',
    galleryCardClass:
      'border-emerald-300/90 bg-emerald-50/40 hover:border-emerald-500 dark:border-emerald-800/80 dark:bg-emerald-950/20 dark:hover:border-emerald-500',
    galleryTextClass: 'text-emerald-700 dark:text-emerald-400',
  },
  B: {
    id: 'B',
    label: 'B',
    badgeCls: 'bg-sky-500/14 text-sky-700 dark:text-sky-400',
    dotClass: 'bg-sky-500',
    accentBarClass: 'bg-sky-500',
    activeBtnClass:
      'border-sky-500 bg-sky-50 text-sky-800 dark:border-sky-500/70 dark:bg-sky-950/50 dark:text-sky-300',
    galleryCardClass:
      'border-sky-300/90 bg-sky-50/40 hover:border-sky-500 dark:border-sky-800/80 dark:bg-sky-950/20 dark:hover:border-sky-500',
    galleryTextClass: 'text-sky-700 dark:text-sky-400',
  },
  C: {
    id: 'C',
    label: 'C',
    badgeCls: 'bg-amber-500/14 text-amber-700 dark:text-amber-400',
    dotClass: 'bg-amber-500',
    accentBarClass: 'bg-amber-500',
    activeBtnClass:
      'border-amber-500 bg-amber-50 text-amber-800 dark:border-amber-500/70 dark:bg-amber-950/50 dark:text-amber-300',
    galleryCardClass:
      'border-amber-300/90 bg-amber-50/40 hover:border-amber-500 dark:border-amber-800/80 dark:bg-amber-950/20 dark:hover:border-amber-500',
    galleryTextClass: 'text-amber-700 dark:text-amber-400',
  },
  D: {
    id: 'D',
    label: 'D',
    badgeCls: 'bg-slate-500/14 text-slate-700 dark:text-slate-300',
    dotClass: 'bg-slate-400',
    accentBarClass: 'bg-slate-400',
    activeBtnClass:
      'border-slate-500 bg-slate-100 text-slate-800 dark:border-slate-500 dark:bg-slate-800 dark:text-slate-200',
    galleryCardClass:
      'border-slate-300/90 bg-slate-50/60 hover:border-slate-400 dark:border-slate-700 dark:bg-slate-900/60 dark:hover:border-slate-500',
    galleryTextClass: 'text-slate-600 dark:text-slate-400',
  },
  E: {
    id: 'E',
    label: 'E',
    badgeCls: 'bg-orange-500/14 text-orange-700 dark:text-orange-400',
    dotClass: 'bg-orange-500',
    accentBarClass: 'bg-orange-500',
    activeBtnClass:
      'border-orange-500 bg-orange-50 text-orange-800 dark:border-orange-500/70 dark:bg-orange-950/50 dark:text-orange-300',
    galleryCardClass:
      'border-orange-300/90 bg-orange-50/40 hover:border-orange-500 dark:border-orange-800/80 dark:bg-orange-950/20 dark:hover:border-orange-500',
    galleryTextClass: 'text-orange-700 dark:text-orange-400',
  },
  F: {
    id: 'F',
    label: 'F',
    badgeCls: 'bg-rose-500/14 text-rose-700 dark:text-rose-400',
    dotClass: 'bg-rose-500',
    accentBarClass: 'bg-rose-500',
    activeBtnClass:
      'border-rose-500 bg-rose-50 text-rose-800 dark:border-rose-500/70 dark:bg-rose-950/50 dark:text-rose-300',
    galleryCardClass:
      'border-rose-300/90 bg-rose-50/40 hover:border-rose-500 dark:border-rose-800/80 dark:bg-rose-950/20 dark:hover:border-rose-500',
    galleryTextClass: 'text-rose-700 dark:text-rose-400',
  },
};

export function normalizeWatchlistCategory(raw: unknown): WatchlistCategory {
  if (typeof raw !== 'string') return 'B';
  const upper = raw.trim().toUpperCase();
  if (
    upper === 'S' ||
    upper === 'A' ||
    upper === 'B' ||
    upper === 'C' ||
    upper === 'D' ||
    upper === 'E' ||
    upper === 'F'
  ) {
    return upper;
  }
  switch (raw.trim().toLowerCase()) {
    case 'priority':
      return 'S';
    case 'potential':
      return 'A';
    case 'netral':
      return 'B';
    case 'ragu':
      return 'D';
    default:
      return 'B';
  }
}

export function getPriorityMeta(raw: unknown): PriorityTierMeta {
  return PRIORITY_META[normalizeWatchlistCategory(raw)];
}

export function getPriorityOrder(raw: unknown): number {
  return PRIORITY_ORDER[normalizeWatchlistCategory(raw)];
}

function normalizeItems(items: WatchlistItem[]): WatchlistItem[] {
  return items.map((item) => {
    const normalized = normalizeWatchlistCategory(item.category);
    return normalized === item.category ? item : { ...item, category: normalized };
  });
}

export function normalizeDailyWatchlists(list: DailyWatchlist[]): DailyWatchlist[] {
  return list.map((wl) => ({
    ...wl,
    items: Array.isArray(wl.items) ? normalizeItems(wl.items) : [],
  }));
}

export function normalizeStockUniverse(list: StockUniverseCategory[]): StockUniverseCategory[] {
  return list.map((cat) => ({
    ...cat,
    items: Array.isArray(cat.items) ? normalizeItems(cat.items) : [],
  }));
}
