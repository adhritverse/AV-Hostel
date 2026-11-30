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

  const iconSizes = {
    sm: 'w-8 h-8',
    md: 'w-[52px] h-[34px]',
    lg: 'w-[64px] h-[40px]',
  };

  const textSizes = {
    sm: 'text-lg font-bold',
    md: 'text-[22px] font-bold',
    lg: 'text-[24px] font-bold',
  };

  const subtextSizes = {
    sm: 'text-[11px]',
    md: 'text-[12px]',
    lg: 'text-[13px]',
  };

  return (
    <Link
      href="/"
      className="inline-flex items-center gap-3 sm:gap-3.5 group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] rounded-md select-none"
    >
      {/* AV Hostel Pure Geometric Monogram matching reference */}
      <div className={`flex items-center justify-center shrink-0 ${iconSizes[size]}`}>
        <svg
          viewBox="0 0 64 36"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className="w-full h-full"
          aria-hidden="true"
        >
          {/* 'A' chevron / inverted V in primary brand cyan/blue #0EA5E9 */}
          <path
            d="M5 31L18 5L31 31"
            stroke="#0EA5E9"
            strokeWidth="5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {/* 'V' chevron in primary brand cyan/blue #0EA5E9 */}
          <path
            d="M33 5L46 31L59 5"
            stroke="#0EA5E9"
            strokeWidth="5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </div>

      {/* Thin vertical hairline divider matching reference */}
      <div
        className={`w-px h-9 ${
          isLight ? 'bg-white/20' : 'bg-[#E2E8F0]'
        } shrink-0`}
        aria-hidden="true"
      />

      {/* Brand Typography */}
      <div className="flex flex-col justify-center leading-tight">
        <div className="flex items-center gap-1.5">
          <span
            className={`tracking-tight ${textSizes[size]} ${
              isLight ? 'text-white' : 'text-[#0A192F]'
            }`}
          >
            {APP_NAME}
          </span>
          {showBadge && (
            <span className="px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider rounded bg-[#EFF6FF] text-[#2563EB] border border-[#E2E8F0]">
              PROPERTIES
            </span>
          )}
        </div>
        <span
          className={`font-medium tracking-normal ${subtextSizes[size]} ${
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
