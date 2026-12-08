import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  CandlestickChart,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Edit3,
  Plus,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Upload,
  X,
} from 'lucide-react';
import type { Emiten, IdxSector } from '../types';
import { IDX_GROUPS, IDX_SECTORS } from '../data/idxEmitens';
import { formatPct, formatRupiah } from '../utils/portfolioEngine';
import { EmitenLogo } from './EmitenLogo';
import { useLanguage } from '../contexts/LanguageContext';

const PAGE_SIZE_OPTIONS = [10, 25, 50] as const;

type MarketCapTier = 'ALL' | 'MEGA' | 'BIG' | 'MID' | 'SMALL';
type SortColumn = 'ticker' | 'marketCap' | 'price' | 'changePct';

function formatMarketCap(value?: number): string {
  if (!value || !Number.isFinite(value) || value <= 0) return '—';
  if (value >= 1_000_000_000_000) {
    const trillions = value / 1_000_000_000_000;
    const digits = trillions >= 100 ? 1 : 2;
    return `Rp ${trillions.toLocaleString('id-ID', { maximumFractionDigits: digits })} T`;
  }
  if (value >= 1_000_000_000) {
    const billions = value / 1_000_000_000;
    return `Rp ${billions.toLocaleString('id-ID', { maximumFractionDigits: 1 })} M`;
  }
  return formatRupiah(value, true);
}

function matchesMarketCapTier(marketCap: number | undefined, tier: MarketCapTier): boolean {
  if (tier === 'ALL') return true;
  const mc = marketCap ?? 0;
  if (mc <= 0) return false;
  if (tier === 'MEGA') return mc >= 100_000_000_000_000;
  if (tier === 'BIG') return mc >= 10_000_000_000_000 && mc < 100_000_000_000_000;
  if (tier === 'MID') return mc >= 1_000_000_000_000 && mc < 10_000_000_000_000;
  return mc < 1_000_000_000_000;
}

function mapRawSectorToIdx(raw?: string): IdxSector {
  const s = String(raw || '').toLowerCase();
  if (s.includes('keuangan') || s.includes('financ') || s.includes('bank')) return 'Keuangan';
  if (s.includes('energi') || s.includes('energy') || s.includes('coal') || s.includes('oil')) return 'Energi';
  if (s.includes('baku') || s.includes('basic') || s.includes('material')) return 'Barang Baku';
  if (s.includes('non-primer') || s.includes('non primer') || s.includes('cyclical')) return 'Barang Konsumen Non-Primer';
  if (s.includes('primer') || s.includes('non-cyclical') || s.includes('consumer')) return 'Barang Konsumen Primer';
  if (s.includes('infrastruktur') || s.includes('infrastructure')) return 'Infrastruktur';
  if (s.includes('teknologi') || s.includes('tech')) return 'Teknologi';
  if (s.includes('properti') || s.includes('propert') || s.includes('real estat')) return 'Properti & Real Estat';
  if (s.includes('kesehatan') || s.includes('health')) return 'Kesehatan';
  if (s.includes('transport') || s.includes('logistik') || s.includes('logistic')) return 'Transportasi & Logistik';
  return 'Perindustrian';
}

function mapRawBoardToIdx(raw?: string): Emiten['board'] {
  const s = String(raw || '').toLowerCase();
  if (s.includes('pemantauan khusus') || s.includes('watchlist')) return 'Pemantauan Khusus';
  if (s.includes('utama') || s.includes('main')) return 'Utama';
  return 'Pengembangan';
}

function parseCsvRow(line: string, delimiter: string): string[] {
  const result: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
    } else if (ch === delimiter && !inQuotes) {
      result.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  result.push(cur.trim());
  return result;
}

