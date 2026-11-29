'use client';

import React, { useState, useEffect, useRef, useId, useMemo } from 'react';
import { City } from '../../types/city';
import { cityApi } from '../../lib/city-api';

export interface MultiCitySelectProps {
  value: string[]; // array of city IDs or names
  onChange: (selected: City[]) => void;
  disabled?: boolean;
  placeholder?: string;
  className?: string;
  error?: string;
  label?: string;
  required?: boolean;
  id?: string;
}

export function MultiCitySelect({
  value = [],
  onChange,
  disabled = false,
  placeholder = 'Select cities...',
  className = '',
  error,
  label,
  required = false,
  id,
}: MultiCitySelectProps) {
  const generatedId = useId();
  const inputId = id || generatedId;

  const [cities, setCities] = useState<City[]>([]);
  const [loading, setLoading] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let isMounted = true;
    async function loadCities() {
      setLoading(true);
      try {
        const data = await cityApi.getActiveCities();
        if (isMounted) setCities(data);
      } catch {
        // silent fallback
      } finally {
        if (isMounted) setLoading(false);
      }
    }
    loadCities();
    return () => {
      isMounted = false;
    };
  }, []);

  const selectedCities = useMemo(() => {
    return cities.filter(
      (c) =>
        value.includes(c.id) ||
        value.some((v) => v.toLowerCase() === c.name.toLowerCase())
    );
  }, [value, cities]);

  const filteredCities = useMemo(() => {
    if (!searchQuery.trim()) return cities;
    const q = searchQuery.toLowerCase().trim();
    return cities.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.state.toLowerCase().includes(q)
    );
  }, [cities, searchQuery]);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
        setSearchQuery('');
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleToggleCity = (city: City) => {
    const isSelected = selectedCities.some((c) => c.id === city.id || c.name === city.name);
    if (isSelected) {
      onChange(selectedCities.filter((c) => c.id !== city.id && c.name !== city.name));
    } else {
      onChange([...selectedCities, city]);
    }
  };

  const handleRemoveCity = (cityId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    onChange(selectedCities.filter((c) => c.id !== cityId && c.name !== cityId));
  };

  return (
    <div className={`relative flex flex-col gap-1 ${className}`} ref={containerRef}>
      {label && (
        <label
          htmlFor={inputId}
          className="text-xs font-semibold text-slate-700 select-none flex items-center justify-between"
        >
          <span>
            {label} {required && <span className="text-rose-500">*</span>}
          </span>
          {loading && (
            <span className="text-[10px] text-slate-400 font-normal">Loading cities...</span>
          )}
        </label>
      )}

      {/* Box */}
      <div
        className={`min-h-[38px] p-1.5 flex flex-wrap items-center gap-1.5 border rounded-lg bg-white transition-all shadow-2xs ${
          error
            ? 'border-rose-400 focus-within:ring-2 focus-within:ring-rose-500/20'
            : isOpen
            ? 'border-[#2563EB] ring-2 ring-[#2563EB]/15'
            : 'border-slate-200/90 hover:border-slate-300'
        } ${disabled ? 'bg-slate-50 cursor-not-allowed opacity-60' : 'cursor-pointer'}`}
        onClick={() => {
          if (!disabled) {
            setIsOpen(true);
            inputRef.current?.focus();
          }
        }}
      >
        {selectedCities.map((c) => (
          <span
            key={c.id}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-blue-50 text-[#2563EB] text-xs font-medium border border-blue-100/80"
          >
            <span>{c.name}</span>
            {!disabled && (
              <button
                type="button"
                onClick={(e) => handleRemoveCity(c.id, e)}
                className="hover:text-blue-800 focus:outline-none"
              >
                <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            )}
          </span>
        ))}

        <input
          id={inputId}
          ref={inputRef}
          type="text"
          disabled={disabled}
          value={searchQuery}
          placeholder={selectedCities.length === 0 ? placeholder : 'Add more...'}
          onChange={(e) => {
            setSearchQuery(e.target.value);
            if (!isOpen) setIsOpen(true);
          }}
          onFocus={() => {
            if (!disabled) setIsOpen(true);
          }}
          className="flex-1 min-w-[80px] px-1 py-0.5 text-xs text-slate-900 bg-transparent placeholder-slate-400 outline-none font-normal"
        />

        <div className="ml-auto pr-1 text-slate-400 pointer-events-none">
          <svg
            className={`w-3.5 h-3.5 transition-transform duration-150 ${isOpen ? 'rotate-180 text-[#2563EB]' : ''}`}
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth="2"
          >
            <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
          </svg>
        </div>
      </div>

      {error && <span className="text-[11px] text-rose-500 font-medium">{error}</span>}

      {/* Options Dropdown */}
      {isOpen && (
        <div className="absolute z-50 left-0 right-0 top-full mt-1 bg-white border border-slate-200/90 rounded-xl shadow-[0_8px_30px_rgb(0,0,0,0.08)] overflow-hidden">
          {filteredCities.length === 0 ? (
            <div className="p-3 text-center text-xs text-slate-500">
              No matching cities found
            </div>
          ) : (
            <ul className="max-h-56 overflow-y-auto py-1 text-xs divide-y divide-slate-100/60">
              {filteredCities.map((city) => {
                const isSelected = selectedCities.some(
                  (c) => c.id === city.id || c.name.toLowerCase() === city.name.toLowerCase()
                );
                return (
                  <li
                    key={city.id}
                    onClick={() => handleToggleCity(city)}
                    className={`px-3 py-2 cursor-pointer flex items-center justify-between transition-colors ${
                      isSelected
                        ? 'bg-blue-50/70 text-[#2563EB] font-medium'
                        : 'text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex flex-col">
                      <span className="font-medium text-slate-900">{city.name}</span>
                      <span className="text-[10px] text-slate-400">
                        {city.state}{city.country ? `, ${city.country}` : ''}
                      </span>
                    </div>
                    <input
                      type="checkbox"
                      checked={isSelected}
                      readOnly
                      className="rounded border-slate-300 text-[#2563EB] focus:ring-0 cursor-pointer pointer-events-none"
                    />
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
