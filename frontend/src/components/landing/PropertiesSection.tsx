'use client';

import React, { useState, useEffect } from 'react';
import { Badge } from '../../design-system/Badge';
import { Button } from '../../design-system/Button';
import { PropertyCard } from '../property/PropertyCard';
import { marketplaceApi } from '../../lib/marketplace-api';
import { MarketplacePropertyCard } from '../../types/marketplace';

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
    <section id="properties" className="bg-[#F6FAFD] py-14 sm:py-20 border-b border-slate-200/80">
      <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8">
        
        {/* Section Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-10 sm:mb-12">
          <div>
            <Badge variant="brand" dot>
              Curated Accommodations
            </Badge>
            <h2 className="text-3xl sm:text-4xl font-extrabold text-[#0A192F] tracking-tight mt-2.5">
              Featured <span className="text-[#2563EB]">Living Spaces</span>
            </h2>
            <p className="text-slate-600 mt-2 max-w-xl text-sm sm:text-base leading-relaxed">
              Verified hostel residences and student apartments with managed amenities.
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
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 sm:gap-6">
            {[1, 2, 3].map((n) => (
              <div
                key={n}
                className="w-full aspect-[4/3] rounded-2xl border border-slate-200/80 bg-white/70 shadow-[0_8px_30px_rgb(0,0,0,0.04)] animate-pulse relative p-4 flex flex-col justify-between"
              >
                <div className="flex justify-between items-center">
                  <div className="h-7 w-24 bg-slate-200/70 rounded-xl" />
                  <div className="h-7 w-20 bg-slate-200/70 rounded-xl" />
                </div>
                <div className="flex justify-between items-end">
                  <div className="h-8 w-36 bg-slate-200/70 rounded-xl" />
                  <div className="w-11 h-11 bg-slate-200/70 rounded-full" />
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
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={1.5}
                  d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4"
                />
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

        {/* Property Grid: 1 col on mobile, 2 cols on tablet, 3 cols on desktop (max width ~1400px) */}
        {!isLoading && properties.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 sm:gap-6">
            {properties.map((property, idx) => (
              <PropertyCard
                key={property.id}
                property={property}
                index={idx}
                priority={idx < 3}
              />
            ))}
          </div>
        )}

      </div>
    </section>
  );
};
