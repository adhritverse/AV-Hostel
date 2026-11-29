import React from 'react';
import Link from 'next/link';
import { SuperAdminDashboardData } from '../../../types/admin';

interface PendingApprovalsProps {
  data: SuperAdminDashboardData | null;
}

export function PendingApprovals({ data }: PendingApprovalsProps) {
  const propertyPending = data?.pendingQueues?.propertyVerifications?.count ?? 0;
  const ownerKycPending = data?.pendingQueues?.ownerOnboarding?.count ?? 0;

  const approvals = [
    {
      id: 'property-verification',
      title: 'Property Verification Pending',
      count: propertyPending,
      href: '/workspace/verifications',
      actionLabel: 'Review Properties',
      icon: (
        <svg className="w-4 h-4 text-[#2563EB]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.75">
          <path strokeLinecap="round" strokeLinejoin="round" d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
        </svg>
      ),
    },
    {
      id: 'owner-kyc',
      title: 'Owner KYC Pending',
      count: ownerKycPending,
      href: '/workspace/owner-kyc',
      actionLabel: 'Inspect KYC',
      icon: (
        <svg className="w-4 h-4 text-[#D97706]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.75">
          <path strokeLinecap="round" strokeLinejoin="round" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
        </svg>
      ),
    },
  ];

  return (
    <div className="space-y-3">
      <h2 className="text-xs font-bold uppercase tracking-wider text-[#102A43]">
        Pending Approvals
      </h2>

      <div className="space-y-2.5">
        {approvals.map((item) => (
          <Link
            key={item.id}
            href={item.href}
            className="group bg-white rounded-xl border border-[#E2E8F0] p-3.5 shadow-[0_1px_3px_rgb(0,0,0,0.02)] hover:border-[#2563EB]/50 hover:bg-[#F8FAFC] transition-all flex items-center justify-between gap-3"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] flex items-center justify-center shrink-0 group-hover:bg-white transition-colors">
                {item.icon}
              </div>
              <span className="text-xs font-semibold text-[#102A43] truncate">
                {item.title}
              </span>
            </div>

            <div className="flex items-center gap-3 shrink-0">
              <span
                className={`text-xs font-extrabold px-2.5 py-0.5 rounded-full ${
                  item.count > 0
                    ? 'bg-[#FEF3C7] text-[#D97706] border border-[#FDE68A]'
                    : 'bg-[#F0FDF4] text-[#16A34A] border border-[#BBF7D0]'
                }`}
              >
                {item.count}
              </span>
              <svg
                className="w-4 h-4 text-[#64748B] group-hover:text-[#2563EB] group-hover:translate-x-0.5 transition-all"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth="2"
              >
                <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
              </svg>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
