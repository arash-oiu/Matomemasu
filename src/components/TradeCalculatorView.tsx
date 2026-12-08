import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Briefcase,
  Calculator,
  ChevronDown,
  ChevronUp,
  Coins,
  Crosshair,
  Layers,
  Percent,
  Plus,
  Receipt,
  RotateCcw,
  Scale,
  ShieldAlert,
  ShoppingBag,
  SlidersHorizontal,
  Tag,
  Target,
  Trash2,
  TrendingDown,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import type { BrokerSettings, PortfolioHolding } from '../types';
import {
  countIdxTicks,
  findTradeableSellPriceForNetReturn,
  floorToIdxTick,
  formatPct,
  formatRupiah,
  formatSignedRupiah,
  getIdxTickSize,
  roundToIdxTick,
  SHARES_PER_LOT,
  stepIdxPrice,
} from '../utils/portfolioEngine';
import { useLanguage } from '../contexts/LanguageContext';

interface TradeCalculatorViewProps {
  holdings: PortfolioHolding[];
  brokerSettings: BrokerSettings;
  preloadedHolding?: PortfolioHolding | null;
}

interface BlendPosition {
  id: string;
  price: string;
  lots: string;
}

const CUT_LOSS_PRESETS = [2, 3, 5, 7] as const;

interface IdxPriceInputProps {
  id?: string;
  value: string;
  onChange: (nextVal: string) => void;
  placeholder?: string;
  ariaLabel?: string;
  compact?: boolean;
}

const IdxPriceInput: React.FC<IdxPriceInputProps> = ({
  id,
  value,
  onChange,
  placeholder,
  ariaLabel,
  compact = false,
}) => {
  const numericValue = Number(value) || 0;
  const upPrice = stepIdxPrice(numericValue, 1);
  const downPrice = stepIdxPrice(numericValue, -1);
  const upDelta = Math.max(1, upPrice - Math.max(0, Math.round(numericValue)));
  const downDelta = Math.max(1, Math.max(1, Math.round(numericValue)) - downPrice);

  const handleStep = (direction: 1 | -1) => {
    const next = stepIdxPrice(Number(value) || 0, direction);
    onChange(String(next));
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      handleStep(1);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      handleStep(-1);
    }
  };

  return (
    <div className="relative flex items-center">
      <input
        id={id}
        type="number"
        inputMode="numeric"
        min={1}
        step="any"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={handleKeyDown}
        placeholder={placeholder}
        aria-label={ariaLabel}
        className={`w-full rounded-lg border border-slate-300 bg-white font-mono text-sm tabular-nums text-slate-900 focus:border-[#5B21B6] focus:outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none dark:border-slate-700 dark:bg-slate-950 dark:text-white ${
          compact ? 'py-1.5 pl-2.5 pr-7' : 'py-2 pl-3 pr-8'
        }`}
      />
      <div className="absolute right-0.5 top-0.5 bottom-0.5 flex w-6 flex-col overflow-hidden rounded-r-md border-l border-slate-200 dark:border-slate-800">
        <button
          type="button"
          tabIndex={-1}
          onClick={() => handleStep(1)}
          title={`Naik 1 fraksi (+Rp ${upDelta})`}
          aria-label={`Naik 1 fraksi${ariaLabel ? ` ${ariaLabel}` : ''}`}
          className="flex flex-1 items-center justify-center text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 active:bg-slate-200 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
        >
          <ChevronUp className="h-3 w-3" />
        </button>
        <button
          type="button"
          tabIndex={-1}
          onClick={() => handleStep(-1)}
          title={`Turun 1 fraksi (-Rp ${downDelta})`}
          aria-label={`Turun 1 fraksi${ariaLabel ? ` ${ariaLabel}` : ''}`}
          className="flex flex-1 items-center justify-center border-t border-slate-200 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 active:bg-slate-200 dark:border-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
        >
          <ChevronDown className="h-3 w-3" />
        </button>
      </div>
    </div>
  );
};

