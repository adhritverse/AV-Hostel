'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { motion } from 'framer-motion';
import { MarketplacePropertyCard, PublicPropertyImage } from '../../types/marketplace';
import { formatMinorUnitsToInr } from '../../lib/format';
import { getMediaUrl } from '../../lib/media';
import { useHydratedReducedMotion } from '../../hooks/useHydratedReducedMotion';

export interface PropertyCardProps {
  property: MarketplacePropertyCard;
  priority?: boolean;
  className?: string;
  index?: number;
  isSaved?: boolean;
  isSaving?: boolean;
  onToggleBookmark?: (e: React.MouseEvent, propertyId: string) => void;
  viewMode?: 'grid' | 'list';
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
 * Amenity SVG icon helper matching reference: Wi-Fi, AC, Meals, Security, etc.
 */
function AmenityIcon({ name }: { name: string }) {
  const lower = name.toLowerCase();
  if (lower.includes('wifi') || lower.includes('wi-fi') || lower.includes('internet')) {
    return (
      <svg className="w-3.5 h-3.5 text-slate-500 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
        <path d="M12 20h.01" />
        <path d="M2 8.82a15 15 0 0 1 20 0" />
        <path d="M5 12.859a10 10 0 0 1 14 0" />
        <path d="M8.5 16.429a5 5 0 0 1 7 0" />
      </svg>
    );
  }
  if (lower.includes('ac') || lower.includes('air conditioning')) {
    return (
      <svg className="w-3.5 h-3.5 text-slate-500 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
        <rect width="20" height="12" x="2" y="6" rx="2" />
        <path d="M6 14h.01" />
        <path d="M10 14h.01" />
        <path d="M14 14h.01" />
        <path d="M18 14h.01" />
      </svg>
    );
  }
  if (lower.includes('meal') || lower.includes('food') || lower.includes('mess') || lower.includes('dining')) {
    return (
      <svg className="w-3.5 h-3.5 text-slate-500 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
        <path d="M18 2v6a3 3 0 0 1-3 3 3 3 0 0 1-3-3V2" />
        <path d="M15 2v19" />
        <path d="M5 2v19" />
        <path d="M8 2a3 3 0 0 1 3 3v2a3 3 0 0 1-3 3H5V2z" />
      </svg>
    );
  }
  if (lower.includes('security') || lower.includes('cctv') || lower.includes('guard')) {
    return (
      <svg className="w-3.5 h-3.5 text-slate-500 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
        <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10" />
      </svg>
    );
  }
  // Generic amenity star/sparkle icon
  return (
    <svg className="w-3.5 h-3.5 text-slate-500 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 2v20" />
      <path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" />
    </svg>
  );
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
  isSaved = false,
  isSaving = false,
  onToggleBookmark,
  viewMode = 'grid',
}) => {
  const shouldReduceMotion = useHydratedReducedMotion();

  // Find cover or fallback image
  const coverImg = property.images?.find((img: PublicPropertyImage) => img.isCover) || property.images?.[0];
  const initialImageSrc = coverImg?.assetId
    ? getMediaUrl(coverImg.assetId)
    : DEFAULT_FALLBACK_IMAGE;

  const [imgSrc, setImgSrc] = useState<string>(initialImageSrc);
  const [hasError, setHasError] = useState(false);

  // Sync state if property changes
  useEffect(() => {
    setImgSrc(initialImageSrc);
    setHasError(false);
  }, [initialImageSrc]);

  const availableBeds = property.availability?.availableBeds ?? 0;
  const propertyUrl = `/marketplace/${property.slug || property.id}`;

  const rentLabel = formatRentOverlay(property.pricing);
  const propertyTypeLabel = formatPropertyType(property.propertyType);

  // Format gender label
  const formatGender = (gender?: string) => {
    switch (gender?.toLowerCase()) {
      case 'boys':
        return 'Boys';
      case 'girls':
        return 'Girls';
      case 'coed':
      case 'co-ed':
        return 'Co-Ed';
      default:
        return gender ? gender.charAt(0).toUpperCase() + gender.slice(1) : 'Co-Ed';
    }
  };
  const genderLabel = formatGender(property.genderCategory);

  // Gender badge style according to visual reference
  const isGirls = genderLabel === 'Girls';
  const isBoys = genderLabel === 'Boys';

  // Build location text (City · Locality or Landmark)
  const locationText = property.city && property.locality
    ? `${property.city} · ${property.locality}`
    : property.city || property.locality || property.address || 'India';

  // Amenities for list view (up to 4 items)
  const amenitiesList = property.amenities && property.amenities.length > 0
    ? property.amenities.slice(0, 4)
    : ['Wi-Fi', 'AC', 'Meals', 'Security'];

  // ==========================================
  // 1. DEDICATED HORIZONTAL LIST VIEW LAYOUT
  // ==========================================
  if (viewMode === 'list') {
    return (
      <motion.div
        initial={shouldReduceMotion ? { opacity: 1, y: 0 } : { opacity: 0, y: 14 }}
        animate={shouldReduceMotion ? { opacity: 1, y: 0 } : undefined}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.15 }}
        transition={{
          duration: shouldReduceMotion ? 0 : 0.4,
          ease: 'easeOut',
          delay: shouldReduceMotion ? 0 : Math.min(index * 0.04, 0.2),
        }}
        className={`group relative block w-full rounded-2xl bg-white border border-slate-200/80 shadow-[0_4px_24px_rgb(0,0,0,0.03)] hover:shadow-[0_12px_36px_rgb(0,0,0,0.06)] hover:border-slate-300 transition-all duration-300 overflow-hidden ${className}`}
      >
        <div className="flex flex-col md:grid md:grid-cols-12 md:h-[200px] items-stretch p-3 sm:p-4 gap-4 md:gap-5">
          
          {/* Column 1: Image (Desktop ~27% / 3 cols of 12, fixed ~240x170px) */}
          <div className="relative w-full md:w-[240px] md:h-[168px] aspect-[4/3] md:aspect-auto shrink-0 rounded-xl overflow-hidden bg-slate-100 md:col-span-3 self-center">
            <Image
              src={hasError ? DEFAULT_FALLBACK_IMAGE : imgSrc}
              alt={`${property.name} - ${propertyTypeLabel} in ${locationText}`}
              fill
              sizes="(max-width: 768px) 100vw, 240px"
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
          </div>

          {/* Column 2: Property Information (Desktop ~48% / 6 cols of 12, vertically centered) */}
          <div className="flex flex-col justify-center flex-1 min-w-0 md:col-span-6 space-y-2.5">
            {/* Top row: Type & Gender Badges */}
            <div className="flex items-center gap-2">
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-slate-100/90 text-[#0A192F] text-xs font-semibold border border-slate-200/60 shadow-2xs">
                <PropertyTypeIcon type={property.propertyType} />
                <span>{propertyTypeLabel}</span>
              </div>
              <div
                className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border shadow-2xs ${
                  isGirls
                    ? 'bg-pink-100/90 text-pink-700 border-pink-200/70'
                    : isBoys
                    ? 'bg-blue-100/90 text-blue-700 border-blue-200/70'
                    : 'bg-sky-100/90 text-sky-700 border-sky-200/70'
                }`}
              >
                <span>{genderLabel}</span>
              </div>
            </div>

            {/* Property Name */}
            <h2 className="text-base sm:text-lg font-bold text-[#0A192F] tracking-tight group-hover:text-[#2563EB] transition-colors truncate">
              {property.name}
            </h2>

            {/* Location with Pin */}
            <div className="flex items-center gap-1.5 text-xs text-slate-500 truncate">
              <svg
                className="w-3.5 h-3.5 text-slate-400 shrink-0"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.75"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z" />
                <circle cx="12" cy="10" r="3" />
              </svg>
              <span className="truncate">{locationText}</span>
            </div>

            {/* Amenities Compact Row */}
            <div className="flex flex-wrap items-center gap-3 pt-1 text-xs text-slate-600 font-medium">
              {amenitiesList.map((amenity, i) => (
                <div key={i} className="inline-flex items-center gap-1">
                  <AmenityIcon name={amenity} />
                  <span>{amenity}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Subtle Vertical Divider on Desktop (Column boundary) */}
          {/* Column 3: Pricing & Actions (Desktop ~25% / 3 cols of 12) */}
          <div className="flex flex-col justify-between items-start md:items-end md:col-span-3 md:border-l md:border-slate-100 md:pl-5 pt-3 md:pt-0 border-t md:border-t-0 border-slate-100">
            {/* Top: Actual Available Beds Badge */}
            <div>
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-800 text-xs font-semibold border border-emerald-200/70 shadow-2xs">
                <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" aria-hidden="true" />
                <span>
                  {availableBeds} {availableBeds === 1 ? 'bed available' : 'beds available'}
                </span>
              </div>
            </div>

            {/* Middle: Monthly Rent */}
            <div className="my-1.5 md:my-0">
              <span className="text-base sm:text-lg font-extrabold text-[#0A192F] tracking-tight">
                {rentLabel}
              </span>
            </div>

            {/* Bottom: Favourite + View Details Button */}
            <div className="flex items-center gap-2.5 w-full md:w-auto justify-between md:justify-end z-20">
              {/* Favourite Heart Button */}
              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  if (onToggleBookmark) {
                    onToggleBookmark(e, property.id);
                  }
                }}
                disabled={isSaving}
                aria-label={isSaved ? 'Remove from saved favourites' : 'Save to favourites'}
                className="w-9 h-9 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 flex items-center justify-center transition-all duration-200 active:scale-95 focus:outline-hidden focus:ring-2 focus:ring-[#2563EB]"
              >
                <svg
                  className={`w-4 h-4 transition-colors ${
                    isSaved ? 'text-red-500 fill-current' : 'text-slate-600 hover:text-slate-900'
                  }`}
                  viewBox="0 0 24 24"
                  fill={isSaved ? 'currentColor' : 'none'}
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z" />
                </svg>
              </button>

              {/* View Details Button */}
              <Link
                href={propertyUrl}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[#0A192F] hover:bg-[#1E293B] text-white text-xs font-semibold shadow-xs transition-all duration-200 active:scale-95"
              >
                <span>View Details</span>
                <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M5 12h14" />
                  <path d="m12 5 7 7-7 7" />
                </svg>
              </Link>
            </div>

          </div>

        </div>

        {/* Accessible full-card link */}
        <Link
          href={propertyUrl}
          className="absolute inset-0 z-10 focus:outline-hidden focus:ring-2 focus:ring-[#2563EB] focus:ring-offset-2 rounded-2xl"
          aria-label={`View details for ${property.name}, ${propertyTypeLabel} with rent ${rentLabel}`}
        >
          <span className="sr-only">
            View {property.name} ({propertyTypeLabel}) - {rentLabel}
          </span>
        </Link>
      </motion.div>
    );
  }

  // ==========================================
  // 2. IMAGE-FIRST GRID VIEW LAYOUT (4:3 AR)
  // ==========================================
  return (
    <motion.div
      initial={shouldReduceMotion ? { opacity: 1, y: 0 } : { opacity: 0, y: 16 }}
      animate={shouldReduceMotion ? { opacity: 1, y: 0 } : undefined}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.15 }}
      transition={{
        duration: shouldReduceMotion ? 0 : 0.45,
        ease: 'easeOut',
        delay: shouldReduceMotion ? 0 : Math.min(index * 0.05, 0.25),
      }}
      className={`group relative block w-full rounded-2xl overflow-hidden bg-white border border-slate-200/80 shadow-[0_8px_30px_rgb(0,0,0,0.04)] hover:shadow-[0_16px_40px_rgb(0,0,0,0.08)] transition-all duration-300 ${className}`}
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
          Subtle gradient overlay at bottom for maximum readability of rent and bed count
          while preserving natural architecture photography
        */}
        <div
          className="absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-black/35 via-black/10 to-transparent pointer-events-none"
          aria-hidden="true"
        />

        {/* Top-Left: Property Type & Gender Badges */}
        <div className="absolute top-3 left-3 sm:top-3.5 sm:left-3.5 z-10 flex items-center gap-1.5 pointer-events-none">
          {/* Property Type Badge */}
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 sm:px-3 sm:py-1 rounded-full bg-white/95 backdrop-blur-md text-[#0A192F] shadow-xs border border-white/60">
            <PropertyTypeIcon type={property.propertyType} />
            <span className="text-[11px] sm:text-[12px] font-semibold tracking-tight">
              {propertyTypeLabel}
            </span>
          </div>

          {/* Gender Badge */}
          <div
            className={`inline-flex items-center px-2.5 py-1 rounded-full backdrop-blur-md text-[11px] sm:text-[12px] font-semibold tracking-tight shadow-xs border ${
              isGirls
                ? 'bg-pink-100/90 text-pink-700 border-pink-200/60'
                : isBoys
                ? 'bg-blue-100/90 text-blue-700 border-blue-200/60'
                : 'bg-sky-100/90 text-sky-700 border-sky-200/60'
            }`}
          >
            <span>{genderLabel}</span>
          </div>
        </div>

        {/* Top-Right: Favourite / Bookmark Button */}
        <div className="absolute top-3 right-3 sm:top-3.5 sm:right-3.5 z-30">
          <button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              if (onToggleBookmark) {
                onToggleBookmark(e, property.id);
              }
            }}
            disabled={isSaving}
            aria-label={isSaved ? 'Remove from saved favourites' : 'Save to favourites'}
            className="w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-white/95 hover:bg-white text-slate-700 hover:text-slate-900 border border-white/60 shadow-xs backdrop-blur-md flex items-center justify-center transition-all duration-200 active:scale-95 focus:outline-hidden focus:ring-2 focus:ring-[#2563EB]"
          >
            <svg
              className={`w-4 h-4 transition-colors ${
                isSaved ? 'text-red-500 fill-current' : 'text-slate-600 hover:text-slate-900'
              }`}
              viewBox="0 0 24 24"
              fill={isSaved ? 'currentColor' : 'none'}
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z" />
            </svg>
          </button>
        </div>

        {/* Bottom-Left: Monthly Rent */}
        <div className="absolute bottom-3 left-3 sm:bottom-3.5 sm:left-3.5 z-10 pointer-events-none">
          <div className="inline-flex items-center px-3 py-1.5 sm:px-3.5 sm:py-1.5 rounded-full bg-white/95 backdrop-blur-md text-[#0A192F] shadow-sm border border-white/60">
            <span className="text-[12px] sm:text-[13px] font-bold tracking-tight">
              {rentLabel}
            </span>
          </div>
        </div>

        {/* Bottom-Right: Actual Available-Bed Count Badge */}
        <div className="absolute bottom-3 right-3 sm:bottom-3.5 sm:right-3.5 z-10 pointer-events-none">
          <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-emerald-50/95 backdrop-blur-md text-emerald-800 border border-emerald-200/60 shadow-sm">
            <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" aria-hidden="true" />
            <span className="text-[11px] sm:text-[12px] font-semibold tracking-tight">
              {availableBeds} {availableBeds === 1 ? 'bed' : 'beds'}
            </span>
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
