import React from 'react';
import Link from 'next/link';
import { SuperAdminDashboardData } from '../../../types/admin';
import { SuperAdminAnalytics } from '../../../types/analytics';
import { DashboardSectionHeader } from './DashboardSectionHeader';
import { DashboardEmptyState } from './DashboardEmptyState';
import { formatMinorUnitsToInr } from '../../../lib/format';

interface SuperAdminPendingActionsProps {
  data: SuperAdminDashboardData | null;
  analyticsData: SuperAdminAnalytics | null;
  urgentTicketsCount: number | null;
}

export function SuperAdminPendingActions({
  data,
  analyticsData,
  urgentTicketsCount,
}: SuperAdminPendingActionsProps) {
  const kpis = data?.kpis;
  const queues = data?.pendingQueues;

  const propertyPending = queues?.propertyVerifications?.count ?? 0;
  const ownerKycPending = queues?.ownerOnboarding?.count ?? 0;
  const userReviewsPending = kpis?.users?.pending ?? 0;
  const bookingRequestsPending = queues?.bookingRequests?.count ?? 0;
  const pendingCommissionMinor = analyticsData?.monetization?.pendingCommissionAmountMinor ?? 0;
  const urgentTickets = urgentTicketsCount ?? 0;

  // Track if all queues are clear
  const totalPendingItems =
    propertyPending +
    ownerKycPending +
    userReviewsPending +
    bookingRequestsPending +
    urgentTickets +
    (pendingCommissionMinor > 0 ? 1 : 0);

  const actionItems = [
    {
      id: 'property-verification',
      title: 'Property Verification',
      countDisplay: `${propertyPending} properties`,
      hasPending: propertyPending > 0,
      priority: propertyPending > 0 ? 'High' : 'Normal',
      description: 'Hostel listings awaiting physical layout inspection and compliance check.',
      href: '/workspace/verifications',
      actionLabel: 'Review Properties',
      isUnavailable: queues?.propertyVerifications?.status === 'unavailable',
    },
    {
      id: 'owner-kyc',
      title: 'Owner KYC',
      countDisplay: `${ownerKycPending} dossiers`,
      hasPending: ownerKycPending > 0,
      priority: ownerKycPending > 0 ? 'High' : 'Normal',
      description: 'Commercial business trade licenses and owner identity verification submissions.',
      href: '/workspace/owner-kyc',
      actionLabel: 'Inspect KYC',
      isUnavailable: queues?.ownerOnboarding?.status === 'unavailable',
    },
    {
      id: 'user-reviews',
      title: 'Pending User Reviews',
      countDisplay: `${userReviewsPending} accounts`,
      hasPending: userReviewsPending > 0,
      priority: userReviewsPending > 0 ? 'Medium' : 'Normal',
      description: 'User registration profiles pending review or administrative approval.',
      href: '/workspace/users',
      actionLabel: 'Audit Users',
      isUnavailable: (kpis?.users?.status as string) === 'unavailable',
    },
    {
      id: 'booking-requests',
      title: 'Booking Requests',
      countDisplay: `${bookingRequestsPending} requests`,
      hasPending: bookingRequestsPending > 0,
      priority: bookingRequestsPending > 0 ? 'Medium' : 'Normal',
      description: 'Pending tenant booking requests requiring landlord or system resolution.',
      href: '/workspace/bookings',
      actionLabel: 'Triage Bookings',
      isUnavailable: queues?.bookingRequests?.status === 'unavailable',
    },
    {
      id: 'urgent-support',
      title: 'Urgent Support Tickets',
      countDisplay: urgentTicketsCount !== null ? `${urgentTickets} urgent` : 'Unavailable',
      hasPending: urgentTickets > 0,
      priority: urgentTickets > 0 ? 'Urgent' : 'Normal',
      description: 'Open support tickets marked urgent requiring Super Admin or staff intervention.',
      href: '/workspace/support',
      actionLabel: 'Resolve Tickets',
      isUnavailable: urgentTicketsCount === null,
    },
    {
      id: 'commission-reconciliation',
      title: 'Commission Reconciliation',
      countDisplay:
        analyticsData?.monetization?.pendingCommissionAmountMinor !== undefined
          ? formatMinorUnitsToInr(pendingCommissionMinor)
          : 'Unavailable',
      hasPending: pendingCommissionMinor > 0,
      priority: pendingCommissionMinor > 0 ? 'Medium' : 'Normal',
      description: 'Unsettled host marketplace commissions awaiting batch payout or audit.',
      href: '/workspace/finance/monetization',
      actionLabel: 'Inspect Ledger',
      isUnavailable: !analyticsData,
    },
  ];

  return (
    <div className="space-y-3">
      <DashboardSectionHeader
        title="Pending Actions & Administrative Queues"
        badge={totalPendingItems > 0 ? `${totalPendingItems} Pending` : 'All Clear'}
        description="Administrative bottlenecks and triage streams requiring review, verification, or settlement."
      />

      {totalPendingItems === 0 && (
        <DashboardEmptyState
          title="All Administrative Queues Clear"
          description="There are currently no pending property verifications, KYC audits, user reviews, urgent tickets, or unsettled commissions."
          icon={
            <svg className="w-5 h-5 text-[#16A34A]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
              <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
          }
        />
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
        {actionItems.map((item) => (
          <div
            key={item.id}
            className={`bg-white rounded-xl border p-4 shadow-[0_1px_3px_rgb(0,0,0,0.02)] flex flex-col justify-between transition-all ${
              item.hasPending
                ? item.priority === 'Urgent'
                  ? 'border-[#FCA5A5] hover:border-[#DC2626]'
                  : item.priority === 'High'
                  ? 'border-[#FDE68A] hover:border-[#D97706]'
                  : 'border-slate-300 hover:border-[#2563EB]'
                : 'border-[#E2E8F0] hover:border-slate-300'
            }`}
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-bold text-[#102A43] truncate">{item.title}</h3>
                <span
                  className={`text-[10px] px-2 py-0.5 rounded font-semibold shrink-0 uppercase tracking-wider ${
                    item.isUnavailable
                      ? 'bg-slate-100 text-slate-500 border border-slate-200'
                      : item.priority === 'Urgent'
                      ? 'bg-[#FEF2F2] text-[#DC2626] border border-[#FEE2E2]'
                      : item.priority === 'High'
                      ? 'bg-[#FEF3C7] text-[#D97706] border border-[#FDE68A]'
                      : item.priority === 'Medium'
                      ? 'bg-[#EFF6FF] text-[#2563EB] border border-[#BFDBFE]'
                      : 'bg-[#F8FAFC] text-[#64748B] border border-[#E2E8F0]'
                  }`}
                >
                  {item.isUnavailable ? 'Unavailable' : item.priority}
                </span>
              </div>

              <div className="mt-2.5 flex items-baseline gap-2">
                {item.isUnavailable ? (
                  <span className="text-sm font-semibold text-slate-400 italic">Data Unavailable</span>
                ) : (
                  <span
                    className={`text-xl font-extrabold tracking-tight ${
                      item.hasPending ? 'text-[#102A43]' : 'text-slate-400'
                    }`}
                  >
                    {item.countDisplay}
                  </span>
                )}
              </div>

              <p className="text-xs text-[#64748B] mt-1.5 line-clamp-2">
                {item.description}
              </p>
            </div>

            <div className="mt-4 pt-3 border-t border-[#E2E8F0] flex items-center justify-between">
              {item.isUnavailable ? (
                <span className="text-[11px] font-medium text-slate-400">Offline</span>
              ) : item.hasPending ? (
                <span className="text-[11px] font-semibold text-[#D97706] flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#D97706]" />
                  Action required
                </span>
              ) : (
                <span className="text-[11px] font-medium text-[#16A34A] flex items-center gap-1">
                  <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                  </svg>
                  All clear
                </span>
              )}

              <Link
                href={item.href}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded-lg bg-[#F8FAFC] hover:bg-[#EFF6FF] text-[#102A43] hover:text-[#2563EB] border border-[#E2E8F0] transition-colors"
              >
                <span>{item.actionLabel}</span>
                <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
                </svg>
              </Link>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
