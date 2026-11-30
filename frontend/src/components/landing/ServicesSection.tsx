'use client';

import React from 'react';
import { Card } from '../../design-system/Card';
import { Badge } from '../../design-system/Badge';

export const ServicesSection: React.FC = () => {
  const services = [
    {
      title: 'Bed-Level Reservation',
      desc: 'Inspect architectural room plans, pick your confirmed bed code, and book with transparent deposit and monthly rent terms.',
      icon: (
        <svg className="w-5 h-5 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.75" d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" />
        </svg>
      ),
    },
    {
      title: 'Digital Agreement & KYC',
      desc: 'Review digital rental contracts, sign legal covenants online, and upload KYC verification records to secure storage.',
      icon: (
        <svg className="w-5 h-5 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.75" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
        </svg>
      ),
    },
    {
      title: 'Payment Transparency',
      desc: 'Upload UPI receipts or bank vouchers directly to the owner ledger with automated verification and zero gateway deductions.',
      icon: (
        <svg className="w-5 h-5 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.75" d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
        </svg>
      ),
    },
    {
      title: 'Operations & Safety',
      desc: 'Recorded night roll calls, digital visitor gate-passes, and rapid maintenance ticket escalation with warden tracking.',
      icon: (
        <svg className="w-5 h-5 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.75" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
        </svg>
      ),
    },
  ];

  return (
    <section id="services" className="bg-white py-14 sm:py-20">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="max-w-2xl mx-auto text-center mb-12 sm:mb-16">
          <Badge variant="brand" dot>
            System Capabilities
          </Badge>
          <h2 className="font-heading mt-2 text-slate-900 tracking-tight">
            Hostel Operations, Fully Structured.
          </h2>
          <p className="font-description text-slate-600 mt-2 text-sm sm:text-base">
            Every operational step from reservation to checkout is transparent, audited, and strictly scoped.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {services.map((item) => (
            <Card
              key={item.title}
              variant="base"
              padding="lg"
              rounded="card"
              className="hover:border-blue-600/40 hover:shadow-[0_8px_30px_rgb(0,0,0,0.06)] transition-all duration-200 border-slate-200/80 bg-white"
            >
              <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-100/80 flex items-center justify-center mb-4">
                {item.icon}
              </div>
              <h3 className="font-subheading text-base font-semibold text-slate-900">
                {item.title}
              </h3>
              <p className="font-description text-xs sm:text-sm text-slate-600 mt-2 leading-relaxed">
                {item.desc}
              </p>
            </Card>
          ))}
        </div>
      </div>
    </section>
  );
};