export const TradeCalculatorView: React.FC<TradeCalculatorViewProps> = ({
  holdings,
  brokerSettings,
  preloadedHolding,
}) => {
  const { tr } = useLanguage();
  // --- AVERAGE PRICE (Position Blender & Target Simulator) ---
  const [avgMode, setAvgMode] = useState<'blender' | 'target-simulator'>('blender');

  // Position Blender rows
  const [blendRows, setBlendRows] = useState<BlendPosition[]>([
    { id: 'b1', price: '4800', lots: '30' },
    { id: 'b2', price: '4300', lots: '20' },
  ]);

  // Custom Risk Simulator inside Position Blender
  const [riskSimMode, setRiskSimMode] = useState<'drop-pct' | 'target-price'>('drop-pct');
  const [customDropPct, setCustomDropPct] = useState('4');
  const [customCutPrice, setCustomCutPrice] = useState('4400');

  // Target Simulator (Current Position + Target Plan -> Required Buy Price & Lots)
  const [tsCurrentAvgPrice, setTsCurrentAvgPrice] = useState('4800');
  const [tsCurrentTotalValue, setTsCurrentTotalValue] = useState('14400000');
  const [tsNewBudget, setTsNewBudget] = useState('8600000');
  const [tsTargetAvgPrice, setTsTargetAvgPrice] = useState('4600');

  const populateFromHolding = (h: PortfolioHolding) => {
    const suggestedLower = roundToIdxTick(h.currentPrice * 0.95);
    const suggestedTargetAvg = roundToIdxTick(h.avgPrice * 0.95);
    setBlendRows([
      { id: 'b1', price: String(h.avgPrice), lots: String(h.lots) },
      { id: 'b2', price: String(suggestedLower), lots: String(Math.max(1, Math.round(h.lots / 2))) },
    ]);
    setCustomCutPrice(String(floorToIdxTick(h.avgPrice * 0.95)));
    setTsCurrentAvgPrice(String(h.avgPrice));
    setTsCurrentTotalValue(String(Math.round(h.costBasis)));
    setTsNewBudget(String(Math.max(100000, Math.round(h.costBasis * 0.5))));
    setTsTargetAvgPrice(String(suggestedTargetAvg));
  };

  const resetTargetSimulator = () => {
    setTsCurrentAvgPrice('4800');
    setTsCurrentTotalValue('14400000');
    setTsNewBudget('8600000');
    setTsTargetAvgPrice('4600');
  };

  useEffect(() => {
    if (preloadedHolding) {
      setAvgMode('blender');
      populateFromHolding(preloadedHolding);
    }
  }, [preloadedHolding]);

  const applyHoldingToCalculators = (ticker: string) => {
    const h = holdings.find((item) => item.ticker === ticker);
    if (!h) return;
    populateFromHolding(h);
  };

  // Position Blender row handlers
  const addBlendRow = () => {
    if (blendRows.length >= 8) return;
    const last = blendRows[blendRows.length - 1];
    const lastPriceNum = Number(last?.price) || 1000;
    const nextPrice = floorToIdxTick(lastPriceNum * 0.97);
    setBlendRows((prev) => [
      ...prev,
      { id: `b-${Date.now()}`, price: String(nextPrice), lots: last?.lots || '10' },
    ]);
  };

  const updateBlendRow = (id: string, field: 'price' | 'lots', val: string) => {
    setBlendRows((prev) =>
      prev.map((row) => (row.id === id ? { ...row, [field]: val } : row))
    );
  };

  const removeBlendRow = (id: string) => {
    if (blendRows.length <= 1) return;
    setBlendRows((prev) => prev.filter((row) => row.id !== id));
  };

  const resetBlendRows = () => {
    setBlendRows([
      { id: 'b1', price: '4800', lots: '30' },
      { id: 'b2', price: '4300', lots: '20' },
    ]);
    setCustomDropPct('4');
    setCustomCutPrice('4400');
  };

  // Calculations for Tab 1A: Position Blender
  const blenderResult = useMemo(() => {
    const buyFeeRate = Math.max(0, brokerSettings.buyFeePct) / 100;
    const sellFeeRate = Math.max(0, brokerSettings.sellFeePct) / 100;

    let totalLots = 0;
    let totalGrossValue = 0;

    for (const row of blendRows) {
      const p = Math.max(0, Number(row.price) || 0);
      const l = Math.max(0, Number(row.lots) || 0);
      if (p > 0 && l > 0) {
        totalLots += l;
        totalGrossValue += p * l * SHARES_PER_LOT;
      }
    }

    const totalShares = totalLots * SHARES_PER_LOT;
    const totalBuyFee = Math.round(totalGrossValue * buyFeeRate);
    const totalValueWithFee = totalGrossValue + totalBuyFee;

    const weightedAvgRaw = totalShares > 0 ? totalGrossValue / totalShares : 0;
    const avgPriceWithFee = totalShares > 0 ? totalValueWithFee / totalShares : 0;

    // Insight 1: BEP (Tradeable IDX price, covers BOTH buy fee & sell fee)
    const bepPrice = findTradeableSellPriceForNetReturn(
      totalValueWithFee,
      totalShares,
      brokerSettings.sellFeePct,
      0
    );
    const bepGross = bepPrice * totalShares;
    const bepSellFee = Math.round(bepGross * sellFeeRate);
    const bepNetProceeds = bepGross - bepSellFee;
    const bepNetPnl = bepNetProceeds - totalValueWithFee;
    const bepNetPct = totalValueWithFee > 0 ? (bepNetPnl / totalValueWithFee) * 100 : 0;
    const bepTicks = weightedAvgRaw > 0 && bepPrice > 0 ? countIdxTicks(weightedAvgRaw, bepPrice) : 0;

    // Insight 2: 1% Net Profit Target (Tradeable IDX price, >= +1% net after buy & sell fee)
    const tp1Price = findTradeableSellPriceForNetReturn(
      totalValueWithFee,
      totalShares,
      brokerSettings.sellFeePct,
      1
    );
    const tp1Gross = tp1Price * totalShares;
    const tp1SellFee = Math.round(tp1Gross * sellFeeRate);
    const tp1NetProceeds = tp1Gross - tp1SellFee;
    const tp1NetPnl = tp1NetProceeds - totalValueWithFee;
    const tp1NetPct = totalValueWithFee > 0 ? (tp1NetPnl / totalValueWithFee) * 100 : 0;
    const tp1Ticks = weightedAvgRaw > 0 && tp1Price > 0 ? countIdxTicks(weightedAvgRaw, tp1Price) : 0;

    // Insight 3: Cut Loss Presets (2%, 3%, 5%, 7%)
    const cutLossSets = CUT_LOSS_PRESETS.map((dropPct) => {
      const targetRaw = weightedAvgRaw * (1 - dropPct / 100);
      const cutPrice = targetRaw > 0 ? floorToIdxTick(targetRaw) : 0;
      const grossExit = cutPrice * totalShares;
      const sellFee = Math.round(grossExit * sellFeeRate);
      const netExit = grossExit - sellFee;
      const netPnl = netExit - totalValueWithFee; // negative = value lost
      const netLossPct = totalValueWithFee > 0 ? (netPnl / totalValueWithFee) * 100 : 0;
      const ticksFromAvg =
        weightedAvgRaw > 0 && cutPrice > 0 ? countIdxTicks(weightedAvgRaw, cutPrice) : 0;

      return {
        dropPct,
        cutPrice,
        netExit,
        netPnl,
        netLossPct,
        ticksFromAvg,
      };
    });

    // Custom Risk Simulator (% Drop vs Target Price)
    const parsedDrop = Math.max(0, Math.min(99, Number(customDropPct) || 0));
    const parsedTargetCut = Math.max(0, Number(customCutPrice) || 0);

    const simPrice =
      riskSimMode === 'drop-pct'
        ? weightedAvgRaw > 0
          ? floorToIdxTick(weightedAvgRaw * (1 - parsedDrop / 100))
          : 0
        : Math.round(parsedTargetCut);

    const simNearestTickPrice = simPrice > 0 ? roundToIdxTick(simPrice) : 0;
    const isSimPriceValidTick = simPrice > 0 && simPrice === simNearestTickPrice;
    const simGrossExit = simPrice * totalShares;
    const simSellFee = Math.round(simGrossExit * sellFeeRate);
    const simNetExit = simGrossExit - simSellFee;
    const simNetPnl = simNetExit - totalValueWithFee;
    const simNetPct = totalValueWithFee > 0 ? (simNetPnl / totalValueWithFee) * 100 : 0;
    const simPriceDropPct =
      weightedAvgRaw > 0 && simPrice > 0 ? ((simPrice - weightedAvgRaw) / weightedAvgRaw) * 100 : 0;
    const simTicks =
      weightedAvgRaw > 0 && simPrice > 0 ? countIdxTicks(weightedAvgRaw, simPrice) : 0;

    return {
      totalLots,
      totalShares,
      totalGrossValue,
      totalBuyFee,
      totalValueWithFee,
      weightedAvgRaw,
      avgPriceWithFee,
      bepPrice,
      bepSellFee,
      bepNetProceeds,
      bepNetPnl,
      bepNetPct,
      bepTicks,
      tp1Price,
      tp1SellFee,
      tp1NetProceeds,
      tp1NetPnl,
      tp1NetPct,
      tp1Ticks,
      cutLossSets,
      customSim: {
        price: simPrice,
        nearestTickPrice: simNearestTickPrice,
        isValidTick: isSimPriceValidTick,
        netExit: simNetExit,
        sellFee: simSellFee,
        netPnl: simNetPnl,
        netPct: simNetPct,
        priceDropPct: simPriceDropPct,
        ticks: simTicks,
      },
    };
  }, [blendRows, brokerSettings, riskSimMode, customDropPct, customCutPrice]);

  // Calculations for Tab 1B: Target Simulator (Current Position + Target Plan)
  const targetSimResult = useMemo(() => {
    const parseRp = (raw: string) => {
      const cleaned = raw.trim().replace(/[^\d]/g, '');
      return cleaned === '' ? 0 : Math.max(0, Number(cleaned) || 0);
    };
    const curAvg = Math.max(0, Number(tsCurrentAvgPrice) || 0);
    const curVal = parseRp(tsCurrentTotalValue);
    const budget = parseRp(tsNewBudget);
    const targetAvg = Math.max(0, Number(tsTargetAvgPrice) || 0);
    const buyFeeRate = Math.max(0, brokerSettings.buyFeePct) / 100;

    const currentShares = curAvg > 0 ? curVal / curAvg : 0;
    const currentLots = currentShares / SHARES_PER_LOT;
    const targetDeltaRp = curAvg > 0 && targetAvg > 0 ? targetAvg - curAvg : 0;
    const targetDeltaPct = curAvg > 0 && targetAvg > 0 ? (targetDeltaRp / curAvg) * 100 : 0;

    const emptyBase = {
      isValid: false,
      error: '',
      currentShares,
      currentLots,
      targetDeltaRp,
      targetDeltaPct,
      rawRequiredBuyPrice: 0,
      requiredBuyPrice: 0,
      requiredBuyTickSize: 0,
      ticksFromCurrentAvg: 0,
      lotsToBuy: 0,
      sharesToBuy: 0,
      actualBuyGross: 0,
      actualBuyFee: 0,
      actualBuyTotal: 0,
      remainingBudget: 0,
      newTotalLots: currentLots,
      newTotalShares: currentShares,
      newTotalValue: curVal,
      actualResultingAvg: curAvg,
      resultingBep: 0,
    };

    if (curAvg <= 0 || curVal <= 0 || budget <= 0 || targetAvg <= 0) {
      return {
        ...emptyBase,
        error:
          'Lengkapi seluruh nilai pada Current Position dan Target Plan dengan angka lebih dari 0.',
      };
    }

    const totalTargetShares = (curVal + budget) / targetAvg;
    const additionalSharesNeeded = totalTargetShares - currentShares;

    if (additionalSharesNeeded <= 0) {
      return {
        ...emptyBase,
        error:
          'New Budget belum mencukupi untuk mencapai Target Average Price tersebut. Tambah New Budget atau sesuaikan Target Average Price.',
      };
    }

    const budgetGross = budget / (1 + buyFeeRate);
    const rawRequiredBuyPrice = budgetGross / additionalSharesNeeded;

    if (!Number.isFinite(rawRequiredBuyPrice) || rawRequiredBuyPrice < 1) {
      return {
        ...emptyBase,
        error:
          'Target Average Price terlalu rendah untuk New Budget saat ini (harga beli yang dibutuhkan di bawah Rp 1). Tambah New Budget atau naikkan Target Average Price.',
      };
    }

    const requiredBuyPrice = floorToIdxTick(rawRequiredBuyPrice);
    if (requiredBuyPrice < 1) {
      return {
        ...emptyBase,
        error:
          'Harga beli IDX yang dibutuhkan berada di bawah Rp 1. Tambah New Budget atau naikkan Target Average Price.',
      };
    }

    const costPerLotWithFee = requiredBuyPrice * SHARES_PER_LOT * (1 + buyFeeRate);
    const lotsToBuy = Math.floor(budget / costPerLotWithFee);

    if (lotsToBuy < 1) {
      return {
        ...emptyBase,
        rawRequiredBuyPrice,
        requiredBuyPrice,
        error: `New Budget belum cukup untuk membeli minimal 1 lot di harga ${formatRupiah(
          requiredBuyPrice
        )} (minimal butuh ${formatRupiah(Math.ceil(costPerLotWithFee))} termasuk fee beli).`,
      };
    }

    const sharesToBuy = lotsToBuy * SHARES_PER_LOT;
    const actualBuyGross = sharesToBuy * requiredBuyPrice;
    const actualBuyFee = Math.round(actualBuyGross * buyFeeRate);
    const actualBuyTotal = actualBuyGross + actualBuyFee;
    const remainingBudget = Math.max(0, Math.round(budget - actualBuyTotal));

    const newTotalShares = currentShares + sharesToBuy;
    const newTotalLots = newTotalShares / SHARES_PER_LOT;
    const newTotalValue = Math.round(curVal + actualBuyTotal);
    const actualResultingAvg = newTotalShares > 0 ? newTotalValue / newTotalShares : 0;
    const resultingBep = findTradeableSellPriceForNetReturn(
      newTotalValue,
      newTotalShares,
      brokerSettings.sellFeePct,
      0
    );
    const requiredBuyTickSize = getIdxTickSize(requiredBuyPrice);
    const ticksFromCurrentAvg = countIdxTicks(curAvg, requiredBuyPrice);

    return {
      isValid: true,
      error: '',
      currentShares,
      currentLots,
      targetDeltaRp,
      targetDeltaPct,
      rawRequiredBuyPrice,
      requiredBuyPrice,
      requiredBuyTickSize,
      ticksFromCurrentAvg,
      lotsToBuy,
      sharesToBuy,
      actualBuyGross,
      actualBuyFee,
      actualBuyTotal,
      remainingBudget,
      newTotalLots,
      newTotalShares,
      newTotalValue,
      actualResultingAvg,
      resultingBep,
    };
  }, [
    tsCurrentAvgPrice,
    tsCurrentTotalValue,
    tsNewBudget,
    tsTargetAvgPrice,
    brokerSettings.buyFeePct,
    brokerSettings.sellFeePct,
  ]);

  return (
    <div className="space-y-6">
      {/* Header + Portfolio Quick Fill */}
      <div className="td-card-interactive flex flex-col justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5 lg:flex-row lg:items-center dark:border-slate-800 dark:bg-slate-900">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            {tr("Kalkulator Average Price Saham JCI'S", "JCI'S Stock Average Price Calculator")}
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            {tr(
              "Position Blender dan Target Simulator dengan fraksi harga JCI'S serta fee beli & jual otomatis",
              "Position Blender and Target Simulator with JCI'S tick sizes and automatic buy/sell fees"
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {holdings.length > 0 && (
            <select
              defaultValue=""
              onChange={(e) => {
                if (e.target.value) applyHoldingToCalculators(e.target.value);
              }}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-[#5B21B6] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
            >
              <option value="">
                {tr('Muat dari Portofolio Aktif...', 'Load from Active Holdings...')}
              </option>
              {holdings.map((h) => (
                <option key={h.ticker} value={h.ticker}>
                  {h.ticker} ({h.lots} lot · Avg {formatRupiah(h.avgPrice)})
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      {/* AVERAGE PRICE (Position Blender & Target Simulator) */}
      <div className="space-y-6">
        {/* Sub-Option Selector */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex items-center gap-1 rounded-lg bg-slate-200/70 p-1 dark:bg-slate-800">
              <button
                type="button"
                onClick={() => setAvgMode('blender')}
                className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-4 py-1.5 text-xs font-semibold transition-colors ${
                  avgMode === 'blender'
                    ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-700 dark:text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                <Layers className="h-3.5 w-3.5" />
                <span>Position Blender</span>
              </button>
              <button
                type="button"
                onClick={() => setAvgMode('target-simulator')}
                className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-4 py-1.5 text-xs font-semibold transition-colors ${
                  avgMode === 'target-simulator'
                    ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-700 dark:text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                <Crosshair className="h-3.5 w-3.5" />
                <span>Target Simulator</span>
              </button>
            </div>

            <div className="inline-flex items-center gap-1.5 font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
              <Receipt className="h-3.5 w-3.5 text-slate-400" />
              <span>
                {tr(
                  `Fee aktif: Beli ${brokerSettings.buyFeePct}% · Jual ${brokerSettings.sellFeePct}%`,
                  `Active fees: Buy ${brokerSettings.buyFeePct}% · Sell ${brokerSettings.sellFeePct}%`
                )}
              </span>
            </div>
          </div>

          {/* SUB-MODE A: POSITION BLENDER */}
          {avgMode === 'blender' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                {/* Input Posisi (Price & Lot) */}
                <section className="td-card-interactive flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-6 lg:col-span-6 dark:border-slate-800 dark:bg-slate-900">
                  <div>
                    <div className="flex items-start justify-between gap-2 pb-4">
                      <div className="flex items-start gap-3">
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#5B21B6]/10 text-[#5B21B6] dark:bg-violet-500/15 dark:text-violet-400">
                          <Layers className="h-4 w-4" />
                        </div>
                        <div>
                          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                            Position Blender
                          </h3>
                          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                            {tr(
                              'Masukkan harga dan jumlah lot tiap pembelian untuk menghitung average gabungan',
                              'Enter price and lots for each buy tranche to compute blended average cost'
                            )}
                          </p>
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <button
                          type="button"
                          onClick={resetBlendRows}
                          title={tr('Reset posisi', 'Reset positions')}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          <span>Reset</span>
                        </button>
                        <button
                          type="button"
                          onClick={addBlendRow}
                          disabled={blendRows.length >= 8}
                          className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg bg-[#5B21B6] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#4C1D95] disabled:opacity-40"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          <span>{tr('Tambah Posisi', 'Add Position')}</span>
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-12 gap-2 border-y border-slate-200 py-2 text-[11px] font-medium text-slate-500 dark:border-slate-800 dark:text-slate-400">
                      <div className="col-span-2">{tr('Posisi', 'Tranche')}</div>
                      <div className="col-span-4">{tr('Harga Beli (Rp)', 'Buy Price (Rp)')}</div>
                      <div className="col-span-3">Lot</div>
                      <div className="col-span-2 text-right">Subtotal</div>
                      <div className="col-span-1" />
                    </div>

                    <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                      {blendRows.map((row, idx) => {
                        const rowGross =
                          (Math.max(0, Number(row.price) || 0)) *
                          (Math.max(0, Number(row.lots) || 0)) *
                          SHARES_PER_LOT;
                        return (
                          <div
                            key={row.id}
                            className="grid grid-cols-12 items-center gap-2 py-2.5"
                          >
                            <div className="col-span-2 text-xs font-medium text-slate-600 dark:text-slate-300">
                              Beli #{idx + 1}
                            </div>
                            <div className="col-span-4">
                              <IdxPriceInput
                                compact
                                value={row.price}
                                onChange={(val) => updateBlendRow(row.id, 'price', val)}
                                placeholder="4800"
                                ariaLabel={`Harga posisi ${idx + 1}`}
                              />
                            </div>
                            <div className="col-span-3">
                              <input
                                type="number"
                                min={1}
                                step={1}
                                value={row.lots}
                                onChange={(e) => updateBlendRow(row.id, 'lots', e.target.value)}
                                placeholder="10"
                                aria-label={`Lot posisi ${idx + 1}`}
                                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-sm tabular-nums text-slate-900 focus:border-[#5B21B6] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                              />
                            </div>
                            <div className="col-span-2 truncate text-right font-mono text-xs tabular-nums text-slate-600 dark:text-slate-400">
                              {formatRupiah(rowGross, true)}
                            </div>
                            <div className="col-span-1 text-right">
                              <button
                                type="button"
                                onClick={() => removeBlendRow(row.id)}
                                disabled={blendRows.length <= 1}
                                aria-label={`Hapus posisi ${idx + 1}`}
                                className="rounded p-1 text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-700 disabled:opacity-30 dark:hover:bg-rose-950/40 dark:hover:text-rose-400"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <div className="mt-4 flex items-center justify-between border-t border-slate-200 pt-3 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
                    <span>
                      Total Posisi:{' '}
                      <strong className="font-mono tabular-nums text-slate-900 dark:text-white">
                        {blenderResult.totalLots.toLocaleString('id-ID')} lot
                      </strong>{' '}
                      ({blenderResult.totalShares.toLocaleString('id-ID')} lembar)
                    </span>
                    <span className="font-mono tabular-nums">
                      Fraksi area: Rp {getIdxTickSize(blenderResult.weightedAvgRaw || 1)}
                    </span>
                  </div>
                </section>

                {/* Kotak Hasil (Average Price incl. fee beli, Total Fee, Total Value) */}
                <section className="td-card-interactive flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-6 lg:col-span-6 dark:border-slate-800 dark:bg-slate-900">
                  <div>
                    <div className="flex items-center gap-3">
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                        <Calculator className="h-4 w-4" />
                      </div>
                      <div>
                        <div className="text-sm font-semibold text-slate-900 dark:text-white">
                          Ringkasan Hasil Blending
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400">
                          Kalkulasi rata-rata modal bersih setelah fee beli
                        </div>
                      </div>
                    </div>

                    <div className="mt-5">
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        Average Price (Termasuk Fee Beli {brokerSettings.buyFeePct}%)
                      </div>
                      <div className="mt-1 flex flex-wrap items-baseline gap-3">
                        <span className="font-mono text-3xl font-semibold tracking-tight tabular-nums text-slate-900 dark:text-white">
                          Rp{' '}
                          {blenderResult.avgPriceWithFee.toLocaleString('id-ID', {
                            minimumFractionDigits: 2,
                            maximumFractionDigits: 2,
                          })}
                        </span>
                        <span className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                          Weighted Avg Murni: Rp{' '}
                          {blenderResult.weightedAvgRaw.toLocaleString('id-ID', {
                            minimumFractionDigits: 2,
                            maximumFractionDigits: 2,
                          })}
                        </span>
                      </div>
                    </div>

                    <div className="mt-6 grid grid-cols-1 gap-4 border-t border-slate-200 pt-5 sm:grid-cols-2 dark:border-slate-800">
                      <div>
                        <div className="inline-flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                          <Receipt className="h-3.5 w-3.5 text-slate-400" />
                          <span>Total Fee Beli ({brokerSettings.buyFeePct}%)</span>
                        </div>
                        <div className="mt-1 font-mono text-xl font-semibold tabular-nums text-slate-900 dark:text-white">
                          {formatRupiah(blenderResult.totalBuyFee)}
                        </div>
                        <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                          Dihitung dari bruto {formatRupiah(blenderResult.totalGrossValue)}
                        </div>
                      </div>

                      <div>
                        <div className="inline-flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                          <Wallet className="h-3.5 w-3.5 text-[#5B21B6] dark:text-violet-400" />
                          <span>Total Value (Modal Bersih)</span>
                        </div>
                        <div className="mt-1 font-mono text-xl font-semibold tabular-nums text-[#5B21B6] dark:text-violet-400">
                          {formatRupiah(blenderResult.totalValueWithFee)}
                        </div>
                        <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                          Nilai pembelian bruto + fee sekuritas
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Quick summary note */}
                  <div className="mt-6 border-t border-slate-200 pt-4 text-xs leading-relaxed text-slate-500 dark:border-slate-800 dark:text-slate-400">
                    Seluruh harga target dan simulasi cut loss di bawah otomatis menyesuaikan{' '}
                    <strong className="font-medium text-slate-700 dark:text-slate-200">
                      fraksi harga JCI&apos;S (tick size)
                    </strong>{' '}
                    serta memperhitungkan pelunasan fee beli ({brokerSettings.buyFeePct}%) dan fee jual ({brokerSettings.sellFeePct}%).
                  </div>
                </section>
              </div>

              {/* KOTAK INSIGHT (3 Insights: BEP, 1% Net Profit Target, Cut Loss Set + Custom Risk Simulator) */}
              {blenderResult.totalLots > 0 && (
                <div className="space-y-6">
                  {/* Insight 1 (BEP) & Insight 2 (1% Net Profit Target) */}
                  <div className="td-card-interactive grid grid-cols-1 divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white md:grid-cols-2 md:divide-x md:divide-y-0 dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
                    {/* Insight 1: BEP */}
                    <div className="p-6">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="inline-flex items-center gap-2 text-xs font-semibold text-slate-600 dark:text-slate-300">
                          <Scale className="h-4 w-4 text-[#5B21B6] dark:text-violet-400" />
                          <span>01. Insight Break-Even Point (BEP)</span>
                        </h3>
                        <span className="font-mono text-xs font-semibold tabular-nums text-[#5B21B6] dark:text-violet-400">
                          {blenderResult.bepTicks >= 0 ? `+${blenderResult.bepTicks}` : blenderResult.bepTicks} tick dari Weighted Avg
                        </span>
                      </div>

                      <div className="mt-3 flex items-baseline gap-3">
                        <span className="font-mono text-3xl font-semibold tabular-nums text-slate-900 dark:text-white">
                          {formatRupiah(blenderResult.bepPrice)}
                        </span>
                        <span className="text-xs text-slate-500 dark:text-slate-400">
                          Harga jual tradeable IDX (fraksi Rp {getIdxTickSize(blenderResult.bepPrice)})
                        </span>
                      </div>

                      <p className="mt-2.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                        Jual seluruh posisi ({blenderResult.totalLots} lot) di harga{' '}
                        <strong className="font-mono text-slate-900 dark:text-white">
                          {formatRupiah(blenderResult.bepPrice)}
                        </strong>{' '}
                        untuk melunasi penuh fee beli ({formatRupiah(blenderResult.totalBuyFee)}) dan fee jual ({formatRupiah(blenderResult.bepSellFee)}).
                      </p>

                      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/80 pt-3 font-mono text-xs tabular-nums dark:border-slate-800">
                        <span className="text-slate-500 dark:text-slate-400">
                          Terima bersih: <strong className="text-slate-800 dark:text-slate-200">{formatRupiah(blenderResult.bepNetProceeds)}</strong>
                        </span>
                        <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                          Net P&L: {formatSignedRupiah(blenderResult.bepNetPnl)} ({formatPct(blenderResult.bepNetPct)})
                        </span>
                      </div>
                    </div>

                    {/* Insight 2: 1% Net Profit Target */}
                    <div className="p-6">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="inline-flex items-center gap-2 text-xs font-semibold text-slate-600 dark:text-slate-300">
                          <TrendingUp className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                          <span>02. Insight Target 1% Net Profit</span>
                        </h3>
                        <span className="font-mono text-xs font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
                          +{blenderResult.tp1Ticks} tick dari Weighted Avg
                        </span>
                      </div>

                      <div className="mt-3 flex items-baseline gap-3">
                        <span className="font-mono text-3xl font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
                          {formatRupiah(blenderResult.tp1Price)}
                        </span>
                        <span className="text-xs text-slate-500 dark:text-slate-400">
                          Harga jual tradeable IDX (fraksi Rp {getIdxTickSize(blenderResult.tp1Price)})
                        </span>
                      </div>

                      <p className="mt-2.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                        Harga jual minimum di orderbook JCI&apos;S agar cuan bersih setelah dipotong seluruh fee beli & jual mencapai minimal{' '}
                        <strong className="font-mono text-slate-900 dark:text-white">+1,00%</strong>.
                      </p>

                      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/80 pt-3 font-mono text-xs tabular-nums dark:border-slate-800">
                        <span className="text-slate-500 dark:text-slate-400">
                          Terima bersih: <strong className="text-slate-800 dark:text-slate-200">{formatRupiah(blenderResult.tp1NetProceeds)}</strong>
                        </span>
                        <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                          Net Profit: {formatSignedRupiah(blenderResult.tp1NetPnl)} ({formatPct(blenderResult.tp1NetPct)})
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Insight 3: Cut Loss Set (2%, 3%, 5%, 7%) + Custom Risk Simulator */}
                  <section className="td-card-interactive rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="flex items-start gap-3">
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-rose-500/10 text-rose-700 dark:bg-rose-500/15 dark:text-rose-400">
                          <ShieldAlert className="h-4 w-4" />
                        </div>
                        <div>
                          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                            03. Insight Cut Loss Set & Custom Risk Simulator
                          </h3>
                          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                            Estimasi harga cut loss tradeable JCI&apos;S dan nilai kerugian bersih (termasuk fee beli & jual) — klik kotak untuk memuat ke simulator
                          </p>
                        </div>
                      </div>
                    </div>

                    {/* 2%, 3%, 5%, 7% Preset Grid */}
                    <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                      {blenderResult.cutLossSets.map((preset) => (
                        <button
                          key={preset.dropPct}
                          type="button"
                          onClick={() => {
                            setRiskSimMode('drop-pct');
                            setCustomDropPct(String(preset.dropPct));
                            setCustomCutPrice(String(preset.cutPrice));
                          }}
                          className="group rounded-lg border border-slate-200 p-4 text-left transition-colors hover:border-rose-300 hover:bg-rose-50/40 dark:border-slate-800 dark:hover:border-rose-900/60 dark:hover:bg-rose-950/20"
                        >
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="inline-flex items-center gap-1.5 font-semibold text-slate-700 dark:text-slate-300">
                              <TrendingDown className="h-3.5 w-3.5 text-rose-600/80 dark:text-rose-400/80" />
                              <span>Cut Loss -{preset.dropPct}%</span>
                            </span>
                            <span className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                              {preset.ticksFromAvg} tick
                            </span>
                          </div>
                          <div className="mt-2 font-mono text-xl font-semibold tabular-nums text-slate-900 dark:text-white">
                            {formatRupiah(preset.cutPrice)}
                          </div>
                          <div className="mt-2 border-t border-slate-100 pt-2 font-mono text-xs tabular-nums dark:border-slate-800">
                            <div className="font-semibold text-rose-700 dark:text-rose-400">
                              {formatSignedRupiah(preset.netPnl)}
                            </div>
                            <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                              Net {formatPct(preset.netLossPct)} · Terima {formatRupiah(preset.netExit, true)}
                            </div>
                          </div>
                        </button>
                      ))}
                    </div>

                    {/* Custom Risk Simulator */}
                    <div className="mt-6 border-t border-slate-200 pt-5 dark:border-slate-800">
                      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                        <div>
                          <h4 className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-white">
                            <SlidersHorizontal className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" />
                            <span>Custom Risk Simulator</span>
                          </h4>
                          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                            Pilih simulasi berdasarkan persentase turun (% Drop) atau langsung masukkan harga cut (Target Price)
                          </p>
                        </div>

                        <div className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
                          <button
                            type="button"
                            onClick={() => setRiskSimMode('drop-pct')}
                            className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                              riskSimMode === 'drop-pct'
                                ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-700 dark:text-white'
                                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                            }`}
                          >
                            <Percent className="h-3.5 w-3.5" />
                            <span>% Drop</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setRiskSimMode('target-price');
                              if (blenderResult.customSim.price > 0) {
                                setCustomCutPrice(String(blenderResult.customSim.price));
                              }
                            }}
                            className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                              riskSimMode === 'target-price'
                                ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-700 dark:text-white'
                                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                            }`}
                          >
                            <Tag className="h-3.5 w-3.5" />
                            <span>Target Price</span>
                          </button>
                        </div>
                      </div>

                      <div className="mt-4 grid grid-cols-1 items-end gap-5 lg:grid-cols-12">
                        <div className="lg:col-span-4">
                          {riskSimMode === 'drop-pct' ? (
                            <div>
                              <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                                Persentase Turun (% Drop dari Weighted Avg)
                              </label>
                              <div className="relative">
                                <input
                                  type="number"
                                  min={0}
                                  max={99}
                                  step={0.5}
                                  value={customDropPct}
                                  onChange={(e) => setCustomDropPct(e.target.value)}
                                  className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-3 pr-9 font-mono text-sm tabular-nums text-slate-900 focus:border-[#5B21B6] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                                />
                                <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 font-mono text-xs text-slate-400">
                                  %
                                </span>
                              </div>
                            </div>
                          ) : (
                            <div>
                              <div className="mb-1.5 flex items-center justify-between gap-2">
                                <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                                  Target Harga Cut Loss (Rp)
                                </label>
                                {!blenderResult.customSim.isValidTick &&
                                  blenderResult.customSim.nearestTickPrice > 0 && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setCustomCutPrice(
                                          String(blenderResult.customSim.nearestTickPrice)
                                        )
                                      }
                                      className="text-[11px] font-medium text-[#5B21B6] hover:underline dark:text-violet-400"
                                    >
                                      Sesuaikan ke {formatRupiah(blenderResult.customSim.nearestTickPrice)}
                                    </button>
                                  )}
                              </div>
                              <IdxPriceInput
                                value={customCutPrice}
                                onChange={setCustomCutPrice}
                                ariaLabel="Target Harga Cut Loss"
                              />
                            </div>
                          )}
                        </div>

                        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4 lg:col-span-8">
                          <div>
                            <div className="text-xs text-slate-500 dark:text-slate-400">
                              Harga Cut IDX
                            </div>
                            <div className="mt-1 font-mono text-base font-semibold tabular-nums text-slate-900 dark:text-white">
                              {formatRupiah(blenderResult.customSim.price)}
                            </div>
                            <div className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                              {blenderResult.customSim.ticks > 0
                                ? `+${blenderResult.customSim.ticks}`
                                : blenderResult.customSim.ticks}{' '}
                              tick
                            </div>
                          </div>

                          <div>
                            <div className="text-xs text-slate-500 dark:text-slate-400">
                              Jarak dari Avg
                            </div>
                            <div className="mt-1 font-mono text-base font-semibold tabular-nums text-slate-900 dark:text-white">
                              {formatPct(blenderResult.customSim.priceDropPct)}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400">
                              Dari Weighted Avg
                            </div>
                          </div>

                          <div>
                            <div className="text-xs text-slate-500 dark:text-slate-400">
                              Estimasi Value Lost / P&L
                            </div>
                            <div
                              className={`mt-1 font-mono text-base font-semibold tabular-nums ${
                                blenderResult.customSim.netPnl >= 0
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : 'text-rose-700 dark:text-rose-400'
                              }`}
                            >
                              {formatSignedRupiah(blenderResult.customSim.netPnl)}
                            </div>
                            <div
                              className={`font-mono text-[11px] tabular-nums ${
                                blenderResult.customSim.netPct >= 0
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : 'text-rose-700 dark:text-rose-400'
                              }`}
                            >
                              Net {formatPct(blenderResult.customSim.netPct)}
                            </div>
                          </div>

                          <div>
                            <div className="text-xs text-slate-500 dark:text-slate-400">
                              Nilai Terima Bersih
                            </div>
                            <div className="mt-1 font-mono text-base font-semibold tabular-nums text-slate-900 dark:text-white">
                              {formatRupiah(blenderResult.customSim.netExit)}
                            </div>
                            <div className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                              Fee jual {formatRupiah(blenderResult.customSim.sellFee)}
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  </section>
                </div>
              )}
            </div>
          )}

          {/* SUB-MODE B: TARGET SIMULATOR */}
          {avgMode === 'target-simulator' && (
            <div className="space-y-6">
              {/* Row 1: Current Position & Target Plan */}
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                {/* Kotak 1: Current Position */}
                <section className="td-card-interactive flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
                  <div>
                    <div className="flex items-start gap-3 pb-4">
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                        <Briefcase className="h-4 w-4" />
                      </div>
                      <div>
                        <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                          Current Position
                        </h3>
                        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                          {tr(
                            'Masukkan harga rata-rata dan total nilai modal posisi saham saat ini',
                            'Enter your current average price and total position cost value'
                          )}
                        </p>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <div>
                        <label
                          htmlFor="ts-current-avg"
                          className="mb-1.5 inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-300"
                        >
                          <Tag className="h-3.5 w-3.5 text-slate-400" />
                          <span>Average Price (Rp)</span>
                        </label>
                        <IdxPriceInput
                          id="ts-current-avg"
                          value={tsCurrentAvgPrice}
                          onChange={setTsCurrentAvgPrice}
                          placeholder="4800"
                          ariaLabel="Average Price"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="ts-current-val"
                          className="mb-1.5 inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-300"
                        >
                          <Wallet className="h-3.5 w-3.5 text-slate-400" />
                          <span>Total Value (Rp)</span>
                        </label>
                        <input
                          id="ts-current-val"
                          type="text"
                          inputMode="numeric"
                          value={tsCurrentTotalValue}
                          onChange={(e) =>
                            setTsCurrentTotalValue(e.target.value.replace(/[^\d.,\s]/g, ''))
                          }
                          placeholder="14.400.000"
                          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm tabular-nums text-slate-900 focus:border-[#5B21B6] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-3.5 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
                    <span>{tr('Estimasi Kepemilikan Saat Ini', 'Estimated Current Holdings')}</span>
                    <span className="font-mono font-semibold tabular-nums text-slate-800 dark:text-slate-200">
                      {targetSimResult.currentLots.toLocaleString('id-ID', {
                        maximumFractionDigits: 2,
                      })}{' '}
                      lot ·{' '}
                      {Math.round(targetSimResult.currentShares).toLocaleString('id-ID')}{' '}
                      {tr('lbr', 'shs')}
                    </span>
                  </div>
                </section>

                {/* Kotak 2: Target Plan */}
                <section className="td-card-interactive flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
                  <div>
                    <div className="flex items-start justify-between gap-2 pb-4">
                      <div className="flex items-start gap-3">
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#5B21B6]/10 text-[#5B21B6] dark:bg-violet-500/15 dark:text-violet-400">
                          <Target className="h-4 w-4" />
                        </div>
                        <div>
                          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                            Target Plan
                          </h3>
                          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                            {tr(
                              'Tentukan budget tambahan (termasuk fee beli) dan target average yang diinginkan',
                              'Set your additional budget (incl. buy fee) and desired target average price'
                            )}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={resetTargetSimulator}
                        title="Reset simulasi"
                        className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        <span>Reset</span>
                      </button>
                    </div>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <div>
                        <label
                          htmlFor="ts-new-budget"
                          className="mb-1.5 inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-300"
                        >
                          <Coins className="h-3.5 w-3.5 text-slate-400" />
                          <span>New Budget (Rp)</span>
                        </label>
                        <input
                          id="ts-new-budget"
                          type="text"
                          inputMode="numeric"
                          value={tsNewBudget}
                          onChange={(e) =>
                            setTsNewBudget(e.target.value.replace(/[^\d.,\s]/g, ''))
                          }
                          placeholder="8.600.000"
                          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm tabular-nums text-slate-900 focus:border-[#5B21B6] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="ts-target-avg"
                          className="mb-1.5 inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-300"
                        >
                          <Crosshair className="h-3.5 w-3.5 text-slate-400" />
                          <span>Target Average Price (Rp)</span>
                        </label>
                        <IdxPriceInput
                          id="ts-target-avg"
                          value={tsTargetAvgPrice}
                          onChange={setTsTargetAvgPrice}
                          placeholder="4600"
                          ariaLabel="Target Average Price"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-3.5 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
                    <span>{tr('Perubahan Average Target', 'Target Average Delta')}</span>
                    <span className="font-mono font-semibold tabular-nums text-slate-800 dark:text-slate-200">
                      {formatSignedRupiah(Math.round(targetSimResult.targetDeltaRp))} (
                      {formatPct(targetSimResult.targetDeltaPct)}) · {tr('Fee beli', 'Buy fee')}{' '}
                      {brokerSettings.buyFeePct}%
                    </span>
                  </div>
                </section>
              </div>

              {/* Row 2: Dashboard Hasil */}
              <section className="td-card-interactive rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
                <div className="flex flex-wrap items-start justify-between gap-3 pb-5">
                  <div className="flex items-start gap-3">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400">
                      <BarChart3 className="h-4 w-4" />
                    </div>
                    <div>
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                        {tr('Dashboard Hasil', 'Simulation Results')}
                      </h3>
                      <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                        {tr(
                          "Rekomendasi harga antri beli sesuai fraksi JCI'S serta proyeksi kepemilikan setelah eksekusi",
                          "Recommended JCI'S tick-aligned buy price and projected holdings after execution"
                        )}
                      </p>
                    </div>
                  </div>
                  {targetSimResult.isValid && (
                    <div className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                      {tr('Avg akhir aktual:', 'Actual final avg:')}{' '}
                      <span className="font-semibold text-slate-900 dark:text-white">
                        Rp{' '}
                        {targetSimResult.actualResultingAvg.toLocaleString('id-ID', {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })}
                      </span>{' '}
                      · BEP Jual IDX:{' '}
                      <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                        {formatRupiah(targetSimResult.resultingBep)}
                      </span>
                    </div>
                  )}
                </div>

                {!targetSimResult.isValid ? (
                  <div className="flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50 p-4 text-xs leading-relaxed text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-300">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{targetSimResult.error}</span>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-6 border-t border-slate-200 pt-5 sm:grid-cols-2 lg:grid-cols-4 lg:gap-0 lg:divide-x lg:divide-slate-200 dark:border-slate-800 dark:lg:divide-slate-800">
                    {/* 1. Required Buy Price */}
                    <div className="lg:pr-6">
                      <div className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
                        <Crosshair className="h-3.5 w-3.5 text-[#5B21B6] dark:text-violet-400" />
                        <span>Required Buy Price</span>
                      </div>
                      <div className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-[#5B21B6] dark:text-violet-400">
                        {formatRupiah(targetSimResult.requiredBuyPrice)}
                      </div>
                      <div className="mt-1.5 font-mono text-xs tabular-nums text-slate-600 dark:text-slate-300">
                        Fraksi Rp {targetSimResult.requiredBuyTickSize} ·{' '}
                        {targetSimResult.ticksFromCurrentAvg > 0
                          ? `+${targetSimResult.ticksFromCurrentAvg}`
                          : targetSimResult.ticksFromCurrentAvg}{' '}
                        tick dari avg
                      </div>
                      <div className="mt-0.5 font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                        Eksak: Rp{' '}
                        {targetSimResult.rawRequiredBuyPrice.toLocaleString('id-ID', {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })}
                      </div>
                    </div>

                    {/* 2. Lots to Buy */}
                    <div className="lg:px-6">
                      <div className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
                        <ShoppingBag className="h-3.5 w-3.5 text-slate-400" />
                        <span>Lots to Buy</span>
                      </div>
                      <div className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-white">
                        {targetSimResult.lotsToBuy.toLocaleString('id-ID')} lot
                      </div>
                      <div className="mt-1.5 font-mono text-xs tabular-nums text-slate-600 dark:text-slate-300">
                        {targetSimResult.sharesToBuy.toLocaleString('id-ID')} lembar
                      </div>
                      <div className="mt-0.5 font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                        Terpakai {formatRupiah(targetSimResult.actualBuyTotal)} (fee{' '}
                        {formatRupiah(targetSimResult.actualBuyFee)})
                      </div>
                    </div>

                    {/* 3. New Total Lots */}
                    <div className="lg:px-6">
                      <div className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
                        <Layers className="h-3.5 w-3.5 text-slate-400" />
                        <span>New Total Lots</span>
                      </div>
                      <div className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-white">
                        {targetSimResult.newTotalLots.toLocaleString('id-ID', {
                          maximumFractionDigits: 2,
                        })}{' '}
                        lot
                      </div>
                      <div className="mt-1.5 font-mono text-xs tabular-nums text-slate-600 dark:text-slate-300">
                        {Math.round(targetSimResult.newTotalShares).toLocaleString('id-ID')} lembar
                      </div>
                      <div className="mt-0.5 font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                        {targetSimResult.currentLots.toLocaleString('id-ID', {
                          maximumFractionDigits: 2,
                        })}{' '}
                        lama + {targetSimResult.lotsToBuy.toLocaleString('id-ID')} baru
                      </div>
                    </div>

                    {/* 4. Total Value */}
                    <div className="lg:pl-6">
                      <div className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
                        <Wallet className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                        <span>Total Value</span>
                      </div>
                      <div className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-white">
                        {formatRupiah(targetSimResult.newTotalValue)}
                      </div>
                      <div className="mt-1.5 font-mono text-xs tabular-nums text-slate-600 dark:text-slate-300">
                        Sisa budget: {formatRupiah(targetSimResult.remainingBudget)}
                      </div>
                      <div className="mt-0.5 font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                        Modal awal {formatRupiah(Math.round(Number(tsCurrentTotalValue) || 0))} +
                        baru
                      </div>
                    </div>
                  </div>
                )}
              </section>
            </div>
          )}
      </div>
    </div>
  );
};
