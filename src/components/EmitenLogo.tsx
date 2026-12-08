import React, { useEffect, useState } from 'react';

const BRAND_COLORS: Record<string, string> = {
  BBCA: '#005BAA',
  BBRI: '#00529C',
  BMRI: '#003D79',
  BBNI: '#F15A23',
  BRIS: '#00A39D',
  BBTN: '#00529B',
  ARTO: '#F59E0B',
  TLKM: '#E31E24',
  ISAT: '#E50051',
  EXCL: '#002D72',
  ASII: '#004B93',
  UNTR: '#D97706',
  ADRO: '#006838',
  AADI: '#047857',
  ITMG: '#0F4C81',
  PTBA: '#1E3A8A',
  PGAS: '#0284C7',
  BREN: '#059669',
  TPIA: '#005696',
  BRPT: '#166534',
  CUAN: '#0F766E',
  AMMN: '#9A3412',
  ANTM: '#B45309',
  INCO: '#0D9488',
  ICBP: '#C8102E',
  INDF: '#B91C1C',
  UNVR: '#1F36C7',
  MYOR: '#DC2626',
  AMRT: '#D91A2A',
  GOTO: '#00AA13',
  BUKA: '#E31E52',
  KLBF: '#00A651',
  PANI: '#0F4C81',
  BSDE: '#B91C1C',
};

const FALLBACK_PALETTE = [
  '#0F4C81',
  '#1E3A8A',
  '#0F766E',
  '#15803D',
  '#B45309',
  '#4338CA',
  '#334155',
];

function getTickerColor(ticker: string): string {
  const clean = ticker.toUpperCase();
  if (BRAND_COLORS[clean]) return BRAND_COLORS[clean];
  let hash = 0;
  for (let i = 0; i < clean.length; i++) {
    hash = clean.charCodeAt(i) + ((hash << 5) - hash);
  }
  return FALLBACK_PALETTE[Math.abs(hash) % FALLBACK_PALETTE.length];
}

const loadedLogoCache = new Set<string>();
const failedLogoCache = new Set<string>();

interface EmitenLogoProps {
  ticker: string;
  name?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
}

export const EmitenLogo: React.FC<EmitenLogoProps> = ({
  ticker,
  name,
  size = 'md',
}) => {
  const cleanTicker = ticker.trim().toUpperCase();
  const isValidIdx = /^[A-Z]{4}$/.test(cleanTicker);

  const getInitialStatus = (tk: string, valid: boolean): 'loading' | 'loaded' | 'error' => {
    if (!valid || failedLogoCache.has(tk)) return 'error';
    if (loadedLogoCache.has(tk)) return 'loaded';
    return 'loading';
  };

  const [imgStatus, setImgStatus] = useState<'loading' | 'loaded' | 'error'>(() =>
    getInitialStatus(cleanTicker, isValidIdx)
  );

  useEffect(() => {
    setImgStatus(getInitialStatus(cleanTicker, isValidIdx));
  }, [cleanTicker, isValidIdx]);

  const sizeClass =
    size === 'xs'
      ? 'h-[18px] w-[18px] rounded text-[7px]'
      : size === 'sm'
        ? 'h-7 w-7 rounded-lg text-[10px]'
        : size === 'lg'
          ? 'h-10 w-10 rounded-lg text-xs'
          : 'h-8 w-8 rounded-lg text-[10px]';

  const imgPaddingClass = size === 'xs' ? 'p-[1.5px]' : 'p-1';
  const bgColor = getTickerColor(cleanTicker);

  return (
    <div
      className={`relative inline-flex shrink-0 items-center justify-center overflow-hidden border border-slate-200/90 dark:border-slate-700/80 ${sizeClass}`}
      style={{
        backgroundColor: imgStatus === 'loaded' ? '#FFFFFF' : bgColor,
      }}
      title={name ? `${cleanTicker} — ${name}` : cleanTicker}
    >
      {imgStatus !== 'loaded' && (
        <span className="select-none font-mono font-bold leading-none tracking-tight text-white">
          {size === 'xs' ? cleanTicker.slice(0, 2) : cleanTicker.slice(0, 4)}
        </span>
      )}

      {isValidIdx && imgStatus !== 'error' && (
        <img
          src={`/api/logo/${cleanTicker}`}
          alt={`Logo ${name || cleanTicker}`}
          loading={size === 'xs' ? 'eager' : 'lazy'}
          referrerPolicy="no-referrer"
          onLoad={() => {
            loadedLogoCache.add(cleanTicker);
            setImgStatus('loaded');
          }}
          onError={() => {
            failedLogoCache.add(cleanTicker);
            setImgStatus('error');
          }}
          className={`h-full w-full object-contain transition-opacity duration-150 ${imgPaddingClass} ${
            imgStatus === 'loaded' ? 'opacity-100' : 'opacity-0'
          }`}
        />
      )}
    </div>
  );
};
