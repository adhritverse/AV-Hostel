'use client';

import React from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { Navbar } from '../../components/navigation/Navbar';
import { Footer } from '../../components/landing/Footer';
import { Badge } from '../../design-system/Badge';
import { Card } from '../../design-system/Card';
import { Button } from '../../design-system/Button';
import { APP_NAME } from '../../config/site';

export default function AboutPage() {
  const stats = [
    { label: 'Verified Properties', value: '50+' },
    { label: 'Beds Managed', value: '1,200+' },
    { label: 'Student Satisfaction', value: '98%' },
    { label: 'Cities Covered', value: '10+' },
  ];

  const coreValues = [
    {
      title: 'Bed-Level Transparency',
      desc: 'No vague room descriptions or bait-and-switch listings. View architectural layouts, verified bed codes, dimensions, and upfront rent pricing before reserving.',
      icon: (
        <svg className="w-5 h-5 text-[#2563EB]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" />
        </svg>
      ),
    },
    {
      title: 'Verified Safety & Oversight',
      desc: 'On-site wardens, biometric or structured night roll calls, digital visitor gate passes, and emergency dispatch workflows keep student residents protected around the clock.',
      icon: (
        <svg className="w-5 h-5 text-[#2563EB]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
        </svg>
      ),
    },
    {
      title: 'Zero Gateway Deductions',
      desc: 'Direct UPI and bank transfer logs recorded straight into audited property ledgers, eliminating exploitative gateway fees and ensuring instant settlement records.',
      icon: (
        <svg className="w-5 h-5 text-[#2563EB]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
        </svg>
      ),
    },
    {
      title: 'Legal Clarity & KYC',
      desc: 'Digital rental agreements signed prior to move-in, verified government KYC uploads, and digital security deposit return tracking ensure legal peace of mind.',
      icon: (
        <svg className="w-5 h-5 text-[#2563EB]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
        </svg>
      ),
    },
  ];

  const operationalTiers = [
    {
      role: 'Students & Residents',
      benefit: 'Browse verified spaces, reserve exact bed slots, log gate passes, report room maintenance, and manage receipts without landlord friction.',
    },
    {
      role: 'Wardens & Property Managers',
      benefit: 'Conduct nightly attendance check-ins, approve visitor entries, monitor occupied vs vacant beds, and track facility tickets in real time.',
    },
    {
      role: 'Hostel Owners & Operators',
      benefit: 'Unified financial ledgers, rent reconciliation, tenant lifecycle tracking, and regulatory occupancy reporting across multiple properties.',
    },
  ];

  return (
    <div className="min-h-screen bg-white text-[#172B4D] flex flex-col">
      <Navbar />

      <main className="flex-1">
        {/* Hero Section */}
        <section className="bg-white pt-12 sm:pt-16 pb-14 sm:pb-20 border-b border-[#E2E8F0]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="max-w-3xl space-y-5">
              <Badge variant="brand" dot>
                About {APP_NAME}
              </Badge>
              <h1 className="font-heading leading-[1.12]">
                Transforming Student Accommodations into Verified, Structured Living.
              </h1>
              <p className="font-description text-[#172B4D] text-base sm:text-lg leading-relaxed">
                {APP_NAME} is built to solve the real problems students and parents face when finding reliable housing: unverified listings, hidden utility deductions, unmonitored premises, and fragmented communication. We bridge modern digital property management with verified on-ground student safety.
              </p>
            </div>

            {/* Quick Metrics Bar */}
            <div className="mt-12 grid grid-cols-2 md:grid-cols-4 gap-4 sm:gap-6 pt-8 border-t border-[#E2E8F0]">
              {stats.map((s) => (
                <div key={s.label} className="p-4 sm:p-5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
                  <div className="text-2xl sm:text-3xl font-extrabold text-[#102A43] tracking-tight">
                    {s.value}
                  </div>
                  <div className="text-xs sm:text-sm font-medium text-[#64748B] mt-1">
                    {s.label}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Mission & Purpose */}
        <section className="py-16 sm:py-20 bg-white">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
              <div className="lg:col-span-6 space-y-6">
                <Badge variant="brand">Our Core Mission</Badge>
                <h2 className="font-heading text-2xl sm:text-3xl text-[#102A43]">
                  Accountability, Safety, and Dignity in Student Housing.
                </h2>
                <div className="space-y-4 text-sm sm:text-base text-[#172B4D] leading-relaxed">
                  <p>
                    Every year, hundreds of thousands of students move across cities to pursue their educational dreams. Traditional hostel hunting involves unregulated brokers, false promises about amenities, and zero recourse when issues arise.
                  </p>
                  <p>
                    At {APP_NAME}, we enforce verified property profiles where every bed is inventoried, amenities are physically audited, and agreements are digitally executed with transparent rent schedules.
                  </p>
                  <p>
                    From warden-led night safety roll calls to real-time maintenance escalation, we provide an operational ecosystem where students feel secure and parents have absolute peace of mind.
                  </p>
                </div>
                <div className="pt-2">
                  <Button href="/marketplace" variant="primary" size="lg" arrowIcon>
                    Explore Verified Hostels
                  </Button>
                </div>
              </div>

              <div className="lg:col-span-6">
                <div className="relative rounded-2xl overflow-hidden border border-[#E2E8F0] shadow-md bg-[#F8FAFC]">
                  <div className="aspect-[4/3] relative">
                    <Image
                      src="https://images.unsplash.com/photo-1555854877-bab0e564b8d5?auto=format&fit=crop&w=1200&q=80"
                      alt="Student community living and study lounge"
                      fill
                      className="object-cover"
                      sizes="(max-width: 1024px) 100vw, 50vw"
                      priority
                    />
                  </div>
                  <div className="p-5 bg-white border-t border-[#E2E8F0]">
                    <div className="text-sm font-bold text-[#102A43]">
                      Managed Communities Designed for Academic Focus
                    </div>
                    <div className="text-xs text-[#64748B] mt-1">
                      High-speed internet, quiet study zones, hygienic dining, and round-the-clock security.
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Pillars / Values Section */}
        <section className="py-16 sm:py-20 bg-[#F8FAFC] border-y border-[#E2E8F0]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl mx-auto text-center mb-12 sm:mb-16">
              <Badge variant="brand" dot>
                What Sets Us Apart
              </Badge>
              <h2 className="font-heading mt-2">
                Built Around Student Needs & Trust.
              </h2>
              <p className="font-description text-[#172B4D] mt-2">
                We replace informal handshakes with transparent software, verified inspections, and institutional-grade management.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {coreValues.map((v) => (
                <Card
                  key={v.title}
                  variant="tint"
                  padding="lg"
                  rounded="card"
                  className="bg-white border-[#E2E8F0] hover:border-[#2563EB]/40 transition-colors"
                >
                  <div className="flex items-start gap-4">
                    <div className="w-10 h-10 rounded-lg bg-[#EFF6FF] border border-[#E2E8F0] flex items-center justify-center shrink-0">
                      {v.icon}
                    </div>
                    <div>
                      <h3 className="font-subheading text-base font-bold text-[#102A43]">
                        {v.title}
                      </h3>
                      <p className="font-description text-xs sm:text-sm text-[#172B4D] mt-2 leading-relaxed">
                        {v.desc}
                      </p>
                    </div>
                  </div>
                </Card>
              ))}
            </div>
          </div>
        </section>

        {/* Multi-Stakeholder Ecosystem */}
        <section className="py-16 sm:py-20 bg-white">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl mx-auto text-center mb-12 sm:mb-16">
              <Badge variant="brand">Our Unified Platform</Badge>
              <h2 className="font-heading mt-2">
                Empowering Everyone in Student Living
              </h2>
              <p className="font-description text-[#172B4D] mt-2">
                Designed for seamless interaction between residents, hostel management, and property owners.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {operationalTiers.map((tier) => (
                <div
                  key={tier.role}
                  className="p-6 rounded-2xl bg-white border border-[#E2E8F0] shadow-2xs flex flex-col justify-between"
                >
                  <div>
                    <div className="w-8 h-8 rounded-lg bg-[#2563EB]/10 text-[#2563EB] font-bold text-sm flex items-center justify-center mb-4">
                      ✓
                    </div>
                    <h3 className="text-lg font-bold text-[#102A43] mb-2">
                      {tier.role}
                    </h3>
                    <p className="text-xs sm:text-sm text-[#172B4D] leading-relaxed">
                      {tier.benefit}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* CTA Banner */}
        <section className="py-14 sm:py-18 bg-[#102A43] text-white">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
            <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight max-w-2xl mx-auto">
              Ready to Experience Seamless, Verified Student Accommodations?
            </h2>
            <p className="text-slate-300 text-sm sm:text-base max-w-xl mx-auto mt-4 leading-relaxed">
              Explore available beds, compare verified hostels, and book your secure room with full transparency.
            </p>
            <div className="mt-8 flex flex-wrap justify-center items-center gap-4">
              <Button href="/marketplace" variant="primary" size="lg">
                Browse Marketplace
              </Button>
              <Button href="/sign-in" variant="secondary" size="lg">
                Sign In to Portal
              </Button>
            </div>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}
