'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { motion, useReducedMotion } from 'framer-motion';
import { MarketplacePropertyCard, PublicPropertyImage } from '../../types/marketplace';
import { formatMinorUnitsToInr } from '../../lib/format';
import { getMediaUrl } from '../../lib/media';

export interface PropertyCardProps {
  property: MarketplacePropertyCard;
  priority?: boolean;
  className?: string;
  index?: number;
}

/**
 * Returns formatted property type label
 */
export function formatPropertyType(type?: string): string {
  switch (type) {
    case 'co_living':
      return 'Co-Living';
    case 'student_hostel':
    case 'hostel':
      return 'Hostel';
    case 'pg':
      return 'PG';
    case 'student_apartment':
    case 'apartment':
      return 'Student Apartment';
    default:
      return type ? type.charAt(0).toUpperCase() + type.slice(1).replace('_', '-') : 'Hostel';
  }
}

/**
 * Small SVG icon representing property accommodation type
 */
function PropertyTypeIcon({ type }: { type?: string }) {
  switch (type) {
    case 'co_living':
      // Layers / Stack icon
      return (
        <svg
          className="w-3.5 h-3.5 text-[#0A192F]"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.75"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="m12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83Z" />
          <path d="m22 12.5-9.42 4.29a2 2 0 0 1-1.66 0L2 12.5" />
          <path d="m22 17.5-9.42 4.29a2 2 0 0 1-1.66 0L2 17.5" />
        </svg>
      );
    case 'student_apartment':
    case 'apartment':
      // Building icon
      return (
        <svg
          className="w-3.5 h-3.5 text-[#0A192F]"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.75"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <rect width="16" height="20" x="4" y="2" rx="2" ry="2" />
          <path d="M9 22v-4h6v4" />
          <path d="M8 6h.01" />
          <path d="M16 6h.01" />
          <path d="M8 10h.01" />
          <path d="M16 10h.01" />
          <path d="M8 14h.01" />
          <path d="M16 14h.01" />
        </svg>
      );
    case 'hostel':
    case 'student_hostel':
    case 'pg':
    default:
      // Bed icon
      return (
        <svg
          className="w-3.5 h-3.5 text-[#0A192F]"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.75"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M2 4v16" />
          <path d="M2 8h18a2 2 0 0 1 2 2v10" />
          <path d="M2 17h20" />
          <path d="M6 8v9" />
        </svg>
      );
  }
}

/**
 * Format monthly rent for image overlay
 */
