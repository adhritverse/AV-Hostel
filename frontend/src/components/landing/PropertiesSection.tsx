'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { Card } from '../../design-system/Card';
import { Badge } from '../../design-system/Badge';
import { Button } from '../../design-system/Button';
import { marketplaceApi } from '../../lib/marketplace-api';
import { formatMinorUnitsToInr } from '../../lib/format';
import { MarketplacePropertyCard } from '../../types/marketplace';
import { getMediaUrl } from '../../lib/media';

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

function formatGenderCategory(gender?: string): string {
  switch (gender) {
    case 'boys':
      return 'Boys';
    case 'girls':
      return 'Girls';
    case 'coed':
      return 'Coed';
    default:
      return gender ? gender.charAt(0).toUpperCase() + gender.slice(1) : 'All';
  }
}

function formatRentDisplay(pricing?: { minRentAmountMinor?: number; maxRentAmountMinor?: number }): string {
  if (!pricing) return 'Contact for price';
  const min = pricing.minRentAmountMinor ?? 0;
  const max = pricing.maxRentAmountMinor ?? 0;
  if (min > 0 && max > 0 && min !== max) {
    return `${formatMinorUnitsToInr(min)} – ${formatMinorUnitsToInr(max)}/mo`;
  }
  if (min > 0) {
    return `${formatMinorUnitsToInr(min)}/mo`;
  }
  return 'Contact for price';
}

