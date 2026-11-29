import React from 'react';
import Link from 'next/link';
import { APP_NAME, APP_TAGLINE } from '../config/site';

interface LogoProps {
  variant?: 'dark' | 'light';
  size?: 'sm' | 'md' | 'lg';
  showBadge?: boolean;
  hideTaglineOnMobile?: boolean;
}

export const Logo: React.FC<LogoProps> = ({
  variant = 'dark',
  size = 'md',
  showBadge = false,
  hideTaglineOnMobile = false,
}) => {
  const isLight = variant === 'light';

  const words = APP_NAME.trim().split(/\s+/);
  const firstWord = words[0] || '';
  const restWords = words.slice(1).join(' ');

  const iconSizes = {
    sm: 'w-7 h-7',
    md: 'w-9 h-9',
    lg: 'w-11 h-11',
  };

  const textSizes = {
    sm: 'text-base',
    md: 'text-lg',
    lg: 'text-xl',
  };

  const subtextSizes = {
    sm: 'text-[9px]',
    md: 'text-[10px]',
    lg: 'text-[11px]',
  };

  return (
    <Link
      href="/"
      className="inline-flex items-center gap-2.5 group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] rounded-md"
    >
      {/* AV Hostel Architectural Emblem */}
      <div
        className={`flex items-center justify-center rounded-lg transition-transform duration-200 group-hover:scale-105 shrink-0 ${
          iconSizes[size]
        } ${
          isLight
            ? 'bg-white text-[#102A43] shadow-xs'
            : 'bg-[#102A43] text-white shadow-xs'
        }`}
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="w-5 h-5 text-[#2F80C3]"
        >
          {/* Refined House / Geometric Architectural Apex */}
          <path d="M3 10.5L12 3l9 7.5" stroke="currentColor" />
          <path d="M5 9.5V20a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V9.5" stroke="currentColor" />
          <path d="M9 21v-7h6v7" stroke="#2563EB" fill="#EFF6FF" />
          <path d="M12 7.5v2" stroke="#2F80C3" strokeWidth="2.5" />
        </svg>
      </div>

      <div className="flex flex-col leading-tight">
        <div className="flex items-center gap-1.5">
          <span
            className={`font-extrabold tracking-tight uppercase ${textSizes[size]} ${
              isLight ? 'text-white' : 'text-[#102A43]'
            }`}
          >
            {firstWord}
            {restWords ? (
              <>
                {' '}
                <span className={isLight ? 'text-[#87BCE6]' : 'text-[#2563EB]'}>
                  {restWords}
                </span>
              </>
            ) : null}
          </span>
          {showBadge && (
            <span className="px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider rounded bg-[#EFF6FF] text-[#2563EB] border border-[#E2E8F0]">
              PROPERTIES
            </span>
          )}
        </div>
        <span
          className={`font-medium tracking-widest uppercase ${subtextSizes[size]} ${
            hideTaglineOnMobile ? 'hidden xs:inline-block sm:inline-block' : ''
          } ${
            isLight ? 'text-white/70' : 'text-[#64748B]'
          }`}
        >
          {APP_TAGLINE}
        </span>
      </div>
    </Link>
  );
};
