import React from 'react';
import { AlertTriangle, Loader2, Lock, LogOut, Moon, ShieldAlert, Sun } from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import { useLanguage } from '../contexts/LanguageContext';

interface PrivateAuthGateProps {
  status: 'checking' | 'unauthenticated' | 'unauthorized';
  userEmail?: string | null;
  errorMessage?: string | null;
  isSigningIn: boolean;
  isDark: boolean;
  onToggleTheme: () => void;
  onSignIn: () => void;
  onSwitchAccount: () => void;
}

export const PrivateAuthGate: React.FC<PrivateAuthGateProps> = ({
  status,
  userEmail,
  errorMessage,
  isSigningIn,
  isDark,
  onToggleTheme,
  onSignIn,
  onSwitchAccount,
}) => {
  const { tr } = useLanguage();

  return (
    <div className="app-brand-bg relative flex min-h-screen flex-col items-center justify-center overflow-hidden px-4 py-10 text-slate-900 dark:text-slate-100">
      {/* Subtle drifting brand vapor layers */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
        <div className="animate-vapor-a absolute -right-28 -top-24 h-[420px] w-[500px] rounded-full bg-[#5B21B6]/[0.14] blur-[110px] dark:bg-[#5B21B6]/[0.32]" />
        <div className="animate-vapor-b absolute -left-32 bottom-[-100px] h-[380px] w-[480px] rounded-full bg-white/85 blur-[100px] dark:bg-[#4C1D95]/[0.24]" />
      </div>

      {/* Top-right theme switch */}
      <button
        type="button"
        onClick={onToggleTheme}
        title={isDark ? tr('Beralih ke Light Mode', 'Switch to Light Mode') : tr('Beralih ke Dark Mode', 'Switch to Dark Mode')}
        aria-label={isDark ? tr('Beralih ke Light Mode', 'Switch to Light Mode') : tr('Beralih ke Dark Mode', 'Switch to Dark Mode')}
        className="fixed right-4 top-4 z-20 flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200/90 bg-white/85 text-slate-600 backdrop-blur-xs transition-colors hover:bg-slate-50 hover:text-slate-900 dark:border-slate-700/90 dark:bg-slate-900/80 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
      >
        {isDark ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4" />}
      </button>

      <div className="relative z-10 w-full max-w-md rounded-2xl border border-slate-200/90 bg-white/92 p-7 text-center shadow-[0_24px_60px_-20px_rgba(91,33,182,0.22)] backdrop-blur-md sm:p-8 dark:border-slate-800 dark:bg-slate-900/90 dark:shadow-[0_24px_60px_-20px_rgba(0,0,0,0.65)]">
        {/* Brand Logo */}
        <div className="mx-auto mb-5 flex items-center justify-center">
          <div className="rounded-2xl border border-white/80 bg-white/85 p-1.5 shadow-[0_14px_34px_-12px_rgba(91,33,182,0.3)] dark:border-[#5B21B6]/40 dark:bg-slate-950/75">
            <BrandLogo size="lg" className="h-16 w-16 rounded-xl ring-0" />
          </div>
        </div>

        <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white">
          Matomemasu
        </h1>
        <p className="mt-1 text-xs font-medium text-slate-500 dark:text-slate-400">
          {tr("Ruang Jurnal & Charting JCI'S", "JCI'S Trading Journal & Charting Space")}
        </p>

        {status === 'checking' ? (
          <div className="mt-8 flex flex-col items-center justify-center gap-3 py-4">
            <Loader2 className="h-6 w-6 animate-spin text-[#5B21B6] dark:text-violet-400" />
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {tr('Memverifikasi akses akun Google...', 'Verifying Google account access...')}
            </p>
          </div>
        ) : status === 'unauthorized' ? (
          <div className="mt-6 space-y-4">
            <div className="rounded-xl border border-rose-200 bg-rose-50/80 p-4 text-left dark:border-rose-900/60 dark:bg-rose-950/35">
              <div className="flex items-start gap-2.5">
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
                <div className="min-w-0 space-y-1">
                  <p className="text-xs font-bold text-rose-800 dark:text-rose-300">
                    {tr('Akses Ditolak — Akun Belum Diundang', 'Access Denied — Account Not Invited')}
                  </p>
                  <p className="text-[11px] leading-relaxed text-rose-700/90 dark:text-rose-300/90">
                    {tr(
                      'Akun Google yang Anda gunakan tidak terdaftar dalam daftar akses privat Matomemasu.',
                      'The Google account you signed in with is not on the private access list for Matomemasu.'
                    )}
                  </p>
                  {userEmail && (
                    <p className="truncate pt-1 font-mono text-[11px] font-semibold text-rose-900 dark:text-rose-200">
                      {userEmail}
                    </p>
                  )}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={onSwitchAccount}
              disabled={isSigningIn}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#5B21B6] px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#4C1D95] disabled:opacity-60"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>{tr('Keluar & Masuk dengan Akun Google Lain', 'Sign Out & Try Another Google Account')}</span>
            </button>
          </div>
        ) : (
          <div className="mt-6 space-y-5">
            <div className="rounded-xl border border-slate-200/80 bg-slate-50/80 px-4 py-3.5 text-xs leading-relaxed text-slate-600 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-300">
              <div className="mb-1.5 flex items-center justify-center gap-1.5 font-semibold text-slate-900 dark:text-white">
                <Lock className="h-3.5 w-3.5 text-[#5B21B6] dark:text-violet-400" />
                <span>{tr('Akses Privat Khusus Pemilik & Undangan', 'Private Access — Owner & Invited Only')}</span>
              </div>
              <p>
                {tr(
                  'Masuk menggunakan akun Google Anda untuk membuka aplikasi Matomemasu.',
                  'Sign in with your authorized Google account to open Matomemasu.'
                )}
              </p>
            </div>

            {errorMessage && (
              <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-left text-xs text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{errorMessage}</span>
              </div>
            )}

            {/* Official Material Sign in with Google button */}
            <div className="flex justify-center">
              <button
                type="button"
                onClick={onSignIn}
                disabled={isSigningIn}
                className="inline-flex h-11 w-full items-center justify-center gap-3 rounded-xl border border-[#747775] bg-white px-5 text-sm font-medium text-[#1F1F1F] shadow-xs transition-colors hover:bg-[#F8F9FA] disabled:cursor-wait disabled:opacity-60 dark:border-slate-600 dark:bg-[#131314] dark:text-[#E3E3E3] dark:hover:bg-[#1F1F21]"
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
                    ? tr('Memverifikasi akun Google...', 'Signing in with Google...')
                    : 'Sign in with Google'}
                </span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
