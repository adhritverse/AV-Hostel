'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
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
import { getMediaUrl } from '../../lib/media';

export default function MarketplacePage() {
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

  // Mobile Filter Collapsible State (§7.3)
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
      window.location.href = '/sign-in';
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
    <div className="min-h-screen bg-white flex flex-col text-[#172B4D]">
      <Navbar />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 space-y-8">
        
        {/* Editorial Section Header (§7.1, §7.2) */}
        <div className="pb-6 border-b border-[#E2E8F0]">
          <div className="max-w-3xl space-y-2">
            <Badge variant="brand" dot>
              Verified Marketplace
            </Badge>
            <h1 className="font-heading">
              Student Accommodations & Living Spaces
            </h1>
            <p className="font-description text-[#172B4D]">
              Inspect verified hostels, student PGs, and co-living residences. View confirmed room capacities, bed availability, and transparent monthly pricing.
            </p>
          </div>
        </div>

        {/* Mobile Filter Toggle Button (Viewport < 768px, §7.3) */}
        <div className="md:hidden flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setMobileFiltersOpen(!mobileFiltersOpen)}
            className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-3 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] text-[#102A43] font-semibold text-xs min-h-[44px]"
          >
            <svg className="w-4 h-4 text-[#2563EB]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 4a1 1 0 011-1h16a1 1 0 011 1v2.586a1 1 0 01-.293.707l-6.414 6.414a1 1 0 00-.293.707V17l-4 4v-6.586a1 1 0 00-.293-.707L3.293 7.293A1 1 0 013 6.586V4z" />
            </svg>
            <span>{mobileFiltersOpen ? 'Hide Search Filters' : 'Filter & Search'}</span>
            {activeFiltersCount > 0 && (
              <span className="px-1.5 py-0.2 rounded-full bg-[#2563EB] text-white text-[10px]">
                {activeFiltersCount}
              </span>
            )}
          </button>

          {activeFiltersCount > 0 && (
            <button
              type="button"
              onClick={handleClearFilters}
              className="text-xs font-semibold text-[#2563EB] px-3 py-3 min-h-[44px]"
            >
              Reset
            </button>
          )}
        </div>

        {/* Search & Filter Toolbar (Responsive Grid, §7.3) */}
        <form
          onSubmit={handleFilterSubmit}
          className={`${mobileFiltersOpen ? 'block' : 'hidden'} md:block`}
        >
          <Card variant="tint" padding="md" rounded="card" className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
              {/* Search text input */}
              <div className="lg:col-span-2">
                <label className="block text-[11px] font-bold text-[#102A43] uppercase tracking-wider mb-1.5">
                  Search Property / Area
                </label>
                <div className="relative">
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="e.g. Koramangala, Indiranagar, North Campus..."
                    className="w-full text-xs px-3.5 py-2.5 rounded-lg border border-[#E2E8F0] bg-white focus:outline-none focus:border-[#2563EB] text-[#102A43] min-h-[44px]"
                  />
                  {search && (
                    <button
                      type="button"
                      onClick={() => setSearch('')}
                      className="absolute right-3 top-3 text-xs text-[#64748B] hover:text-[#102A43]"
                    >
                      ✕
                    </button>
                  )}
                </div>
              </div>

              {/* City selector */}
              <div>
                <label className="block text-[11px] font-bold text-[#102A43] uppercase tracking-wider mb-1.5">
                  City
                </label>
                <input
                  type="text"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="e.g. Bengaluru, Kota, Delhi"
                  className="w-full text-xs px-3.5 py-2.5 rounded-lg border border-[#E2E8F0] bg-white focus:outline-none focus:border-[#2563EB] text-[#102A43] min-h-[44px]"
                />
              </div>

              {/* Property Type */}
              <div>
                <label className="block text-[11px] font-bold text-[#102A43] uppercase tracking-wider mb-1.5">
                  Accommodation Type
                </label>
                <select
                  value={propertyType}
                  onChange={(e) => setPropertyType(e.target.value as PropertyType | '')}
                  className="w-full text-xs px-3 py-2.5 rounded-lg border border-[#E2E8F0] bg-white text-[#102A43] min-h-[44px] focus:outline-none focus:border-[#2563EB]"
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
                <label className="block text-[11px] font-bold text-[#102A43] uppercase tracking-wider mb-1.5">
                  Gender Policy
                </label>
                <select
                  value={genderCategory}
                  onChange={(e) => setGenderCategory(e.target.value as GenderCategory | '')}
                  className="w-full text-xs px-3 py-2.5 rounded-lg border border-[#E2E8F0] bg-white text-[#102A43] min-h-[44px] focus:outline-none focus:border-[#2563EB]"
                >
                  <option value="">All Categories</option>
                  <option value="coed">Co-Ed</option>
                  <option value="boys">Boys Only</option>
                  <option value="girls">Girls Only</option>
                </select>
              </div>
            </div>

            {/* Bottom Row Filters & Sorters */}
            <div className="flex flex-wrap items-center justify-between gap-4 pt-3.5 border-t border-[#E2E8F0]">
              <div className="flex flex-wrap items-center gap-4">
                <label className="inline-flex items-center gap-2 cursor-pointer text-xs font-semibold text-[#102A43] min-h-[44px]">
                  <input
                    type="checkbox"
                    checked={availableOnly}
                    onChange={(e) => setAvailableOnly(e.target.checked)}
                    className="w-4 h-4 rounded text-[#2563EB] border-[#E2E8F0] focus:ring-[#2563EB]"
                  />
                  <span>Show Available Beds Only</span>
                </label>

                <div className="flex items-center gap-2 text-xs">
                  <span className="text-[#64748B] font-medium">Sort by:</span>
                  <select
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value as 'newest' | 'price' | 'name')}
                    className="text-xs px-2.5 py-1.5 rounded-lg border border-[#E2E8F0] bg-white text-[#102A43] min-h-[36px]"
                  >
                    <option value="newest">Newest First</option>
                    <option value="price">Rent Price</option>
                    <option value="name">Property Name</option>
                  </select>

                  <select
                    value={sortOrder}
                    onChange={(e) => setSortOrder(e.target.value as 'asc' | 'desc')}
                    className="text-xs px-2.5 py-1.5 rounded-lg border border-[#E2E8F0] bg-white text-[#102A43] min-h-[36px]"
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
                  className="text-xs font-semibold text-[#64748B] hover:text-[#102A43] px-3 py-2 min-h-[44px]"
                >
                  Reset
                </button>
                <Button type="submit" variant="primary" size="sm">
                  Apply Filters
                </Button>
              </div>
            </div>
          </Card>
        </form>

        {/* Results Counter & Saved Favorites Link */}
        <div className="flex items-center justify-between text-xs text-[#64748B]">
          <span>
            Showing <strong className="text-[#102A43]">{properties.length}</strong> of{' '}
            <strong className="text-[#102A43]">{total}</strong> verified accommodations
          </span>
          {isSignedIn && (
            <Link
              href="/workspace/saved"
              className="text-xs font-semibold text-[#2563EB] hover:underline flex items-center gap-1.5 min-h-[44px]"
            >
              <span>❤️ Saved Spaces</span>
              <span className="bg-[#EFF6FF] text-[#2563EB] px-2 py-0.5 rounded-full text-[10px] font-bold border border-[#E2E8F0]">
                {savedPropertyIds.size}
              </span>
            </Link>
          )}
        </div>

        {/* Error Alert */}
        {error && (
          <div className="p-4 bg-rose-50 border border-rose-200 rounded-lg text-rose-800 text-xs flex items-start justify-between">
            <span>{error}</span>
            <button onClick={() => setError(null)} className="font-bold ml-2">✕</button>
          </div>
        )}

        {/* Property Grid: 3 cols desktop, 2 cols tablet, 1 col mobile (§7.3) */}
        {isLoading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[1, 2, 3, 4, 5, 6].map((n) => (
              <div key={n} className="h-96 bg-[#F8FAFC] rounded-xl border border-[#E2E8F0] animate-pulse p-4" />
            ))}
          </div>
        ) : properties.length === 0 ? (
          <div className="text-center py-16 bg-[#F8FAFC] rounded-xl border border-[#E2E8F0] p-8 space-y-3">
            <span className="text-3xl block">🔍</span>
            <h3 className="font-subheading text-[#102A43]">No Accommodations Found</h3>
            <p className="font-description text-xs text-[#64748B] max-w-sm mx-auto">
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
                  className="h-full flex flex-col justify-between overflow-hidden hover:border-[#2563EB]/50 hover:shadow-sm transition-all duration-200 group"
                >
                  <div>
                    {/* Consistent 16:10 Media Container with Real Photography (§7.3, §7.4) */}
                    <div className="relative w-full aspect-[16/10] bg-[#EFF6FF] overflow-hidden border-b border-[#E2E8F0]">
                      {coverImg?.assetId ? (
                        /* eslint-disable-next-line @next/next/no-img-element */
                        <img
                          src={getMediaUrl(coverImg.assetId)}
                          alt={prop.name}
                          className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-103"
                          loading="lazy"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-4xl text-[#64748B]">
                          🏢
                        </div>
                      )}

                      {/* Bookmark Favorite Button (Min 44x44px touch target) */}
                      <button
                        type="button"
                        onClick={(e) => handleToggleBookmark(e, prop.id)}
                        disabled={savingId === prop.id}
                        aria-label={isSaved ? 'Remove from favorites' : 'Save to favorites'}
                        className="absolute top-3 right-3 w-10 h-10 rounded-lg bg-white/95 hover:bg-white text-[#102A43] border border-[#E2E8F0] shadow-2xs backdrop-blur-xs flex items-center justify-center transition-transform active:scale-90"
                      >
                        <span className={`text-base ${isSaved ? 'text-rose-500' : 'text-gray-400'}`}>
                          {isSaved ? '❤️' : '🤍'}
                        </span>
                      </button>

                      {/* Top Badges */}
                      <div className="absolute top-3 left-3 flex flex-wrap gap-1.5">
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-[#102A43]/90 text-white uppercase tracking-wider backdrop-blur-xs">
                          {prop.propertyType}
                        </span>
                        <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-[#EFF6FF] text-[#2563EB] border border-[#E2E8F0] capitalize">
                          {prop.genderCategory}
                        </span>
                      </div>

                      {/* Availability Pill */}
                      <div className="absolute bottom-3 right-3">
                        <span className="text-[11px] font-semibold px-2.5 py-1 rounded bg-white/95 text-[#102A43] border border-[#E2E8F0] shadow-2xs">
                          {prop.availability.availableBeds}/{prop.availability.totalBeds} Beds Free
                        </span>
                      </div>
                    </div>

                    {/* Card Content */}
                    <div className="p-5 flex-1 flex flex-col justify-between space-y-3.5">
                      <div>
                        <div className="flex items-center justify-between gap-2 mb-1">
                          <h3 className="font-subheading text-base font-bold text-[#102A43] group-hover:text-[#2563EB] transition-colors truncate">
                            <Link href={`/marketplace/${prop.slug}`}>
                              {prop.name}
                            </Link>
                          </h3>
                        </div>

                        <p className="text-xs text-[#64748B] flex items-center gap-1 truncate font-medium">
                          📍 {prop.locality}, {prop.city}
                        </p>

                        {/* Amenities Chips */}
                        {prop.amenities && prop.amenities.length > 0 && (
                          <div className="flex flex-wrap gap-1.5 mt-3">
                            {prop.amenities.slice(0, 3).map((amenity) => (
                              <span
                                key={amenity}
                                className="text-[11px] font-medium bg-[#F8FAFC] border border-[#E2E8F0] text-[#172B4D] px-2 py-0.5 rounded"
                              >
                                {amenity}
                              </span>
                            ))}
                            {prop.amenities.length > 3 && (
                              <span className="text-[11px] font-medium text-[#2563EB] bg-[#EFF6FF] px-1.5 py-0.5 rounded">
                                +{prop.amenities.length - 3}
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Card Footer with Price and View Space CTA */}
                  <div className="p-5 pt-0 border-t border-[#E2E8F0] mt-2 flex items-center justify-between">
                    <div>
                      <span className="text-[10px] uppercase font-bold text-[#64748B] block tracking-wider">
                        Starting Rent
                      </span>
                      <span className="text-base font-bold text-[#2563EB]">
                        {formatMinorUnitsToInr(prop.pricing.minRentAmountMinor)}
                        <span className="text-xs font-normal text-[#64748B]">/mo</span>
                      </span>
                    </div>

                    <Link
                      href={`/marketplace/${prop.slug}`}
                      className="inline-flex items-center justify-center text-xs font-semibold px-4 py-2 rounded-lg bg-[#EFF6FF] hover:bg-[#2563EB] text-[#2563EB] hover:text-white transition-colors duration-150 min-h-[44px]"
                    >
                      View Space →
                    </Link>
                  </div>
                </Card>
              );
            })}
          </div>
        )}

        {/* Pagination (§7.3) */}
        {totalPages > 1 && (
          <div className="pt-6 border-t border-[#E2E8F0] flex items-center justify-center gap-2">
            <button
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              disabled={currentPage <= 1}
              className="px-4 py-2 rounded-lg border border-[#E2E8F0] bg-white text-xs font-semibold text-[#102A43] hover:bg-[#F8FAFC] disabled:opacity-40 min-h-[44px]"
            >
              ← Previous
            </button>
            <span className="text-xs text-[#64748B] px-3 font-medium">
              Page {currentPage} of {totalPages}
            </span>
            <button
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              disabled={currentPage >= totalPages}
              className="px-4 py-2 rounded-lg border border-[#E2E8F0] bg-white text-xs font-semibold text-[#102A43] hover:bg-[#F8FAFC] disabled:opacity-40 min-h-[44px]"
            >
              Next →
            </button>
          </div>
        )}

      </main>

      <Footer />
    </div>
  );
}
