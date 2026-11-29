'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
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
    <section id="properties" className="bg-[#F8FAFC] py-14 sm:py-20 border-b border-[#E2E8F0]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        
        {/* Section Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-10 sm:mb-12">
          <div>
            <Badge variant="brand" dot>
              Curated Accommodations
            </Badge>
            <h2 className="font-heading mt-2">
              Featured Living Spaces
            </h2>
            <p className="font-description text-[#172B4D] mt-2 max-w-xl">
              Inspect confirmed room layouts, bed availability, and authentic photos across leading student educational centers.
            </p>
          </div>

          <Button href="/marketplace" variant="outline" size="md" arrowIcon>
            View All Verified Spaces
          </Button>
        </div>

        {/* Dynamic Properties Grid */}
        {isLoading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 sm:gap-8">
            {[1, 2, 3].map((n) => (
              <div
                key={n}
                className="h-96 bg-[#F8FAFC] rounded-xl border border-[#E2E8F0] animate-pulse p-4 flex flex-col justify-between"
              >
                <div className="w-full aspect-[16/10] bg-[#EFF6FF] rounded-lg mb-4" />
                <div className="space-y-2 flex-1">
                  <div className="h-4 bg-[#EFF6FF] rounded w-1/3" />
                  <div className="h-5 bg-[#EFF6FF] rounded w-3/4" />
                  <div className="h-3 bg-[#EFF6FF] rounded w-1/2" />
                </div>
                <div className="h-10 bg-[#EFF6FF] rounded mt-4" />
              </div>
            ))}
          </div>
        ) : properties.length === 0 ? (
          <div className="text-center py-12 bg-white rounded-xl border border-[#E2E8F0] p-8 space-y-3">
            <span className="text-3xl block">🏢</span>
            <h3 className="font-subheading text-[#102A43]">No Verified Properties Available</h3>
            <p className="font-description text-sm text-[#64748B] max-w-sm mx-auto">
              Check back soon or browse the full marketplace for upcoming accommodations.
            </p>
            <div className="pt-2">
              <Button href="/marketplace" variant="primary" size="sm">
                Explore Marketplace
              </Button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 sm:gap-8">
            {properties.map((prop) => {
              const coverImg = prop.images?.find((img) => img.isCover) || prop.images?.[0];
              const locationText = prop.locality ? `${prop.locality}, ${prop.city}` : prop.city;
              const rentText = formatRentDisplay(prop.pricing);

              return (
                <Card
                  key={prop.id || prop.slug}
                  variant="base"
                  padding="none"
                  rounded="card"
                  className="overflow-hidden flex flex-col justify-between hover:border-[#2563EB]/40 transition-all duration-200 group"
                >
                  <div>
                    {/* Image Aspect Ratio Container */}
                    <div className="relative w-full aspect-[16/10] bg-[#EFF6FF] overflow-hidden border-b border-[#E2E8F0]">
                      {coverImg?.assetId ? (
                        /* eslint-disable-next-line @next/next/no-img-element */
                        <img
                          src={getMediaUrl(coverImg.assetId)}
                          alt={prop.name}
                          loading="lazy"
                          className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-103"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-4xl text-[#64748B]">
                          🏢
                        </div>
                      )}
                      <div className="absolute top-3 left-3 flex gap-2">
                        <span className="text-[11px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-md bg-[#102A43]/90 text-white backdrop-blur-xs">
                          {formatPropertyType(prop.propertyType)}
                        </span>
                        <span className="text-[11px] font-bold uppercase tracking-wider px-2 py-1 rounded-md bg-[#EFF6FF] text-[#2563EB] border border-[#E2E8F0]">
                          {formatGenderCategory(prop.genderCategory)}
                        </span>
                      </div>
                      <div className="absolute bottom-3 right-3">
                        <span className="text-xs font-semibold px-2.5 py-1 rounded-md bg-white/95 text-[#102A43] border border-[#E2E8F0] shadow-2xs">
                          {prop.availability?.availableBeds ?? 0}/{prop.availability?.totalBeds ?? 0} Beds Free
                        </span>
                      </div>
                    </div>

                    {/* Card Content */}
                    <div className="p-5 sm:p-6 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-[#2563EB] flex items-center gap-1 truncate">
                          <svg className="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
                          </svg>
                          <span className="truncate">{locationText}</span>
                        </span>
                        <span className="text-xs text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200 font-medium shrink-0">
                          Verified
                        </span>
                      </div>

                      <h3 className="font-subheading hover:text-[#2563EB] transition-colors line-clamp-1">
                        <Link href={`/marketplace/${prop.slug}`}>
                          {prop.name}
                        </Link>
                      </h3>

                      {/* Amenities Chips */}
                      {prop.amenities && prop.amenities.length > 0 && (
                        <div className="pt-1 flex flex-wrap gap-1.5">
                          {prop.amenities.slice(0, 3).map((amenity) => (
                            <span
                              key={amenity}
                              className="text-[11px] font-medium px-2 py-0.5 rounded bg-[#F8FAFC] text-[#172B4D] border border-[#E2E8F0]"
                            >
                              {amenity}
                            </span>
                          ))}
                          {prop.amenities.length > 3 && (
                            <span className="text-[11px] font-medium px-1.5 py-0.5 rounded bg-[#EFF6FF] text-[#2563EB]">
                              +{prop.amenities.length - 3}
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Card Footer with Price and Action */}
                  <div className="p-5 sm:p-6 pt-0 border-t border-[#E2E8F0] mt-2 flex items-center justify-between">
                    <div>
                      <span className="text-[11px] text-[#64748B] block font-medium">
                        Starting from
                      </span>
                      <span className="text-base font-bold text-[#2563EB]">
                        {rentText}
                      </span>
                    </div>

                    <Link
                      href={`/marketplace/${prop.slug}`}
                      className="inline-flex items-center justify-center text-xs font-semibold px-4 py-2 rounded-lg bg-[#EFF6FF] hover:bg-[#2563EB] text-[#2563EB] hover:text-white transition-colors duration-150 min-h-[44px]"
                    >
                      View Details →
                    </Link>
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
