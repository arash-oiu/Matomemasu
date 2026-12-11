import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  CandlestickChart,
  Cloud,
  Globe,
  LayoutDashboard,
  Moon,
  Sun,
} from 'lucide-react';
import type { ActiveTab } from '../types';
import { BrandLogo } from './BrandLogo';
import { AppFooter } from './AppFooter';
import { PWAInstallButton } from './PWAInstallButton';
import { useLanguage } from '../contexts/LanguageContext';

interface HomeViewProps {
  isDark: boolean;
  onToggleTheme: () => void;
  onNavigate: (tab: ActiveTab) => void;
  isDriveConnected?: boolean;
  driveUserEmail?: string | null;
  onOpenDriveSync?: () => void;
  stats: {
    emitenCount: number;
    tradeCount: number;
    watchlistCount: number;
    stockverseCount: number;
  };
}

export const HomeView: React.FC<HomeViewProps> = ({
  isDark,
  onToggleTheme,
  onNavigate,
  isDriveConnected = false,
  driveUserEmail = null,
  onOpenDriveSync,
  stats,
}) => {
  const { language, toggleLanguage, tr } = useLanguage();
  const [statIndex, setStatIndex] = useState(0);

  const statItems = [
    {
      value: stats.emitenCount.toLocaleString('id-ID'),
      label: tr("emiten JCI'S terdaftar", "JCI'S stocks indexed"),
    },
    {
      value: stats.tradeCount.toLocaleString('id-ID'),
      label: tr('catatan transaksi', 'logged trades'),
    },
    {
      value: stats.watchlistCount.toLocaleString('id-ID'),
      label: tr('watchlist harian', 'daily watchlists'),
    },
    {
      value: stats.stockverseCount.toLocaleString('id-ID'),
      label: tr('kategori Stockverse', 'Stockverse lists'),
    },
  ];

  useEffect(() => {
    const timer = window.setInterval(() => {
      setStatIndex((prev) => (prev + 1) % 4);
    }, 2800);
    return () => window.clearInterval(timer);
  }, []);

  const activeStat = statItems[statIndex] ?? statItems[0];

  return (
    <div className="app-brand-bg relative flex min-h-screen flex-col overflow-x-hidden text-slate-900 dark:text-slate-100">
      {/* Subtle drifting abstract cloud / vapor mist layers ("embun uap") */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
      >
        {/* Top-right brand-violet mist plume */}
        <div className="animate-vapor-a absolute -right-28 -top-24 h-[480px] w-[560px] rounded-full bg-[#5B21B6]/[0.24] blur-[110px] dark:bg-[#5B21B6]/[0.30]" />
        {/* Mid-left soft dimmed white / midnight-violet cloud */}
        <div className="animate-vapor-b absolute -left-32 top-[28%] h-[420px] w-[520px] rounded-full bg-[#f5f2fd]/80 blur-[100px] dark:bg-[#4C1D95]/[0.24]" />
        {/* Lower-center brand-violet horizon mist */}
        <div className="animate-vapor-c absolute bottom-[-120px] left-[28%] h-[400px] w-[640px] rounded-full bg-[#4C1D95]/[0.22] blur-[115px] dark:bg-[#4C1D95]/[0.26]" />
        {/* Soft brand-violet-tinted white veil for airy light-mode mist */}
        <div className="animate-vapor-b absolute right-[18%] top-[52%] h-[340px] w-[440px] rounded-full bg-[#ddd2f9]/70 blur-[95px] dark:bg-[#5B21B6]/[0.15]" />
      </div>

      {/* Top Navigation Header (Clean 3-Zone Contract) */}
      <header className="app-chrome-header sticky top-0 z-30 border-b border-[#5B21B6]/22 backdrop-blur-md dark:border-[#5B21B6]/30">
        <div className="mx-auto flex h-16 w-full max-w-[1280px] items-center justify-between gap-6 px-4 sm:px-6 lg:px-8">
          {/* Zone 1: Brand Wordmark */}
          <button
            type="button"
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
            className="inline-flex shrink-0 items-center gap-2.5 whitespace-nowrap text-left"
          >
            <BrandLogo size="md" />
            <span className="text-base font-bold tracking-tight text-[#5B21B6] dark:text-white">
              Matomemasu
            </span>
          </button>

          {/* Zone 2: Sequential Pop-In / Pop-Out App Stats */}
          <div
            aria-live="polite"
            className="flex min-w-0 flex-1 items-center justify-center overflow-hidden px-2"
          >
            <div
              key={statIndex}
              className="animate-stat-pop inline-flex items-center gap-1.5 whitespace-nowrap text-xs text-slate-600 tabular-nums sm:text-sm dark:text-slate-300"
            >
              <strong className="font-bold text-[#5B21B6] dark:text-violet-400">
                {activeStat.value}
              </strong>
              <span className="font-medium">{activeStat.label}</span>
            </div>
          </div>

          {/* Zone 3: Language & Theme Controls */}
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={toggleLanguage}
              title={tr('Ganti Bahasa (ID / EN)', 'Switch Language (ID / EN)')}
              aria-label={tr('Ganti Bahasa', 'Switch Language')}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200/90 bg-white/85 px-2.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700/90 dark:bg-slate-900/80 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <Globe className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" />
              <span className="font-mono uppercase">{language}</span>
            </button>

            <button
              type="button"
              onClick={onToggleTheme}
              title={
                isDark
                  ? tr('Beralih ke Light Mode', 'Switch to Light Mode')
                  : tr('Beralih ke Dark Mode', 'Switch to Dark Mode')
              }
              aria-label={
                isDark
                  ? tr('Beralih ke Light Mode', 'Switch to Light Mode')
                  : tr('Beralih ke Dark Mode', 'Switch to Dark Mode')
              }
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200/90 bg-white/85 text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900 dark:border-slate-700/90 dark:bg-slate-900/80 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
            >
              {isDark ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="relative z-10 mx-auto flex w-full max-w-[1280px] flex-1 flex-col items-center justify-center px-4 sm:px-6 lg:px-8">
        {/* Hero Section with Subtle Animated Logo & Airy Typography */}
        <section className="flex flex-col items-center py-14 text-center sm:py-20">
          {/* Animated Logo Centerpiece */}
          <div className="relative mb-8 flex items-center justify-center">
            <div
              aria-hidden="true"
              className="animate-logo-aura absolute h-36 w-36 rounded-full bg-[#5B21B6]/38 blur-2xl dark:bg-[#5B21B6]/50"
            />
            <div className="animate-logo-float relative rounded-2xl border border-[#5B21B6]/30 bg-white/85 p-2 shadow-[0_22px_52px_-14px_rgba(91,33,182,0.42)] backdrop-blur-sm dark:border-[#5B21B6]/40 dark:bg-slate-950/70 dark:shadow-[0_20px_50px_-12px_rgba(91,33,182,0.55)]">
              <BrandLogo size="lg" className="h-20 w-20 rounded-xl ring-0" />
            </div>
          </div>

          <h1 className="max-w-3xl text-balance text-3xl font-bold tracking-tight text-slate-900 sm:text-5xl dark:text-white">
            {tr("Ruang Jurnal & Charting JCI'S", "JCI'S Trading Journal & Charting Space")}
          </h1>

          <p className="mt-4 max-w-2xl text-sm leading-relaxed text-slate-600 sm:text-base dark:text-slate-300">
            {tr(
              "Catat eksekusi beli-jual, evaluasi performa portofolio, susun Watchlist Harian dan Stockverse, serta analisis grafik candlestick JCI'S lengkap dengan SMA dan Anchored Q-VWAP / Y-VWAP.",
              "Log buy and sell executions, evaluate portfolio performance, curate Daily Watchlists and Stockverse, and analyze JCI'S candlestick charts with SMA and Anchored Q-VWAP / Y-VWAP."
            )}
          </p>

          {/* Clean Primary & Secondary Actions */}
          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('dashboard')}
              className="inline-flex h-11 items-center gap-2 rounded-xl bg-[#5B21B6] px-6 text-sm font-semibold text-white shadow-[0_12px_28px_-10px_rgba(91,33,182,0.55)] transition-all hover:-translate-y-0.5 hover:bg-[#4C1D95]"
            >
              <LayoutDashboard className="h-4 w-4" />
              <span>{tr('Buka Dashboard', 'Open Dashboard')}</span>
              <ArrowRight className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate('chart')}
              className="inline-flex h-11 items-center gap-2 rounded-xl border border-slate-300/90 bg-white/85 px-6 text-sm font-semibold text-slate-800 backdrop-blur-xs transition-all hover:-translate-y-0.5 hover:border-[#5B21B6]/50 hover:text-[#5B21B6] dark:border-slate-700 dark:bg-slate-900/80 dark:text-slate-100 dark:hover:border-violet-400/50 dark:hover:text-violet-300"
            >
              <CandlestickChart className="h-4 w-4 text-[#5B21B6] dark:text-violet-400" />
              <span>{tr("Buka Chart JCI'S", "Open JCI'S Chart")}</span>
            </button>
            {onOpenDriveSync && (
              <button
                type="button"
                onClick={onOpenDriveSync}
                title={
                  isDriveConnected && driveUserEmail
                    ? tr(
                        `Google Drive terhubung (${driveUserEmail})`,
                        `Google Drive connected (${driveUserEmail})`
                      )
                    : tr(
                        'Tautkan Google Drive untuk simpan & buka data lintas perangkat',
                        'Link Google Drive to save & restore data across devices'
                      )
                }
                className={`inline-flex h-11 items-center gap-2 rounded-xl border px-5 text-sm font-semibold backdrop-blur-xs transition-all hover:-translate-y-0.5 ${
                  isDriveConnected
                    ? 'border-emerald-300/90 bg-emerald-50/85 text-emerald-800 hover:border-emerald-400 dark:border-emerald-700/80 dark:bg-emerald-950/50 dark:text-emerald-300'
                    : 'border-slate-300/90 bg-white/85 text-slate-800 hover:border-[#5B21B6]/50 hover:text-[#5B21B6] dark:border-slate-700 dark:bg-slate-900/80 dark:text-slate-100 dark:hover:border-violet-400/50 dark:hover:text-violet-300'
                }`}
              >
                <span className="relative flex items-center justify-center">
                  <Cloud
                    className={`h-4 w-4 ${
                      isDriveConnected
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-[#5B21B6] dark:text-violet-400'
                    }`}
                  />
                  {isDriveConnected && (
                    <span className="absolute -right-1 -top-1 h-2 w-2 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-slate-900" />
                  )}
                </span>
                <span>
                  {isDriveConnected
                    ? tr('Google Drive Terhubung', 'Google Drive Connected')
                    : tr('Hubungkan Google Drive', 'Connect Google Drive')}
                </span>
              </button>
            )}
            <PWAInstallButton variant="hero" />
          </div>
        </section>
      </main>

      {/* Shared Application Footer */}
      <div className="relative z-10">
        <AppFooter />
      </div>
    </div>
  );
};
