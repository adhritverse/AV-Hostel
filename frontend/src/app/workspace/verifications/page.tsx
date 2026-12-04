'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from '@clerk/nextjs';
import { useWorkspace } from '@/hooks/useWorkspace';
import { Card } from '@/design-system/Card';
import { Button } from '@/design-system/Button';
import { operationsApi } from '@/lib/operations-api';
import { ROLE_KEYS } from '@/types/auth';

interface VerificationItem {
  id: string;
  name: string;
  slug: string;
  city: string;
  locality: string;
  propertyType: string;
  genderCategory: string;
  verificationStatus: string;
  submittedAt?: string;
  owner: {
    id: string;
    userId: string;
    businessName: string;
    contact?: {
      phone?: string | null;
      email?: string | null;
      city?: string | null;
    };
  };
}

export default function PropertyVerificationsPage() {
  const { getToken } = useAuth();
  const { activeRoleKey } = useWorkspace();
  const isAuthorizedRole =
    activeRoleKey === ROLE_KEYS.SUPER_ADMIN ||
    activeRoleKey === ROLE_KEYS.PLATFORM_MANAGER;

  const [queue, setQueue] = useState<VerificationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState('all');
  const [searchTerm, setSearchTerm] = useState('');

  // Review modal state
  const [selectedProperty, setSelectedProperty] = useState<any | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [decisionAction, setDecisionAction] = useState<'approve' | 'reject' | 'request_changes' | null>(null);
  const [decisionReason, setDecisionReason] = useState('');
  const [submittingDecision, setSubmittingDecision] = useState(false);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  const fetchQueue = useCallback(async () => {
    if (!isAuthorizedRole) {
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      setError(null);
      const token = (await getToken()) || '';
      const res = await operationsApi.verifications.getQueue(
        token,
        {
          status: statusFilter === 'all' ? undefined : statusFilter,
          limit: 100,
        },
        activeRoleKey || undefined
      );
      const queueItems = Array.isArray(res) ? res : (res?.queue || []);
      const statusPriority: Record<string, number> = {
        submitted: 0,
        pending: 0,
        under_review: 1,
        changes_requested: 2,
        rejected: 3,
        verified: 4,
      };
      const sortedItems = [...queueItems].sort((a, b) => {
        const pa = statusPriority[a.verificationStatus] ?? 5;
        const pb = statusPriority[b.verificationStatus] ?? 5;
        return pa - pb;
      });
      setQueue(sortedItems);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load property verification queue.');
    } finally {
      setLoading(false);
    }
  }, [getToken, statusFilter, activeRoleKey, isAuthorizedRole]);

  useEffect(() => {
    fetchQueue();
  }, [fetchQueue]);

  const handleOpenReview = async (item: VerificationItem) => {
    setSelectedProperty(null);
    setDecisionAction(null);
    setDecisionReason('');
    setActionSuccess(null);
    try {
      setLoadingDetail(true);
      const token = (await getToken()) || '';
      const detail = await operationsApi.verifications.getReviewDetail(
        token,
        item.id,
        activeRoleKey || undefined
      );
      setSelectedProperty(detail);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load property review details.');
    } finally {
      setLoadingDetail(false);
    }
  };

  const handleMakeDecision = async () => {
    if (!selectedProperty?.property?.id || !decisionAction) return;
    try {
      setSubmittingDecision(true);
      const token = (await getToken()) || '';
      await operationsApi.verifications.makeDecision(
        token,
        selectedProperty.property.id,
        {
          decision: decisionAction,
          reason: decisionReason.trim() || undefined,
        },
        activeRoleKey || undefined
      );

      setActionSuccess(`Property verification decision recorded: ${decisionAction.replace('_', ' ').toUpperCase()}`);
      setTimeout(() => {
        setSelectedProperty(null);
        setDecisionAction(null);
        fetchQueue();
      }, 1200);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to submit verification decision.');
    } finally {
      setSubmittingDecision(false);
    }
  };

  const filteredQueue = queue.filter((item) => {
    if (!searchTerm.trim()) return true;
    const term = searchTerm.toLowerCase();
    return (
      item.name.toLowerCase().includes(term) ||
      item.city.toLowerCase().includes(term) ||
      item.locality.toLowerCase().includes(term) ||
      item.owner?.businessName?.toLowerCase().includes(term)
    );
  });

  // Calculate live verification summary metrics from loaded queue
  const summaryCounts = React.useMemo(() => {
    const total = queue.length;
    const pending = queue.filter(
      (i) => i.verificationStatus === 'submitted' || i.verificationStatus === 'pending'
    ).length;
    const underReview = queue.filter((i) => i.verificationStatus === 'under_review').length;
    const changesRequested = queue.filter((i) => i.verificationStatus === 'changes_requested').length;
    const verified = queue.filter((i) => i.verificationStatus === 'verified').length;
    const rejected = queue.filter((i) => i.verificationStatus === 'rejected').length;

    return { total, pending, underReview, changesRequested, verified, rejected };
  }, [queue]);

  const FILTER_TABS = [
    { id: 'all', label: 'All Listings', count: summaryCounts.total },
    { id: 'submitted', label: 'Pending Review', count: summaryCounts.pending },
    { id: 'under_review', label: 'Under Review', count: summaryCounts.underReview },
    { id: 'changes_requested', label: 'Changes Requested', count: summaryCounts.changesRequested },
    { id: 'verified', label: 'Verified', count: summaryCounts.verified },
    { id: 'rejected', label: 'Rejected', count: summaryCounts.rejected },
  ];

  return (
    <>
      {!isAuthorizedRole ? (
        <div className="max-w-2xl mx-auto py-16 px-4 text-center">
          <div className="w-14 h-14 mx-auto mb-4 rounded-2xl bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-500">
            <svg className="w-7 h-7" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.75">
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
            </svg>
          </div>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight">Access Restricted</h2>
          <p className="text-sm text-slate-500 mt-2 max-w-md mx-auto">
            Property listing verification is restricted to Platform Administrators and authorized Platform Managers. Your current active role is <code className="px-2 py-0.5 rounded bg-slate-100 text-slate-800 font-mono text-xs font-semibold">{activeRoleKey || 'unassigned'}</code>.
          </p>
          <div className="mt-6 flex items-center justify-center gap-3">
            <Button href="/workspace" variant="primary" size="sm">
              Return to Workspace
            </Button>
          </div>
        </div>
      ) : (
      <div className="space-y-6 max-w-7xl mx-auto px-4 sm:px-6 py-4 font-sans">
        {/* Compact Apple-Inspired Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-slate-200/80 pb-4">
          <div>
            <nav className="flex items-center gap-1.5 text-xs text-slate-500 mb-1">
              <span>Command Center</span>
              <span>/</span>
              <span className="text-slate-800 font-medium">Verification Queue</span>
            </nav>
            <div className="flex items-center gap-2.5">
              <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-slate-900">
                Property Verification Queue
              </h1>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wider bg-slate-100 text-slate-700 border border-slate-200">
                Municipal Scope
              </span>
            </div>
            <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
              Review physical safety standards, room configurations, and approve hostel listings.
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={fetchQueue}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg text-slate-700 bg-white hover:bg-slate-50 border border-slate-200/90 shadow-2xs transition-colors disabled:opacity-50"
            >
              <svg
                className={`w-3.5 h-3.5 text-slate-500 ${loading ? 'animate-spin' : ''}`}
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth="2"
              >
                <path strokeLinecap="round" strokeLinejoin="round" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
              </svg>
              <span>{loading ? 'Refreshing...' : 'Refresh Queue'}</span>
            </button>
          </div>
        </div>

        {/* Compact Verification Summary Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="p-3 bg-white rounded-xl border border-slate-200/80 shadow-2xs">
            <span className="text-[11px] font-medium text-slate-500 uppercase tracking-wider">Total Listings</span>
            <p className="text-xl font-semibold text-slate-900 mt-0.5">{summaryCounts.total}</p>
          </div>
          <div className="p-3 bg-white rounded-xl border border-slate-200/80 shadow-2xs">
            <span className="text-[11px] font-medium text-amber-600 uppercase tracking-wider">Pending Review</span>
            <p className="text-xl font-semibold text-amber-600 mt-0.5">{summaryCounts.pending}</p>
          </div>
          <div className="p-3 bg-white rounded-xl border border-slate-200/80 shadow-2xs">
            <span className="text-[11px] font-medium text-blue-600 uppercase tracking-wider">Under Review</span>
            <p className="text-xl font-semibold text-blue-600 mt-0.5">{summaryCounts.underReview}</p>
          </div>
          <div className="p-3 bg-white rounded-xl border border-slate-200/80 shadow-2xs">
            <span className="text-[11px] font-medium text-emerald-600 uppercase tracking-wider">Verified</span>
            <p className="text-xl font-semibold text-emerald-600 mt-0.5">{summaryCounts.verified}</p>
          </div>
        </div>

        {/* Unified Filter Toolbar & Search */}
        <div className="bg-white p-2.5 sm:p-3 rounded-xl border border-slate-200/80 shadow-2xs flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
          {/* Scrollable Filter Pills */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 md:pb-0 scrollbar-none">
            {FILTER_TABS.map((tab) => {
              const active = statusFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => setStatusFilter(tab.id)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-all ${
                    active
                      ? 'bg-slate-900 text-white shadow-2xs'
                      : 'bg-slate-50 text-slate-600 hover:text-slate-900 hover:bg-slate-100 border border-slate-200/70'
                  }`}
                >
                  <span>{tab.label}</span>
                  <span
                    className={`px-1.5 py-0.2 rounded-full text-[10px] font-semibold ${
                      active ? 'bg-slate-800 text-slate-200' : 'bg-slate-200/70 text-slate-600'
                    }`}
                  >
                    {tab.count}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Search Input with Clear Button */}
          <div className="relative w-full md:w-64 shrink-0">
            <div className="absolute inset-y-0 left-0 pl-2.5 flex items-center pointer-events-none text-slate-400">
              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
              </svg>
            </div>
            <input
              type="text"
              placeholder="Search property, city, or owner..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-8 pr-7 py-1.5 text-xs rounded-lg border border-slate-200 bg-slate-50/50 text-slate-800 placeholder-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-colors"
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => setSearchTerm('')}
                className="absolute inset-y-0 right-0 pr-2 flex items-center text-slate-400 hover:text-slate-600 text-xs"
              >
                ✕
              </button>
            )}
          </div>
        </div>

        {/* Notifications & Feedback */}
        {error && (
          <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center justify-between">
            <span>{error}</span>
            <button onClick={() => setError(null)} className="text-rose-600 font-bold hover:underline">
              Dismiss
            </button>
          </div>
        )}

        {actionSuccess && (
          <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center justify-between">
            <span>{actionSuccess}</span>
            <button onClick={() => setActionSuccess(null)} className="text-emerald-700 font-semibold hover:underline">
              Dismiss
            </button>
          </div>
        )}

        {/* Property Verification Table (Desktop & Tablet) & Cards (Mobile) */}
        <div className="bg-white rounded-xl border border-slate-200/80 shadow-2xs overflow-hidden">
          {/* Desktop & Tablet Table */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50/80 border-b border-slate-200 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                  <th className="py-3 px-4 w-[28%]">Property</th>
                  <th className="py-3 px-4 w-[18%]">Location</th>
                  <th className="py-3 px-4 w-[16%]">Category</th>
                  <th className="py-3 px-4 w-[18%]">Owner</th>
                  <th className="py-3 px-4 w-[10%]">Status</th>
                  <th className="py-3 px-4 w-[10%] text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr>
                    <td colSpan={6} className="py-12 text-center text-slate-400">
                      <div className="inline-block w-5 h-5 border-2 border-blue-600/20 border-t-blue-600 rounded-full animate-spin mr-2" />
                      Loading verification queue...
                    </td>
                  </tr>
                ) : filteredQueue.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-12 text-center text-slate-500">
                      <p className="font-semibold text-sm text-slate-800">No properties found in this verification queue</p>
                      <p className="text-xs text-slate-400 mt-1">
                        Properties submitted by hostel owners in your assigned city scope will appear here for review.
                      </p>
                    </td>
                  </tr>
                ) : (
                  filteredQueue.map((item) => (
                    <tr key={item.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3.5 px-4">
                        <div className="font-semibold text-slate-900 truncate max-w-[220px]" title={item.name}>
                          {item.name}
                        </div>
                        <div className="text-[10px] text-slate-400 font-mono mt-0.5">
                          ID: {item.id.slice(-6)}
                        </div>
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="font-medium text-slate-800 truncate max-w-[150px]">{item.locality}</div>
                        <div className="text-[11px] text-slate-500 font-normal">{item.city}</div>
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="flex flex-wrap items-center gap-1 max-w-[140px]">
                          <span className="capitalize px-1.5 py-0.5 text-[10px] font-medium rounded bg-slate-100 text-slate-700 border border-slate-200">
                            {item.propertyType}
                          </span>
                          <span className="capitalize px-1.5 py-0.5 text-[10px] font-medium rounded bg-blue-50 text-blue-700 border border-blue-100">
                            {item.genderCategory}
                          </span>
                        </div>
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="font-medium text-slate-900 truncate max-w-[160px]">
                          {item.owner?.businessName || 'Owner Pending'}
                        </div>
                        <div className="text-[11px] text-slate-400 truncate max-w-[160px]">
                          {item.owner?.contact?.phone || item.owner?.contact?.email || 'Contact on file'}
                        </div>
                      </td>
                      <td className="py-3.5 px-4">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold capitalize whitespace-nowrap ${
                            item.verificationStatus === 'verified'
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : item.verificationStatus === 'submitted' || item.verificationStatus === 'pending'
                              ? 'bg-amber-50 text-amber-700 border border-amber-200'
                              : item.verificationStatus === 'under_review'
                              ? 'bg-blue-50 text-blue-700 border border-blue-200'
                              : item.verificationStatus === 'changes_requested'
                              ? 'bg-orange-50 text-orange-700 border border-orange-200'
                              : 'bg-rose-50 text-rose-700 border border-rose-200'
                          }`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              item.verificationStatus === 'verified'
                                ? 'bg-emerald-500'
                                : item.verificationStatus === 'submitted' || item.verificationStatus === 'pending'
                                ? 'bg-amber-500'
                                : item.verificationStatus === 'under_review'
                                ? 'bg-blue-500'
                                : item.verificationStatus === 'changes_requested'
                                ? 'bg-orange-500'
                                : 'bg-rose-500'
                            }`}
                          />
                          {item.verificationStatus.replace('_', ' ')}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        {item.verificationStatus === 'submitted' || item.verificationStatus === 'under_review' ? (
                          <button
                            type="button"
                            onClick={() => handleOpenReview(item)}
                            className="inline-flex items-center px-2.5 py-1 text-xs font-semibold rounded-lg text-blue-700 bg-blue-50 hover:bg-blue-100 transition-colors border border-blue-200/70 shadow-2xs"
                          >
                            Review Property
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleOpenReview(item)}
                            className="inline-flex items-center px-2.5 py-1 text-xs font-medium rounded-lg text-slate-700 bg-slate-50 hover:bg-slate-100 transition-colors border border-slate-200/80"
                          >
                            View Details
                          </button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Mobile Property Cards Layout (360px - 767px) */}
          <div className="md:hidden divide-y divide-slate-100">
            {loading ? (
              <div className="py-12 text-center text-slate-400 text-xs">
                <div className="inline-block w-5 h-5 border-2 border-blue-600/20 border-t-blue-600 rounded-full animate-spin mb-2" />
                <p>Loading verification queue...</p>
              </div>
            ) : filteredQueue.length === 0 ? (
              <div className="py-10 px-4 text-center text-slate-500">
                <p className="font-semibold text-sm text-slate-800">No properties found</p>
                <p className="text-xs text-slate-400 mt-1">
                  Adjust filters or search parameters.
                </p>
              </div>
            ) : (
              filteredQueue.map((item) => (
                <div key={item.id} className="p-4 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="font-semibold text-sm text-slate-900 truncate">{item.name}</h3>
                      <p className="text-[10px] text-slate-400 font-mono">ID: {item.id.slice(-6)}</p>
                    </div>
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold capitalize shrink-0 ${
                        item.verificationStatus === 'verified'
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : item.verificationStatus === 'submitted' || item.verificationStatus === 'pending'
                          ? 'bg-amber-50 text-amber-700 border border-amber-200'
                          : item.verificationStatus === 'under_review'
                          ? 'bg-blue-50 text-blue-700 border border-blue-200'
                          : item.verificationStatus === 'changes_requested'
                          ? 'bg-orange-50 text-orange-700 border border-orange-200'
                          : 'bg-rose-50 text-rose-700 border border-rose-200'
                      }`}
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          item.verificationStatus === 'verified'
                            ? 'bg-emerald-500'
                            : item.verificationStatus === 'submitted' || item.verificationStatus === 'pending'
                            ? 'bg-amber-500'
                            : item.verificationStatus === 'under_review'
                            ? 'bg-blue-500'
                            : item.verificationStatus === 'changes_requested'
                            ? 'bg-orange-500'
                            : 'bg-rose-500'
                        }`}
                      />
                      {item.verificationStatus.replace('_', ' ')}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs pt-1">
                    <div>
                      <span className="text-[10px] text-slate-400 uppercase tracking-wider block">Location</span>
                      <span className="text-slate-700 font-medium">{item.locality}, {item.city}</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-400 uppercase tracking-wider block">Owner</span>
                      <span className="text-slate-700 font-medium truncate block">{item.owner?.businessName || 'Pending'}</span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                    <div className="flex items-center gap-1">
                      <span className="capitalize px-1.5 py-0.5 text-[10px] font-medium rounded bg-slate-100 text-slate-700 border border-slate-200">
                        {item.propertyType}
                      </span>
                      <span className="capitalize px-1.5 py-0.5 text-[10px] font-medium rounded bg-blue-50 text-blue-700 border border-blue-100">
                        {item.genderCategory}
                      </span>
                    </div>

                    {item.verificationStatus === 'submitted' || item.verificationStatus === 'under_review' ? (
                      <button
                        type="button"
                        onClick={() => handleOpenReview(item)}
                        className="px-3 py-1.5 text-xs font-semibold rounded-lg text-white bg-blue-600 hover:bg-blue-700 transition-colors shadow-2xs"
                      >
                        Review Property
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleOpenReview(item)}
                        className="px-3 py-1.5 text-xs font-medium rounded-lg text-slate-700 bg-slate-100 hover:bg-slate-200 transition-colors border border-slate-200"
                      >
                        View Details
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

      {/* Review & Decision Modal */}
      {(selectedProperty || loadingDetail) && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
          <div className="bg-white rounded-xl shadow-2xl max-w-3xl w-full max-h-[90vh] overflow-y-auto border border-[#E2E8F0] p-6 space-y-6">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-4">
              <div>
                <h3 className="text-xl font-bold text-[#102A43]">
                  Property Verification Audit & Decision
                </h3>
                <p className="text-xs text-[#64748B] mt-0.5">
                  Authority Scope: Review submitted listing details, safety rules, and media.
                </p>
              </div>
              <button
                onClick={() => setSelectedProperty(null)}
                className="text-[#64748B] hover:text-[#102A43] text-lg font-bold p-1"
              >
                ✕
              </button>
            </div>

            {loadingDetail ? (
              <div className="py-12 text-center text-[#64748B]">
                <div className="inline-block animate-spin mr-2">🔄</div>
                Loading complete property records...
              </div>
            ) : selectedProperty ? (
              <div className="space-y-6">
                {/* Property Summary */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 p-4 rounded-lg bg-slate-50 border border-[#E2E8F0]">
                  <div>
                    <span className="text-xs font-bold text-[#64748B] uppercase">Property Name</span>
                    <p className="text-base font-bold text-[#102A43]">{selectedProperty.property.name}</p>
                    <p className="text-xs text-[#64748B] mt-1">{selectedProperty.property.address}, {selectedProperty.property.locality}, {selectedProperty.property.city}</p>
                  </div>
                  <div>
                    <span className="text-xs font-bold text-[#64748B] uppercase">Classification</span>
                    <p className="text-sm font-semibold text-[#102A43] capitalize">
                      {selectedProperty.property.propertyType} • {selectedProperty.property.genderCategory}
                    </p>
                    <p className="text-xs text-[#64748B] mt-1">
                      Current Verification: <span className="font-bold text-[#2563EB]">{selectedProperty.property.verificationStatus}</span>
                    </p>
                  </div>
                </div>

                {/* Amenities & Rules */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="p-4 rounded-lg border border-[#E2E8F0]">
                    <h4 className="text-xs font-bold text-[#102A43] uppercase tracking-wider mb-2">Amenities</h4>
                    <div className="flex flex-wrap gap-1.5">
                      {(selectedProperty.property.amenities || []).map((amenity: string, idx: number) => (
                        <span key={idx} className="px-2 py-0.5 rounded text-xs bg-slate-100 text-[#102A43]">
                          {amenity}
                        </span>
                      ))}
                      {(!selectedProperty.property.amenities || selectedProperty.property.amenities.length === 0) && (
                        <span className="text-xs text-[#64748B]">None listed</span>
                      )}
                    </div>
                  </div>

                  <div className="p-4 rounded-lg border border-[#E2E8F0]">
                    <h4 className="text-xs font-bold text-[#102A43] uppercase tracking-wider mb-2">House Rules</h4>
                    <ul className="text-xs text-[#64748B] space-y-1 list-disc pl-4">
                      {(selectedProperty.property.rules || []).map((rule: string, idx: number) => (
                        <li key={idx}>{rule}</li>
                      ))}
                      {(!selectedProperty.property.rules || selectedProperty.property.rules.length === 0) && (
                        <li>Standard guidelines apply</li>
                      )}
                    </ul>
                  </div>
                </div>

                {/* Media Proofs */}
                <div>
                  <h4 className="text-xs font-bold text-[#102A43] uppercase tracking-wider mb-2">Uploaded Media & Proofs</h4>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    {(selectedProperty.property.media || []).map((m: any, idx: number) => (
                      <div key={idx} className="rounded-lg border border-[#E2E8F0] overflow-hidden bg-slate-100 p-2 text-center">
                        <div className="text-xs font-bold text-[#102A43] truncate">{m.category}</div>
                        <div className="text-[11px] text-[#64748B] truncate">{m.caption || m.assetId}</div>
                        {m.isCover && <span className="inline-block mt-1 text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-800">Cover</span>}
                      </div>
                    ))}
                    {(!selectedProperty.property.media || selectedProperty.property.media.length === 0) && (
                      <div className="col-span-3 text-xs text-[#64748B] py-3 text-center border border-dashed rounded-lg">
                        No property media attached.
                      </div>
                    )}
                  </div>
                </div>

                {/* Owner Information */}
                {selectedProperty.ownerProfile && (
                  <div className="p-4 rounded-lg bg-sky-50 border border-sky-100 text-xs text-[#102A43] space-y-1">
                    <div className="font-bold uppercase tracking-wider text-sky-900">Owner Verification Record</div>
                    <div>Business: <span className="font-semibold">{selectedProperty.ownerProfile.businessName}</span></div>
                    <div>KYC Status: <span className="font-semibold uppercase">{selectedProperty.ownerProfile.verificationStatus}</span></div>
                    <div>Contact: {selectedProperty.ownerProfile.contact?.phone || 'No phone'} • {selectedProperty.ownerProfile.contact?.email || 'No email'}</div>
                  </div>
                )}

                {/* Decision Action Selector or Read-Only State */}
                {selectedProperty.property.verificationStatus === 'submitted' ||
                selectedProperty.property.verificationStatus === 'under_review' ? (
                  <div className="border-t border-[#E2E8F0] pt-4 space-y-4">
                    <h4 className="text-sm font-bold text-[#102A43]">Review Decision:</h4>
                    <div className="grid grid-cols-3 gap-3">
                      <button
                        type="button"
                        onClick={() => setDecisionAction('approve')}
                        className={`py-2 px-3 rounded-lg text-xs font-bold border transition-all ${
                          decisionAction === 'approve'
                            ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
                            : 'bg-white text-emerald-700 border-emerald-300 hover:bg-emerald-50'
                        }`}
                      >
                        ✓ Approve Listing
                      </button>
                      <button
                        type="button"
                        onClick={() => setDecisionAction('request_changes')}
                        className={`py-2 px-3 rounded-lg text-xs font-bold border transition-all ${
                          decisionAction === 'request_changes'
                            ? 'bg-amber-600 text-white border-amber-600 shadow-sm'
                            : 'bg-white text-amber-700 border-amber-300 hover:bg-amber-50'
                        }`}
                      >
                        ⚠️ Request Changes
                      </button>
                      <button
                        type="button"
                        onClick={() => setDecisionAction('reject')}
                        className={`py-2 px-3 rounded-lg text-xs font-bold border transition-all ${
                          decisionAction === 'reject'
                            ? 'bg-rose-600 text-white border-rose-600 shadow-sm'
                            : 'bg-white text-rose-700 border-rose-300 hover:bg-rose-50'
                        }`}
                      >
                        ✕ Reject Listing
                      </button>
                    </div>

                    {decisionAction && (
                      <div className="space-y-2">
                        <label className="text-xs font-bold text-[#102A43]">
                          Decision Feedback / Reason (Visible to Owner)
                        </label>
                        <textarea
                          rows={3}
                          value={decisionReason}
                          onChange={(e) => setDecisionReason(e.target.value)}
                          placeholder="e.g. Approved following municipal inspection / Please upload clear fire exit certificate..."
                          className="w-full text-xs p-2.5 border border-[#E2E8F0] rounded-lg focus:outline-none focus:border-[#2563EB]"
                        />
                      </div>
                    )}

                    <div className="flex justify-end gap-3 pt-2">
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => setSelectedProperty(null)}
                        disabled={submittingDecision}
                      >
                        Cancel
                      </Button>
                      <Button
                        variant="primary"
                        size="sm"
                        onClick={handleMakeDecision}
                        disabled={!decisionAction || submittingDecision}
                      >
                        {submittingDecision ? 'Submitting...' : 'Confirm Decision'}
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="border-t border-[#E2E8F0] pt-4 space-y-3">
                    <div className="p-3.5 bg-slate-50 border border-slate-200/80 rounded-xl flex items-center justify-between">
                      <div>
                        <span className="text-xs font-bold text-slate-800 uppercase tracking-wide block">
                          Completed Verification
                        </span>
                        <p className="text-xs text-slate-500 mt-0.5">
                          This property listing is currently{' '}
                          <strong className="text-slate-900 font-semibold uppercase">
                            {selectedProperty.property.verificationStatus}
                          </strong>{' '}
                          and cannot receive additional review decisions.
                        </p>
                      </div>
                      <span
                        className={`px-2.5 py-1 text-xs font-semibold rounded-lg capitalize border ${
                          selectedProperty.property.verificationStatus === 'verified'
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : selectedProperty.property.verificationStatus === 'rejected'
                            ? 'bg-rose-50 text-rose-700 border-rose-200'
                            : 'bg-amber-50 text-amber-700 border-amber-200'
                        }`}
                      >
                        {selectedProperty.property.verificationStatus.replace('_', ' ')}
                      </span>
                    </div>

                    <div className="flex justify-end pt-2">
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => setSelectedProperty(null)}
                      >
                        Close
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            ) : null}
          </div>
        </div>
      )}
      </div>
      )}
    </>
  );
}
