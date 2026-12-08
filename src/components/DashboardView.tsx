import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowDownRight,
  ArrowUpRight,
  BarChart3,
  Bell,
  Briefcase,
  Calculator,
  Calendar,
  CandlestickChart,
  Check,
  ChevronDown,
  Clock,
  Coins,
  EyeOff,
  LineChart as LineChartIcon,
  Minus,
  PieChart as PieChartIcon,
  Plus,
  RefreshCw,
  Table2,
  TrendingDown,
  TrendingUp,
  Trophy,
  Wallet,
} from 'lucide-react';
import type { PortfolioHolding, TradeAction } from '../types';
import {
  formatPct,
  formatRupiah,
  formatSignedRupiah,
  getWibTodayDateString,
  SHARES_PER_LOT,
  type PortfolioSummary,
} from '../utils/portfolioEngine';
import { EmitenLogo } from './EmitenLogo';
import { useLanguage } from '../contexts/LanguageContext';

type EquityRange = '1D' | '1W' | 'MTD' | '1M' | 'ALL' | 'CUSTOM';
type CurveChartMode = 'realized' | 'equity' | 'floating';
type PerfChartMode = 'pnl' | 'winloss';
type CardViewMode = 'chart' | 'table';
type DashboardChartKey = 'allocation' | 'curve' | 'performance';

function shiftDateString(ymd: string, deltaDays: number): string {
  const [y, m, d] = ymd.split('-').map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, d || 1));
  dt.setUTCDate(dt.getUTCDate() + deltaDays);
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

function formatShortDateLabel(ymd: string): string {
  const [, m, d] = ymd.split('-');
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  return `${Number(d)} ${months[Number(m) - 1] ?? m}`;
}

const CHART_PALETTE = [
  '#5B21B6',
  '#15803D',
  '#0284C7',
  '#D97706',
  '#4F46E5',
  '#0D9488',
  '#B45309',
  '#475569',
];

interface DashboardViewProps {
  summary: PortfolioSummary;
  hideAmounts?: boolean;
  isSyncingPrices: boolean;
  lastPriceSyncLabel: string;
  onRefreshPrices: () => void;
  onQuickTrade: (ticker: string, action: TradeAction) => void;
  onOpenCalculatorForHolding: (holding: PortfolioHolding) => void;
  onOpenChart?: (ticker: string) => void;
  onOpenNewTrade: () => void;
  journalStreak: number;
  shouldShowDailyReminder: boolean;
  reminderTimeWib: string;
  onGoToReminder: () => void;
  onDismissReminderToday: () => void;
}

const MASKED_MONEY = 'Rp ••••••';
const MASKED_MONEY_COMPACT = 'Rp ••••';
const MASKED_PCT = '•••%';
const MASKED_LOT = '•••';

interface AllocationSliceItem {
  label: string;
  marketValue: number;
  weightPct: number;
  tickers: string[];
}

interface PortfolioAllocationDonutProps {
  data: AllocationSliceItem[];
  allocationMode: 'emiten' | 'sector' | 'group';
  hideAmounts: boolean;
  emitenNameByTicker: Map<string, string>;
}

const PortfolioAllocationDonut = React.memo<PortfolioAllocationDonutProps>(
  ({ data, allocationMode, hideAmounts, emitenNameByTicker }) => {
    const renderTooltip = useCallback(
      ({ active, payload }: { active?: boolean; payload?: readonly { payload?: AllocationSliceItem }[] }) => {
        if (!active || !payload || payload.length === 0) return null;
        const entry = payload[0]?.payload;
        if (!entry) return null;

        return (
          <div className="rounded-lg border border-[#26262C] bg-[#0A0A0C] px-3 py-2.5 text-xs text-slate-100 shadow-lg">
            <div className="flex items-center gap-2">
              {allocationMode === 'emiten' && (
                <EmitenLogo ticker={entry.label} name={entry.tickers[0]} size="xs" />
              )}
              <span
                className={`font-semibold text-white ${
                  allocationMode === 'emiten' ? 'font-mono' : ''
                }`}
              >
                {entry.label}
              </span>
            </div>
            {allocationMode === 'emiten' && entry.tickers[0] && (
              <div className="mt-0.5 text-[11px] text-slate-400">{entry.tickers[0]}</div>
            )}
            <div className="mt-1.5 flex items-center justify-between gap-4 font-mono">
              <span className="text-slate-300">
                {hideAmounts ? MASKED_MONEY : formatRupiah(entry.marketValue, false)}
              </span>
              <span className="font-semibold text-sky-400">
                {hideAmounts ? MASKED_PCT : `${entry.weightPct.toFixed(1)}%`}
              </span>
            </div>
            {allocationMode !== 'emiten' && entry.tickers.length > 0 && (
              <div className="mt-2 flex flex-wrap items-center gap-2 border-t border-slate-800 pt-2">
                {entry.tickers.slice(0, 5).map((tk) => (
                  <span
                    key={tk}
                    className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-slate-200"
                  >
                    <EmitenLogo ticker={tk} name={emitenNameByTicker.get(tk)} size="xs" />
                    <span>{tk}</span>
                  </span>
                ))}
                {entry.tickers.length > 5 && (
                  <span className="font-mono text-[10px] text-slate-400">
                    +{entry.tickers.length - 5}
                  </span>
                )}
              </div>
            )}
          </div>
        );
      },
      [allocationMode, hideAmounts, emitenNameByTicker]
    );

    return (
      <div className="h-[240px] md:col-span-4" style={{ contain: 'layout style' }}>
        <ResponsiveContainer width="100%" height="100%" debounce={120}>
          <PieChart>
            <Pie
              data={data}
              dataKey="marketValue"
              nameKey="label"
              cx="50%"
              cy="50%"
              innerRadius={58}
              outerRadius={90}
              paddingAngle={2}
              stroke="none"
              isAnimationActive={false}
            >
              {data.map((entry, idx) => (
                <Cell
                  key={entry.label}
                  fill={CHART_PALETTE[idx % CHART_PALETTE.length]}
                />
              ))}
            </Pie>
            <Tooltip
              isAnimationActive={false}
              animationDuration={0}
              wrapperStyle={{ pointerEvents: 'none', transition: 'none', zIndex: 30 }}
              content={renderTooltip}
            />
          </PieChart>
        </ResponsiveContainer>
      </div>
    );
  }
);
PortfolioAllocationDonut.displayName = 'PortfolioAllocationDonut';