function parseIdxImportText(content: string): Emiten[] {
  const lines = content
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) return [];

  const firstLine = lines[0];
  const delimiter = firstLine.includes(';') ? ';' : firstLine.includes('\t') ? '\t' : ',';
  const headerCols = parseCsvRow(firstLine, delimiter).map((c) => c.toLowerCase());

  const findColIdx = (keywords: string[]) =>
    headerCols.findIndex((h) => keywords.some((kw) => h.includes(kw)));

  const codeIdx = findColIdx(['kode', 'code', 'ticker', 'symbol', 'emiten']);
  const nameIdx = findColIdx(['nama', 'name', 'company', 'perusahaan']);
  const sectorIdx = findColIdx(['sektor', 'sector']);
  const boardIdx = findColIdx(['papan', 'board']);
  const hasHeader = codeIdx !== -1 || nameIdx !== -1;

  const startIdx = hasHeader ? 1 : 0;
  const dedup = new Map<string, Emiten>();

  for (let i = startIdx; i < lines.length; i++) {
    const cols = parseCsvRow(lines[i], delimiter);
    let rawCode = codeIdx >= 0 ? cols[codeIdx] : cols[0];
    rawCode = String(rawCode || '')
      .replace(/\.JK$/i, '')
      .trim()
      .toUpperCase();

    // Fallback: if first column is row number (e.g., "1,AALI,...") check column 1
    if (!/^[A-Z]{4}$/.test(rawCode) && cols.length > 1) {
      const alt = String(cols[1] || '')
        .replace(/\.JK$/i, '')
        .trim()
        .toUpperCase();
      if (/^[A-Z]{4}$/.test(alt)) rawCode = alt;
    }
    if (!/^[A-Z]{4}$/.test(rawCode)) continue;

    const rawName =
      nameIdx >= 0 && cols[nameIdx]
        ? cols[nameIdx]
        : cols.length > 1 && cols[1].toUpperCase() !== rawCode
          ? cols[1]
          : `${rawCode} Tbk`;
    const cleanName = rawName.replace(/^PT\.?\s+/i, '').replace(/\.$/, '').trim() || `${rawCode} Tbk`;
    const sector = sectorIdx >= 0 ? mapRawSectorToIdx(cols[sectorIdx]) : 'Perindustrian';
    const board = boardIdx >= 0 ? mapRawBoardToIdx(cols[boardIdx]) : 'Pengembangan';

    dedup.set(rawCode, {
      ticker: rawCode,
      name: cleanName,
      sector,
      subsector: sector,
      group: 'Independen / Swasta',
      board,
      lastPrice: 50,
      prevClose: 50,
      changePct: 0,
      priceSource: 'referensi',
    });
  }

  return Array.from(dedup.values());
}

interface EmitenDatabaseViewProps {
  emitens: Emiten[];
  isSyncingPrices: boolean;
  lastPriceSyncLabel: string;
  onSyncAllIdxEmitens: () => void;
  onSaveEmiten: (emiten: Emiten) => void;
  onImportEmitens: (imported: Emiten[]) => void;
  onQuickBuy: (ticker: string) => void;
  onOpenChart?: (ticker: string) => void;
}

