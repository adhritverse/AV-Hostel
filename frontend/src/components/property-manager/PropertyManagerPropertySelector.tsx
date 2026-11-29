'use client';

import React from 'react';
import { Property } from '../../types/property';

interface PropertyManagerPropertySelectorProps {
  properties: Property[];
  selectedPropertyId: string;
  onChange: (propertyId: string) => void;
  showAllOption?: boolean;
  allLabel?: string;
  className?: string;
  disabled?: boolean;
}

export const PropertyManagerPropertySelector: React.FC<PropertyManagerPropertySelectorProps> = ({
  properties,
  selectedPropertyId,
  onChange,
  showAllOption = true,
  allLabel = 'All Assigned Hostels',
  className = '',
  disabled = false,
}) => {
  return (
    <div className={`relative inline-flex items-center ${className}`}>
      <select
        value={selectedPropertyId}
        onChange={(e) => onChange(e.target.value)}
        disabled={disabled}
        aria-label="Filter by assigned hostel"
        className="text-xs pl-3 pr-8 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-900 font-medium hover:border-slate-300 focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 focus:border-[#2563EB] disabled:bg-slate-100 disabled:text-slate-400 cursor-pointer appearance-none transition-all"
      >
        {showAllOption && (
          <option value="all">
            {allLabel} ({properties.length})
          </option>
        )}
        {properties.map((p) => (
          <option key={p.id} value={p.id}>
            {p.name} {p.city ? `(${p.city})` : ''}
          </option>
        ))}
      </select>
      <div className="absolute inset-y-0 right-0 flex items-center pr-2.5 pointer-events-none text-slate-400">
        <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
          <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
        </svg>
      </div>
    </div>
  );
};
