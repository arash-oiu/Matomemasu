import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, Layers, Plus, Search, Tag, Trash2, X } from 'lucide-react';
import type {
  BrokerSettings,
  Emiten,
  PortfolioHolding,
  TradeAction,
  TradeOrderFill,
  TradePsychology,
  TradeRecord,
  TradeStrategy,
} from '../types';
import {
  formatPct,
  formatRupiah,
  getIdxTickSize,
  getWibCurrentTimeString,
  getWibTodayDateString,
  SHARES_PER_LOT,
  stepIdxPrice,
} from '../utils/portfolioEngine';
import {
  DEFAULT_TRADE_TAGS,
  REMOVED_LEGACY_TAGS,
  getTagBadgeClass,
  normalizeTag,
} from '../utils/tagStyles';
import { EmitenLogo } from './EmitenLogo';
import { useLanguage } from '../contexts/LanguageContext';

const STRATEGIES: TradeStrategy[] = [
  'Swing Trade',
  'BSJP',
  'Scalping',
  'Breakout',
  'Value Investing',
  'Dividend Play',
  'Average Down',
  'Trend Following',
];

const PSYCHOLOGIES: TradePsychology[] = [
  'Disiplin',
  'Sabar',
  'Percaya Diri',
  'FOMO',
  'Greed',
  'Fear',
  'Revenge Trade',
];

interface DraftOrderRow {
  id: string;
  lots: string;
  price: string;
  time: string;
}

