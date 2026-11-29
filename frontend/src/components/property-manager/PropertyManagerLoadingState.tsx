'use client';

import React from 'react';

interface PropertyManagerLoadingStateProps {
  label?: string;
  className?: string;
}

export const PropertyManagerLoadingState: React.FC<PropertyManagerLoadingStateProps> = ({
  label = 'Loading operational data...',
  className = '',
}) => {
  return (
    <div
      className={`flex flex-col items-center justify-center p-12 space-y-3 bg-white rounded-xl border border-slate-200/90 ${className}`}
    >
      <div className="w-8 h-8 border-3 border-[#2563EB]/20 border-t-[#2563EB] rounded-full animate-spin" />
      <span className="text-xs font-semibold text-[#102A43] tracking-wide">
        {label}
      </span>
    </div>
  );
};
