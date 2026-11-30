'use client';

import React, { useState } from 'react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { Button } from '../../design-system/Button';
import { APP_NAME } from '../../config/site';
import { Badge } from '../../design-system/Badge';
import { CitySelect } from '../common/CitySelect';
import { PropertyType, GenderCategory } from '../../types/property';

export const HeroSection: React.FC = () => {
  const router = useRouter();

  // Search filter states
  const [search, setSearch] = useState('');
  const [city, setCity] = useState('');
  const [propertyType, setPropertyType] = useState<PropertyType | ''>('');
  const [genderCategory, setGenderCategory] = useState<GenderCategory | ''>('');
  const [availableOnly, setAvailableOnly] = useState(false);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const params = new URLSearchParams();
    if (search.trim()) params.set('search', search.trim());
    if (city.trim()) params.set('city', city.trim());
    if (propertyType) params.set('propertyType', propertyType);
    if (genderCategory) params.set('genderCategory', genderCategory);
    if (availableOnly) params.set('availableOnly', 'true');

    router.push(`/marketplace?${params.toString()}`);
  };

  return (
    <section className="bg-white pt-10 sm:pt-14 pb-14 sm:pb-20 border-b border-slate-200/80">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          
          {/* Left Editorial Copy (7 cols on desktop) */}
          <div className="lg:col-span-7 space-y-6">
            <div className="inline-flex items-center gap-2">
              <Badge variant="brand" dot>
                Verified Student Accommodations
              </Badge>
            </div>

            <h1 className="font-heading text-slate-900 tracking-tight leading-[1.12]">
              Deliberately Designed Student Living Spaces.
            </h1>

            <p className="font-description max-w-xl text-slate-600 leading-relaxed text-sm sm:text-base">
              Discover verified hostels, PG residences, and student co-living spaces with real-time bed inventory, transparent rent pricing, and verified warden oversight across prime educational hubs.
            </p>

            {/* Prominent Real-time Search Box */}
            <form
              onSubmit={handleSearchSubmit}
              className="mt-6 p-4 rounded-2xl bg-white border border-slate-200/90 shadow-[0_8px_30px_rgb(0,0,0,0.06)] space-y-3.5"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {/* Search Term */}
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 uppercase tracking-wider mb-1">
                    Locality / Name
                  </label>
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="e.g. Koramangala"
                    className="w-full text-xs px-3 py-2 rounded-lg border border-slate-200 bg-slate-50/50 text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600 transition-all"
                  />
                </div>

                {/* City Select */}
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 uppercase tracking-wider mb-1">
                    City
                  </label>
                  <CitySelect
                    label="City"
                    value={city}
                    onChange={(selected) => setCity(selected ? selected.name : '')}
                    placeholder="All Cities"
                    className="w-full text-xs"
                  />
                </div>

                {/* Property Type */}
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 uppercase tracking-wider mb-1">
                    Type
                  </label>
                  <select
                    value={propertyType}
                    onChange={(e) => setPropertyType(e.target.value as PropertyType | '')}
                    className="w-full text-xs px-3 py-2 rounded-lg border border-slate-200 bg-slate-50/50 text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600 transition-all"
                  >
                    <option value="">All Types</option>
                    <option value="hostel">Hostel</option>
                    <option value="pg">PG</option>
                    <option value="co_living">Co-Living</option>
                  </select>
                </div>

                {/* Gender Policy */}
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 uppercase tracking-wider mb-1">
                    Gender
                  </label>
                  <select
                    value={genderCategory}
                    onChange={(e) => setGenderCategory(e.target.value as GenderCategory | '')}
                    className="w-full text-xs px-3 py-2 rounded-lg border border-slate-200 bg-slate-50/50 text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600 transition-all"
                  >
                    <option value="">All Policies</option>
                    <option value="boys">Boys</option>
                    <option value="girls">Girls</option>
                    <option value="coed">Co-ed</option>
                  </select>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-2 border-t border-slate-100">
                <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={availableOnly}
                    onChange={(e) => setAvailableOnly(e.target.checked)}
                    className="rounded border-slate-300 text-blue-600 focus:ring-blue-600/20 w-4 h-4 cursor-pointer"
                  />
                  <span className="text-xs font-medium text-slate-700">Available beds only</span>
                </label>

                <div className="flex items-center gap-2.5">
                  <Button type="submit" variant="primary" size="md" arrowIcon className="w-full sm:w-auto shadow-sm">
                    Search Hostels
                  </Button>
                </div>
              </div>
            </form>

            {/* Restrained Value Pillars */}
            <div className="pt-6 border-t border-slate-200/80 grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="p-3.5 rounded-xl bg-white border border-slate-200/80 shadow-[0_2px_8px_rgb(0,0,0,0.02)]">
                <div className="text-xs font-bold text-slate-900 tracking-wide">
                  Bed-Level Clarity
                </div>
                <div className="text-xs text-slate-600 mt-1 leading-relaxed">
                  Pick specific rooms & bed codes with confirmed dimensions.
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-white border border-slate-200/80 shadow-[0_2px_8px_rgb(0,0,0,0.02)]">
                <div className="text-xs font-bold text-slate-900 tracking-wide">
                  Warden Oversight
                </div>
                <div className="text-xs text-slate-600 mt-1 leading-relaxed">
                  On-site night roll calls, visitor gate-passes & security.
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-white border border-slate-200/80 shadow-[0_2px_8px_rgb(0,0,0,0.02)]">
                <div className="text-xs font-bold text-slate-900 tracking-wide">
                  Transparent Rent
                </div>
                <div className="text-xs text-slate-600 mt-1 leading-relaxed">
                  Direct UPI and bank transfer logs verified with zero hidden fees.
                </div>
              </div>
            </div>
          </div>

          {/* Right Real Photography Container (5 cols on desktop) */}
          <div className="lg:col-span-5">
            <div className="relative w-full aspect-[4/3] sm:aspect-[16/11] lg:aspect-[4/3] rounded-2xl overflow-hidden border border-slate-200/80 shadow-[0_8px_30px_rgb(0,0,0,0.04)] bg-slate-50">
              <Image
                src="/images/hero-study-lounge.jpg"
                alt={`${APP_NAME} modern student accommodation study lounge`}
                fill
                priority
                sizes="(max-width: 1024px) 100vw, 40vw"
                className="object-cover object-center"
              />
              <div className="absolute bottom-3 left-3 right-3 bg-white/95 backdrop-blur-md p-3.5 rounded-xl border border-slate-200/80 text-xs flex items-center justify-between shadow-sm">
                <div>
                  <span className="font-semibold text-slate-900 block">
                    Greenview Luxury Student Living
                  </span>
                  <span className="text-[11px] text-slate-500 font-medium">
                    Koramangala, Bengaluru
                  </span>
                </div>
                <Button
                  href="/marketplace/greenview-luxury-student-living-koramangala"
                  variant="primary"
                  size="sm"
                >
                  View Space
                </Button>
              </div>
            </div>
          </div>

        </div>
      </div>
    </section>
  );
};