export const DashboardView: React.FC<DashboardViewProps> = ({
  summary,
  hideAmounts = false,
  isSyncingPrices,
  lastPriceSyncLabel,
  onRefreshPrices,
  onQuickTrade,
  onOpenCalculatorForHolding,
  onOpenChart,
  onOpenNewTrade,
  journalStreak,
  shouldShowDailyReminder,
  reminderTimeWib,
  onGoToReminder,
  onDismissReminderToday,
}) => {
  const { tr } = useLanguage();
  const [allocationMode, setAllocationMode] = useState<'emiten' | 'sector' | 'group'>('emiten');
  const todayWib = getWibTodayDateString();
  const [curveMode, setCurveMode] = useState<CurveChartMode>('realized');
  const [curveDropdownOpen, setCurveDropdownOpen] = useState(false);
  const curveDropdownRef = useRef<HTMLDivElement | null>(null);
  const [perfMode, setPerfMode] = useState<PerfChartMode>('pnl');
  const [perfDropdownOpen, setPerfDropdownOpen] = useState(false);
  const perfDropdownRef = useRef<HTMLDivElement | null>(null);
  const [allocationView, setAllocationView] = useState<CardViewMode>('chart');
  const [curveView, setCurveView] = useState<CardViewMode>('chart');
  const [perfView, setPerfView] = useState<CardViewMode>('chart');
  const [openCharts, setOpenCharts] = useState<Record<DashboardChartKey, boolean>>({
    allocation: false,
    curve: false,
    performance: false,
  });
  const [chartsMenuOpen, setChartsMenuOpen] = useState(false);
  const chartsMenuRef = useRef<HTMLDivElement | null>(null);
  const [equityRange, setEquityRange] = useState<EquityRange>('ALL');
  const [customFrom, setCustomFrom] = useState<string>(() => shiftDateString(todayWib, -30));
  const [customTo, setCustomTo] = useState<string>(todayWib);
  const [perfRange, setPerfRange] = useState<EquityRange>('ALL');
  const [perfCustomFrom, setPerfCustomFrom] = useState<string>(() => shiftDateString(todayWib, -30));
  const [perfCustomTo, setPerfCustomTo] = useState<string>(todayWib);

  useEffect(() => {
    if (!curveDropdownOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (curveDropdownRef.current && !curveDropdownRef.current.contains(e.target as Node)) {
        setCurveDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [curveDropdownOpen]);

  useEffect(() => {
    if (!perfDropdownOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (perfDropdownRef.current && !perfDropdownRef.current.contains(e.target as Node)) {
        setPerfDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [perfDropdownOpen]);

  useEffect(() => {
    if (!chartsMenuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (chartsMenuRef.current && !chartsMenuRef.current.contains(e.target as Node)) {
        setChartsMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [chartsMenuOpen]);

  const toggleChart = (key: DashboardChartKey) => {
    setOpenCharts((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const selectChartView = (target: 'none' | 'all' | DashboardChartKey) => {
    if (target === 'none') {
      setOpenCharts({ allocation: false, curve: false, performance: false });
    } else if (target === 'all') {
      setOpenCharts({ allocation: true, curve: true, performance: true });
    } else {
      setOpenCharts({
        allocation: target === 'allocation',
        curve: target === 'curve',
        performance: target === 'performance',
      });
    }
    setChartsMenuOpen(false);
  };

  const emitenNameByTicker = useMemo(() => {
    const map = new Map<string, string>();
    for (const t of summary.computedTrades) {
      if (!map.has(t.ticker)) map.set(t.ticker, t.emitenName);
    }
    for (const h of summary.holdings) {
      map.set(h.ticker, h.name);
    }
    for (const p of summary.tickerPerformance) {
      if (!map.has(p.ticker)) map.set(p.ticker, p.name);
    }
    return map;
  }, [summary.computedTrades, summary.holdings, summary.tickerPerformance]);

  // Exact running total active capital, realized equity & mark-to-trade floating P&L after each trade chronologically
  const tradeSnapshotsById = useMemo(() => {
    const sharesByTicker = new Map<string, number>();
    const costByTicker = new Map<string, number>();
    const lastPriceByTicker = new Map<string, number>();
    const result = new Map<
      string,
      { investedCapital: number; realizedEquity: number; floatingPnl: number }
    >();
    let runningRealized = 0;
    for (const t of summary.computedTrades) {
      runningRealized += t.realizedPnl ?? 0;
      const tickerShares = t.positionLotsAfter * SHARES_PER_LOT;
      const tickerCost = tickerShares * t.avgCostAfter;
      sharesByTicker.set(t.ticker, tickerShares);
      costByTicker.set(t.ticker, tickerCost);
      lastPriceByTicker.set(t.ticker, t.price);

      let totalInvested = 0;
      let totalFloating = 0;
      for (const [tk, cost] of costByTicker.entries()) {
        const sh = sharesByTicker.get(tk) ?? 0;
        if (sh <= 0) continue;
        totalInvested += cost;
        const refPrice = lastPriceByTicker.get(tk) ?? 0;
        totalFloating += sh * refPrice - cost;
      }

      result.set(t.id, {
        investedCapital: Math.round(totalInvested),
        realizedEquity: Math.round(summary.initialCapital + runningRealized),
        floatingPnl: Math.round(totalFloating),
      });
    }
    return result;
  }, [summary.computedTrades, summary.initialCapital]);

  const activeHoldingTickers = useMemo(
    () =>
      [...summary.holdings]
        .sort((a, b) => Math.abs(b.unrealizedPnl) - Math.abs(a.unrealizedPnl))
        .map((h) => ({ ticker: h.ticker, name: h.name, realizedPnl: h.unrealizedPnl })),
    [summary.holdings]
  );

  const prevCloseFloatingPnl = useMemo(
    () =>
      Math.round(
        summary.holdings.reduce((acc, h) => acc + (h.shares * h.prevClose - h.costBasis), 0)
      ),
    [summary.holdings]
  );

  const {
    filteredRealizedCurve,
    filteredTotalEquityCurve,
    filteredFloatingCurve,
    periodRealizedPnl,
    periodEquityEnd,
    periodEquityDelta,
    periodEquityDeltaPct,
    periodFloatingEnd,
    periodFloatingDelta,
    rangeLabel,
    curveTickers,
  } = useMemo(() => {
    const collectTickersByDate = (tradesList: typeof summary.computedTrades) => {
      const map = new Map<string, Array<{ ticker: string; name: string }>>();
      for (const t of tradesList) {
        const list = map.get(t.date) ?? [];
        if (!list.some((item) => item.ticker === t.ticker)) {
          list.push({ ticker: t.ticker, name: t.emitenName });
        }
        map.set(t.date, list);
      }
      return map;
    };

    const collectUniqueTickers = (tradesList: typeof summary.computedTrades) => {
      const seen = new Map<string, { ticker: string; name: string; realizedPnl: number }>();
      for (const t of tradesList) {
        const prev = seen.get(t.ticker);
        seen.set(t.ticker, {
          ticker: t.ticker,
          name: t.emitenName,
          realizedPnl: (prev?.realizedPnl ?? 0) + (t.realizedPnl ?? 0),
        });
      }
      return Array.from(seen.values()).sort(
        (a, b) => Math.abs(b.realizedPnl) - Math.abs(a.realizedPnl)
      );
    };

    const liveHoldingBadges = activeHoldingTickers.map(({ ticker, name }) => ({ ticker, name }));

    if (equityRange === 'ALL') {
      const tickersByDate = collectTickersByDate(summary.computedTrades);
      const enrichedAll = summary.equityCurve.map((pt) => ({
        ...pt,
        tickers: tickersByDate.get(pt.date) ?? [],
      }));

      const totalEquitySeries = [...enrichedAll];
      if (totalEquitySeries.length > 0) {
        const last = totalEquitySeries[totalEquitySeries.length - 1];
        if (last.date === todayWib) {
          totalEquitySeries[totalEquitySeries.length - 1] = {
            ...last,
            totalEquity: summary.totalEquity,
            investedCapital: summary.totalCostBasis,
            floatingPnl: summary.totalUnrealizedPnl,
          };
        } else {
          totalEquitySeries.push({
            date: `${todayWib} (${tr('Kini', 'Live')})`,
            label: tr('Kini', 'Now'),
            cumulativeRealizedPnl: summary.totalRealizedPnl,
            investedCapital: summary.totalCostBasis,
            totalEquity: summary.totalEquity,
            floatingPnl: summary.totalUnrealizedPnl,
            tradeCount: 0,
            tickers: liveHoldingBadges,
          });
        }
      } else if (summary.initialCapital > 0) {
        totalEquitySeries.push({
          date: todayWib,
          label: tr('Kini', 'Now'),
          cumulativeRealizedPnl: 0,
          investedCapital: summary.totalCostBasis,
          totalEquity: summary.totalEquity,
          floatingPnl: summary.totalUnrealizedPnl,
          tradeCount: 0,
          tickers: liveHoldingBadges,
        });
      }

      const floatingSeries =
        enrichedAll.length > 0
          ? totalEquitySeries
          : summary.holdings.length > 0
            ? [
                {
                  date: `${todayWib} (${tr('Kini', 'Live')})`,
                  label: tr('Kini', 'Now'),
                  cumulativeRealizedPnl: 0,
                  investedCapital: summary.totalCostBasis,
                  totalEquity: summary.totalEquity,
                  floatingPnl: summary.totalUnrealizedPnl,
                  tradeCount: 0,
                  tickers: liveHoldingBadges,
                },
              ]
            : [];

      return {
        filteredRealizedCurve: enrichedAll,
        filteredTotalEquityCurve: totalEquitySeries,
        filteredFloatingCurve: floatingSeries,
        periodRealizedPnl: summary.totalRealizedPnl,
        periodEquityEnd: summary.totalEquity,
        periodEquityDelta: summary.totalEquityPnl,
        periodEquityDeltaPct: summary.totalEquityPnlPct,
        periodFloatingEnd: summary.totalUnrealizedPnl,
        periodFloatingDelta: summary.totalUnrealizedPnl,
        rangeLabel: tr('Semua waktu', 'All time'),
        curveTickers: collectUniqueTickers(summary.computedTrades),
      };
    }

    let startDate = todayWib;
    let endDate = todayWib;
    let label = '';

    if (equityRange === '1D') {
      startDate = todayWib;
      endDate = todayWib;
      label = tr('Hari ini', 'Today');
    } else if (equityRange === '1W') {
      startDate = shiftDateString(todayWib, -6);
      endDate = todayWib;
      label = tr('7 hari terakhir', 'Last 7 days');
    } else if (equityRange === 'MTD') {
      startDate = `${todayWib.slice(0, 7)}-01`;
      endDate = todayWib;
      label = 'Month to Date';
    } else if (equityRange === '1M') {
      startDate = shiftDateString(todayWib, -29);
      endDate = todayWib;
      label = tr('30 hari terakhir', 'Last 30 days');
    } else {
      startDate = customFrom || '0000-01-01';
      endDate = customTo || '9999-12-31';
      if (startDate > endDate) {
        const tmp = startDate;
        startDate = endDate;
        endDate = tmp;
      }
      label = `${startDate} – ${endDate}`;
    }

    let baselineCapitalBeforeRange = 0;
    let baselineEquityBeforeRange = summary.initialCapital;
    let baselineFloatingBeforeRange = 0;
    for (const t of summary.computedTrades) {
      if (t.date < startDate) {
        const snap = tradeSnapshotsById.get(t.id);
        if (snap) {
          baselineCapitalBeforeRange = snap.investedCapital;
          baselineEquityBeforeRange = snap.realizedEquity;
          baselineFloatingBeforeRange = snap.floatingPnl;
        }
      }
    }

    const includesToday = endDate >= todayWib;
    const inRangeTrades = summary.computedTrades.filter(
      (t) => t.date >= startDate && t.date <= endDate
    );

    if (inRangeTrades.length === 0) {
      const floatingStartValue =
        equityRange === '1D' && includesToday && summary.holdings.length > 0
          ? prevCloseFloatingPnl
          : baselineFloatingBeforeRange;

      const equityFallback =
        includesToday && (summary.computedTrades.length > 0 || summary.initialCapital > 0)
          ? [
              {
                date: startDate,
                label: equityRange === '1D' ? tr('Awal', 'Open') : formatShortDateLabel(startDate),
                cumulativeRealizedPnl: 0,
                investedCapital: baselineCapitalBeforeRange,
                totalEquity: baselineEquityBeforeRange,
                floatingPnl: floatingStartValue,
                tradeCount: 0,
                tickers: [] as Array<{ ticker: string; name: string }>,
              },
              {
                date: `${todayWib} (${tr('Kini', 'Live')})`,
                label: tr('Kini', 'Now'),
                cumulativeRealizedPnl: 0,
                investedCapital: summary.totalCostBasis,
                totalEquity: summary.totalEquity,
                floatingPnl: summary.totalUnrealizedPnl,
                tradeCount: 0,
                tickers: liveHoldingBadges,
              },
            ]
          : [];

      const floatingFallback =
        includesToday && summary.holdings.length > 0 ? equityFallback : [];

      const eqEnd = includesToday ? summary.totalEquity : baselineEquityBeforeRange;
      const eqDelta = Math.round(eqEnd - baselineEquityBeforeRange);
      const eqDeltaPct =
        baselineEquityBeforeRange > 0
          ? Number(((eqDelta / baselineEquityBeforeRange) * 100).toFixed(2))
          : 0;
      const flEnd = includesToday ? summary.totalUnrealizedPnl : baselineFloatingBeforeRange;
      const flDelta = Math.round(flEnd - floatingStartValue);

      return {
        filteredRealizedCurve: [],
        filteredTotalEquityCurve: equityFallback,
        filteredFloatingCurve: floatingFallback,
        periodRealizedPnl: 0,
        periodEquityEnd: eqEnd,
        periodEquityDelta: eqDelta,
        periodEquityDeltaPct: eqDeltaPct,
        periodFloatingEnd: flEnd,
        periodFloatingDelta: flDelta,
        rangeLabel: label,
        curveTickers: [],
      };
    }

    // For 1D view, plot intraday by execution timestamp so multiple trades form a curve
    if (equityRange === '1D') {
      let running = 0;
      const points = inRangeTrades.map((t) => {
        running += t.realizedPnl ?? 0;
        const snap = tradeSnapshotsById.get(t.id);
        return {
          date: `${t.date} ${t.time} WIB`,
          label: t.time || t.ticker,
          cumulativeRealizedPnl: Math.round(running),
          investedCapital: snap?.investedCapital ?? baselineCapitalBeforeRange,
          totalEquity: snap?.realizedEquity ?? baselineEquityBeforeRange,
          floatingPnl: snap?.floatingPnl ?? baselineFloatingBeforeRange,
          tradeCount: 1,
          tickers: [{ ticker: t.ticker, name: t.emitenName }],
        };
      });
      const equityPoints = [
        ...points,
        {
          date: `${todayWib} (${tr('Kini', 'Live')})`,
          label: tr('Kini', 'Now'),
          cumulativeRealizedPnl: Math.round(running),
          investedCapital: summary.totalCostBasis,
          totalEquity: summary.totalEquity,
          floatingPnl: summary.totalUnrealizedPnl,
          tradeCount: 0,
          tickers: liveHoldingBadges,
        },
      ];
      const eqDelta = Math.round(summary.totalEquity - baselineEquityBeforeRange);
      const eqDeltaPct =
        baselineEquityBeforeRange > 0
          ? Number(((eqDelta / baselineEquityBeforeRange) * 100).toFixed(2))
          : 0;
      const flDelta = Math.round(summary.totalUnrealizedPnl - baselineFloatingBeforeRange);

      return {
        filteredRealizedCurve: points,
        filteredTotalEquityCurve: equityPoints,
        filteredFloatingCurve: equityPoints,
        periodRealizedPnl: Math.round(running),
        periodEquityEnd: summary.totalEquity,
        periodEquityDelta: eqDelta,
        periodEquityDeltaPct: eqDeltaPct,
        periodFloatingEnd: summary.totalUnrealizedPnl,
        periodFloatingDelta: flDelta,
        rangeLabel: label,
        curveTickers: collectUniqueTickers(inRangeTrades),
      };
    }

    // Multi-day period: accumulate realized P&L, running total equity, and floating P&L per date
    const byDate = new Map<
      string,
      {
        cumulativeRealizedPnl: number;
        investedCapital: number;
        totalEquity: number;
        floatingPnl: number;
        tradeCount: number;
      }
    >();
    const tickersByDate = collectTickersByDate(inRangeTrades);
    let running = 0;

    for (const t of inRangeTrades) {
      running += t.realizedPnl ?? 0;
      const prev = byDate.get(t.date);
      const snap = tradeSnapshotsById.get(t.id);
      byDate.set(t.date, {
        cumulativeRealizedPnl: Math.round(running),
        investedCapital: snap?.investedCapital ?? prev?.investedCapital ?? baselineCapitalBeforeRange,
        totalEquity: snap?.realizedEquity ?? prev?.totalEquity ?? baselineEquityBeforeRange,
        floatingPnl: snap?.floatingPnl ?? prev?.floatingPnl ?? baselineFloatingBeforeRange,
        tradeCount: (prev?.tradeCount ?? 0) + 1,
      });
    }

    const points = Array.from(byDate.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, stats]) => ({
        date,
        label: formatShortDateLabel(date),
        tickers: tickersByDate.get(date) ?? [],
        ...stats,
      }));

    const liveExtendedPoints = [...points];
    if (includesToday && liveExtendedPoints.length > 0) {
      const last = liveExtendedPoints[liveExtendedPoints.length - 1];
      if (last.date === todayWib) {
        liveExtendedPoints[liveExtendedPoints.length - 1] = {
          ...last,
          totalEquity: summary.totalEquity,
          investedCapital: summary.totalCostBasis,
          floatingPnl: summary.totalUnrealizedPnl,
        };
      } else {
        liveExtendedPoints.push({
          date: `${todayWib} (${tr('Kini', 'Live')})`,
          label: tr('Kini', 'Now'),
          cumulativeRealizedPnl: Math.round(running),
          investedCapital: summary.totalCostBasis,
          totalEquity: summary.totalEquity,
          floatingPnl: summary.totalUnrealizedPnl,
          tradeCount: 0,
          tickers: liveHoldingBadges,
        });
      }
    }

    const eqEnd = liveExtendedPoints[liveExtendedPoints.length - 1]?.totalEquity ?? baselineEquityBeforeRange;
    const eqDelta = Math.round(eqEnd - baselineEquityBeforeRange);
    const eqDeltaPct =
      baselineEquityBeforeRange > 0
        ? Number(((eqDelta / baselineEquityBeforeRange) * 100).toFixed(2))
        : 0;
    const flEnd =
      liveExtendedPoints[liveExtendedPoints.length - 1]?.floatingPnl ?? baselineFloatingBeforeRange;
    const flDelta = Math.round(flEnd - baselineFloatingBeforeRange);

    return {
      filteredRealizedCurve: points,
      filteredTotalEquityCurve: liveExtendedPoints,
      filteredFloatingCurve: liveExtendedPoints,
      periodRealizedPnl: Math.round(running),
      periodEquityEnd: eqEnd,
      periodEquityDelta: eqDelta,
      periodEquityDeltaPct: eqDeltaPct,
      periodFloatingEnd: flEnd,
      periodFloatingDelta: flDelta,
      rangeLabel: label,
      curveTickers: collectUniqueTickers(inRangeTrades),
    };
  }, [
    equityRange,
    customFrom,
    customTo,
    summary.computedTrades,
    summary.equityCurve,
    summary.holdings.length,
    summary.totalRealizedPnl,
    summary.totalCostBasis,
    summary.initialCapital,
    summary.totalEquity,
    summary.totalEquityPnl,
    summary.totalEquityPnlPct,
    summary.totalUnrealizedPnl,
    activeHoldingTickers,
    prevCloseFloatingPnl,
    tradeSnapshotsById,
    todayWib,
    tr,
  ]);

  const activeCurveData =
    curveMode === 'realized'
      ? filteredRealizedCurve
      : curveMode === 'equity'
        ? filteredTotalEquityCurve
        : filteredFloatingCurve;

  const displayCurveTickers =
    curveTickers.length > 0
      ? curveTickers
      : curveMode === 'floating'
        ? activeHoldingTickers
        : [];

  const floatingIsPositive = periodFloatingEnd >= 0;
  const activeCurveStroke =
    curveMode === 'realized'
      ? '#5B21B6'
      : curveMode === 'equity'
        ? '#0D9488'
        : floatingIsPositive
          ? '#15803D'
          : '#E11D48';
  const activeCurveFill =
    curveMode === 'realized'
      ? 'url(#realizedPnlGradient)'
      : curveMode === 'equity'
        ? 'url(#totalEquityGradient)'
        : floatingIsPositive
          ? 'url(#floatingProfitGradient)'
          : 'url(#floatingLossGradient)';
  const activeCurveDataKey =
    curveMode === 'realized'
      ? 'cumulativeRealizedPnl'
      : curveMode === 'equity'
        ? 'totalEquity'
        : 'floatingPnl';

  const equityRangeOptions: Array<{ id: EquityRange; label: string }> = [
    { id: '1D', label: tr('1H', '1D') },
    { id: '1W', label: tr('1Mgg', '1W') },
    { id: 'MTD', label: 'MTD' },
    { id: '1M', label: tr('1Bln', '1M') },
    { id: 'ALL', label: tr('All', 'All') },
    { id: 'CUSTOM', label: tr('Custom', 'Custom') },
  ];

  const displayMoney = (val: number, compact = false) =>
    hideAmounts ? (compact ? MASKED_MONEY_COMPACT : MASKED_MONEY) : formatRupiah(val, compact);

  const displaySignedMoney = (val: number, compact = false) =>
    hideAmounts ? (compact ? MASKED_MONEY_COMPACT : MASKED_MONEY) : formatSignedRupiah(val, compact);

  const displayPct = (val: number) => (hideAmounts ? MASKED_PCT : formatPct(val));

  const pnlColorClass = (val: number) =>
    hideAmounts
      ? 'text-slate-600 dark:text-slate-400'
      : val >= 0
        ? 'text-emerald-700 dark:text-emerald-400'
        : 'text-rose-700 dark:text-rose-400';

  const emitenAllocations = useMemo(
    () =>
      [...summary.holdings]
        .sort((a, b) => b.marketValue - a.marketValue)
        .map((h) => ({
          label: h.ticker,
          marketValue: h.marketValue,
          costBasis: h.costBasis,
          unrealizedPnl: h.unrealizedPnl,
          weightPct: h.weightPct,
          tickers: [h.name],
        })),
    [summary.holdings]
  );

  const activeAllocations = useMemo(
    () =>
      allocationMode === 'sector'
        ? summary.sectorAllocations
        : allocationMode === 'group'
          ? summary.groupAllocations
          : emitenAllocations,
    [allocationMode, summary.sectorAllocations, summary.groupAllocations, emitenAllocations]
  );

  // Period-filtered per-ticker P&L and Win/Lose statistics for Card #3
  const {
    periodPnlPerf,
    periodWinLossPerf,
    perfRangeLabel,
    perfBestTicker,
    perfWorstTicker,
    perfTotalWins,
    perfTotalLosses,
    perfTotalClosed,
    perfOverallWinRate,
  } = useMemo(() => {
    let startDate = '0000-01-01';
    let endDate = '9999-12-31';
    let label = tr('Semua waktu', 'All time');

    if (perfRange === '1D') {
      startDate = todayWib;
      endDate = todayWib;
      label = tr('Hari ini', 'Today');
    } else if (perfRange === '1W') {
      startDate = shiftDateString(todayWib, -6);
      endDate = todayWib;
      label = tr('7 hari terakhir', 'Last 7 days');
    } else if (perfRange === 'MTD') {
      startDate = `${todayWib.slice(0, 7)}-01`;
      endDate = todayWib;
      label = 'Month to Date';
    } else if (perfRange === '1M') {
      startDate = shiftDateString(todayWib, -29);
      endDate = todayWib;
      label = tr('30 hari terakhir', 'Last 30 days');
    } else if (perfRange === 'CUSTOM') {
      startDate = perfCustomFrom || '0000-01-01';
      endDate = perfCustomTo || '9999-12-31';
      if (startDate > endDate) {
        const tmp = startDate;
        startDate = endDate;
        endDate = tmp;
      }
      label = `${startDate} – ${endDate}`;
    }

    const includesToday = perfRange === 'ALL' || endDate >= todayWib;
    const inRangeTrades =
      perfRange === 'ALL'
        ? summary.computedTrades
        : summary.computedTrades.filter((t) => t.date >= startDate && t.date <= endDate);

    const byTicker = new Map<
      string,
      {
        ticker: string;
        name: string;
        realizedPnl: number;
        unrealizedPnl: number;
        totalPnl: number;
        winCount: number;
        lossCount: number;
        breakevenCount: number;
        closedTrades: number;
        winRatePct: number;
        tradeCount: number;
      }
    >();

    for (const t of inRangeTrades) {
      const existing = byTicker.get(t.ticker) ?? {
        ticker: t.ticker,
        name: t.emitenName,
        realizedPnl: 0,
        unrealizedPnl: 0,
        totalPnl: 0,
        winCount: 0,
        lossCount: 0,
        breakevenCount: 0,
        closedTrades: 0,
        winRatePct: 0,
        tradeCount: 0,
      };
      existing.tradeCount += 1;
      if (t.action === 'JUAL' && t.realizedPnl !== null) {
        existing.realizedPnl += t.realizedPnl;
        existing.closedTrades += 1;
        if (t.realizedPnl > 0) existing.winCount += 1;
        else if (t.realizedPnl < 0) existing.lossCount += 1;
        else existing.breakevenCount += 1;
      }
      byTicker.set(t.ticker, existing);
    }

    if (includesToday) {
      for (const h of summary.holdings) {
        const existing = byTicker.get(h.ticker) ?? {
          ticker: h.ticker,
          name: h.name,
          realizedPnl: 0,
          unrealizedPnl: 0,
          totalPnl: 0,
          winCount: 0,
          lossCount: 0,
          breakevenCount: 0,
          closedTrades: 0,
          winRatePct: 0,
          tradeCount: 0,
        };
        existing.unrealizedPnl = h.unrealizedPnl;
        byTicker.set(h.ticker, existing);
      }
    }

    const allItems = Array.from(byTicker.values()).map((item) => {
      const realized = Math.round(item.realizedPnl);
      const unrealized = Math.round(item.unrealizedPnl);
      const winRatePct =
        item.closedTrades > 0 ? Number(((item.winCount / item.closedTrades) * 100).toFixed(1)) : 0;
      return {
        ...item,
        realizedPnl: realized,
        unrealizedPnl: unrealized,
        totalPnl: realized + unrealized,
        winRatePct,
      };
    });

    const pnlSorted = [...allItems].sort((a, b) => b.totalPnl - a.totalPnl);
    const winLossSorted = allItems
      .filter((item) => item.closedTrades > 0)
      .sort(
        (a, b) =>
          b.closedTrades - a.closedTrades ||
          b.winRatePct - a.winRatePct ||
          b.realizedPnl - a.realizedPnl
      );

    let totalWins = 0;
    let totalLosses = 0;
    let totalClosed = 0;
    for (const item of winLossSorted) {
      totalWins += item.winCount;
      totalLosses += item.lossCount;
      totalClosed += item.closedTrades;
    }

    return {
      periodPnlPerf: pnlSorted,
      periodWinLossPerf: winLossSorted,
      perfRangeLabel: label,
      perfBestTicker: pnlSorted[0] ?? null,
      perfWorstTicker: pnlSorted.length > 0 ? pnlSorted[pnlSorted.length - 1] : null,
      perfTotalWins: totalWins,
      perfTotalLosses: totalLosses,
      perfTotalClosed: totalClosed,
      perfOverallWinRate: totalClosed > 0 ? Number(((totalWins / totalClosed) * 100).toFixed(1)) : 0,
    };
  }, [
    perfRange,
    perfCustomFrom,
    perfCustomTo,
    summary.computedTrades,
    summary.holdings,
    todayWib,
    tr,
  ]);

  const hasAnyPerfData = summary.tickerPerformance.length > 0 || summary.holdings.length > 0;
  const activePerfList = perfMode === 'pnl' ? periodPnlPerf : periodWinLossPerf;
  const activePerfChartData = activePerfList.slice(0, 10);
  const reverseCurveRows = useMemo(() => [...activeCurveData].reverse(), [activeCurveData]);

  const renderViewModeToggle = (
    mode: CardViewMode,
    onChange: (next: CardViewMode) => void
  ) => (
    <div
      onClick={(e) => e.stopPropagation()}
      className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800"
      role="group"
      aria-label={tr('Pilih tampilan grafik atau tabel', 'Switch between chart and table view')}
    >
      <button
        type="button"
        onClick={() => onChange('chart')}
        className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
          mode === 'chart'
            ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-white'
            : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
        }`}
      >
        <BarChart3 className="h-3.5 w-3.5" />
        <span>{tr('Grafik', 'Chart')}</span>
      </button>
      <button
        type="button"
        onClick={() => onChange('table')}
        className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
          mode === 'table'
            ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-white'
            : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
        }`}
      >
        <Table2 className="h-3.5 w-3.5" />
        <span>{tr('Tabel', 'Table')}</span>
      </button>
    </div>
  );

  return (
    <div className="space-y-6">
      {/* Unobtrusive Inline Daily Journal Reminder Banner */}
      {shouldShowDailyReminder && (
        <div className="td-card-interactive flex flex-col justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50/70 px-5 py-3.5 sm:flex-row sm:items-center dark:border-amber-900/60 dark:bg-amber-950/30">
          <div className="flex items-start gap-3">
            <Bell className="mt-0.5 h-4 w-4 shrink-0 text-amber-700 dark:text-amber-400" />
            <div className="text-sm text-slate-800 dark:text-slate-200">
              <span className="font-semibold">
                {tr(`Pengingat Jurnal Harian (${reminderTimeWib} WIB):`, `Daily Journal Reminder (${reminderTimeWib} WIB):`)}
              </span>{' '}
              {tr(
                'Belum ada catatan transaksi atau refleksi pasar untuk hari ini. Evaluasi rutin menjaga konsistensi eksekusi.',
                'No trades or market reflections logged today yet. Consistent reviews keep execution disciplined.'
              )}
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={onGoToReminder}
              className="whitespace-nowrap rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white"
            >
              {tr('Isi Refleksi Hari Ini', 'Write Reflection')}
            </button>
            <button
              type="button"
              onClick={onDismissReminderToday}
              className="whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:bg-amber-100/80 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-amber-900/40 dark:hover:text-slate-100"
            >
              {tr('Nanti Saja', 'Later')}
            </button>
          </div>
        </div>
      )}

      {/* Primary KPI Strip — 4 Individual Interactive Cards with Icons & Hover Elevation */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="td-card-kpi rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#5B21B6]/10 text-[#5B21B6] dark:bg-violet-500/15 dark:text-violet-400">
                <Wallet className="h-4 w-4" />
              </div>
              <span className="truncate text-xs font-medium text-slate-500 dark:text-slate-400">
                {tr('Total Ekuitas Portofolio', 'Total Portfolio Equity')}
              </span>
            </div>
            {(summary.netCapital > 0 || summary.initialCapital > 0) && (
              <span
                className={`shrink-0 font-mono text-xs font-semibold tabular-nums ${pnlColorClass(
                  summary.totalEquityPnlPct
                )}`}
              >
                {displayPct(summary.totalEquityPnlPct)}
              </span>
            )}
          </div>
          <div className="mt-2.5 font-mono text-2xl font-semibold tracking-tight tabular-nums text-slate-900 dark:text-white">
            {displayMoney(summary.totalEquity)}
          </div>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">
            <span>{tr('Saham', 'Stocks')}</span>
            <span className="font-mono tabular-nums text-slate-700 dark:text-slate-300">
              {displayMoney(summary.totalMarketValue, true)}
            </span>
            <span>·</span>
            <span>{tr('Kas', 'Cash')}</span>
            <span className="font-mono tabular-nums text-slate-700 dark:text-slate-300">
              {displayMoney(summary.cashBalance, true)}
            </span>
            <span>·</span>
            <span className="font-mono tabular-nums">
              {summary.holdings.length} {tr('emiten', 'stocks')}
            </span>
          </div>
        </div>

        <div
          className={`td-card-kpi rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 ${
            !hideAmounts
              ? summary.totalUnrealizedPnl >= 0
                ? 'td-highlight-emerald'
                : 'td-highlight-rose'
              : ''
          }`}
        >
          <div className="flex items-center gap-2.5">
            <div
              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                hideAmounts
                  ? 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
                  : summary.totalUnrealizedPnl >= 0
                    ? 'bg-emerald-500/10 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400'
                    : 'bg-rose-500/10 text-rose-700 dark:bg-rose-500/15 dark:text-rose-400'
              }`}
            >
              {summary.totalUnrealizedPnl >= 0 || hideAmounts ? (
                <TrendingUp className="h-4 w-4" />
              ) : (
                <TrendingDown className="h-4 w-4" />
              )}
            </div>
            <div className="truncate text-xs font-medium text-slate-500 dark:text-slate-400">
              Floating P&L (Unrealized)
            </div>
          </div>
          <div
            className={`mt-2.5 flex items-center gap-1.5 font-mono text-2xl font-semibold tracking-tight tabular-nums ${pnlColorClass(
              summary.totalUnrealizedPnl
            )}`}
          >
            {!hideAmounts &&
              (summary.totalUnrealizedPnl >= 0 ? (
                <ArrowUpRight className="h-5 w-5 shrink-0" />
              ) : (
                <ArrowDownRight className="h-5 w-5 shrink-0" />
              ))}
            <span>{displaySignedMoney(summary.totalUnrealizedPnl)}</span>
          </div>
          <div className="mt-1.5 flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
            <span
              className={`font-mono font-medium tabular-nums ${pnlColorClass(
                summary.totalUnrealizedPnlPct
              )}`}
            >
              {displayPct(summary.totalUnrealizedPnlPct)}
            </span>
            <span>{tr('terhadap modal posisi terbuka', 'on open positions')}</span>
          </div>
        </div>

        <div
          className={`td-card-kpi rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 ${
            !hideAmounts
              ? summary.totalRealizedPnl >= 0
                ? 'td-highlight-emerald'
                : 'td-highlight-rose'
              : ''
          }`}
        >
          <div className="flex items-center gap-2.5">
            <div
              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                hideAmounts
                  ? 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
                  : summary.totalRealizedPnl >= 0
                    ? 'bg-emerald-500/10 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400'
                    : 'bg-rose-500/10 text-rose-700 dark:bg-rose-500/15 dark:text-rose-400'
              }`}
            >
              <Coins className="h-4 w-4" />
            </div>
            <div className="truncate text-xs font-medium text-slate-500 dark:text-slate-400">
              {tr('Realized P&L (Terealisasi)', 'Realized P&L')}
            </div>
          </div>
          <div
            className={`mt-2.5 flex items-center gap-1.5 font-mono text-2xl font-semibold tracking-tight tabular-nums ${pnlColorClass(
              summary.totalRealizedPnl
            )}`}
          >
            {!hideAmounts &&
              (summary.totalRealizedPnl >= 0 ? (
                <ArrowUpRight className="h-5 w-5 shrink-0" />
              ) : (
                <ArrowDownRight className="h-5 w-5 shrink-0" />
              ))}
            <span>{displaySignedMoney(summary.totalRealizedPnl)}</span>
          </div>
          <div className="mt-1.5 flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
            <span>Win rate</span>
            <span className="font-mono font-medium tabular-nums text-slate-700 dark:text-slate-300">
              {hideAmounts ? MASKED_PCT : `${summary.winRatePct.toFixed(1)}%`}
            </span>
            <span>·</span>
            <span className="font-mono tabular-nums">
              {hideAmounts ? '•W / •L' : `${summary.winCount}W / ${summary.lossCount}L`}
            </span>
          </div>
        </div>

        <div className="td-card-kpi rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                <Clock className="h-4 w-4" />
              </div>
              <span className="truncate text-xs font-medium text-slate-500 dark:text-slate-400">
                {tr("Pembaruan Harga JCI'S", "JCI'S Price Sync")}
              </span>
            </div>
            <button
              type="button"
              onClick={onRefreshPrices}
              disabled={isSyncingPrices}
              className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-[#5B21B6] transition-colors hover:text-[#4C1D95] disabled:opacity-50 dark:text-violet-400 dark:hover:text-violet-300"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isSyncingPrices ? 'animate-spin' : ''}`} />
              <span>{isSyncingPrices ? tr('Memuat...', 'Syncing...') : tr('Perbarui', 'Refresh')}</span>
            </button>
          </div>
          <div className="mt-2.5 font-mono text-sm font-semibold tabular-nums text-slate-900 dark:text-white">
            {lastPriceSyncLabel}
          </div>
          <div className="mt-2 flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
            <span>{tr('Streak jurnal', 'Journal streak')}</span>
            <span className="font-mono font-medium tabular-nums text-slate-800 dark:text-slate-200">
              {journalStreak} {tr('hari', 'days')}
            </span>
            <span>·</span>
            <span>
              {tr('Fee total', 'Total fees')} {displayMoney(summary.totalFeesPaid, true)}
            </span>
          </div>
        </div>
      </section>

      {/* Active Holdings High-Density Table — directly below Top KPI Strip */}
      <section className="td-card-interactive rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4 dark:border-slate-800">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#5B21B6]/10 text-[#5B21B6] dark:bg-violet-500/15 dark:text-violet-400">
              <Briefcase className="h-[18px] w-[18px]" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                {tr('Portofolio Aktif', 'Active Holdings')}
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                {tr(
                  'Posisi saham yang sedang dimiliki · Harga otomatis disinkronkan harian dari bursa',
                  'Currently open stock positions · Prices sync daily from IDX'
                )}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenNewTrade}
            className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{tr('Tambah Posisi', 'Add Position')}</span>
          </button>
        </div>

        {summary.holdings.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1000px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500 dark:border-slate-800 dark:bg-slate-950/40 dark:text-slate-400">
                  <th className="py-3 pl-5 pr-3">{tr('Emiten & Sektor / Grup', 'Stock & Sector / Group')}</th>
                  <th className="px-3 py-3 text-right">Lot</th>
                  <th className="px-3 py-3 text-right">{tr('Harga Avg', 'Avg Price')}</th>
                  <th className="px-3 py-3 text-right">{tr('Harga Terkini', 'Last Price')}</th>
                  <th className="px-3 py-3 text-right">Daily Change</th>
                  <th className="px-3 py-3 text-right">{tr('Nilai Pasar', 'Market Value')}</th>
                  <th className="px-3 py-3 text-right">Floating P&L</th>
                  <th className="px-3 py-3 text-right">{tr('Bobot', 'Weight')}</th>
                  <th className="py-3 pl-3 pr-5 text-right">{tr('Aksi Cepat', 'Quick Actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/80 dark:divide-slate-800/80">
                {summary.holdings.map((h) => {
                  const isProfit = h.unrealizedPnl >= 0;
                  const dailyDiff = h.currentPrice - h.prevClose;
                  const isDailyFlat = h.dailyChangePct === 0;
                  const isDailyUp = h.dailyChangePct > 0;
                  const dailyColorClass = hideAmounts || isDailyFlat
                    ? 'text-slate-500 dark:text-slate-400'
                    : isDailyUp
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-rose-700 dark:text-rose-400';
                  return (
                    <tr
                      key={h.ticker}
                      className="transition-colors hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
                    >
                      <td className="py-3.5 pl-5 pr-3">
                        <div className="flex items-center gap-3">
                          <EmitenLogo ticker={h.ticker} name={h.name} size="md" />
                          <div className="min-w-0">
                            <div className="flex items-baseline gap-2">
                              <span className="font-mono text-sm font-semibold text-slate-900 dark:text-white">
                                {h.ticker}
                              </span>
                              <span className="max-w-[200px] truncate text-xs text-slate-600 dark:text-slate-300">
                                {h.name}
                              </span>
                            </div>
                            <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                              {h.sector} · {h.group}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-3.5 text-right font-mono tabular-nums text-slate-800 dark:text-slate-200">
                        {hideAmounts ? MASKED_LOT : h.lots.toLocaleString('id-ID')}
                      </td>
                      <td className="px-3 py-3.5 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                        {formatRupiah(h.avgPrice)}
                      </td>
                      <td className="px-3 py-3.5 text-right font-mono tabular-nums">
                        <div className="font-medium text-slate-900 dark:text-white">
                          {formatRupiah(h.currentPrice)}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          Prev {formatRupiah(h.prevClose)}
                        </div>
                      </td>
                      <td
                        className="px-3 py-3.5 text-right font-mono tabular-nums"
                        title={tr(
                          `Harga hari ini ${formatRupiah(h.currentPrice)} vs penutupan sebelumnya ${formatRupiah(h.prevClose)}`,
                          `Today ${formatRupiah(h.currentPrice)} vs previous close ${formatRupiah(h.prevClose)}`
                        )}
                      >
                        <div className={`inline-flex items-center justify-end gap-1 font-semibold ${dailyColorClass}`}>
                          {!hideAmounts &&
                            (isDailyFlat ? (
                              <Minus className="h-3.5 w-3.5 shrink-0" />
                            ) : isDailyUp ? (
                              <ArrowUpRight className="h-3.5 w-3.5 shrink-0" />
                            ) : (
                              <ArrowDownRight className="h-3.5 w-3.5 shrink-0" />
                            ))}
                          <span>{hideAmounts ? MASKED_PCT : formatPct(h.dailyChangePct)}</span>
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          {hideAmounts
                            ? MASKED_MONEY_COMPACT
                            : dailyDiff === 0
                              ? 'Rp 0'
                              : formatSignedRupiah(dailyDiff)}
                        </div>
                      </td>
                      <td className="px-3 py-3.5 text-right font-mono tabular-nums">
                        <div className="font-medium text-slate-900 dark:text-white">
                          {displayMoney(h.marketValue)}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          Modal {displayMoney(h.costBasis)}
                        </div>
                      </td>
                      <td className="px-3 py-3.5 text-right font-mono tabular-nums">
                        <div
                          className={`font-semibold ${
                            hideAmounts
                              ? 'text-slate-600 dark:text-slate-400'
                              : isProfit
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : 'text-rose-700 dark:text-rose-400'
                          }`}
                        >
                          {displaySignedMoney(h.unrealizedPnl)}
                        </div>
                        <div
                          className={`text-[11px] ${
                            hideAmounts
                              ? 'text-slate-500 dark:text-slate-400'
                              : isProfit
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : 'text-rose-700 dark:text-rose-400'
                          }`}
                        >
                          {displayPct(h.unrealizedPnlPct)}
                        </div>
                      </td>
                      <td className="px-3 py-3.5 text-right font-mono text-xs tabular-nums text-slate-700 dark:text-slate-300">
                        {hideAmounts ? MASKED_PCT : `${h.weightPct.toFixed(1)}%`}
                      </td>
                      <td className="py-3.5 pl-3 pr-5 text-right">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => onQuickTrade(h.ticker, 'BELI')}
                            className="rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-emerald-700 transition-colors hover:bg-emerald-50 dark:border-slate-700 dark:text-emerald-400 dark:hover:bg-emerald-950/40"
                          >
                            Beli
                          </button>
                          <button
                            type="button"
                            onClick={() => onQuickTrade(h.ticker, 'JUAL')}
                            className="rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-rose-700 transition-colors hover:bg-rose-50 dark:border-slate-700 dark:text-rose-400 dark:hover:bg-rose-950/40"
                          >
                            Jual
                          </button>
                          {onOpenChart && (
                            <button
                              type="button"
                              onClick={() => onOpenChart(h.ticker)}
                              title="Lihat Chart Saham"
                              className="rounded-md border border-slate-200 p-1.5 text-[#5B21B6] transition-colors hover:bg-[#5B21B6]/10 dark:border-slate-700 dark:text-violet-400 dark:hover:bg-violet-400/15"
                            >
                              <CandlestickChart className="h-3.5 w-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onOpenCalculatorForHolding(h)}
                            title="Hitung Average di Kalkulator"
                            className="rounded-md border border-slate-200 p-1.5 text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
                          >
                            <Calculator className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="px-6 py-12 text-center">
            <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
              Belum ada posisi saham aktif saat ini.
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Catat transaksi beli saham pertama Anda untuk mulai memantau nilai pasar, average, dan alokasi sektor.
            </p>
            <button
              type="button"
              onClick={onOpenNewTrade}
              className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-[#5B21B6] px-4 py-2 text-xs font-semibold text-white hover:bg-[#4C1D95]"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Catat Transaksi Beli</span>
            </button>
          </div>
        )}
      </section>

      {/* Stacked Full-Width Analytics Charts with Collapsible Dropdown Controls */}
      <div className="space-y-4">
        {(() => {
          const hasPerfChart = hasAnyPerfData;
          const totalChartCount = hasPerfChart ? 3 : 2;
          const activeCount =
            (openCharts.allocation ? 1 : 0) +
            (openCharts.curve ? 1 : 0) +
            (hasPerfChart && openCharts.performance ? 1 : 0);

          const activeLabel =
            activeCount === 0
              ? tr('Ringkas (Tutup Semua)', 'Compact (All Collapsed)')
              : activeCount === totalChartCount
                ? tr('Semua Grafik', 'All Charts')
                : activeCount === 1
                  ? openCharts.allocation
                    ? tr('Alokasi Portofolio', 'Portfolio Allocation')
                    : openCharts.curve
                      ? curveMode === 'realized'
                        ? 'Realized P&L'
                        : curveMode === 'floating'
                          ? 'Floating P&L'
                          : tr('Total Ekuitas', 'Total Equity')
                      : perfMode === 'pnl'
                        ? tr('Performa Total P&L per Emiten', 'Total P&L by Stock')
                        : tr('Performa Win / Lose per Emiten', 'Win / Lose by Stock')
                  : tr(`${activeCount} Grafik Terbuka`, `${activeCount} Charts Open`);

          return (
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  {tr('Grafik & Analitik', 'Charts & Analytics')}
                </h3>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">
                  {activeCount}/{totalChartCount} {tr('terbuka', 'open')}
                </span>
              </div>

              <div className="relative" ref={chartsMenuRef}>
                <button
                  type="button"
                  onClick={() => setChartsMenuOpen((prev) => !prev)}
                  aria-haspopup="listbox"
                  aria-expanded={chartsMenuOpen}
                  className="inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-slate-700 dark:hover:bg-slate-800"
                >
                  <span className="text-slate-500 dark:text-slate-400">
                    {tr('Lihat Grafik:', 'View Charts:')}
                  </span>
                  <span className="font-semibold text-slate-900 dark:text-white">{activeLabel}</span>
                  <ChevronDown
                    className={`h-3.5 w-3.5 text-slate-400 transition-transform ${
                      chartsMenuOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                {chartsMenuOpen && (
                  <div
                    role="listbox"
                    className="absolute right-0 top-full z-30 mt-1.5 w-64 rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl dark:border-slate-700 dark:bg-slate-900"
                  >
                    <button
                      type="button"
                      role="option"
                      aria-selected={activeCount === 0}
                      onClick={() => selectChartView('none')}
                      className={`flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-xs transition-colors ${
                        activeCount === 0
                          ? 'bg-slate-100 font-semibold text-slate-900 dark:bg-slate-800 dark:text-white'
                          : 'font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800'
                      }`}
                    >
                      <span>{tr('Ringkas (Tutup Semua)', 'Compact (Collapse All)')}</span>
                      {activeCount === 0 && <Check className="h-3.5 w-3.5 shrink-0" />}
                    </button>

                    <button
                      type="button"
                      role="option"
                      aria-selected={activeCount === totalChartCount}
                      onClick={() => selectChartView('all')}
                      className={`mt-0.5 flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-xs transition-colors ${
                        activeCount === totalChartCount
                          ? 'bg-[#5B21B6]/10 font-semibold text-[#5B21B6] dark:bg-violet-500/15 dark:text-violet-300'
                          : 'font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800'
                      }`}
                    >
                      <span>{tr('Tampilkan Semua Grafik', 'Show All Charts')}</span>
                      {activeCount === totalChartCount && <Check className="h-3.5 w-3.5 shrink-0" />}
                    </button>

                    <div className="my-1 border-t border-slate-100 dark:border-slate-800" />

                    <button
                      type="button"
                      role="option"
                      aria-selected={activeCount === 1 && openCharts.allocation}
                      onClick={() => selectChartView('allocation')}
                      className={`flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-xs transition-colors ${
                        activeCount === 1 && openCharts.allocation
                          ? 'bg-[#5B21B6]/10 font-semibold text-[#5B21B6] dark:bg-violet-500/15 dark:text-violet-300'
                          : 'font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800'
                      }`}
                    >
                      <span>{tr('Alokasi Portofolio', 'Portfolio Allocation')}</span>
                      {activeCount === 1 && openCharts.allocation && (
                        <Check className="h-3.5 w-3.5 shrink-0" />
                      )}
                    </button>

                    <button
                      type="button"
                      role="option"
                      aria-selected={activeCount === 1 && openCharts.curve}
                      onClick={() => selectChartView('curve')}
                      className={`mt-0.5 flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-xs transition-colors ${
                        activeCount === 1 && openCharts.curve
                          ? 'bg-[#5B21B6]/10 font-semibold text-[#5B21B6] dark:bg-violet-500/15 dark:text-violet-300'
                          : 'font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800'
                      }`}
                    >
                      <span>{tr('Floating · Realized · Ekuitas', 'Floating · Realized · Equity')}</span>
                      {activeCount === 1 && openCharts.curve && (
                        <Check className="h-3.5 w-3.5 shrink-0" />
                      )}
                    </button>

                    {hasPerfChart && (
                      <button
                        type="button"
                        role="option"
                        aria-selected={activeCount === 1 && openCharts.performance}
                        onClick={() => selectChartView('performance')}
                        className={`mt-0.5 flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-xs transition-colors ${
                          activeCount === 1 && openCharts.performance
                            ? 'bg-[#5B21B6]/10 font-semibold text-[#5B21B6] dark:bg-violet-500/15 dark:text-violet-300'
                            : 'font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800'
                        }`}
                      >
                        <span>{tr('Performa Emiten (P&L · Win/Lose)', 'Stock Performance (P&L · W/L)')}</span>
                        {activeCount === 1 && openCharts.performance && (
                          <Check className="h-3.5 w-3.5 shrink-0" />
                        )}
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
          );
        })()}

        {/* 1. Full-Width Portfolio Allocation Donut + Breakdown */}
        <section className="td-card-interactive rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
          <div
            onClick={() => toggleChart('allocation')}
            className="flex cursor-pointer flex-wrap items-center justify-between gap-3 rounded-xl px-5 py-4 transition-colors hover:bg-slate-50/70 dark:hover:bg-slate-800/30"
          >
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#5B21B6]/10 text-[#5B21B6] dark:bg-violet-500/15 dark:text-violet-400">
                <PieChartIcon className="h-[18px] w-[18px]" />
              </div>
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                  {tr('Alokasi Portofolio', 'Portfolio Allocation')}
                </h2>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  {tr('Eksposur bobot nilai pasar aktif', 'Active market value weight exposure')}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              {!openCharts.allocation && activeAllocations.length > 0 && (
                <div className="hidden items-center gap-2 text-xs text-slate-500 sm:flex dark:text-slate-400">
                  <span>{tr('Terbesar:', 'Top:')}</span>
                  {allocationMode === 'emiten' && (
                    <EmitenLogo
                      ticker={activeAllocations[0].label}
                      name={activeAllocations[0].tickers[0]}
                      size="xs"
                    />
                  )}
                  <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                    {activeAllocations[0].label}{' '}
                    {hideAmounts ? MASKED_PCT : `${activeAllocations[0].weightPct.toFixed(1)}%`}
                  </span>
                </div>
              )}

              <div
                onClick={(e) => e.stopPropagation()}
                className="flex items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800"
              >
                <button
                  type="button"
                  onClick={() => {
                    setAllocationMode('emiten');
                    setOpenCharts((prev) => ({ ...prev, allocation: true }));
                  }}
                  className={`whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                    allocationMode === 'emiten'
                      ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-700 dark:text-white'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                  }`}
                >
                  {tr('Emiten', 'Stock')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAllocationMode('sector');
                    setOpenCharts((prev) => ({ ...prev, allocation: true }));
                  }}
                  className={`whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                    allocationMode === 'sector'
                      ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-700 dark:text-white'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                  }`}
                >
                  {tr('Sektor', 'Sector')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAllocationMode('group');
                    setOpenCharts((prev) => ({ ...prev, allocation: true }));
                  }}
                  className={`whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                    allocationMode === 'group'
                      ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-700 dark:text-white'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                  }`}
                >
                  {tr('Grup', 'Group')}
                </button>
              </div>

              <button
                type="button"
                aria-expanded={openCharts.allocation}
                aria-label={
                  openCharts.allocation
                    ? tr('Sembunyikan Alokasi Portofolio', 'Hide Portfolio Allocation')
                    : tr('Tampilkan Alokasi Portofolio', 'Show Portfolio Allocation')
                }
                onClick={(e) => {
                  e.stopPropagation();
                  toggleChart('allocation');
                }}
                className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
              >
                <span>{openCharts.allocation ? tr('Tutup', 'Hide') : tr('Grafik', 'Chart')}</span>
                <ChevronDown
                  className={`h-3.5 w-3.5 transition-transform ${
                    openCharts.allocation ? 'rotate-180' : ''
                  }`}
                />
              </button>
            </div>
          </div>

          {openCharts.allocation && (
            <div className="border-t border-slate-100 px-5 pb-5 pt-4 dark:border-slate-800/80">
              {/* Allocation View Switcher Toolbar with Cash vs Active Market Value Percentages */}
              {(() => {
                const cashBase = summary.totalMarketValue + Math.max(0, summary.cashBalance);
                const cashPct =
                  summary.cashBalance < 0 && summary.totalEquity > 0
                    ? Number(((summary.cashBalance / summary.totalEquity) * 100).toFixed(1))
                    : cashBase > 0
                      ? Number(((Math.max(0, summary.cashBalance) / cashBase) * 100).toFixed(1))
                      : 0;
                const stocksPct =
                  summary.cashBalance < 0 && summary.totalEquity > 0
                    ? Number(((summary.totalMarketValue / summary.totalEquity) * 100).toFixed(1))
                    : cashBase > 0
                      ? Number(((summary.totalMarketValue / cashBase) * 100).toFixed(1))
                      : 0;

                return (
                  <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1 text-xs text-slate-500 dark:text-slate-400">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-medium text-slate-600 dark:text-slate-300">
                          {tr('Cash Tersedia:', 'Available Cash:')}
                        </span>
                        <strong className="font-mono tabular-nums text-slate-900 dark:text-white">
                          {displayMoney(summary.cashBalance)}
                        </strong>
                        <span className="font-mono font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
                          ({hideAmounts ? MASKED_PCT : `${cashPct.toFixed(1)}%`})
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-mono font-medium tabular-nums text-slate-700 dark:text-slate-300">
                          {activeAllocations.length}{' '}
                          {allocationMode === 'emiten'
                            ? tr('emiten aktif', 'active stocks')
                            : allocationMode === 'sector'
                              ? tr('sektor', 'sectors')
                              : tr('grup', 'groups')}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {tr('Total Nilai Pasar:', 'Market Value:')}{' '}
                          <strong className="font-mono tabular-nums text-slate-900 dark:text-white">
                            {displayMoney(summary.totalMarketValue)}
                          </strong>
                        </span>
                        <span className="font-mono font-semibold tabular-nums text-[#5B21B6] dark:text-violet-400">
                          ({hideAmounts ? MASKED_PCT : `${stocksPct.toFixed(1)}%`})
                        </span>
                      </div>
                    </div>
                    {renderViewModeToggle(allocationView, setAllocationView)}
                  </div>
                );
              })()}

              {activeAllocations.length === 0 ? (
                <div className="flex h-[240px] items-center justify-center text-sm text-slate-500 dark:text-slate-400">
                  {tr(
                    'Belum ada posisi aktif untuk dianalisis alokasinya.',
                    'No active holdings available for allocation analysis.'
                  )}
                </div>
              ) : allocationView === 'table' ? (
                <div className="overflow-x-auto rounded-lg border border-slate-200/90 dark:border-slate-800">
                  <table className="w-full min-w-[640px] border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50/80 font-medium text-slate-500 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-400">
                        <th className="py-2.5 pl-4 pr-3">
                          {allocationMode === 'emiten'
                            ? tr('Emiten', 'Stock')
                            : allocationMode === 'sector'
                              ? tr("Sektor JCI'S", "JCI'S Sector")
                              : tr('Grup Konglomerasi', 'Group')}
                        </th>
                        <th className="px-3 py-2.5 text-right">{tr('Modal Aktif', 'Cost Basis')}</th>
                        <th className="px-3 py-2.5 text-right">{tr('Nilai Pasar', 'Market Value')}</th>
                        <th className="px-3 py-2.5 text-right">Floating P&L</th>
                        <th className="py-2.5 pl-3 pr-4 text-right">{tr('Bobot', 'Weight')}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                      {activeAllocations.map((item, idx) => {
                        const pnlPct =
                          item.costBasis > 0 ? (item.unrealizedPnl / item.costBasis) * 100 : 0;
                        const accentColor = CHART_PALETTE[idx % CHART_PALETTE.length];
                        return (
                          <tr
                            key={item.label}
                            className="transition-colors hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
                          >
                            <td className="py-3 pl-4 pr-3">
                              <div className="flex items-center gap-2.5">
                                <span
                                  className="h-2.5 w-2.5 shrink-0 rounded-xs"
                                  style={{ backgroundColor: accentColor }}
                                />
                                {allocationMode === 'emiten' && (
                                  <EmitenLogo ticker={item.label} name={item.tickers[0]} size="sm" />
                                )}
                                <div className="min-w-0">
                                  <div
                                    className={`truncate font-semibold text-slate-900 dark:text-slate-100 ${
                                      allocationMode === 'emiten' ? 'font-mono' : ''
                                    }`}
                                  >
                                    {item.label}
                                  </div>
                                  {allocationMode === 'emiten' ? (
                                    <div className="max-w-[240px] truncate text-[11px] text-slate-500 dark:text-slate-400">
                                      {item.tickers[0]}
                                    </div>
                                  ) : (
                                    <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                                      {item.tickers.slice(0, 5).map((tk) => (
                                        <span
                                          key={tk}
                                          className="inline-flex items-center gap-1 font-mono font-medium text-slate-600 dark:text-slate-300"
                                        >
                                          <EmitenLogo
                                            ticker={tk}
                                            name={emitenNameByTicker.get(tk)}
                                            size="xs"
                                          />
                                          <span>{tk}</span>
                                        </span>
                                      ))}
                                      {item.tickers.length > 5 && (
                                        <span className="font-mono text-[10px] text-slate-400">
                                          +{item.tickers.length - 5}
                                        </span>
                                      )}
                                    </div>
                                  )}
                                </div>
                              </div>
                            </td>
                            <td className="px-3 py-3 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                              {displayMoney(item.costBasis)}
                            </td>
                            <td className="px-3 py-3 text-right font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
                              {displayMoney(item.marketValue)}
                            </td>
                            <td className="px-3 py-3 text-right font-mono tabular-nums">
                              <div className={`font-semibold ${pnlColorClass(item.unrealizedPnl)}`}>
                                {displaySignedMoney(item.unrealizedPnl)}
                              </div>
                              <div className={`text-[11px] ${pnlColorClass(pnlPct)}`}>
                                {displayPct(pnlPct)}
                              </div>
                            </td>
                            <td className="py-3 pl-3 pr-4 text-right font-mono tabular-nums">
                              <div className="inline-flex items-center justify-end gap-2.5">
                                {!hideAmounts && (
                                  <div className="hidden h-1.5 w-16 overflow-hidden rounded-full bg-slate-100 sm:block dark:bg-slate-800">
                                    <div
                                      className="h-full rounded-full"
                                      style={{
                                        width: `${Math.min(100, Math.max(2, item.weightPct))}%`,
                                        backgroundColor: accentColor,
                                      }}
                                    />
                                  </div>
                                )}
                                <span className="w-11 font-semibold text-slate-900 dark:text-slate-100">
                                  {hideAmounts ? MASKED_PCT : `${item.weightPct.toFixed(1)}%`}
                                </span>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                    <tfoot>
                      <tr className="border-t border-slate-200 bg-slate-50/70 font-mono text-xs font-semibold tabular-nums dark:border-slate-800 dark:bg-slate-950/50">
                        <td className="py-2.5 pl-4 pr-3 font-sans text-slate-700 dark:text-slate-300">
                          {tr('Total Portofolio Aktif', 'Total Active Portfolio')}
                        </td>
                        <td className="px-3 py-2.5 text-right text-slate-700 dark:text-slate-300">
                          {displayMoney(summary.totalCostBasis)}
                        </td>
                        <td className="px-3 py-2.5 text-right text-slate-900 dark:text-white">
                          {displayMoney(summary.totalMarketValue)}
                        </td>
                        <td
                          className={`px-3 py-2.5 text-right ${pnlColorClass(summary.totalUnrealizedPnl)}`}
                        >
                          {displaySignedMoney(summary.totalUnrealizedPnl)}
                        </td>
                        <td className="py-2.5 pl-3 pr-4 text-right text-slate-900 dark:text-white">
                          {hideAmounts ? MASKED_PCT : '100.0%'}
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              ) : hideAmounts ? (
                <div className="flex h-[250px] flex-col items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50/70 px-4 text-center dark:border-slate-800 dark:bg-slate-950/40">
                  <div className="flex h-10 w-10 items-center justify-center rounded-full bg-slate-200/70 text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                    <EyeOff className="h-5 w-5" />
                  </div>
                  <p className="mt-3 text-sm font-medium text-slate-700 dark:text-slate-300">
                    {tr('Alokasi Portofolio disembunyikan', 'Portfolio Allocation hidden')}
                  </p>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    {tr(
                      'Klik ikon mata di pojok kanan atas untuk menampilkan kembali.',
                      'Click the eye icon in the top-right header to show it again.'
                    )}
                  </p>
                </div>
              ) : (
                <div className="grid min-h-[250px] grid-cols-1 items-center gap-6 md:grid-cols-12">
                  <PortfolioAllocationDonut
                    data={activeAllocations}
                    allocationMode={allocationMode}
                    hideAmounts={hideAmounts}
                    emitenNameByTicker={emitenNameByTicker}
                  />

                  <div className="grid grid-cols-1 gap-x-8 gap-y-3 sm:grid-cols-2 md:col-span-8">
                    {activeAllocations.slice(0, 8).map((item, idx) => (
                      <div
                        key={item.label}
                        className="flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="flex min-w-0 items-center gap-2">
                          <span
                            className="h-2.5 w-2.5 shrink-0 rounded-xs"
                            style={{ backgroundColor: CHART_PALETTE[idx % CHART_PALETTE.length] }}
                          />
                          {allocationMode === 'emiten' && (
                            <EmitenLogo ticker={item.label} name={item.tickers[0]} size="sm" />
                          )}
                          <div className="min-w-0">
                            <div
                              className={`truncate font-medium text-slate-800 dark:text-slate-200 ${
                                allocationMode === 'emiten' ? 'font-mono font-semibold' : ''
                              }`}
                            >
                              {item.label}
                            </div>
                            {allocationMode === 'emiten' ? (
                              <div className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                                {item.tickers.join(', ')}
                              </div>
                            ) : (
                              <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-slate-500 dark:text-slate-400">
                                {item.tickers.slice(0, 4).map((tk) => (
                                  <span
                                    key={tk}
                                    className="inline-flex items-center gap-1 font-mono font-medium text-slate-600 dark:text-slate-300"
                                  >
                                    <EmitenLogo
                                      ticker={tk}
                                      name={emitenNameByTicker.get(tk)}
                                      size="xs"
                                    />
                                    <span>{tk}</span>
                                  </span>
                                ))}
                                {item.tickers.length > 4 && (
                                  <span className="font-mono text-[10px] text-slate-400">
                                    +{item.tickers.length - 4}
                                  </span>
                                )}
                              </div>
                            )}
                          </div>
                        </div>
                        <div className="shrink-0 text-right font-mono tabular-nums">
                          <div className="font-semibold text-slate-900 dark:text-slate-100">
                            {hideAmounts ? MASKED_PCT : `${item.weightPct.toFixed(1)}%`}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            {displayMoney(item.marketValue, true)}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </section>

        {/* 2. Full-Width Floating P&L / Realized P&L / Total Equity Curve — below Allocation */}
        <section className="td-card-interactive rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
          <div
            onClick={() => toggleChart('curve')}
            className="flex cursor-pointer flex-wrap items-center justify-between gap-3 rounded-xl px-5 py-4 transition-colors hover:bg-slate-50/70 dark:hover:bg-slate-800/30"
          >
            <div className="flex items-start gap-3">
              <div
                className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                  curveMode === 'equity'
                    ? 'bg-teal-500/10 text-teal-700 dark:bg-teal-500/15 dark:text-teal-400'
                    : curveMode === 'floating'
                      ? floatingIsPositive || hideAmounts
                        ? 'bg-emerald-500/10 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400'
                        : 'bg-rose-500/10 text-rose-700 dark:bg-rose-500/15 dark:text-rose-400'
                      : 'bg-[#5B21B6]/10 text-[#5B21B6] dark:bg-violet-500/15 dark:text-violet-400'
                }`}
              >
                <LineChartIcon className="h-[18px] w-[18px]" />
              </div>
              <div className="relative" ref={curveDropdownRef} onClick={(e) => e.stopPropagation()}>
                <button
                  type="button"
                  onClick={() => setCurveDropdownOpen((prev) => !prev)}
                  aria-haspopup="listbox"
                  aria-expanded={curveDropdownOpen}
                  className="group -ml-1.5 inline-flex items-center gap-1.5 rounded-lg border border-transparent px-1.5 py-0.5 text-left transition-colors hover:border-slate-200 hover:bg-slate-50 dark:hover:border-slate-700 dark:hover:bg-slate-800/70"
                >
                  <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                    {curveMode === 'realized'
                      ? 'Realized P&L'
                      : curveMode === 'floating'
                        ? 'Floating P&L'
                        : tr('Total Ekuitas', 'Total Equity')}
                  </h2>
                  <ChevronDown
                    className={`h-4 w-4 text-slate-500 transition-transform dark:text-slate-400 ${
                      curveDropdownOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>

              {curveDropdownOpen && (
                <div
                  role="listbox"
                  className="absolute left-0 top-full z-30 mt-1.5 w-72 rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl dark:border-slate-700 dark:bg-slate-900"
                >
                  <button
                    type="button"
                    role="option"
                    aria-selected={curveMode === 'floating'}
                    onClick={() => {
                      setCurveMode('floating');
                      setCurveDropdownOpen(false);
                      setOpenCharts((prev) => ({ ...prev, curve: true }));
                    }}
                    className={`flex w-full items-start justify-between gap-2 rounded-lg px-3 py-2 text-left transition-colors ${
                      curveMode === 'floating'
                        ? hideAmounts
                          ? 'bg-slate-200/80 text-slate-900 dark:bg-slate-800 dark:text-slate-100'
                          : floatingIsPositive
                            ? 'bg-emerald-600/10 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'
                            : 'bg-rose-600/10 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300'
                        : 'text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 text-xs font-semibold">
                        <span
                          className={`h-2 w-2 shrink-0 rounded-full ${
                            hideAmounts
                              ? 'bg-slate-400'
                              : floatingIsPositive
                                ? 'bg-emerald-600 dark:bg-emerald-400'
                                : 'bg-rose-600 dark:bg-rose-400'
                          }`}
                        />
                        <span>Floating P&L</span>
                      </div>
                      <div className="mt-0.5 pl-4 text-[11px] text-slate-500 dark:text-slate-400">
                        {tr(
                          'Pergerakan untung/rugi belum terealisasi posisi aktif',
                          'Unrealized P&L progression of active holdings'
                        )}
                      </div>
                    </div>
                    {curveMode === 'floating' && <Check className="mt-0.5 h-3.5 w-3.5 shrink-0" />}
                  </button>

                  <button
                    type="button"
                    role="option"
                    aria-selected={curveMode === 'realized'}
                    onClick={() => {
                      setCurveMode('realized');
                      setCurveDropdownOpen(false);
                      setOpenCharts((prev) => ({ ...prev, curve: true }));
                    }}
                    className={`mt-0.5 flex w-full items-start justify-between gap-2 rounded-lg px-3 py-2 text-left transition-colors ${
                      curveMode === 'realized'
                        ? 'bg-[#5B21B6]/10 text-[#5B21B6] dark:bg-violet-500/15 dark:text-violet-300'
                        : 'text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 text-xs font-semibold">
                        <span className="h-2 w-2 shrink-0 rounded-full bg-[#5B21B6] dark:bg-violet-400" />
                        <span>Realized P&L</span>
                      </div>
                      <div className="mt-0.5 pl-4 text-[11px] text-slate-500 dark:text-slate-400">
                        {tr(
                          'Akumulasi untung/rugi terealisasi dari transaksi jual',
                          'Cumulative realized P&L from closed sells'
                        )}
                      </div>
                    </div>
                    {curveMode === 'realized' && <Check className="mt-0.5 h-3.5 w-3.5 shrink-0" />}
                  </button>

                  <div className="my-1 border-t border-slate-100 dark:border-slate-800" />

                  <button
                    type="button"
                    role="option"
                    aria-selected={curveMode === 'equity'}
                    onClick={() => {
                      setCurveMode('equity');
                      setCurveDropdownOpen(false);
                      setOpenCharts((prev) => ({ ...prev, curve: true }));
                    }}
                    className={`flex w-full items-start justify-between gap-2 rounded-lg px-3 py-2 text-left transition-colors ${
                      curveMode === 'equity'
                        ? 'bg-teal-600/10 text-teal-700 dark:bg-teal-500/15 dark:text-teal-300'
                        : 'text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 text-xs font-semibold">
                        <span className="h-2 w-2 shrink-0 rounded-full bg-teal-600 dark:bg-teal-400" />
                        <span>{tr('Total Ekuitas', 'Total Equity')}</span>
                      </div>
                      <div className="mt-0.5 pl-4 text-[11px] text-slate-500 dark:text-slate-400">
                        {tr(
                          'Pertumbuhan total nilai portofolio (kas RDN + saham)',
                          'Overall portfolio equity growth (cash + stocks)'
                        )}
                      </div>
                    </div>
                    {curveMode === 'equity' && <Check className="mt-0.5 h-3.5 w-3.5 shrink-0" />}
                  </button>
                </div>
              )}

              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                {curveMode === 'realized'
                  ? equityRange === 'ALL'
                    ? tr(
                        'Perkembangan keuntungan/kerugian terealisasi seluruh waktu',
                        'Progression of all-time realized profits and losses'
                      )
                    : `${tr('Periode:', 'Range:')} ${rangeLabel}`
                  : curveMode === 'equity'
                    ? equityRange === 'ALL'
                      ? tr(
                          'Perkembangan total ekuitas portofolio (kas + saham) seluruh waktu',
                          'All-time progression of total portfolio equity (cash + stocks)'
                        )
                      : `${tr('Total ekuitas · Periode:', 'Total equity · Range:')} ${rangeLabel}`
                    : equityRange === 'ALL'
                      ? tr(
                          'Perkembangan floating P&L (unrealized) posisi terbuka seluruh waktu',
                          'All-time progression of unrealized floating P&L on open positions'
                        )
                      : `${tr('Floating P&L · Periode:', 'Floating P&L · Range:')} ${rangeLabel}`}
              </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div className="flex flex-wrap items-center gap-3 font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                {curveMode === 'realized' ? (
                  <>
                    {equityRange !== 'ALL' && (
                      <span>
                        P&L:{' '}
                        <strong className={pnlColorClass(periodRealizedPnl)}>
                          {displaySignedMoney(periodRealizedPnl, true)}
                        </strong>
                      </span>
                    )}
                    <span>
                      PF:{' '}
                      <strong className="text-slate-800 dark:text-slate-200">
                        {hideAmounts ? '••' : summary.profitFactor}
                      </strong>
                    </span>
                  </>
                ) : curveMode === 'equity' ? (
                  <>
                    <span>
                      {tr('Ekuitas:', 'Equity:')}{' '}
                      <strong className="text-slate-900 dark:text-slate-100">
                        {displayMoney(periodEquityEnd, true)}
                      </strong>
                    </span>
                    <span>
                      Δ:{' '}
                      <strong className={pnlColorClass(periodEquityDelta)}>
                        {displaySignedMoney(periodEquityDelta, true)} ({displayPct(periodEquityDeltaPct)})
                      </strong>
                    </span>
                  </>
                ) : (
                  <>
                    <span>
                      Floating:{' '}
                      <strong className={pnlColorClass(periodFloatingEnd)}>
                        {displaySignedMoney(periodFloatingEnd, true)}
                      </strong>
                    </span>
                    {equityRange === 'ALL' ? (
                      <span>
                        ROI:{' '}
                        <strong className={pnlColorClass(summary.totalUnrealizedPnlPct)}>
                          {displayPct(summary.totalUnrealizedPnlPct)}
                        </strong>
                      </span>
                    ) : (
                      <span>
                        Δ:{' '}
                        <strong className={pnlColorClass(periodFloatingDelta)}>
                          {displaySignedMoney(periodFloatingDelta, true)}
                        </strong>
                      </span>
                    )}
                  </>
                )}
              </div>

              <button
                type="button"
                aria-expanded={openCharts.curve}
                aria-label={
                  openCharts.curve
                    ? tr('Sembunyikan grafik', 'Hide chart')
                    : tr('Tampilkan grafik', 'Show chart')
                }
                onClick={(e) => {
                  e.stopPropagation();
                  toggleChart('curve');
                }}
                className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
              >
                <span>{openCharts.curve ? tr('Tutup', 'Hide') : tr('Grafik', 'Chart')}</span>
                <ChevronDown
                  className={`h-3.5 w-3.5 transition-transform ${
                    openCharts.curve ? 'rotate-180' : ''
                  }`}
                />
              </button>
            </div>
          </div>

          {openCharts.curve && (
            <div className="border-t border-slate-100 px-5 pb-5 pt-4 dark:border-slate-800/80">
              {/* Time Range Switcher + Grafik / Tabel Toggle */}
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <div className="inline-flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
                    {equityRangeOptions.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setEquityRange(opt.id)}
                        className={`inline-flex items-center gap-1 whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                          equityRange === opt.id
                            ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-700 dark:text-white'
                            : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                        }`}
                      >
                        {opt.id === 'CUSTOM' && <Calendar className="h-3 w-3" />}
                        <span>{opt.label}</span>
                      </button>
                    ))}
                  </div>

                  {equityRange === 'CUSTOM' && (
                    <div className="flex items-center gap-1.5">
                      <input
                        type="date"
                        value={customFrom}
                        onChange={(e) => setCustomFrom(e.target.value)}
                        aria-label={tr('Dari tanggal', 'From date')}
                        className="rounded-lg border border-slate-300 bg-white px-2 py-1 font-mono text-[11px] text-slate-800 focus:border-[#5B21B6] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
                      />
                      <span className="text-xs text-slate-400">–</span>
                      <input
                        type="date"
                        value={customTo}
                        onChange={(e) => setCustomTo(e.target.value)}
                        aria-label={tr('Sampai tanggal', 'To date')}
                        className="rounded-lg border border-slate-300 bg-white px-2 py-1 font-mono text-[11px] text-slate-800 focus:border-[#5B21B6] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
                      />
                    </div>
                  )}
                </div>

                {renderViewModeToggle(curveView, setCurveView)}
              </div>

              {activeCurveData.length > 0 && curveView === 'table' ? (
                <div className="max-h-[340px] overflow-auto rounded-lg border border-slate-200/90 dark:border-slate-800">
                  <table className="w-full min-w-[680px] border-collapse text-left text-xs">
                    <thead className="sticky top-0 z-10">
                      <tr className="border-b border-slate-200 bg-slate-50/95 font-medium text-slate-500 backdrop-blur-xs dark:border-slate-800 dark:bg-slate-950/95 dark:text-slate-400">
                        <th className="py-2.5 pl-4 pr-3">{tr('Tanggal / Periode', 'Date / Point')}</th>
                        <th className="px-3 py-2.5">{tr('Emiten', 'Stocks')}</th>
                        <th className="px-3 py-2.5 text-right">{tr('Aksi', 'Trades')}</th>
                        {curveMode === 'floating' && (
                          <>
                            <th className="px-3 py-2.5 text-right">{tr('Modal Aktif', 'Invested')}</th>
                            <th className="px-3 py-2.5 text-right">Floating P&L</th>
                            <th className="py-2.5 pl-3 pr-4 text-right">{tr('Total Ekuitas', 'Total Equity')}</th>
                          </>
                        )}
                        {curveMode === 'realized' && (
                          <>
                            <th className="px-3 py-2.5 text-right">
                              {equityRange === 'ALL'
                                ? tr('Realized P&L Kumulatif', 'Cumulative Realized P&L')
                                : tr('Realized P&L Periode', 'Period Realized P&L')}
                            </th>
                            <th className="px-3 py-2.5 text-right">{tr('Modal Aktif', 'Invested')}</th>
                            <th className="py-2.5 pl-3 pr-4 text-right">{tr('Total Ekuitas', 'Total Equity')}</th>
                          </>
                        )}
                        {curveMode === 'equity' && (
                          <>
                            <th className="px-3 py-2.5 text-right">{tr('Total Ekuitas', 'Total Equity')}</th>
                            <th className="px-3 py-2.5 text-right">{tr('Modal Aktif', 'Invested')}</th>
                            <th className="px-3 py-2.5 text-right">Realized P&L</th>
                            <th className="py-2.5 pl-3 pr-4 text-right">Floating P&L</th>
                          </>
                        )}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                      {reverseCurveRows.map((pt, idx) => (
                        <tr
                          key={`${pt.date}-${idx}`}
                          className="transition-colors hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
                        >
                          <td className="py-2.5 pl-4 pr-3 font-mono font-medium tabular-nums text-slate-800 dark:text-slate-200">
                            {pt.date}
                          </td>
                          <td className="px-3 py-2.5">
                            {pt.tickers && pt.tickers.length > 0 ? (
                              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                                {pt.tickers.slice(0, 4).map((tk) => (
                                  <span
                                    key={tk.ticker}
                                    className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-slate-700 dark:text-slate-200"
                                  >
                                    <EmitenLogo ticker={tk.ticker} name={tk.name} size="xs" />
                                    <span>{tk.ticker}</span>
                                  </span>
                                ))}
                                {pt.tickers.length > 4 && (
                                  <span className="font-mono text-[10px] text-slate-400">
                                    +{pt.tickers.length - 4}
                                  </span>
                                )}
                              </div>
                            ) : (
                              <span className="text-slate-400">—</span>
                            )}
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-600 dark:text-slate-400">
                            {pt.tradeCount > 0 ? pt.tradeCount : '—'}
                          </td>
                          {curveMode === 'floating' && (
                            <>
                              <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                                {displayMoney(pt.investedCapital)}
                              </td>
                              <td
                                className={`px-3 py-2.5 text-right font-mono font-semibold tabular-nums ${pnlColorClass(
                                  pt.floatingPnl
                                )}`}
                              >
                                {displaySignedMoney(pt.floatingPnl)}
                              </td>
                              <td className="py-2.5 pl-3 pr-4 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                                {displayMoney(pt.totalEquity)}
                              </td>
                            </>
                          )}
                          {curveMode === 'realized' && (
                            <>
                              <td
                                className={`px-3 py-2.5 text-right font-mono font-semibold tabular-nums ${pnlColorClass(
                                  pt.cumulativeRealizedPnl
                                )}`}
                              >
                                {displaySignedMoney(pt.cumulativeRealizedPnl)}
                              </td>
                              <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                                {displayMoney(pt.investedCapital)}
                              </td>
                              <td className="py-2.5 pl-3 pr-4 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                                {displayMoney(pt.totalEquity)}
                              </td>
                            </>
                          )}
                          {curveMode === 'equity' && (
                            <>
                              <td className="px-3 py-2.5 text-right font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
                                {displayMoney(pt.totalEquity)}
                              </td>
                              <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                                {displayMoney(pt.investedCapital)}
                              </td>
                              <td
                                className={`px-3 py-2.5 text-right font-mono tabular-nums ${pnlColorClass(
                                  pt.cumulativeRealizedPnl
                                )}`}
                              >
                                {displaySignedMoney(pt.cumulativeRealizedPnl)}
                              </td>
                              <td
                                className={`py-2.5 pl-3 pr-4 text-right font-mono tabular-nums ${pnlColorClass(
                                  pt.floatingPnl
                                )}`}
                              >
                                {displaySignedMoney(pt.floatingPnl)}
                              </td>
                            </>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : hideAmounts ? (
                <div className="flex h-[270px] flex-col items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50/70 px-4 text-center dark:border-slate-800 dark:bg-slate-950/40">
                  <div className="flex h-10 w-10 items-center justify-center rounded-full bg-slate-200/70 text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                    <EyeOff className="h-5 w-5" />
                  </div>
                  <p className="mt-3 text-sm font-medium text-slate-700 dark:text-slate-300">
                    {curveMode === 'realized'
                      ? tr('Grafik Realized P&L disembunyikan', 'Realized P&L chart hidden')
                      : curveMode === 'floating'
                        ? tr('Grafik Floating P&L disembunyikan', 'Floating P&L chart hidden')
                        : tr('Grafik Total Ekuitas disembunyikan', 'Total Equity chart hidden')}
                  </p>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    {tr(
                      'Klik ikon mata di pojok kanan atas untuk menampilkan kembali.',
                      'Click the eye icon in the top-right header to show it again.'
                    )}
                  </p>
                </div>
              ) : activeCurveData.length > 0 ? (
                <>
                  <div className="h-[270px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart
                        data={activeCurveData}
                        margin={{ top: 10, right: 16, left: 4, bottom: 0 }}
                      >
                        <defs>
                          <linearGradient id="realizedPnlGradient" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#5B21B6" stopOpacity={0.22} />
                            <stop offset="95%" stopColor="#5B21B6" stopOpacity={0.01} />
                          </linearGradient>
                          <linearGradient id="totalEquityGradient" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#0D9488" stopOpacity={0.24} />
                            <stop offset="95%" stopColor="#0D9488" stopOpacity={0.01} />
                          </linearGradient>
                          <linearGradient id="floatingProfitGradient" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#15803D" stopOpacity={0.24} />
                            <stop offset="95%" stopColor="#15803D" stopOpacity={0.01} />
                          </linearGradient>
                          <linearGradient id="floatingLossGradient" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#E11D48" stopOpacity={0.24} />
                            <stop offset="95%" stopColor="#E11D48" stopOpacity={0.01} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" strokeOpacity={0.6} vertical={false} />
                        {(curveMode === 'realized' || curveMode === 'floating') && (
                          <ReferenceLine y={0} stroke="#94A3B8" strokeDasharray="3 3" strokeOpacity={0.7} />
                        )}
                        <XAxis
                          dataKey="label"
                          tick={{ fontSize: 11, fill: '#64748B', fontFamily: 'IBM Plex Mono' }}
                          axisLine={false}
                          tickLine={false}
                        />
                        <YAxis
                          domain={['auto', 'auto']}
                          tickFormatter={(val: number) => (hideAmounts ? '••••' : formatRupiah(val, true))}
                          tick={{ fontSize: 11, fill: '#64748B', fontFamily: 'IBM Plex Mono' }}
                          axisLine={false}
                          tickLine={false}
                          width={82}
                        />
                        <Tooltip
                          content={({ active, payload }) => {
                            if (!active || !payload || payload.length === 0) return null;
                            const point = payload[0]?.payload as {
                              date?: string;
                              tradeCount?: number;
                              cumulativeRealizedPnl?: number;
                              investedCapital?: number;
                              totalEquity?: number;
                              floatingPnl?: number;
                              tickers?: Array<{ ticker: string; name: string }>;
                            };
                            const pnlVal = point?.cumulativeRealizedPnl ?? 0;
                            const capVal = point?.investedCapital ?? 0;
                            const eqVal = point?.totalEquity ?? summary.totalEquity;
                            const flVal = point?.floatingPnl ?? 0;
                            const pointTickers = point?.tickers ?? [];
                            return (
                              <div className="rounded-lg border border-[#26262C] bg-[#0A0A0C] px-3 py-2.5 text-xs text-slate-100 shadow-lg">
                                <div className="font-mono text-[11px] text-slate-400">
                                  {point?.date}
                                  {(point?.tradeCount ?? 0) > 0
                                    ? ` (${point?.tradeCount} ${tr('aksi', 'trades')})`
                                    : ''}
                                </div>
                                {curveMode === 'realized' ? (
                                  <>
                                    <div className="mt-1 flex items-center justify-between gap-4 font-mono">
                                      <span className="text-slate-300">
                                        {equityRange === 'ALL'
                                          ? 'Realized P&L Kumulatif'
                                          : tr('Realized P&L Periode', 'Period Realized P&L')}
                                      </span>
                                      <span
                                        className={`font-semibold ${
                                          pnlVal >= 0 ? 'text-emerald-400' : 'text-rose-400'
                                        }`}
                                      >
                                        {displaySignedMoney(pnlVal)}
                                      </span>
                                    </div>
                                    <div className="mt-0.5 flex items-center justify-between gap-4 font-mono text-[11px]">
                                      <span className="text-slate-400">{tr('Total Ekuitas', 'Total Equity')}</span>
                                      <span className="text-slate-200">{displayMoney(eqVal)}</span>
                                    </div>
                                  </>
                                ) : curveMode === 'equity' ? (
                                  <>
                                    <div className="mt-1 flex items-center justify-between gap-4 font-mono">
                                      <span className="text-slate-300">
                                        {tr('Total Ekuitas', 'Total Equity')}
                                      </span>
                                      <span className="font-semibold text-teal-400">
                                        {displayMoney(eqVal)}
                                      </span>
                                    </div>
                                    <div className="mt-0.5 flex items-center justify-between gap-4 font-mono text-[11px]">
                                      <span className="text-slate-400">
                                        {tr('Modal Saham Aktif', 'Invested in Stocks')}
                                      </span>
                                      <span className="text-slate-200">{displayMoney(capVal)}</span>
                                    </div>
                                    <div className="mt-0.5 flex items-center justify-between gap-4 font-mono text-[11px]">
                                      <span className="text-slate-400">
                                        {equityRange === 'ALL'
                                          ? 'Realized P&L'
                                          : tr('Realized P&L Periode', 'Period Realized P&L')}
                                      </span>
                                      <span
                                        className={
                                          pnlVal >= 0 ? 'text-emerald-400' : 'text-rose-400'
                                        }
                                      >
                                        {displaySignedMoney(pnlVal)}
                                      </span>
                                    </div>
                                    <div className="mt-0.5 flex items-center justify-between gap-4 font-mono text-[11px]">
                                      <span className="text-slate-400">Floating P&L</span>
                                      <span
                                        className={
                                          flVal >= 0 ? 'text-emerald-400' : 'text-rose-400'
                                        }
                                      >
                                        {displaySignedMoney(flVal)}
                                      </span>
                                    </div>
                                  </>
                                ) : (
                                  <>
                                    <div className="mt-1 flex items-center justify-between gap-4 font-mono">
                                      <span className="text-slate-300">Floating P&L</span>
                                      <span
                                        className={`font-semibold ${
                                          flVal >= 0 ? 'text-emerald-400' : 'text-rose-400'
                                        }`}
                                      >
                                        {displaySignedMoney(flVal)}
                                      </span>
                                    </div>
                                    <div className="mt-0.5 flex items-center justify-between gap-4 font-mono text-[11px]">
                                      <span className="text-slate-400">
                                        {tr('Modal Saham Aktif', 'Invested in Stocks')}
                                      </span>
                                      <span className="text-slate-200">{displayMoney(capVal)}</span>
                                    </div>
                                    <div className="mt-0.5 flex items-center justify-between gap-4 font-mono text-[11px]">
                                      <span className="text-slate-400">
                                        {tr('Total Ekuitas', 'Total Equity')}
                                      </span>
                                      <span className="text-slate-200">{displayMoney(eqVal)}</span>
                                    </div>
                                  </>
                                )}
                                {pointTickers.length > 0 && (
                                  <div className="mt-2 flex flex-wrap items-center gap-2 border-t border-slate-800 pt-2">
                                    {pointTickers.slice(0, 5).map((tk) => (
                                      <span
                                        key={tk.ticker}
                                        className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold text-slate-100"
                                      >
                                        <EmitenLogo ticker={tk.ticker} name={tk.name} size="xs" />
                                        <span>{tk.ticker}</span>
                                      </span>
                                    ))}
                                    {pointTickers.length > 5 && (
                                      <span className="font-mono text-[10px] text-slate-400">
                                        +{pointTickers.length - 5}
                                      </span>
                                    )}
                                  </div>
                                )}
                              </div>
                            );
                          }}
                        />
                        <Area
                          type="monotone"
                          dataKey={activeCurveDataKey}
                          stroke={activeCurveStroke}
                          strokeWidth={2.2}
                          fillOpacity={1}
                          fill={activeCurveFill}
                          dot={activeCurveData.length <= 2 ? { r: 4, fill: activeCurveStroke } : false}
                          activeDot={{
                            r: 5,
                            fill: activeCurveStroke,
                            stroke: '#FFFFFF',
                            strokeWidth: 2,
                          }}
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                  {displayCurveTickers.length > 0 && (
                    <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1.5 border-t border-slate-100 pt-2.5 text-[11px] dark:border-slate-800/80">
                      <span className="text-slate-500 dark:text-slate-400">
                        {curveTickers.length > 0
                          ? tr('Emiten periode:', 'Period stocks:')
                          : tr('Emiten aktif:', 'Active stocks:')}
                      </span>
                      {displayCurveTickers.slice(0, 8).map((item) => (
                        <span
                          key={item.ticker}
                          className="inline-flex items-center gap-1.5 font-mono font-semibold text-slate-700 dark:text-slate-200"
                        >
                          <EmitenLogo ticker={item.ticker} name={item.name} size="xs" />
                          <span>{item.ticker}</span>
                        </span>
                      ))}
                      {displayCurveTickers.length > 8 && (
                        <span className="font-mono text-slate-400">
                          +{displayCurveTickers.length - 8}
                        </span>
                      )}
                    </div>
                  )}
                </>
              ) : (
                <div className="flex h-[250px] flex-col items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50/50 px-4 text-center dark:border-slate-800 dark:bg-slate-950/30">
                  <p className="text-sm text-slate-500 dark:text-slate-400">
                    {equityRange === 'ALL'
                      ? tr(
                          'Belum ada riwayat transaksi untuk membentuk grafik.',
                          'No trade history yet to build this chart.'
                        )
                      : tr(
                          `Belum ada transaksi pada rentang waktu ${rangeLabel}.`,
                          `No trades found within ${rangeLabel}.`
                        )}
                  </p>
                  {equityRange !== 'ALL' ? (
                    <button
                      type="button"
                      onClick={() => setEquityRange('ALL')}
                      className="mt-3 rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                    >
                      {tr('Lihat Semua Waktu (All Time)', 'View All Time')}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={onOpenNewTrade}
                      className="mt-3 rounded-lg bg-[#5B21B6] px-4 py-2 text-xs font-semibold text-white hover:bg-[#4C1D95]"
                    >
                      Catat Transaksi Pertama
                    </button>
                  )}
                </div>
              )}
            </div>
          )}
        </section>

        {/* 3. Full-Width Per-Ticker Performance (Total P&L & Win / Lose) with Period Switcher & Table */}
        {hasAnyPerfData && (
          <section className="td-card-interactive rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
            <div
              onClick={() => toggleChart('performance')}
              className="flex cursor-pointer flex-wrap items-center justify-between gap-3 rounded-xl px-5 py-4 transition-colors hover:bg-slate-50/70 dark:hover:bg-slate-800/30"
            >
              <div className="flex items-start gap-3">
                <div
                  className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                    perfMode === 'winloss'
                      ? 'bg-emerald-500/10 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400'
                      : 'bg-[#5B21B6]/10 text-[#5B21B6] dark:bg-violet-500/15 dark:text-violet-400'
                  }`}
                >
                  {perfMode === 'winloss' ? (
                    <Trophy className="h-[18px] w-[18px]" />
                  ) : (
                    <BarChart3 className="h-[18px] w-[18px]" />
                  )}
                </div>
                <div className="relative" ref={perfDropdownRef} onClick={(e) => e.stopPropagation()}>
                  <button
                    type="button"
                    onClick={() => setPerfDropdownOpen((prev) => !prev)}
                    aria-haspopup="listbox"
                    aria-expanded={perfDropdownOpen}
                    className="group -ml-1.5 inline-flex items-center gap-1.5 rounded-lg border border-transparent px-1.5 py-0.5 text-left transition-colors hover:border-slate-200 hover:bg-slate-50 dark:hover:border-slate-700 dark:hover:bg-slate-800/70"
                  >
                    <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                      {perfMode === 'pnl'
                        ? tr('Performa Total P&L per Emiten', 'Total P&L Performance by Stock')
                        : tr('Performa Win / Lose per Emiten', 'Win / Lose Performance by Stock')}
                    </h2>
                    <ChevronDown
                      className={`h-4 w-4 text-slate-500 transition-transform dark:text-slate-400 ${
                        perfDropdownOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>

                {perfDropdownOpen && (
                  <div
                    role="listbox"
                    className="absolute left-0 top-full z-30 mt-1.5 w-72 rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl dark:border-slate-700 dark:bg-slate-900"
                  >
                    <button
                      type="button"
                      role="option"
                      aria-selected={perfMode === 'pnl'}
                      onClick={() => {
                        setPerfMode('pnl');
                        setPerfDropdownOpen(false);
                        setOpenCharts((prev) => ({ ...prev, performance: true }));
                      }}
                      className={`flex w-full items-start justify-between gap-2 rounded-lg px-3 py-2 text-left transition-colors ${
                        perfMode === 'pnl'
                          ? 'bg-[#5B21B6]/10 text-[#5B21B6] dark:bg-violet-500/15 dark:text-violet-300'
                          : 'text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 text-xs font-semibold">
                          <span className="h-2 w-2 shrink-0 rounded-full bg-[#5B21B6] dark:bg-violet-400" />
                          <span>{tr('Performa Total P&L per Emiten', 'Total P&L by Stock')}</span>
                        </div>
                        <div className="mt-0.5 pl-4 text-[11px] text-slate-500 dark:text-slate-400">
                          {tr(
                            'Gabungan Realized P&L dan Floating P&L per saham',
                            'Combined Realized and Floating P&L per ticker'
                          )}
                        </div>
                      </div>
                      {perfMode === 'pnl' && <Check className="mt-0.5 h-3.5 w-3.5 shrink-0" />}
                    </button>

                    <button
                      type="button"
                      role="option"
                      aria-selected={perfMode === 'winloss'}
                      onClick={() => {
                        setPerfMode('winloss');
                        setPerfDropdownOpen(false);
                        setOpenCharts((prev) => ({ ...prev, performance: true }));
                      }}
                      className={`mt-0.5 flex w-full items-start justify-between gap-2 rounded-lg px-3 py-2 text-left transition-colors ${
                        perfMode === 'winloss'
                          ? 'bg-emerald-600/10 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'
                          : 'text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 text-xs font-semibold">
                          <span className="h-2 w-2 shrink-0 rounded-full bg-emerald-600 dark:bg-emerald-400" />
                          <span>{tr('Performa Win / Lose per Emiten', 'Win / Lose by Stock')}</span>
                        </div>
                        <div className="mt-0.5 pl-4 text-[11px] text-slate-500 dark:text-slate-400">
                          {tr(
                            'Rasio transaksi profit (Win) vs rugi (Lose) per saham',
                            'Winning vs losing closed trades and win rate per ticker'
                          )}
                        </div>
                      </div>
                      {perfMode === 'winloss' && <Check className="mt-0.5 h-3.5 w-3.5 shrink-0" />}
                    </button>
                  </div>
                )}

                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  {perfMode === 'pnl'
                    ? perfRange === 'ALL'
                      ? tr(
                          'Gabungan Realized P&L dan Floating P&L masing-masing saham',
                          'Combined Realized and Floating P&L per ticker'
                        )
                      : `${tr('Total P&L · Periode:', 'Total P&L · Range:')} ${perfRangeLabel}`
                    : perfRange === 'ALL'
                      ? tr(
                          'Distribusi jumlah transaksi Win vs Lose dan Win Rate per saham',
                          'Win vs Lose trade count and Win Rate distribution per ticker'
                        )
                      : `${tr('Win / Lose · Periode:', 'Win / Lose · Range:')} ${perfRangeLabel}`}
                </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                {!hideAmounts && (
                  <div className="flex flex-wrap items-center gap-4 text-xs text-slate-500 dark:text-slate-400">
                    {perfMode === 'pnl' ? (
                      <>
                        {perfBestTicker && (
                          <span className="inline-flex items-center gap-1.5">
                            <span>{tr('Terbaik:', 'Best:')}</span>
                            <EmitenLogo
                              ticker={perfBestTicker.ticker}
                              name={perfBestTicker.name}
                              size="xs"
                            />
                            <strong
                              className={`font-mono ${
                                perfBestTicker.totalPnl >= 0
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : 'text-rose-700 dark:text-rose-400'
                              }`}
                            >
                              {perfBestTicker.ticker} ({formatSignedRupiah(perfBestTicker.totalPnl, true)})
                            </strong>
                          </span>
                        )}
                        {perfWorstTicker && perfWorstTicker.totalPnl < 0 && (
                          <span className="inline-flex items-center gap-1.5">
                            <span>{tr('Terendah:', 'Lowest:')}</span>
                            <EmitenLogo
                              ticker={perfWorstTicker.ticker}
                              name={perfWorstTicker.name}
                              size="xs"
                            />
                            <strong className="font-mono text-rose-700 dark:text-rose-400">
                              {perfWorstTicker.ticker} ({formatSignedRupiah(perfWorstTicker.totalPnl, true)})
                            </strong>
                          </span>
                        )}
                      </>
                    ) : (
                      <>
                        <span className="font-mono tabular-nums">
                          <strong className="text-emerald-700 dark:text-emerald-400">
                            {perfTotalWins}W
                          </strong>
                          {' / '}
                          <strong className="text-rose-700 dark:text-rose-400">
                            {perfTotalLosses}L
                          </strong>
                        </span>
                        <span className="font-mono tabular-nums">
                          Win Rate:{' '}
                          <strong className="text-slate-900 dark:text-white">
                            {perfOverallWinRate.toFixed(1)}%
                          </strong>
                        </span>
                      </>
                    )}
                  </div>
                )}

                <button
                  type="button"
                  aria-expanded={openCharts.performance}
                  aria-label={
                    openCharts.performance
                      ? tr('Sembunyikan Performa per Emiten', 'Hide Stock Performance')
                      : tr('Tampilkan Performa per Emiten', 'Show Stock Performance')
                  }
                  onClick={(e) => {
                    e.stopPropagation();
                    toggleChart('performance');
                  }}
                  className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
                >
                  <span>{openCharts.performance ? tr('Tutup', 'Hide') : tr('Grafik', 'Chart')}</span>
                  <ChevronDown
                    className={`h-3.5 w-3.5 transition-transform ${
                      openCharts.performance ? 'rotate-180' : ''
                    }`}
                  />
                </button>
              </div>
            </div>

            {openCharts.performance && (
              <div className="border-t border-slate-100 px-5 pb-5 pt-4 dark:border-slate-800/80">
                {/* Period Switcher + Grafik / Tabel Switch */}
                <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="inline-flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
                      {equityRangeOptions.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setPerfRange(opt.id)}
                          className={`inline-flex items-center gap-1 whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                            perfRange === opt.id
                              ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-700 dark:text-white'
                              : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                          }`}
                        >
                          {opt.id === 'CUSTOM' && <Calendar className="h-3 w-3" />}
                          <span>{opt.label}</span>
                        </button>
                      ))}
                    </div>

                    {perfRange === 'CUSTOM' && (
                      <div className="flex items-center gap-1.5">
                        <input
                          type="date"
                          value={perfCustomFrom}
                          onChange={(e) => setPerfCustomFrom(e.target.value)}
                          aria-label={tr('Dari tanggal', 'From date')}
                          className="rounded-lg border border-slate-300 bg-white px-2 py-1 font-mono text-[11px] text-slate-800 focus:border-[#5B21B6] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
                        />
                        <span className="text-xs text-slate-400">–</span>
                        <input
                          type="date"
                          value={perfCustomTo}
                          onChange={(e) => setPerfCustomTo(e.target.value)}
                          aria-label={tr('Sampai tanggal', 'To date')}
                          className="rounded-lg border border-slate-300 bg-white px-2 py-1 font-mono text-[11px] text-slate-800 focus:border-[#5B21B6] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
                        />
                      </div>
                    )}
                  </div>

                  {renderViewModeToggle(perfView, setPerfView)}
                </div>

                {activePerfList.length === 0 ? (
                  <div className="flex h-[240px] flex-col items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50/50 px-4 text-center dark:border-slate-800 dark:bg-slate-950/30">
                    <p className="text-sm text-slate-500 dark:text-slate-400">
                      {perfMode === 'winloss'
                        ? tr(
                            `Belum ada transaksi jual (closed trade) pada periode ${perfRangeLabel}.`,
                            `No closed sell trades found within ${perfRangeLabel}.`
                          )
                        : tr(
                            `Belum ada data performa emiten pada periode ${perfRangeLabel}.`,
                            `No stock performance data found within ${perfRangeLabel}.`
                          )}
                    </p>
                    {perfRange !== 'ALL' && (
                      <button
                        type="button"
                        onClick={() => setPerfRange('ALL')}
                        className="mt-3 rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                      >
                        {tr('Lihat Semua Waktu (All Time)', 'View All Time')}
                      </button>
                    )}
                  </div>
                ) : perfView === 'table' ? (
                  <div className="max-h-[340px] overflow-auto rounded-lg border border-slate-200/90 dark:border-slate-800">
                    <table className="w-full min-w-[700px] border-collapse text-left text-xs">
                      <thead className="sticky top-0 z-10">
                        <tr className="border-b border-slate-200 bg-slate-50/95 font-medium text-slate-500 backdrop-blur-xs dark:border-slate-800 dark:bg-slate-950/95 dark:text-slate-400">
                          <th className="py-2.5 pl-4 pr-3">{tr('Emiten', 'Stock')}</th>
                          <th className="px-3 py-2.5 text-right">Win / Lose</th>
                          <th className="px-3 py-2.5 text-right">Win Rate</th>
                          <th className="px-3 py-2.5 text-right">Realized P&L</th>
                          <th className="px-3 py-2.5 text-right">Floating P&L</th>
                          <th className="py-2.5 pl-3 pr-4 text-right">Total P&L</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                        {activePerfList.map((item) => (
                          <tr
                            key={item.ticker}
                            className="transition-colors hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
                          >
                            <td className="py-2.5 pl-4 pr-3">
                              <div className="flex items-center gap-2.5">
                                <EmitenLogo ticker={item.ticker} name={item.name} size="sm" />
                                <div className="min-w-0">
                                  <div className="font-mono font-semibold text-slate-900 dark:text-white">
                                    {item.ticker}
                                  </div>
                                  <div className="max-w-[200px] truncate text-[11px] text-slate-500 dark:text-slate-400">
                                    {item.name}
                                  </div>
                                </div>
                              </div>
                            </td>
                            <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                              {item.closedTrades > 0 ? (
                                hideAmounts ? (
                                  <span className="text-slate-500 dark:text-slate-400">•W / •L</span>
                                ) : (
                                  <span>
                                    <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                                      {item.winCount}W
                                    </span>
                                    <span className="text-slate-400"> / </span>
                                    <span className="font-semibold text-rose-700 dark:text-rose-400">
                                      {item.lossCount}L
                                    </span>
                                    {item.breakevenCount > 0 && (
                                      <span className="text-slate-400"> · {item.breakevenCount}B</span>
                                    )}
                                  </span>
                                )
                              ) : (
                                <span className="text-slate-400">—</span>
                              )}
                            </td>
                            <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                              {item.closedTrades > 0 ? (
                                <div className="inline-flex items-center justify-end gap-2">
                                  {!hideAmounts && (
                                    <div className="hidden h-1.5 w-14 overflow-hidden rounded-full bg-rose-200/80 sm:block dark:bg-rose-950/80">
                                      <div
                                        className="h-full rounded-full bg-emerald-600 dark:bg-emerald-500"
                                        style={{ width: `${Math.min(100, Math.max(0, item.winRatePct))}%` }}
                                      />
                                    </div>
                                  )}
                                  <span
                                    className={`w-11 font-semibold ${
                                      hideAmounts
                                        ? 'text-slate-500 dark:text-slate-400'
                                        : item.winRatePct >= 50
                                          ? 'text-emerald-700 dark:text-emerald-400'
                                          : 'text-rose-700 dark:text-rose-400'
                                    }`}
                                  >
                                    {hideAmounts ? MASKED_PCT : `${item.winRatePct.toFixed(0)}%`}
                                  </span>
                                </div>
                              ) : (
                                <span className="text-slate-400">—</span>
                              )}
                            </td>
                            <td
                              className={`px-3 py-2.5 text-right font-mono tabular-nums ${
                                item.realizedPnl === 0
                                  ? 'text-slate-500 dark:text-slate-400'
                                  : pnlColorClass(item.realizedPnl)
                              }`}
                            >
                              {item.realizedPnl === 0 && !hideAmounts
                                ? 'Rp 0'
                                : displaySignedMoney(item.realizedPnl)}
                            </td>
                            <td
                              className={`px-3 py-2.5 text-right font-mono tabular-nums ${
                                item.unrealizedPnl === 0
                                  ? 'text-slate-500 dark:text-slate-400'
                                  : pnlColorClass(item.unrealizedPnl)
                              }`}
                            >
                              {item.unrealizedPnl === 0 && !hideAmounts
                                ? 'Rp 0'
                                : displaySignedMoney(item.unrealizedPnl)}
                            </td>
                            <td
                              className={`py-2.5 pl-3 pr-4 text-right font-mono font-semibold tabular-nums ${pnlColorClass(
                                item.totalPnl
                              )}`}
                            >
                              {displaySignedMoney(item.totalPnl)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                      <tfoot>
                        {(() => {
                          const sumRealized = activePerfList.reduce((acc, i) => acc + i.realizedPnl, 0);
                          const sumFloating = activePerfList.reduce((acc, i) => acc + i.unrealizedPnl, 0);
                          const sumTotal = sumRealized + sumFloating;
                          return (
                            <tr className="border-t border-slate-200 bg-slate-50/70 font-mono text-xs font-semibold tabular-nums dark:border-slate-800 dark:bg-slate-950/50">
                              <td className="py-2.5 pl-4 pr-3 font-sans text-slate-700 dark:text-slate-300">
                                {tr('Total Periode', 'Period Total')} ({activePerfList.length})
                              </td>
                              <td className="px-3 py-2.5 text-right">
                                {perfTotalClosed > 0 ? (
                                  hideAmounts ? (
                                    <span className="text-slate-500 dark:text-slate-400">•W / •L</span>
                                  ) : (
                                    <span>
                                      <span className="text-emerald-700 dark:text-emerald-400">
                                        {perfTotalWins}W
                                      </span>
                                      <span className="text-slate-400"> / </span>
                                      <span className="text-rose-700 dark:text-rose-400">
                                        {perfTotalLosses}L
                                      </span>
                                    </span>
                                  )
                                ) : (
                                  <span className="text-slate-400">—</span>
                                )}
                              </td>
                              <td className="px-3 py-2.5 text-right text-slate-900 dark:text-white">
                                {perfTotalClosed > 0
                                  ? hideAmounts
                                    ? MASKED_PCT
                                    : `${perfOverallWinRate.toFixed(1)}%`
                                  : '—'}
                              </td>
                              <td className={`px-3 py-2.5 text-right ${pnlColorClass(sumRealized)}`}>
                                {displaySignedMoney(sumRealized)}
                              </td>
                              <td className={`px-3 py-2.5 text-right ${pnlColorClass(sumFloating)}`}>
                                {displaySignedMoney(sumFloating)}
                              </td>
                              <td className={`py-2.5 pl-3 pr-4 text-right ${pnlColorClass(sumTotal)}`}>
                                {displaySignedMoney(sumTotal)}
                              </td>
                            </tr>
                          );
                        })()}
                      </tfoot>
                    </table>
                  </div>
                ) : hideAmounts ? (
                  <div className="flex h-[240px] flex-col items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50/70 text-center dark:border-slate-800 dark:bg-slate-950/40">
                    <div className="flex h-10 w-10 items-center justify-center rounded-full bg-slate-200/70 text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                      <EyeOff className="h-5 w-5" />
                    </div>
                    <p className="mt-3 text-sm font-medium text-slate-700 dark:text-slate-300">
                      {perfMode === 'pnl'
                        ? tr('Grafik Performa Total P&L disembunyikan', 'Total P&L Performance chart hidden')
                        : tr('Grafik Performa Win / Lose disembunyikan', 'Win / Lose Performance chart hidden')}
                    </p>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      {tr(
                        'Klik ikon mata di pojok kanan atas untuk menampilkan kembali.',
                        'Click the eye icon in the top-right header to show it again.'
                      )}
                    </p>
                  </div>
                ) : perfMode === 'pnl' ? (
                  <div className="h-[250px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={activePerfChartData}
                        margin={{ top: 8, right: 16, left: 4, bottom: 8 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" strokeOpacity={0.6} vertical={false} />
                        <ReferenceLine y={0} stroke="#94A3B8" strokeDasharray="3 3" strokeOpacity={0.7} />
                        <XAxis
                          dataKey="ticker"
                          interval={0}
                          height={34}
                          axisLine={false}
                          tickLine={false}
                          tick={(tickProps: { x?: number | string; y?: number | string; payload?: { value?: string } }) => {
                            const cx = Number(tickProps.x) || 0;
                            const cy = Number(tickProps.y) || 0;
                            const tk = String(tickProps.payload?.value ?? '');
                            return (
                              <g transform={`translate(${cx},${cy})`}>
                                <foreignObject x={-42} y={4} width={84} height={26}>
                                  <div className="flex h-full w-full items-center justify-center gap-1.5">
                                    <EmitenLogo
                                      ticker={tk}
                                      name={emitenNameByTicker.get(tk)}
                                      size="xs"
                                    />
                                    <span className="font-mono text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                                      {tk}
                                    </span>
                                  </div>
                                </foreignObject>
                              </g>
                            );
                          }}
                        />
                        <YAxis
                          tickFormatter={(val: number) => formatRupiah(val, true)}
                          tick={{ fontSize: 11, fill: '#64748B', fontFamily: 'IBM Plex Mono' }}
                          axisLine={false}
                          tickLine={false}
                          width={82}
                        />
                        <Tooltip
                          content={({ active, payload }) => {
                            if (!active || !payload || payload.length === 0) return null;
                            const item = payload[0]?.payload as {
                              ticker: string;
                              name: string;
                              realizedPnl: number;
                              unrealizedPnl: number;
                              totalPnl: number;
                              winCount: number;
                              lossCount: number;
                              closedTrades: number;
                              winRatePct: number;
                            };
                            if (!item) return null;
                            return (
                              <div className="rounded-lg border border-[#26262C] bg-[#0A0A0C] px-3 py-2.5 text-xs text-slate-100 shadow-lg">
                                <div className="flex items-center gap-2">
                                  <EmitenLogo ticker={item.ticker} name={item.name} size="xs" />
                                  <div>
                                    <div className="font-mono font-semibold text-white">{item.ticker}</div>
                                    <div className="max-w-[180px] truncate text-[10px] text-slate-400">
                                      {item.name}
                                    </div>
                                  </div>
                                </div>
                                <div className="mt-2 space-y-1 border-t border-slate-800 pt-1.5 font-mono text-[11px]">
                                  <div className="flex items-center justify-between gap-4">
                                    <span className="text-slate-400">Total P&L</span>
                                    <span
                                      className={`font-semibold ${
                                        item.totalPnl >= 0 ? 'text-emerald-400' : 'text-rose-400'
                                      }`}
                                    >
                                      {formatSignedRupiah(item.totalPnl)}
                                    </span>
                                  </div>
                                  <div className="flex items-center justify-between gap-4">
                                    <span className="text-slate-400">Realized</span>
                                    <span className="text-slate-200">{formatSignedRupiah(item.realizedPnl)}</span>
                                  </div>
                                  <div className="flex items-center justify-between gap-4">
                                    <span className="text-slate-400">Floating</span>
                                    <span className="text-slate-200">{formatSignedRupiah(item.unrealizedPnl)}</span>
                                  </div>
                                  {item.closedTrades > 0 && (
                                    <div className="flex items-center justify-between gap-4 border-t border-slate-800 pt-1">
                                      <span className="text-slate-400">Win / Lose</span>
                                      <span className="text-slate-200">
                                        {item.winCount}W / {item.lossCount}L ({item.winRatePct.toFixed(0)}%)
                                      </span>
                                    </div>
                                  )}
                                </div>
                              </div>
                            );
                          }}
                        />
                        <Bar dataKey="totalPnl" radius={[4, 4, 0, 0]} maxBarSize={44}>
                          {activePerfChartData.map((entry) => (
                            <Cell
                              key={entry.ticker}
                              fill={entry.totalPnl >= 0 ? '#15803D' : '#DC2626'}
                            />
                          ))}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                ) : (
                  <>
                    <div className="mb-2 flex items-center justify-end gap-4 text-[11px] text-slate-500 dark:text-slate-400">
                      <span className="inline-flex items-center gap-1.5">
                        <span className="h-2.5 w-2.5 rounded-xs bg-[#15803D]" />
                        <span>{tr('Win (Profit)', 'Win (Profit)')}</span>
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="h-2.5 w-2.5 rounded-xs bg-[#DC2626]" />
                        <span>{tr('Lose (Rugi)', 'Lose (Loss)')}</span>
                      </span>
                    </div>
                    <div className="h-[240px] w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart
                          data={activePerfChartData}
                          margin={{ top: 8, right: 16, left: 4, bottom: 8 }}
                          barGap={4}
                        >
                          <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" strokeOpacity={0.6} vertical={false} />
                          <XAxis
                            dataKey="ticker"
                            interval={0}
                            height={34}
                            axisLine={false}
                            tickLine={false}
                            tick={(tickProps: { x?: number | string; y?: number | string; payload?: { value?: string } }) => {
                              const cx = Number(tickProps.x) || 0;
                              const cy = Number(tickProps.y) || 0;
                              const tk = String(tickProps.payload?.value ?? '');
                              return (
                                <g transform={`translate(${cx},${cy})`}>
                                  <foreignObject x={-42} y={4} width={84} height={26}>
                                    <div className="flex h-full w-full items-center justify-center gap-1.5">
                                      <EmitenLogo
                                        ticker={tk}
                                        name={emitenNameByTicker.get(tk)}
                                        size="xs"
                                      />
                                      <span className="font-mono text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                                        {tk}
                                      </span>
                                    </div>
                                  </foreignObject>
                                </g>
                              );
                            }}
                          />
                          <YAxis
                            allowDecimals={false}
                            tick={{ fontSize: 11, fill: '#64748B', fontFamily: 'IBM Plex Mono' }}
                            axisLine={false}
                            tickLine={false}
                            width={40}
                          />
                          <Tooltip
                            content={({ active, payload }) => {
                              if (!active || !payload || payload.length === 0) return null;
                              const item = payload[0]?.payload as {
                                ticker: string;
                                name: string;
                                winCount: number;
                                lossCount: number;
                                breakevenCount: number;
                                closedTrades: number;
                                winRatePct: number;
                                realizedPnl: number;
                              };
                              if (!item) return null;
                              return (
                                <div className="rounded-lg border border-[#26262C] bg-[#0A0A0C] px-3 py-2.5 text-xs text-slate-100 shadow-lg">
                                  <div className="flex items-center gap-2">
                                    <EmitenLogo ticker={item.ticker} name={item.name} size="xs" />
                                    <div>
                                      <div className="font-mono font-semibold text-white">{item.ticker}</div>
                                      <div className="max-w-[180px] truncate text-[10px] text-slate-400">
                                        {item.name}
                                      </div>
                                    </div>
                                  </div>
                                  <div className="mt-2 space-y-1 border-t border-slate-800 pt-1.5 font-mono text-[11px]">
                                    <div className="flex items-center justify-between gap-4">
                                      <span className="text-slate-400">Win</span>
                                      <span className="font-semibold text-emerald-400">
                                        {item.winCount} {tr('trade', 'trades')}
                                      </span>
                                    </div>
                                    <div className="flex items-center justify-between gap-4">
                                      <span className="text-slate-400">Lose</span>
                                      <span className="font-semibold text-rose-400">
                                        {item.lossCount} {tr('trade', 'trades')}
                                      </span>
                                    </div>
                                    {item.breakevenCount > 0 && (
                                      <div className="flex items-center justify-between gap-4">
                                        <span className="text-slate-400">{tr('Impas', 'Breakeven')}</span>
                                        <span className="text-slate-300">{item.breakevenCount}</span>
                                      </div>
                                    )}
                                    <div className="flex items-center justify-between gap-4 border-t border-slate-800 pt-1">
                                      <span className="text-slate-400">Win Rate</span>
                                      <span className="font-semibold text-sky-400">
                                        {item.winRatePct.toFixed(1)}%
                                      </span>
                                    </div>
                                    <div className="flex items-center justify-between gap-4">
                                      <span className="text-slate-400">Realized P&L</span>
                                      <span
                                        className={
                                          item.realizedPnl >= 0 ? 'text-emerald-400' : 'text-rose-400'
                                        }
                                      >
                                        {formatSignedRupiah(item.realizedPnl)}
                                      </span>
                                    </div>
                                  </div>
                                </div>
                              );
                            }}
                          />
                          <Bar
                            dataKey="winCount"
                            name="Win"
                            fill="#15803D"
                            radius={[4, 4, 0, 0]}
                            maxBarSize={28}
                          />
                          <Bar
                            dataKey="lossCount"
                            name="Lose"
                            fill="#DC2626"
                            radius={[4, 4, 0, 0]}
                            maxBarSize={28}
                          />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </>
                )}
              </div>
            )}
          </section>
        )}
      </div>
    </div>
  );
};
