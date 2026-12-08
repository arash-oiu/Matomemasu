export const DEFAULT_TRADE_TAGS: string[] = [
  'Swing',
  'Scalping',
  'Pancing',
  'EW',
  'VWAP',
  'Structure',
  '4Horsemen',
  '3Musketeer',
  '2AT',
  'SRisk',
  'Retest',
];

export const DEFAULT_STUDY_CASE_TAGS: string[] = [
  'Swing',
  'Scalping',
  'Pancing',
  'EW',
  'VWAP',
  'Structure',
  '4Horsemen',
  '3Musketeer',
  '2AT',
  'SRisk',
  'Retest',
];

export const REMOVED_LEGACY_TAGS = new Set<string>([
  'investing',
  'blue chip',
  'cutloss',
  'cut loss',
  'dividend',
  'rebalancing',
]);

export function normalizeTag(raw: string): string {
  return raw
    .replace(/^#+/, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 24);
}

const TAG_PALETTES = [
  'border-sky-200/90 bg-sky-50 text-sky-800 dark:border-sky-800/70 dark:bg-sky-950/50 dark:text-sky-300',
  'border-emerald-200/90 bg-emerald-50 text-emerald-800 dark:border-emerald-800/70 dark:bg-emerald-950/50 dark:text-emerald-300',
  'border-amber-200/90 bg-amber-50 text-amber-800 dark:border-amber-800/70 dark:bg-amber-950/50 dark:text-amber-300',
  'border-indigo-200/90 bg-indigo-50 text-indigo-800 dark:border-indigo-800/70 dark:bg-indigo-950/50 dark:text-indigo-300',
  'border-teal-200/90 bg-teal-50 text-teal-800 dark:border-teal-800/70 dark:bg-teal-950/50 dark:text-teal-300',
  'border-purple-200/90 bg-purple-50 text-purple-800 dark:border-purple-800/70 dark:bg-purple-950/50 dark:text-purple-300',
  'border-rose-200/90 bg-rose-50 text-rose-800 dark:border-rose-800/70 dark:bg-rose-950/50 dark:text-rose-300',
  'border-slate-200 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300',
];

export function getTagBadgeClass(tag: string): string {
  const lower = tag.trim().toLowerCase();
  if (lower.includes('swing')) return TAG_PALETTES[0];
  if (lower.includes('scalp')) return TAG_PALETTES[2];
  if (lower.includes('pancing')) return TAG_PALETTES[4];
  if (lower === 'ew' || lower.includes('elliott')) return TAG_PALETTES[3];
  if (lower.includes('vwap')) return TAG_PALETTES[5];
  if (lower.includes('structure')) return TAG_PALETTES[1];
  if (lower.includes('4horsemen')) return TAG_PALETTES[6];
  if (lower.includes('3musketeer')) return TAG_PALETTES[0];
  if (lower === '2at') return TAG_PALETTES[2];
  if (lower.includes('srisk')) return TAG_PALETTES[6];
  if (lower.includes('retest')) return TAG_PALETTES[4];

  let hash = 0;
  for (let i = 0; i < lower.length; i++) {
    hash = lower.charCodeAt(i) + ((hash << 5) - hash);
  }
  return TAG_PALETTES[Math.abs(hash) % TAG_PALETTES.length];
}
