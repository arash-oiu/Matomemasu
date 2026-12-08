import React, { useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  Laptop,
  RefreshCw,
  Share,
  Smartphone,
  WifiOff,
  X,
} from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';
import { useLanguage } from '../contexts/LanguageContext';

interface PWAInstallButtonProps {
  variant?: 'hero' | 'topbar' | 'settings';
  onInstalled?: () => void;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  variant = 'topbar',
  onInstalled,
}) => {
  const { tr } = useLanguage();
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  // In hero and topbar, hide completely when already running as an installed standalone PWA
  if (isInstalled && variant !== 'settings') {
    return null;
  }

  // In topbar, only show when native install prompt is available or on iOS (keeps topbar uncluttered)
  if (variant === 'topbar' && !isInstallable && !isIOS) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      const accepted = await install();
      if (accepted) {
        onInstalled?.();
      }
      return;
    }
    setShowGuide(true);
  };

  if (variant === 'settings') {
    return (
      <>
        <section className="td-card-interactive rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div className="flex items-start gap-3">
              <div
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                  isInstalled
                    ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400'
                    : 'bg-[#5B21B6]/10 text-[#5B21B6] dark:bg-violet-500/15 dark:text-violet-400'
                }`}
              >
                {isInstalled ? <CheckCircle2 className="h-4 w-4" /> : <Laptop className="h-4 w-4" />}
              </div>
              <div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  {tr('Install Aplikasi di Laptop / HP (PWA)', 'Install App on Laptop / Phone (PWA)')}
                </h2>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  {isInstalled
                    ? tr(
                        'Matomemasu sudah berjalan sebagai aplikasi terinstall (mode standalone) di perangkat ini.',
                        'Matomemasu is already running as an installed standalone app on this device.'
                      )
                    : tr(
                        'Pasang Matomemasu ke Desktop / Start Menu atau layar utama HP agar terbuka di jendela khusus tanpa bar browser dan dapat diakses cepat.',
                        'Install Matomemasu to your Desktop / Start Menu or Home Screen for a dedicated standalone window and instant access.'
                      )}
                </p>
              </div>
            </div>

            {isInstalled ? (
              <div className="flex shrink-0 flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700 dark:border-emerald-800/70 dark:bg-emerald-950/40 dark:text-emerald-300">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>{tr('Sudah Terinstall', 'Installed')}</span>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    void (async () => {
                      if ('serviceWorker' in navigator) {
                        const regs = await navigator.serviceWorker.getRegistrations();
                        await Promise.all(regs.map((r) => r.update().catch(() => {})));
                      }
                      window.location.reload();
                    })();
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>{tr('Perbarui Versi', 'Check Update')}</span>
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => void handleClick()}
                className="inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-lg bg-[#5B21B6] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#4C1D95]"
              >
                <Download className="h-3.5 w-3.5" />
                <span>
                  {isInstallable
                    ? tr('Install Aplikasi', 'Install App')
                    : isIOS
                      ? tr('Cara Install di iPhone / iPad', 'Install on iPhone / iPad')
                      : tr('Cara Install di Laptop', 'How to Install on Laptop')}
                </span>
              </button>
            )}
          </div>
        </section>

        {showGuide && <InstallGuideModal isIOS={isIOS} onClose={() => setShowGuide(false)} />}
      </>
    );
  }

  if (variant === 'hero') {
    return (
      <>
        <button
          type="button"
          onClick={() => void handleClick()}
          title={tr(
            'Install Matomemasu sebagai aplikasi di laptop atau HP Anda',
            'Install Matomemasu as an app on your laptop or phone'
          )}
          className="inline-flex h-11 items-center gap-2 rounded-xl border border-slate-300/90 bg-white/85 px-5 text-sm font-semibold text-slate-800 backdrop-blur-xs transition-all hover:-translate-y-0.5 hover:border-[#5B21B6]/50 hover:text-[#5B21B6] dark:border-slate-700 dark:bg-slate-900/80 dark:text-slate-100 dark:hover:border-violet-400/50 dark:hover:text-violet-300"
        >
          <Download className="h-4 w-4 text-[#5B21B6] dark:text-violet-400" />
          <span>{tr('Install Aplikasi', 'Install App')}</span>
        </button>

        {showGuide && <InstallGuideModal isIOS={isIOS} onClose={() => setShowGuide(false)} />}
      </>
    );
  }

  // Topbar compact button (shown when native beforeinstallprompt is ready or on iOS)
  return (
    <>
      <button
        type="button"
        onClick={() => void handleClick()}
        title={tr('Install Matomemasu di perangkat ini', 'Install Matomemasu on this device')}
        aria-label={tr('Install Matomemasu', 'Install Matomemasu')}
        className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#5B21B6]/30 bg-[#5B21B6]/10 px-2.5 text-xs font-semibold text-[#5B21B6] transition-colors hover:bg-[#5B21B6]/15 dark:border-violet-400/35 dark:bg-violet-400/15 dark:text-violet-300 dark:hover:bg-violet-400/20"
      >
        <Download className="h-3.5 w-3.5" />
        <span className="hidden md:inline">{tr('Install', 'Install')}</span>
      </button>

      {showGuide && <InstallGuideModal isIOS={isIOS} onClose={() => setShowGuide(false)} />}
    </>
  );
};

interface InstallGuideModalProps {
  isIOS: boolean;
  onClose: () => void;
}

const InstallGuideModal: React.FC<InstallGuideModalProps> = ({ isIOS, onClose }) => {
  const { tr } = useLanguage();
  const [copied, setCopied] = useState(false);

  const isInIframe =
    typeof window !== 'undefined' &&
    (() => {
      try {
        return window.self !== window.top;
      } catch {
        return true;
      }
    })();

  const appUrl = typeof window !== 'undefined' ? window.location.origin : '';

  const handleCopyUrl = async () => {
    if (!appUrl) return;
    try {
      await navigator.clipboard.writeText(appUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pwa-install-guide-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#5B21B6]/10 text-[#5B21B6] dark:bg-violet-500/15 dark:text-violet-400">
              {isIOS ? <Smartphone className="h-5 w-5" /> : <Laptop className="h-5 w-5" />}
            </div>
            <div>
              <h3
                id="pwa-install-guide-title"
                className="text-sm font-bold text-slate-900 dark:text-white"
              >
                {isIOS
                  ? tr('Install di iPhone / iPad', 'Install on iPhone / iPad')
                  : tr('Install Matomemasu di Laptop', 'Install Matomemasu on Laptop')}
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {tr('Mode aplikasi mandiri (PWA)', 'Standalone Progressive Web App')}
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

        <div className="space-y-3.5 px-5 py-4 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
          {isInIframe && appUrl && (
            <div className="space-y-2 rounded-xl border border-[#5B21B6]/25 bg-[#5B21B6]/[0.05] p-3.5 dark:border-violet-400/30 dark:bg-violet-400/10">
              <p className="text-xs font-semibold text-slate-900 dark:text-white">
                {tr(
                  'Langkah 1: Buka Matomemasu di Tab Browser Penuh',
                  'Step 1: Open Matomemasu in a Full Browser Tab'
                )}
              </p>
              <p className="text-[11px] text-slate-600 dark:text-slate-300">
                {tr(
                  'Saat ini aplikasi sedang dibuka di dalam pratinjau. Buka langsung di tab sendiri dulu agar yang terinstall benar-benar Matomemasu:',
                  'The app is currently inside a preview frame. Open it directly in its own tab first so the browser installs Matomemasu itself:'
                )}
              </p>
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <a
                  href={appUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#5B21B6] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#4C1D95]"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  <span>{tr('Buka di Tab Baru', 'Open in New Tab')}</span>
                </a>
                <button
                  type="button"
                  onClick={() => void handleCopyUrl()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                >
                  {copied ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                      <span>{tr('Tautan Disalin', 'Link Copied')}</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      <span>{tr('Salin Tautan', 'Copy Link')}</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          )}

          {isIOS ? (
            <ol className="list-decimal space-y-2 pl-4">
              <li>
                {tr(
                  'Buka tautan aplikasi Matomemasu langsung di browser Safari.',
                  'Open the Matomemasu app link directly in Safari.'
                )}
              </li>
              <li>
                <span className="inline-flex items-center gap-1 font-semibold text-slate-900 dark:text-white">
                  <Share className="inline h-3.5 w-3.5" />
                  {tr('Ketuk tombol Bagikan (Share)', 'Tap the Share button')}
                </span>{' '}
                {tr('di bilah bawah Safari.', 'in the Safari toolbar.')}
              </li>
              <li>
                {tr(
                  'Gulir ke bawah lalu pilih "Tambahkan ke Layar Utama" (Add to Home Screen).',
                  'Scroll down and tap "Add to Home Screen".'
                )}
              </li>
            </ol>
          ) : (
            <ol className="list-decimal space-y-2 pl-4">
              <li>
                {tr(
                  'Setelah Matomemasu terbuka di tab penuh (Chrome atau Edge), klik tombol "Install Aplikasi" di halaman Home atau ikon Install di ujung kanan address bar.',
                  'Once Matomemasu is open in a full tab (Chrome or Edge), click "Install App" on the Home screen or the Install icon in the address bar.'
                )}
              </li>
              <li>
                {tr(
                  'Klik "Install" pada jendela konfirmasi. Ikon Matomemasu akan muncul di Desktop / Start Menu sebagai aplikasi mandiri.',
                  'Click "Install" in the confirmation prompt. Matomemasu will appear on your Desktop / Start Menu as a standalone app.'
                )}
              </li>
            </ol>
          )}

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-[11px] text-slate-600 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-400">
            {tr(
              'Tips: Untuk menyimpan file cadangan ke Drive C atau Data D secara langsung, gunakan tombol "Simpan File Backup (.json)" di menu Pengaturan atau aktifkan sinkronisasi Google Drive.',
              'Tip: To save a backup file directly to Drive C or D, use "Save Backup File (.json)" in Settings or sync with Google Drive.'
            )}
          </div>
        </div>

        <div className="flex justify-end border-t border-slate-200 px-5 py-3 dark:border-slate-800">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-[#5B21B6] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#4C1D95]"
          >
            {tr('Mengerti', 'Got it')}
          </button>
        </div>
      </div>
    </div>
  );
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  const { tr } = useLanguage();

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-4 left-4 z-50 flex items-center gap-2 rounded-lg border border-amber-400/40 bg-amber-600 px-3 py-1.5 text-xs font-medium text-white shadow-lg"
    >
      <WifiOff className="h-3.5 w-3.5 shrink-0" />
      <span>
        {tr(
          'Mode Offline — Menggunakan data lokal tersimpan.',
          'Offline Mode — Using locally cached data.'
        )}
      </span>
    </div>
  );
};
