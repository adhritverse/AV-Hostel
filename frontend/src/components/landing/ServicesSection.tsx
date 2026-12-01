'use client';

import React from 'react';
import { motion, type Variants } from 'framer-motion';
import { Badge } from '../../design-system/Badge';
import { useHydratedReducedMotion } from '../../hooks/useHydratedReducedMotion';

interface ServiceItem {
  number: string;
  title: string;
  desc: string;
  category: string;
  icon: React.ReactNode;
}

export const ServicesSection: React.FC = () => {
  const shouldReduceMotion = useHydratedReducedMotion();

  const services: ServiceItem[] = [
    {
      number: '01',
      title: 'Bed-level reservation',
      desc: 'Inspect architectural room plans, pick your confirmed bed code, and book with transparent deposit and monthly rent terms.',
      category: 'BOOKING',
      icon: (
        // Clean home / bed roof outline icon
        <svg
          className="w-5 h-5 text-[#2563EB] transition-colors duration-200 group-hover:text-[#0EA5E9]"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.75"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M3 10.5 12 3l9 7.5" />
          <path d="M5 9v11a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V9" />
          <path d="M9 21v-6a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v6" />
        </svg>
      ),
    },
    {
      number: '02',
      title: 'Digital agreement & KYC',
      desc: 'Review digital rental contracts, sign legal covenants online, and upload KYC verification records to secure storage.',
      category: 'DOCUMENTS',
      icon: (
        // Clean file / agreement document outline icon
        <svg
          className="w-5 h-5 text-[#2563EB] transition-colors duration-200 group-hover:text-[#0EA5E9]"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.75"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <rect width="16" height="20" x="4" y="2" rx="2" />
          <line x1="8" x2="16" y1="7" y2="7" />
          <line x1="8" x2="16" y1="11" y2="11" />
          <line x1="8" x2="16" y1="15" y2="15" />
        </svg>
      ),
    },
    {
      number: '03',
      title: 'Payment transparency',
      desc: 'Upload UPI receipts or bank vouchers directly to the owner ledger with automated verification and zero gateway deductions.',
      category: 'FINANCE',
      icon: (
        // Clean Indian Rupee symbol / currency icon
        <svg
          className="w-5 h-5 text-[#2563EB] transition-colors duration-200 group-hover:text-[#0EA5E9]"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.75"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M6 3h12" />
          <path d="M6 8h12" />
          <path d="m6 13 8.5 8" />
          <path d="M6 13h3c3.5 0 6-2 6-5s-2.5-5-6-5" />
        </svg>
      ),
    },
    {
      number: '04',
      title: 'Operations & safety',
      desc: 'Recorded night roll calls, digital visitor gate-passes, and rapid maintenance ticket escalation with warden tracking.',
      category: 'RESIDENCE',
      icon: (
        // Clean checkmark / shield-check outline icon
        <svg
          className="w-5 h-5 text-[#2563EB] transition-colors duration-200 group-hover:text-[#0EA5E9]"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <polyline points="20 6 9 17 4 12" />
        </svg>
      ),
    },
  ];

  const headerVariants: Variants = {
    hidden: { opacity: 0, y: 16 },
    visible: {
      opacity: 1,
      y: 0,
      transition: {
        duration: shouldReduceMotion ? 0 : 0.6,
        ease: 'easeOut',
      },
    },
  };

  const containerVariants: Variants = {
    hidden: { opacity: 0 },
    visible: {
      opacity: 1,
      transition: {
        staggerChildren: shouldReduceMotion ? 0 : 0.12,
      },
    },
  };

  const rowVariants: Variants = {
    hidden: {
      opacity: 0,
      y: 16,
    },
    visible: {
      opacity: 1,
      y: 0,
      transition: {
        duration: shouldReduceMotion ? 0 : 0.5,
        ease: 'easeOut',
      },
    },
  };

  return (
    <section id="services" className="bg-[#FFFFFF] py-16 sm:py-24 border-b border-[#E2E8F0]">
      <div className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8">
        {/* Centered Section Header */}
        <motion.div
          initial={shouldReduceMotion ? { opacity: 1, y: 0 } : 'hidden'}
          animate={shouldReduceMotion ? 'visible' : undefined}
          whileInView="visible"
          viewport={{ once: true, amount: 0.2 }}
          variants={headerVariants}
          className="max-w-2xl mx-auto text-center mb-12 sm:mb-16"
        >
          <div className="inline-flex items-center justify-center">
            <Badge variant="brand" dot>
              SYSTEM CAPABILITIES
            </Badge>
          </div>

          <h2 className="mt-4 text-3xl sm:text-[38px] lg:text-[40px] font-extrabold text-[#0A192F] tracking-tight leading-[1.2]">
            Everything you need for{' '}
            <span className="text-[#2563EB] block sm:inline">a well-managed stay.</span>
          </h2>

          <p className="mt-3.5 text-slate-600 text-sm sm:text-base leading-relaxed max-w-[720px] mx-auto">
            From choosing a bed to daily residence operations, the essential processes stay clear and connected.
          </p>
        </motion.div>

        {/* Unified Service Panel */}
        <motion.div
          initial={shouldReduceMotion ? { opacity: 1 } : 'hidden'}
          animate={shouldReduceMotion ? 'visible' : undefined}
          whileInView="visible"
          viewport={{ once: true, amount: 0.1 }}
          variants={containerVariants}
          className="w-full bg-white rounded-2xl sm:rounded-3xl border border-[#E2E8F0] shadow-[0_8px_30px_rgb(0,0,0,0.03)] overflow-hidden"
        >
          {services.map((service, index) => {
            const isLast = index === services.length - 1;

            return (
              <motion.div
                key={service.number}
                variants={rowVariants}
                className={`group relative flex flex-col md:flex-row md:items-center justify-between gap-4 sm:gap-6 px-6 sm:px-10 py-6 sm:py-8 transition-colors duration-200 hover:bg-[#F6FAFD] ${
                  !isLast ? 'border-b border-[#E2E8F0]' : ''
                }`}
              >
                {/* Left Section: Number + Icon + Title/Description */}
                <div className="flex items-start gap-4 sm:gap-6 flex-1 min-w-0">
                  {/* Number column */}
                  <span className="w-8 shrink-0 text-xs sm:text-sm font-semibold tracking-wider text-slate-400 group-hover:text-[#2563EB] transition-colors pt-2.5">
                    {service.number}
                  </span>

                  {/* Icon container */}
                  <div className="w-11 h-11 shrink-0 rounded-xl bg-[#EFF6FF] border border-[#DBEAFE] flex items-center justify-center transition-all duration-200 group-hover:bg-white group-hover:border-[#93C5FD] group-hover:shadow-xs">
                    {service.icon}
                  </div>

                  {/* Title and Description */}
                  <div className="flex-1 min-w-0">
                    <h3 className="text-base sm:text-lg font-semibold text-[#0A192F] tracking-tight group-hover:text-[#2563EB] transition-colors duration-200">
                      {service.title}
                    </h3>
                    <p className="mt-1 text-xs sm:text-sm text-[#1E293B]/75 leading-relaxed max-w-[680px]">
                      {service.desc}
                    </p>
                  </div>
                </div>

                {/* Right Section: Category Badge + Subtle Indicator */}
                <div className="flex items-center justify-between md:justify-end gap-4 shrink-0 pl-12 md:pl-0">
                  <span className="text-[11px] font-bold tracking-widest uppercase text-slate-400 group-hover:text-[#2563EB] transition-colors">
                    {service.category}
                  </span>

                  <div className="w-8 h-8 rounded-full flex items-center justify-center text-slate-400 group-hover:text-[#2563EB] transition-all duration-200">
                    <svg
                      className={`w-4 h-4 ${
                        shouldReduceMotion
                          ? ''
                          : 'transition-transform duration-200 group-hover:translate-x-1'
                      }`}
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <polyline points="9 18 15 12 9 6" />
                    </svg>
                  </div>
                </div>
              </motion.div>
            );
          })}
        </motion.div>
      </div>
    </section>
  );
};
