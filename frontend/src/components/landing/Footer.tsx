import React from 'react';
import Link from 'next/link';
import { Logo } from '../../design-system/Logo';
import { APP_NAME } from '../../config/site';

export const Footer: React.FC = () => {
  const currentYear = new Date().getFullYear();
  const supportEmailDomain = APP_NAME.toLowerCase().replace(/[^a-z0-9]/g, '');
  return (
    <footer className="bg-[#F5F9FD] text-[#20344D] pt-14 pb-12 border-t border-[#D8E3EF]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-10 mb-12">
          {/* Brand Info */}
          <div className="md:col-span-1 space-y-4">
            <Logo variant="dark" size="md" />
            <p className="text-xs sm:text-sm text-[#20344D] leading-relaxed">
              Verified student living, bed-level allocations, transparent fee records, and unified operations management.
            </p>
          </div>

          {/* Explore Properties */}
          <div>
            <h4 className="text-xs uppercase font-bold text-[#0B1F3A] tracking-wider mb-4">
              Explore Living Spaces
            </h4>
            <ul className="space-y-2.5 text-xs sm:text-sm">
              <li>
                <Link href="/marketplace" className="hover:text-[#1769AA] transition-colors">
                  All Properties & Hostels
                </Link>
              </li>
              <li>
                <Link href="/marketplace?propertyType=hostel" className="hover:text-[#1769AA] transition-colors">
                  Student Hostels
                </Link>
              </li>
              <li>
                <Link href="/marketplace?propertyType=pg" className="hover:text-[#1769AA] transition-colors">
                  Paying Guest (PG)
                </Link>
              </li>
              <li>
                <Link href="/marketplace?propertyType=co_living" className="hover:text-[#1769AA] transition-colors">
                  Co-Living Spaces
                </Link>
              </li>
            </ul>
          </div>

          {/* Workspaces & Portals */}
          <div>
            <h4 className="text-xs uppercase font-bold text-[#0B1F3A] tracking-wider mb-4">
              Workspaces & Portals
            </h4>
            <ul className="space-y-2.5 text-xs sm:text-sm">
              <li>
                <Link href="/sign-in" className="hover:text-[#1769AA] transition-colors">
                  Hostel Owner Workspace
                </Link>
              </li>
              <li>
                <Link href="/sign-in" className="hover:text-[#1769AA] transition-colors">
                  Property Manager & Warden
                </Link>
              </li>
              <li>
                <Link href="/sign-in" className="hover:text-[#1769AA] transition-colors">
                  Platform Manager
                </Link>
              </li>
              <li>
                <Link href="/sign-in" className="hover:text-[#1769AA] transition-colors">
                  Student & Tenant Account
                </Link>
              </li>
            </ul>
          </div>

          {/* Contact & Support */}
          <div id="contact">
            <h4 className="text-xs uppercase font-bold text-[#0B1F3A] tracking-wider mb-4">
              Assistance & Trust
            </h4>
            <p className="text-xs sm:text-sm text-[#20344D] leading-relaxed mb-3">
              Direct verification and inquiries for accommodation reservations.
            </p>
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#1769AA] bg-white px-3.5 py-2 rounded-lg border border-[#D8E3EF] shadow-2xs">
              support@{supportEmailDomain || 'avhostel'}.com
            </div>
          </div>
        </div>

        <div className="pt-8 border-t border-[#D8E3EF] flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#5A7184]">
          <p>© {currentYear} {APP_NAME}. All rights reserved.</p>
          <div className="flex items-center gap-6">
            <Link href="/about" className="hover:text-[#0B1F3A] transition-colors">
              About Us
            </Link>
            <span className="hover:text-[#0B1F3A] cursor-pointer">Privacy Policy</span>
            <span className="hover:text-[#0B1F3A] cursor-pointer">Terms of Service</span>
            <span className="hover:text-[#0B1F3A] cursor-pointer">Security Standards</span>
          </div>
        </div>
      </div>
    </footer>
  );
};
