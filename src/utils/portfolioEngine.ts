import type {
  AllocationBucket,
  AutoStampDutyConfig,
  AutoStampDutyItem,
  ComputedTrade,
  Emiten,
  EquityAdjustment,
  EquityPoint,
  PortfolioHolding,
  TradeRecord,
} from '../types';

export const SHARES_PER_LOT = 100;

/**
 * IDX Tick Size (Fraksi Harga BEI)
 * < 200 -> 1
 * 200 - < 500 -> 2
 * 500 - < 2000 -> 5
 * 2000 - < 5000 -> 10
 * >= 5000 -> 25
 */
export function getIdxTickSize(price: number): number {
  if (price < 200) return 1;
  if (price < 500) return 2;
  if (price < 2000) return 5;
  if (price < 5000) return 10;
  return 25;
}

export function roundToIdxTick(price: number): number {
  if (!Number.isFinite(price) || price <= 0) return 0;
  const tick = getIdxTickSize(price);
  return Math.max(1, Math.round(price / tick) * tick);
}

/**
 * Smallest tradeable IDX price >= rawPrice (respects all 5 BEI tick tiers)
 */
export function ceilToIdxTick(price: number): number {
  if (!Number.isFinite(price) || price <= 1) return 1;
  if (price < 200) return Math.ceil(price);
  if (price < 500) return Math.ceil(price / 2) * 2;
  if (price < 2000) return Math.ceil(price / 5) * 5;
  if (price < 5000) return Math.ceil(price / 10) * 10;
  return Math.ceil(price / 25) * 25;
}

/**
 * Largest tradeable IDX price <= rawPrice (respects all 5 BEI tick tiers)
 */
export function floorToIdxTick(price: number): number {
  if (!Number.isFinite(price) || price <= 1) return 1;
  if (price < 200) return Math.floor(price);
  if (price < 500) return Math.floor(price / 2) * 2;
  if (price < 2000) return Math.floor(price / 5) * 5;
  if (price < 5000) return Math.floor(price / 10) * 10;
  return Math.floor(price / 25) * 25;
}

export function nextIdxTick(validPrice: number): number {
  const base = Math.max(1, Math.round(validPrice));
  return base + getIdxTickSize(base);
}

/**
 * Steps a stock price up (+1) or down (-1) by one official JCI'S tick size (Fraksi Harga),
 * respecting bracket boundaries (e.g. 200 down->199 / up->202, 500 down->498 / up->505,
 * 2000 down->1995 / up->2010, 5000 down->4990 / up->5025).
 */
export function stepIdxPrice(currentPrice: number, direction: 1 | -1): number {
  if (!Number.isFinite(currentPrice) || currentPrice <= 0) {
    return 1;
  }

  if (direction === 1) {
    if (currentPrice < 200) return Math.floor(currentPrice) + 1;
    if (currentPrice < 500) return Math.floor(currentPrice / 2) * 2 + 2;
    if (currentPrice < 2000) return Math.floor(currentPrice / 5) * 5 + 5;
    if (currentPrice < 5000) return Math.floor(currentPrice / 10) * 10 + 10;
    return Math.floor(currentPrice / 25) * 25 + 25;
  }

  if (currentPrice <= 1) return 1;
  if (currentPrice <= 200) return Math.max(1, Math.ceil(currentPrice) - 1);
  if (currentPrice <= 500) return (Math.ceil(currentPrice / 2) - 1) * 2;
  if (currentPrice <= 2000) return (Math.ceil(currentPrice / 5) - 1) * 5;
  if (currentPrice <= 5000) return (Math.ceil(currentPrice / 10) - 1) * 10;
  return (Math.ceil(currentPrice / 25) - 1) * 25;
}

/**
 * Continuous tick index across all 5 BEI fraksi harga tiers for exact tick counting
 */
export function idxPriceToTickIndex(price: number): number {
  const p = Math.max(1, price);
  if (p <= 200) return p - 1;
  if (p <= 500) return 199 + (p - 200) / 2;
  if (p <= 2000) return 349 + (p - 500) / 5;
  if (p <= 5000) return 649 + (p - 2000) / 10;
  return 949 + (p - 5000) / 25;
}

/**
 * Signed IDX tick count from a reference price (e.g. weighted average) to a target tradeable price
 */