export const EmitenDatabaseView: React.FC<EmitenDatabaseViewProps> = ({
  emitens,
  isSyncingPrices,
  lastPriceSyncLabel,
  onSyncAllIdxEmitens,
  onSaveEmiten,
  onImportEmitens,
  onQuickBuy,
  onOpenChart,
}) => {
  const { tr } = useLanguage();
  const [search, setSearch] = useState('');
  const [sectorFilter, setSectorFilter] = useState<string>('ALL');
  const [groupFilter, setGroupFilter] = useState<string>('ALL');
  const [marketCapFilter, setMarketCapFilter] = useState<MarketCapTier>('ALL');
  const [isFilterOpen, setIsFilterOpen] = useState(false);
  const filterBoxRef = useRef<HTMLDivElement | null>(null);
  const importInputRef = useRef<HTMLInputElement | null>(null);
  const [sortBy, setSortBy] = useState<SortColumn>('ticker');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [pageSize, setPageSize] = useState<number>(25);
  const [currentPage, setCurrentPage] = useState(1);

  const handleCsvFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = parseIdxImportText(text);
      if (parsed.length > 0) {
        onImportEmitens(parsed);
      }
    } catch {
      // ignore invalid file read
    }
  };

  useEffect(() => {
    if (!isFilterOpen) return;
    const handleOutsideClick = (event: MouseEvent) => {
      if (filterBoxRef.current && !filterBoxRef.current.contains(event.target as Node)) {
        setIsFilterOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [isFilterOpen]);

  const activeFilterCount =
    (sectorFilter !== 'ALL' ? 1 : 0) +
    (groupFilter !== 'ALL' ? 1 : 0) +
    (marketCapFilter !== 'ALL' ? 1 : 0);

  const resetAllFilters = () => {
    setSectorFilter('ALL');
    setGroupFilter('ALL');
    setMarketCapFilter('ALL');
  };

  const marketCapOptions: Array<{ id: MarketCapTier; label: string; range: string }> = [
    { id: 'ALL', label: tr('Semua Market Cap', 'All Market Caps'), range: tr('Semua skala', 'All sizes') },
    { id: 'MEGA', label: 'Mega Cap', range: '≥ Rp 100 T' },
    { id: 'BIG', label: 'Big Cap', range: 'Rp 10 T – 100 T' },
    { id: 'MID', label: 'Mid Cap', range: 'Rp 1 T – 10 T' },
    { id: 'SMALL', label: 'Small Cap', range: '< Rp 1 T' },
  ];

  const handleSort = (column: SortColumn) => {
    if (sortBy === column) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(column);
      setSortDir(column === 'ticker' ? 'asc' : 'desc');
    }
  };

  const renderSortIcon = (column: SortColumn) => {
    if (sortBy !== column) {
      return (
        <ArrowUpDown className="h-3.5 w-3.5 text-slate-400 transition-colors group-hover:text-slate-600 dark:text-slate-500 dark:group-hover:text-slate-300" />
      );
    }
    return sortDir === 'asc' ? (
      <ArrowUp className="h-3.5 w-3.5 text-[#5B21B6] dark:text-violet-400" />
    ) : (
      <ArrowDown className="h-3.5 w-3.5 text-[#5B21B6] dark:text-violet-400" />
    );
  };

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingEmiten, setEditingEmiten] = useState<Emiten | null>(null);
  const [ticker, setTicker] = useState('');
  const [name, setName] = useState('');
  const [sector, setSector] = useState<IdxSector>('Keuangan');
  const [subsector, setSubsector] = useState('');
  const [group, setGroup] = useState('Independen / Swasta');
  const [customGroup, setCustomGroup] = useState('');
  const [board, setBoard] = useState<Emiten['board']>('Utama');
  const [lastPrice, setLastPrice] = useState('');
  const [formError, setFormError] = useState('');

  useEffect(() => {
    if (!isFormOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsFormOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isFormOpen]);

  const allGroups = useMemo(() => {
    const set = new Set<string>([...IDX_GROUPS, ...emitens.map((e) => e.group)]);
    return Array.from(set).sort();
  }, [emitens]);

  const filteredEmitens = useMemo(() => {
    const q = search.trim().toLowerCase();
    return emitens
      .filter((e) => {
        if (sectorFilter !== 'ALL' && e.sector !== sectorFilter) return false;
        if (groupFilter !== 'ALL' && e.group !== groupFilter) return false;
        if (!matchesMarketCapTier(e.marketCap, marketCapFilter)) return false;
        if (q) {
          const hay = `${e.ticker} ${e.name} ${e.sector} ${e.subsector} ${e.group}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const multiplier = sortDir === 'asc' ? 1 : -1;
        if (sortBy === 'marketCap') return ((a.marketCap ?? 0) - (b.marketCap ?? 0)) * multiplier;
        if (sortBy === 'price') return (a.lastPrice - b.lastPrice) * multiplier;
        if (sortBy === 'changePct') return (a.changePct - b.changePct) * multiplier;
        return a.ticker.localeCompare(b.ticker) * multiplier;
      });
  }, [emitens, search, sectorFilter, groupFilter, marketCapFilter, sortBy, sortDir]);

  useEffect(() => {
    setCurrentPage(1);
  }, [search, sectorFilter, groupFilter, marketCapFilter, sortBy, sortDir, pageSize]);

  const totalPages = Math.max(1, Math.ceil(filteredEmitens.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedEmitens = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredEmitens.slice(start, start + pageSize);
  }, [filteredEmitens, safePage, pageSize]);

  const sectorCountSummary = useMemo(() => {
    const map = new Map<string, number>();
    for (const e of emitens) {
      map.set(e.sector, (map.get(e.sector) ?? 0) + 1);
    }
    return map.size;
  }, [emitens]);

  const openAddForm = () => {
    setEditingEmiten(null);
    setTicker('');
    setName('');
    setSector('Keuangan');
    setSubsector('');
    setGroup('Independen / Swasta');
    setCustomGroup('');
    setBoard('Utama');
    setLastPrice('');
    setFormError('');
    setIsFormOpen(true);
  };

  const openEditForm = (em: Emiten) => {
    setEditingEmiten(em);
    setTicker(em.ticker);
    setName(em.name);
    setSector(em.sector);
    setSubsector(em.subsector);
    setGroup(allGroups.includes(em.group) ? em.group : 'CUSTOM');
    setCustomGroup(allGroups.includes(em.group) ? '' : em.group);
    setBoard(em.board);
    setLastPrice(String(em.lastPrice));
    setFormError('');
    setIsFormOpen(true);
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTicker = ticker.trim().toUpperCase();
    if (!/^[A-Z]{4}$/.test(cleanTicker)) {
      setFormError("Kode emiten JCI'S harus tepat 4 huruf kapital (contoh: BBCA, BBRI).");
      return;
    }
    if (!name.trim()) {
      setFormError('Nama emiten wajib diisi.');
      return;
    }
    const priceNum = Math.round(Number(lastPrice));
    if (!Number.isFinite(priceNum) || priceNum <= 0) {
      setFormError('Harga terakhir harus lebih dari Rp 0.');
      return;
    }
    const resolvedGroup =
      group === 'CUSTOM' ? customGroup.trim() || 'Independen / Swasta' : group;

    onSaveEmiten({
      ticker: cleanTicker,
      name: name.trim(),
      sector,
      subsector: subsector.trim() || sector,
      group: resolvedGroup,
      board,
      lastPrice: priceNum,
      prevClose: editingEmiten ? editingEmiten.prevClose : priceNum,
      changePct:
        editingEmiten && editingEmiten.prevClose > 0
          ? Number((((priceNum - editingEmiten.prevClose) / editingEmiten.prevClose) * 100).toFixed(2))
          : 0,
      marketCap: editingEmiten?.marketCap,
      priceUpdatedAt: new Date().toISOString(),
      priceSource: editingEmiten && editingEmiten.lastPrice === priceNum ? editingEmiten.priceSource : 'manual',
      isCustom: true,
    });
    setIsFormOpen(false);
  };

  return (
    <div className="space-y-6">
      {/* Header Toolbar */}
      <div className="td-card-interactive flex flex-col justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5 lg:flex-row lg:items-center dark:border-slate-800 dark:bg-slate-900">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            {tr("Database — Saham Indonesia (JCI'S)", "Database — Indonesian Stocks (JCI'S)")}
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            {emitens.length} {tr('emiten', 'stocks')} · {sectorCountSummary}{' '}
            {tr('sektor IDX-IC', 'IDX-IC sectors')} · {allGroups.length}{' '}
            {tr('grup konglomerasi', 'conglomerate groups')} ·{' '}
            {tr('Pembaruan terakhir:', 'Last sync:')} {lastPriceSyncLabel}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={importInputRef}
            type="file"
            accept=".csv,.tsv,.txt"
            onChange={handleCsvFileChange}
            className="hidden"
          />
          <button
            type="button"
            disabled={isSyncingPrices}
            onClick={() => importInputRef.current?.click()}
            title={tr(
              "Impor daftar emiten resmi JCI'S (.csv / .txt) lalu otomatis tarik harga Yahoo Finance",
              "Import JCI'S stock list (.csv / .txt) and auto-sync Yahoo Finance prices"
            )}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <Upload className="h-3.5 w-3.5" />
            <span>{tr("Impor CSV JCI'S", "Import JCI'S CSV")}</span>
          </button>
          <button
            type="button"
            disabled={isSyncingPrices}
            onClick={onSyncAllIdxEmitens}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isSyncingPrices ? 'animate-spin' : ''}`} />
            <span>
              {isSyncingPrices
                ? tr("Menyinkronkan Semua JCI'S...", "Syncing All JCI'S...")
                : tr("Sync Semua Harga JCI'S", "Sync All JCI'S Quotes")}
            </span>
          </button>
          <button
            type="button"
            onClick={openAddForm}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#5B21B6] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#4C1D95]"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{tr('Tambah Emiten', 'Add Stock')}</span>
          </button>
        </div>
      </div>

      {/* Search + Selectable Filter Box + Sort + Page Size */}
      <div className="td-card-interactive space-y-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-col gap-3 md:flex-row md:items-center">
          {/* Search Input */}
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={tr(
                'Cari kode, nama perusahaan, subsektor, grup...',
                'Search ticker, company name, subsector, group...'
              )}
              className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-8 text-xs text-slate-900 focus:border-[#5B21B6] focus:outline-none focus:ring-2 focus:ring-[#5B21B6]/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label={tr('Hapus pencarian', 'Clear search')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {/* Selectable Filter Options Box beside Search */}
          <div ref={filterBoxRef} className="relative shrink-0">
            <button
              type="button"
              onClick={() => setIsFilterOpen((prev) => !prev)}
              aria-expanded={isFilterOpen}
              className={`inline-flex w-full items-center justify-between gap-2 rounded-lg border px-3.5 py-2 text-xs font-semibold transition-colors md:w-auto ${
                isFilterOpen || activeFilterCount > 0
                  ? 'border-[#5B21B6] bg-[#5B21B6]/10 text-[#5B21B6] dark:border-violet-400 dark:bg-violet-400/15 dark:text-violet-300'
                  : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800'
              }`}
            >
              <span className="inline-flex items-center gap-1.5">
                <SlidersHorizontal className="h-3.5 w-3.5" />
                <span>{tr('Filter Emiten', 'Filter Stocks')}</span>
                {activeFilterCount > 0 && (
                  <span className="ml-0.5 inline-flex h-4 min-w-[16px] items-center justify-center rounded bg-[#5B21B6] px-1 font-mono text-[10px] font-bold text-white dark:bg-violet-400 dark:text-slate-950">
                    {activeFilterCount}
                  </span>
                )}
              </span>
              <ChevronDown
                className={`h-3.5 w-3.5 transition-transform ${isFilterOpen ? 'rotate-180' : ''}`}
              />
            </button>

            {isFilterOpen && (
              <div className="absolute right-0 z-30 mt-2 w-full min-w-[300px] rounded-xl border border-slate-200 bg-white p-4 shadow-xl sm:w-[360px] dark:border-slate-700 dark:bg-slate-900">
                <div className="mb-3 flex items-center justify-between border-b border-slate-200 pb-2.5 dark:border-slate-800">
                  <span className="text-xs font-semibold text-slate-900 dark:text-white">
                    {tr('Opsi Filter Database', 'Database Filter Options')}
                  </span>
                  {activeFilterCount > 0 && (
                    <button
                      type="button"
                      onClick={resetAllFilters}
                      className="text-[11px] font-medium text-[#5B21B6] hover:underline dark:text-violet-400"
                    >
                      {tr('Reset Semua', 'Reset All')}
                    </button>
                  )}
                </div>

                <div className="space-y-3.5">
                  {/* Sector Filter */}
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-400">
                      {tr('Sektor (IDX-IC)', 'Sector (IDX-IC)')}
                    </label>
                    <select
                      value={sectorFilter}
                      onChange={(e) => setSectorFilter(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-800 focus:border-[#5B21B6] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
                    >
                      <option value="ALL">
                        {tr('Semua Sektor', 'All Sectors')} ({IDX_SECTORS.length})
                      </option>
                      {IDX_SECTORS.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Conglomerate Group Filter */}
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-400">
                      {tr('Grup Konglomerasi', 'Conglomerate Group')}
                    </label>
                    <select
                      value={groupFilter}
                      onChange={(e) => setGroupFilter(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-800 focus:border-[#5B21B6] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
                    >
                      <option value="ALL">
                        {tr('Semua Grup Konglomerasi', 'All Conglomerate Groups')}
                      </option>
                      {allGroups.map((g) => (
                        <option key={g} value={g}>
                          {g}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Market Cap Filter (Yahoo Finance) */}
                  <div>
                    <div className="mb-1.5 flex items-center justify-between">
                      <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
                        Market Cap (Yahoo Finance)
                      </label>
                      {marketCapFilter !== 'ALL' && (
                        <button
                          type="button"
                          onClick={() => setMarketCapFilter('ALL')}
                          className="text-[11px] text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                        >
                          {tr('Hapus', 'Clear')}
                        </button>
                      )}
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      {marketCapOptions.map((opt) => {
                        const selected = marketCapFilter === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => setMarketCapFilter(opt.id)}
                            className={`rounded-lg border px-2.5 py-2 text-left transition-colors ${
                              opt.id === 'ALL' ? 'col-span-2' : ''
                            } ${
                              selected
                                ? 'border-[#5B21B6] bg-[#5B21B6]/10 text-[#5B21B6] dark:border-violet-400 dark:bg-violet-400/15 dark:text-violet-300'
                                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300 dark:hover:bg-slate-800'
                            }`}
                          >
                            <div className="text-xs font-semibold">{opt.label}</div>
                            <div className="font-mono text-[10px] opacity-80">{opt.range}</div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-slate-200 pt-3 dark:border-slate-800">
                  <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                    {filteredEmitens.length} {tr('emiten cocok', 'matching stocks')}
                  </span>
                  <button
                    type="button"
                    onClick={() => setIsFilterOpen(false)}
                    className="rounded-lg bg-[#5B21B6] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#4C1D95]"
                  >
                    {tr('Selesai', 'Done')}
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Sort Select */}
          <div className="shrink-0 md:w-52">
            <select
              value={sortBy}
              onChange={(e) => {
                const next = e.target.value as SortColumn;
                setSortBy(next);
                setSortDir(next === 'ticker' ? 'asc' : 'desc');
              }}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-800 focus:border-[#5B21B6] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
            >
              <option value="ticker">{tr('Urut: Kode A-Z', 'Sort: Ticker A-Z')}</option>
              <option value="marketCap">
                {tr('Urut: Market Cap Terbesar', 'Sort: Largest Market Cap')}
              </option>
              <option value="price">{tr('Urut: Harga Tertinggi', 'Sort: Highest Price')}</option>
              <option value="changePct">{tr('Urut: Perubahan %', 'Sort: Change %')}</option>
            </select>
          </div>

          {/* Page Size Switch (10 / 25 / 50) */}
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

        {/* Active Filter Summary Strip */}
        {activeFilterCount > 0 && (
          <div className="flex flex-wrap items-center gap-2 border-t border-slate-200 pt-3 text-xs dark:border-slate-800">
            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              {tr('Filter aktif:', 'Active filters:')}
            </span>
            {sectorFilter !== 'ALL' && (
              <span className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                <span>
                  {tr('Sektor:', 'Sector:')} {sectorFilter}
                </span>
                <button
                  type="button"
                  onClick={() => setSectorFilter('ALL')}
                  className="text-slate-400 hover:text-slate-700 dark:hover:text-white"
                  aria-label="Hapus filter sektor"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            )}
            {groupFilter !== 'ALL' && (
              <span className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                <span>
                  {tr('Grup:', 'Group:')} {groupFilter}
                </span>
                <button
                  type="button"
                  onClick={() => setGroupFilter('ALL')}
                  className="text-slate-400 hover:text-slate-700 dark:hover:text-white"
                  aria-label="Hapus filter grup"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            )}
            {marketCapFilter !== 'ALL' && (
              <span className="inline-flex items-center gap-1.5 rounded-md border border-[#5B21B6]/30 bg-[#5B21B6]/5 px-2.5 py-1 text-xs font-medium text-[#5B21B6] dark:border-violet-400/30 dark:bg-violet-400/10 dark:text-violet-300">
                <span>
                  Market Cap:{' '}
                  {marketCapOptions.find((o) => o.id === marketCapFilter)?.label} (
                  {marketCapOptions.find((o) => o.id === marketCapFilter)?.range})
                </span>
                <button
                  type="button"
                  onClick={() => setMarketCapFilter('ALL')}
                  className="opacity-70 hover:opacity-100"
                  aria-label="Hapus filter market cap"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            )}
            <button
              type="button"
              onClick={resetAllFilters}
              className="ml-auto text-xs font-medium text-[#5B21B6] hover:underline dark:text-violet-400"
            >
              {tr('Reset Filter', 'Reset Filters')}
            </button>
          </div>
        )}
      </div>

      {/* Table */}
      <section className="td-card-interactive rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1020px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500 dark:border-slate-800 dark:bg-slate-950/40 dark:text-slate-400">
                <th
                  className="py-3 pl-5 pr-3"
                  aria-sort={
                    sortBy === 'ticker' ? (sortDir === 'asc' ? 'ascending' : 'descending') : 'none'
                  }
                >
                  <button
                    type="button"
                    onClick={() => handleSort('ticker')}
                    className={`group inline-flex items-center gap-1.5 transition-colors hover:text-slate-900 dark:hover:text-white ${
                      sortBy === 'ticker' ? 'font-semibold text-slate-900 dark:text-white' : ''
                    }`}
                  >
                    <span>{tr('Kode', 'Ticker')}</span>
                    {renderSortIcon('ticker')}
                  </button>
                </th>
                <th className="px-3 py-3">{tr('Nama Perusahaan', 'Company Name')}</th>
                <th className="px-3 py-3">{tr('Sektor & Subsektor', 'Sector & Subsector')}</th>
                <th className="px-3 py-3">{tr('Grup Konglomerasi', 'Conglomerate Group')}</th>
                <th
                  className="px-3 py-3 text-right"
                  aria-sort={
                    sortBy === 'marketCap'
                      ? sortDir === 'asc'
                        ? 'ascending'
                        : 'descending'
                      : 'none'
                  }
                >
                  <button
                    type="button"
                    onClick={() => handleSort('marketCap')}
                    className={`group inline-flex items-center justify-end gap-1.5 transition-colors hover:text-slate-900 dark:hover:text-white ${
                      sortBy === 'marketCap' ? 'font-semibold text-slate-900 dark:text-white' : ''
                    }`}
                  >
                    <span>Market Cap</span>
                    {renderSortIcon('marketCap')}
                  </button>
                </th>
                <th
                  className="px-3 py-3 text-right"
                  aria-sort={
                    sortBy === 'price' ? (sortDir === 'asc' ? 'ascending' : 'descending') : 'none'
                  }
                >
                  <button
                    type="button"
                    onClick={() => handleSort('price')}
                    className={`group inline-flex items-center justify-end gap-1.5 transition-colors hover:text-slate-900 dark:hover:text-white ${
                      sortBy === 'price' ? 'font-semibold text-slate-900 dark:text-white' : ''
                    }`}
                  >
                    <span>{tr('Harga Terkini', 'Last Price')}</span>
                    {renderSortIcon('price')}
                  </button>
                </th>
                <th
                  className="px-3 py-3 text-right"
                  aria-sort={
                    sortBy === 'changePct'
                      ? sortDir === 'asc'
                        ? 'ascending'
                        : 'descending'
                      : 'none'
                  }
                >
                  <button
                    type="button"
                    onClick={() => handleSort('changePct')}
                    className={`group inline-flex items-center justify-end gap-1.5 transition-colors hover:text-slate-900 dark:hover:text-white ${
                      sortBy === 'changePct' ? 'font-semibold text-slate-900 dark:text-white' : ''
                    }`}
                  >
                    <span>{tr('Harian', 'Daily')}</span>
                    {renderSortIcon('changePct')}
                  </button>
                </th>
                <th className="px-3 py-3 text-right">{tr('Sumber', 'Source')}</th>
                <th className="py-3 pl-3 pr-5 text-right">{tr('Aksi', 'Action')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/80 dark:divide-slate-800/80">
              {paginatedEmitens.map((em) => {
                const isUp = em.changePct >= 0;
                return (
                  <tr
                    key={em.ticker}
                    className="transition-colors hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
                  >
                    <td className="py-3 pl-5 pr-3">
                      <div className="flex items-center gap-2.5">
                        <EmitenLogo ticker={em.ticker} name={em.name} size="md" />
                        <span className="font-mono text-sm font-semibold text-slate-900 dark:text-white">
                          {em.ticker}
                        </span>
                      </div>
                    </td>
                    <td className="px-3 py-3">
                      <div className="font-medium text-slate-800 dark:text-slate-200">
                        {em.name}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        Papan {em.board}
                      </div>
                    </td>
                    <td className="px-3 py-3 text-xs">
                      <div className="font-medium text-slate-800 dark:text-slate-200">
                        {em.sector}
                      </div>
                      <div className="text-slate-500 dark:text-slate-400">{em.subsector}</div>
                    </td>
                    <td className="px-3 py-3 text-xs font-medium text-slate-700 dark:text-slate-300">
                      {em.group}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 text-right font-mono text-xs font-medium tabular-nums text-slate-700 dark:text-slate-300">
                      {formatMarketCap(em.marketCap)}
                    </td>
                    <td className="px-3 py-3 text-right font-mono font-medium tabular-nums text-slate-900 dark:text-white">
                      {formatRupiah(em.lastPrice)}
                    </td>
                    <td
                      className={`px-3 py-3 text-right font-mono text-xs font-semibold tabular-nums ${
                        isUp
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-rose-700 dark:text-rose-400'
                      }`}
                    >
                      {formatPct(em.changePct)}
                    </td>
                    <td className="px-3 py-3 text-right text-xs text-slate-500 dark:text-slate-400">
                      {em.priceSource === 'live'
                        ? 'Bursa Live'
                        : em.priceSource === 'cache'
                          ? 'Cache Harian'
                          : em.priceSource === 'manual'
                            ? 'Manual'
                            : 'Referensi'}
                    </td>
                    <td className="whitespace-nowrap py-3 pl-3 pr-5 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        {onOpenChart && (
                          <button
                            type="button"
                            onClick={() => onOpenChart(em.ticker)}
                            title="Lihat Chart Saham"
                            className="rounded-md border border-slate-200 p-1.5 text-[#5B21B6] transition-colors hover:bg-[#5B21B6]/10 dark:border-slate-700 dark:text-violet-400 dark:hover:bg-violet-400/15"
                          >
                            <CandlestickChart className="h-3.5 w-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onQuickBuy(em.ticker)}
                          className="rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-emerald-700 transition-colors hover:bg-emerald-50 dark:border-slate-700 dark:text-emerald-400 dark:hover:bg-emerald-950/40"
                        >
                          Catat Beli
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditForm(em)}
                          title="Edit info emiten"
                          className="rounded-md p-1.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {filteredEmitens.length === 0 ? (
          <div className="px-6 py-10 text-center text-sm text-slate-500 dark:text-slate-400">
            {tr(
              'Tidak ditemukan emiten yang cocok. Anda dapat menambahkannya lewat tombol "Tambah Emiten".',
              'No matching stocks found. You can add one via the "Add Stock" button.'
            )}
          </div>
        ) : (
          <div className="flex flex-col items-center justify-between gap-3 border-t border-slate-200 px-5 py-3.5 text-xs text-slate-500 sm:flex-row dark:border-slate-800 dark:text-slate-400">
            <div className="font-mono tabular-nums">
              {tr('Menampilkan', 'Showing')}{' '}
              <strong className="text-slate-800 dark:text-slate-200">
                {(safePage - 1) * pageSize + 1}–
                {Math.min(safePage * pageSize, filteredEmitens.length)}
              </strong>{' '}
              {tr('dari', 'of')}{' '}
              <strong className="text-slate-800 dark:text-slate-200">
                {filteredEmitens.length}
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
      </section>

      {/* Add / Edit Emiten Modal */}
      {isFormOpen && (
        <div
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) {
              setIsFormOpen(false);
            }
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white shadow-xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                {editingEmiten ? `Edit Emiten ${editingEmiten.ticker}` : "Tambah Emiten Baru (JCI'S)"}
              </h3>
              <button
                type="button"
                onClick={() => setIsFormOpen(false)}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleFormSubmit} className="space-y-4 p-5">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Kode (4 Huruf)
                  </label>
                  <input
                    type="text"
                    maxLength={4}
                    disabled={Boolean(editingEmiten)}
                    value={ticker}
                    onChange={(e) => setTicker(e.target.value.toUpperCase())}
                    placeholder="SIDO"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm font-semibold uppercase text-slate-900 disabled:bg-slate-100 dark:border-slate-700 dark:bg-slate-950 dark:text-white dark:disabled:bg-slate-800"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Nama Perusahaan
                  </label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Industri Jamu dan Farmasi Sido Muncul Tbk"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Sektor (IDX-IC)
                  </label>
                  <select
                    value={sector}
                    onChange={(e) => setSector(e.target.value as IdxSector)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  >
                    {IDX_SECTORS.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Subsektor
                  </label>
                  <input
                    type="text"
                    value={subsector}
                    onChange={(e) => setSubsector(e.target.value)}
                    placeholder="Contoh: Farmasi / Bank"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Grup Konglomerasi
                  </label>
                  <select
                    value={group}
                    onChange={(e) => setGroup(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  >
                    {allGroups.map((g) => (
                      <option key={g} value={g}>
                        {g}
                      </option>
                    ))}
                    <option value="CUSTOM">+ Grup Kustom Baru...</option>
                  </select>
                  {group === 'CUSTOM' && (
                    <input
                      type="text"
                      value={customGroup}
                      onChange={(e) => setCustomGroup(e.target.value)}
                      placeholder="Nama grup baru..."
                      className="mt-2 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                    />
                  )}
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Harga Terkini (Rp)
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={lastPrice}
                    onChange={(e) => setLastPrice(e.target.value)}
                    placeholder="620"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm tabular-nums text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Papan Pencatatan JCI&apos;S
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {(['Utama', 'Pengembangan', 'Pemantauan Khusus'] as const).map((b) => (
                    <button
                      key={b}
                      type="button"
                      onClick={() => setBoard(b)}
                      className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                        board === b
                          ? 'border-[#5B21B6] bg-[#5B21B6]/10 text-[#5B21B6] dark:border-violet-400 dark:bg-violet-400/10 dark:text-violet-300'
                          : 'border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {b}
                    </button>
                  ))}
                </div>
              </div>

              {formError && (
                <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-300">
                  {formError}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsFormOpen(false)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-[#5B21B6] px-4 py-2 text-xs font-semibold text-white hover:bg-[#4C1D95]"
                >
                  Simpan Emiten
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
