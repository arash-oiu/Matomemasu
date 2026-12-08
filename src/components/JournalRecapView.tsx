import React, { useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  ChevronDown,
  Download,
  Edit3,
  FileSpreadsheet,
  FileText,
  Layers,
  Plus,
  Search,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import type { ComputedTrade, TradeAction, TradeRecord } from '../types';
import {
  SHARES_PER_LOT,
  formatPct,
  formatRupiah,
  formatSignedRupiah,
  getWibTodayDateString,
  type PortfolioSummary,
} from '../utils/portfolioEngine';
import { getTagBadgeClass } from '../utils/tagStyles';
import { exportToExcel, exportToPdf } from '../utils/exportUtils';
import { EmitenLogo } from './EmitenLogo';
import { useLanguage } from '../contexts/LanguageContext';

type TimeRangePreset = 'ALL' | '1D' | '1W' | '1M' | 'CUSTOM';

function shiftIsoDate(isoDate: string, deltaDays: number): string {
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return isoDate;
  const dt = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2] + deltaDays));
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dt.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

interface JournalRecapViewProps {
  summary: PortfolioSummary;
  hideAmounts?: boolean;
  onAddTrade: () => void;
  onEditTrade: (trade: TradeRecord) => void;
  onDeleteTrade: (id: string) => void;
}

const MASKED_MONEY = 'Rp ••••••';
const MASKED_FEE = 'Rp ••••';
const MASKED_PCT = '•••%';
const MASKED_LOT = '•••';

