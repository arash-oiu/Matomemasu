import React, { useEffect, useRef, useState } from 'react';
import {
  Bell,
  Check,
  Cloud,
  Database,
  Download,
  Globe,
  LogOut,
  Moon,
  Palette,
  Receipt,
  RotateCcw,
  Shield,
  Sun,
  Trash2,
  Upload,
  UserPlus,
  X,
} from 'lucide-react';
import type { AppLanguage, BrokerSettings, ReminderSettings } from '../types';
import type { MatomemasuCloudBackupPayload } from '../services/googleDriveSync';
import { PWAInstallButton } from './PWAInstallButton';
import { useLanguage } from '../contexts/LanguageContext';

const DAY_LABELS: Array<{ value: number; labelId: string; labelEn: string }> = [
  { value: 1, labelId: 'Sen', labelEn: 'Mon' },
  { value: 2, labelId: 'Sel', labelEn: 'Tue' },
  { value: 3, labelId: 'Rab', labelEn: 'Wed' },
  { value: 4, labelId: 'Kam', labelEn: 'Thu' },
  { value: 5, labelId: 'Jum', labelEn: 'Fri' },
  { value: 6, labelId: 'Sab', labelEn: 'Sat' },
  { value: 0, labelId: 'Min', labelEn: 'Sun' },
];

