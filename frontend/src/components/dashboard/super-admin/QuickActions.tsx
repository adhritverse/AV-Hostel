import React from 'react';
import Link from 'next/link';

export function QuickActions() {
  const actions = [
    {
      id: 'manage-users',
      label: 'Manage Users',
      sublabel: 'User directory & roles',
      href: '/workspace/users',
      icon: (
        <svg className="w-4 h-4 text-[#2563EB]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.75">
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z" />
        </svg>
      ),
      iconBg: 'bg-[#EFF6FF]',
    },
    {
      id: 'verification-centre',
      label: 'Verification Centre',
      sublabel: 'Hostel listings queue',
      href: '/workspace/verifications',
      icon: (
        <svg className="w-4 h-4 text-[#16A34A]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.75">
          <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
        </svg>
      ),
      iconBg: 'bg-[#F0FDF4]',
    },
  ];

  return (
    <div className="space-y-3">
      <h2 className="text-xs font-bold uppercase tracking-wider text-[#102A43]">
        Quick Actions
      </h2>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {actions.map((act) => (
          <Link
            key={act.id}
            href={act.href}
            className="group bg-white rounded-xl border border-[#E2E8F0] p-3.5 shadow-[0_1px_3px_rgb(0,0,0,0.02)] hover:border-[#2563EB]/50 hover:bg-[#F8FAFC] transition-all flex items-center justify-between"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className={`w-8 h-8 rounded-lg ${act.iconBg} flex items-center justify-center shrink-0`}>
                {act.icon}
              </div>
              <div className="min-w-0">
                <span className="text-xs font-bold text-[#102A43] block truncate group-hover:text-[#2563EB] transition-colors">
                  {act.label}
                </span>
                <span className="text-[11px] text-[#64748B] block truncate mt-0.5">
                  {act.sublabel}
                </span>
              </div>
            </div>

            <svg
              className="w-4 h-4 text-[#64748B] group-hover:text-[#2563EB] group-hover:translate-x-0.5 transition-all shrink-0"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth="2"
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
            </svg>
          </Link>
        ))}
      </div>
    </div>
  );
}