export const PropertiesSection: React.FC = () => {
  const [properties, setProperties] = useState<MarketplacePropertyCard[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let isMounted = true;
    async function loadProperties() {
      try {
        setIsLoading(true);
        const res = await marketplaceApi.searchProperties({
          limit: 6,
          sortBy: 'newest',
          sortOrder: 'desc',
        });
        if (isMounted) {
          setProperties(res?.properties || []);
        }
      } catch {
        if (isMounted) {
          setProperties([]);
        }
      } finally {
        if (isMounted) {
          setIsLoading(false);
        }
      }
    }

    void loadProperties();
    return () => {
      isMounted = false;
    };
  }, []);

  return (
    <section id="properties" className="bg-white py-14 sm:py-20 border-b border-slate-200/80">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        
        {/* Section Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-10 sm:mb-12">
          <div>
            <Badge variant="brand" dot>
              Curated Accommodations
            </Badge>
            <h2 className="font-heading mt-2 text-slate-900 tracking-tight">
              Featured Living Spaces
            </h2>
            <p className="font-description text-slate-600 mt-2 max-w-xl text-sm sm:text-base">
              Verified hostel residences and student apartments with verified bed-level availability and managed community amenities.
            </p>
          </div>
          <div className="shrink-0">
            <Button href="/marketplace" variant="secondary" size="md" arrowIcon>
              View All Hostels
            </Button>
          </div>
        </div>

        {/* Loading Skeletons */}
        {isLoading && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[1, 2, 3].map((n) => (
              <div
                key={n}
                className="rounded-2xl border border-slate-200/80 bg-white p-4 space-y-4 shadow-[0_8px_30px_rgb(0,0,0,0.04)] animate-pulse"
              >
                <div className="w-full aspect-[16/10] bg-slate-100 rounded-xl" />
                <div className="space-y-2">
                  <div className="h-4 bg-slate-100 rounded-md w-3/4" />
                  <div className="h-3 bg-slate-100 rounded-md w-1/2" />
                </div>
                <div className="pt-3 border-t border-slate-100 flex justify-between items-center">
                  <div className="h-4 bg-slate-100 rounded-md w-1/3" />
                  <div className="h-8 bg-slate-100 rounded-lg w-24" />
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Empty State */}
        {!isLoading && properties.length === 0 && (
          <div className="rounded-2xl border border-dashed border-slate-200 p-12 text-center bg-white shadow-[0_4px_20px_rgb(0,0,0,0.02)]">
            <div className="w-12 h-12 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-center mx-auto mb-3 text-slate-400">
              <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
              </svg>
            </div>
            <h3 className="text-sm font-semibold text-slate-900">No properties published yet</h3>
            <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
              Check back shortly or visit the marketplace to search across all listed accommodation zones.
            </p>
            <div className="mt-4">
              <Button href="/marketplace" variant="secondary" size="sm">
                Explore Marketplace
              </Button>
            </div>
          </div>
        )}

        {/* Property Grid - Dynamic column layout so 1 item looks natural */}
        {!isLoading && properties.length > 0 && (
          <div
            className={`grid gap-6 ${
              properties.length === 1
                ? 'grid-cols-1 max-w-md mx-auto'
                : properties.length === 2
                ? 'grid-cols-1 md:grid-cols-2 max-w-3xl mx-auto'
                : 'grid-cols-1 md:grid-cols-2 lg:grid-cols-3'
            }`}
          >
            {properties.map((property) => {
              const coverImg = property.images.find((img) => img.isCover) || property.images[0];
              const imageSrc = coverImg?.assetId
                ? getMediaUrl(coverImg.assetId)
                : '/images/hero-study-lounge.jpg';

              const availableBeds = property.availability?.availableBeds ?? 0;
              const hasAvailability = Boolean(property.availability?.hasAvailability || availableBeds > 0);

              return (
                <Card
                  key={property.id}
                  variant="base"
                  rounded="card"
                  padding="none"
                  className="overflow-hidden flex flex-col group hover:shadow-[0_12px_32px_rgb(0,0,0,0.08)] hover:border-slate-300 transition-all duration-200 border-slate-200/80 bg-white"
                >
                  {/* Property Image Container */}
                  <div className="relative w-full aspect-[16/10] bg-slate-100 overflow-hidden">
                    <Image
                      src={imageSrc}
                      alt={property.name}
                      fill
                      sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"
                      className="object-cover group-hover:scale-105 transition-transform duration-300"
                    />

                    {/* Top Status Badges */}
                    <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2 pointer-events-none">
                      <span className="px-2.5 py-1 rounded-md text-[11px] font-semibold bg-white/95 backdrop-blur-md text-slate-900 border border-slate-200/60 shadow-xs pointer-events-auto">
                        {formatPropertyType(property.propertyType)}
                      </span>
                      <span
                        className={`px-2.5 py-1 rounded-md text-[11px] font-semibold backdrop-blur-md border shadow-xs pointer-events-auto ${
                          hasAvailability
                            ? 'bg-emerald-500/90 text-white border-emerald-600'
                            : 'bg-slate-800/85 text-slate-100 border-slate-700'
                        }`}
                      >
                        {hasAvailability ? `${availableBeds} beds available` : 'Full / Waitlist'}
                      </span>
                    </div>

                    {/* Bottom Meta Overlay */}
                    <div className="absolute bottom-3 left-3 pointer-events-none">
                      <span className="px-2 py-0.5 rounded text-[10px] font-semibold uppercase tracking-wider bg-slate-900/80 text-white backdrop-blur-xs">
                        {formatGenderCategory(property.genderCategory)}
                      </span>
                    </div>
                  </div>

                  {/* Body Content */}
                  <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                    <div>
                      <div className="flex items-center gap-1.5 text-xs text-slate-500 font-medium">
                        <svg className="w-3.5 h-3.5 text-slate-400 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
                        </svg>
                        <span className="truncate">{property.city || 'Bangalore'}</span>
                      </div>

                      <h3 className="font-subheading text-base font-semibold text-slate-900 mt-1.5 line-clamp-1 group-hover:text-blue-600 transition-colors">
                        <Link href={`/marketplace/${property.slug || property.id}`}>
                          {property.name}
                        </Link>
                      </h3>

                      {property.description && (
                        <p className="text-xs text-slate-500 mt-1 line-clamp-2 leading-relaxed">
                          {property.description}
                        </p>
                      )}
                    </div>

                    {/* Bottom Rent & CTA */}
                    <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-3">
                      <div>
                        <span className="text-[10px] uppercase font-semibold text-slate-400 block tracking-wider">
                          Starting From
                        </span>
                        <span className="text-sm font-bold text-slate-900">
                          {formatRentDisplay(property.pricing)}
                        </span>
                      </div>

                      <Button
                        href={`/marketplace/${property.slug || property.id}`}
                        variant="primary"
                        size="sm"
                      >
                        Explore Space
                      </Button>
                    </div>
                  </div>
                </Card>
              );
            })}
          </div>
        )}

      </div>
    </section>
  );
};
