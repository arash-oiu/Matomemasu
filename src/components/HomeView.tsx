import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  CandlestickChart,
  ChevronLeft,
  ChevronRight,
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
  const [slideIndex, setSlideIndex] = useState(0);
  const [slidePaused, setSlidePaused] = useState(false);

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

  const showcaseSlides: Array<{
    id: string;
    shortLabel: string;
    title: string;
    description: string;
    ctaLabel: string;
    targetTab: ActiveTab;
  }> = [
    {
      id: 'chart',
      shortLabel: 'Chart',
      title: tr("Charting Interaktif JCI'S", "Interactive JCI'S Charting"),
      description: tr(
        'Kanvas candlestick hitam dengan SMA 3–200, Quarterly & Yearly VWAP ±1/±2 SD, skala Linear/Log, mode fullscreen, dan shortcut keyboard cepat.',
        'Black candlestick canvas with SMA 3–200, Quarterly & Yearly VWAP ±1/±2 SD, Linear/Log scale, fullscreen mode, and quick keyboard shortcuts.'
      ),
      ctaLabel: tr('Buka Chart', 'Open Chart'),
      targetTab: 'chart',
    },
    {
      id: 'dashboard',
      shortLabel: 'Dashboard',
      title: tr('Dashboard & Portofolio', 'Dashboard & Portfolio'),
      description: tr(
        'Pantau total ekuitas, alokasi sektor, P&L terealisasi & berjalan, serta statistik win rate dalam satu ringkasan terpadu.',
        'Track total equity, sector allocation, realized & floating P&L, and win-rate analytics in one clean view.'
      ),
      ctaLabel: tr('Buka Dashboard', 'Open Dashboard'),
      targetTab: 'dashboard',
    },
    {
      id: 'journal',
      shortLabel: 'Recap Track',
      title: tr('Recap Track & Tag Custom', 'Recap Track & Custom Tags'),
      description: tr(
        'Riwayat eksekusi lengkap multi-order BELI & JUAL dengan multi-tag strategi, fee sekuritas otomatis, dan ekspor Excel/PDF.',
        'Full multi-order BUY & SELL trade ledger with multi-tag strategies, automatic broker fees, and Excel/PDF exports.'
      ),
      ctaLabel: tr('Buka Recap Track', 'Open Recap Track'),
      targetTab: 'journal',
    },
    {
      id: 'journaling',
      shortLabel: 'Journaling',
      title: tr('Watchlist, Stockverse & Jurnal', 'Watchlist, Stockverse & Notes'),
      description: tr(
        'Kelola daftar pantauan harian, kategori Stockverse, dan catatan refleksi yang otomatis tersinkron ke sidebar chart.',
        'Manage daily watchlists, Stockverse categories, and reflection notes automatically synced with your chart sidebar.'
      ),
      ctaLabel: tr('Buka Journaling', 'Open Journaling'),
      targetTab: 'journaling',
    },
    {
      id: 'calculator',
      shortLabel: tr('Kalkulator', 'Calculator'),
      title: tr("Kalkulator & Database JCI'S", "Calculator & JCI'S Database"),
      description: tr(
        "Hitung ukuran lot, skenario averaging, rasio Risk/Reward, serta cari seluruh direktori emiten JCI'S.",
        "Calculate lot sizing, averaging scenarios, Risk/Reward ratios, and browse the complete JCI'S stock directory."
      ),
      ctaLabel: tr('Buka Kalkulator', 'Open Calculator'),
      targetTab: 'calculator',
    },
  ];

  useEffect(() => {
    const timer = window.setInterval(() => {
      setStatIndex((prev) => (prev + 1) % 4);
    }, 2800);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (slidePaused) return;
    const timer = window.setInterval(() => {
      setSlideIndex((prev) => (prev + 1) % showcaseSlides.length);
    }, 4500);
    return () => window.clearInterval(timer);
  }, [slidePaused, showcaseSlides.length, slideIndex]);

  const activeStat = statItems[statIndex] ?? statItems[0];
  const activeSlide = showcaseSlides[slideIndex] ?? showcaseSlides[0];
  const goPrevSlide = () =>
    setSlideIndex((prev) => (prev - 1 + showcaseSlides.length) % showcaseSlides.length);
  const goNextSlide = () => setSlideIndex((prev) => (prev + 1) % showcaseSlides.length);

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
      <main className="relative z-10 mx-auto w-full max-w-[1280px] flex-1 px-4 sm:px-6 lg:px-8">
        {/* Hero Section with Subtle Animated Logo & Airy Typography */}
        <section className="flex flex-col items-center pb-14 pt-14 text-center sm:pb-16 sm:pt-20">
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

        {/* Single-Frame Auto-Playing UI Showcase Slideshow */}
        <section className="pb-16">
          <div className="mb-6 flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
            <div>
              <h2 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl dark:text-white">
                {tr('Sekilas Wujud di Dalam Matomemasu', 'Inside Matomemasu at a Glance')}
              </h2>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                {tr(
                  'Cuplikan tampilan fitur dan ruang kerja utama yang berganti otomatis.',
                  'An auto-playing showcase of the core workspaces inside the app.'
                )}
              </p>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              <span className="font-mono text-xs font-semibold tabular-nums text-slate-500 dark:text-slate-400">
                {String(slideIndex + 1).padStart(2, '0')} / {String(showcaseSlides.length).padStart(2, '0')}
              </span>
              <button
                type="button"
                onClick={goPrevSlide}
                aria-label={tr('Slide sebelumnya', 'Previous slide')}
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#5B21B6]/20 bg-white/85 text-slate-700 transition-colors hover:border-[#5B21B6]/45 hover:bg-white hover:text-[#5B21B6] dark:border-slate-700 dark:bg-slate-900/85 dark:text-slate-300 dark:hover:border-violet-400/50 dark:hover:text-violet-300"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={goNextSlide}
                aria-label={tr('Slide berikutnya', 'Next slide')}
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#5B21B6]/20 bg-white/85 text-slate-700 transition-colors hover:border-[#5B21B6]/45 hover:bg-white hover:text-[#5B21B6] dark:border-slate-700 dark:bg-slate-900/85 dark:text-slate-300 dark:hover:border-violet-400/50 dark:hover:text-violet-300"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>

          <article
            onMouseEnter={() => setSlidePaused(true)}
            onMouseLeave={() => setSlidePaused(false)}
            onFocus={() => setSlidePaused(true)}
            onBlur={() => setSlidePaused(false)}
            className="mx-auto max-w-[960px] overflow-hidden rounded-2xl border border-[#5B21B6]/20 bg-white/92 text-left shadow-sm backdrop-blur-xs dark:border-[#5B21B6]/30 dark:bg-slate-900/88"
          >
            {/* Unified Single Visual Stage */}
            <div className="relative h-[270px] w-full overflow-hidden border-b border-slate-200/80 sm:h-[320px] dark:border-slate-800">
              {activeSlide.id === 'chart' && (
                <div
                  key="slide-chart"
                  className="animate-page-pop flex h-full w-full flex-col justify-between bg-[#050608] p-4 sm:p-5"
                >
                  <div className="flex items-center justify-between gap-2 border-b border-zinc-800/90 pb-2 text-[11px] tabular-nums">
                    <div className="flex items-center gap-2.5">
                      <span className="font-bold text-white">BBCA</span>
                      <span className="font-mono font-semibold text-zinc-200">Rp 9.650</span>
                      <span className="font-mono font-semibold text-emerald-400">+1,58%</span>
                    </div>
                    <div className="hidden items-center gap-2 font-mono text-[10px] text-zinc-400 sm:flex">
                      <span>Q1 9.180 (+5.1%)</span>
                      <span>·</span>
                      <span className="text-purple-300">Y 2026 9.320 (+3.5%)</span>
                    </div>
                  </div>

                  <div className="mt-2.5 grid min-h-0 flex-1 grid-cols-12 gap-3">
                    <div className="col-span-12 flex flex-col justify-between rounded-lg border border-zinc-800/80 bg-black p-2.5 sm:col-span-9">
                      <svg
                        viewBox="0 0 360 154"
                        className="min-h-0 flex-1 w-full"
                        preserveAspectRatio="none"
                        aria-hidden="true"
                      >
                        <line x1="0" y1="36" x2="360" y2="36" stroke="#18181B" strokeWidth="1" />
                        <line x1="0" y1="76" x2="360" y2="76" stroke="#18181B" strokeWidth="1" />
                        <line x1="0" y1="116" x2="360" y2="116" stroke="#18181B" strokeWidth="1" />
                        <polygon
                          points="12,114 72,104 140,96 210,84 280,76 348,66 348,110 280,118 210,124 140,130 72,136 12,140"
                          fill="rgba(168,85,247,0.11)"
                        />
                        <polygon
                          points="145,100 205,80 265,66 348,42 348,76 265,94 205,106 145,118"
                          fill="rgba(255,255,255,0.09)"
                        />
                        <polyline
                          fill="none"
                          stroke="#A855F7"
                          strokeWidth="1.6"
                          points="12,127 72,120 140,113 210,104 280,97 348,88"
                        />
                        <polyline
                          fill="none"
                          stroke="#FFFFFF"
                          strokeWidth="1.6"
                          points="145,109 205,93 265,80 348,59"
                        />
                        <polyline
                          fill="none"
                          stroke="#22D3EE"
                          strokeWidth="1.2"
                          points="12,117 68,106 125,100 185,86 248,70 302,54 348,40"
                        />
                        <polyline
                          fill="none"
                          stroke="#F97316"
                          strokeWidth="1.1"
                          points="12,112 68,99 125,94 185,78 248,60 302,46 348,32"
                        />
                        {[
                          { x: 24, o: 120, c: 110, h: 105, l: 126 },
                          { x: 42, o: 110, c: 115, h: 106, l: 120 },
                          { x: 60, o: 114, c: 102, h: 97, l: 118 },
                          { x: 78, o: 102, c: 96, h: 91, l: 107 },
                          { x: 96, o: 96, c: 104, h: 92, l: 109 },
                          { x: 114, o: 104, c: 98, h: 93, l: 108 },
                          { x: 132, o: 98, c: 90, h: 85, l: 102 },
                          { x: 150, o: 90, c: 96, h: 86, l: 100 },
                          { x: 168, o: 96, c: 84, h: 79, l: 99 },
                          { x: 186, o: 84, c: 76, h: 70, l: 88 },
                          { x: 204, o: 76, c: 82, h: 72, l: 86 },
                          { x: 222, o: 82, c: 70, h: 64, l: 85 },
                          { x: 240, o: 70, c: 62, h: 56, l: 74 },
                          { x: 258, o: 62, c: 67, h: 58, l: 72 },
                          { x: 276, o: 67, c: 54, h: 48, l: 70 },
                          { x: 294, o: 54, c: 46, h: 40, l: 58 },
                          { x: 312, o: 46, c: 51, h: 42, l: 56 },
                          { x: 330, o: 51, c: 36, h: 29, l: 53 },
                          { x: 346, o: 36, c: 30, h: 24, l: 40 },
                        ].map((bar) => {
                          const up = bar.c < bar.o;
                          const fill = up ? 'rgb(12, 148, 86)' : 'rgb(223, 63, 66)';
                          const top = Math.min(bar.o, bar.c);
                          const height = Math.max(3, Math.abs(bar.o - bar.c));
                          return (
                            <g key={bar.x}>
                              <line
                                x1={bar.x}
                                y1={bar.h}
                                x2={bar.x}
                                y2={bar.l}
                                stroke={fill}
                                strokeWidth="1.2"
                              />
                              <rect
                                x={bar.x - 3.5}
                                y={top}
                                width="7"
                                height={height}
                                fill={fill}
                                rx="0.5"
                              />
                            </g>
                          );
                        })}
                      </svg>
                      <div className="mt-2 flex items-center justify-between border-t border-zinc-800/80 pt-1.5 text-[10px] text-zinc-400">
                        <div className="flex items-center gap-2.5">
                          <span className="text-pink-400">SMA 3</span>
                          <span className="text-orange-400">SMA 5</span>
                          <span className="text-cyan-300">SMA 20</span>
                          <span className="text-white">Q-VWAP ±2</span>
                          <span className="text-purple-400">Y-VWAP ±2</span>
                        </div>
                        <span className="font-mono text-violet-400">Lin | Log</span>
                      </div>
                    </div>

                    <div className="hidden flex-col justify-between rounded-lg border border-zinc-800/80 bg-zinc-950 p-2.5 text-[10px] tabular-nums sm:col-span-3 sm:flex">
                      <div className="space-y-1.5">
                        <div className="border-b border-zinc-800 pb-1.5 font-semibold text-zinc-400">
                          Watchlist ↑↓
                        </div>
                        {[
                          { tk: 'BBCA', p: '9.650', ch: '+1.6%', active: true },
                          { tk: 'BBRI', p: '4.820', ch: '+0.8%', active: false },
                          { tk: 'BMRI', p: '6.950', ch: '+2.1%', active: false },
                          { tk: 'ADRO', p: '3.780', ch: '-0.5%', active: false },
                          { tk: 'TLKM', p: '2.910', ch: '+1.0%', active: false },
                        ].map((row) => (
                          <div
                            key={row.tk}
                            className={`flex items-center justify-between rounded px-2 py-1 ${
                              row.active ? 'bg-[#5B21B6]/40 text-white' : 'text-zinc-300'
                            }`}
                          >
                            <span className="font-mono font-bold">{row.tk}</span>
                            <span
                              className={`font-mono ${
                                row.ch.startsWith('+') ? 'text-emerald-400' : 'text-rose-400'
                              }`}
                            >
                              {row.ch}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {activeSlide.id === 'dashboard' && (
                <div
                  key="slide-dashboard"
                  className="animate-page-pop flex h-full w-full flex-col justify-between bg-slate-50/90 p-5 sm:p-6 dark:bg-slate-950/90"
                >
                  <div className="grid grid-cols-3 gap-3 tabular-nums">
                    <div className="rounded-xl border border-slate-200/80 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
                      <p className="text-[10px] text-slate-500">Total Ekuitas</p>
                      <p className="mt-1 font-mono text-sm font-bold text-slate-900 sm:text-base dark:text-white">
                        Rp 172,4 Jt
                      </p>
                    </div>
                    <div className="rounded-xl border border-slate-200/80 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
                      <p className="text-[10px] text-slate-500">Floating P&L</p>
                      <p className="mt-1 font-mono text-sm font-bold text-emerald-600 sm:text-base dark:text-emerald-400">
                        +Rp 14,8 Jt
                      </p>
                    </div>
                    <div className="rounded-xl border border-slate-200/80 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
                      <p className="text-[10px] text-slate-500">Win Rate</p>
                      <p className="mt-1 font-mono text-sm font-bold text-[#5B21B6] sm:text-base dark:text-violet-400">
                        68,4%
                      </p>
                    </div>
                  </div>

                  <div className="mt-3 flex min-h-0 flex-1 flex-col justify-between rounded-xl border border-slate-200/80 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900">
                    <div className="mb-1 flex items-center justify-between text-xs text-slate-500">
                      <span className="font-medium text-slate-700 dark:text-slate-300">
                        {tr('Kurva Ekuitas', 'Equity Curve')}
                      </span>
                      <span className="font-mono font-semibold text-emerald-600 dark:text-emerald-400">
                        +14,9% YTD
                      </span>
                    </div>
                    <svg
                      viewBox="0 0 420 96"
                      className="min-h-0 flex-1 w-full"
                      preserveAspectRatio="none"
                      aria-hidden="true"
                    >
                      <defs>
                        <linearGradient id="homeEqFillSlide" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#5B21B6" stopOpacity="0.30" />
                          <stop offset="100%" stopColor="#5B21B6" stopOpacity="0.02" />
                        </linearGradient>
                      </defs>
                      <polygon
                        points="0,78 52,70 105,74 158,56 210,50 262,58 315,36 368,26 420,10 420,96 0,96"
                        fill="url(#homeEqFillSlide)"
                      />
                      <polyline
                        fill="none"
                        stroke="#5B21B6"
                        strokeWidth="2.4"
                        points="0,78 52,70 105,74 158,56 210,50 262,58 315,36 368,26 420,10"
                      />
                    </svg>
                    <div className="mt-2 flex items-center justify-between border-t border-slate-100 pt-2 font-mono text-[11px] tabular-nums text-slate-600 dark:border-slate-800 dark:text-slate-300">
                      <span>
                        BBCA · 20 Lot <strong className="text-emerald-600 dark:text-emerald-400">+6,2%</strong>
                      </span>
                      <span>
                        BMRI · 35 Lot <strong className="text-emerald-600 dark:text-emerald-400">+4,1%</strong>
                      </span>
                      <span className="hidden sm:inline">
                        TLKM · 50 Lot <strong className="text-emerald-600 dark:text-emerald-400">+2,8%</strong>
                      </span>
                    </div>
                  </div>
                </div>
              )}

              {activeSlide.id === 'journal' && (
                <div
                  key="slide-journal"
                  className="animate-page-pop flex h-full w-full flex-col justify-center bg-slate-50/90 p-5 sm:p-6 dark:bg-slate-950/90"
                >
                  <div className="mx-auto w-full max-w-2xl space-y-2.5 text-xs tabular-nums">
                    {[
                      {
                        date: '03 Des',
                        act: 'BELI',
                        tk: 'BBCA',
                        detail: '2 order · 25 Lot',
                        tags: 'Swing · VWAP',
                        pnl: 'Avg Rp 9.120',
                      },
                      {
                        date: '02 Des',
                        act: 'JUAL',
                        tk: 'BBRI',
                        detail: '30 Lot · Fee otomatis',
                        tags: 'Structure · 4Horsemen',
                        pnl: '+Rp 2.450.000',
                      },
                      {
                        date: '01 Des',
                        act: 'BELI',
                        tk: 'ADRO',
                        detail: '40 Lot · Disiplin',
                        tags: 'Pancing · 2AT',
                        pnl: 'Avg Rp 3.740',
                      },
                      {
                        date: '29 Nov',
                        act: 'JUAL',
                        tk: 'BMRI',
                        detail: '20 Lot · Sabar',
                        tags: 'Breakout · Trend',
                        pnl: '+Rp 1.680.000',
                      },
                    ].map((row) => (
                      <div
                        key={`${row.date}-${row.tk}`}
                        className="flex items-center justify-between gap-3 rounded-xl border border-slate-200/80 bg-white px-4 py-2.5 dark:border-slate-800 dark:bg-slate-900"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <span className="hidden font-mono text-[11px] text-slate-400 sm:inline">
                            {row.date}
                          </span>
                          <span
                            className={`font-mono text-xs font-bold ${
                              row.act === 'BELI'
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : 'text-rose-600 dark:text-rose-400'
                            }`}
                          >
                            {row.act}
                          </span>
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="font-mono font-bold text-slate-900 dark:text-white">
                                {row.tk}
                              </span>
                              <span className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                                {row.detail} · {row.tags}
                              </span>
                            </div>
                          </div>
                        </div>
                        <span
                          className={`shrink-0 font-mono text-xs font-semibold ${
                            row.pnl.startsWith('+')
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-slate-700 dark:text-slate-200'
                          }`}
                        >
                          {row.pnl}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {activeSlide.id === 'journaling' && (
                <div
                  key="slide-journaling"
                  className="animate-page-pop flex h-full w-full flex-col justify-center bg-slate-50/90 p-5 sm:p-6 dark:bg-slate-950/90"
                >
                  <div className="mx-auto w-full max-w-2xl space-y-3">
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div className="rounded-xl border border-slate-200/80 bg-white p-4 text-xs dark:border-slate-800 dark:bg-slate-900">
                        <p className="font-bold text-[#5B21B6] dark:text-violet-400">
                          Watchlist Harian
                        </p>
                        <div className="mt-2.5 space-y-2 text-slate-700 dark:text-slate-300">
                          <div className="flex items-center justify-between">
                            <span className="font-mono font-bold">BBCA</span>
                            <span className="rounded bg-violet-500/14 px-1.5 py-0.5 font-mono text-[11px] font-bold text-violet-700 dark:text-violet-300">
                              S
                            </span>
                          </div>
                          <div className="flex items-center justify-between">
                            <span className="font-mono font-bold">TLKM</span>
                            <span className="rounded bg-sky-500/14 px-1.5 py-0.5 font-mono text-[11px] font-bold text-sky-700 dark:text-sky-400">
                              B
                            </span>
                          </div>
                          <div className="flex items-center justify-between">
                            <span className="font-mono font-bold">ANTM</span>
                            <span className="rounded bg-emerald-500/14 px-1.5 py-0.5 font-mono text-[11px] font-bold text-emerald-700 dark:text-emerald-400">
                              A
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="rounded-xl border border-slate-200/80 bg-white p-4 text-xs dark:border-slate-800 dark:bg-slate-900">
                        <p className="font-bold text-purple-700 dark:text-purple-400">Stockverse</p>
                        <div className="mt-2.5 space-y-2 text-slate-600 dark:text-slate-300">
                          <div className="flex items-center justify-between">
                            <span className="font-medium">Core Blue Chip</span>
                            <span className="font-mono text-[11px] text-slate-400">12 emiten</span>
                          </div>
                          <div className="flex items-center justify-between">
                            <span className="font-medium">Swing Leaders</span>
                            <span className="font-mono text-[11px] text-slate-400">9 emiten</span>
                          </div>
                          <div className="flex items-center justify-between">
                            <span className="font-medium">Commodity Play</span>
                            <span className="font-mono text-[11px] text-slate-400">7 emiten</span>
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="rounded-xl border border-slate-200/80 bg-white px-4 py-3 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
                      <span className="font-semibold text-slate-900 dark:text-slate-100">
                        Study Case & Refleksi:
                      </span>{' '}
                      {tr(
                        'Dokumentasi setup teknikal, psikologi trading, dan evaluasi harian tersinkron rapi.',
                        'Document technical setups, trading psychology, and daily reviews cleanly synced.'
                      )}
                    </div>
                  </div>
                </div>
              )}

              {activeSlide.id === 'calculator' && (
                <div
                  key="slide-calculator"
                  className="animate-page-pop flex h-full w-full flex-col justify-center bg-slate-50/90 p-5 sm:p-6 dark:bg-slate-950/90"
                >
                  <div className="mx-auto w-full max-w-2xl space-y-3 tabular-nums">
                    <div className="rounded-xl border border-slate-200/80 bg-white p-4 text-xs dark:border-slate-800 dark:bg-slate-900">
                      <div className="flex items-center justify-between text-slate-500">
                        <span className="font-semibold text-slate-800 dark:text-slate-200">
                          Position Sizing & Risk/Reward
                        </span>
                        <span className="font-mono font-bold text-[#5B21B6] dark:text-violet-400">
                          R:R 1 : 2.83
                        </span>
                      </div>
                      <div className="mt-3 grid grid-cols-3 gap-3 text-center">
                        <div className="rounded-lg bg-slate-50 py-3 dark:bg-slate-800">
                          <p className="text-[10px] text-slate-500 dark:text-slate-400">Entry</p>
                          <p className="mt-0.5 font-mono text-sm font-bold text-slate-900 dark:text-white">
                            Rp 9.400
                          </p>
                        </div>
                        <div className="rounded-lg bg-rose-50/80 py-3 dark:bg-rose-950/35">
                          <p className="text-[10px] text-rose-600 dark:text-rose-400">Stop Loss</p>
                          <p className="mt-0.5 font-mono text-sm font-bold text-rose-600 dark:text-rose-400">
                            Rp 9.100
                          </p>
                        </div>
                        <div className="rounded-lg bg-emerald-50/80 py-3 dark:bg-emerald-950/35">
                          <p className="text-[10px] text-emerald-600 dark:text-emerald-400">Target</p>
                          <p className="mt-0.5 font-mono text-sm font-bold text-emerald-600 dark:text-emerald-400">
                            Rp 10.250
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-between rounded-xl border border-slate-200/80 bg-white px-4 py-3 text-xs dark:border-slate-800 dark:bg-slate-900">
                      <span className="font-medium text-slate-600 dark:text-slate-300">
                        {tr("Direktori Emiten JCI'S", "JCI'S Emiten Directory")}
                      </span>
                      <span className="font-mono font-bold text-[#5B21B6] dark:text-violet-400">
                        {stats.emitenCount.toLocaleString('id-ID')} {tr('saham terdaftar', 'indexed stocks')}
                      </span>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Slide Caption + Direct Action */}
            <div className="flex flex-col justify-between gap-4 p-5 sm:flex-row sm:items-center sm:px-6">
              <div className="min-w-0">
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  {activeSlide.title}
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                  {activeSlide.description}
                </p>
              </div>

              <button
                type="button"
                onClick={() => onNavigate(activeSlide.targetTab)}
                className="inline-flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg bg-[#5B21B6] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#4C1D95] dark:bg-violet-500 dark:text-white dark:hover:bg-violet-400"
              >
                <span>{activeSlide.ctaLabel}</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>

            {/* Interactive Slide Selector Bar */}
            <div className="flex items-center justify-between gap-1.5 border-t border-[#5B21B6]/12 bg-slate-50/70 px-4 py-2.5 sm:px-6 dark:border-slate-800/80 dark:bg-slate-950/60">
              <div className="flex w-full items-center gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                {showcaseSlides.map((slide, idx) => {
                  const isActive = idx === slideIndex;
                  return (
                    <button
                      key={slide.id}
                      type="button"
                      onClick={() => setSlideIndex(idx)}
                      aria-current={isActive ? 'true' : undefined}
                      className={`flex-1 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-center text-[11px] font-semibold transition-colors ${
                        isActive
                          ? 'bg-[#5B21B6] text-white dark:bg-violet-500/20 dark:text-violet-300'
                          : 'text-slate-600 hover:bg-slate-200/70 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100'
                      }`}
                    >
                      {slide.shortLabel}
                    </button>
                  );
                })}
              </div>
            </div>
          </article>
        </section>
      </main>

      {/* Shared Application Footer */}
      <div className="relative z-10">
        <AppFooter />
      </div>
    </div>
  );
};