function makeOrderRowId(): string {
  return `ord-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

interface TradeModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (trade: Omit<TradeRecord, 'id'>, existingId?: string) => void;
  emitens: Emiten[];
  holdings?: PortfolioHolding[];
  brokerSettings: BrokerSettings;
  editingTrade?: TradeRecord | null;
  presetTicker?: string;
  presetAction?: TradeAction;
  heldLotsByTicker: Record<string, number>;
  existingTags?: string[];
}

export const TradeModal: React.FC<TradeModalProps> = ({
  isOpen,
  onClose,
  onSave,
  emitens,
  holdings = [],
  brokerSettings,
  editingTrade,
  presetTicker,
  presetAction,
  heldLotsByTicker,
  existingTags = [],
}) => {
  const { tr } = useLanguage();
  const [tickerQuery, setTickerQuery] = useState('');
  const [selectedTicker, setSelectedTicker] = useState('');
  const [showDropdown, setShowDropdown] = useState(false);
  const [isFilteringSell, setIsFilteringSell] = useState(false);
  const dropdownRef = useRef<HTMLDivElement | null>(null);
  const [action, setAction] = useState<TradeAction>('BELI');
  const [date, setDate] = useState(getWibTodayDateString());
  const [time, setTime] = useState(getWibCurrentTimeString());
  const [orderRows, setOrderRows] = useState<DraftOrderRow[]>([
    { id: makeOrderRowId(), lots: '10', price: '', time: '' },
  ]);
  const [strategy, setStrategy] = useState<TradeStrategy>('Swing Trade');
  const [psychology, setPsychology] = useState<TradePsychology>('Disiplin');
  const [targetPrice, setTargetPrice] = useState('');
  const [stopLoss, setStopLoss] = useState('');
  const [tags, setTags] = useState<string[]>([]);
  const [tagInput, setTagInput] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!showDropdown) return;
    const handleOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setShowDropdown(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [showDropdown]);

  // Keep latest lookup data in refs so background price syncs NEVER wipe user form edits while modal is open
  const emitensRef = useRef(emitens);
  const holdingsRef = useRef(holdings);
  const heldLotsByTickerRef = useRef(heldLotsByTicker);
  emitensRef.current = emitens;
  holdingsRef.current = holdings;
  heldLotsByTickerRef.current = heldLotsByTicker;

  const editingTradeId = editingTrade?.id ?? null;

  useEffect(() => {
    if (!isOpen) return;
    setError('');
    setIsFilteringSell(false);
    setTagInput('');

    if (editingTrade) {
      setShowDropdown(false);
      setSelectedTicker(editingTrade.ticker);
      setTickerQuery(editingTrade.ticker);
      setAction(editingTrade.action);
      setDate(editingTrade.date);
      setTime(editingTrade.time);
      if (Array.isArray(editingTrade.orders) && editingTrade.orders.length > 0) {
        setOrderRows(
          editingTrade.orders.map((o) => ({
            id: o.id || makeOrderRowId(),
            lots: String(o.lots),
            price: String(o.price),
            time: o.time ?? '',
          }))
        );
      } else {
        setOrderRows([
          {
            id: makeOrderRowId(),
            lots: String(editingTrade.lots),
            price: String(editingTrade.price),
            time: '',
          },
        ]);
      }
      setStrategy(editingTrade.strategy);
      setPsychology(editingTrade.psychology);
      setTargetPrice(editingTrade.targetPrice ? String(editingTrade.targetPrice) : '');
      setStopLoss(editingTrade.stopLoss ? String(editingTrade.stopLoss) : '');
      setTags(editingTrade.tags ?? []);
      setNotes(editingTrade.notes);
    } else {
      const initialTicker = presetTicker?.toUpperCase() ?? '';
      const initialAction = presetAction ?? 'BELI';
      const currentHoldings = holdingsRef.current;
      const currentEmitens = emitensRef.current;
      const currentHeldLots = heldLotsByTickerRef.current;
      const matchedHolding = currentHoldings.find((h) => h.ticker === initialTicker);
      const matched = currentEmitens.find((e) => e.ticker === initialTicker);
      const defaultLots =
        initialAction === 'JUAL' &&
        initialTicker &&
        (matchedHolding?.lots ?? currentHeldLots[initialTicker])
          ? String(matchedHolding?.lots ?? currentHeldLots[initialTicker])
          : '10';
      const defaultPrice = matchedHolding
        ? String(matchedHolding.currentPrice)
        : matched
          ? String(matched.lastPrice)
          : '';
      setSelectedTicker(initialTicker);
      setTickerQuery(initialTicker);
      setAction(initialAction);
      setShowDropdown(initialAction === 'JUAL' && !initialTicker && currentHoldings.length > 0);
      setDate(getWibTodayDateString());
      setTime(getWibCurrentTimeString());
      setOrderRows([{ id: makeOrderRowId(), lots: defaultLots, price: defaultPrice, time: '' }]);
      setStrategy('Swing Trade');
      setPsychology('Disiplin');
      setTargetPrice('');
      setStopLoss('');
      setTags([]);
      setNotes('');
    }
    // Intentionally initialize ONLY when modal opens or switches target trade/preset
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, editingTradeId, presetTicker, presetAction]);

  const MAX_CUSTOM_TAGS = 15;

  const presetTagOptions = useMemo(() => {
    const combined: string[] = [];
    const seen = new Set<string>();
    for (const candidate of [...DEFAULT_TRADE_TAGS, ...existingTags]) {
      const clean = normalizeTag(candidate);
      const lower = clean.toLowerCase();
      if (!clean || seen.has(lower) || REMOVED_LEGACY_TAGS.has(lower)) continue;
      seen.add(lower);
      combined.push(clean);
    }
    return combined.slice(0, 24);
  }, [existingTags]);

  const handleAddTag = (raw: string) => {
    const clean = normalizeTag(raw);
    if (!clean) return;
    setTags((prev) => {
      if (prev.length >= MAX_CUSTOM_TAGS) return prev;
      if (prev.some((t) => t.toLowerCase() === clean.toLowerCase())) return prev;
      return [...prev, clean];
    });
    setTagInput('');
  };

  const handleToggleTag = (target: string) => {
    const clean = normalizeTag(target);
    if (!clean) return;
    setTags((prev) => {
      const exists = prev.some((t) => t.toLowerCase() === clean.toLowerCase());
      if (exists) {
        return prev.filter((t) => t.toLowerCase() !== clean.toLowerCase());
      }
      if (prev.length >= MAX_CUSTOM_TAGS) return prev;
      return [...prev, clean];
    });
  };

  const handleRemoveTag = (target: string) => {
    setTags((prev) => prev.filter((t) => t !== target));
  };

  const sortedHoldings = useMemo(
    () => [...holdings].sort((a, b) => b.marketValue - a.marketValue),
    [holdings]
  );

  const filteredHoldings = useMemo(() => {
    const q = tickerQuery.trim().toLowerCase();
    if (!isFilteringSell || !q) return sortedHoldings;
    return sortedHoldings.filter(
      (h) =>
        h.ticker.toLowerCase().includes(q) ||
        h.name.toLowerCase().includes(q) ||
        h.sector.toLowerCase().includes(q) ||
        h.group.toLowerCase().includes(q)
    );
  }, [sortedHoldings, tickerQuery, isFilteringSell]);

  const filteredEmitens = useMemo(() => {
    const q = tickerQuery.trim().toLowerCase();
    if (!q) return emitens.slice(0, 12);
    return emitens
      .filter(
        (e) =>
          e.ticker.toLowerCase().includes(q) ||
          e.name.toLowerCase().includes(q) ||
          e.sector.toLowerCase().includes(q) ||
          e.group.toLowerCase().includes(q)
      )
      .slice(0, 10);
  }, [emitens, tickerQuery]);

  const activeHolding = useMemo(
    () => holdings.find((h) => h.ticker === selectedTicker.toUpperCase()),
    [holdings, selectedTicker]
  );

  const activeEmiten = useMemo(
    () => emitens.find((e) => e.ticker === selectedTicker.toUpperCase()),
    [emitens, selectedTicker]
  );

  const parsedOrderRows = useMemo(
    () =>
      orderRows.map((row) => {
        const numericLots = Math.max(0, Number(row.lots) || 0);
        const numericPrice = Math.max(0, Number(row.price) || 0);
        return {
          ...row,
          numericLots,
          numericPrice,
          rowGross: Math.round(numericLots * SHARES_PER_LOT * numericPrice),
        };
      }),
    [orderRows]
  );

  const isMultiOrder = orderRows.length > 1;
  const totalLots = useMemo(
    () => parsedOrderRows.reduce((sum, r) => sum + r.numericLots, 0),
    [parsedOrderRows]
  );
  const totalShares = totalLots * SHARES_PER_LOT;
  const grossValue = useMemo(
    () => parsedOrderRows.reduce((sum, r) => sum + r.rowGross, 0),
    [parsedOrderRows]
  );
  const weightedAvgPrice = totalShares > 0 ? grossValue / totalShares : 0;
  const numericFeePct =
    editingTrade && editingTrade.action === action
      ? editingTrade.feePct
      : action === 'BELI'
        ? brokerSettings.buyFeePct
        : brokerSettings.sellFeePct;
  const feeAmount = Math.round(grossValue * (numericFeePct / 100));
  const netValue = action === 'BELI' ? grossValue + feeAmount : grossValue - feeAmount;
  const heldLots = activeHolding?.lots ?? heldLotsByTicker[selectedTicker.toUpperCase()] ?? 0;

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleUpdateOrderRow = (
    rowId: string,
    field: 'lots' | 'price' | 'time',
    value: string
  ) => {
    setOrderRows((prev) =>
      prev.map((row) => (row.id === rowId ? { ...row, [field]: value } : row))
    );
  };

  const handleAddOrderRow = () => {
    setOrderRows((prev) => {
      const last = prev[prev.length - 1];
      const fallbackPrice =
        last?.price ||
        (activeHolding ? String(activeHolding.currentPrice) : '') ||
        (activeEmiten ? String(activeEmiten.lastPrice) : '');
      const usedLots = prev.reduce((s, r) => s + Math.max(0, Number(r.lots) || 0), 0);
      const remainingSellLots =
        action === 'JUAL' && heldLots > usedLots ? String(heldLots - usedLots) : '';
      return [
        ...prev,
        {
          id: makeOrderRowId(),
          lots: remainingSellLots,
          price: fallbackPrice,
          time: '',
        },
      ];
    });
  };

  const handleRemoveOrderRow = (rowId: string) => {
    setOrderRows((prev) => (prev.length <= 1 ? prev : prev.filter((r) => r.id !== rowId)));
  };

  const handleSelectEmiten = (emiten: Emiten) => {
    setSelectedTicker(emiten.ticker);
    setTickerQuery(emiten.ticker);
    if (!editingTrade) {
      setOrderRows((prev) =>
        prev.map((row, idx) =>
          prev.length === 1 || (idx === 0 && !row.price)
            ? { ...row, price: String(emiten.lastPrice) }
            : row
        )
      );
    }
    setShowDropdown(false);
    setIsFilteringSell(false);
  };

  const handleSelectHolding = (holding: PortfolioHolding) => {
    setSelectedTicker(holding.ticker);
    setTickerQuery(holding.ticker);
    if (!editingTrade) {
      setOrderRows((prev) =>
        prev.length === 1
          ? [{ ...prev[0], lots: String(holding.lots), price: String(holding.currentPrice) }]
          : prev.map((row) => (row.price ? row : { ...row, price: String(holding.currentPrice) }))
      );
    }
    setShowDropdown(false);
    setIsFilteringSell(false);
  };

  const handleActionSwitch = (nextAction: TradeAction) => {
    setAction(nextAction);
    setIsFilteringSell(false);
    if (nextAction === 'JUAL' && !editingTrade) {
      const currentHeld = holdings.find((h) => h.ticker === selectedTicker.toUpperCase());
      if (currentHeld) {
        setOrderRows((prev) =>
          prev.length === 1
            ? [
                {
                  ...prev[0],
                  lots: String(currentHeld.lots),
                  price: String(currentHeld.currentPrice),
                },
              ]
            : prev
        );
      } else {
        setSelectedTicker('');
        setTickerQuery('');
        setOrderRows((prev) =>
          prev.length === 1 ? [{ ...prev[0], price: '' }] : prev
        );
        if (holdings.length > 0) {
          setShowDropdown(true);
        }
      }
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTicker = (selectedTicker || tickerQuery).trim().toUpperCase();
    if (!/^[A-Z]{4}$/.test(cleanTicker)) {
      setError('Kode emiten harus terdiri dari 4 huruf kapital (contoh: BBCA, BBRI).');
      return;
    }

    const validatedOrders: TradeOrderFill[] = [];
    for (let idx = 0; idx < parsedOrderRows.length; idx++) {
      const row = parsedOrderRows[idx];
      const prefix = isMultiOrder ? `Order #${idx + 1}: ` : '';
      if (row.numericLots <= 0 || !Number.isInteger(row.numericLots)) {
        setError(`${prefix}Jumlah lot harus berupa bilangan bulat lebih dari 0.`);
        return;
      }
      if (row.numericPrice <= 0) {
        setError(`${prefix}Harga eksekusi harus lebih dari Rp 0.`);
        return;
      }
      validatedOrders.push({
        id: row.id || makeOrderRowId(),
        lots: row.numericLots,
        price: Math.round(row.numericPrice),
        ...(row.time.trim() ? { time: row.time.trim() } : {}),
      });
    }

    const finalTotalLots = validatedOrders.reduce((s, o) => s + o.lots, 0);
    const finalGross = validatedOrders.reduce(
      (s, o) => s + o.lots * SHARES_PER_LOT * o.price,
      0
    );
    const finalPrice =
      validatedOrders.length > 1
        ? Number((finalGross / (finalTotalLots * SHARES_PER_LOT)).toFixed(2))
        : validatedOrders[0].price;

    const pendingTag = normalizeTag(tagInput);
    const finalTags =
      pendingTag &&
      tags.length < MAX_CUSTOM_TAGS &&
      !tags.some((t) => t.toLowerCase() === pendingTag.toLowerCase())
        ? [...tags, pendingTag]
        : tags;

    onSave(
      {
        date,
        time: time || '09:30',
        ticker: cleanTicker,
        action,
        lots: finalTotalLots,
        price: finalPrice,
        orders: validatedOrders.length > 1 ? validatedOrders : undefined,
        feePct: numericFeePct,
        strategy,
        psychology,
        tags: finalTags,
        targetPrice: targetPrice ? Math.round(Number(targetPrice)) : undefined,
        stopLoss: stopLoss ? Math.round(Number(stopLoss)) : undefined,
        notes: notes.trim(),
      },
      editingTrade?.id
    );
    onClose();
  };

  return (
    <div
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="trade-modal-title"
    >
      <div className="w-full max-w-2xl max-h-[92vh] overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-xl dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4 dark:border-slate-800">
          <div>
            <h2
              id="trade-modal-title"
              className="text-base font-semibold text-slate-900 dark:text-slate-100"
            >
              {editingTrade ? 'Edit Catatan Transaksi' : 'Catat Transaksi Saham'}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              1 Lot JCI&apos;S = 100 lembar · Kalkulasi average & P&L otomatis
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
            aria-label="Tutup modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate className="space-y-5 p-6">
          {/* Action Segmented Control */}
          <div className="grid grid-cols-2 gap-2 rounded-lg bg-slate-100 p-1 dark:bg-slate-800/80">
            <button
              type="button"
              onClick={() => handleActionSwitch('BELI')}
              className={`rounded-md py-2 text-sm font-semibold transition-colors ${
                action === 'BELI'
                  ? 'bg-emerald-700 text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
              }`}
            >
              BELI (Buy)
            </button>
            <button
              type="button"
              onClick={() => handleActionSwitch('JUAL')}
              className={`rounded-md py-2 text-sm font-semibold transition-colors ${
                action === 'JUAL'
                  ? 'bg-rose-700 text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
              }`}
            >
              JUAL (Sell)
            </button>
          </div>

          {/* Emiten Autocomplete + Date/Time */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-12">
            <div className="relative sm:col-span-6" ref={dropdownRef}>
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  {action === 'JUAL'
                    ? tr('Kode Emiten (Portofolio Aktif)', 'Stock Ticker (Active Portfolio)')
                    : tr("Kode Emiten (JCI'S)", "Stock Ticker (JCI'S)")}
                </label>
                {action === 'JUAL' && (
                  <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                    {holdings.length} {tr('posisi aktif', 'active')}
                  </span>
                )}
              </div>
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={tickerQuery}
                  onFocus={() => {
                    if (action === 'JUAL') setIsFilteringSell(false);
                    setShowDropdown(true);
                  }}
                  onClick={() => {
                    if (action === 'JUAL') setIsFilteringSell(false);
                    setShowDropdown(true);
                  }}
                  onChange={(e) => {
                    const val = e.target.value.toUpperCase();
                    setTickerQuery(val);
                    setSelectedTicker(val);
                    if (action === 'JUAL') setIsFilteringSell(true);
                    setShowDropdown(true);
                  }}
                  placeholder={
                    action === 'JUAL'
                      ? tr('Pilih emiten aktif dari portofolio...', 'Select active holding to sell...')
                      : tr('Cari kode (BBCA, ADRO, BREN...)', 'Search ticker (BBCA, ADRO, BREN...)')
                  }
                  maxLength={24}
                  className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-8 font-mono text-sm font-medium text-slate-900 focus:border-[#5B21B6] focus:outline-none focus:ring-2 focus:ring-[#5B21B6]/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
                {action === 'JUAL' && (
                  <button
                    type="button"
                    tabIndex={-1}
                    onClick={() => {
                      setIsFilteringSell(false);
                      setShowDropdown((prev) => !prev);
                    }}
                    aria-label={tr('Tampilkan daftar posisi aktif', 'Toggle active holdings list')}
                    className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                  >
                    <ChevronDown
                      className={`h-4 w-4 transition-transform ${showDropdown ? 'rotate-180' : ''}`}
                    />
                  </button>
                )}
              </div>

              {showDropdown && (
                <div className="absolute left-0 right-0 z-20 mt-1 max-h-64 overflow-y-auto rounded-lg border border-slate-200 bg-white shadow-lg dark:border-slate-700 dark:bg-slate-900">
                  {action === 'JUAL' ? (
                    <>
                      <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-100 bg-slate-50/95 px-3 py-1.5 text-[11px] font-medium text-slate-500 backdrop-blur-xs dark:border-slate-800 dark:bg-slate-950/95 dark:text-slate-400">
                        <span>{tr('Portofolio Aktif', 'Active Portfolio')}</span>
                        <span className="font-mono tabular-nums">
                          {filteredHoldings.length} {tr('emiten', 'stocks')}
                        </span>
                      </div>
                      {filteredHoldings.length > 0 ? (
                        filteredHoldings.map((h) => {
                          const isSelected = h.ticker === selectedTicker.toUpperCase();
                          const isProfit = h.unrealizedPnl >= 0;
                          return (
                            <button
                              key={h.ticker}
                              type="button"
                              onClick={() => handleSelectHolding(h)}
                              className={`flex w-full items-center justify-between gap-2 border-b border-slate-100/80 px-3 py-2.5 text-left text-xs transition-colors last:border-b-0 hover:bg-slate-50 dark:border-slate-800/70 dark:hover:bg-slate-800/80 ${
                                isSelected ? 'bg-[#5B21B6]/[0.06] dark:bg-violet-500/10' : ''
                              }`}
                            >
                              <div className="flex min-w-0 items-center gap-2.5">
                                <EmitenLogo ticker={h.ticker} name={h.name} size="sm" />
                                <div className="min-w-0">
                                  <div className="flex items-center gap-1.5">
                                    <span className="font-mono font-semibold text-slate-900 dark:text-white">
                                      {h.ticker}
                                    </span>
                                    <span className="truncate text-slate-500 dark:text-slate-400">
                                      {h.name}
                                    </span>
                                  </div>
                                  <div className="mt-0.5 flex flex-wrap items-center gap-x-2 font-mono text-[11px] tabular-nums text-slate-600 dark:text-slate-300">
                                    <span className="font-semibold text-slate-900 dark:text-slate-100">
                                      {h.lots.toLocaleString('id-ID')} lot
                                    </span>
                                    <span className="text-slate-300 dark:text-slate-600">·</span>
                                    <span>Avg {formatRupiah(h.avgPrice)}</span>
                                  </div>
                                </div>
                              </div>
                              <div className="shrink-0 text-right font-mono tabular-nums">
                                <div className="font-medium text-slate-800 dark:text-slate-200">
                                  {formatRupiah(h.currentPrice)}
                                </div>
                                <div
                                  className={`text-[11px] font-medium ${
                                    isProfit
                                      ? 'text-emerald-700 dark:text-emerald-400'
                                      : 'text-rose-700 dark:text-rose-400'
                                  }`}
                                >
                                  {formatPct(h.unrealizedPnlPct)}
                                </div>
                              </div>
                            </button>
                          );
                        })
                      ) : (
                        <div className="px-3 py-3 text-xs text-slate-500 dark:text-slate-400">
                          {holdings.length === 0
                            ? tr(
                                'Belum ada posisi saham aktif di portofolio. Ketik 4 huruf kode emiten jika ingin mencatat manual.',
                                'No active holdings in portfolio yet. Type a 4-letter ticker to log manually.'
                              )
                            : tr(
                                'Emiten tersebut tidak ditemukan di portofolio aktif.',
                                'No matching stock found in active portfolio.'
                              )}
                        </div>
                      )}
                    </>
                  ) : filteredEmitens.length > 0 ? (
                    filteredEmitens.map((em) => (
                      <button
                        key={em.ticker}
                        type="button"
                        onClick={() => handleSelectEmiten(em)}
                        className="flex w-full items-center justify-between px-3 py-2 text-left text-xs transition-colors hover:bg-slate-50 dark:hover:bg-slate-800"
                      >
                        <div className="flex min-w-0 items-center gap-2.5 pr-2">
                          <EmitenLogo ticker={em.ticker} name={em.name} size="sm" />
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                                {em.ticker}
                              </span>
                              <span className="truncate text-slate-600 dark:text-slate-300">
                                {em.name}
                              </span>
                            </div>
                            <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                              {em.sector} · {em.group}
                            </div>
                          </div>
                        </div>
                        <span className="shrink-0 font-mono font-medium tabular-nums text-slate-700 dark:text-slate-200">
                          {formatRupiah(em.lastPrice)}
                        </span>
                      </button>
                    ))
                  ) : (
                    <div className="px-3 py-2.5 text-xs text-slate-500 dark:text-slate-400">
                      Emiten tidak ditemukan di database. Ketik 4 huruf kode emiten untuk tetap mencatat.
                    </div>
                  )}
                </div>
              )}

              {action === 'JUAL' && activeHolding ? (
                <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-600 dark:text-slate-300">
                  <EmitenLogo ticker={activeHolding.ticker} name={activeHolding.name} size="sm" />
                  <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
                    {activeHolding.lots.toLocaleString('id-ID')} lot
                  </span>
                  <span className="text-slate-300 dark:text-slate-600">·</span>
                  <span className="font-mono tabular-nums">
                    Avg <strong className="text-slate-900 dark:text-white">{formatRupiah(activeHolding.avgPrice)}</strong>
                  </span>
                  <span className="text-slate-300 dark:text-slate-600">·</span>
                  <span className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                    Last {formatRupiah(activeHolding.currentPrice)}
                  </span>
                </div>
              ) : activeEmiten ? (
                <div className="mt-2 flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <EmitenLogo ticker={activeEmiten.ticker} name={activeEmiten.name} size="sm" />
                  <span className="truncate">
                    {activeEmiten.name} · {activeEmiten.sector} · {activeEmiten.group}
                  </span>
                </div>
              ) : null}
            </div>

            <div className="sm:col-span-3">
              <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Tanggal
              </label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                required
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 focus:border-[#5B21B6] focus:outline-none focus:ring-2 focus:ring-[#5B21B6]/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>

            <div className="sm:col-span-3">
              <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Waktu (WIB)
              </label>
              <input
                type="time"
                value={time}
                onChange={(e) => setTime(e.target.value)}
                required
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 focus:border-[#5B21B6] focus:outline-none focus:ring-2 focus:ring-[#5B21B6]/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>
          </div>

          {/* Lots & Price — Single Order OR Multi-Order Fills on the Same Day */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                  {isMultiOrder
                    ? tr(
                        `Daftar Order ${action} (${orderRows.length} order)`,
                        `${action} Order Fills (${orderRows.length} orders)`
                      )
                    : tr('Detail Lot & Harga Eksekusi', 'Lot & Execution Price')}
                </span>
                {action === 'JUAL' && heldLots > 0 && isMultiOrder && (
                  <span
                    className={`font-mono text-[11px] tabular-nums ${
                      totalLots > heldLots
                        ? 'font-semibold text-amber-600 dark:text-amber-400'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    ({totalLots}/{heldLots} lot)
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={handleAddOrderRow}
                className="inline-flex items-center gap-1 rounded-md border border-[#5B21B6]/35 bg-[#5B21B6]/8 px-2.5 py-1 text-[11px] font-semibold text-[#5B21B6] transition-colors hover:bg-[#5B21B6]/15 dark:border-violet-400/40 dark:bg-violet-400/12 dark:text-violet-300 dark:hover:bg-violet-400/20"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>{tr('Tambah Order', 'Add Order')}</span>
              </button>
            </div>

            {!isMultiOrder ? (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <div className="mb-1.5 flex items-center justify-between">
                    <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                      Jumlah Lot
                    </label>
                    {action === 'JUAL' && heldLots > 0 && (
                      <button
                        type="button"
                        onClick={() => handleUpdateOrderRow(orderRows[0].id, 'lots', String(heldLots))}
                        className="text-xs font-medium text-[#5B21B6] hover:underline dark:text-violet-400"
                      >
                        Maks: {heldLots} lot
                      </button>
                    )}
                  </div>
                  <input
                    type="number"
                    min={1}
                    step={1}
                    value={orderRows[0]?.lots ?? ''}
                    onChange={(e) => handleUpdateOrderRow(orderRows[0].id, 'lots', e.target.value)}
                    required
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm tabular-nums text-slate-900 focus:border-[#5B21B6] focus:outline-none focus:ring-2 focus:ring-[#5B21B6]/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                  <div className="mt-1 font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                    {totalShares.toLocaleString('id-ID')} lembar
                  </div>
                </div>

                <div>
                  <div className="mb-1.5 flex items-center justify-between">
                    <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                      Harga Eksekusi (Rp)
                    </label>
                    {parsedOrderRows[0]?.numericPrice > 0 && (
                      <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                        Fraksi Rp {getIdxTickSize(parsedOrderRows[0].numericPrice)}
                      </span>
                    )}
                  </div>
                  <input
                    type="number"
                    inputMode="numeric"
                    min={1}
                    step="any"
                    value={orderRows[0]?.price ?? ''}
                    onChange={(e) => handleUpdateOrderRow(orderRows[0].id, 'price', e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'ArrowUp') {
                        e.preventDefault();
                        handleUpdateOrderRow(
                          orderRows[0].id,
                          'price',
                          String(stepIdxPrice(Number(orderRows[0]?.price) || 0, 1))
                        );
                      } else if (e.key === 'ArrowDown') {
                        e.preventDefault();
                        handleUpdateOrderRow(
                          orderRows[0].id,
                          'price',
                          String(stepIdxPrice(Number(orderRows[0]?.price) || 0, -1))
                        );
                      }
                    }}
                    placeholder="Contoh: 9850"
                    required
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm tabular-nums text-slate-900 focus:border-[#5B21B6] focus:outline-none focus:ring-2 focus:ring-[#5B21B6]/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
              </div>
            ) : (
              <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-950/60">
                <div className="hidden grid-cols-12 gap-2 px-1 text-[11px] font-medium text-slate-500 sm:grid dark:text-slate-400">
                  <div className="col-span-1">#</div>
                  <div className="col-span-3">Lot</div>
                  <div className="col-span-4">Harga (Rp)</div>
                  <div className="col-span-3">Jam (Opsional)</div>
                  <div className="col-span-1 text-right" />
                </div>

                {parsedOrderRows.map((row, idx) => (
                  <div
                    key={row.id}
                    className="rounded-lg border border-slate-200/90 bg-white p-2.5 dark:border-slate-800 dark:bg-slate-900"
                  >
                    <div className="grid grid-cols-12 items-center gap-2">
                      <div className="col-span-2 sm:col-span-1">
                        <span className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-slate-100 font-mono text-[11px] font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                          {idx + 1}
                        </span>
                      </div>
                      <div className="col-span-5 sm:col-span-3">
                        <input
                          type="number"
                          min={1}
                          step={1}
                          value={row.lots}
                          onChange={(e) => handleUpdateOrderRow(row.id, 'lots', e.target.value)}
                          placeholder="Lot"
                          aria-label={`Order ${idx + 1} Lot`}
                          className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs tabular-nums text-slate-900 focus:border-[#5B21B6] focus:outline-none focus:ring-2 focus:ring-[#5B21B6]/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                        />
                      </div>
                      <div className="col-span-5 sm:col-span-4">
                        <input
                          type="number"
                          inputMode="numeric"
                          min={1}
                          step="any"
                          value={row.price}
                          onChange={(e) => handleUpdateOrderRow(row.id, 'price', e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'ArrowUp') {
                              e.preventDefault();
                              handleUpdateOrderRow(
                                row.id,
                                'price',
                                String(stepIdxPrice(Number(row.price) || 0, 1))
                              );
                            } else if (e.key === 'ArrowDown') {
                              e.preventDefault();
                              handleUpdateOrderRow(
                                row.id,
                                'price',
                                String(stepIdxPrice(Number(row.price) || 0, -1))
                              );
                            }
                          }}
                          placeholder="Harga Rp"
                          aria-label={`Order ${idx + 1} Harga`}
                          className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs tabular-nums text-slate-900 focus:border-[#5B21B6] focus:outline-none focus:ring-2 focus:ring-[#5B21B6]/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                        />
                      </div>
                      <div className="col-span-10 sm:col-span-3">
                        <input
                          type="time"
                          value={row.time}
                          onChange={(e) => handleUpdateOrderRow(row.id, 'time', e.target.value)}
                          aria-label={`Order ${idx + 1} Jam`}
                          className="w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 font-mono text-xs text-slate-900 focus:border-[#5B21B6] focus:outline-none focus:ring-2 focus:ring-[#5B21B6]/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                        />
                      </div>
                      <div className="col-span-2 flex justify-end sm:col-span-1">
                        <button
                          type="button"
                          onClick={() => handleRemoveOrderRow(row.id)}
                          title={tr('Hapus baris order ini', 'Remove this order row')}
                          aria-label={tr(`Hapus order #${idx + 1}`, `Remove order #${idx + 1}`)}
                          className="flex h-7 w-7 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/50 dark:hover:text-rose-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                    <div className="mt-1.5 flex items-center justify-between px-0.5 font-mono text-[10px] tabular-nums text-slate-500 dark:text-slate-400">
                      <span>
                        {row.numericPrice > 0
                          ? `Fraksi Rp ${getIdxTickSize(row.numericPrice)}`
                          : tr('Masukkan harga', 'Enter price')}
                      </span>
                      <span>
                        {(row.numericLots * SHARES_PER_LOT).toLocaleString('id-ID')} lbr ·{' '}
                        <strong className="text-slate-700 dark:text-slate-200">
                          {formatRupiah(row.rowGross)}
                        </strong>
                      </span>
                    </div>
                  </div>
                ))}

                {/* Multi-Order Weighted Average Summary */}
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#5B21B6]/20 bg-[#5B21B6]/[0.05] px-3 py-2 text-xs dark:border-violet-400/25 dark:bg-violet-400/10">
                  <div className="inline-flex items-center gap-1.5 font-medium text-slate-700 dark:text-slate-200">
                    <Layers className="h-3.5 w-3.5 text-[#5B21B6] dark:text-violet-400" />
                    <span>
                      Total:{' '}
                      <strong className="font-mono tabular-nums text-slate-900 dark:text-white">
                        {totalLots.toLocaleString('id-ID')} lot
                      </strong>{' '}
                      <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                        ({totalShares.toLocaleString('id-ID')} lbr)
                      </span>
                    </span>
                  </div>
                  <div className="font-mono tabular-nums text-slate-700 dark:text-slate-200">
                    {tr('Harga Rata-Rata:', 'Weighted Avg:')}{' '}
                    <strong className="text-[#5B21B6] dark:text-violet-300">
                      {weightedAvgPrice > 0
                        ? `Rp ${weightedAvgPrice.toLocaleString('id-ID', {
                            maximumFractionDigits: 2,
                          })}`
                        : 'Rp 0'}
                    </strong>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Live Calculation Strip */}
          <div className="flex flex-wrap items-center justify-between gap-4 border-y border-slate-200 py-3 dark:border-slate-800">
            <div>
              <div className="text-xs text-slate-500 dark:text-slate-400">Nilai Bruto</div>
              <div className="font-mono text-sm font-medium tabular-nums text-slate-800 dark:text-slate-200">
                {formatRupiah(grossValue)}
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500 dark:text-slate-400">
                Biaya Sekuritas ({numericFeePct}%)
              </div>
              <div className="font-mono text-sm font-medium tabular-nums text-slate-800 dark:text-slate-200">
                {formatRupiah(feeAmount)}
              </div>
            </div>
            <div className="text-right">
              <div className="text-xs text-slate-500 dark:text-slate-400">
                {action === 'BELI' ? 'Total Bayar Bersih' : 'Total Terima Bersih'}
              </div>
              <div className="font-mono text-base font-semibold tabular-nums text-slate-900 dark:text-white">
                {formatRupiah(netValue)}
              </div>
            </div>
          </div>

          {/* Strategy, Psychology, Optional Plan */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Strategi / Setup
              </label>
              <select
                value={strategy}
                onChange={(e) => setStrategy(e.target.value as TradeStrategy)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#5B21B6] focus:outline-none focus:ring-2 focus:ring-[#5B21B6]/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              >
                {STRATEGIES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Psikologi Eksekusi
              </label>
              <select
                value={psychology}
                onChange={(e) => setPsychology(e.target.value as TradePsychology)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#5B21B6] focus:outline-none focus:ring-2 focus:ring-[#5B21B6]/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              >
                {PSYCHOLOGIES.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {action === 'BELI' && (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Target Jual / TP (Opsional, Rp)
                </label>
                <input
                  type="number"
                  inputMode="numeric"
                  min={0}
                  step="any"
                  value={targetPrice}
                  onChange={(e) => setTargetPrice(e.target.value)}
                  placeholder="Contoh: 10500"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm tabular-nums text-slate-900 focus:border-[#5B21B6] focus:outline-none focus:ring-2 focus:ring-[#5B21B6]/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Batas Risiko / Stop Loss (Opsional, Rp)
                </label>
                <input
                  type="number"
                  inputMode="numeric"
                  min={0}
                  step="any"
                  value={stopLoss}
                  onChange={(e) => setStopLoss(e.target.value)}
                  placeholder="Contoh: 9200"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm tabular-nums text-slate-900 focus:border-[#5B21B6] focus:outline-none focus:ring-2 focus:ring-[#5B21B6]/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>
            </div>
          )}

          {/* Custom Tags (Multi-Select Presets + Free Custom Input) */}
          <div>
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-300">
                <Tag className="h-3.5 w-3.5 text-slate-400" />
                <span>{tr('Tag Custom (Opsional)', 'Custom Tags (Optional)')}</span>
              </label>
              <span className="font-mono text-[11px] text-slate-400">
                {tags.length}/{MAX_CUSTOM_TAGS}
              </span>
            </div>

            {/* Selectable multi-select preset options */}
            <div className="mb-2 flex flex-wrap items-center gap-1.5">
              {presetTagOptions.map((preset) => {
                const isSelected = tags.some((t) => t.toLowerCase() === preset.toLowerCase());
                return (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => handleToggleTag(preset)}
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

            {/* Any extra custom tags added by user that aren't in presetTagOptions */}
            {tags.filter(
              (tag) => !presetTagOptions.some((p) => p.toLowerCase() === tag.toLowerCase())
            ).length > 0 && (
              <div className="mb-2 flex flex-wrap items-center gap-1.5">
                {tags
                  .filter(
                    (tag) => !presetTagOptions.some((p) => p.toLowerCase() === tag.toLowerCase())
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
                        onClick={() => handleRemoveTag(tag)}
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
                value={tagInput}
                onChange={(e) => setTagInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ',') {
                    e.preventDefault();
                    handleAddTag(tagInput);
                  } else if (e.key === 'Backspace' && !tagInput && tags.length > 0) {
                    handleRemoveTag(tags[tags.length - 1]);
                  }
                }}
                placeholder={tr(
                  'Tambah tag sendiri (misal: Breakout, Katalis) lalu Enter...',
                  'Add your own custom tag & press Enter...'
                )}
                maxLength={24}
                disabled={tags.length >= MAX_CUSTOM_TAGS}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-[#5B21B6] focus:outline-none focus:ring-2 focus:ring-[#5B21B6]/20 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
              <button
                type="button"
                onClick={() => handleAddTag(tagInput)}
                disabled={!normalizeTag(tagInput) || tags.length >= MAX_CUSTOM_TAGS}
                className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>{tr('Tambah', 'Add')}</span>
              </button>
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Catatan & Evaluasi Jurnal
            </label>
            <textarea
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Alasan masuk/keluar, konfirmasi volume, broker summary, atau pelajaran trading..."
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#5B21B6] focus:outline-none focus:ring-2 focus:ring-[#5B21B6]/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>

          {error && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300">
              {error}
            </div>
          )}

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              Batal
            </button>
            <button
              type="submit"
              className="rounded-lg bg-[#5B21B6] px-5 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#4C1D95]"
            >
              {editingTrade ? 'Simpan Perubahan' : 'Simpan ke Jurnal'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
