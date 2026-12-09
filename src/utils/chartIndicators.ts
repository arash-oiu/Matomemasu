export interface ChartCandle {
  time: string | number;
  wibDate: string; // YYYY-MM-DD in Asia/Jakarta
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface LinePoint {
  time: string | number;
  value: number;
}

export type SmaPeriod = 3 | 5 | 10 | 20 | 60 | 100 | 200;

export const SMA_PERIODS: SmaPeriod[] = [3, 5, 10, 20, 60, 100, 200];

export interface ChartIndicatorConfig {
  sma: Record<SmaPeriod, boolean>;
  quarterlyVwap: boolean;
  quarterlyVwapSd1: boolean;
  quarterlyVwapSd2: boolean;
  yearlyVwap: boolean;
  yearlyVwapSd1: boolean;
  yearlyVwapSd2: boolean;
  showRsi: boolean;
  rsiPeriod: number;
  showRsiDivergence: boolean;
  showVolume: boolean;
  showVolumeMa: boolean;
  volumeMaPeriod: number;
  showAvgPriceLine: boolean;
  showTradeMarkers: boolean;
}

export const DEFAULT_CHART_INDICATORS: ChartIndicatorConfig = {
  sma: {
    3: false,
    5: true,
    10: false,
    20: true,
    60: true,
    100: false,
    200: true,
  },
  quarterlyVwap: true,
  quarterlyVwapSd1: true,
  quarterlyVwapSd2: true,
  yearlyVwap: true,
  yearlyVwapSd1: true,
  yearlyVwapSd2: true,
  showRsi: true,
  rsiPeriod: 14,
  showRsiDivergence: true,
  showVolume: true,
  showVolumeMa: true,
  volumeMaPeriod: 20,
  showAvgPriceLine: true,
  showTradeMarkers: true,
};

export const SMA_STYLE_META: Record<
  SmaPeriod,
  { label: string; color: string; lineWidth: 1 | 2 }
> = {
  3: { label: 'SMA 3', color: '#F472B6', lineWidth: 1 }, // Pink
  5: { label: 'SMA 5', color: '#F97316', lineWidth: 1 }, // Orange
  10: { label: 'SMA 10', color: '#4ADE80', lineWidth: 1 }, // Hijau Muda
  20: { label: 'SMA 20', color: '#22D3EE', lineWidth: 2 }, // Cyan
  60: { label: 'SMA 60', color: '#FDE047', lineWidth: 2 }, // Kuning Terang
  100: { label: 'SMA 100', color: '#1D4ED8', lineWidth: 2 }, // Biru Tua
  200: { label: 'SMA 200', color: '#EF4444', lineWidth: 2 }, // Merah
};

export const VWAP_STYLE_META = {
  quarterly: {
    label: 'Quarterly VWAP',
    shortLabel: 'Q-VWAP',
    color: '#FFFFFF',
    sd1Color: 'rgba(255, 255, 255, 0.92)',
    sd2Color: 'rgba(255, 255, 255, 0.78)',
    sd1Fill: 'rgba(255, 255, 255, 0.12)',
    sd2Fill: 'rgba(255, 255, 255, 0.06)',
    lineWidth: 2 as const,
  },
  yearly: {
    label: 'Yearly VWAP',
    shortLabel: 'Y-VWAP',
    color: '#A855F7',
    sd1Color: 'rgba(192, 132, 252, 0.94)',
    sd2Color: 'rgba(168, 85, 247, 0.80)',
    sd1Fill: 'rgba(168, 85, 247, 0.17)',
    sd2Fill: 'rgba(168, 85, 247, 0.09)',
    lineWidth: 2 as const,
  },
};

export const RSI_STYLE_META = {
  label: 'RSI',
  color: '#A78BFA',
  overboughtColor: 'rgba(244, 63, 94, 0.55)',
  midlineColor: 'rgba(161, 161, 170, 0.28)',
  oversoldColor: 'rgba(16, 185, 129, 0.55)',
  lineWidth: 2 as const,
};

export const VOLUME_MA_STYLE_META = {
  label: 'Vol MA',
  color: '#F59E0B',
  lineWidth: 2 as const,
};

export interface VwapBandsResult {
  anchorKeys: string[];
  vwap: LinePoint[];
  upper1: LinePoint[];
  lower1: LinePoint[];
  upper2: LinePoint[];
  lower2: LinePoint[];
}

export interface VwapBandSnapshot {
  vwap: number;
  upper1: number;
  lower1: number;
  upper2: number;
  lower2: number;
}

export interface VwapSummaryMetrics {
  latestYear: number;
  currentQuarter: { label: string; value: number } | null;
  prevQuarter: { label: string; value: number } | null;
  currentYear: { year: number; value: number } | null;
  prevYear: { year: number; value: number } | null;
  currentYearQuarters: Array<{ quarter: 1 | 2 | 3 | 4; label: string; value: number | null }>;
  years2019To2025: Array<{ year: number; value: number | null }>;
  historicalYearsRecent: Array<{ year: number; value: number }>; // > 2020 and < latestYear
  historicalYears2020AndBelow: Array<{ year: number; value: number }>; // <= 2020
}

/**
 * Compute Simple Moving Average (SMA) over closing prices.
 */
export function computeSmaSeries(candles: ChartCandle[], period: number): LinePoint[] {
  if (period <= 0 || candles.length < period) return [];
  const result: LinePoint[] = [];
  let rollingSum = 0;

  for (let i = 0; i < candles.length; i += 1) {
    rollingSum += candles[i].close;
    if (i >= period) {
      rollingSum -= candles[i - period].close;
    }
    if (i >= period - 1) {
      result.push({
        time: candles[i].time,
        value: Number((rollingSum / period).toFixed(2)),
      });
    }
  }

  return result;
}

/**
 * Compute Simple Moving Average (SMA) over candle volume (default length 20).
 */
export function computeVolumeMaSeries(candles: ChartCandle[], period = 20): LinePoint[] {
  const safePeriod = Math.max(2, Math.min(200, Math.round(period || 20)));
  if (candles.length < safePeriod) return [];
  const result: LinePoint[] = [];
  let rollingSum = 0;

  for (let i = 0; i < candles.length; i += 1) {
    rollingSum += Math.max(0, candles[i].volume);
    if (i >= safePeriod) {
      rollingSum -= Math.max(0, candles[i - safePeriod].volume);
    }
    if (i >= safePeriod - 1) {
      result.push({
        time: candles[i].time,
        value: Math.round(rollingSum / safePeriod),
      });
    }
  }

  return result;
}

/**
 * Compute Wilder's Smoothed Relative Strength Index (RSI) over closing prices (0..100).
 */
export function computeRsiSeries(candles: ChartCandle[], period = 14): LinePoint[] {
  const safePeriod = Math.max(2, Math.min(50, Math.round(period || 14)));
  if (candles.length <= safePeriod) return [];

  const result: LinePoint[] = [];
  let gainSum = 0;
  let lossSum = 0;

  for (let i = 1; i <= safePeriod; i += 1) {
    const diff = candles[i].close - candles[i - 1].close;
    if (diff >= 0) gainSum += diff;
    else lossSum += -diff;
  }

  let avgGain = gainSum / safePeriod;
  let avgLoss = lossSum / safePeriod;

  const toRsi = (g: number, l: number) => {
    if (l === 0) return g === 0 ? 50 : 100;
    const rs = g / l;
    return Number((100 - 100 / (1 + rs)).toFixed(2));
  };

  result.push({
    time: candles[safePeriod].time,
    value: toRsi(avgGain, avgLoss),
  });

  for (let i = safePeriod + 1; i < candles.length; i += 1) {
    const diff = candles[i].close - candles[i - 1].close;
    const gain = diff > 0 ? diff : 0;
    const loss = diff < 0 ? -diff : 0;
    avgGain = (avgGain * (safePeriod - 1) + gain) / safePeriod;
    avgLoss = (avgLoss * (safePeriod - 1) + loss) / safePeriod;
    result.push({
      time: candles[i].time,
      value: toRsi(avgGain, avgLoss),
    });
  }

  return result;
}

export interface RsiDivergenceSignal {
  type: 'bullish' | 'bearish';
  startIndex: number;
  endIndex: number;
  startTime: string | number;
  endTime: string | number;
  startDate: string;
  endDate: string;
  startPrice: number;
  endPrice: number;
  startRsi: number;
  endRsi: number;
  barsAgo: number;
  confirmedBarsAgo: number;
}

/**
 * Detect TradingView-standard Regular Bullish & Regular Bearish RSI Divergences:
 * - Pivot Lookback Left = 5, Pivot Lookback Right = 5
 * - Pivot separation between 5 and 60 bars
 * - Regular Bullish: Price Lower Low (low2 < low1) & RSI Higher Low (rsi2 > rsi1)
 * - Regular Bearish: Price Higher High (high2 > high1) & RSI Lower High (rsi2 < rsi1)
 */
export function detectRsiDivergences(
  candles: ChartCandle[],
  rsiPeriod = 14,
  options?: {
    pivotLeft?: number;
    pivotRight?: number;
    rangeLower?: number;
    rangeUpper?: number;
  }
): RsiDivergenceSignal[] {
  const pivotLeft = options?.pivotLeft ?? 5;
  const pivotRight = options?.pivotRight ?? 5;
  const rangeLower = options?.rangeLower ?? 5;
  const rangeUpper = options?.rangeUpper ?? 60;

  const n = candles.length;
  if (n < rsiPeriod + pivotLeft + pivotRight + rangeLower + 2) return [];

  const rsiPoints = computeRsiSeries(candles, rsiPeriod);
  const rsiByTime = new Map<string | number, number>();
  for (const pt of rsiPoints) {
    rsiByTime.set(pt.time, pt.value);
  }
  const rsiValues: Array<number | null> = candles.map((c) => rsiByTime.get(c.time) ?? null);

  const divergences: RsiDivergenceSignal[] = [];
  let lastPivotLowIdx: number | null = null;
  let lastPivotHighIdx: number | null = null;

  for (let i = pivotLeft; i <= n - 1 - pivotRight; i += 1) {
    const val = rsiValues[i];
    if (val === null) continue;

    // Check Pivot Low (matches Pine Script ta.pivotlow: <= left, < right)
    let isPivotLow = true;
    for (let k = i - pivotLeft; k <= i + pivotRight; k += 1) {
      if (k === i) continue;
      const neighbor = rsiValues[k];
      if (neighbor === null) {
        isPivotLow = false;
        break;
      }
      if (k < i ? val > neighbor : val >= neighbor) {
        isPivotLow = false;
        break;
      }
    }

    if (isPivotLow) {
      if (lastPivotLowIdx !== null) {
        const dist = i - lastPivotLowIdx;
        if (dist >= rangeLower && dist <= rangeUpper) {
          const prevRsi = rsiValues[lastPivotLowIdx]!;
          const prevLow = candles[lastPivotLowIdx].low;
          const currLow = candles[i].low;
          if (currLow < prevLow && val > prevRsi) {
            divergences.push({
              type: 'bullish',
              startIndex: lastPivotLowIdx,
              endIndex: i,
              startTime: candles[lastPivotLowIdx].time,
              endTime: candles[i].time,
              startDate: candles[lastPivotLowIdx].wibDate,
              endDate: candles[i].wibDate,
              startPrice: prevLow,
              endPrice: currLow,
              startRsi: prevRsi,
              endRsi: val,
              barsAgo: n - 1 - i,
              confirmedBarsAgo: n - 1 - (i + pivotRight),
            });
          }
        }
      }
      lastPivotLowIdx = i;
    }

    // Check Pivot High (matches Pine Script ta.pivothigh: >= left, > right)
    let isPivotHigh = true;
    for (let k = i - pivotLeft; k <= i + pivotRight; k += 1) {
      if (k === i) continue;
      const neighbor = rsiValues[k];
      if (neighbor === null) {
        isPivotHigh = false;
        break;
      }
      if (k < i ? val < neighbor : val <= neighbor) {
        isPivotHigh = false;
        break;
      }
    }

    if (isPivotHigh) {
      if (lastPivotHighIdx !== null) {
        const dist = i - lastPivotHighIdx;
        if (dist >= rangeLower && dist <= rangeUpper) {
          const prevRsi = rsiValues[lastPivotHighIdx]!;
          const prevHigh = candles[lastPivotHighIdx].high;
          const currHigh = candles[i].high;
          if (currHigh > prevHigh && val < prevRsi) {
            divergences.push({
              type: 'bearish',
              startIndex: lastPivotHighIdx,
              endIndex: i,
              startTime: candles[lastPivotHighIdx].time,
              endTime: candles[i].time,
              startDate: candles[lastPivotHighIdx].wibDate,
              endDate: candles[i].wibDate,
              startPrice: prevHigh,
              endPrice: currHigh,
              startRsi: prevRsi,
              endRsi: val,
              barsAgo: n - 1 - i,
              confirmedBarsAgo: n - 1 - (i + pivotRight),
            });
          }
        }
      }
      lastPivotHighIdx = i;
    }
  }

  return divergences;
}

/**
 * Extracts anchor period key from YYYY-MM-DD WIB date string.
 * - 'quarter': YYYY-Q1 .. YYYY-Q4 (resets Jan 1, Apr 1, Jul 1, Oct 1)
 * - 'year': YYYY (resets Jan 1)
 */
function getAnchorPeriodKey(wibDate: string, anchor: 'quarter' | 'year'): string {
  const parts = wibDate.split('-');
  const year = parts[0] || '0000';
  if (anchor === 'year') return year;
  const month = Number(parts[1] || '1');
  const quarter = Math.floor((Math.max(1, Math.min(12, month)) - 1) / 3) + 1;
  return `${year}-Q${quarter}`;
}

/**
 * Compute Anchored VWAP (Quarterly or Yearly) and volume-weighted Standard Deviation bands
 * (+1 SD, -1 SD, +2 SD, -2 SD) using numerically stable online weighted Welford variance
 * over HLC3 typical price, resetting at the start of each calendar quarter or year (WIB).
 */
export function computeAnchoredVwapBandsSeries(
  candles: ChartCandle[],
  anchor: 'quarter' | 'year'
): VwapBandsResult {
  const anchorKeys: string[] = [];
  const vwap: LinePoint[] = [];
  const upper1: LinePoint[] = [];
  const lower1: LinePoint[] = [];
  const upper2: LinePoint[] = [];
  const lower2: LinePoint[] = [];

  if (candles.length === 0) {
    return { anchorKeys, vwap, upper1, lower1, upper2, lower2 };
  }

  let currentKey = '';
  let cumVol = 0;
  let meanVol = 0;
  let m2Vol = 0;

  // Fallback equal-weight Welford state when cumulative volume is 0
  let eqCount = 0;
  let eqMean = 0;
  let eqM2 = 0;

  for (let i = 0; i < candles.length; i += 1) {
    const c = candles[i];
    const key = getAnchorPeriodKey(c.wibDate, anchor);
    if (key !== currentKey) {
      currentKey = key;
      cumVol = 0;
      meanVol = 0;
      m2Vol = 0;
      eqCount = 0;
      eqMean = 0;
      eqM2 = 0;
    }

    const typicalPrice = (c.high + c.low + c.close) / 3;
    const vol = Math.max(0, c.volume);

    eqCount += 1;
    const eqDelta = typicalPrice - eqMean;
    eqMean += eqDelta / eqCount;
    eqM2 += eqDelta * (typicalPrice - eqMean);

    if (vol > 0) {
      const prevMean = meanVol;
      cumVol += vol;
      meanVol = prevMean + (vol / cumVol) * (typicalPrice - prevMean);
      m2Vol += vol * (typicalPrice - prevMean) * (typicalPrice - meanVol);
    }

    const center = cumVol > 0 ? meanVol : eqMean;
    const variance = cumVol > 0 ? m2Vol / cumVol : eqCount > 0 ? eqM2 / eqCount : 0;
    const stdDev = Math.sqrt(Math.max(0, variance));

    const round2 = (n: number) => Number(n.toFixed(2));
    anchorKeys.push(key);
    vwap.push({ time: c.time, value: round2(center) });
    upper1.push({ time: c.time, value: round2(center + stdDev) });
    lower1.push({ time: c.time, value: round2(Math.max(0, center - stdDev)) });
    upper2.push({ time: c.time, value: round2(center + 2 * stdDev) });
    lower2.push({ time: c.time, value: round2(Math.max(0, center - 2 * stdDev)) });
  }

  return { anchorKeys, vwap, upper1, lower1, upper2, lower2 };
}

/**
 * Convenience helper returning only the main Anchored VWAP line.
 */
export function computeAnchoredVwapSeries(
  candles: ChartCandle[],
  anchor: 'quarter' | 'year'
): LinePoint[] {
  return computeAnchoredVwapBandsSeries(candles, anchor).vwap;
}

/**
 * Compute summary table of Current & Previous Q-VWAP / Y-VWAP,
 * Q1-Q4 of the current year, and historical Yearly VWAPs (including 2020 and earlier).
 */
export function computeVwapSummary(candles: ChartCandle[]): VwapSummaryMetrics | null {
  if (candles.length === 0) return null;

  const qBands = computeAnchoredVwapBandsSeries(candles, 'quarter');
  const yBands = computeAnchoredVwapBandsSeries(candles, 'year');

  const quarterOrder: string[] = [];
  const quarterFinalValue = new Map<string, number>();
  for (let i = 0; i < qBands.anchorKeys.length; i += 1) {
    const key = qBands.anchorKeys[i];
    if (!quarterFinalValue.has(key)) quarterOrder.push(key);
    quarterFinalValue.set(key, qBands.vwap[i].value);
  }

  const yearOrder: string[] = [];
  const yearFinalValue = new Map<string, number>();
  for (let i = 0; i < yBands.anchorKeys.length; i += 1) {
    const key = yBands.anchorKeys[i];
    if (!yearFinalValue.has(key)) yearOrder.push(key);
    yearFinalValue.set(key, yBands.vwap[i].value);
  }

  const formatQuarterLabel = (key: string) => {
    const [yr, q] = key.split('-');
    return `${q} ${yr}`;
  };

  const currentQuarterKey = quarterOrder[quarterOrder.length - 1];
  const prevQuarterKey = quarterOrder.length >= 2 ? quarterOrder[quarterOrder.length - 2] : undefined;

  const currentYearKey = yearOrder[yearOrder.length - 1];
  const prevYearKey = yearOrder.length >= 2 ? yearOrder[yearOrder.length - 2] : undefined;
  const latestYear = Number(currentYearKey) || new Date().getFullYear();

  const currentYearQuarters: Array<{ quarter: 1 | 2 | 3 | 4; label: string; value: number | null }> = (
    [1, 2, 3, 4] as const
  ).map((q) => {
    const key = `${latestYear}-Q${q}`;
    const val = quarterFinalValue.get(key);
    return {
      quarter: q,
      label: `Q${q} ${latestYear}`,
      value: val !== undefined ? val : null,
    };
  });

  const historicalYearsRecent: Array<{ year: number; value: number }> = [];
  const historicalYears2020AndBelow: Array<{ year: number; value: number }> = [];

  for (let i = yearOrder.length - 1; i >= 0; i -= 1) {
    const key = yearOrder[i];
    const yr = Number(key);
    const val = yearFinalValue.get(key);
    if (!Number.isFinite(yr) || val === undefined) continue;
    if (yr <= 2020) {
      historicalYears2020AndBelow.push({ year: yr, value: val });
    } else if (yr < latestYear) {
      historicalYearsRecent.push({ year: yr, value: val });
    }
  }

  const years2019To2025: Array<{ year: number; value: number | null }> = (
    [2019, 2020, 2021, 2022, 2023, 2024, 2025] as const
  ).map((yr) => {
    const val = yearFinalValue.get(String(yr));
    return {
      year: yr,
      value: val !== undefined ? val : null,
    };
  });

  return {
    latestYear,
    currentQuarter: currentQuarterKey
      ? {
          label: formatQuarterLabel(currentQuarterKey),
          value: quarterFinalValue.get(currentQuarterKey)!,
        }
      : null,
    prevQuarter: prevQuarterKey
      ? {
          label: formatQuarterLabel(prevQuarterKey),
          value: quarterFinalValue.get(prevQuarterKey)!,
        }
      : null,
    currentYear: currentYearKey
      ? {
          year: latestYear,
          value: yearFinalValue.get(currentYearKey)!,
        }
      : null,
    prevYear: prevYearKey
      ? {
          year: Number(prevYearKey),
          value: yearFinalValue.get(prevYearKey)!,
        }
      : null,
    currentYearQuarters,
    years2019To2025,
    historicalYearsRecent,
    historicalYears2020AndBelow,
  };
}
