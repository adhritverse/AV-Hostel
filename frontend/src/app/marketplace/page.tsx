'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '@clerk/nextjs';
import { Navbar } from '../../components/navigation/Navbar';
import { Footer } from '../../components/landing/Footer';
import { marketplaceApi } from '../../lib/marketplace-api';
import { formatMinorUnitsToInr } from '../../lib/format';
import {
  MarketplacePropertyCard,
  MarketplaceQueryOptions,
} from '../../types/marketplace';
import { PropertyType, GenderCategory } from '../../types/property';
import { Card } from '../../design-system/Card';
import { Badge } from '../../design-system/Badge';
import { Button } from '../../design-system/Button';
import { Pagination } from '../../design-system/Pagination';
import { getMediaUrl } from '../../lib/media';
import { CitySelect } from '../../components/common/CitySelect';

function formatPropertyType(type?: string): string {
  switch (type) {
    case 'co_living':
      return 'Co-Living';
    case 'student_hostel':
    case 'hostel':
      return 'Hostel';
    case 'pg':
      return 'PG';
    default:
      return type ? type.charAt(0).toUpperCase() + type.slice(1).replace('_', '-') : 'Hostel';
  }
}

export default function MarketplacePage() {
  const router = useRouter();
  const { isSignedIn, getToken } = useAuth();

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

  // Mobile Filter Collapsible State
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
  };

  return (
    <div className="min-h-screen bg-white flex flex-col text-slate-800">
      <Navbar />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 space-y-8">
        
        {/* Editorial Section Header */}
        <div className="pb-6 border-b border-slate-200/80">
          <div className="max-w-3xl space-y-2">
            <Badge variant="brand" dot>
              Verified Marketplace
            </Badge>
            <h1 className="font-heading text-slate-900 tracking-tight">
              Student Accommodations & Living Spaces
            </h1>
            <p className="font-description text-slate-600 text-sm sm:text-base leading-relaxed">
              Inspect verified hostels, student PGs, and co-living residences. View confirmed room capacities, bed availability, and transparent monthly pricing.
            </p>
          </div>
        </div>

        {/* Mobile Filter Toggle Button */}
        <div className="md:hidden flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setMobileFiltersOpen(!mobileFiltersOpen)}
            className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 bg-white text-slate-800 font-semibold text-xs min-h-[44px] shadow-sm active:bg-slate-50"
          >
            <svg className="w-4 h-4 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.75" d="M3 4a1 1 0 011-1h16a1 1 0 011 1v2.586a1 1 0 01-.293.707l-6.414 6.414a1 1 0 00-.293.707V17l-4 4v-6.586a1 1 0 00-.293-.707L3.293 7.293A1 1 0 013 6.586V4z" />
            </svg>
            <span>{mobileFiltersOpen ? 'Hide Search Filters' : 'Filter & Search'}</span>
            {activeFiltersCount > 0 && (
              <span className="px-1.5 py-0.2 rounded-full bg-blue-600 text-white text-[10px] font-bold">
                {activeFiltersCount}
              </span>
            )}
          </button>

          {activeFiltersCount > 0 && (
            <button
              type="button"
              onClick={handleClearFilters}
              className="text-xs font-semibold text-blue-600 px-3 py-2.5 min-h-[44px] hover:text-blue-700"
            >
              Reset
            </button>
          )}
        </div>

        {/* Search & Filter Toolbar */}
        <form
          onSubmit={handleFilterSubmit}
          className={`${mobileFiltersOpen ? 'block' : 'hidden'} md:block`}
        >
          <div className="p-4 sm:p-5 rounded-2xl bg-white border border-slate-200/90 shadow-[0_4px_20px_rgb(0,0,0,0.04)] space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
              {/* Search text input */}
              <div className="lg:col-span-2">
                <label className="block text-[11px] font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
                  Search Property / Area
                </label>
                <div className="relative flex items-center">
                  <div className="absolute left-3.5 text-slate-400 pointer-events-none">
                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M21 21l-4.35-4.35M17 11a6 6 0 11-12 0 6 6 0 0112 0z" />
                    </svg>
                  </div>
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="e.g. Koramangala, Indiranagar..."
                    className="w-full text-xs pl-10 pr-8 py-2.5 rounded-lg border border-slate-200 bg-white text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600 min-h-[42px] transition-all"
                  />
                  {search && (
                    <button
                      type="button"
                      onClick={() => setSearch('')}
                      className="absolute right-3 text-slate-400 hover:text-slate-600 p-1"
                    >
                      <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                      </svg>
                    </button>
                  )}
                </div>
              </div>

              {/* City selector */}
              <div>
                <CitySelect
                  label="City"
                  value={city}
                  placeholder="All Cities..."
                  onChange={(selected) => {
                    setCity(selected ? selected.name : '');
                    setCurrentPage(1);
                  }}
                />
              </div>

              {/* Property Type */}
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
                  Accommodation Type
                </label>
                <select
                  value={propertyType}
                  onChange={(e) => setPropertyType(e.target.value as PropertyType | '')}
                  className="w-full text-xs px-3 py-2.5 rounded-lg border border-slate-200 bg-white text-slate-900 min-h-[42px] focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600 transition-all"
                >
                  <option value="">All Types</option>
                  <option value="hostel">Hostel</option>
                  <option value="pg">Paying Guest (PG)</option>
                  <option value="apartment">Apartment</option>
                  <option value="co_living">Co-Living</option>
                </select>
              </div>

              {/* Gender Category */}
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
                  Gender Policy
                </label>
                <select
                  value={genderCategory}
                  onChange={(e) => setGenderCategory(e.target.value as GenderCategory | '')}
                  className="w-full text-xs px-3 py-2.5 rounded-lg border border-slate-200 bg-white text-slate-900 min-h-[42px] focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600 transition-all"
                >
                  <option value="">All Categories</option>
                  <option value="coed">Co-Ed</option>
                  <option value="boys">Boys Only</option>
                  <option value="girls">Girls Only</option>
                </select>
              </div>
            </div>

            {/* Bottom Row Filters & Sorters */}
            <div className="flex flex-wrap items-center justify-between gap-4 pt-3.5 border-t border-slate-100">
              <div className="flex flex-wrap items-center gap-4">
                <label className="inline-flex items-center gap-2 cursor-pointer text-xs font-semibold text-slate-800 min-h-[44px] select-none">
                  <input
                    type="checkbox"
                    checked={availableOnly}
                    onChange={(e) => setAvailableOnly(e.target.checked)}
                    className="w-4 h-4 rounded text-blue-600 border-slate-300 focus:ring-blue-600/20"
                  />
                  <span>Show Available Beds Only</span>
                </label>

                <div className="flex items-center gap-2 text-xs">
                  <span className="text-slate-500 font-medium">Sort by:</span>
                  <select
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value as 'newest' | 'price' | 'name')}
                    className="text-xs px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-900 min-h-[36px] focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  >
                    <option value="newest">Newest First</option>
                    <option value="price">Rent Price</option>
                    <option value="name">Property Name</option>
                  </select>

                  <select
                    value={sortOrder}
                    onChange={(e) => setSortOrder(e.target.value as 'asc' | 'desc')}
                    className="text-xs px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-900 min-h-[36px] focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  >
                    <option value="desc">High to Low / Z-A</option>
                    <option value="asc">Low to High / A-Z</option>
                  </select>
                </div>
              </div>

              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={handleClearFilters}
                  className="text-xs font-semibold text-slate-500 hover:text-slate-900 px-3 py-2 min-h-[44px] transition-colors"
                >
                  Reset
                </button>
                <Button type="submit" variant="primary" size="sm">
                  Apply Filters
                </Button>
              </div>
            </div>
          </div>
        </form>

        {/* Results Counter & Saved Favorites Link */}
        <div className="flex items-center justify-between text-xs text-slate-500">
          <span>
            Showing <strong className="text-slate-900">{properties.length}</strong> of{' '}
            <strong className="text-slate-900">{total}</strong> verified accommodations
          </span>
          {isSignedIn && (
            <Link
              href="/workspace/saved"
              className="text-xs font-semibold text-blue-600 hover:underline flex items-center gap-1.5 min-h-[44px]"
            >
              <svg className="w-3.5 h-3.5 text-red-500 fill-current" viewBox="0 0 24 24">
                <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/>
              </svg>
              <span>Saved Spaces</span>
              <span className="bg-blue-50 text-blue-600 px-2 py-0.5 rounded-full text-[10px] font-bold border border-blue-100">
                {savedPropertyIds.size}
              </span>
            </Link>
          )}
        </div>

        {/* Error Alert */}
        {error && (
          <div className="p-4 bg-red-50 border border-red-200 rounded-xl text-red-800 text-xs flex items-start justify-between shadow-xs">
            <span className="font-medium">{error}</span>
            <button onClick={() => setError(null)} className="font-bold ml-2 text-red-600 hover:text-red-900">✕</button>
          </div>
        )}

        {/* Property Grid: 3 cols desktop, 2 cols tablet, 1 col mobile */}
        {isLoading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[1, 2, 3, 4, 5, 6].map((n) => (
              <div key={n} className="h-96 bg-white rounded-2xl border border-slate-200/80 animate-pulse p-4 space-y-4 shadow-[0_4px_20px_rgb(0,0,0,0.02)]">
                <div className="w-full aspect-[16/10] bg-slate-100 rounded-xl" />
                <div className="h-4 bg-slate-100 rounded w-2/3" />
                <div className="h-3 bg-slate-100 rounded w-1/2" />
                <div className="pt-6 border-t border-slate-100 flex justify-between">
                  <div className="h-5 bg-slate-100 rounded w-1/3" />
                  <div className="h-8 bg-slate-100 rounded-lg w-20" />
                </div>
              </div>
            ))}
          </div>
        ) : properties.length === 0 ? (
          <div className="text-center py-16 bg-white rounded-2xl border border-dashed border-slate-200 p-8 space-y-3 shadow-[0_4px_20px_rgb(0,0,0,0.02)]">
            <div className="w-12 h-12 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-center mx-auto text-slate-400">
              <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
              </svg>
            </div>
            <h3 className="font-subheading text-slate-900 font-semibold">No Accommodations Found</h3>
            <p className="font-description text-xs text-slate-500 max-w-sm mx-auto">
              No verified listings matched your filter criteria. Try broadening your city or resetting filters.
            </p>
            <div className="pt-2">
              <Button onClick={handleClearFilters} variant="primary" size="sm">
                Reset Filters
              </Button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 sm:gap-8">
            {properties.map((prop) => {
              const coverImg = prop.images.find((img) => img.isCover) || prop.images[0];
              const isSaved = savedPropertyIds.has(prop.id);

              return (
                <Card
                  key={prop.id}
                  variant="base"
                  padding="none"
                  rounded="card"
                  className="h-full flex flex-col justify-between overflow-hidden hover:border-slate-300 hover:shadow-[0_12px_32px_rgb(0,0,0,0.08)] transition-all duration-200 group bg-white border-slate-200/80"
                >
                  <div>
                    {/* Consistent 16:10 Media Container with Real Photography */}
                    <div className="relative w-full aspect-[16/10] bg-slate-100 overflow-hidden border-b border-slate-100">
                      {coverImg?.assetId ? (
                        /* eslint-disable-next-line @next/next/no-img-element */
                        <img
                          src={getMediaUrl(coverImg.assetId)}
                          alt={prop.name}
                          className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                          loading="lazy"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-slate-400">
                          <svg className="w-12 h-12 stroke-[1.25]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
                          </svg>
                        </div>
                      )}

                      {/* Bookmark Favorite Button */}
                      <button
                        type="button"
                        onClick={(e) => handleToggleBookmark(e, prop.id)}
                        disabled={savingId === prop.id}
                        aria-label={isSaved ? 'Remove from favorites' : 'Save to favorites'}
                        className="absolute top-3 right-3 w-9 h-9 rounded-lg bg-white/95 hover:bg-white text-slate-700 border border-slate-200/80 shadow-xs backdrop-blur-md flex items-center justify-center transition-all active:scale-95"
                      >
                        <svg
                          className={`w-4 h-4 ${isSaved ? 'text-red-500 fill-current' : 'text-slate-400 hover:text-slate-600'}`}
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2"
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z"
                          />
                        </svg>
                      </button>

                      {/* Top Badges */}
                      <div className="absolute top-3 left-3 flex flex-wrap gap-1.5 pointer-events-none">
                        <span className="text-[10px] font-semibold px-2.5 py-1 rounded-md bg-white/95 text-slate-900 uppercase tracking-wider backdrop-blur-md border border-slate-200/70 shadow-xs">
                          {formatPropertyType(prop.propertyType)}
                        </span>
                        <span className="text-[10px] font-semibold px-2.5 py-1 rounded-md bg-blue-50/95 text-blue-700 border border-blue-200/80 backdrop-blur-md capitalize">
                          {prop.genderCategory}
                        </span>
                      </div>

                      {/* Availability Pill */}
                      <div className="absolute bottom-3 right-3 pointer-events-none">
                        <span className="text-[11px] font-semibold px-2.5 py-1 rounded-md bg-white/95 text-slate-900 border border-slate-200/70 shadow-xs backdrop-blur-md">
                          {prop.availability.availableBeds}/{prop.availability.totalBeds} Beds Free
                        </span>
                      </div>
                    </div>

                    {/* Card Content */}
                    <div className="p-5 flex-1 flex flex-col justify-between space-y-3.5">
                      <div>
                        <div className="flex items-center justify-between gap-2 mb-1">
                          <h3 className="font-subheading text-base font-semibold text-slate-900 group-hover:text-blue-600 transition-colors truncate">
                            <Link href={`/marketplace/${prop.slug}`}>
                              {prop.name}
                            </Link>
                          </h3>
                        </div>

                        <p className="text-xs text-slate-500 flex items-center gap-1.5 truncate font-medium">
                          <svg className="w-3.5 h-3.5 text-slate-400 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
                          </svg>
                          <span>{prop.locality}, {prop.city}</span>
                        </p>

                        {/* Amenities Chips */}
                        {prop.amenities && prop.amenities.length > 0 && (
                          <div className="flex flex-wrap gap-1.5 mt-3">
                            {prop.amenities.slice(0, 3).map((amenity) => (
                              <span
                                key={amenity}
                                className="text-[11px] font-medium bg-slate-50 border border-slate-200/80 text-slate-700 px-2 py-0.5 rounded-md"
                              >
                                {amenity}
                              </span>
                            ))}
                            {prop.amenities.length > 3 && (
                              <span className="text-[11px] font-medium text-blue-600 bg-blue-50 px-1.5 py-0.5 rounded-md border border-blue-100">
                                +{prop.amenities.length - 3}
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Card Footer with Price and View Space CTA */}
                  <div className="p-5 pt-0 border-t border-slate-100 mt-2 flex items-center justify-between">
                    <div>
                      <span className="text-[10px] uppercase font-semibold text-slate-400 block tracking-wider">
                        Starting Rent
                      </span>
                      <span className="text-sm font-bold text-slate-900">
                        {formatMinorUnitsToInr(prop.pricing.minRentAmountMinor)}
                        <span className="text-xs font-normal text-slate-500">/mo</span>
                      </span>
                    </div>

                    <Button
                      href={`/marketplace/${prop.slug}`}
                      variant="primary"
                      size="sm"
                    >
                      View Space
                    </Button>
                  </div>
                </Card>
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
