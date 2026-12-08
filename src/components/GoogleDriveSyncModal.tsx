import React, { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  AlertTriangle,
  CheckCircle2,
  Cloud,
  CloudDownload,
  CloudUpload,
  FileJson,
  Loader2,
  LogOut,
  RefreshCw,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import {
  DRIVE_BACKUP_FILENAME,
  countChartDrawings,
  deleteDriveBackup,
  downloadDriveBackup,
  findDriveBackupFile,
  saveDriveBackup,
  type DriveBackupFileMeta,
  type MatomemasuCloudBackupPayload,
} from '../services/googleDriveSync';
import { useLanguage } from '../contexts/LanguageContext';

interface GoogleDriveSyncModalProps {
  isOpen: boolean;
  onClose: () => void;
  user: User | null;
  hasAccessToken: boolean;
  isSigningIn: boolean;
  onSignIn: () => Promise<boolean>;
  onSignOut: () => Promise<void>;
  buildLocalBackupPayload: () => MatomemasuCloudBackupPayload;
  onApplyCloudBackup: (payload: MatomemasuCloudBackupPayload) => void;
  onNotify: (msg: string) => void;
}

type PendingAction = 'save' | 'restore' | 'delete' | null;

function formatModifiedTime(iso: string, lang: 'id' | 'en'): string {
  try {
    const dt = new Date(iso);
    if (Number.isNaN(dt.getTime())) return iso;
    return new Intl.DateTimeFormat(lang === 'id' ? 'id-ID' : 'en-GB', {
      timeZone: 'Asia/Jakarta',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(dt) + ' WIB';
  } catch {
    return iso;
  }
}

export const GoogleDriveSyncModal: React.FC<GoogleDriveSyncModalProps> = ({
  isOpen,
  onClose,
  user,
  hasAccessToken,
  isSigningIn,
  onSignIn,
  onSignOut,
  buildLocalBackupPayload,
  onApplyCloudBackup,
  onNotify,
}) => {
  const { language, tr } = useLanguage();
  const [driveFile, setDriveFile] = useState<DriveBackupFileMeta | null>(null);
  const [cloudPreview, setCloudPreview] = useState<MatomemasuCloudBackupPayload | null>(null);
  const [isChecking, setIsChecking] = useState(false);
  const [isMutating, setIsMutating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [pendingAction, setPendingAction] = useState<PendingAction>(null);

  const checkCloudBackup = async () => {
    setIsChecking(true);
    setErrorMsg(null);
    try {
      const meta = await findDriveBackupFile();
      setDriveFile(meta);
      if (meta) {
        const payload = await downloadDriveBackup(meta.id);
        setCloudPreview(payload);
      } else {
        setCloudPreview(null);
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      if (message === 'AUTH_REQUIRED' || message === 'AUTH_EXPIRED') {
        setErrorMsg(
          tr(
            'Sesi Google Drive belum aktif atau sudah kedaluwarsa. Silakan masuk kembali dengan Google.',
            'Google Drive session is inactive or expired. Please sign in with Google again.'
          )
        );
      } else {
        setErrorMsg(message);
      }
    } finally {
      setIsChecking(false);
    }
  };

  useEffect(() => {
    if (!isOpen) {
      setPendingAction(null);
      setErrorMsg(null);
      return;
    }
    if (user && hasAccessToken) {
      void checkCloudBackup();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, user, hasAccessToken]);

  if (!isOpen) return null;

  const localPayload = buildLocalBackupPayload();
  const localDrawingsCount = countChartDrawings(localPayload.chartDrawings);
  const cloudDrawingsCount = countChartDrawings(cloudPreview?.chartDrawings);

  const handleConnectClick = async () => {
    setErrorMsg(null);
    const ok = await onSignIn();
    if (ok) {
      await checkCloudBackup();
    }
  };

  const handleConfirmAction = async () => {
    if (!pendingAction) return;
    setIsMutating(true);
    setErrorMsg(null);
    try {
      if (pendingAction === 'save') {
        const freshPayload = buildLocalBackupPayload();
        const savedMeta = await saveDriveBackup(freshPayload, driveFile?.id ?? null);
        setDriveFile(savedMeta);
        setCloudPreview(freshPayload);
        setPendingAction(null);
        onNotify(
          tr(
            `Data Matomemasu berhasil disimpan ke Google Drive (${DRIVE_BACKUP_FILENAME}).`,
            `Matomemasu data saved to Google Drive (${DRIVE_BACKUP_FILENAME}).`
          )
        );
      } else if (pendingAction === 'restore') {
        let payloadToApply = cloudPreview;
        if (!payloadToApply && driveFile) {
          payloadToApply = await downloadDriveBackup(driveFile.id);
        }
        if (!payloadToApply) {
          throw new Error(tr('File cadangan Google Drive tidak ditemukan.', 'Google Drive backup not found.'));
        }
        onApplyCloudBackup(payloadToApply);
        setPendingAction(null);
        onNotify(
          tr(
            'Seluruh data dari Google Drive berhasil dimuat ke perangkat ini.',
            'All Google Drive data restored to this device.'
          )
        );
        onClose();
      } else if (pendingAction === 'delete' && driveFile) {
        await deleteDriveBackup(driveFile.id);
        setDriveFile(null);
        setCloudPreview(null);
        setPendingAction(null);
        onNotify(
          tr(
            'File cadangan di Google Drive telah dihapus.',
            'Backup file deleted from Google Drive.'
          )
        );
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      if (message === 'AUTH_REQUIRED' || message === 'AUTH_EXPIRED') {
        setErrorMsg(
          tr(
            'Sesi Google Drive kedaluwarsa. Silakan klik "Sign in with Google" kembali.',
            'Google Drive session expired. Please click "Sign in with Google" again.'
          )
        );
      } else {
        setErrorMsg(message);
      }
      setPendingAction(null);
    } finally {
      setIsMutating(false);
    }
  };

  const isConnected = Boolean(user && hasAccessToken);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="gdrive-sync-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#5B21B6]/10 text-[#5B21B6] dark:bg-violet-500/15 dark:text-violet-400">
              <Cloud className="h-5 w-5" />
            </div>
            <div>
              <h2
                id="gdrive-sync-title"
                className="text-sm font-bold text-slate-900 dark:text-white"
              >
                {tr('Sinkronisasi Google Drive', 'Google Drive Cloud Sync')}
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {tr(
                  'Buka & sinkronkan data Matomemasu lintas perangkat',
                  'Access & sync Matomemasu data across devices'
                )}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={tr('Tutup', 'Close')}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-[78vh] space-y-4 overflow-y-auto px-5 py-4">
          {errorMsg && (
            <div className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {!isConnected ? (
            <div className="space-y-4 py-2 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-[#5B21B6] dark:bg-slate-800 dark:text-violet-400">
                <ShieldCheck className="h-6 w-6" />
              </div>
              <div className="space-y-1.5">
                <p className="text-sm font-semibold text-slate-900 dark:text-white">
                  {tr(
                    'Tautkan Akun Google Drive Anda',
                    'Connect Your Google Drive Account'
                  )}
                </p>
                <p className="mx-auto max-w-md text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                  {tr(
                    'Matomemasu hanya membuat dan membaca file cadangannya sendiri (matomemasu-cloud-sync.json) di Google Drive Anda—tidak mengakses file pribadi lainnya. Saat dibuka di perangkat baru, cukup masuk dengan akun Google yang sama agar semua data langsung muncul.',
                    'Matomemasu only creates and reads its own backup file (matomemasu-cloud-sync.json) in your Google Drive—never accessing your other private files. On a new device, simply sign in with the same Google account to restore everything.'
                  )}
                </p>
              </div>

              {/* Official Google Sign-In Material Button */}
              <div className="flex justify-center pt-1">
                <button
                  type="button"
                  onClick={() => void handleConnectClick()}
                  disabled={isSigningIn}
                  className="inline-flex h-10 items-center gap-3 rounded-lg border border-[#747775] bg-white px-4 text-sm font-medium text-[#1F1F1F] shadow-xs transition-colors hover:bg-[#F8F9FA] disabled:cursor-wait disabled:opacity-60 dark:border-slate-600 dark:bg-[#131314] dark:text-[#E3E3E3] dark:hover:bg-[#1F1F21]"
                >
                  {isSigningIn ? (
                    <Loader2 className="h-4 w-4 animate-spin text-[#4285F4]" />
                  ) : (
                    <svg
                      version="1.1"
                      xmlns="http://www.w3.org/2000/svg"
                      viewBox="0 0 48 48"
                      className="h-4 w-4 shrink-0"
                    >
                      <path
                        fill="#EA4335"
                        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                      />
                      <path
                        fill="#4285F4"
                        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                      />
                      <path
                        fill="#34A853"
                        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                      />
                      <path fill="none" d="M0 0h48v48H0z" />
                    </svg>
                  )}
                  <span>
                    {isSigningIn
                      ? tr('Menghubungkan...', 'Connecting...')
                      : 'Sign in with Google'}
                  </span>
                </button>
              </div>
            </div>
          ) : (
            <>
              {/* Connected Google Account Bar */}
              <div className="flex items-center justify-between gap-3 rounded-xl border border-emerald-200/80 bg-emerald-50/60 px-3.5 py-2.5 dark:border-emerald-900/60 dark:bg-emerald-950/30">
                <div className="flex min-w-0 items-center gap-2.5">
                  {user?.photoURL ? (
                    <img
                      src={user.photoURL}
                      alt={user.displayName ?? 'Google'}
                      referrerPolicy="no-referrer"
                      className="h-8 w-8 shrink-0 rounded-full border border-emerald-300 dark:border-emerald-700"
                    />
                  ) : (
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-xs font-bold text-white">
                      {(user?.displayName || user?.email || 'G')[0].toUpperCase()}
                    </div>
                  )}
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                      <span className="truncate text-xs font-semibold text-slate-900 dark:text-white">
                        {user?.displayName || tr('Akun Google Terhubung', 'Google Connected')}
                      </span>
                    </div>
                    <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                      {user?.email}
                    </p>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => void checkCloudBackup()}
                    disabled={isChecking || isMutating}
                    title={tr('Periksa ulang file Google Drive', 'Refresh Google Drive status')}
                    className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${isChecking ? 'animate-spin' : ''}`} />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPendingAction(null);
                      void onSignOut();
                    }}
                    disabled={isMutating}
                    title={tr('Putuskan akun Google', 'Disconnect Google account')}
                    className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-[11px] font-semibold text-slate-600 transition-colors hover:bg-rose-50 hover:text-rose-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-rose-950/40 dark:hover:text-rose-400"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    <span>{tr('Keluar', 'Sign out')}</span>
                  </button>
                </div>
              </div>

              {/* Cloud File Status vs Local Summary */}
              {isChecking ? (
                <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50/70 py-8 dark:border-slate-800 dark:bg-slate-950/50">
                  <Loader2 className="h-5 w-5 animate-spin text-[#5B21B6] dark:text-violet-400" />
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {tr('Memeriksa cadangan di Google Drive...', 'Checking Google Drive backup...')}
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {/* Google Drive Cloud Snapshot Card */}
                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-950/60">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900 dark:text-white">
                      <FileJson className="h-3.5 w-3.5 text-[#5B21B6] dark:text-violet-400" />
                      <span>{tr('Data di Google Drive', 'Data in Google Drive')}</span>
                    </div>
                    {driveFile && cloudPreview ? (
                      <>
                        <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                          {tr('Diperbarui:', 'Updated:')}{' '}
                          <span className="font-mono font-medium text-slate-700 dark:text-slate-300">
                            {formatModifiedTime(driveFile.modifiedTime, language)}
                          </span>
                        </p>
                        <ul className="mt-2.5 space-y-1 text-[11px] text-slate-600 tabular-nums dark:text-slate-300">
                          <li>• {cloudPreview.trades.length} {tr('transaksi', 'trades')}</li>
                          <li>• {cloudPreview.dailyWatchlists?.length ?? 0} {tr('watchlist harian', 'daily watchlists')}</li>
                          <li>• {cloudPreview.stockUniverse?.length ?? 0} {tr('kategori Stockverse', 'Stockverse lists')}</li>
                          <li>• {(cloudPreview.reflections?.length ?? 0) + (cloudPreview.theses?.length ?? 0) + (cloudPreview.studyCases?.length ?? 0)} {tr('jurnal & study case', 'notes & study cases')}</li>
                          <li>• {cloudDrawingsCount} {tr('gambar chart', 'chart drawings')}</li>
                        </ul>
                      </>
                    ) : (
                      <p className="mt-2 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                        {tr(
                          'Belum ada file cadangan Matomemasu di Google Drive Anda. Simpan data dari perangkat ini untuk memulai sinkronisasi.',
                          'No Matomemasu backup found in your Google Drive yet. Save data from this device to start syncing.'
                        )}
                      </p>
                    )}
                  </div>

                  {/* Local Device Snapshot Card */}
                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-950/60">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900 dark:text-white">
                      <Cloud className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                      <span>{tr('Data di Perangkat Ini', 'Data on This Device')}</span>
                    </div>
                    <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                      {tr('Siap disimpan ke Drive', 'Ready to back up to Drive')}
                    </p>
                    <ul className="mt-2.5 space-y-1 text-[11px] text-slate-600 tabular-nums dark:text-slate-300">
                      <li>• {localPayload.trades.length} {tr('transaksi', 'trades')}</li>
                      <li>• {localPayload.dailyWatchlists.length} {tr('watchlist harian', 'daily watchlists')}</li>
                      <li>• {localPayload.stockUniverse.length} {tr('kategori Stockverse', 'Stockverse lists')}</li>
                      <li>• {localPayload.reflections.length + (localPayload.theses?.length ?? 0) + localPayload.studyCases.length} {tr('jurnal & study case', 'notes & study cases')}</li>
                      <li>• {localDrawingsCount} {tr('gambar chart', 'chart drawings')}</li>
                    </ul>
                  </div>
                </div>
              )}

              {/* Explicit Confirmation Box for Mutating / Destructive Operations */}
              {pendingAction ? (
                <div className="rounded-xl border border-amber-300/90 bg-amber-50/80 p-4 dark:border-amber-700/70 dark:bg-amber-950/35">
                  <div className="flex items-start gap-2.5">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <p className="text-xs font-bold text-slate-900 dark:text-white">
                        {pendingAction === 'save'
                          ? driveFile
                            ? tr(
                                `Timpa file "${DRIVE_BACKUP_FILENAME}" di Google Drive?`,
                                `Overwrite "${DRIVE_BACKUP_FILENAME}" on Google Drive?`
                              )
                            : tr(
                                `Buat file "${DRIVE_BACKUP_FILENAME}" di Google Drive?`,
                                `Create "${DRIVE_BACKUP_FILENAME}" on Google Drive?`
                              )
                          : pendingAction === 'restore'
                            ? tr(
                                'Muat data Google Drive ke perangkat ini?',
                                'Load Google Drive data onto this device?'
                              )
                            : tr(
                                `Hapus permanen "${DRIVE_BACKUP_FILENAME}" dari Google Drive?`,
                                `Permanently delete "${DRIVE_BACKUP_FILENAME}" from Google Drive?`
                              )}
                      </p>
                      <p className="text-[11px] leading-relaxed text-slate-700 dark:text-slate-300">
                        {pendingAction === 'save'
                          ? tr(
                              `Akan menyimpan ${localPayload.trades.length} transaksi, ${localPayload.dailyWatchlists.length} watchlist, ${localPayload.stockUniverse.length} Stockverse, ${localPayload.reflections.length + (localPayload.theses?.length ?? 0) + localPayload.studyCases.length} catatan jurnal, dan ${localDrawingsCount} gambar chart dari perangkat ini ke Google Drive.`,
                              `Will save ${localPayload.trades.length} trades, ${localPayload.dailyWatchlists.length} watchlists, ${localPayload.stockUniverse.length} Stockverse categories, ${localPayload.reflections.length + (localPayload.theses?.length ?? 0) + localPayload.studyCases.length} journal notes, and ${localDrawingsCount} chart drawings from this device to Google Drive.`
                            )
                          : pendingAction === 'restore'
                            ? tr(
                                `Data lokal di perangkat ini akan digantikan dengan data dari Google Drive (${cloudPreview?.trades.length ?? 0} transaksi, ${cloudPreview?.dailyWatchlists?.length ?? 0} watchlist, ${cloudPreview?.stockUniverse?.length ?? 0} Stockverse, ${cloudDrawingsCount} gambar chart).`,
                                `Local data on this device will be replaced with your Google Drive snapshot (${cloudPreview?.trades.length ?? 0} trades, ${cloudPreview?.dailyWatchlists?.length ?? 0} watchlists, ${cloudPreview?.stockUniverse?.length ?? 0} Stockverse categories, ${cloudDrawingsCount} chart drawings).`
                              )
                            : tr(
                                'File cadangan di Google Drive akan dihapus permanen. Data lokal di perangkat ini tidak akan terhapus.',
                                'The backup file in Google Drive will be permanently deleted. Local data on this device will remain intact.'
                              )}
                      </p>
                      <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
                        <button
                          type="button"
                          onClick={() => setPendingAction(null)}
                          disabled={isMutating}
                          className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                        >
                          {tr('Batal', 'Cancel')}
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleConfirmAction()}
                          disabled={isMutating}
                          className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold text-white transition-colors disabled:opacity-60 ${
                            pendingAction === 'delete'
                              ? 'bg-rose-600 hover:bg-rose-700'
                              : 'bg-[#5B21B6] hover:bg-[#4C1D95]'
                          }`}
                        >
                          {isMutating && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                          <span>
                            {pendingAction === 'save'
                              ? tr('Ya, Simpan ke Drive', 'Yes, Save to Drive')
                              : pendingAction === 'restore'
                                ? tr('Ya, Muat dari Drive', 'Yes, Restore from Drive')
                                : tr('Ya, Hapus dari Drive', 'Yes, Delete from Drive')}
                          </span>
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="space-y-2 pt-1">
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <button
                      type="button"
                      onClick={() => setPendingAction('restore')}
                      disabled={!driveFile || isChecking || isMutating}
                      className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#5B21B6]/30 bg-[#5B21B6]/10 px-4 py-2.5 text-xs font-semibold text-[#5B21B6] transition-colors hover:bg-[#5B21B6]/15 disabled:cursor-not-allowed disabled:opacity-45 dark:border-violet-400/30 dark:bg-violet-400/15 dark:text-violet-300 dark:hover:bg-violet-400/20"
                    >
                      <CloudDownload className="h-4 w-4" />
                      <span>{tr('Muat dari Google Drive', 'Load from Google Drive')}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setPendingAction('save')}
                      disabled={isChecking || isMutating}
                      className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#5B21B6] px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#4C1D95] disabled:opacity-50"
                    >
                      <CloudUpload className="h-4 w-4" />
                      <span>
                        {driveFile
                          ? tr('Simpan & Perbarui Drive', 'Save & Update Drive')
                          : tr('Simpan ke Google Drive', 'Save to Google Drive')}
                      </span>
                    </button>
                  </div>

                  {driveFile && (
                    <div className="flex justify-end pt-1">
                      <button
                        type="button"
                        onClick={() => setPendingAction('delete')}
                        disabled={isChecking || isMutating}
                        className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-rose-600 transition-colors hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/40"
                      >
                        <Trash2 className="h-3 w-3" />
                        <span>{tr('Hapus cadangan di Google Drive', 'Delete Google Drive backup')}</span>
                      </button>
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
