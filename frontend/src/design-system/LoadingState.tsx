'use client';

import React from 'react';

interface LoadingStateProps {
  label?: string;
  count?: number;
  className?: string;
}

export const LoadingState: React.FC<LoadingStateProps> = ({
  label = 'Loading telemetry...',
  count = 4,
  className = '',
}) => {
  return (
    <div className={`space-y-4 animate-pulse ${className}`}>
      <div className="flex items-center justify-between border-b border-slate-200/80 pb-3">
        <div className="h-4 w-40 bg-slate-200 rounded" />
        <span className="text-xs text-slate-400 font-medium">{label}</span>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {Array.from({ length: count }).map((_, i) => (
          <div
            key={i}
            className="h-28 bg-slate-100/80 rounded-xl border border-slate-200/80 p-4 flex flex-col justify-between"
          >
            <div className="h-3 w-20 bg-slate-200 rounded" />
            <div className="h-7 w-28 bg-slate-200 rounded" />
            <div className="h-2 w-full bg-slate-200 rounded" />
          </div>
        ))}
      </div>
    </div>
  );
};