interface SettingsViewProps {
  isDark: boolean;
  onChangeTheme: (dark: boolean) => void;
  brokerSettings: BrokerSettings;
  onUpdateBrokerSettings: (next: BrokerSettings, applyToExistingTrades: boolean) => void;
  reminderSettings: ReminderSettings;
  onUpdateReminderSettings: (next: ReminderSettings) => void;
  onResetToSampleData: () => void;
  onClearAllTrades: () => void;
  isDriveConnected?: boolean;
  driveUserEmail?: string | null;
  onOpenDriveSync?: () => void;
  onExportLocalBackup?: () => void;
  onImportLocalBackup?: (payload: MatomemasuCloudBackupPayload) => void;
  onNotify?: (msg: string) => void;
  authUserEmail?: string | null;
  authUserName?: string | null;
  authUserPhoto?: string | null;
  isOwner?: boolean;
  invitedEmails?: string[];
  onAddInvitedEmail?: (email: string) => Promise<void>;
  onRemoveInvitedEmail?: (email: string) => Promise<void>;
  onSignOutAccount?: () => Promise<void>;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  isDark,
  onChangeTheme,
  brokerSettings,
  onUpdateBrokerSettings,
  reminderSettings,
  onUpdateReminderSettings,
  onResetToSampleData,
  onClearAllTrades,
  isDriveConnected = false,
  driveUserEmail = null,
  onOpenDriveSync,
  onExportLocalBackup,
  onImportLocalBackup,
  onNotify,
  authUserEmail = null,
  authUserName = null,
  authUserPhoto = null,
  isOwner = false,
  invitedEmails = [],
  onAddInvitedEmail,
  onRemoveInvitedEmail,
  onSignOutAccount,
}) => {
  const { language, setLanguage, tr } = useLanguage();

  const [draftBuyFee, setDraftBuyFee] = useState(String(brokerSettings.buyFeePct));
  const [draftSellFee, setDraftSellFee] = useState(String(brokerSettings.sellFeePct));
  const [draftCapital, setDraftCapital] = useState(String(brokerSettings.initialCapital));
  const [draftAutoUpdate, setDraftAutoUpdate] = useState(brokerSettings.autoUpdatePricesDaily);
  const [applyToExistingTrades, setApplyToExistingTrades] = useState(false);
  const [brokerFeedback, setBrokerFeedback] = useState('');
  const [brokerFeedbackType, setBrokerFeedbackType] = useState<'success' | 'error'>('success');
  const [notifFeedback, setNotifFeedback] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);
  const [inviteDraft, setInviteDraft] = useState('');
  const [inviteError, setInviteError] = useState('');
  const [isUpdatingInvites, setIsUpdatingInvites] = useState(false);

  const handleInviteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onAddInvitedEmail) return;
    const cleaned = inviteDraft.trim().toLowerCase();
    if (!cleaned || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleaned)) {
      setInviteError(
        tr('Masukkan alamat email Google yang valid.', 'Please enter a valid Google email address.')
      );
      return;
    }
    setInviteError('');
    setIsUpdatingInvites(true);
    try {
      await onAddInvitedEmail(cleaned);
      setInviteDraft('');
    } catch (err) {
      setInviteError(err instanceof Error ? err.message : String(err));
    } finally {
      setIsUpdatingInvites(false);
    }
  };

  const handleRemoveInvite = async (email: string) => {
    if (!onRemoveInvitedEmail) return;
    setInviteError('');
    setIsUpdatingInvites(true);
    try {
      await onRemoveInvitedEmail(email);
    } catch (err) {
      setInviteError(err instanceof Error ? err.message : String(err));
    } finally {
      setIsUpdatingInvites(false);
    }
  };
  const [pendingImport, setPendingImport] = useState<{
    fileName: string;
    payload: MatomemasuCloudBackupPayload;
  } | null>(null);
  const [backupError, setBackupError] = useState('');
  const backupFileInputRef = useRef<HTMLInputElement | null>(null);

  const handleBackupFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBackupError('');
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as Partial<MatomemasuCloudBackupPayload>;
      if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.trades)) {
        setBackupError(
          tr(
            'Format file tidak valid. Pilih file cadangan .json yang diekspor dari Matomemasu.',
            'Invalid file format. Please choose a .json backup file exported from Matomemasu.'
          )
        );
        return;
      }
      setPendingImport({
        fileName: file.name,
        payload: parsed as MatomemasuCloudBackupPayload,
      });
    } catch {
      setBackupError(
        tr(
          'Gagal membaca file backup. Pastikan file berformat JSON yang benar.',
          'Failed to read backup file. Make sure it is a valid JSON file.'
        )
      );
    }
  };

  const toggleDay = (dayVal: number) => {
    const exists = reminderSettings.days.includes(dayVal);
    const nextDays = exists
      ? reminderSettings.days.filter((d) => d !== dayVal)
      : [...reminderSettings.days, dayVal];
    onUpdateReminderSettings({ ...reminderSettings, days: nextDays });
  };

  const handleEnableBrowserNotif = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setNotifFeedback(
        tr(
          'Browser ini tidak mendukung notifikasi desktop.',
          'This browser does not support desktop notifications.'
        )
      );
      return;
    }

    if (Notification.permission === 'granted') {
      const nextVal = !reminderSettings.browserNotifications;
      onUpdateReminderSettings({
        ...reminderSettings,
        browserNotifications: nextVal,
      });
      setNotifFeedback(
        nextVal
          ? tr('Notifikasi browser diaktifkan.', 'Browser notifications enabled.')
          : tr('Notifikasi browser dinonaktifkan.', 'Browser notifications disabled.')
      );
      return;
    }

    const permission = await Notification.requestPermission();
    if (permission === 'granted') {
      onUpdateReminderSettings({ ...reminderSettings, browserNotifications: true });
      setNotifFeedback(
        tr(
          'Izin notifikasi diberikan. Pengingat akan muncul sesuai jadwal WIB.',
          'Notification permission granted. Reminders will appear on schedule (WIB).'
        )
      );
    } else {
      setNotifFeedback(
        tr(
          'Izin notifikasi ditolak browser. Pengingat tetap tampil di dalam aplikasi.',
          'Browser permission denied. In-app reminders will still appear.'
        )
      );
    }
  };

  const handleTestNotification = () => {
    if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
      new Notification(
        tr('Pengingat Jurnal Harian — Matomemasu', 'Daily Journal Reminder — Matomemasu'),
        {
          body: tr(
            "Bursa JCI'S telah tutup. Luangkan 2 menit untuk recap transaksi & refleksi hari ini.",
            "JCI'S market is closed. Take 2 minutes to log your trades & daily reflection."
          ),
        }
      );
      setNotifFeedback(tr('Notifikasi uji coba berhasil dikirim.', 'Test notification sent.'));
    } else {
      setNotifFeedback(
        tr(
          'Aktifkan izin notifikasi browser terlebih dahulu untuk mencoba notifikasi desktop.',
          'Enable browser notification permission first to test desktop alerts.'
        )
      );
    }
  };

  useEffect(() => {
    setDraftBuyFee(String(brokerSettings.buyFeePct));
    setDraftSellFee(String(brokerSettings.sellFeePct));
    setDraftCapital(String(brokerSettings.initialCapital));
    setDraftAutoUpdate(brokerSettings.autoUpdatePricesDaily);
  }, [
    brokerSettings.buyFeePct,
    brokerSettings.sellFeePct,
    brokerSettings.initialCapital,
    brokerSettings.autoUpdatePricesDaily,
  ]);

  const parseFeeInput = (raw: string): number => {
    const cleaned = raw.trim().replace(',', '.');
    if (cleaned === '') return Number.NaN;
    return Number(cleaned);
  };

  const parseCapitalInput = (raw: string): number => {
    const trimmed = raw.trim();
    if (trimmed === '') return 0;
    if (trimmed.startsWith('-')) return -1;
    const cleaned = trimmed.replace(/[^\d]/g, '');
    if (cleaned === '') return Number.NaN;
    return Number(cleaned);
  };

  const parsedDraftCapital = parseCapitalInput(draftCapital);
  const previewDraftCapital =
    Number.isFinite(parsedDraftCapital) && parsedDraftCapital >= 0 ? parsedDraftCapital : 0;

  const hasUnsavedBrokerChanges =
    draftBuyFee.trim().replace(',', '.') !== String(brokerSettings.buyFeePct) ||
    draftSellFee.trim().replace(',', '.') !== String(brokerSettings.sellFeePct) ||
    parsedDraftCapital !== brokerSettings.initialCapital ||
    draftAutoUpdate !== brokerSettings.autoUpdatePricesDaily ||
    applyToExistingTrades;

  const handleBrokerSettingsSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedBuy = parseFeeInput(draftBuyFee);
    const parsedSell = parseFeeInput(draftSellFee);
    const parsedCapital = parseCapitalInput(draftCapital);

    if (!Number.isFinite(parsedBuy) || parsedBuy < 0 || parsedBuy > 5) {
      setBrokerFeedbackType('error');
      setBrokerFeedback(
        tr('Fee beli harus berada di antara 0% sampai 5%.', 'Buy fee must be between 0% and 5%.')
      );
      return;
    }
    if (!Number.isFinite(parsedSell) || parsedSell < 0 || parsedSell > 5) {
      setBrokerFeedbackType('error');
      setBrokerFeedback(
        tr('Fee jual harus berada di antara 0% sampai 5%.', 'Sell fee must be between 0% and 5%.')
      );
      return;
    }
    if (!Number.isFinite(parsedCapital) || parsedCapital < 0) {
      setBrokerFeedbackType('error');
      setBrokerFeedback(
        tr('Modal acuan RDN harus berupa angka 0 atau lebih.', 'Reference RDN capital must be 0 or greater.')
      );
      return;
    }

    const normalizedBuy = Number(parsedBuy.toFixed(3));
    const normalizedSell = Number(parsedSell.toFixed(3));
    const normalizedCapital = Math.round(parsedCapital);

    onUpdateBrokerSettings(
      {
        buyFeePct: normalizedBuy,
        sellFeePct: normalizedSell,
        initialCapital: normalizedCapital,
        autoUpdatePricesDaily: draftAutoUpdate,
      },
      applyToExistingTrades
    );
    setDraftBuyFee(String(normalizedBuy));
    setDraftSellFee(String(normalizedSell));
    setDraftCapital(String(normalizedCapital));
    setApplyToExistingTrades(false);
    setBrokerFeedbackType('success');
    setBrokerFeedback(
      tr(
        'Pengaturan fee sekuritas & modal acuan berhasil disimpan.',
        'Broker fee & reference capital settings saved successfully.'
      )
    );
  };

  const languageOptions: Array<{
    code: AppLanguage;
    label: string;
    shortCode: string;
    desc: string;
  }> = [
    {
      code: 'id',
      label: 'Bahasa Indonesia',
      shortCode: 'ID',
      desc: tr(
        "Tampilan antarmuka dan istilah pasar modal JCI'S dalam Bahasa Indonesia",
        "Interface and JCI'S stock market terminology in Bahasa Indonesia"
      ),
    },
    {
      code: 'en',
      label: 'English',
      shortCode: 'EN',
      desc: tr(
        'Tampilan antarmuka lengkap dalam Bahasa Inggris',
        'Full application interface and labels in English'
      ),
    },
  ];

  return (
    <div className="space-y-6">
      {/* Row 0: Private Google Access & Invited Users */}
      {authUserEmail && (
        <section className="td-card-interactive rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div className="flex items-center gap-3">
              {authUserPhoto ? (
                <img
                  src={authUserPhoto}
                  alt={authUserName || authUserEmail}
                  referrerPolicy="no-referrer"
                  className="h-10 w-10 shrink-0 rounded-full border border-slate-200 dark:border-slate-700"
                />
              ) : (
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#5B21B6] text-sm font-bold text-white">
                  {(authUserName || authUserEmail)[0].toUpperCase()}
                </div>
              )}
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                    {tr('Akses Privat Akun Google', 'Private Google Account Access')}
                  </h2>
                  <span
                    className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-semibold ${
                      isOwner
                        ? 'bg-[#5B21B6]/10 text-[#5B21B6] dark:bg-violet-500/15 dark:text-violet-300'
                        : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                    }`}
                  >
                    <Shield className="h-3 w-3" />
                    {isOwner ? tr('Pemilik', 'Owner') : tr('Akun Diundang', 'Invited Account')}
                  </span>
                </div>
                <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">
                  {authUserName ? `${authUserName} · ` : ''}
                  <span className="font-mono text-slate-700 dark:text-slate-300">
                    {authUserEmail}
                  </span>
                </p>
              </div>
            </div>

            {onSignOutAccount && (
              <button
                type="button"
                onClick={() => void onSignOutAccount()}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:border-rose-300 hover:bg-rose-50 hover:text-rose-700 dark:border-slate-700 dark:text-slate-200 dark:hover:border-rose-800 dark:hover:bg-rose-950/40 dark:hover:text-rose-400"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>{tr('Keluar Akun Google', 'Sign Out Google')}</span>
              </button>
            )}
          </div>

          {isOwner && onAddInvitedEmail && onRemoveInvitedEmail && (
            <div className="mt-5 border-t border-slate-200 pt-4 dark:border-slate-800">
              <div className="mb-2.5">
                <h3 className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                  {tr('Daftar Email Google yang Diundang', 'Invited Google Emails')}
                </h3>
                <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                  {tr(
                    'Hanya akun pemilik dan alamat email Google di bawah ini yang dapat masuk ke aplikasi Matomemasu.',
                    'Only the owner account and the Google emails listed below can sign in to Matomemasu.'
                  )}
                </p>
              </div>

              <form onSubmit={(e) => void handleInviteSubmit(e)} className="flex flex-col gap-2 sm:flex-row">
                <input
                  type="email"
                  value={inviteDraft}
                  onChange={(e) => {
                    setInviteDraft(e.target.value);
                    setInviteError('');
                  }}
                  placeholder={tr('Masukkan email Google (contoh: rekan@gmail.com)', 'Enter Google email (e.g. friend@gmail.com)')}
                  className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#5B21B6] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white dark:placeholder:text-slate-500"
                />
                <button
                  type="submit"
                  disabled={isUpdatingInvites}
                  className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg bg-[#5B21B6] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#4C1D95] disabled:opacity-60"
                >
                  <UserPlus className="h-3.5 w-3.5" />
                  <span>{tr('Undang Email', 'Invite Email')}</span>
                </button>
              </form>

              {inviteError && (
                <p className="mt-2 text-xs text-rose-600 dark:text-rose-400">{inviteError}</p>
              )}

              <div className="mt-3 flex flex-wrap gap-2">
                {invitedEmails.length === 0 ? (
                  <p className="text-[11px] italic text-slate-400 dark:text-slate-500">
                    {tr(
                      'Belum ada akun lain yang diundang — hanya akun pemilik yang dapat masuk.',
                      'No additional accounts invited yet — only the owner account can access.'
                    )}
                  </p>
                ) : (
                  invitedEmails.map((email) => (
                    <div
                      key={email}
                      className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 font-mono text-[11px] text-slate-700 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-200"
                    >
                      <span>{email}</span>
                      <button
                        type="button"
                        onClick={() => void handleRemoveInvite(email)}
                        disabled={isUpdatingInvites}
                        title={tr(`Hapus akses ${email}`, `Remove access for ${email}`)}
                        aria-label={tr(`Hapus akses ${email}`, `Remove access for ${email}`)}
                        className="rounded p-0.5 text-slate-400 transition-colors hover:bg-rose-100 hover:text-rose-600 dark:hover:bg-rose-950/60 dark:hover:text-rose-400"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </section>
      )}

      {/* Row 1: Appearance (Light / Dark Mode) & Language (ID / EN) */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Appearance Card */}
        <section className="td-card-interactive rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-start gap-3 pb-5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#5B21B6]/10 text-[#5B21B6] dark:bg-violet-500/15 dark:text-violet-400">
              <Palette className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                {tr('Tampilan Tema', 'Theme Appearance')}
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                {tr(
                  'Pilih mode terang atau mode gelap sesuai kenyamanan membaca data pasar',
                  'Choose light mode or dark mode for comfortable market data reading'
                )}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            {/* Light Mode Option */}
            <button
              type="button"
              onClick={() => onChangeTheme(false)}
              className={`group flex flex-col rounded-xl border p-4 text-left transition-colors ${
                !isDark
                  ? 'border-[#5B21B6] bg-[#5B21B6]/[0.04] ring-1 ring-[#5B21B6]/20 dark:border-violet-400 dark:bg-violet-400/10'
                  : 'border-slate-200 hover:border-slate-300 hover:bg-slate-50 dark:border-slate-800 dark:hover:border-slate-700 dark:hover:bg-slate-800/50'
              }`}
            >
              {/* Minimal light theme preview */}
              <div className="mb-3.5 w-full overflow-hidden rounded-lg border border-slate-200 bg-slate-50 p-2.5">
                <div className="flex items-center gap-1.5">
                  <div className="h-2 w-10 rounded-xs bg-slate-300" />
                  <div className="ml-auto h-2 w-5 rounded-xs bg-[#5B21B6]" />
                </div>
                <div className="mt-2 grid grid-cols-3 gap-1.5">
                  <div className="h-6 rounded-xs border border-slate-200 bg-white" />
                  <div className="h-6 rounded-xs border border-slate-200 bg-white" />
                  <div className="h-6 rounded-xs border border-slate-200 bg-white" />
                </div>
              </div>

              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                  <Sun className="h-4 w-4 text-amber-500" />
                  <span>Light Mode</span>
                </span>
                {!isDark && (
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#5B21B6] text-white">
                    <Check className="h-3 w-3" />
                  </span>
                )}
              </div>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                {tr(
                  'Latar terang bersih, kontras tinggi di siang hari',
                  'Clean bright canvas with high daytime contrast'
                )}
              </p>
            </button>

            {/* Dark Mode Option */}
            <button
              type="button"
              onClick={() => onChangeTheme(true)}
              className={`group flex flex-col rounded-xl border p-4 text-left transition-colors ${
                isDark
                  ? 'border-[#5B21B6] bg-[#5B21B6]/[0.04] ring-1 ring-[#5B21B6]/20 dark:border-violet-400 dark:bg-violet-400/10'
                  : 'border-slate-200 hover:border-slate-300 hover:bg-slate-50 dark:border-slate-800 dark:hover:border-slate-700 dark:hover:bg-slate-800/50'
              }`}
            >
              {/* Minimal dark theme preview */}
              <div className="mb-3.5 w-full overflow-hidden rounded-lg border border-slate-800 bg-slate-950 p-2.5">
                <div className="flex items-center gap-1.5">
                  <div className="h-2 w-10 rounded-xs bg-slate-700" />
                  <div className="ml-auto h-2 w-5 rounded-xs bg-violet-400" />
                </div>
                <div className="mt-2 grid grid-cols-3 gap-1.5">
                  <div className="h-6 rounded-xs border border-slate-800 bg-slate-900" />
                  <div className="h-6 rounded-xs border border-slate-800 bg-slate-900" />
                  <div className="h-6 rounded-xs border border-slate-800 bg-slate-900" />
                </div>
              </div>

              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                  <Moon className="h-4 w-4 text-violet-400" />
                  <span>Dark Mode</span>
                </span>
                {isDark && (
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-violet-500 text-white">
                    <Check className="h-3 w-3" />
                  </span>
                )}
              </div>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                {tr(
                  'Latar gelap nyaman di mata untuk evaluasi malam hari',
                  'Low-glare dark canvas ideal for evening review'
                )}
              </p>
            </button>
          </div>
        </section>

        {/* Language Card */}
        <section className="td-card-interactive rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-start gap-3 pb-5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400">
              <Globe className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                {tr('Bahasa Aplikasi', 'Application Language')}
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                {tr(
                  'Pilih bahasa utama yang digunakan pada menu, tabel, dan kalkulator',
                  'Select the display language used across menus, tables, and calculators'
                )}
              </p>
            </div>
          </div>

          <div className="space-y-3">
            {languageOptions.map((opt) => {
              const isSelected = language === opt.code;
              return (
                <button
                  key={opt.code}
                  type="button"
                  onClick={() => setLanguage(opt.code)}
                  className={`flex w-full items-center justify-between gap-4 rounded-xl border p-4 text-left transition-colors ${
                    isSelected
                      ? 'border-[#5B21B6] bg-[#5B21B6]/[0.04] ring-1 ring-[#5B21B6]/20 dark:border-violet-400 dark:bg-violet-400/10'
                      : 'border-slate-200 hover:border-slate-300 hover:bg-slate-50 dark:border-slate-800 dark:hover:border-slate-700 dark:hover:bg-slate-800/50'
                  }`}
                >
                  <div className="flex items-center gap-3.5">
                    <div
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg font-mono text-xs font-bold ${
                        isSelected
                          ? 'bg-[#5B21B6] text-white dark:bg-violet-500 dark:text-white'
                          : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                      }`}
                    >
                      {opt.shortCode}
                    </div>
                    <div>
                      <div className="text-sm font-semibold text-slate-900 dark:text-white">
                        {opt.label}
                      </div>
                      <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                        {opt.desc}
                      </div>
                    </div>
                  </div>
                  {isSelected && (
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#5B21B6] text-white dark:bg-violet-500 dark:text-white">
                      <Check className="h-3 w-3" />
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </section>
      </div>

      {/* Row 2: Broker Fee & Auto Price Settings + Data Management */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Broker Fee & Auto Price Settings */}
        <section className="td-card-interactive rounded-xl border border-slate-200 bg-white p-6 lg:col-span-7 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-start gap-3 pb-4">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300">
              <Receipt className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                {tr(
                  'Pengaturan Sekuritas & Harga Otomatis',
                  'Broker Fees & Automatic Price Sync'
                )}
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                {tr(
                  "Fee default saat mencatat transaksi baru, kalkulator, dan sinkronisasi harga saham JCI'S harian.",
                  "Default brokerage fees for new trades, calculators, and daily JCI'S stock price sync."
                )}
              </p>
            </div>
          </div>

          <form onSubmit={handleBrokerSettingsSubmit} noValidate className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  {tr('Fee Beli Default (%)', 'Default Buy Fee (%)')}
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={draftBuyFee}
                  onChange={(e) => {
                    setDraftBuyFee(e.target.value);
                    setBrokerFeedback('');
                  }}
                  placeholder="0.15"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm tabular-nums text-slate-900 focus:border-[#5B21B6] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  {tr('Fee Jual Default (%)', 'Default Sell Fee (%)')}
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={draftSellFee}
                  onChange={(e) => {
                    setDraftSellFee(e.target.value);
                    setBrokerFeedback('');
                  }}
                  placeholder="0.25"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm tabular-nums text-slate-900 focus:border-[#5B21B6] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  {tr('Modal Acuan RDN (Rp)', 'Reference RDN Capital (Rp)')}
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={draftCapital}
                  onChange={(e) => {
                    setDraftCapital(e.target.value.replace(/[^\d.,\s]/g, ''));
                    setBrokerFeedback('');
                  }}
                  placeholder="100.000.000"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm tabular-nums text-slate-900 focus:border-[#5B21B6] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
                <div className="mt-1 font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                  Rp {previewDraftCapital.toLocaleString('id-ID')}
                </div>
              </div>
            </div>

            <label className="flex cursor-pointer items-center justify-between gap-3 border-t border-slate-200 pt-4 text-xs dark:border-slate-800">
              <div>
                <div className="font-medium text-slate-800 dark:text-slate-200">
                  {tr(
                    'Update Harga Emiten Otomatis Harian',
                    'Automatic Daily Stock Price Updates'
                  )}
                </div>
                <div className="text-slate-500 dark:text-slate-400">
                  {tr(
                    "Sinkronisasi otomatis harga saham JCI'S (.JK) setiap hari saat aplikasi dibuka",
                    "Automatically sync JCI'S (.JK) stock quotes daily when the app opens"
                  )}
                </div>
              </div>
              <input
                type="checkbox"
                checked={draftAutoUpdate}
                onChange={(e) => {
                  setDraftAutoUpdate(e.target.checked);
                  setBrokerFeedback('');
                }}
                className="h-4 w-4 rounded accent-[#5B21B6]"
              />
            </label>

            <label className="flex cursor-pointer items-center gap-2.5 text-xs text-slate-600 dark:text-slate-300">
              <input
                type="checkbox"
                checked={applyToExistingTrades}
                onChange={(e) => setApplyToExistingTrades(e.target.checked)}
                className="h-4 w-4 rounded accent-[#5B21B6]"
              />
              <span>
                {tr(
                  'Terapkan fee baru ini ke seluruh transaksi yang sudah tercatat',
                  'Apply these updated fee rates to all previously recorded trades'
                )}
              </span>
            </label>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="min-w-0 text-xs">
                {brokerFeedback ? (
                  <span
                    className={`font-medium ${
                      brokerFeedbackType === 'error'
                        ? 'text-rose-600 dark:text-rose-400'
                        : 'text-emerald-700 dark:text-emerald-400'
                    }`}
                  >
                    {brokerFeedback}
                  </span>
                ) : hasUnsavedBrokerChanges ? (
                  <span className="font-medium text-amber-600 dark:text-amber-400">
                    {tr(
                      'Ada perubahan belum disimpan — klik "Update Pengaturan".',
                      'Unsaved changes — click "Update Settings".'
                    )}
                  </span>
                ) : null}
              </div>
              <button
                type="submit"
                className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#5B21B6] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#4C1D95]"
              >
                <Check className="h-3.5 w-3.5" />
                <span>{tr('Update Pengaturan', 'Update Settings')}</span>
              </button>
            </div>
          </form>
        </section>

        {/* Daily Journal Reminder Settings */}
        <section className="td-card-interactive rounded-xl border border-slate-200 bg-white p-6 lg:col-span-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-start justify-between gap-3 pb-4">
            <div className="flex items-start gap-3">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-amber-500/10 text-amber-600 dark:bg-amber-500/15 dark:text-amber-400">
                <Bell className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  {tr('Pengingat Jurnal Harian', 'Daily Journal Reminder')}
                </h2>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  {tr(
                    "Jadwalkan pengingat setelah sesi 2 JCI'S tutup (16:00 WIB) untuk mengisi recap & refleksi.",
                    "Schedule a reminder after JCI'S market close (16:00 WIB) to log trades & reflection."
                  )}
                </p>
              </div>
            </div>
            <label className="relative inline-flex shrink-0 cursor-pointer items-center">
              <input
                type="checkbox"
                checked={reminderSettings.enabled}
                onChange={(e) =>
                  onUpdateReminderSettings({
                    ...reminderSettings,
                    enabled: e.target.checked,
                  })
                }
                className="peer sr-only"
              />
              <div className="h-5 w-9 rounded-full bg-slate-300 transition-colors peer-checked:bg-[#5B21B6] dark:bg-slate-700" />
              <div className="absolute left-0.5 top-0.5 h-4 w-4 rounded-full bg-white transition-transform peer-checked:translate-x-4" />
            </label>
          </div>

          <div className="space-y-4 border-t border-slate-200 pt-4 dark:border-slate-800">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                {tr('Jam Pengingat (WIB)', 'Reminder Time (WIB)')}
              </label>
              <input
                type="time"
                value={reminderSettings.timeWib}
                onChange={(e) =>
                  onUpdateReminderSettings({
                    ...reminderSettings,
                    timeWib: e.target.value,
                  })
                }
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 focus:border-[#5B21B6] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>

            <div>
              <div className="mb-1.5 text-xs font-medium text-slate-700 dark:text-slate-300">
                {tr('Hari Aktif Pengingat', 'Active Reminder Days')}
              </div>
              <div className="grid grid-cols-7 gap-1.5">
                {DAY_LABELS.map((d) => {
                  const active = reminderSettings.days.includes(d.value);
                  return (
                    <button
                      key={d.value}
                      type="button"
                      onClick={() => toggleDay(d.value)}
                      className={`rounded-md py-1.5 text-xs font-semibold transition-colors ${
                        active
                          ? 'bg-[#5B21B6] text-white'
                          : 'border border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-800'
                      }`}
                    >
                      {tr(d.labelId, d.labelEn)}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => void handleEnableBrowserNotif()}
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                {reminderSettings.browserNotifications
                  ? tr('Nonaktifkan Notifikasi Browser', 'Disable Browser Alerts')
                  : tr('Aktifkan Notifikasi Browser', 'Enable Browser Alerts')}
              </button>
              <button
                type="button"
                onClick={handleTestNotification}
                className="rounded-lg px-3 py-1.5 text-xs font-medium text-[#5B21B6] transition-colors hover:bg-slate-100 dark:text-violet-400 dark:hover:bg-slate-800"
              >
                {tr('Uji Notifikasi', 'Test Alert')}
              </button>
            </div>

            {notifFeedback && (
              <p className="text-xs text-slate-600 dark:text-slate-400">{notifFeedback}</p>
            )}
          </div>
        </section>
      </div>

      {/* Row 3: Google Drive Cross-Device Cloud Sync */}
      {onOpenDriveSync && (
        <section className="td-card-interactive rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div className="flex items-start gap-3">
              <div
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                  isDriveConnected
                    ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400'
                    : 'bg-[#5B21B6]/10 text-[#5B21B6] dark:bg-violet-500/15 dark:text-violet-400'
                }`}
              >
                <Cloud className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  {tr('Sinkronisasi Google Drive (Lintas Perangkat)', 'Google Drive Cloud Sync (Cross-Device)')}
                </h2>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  {isDriveConnected && driveUserEmail
                    ? tr(
                        `Terhubung dengan akun Google ${driveUserEmail}. Simpan atau muat seluruh transaksi, watchlist, Stockverse, dan gambar chart Anda.`,
                        `Connected to Google account ${driveUserEmail}. Save or restore all your trades, watchlists, Stockverse, and chart drawings.`
                      )
                    : tr(
                        'Tautkan akun Google Drive Anda agar seluruh data Matomemasu dapat disimpan dan dibuka kembali di perangkat lain.',
                        'Connect your Google Drive account to back up and restore all Matomemasu data on any device.'
                      )}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onOpenDriveSync}
              className={`inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-lg px-4 py-2 text-xs font-semibold transition-colors ${
                isDriveConnected
                  ? 'border border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 dark:border-emerald-700/70 dark:bg-emerald-950/40 dark:text-emerald-300 dark:hover:bg-emerald-950/70'
                  : 'bg-[#5B21B6] text-white hover:bg-[#4C1D95]'
              }`}
            >
              <Cloud className="h-3.5 w-3.5" />
              <span>
                {isDriveConnected
                  ? tr('Kelola Google Drive', 'Manage Google Drive')
                  : tr('Hubungkan Google Drive', 'Connect Google Drive')}
              </span>
            </button>
          </div>
        </section>
      )}

      {/* Row 4: Install PWA App on Laptop / Mobile */}
      <PWAInstallButton
        variant="settings"
        onInstalled={() =>
          onNotify?.(
            tr(
              'Matomemasu berhasil diinstall di perangkat ini!',
              'Matomemasu installed successfully on this device!'
            )
          )
        }
      />

      {/* Row 5: Journal Data Management & Local Drive Backup (.json) */}
      <section className="td-card-interactive rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div className="flex items-start gap-3">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300">
              <Database className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                {tr('Pengelolaan Data Jurnal & Backup File Lokal', 'Journal Data & Local Backup File')}
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                {tr(
                  'Data otomatis tersimpan di storage lokal perangkat. Anda juga dapat menyimpan atau memuat file cadangan .json ke Drive C / Data D.',
                  'Data is stored locally on your device. You can also export or restore a .json backup file to any local folder.'
                )}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {onExportLocalBackup && (
              <button
                type="button"
                onClick={onExportLocalBackup}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-[#5B21B6]/30 bg-[#5B21B6]/10 px-3.5 py-2 text-xs font-semibold text-[#5B21B6] transition-colors hover:bg-[#5B21B6]/15 dark:border-violet-400/30 dark:bg-violet-400/15 dark:text-violet-300 dark:hover:bg-violet-400/20"
              >
                <Download className="h-3.5 w-3.5" />
                <span>{tr('Simpan File Backup (.json)', 'Save Backup File (.json)')}</span>
              </button>
            )}

            {onImportLocalBackup && (
              <>
                <input
                  ref={backupFileInputRef}
                  type="file"
                  accept="application/json,.json"
                  onChange={(e) => void handleBackupFileSelected(e)}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => backupFileInputRef.current?.click()}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  <Upload className="h-3.5 w-3.5" />
                  <span>{tr('Muat File Backup (.json)', 'Load Backup File (.json)')}</span>
                </button>
              </>
            )}

            <button
              type="button"
              onClick={onResetToSampleData}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>{tr('Muat Data Sampel', 'Load Sample Data')}</span>
            </button>

            {confirmClear ? (
              <div className="inline-flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    onClearAllTrades();
                    setConfirmClear(false);
                  }}
                  className="rounded-lg bg-rose-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-rose-800"
                >
                  {tr('Konfirmasi Kosongkan', 'Confirm Clear All')}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-600 dark:border-slate-700 dark:text-slate-300"
                >
                  {tr('Batal', 'Cancel')}
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-rose-200 px-3.5 py-2 text-xs font-medium text-rose-700 transition-colors hover:bg-rose-50 dark:border-rose-900/60 dark:text-rose-400 dark:hover:bg-rose-950/40"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>{tr('Kosongkan Jurnal', 'Clear Journal')}</span>
              </button>
            )}
          </div>
        </div>

        {backupError && (
          <p className="mt-3 text-xs text-rose-600 dark:text-rose-400">{backupError}</p>
        )}

        {pendingImport && onImportLocalBackup && (
          <div className="mt-4 flex flex-col justify-between gap-3 rounded-xl border border-amber-300/90 bg-amber-50/80 p-3.5 sm:flex-row sm:items-center dark:border-amber-700/70 dark:bg-amber-950/35">
            <div className="text-xs text-slate-800 dark:text-slate-200">
              <p className="font-semibold">
                {tr(
                  `Muat data dari file "${pendingImport.fileName}"?`,
                  `Restore data from "${pendingImport.fileName}"?`
                )}
              </p>
              <p className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-300">
                {tr(
                  `Berisi ${pendingImport.payload.trades.length} transaksi, ${pendingImport.payload.dailyWatchlists?.length ?? 0} watchlist harian, dan ${pendingImport.payload.stockUniverse?.length ?? 0} kategori Stockverse. Data lokal saat ini akan diganti.`,
                  `Contains ${pendingImport.payload.trades.length} trades, ${pendingImport.payload.dailyWatchlists?.length ?? 0} daily watchlists, and ${pendingImport.payload.stockUniverse?.length ?? 0} Stockverse lists. Current local data will be replaced.`
                )}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={() => setPendingImport(null)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                {tr('Batal', 'Cancel')}
              </button>
              <button
                type="button"
                onClick={() => {
                  onImportLocalBackup(pendingImport.payload);
                  setPendingImport(null);
                }}
                className="rounded-lg bg-[#5B21B6] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#4C1D95]"
              >
                {tr('Ya, Muat File Ini', 'Yes, Restore File')}
              </button>
            </div>
          </div>
        )}

        <div className="mt-4 border-t border-slate-200 pt-3.5 font-mono text-[11px] tabular-nums text-slate-500 dark:border-slate-800 dark:text-slate-400">
          {tr('Tema aktif:', 'Active theme:')}{' '}
          <strong className="text-slate-700 dark:text-slate-200">
            {isDark ? 'Dark Mode' : 'Light Mode'}
          </strong>{' '}
          · {tr('Bahasa:', 'Language:')}{' '}
          <strong className="text-slate-700 dark:text-slate-200">
            {language === 'en' ? 'English (EN)' : 'Indonesia (ID)'}
          </strong>
        </div>
      </section>
    </div>
  );
};
