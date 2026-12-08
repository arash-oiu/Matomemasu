import React from 'react';
import { BrandLogo } from './BrandLogo';
import { useLanguage } from '../contexts/LanguageContext';

declare const __APP_UPDATED_AT__: string | undefined;

function formatUpdateVersionWib(isoString: string | undefined, locale: 'id-ID' | 'en-GB'): string {
  const parsed = isoString ? new Date(isoString) : new Date();
  const safeDate = Number.isNaN(parsed.getTime()) ? new Date() : parsed;
  const parts = new Intl.DateTimeFormat(locale, {
    timeZone: 'Asia/Jakarta',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(safeDate);
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((p) => p.type === type)?.value ?? '';
  const day = get('day');
  const month = get('month');
  const year = get('year');
  const hour = get('hour');
  const minute = get('minute');
  return `${day} ${month} ${year}, ${hour}:${minute} WIB`;
}

export const AppFooter: React.FC = () => {
  const { language, tr } = useLanguage();
  const currentYear = new Date().getFullYear();
  const updateVersionLabel = formatUpdateVersionWib(
    typeof __APP_UPDATED_AT__ === 'string' ? __APP_UPDATED_AT__ : undefined,
    language === 'id' ? 'id-ID' : 'en-GB'
  );

  return (
    <footer className="app-chrome-footer mt-auto border-t border-[#5B21B6]/20 dark:border-[#5B21B6]/30">
      <div className="mx-auto flex w-full max-w-[1320px] flex-col gap-2 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
          <BrandLogo size="sm" />
          <span className="text-sm font-bold tracking-tight text-[#5B21B6] dark:text-white">
            Matomemasu
          </span>
          <span className="text-xs text-[#5B21B6]/35 dark:text-slate-600">|</span>
          <span className="text-xs text-slate-600 dark:text-slate-300">
            Update Version{' '}
            <span className="font-mono font-semibold tabular-nums text-slate-800 dark:text-slate-200">
              {updateVersionLabel}
            </span>
          </span>
        </div>

        <p className="text-[11px] text-slate-600 dark:text-slate-400">
          © {currentYear} Matomemasu ·{' '}
          {tr(
            'Data harga & market cap bersifat indikatif untuk kebutuhan pencatatan pribadi.',
            'Market quotes & market cap data are indicative for personal journaling use.'
          )}
        </p>
      </div>
    </footer>
  );
};