export function countIdxTicks(fromPrice: number, toPrice: number): number {
  if (!Number.isFinite(fromPrice) || !Number.isFinite(toPrice) || fromPrice <= 0 || toPrice <= 0) {
    return 0;
  }
  const diff = idxPriceToTickIndex(toPrice) - idxPriceToTickIndex(fromPrice);
  return diff >= 0 ? Math.ceil(diff - 1e-9) : Math.floor(diff + 1e-9);
}

/**
 * Finds the lowest tradeable IDX sell price achieving at least targetNetReturnPct (e.g. 0 for BEP, 1 for +1% net)
 * after accounting for both buy fee (already in totalBuyCostNet) and sell fee.
 */
export function findTradeableSellPriceForNetReturn(
  totalBuyCostNet: number,
  totalShares: number,
  sellFeePct: number,
  targetNetReturnPct: number
): number {
  if (totalBuyCostNet <= 0 || totalShares <= 0) return 0;
  const sellFeeRate = Math.max(0, sellFeePct) / 100;
  const requiredNetProceeds = totalBuyCostNet * (1 + targetNetReturnPct / 100);
  const rawPrice = requiredNetProceeds / (totalShares * (1 - sellFeeRate));
  let candidate = ceilToIdxTick(rawPrice);

  // Verify after integer fee rounding that net proceeds meet or exceed target
  let safety = 0;
  while (safety < 10) {
    const gross = candidate * totalShares;
    const sellFee = Math.round(gross * sellFeeRate);
    const netProceeds = gross - sellFee;
    if (netProceeds + 1e-6 >= requiredNetProceeds) {
      break;
    }
    candidate = nextIdxTick(candidate);
    safety += 1;
  }
  return candidate;
}

export function formatRupiah(value: number, compact = false): string {
  const abs = Math.abs(value);
  const sign = value < 0 ? '-' : '';
  if (compact) {
    if (abs >= 1_000_000_000) {
      return `${sign}Rp ${(abs / 1_000_000_000).toFixed(2).replace('.', ',')} M`;
    }
    if (abs >= 1_000_000) {
      return `${sign}Rp ${(abs / 1_000_000).toFixed(2).replace('.', ',')} Jt`;
    }
    if (abs >= 1_000) {
      return `${sign}Rp ${(abs / 1_000).toFixed(0)} Rb`;
    }
  }
  return `${sign}Rp ${Math.round(abs).toLocaleString('id-ID')}`;
}

export function formatSignedRupiah(value: number, compact = false): string {
  if (value > 0) return `+${formatRupiah(value, compact)}`;
  return formatRupiah(value, compact);
}

export function formatPct(value: number): string {
  const sign = value > 0 ? '+' : '';
  return `${sign}${value.toFixed(2).replace('.', ',')}%`;
}

export function getWibTodayDateString(): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '00';
  return `${get('year')}-${get('month')}-${get('day')}`;
}

export function getWibCurrentTimeString(): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Jakarta',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(new Date());
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '00';
  return `${get('hour')}:${get('minute')}`;
}

export interface PortfolioSummary {
  computedTrades: ComputedTrade[];
  holdings: PortfolioHolding[];
  sectorAllocations: AllocationBucket[];
  groupAllocations: AllocationBucket[];
  equityCurve: EquityPoint[];
  initialCapital: number;
  totalDeposit: number;
  totalWithdraw: number;
  netCapital: number;
  manualExpenses: number;
  autoStampDutyTotal: number;
  autoStampDutyItems: AutoStampDutyItem[];
  totalExpenses: number;
  cashBalance: number;
  totalEquity: number;
  totalEquityPnl: number;
  totalEquityPnlPct: number;
  totalMarketValue: number;
  totalCostBasis: number;
  totalUnrealizedPnl: number;
  totalUnrealizedPnlPct: number;
  totalRealizedPnl: number;
  totalFeesPaid: number;
  totalBuyVolume: number;
  totalSellVolume: number;
  closedSellCount: number;
  winCount: number;
  lossCount: number;
  winRatePct: number;
  profitFactor: number;
  bestTicker: { ticker: string; totalPnl: number } | null;
  worstTicker: { ticker: string; totalPnl: number } | null;
  tickerPerformance: Array<{
    ticker: string;
    name: string;
    sector: string;
    group: string;
    realizedPnl: number;
    unrealizedPnl: number;
    totalPnl: number;
  }>;
}

