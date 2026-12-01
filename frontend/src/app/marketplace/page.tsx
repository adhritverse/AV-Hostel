'use client';

import React, { useState, useEffect, useCallback, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '@clerk/nextjs';
import { motion, AnimatePresence } from 'framer-motion';
import { Navbar } from '../../components/navigation/Navbar';
import { useHydratedReducedMotion } from '../../hooks/useHydratedReducedMotion';
import { Footer } from '../../components/landing/Footer';
import { marketplaceApi } from '../../lib/marketplace-api';
import {
  MarketplacePropertyCard,
  MarketplaceQueryOptions,
} from '../../types/marketplace';
import { PropertyType, GenderCategory } from '../../types/property';
import { PropertyCard } from '../../components/property/PropertyCard';
import { Pagination } from '../../design-system/Pagination';
import { CitySelect } from '../../components/common/CitySelect';

export default function MarketplacePage() {
  const router = useRouter();
  const { isSignedIn, getToken } = useAuth();
  const shouldReduceMotion = useHydratedReducedMotion();
  const [, startTransition] = useTransition();

  const [properties, setProperties] = useState<MarketplacePropertyCard[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [currentPage, setCurrentPage] = useState(1);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filters State
  const [search, setSearch] = useState('');
  const [city, setCity] = useState('');
  const [propertyType, setPropertyType] = useState<PropertyType | ''>('');
  const [genderCategory, setGenderCategory] = useState<GenderCategory | ''>('');
  const [availableOnly, setAvailableOnly] = useState(false);
  const [sortBy, setSortBy] = useState<'newest' | 'price' | 'name'>('newest');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');

  // Layout View State (Grid vs List)
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');

  // More Filters Dialog / Panel State
  const [moreFiltersOpen, setMoreFiltersOpen] = useState(false);
  // Mobile Collapsible Filter Drawer State
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  // Saved / Bookmark set
  const [savedPropertyIds, setSavedPropertyIds] = useState<Set<string>>(new Set());
  const [savingId, setSavingId] = useState<string | null>(null);

  // Count active filters
  const activeFiltersCount = [
    Boolean(search.trim()),
    Boolean(city.trim()),
    Boolean(propertyType),
    Boolean(genderCategory),
    Boolean(availableOnly),
  ].filter(Boolean).length;

  // Fetch properties from public API
  const fetchProperties = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const query: MarketplaceQueryOptions = {
        page: currentPage,
        limit: 12,
        search: search.trim() || undefined,
        city: city.trim() || undefined,
        propertyType: propertyType || undefined,
        genderCategory: genderCategory || undefined,
        availableOnly: availableOnly || undefined,
        sortBy,
        sortOrder,
      };

      const res = await marketplaceApi.searchProperties(query);
      setProperties(res.properties);
      setTotal(res.pagination.total);
      setTotalPages(res.pagination.totalPages);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to retrieve marketplace properties.');
    } finally {
      setIsLoading(false);
    }
  }, [currentPage, search, city, propertyType, genderCategory, availableOnly, sortBy, sortOrder]);

  useEffect(() => {
    let ignore = false;
    queueMicrotask(() => {
      if (!ignore) {
        void fetchProperties();
      }
    });
    return () => {
      ignore = true;
    };
  }, [fetchProperties]);

  // Load saved properties if student signed in
  useEffect(() => {
    async function loadSaved() {
      if (!isSignedIn) return;
      try {
        const token = await getToken();
        if (!token) return;
        const res = await marketplaceApi.listSavedProperties(token, 1, 100);
        const list = Array.isArray(res)
          ? res
          : Array.isArray(res?.savedProperties)
          ? res.savedProperties
          : [];
        const ids = new Set(list.map((s) => s.propertyId));
        setSavedPropertyIds(ids);
      } catch {
        // Silently skip if user role is not student
      }
    }
    void loadSaved();
  }, [isSignedIn, getToken]);

  const handleToggleBookmark = async (e: React.MouseEvent, propertyId: string) => {
    e.preventDefault();
    e.stopPropagation();
    if (!isSignedIn) {
      router.push('/sign-in');
      return;
    }

    setSavingId(propertyId);
    try {
      const token = await getToken();
      if (!token) return;

      const isSaved = savedPropertyIds.has(propertyId);
      if (isSaved) {
        await marketplaceApi.removeSavedProperty(token, propertyId);
        setSavedPropertyIds((prev) => {
          const next = new Set(prev);
          next.delete(propertyId);
          return next;
        });
      } else {
        await marketplaceApi.saveProperty(token, propertyId);
        setSavedPropertyIds((prev) => {
          const next = new Set(prev);
          next.add(propertyId);
          return next;
        });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update saved favorites.');
    } finally {
      setSavingId(null);
    }
  };

  const handleFilterSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setCurrentPage(1);
    setMobileFiltersOpen(false);
    setMoreFiltersOpen(false);
    void fetchProperties();
  };

  const handleClearFilters = () => {
    setSearch('');
    setCity('');
    setPropertyType('');
    setGenderCategory('');
    setAvailableOnly(false);
    setSortBy('newest');
    setSortOrder('desc');
    setCurrentPage(1);
    setMobileFiltersOpen(false);
    setMoreFiltersOpen(false);
  };

  const handleSortChange = (value: string) => {
    startTransition(() => {
      switch (value) {
        case 'newest':
          setSortBy('newest');
          setSortOrder('desc');
          break;
        case 'price_asc':
          setSortBy('price');
          setSortOrder('asc');
          break;
        case 'price_desc':
          setSortBy('price');
          setSortOrder('desc');
          break;
        case 'name_asc':
          setSortBy('name');
          setSortOrder('asc');
          break;
        case 'name_desc':
          setSortBy('name');
          setSortOrder('desc');
          break;
        default:
          setSortBy('newest');
          setSortOrder('desc');
      }
      setCurrentPage(1);
    });
  };

  const currentSortCombined =
    sortBy === 'newest'
      ? 'newest'
      : sortBy === 'price'
      ? sortOrder === 'asc'
        ? 'price_asc'
        : 'price_desc'
      : sortOrder === 'asc'
      ? 'name_asc'
      : 'name_desc';

  return (
    <div className="min-h-screen bg-white flex flex-col text-slate-800">
      <Navbar />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-7">
        
        {/* Editorial Section Header Matching Reference */}
        <div className="space-y-3">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-50/80 text-[#2563EB] text-xs font-semibold tracking-wide border border-blue-100/60 shadow-2xs">
            <span className="w-1.5 h-1.5 rounded-full bg-[#2563EB]" aria-hidden="true" />
            <span>VERIFIED MARKETPLACE</span>
          </div>
          <h1 className="text-3xl sm:text-4xl font-extrabold text-[#0A192F] tracking-tight font-heading">
            Student Accommodations & Living Spaces
          </h1>
          <p className="text-sm sm:text-base text-slate-500 font-normal max-w-2xl">
            Discover verified hostels, PGs, and co-living spaces with real availability and transparent pricing.
          </p>
        </div>

        {/* Mobile Filter Collapsible Trigger */}
        <div className="md:hidden flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setMobileFiltersOpen(!mobileFiltersOpen)}
            className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 bg-white text-[#0A192F] font-semibold text-xs min-h-[44px] shadow-2xs active:bg-slate-50"
          >
            <svg
              className="w-4 h-4 text-[#2563EB]"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3" />
            </svg>
            <span>{mobileFiltersOpen ? 'Close Search Filters' : 'Filter Accommodations'}</span>
            {activeFiltersCount > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-[#2563EB] text-white text-[10px] font-bold">
                {activeFiltersCount}
              </span>
            )}
          </button>

          {activeFiltersCount > 0 && (
            <button
              type="button"
              onClick={handleClearFilters}
              className="text-xs font-semibold text-[#2563EB] px-3 py-2.5 min-h-[44px] hover:underline"
            >
              Reset
            </button>
          )}
        </div>

        {/* Single Horizontal Filter Toolbar (Ref Layout) */}
        <form
          onSubmit={handleFilterSubmit}
          className={`${mobileFiltersOpen ? 'block' : 'hidden'} md:block`}
        >
          <div className="p-2 sm:p-2.5 rounded-2xl bg-white border border-slate-200/90 shadow-[0_4px_24px_rgb(0,0,0,0.03)]">
            <div className="flex flex-col lg:flex-row items-stretch lg:items-center gap-2 lg:gap-2.5">
              
              {/* 1. Search property/location (approx 35% on desktop) */}
              <div className="relative flex-1 lg:w-[35%] lg:flex-none">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                  <svg
                    className="w-4 h-4"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth="2"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M21 21l-4.35-4.35M17 11a6 6 0 11-12 0 6 6 0 0112 0z"
                    />
                  </svg>
                </div>
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search location, area or property..."
                  className="w-full text-xs pl-10 pr-8 py-2.5 rounded-xl border border-slate-200 bg-white text-slate-900 placeholder:text-slate-400 focus:outline-hidden focus:ring-2 focus:ring-[#2563EB]/20 focus:border-[#2563EB] min-h-[44px] transition-all"
                />
                {search && (
                  <button
                    type="button"
                    onClick={() => setSearch('')}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1"
                    aria-label="Clear search text"
                  >
                    <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                    </svg>
                  </button>
                )}
              </div>

              {/* 2. City Selector (Balanced space with icon) */}
              <div className="flex-1 lg:min-w-[140px]">
                <CitySelect
                  value={city}
                  placeholder="City"
                  onChange={(selected) => {
                    setCity(selected ? selected.name : '');
                    setCurrentPage(1);
                  }}
                  className="w-full"
                />
              </div>

              {/* 3. Type Dropdown (Balanced space with icon) */}
              <div className="relative flex-1 lg:min-w-[130px]">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-500">
                  <svg
                    className="w-4 h-4"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.75"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M2 4v16" />
                    <path d="M2 8h18a2 2 0 0 1 2 2v10" />
                    <path d="M2 17h20" />
                    <path d="M6 8v9" />
                  </svg>
                </div>
                <select
                  value={propertyType}
                  onChange={(e) => {
                    setPropertyType(e.target.value as PropertyType | '');
                    setCurrentPage(1);
                  }}
                  className="w-full text-xs pl-9 pr-8 py-2.5 rounded-lg border border-slate-200/90 bg-white text-slate-800 min-h-[44px] focus:outline-hidden focus:ring-2 focus:ring-[#2563EB]/20 focus:border-[#2563EB] appearance-none cursor-pointer transition-all"
                  aria-label="Filter by property accommodation type"
                >
                  <option value="">Type</option>
                  <option value="hostel">Hostel</option>
                  <option value="pg">PG</option>
                  <option value="co_living">Co-Living</option>
                  <option value="apartment">Student Apartment</option>
                </select>
                <div className="absolute inset-y-0 right-0 pr-3 flex items-center pointer-events-none text-slate-400">
                  <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
                  </svg>
                </div>
              </div>

              {/* 4. Gender Dropdown (Balanced space with icon) */}
              <div className="relative flex-1 lg:min-w-[130px]">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-500">
                  <svg
                    className="w-4 h-4"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.75"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
                    <circle cx="9" cy="7" r="4" />
                    <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
                    <path d="M16 3.13a4 4 0 0 1 0 7.75" />
                  </svg>
                </div>
                <select
                  value={genderCategory}
                  onChange={(e) => {
                    setGenderCategory(e.target.value as GenderCategory | '');
                    setCurrentPage(1);
                  }}
                  className="w-full text-xs pl-9 pr-8 py-2.5 rounded-lg border border-slate-200/90 bg-white text-slate-800 min-h-[44px] focus:outline-hidden focus:ring-2 focus:ring-[#2563EB]/20 focus:border-[#2563EB] appearance-none cursor-pointer transition-all"
                  aria-label="Filter by gender category"
                >
                  <option value="">Gender</option>
                  <option value="coed">Co-Ed</option>
                  <option value="boys">Boys</option>
                  <option value="girls">Girls</option>
                </select>
                <div className="absolute inset-y-0 right-0 pr-3 flex items-center pointer-events-none text-slate-400">
                  <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
                  </svg>
                </div>
              </div>

              {/* 5. More Filters Button (Aligned right) */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setMoreFiltersOpen(!moreFiltersOpen)}
                  className={`inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border text-xs font-semibold min-h-[44px] transition-all ${
                    moreFiltersOpen || availableOnly
                      ? 'border-[#2563EB] bg-blue-50/60 text-[#2563EB]'
                      : 'border-slate-200/90 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                  aria-expanded={moreFiltersOpen}
                >
                  <svg
                    className="w-4 h-4 text-slate-600"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.75"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <line x1="4" y1="21" x2="4" y2="14" />
                    <line x1="4" y1="10" x2="4" y2="3" />
                    <line x1="12" y1="21" x2="12" y2="12" />
                    <line x1="12" y1="8" x2="12" y2="3" />
                    <line x1="20" y1="21" x2="20" y2="16" />
                    <line x1="20" y1="12" x2="20" y2="3" />
                    <line x1="1" y1="14" x2="7" y2="14" />
                    <line x1="9" y1="8" x2="15" y2="8" />
                    <line x1="17" y1="16" x2="23" y2="16" />
                  </svg>
                  <span>More Filters</span>
                  {availableOnly && (
                    <span className="w-2 h-2 rounded-full bg-[#2563EB]" aria-label="Filters applied" />
                  )}
                </button>

                {/* More Filters Popover Panel */}
                <AnimatePresence>
                  {moreFiltersOpen && (
                    <motion.div
                      initial={shouldReduceMotion ? { opacity: 1 } : { opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: 6 }}
                      transition={{ duration: 0.18 }}
                      className="absolute right-0 top-full mt-2 w-72 bg-white rounded-2xl border border-slate-200 shadow-[0_12px_36px_rgb(0,0,0,0.1)] p-4 z-50 space-y-3"
                    >
                      <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                        <span className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                          Additional Filters
                        </span>
                        <button
                          type="button"
                          onClick={() => setMoreFiltersOpen(false)}
                          className="text-slate-400 hover:text-slate-600 text-xs"
                        >
                          ✕
                        </button>
                      </div>

                      <label className="flex items-center gap-2.5 text-xs text-slate-800 font-medium cursor-pointer py-1.5 hover:text-blue-600">
                        <input
                          type="checkbox"
                          checked={availableOnly}
                          onChange={(e) => setAvailableOnly(e.target.checked)}
                          className="w-4 h-4 rounded text-[#2563EB] border-slate-300 focus:ring-[#2563EB]/20"
                        />
                        <span>Only with confirmed available beds</span>
                      </label>

                      <div className="pt-2 flex items-center justify-between border-t border-slate-100">
                        <button
                          type="button"
                          onClick={() => {
                            setAvailableOnly(false);
                          }}
                          className="text-[11px] font-semibold text-slate-500 hover:text-slate-800"
                        >
                          Reset
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setMoreFiltersOpen(false);
                            setCurrentPage(1);
                            void fetchProperties();
                          }}
                          className="px-3 py-1.5 rounded-lg bg-[#2563EB] text-white text-xs font-semibold hover:bg-blue-700 shadow-2xs"
                        >
                          Done
                        </button>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {/* 6. Apply Button (Vibrant Blue Aligned Right) */}
              <div>
                <button
                  type="submit"
                  className="w-full lg:w-auto px-6 py-2.5 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white font-semibold text-xs min-h-[44px] shadow-sm hover:shadow-md transition-all active:scale-[0.98] flex items-center justify-center"
                >
                  Apply
                </button>
              </div>

            </div>
          </div>
        </form>

        {/* Separate Compact Results Count, Sort & View Controls Row */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 pt-1">
          {/* Results Count */}
          <div className="text-xs sm:text-sm text-slate-500">
            Showing <strong className="text-slate-900 font-semibold">{properties.length}</strong> of{' '}
            <strong className="text-slate-900 font-semibold">{total}</strong> properties
          </div>

          {/* Right Controls: Sort & Grid/List View Toggle */}
          <div className="flex items-center gap-3 w-full sm:w-auto justify-between sm:justify-end">
            {/* Sort Dropdown */}
            <div className="flex items-center gap-2 text-xs">
              <span className="text-slate-500 font-medium shrink-0">Sort by:</span>
              <div className="relative">
                <select
                  value={currentSortCombined}
                  onChange={(e) => handleSortChange(e.target.value)}
                  className="text-xs font-semibold pl-3 pr-8 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-800 focus:outline-hidden focus:ring-2 focus:ring-[#2563EB]/20 appearance-none cursor-pointer min-h-[36px]"
                  aria-label="Sort listings"
                >
                  <option value="newest">Newest First</option>
                  <option value="price_asc">Price: Low to High</option>
                  <option value="price_desc">Price: High to Low</option>
                  <option value="name_asc">Name: A to Z</option>
                  <option value="name_desc">Name: Z to A</option>
                </select>
                <div className="absolute inset-y-0 right-0 pr-2 flex items-center pointer-events-none text-slate-400">
                  <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
                  </svg>
                </div>
              </div>
            </div>

            {/* Grid & List View Toggle Buttons */}
            <div className="flex items-center gap-1 p-0.5 rounded-lg border border-slate-200 bg-slate-50/80">
              <button
                type="button"
                onClick={() => setViewMode('grid')}
                className={`p-1.5 rounded-md transition-colors ${
                  viewMode === 'grid'
                    ? 'bg-white text-[#2563EB] shadow-2xs'
                    : 'text-slate-400 hover:text-slate-700'
                }`}
                aria-label="Grid view (3 columns)"
              >
                <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <rect x="3" y="3" width="7" height="7" rx="1.5" />
                  <rect x="14" y="3" width="7" height="7" rx="1.5" />
                  <rect x="3" y="14" width="7" height="7" rx="1.5" />
                  <rect x="14" y="14" width="7" height="7" rx="1.5" />
                </svg>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('list')}
                className={`p-1.5 rounded-md transition-colors ${
                  viewMode === 'list'
                    ? 'bg-white text-[#2563EB] shadow-2xs'
                    : 'text-slate-400 hover:text-slate-700'
                }`}
                aria-label="List view"
              >
                <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <line x1="8" y1="6" x2="21" y2="6" strokeLinecap="round" />
                  <line x1="8" y1="12" x2="21" y2="12" strokeLinecap="round" />
                  <line x1="8" y1="18" x2="21" y2="18" strokeLinecap="round" />
                  <line x1="3" y1="6" x2="3.01" y2="6" strokeLinecap="round" strokeWidth="3" />
                  <line x1="3" y1="12" x2="3.01" y2="12" strokeLinecap="round" strokeWidth="3" />
                  <line x1="3" y1="18" x2="3.01" y2="18" strokeLinecap="round" strokeWidth="3" />
                </svg>
              </button>
            </div>

            {/* Saved Favorites Link */}
            {isSignedIn && (
              <Link
                href="/workspace/saved"
                className="hidden lg:inline-flex items-center gap-1.5 text-xs font-semibold text-[#2563EB] hover:underline min-h-[36px]"
              >
                <svg className="w-3.5 h-3.5 text-red-500 fill-current" viewBox="0 0 24 24">
                  <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/>
                </svg>
                <span>Saved ({savedPropertyIds.size})</span>
              </Link>
            )}
          </div>
        </div>

        {/* Error Alert */}
        {error && (
          <div className="p-4 bg-red-50 border border-red-200 rounded-xl text-red-800 text-xs flex items-start justify-between shadow-2xs">
            <span className="font-medium">{error}</span>
            <button onClick={() => setError(null)} className="font-bold ml-2 text-red-600 hover:text-red-900">✕</button>
          </div>
        )}

        {/* Property Grid / List: Desktop 3 cols (grid) or horizontal stream (list) */}
        {isLoading ? (
          viewMode === 'grid' ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <div
                  key={n}
                  className="w-full aspect-[4/3] bg-slate-100 rounded-2xl border border-slate-200/80 animate-pulse relative overflow-hidden"
                >
                  <div className="absolute top-3 left-3 w-28 h-6 bg-slate-200/70 rounded-full" />
                  <div className="absolute top-3 right-3 w-8 h-8 bg-slate-200/70 rounded-full" />
                  <div className="absolute bottom-3 left-3 w-32 h-7 bg-slate-200/70 rounded-full" />
                  <div className="absolute bottom-3 right-3 w-20 h-7 bg-slate-200/70 rounded-full" />
                </div>
              ))}
            </div>
          ) : (
            <div className="flex flex-col gap-4">
              {[1, 2, 3, 4].map((n) => (
                <div
                  key={n}
                  className="w-full h-[200px] bg-slate-50 rounded-2xl border border-slate-200/80 animate-pulse p-4 flex gap-5"
                >
                  <div className="w-[240px] h-[168px] bg-slate-200/70 rounded-xl shrink-0" />
                  <div className="flex-1 space-y-3 py-2">
                    <div className="w-32 h-5 bg-slate-200/70 rounded-full" />
                    <div className="w-64 h-6 bg-slate-200/70 rounded-md" />
                    <div className="w-48 h-4 bg-slate-200/70 rounded-md" />
                    <div className="w-80 h-4 bg-slate-200/70 rounded-md" />
                  </div>
                  <div className="w-48 border-l border-slate-200/60 pl-5 flex flex-col justify-between items-end">
                    <div className="w-28 h-6 bg-slate-200/70 rounded-full" />
                    <div className="w-32 h-6 bg-slate-200/70 rounded-md" />
                    <div className="w-36 h-9 bg-slate-200/70 rounded-xl" />
                  </div>
                </div>
              ))}
            </div>
          )
        ) : properties.length === 0 ? (
          <div className="text-center py-16 bg-white rounded-2xl border border-dashed border-slate-200 p-8 space-y-3 shadow-[0_4px_20px_rgb(0,0,0,0.02)]">
            <div className="w-12 h-12 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-center mx-auto text-slate-400">
              <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
              </svg>
            </div>
            <h3 className="text-base font-semibold text-slate-900 font-heading">No Accommodations Found</h3>
            <p className="text-xs text-slate-500 max-w-sm mx-auto">
              No verified listings matched your filter criteria. Try broadening your city or resetting filters.
            </p>
            <div className="pt-2">
              <button
                type="button"
                onClick={handleClearFilters}
                className="px-4 py-2 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white font-semibold text-xs shadow-2xs transition-all"
              >
                Reset Filters
              </button>
            </div>
          </div>
        ) : (
          <div
            className={
              viewMode === 'grid'
                ? 'grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 sm:gap-6'
                : 'flex flex-col gap-5 sm:gap-6'
            }
          >
            {properties.map((prop, idx) => {
              const isSaved = savedPropertyIds.has(prop.id);
              return (
                <PropertyCard
                  key={prop.id}
                  property={prop}
                  index={idx}
                  priority={idx < 3}
                  isSaved={isSaved}
                  isSaving={savingId === prop.id}
                  onToggleBookmark={handleToggleBookmark}
                  viewMode={viewMode}
                />
              );
            })}
          </div>
        )}

        {/* Unified Pagination */}
        <Pagination
          currentPage={currentPage}
          totalPages={totalPages}
          onPageChange={(page) => setCurrentPage(page)}
          totalItems={total}
          pageSize={12}
        />

      </main>

      <Footer />
    </div>
  );
}
