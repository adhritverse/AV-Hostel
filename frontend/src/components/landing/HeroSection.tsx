'use client';

import React from 'react';
import Image from 'next/image';
import { APP_NAME } from '../../config/site';

export const HeroSection: React.FC = () => {
  return (
    <section className="bg-[#F6FAFD] pt-8 sm:pt-12 lg:pt-14 pb-12 sm:pb-16 border-b border-[#E2E8F0] overflow-hidden">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8">
        
        {/* Main 2-Column Hero: Left Content & Right Diagonal/Curved Frame */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
          
          {/* Left Content (approx 45% -> 5 cols on lg) */}
          <div className="lg:col-span-5 space-y-6 lg:space-y-7 text-left z-10">
            
            {/* A. Verification Badge */}
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#0EA5E9]/10 border border-[#0EA5E9]/20 text-[#0A192F] select-none shadow-2xs">
              <span className="w-4 h-4 rounded-full bg-[#14B8A6] flex items-center justify-center text-white shrink-0">
                <svg className="w-2.5 h-2.5 stroke-[2.5]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                </svg>
              </span>
              <span className="text-xs font-semibold tracking-wide text-[#0A192F]">
                Verified Student Accommodations
              </span>
            </div>

            {/* B. Main Heading */}
            <h1 className="font-sans font-extrabold text-[#0A192F] tracking-tight leading-[1.08] text-[38px] sm:text-[48px] lg:text-[60px] xl:text-[64px]">
              Student Living,<br />
              <span className="text-[#2563EB]">Made Simple.</span>
            </h1>

            {/* C. Supporting Description */}
            <p className="text-sm sm:text-base text-[#1E293B] max-w-[540px] leading-[1.65] font-normal">
              Discover verified hostels, PGs, and co-living spaces with real-time availability, transparent pricing, and trusted warden oversight across prime educational hubs.
            </p>

            {/* D. Small Horizontal Accent Bar: Subtle blue to teal */}
            <div className="pt-1">
              <div className="w-24 h-1 rounded-full bg-gradient-to-r from-[#2563EB] via-[#0EA5E9] to-[#14B8A6]" />
            </div>

          </div>

          {/* Right Image Container (approx 55% -> 7 cols on lg) */}
          <div className="lg:col-span-7 relative flex justify-center lg:justify-end">
            {/* Inline SVG Definition for clipPath to ensure crisp resolution-independent curved boundary */}
            <svg className="absolute w-0 h-0" aria-hidden="true" focusable="false">
              <defs>
                <clipPath id="hero-curved-frame" clipPathUnits="objectBoundingBox">
                  {/*
                    Smooth wave path matching the design reference:
                    Top-left curve begins at ~ (0.24, 0).
                    Curves down towards (0, 0.70).
                    Rounds cleanly into the bottom corner (0.12, 1.0).
                    Extends across bottom to (1.0, 1.0) and up to (1.0, 0).
                  */}
                  <path d="M 0.24,0 C 0.20,0 0.16,0.06 0.14,0.14 L 0.03,0.65 C 0.005,0.73 0,0.80 0,0.86 C 0,0.94 0.04,1 0.12,1 L 1,1 L 1,0 Z" />
                </clipPath>
              </defs>
            </svg>

            {/* Container for the curved frame on desktop, rounded on mobile */}
            <div className="relative w-full max-w-[780px] aspect-[4/3] sm:aspect-[16/11] lg:aspect-[16/10] drop-shadow-[0_20px_40px_rgba(10,25,47,0.08)]">
              
              {/* Cyan decorative wave stroke on the upper-left curve */}
              <svg 
                className="absolute inset-0 w-full h-full pointer-events-none z-20 hidden lg:block overflow-visible"
                viewBox="0 0 100 100" 
                preserveAspectRatio="none"
              >
                {/* Outer soft cyan glow */}
                <path
                  d="M 24,0 C 20,0 16,6 14,14 L 3,65 C 0.5,73 0,80 0,86 C 0,94 4,100 12,100"
                  fill="none"
                  stroke="#0EA5E9"
                  strokeWidth="2.5"
                  strokeOpacity="0.4"
                  strokeLinecap="round"
                  className="filter blur-[2px]"
                />
                {/* Crisp primary cyan stroke matching reference */}
                <path
                  d="M 24,0 C 20,0 16,6 14,14 L 3,65 C 0.5,73 0,80 0,86 C 0,94 4,100 12,100"
                  fill="none"
                  stroke="url(#cyan-stroke-gradient)"
                  strokeWidth="1.75"
                  strokeLinecap="round"
                />
                <defs>
                  <linearGradient id="cyan-stroke-gradient" x1="24%" y1="0%" x2="0%" y2="86%">
                    <stop offset="0%" stopColor="#0EA5E9" />
                    <stop offset="60%" stopColor="#0284C7" />
                    <stop offset="100%" stopColor="#14B8A6" />
                  </linearGradient>
                </defs>
              </svg>

              {/* Clipped image wrapper */}
              <div 
                className="relative w-full h-full overflow-hidden rounded-[24px] lg:rounded-none bg-white"
                style={{
                  clipPath: 'var(--hero-clip, none)',
                }}
              >
                {/* Inject CSS variable for lg breakpoint so mobile remains clean rounded-2xl */}
                <style jsx>{`
                  @media (min-width: 1024px) {
                    div {
                      --hero-clip: url(#hero-curved-frame);
                    }
                  }
                `}</style>

                <Image
                  src="/image.png"
                  alt={`${APP_NAME} modern student accommodation hostel exterior building`}
                  fill
                  priority
                  sizes="(max-width: 768px) 100vw, (max-width: 1280px) 58vw, 820px"
                  className="object-cover object-center scale-[1.02] hover:scale-[1.04] transition-transform duration-700 ease-out"
                />
              </div>
            </div>
          </div>

        </div>

        {/* Feature Highlights Below Hero */}
        <div className="mt-12 sm:mt-16 pt-8 border-t border-[#E2E8F0]/80">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5 lg:gap-6">
            
            {/* Feature 1: Find the Right Stay */}
            <div className="bg-white rounded-2xl border border-[#E2E8F0] p-5 shadow-[0_2px_12px_rgb(0,0,0,0.02)] flex items-start gap-4 hover:border-[#0EA5E9]/40 transition-colors">
              <div className="w-12 h-12 rounded-xl bg-[#0EA5E9]/10 text-[#0EA5E9] flex items-center justify-center shrink-0">
                <svg className="w-6 h-6 stroke-[1.75]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" />
                </svg>
              </div>
              <div className="space-y-1">
                <h3 className="text-sm font-bold text-[#0A192F] tracking-tight">
                  Find the Right Stay
                </h3>
                <p className="text-xs text-[#1E293B]/80 leading-relaxed font-normal">
                  Hostels, PGs, and co-living spaces curated for students.
                </p>
              </div>
            </div>

            {/* Feature 2: Stay with Confidence */}
            <div className="bg-white rounded-2xl border border-[#E2E8F0] p-5 shadow-[0_2px_12px_rgb(0,0,0,0.02)] flex items-start gap-4 hover:border-[#14B8A6]/40 transition-colors">
              <div className="w-12 h-12 rounded-xl bg-[#14B8A6]/10 text-[#14B8A6] flex items-center justify-center shrink-0">
                <svg className="w-6 h-6 stroke-[1.75]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
                </svg>
              </div>
              <div className="space-y-1">
                <h3 className="text-sm font-bold text-[#0A192F] tracking-tight">
                  Stay with Confidence
                </h3>
                <p className="text-xs text-[#1E293B]/80 leading-relaxed font-normal">
                  Verified properties with secure and reliable access.
                </p>
              </div>
            </div>

            {/* Feature 3: Simple & Transparent */}
            <div className="bg-white rounded-2xl border border-[#E2E8F0] p-5 shadow-[0_2px_12px_rgb(0,0,0,0.02)] flex items-start gap-4 hover:border-[#2563EB]/40 transition-colors">
              <div className="w-12 h-12 rounded-xl bg-[#2563EB]/10 text-[#2563EB] flex items-center justify-center shrink-0">
                <svg className="w-6 h-6 stroke-[1.75]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" />
                </svg>
              </div>
              <div className="space-y-1">
                <h3 className="text-sm font-bold text-[#0A192F] tracking-tight">
                  Simple & Transparent
                </h3>
                <p className="text-xs text-[#1E293B]/80 leading-relaxed font-normal">
                  Clear pricing, real availability, no hidden charges.
                </p>
              </div>
            </div>

          </div>
        </div>

      </div>
    </section>
  );
};
