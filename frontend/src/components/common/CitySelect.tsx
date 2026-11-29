'use client';

import React, { useState, useEffect, useRef, useId, useMemo } from 'react';
import { City } from '../../types/city';
import { cityApi } from '../../lib/city-api';

export interface CitySelectProps {
  value?: string; // Selected city ID or name
  onChange: (city: City | null) => void;
  onBlur?: () => void;
  disabled?: boolean;
  placeholder?: string;
  className?: string;
  error?: string;
  label?: string;
  required?: boolean;
  showState?: boolean;
  valueMode?: 'id' | 'name'; // Defaults to 'name' for backwards compatibility while giving full city object in onChange
  id?: string;
  autoFocus?: boolean;
}

export function CitySelect({
  value,
  onChange,
  onBlur,
  disabled = false,
  placeholder = 'Select a city...',
  className = '',
  error,
  label,
  required = false,
  showState = true,
  valueMode = 'name',
  id,
  autoFocus = false,
}: CitySelectProps) {
  const generatedId = useId();
  const inputId = id || generatedId;

  const [cities, setCities] = useState<City[]>([]);
  const [loading, setLoading] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);

  const [isOpen, setIsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [highlightedIndex, setHighlightedIndex] = useState(-1);

  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listboxRef = useRef<HTMLUListElement>(null);

  // Load cities on mount
  useEffect(() => {
    let isMounted = true;
    async function loadCities() {
      setLoading(true);
      setFetchError(null);
      try {
        const data = await cityApi.getActiveCities();
        if (isMounted) {
          setCities(data);
        }
      } catch (err: any) {
        if (isMounted) {
          setFetchError(err.message || 'Failed to load cities');
        }
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    }
    loadCities();
    return () => {
      isMounted = false;
    };
  }, []);

  // Find currently selected city
  const selectedCity = useMemo(() => {
    if (!value) return null;
    return (
      cities.find(
        (c) =>
          c.id === value ||
          c.name.toLowerCase() === value.toLowerCase()
      ) || null
    );
  }, [value, cities]);

  // Filter cities by search term
  const filteredCities = useMemo(() => {
    if (!searchQuery.trim()) return cities;
    const q = searchQuery.toLowerCase().trim();
    return cities.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.state.toLowerCase().includes(q)
    );
  }, [cities, searchQuery]);

  // Handle outside click to close
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
        setSearchQuery('');
        setHighlightedIndex(-1);
        if (onBlur) onBlur();
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [onBlur]);

  // Adjust scroll position for highlighted item
  useEffect(() => {
    if (isOpen && highlightedIndex >= 0 && listboxRef.current) {
      const activeElement = listboxRef.current.children[highlightedIndex] as HTMLElement;
      if (activeElement) {
        activeElement.scrollIntoView({ block: 'nearest' });
      }
    }
  }, [highlightedIndex, isOpen]);

  const handleSelect = (city: City) => {
    onChange(city);
    setIsOpen(false);
    setSearchQuery('');
    setHighlightedIndex(-1);
    if (inputRef.current) {
      inputRef.current.blur();
    }
  };

  const handleClear = (e: React.MouseEvent) => {
    e.stopPropagation();
    onChange(null);
    setSearchQuery('');
    setHighlightedIndex(-1);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (disabled) return;

    if (!isOpen) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Enter') {
        e.preventDefault();
        setIsOpen(true);
        setHighlightedIndex(0);
      }
      return;
    }

    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault();
        setHighlightedIndex((prev) =>
          prev < filteredCities.length - 1 ? prev + 1 : prev
        );
        break;
      case 'ArrowUp':
        e.preventDefault();
        setHighlightedIndex((prev) => (prev > 0 ? prev - 1 : 0));
        break;
      case 'Enter':
        e.preventDefault();
        if (highlightedIndex >= 0 && highlightedIndex < filteredCities.length) {
          handleSelect(filteredCities[highlightedIndex]);
        }
        break;
      case 'Escape':
        e.preventDefault();
        setIsOpen(false);
        setSearchQuery('');
        setHighlightedIndex(-1);
        break;
      case 'Tab':
        setIsOpen(false);
        setSearchQuery('');
        break;
    }
  };

  const displayText = selectedCity
    ? showState
      ? `${selectedCity.name}, ${selectedCity.state}`
      : selectedCity.name
    : value || '';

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

      {/* Control Box */}
      <div
        className={`relative flex items-center border rounded-lg bg-white transition-all shadow-2xs ${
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
        <span className="pl-3 text-slate-400 pointer-events-none shrink-0" aria-hidden="true">
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.75">
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z"
            />
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M15 11a3 3 0 11-6 0 3 3 0 016 0z"
            />
          </svg>
        </span>

        <input
          id={inputId}
          ref={inputRef}
          type="text"
          disabled={disabled}
          autoFocus={autoFocus}
          value={isOpen ? searchQuery : displayText}
          placeholder={isOpen ? (displayText || placeholder) : placeholder}
          onChange={(e) => {
            setSearchQuery(e.target.value);
            if (!isOpen) setIsOpen(true);
            setHighlightedIndex(0);
          }}
          onFocus={() => {
            if (!disabled) setIsOpen(true);
          }}
          onKeyDown={handleKeyDown}
          autoComplete="off"
          role="combobox"
          aria-expanded={isOpen}
          aria-controls={`${inputId}-listbox`}
          aria-autocomplete="list"
          className="w-full px-2.5 py-2 text-xs text-slate-900 bg-transparent placeholder-slate-400 outline-none rounded-lg font-normal cursor-pointer focus:cursor-text"
        />

        <div className="flex items-center pr-2 gap-1 shrink-0">
          {selectedCity && !disabled && (
            <button
              type="button"
              onClick={handleClear}
              aria-label="Clear city selection"
              className="p-1 text-slate-400 hover:text-slate-600 rounded hover:bg-slate-100 transition-colors"
            >
              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          )}

          <div className="p-1 text-slate-400 pointer-events-none">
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
      </div>

      {/* Validation or Fetch Error */}
      {error && <span className="text-[11px] text-rose-500 font-medium">{error}</span>}
      {fetchError && !error && (
        <span className="text-[11px] text-amber-600 font-medium flex items-center justify-between">
          <span>{fetchError}</span>
          <button
            type="button"
            onClick={() => cityApi.getActiveCities({}, true).then(setCities).catch(() => {})}
            className="text-[10px] text-[#2563EB] underline ml-2 hover:opacity-80"
          >
            Retry
          </button>
        </span>
      )}

      {/* Dropdown Menu */}
      {isOpen && (
        <div
          id={`${inputId}-listbox`}
          className="absolute z-50 left-0 right-0 top-full mt-1 bg-white border border-slate-200/90 rounded-xl shadow-[0_8px_30px_rgb(0,0,0,0.08)] overflow-hidden animate-in fade-in zoom-in-95 duration-100"
        >
          {loading ? (
            <div className="p-4 text-center text-xs text-slate-400 flex items-center justify-center gap-2">
              <svg className="w-3.5 h-3.5 animate-spin text-[#2563EB]" viewBox="0 0 24 24" fill="none">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
              </svg>
              <span>Loading registered cities...</span>
            </div>
          ) : filteredCities.length === 0 ? (
            <div className="p-4 text-center text-xs text-slate-500">
              <p className="font-medium text-slate-700">No active cities found</p>
              <p className="text-[11px] text-slate-400 mt-0.5">
                {searchQuery ? `No results matching "${searchQuery}"` : 'No active cities in database'}
              </p>
            </div>
          ) : (
            <ul
              ref={listboxRef}
              role="listbox"
              className="max-h-60 overflow-y-auto py-1 text-xs divide-y divide-slate-100/60"
            >
              {filteredCities.map((city, idx) => {
                const isSelected = selectedCity?.id === city.id || selectedCity?.name.toLowerCase() === city.name.toLowerCase();
                const isHighlighted = idx === highlightedIndex;

                return (
                  <li
                    key={city.id}
                    role="option"
                    aria-selected={isSelected}
                    onMouseEnter={() => setHighlightedIndex(idx)}
                    onClick={() => handleSelect(city)}
                    className={`px-3 py-2 cursor-pointer flex items-center justify-between transition-colors ${
                      isHighlighted
                        ? 'bg-blue-50/70 text-[#2563EB]'
                        : isSelected
                        ? 'bg-slate-50 text-slate-900 font-semibold'
                        : 'text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex flex-col">
                      <span className="font-medium text-slate-900">{city.name}</span>
                      {showState && (
                        <span className="text-[10px] text-slate-400">
                          {city.state}{city.country ? `, ${city.country}` : ''}
                        </span>
                      )}
                    </div>
                    {isSelected && (
                      <span className="text-[#2563EB]">
                        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5">
                          <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                        </svg>
                      </span>
                    )}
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
