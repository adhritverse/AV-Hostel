'use client';

import React from 'react';
import Image from 'next/image';
import { motion } from 'framer-motion';
import { APP_NAME } from '../../config/site';
import { useHydratedReducedMotion } from '../../hooks/useHydratedReducedMotion';

interface FeatureItem {
  readonly title: string;
  readonly description: string;
  readonly icon: React.ReactNode;
  readonly iconBg: string;
  readonly iconColor: string;
}

const FEATURES: readonly FeatureItem[] = [
  {
    title: 'Find the Right Stay',
    description: 'Hostels, PGs, and co-living spaces curated for students.',
    iconBg: 'bg-[#E0F2FE]',
    iconColor: 'text-[#0284C7]',
    icon: (
      /* BedDouble Icon */
      <svg
        className="w-5 h-5 stroke-[1.75]"
        fill="none"
        viewBox="0 0 24 24"
        stroke="currentColor"
        aria-hidden="true"
      >
        <path strokeLinecap="round" strokeLinejoin="round" d="M2 17v3M22 17v3M2 8v9h20V8M2 12h20M6 8a2 2 0 0 1 2-2h1a2 2 0 0 1 2 2v4H6V8zm7 0a2 2 0 0 1 2-2h1a2 2 0 0 1 2 2v4h-5V8z" />
      </svg>
    ),
  },
  {
    title: 'Stay with Confidence',
    description: 'Verified properties with secure and reliable access.',
    iconBg: 'bg-[#CCFBF1]',
    iconColor: 'text-[#0D9488]',
    icon: (
      /* ShieldCheck Icon */
      <svg
        className="w-5 h-5 stroke-[1.75]"
        fill="none"
        viewBox="0 0 24 24"
        stroke="currentColor"
        aria-hidden="true"
      >
        <path strokeLinecap="round" strokeLinejoin="round" d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
        <path strokeLinecap="round" strokeLinejoin="round" d="m9 12 2 2 4-4" />
      </svg>
    ),
  },
  {
    title: 'Simple & Transparent',
    description: 'Clear pricing, real availability, no hidden charges.',
    iconBg: 'bg-[#DBEAFE]',
    iconColor: 'text-[#2563EB]',
    icon: (
      /* Layers3 Icon */
      <svg
        className="w-5 h-5 stroke-[1.75]"
        fill="none"
        viewBox="0 0 24 24"
        stroke="currentColor"
        aria-hidden="true"
      >
        <path strokeLinecap="round" strokeLinejoin="round" d="m12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83Z" />
        <path strokeLinecap="round" strokeLinejoin="round" d="m22 12.5-8.58 3.91a2 2 0 0 1-1.66 0L2 12.5" />
        <path strokeLinecap="round" strokeLinejoin="round" d="m22 17.5-8.58 3.91a2 2 0 0 1-1.66 0L2 17.5" />
      </svg>
    ),
  },
];

