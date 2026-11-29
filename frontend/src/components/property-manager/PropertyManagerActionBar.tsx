'use client';

import React from 'react';

interface PropertyManagerActionBarProps {
  selectedCount?: number;
  onClearSelection?: () => void;
  children: React.ReactNode;
  className?: string;
}

export const PropertyManagerActionBar: React.FC<PropertyManagerActionBarProps> = ({
  selectedCount,
  onClearSelection,
  children,
  className = '',
}) => {
  return (
    <div
      className={`fixed bottom-6 left-1/2 -translate-x-1/2 z-30 bg-[#102A43] text-white px-4 py-2.5 rounded-xl shadow-xl border border-slate-700/60 flex items-center gap-4 transition-all animate-in fade-in slide-in-from-bottom-2 ${className}`}
    >
      {selectedCount !== undefined && selectedCount > 0 && (
        <div className="flex items-center gap-2 pr-3 border-r border-slate-700 text-xs font-medium">
          <span className="w-5 h-5 rounded-full bg-[#2563EB] text-white flex items-center justify-center text-[10px] font-bold">
            {selectedCount}
          </span>
          <span>Selected</span>
          {onClearSelection && (
            <button
              type="button"
              onClick={onClearSelection}
              className="text-slate-400 hover:text-white ml-1 text-xs underline"
            >
              Clear
            </button>
          )}
        </div>
      )}
      <div className="flex items-center gap-2">{children}</div>
    </div>
  );
};