export function computePortfolio(
  trades: TradeRecord[],
  emitens: Emiten[],
  initialCapital = 0,
  adjustments: EquityAdjustment[] = [],
  autoStampDuty?: AutoStampDutyConfig
): PortfolioSummary {
  const emitenMap = new Map<string, Emiten>();
  for (const e of emitens) {
    emitenMap.set(e.ticker.toUpperCase(), e);
  }

  // Sort chronologically for accurate average cost & realized P&L accounting
  const sorted = [...trades].sort((a, b) => {
    const dtA = `${a.date}T${a.time || '09:00'}`;
    const dtB = `${b.date}T${b.time || '09:00'}`;
    return dtA.localeCompare(dtB);
  });

  const positions = new Map<
    string,
    { lots: number; shares: number; totalCost: number; avgCost: number; realizedPnl: number }
  >();

  const computedTrades: ComputedTrade[] = [];
  let totalRealizedPnl = 0;
  let totalFeesPaid = 0;
  let totalBuyVolume = 0;
  let totalSellVolume = 0;
  let winCount = 0;
  let lossCount = 0;
  let grossWinSum = 0;
  let grossLossSum = 0;

  // Track daily equity curve snapshots and last known trade prices for historical floating P&L
  const lastKnownPrices = new Map<string, number>();
  const dailyMap = new Map<
    string,
    { cumulativeRealizedPnl: number; investedCapital: number; floatingPnl: number; tradeCount: number }
  >();

  for (const trade of sorted) {
    const ticker = trade.ticker.toUpperCase();
    const emiten = emitenMap.get(ticker);
    const validOrders =
      Array.isArray(trade.orders) && trade.orders.length > 0
        ? trade.orders.filter((o) => o.lots > 0 && o.price > 0)
        : [];
    const effectiveLots =
      validOrders.length > 0
        ? validOrders.reduce((sum, o) => sum + o.lots, 0)
        : trade.lots;
    const shares = effectiveLots * SHARES_PER_LOT;
    const grossValue =
      validOrders.length > 0
        ? Math.round(validOrders.reduce((sum, o) => sum + o.lots * SHARES_PER_LOT * o.price, 0))
        : Math.round(shares * trade.price);
    const effectivePrice =
      validOrders.length > 0 && shares > 0
        ? Number((grossValue / shares).toFixed(2))
        : trade.price;
    const feeAmount = Math.round(grossValue * (trade.feePct / 100));
    const netValue = trade.action === 'BELI' ? grossValue + feeAmount : grossValue - feeAmount;

    totalFeesPaid += feeAmount;

    const current = positions.get(ticker) ?? {
      lots: 0,
      shares: 0,
      totalCost: 0,
      avgCost: 0,
      realizedPnl: 0,
    };

    const avgCostBefore = current.avgCost;
    let realizedPnl: number | null = null;
    let realizedPnlPct: number | null = null;

    if (trade.action === 'BELI') {
      totalBuyVolume += netValue;
      const newShares = current.shares + shares;
      const newTotalCost = current.totalCost + netValue;
      current.lots = current.lots + effectiveLots;
      current.shares = newShares;
      current.totalCost = newTotalCost;
      current.avgCost = newShares > 0 ? newTotalCost / newShares : 0;
    } else {
      totalSellVolume += netValue;
      const soldShares = Math.min(shares, current.shares > 0 ? current.shares : shares);
      const costOfSold = current.shares > 0 ? current.avgCost * soldShares : grossValue;
      realizedPnl = Math.round(netValue - costOfSold);
      realizedPnlPct = costOfSold > 0 ? Number(((realizedPnl / costOfSold) * 100).toFixed(2)) : 0;

      totalRealizedPnl += realizedPnl;
      current.realizedPnl += realizedPnl;

      if (realizedPnl > 0) {
        winCount += 1;
        grossWinSum += realizedPnl;
      } else if (realizedPnl < 0) {
        lossCount += 1;
        grossLossSum += Math.abs(realizedPnl);
      }

      const remainingShares = Math.max(0, current.shares - shares);
      current.shares = remainingShares;
      current.lots = Math.round(remainingShares / SHARES_PER_LOT);
      current.totalCost = remainingShares > 0 ? remainingShares * current.avgCost : 0;
      if (remainingShares === 0) {
        current.avgCost = 0;
      }
    }

    positions.set(ticker, current);

    computedTrades.push({
      ...trade,
      ticker,
      lots: effectiveLots,
      price: effectivePrice,
      shares,
      grossValue,
      feeAmount,
      netValue,
      avgCostBefore,
      avgCostAfter: current.avgCost,
      positionLotsAfter: current.lots,
      realizedPnl,
      realizedPnlPct,
      emitenName: emiten?.name ?? `${ticker} Tbk`,
      sector: emiten?.sector ?? 'Keuangan',
      group: emiten?.group ?? 'Independen / Swasta',
    });

    lastKnownPrices.set(ticker, effectivePrice);

    // Calculate total currently invested cost basis & mark-to-trade floating P&L at this date
    let investedNow = 0;
    let floatingPnlNow = 0;
    for (const [tk, pos] of positions.entries()) {
      if (pos.shares <= 0) continue;
      investedNow += pos.totalCost;
      const refPrice = lastKnownPrices.get(tk) ?? pos.avgCost;
      floatingPnlNow += pos.shares * refPrice - pos.totalCost;
    }

    const existingDay = dailyMap.get(trade.date);
    dailyMap.set(trade.date, {
      cumulativeRealizedPnl: Math.round(totalRealizedPnl),
      investedCapital: Math.round(investedNow),
      floatingPnl: Math.round(floatingPnlNow),
      tradeCount: (existingDay?.tradeCount ?? 0) + 1,
    });
  }

  // Build active holdings
  const holdingsRaw: Omit<PortfolioHolding, 'weightPct'>[] = [];
  let totalMarketValue = 0;
  let totalCostBasis = 0;

  for (const [ticker, pos] of positions.entries()) {
    if (pos.lots <= 0) continue;
    const emiten = emitenMap.get(ticker);
    const currentPrice = emiten?.lastPrice ?? Math.round(pos.avgCost);
    const prevClose = emiten?.prevClose && emiten.prevClose > 0 ? emiten.prevClose : currentPrice;
    const dailyChangePct =
      prevClose > 0 && currentPrice !== prevClose
        ? Number((((currentPrice - prevClose) / prevClose) * 100).toFixed(2))
        : (emiten?.changePct ?? 0);
    const marketValue = pos.shares * currentPrice;
    const costBasis = Math.round(pos.totalCost);
    const unrealizedPnl = Math.round(marketValue - costBasis);
    const unrealizedPnlPct = costBasis > 0 ? Number(((unrealizedPnl / costBasis) * 100).toFixed(2)) : 0;

    totalMarketValue += marketValue;
    totalCostBasis += costBasis;

    holdingsRaw.push({
      ticker,
      name: emiten?.name ?? `${ticker} Tbk`,
      sector: emiten?.sector ?? 'Keuangan',
      group: emiten?.group ?? 'Independen / Swasta',
      lots: pos.lots,
      shares: pos.shares,
      avgPrice: Math.round(pos.avgCost),
      costBasis,
      currentPrice,
      prevClose,
      dailyChangePct,
      marketValue,
      unrealizedPnl,
      unrealizedPnlPct,
      realizedPnlTotal: Math.round(pos.realizedPnl),
      priceUpdatedAt: emiten?.priceUpdatedAt,
      priceSource: emiten?.priceSource,
    });
  }

  const holdings: PortfolioHolding[] = holdingsRaw
    .map((h) => ({
      ...h,
      weightPct: totalMarketValue > 0 ? Number(((h.marketValue / totalMarketValue) * 100).toFixed(2)) : 0,
    }))
    .sort((a, b) => b.marketValue - a.marketValue);

  // Sector & Group Allocations
  const buildAllocations = (keyFn: (h: PortfolioHolding) => string): AllocationBucket[] => {
    const map = new Map<string, AllocationBucket>();
    for (const h of holdings) {
      const key = keyFn(h);
      const existing = map.get(key) ?? {
        label: key,
        marketValue: 0,
        costBasis: 0,
        unrealizedPnl: 0,
        weightPct: 0,
        tickers: [],
      };
      existing.marketValue += h.marketValue;
      existing.costBasis += h.costBasis;
      existing.unrealizedPnl += h.unrealizedPnl;
      existing.tickers.push(h.ticker);
      map.set(key, existing);
    }
    return Array.from(map.values())
      .map((b) => ({
        ...b,
        weightPct: totalMarketValue > 0 ? Number(((b.marketValue / totalMarketValue) * 100).toFixed(2)) : 0,
      }))
      .sort((a, b) => b.marketValue - a.marketValue);
  };

  const sectorAllocations = buildAllocations((h) => h.sector);
  const groupAllocations = buildAllocations((h) => h.group);

  // Compute automatic stamp duty (Bea Materai Otomatis) when enabled
  const autoStampDutyItems: AutoStampDutyItem[] = [];
  if (
    autoStampDuty?.enabled &&
    autoStampDuty.feeAmount > 0 &&
    autoStampDuty.thresholdAmount >= 0
  ) {
    if (autoStampDuty.mode === 'DAILY_TOTAL') {
      const dailyGrossMap = new Map<
        string,
        { grossTotal: number; count: number; lastTime: string; tickers: Set<string> }
      >();
      for (const ct of computedTrades) {
        const prev = dailyGrossMap.get(ct.date) ?? {
          grossTotal: 0,
          count: 0,
          lastTime: ct.time || '16:00',
          tickers: new Set<string>(),
        };
        prev.grossTotal += ct.grossValue;
        prev.count += 1;
        prev.lastTime = ct.time || prev.lastTime;
        prev.tickers.add(ct.ticker);
        dailyGrossMap.set(ct.date, prev);
      }
      for (const [date, info] of dailyGrossMap.entries()) {
        if (info.grossTotal > autoStampDuty.thresholdAmount) {
          const tickerList = Array.from(info.tickers).slice(0, 3).join(', ');
          const extra = info.tickers.size > 3 ? ` +${info.tickers.size - 3}` : '';
          autoStampDutyItems.push({
            id: `auto-stamp-day-${date}`,
            date,
            time: info.lastTime,
            amount: Math.round(autoStampDuty.feeAmount),
            tradeValue: Math.round(info.grossTotal),
            mode: 'DAILY_TOTAL',
            description: `Bea Materai otomatis (${info.count} transaksi harian: ${tickerList}${extra}, total ${formatRupiah(info.grossTotal)})`,
          });
        }
      }
    } else {
      for (const ct of computedTrades) {
        if (ct.grossValue > autoStampDuty.thresholdAmount) {
          autoStampDutyItems.push({
            id: `auto-stamp-${ct.id}`,
            date: ct.date,
            time: ct.time || '09:30',
            amount: Math.round(autoStampDuty.feeAmount),
            tradeValue: Math.round(ct.grossValue),
            ticker: ct.ticker,
            mode: 'PER_TRADE',
            description: `Bea Materai otomatis (${ct.action} ${ct.ticker} · ${formatRupiah(ct.grossValue)})`,
          });
        }
      }
    }
  }

  // Sum manual deposits, withdrawals, manual expenses, and auto stamp duty
  let totalDeposit = 0;
  let totalWithdraw = 0;
  let manualExpenses = 0;
  const cashFlowByDate = new Map<string, number>();

  for (const adj of adjustments) {
    const amt = Math.max(0, Math.round(adj.amount || 0));
    if (amt <= 0) continue;
    if (adj.type === 'DEPOSIT') {
      totalDeposit += amt;
      cashFlowByDate.set(adj.date, (cashFlowByDate.get(adj.date) ?? 0) + amt);
    } else if (adj.type === 'WITHDRAW') {
      totalWithdraw += amt;
      cashFlowByDate.set(adj.date, (cashFlowByDate.get(adj.date) ?? 0) - amt);
    } else if (adj.type === 'EXPENSE') {
      manualExpenses += amt;
      cashFlowByDate.set(adj.date, (cashFlowByDate.get(adj.date) ?? 0) - amt);
    }
  }

  let autoStampDutyTotal = 0;
  for (const item of autoStampDutyItems) {
    autoStampDutyTotal += item.amount;
    cashFlowByDate.set(item.date, (cashFlowByDate.get(item.date) ?? 0) - item.amount);
  }

  const totalExpenses = manualExpenses + autoStampDutyTotal;
  const netCapital = Math.round(initialCapital + totalDeposit - totalWithdraw);

  // Equity curve sorted chronologically, incorporating both trades & cash/expense adjustments
  const allCurveDates = Array.from(
    new Set<string>([...dailyMap.keys(), ...cashFlowByDate.keys()])
  ).sort((a, b) => a.localeCompare(b));

  let runningCumulativeRealized = 0;
  let runningInvestedCapital = 0;
  let runningFloatingPnl = 0;
  let runningAdjustmentNet = 0;
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

  const equityCurve: EquityPoint[] = allCurveDates.map((date) => {
    const tradeStats = dailyMap.get(date);
    if (tradeStats) {
      runningCumulativeRealized = tradeStats.cumulativeRealizedPnl;
      runningInvestedCapital = tradeStats.investedCapital;
      runningFloatingPnl = tradeStats.floatingPnl;
    }
    runningAdjustmentNet += cashFlowByDate.get(date) ?? 0;

    const [, m, d] = date.split('-');
    const label = `${Number(d)} ${months[Number(m) - 1] ?? m}`;
    return {
      date,
      label,
      cumulativeRealizedPnl: runningCumulativeRealized,
      investedCapital: runningInvestedCapital,
      floatingPnl: runningFloatingPnl,
      tradeCount: tradeStats?.tradeCount ?? 0,
      totalEquity: Math.round(initialCapital + runningAdjustmentNet + runningCumulativeRealized),
    };
  });

  // Per-ticker combined performance
  const tickerPerfMap = new Map<
    string,
    { ticker: string; name: string; sector: string; group: string; realizedPnl: number; unrealizedPnl: number }
  >();

  for (const [ticker, pos] of positions.entries()) {
    const emiten = emitenMap.get(ticker);
    const holding = holdings.find((h) => h.ticker === ticker);
    tickerPerfMap.set(ticker, {
      ticker,
      name: emiten?.name ?? `${ticker} Tbk`,
      sector: emiten?.sector ?? 'Keuangan',
      group: emiten?.group ?? 'Independen / Swasta',
      realizedPnl: Math.round(pos.realizedPnl),
      unrealizedPnl: holding?.unrealizedPnl ?? 0,
    });
  }

  const tickerPerformance = Array.from(tickerPerfMap.values())
    .map((item) => ({
      ...item,
      totalPnl: item.realizedPnl + item.unrealizedPnl,
    }))
    .sort((a, b) => b.totalPnl - a.totalPnl);

  const totalUnrealizedPnl = Math.round(totalMarketValue - totalCostBasis);
  const totalUnrealizedPnlPct =
    totalCostBasis > 0 ? Number(((totalUnrealizedPnl / totalCostBasis) * 100).toFixed(2)) : 0;

  const roundedRealizedPnl = Math.round(totalRealizedPnl);
  const cashBalance = Math.round(
    initialCapital + totalDeposit - totalWithdraw + roundedRealizedPnl - totalExpenses - totalCostBasis
  );
  const totalEquity = Math.round(cashBalance + totalMarketValue);
  const totalEquityPnl = Math.round(roundedRealizedPnl + totalUnrealizedPnl - totalExpenses);
  const capitalDenominator = netCapital > 0 ? netCapital : initialCapital;
  const totalEquityPnlPct =
    capitalDenominator > 0 ? Number(((totalEquityPnl / capitalDenominator) * 100).toFixed(2)) : 0;

  const closedSellCount = winCount + lossCount;
  const winRatePct = closedSellCount > 0 ? Number(((winCount / closedSellCount) * 100).toFixed(1)) : 0;
  const profitFactor =
    grossLossSum > 0
      ? Number((grossWinSum / grossLossSum).toFixed(2))
      : grossWinSum > 0
        ? 99.9
        : 0;

  const bestTicker =
    tickerPerformance.length > 0
      ? { ticker: tickerPerformance[0].ticker, totalPnl: tickerPerformance[0].totalPnl }
      : null;
  const worstTicker =
    tickerPerformance.length > 0
      ? {
          ticker: tickerPerformance[tickerPerformance.length - 1].ticker,
          totalPnl: tickerPerformance[tickerPerformance.length - 1].totalPnl,
        }
      : null;

  return {
    computedTrades,
    holdings,
    sectorAllocations,
    groupAllocations,
    equityCurve,
    initialCapital: Math.round(initialCapital),
    totalDeposit: Math.round(totalDeposit),
    totalWithdraw: Math.round(totalWithdraw),
    netCapital,
    manualExpenses: Math.round(manualExpenses),
    autoStampDutyTotal: Math.round(autoStampDutyTotal),
    autoStampDutyItems,
    totalExpenses: Math.round(totalExpenses),
    cashBalance,
    totalEquity,
    totalEquityPnl,
    totalEquityPnlPct,
    totalMarketValue,
    totalCostBasis,
    totalUnrealizedPnl,
    totalUnrealizedPnlPct,
    totalRealizedPnl: roundedRealizedPnl,
    totalFeesPaid: Math.round(totalFeesPaid),
    totalBuyVolume: Math.round(totalBuyVolume),
    totalSellVolume: Math.round(totalSellVolume),
    closedSellCount,
    winCount,
    lossCount,
    winRatePct,
    profitFactor,
    bestTicker,
    worstTicker,
    tickerPerformance,
  };
}
