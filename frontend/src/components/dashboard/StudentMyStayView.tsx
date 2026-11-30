'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { useAuth } from '@clerk/nextjs';
import { useWorkspace } from '../../context/WorkspaceContext';
import { tenantApi } from '../../lib/tenant-api';
import { MyStayResponse } from '../../types/tenant';
import { formatDate, formatMinorUnitsToInr } from '../../lib/format';
import {
  PropertyManagerPageHeader,
  PropertyManagerLoadingState,
  PropertyManagerStatusBadge,
} from '../property-manager';

export function StudentMyStayView() {
  const { getToken } = useAuth();
  const { activeRoleKey } = useWorkspace();

  const [myStay, setMyStay] = useState<MyStayResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchMyStay = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const token = await getToken();
      if (!token) throw new Error('Authentication required.');

      const data = await tenantApi.getMyStay(token, activeRoleKey || undefined);
      setMyStay(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load stay details.');
    } finally {
      setIsLoading(false);
    }
  }, [getToken, activeRoleKey]);

  useEffect(() => {
    void fetchMyStay();
  }, [fetchMyStay]);

  if (isLoading) {
    return (
      <div className="py-12">
        <PropertyManagerLoadingState label="Loading your stay details..." />
      </div>
    );
  }

  if (error) {
    return (
      <div className="space-y-6">
        <PropertyManagerPageHeader
          title="My Stay & Bed"
          subtitle="View room allocation, stay duration, agreements, and active billing."
          breadcrumbs={[
            { label: 'Workspace', href: '/workspace' },
            { label: 'My Stay' },
          ]}
        />
        <div className="p-6 bg-rose-50 border border-rose-200 text-rose-900 rounded-2xl text-center space-y-3">
          <p className="text-sm font-semibold">{error}</p>
          <button
            type="button"
            onClick={() => void fetchMyStay()}
            className="px-4 py-2 bg-rose-600 text-white rounded-lg text-xs font-semibold hover:bg-rose-700 transition-colors"
          >
            Retry Loading
          </button>
        </div>
      </div>
    );
  }

  // Pending Invitation State
  if (myStay?.isInvitationPending) {
    return (
      <div className="space-y-6">
        <PropertyManagerPageHeader
          title="My Stay & Bed"
          subtitle="Your resident invitation and stay onboarding."
          breadcrumbs={[
            { label: 'Workspace', href: '/workspace' },
            { label: 'My Stay' },
          ]}
          badge={
            <span className="text-xs font-semibold px-2 py-0.5 rounded-md bg-amber-50 text-amber-700 border border-amber-200">
              Invitation Pending
            </span>
          }
        />

        <div className="bg-white rounded-2xl border border-amber-200 p-8 shadow-xs max-w-2xl mx-auto text-center space-y-4">
          <div className="w-14 h-14 bg-amber-100 text-amber-600 rounded-full flex items-center justify-center mx-auto">
            <svg className="w-7 h-7" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
              <path strokeLinecap="round" strokeLinejoin="round" d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
            </svg>
          </div>
          <div className="space-y-2">
            <h2 className="text-lg font-bold text-slate-900">
              Hostel Tenancy Invitation Prepared
            </h2>
            <p className="text-xs text-slate-600 max-w-md mx-auto leading-relaxed">
              You have a pending resident registration at{' '}
              <strong className="text-slate-900">{myStay.property?.name || 'an AV Hostel property'}</strong>.
              Your property manager is preparing your bed allocation and check-in documentation.
            </p>
          </div>

          <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 text-xs text-left max-w-md mx-auto space-y-2">
            <div className="flex justify-between">
              <span className="text-slate-500">Property:</span>
              <span className="font-semibold text-slate-800">{myStay.property?.name}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Location:</span>
              <span className="font-medium text-slate-700">{myStay.property?.locality}, {myStay.property?.city}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Invitation Status:</span>
              <span className="font-semibold text-amber-700 capitalize">Pending Activation</span>
            </div>
          </div>

          <div className="pt-2 flex justify-center gap-3">
            <button
              type="button"
              onClick={() => void fetchMyStay()}
              className="px-4 py-2 bg-[#2563EB] text-white rounded-lg text-xs font-semibold hover:bg-[#1D4ED8] transition-colors"
            >
              Refresh Invitation Status
            </button>
            <Link
              href="/workspace/support"
              className="px-4 py-2 border border-slate-200 text-slate-700 rounded-lg text-xs font-medium hover:bg-slate-50 transition-colors"
            >
              Contact Support
            </Link>
          </div>
        </div>
      </div>
    );
  }

  // Empty State - No Linked Stay
  if (!myStay || !myStay.hasStay || !myStay.tenant) {
    return (
      <div className="space-y-6">
        <PropertyManagerPageHeader
          title="My Stay & Bed"
          subtitle="View room allocation, stay duration, agreements, and active billing."
          breadcrumbs={[
            { label: 'Workspace', href: '/workspace' },
            { label: 'My Stay' },
          ]}
        />

        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center max-w-xl mx-auto shadow-xs space-y-4">
          <div className="w-16 h-16 bg-blue-50 text-[#2563EB] rounded-2xl flex items-center justify-center mx-auto">
            <svg className="w-8 h-8" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.75">
              <path strokeLinecap="round" strokeLinejoin="round" d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
            </svg>
          </div>

          <div className="space-y-1.5">
            <h2 className="text-base font-bold text-[#102A43]">No Active Accommodation Stay</h2>
            <p className="text-xs text-slate-600 max-w-md mx-auto leading-relaxed">
              You are not currently checked into an accommodation property. Explore verified hostels on the marketplace, or contact your property owner to register your email.
            </p>
          </div>

          <div className="pt-2 flex flex-col sm:flex-row gap-2.5 justify-center">
            <Link
              href="/marketplace"
              className="px-4 py-2 rounded-lg text-xs font-semibold bg-[#2563EB] text-white hover:bg-[#1D4ED8] transition-colors"
            >
              Explore Hostels
            </Link>
            <Link
              href="/workspace/bookings"
              className="px-4 py-2 rounded-lg text-xs font-medium border border-slate-200 text-slate-700 hover:bg-slate-50 transition-colors"
            >
              View My Bookings
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const { tenant, property, bedInfo, activeAllocation, activeAgreement, financialSummary, recentInvoices, operationalSummary } = myStay;

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <PropertyManagerPageHeader
        title="My Stay & Bed"
        subtitle={`Resident accommodation overview at ${property?.name || 'AV Hostel'}.`}
        breadcrumbs={[
          { label: 'Workspace', href: '/workspace' },
          { label: 'My Stay' },
        ]}
        badge={
          <PropertyManagerStatusBadge
            status={tenant.status}
            label={tenant.status === 'active' ? 'Active Resident' : tenant.status.toUpperCase()}
          />
        }
        actions={
          <div className="flex gap-2">
            <Link
              href="/workspace/operations"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-slate-200 text-slate-700 bg-white hover:bg-slate-50 transition-colors"
            >
              Report Issue
            </Link>
            <Link
              href="/workspace/finance"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#2563EB] text-white hover:bg-[#1D4ED8] transition-colors shadow-2xs"
            >
              Pay Rent
            </Link>
          </div>
        }
      />

      {/* Property & Room Overview Hero Card */}
      <div className="bg-gradient-to-br from-[#0F172A] to-[#1E293B] text-white rounded-2xl p-6 shadow-md border border-slate-800">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <span className="text-[11px] font-bold uppercase tracking-wider text-blue-400">
              Hostel Accommodation
            </span>
            <h2 className="text-xl font-extrabold tracking-tight text-white">
              {property?.name || 'Hostel Property'}
            </h2>
            <p className="text-xs text-slate-300 flex items-center gap-1.5">
              <svg className="w-3.5 h-3.5 text-slate-400 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
              </svg>
              <span>{property?.address || property?.locality}, {property?.city}</span>
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-white/5 rounded-xl p-3 border border-white/10 text-center">
            <div className="p-2">
              <div className="text-[10px] uppercase font-bold text-slate-400">Room</div>
              <div className="text-sm font-bold text-white mt-0.5">
                {bedInfo?.roomNumber || 'Room Assigned'}
              </div>
            </div>
            <div className="p-2">
              <div className="text-[10px] uppercase font-bold text-slate-400">Bed</div>
              <div className="text-sm font-bold text-blue-400 mt-0.5">
                {bedInfo?.bedNumber || bedInfo?.bedCode || 'Allocated'}
              </div>
            </div>
            <div className="p-2">
              <div className="text-[10px] uppercase font-bold text-slate-400">Sharing</div>
              <div className="text-sm font-bold text-white mt-0.5 capitalize">
                {bedInfo?.roomType || 'Standard'}
              </div>
            </div>
            <div className="p-2">
              <div className="text-[10px] uppercase font-bold text-slate-400">Floor</div>
              <div className="text-sm font-bold text-white mt-0.5">
                {bedInfo?.floorNumber !== undefined ? `Floor ${bedInfo.floorNumber}` : 'Main'}
              </div>
            </div>
          </div>
        </div>

        {/* Stay Dates Banner */}
        <div className="mt-5 pt-4 border-t border-white/10 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-300">
          <div className="flex items-center gap-6">
            <div>
              <span className="text-slate-400">Check-in Date: </span>
              <strong className="text-white font-semibold">
                {formatDate(activeAllocation?.checkInAt || activeAllocation?.startDate || tenant.moveInDate)}
              </strong>
            </div>
            <div>
              <span className="text-slate-400">Expected Checkout: </span>
              <strong className="text-white font-semibold">
                {formatDate(activeAllocation?.endDate || tenant.expectedMoveOutDate)}
              </strong>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
              Bed Active & Occupied
            </span>
          </div>
        </div>
      </div>

      {/* Grid: Financial Summary & Quick Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs space-y-1">
          <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Monthly Rent</span>
          <div className="text-lg font-black text-slate-900">
            {formatMinorUnitsToInr(bedInfo?.monthlyRentMinor)}
          </div>
          <p className="text-[11px] text-slate-500">Base bed tariff</p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs space-y-1">
          <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Security Deposit</span>
          <div className="text-lg font-black text-slate-900">
            {formatMinorUnitsToInr(financialSummary.depositHeldMinor)}
          </div>
          <p className="text-[11px] text-emerald-600 font-medium">Held securely in escrow</p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs space-y-1">
          <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Outstanding Due</span>
          <div className={`text-lg font-black ${financialSummary.totalOutstandingMinor > 0 ? 'text-rose-600' : 'text-emerald-600'}`}>
            {formatMinorUnitsToInr(financialSummary.totalOutstandingMinor)}
          </div>
          <p className="text-[11px] text-slate-500">
            {financialSummary.totalOutstandingMinor > 0 ? 'Payment required' : 'All clear'}
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs space-y-1">
          <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Total Paid</span>
          <div className="text-lg font-black text-slate-900">
            {formatMinorUnitsToInr(financialSummary.totalPaidMinor)}
          </div>
          <p className="text-[11px] text-slate-500">Settled invoices</p>
        </div>
      </div>

      {/* Main Content Grid: Agreement, Invoices & Operations */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left 2 Cols: Invoices & Billing */}
        <div className="lg:col-span-2 space-y-6">
          {/* Recent Invoices Card */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Recent Invoices & Rent Schedule</h3>
                <p className="text-xs text-slate-500">Stay accommodation bills and fee breakdown.</p>
              </div>
              <Link
                href="/workspace/finance"
                className="text-xs font-semibold text-[#2563EB] hover:text-[#1D4ED8]"
              >
                View All Invoices →
              </Link>
            </div>

            {recentInvoices.length === 0 ? (
              <div className="text-center py-8 text-xs text-slate-500">
                No invoices generated yet for this tenancy.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 text-slate-600 font-bold uppercase tracking-wider border-b border-slate-200">
                    <tr>
                      <th className="py-2 px-3">Invoice #</th>
                      <th className="py-2 px-3">Description</th>
                      <th className="py-2 px-3">Due Date</th>
                      <th className="py-2 px-3 text-right">Amount</th>
                      <th className="py-2 px-3 text-center">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-medium">
                    {recentInvoices.map((inv) => (
                      <tr key={inv.id} className="hover:bg-slate-50/50">
                        <td className="py-2.5 px-3 font-mono font-semibold text-slate-900">
                          {inv.invoiceNumber}
                        </td>
                        <td className="py-2.5 px-3 text-slate-700">{inv.title}</td>
                        <td className="py-2.5 px-3 text-slate-500">{formatDate(inv.dueDate)}</td>
                        <td className="py-2.5 px-3 text-right font-bold text-slate-900">
                          {formatMinorUnitsToInr(inv.amountMinor)}
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          <span
                            className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                              inv.status === 'paid'
                                ? 'bg-emerald-100 text-emerald-800'
                                : inv.status === 'overdue'
                                ? 'bg-rose-100 text-rose-800'
                                : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            {inv.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Resident Emergency & Contact Details Card */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-3">
            <h3 className="text-sm font-bold text-slate-900">Resident Onboarding Dossier</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-100 space-y-1.5">
                <span className="font-bold text-slate-700">Resident Profile</span>
                <div className="flex justify-between text-slate-600">
                  <span>Name:</span>
                  <span className="font-semibold text-slate-900">{tenant.profileSnapshot.fullName}</span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>Email:</span>
                  <span className="font-semibold text-slate-900">{tenant.profileSnapshot.email}</span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>Phone:</span>
                  <span className="font-semibold text-slate-900">{tenant.profileSnapshot.phone || '—'}</span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>ID Proof:</span>
                  <span className="font-semibold text-slate-900 uppercase">
                    {tenant.profileSnapshot.idProofType || '—'} {tenant.profileSnapshot.idProofNumber ? `(${tenant.profileSnapshot.idProofNumber})` : ''}
                  </span>
                </div>
              </div>

              <div className="p-3 bg-slate-50 rounded-xl border border-slate-100 space-y-1.5">
                <span className="font-bold text-slate-700">Emergency Contact</span>
                <div className="flex justify-between text-slate-600">
                  <span>Contact Name:</span>
                  <span className="font-semibold text-slate-900">{tenant.emergencyContact?.name || '—'}</span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>Relationship:</span>
                  <span className="font-semibold text-slate-900">{tenant.emergencyContact?.relationship || '—'}</span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>Emergency Phone:</span>
                  <span className="font-semibold text-slate-900">{tenant.emergencyContact?.phone || '—'}</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Right 1 Col: Rental Agreement & Operations */}
        <div className="space-y-6">
          {/* Agreement Card */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-3">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
              <h3 className="text-sm font-bold text-slate-900">Rental Agreement</h3>
              {activeAgreement && (
                <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase ${
                  activeAgreement.status === 'active'
                    ? 'bg-emerald-100 text-emerald-800'
                    : 'bg-amber-100 text-amber-800'
                }`}>
                  {activeAgreement.status}
                </span>
              )}
            </div>

            {activeAgreement ? (
              <div className="space-y-3 text-xs">
                <div className="p-3 bg-slate-50 rounded-xl border border-slate-100 space-y-1.5">
                  <div className="flex justify-between text-slate-600">
                    <span>Agreement #:</span>
                    <span className="font-mono font-semibold text-slate-900">{activeAgreement.agreementNumber}</span>
                  </div>
                  <div className="flex justify-between text-slate-600">
                    <span>Valid From:</span>
                    <span className="font-semibold text-slate-900">{formatDate(activeAgreement.startDate)}</span>
                  </div>
                  <div className="flex justify-between text-slate-600">
                    <span>Valid Until:</span>
                    <span className="font-semibold text-slate-900">{formatDate(activeAgreement.endDate)}</span>
                  </div>
                  <div className="flex justify-between text-slate-600">
                    <span>Document:</span>
                    <span className="font-semibold text-emerald-700">
                      {activeAgreement.documentAssetId ? 'Signed Copy Attached' : 'Draft Pending Signing'}
                    </span>
                  </div>
                </div>

                <Link
                  href="/workspace/agreements"
                  className="block text-center w-full py-2 rounded-lg text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-800 transition-colors"
                >
                  View Agreement Details
                </Link>
              </div>
            ) : (
              <div className="py-4 text-center text-xs text-slate-500 space-y-2">
                <p>No active rental contract on file.</p>
                <Link
                  href="/workspace/agreements"
                  className="inline-block text-xs font-semibold text-[#2563EB] hover:underline"
                >
                  Go to Agreements →
                </Link>
              </div>
            )}
          </div>

          {/* Living & Operations Widget */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-3">
            <h3 className="text-sm font-bold text-slate-900">Hostel Living & Services</h3>
            <div className="grid grid-cols-2 gap-2 text-center">
              <Link
                href="/workspace/operations"
                className="p-3 rounded-xl border border-slate-200 hover:border-blue-400 hover:bg-blue-50/30 transition-all text-xs"
              >
                <div className="text-base font-bold text-slate-900">{operationalSummary.openComplaintsCount}</div>
                <div className="text-[11px] text-slate-500 mt-0.5">Open Complaints</div>
              </Link>
              <Link
                href="/workspace/notices"
                className="p-3 rounded-xl border border-slate-200 hover:border-blue-400 hover:bg-blue-50/30 transition-all text-xs"
              >
                <div className="text-base font-bold text-slate-900">{operationalSummary.activeNoticesCount}</div>
                <div className="text-[11px] text-slate-500 mt-0.5">Active Notices</div>
              </Link>
            </div>

            {/* Move-out status / trigger */}
            <div className="pt-2 border-t border-slate-100">
              {operationalSummary.activeMoveOutRequest ? (
                <div className="p-2.5 bg-amber-50 rounded-xl border border-amber-200 text-xs text-amber-900">
                  <div className="font-bold flex items-center justify-between">
                    <span>Move-Out In Progress</span>
                    <span className="uppercase text-[10px] font-bold px-1.5 py-0.5 bg-amber-200 rounded">
                      {operationalSummary.activeMoveOutRequest.status}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-amber-800">
                    Requested Date: {formatDate(operationalSummary.activeMoveOutRequest.requestedMoveOutDate)}
                  </p>
                </div>
              ) : (
                <Link
                  href="/workspace/move-out"
                  className="block text-center w-full py-2 rounded-lg text-xs font-semibold border border-slate-200 text-slate-700 hover:bg-slate-50 transition-colors"
                >
                  Request Move-Out Inspection
                </Link>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
