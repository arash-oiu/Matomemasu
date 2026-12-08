import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Search, X } from 'lucide-react';
import type { Emiten } from '../types';
import { formatRupiah } from '../utils/portfolioEngine';
import { EmitenLogo } from './EmitenLogo';
import { useLanguage } from '../contexts/LanguageContext';

interface EmitenComboboxProps {
  emitens: Emiten[];
  value: string;
  onChange: (ticker: string) => void;
  placeholder?: string;
  excludeTickers?: string[];
  keepOpenOnSelect?: boolean;
}

export const EmitenCombobox: React.FC<EmitenComboboxProps> = ({
  emitens,
  value,
  onChange,
  placeholder,
  excludeTickers = [],
  keepOpenOnSelect = false,
}) => {
  const { tr } = useLanguage();
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const selectedEmiten = useMemo(
    () => emitens.find((e) => e.ticker === value) ?? null,
    [emitens, value]
  );

  const excludeSet = useMemo(() => new Set(excludeTickers), [excludeTickers]);

  const filteredEmitens = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = emitens.filter((e) => {
      if (excludeSet.has(e.ticker) && e.ticker !== value) return false;
      if (!q) return true;
      return (
        e.ticker.toLowerCase().includes(q) ||
        e.name.toLowerCase().includes(q) ||
        e.sector.toLowerCase().includes(q) ||
        e.group.toLowerCase().includes(q)
      );
    });
    return list.slice(0, 60);
  }, [emitens, excludeSet, query, value]);

  useEffect(() => {
    if (!isOpen) return;
    const timer = window.setTimeout(() => inputRef.current?.focus(), 20);
    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        className="flex w-full items-center justify-between gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-left text-sm text-slate-900 transition-colors hover:border-slate-400 focus:border-[#5B21B6] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white dark:hover:border-slate-600"
      >
        {selectedEmiten ? (
          <div className="flex min-w-0 items-center gap-2.5">
            <EmitenLogo ticker={selectedEmiten.ticker} name={selectedEmiten.name} size="sm" />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="font-mono text-xs font-bold text-slate-900 dark:text-white">
                  {selectedEmiten.ticker}
                </span>
                <span className="truncate text-xs text-slate-500 dark:text-slate-400">
                  {selectedEmiten.name}
                </span>
              </div>
              <div className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                {formatRupiah(selectedEmiten.lastPrice)} · {selectedEmiten.sector}
              </div>
            </div>
          </div>
        ) : (
          <span className="text-xs text-slate-400 dark:text-slate-500">
            {placeholder ?? tr('Pilih emiten dari Database JCI...', 'Select stock from JCI Database...')}
          </span>
        )}
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-slate-400 transition-transform ${
            isOpen ? 'rotate-180' : ''
          }`}
        />
      </button>

      {isOpen && (
        <div className="absolute left-0 right-0 z-30 mt-1.5 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-lg dark:border-slate-700 dark:bg-slate-900">
          <div className="flex items-center gap-2 border-b border-slate-200 px-3 py-2 dark:border-slate-800">
            <Search className="h-3.5 w-3.5 shrink-0 text-slate-400" />
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={tr('Cari kode saham, nama emiten, atau sektor...', 'Search ticker, stock name, or sector...')}
              className="w-full bg-transparent text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none dark:text-white dark:placeholder:text-slate-500"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                aria-label={tr('Bersihkan pencarian', 'Clear search')}
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div className="max-h-64 overflow-y-auto py-1">
            {filteredEmitens.length > 0 ? (
              filteredEmitens.map((em) => {
                const isSelected = em.ticker === value;
                return (
                  <button
                    key={em.ticker}
                    type="button"
                    onClick={() => {
                      onChange(em.ticker);
                      if (!keepOpenOnSelect) {
                        setIsOpen(false);
                      }
                      setQuery('');
                    }}
                    className={`flex w-full items-center justify-between gap-2 px-3 py-2 text-left transition-colors ${
                      isSelected
                        ? 'bg-[#5B21B6]/10 dark:bg-violet-400/15'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/70'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <EmitenLogo ticker={em.ticker} name={em.name} size="sm" />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono text-xs font-bold text-slate-900 dark:text-white">
                            {em.ticker}
                          </span>
                          <span className="truncate text-xs text-slate-600 dark:text-slate-300">
                            {em.name}
                          </span>
                        </div>
                        <div className="truncate text-[11px] text-slate-400 dark:text-slate-500">
                          {em.sector} · {em.group}
                        </div>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      <div className="text-right font-mono text-xs tabular-nums text-slate-700 dark:text-slate-300">
                        {formatRupiah(em.lastPrice)}
                      </div>
                      {isSelected && (
                        <Check className="h-3.5 w-3.5 text-[#5B21B6] dark:text-violet-400" />
                      )}
                    </div>
                  </button>
                );
              })
            ) : (
              <div className="px-3 py-6 text-center text-xs text-slate-500 dark:text-slate-400">
                {tr('Emiten tidak ditemukan di Database JCI.', 'No matching stock found in JCI Database.')}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
