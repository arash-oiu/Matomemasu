import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Calendar,
  Check,
  Edit3,
  Plus,
  Receipt,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import type {
  AutoStampDutyConfig,
  AutoStampDutyMode,
  EquityAdjustment,
  EquityAdjustmentType,
  ExpenseCategory,
} from '../types';
import {
  formatRupiah,
  formatSignedRupiah,
  getWibCurrentTimeString,
  getWibTodayDateString,
  type PortfolioSummary,
} from '../utils/portfolioEngine';
import { useLanguage } from '../contexts/LanguageContext';

interface AdjustmentsViewProps {
  summary: PortfolioSummary;
  adjustments: EquityAdjustment[];
  autoStampDuty: AutoStampDutyConfig;
  hideAmounts?: boolean;
  onSaveAdjustment: (
    data: Omit<EquityAdjustment, 'id'>,
    existingId?: string
  ) => void;
  onDeleteAdjustment: (id: string) => void;
  onUpdateAutoStampDuty: (config: AutoStampDutyConfig) => void;
  onUpdateInitialCapital: (newInitialCapital: number) => void;
  onResetAdjustmentsOnly: () => void;
  onResetEquityToAmount: (newInitialCapital: number) => void;
  onResetAllAdjustmentsAndRules: () => void;
}

type HistoryFilter = 'ALL' | 'DEPOSIT' | 'WITHDRAW' | 'EXPENSE' | 'AUTO_STAMP';

interface UnifiedHistoryRow {
  id: string;
  date: string;
  time: string;
  kind: 'DEPOSIT' | 'WITHDRAW' | 'EXPENSE' | 'AUTO_STAMP';
  category: string;
  notes: string;
  amount: number;
  isAuto: boolean;
  raw?: EquityAdjustment;
}

const EXPENSE_CATEGORIES: ExpenseCategory[] = [
  'Bea Materai',
  'Biaya RDN / Bank',
  'Biaya Transfer',
  'Pajak / Administrasi',
  'Biaya Lainnya',
];

const CASH_PRESETS = [
  { label: 'Rp 1 Jt', value: 1_000_000 },
  { label: 'Rp 5 Jt', value: 5_000_000 },
  { label: 'Rp 10 Jt', value: 10_000_000 },
  { label: 'Rp 25 Jt', value: 25_000_000 },
  { label: 'Rp 50 Jt', value: 50_000_000 },
];

const EXPENSE_PRESETS: Array<{
  label: string;
  amount: number;
  category: ExpenseCategory;
  note: string;
}> = [
  {
    label: 'Bea Materai Rp 10.000',
    amount: 10_000,
    category: 'Bea Materai',
    note: 'Bea materai dokumen transaksi saham',
  },
  {
    label: 'Transfer Rp 2.500',
    amount: 2_500,
    category: 'Biaya Transfer',
    note: 'Biaya transfer dana RDN',
  },
  {
    label: 'Admin RDN Rp 5.000',
    amount: 5_000,
    category: 'Biaya RDN / Bank',
    note: 'Biaya administrasi bulanan RDN',
  },
];

const THRESHOLD_PRESETS = [
  { label: 'Rp 5 Jt', value: 5_000_000 },
  { label: 'Rp 10 Jt', value: 10_000_000 },
  { label: 'Rp 25 Jt', value: 25_000_000 },
  { label: 'Rp 50 Jt', value: 50_000_000 },
];

const MASKED_MONEY = 'Rp ••••••';