export const JournalRecapView: React.FC<JournalRecapViewProps> = ({
  summary,
  hideAmounts = false,
  onAddTrade,
  onEditTrade,
  onDeleteTrade,
}) => {
  const { tr } = useLanguage();
  const displayMoney = (val: number) => (hideAmounts ? MASKED_MONEY : formatRupiah(val));
  const displaySignedMoney = (val: number) => (hideAmounts ? MASKED_MONEY : formatSignedRupiah(val));
  const displayFee = (val: number) => (hideAmounts ? MASKED_FEE : formatRupiah(val));
  const displayPct = (val: number) => (hideAmounts ? MASKED_PCT : formatPct(val));
  const pnlColorClass = (val: number) =>
    hideAmounts
      ? 'text-slate-600 dark:text-slate-400'
      : val >= 0
        ? 'text-emerald-700 dark:text-emerald-400'
        : 'text-rose-700 dark:text-rose-400';
  const [searchQuery, setSearchQuery] = useState('');
  const [actionFilter, setActionFilter] = useState<'ALL' | TradeAction>('ALL');
  const [sectorFilter, setSectorFilter] = useState<string>('ALL');
  const [groupFilter, setGroupFilter] = useState<string>('ALL');
  const [tagFilter, setTagFilter] = useState<string>('ALL');
  const [timeRange, setTimeRange] = useState<TimeRangePreset>('ALL');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [isDateModalOpen, setIsDateModalOpen] = useState(false);
  const [draftDateFrom, setDraftDateFrom] = useState('');
  const [draftDateTo, setDraftDateTo] = useState('');
  const [previousTimeRange, setPreviousTimeRange] = useState<TimeRangePreset>('ALL');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [expandedTradeIds, setExpandedTradeIds] = useState<Record<string, boolean>>({});

  const toggleExpandTrade = (tradeId: string) => {
    setExpandedTradeIds((prev) => ({ ...prev, [tradeId]: !prev[tradeId] }));
  };

  const todayWib = useMemo(() => getWibTodayDateString(), []);

  const effectiveDateBounds = useMemo(() => {
    if (timeRange === '1D') {
      return { from: todayWib, to: todayWib };
    }
    if (timeRange === '1W') {
      return { from: shiftIsoDate(todayWib, -6), to: todayWib };
    }
    if (timeRange === '1M') {
      return { from: shiftIsoDate(todayWib, -29), to: todayWib };
    }
    if (timeRange === 'CUSTOM') {
      return { from: dateFrom, to: dateTo };
    }
    return { from: '', to: '' };
  }, [timeRange, todayWib, dateFrom, dateTo]);

  const handleCloseDateModal = () => {
    setIsDateModalOpen(false);
    if (timeRange === 'CUSTOM' && !dateFrom && !dateTo) {
      setTimeRange(previousTimeRange);
    }
  };

  useEffect(() => {
    if (!isDateModalOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        handleCloseDateModal();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  });

  const openCustomDateModal = () => {
    setDraftDateFrom(dateFrom);
    setDraftDateTo(dateTo);
    setIsDateModalOpen(true);
  };

  const handleTimeRangeChange = (next: TimeRangePreset) => {
    if (next === 'CUSTOM') {
      setPreviousTimeRange(timeRange === 'CUSTOM' ? 'ALL' : timeRange);
      setTimeRange('CUSTOM');
      setDraftDateFrom(dateFrom);
      setDraftDateTo(dateTo);
      setIsDateModalOpen(true);
      return;
    }
    setTimeRange(next);
  };

  const handleApplyCustomDateRange = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draftDateFrom && !draftDateTo) {
      setDateFrom('');
      setDateTo('');
      setTimeRange('ALL');
      setIsDateModalOpen(false);
      return;
    }
    if (draftDateFrom && draftDateTo && draftDateFrom > draftDateTo) {
      setDateFrom(draftDateTo);
      setDateTo(draftDateFrom);
    } else {
      setDateFrom(draftDateFrom);
      setDateTo(draftDateTo);
    }
    setTimeRange('CUSTOM');
    setIsDateModalOpen(false);
  };

  const uniqueSectors = useMemo(
    () => Array.from(new Set(summary.computedTrades.map((t) => t.sector))).sort(),
    [summary.computedTrades]
  );

  const uniqueGroups = useMemo(
    () => Array.from(new Set(summary.computedTrades.map((t) => t.group))).sort(),
    [summary.computedTrades]
  );

  const uniqueTags = useMemo(() => {
    const counts = new Map<string, number>();
    for (const t of summary.computedTrades) {
      for (const tag of t.tags ?? []) {
        counts.set(tag, (counts.get(tag) ?? 0) + 1);
      }
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .map(([tag, count]) => ({ tag, count }));
  }, [summary.computedTrades]);

  const filteredTrades = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const { from, to } = effectiveDateBounds;
    return [...summary.computedTrades]
      .reverse()
      .filter((t) => {
        if (actionFilter !== 'ALL' && t.action !== actionFilter) return false;
        if (sectorFilter !== 'ALL' && t.sector !== sectorFilter) return false;
        if (groupFilter !== 'ALL' && t.group !== groupFilter) return false;
        if (tagFilter !== 'ALL' && !(t.tags ?? []).includes(tagFilter)) return false;
        if (from && t.date < from) return false;
        if (to && t.date > to) return false;
        if (q) {
          const tagsText = (t.tags ?? []).join(' ');
          const hay = `${t.ticker} ${t.emitenName} ${t.sector} ${t.group} ${t.strategy} ${t.psychology} ${tagsText} ${t.notes}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });
  }, [
    summary.computedTrades,
    searchQuery,
    actionFilter,
    sectorFilter,
    groupFilter,
    tagFilter,
    effectiveDateBounds,
  ]);

  const filteredStats = useMemo(() => {
    let buyCount = 0;
    let sellCount = 0;
    let buyValue = 0;
    let sellValue = 0;
    let realized = 0;
    let fees = 0;

    for (const t of filteredTrades) {
      fees += t.feeAmount;
      if (t.action === 'BELI') {
        buyCount += 1;
        buyValue += t.netValue;
      } else {
        sellCount += 1;
        sellValue += t.netValue;
        realized += t.realizedPnl ?? 0;
      }
    }

    return { buyCount, sellCount, buyValue, sellValue, realized, fees };
  }, [filteredTrades]);

  const chronologicalFilteredForExport = useMemo(
    () => [...filteredTrades].reverse(),
    [filteredTrades]
  );

  const handleResetFilters = () => {
    setSearchQuery('');
    setActionFilter('ALL');
    setSectorFilter('ALL');
    setGroupFilter('ALL');
    setTagFilter('ALL');
    setTimeRange('ALL');
    setDateFrom('');
    setDateTo('');
  };

  const hasActiveFilter =
    searchQuery !== '' ||
    actionFilter !== 'ALL' ||
    sectorFilter !== 'ALL' ||
    groupFilter !== 'ALL' ||
    tagFilter !== 'ALL' ||
    timeRange !== 'ALL';

  return (
    <div className="space-y-6">
      {/* Toolbar & Export Actions */}
      <div className="td-card-interactive flex flex-col justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5 lg:flex-row lg:items-center dark:border-slate-800 dark:bg-slate-900">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            {tr('Recap Track (Beli / Jual)', 'Recap Track (Buy / Sell)')}
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            {tr(
              'Log kronologis setiap eksekusi beserta biaya broker, harga average berjalan, dan realized P&L',
              'Chronological execution log with brokerage fees, running average cost, and realized P&L'
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => exportToExcel(summary, chronologicalFilteredForExport)}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-700 dark:text-emerald-400" />
            <span>Export Excel (.xlsx)</span>
          </button>
          <button
            type="button"
            onClick={() => exportToPdf(summary, chronologicalFilteredForExport)}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
          >
            <FileText className="h-3.5 w-3.5 text-rose-700 dark:text-rose-400" />
            <span>Export PDF</span>
          </button>
          <button
            type="button"
            onClick={onAddTrade}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#5B21B6] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#4C1D95]"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{tr('Catat Aksi Baru', 'Log New Action')}</span>
          </button>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="td-card-interactive rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
          <div className="relative md:col-span-4">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={tr('Cari emiten, tag, strategi, catatan...', 'Search ticker, tag, strategy, notes...')}
              className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-xs text-slate-900 focus:border-[#5B21B6] focus:outline-none focus:ring-2 focus:ring-[#5B21B6]/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>

          <div className="md:col-span-2">
            <select
              value={actionFilter}
              onChange={(e) => setActionFilter(e.target.value as 'ALL' | TradeAction)}
              aria-label={tr('Filter aksi', 'Action filter')}
              className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-medium text-slate-800 focus:border-[#5B21B6] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
            >
              <option value="ALL">{tr('Semua Aksi', 'All Actions')}</option>
              <option value="BELI">{tr('Beli', 'Buy')}</option>
              <option value="JUAL">{tr('Jual', 'Sell')}</option>
            </select>
          </div>

          <div className="md:col-span-2">
            <select
              value={sectorFilter}
              onChange={(e) => setSectorFilter(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-800 focus:border-[#5B21B6] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
            >
              <option value="ALL">{tr('Semua Sektor', 'All Sectors')}</option>
              {uniqueSectors.map((sec) => (
                <option key={sec} value={sec}>
                  {sec}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2">
            <select
              value={groupFilter}
              onChange={(e) => setGroupFilter(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-800 focus:border-[#5B21B6] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
            >
              <option value="ALL">{tr('Semua Grup', 'All Groups')}</option>
              {uniqueGroups.map((grp) => (
                <option key={grp} value={grp}>
                  {grp}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-1.5 md:col-span-2">
            <select
              value={timeRange}
              onChange={(e) => handleTimeRangeChange(e.target.value as TimeRangePreset)}
              aria-label={tr('Filter rentang waktu', 'Time range filter')}
              className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-medium text-slate-800 focus:border-[#5B21B6] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
            >
              <option value="ALL">{tr('Semua Waktu', 'All Time')}</option>
              <option value="1D">{tr('1D (Hari Ini)', '1D (Today)')}</option>
              <option value="1W">{tr('1 Minggu', '1 Week')}</option>
              <option value="1M">{tr('1 Bulan', '1 Month')}</option>
              <option value="CUSTOM">{tr('Range Tanggal...', 'Date Range...')}</option>
            </select>
            {timeRange === 'CUSTOM' && (
              <button
                type="button"
                onClick={openCustomDateModal}
                title={tr('Ubah range tanggal', 'Edit date range')}
                aria-label={tr('Ubah range tanggal', 'Edit date range')}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#5B21B6]/40 bg-[#5B21B6]/10 text-[#5B21B6] transition-colors hover:bg-[#5B21B6]/15 dark:border-violet-400/40 dark:bg-violet-400/15 dark:text-violet-300 dark:hover:bg-violet-400/20"
              >
                <Calendar className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        {timeRange === 'CUSTOM' && (dateFrom || dateTo) && (
          <div className="mt-2.5 flex flex-wrap items-center gap-2 text-xs">
            <button
              type="button"
              onClick={openCustomDateModal}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#5B21B6]/30 bg-[#5B21B6]/[0.06] px-2.5 py-1 font-mono text-[11px] font-medium text-[#5B21B6] transition-colors hover:bg-[#5B21B6]/10 dark:border-violet-400/30 dark:bg-violet-400/10 dark:text-violet-300 dark:hover:bg-violet-400/15"
            >
              <Calendar className="h-3 w-3" />
              <span>
                {dateFrom || '...'} — {dateTo || '...'}
              </span>
              <span className="font-sans text-[10px] underline">
                {tr('Ubah', 'Edit')}
              </span>
            </button>
          </div>
        )}

        {/* Custom Tags Quick-Filter Strip */}
        {uniqueTags.length > 0 && (
          <div className="mt-3 flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 dark:text-slate-400">
              <Tag className="h-3 w-3" />
              <span>{tr('Filter Tag:', 'Tag Filter:')}</span>
            </span>
            <button
              type="button"
              onClick={() => setTagFilter('ALL')}
              className={`rounded-md border px-2 py-0.5 text-[11px] font-medium transition-colors ${
                tagFilter === 'ALL'
                  ? 'border-[#5B21B6] bg-[#5B21B6] text-white dark:border-violet-500 dark:bg-violet-500 dark:text-white'
                  : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-300 dark:hover:bg-slate-800'
              }`}
            >
              {tr('Semua', 'All')}
            </button>
            {uniqueTags.map(({ tag, count }) => {
              const active = tagFilter === tag;
              return (
                <button
                  key={tag}
                  type="button"
                  onClick={() => setTagFilter(active ? 'ALL' : tag)}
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

        {/* Filtered Totals Strip */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-4 border-t border-slate-200 pt-3 text-xs dark:border-slate-800">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-slate-600 dark:text-slate-300">
            <span>
              Menampilkan{' '}
              <strong className="font-mono tabular-nums text-slate-900 dark:text-white">
                {filteredTrades.length}
              </strong>{' '}
              eksekusi ({filteredStats.buyCount} Beli · {filteredStats.sellCount} Jual)
            </span>
            <span>
              Total Beli:{' '}
              <strong className="font-mono tabular-nums text-slate-900 dark:text-white">
                {displayMoney(filteredStats.buyValue)}
              </strong>
            </span>
            <span>
              Total Jual:{' '}
              <strong className="font-mono tabular-nums text-slate-900 dark:text-white">
                {displayMoney(filteredStats.sellValue)}
              </strong>
            </span>
            <span>
              Realized P&L:{' '}
              <strong
                className={`font-mono tabular-nums ${pnlColorClass(filteredStats.realized)}`}
              >
                {displaySignedMoney(filteredStats.realized)}
              </strong>
            </span>
            <span>
              Total Fee:{' '}
              <strong className="font-mono tabular-nums text-slate-800 dark:text-slate-200">
                {displayFee(filteredStats.fees)}
              </strong>
            </span>
          </div>

          {hasActiveFilter && (
            <button
              type="button"
              onClick={handleResetFilters}
              className="text-xs font-medium text-[#5B21B6] hover:underline dark:text-violet-400"
            >
              Reset Filter
            </button>
          )}
        </div>
      </div>

      {/* Recap Ledger Table */}
      <section className="td-card-interactive rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        {filteredTrades.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1060px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500 dark:border-slate-800 dark:bg-slate-950/40 dark:text-slate-400">
                  <th className="py-3 pl-5 pr-3">{tr('Tanggal', 'Date')}</th>
                  <th className="px-3 py-3">{tr('Emiten', 'Stock')}</th>
                  <th className="px-3 py-3">{tr('Aksi', 'Action')}</th>
                  <th className="px-3 py-3 text-right">Lot</th>
                  <th className="px-3 py-3 text-right">{tr('Harga', 'Price')}</th>
                  <th className="px-3 py-3 text-right">{tr('Nilai Bersih & Fee', 'Net Value & Fee')}</th>
                  <th className="px-3 py-3 text-right">{tr('Avg & Sisa', 'Avg & Rem.')}</th>
                  <th className="px-3 py-3 text-right">Realized P&L</th>
                  <th className="px-3 py-3">{tr('Strategi · Tag · Catatan', 'Strategy · Tags · Notes')}</th>
                  <th className="py-3 pl-3 pr-5 text-right">{tr('Opsi', 'Options')}</th>
                </tr>
              </thead>
              <tbody>
                {filteredTrades.map((t: ComputedTrade, tradeIndex: number) => {
                  const isBuy = t.action === 'BELI';
                  const isNewDay =
                    tradeIndex > 0 && filteredTrades[tradeIndex - 1].date !== t.date;
                  const orderFills =
                    Array.isArray(t.orders) && t.orders.length > 1 ? t.orders : null;
                  const isExpanded = Boolean(orderFills && expandedTradeIds[t.id]);
                  const rowBorderClass =
                    tradeIndex === 0
                      ? ''
                      : isNewDay
                        ? '[&>td]:border-t-2 [&>td]:border-slate-950 dark:[&>td]:border-white'
                        : '[&>td]:border-t [&>td]:border-slate-200/80 dark:[&>td]:border-slate-800/80';
                  return (
                    <React.Fragment key={t.id}>
                      <tr
                        className={`align-top transition-colors hover:bg-slate-50/80 dark:hover:bg-slate-800/40 ${rowBorderClass}`}
                      >
                        <td className="whitespace-nowrap py-3.5 pl-5 pr-3 font-mono text-xs tabular-nums text-slate-700 dark:text-slate-300">
                          <div>{t.date}</div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            {t.time} WIB
                          </div>
                        </td>
                        <td className="px-3 py-3.5">
                          <div className="flex items-center gap-2.5">
                            <EmitenLogo ticker={t.ticker} name={t.emitenName} size="sm" />
                            <div className="min-w-0">
                              <div className="font-mono text-sm font-semibold text-slate-900 dark:text-white">
                                {t.ticker}
                              </div>
                              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                                {t.sector} · {t.group}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="px-3 py-3.5">
                          <span
                            className={`font-mono text-xs font-bold tracking-wide ${
                              isBuy
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : 'text-rose-700 dark:text-rose-400'
                            }`}
                          >
                            {t.action}
                          </span>
                        </td>
                        <td className="px-3 py-3.5 text-right font-mono tabular-nums text-slate-900 dark:text-slate-100">
                          {hideAmounts ? MASKED_LOT : t.lots.toLocaleString('id-ID')}
                        </td>
                        <td className="px-3 py-3.5 text-right font-mono tabular-nums text-slate-900 dark:text-slate-100">
                          <div>{formatRupiah(t.price)}</div>
                          {orderFills && (
                            <button
                              type="button"
                              onClick={() => toggleExpandTrade(t.id)}
                              aria-expanded={isExpanded}
                              title={tr(
                                'Klik untuk lihat rincian order pada hari ini',
                                'Click to view individual order fills'
                              )}
                              className="mt-1 inline-flex items-center gap-1 rounded bg-[#5B21B6]/10 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#5B21B6] transition-colors hover:bg-[#5B21B6]/18 dark:bg-violet-400/15 dark:text-violet-300 dark:hover:bg-violet-400/25"
                            >
                              <span>{orderFills.length} order</span>
                              <ChevronDown
                                className={`h-3 w-3 transition-transform ${
                                  isExpanded ? 'rotate-180' : ''
                                }`}
                              />
                            </button>
                          )}
                        </td>
                        <td className="px-3 py-3.5 text-right font-mono tabular-nums">
                          <div className="font-medium text-slate-900 dark:text-white">
                            {displayMoney(t.netValue)}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            Fee {hideAmounts ? '••%' : `${t.feePct}%`} ({displayFee(t.feeAmount)})
                          </div>
                        </td>
                        <td className="px-3 py-3.5 text-right font-mono tabular-nums">
                          <div className="text-xs text-slate-800 dark:text-slate-200">
                            {t.positionLotsAfter > 0
                              ? formatRupiah(Math.round(t.avgCostAfter))
                              : 'Habis'}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            Sisa {hideAmounts ? MASKED_LOT : t.positionLotsAfter} lot
                          </div>
                        </td>
                        <td className="px-3 py-3.5 text-right font-mono tabular-nums">
                          {t.realizedPnl !== null ? (
                            <>
                              <div className={`font-semibold ${pnlColorClass(t.realizedPnl)}`}>
                                {displaySignedMoney(t.realizedPnl)}
                              </div>
                              <div
                                className={`text-[11px] ${pnlColorClass(t.realizedPnlPct ?? 0)}`}
                              >
                                {displayPct(t.realizedPnlPct ?? 0)}
                              </div>
                            </>
                          ) : (
                            <span className="text-xs text-slate-400">—</span>
                          )}
                        </td>
                        <td className="max-w-[280px] px-3 py-3.5">
                          <div className="text-xs font-medium text-slate-800 dark:text-slate-200">
                            {t.strategy} ·{' '}
                            <span className="font-normal text-slate-500 dark:text-slate-400">
                              {t.psychology}
                            </span>
                          </div>
                          {t.tags && t.tags.length > 0 && (
                            <div className="mt-1.5 flex flex-wrap items-center gap-1">
                              {t.tags.map((tag) => (
                                <button
                                  key={tag}
                                  type="button"
                                  onClick={() => setTagFilter(tagFilter === tag ? 'ALL' : tag)}
                                  title={tr(
                                    `Filter berdasarkan tag #${tag}`,
                                    `Filter by tag #${tag}`
                                  )}
                                  className={`inline-flex items-center rounded border px-1.5 py-0.5 text-[10px] font-medium transition-opacity hover:opacity-80 ${getTagBadgeClass(
                                    tag
                                  )}`}
                                >
                                  #{tag}
                                </button>
                              ))}
                            </div>
                          )}
                          {t.notes && (
                            <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                              {t.notes}
                            </p>
                          )}
                        </td>
                        <td className="whitespace-nowrap py-3.5 pl-3 pr-5 text-right">
                          {confirmDeleteId === t.id ? (
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  onDeleteTrade(t.id);
                                  setConfirmDeleteId(null);
                                }}
                                className="rounded-md bg-rose-700 px-2 py-1 text-xs font-semibold text-white hover:bg-rose-800"
                              >
                                Hapus
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="rounded-md border border-slate-300 px-2 py-1 text-xs text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
                              >
                                Batal
                              </button>
                            </div>
                          ) : (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => onEditTrade(t)}
                                title="Edit transaksi"
                                className="rounded-md p-1.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
                              >
                                <Edit3 className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(t.id)}
                                title="Hapus transaksi"
                                className="rounded-md p-1.5 text-slate-500 transition-colors hover:bg-rose-50 hover:text-rose-700 dark:text-slate-400 dark:hover:bg-rose-950/40 dark:hover:text-rose-400"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>

                      {isExpanded && orderFills && (
                        <tr className="border-t border-slate-200/70 bg-slate-50/80 dark:border-slate-800/70 dark:bg-slate-950/50">
                          <td colSpan={10} className="px-5 py-3">
                            <div className="rounded-lg border border-slate-200/90 bg-white p-3 dark:border-slate-800 dark:bg-slate-900/90">
                              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                                <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-slate-100">
                                  <Layers className="h-3.5 w-3.5 text-[#5B21B6] dark:text-violet-400" />
                                  <span>
                                    {tr(
                                      `Rincian ${orderFills.length} Order ${t.action} ${t.ticker}`,
                                      `${orderFills.length} ${t.action} Order Fills for ${t.ticker}`
                                    )}
                                  </span>
                                  <span className="font-mono text-[11px] font-normal text-slate-500 dark:text-slate-400">
                                    · Avg Rp{' '}
                                    {t.price.toLocaleString('id-ID', {
                                      maximumFractionDigits: 2,
                                    })}
                                  </span>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => onEditTrade(t)}
                                  className="text-[11px] font-semibold text-[#5B21B6] hover:underline dark:text-violet-400"
                                >
                                  {tr('Edit Rincian Order', 'Edit Order Fills')}
                                </button>
                              </div>

                              <div className="divide-y divide-slate-100 rounded-md border border-slate-100 dark:divide-slate-800 dark:border-slate-800">
                                {orderFills.map((fill, idx) => {
                                  const fillGross = Math.round(
                                    fill.lots * SHARES_PER_LOT * fill.price
                                  );
                                  const lotSharePct =
                                    t.lots > 0 ? Math.round((fill.lots / t.lots) * 100) : 0;
                                  return (
                                    <div
                                      key={fill.id || `${t.id}-ord-${idx}`}
                                      className="grid grid-cols-12 items-center gap-2 px-3 py-2 text-xs font-mono tabular-nums"
                                    >
                                      <div className="col-span-2 text-slate-500 dark:text-slate-400">
                                        Order #{idx + 1}
                                        {fill.time ? ` · ${fill.time}` : ''}
                                      </div>
                                      <div className="col-span-3 text-slate-900 dark:text-slate-100">
                                        {hideAmounts
                                          ? `${MASKED_LOT} lot`
                                          : `${fill.lots.toLocaleString('id-ID')} lot`}{' '}
                                        <span className="text-[11px] text-slate-400">
                                          ({lotSharePct}%)
                                        </span>
                                      </div>
                                      <div className="col-span-3 text-slate-800 dark:text-slate-200">
                                        @ {formatRupiah(fill.price)}
                                      </div>
                                      <div className="col-span-4 text-right font-medium text-slate-900 dark:text-white">
                                        {displayMoney(fillGross)}
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="px-6 py-12 text-center">
            <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
              {hasActiveFilter
                ? 'Tidak ada transaksi yang cocok dengan filter saat ini.'
                : 'Belum ada transaksi di jurnal Anda.'}
            </p>
            <div className="mt-3 flex items-center justify-center gap-3">
              {hasActiveFilter ? (
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
                >
                  Reset Filter
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onAddTrade}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#5B21B6] px-4 py-2 text-xs font-semibold text-white hover:bg-[#4C1D95]"
                >
                  <Download className="hidden" />
                  <Plus className="h-3.5 w-3.5" />
                  <span>Catat Transaksi Pertama</span>
                </button>
              )}
            </div>
          </div>
        )}
      </section>

      {/* Custom Date Range Popout Modal */}
      {isDateModalOpen && (
        <div
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) {
              handleCloseDateModal();
            }
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="custom-date-range-title"
        >
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white shadow-xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#5B21B6]/10 text-[#5B21B6] dark:bg-violet-500/15 dark:text-violet-400">
                  <Calendar className="h-4 w-4" />
                </div>
                <div>
                  <h3
                    id="custom-date-range-title"
                    className="text-sm font-semibold text-slate-900 dark:text-white"
                  >
                    {tr('Pilih Range Tanggal', 'Select Date Range')}
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {tr('Tentukan batas tanggal awal dan akhir transaksi', 'Set start and end dates for trade recap')}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleCloseDateModal}
                aria-label={tr('Tutup', 'Close')}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleApplyCustomDateRange} className="space-y-4 p-5">
              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                    {tr('Dari Tanggal', 'Start Date')}
                  </label>
                  <input
                    type="date"
                    value={draftDateFrom}
                    onChange={(e) => setDraftDateFrom(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900 focus:border-[#5B21B6] focus:outline-none focus:ring-2 focus:ring-[#5B21B6]/20 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                    {tr('Sampai Tanggal', 'End Date')}
                  </label>
                  <input
                    type="date"
                    value={draftDateTo}
                    onChange={(e) => setDraftDateTo(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900 focus:border-[#5B21B6] focus:outline-none focus:ring-2 focus:ring-[#5B21B6]/20 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-3.5 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => {
                    setDraftDateFrom('');
                    setDraftDateTo('');
                  }}
                  className="text-xs font-medium text-slate-500 transition-colors hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
                >
                  {tr('Kosongkan', 'Clear')}
                </button>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleCloseDateModal}
                    className="rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                  >
                    {tr('Batal', 'Cancel')}
                  </button>
                  <button
                    type="submit"
                    className="rounded-lg bg-[#5B21B6] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#4C1D95]"
                  >
                    {tr('Terapkan Range', 'Apply Range')}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
