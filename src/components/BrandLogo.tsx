import React from 'react';
import matomemasuBullLogo from '../assets/images/matomemasu_bull_violet_1796351206726.jpg';

interface BrandLogoProps {
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_MAP = {
  sm: 'h-6 w-6 rounded-md',
  md: 'h-8 w-8 rounded-lg',
  lg: 'h-9 w-9 rounded-lg',
} as const;

export const BrandLogo: React.FC<BrandLogoProps> = ({ size = 'md', className = '' }) => {
  return (
    <img
      src={matomemasuBullLogo}
      alt="Matomemasu"
      referrerPolicy="no-referrer"
      className={`${SIZE_MAP[size]} shrink-0 object-cover ring-1 ring-[#5B21B6]/35 shadow-[0_2px_10px_-2px_rgba(91,33,182,0.38)] dark:ring-white/15 dark:shadow-none ${className}`}
    />
  );
};