export const HeroSection: React.FC = () => {
  const shouldReduceMotion = useHydratedReducedMotion();

  // Entrance variants respecting prefers-reduced-motion after hydration
  const leftContentVariants = {
    initial: shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: 24 },
    animate: { opacity: 1, y: 0 },
  };

  const illustrationVariants = {
    initial: shouldReduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.94, y: 20 },
    animate: { opacity: 1, scale: 1, y: 0 },
  };

  return (
    <section className="relative w-full overflow-hidden bg-[#F6FAFD]">
      {/* 1. Full Hero Background Image Asset */}
      <div className="absolute inset-0 z-0 pointer-events-none select-none">
        <Image
          src="/images/av-hostel-hero-background.avif"
          alt=""
          fill
          priority
          sizes="100vw"
          className="object-cover object-center opacity-90"
        />
      </div>

      {/* 2. Main Hero Container (Max 1440px) */}
      <div className="relative z-10 max-w-[1440px] mx-auto px-4 sm:px-6 md:px-8 lg:px-12 pt-8 sm:pt-12 lg:pt-16 pb-8 sm:pb-12 flex flex-col justify-between">
        
        {/* Two-Column Hero Row: Left ~43%, Right ~57% on desktop */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-8 items-center">
          
          {/* Left Column: Content (lg:col-span-5 -> ~42-43%) */}
          <motion.div
            initial={leftContentVariants.initial}
            animate={shouldReduceMotion ? leftContentVariants.animate : undefined}
            whileInView={leftContentVariants.animate}
            viewport={{ once: true, amount: 0.3 }}
            transition={{
              duration: shouldReduceMotion ? 0 : 0.7,
              ease: [0.16, 1, 0.3, 1],
            }}
            className="lg:col-span-5 flex flex-col items-start text-left z-10"
          >
            {/* A. Verified Student Accommodations Badge */}
            <motion.div
              initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: 8 }}
              animate={shouldReduceMotion ? { opacity: 1, y: 0 } : undefined}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: shouldReduceMotion ? 0 : 0.45, delay: shouldReduceMotion ? 0 : 0.05, ease: 'easeOut' }}
              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#E0F2FE]/90 border border-[#BAE6FD] text-[#0A192F] select-none shadow-[0_1px_2px_rgba(10,25,47,0.04)] backdrop-blur-xs whitespace-nowrap"
            >
              <span className="w-4 h-4 rounded-full bg-[#14B8A6] flex items-center justify-center text-white shrink-0">
                <svg className="w-2.5 h-2.5 stroke-[3]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                </svg>
              </span>
              <span className="text-xs sm:text-[13px] font-semibold tracking-tight text-[#0A192F]">
                Verified Student Accommodations
              </span>
            </motion.div>

            {/* B. Main Heading with Fluid Typography clamp */}
            <motion.h1
              initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: 14 }}
              animate={shouldReduceMotion ? { opacity: 1, y: 0 } : undefined}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: shouldReduceMotion ? 0 : 0.6, delay: shouldReduceMotion ? 0 : 0.1, ease: 'easeOut' }}
              className="mt-4 sm:mt-5 font-sans font-extrabold text-[#0A192F] tracking-[-0.04em] leading-[0.98] sm:leading-[1.02] lg:leading-[1.04]"
              style={{
                fontSize: 'clamp(2.35rem, 4.4vw + 0.5rem, 4.25rem)',
              }}
            >
              Student Living,
              <br />
              <span className="bg-gradient-to-r from-[#2563EB] via-[#0EA5E9] to-[#14B8A6] bg-clip-text text-transparent">
                Made Simple.
              </span>
            </motion.h1>

            {/* C. Supporting Description */}
            <motion.p
              initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: 12 }}
              animate={shouldReduceMotion ? { opacity: 1, y: 0 } : undefined}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: shouldReduceMotion ? 0 : 0.55, delay: shouldReduceMotion ? 0 : 0.25, ease: 'easeOut' }}
              className="mt-4 sm:mt-5 text-[15px] sm:text-[16px] lg:text-[17.5px] text-[#1E293B] max-w-[540px] leading-[1.65] font-normal"
            >
              Discover verified hostels, PGs, and co-living spaces with real-time availability, transparent pricing, and trusted warden oversight across prime educational hubs.
            </motion.p>

            {/* D. Small Horizontal Accent Bar: Width 120px, Height 4px */}
            <motion.div
              initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, scaleX: 0.8 }}
              animate={shouldReduceMotion ? { opacity: 1, scaleX: 1 } : undefined}
              whileInView={{ opacity: 1, scaleX: 1 }}
              viewport={{ once: true }}
              transition={{ duration: shouldReduceMotion ? 0 : 0.45, delay: shouldReduceMotion ? 0 : 0.35, ease: 'easeOut' }}
              className="mt-5 sm:mt-6 origin-left"
            >
              <div className="w-[120px] h-1 rounded-full bg-gradient-to-r from-[#2563EB] via-[#0EA5E9] to-[#14B8A6]" />
            </motion.div>
          </motion.div>

          {/* Right Column: 3D Architectural Scene (lg:col-span-7 -> ~57-58%) */}
          <motion.div
            initial={illustrationVariants.initial}
            animate={shouldReduceMotion ? illustrationVariants.animate : undefined}
            whileInView={illustrationVariants.animate}
            viewport={{ once: true }}
            transition={{
              duration: shouldReduceMotion ? 0 : 0.9,
              ease: [0.22, 1, 0.36, 1],
            }}
            className="lg:col-span-7 relative flex items-center justify-center lg:justify-end w-full"
          >
            {/* Subtle Circular Background Accent (Non-competing, low opacity) */}
            <div
              className="absolute w-[300px] h-[300px] sm:w-[440px] sm:h-[440px] lg:w-[540px] lg:h-[540px] rounded-full pointer-events-none select-none z-0"
              style={{
                top: '50%',
                left: '50%',
                transform: 'translate(-50%, -50%)',
              }}
              aria-hidden="true"
            >
              <div className="absolute inset-0 rounded-full border border-[#0EA5E9]/15 shadow-[0_0_24px_rgba(14,165,233,0.08)]" />
              <div className="absolute inset-10 sm:inset-14 rounded-full border border-[#38BDF8]/10" />
            </div>

            {/* 3D Illustration Container - Max 720px, Contain Aspect Ratio Preserving All 3 Buildings */}
            <div className="relative z-10 w-full max-w-[720px] aspect-[1672/941]">
              <Image
                src="/images/av-hostel-3d-models.avif"
                alt={`${APP_NAME} architectural 3D illustration of verified student hostels, PGs, and co-living residences`}
                fill
                priority
                sizes="(max-width: 640px) 100vw, (max-width: 1024px) 90vw, 720px"
                className="object-contain object-center drop-shadow-[0_16px_32px_rgba(14,165,233,0.06)]"
              />
            </div>
          </motion.div>

        </div>

        {/* 3. Three Feature Highlights Section */}
        <div className="mt-8 sm:mt-12 lg:mt-14 w-full">
          <div className="bg-white/95 backdrop-blur-md rounded-xl sm:rounded-2xl border border-[#E2E8F0]/90 shadow-[0_4px_20px_rgba(10,25,47,0.04)] px-5 py-5 sm:px-6 sm:py-6">
            <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-[#E2E8F0]/80">
              {FEATURES.map((feature, idx) => (
                <motion.div
                  key={feature.title}
                  initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: 16 }}
                  animate={shouldReduceMotion ? { opacity: 1, y: 0 } : undefined}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{
                    duration: shouldReduceMotion ? 0 : 0.5,
                    delay: shouldReduceMotion ? 0 : 0.1 * (idx + 1),
                    ease: [0.22, 1, 0.36, 1],
                  }}
                  whileHover={shouldReduceMotion ? undefined : { y: -2 }}
                  className={`flex items-center gap-3.5 transition-shadow duration-200 rounded-lg p-2.5 sm:p-3 hover:bg-slate-50/50 ${
                    idx === 0
                      ? 'pb-4 md:pb-2.5 md:pr-6'
                      : idx === 1
                      ? 'py-4 md:py-2.5 md:px-6'
                      : 'pt-4 md:pt-2.5 md:pl-6'
                  }`}
                >
                  <div
                    className={`w-11 h-11 sm:w-12 sm:h-12 rounded-xl ${feature.iconBg} ${feature.iconColor} flex items-center justify-center shrink-0 shadow-[0_1px_2px_rgba(0,0,0,0.03)]`}
                  >
                    {feature.icon}
                  </div>
                  <div className="space-y-0.5 min-w-0">
                    <h3 className="text-[14.5px] sm:text-[15px] font-bold text-[#0A192F] tracking-tight">
                      {feature.title}
                    </h3>
                    <p className="text-xs sm:text-[13px] text-[#1E293B]/75 leading-[1.55] font-normal">
                      {feature.description}
                    </p>
                  </div>
                </motion.div>
              ))}
            </div>
          </div>
        </div>

      </div>
    </section>
  );
};