export function formatRentOverlay(pricing?: {
  minRentAmountMinor?: number;
  maxRentAmountMinor?: number;
}): string {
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

const DEFAULT_FALLBACK_IMAGE =
  'https://images.unsplash.com/photo-1555854877-bab0e564b8d5?auto=format&fit=crop&w=1200&q=80';

export const PropertyCard: React.FC<PropertyCardProps> = ({
  property,
  priority = false,
  className = '',
  index = 0,
}) => {
  const shouldReduceMotion = useReducedMotion();

  // Find cover or fallback image
  const coverImg = property.images?.find((img: PublicPropertyImage) => img.isCover) || property.images?.[0];
  const initialImageSrc = coverImg?.assetId
    ? getMediaUrl(coverImg.assetId)
    : DEFAULT_FALLBACK_IMAGE;

  const [imgSrc, setImgSrc] = useState<string>(initialImageSrc);
  const [hasError, setHasError] = useState(false);

  const availableBeds = property.availability?.availableBeds ?? 0;
  const hasAvailability = Boolean(property.availability?.hasAvailability && availableBeds > 0);
  const propertyUrl = `/marketplace/${property.slug || property.id}`;

  const rentLabel = formatRentOverlay(property.pricing);
  const propertyTypeLabel = formatPropertyType(property.propertyType);

  return (
    <motion.div
      initial={shouldReduceMotion ? { opacity: 1, y: 0 } : { opacity: 0, y: 16 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.15 }}
      transition={{
        duration: 0.5,
        ease: 'easeOut',
        delay: shouldReduceMotion ? 0 : Math.min(index * 0.08, 0.3),
      }}
      className={`group relative block w-full rounded-2xl overflow-hidden bg-slate-100 border border-slate-200/80 shadow-[0_8px_30px_rgb(0,0,0,0.04)] hover:shadow-[0_16px_40px_rgb(0,0,0,0.08)] transition-shadow duration-300 ${className}`}
    >
      {/* 
        Full Property Image Container (Aspect Ratio 4:3)
        96% visual photography composition
      */}
      <div className="relative w-full aspect-[4/3] overflow-hidden bg-slate-100">
        <Image
          src={hasError ? DEFAULT_FALLBACK_IMAGE : imgSrc}
          alt={`${property.name} - ${propertyTypeLabel} accommodation in ${property.city || property.locality || 'India'}`}
          fill
          sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
          priority={priority}
          loading={priority ? 'eager' : 'lazy'}
          onError={() => {
            if (!hasError) {
              setHasError(true);
              setImgSrc(DEFAULT_FALLBACK_IMAGE);
            }
          }}
          className={`object-cover ${
            shouldReduceMotion
              ? ''
              : 'transition-transform duration-500 ease-out group-hover:scale-[1.035]'
          }`}
        />

        {/* 
          Subtle gradient overlay at bottom for maximum readability of rent overlay 
          while preserving natural photography
        */}
        <div
          className="absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-black/25 via-black/10 to-transparent pointer-events-none"
          aria-hidden="true"
        />

        {/* Top-Left: Property Type Badge */}
        <div className="absolute top-3 left-3 sm:top-4 sm:left-4 z-10 pointer-events-none">
          <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/95 backdrop-blur-md text-[#0A192F] shadow-xs border border-white/40">
            <PropertyTypeIcon type={property.propertyType} />
            <span className="text-[12px] sm:text-[13px] font-semibold tracking-tight">
              {propertyTypeLabel}
            </span>
          </div>
        </div>

        {/* Top-Right: Availability Indicator */}
        <div className="absolute top-3 right-3 sm:top-4 sm:right-4 z-10 pointer-events-none">
          {hasAvailability ? (
            <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#ECFDF5]/95 backdrop-blur-md text-[#065F46] border border-[#A7F3D0]/60 shadow-xs">
              <span className="w-2 h-2 rounded-full bg-[#10B981] animate-pulse" aria-hidden="true" />
              <span className="text-[12px] sm:text-[13px] font-semibold tracking-tight">
                {availableBeds} {availableBeds === 1 ? 'bed' : 'beds'}
              </span>
            </div>
          ) : (
            <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900/80 backdrop-blur-md text-slate-100 border border-slate-700/60 shadow-xs">
              <span className="w-2 h-2 rounded-full bg-slate-400" aria-hidden="true" />
              <span className="text-[12px] sm:text-[13px] font-semibold tracking-tight">
                Fully Occupied
              </span>
            </div>
          )}
        </div>

        {/* Bottom-Left: Monthly Rent Overlay */}
        <div className="absolute bottom-3 left-3 sm:bottom-4 sm:left-4 z-10 pointer-events-none">
          <div className="inline-flex items-center px-3.5 py-1.5 sm:px-4 sm:py-2 rounded-xl bg-white/95 backdrop-blur-md text-[#0A192F] shadow-sm border border-white/50">
            <span className="text-[13px] sm:text-[15px] font-bold tracking-tight">
              {rentLabel}
            </span>
          </div>
        </div>

        {/* Bottom-Right: Explore Circular Arrow */}
        <div className="absolute bottom-3 right-3 sm:bottom-4 sm:right-4 z-10 pointer-events-none">
          <div
            className={`w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-white text-[#0A192F] shadow-sm flex items-center justify-center border border-white/60 transition-all duration-200 group-hover:bg-[#2563EB] group-hover:text-white group-hover:border-[#2563EB]`}
            aria-hidden="true"
          >
            <svg
              className={`w-4 h-4 sm:w-5 sm:h-5 ${
                shouldReduceMotion
                  ? ''
                  : 'transition-transform duration-200 group-hover:translate-x-0.5'
              }`}
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <line x1="5" y1="12" x2="19" y2="12" />
              <polyline points="12 5 19 12 12 19" />
            </svg>
          </div>
        </div>
      </div>

      {/* Accessible full-card link */}
      <Link
        href={propertyUrl}
        className="absolute inset-0 z-20 focus:outline-hidden focus:ring-2 focus:ring-[#2563EB] focus:ring-offset-2 rounded-2xl"
        aria-label={`View details for ${property.name}, ${propertyTypeLabel} with rent ${rentLabel}`}
      >
        <span className="sr-only">
          View {property.name} ({propertyTypeLabel}) - {rentLabel}
        </span>
      </Link>
    </motion.div>
  );
};