export const AdjustmentsView: React.FC<AdjustmentsViewProps> = ({
  summary,
  adjustments,
  autoStampDuty,
  hideAmounts = false,
  onSaveAdjustment,
  onDeleteAdjustment,
  onUpdateAutoStampDuty,
  onUpdateInitialCapital,
  onResetAdjustmentsOnly,
  onResetEquityToAmount,
  onResetAllAdjustmentsAndRules,
}) => {
  const { tr } = useLanguage();

  const displayMoney = (val: number, compact = false) =>
    hideAmounts ? MASKED_MONEY : formatRupiah(val, compact);
  const displaySignedMoney = (val: number, compact = false) =>
    hideAmounts ? MASKED_MONEY : formatSignedRupiah(val, compact);

  // Adjustment entry form state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formType, setFormType] = useState<EquityAdjustmentType>('DEPOSIT');
  const [amountInput, setAmountInput] = useState('');
  const [category, setCategory] = useState<string>('Top Up RDN');
  const [date, setDate] = useState(() => getWibTodayDateString());
  const [time, setTime] = useState(() => getWibCurrentTimeString());
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState('');

  // Auto Stamp Duty rule form state
  const [stampEnabled, setStampEnabled] = useState(autoStampDuty.enabled);
  const [stampFeeInput, setStampFeeInput] = useState(String(autoStampDuty.feeAmount));
  const [stampThresholdInput, setStampThresholdInput] = useState(
    String(autoStampDuty.thresholdAmount)
  );
  const [stampMode, setStampMode] = useState<AutoStampDutyMode>(autoStampDuty.mode);

  useEffect(() => {
    setStampEnabled(autoStampDuty.enabled);
    setStampFeeInput(String(autoStampDuty.feeAmount));
    setStampThresholdInput(String(autoStampDuty.thresholdAmount));
    setStampMode(autoStampDuty.mode);
  }, [
    autoStampDuty.enabled,
    autoStampDuty.feeAmount,
    autoStampDuty.thresholdAmount,
    autoStampDuty.mode,
  ]);

  // History filter state
  const [historyFilter, setHistoryFilter] = useState<HistoryFilter>('ALL');
  const [historySearch, setHistorySearch] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Modals: Edit Initial Capital & Reset Equity
  const [isCapitalModalOpen, setIsCapitalModalOpen] = useState(false);
  const [draftInitialCapital, setDraftInitialCapital] = useState(
    String(summary.initialCapital)
  );

  const [isResetModalOpen, setIsResetModalOpen] = useState(false);
  const [resetNewCapitalInput, setResetNewCapitalInput] = useState('0');
  const [pendingResetAction, setPendingResetAction] = useState<
    null | 'HISTORY_ONLY' | 'EQUITY_CUSTOM' | 'RESET_ALL'
  >(null);

  useEffect(() => {
    if (!isCapitalModalOpen && !isResetModalOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsCapitalModalOpen(false);
        setIsResetModalOpen(false);
        setPendingResetAction(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isCapitalModalOpen, isResetModalOpen]);

  const parseRupiahInput = (raw: string): number => {
    const cleaned = raw.trim().replace(/[^\d]/g, '');
    if (cleaned === '') return 0;
    return Math.max(0, Number(cleaned) || 0);
  };

  const parsedAmount = parseRupiahInput(amountInput);

  const previewDelta = useMemo(() => {
    if (parsedAmount <= 0) return 0;
    const editingRecord = editingId
      ? adjustments.find((a) => a.id === editingId)
      : undefined;
    const oldDelta = editingRecord
      ? editingRecord.type === 'DEPOSIT'
        ? editingRecord.amount
        : -editingRecord.amount
      : 0;
    const newDelta = formType === 'DEPOSIT' ? parsedAmount : -parsedAmount;
    return newDelta - oldDelta;
  }, [parsedAmount, formType, editingId, adjustments]);

  const estimatedEquityAfter = summary.totalEquity + previewDelta;
  const estimatedCashAfter = summary.cashBalance + previewDelta;

  const handleModeChange = (nextType: EquityAdjustmentType) => {
    setFormType(nextType);
    setFormError('');
    if (!editingId) {
      if (nextType === 'DEPOSIT') setCategory('Top Up RDN');
      else if (nextType === 'WITHDRAW') setCategory('Tarik Dana RDN');
      else setCategory('Bea Materai');
    }
  };

  const resetForm = () => {
    setEditingId(null);
    setAmountInput('');
    setNotes('');
    setFormError('');
    setDate(getWibTodayDateString());
    setTime(getWibCurrentTimeString());
    if (formType === 'DEPOSIT') setCategory('Top Up RDN');
    else if (formType === 'WITHDRAW') setCategory('Tarik Dana RDN');
    else setCategory('Bea Materai');
  };

  const handleSubmitAdjustment = (e: React.FormEvent) => {
    e.preventDefault();
    if (parsedAmount <= 0) {
      setFormError(tr('Masukkan nominal lebih dari Rp 0.', 'Enter an amount greater than Rp 0.'));
      return;
    }

    const defaultCat =
      formType === 'DEPOSIT'
        ? 'Top Up RDN'
        : formType === 'WITHDRAW'
          ? 'Tarik Dana RDN'
          : 'Bea Materai';

    onSaveAdjustment(
      {
        date: date || getWibTodayDateString(),
        time: time || getWibCurrentTimeString(),
        type: formType,
        amount: parsedAmount,
        category: category.trim() || defaultCat,
        notes: notes.trim(),
      },
      editingId ?? undefined
    );
    resetForm();
  };

  const handleStartEdit = (adj: EquityAdjustment) => {
    setEditingId(adj.id);
    setFormType(adj.type);
    setAmountInput(String(adj.amount));
    setCategory(
      adj.category ||
        (adj.type === 'DEPOSIT'
          ? 'Top Up RDN'
          : adj.type === 'WITHDRAW'
            ? 'Tarik Dana RDN'
            : 'Bea Materai')
    );
    setDate(adj.date);
    setTime(adj.time || '09:00');
    setNotes(adj.notes);
    setFormError('');
  };

  const handleToggleAutoStamp = () => {
    const nextEnabled = !stampEnabled;
    setStampEnabled(nextEnabled);
    onUpdateAutoStampDuty({
      enabled: nextEnabled,
      feeAmount: parseRupiahInput(stampFeeInput) || 10_000,
      thresholdAmount: parseRupiahInput(stampThresholdInput) || 10_000_000,
      mode: stampMode,
    });
  };

  const handleSaveAutoStampRule = (e: React.FormEvent) => {
    e.preventDefault();
    const nextFee = parseRupiahInput(stampFeeInput);
    const nextThreshold = parseRupiahInput(stampThresholdInput);
    onUpdateAutoStampDuty({
      enabled: stampEnabled,
      feeAmount: nextFee,
      thresholdAmount: nextThreshold,
      mode: stampMode,
    });
  };

  const isAutoRuleDirty =
    stampEnabled !== autoStampDuty.enabled ||
    parseRupiahInput(stampFeeInput) !== autoStampDuty.feeAmount ||
    parseRupiahInput(stampThresholdInput) !== autoStampDuty.thresholdAmount ||
    stampMode !== autoStampDuty.mode;

  // Combine manual adjustments & active auto stamp duty entries into one unified ledger
  const unifiedHistory = useMemo<UnifiedHistoryRow[]>(() => {
    const manualRows: UnifiedHistoryRow[] = adjustments.map((adj) => ({
      id: adj.id,
      date: adj.date,
      time: adj.time || '09:00',
      kind: adj.type,
      category:
        adj.category ||
        (adj.type === 'DEPOSIT'
          ? 'Top Up RDN'
          : adj.type === 'WITHDRAW'
            ? 'Tarik Dana RDN'
            : 'Pengeluaran'),
      notes: adj.notes,
      amount: adj.amount,
      isAuto: false,
      raw: adj,
    }));

    const autoRows: UnifiedHistoryRow[] = summary.autoStampDutyItems.map((item) => ({
      id: item.id,
      date: item.date,
      time: item.time || '16:00',
      kind: 'AUTO_STAMP',
      category: 'Bea Materai (Otomatis)',
      notes: item.description,
      amount: item.amount,
      isAuto: true,
    }));

    return [...manualRows, ...autoRows].sort((a, b) => {
      const dtA = `${a.date}T${a.time}`;
      const dtB = `${b.date}T${b.time}`;
      return dtB.localeCompare(dtA);
    });
  }, [adjustments, summary.autoStampDutyItems]);

  const filteredHistory = useMemo(() => {
    const q = historySearch.trim().toLowerCase();
    return unifiedHistory.filter((row) => {
      if (historyFilter !== 'ALL' && row.kind !== historyFilter) return false;
      if (q) {
        const hay = `${row.date} ${row.kind} ${row.category} ${row.notes}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [unifiedHistory, historyFilter, historySearch]);

  const depositCount = useMemo(
    () => adjustments.filter((a) => a.type === 'DEPOSIT').length,
    [adjustments]
  );
  const withdrawCount = useMemo(
    () => adjustments.filter((a) => a.type === 'WITHDRAW').length,
    [adjustments]
  );
  const manualExpenseCount = useMemo(
    () => adjustments.filter((a) => a.type === 'EXPENSE').length,
    [adjustments]
  );

  const openCapitalModal = () => {
    setDraftInitialCapital(String(summary.initialCapital));
    setIsCapitalModalOpen(true);
  };

  const handleSaveInitialCapital = (e: React.FormEvent) => {
    e.preventDefault();
    const val = parseRupiahInput(draftInitialCapital);
    onUpdateInitialCapital(val);
    setIsCapitalModalOpen(false);
  };

  return (
    <div className="space-y-6">
      {/* Top Header Toolbar Card */}
      <div className="td-card-interactive flex flex-col justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5 lg:flex-row lg:items-center dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#5B21B6]/10 text-[#5B21B6] dark:bg-violet-500/15 dark:text-violet-400">
            <Wallet className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              {tr('Penyesuaian Ekuitas & Biaya RDN', 'Equity & Account Adjustments')}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              {tr(
                'Catat deposit, withdraw, pengeluaran manual (seperti bea materai), dan atur potongan otomatis yang langsung tersinkronisasi ke ekuitas portofolio.',
                'Record deposits, withdrawals, manual expenses (such as stamp duty), and configure automated rules synced directly to your portfolio equity.'
              )}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={openCapitalModal}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
          >
            <Edit3 className="h-3.5 w-3.5 text-[#5B21B6] dark:text-violet-400" />
            <span>{tr('Atur Modal Awal', 'Set Initial Capital')}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setPendingResetAction(null);
              setResetNewCapitalInput('0');
              setIsResetModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-rose-200 bg-rose-50/80 px-3.5 py-2 text-xs font-semibold text-rose-700 transition-colors hover:bg-rose-100 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-400 dark:hover:bg-rose-950/50"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>{tr('Reset Ekuitas', 'Reset Equity')}</span>
          </button>
        </div>
      </div>

      {/* 4-Card Synced Equity KPI Strip */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="td-card-kpi rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#5B21B6]/10 text-[#5B21B6] dark:bg-violet-500/15 dark:text-violet-400">
              <Wallet className="h-4 w-4" />
            </div>
            <span className="truncate text-xs font-medium text-slate-500 dark:text-slate-400">
              {tr('Total Ekuitas Tersinkron', 'Synced Total Equity')}
            </span>
          </div>
          <div className="mt-2.5 font-mono text-2xl font-semibold tracking-tight tabular-nums text-slate-900 dark:text-white">
            {displayMoney(summary.totalEquity)}
          </div>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-1.5 text-xs text-slate-500 dark:text-slate-400">
            <span>{tr('Kas RDN', 'Cash')}</span>
            <span className="font-mono font-medium tabular-nums text-slate-700 dark:text-slate-300">
              {displayMoney(summary.cashBalance, true)}
            </span>
            <span>·</span>
            <span>{tr('Saham', 'Stocks')}</span>
            <span className="font-mono font-medium tabular-nums text-slate-700 dark:text-slate-300">
              {displayMoney(summary.totalMarketValue, true)}
            </span>
          </div>
        </div>

        <div className="td-card-kpi rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-indigo-500/10 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-400">
              <Sparkles className="h-4 w-4" />
            </div>
            <span className="truncate text-xs font-medium text-slate-500 dark:text-slate-400">
              {tr('Modal Bersih Disetor', 'Net Capital Invested')}
            </span>
          </div>
          <div className="mt-2.5 font-mono text-2xl font-semibold tracking-tight tabular-nums text-slate-900 dark:text-white">
            {displayMoney(summary.netCapital)}
          </div>
          <div className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
            {tr('Modal Awal:', 'Initial:')}{' '}
            <span className="font-mono font-medium tabular-nums text-slate-700 dark:text-slate-300">
              {displayMoney(summary.initialCapital, true)}
            </span>
          </div>
        </div>

        <div className="td-card-kpi td-highlight-emerald rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400">
              <ArrowDownLeft className="h-4 w-4" />
            </div>
            <span className="truncate text-xs font-medium text-slate-500 dark:text-slate-400">
              {tr('Total Deposit / Withdraw', 'Total Deposit / Withdraw')}
            </span>
          </div>
          <div className="mt-2.5 font-mono text-xl font-semibold tracking-tight tabular-nums text-emerald-700 dark:text-emerald-400">
            +{displayMoney(summary.totalDeposit, true)}
          </div>
          <div className="mt-1.5 flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span className="font-mono font-medium tabular-nums text-rose-700 dark:text-rose-400">
              -{displayMoney(summary.totalWithdraw, true)}
            </span>
            <span>·</span>
            <span className="font-mono tabular-nums">
              {depositCount}D / {withdrawCount}W
            </span>
          </div>
        </div>

        <div className="td-card-kpi td-highlight-rose rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-rose-500/10 text-rose-700 dark:bg-rose-500/15 dark:text-rose-400">
              <Receipt className="h-4 w-4" />
            </div>
            <span className="truncate text-xs font-medium text-slate-500 dark:text-slate-400">
              {tr('Total Pengeluaran & Materai', 'Total Expenses & Stamp Duty')}
            </span>
          </div>
          <div className="mt-2.5 font-mono text-2xl font-semibold tracking-tight tabular-nums text-rose-700 dark:text-rose-400">
            {summary.totalExpenses > 0 ? `-${displayMoney(summary.totalExpenses)}` : displayMoney(0)}
          </div>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-1.5 text-xs text-slate-500 dark:text-slate-400">
            <span>
              {tr('Manual', 'Manual')} ({manualExpenseCount})
            </span>
            <span>·</span>
            <span>
              {tr('Otomatis', 'Auto')} ({summary.autoStampDutyItems.length}×)
            </span>
          </div>
        </div>
      </section>

      {/* Main Content Grid: Left Forms & Rules, Right History Ledger */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left Column (5 cols) */}
        <div className="space-y-6 lg:col-span-5">
          {/* Card 1: Deposit / Withdraw / Expense Form */}
          <section className="td-card-interactive rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between gap-2 border-b border-slate-200 pb-4 dark:border-slate-800">
              <div className="flex items-center gap-2.5">
                <div
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                    formType === 'DEPOSIT'
                      ? 'bg-emerald-500/10 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400'
                      : formType === 'WITHDRAW'
                        ? 'bg-amber-500/10 text-amber-700 dark:bg-amber-500/15 dark:text-amber-400'
                        : 'bg-rose-500/10 text-rose-700 dark:bg-rose-500/15 dark:text-rose-400'
                  }`}
                >
                  {formType === 'DEPOSIT' ? (
                    <ArrowDownLeft className="h-4 w-4" />
                  ) : formType === 'WITHDRAW' ? (
                    <ArrowUpRight className="h-4 w-4" />
                  ) : (
                    <Receipt className="h-4 w-4" />
                  )}
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    {editingId
                      ? tr('Edit Catatan Penyesuaian', 'Edit Adjustment Entry')
                      : tr('Catat Penyesuaian Ekuitas', 'Log Equity Adjustment')}
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {tr(
                      'Langsung memperbarui kas RDN & total ekuitas',
                      'Instantly updates RDN cash & total equity'
                    )}
                  </p>
                </div>
              </div>
              {editingId && (
                <button
                  type="button"
                  onClick={resetForm}
                  className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"
                  aria-label={tr('Batal edit', 'Cancel edit')}
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>

            <form onSubmit={handleSubmitAdjustment} noValidate className="mt-4 space-y-4">
              {/* 3-Way Type Switch */}
              <div className="grid grid-cols-3 gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
                <button
                  type="button"
                  onClick={() => handleModeChange('DEPOSIT')}
                  className={`rounded-md py-2 text-xs font-semibold transition-colors ${
                    formType === 'DEPOSIT'
                      ? 'bg-emerald-600 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                  }`}
                >
                  + Deposit
                </button>
                <button
                  type="button"
                  onClick={() => handleModeChange('WITHDRAW')}
                  className={`rounded-md py-2 text-xs font-semibold transition-colors ${
                    formType === 'WITHDRAW'
                      ? 'bg-amber-600 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                  }`}
                >
                  - Withdraw
                </button>
                <button
                  type="button"
                  onClick={() => handleModeChange('EXPENSE')}
                  className={`rounded-md py-2 text-xs font-semibold transition-colors ${
                    formType === 'EXPENSE'
                      ? 'bg-rose-600 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                  }`}
                >
                  {tr('Pengeluaran', 'Expense')}
                </button>
              </div>

              {/* Quick Presets */}
              <div>
                <div className="mb-1.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  {formType === 'EXPENSE'
                    ? tr('Preset Pengeluaran Cepat:', 'Quick Expense Presets:')
                    : tr('Nominal Cepat:', 'Quick Amounts:')}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {formType === 'EXPENSE'
                    ? EXPENSE_PRESETS.map((preset) => (
                        <button
                          key={preset.label}
                          type="button"
                          onClick={() => {
                            setAmountInput(String(preset.amount));
                            setCategory(preset.category);
                            setNotes(preset.note);
                            setFormError('');
                          }}
                          className="rounded-md border border-rose-200 bg-rose-50/70 px-2.5 py-1 text-[11px] font-semibold text-rose-700 transition-colors hover:bg-rose-100 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-300 dark:hover:bg-rose-950/60"
                        >
                          {preset.label}
                        </button>
                      ))
                    : CASH_PRESETS.map((preset) => (
                        <button
                          key={preset.label}
                          type="button"
                          onClick={() => {
                            setAmountInput(String(preset.value));
                            setFormError('');
                          }}
                          className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 font-mono text-[11px] font-semibold text-slate-700 transition-colors hover:border-[#5B21B6]/40 hover:bg-[#5B21B6]/5 hover:text-[#5B21B6] dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-300 dark:hover:border-violet-400/50 dark:hover:text-violet-300"
                        >
                          {preset.label}
                        </button>
                      ))}
                </div>
              </div>

              {/* Amount Input */}
              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    {tr('Nominal (Rp)', 'Amount (IDR)')}
                  </label>
                  {parsedAmount > 0 && (
                    <span className="font-mono text-xs font-semibold tabular-nums text-[#5B21B6] dark:text-violet-400">
                      {formatRupiah(parsedAmount)}
                    </span>
                  )}
                </div>
                <input
                  type="text"
                  inputMode="numeric"
                  value={amountInput}
                  onChange={(e) => {
                    setAmountInput(e.target.value.replace(/[^\d.,\s]/g, ''));
                    setFormError('');
                  }}
                  placeholder={formType === 'EXPENSE' ? '10.000' : '10.000.000'}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm font-semibold text-slate-900 focus:border-[#5B21B6] focus:outline-none focus:ring-2 focus:ring-[#5B21B6]/20 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
              </div>

              {/* Category */}
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  {tr('Kategori', 'Category')}
                </label>
                {formType === 'EXPENSE' ? (
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-900 focus:border-[#5B21B6] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  >
                    {EXPENSE_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    type="text"
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    placeholder={
                      formType === 'DEPOSIT'
                        ? tr('Contoh: Top Up RDN BCA', 'e.g., RDN Top Up')
                        : tr('Contoh: Tarik Profit ke Rekening', 'e.g., Profit Withdrawal')
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-[#5B21B6] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                )}
              </div>

              {/* Date & Time */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1.5 flex items-center gap-1 text-xs font-medium text-slate-700 dark:text-slate-300">
                    <Calendar className="h-3 w-3 text-slate-400" />
                    <span>{tr('Tanggal', 'Date')}</span>
                  </label>
                  <input
                    type="date"
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    required
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 font-mono text-xs text-slate-900 focus:border-[#5B21B6] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                    {tr('Jam (WIB)', 'Time (WIB)')}
                  </label>
                  <input
                    type="time"
                    value={time}
                    onChange={(e) => setTime(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 font-mono text-xs text-slate-900 focus:border-[#5B21B6] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </div>
              </div>

              {/* Notes */}
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  {tr('Catatan (Opsional)', 'Notes (Optional)')}
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder={
                    formType === 'EXPENSE'
                      ? tr('Contoh: Bea materai transaksi > Rp 10 juta', 'e.g., Stamp duty for trade > Rp 10M')
                      : tr('Keterangan tambahan...', 'Additional notes...')
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-[#5B21B6] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
              </div>

              {/* Live Equity Sync Impact Preview */}
              {parsedAmount > 0 && (
                <div className="rounded-lg border border-slate-200 bg-slate-50/80 p-3 text-xs dark:border-slate-800 dark:bg-slate-950/60">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500 dark:text-slate-400">
                      {tr('Estimasi Ekuitas Setelah Simpan', 'Estimated Equity After Save')}
                    </span>
                    <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
                      {displayMoney(estimatedEquityAfter)}
                    </span>
                  </div>
                  <div className="mt-1 flex items-center justify-between text-[11px]">
                    <span className="text-slate-500 dark:text-slate-400">
                      {tr('Estimasi Kas RDN', 'Estimated Cash')}
                    </span>
                    <span
                      className={`font-mono font-semibold tabular-nums ${
                        estimatedCashAfter < 0
                          ? 'text-rose-700 dark:text-rose-400'
                          : 'text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {displayMoney(estimatedCashAfter)} ({displaySignedMoney(previewDelta)})
                    </span>
                  </div>
                </div>
              )}

              {formError && (
                <p className="text-xs font-medium text-rose-600 dark:text-rose-400">{formError}</p>
              )}

              <div className="flex items-center justify-end gap-2">
                {editingId && (
                  <button
                    type="button"
                    onClick={resetForm}
                    className="rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                  >
                    {tr('Batal', 'Cancel')}
                  </button>
                )}
                <button
                  type="submit"
                  className={`inline-flex w-full items-center justify-center gap-1.5 rounded-lg px-4 py-2.5 text-xs font-semibold text-white transition-colors ${
                    formType === 'DEPOSIT'
                      ? 'bg-emerald-600 hover:bg-emerald-700'
                      : formType === 'WITHDRAW'
                        ? 'bg-amber-600 hover:bg-amber-700'
                        : 'bg-rose-600 hover:bg-rose-700'
                  }`}
                >
                  {editingId ? <Check className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
                  <span>
                    {editingId
                      ? tr('Simpan Perubahan', 'Save Changes')
                      : formType === 'DEPOSIT'
                        ? tr('Catat Deposit Ekuitas', 'Log Equity Deposit')
                        : formType === 'WITHDRAW'
                          ? tr('Catat Withdraw Ekuitas', 'Log Equity Withdrawal')
                          : tr('Catat Pengeluaran', 'Log Expense')}
                  </span>
                </button>
              </div>
            </form>
          </section>

          {/* Card 2: Automatic Stamp Duty (Bea Materai Otomatis) Rule */}
          <section className="td-card-interactive rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 pb-4 dark:border-slate-800">
              <div className="flex items-start gap-2.5">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#5B21B6]/10 text-[#5B21B6] dark:bg-violet-500/15 dark:text-violet-400">
                  <Receipt className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    {tr('Bea Materai Otomatis', 'Automatic Stamp Duty')}
                  </h3>
                  <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                    {tr(
                      'Potong ekuitas secara otomatis ketika nominal transaksi melebihi batas tertentu',
                      'Automatically deduct stamp duty when trade value exceeds your set threshold'
                    )}
                  </p>
                </div>
              </div>

              <button
                type="button"
                role="switch"
                aria-checked={stampEnabled}
                onClick={handleToggleAutoStamp}
                className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors ${
                  stampEnabled ? 'bg-[#5B21B6] dark:bg-violet-500' : 'bg-slate-300 dark:bg-slate-700'
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform ${
                    stampEnabled ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>

            <form onSubmit={handleSaveAutoStampRule} noValidate className="mt-4 space-y-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                    {tr('Biaya Materai (Rp)', 'Stamp Duty Fee (IDR)')}
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={stampFeeInput}
                    onChange={(e) => setStampFeeInput(e.target.value.replace(/[^\d.,\s]/g, ''))}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs font-semibold text-slate-900 focus:border-[#5B21B6] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                    {tr('Jika Transaksi > (Rp)', 'When Trade Value > (IDR)')}
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={stampThresholdInput}
                    onChange={(e) => setStampThresholdInput(e.target.value.replace(/[^\d.,\s]/g, ''))}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs font-semibold text-slate-900 focus:border-[#5B21B6] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </div>
              </div>

              {/* Threshold Quick Presets */}
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  {tr('Batas cepat:', 'Quick threshold:')}
                </span>
                {THRESHOLD_PRESETS.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => setStampThresholdInput(String(preset.value))}
                    className={`rounded-md border px-2 py-0.5 font-mono text-[11px] font-medium transition-colors ${
                      parseRupiahInput(stampThresholdInput) === preset.value
                        ? 'border-[#5B21B6] bg-[#5B21B6]/10 text-[#5B21B6] dark:border-violet-400 dark:bg-violet-400/15 dark:text-violet-300'
                        : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                    }`}
                  >
                    &gt; {preset.label}
                  </button>
                ))}
              </div>

              {/* Mode Selector: Per Trade vs Daily Total */}
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  {tr('Skema Perhitungan Otomatis', 'Auto-Calculation Trigger')}
                </label>
                <div className="grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
                  <button
                    type="button"
                    onClick={() => setStampMode('PER_TRADE')}
                    className={`rounded-md px-2 py-1.5 text-xs font-semibold transition-colors ${
                      stampMode === 'PER_TRADE'
                        ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-white'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                    }`}
                  >
                    {tr('Per Transaksi', 'Per Trade')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setStampMode('DAILY_TOTAL')}
                    className={`rounded-md px-2 py-1.5 text-xs font-semibold transition-colors ${
                      stampMode === 'DAILY_TOTAL'
                        ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-white'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                    }`}
                  >
                    {tr("Total Harian (JCI'S)", "Daily Total (JCI'S)")}
                  </button>
                </div>
                <p className="mt-1.5 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                  {stampMode === 'PER_TRADE'
                    ? tr(
                        'Setiap eksekusi beli/jual dengan nilai bruto lebih dari batas nominal otomatis dikenakan bea materai.',
                        'Each buy/sell execution exceeding the gross threshold automatically triggers stamp duty.'
                      )
                    : tr(
                        'Dikenakan 1× per hari bursa apabila akumulasi nilai transaksi pada hari tersebut melebihi batas nominal (sesuai Trade Confirmation sekuritas).',
                        'Charged once per trading day when total daily gross trade value exceeds the threshold (matches IDX brokerage trade confirmations).'
                      )}
                </p>
              </div>

              {/* Active Sync Status Strip */}
              <div
                className={`rounded-lg border px-3.5 py-2.5 text-xs ${
                  autoStampDuty.enabled
                    ? 'border-emerald-200 bg-emerald-50/70 text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-200'
                    : 'border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-400'
                }`}
              >
                {autoStampDuty.enabled ? (
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span>
                      {tr(
                        `Aktif · Terdeteksi ${summary.autoStampDutyItems.length}× transaksi > ${formatRupiah(autoStampDuty.thresholdAmount)}`,
                        `Active · ${summary.autoStampDutyItems.length}× matching > ${formatRupiah(autoStampDuty.thresholdAmount)}`
                      )}
                    </span>
                    <span className="font-mono font-semibold tabular-nums text-rose-700 dark:text-rose-400">
                      -{displayMoney(summary.autoStampDutyTotal)}
                    </span>
                  </div>
                ) : (
                  <span>
                    {tr(
                      'Aturan otomatis nonaktif. Aktifkan sakelar di atas agar bea materai langsung tersinkron ke ekuitas.',
                      'Auto rule is paused. Turn on the switch above to automatically sync stamp duty to equity.'
                    )}
                  </span>
                )}
              </div>

              <button
                type="submit"
                disabled={!isAutoRuleDirty}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#5B21B6] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#4C1D95] disabled:cursor-not-allowed disabled:opacity-45"
              >
                <Check className="h-3.5 w-3.5" />
                <span>{tr('Simpan Aturan Otomatis', 'Save Auto Rule')}</span>
              </button>
            </form>
          </section>
        </div>

        {/* Right Column (7 cols): Unified Adjustment & Auto-Deduction History */}
        <section className="td-card-interactive flex flex-col rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 lg:col-span-7">
          <div className="flex flex-col justify-between gap-3 border-b border-slate-200 p-5 sm:flex-row sm:items-center dark:border-slate-800">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                {tr('Riwayat Penyesuaian & Biaya', 'Adjustment & Expense Ledger')} (
                {filteredHistory.length})
              </h3>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                {tr(
                  'Gabungan catatan manual dan potongan bea materai otomatis yang memengaruhi kas RDN',
                  'Combined manual logs and automatic stamp duty deductions impacting RDN cash'
                )}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={historySearch}
                  onChange={(e) => setHistorySearch(e.target.value)}
                  placeholder={tr('Cari catatan...', 'Search notes...')}
                  className="w-36 rounded-lg border border-slate-300 bg-white py-1.5 pl-8 pr-2.5 text-xs text-slate-900 focus:border-[#5B21B6] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
              </div>

              <select
                value={historyFilter}
                onChange={(e) => setHistoryFilter(e.target.value as HistoryFilter)}
                aria-label={tr('Filter jenis penyesuaian', 'Filter adjustment type')}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:border-[#5B21B6] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
              >
                <option value="ALL">{tr('Semua Jenis', 'All Types')}</option>
                <option value="DEPOSIT">Deposit</option>
                <option value="WITHDRAW">Withdraw</option>
                <option value="EXPENSE">{tr('Pengeluaran Manual', 'Manual Expense')}</option>
                <option value="AUTO_STAMP">{tr('Bea Materai Otomatis', 'Auto Stamp Duty')}</option>
              </select>
            </div>
          </div>

          {filteredHistory.length > 0 ? (
            <div className="flex-1 overflow-x-auto">
              <table className="w-full min-w-[580px] border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500 dark:border-slate-800 dark:bg-slate-950/40 dark:text-slate-400">
                    <th className="py-3 pl-5 pr-3">{tr('Tanggal', 'Date')}</th>
                    <th className="px-3 py-3">{tr('Jenis', 'Type')}</th>
                    <th className="px-3 py-3">{tr('Kategori & Catatan', 'Category & Notes')}</th>
                    <th className="px-3 py-3 text-right">{tr('Nominal', 'Amount')}</th>
                    <th className="py-3 pl-3 pr-5 text-right">{tr('Opsi', 'Actions')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/80 dark:divide-slate-800/80">
                  {filteredHistory.map((row) => {
                    const isPositive = row.kind === 'DEPOSIT';
                    return (
                      <tr
                        key={row.id}
                        className="align-top transition-colors hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
                      >
                        <td className="whitespace-nowrap py-3.5 pl-5 pr-3 font-mono text-xs tabular-nums text-slate-700 dark:text-slate-300">
                          <div>{row.date}</div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            {row.time} WIB
                          </div>
                        </td>
                        <td className="whitespace-nowrap px-3 py-3.5">
                          <span
                            className={`inline-flex items-center rounded-md px-2 py-0.5 font-mono text-[10px] font-bold tracking-wide ${
                              row.kind === 'DEPOSIT'
                                ? 'bg-emerald-500/10 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400'
                                : row.kind === 'WITHDRAW'
                                  ? 'bg-amber-500/10 text-amber-700 dark:bg-amber-500/15 dark:text-amber-400'
                                  : row.kind === 'AUTO_STAMP'
                                    ? 'bg-[#5B21B6]/10 text-[#5B21B6] dark:bg-violet-500/15 dark:text-violet-300'
                                    : 'bg-rose-500/10 text-rose-700 dark:bg-rose-500/15 dark:text-rose-400'
                            }`}
                          >
                            {row.kind === 'DEPOSIT'
                              ? 'DEPOSIT'
                              : row.kind === 'WITHDRAW'
                                ? 'WITHDRAW'
                                : row.kind === 'AUTO_STAMP'
                                  ? tr('MATERAI AUTO', 'AUTO STAMP')
                                  : tr('BIAYA', 'EXPENSE')}
                          </span>
                        </td>
                        <td className="max-w-[260px] px-3 py-3.5">
                          <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                            {row.category}
                          </div>
                          {row.notes && (
                            <p className="mt-0.5 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                              {row.notes}
                            </p>
                          )}
                        </td>
                        <td className="whitespace-nowrap px-3 py-3.5 text-right font-mono text-xs font-semibold tabular-nums">
                          <span
                            className={
                              hideAmounts
                                ? 'text-slate-500 dark:text-slate-400'
                                : isPositive
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : 'text-rose-700 dark:text-rose-400'
                            }
                          >
                            {displaySignedMoney(isPositive ? row.amount : -row.amount)}
                          </span>
                        </td>
                        <td className="whitespace-nowrap py-3.5 pl-3 pr-5 text-right">
                          {row.isAuto ? (
                            <span className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-medium text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400">
                              <Sparkles className="h-2.5 w-2.5" />
                              <span>{tr('Tersinkron', 'Synced')}</span>
                            </span>
                          ) : confirmDeleteId === row.id ? (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  onDeleteAdjustment(row.id);
                                  setConfirmDeleteId(null);
                                  if (editingId === row.id) resetForm();
                                }}
                                className="rounded-md bg-rose-700 px-2 py-1 text-[11px] font-semibold text-white hover:bg-rose-800"
                              >
                                {tr('Hapus', 'Delete')}
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="rounded-md border border-slate-300 px-2 py-1 text-[11px] text-slate-600 dark:border-slate-700 dark:text-slate-300"
                              >
                                {tr('Batal', 'Cancel')}
                              </button>
                            </div>
                          ) : (
                            <div className="inline-flex items-center gap-1">
                              {row.raw && (
                                <button
                                  type="button"
                                  onClick={() => handleStartEdit(row.raw!)}
                                  title={tr('Edit penyesuaian', 'Edit adjustment')}
                                  className="rounded-md p-1.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
                                >
                                  <Edit3 className="h-3.5 w-3.5" />
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(row.id)}
                                title={tr('Hapus penyesuaian', 'Delete adjustment')}
                                className="rounded-md p-1.5 text-slate-500 transition-colors hover:bg-rose-50 hover:text-rose-700 dark:text-slate-400 dark:hover:bg-rose-950/40 dark:hover:text-rose-400"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="flex flex-1 flex-col items-center justify-center px-6 py-16 text-center">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-500">
                <Wallet className="h-5 w-5" />
              </div>
              <p className="mt-3 text-sm font-medium text-slate-700 dark:text-slate-300">
                {historyFilter !== 'ALL' || historySearch
                  ? tr(
                      'Tidak ada riwayat penyesuaian yang cocok dengan filter saat ini.',
                      'No adjustments match the current filter.'
                    )
                  : tr('Belum ada catatan penyesuaian atau pengeluaran.', 'No adjustments or expenses recorded yet.')}
              </p>
              <p className="mt-1 max-w-sm text-xs text-slate-500 dark:text-slate-400">
                {tr(
                  'Gunakan panel di sebelah kiri untuk mencatat deposit, withdraw, bea materai manual, atau mengaktifkan bea materai otomatis.',
                  'Use the left panel to record deposits, withdrawals, manual stamp duty, or enable automatic stamp duty rules.'
                )}
              </p>
            </div>
          )}
        </section>
      </div>

      {/* Modal 1: Edit Initial Capital */}
      {isCapitalModalOpen && (
        <div
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) {
              setIsCapitalModalOpen(false);
            }
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-initial-capital-title"
        >
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white shadow-xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#5B21B6]/10 text-[#5B21B6] dark:bg-violet-500/15 dark:text-violet-400">
                  <Wallet className="h-4 w-4" />
                </div>
                <div>
                  <h3
                    id="edit-initial-capital-title"
                    className="text-sm font-semibold text-slate-900 dark:text-white"
                  >
                    {tr('Atur Modal Awal RDN', 'Set Initial RDN Capital')}
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {tr('Saldo awal sebelum deposit, withdraw & transaksi', 'Starting capital before deposits, withdrawals & trades')}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsCapitalModalOpen(false)}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                aria-label={tr('Tutup', 'Close')}
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveInitialCapital} noValidate className="space-y-4 p-5">
              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    {tr('Modal Awal (Rp)', 'Initial Capital (IDR)')}
                  </label>
                  <span className="font-mono text-xs font-semibold tabular-nums text-[#5B21B6] dark:text-violet-400">
                    {formatRupiah(parseRupiahInput(draftInitialCapital))}
                  </span>
                </div>
                <input
                  type="text"
                  inputMode="numeric"
                  value={draftInitialCapital}
                  onChange={(e) => setDraftInitialCapital(e.target.value.replace(/[^\d.,\s]/g, ''))}
                  placeholder="100.000.000"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm font-semibold text-slate-900 focus:border-[#5B21B6] focus:outline-none focus:ring-2 focus:ring-[#5B21B6]/20 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {[0, 10_000_000, 50_000_000, 100_000_000, 250_000_000].map((val) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setDraftInitialCapital(String(val))}
                      className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-[11px] font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                    >
                      {val === 0 ? 'Rp 0' : formatRupiah(val, true)}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex justify-end gap-2 border-t border-slate-100 pt-3.5 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsCapitalModalOpen(false)}
                  className="rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  {tr('Batal', 'Cancel')}
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-[#5B21B6] px-4 py-2 text-xs font-semibold text-white hover:bg-[#4C1D95]"
                >
                  {tr('Simpan Modal Awal', 'Save Initial Capital')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal 2: Reset Ekuitas & Penyesuaian */}
      {isResetModalOpen && (
        <div
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) {
              setIsResetModalOpen(false);
              setPendingResetAction(null);
            }
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="reset-equity-modal-title"
        >
          <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white shadow-xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-rose-500/10 text-rose-700 dark:bg-rose-500/15 dark:text-rose-400">
                  <RotateCcw className="h-4 w-4" />
                </div>
                <div>
                  <h3
                    id="reset-equity-modal-title"
                    className="text-sm font-semibold text-slate-900 dark:text-white"
                  >
                    {tr('Reset Ekuitas & Penyesuaian', 'Reset Equity & Adjustments')}
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {tr(
                      'Pilih cakupan reset yang Anda inginkan. Data transaksi Recap Track tetap aman.',
                      'Choose your reset scope. Your Recap Track trades remain intact.'
                    )}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setIsResetModalOpen(false);
                  setPendingResetAction(null);
                }}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                aria-label={tr('Tutup', 'Close')}
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3 p-5">
              {/* Option 1: Reset Adjustment History Only */}
              <div className="rounded-lg border border-slate-200 p-4 dark:border-slate-800">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-xs font-semibold text-slate-900 dark:text-white">
                      {tr('1. Kosongkan Riwayat Penyesuaian Saja', '1. Clear Adjustment History Only')}
                    </div>
                    <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                      {tr(
                        'Menghapus semua catatan Deposit, Withdraw, dan Pengeluaran manual. Modal Awal RDN tetap dipertahankan.',
                        'Deletes all manual Deposit, Withdraw, and Expense records. Keeps Initial Capital unchanged.'
                      )}
                    </p>
                  </div>
                  {pendingResetAction === 'HISTORY_ONLY' ? (
                    <button
                      type="button"
                      onClick={() => {
                        onResetAdjustmentsOnly();
                        setIsResetModalOpen(false);
                        setPendingResetAction(null);
                      }}
                      className="shrink-0 rounded-lg bg-rose-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-800"
                    >
                      {tr('Konfirmasi', 'Confirm')}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setPendingResetAction('HISTORY_ONLY')}
                      className="shrink-0 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                      {tr('Reset Log', 'Reset Logs')}
                    </button>
                  )}
                </div>
              </div>

              {/* Option 2: Reset Equity to Custom Amount (or Rp 0) */}
              <div className="rounded-lg border border-slate-200 p-4 dark:border-slate-800">
                <div className="text-xs font-semibold text-slate-900 dark:text-white">
                  {tr('2. Reset Modal Awal & Kosongkan Penyesuaian', '2. Reset Initial Capital & Clear Logs')}
                </div>
                <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                  {tr(
                    'Mengatur ulang modal awal ke Rp 0 atau nominal baru, sekaligus mengosongkan seluruh catatan penyesuaian.',
                    'Resets initial capital to Rp 0 or a new value and clears all manual adjustment entries.'
                  )}
                </p>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    inputMode="numeric"
                    value={resetNewCapitalInput}
                    onChange={(e) => setResetNewCapitalInput(e.target.value.replace(/[^\d.,\s]/g, ''))}
                    placeholder="0"
                    className="w-44 rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-mono text-xs font-semibold text-slate-900 focus:border-[#5B21B6] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                  {pendingResetAction === 'EQUITY_CUSTOM' ? (
                    <button
                      type="button"
                      onClick={() => {
                        const nextVal = parseRupiahInput(resetNewCapitalInput);
                        onResetEquityToAmount(nextVal);
                        setIsResetModalOpen(false);
                        setPendingResetAction(null);
                      }}
                      className="rounded-lg bg-rose-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-800"
                    >
                      {tr('Konfirmasi Reset', 'Confirm Reset')}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setPendingResetAction('EQUITY_CUSTOM')}
                      className="rounded-lg border border-rose-300 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-300"
                    >
                      {tr('Terapkan Reset', 'Apply Reset')}
                    </button>
                  )}
                </div>
              </div>

              {/* Option 3: Reset All to Default */}
              <div className="rounded-lg border border-rose-200/80 bg-rose-50/40 p-4 dark:border-rose-900/50 dark:bg-rose-950/20">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-xs font-semibold text-rose-800 dark:text-rose-300">
                      {tr('3. Reset Penuh ke Pengaturan Awal', '3. Full Reset to Defaults')}
                    </div>
                    <p className="mt-0.5 text-[11px] text-rose-700/80 dark:text-rose-400/80">
                      {tr(
                        'Mengembalikan Modal Awal ke Rp 100.000.000, menghapus seluruh penyesuaian manual, dan menonaktifkan aturan bea materai otomatis.',
                        'Restores Initial Capital to Rp 100,000,000, clears all manual adjustments, and resets automatic stamp duty rules.'
                      )}
                    </p>
                  </div>
                  {pendingResetAction === 'RESET_ALL' ? (
                    <button
                      type="button"
                      onClick={() => {
                        onResetAllAdjustmentsAndRules();
                        setIsResetModalOpen(false);
                        setPendingResetAction(null);
                      }}
                      className="shrink-0 rounded-lg bg-rose-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-800"
                    >
                      {tr('Ya, Reset Penuh', 'Yes, Full Reset')}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setPendingResetAction('RESET_ALL')}
                      className="shrink-0 rounded-lg border border-rose-300 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 dark:border-rose-800 dark:text-rose-300 dark:hover:bg-rose-950/60"
                    >
                      {tr('Reset Penuh', 'Full Reset')}
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
