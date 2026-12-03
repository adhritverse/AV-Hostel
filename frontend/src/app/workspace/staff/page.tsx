'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from '@clerk/nextjs';
import { usePermissions } from '@/hooks/usePermissions';
import { useWorkspace } from '@/hooks/useWorkspace';
import { delegationApi } from '@/lib/delegation-api';
import {
  DelegatedWardenSummary,
  DelegationCandidate,
  DelegationInvitationSummary,
  EmailLookupResult,
  ScopedPropertyOption,
} from '@/types/delegation';
import { ROLE_KEYS } from '@/types/auth';
import { Card } from '@/design-system/Card';
import { Badge } from '@/design-system/Badge';
import { Button } from '@/design-system/Button';
import { formatDate } from '@/lib/format';

export default function OwnerWardenStaffPage() {
  const { getToken } = useAuth();
  const { isOwner } = usePermissions();
  const { activeRoleKey } = useWorkspace();

  const [wardens, setWardens] = useState<DelegatedWardenSummary[]>([]);
  const [ownedProperties, setOwnedProperties] = useState<ScopedPropertyOption[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  const [search, setSearch] = useState('');
  const [propertyFilter, setPropertyFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Assign / Invite Modal State
  const [showAssignModal, setShowAssignModal] = useState(false);
  const [onboardingMode, setOnboardingMode] = useState<'assign' | 'invite'>('assign');
  const [candidates, setCandidates] = useState<DelegationCandidate[]>([]);
  const [candidateSearch, setCandidateSearch] = useState('');
  const [loadingCandidates, setLoadingCandidates] = useState(false);
  const [lookupMode, setLookupMode] = useState<'select' | 'email'>('select');
  const [selectedUserId, setSelectedUserId] = useState('');
  const [lookupEmail, setLookupEmail] = useState('');
  const [lookupResult, setLookupResult] = useState<EmailLookupResult | null>(null);
  const [isLookingUpEmail, setIsLookingUpEmail] = useState(false);
  const [inviteEmail, setInviteEmail] = useState('');
  const [selectedPropertyIds, setSelectedPropertyIds] = useState<string[]>([]);
  const [reason, setReason] = useState('');
  const [modalError, setModalError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Warden Invitations State
  const [wardenInvitations, setWardenInvitations] = useState<DelegationInvitationSummary[]>([]);
  const [revokingInvId, setRevokingInvId] = useState<string | null>(null);

  // Edit Warden Hostels Modal State
  const [editingWarden, setEditingWarden] = useState<DelegatedWardenSummary | null>(null);
  const [editPropertyIds, setEditPropertyIds] = useState<string[]>([]);
  const [editError, setEditError] = useState<string | null>(null);
  const [isUpdating, setIsUpdating] = useState(false);
  const [removingUserId, setRemovingUserId] = useState<string | null>(null);

  const effectiveRole = activeRoleKey || ROLE_KEYS.HOSTEL_OWNER;

  const fetchWardens = useCallback(async () => {
    if (!isOwner) return;
    setLoading(true);
    setError(null);
    try {
      const token = (await getToken()) || '';
      const res = await delegationApi.listOwnerWardens(
        token,
        {
          search: search.trim() || undefined,
          propertyId: propertyFilter || undefined,
          page,
          limit: 15,
        },
        effectiveRole
      );
      setWardens(res.wardens);
      setOwnedProperties(res.ownedProperties);
      setTotal(res.pagination.total);
      setTotalPages(Math.max(1, res.pagination.totalPages));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load assigned wardens.');
    } finally {
      setLoading(false);
    }
  }, [getToken, isOwner, search, propertyFilter, page, effectiveRole]);

  const fetchWardenInvitations = useCallback(async () => {
    if (!isOwner) return;
    try {
      const token = (await getToken()) || '';
      const res = await delegationApi.listWardenInvitations(token, { limit: 20 }, effectiveRole);
      setWardenInvitations(res.invitations);
    } catch {
      // Non-blocking
    }
  }, [getToken, isOwner, effectiveRole]);

  useEffect(() => {
    void fetchWardens();
    void fetchWardenInvitations();
  }, [fetchWardens, fetchWardenInvitations]);

  const loadCandidates = useCallback(
    async (queryText?: string) => {
      if (!isOwner) return;
      setLoadingCandidates(true);
      try {
        const token = (await getToken()) || '';
        const list = await delegationApi.searchWardenCandidates(
          token,
          queryText,
          30,
          effectiveRole
        );
        setCandidates(list);
      } catch {
        // Non-blocking; direct email lookup remains available
      } finally {
        setLoadingCandidates(false);
      }
    },
    [getToken, isOwner, effectiveRole]
  );

  const togglePropertyId = (
    propId: string,
    setter: React.Dispatch<React.SetStateAction<string[]>>
  ) => {
    setter((prev) =>
      prev.includes(propId) ? prev.filter((id) => id !== propId) : [...prev, propId]
    );
  };

  const openAssignModal = (mode: 'assign' | 'invite' = 'assign') => {
    setModalError(null);
    setSuccessMsg(null);
    setOnboardingMode(mode);
    setLookupMode('select');
    setSelectedUserId('');
    setLookupEmail('');
    setLookupResult(null);
    setInviteEmail('');
    setSelectedPropertyIds(ownedProperties.length === 1 ? [ownedProperties[0].id] : []);
    setReason('');
    setCandidateSearch('');
    setShowAssignModal(true);
    if (mode === 'assign') {
      void loadCandidates();
    }
  };

  const handleLookupByEmail = async () => {
    if (!lookupEmail.trim()) {
      setModalError('Enter an email address to look up.');
      return;
    }
    setModalError(null);
    setLookupResult(null);
    setIsLookingUpEmail(true);
    try {
      const token = (await getToken()) || '';
      const res = await delegationApi.lookupWardenByEmail(token, lookupEmail.trim(), effectiveRole);
      setLookupResult(res);
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'Failed to look up email.');
    } finally {
      setIsLookingUpEmail(false);
    }
  };

  const handleAssignSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    setModalError(null);
    if (selectedPropertyIds.length === 0) {
      setModalError('Select at least one owned hostel for this warden.');
      return;
    }

    if (onboardingMode === 'invite') {
      if (!inviteEmail.trim()) {
        setModalError('Please enter the email address to invite via Clerk.');
        return;
      }
      setIsSubmitting(true);
      try {
        const token = (await getToken()) || '';
        const res = await delegationApi.inviteWarden(
          token,
          {
            email: inviteEmail.trim(),
            propertyIds: selectedPropertyIds,
            reason: reason.trim() || undefined,
          },
          effectiveRole
        );
        setShowAssignModal(false);
        setSuccessMsg(res.message);
        await fetchWardenInvitations();
      } catch (err) {
        setModalError(err instanceof Error ? err.message : 'Failed to send Warden invitation.');
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    if (lookupMode === 'select' && !selectedUserId) {
      setModalError('Please select a registered user to assign as Hostel Warden.');
      return;
    }
    if (lookupMode === 'email' && !lookupEmail.trim()) {
      setModalError('Please enter the user’s registered email address.');
      return;
    }

    setIsSubmitting(true);
    try {
      const token = (await getToken()) || '';
      const result = await delegationApi.assignWarden(
        token,
        {
          userId: lookupMode === 'select' ? selectedUserId : undefined,
          email: lookupMode === 'email' ? lookupEmail.trim() : undefined,
          propertyIds: selectedPropertyIds,
          reason: reason.trim() || undefined,
        },
        effectiveRole
      );
      setShowAssignModal(false);
      setSuccessMsg(result.message);
      await fetchWardens();
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'Failed to assign Hostel Warden.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRevokeInvitation = async (inv: DelegationInvitationSummary) => {
    if (revokingInvId) return;
    setRevokingInvId(inv.id);
    setError(null);
    setSuccessMsg(null);
    try {
      const token = (await getToken()) || '';
      await delegationApi.revokeWardenInvitation(token, inv.id, effectiveRole);
      setSuccessMsg(`Revoked Warden invitation for ${inv.email}.`);
      await fetchWardenInvitations();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to revoke Warden invitation.');
    } finally {
      setRevokingInvId(null);
    }
  };

  const openEditModal = (warden: DelegatedWardenSummary) => {
    setEditingWarden(warden);
    setEditPropertyIds(warden.assignedPropertyIds);
    setEditError(null);
  };

  const handleUpdateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingWarden || isUpdating) return;
    if (editPropertyIds.length === 0) {
      setEditError('Select at least one hostel, or use Remove to revoke warden access.');
      return;
    }

    setIsUpdating(true);
    setEditError(null);
    try {
      const token = (await getToken()) || '';
      const res = await delegationApi.updateWardenProperties(
        token,
        editingWarden.userId,
        { propertyIds: editPropertyIds },
        effectiveRole
      );
      setEditingWarden(null);
      setSuccessMsg(res.message);
      await fetchWardens();
    } catch (err) {
      setEditError(err instanceof Error ? err.message : 'Failed to update warden hostels.');
    } finally {
      setIsUpdating(false);
    }
  };

  const handleRemoveWarden = async (warden: DelegatedWardenSummary) => {
    if (removingUserId) return;
    setRemovingUserId(warden.userId);
    setError(null);
    setSuccessMsg(null);
    try {
      const token = (await getToken()) || '';
      await delegationApi.removeWarden(token, warden.userId, effectiveRole);
      setSuccessMsg(
        `Revoked Hostel Warden access for ${warden.displayName}. Access to all assigned hostels has been invalidated immediately.`
      );
      await fetchWardens();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to remove Hostel Warden.');
    } finally {
      setRemovingUserId(null);
    }
  };

  if (!isOwner) {
    return (
      <Card variant="base" padding="lg" rounded="card" className="border-rose-200 bg-rose-50/40">
        <h2 className="text-base font-bold text-rose-900">Restricted Workspace</h2>
        <p className="text-sm text-rose-700 mt-1">
          Only active Hostel Owners can manage Hostel Warden assignments.
        </p>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-slate-200/80 pb-4">
        <div>
          <Badge variant="lime" dot>
            Staff & Warden Management
          </Badge>
          <h1 className="text-xl font-bold text-slate-900 mt-1.5">Hostel Wardens</h1>
          <p className="text-xs text-slate-600 mt-0.5">
            Delegate day-to-day operations, check-ins, and complaint management to wardens strictly for hostels you own.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="secondary" size="sm" onClick={() => void fetchWardens()}>
            Refresh
          </Button>
          <Button
            variant="secondary"
            size="sm"
            disabled={ownedProperties.length === 0}
            onClick={() => openAssignModal('invite')}
          >
            + Invite Warden
          </Button>
          <Button
            variant="primary"
            size="sm"
            disabled={ownedProperties.length === 0}
            onClick={() => openAssignModal('assign')}
          >
            + Assign Existing User
          </Button>
        </div>
      </div>

      {/* Feedback */}
      {successMsg && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-3 text-sm text-emerald-900 flex items-center justify-between">
          <span>{successMsg}</span>
          <button
            type="button"
            className="text-xs font-semibold text-emerald-800 hover:underline"
            onClick={() => setSuccessMsg(null)}
          >
            Dismiss
          </button>
        </div>
      )}

      {error && (
        <Card variant="base" padding="md" rounded="card" className="border-rose-200 bg-rose-50/50">
          <div className="flex items-center justify-between gap-4">
            <p className="text-xs text-rose-800 font-medium">{error}</p>
            <Button variant="secondary" size="sm" onClick={() => void fetchWardens()}>
              Retry
            </Button>
          </div>
        </Card>
      )}

      {ownedProperties.length === 0 && !loading && (
        <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <p className="text-sm font-bold text-amber-900">Create a Hostel First</p>
            <p className="text-xs text-amber-800">
              You need at least one owned hostel/property before assigning a Hostel Warden.
            </p>
          </div>
          <Button href="/workspace/properties/new" variant="secondary" size="sm" arrowIcon>
            Add Hostel
          </Button>
        </div>
      )}

      {/* Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <Card variant="base" padding="md" rounded="card">
          <span className="text-xs font-semibold text-slate-500">Assigned Wardens</span>
          <p className="text-2xl font-extrabold text-slate-900 mt-1">{total}</p>
        </Card>
        <Card variant="base" padding="md" rounded="card">
          <span className="text-xs font-semibold text-slate-500">Owned Hostels Eligible</span>
          <p className="text-2xl font-extrabold text-slate-900 mt-1">{ownedProperties.length}</p>
        </Card>
      </div>

      {/* Filters */}
      <Card variant="base" padding="md" rounded="card">
        <div className="flex flex-col sm:flex-row gap-3">
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setPage(1);
              setSearch(e.target.value);
            }}
            placeholder="Search wardens by name, email, or phone..."
            className="flex-1 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
          {ownedProperties.length > 0 && (
            <select
              value={propertyFilter}
              onChange={(e) => {
                setPage(1);
                setPropertyFilter(e.target.value);
              }}
              className="rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="">All My Hostels</option>
              {ownedProperties.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.city})
                </option>
              ))}
            </select>
          )}
        </div>
      </Card>

      {/* Wardens Table */}
      <Card variant="base" padding="none" rounded="card" className="overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">Loading assigned wardens...</div>
        ) : wardens.length === 0 ? (
          <div className="p-8 text-center space-y-3">
            <p className="text-sm font-semibold text-slate-800">
              No Hostel Wardens assigned to your hostels yet.
            </p>
            <p className="text-xs text-slate-500">
              Assign a warden to give them operational access strictly for selected hostels you own.
            </p>
            {ownedProperties.length > 0 && (
              <div>
                <Button variant="primary" size="sm" onClick={() => openAssignModal('assign')}>
                  Assign First Warden
                </Button>
              </div>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <th className="py-3 px-4">Warden</th>
                  <th className="py-3 px-4">Assigned Hostels</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Assigned</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {wardens.map((warden) => (
                  <tr key={warden.userId} className="hover:bg-slate-50/60">
                    <td className="py-3.5 px-4">
                      <div className="font-semibold text-slate-900">{warden.displayName}</div>
                      <div className="text-xs text-slate-500">{warden.email}</div>
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="flex flex-wrap gap-1.5">
                        {warden.assignedProperties.map((p) => (
                          <Badge key={p.id} variant="brand">
                            {p.name} ({p.city})
                          </Badge>
                        ))}
                      </div>
                    </td>
                    <td className="py-3.5 px-4">
                      <Badge variant={warden.status === 'active' ? 'lime' : 'neutral'}>
                        {warden.status.toUpperCase()}
                      </Badge>
                    </td>
                    <td className="py-3.5 px-4 text-xs text-slate-500">
                      {warden.assignedAt ? formatDate(warden.assignedAt) : '—'}
                    </td>
                    <td className="py-3.5 px-4 text-right space-x-2">
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => openEditModal(warden)}
                      >
                        Edit Hostels
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        disabled={removingUserId === warden.userId}
                        onClick={() => void handleRemoveWarden(warden)}
                        className="text-rose-600 hover:bg-rose-50"
                      >
                        {removingUserId === warden.userId ? 'Removing...' : 'Remove'}
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-slate-200 px-4 py-3 text-xs text-slate-600">
            <span>
              Page {page} of {totalPages}
            </span>
            <div className="flex gap-2">
              <Button
                variant="secondary"
                size="sm"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                Previous
              </Button>
              <Button
                variant="secondary"
                size="sm"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              >
                Next
              </Button>
            </div>
          </div>
        )}
      </Card>

      {/* Pending / Tracked Warden Invitations */}
      {wardenInvitations.length > 0 && (
        <Card variant="base" padding="md" rounded="card" className="space-y-3">
          <h2 className="text-sm font-bold text-slate-900">
            Warden Clerk Invitations ({wardenInvitations.length})
          </h2>
          <div className="divide-y divide-slate-100 text-xs">
            {wardenInvitations.map((inv) => (
              <div
                key={inv.id}
                className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
              >
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-slate-900">{inv.email}</span>
                    <Badge
                      variant={
                        inv.status === 'accepted'
                          ? 'lime'
                          : inv.status === 'pending'
                          ? 'brand'
                          : 'neutral'
                      }
                    >
                      {inv.status.toUpperCase()}
                    </Badge>
                  </div>
                  <div className="text-slate-500">
                    Hostels: {(inv.propertyNames || inv.propertyIds).join(', ')} • Expires{' '}
                    {formatDate(inv.expiresAt)}
                  </div>
                  {inv.lastError && (inv.status === 'failed' || inv.status === 'expired') && (
                    <div className="text-[11px] text-rose-700">{inv.lastError}</div>
                  )}
                </div>
                {inv.status === 'pending' && (
                  <button
                    type="button"
                    disabled={revokingInvId === inv.id}
                    onClick={() => void handleRevokeInvitation(inv)}
                    className="text-xs font-semibold text-rose-700 hover:bg-rose-50 px-2.5 py-1 rounded-lg self-start sm:self-auto"
                  >
                    {revokingInvId === inv.id ? 'Revoking...' : 'Revoke'}
                  </button>
                )}
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* Assign / Invite Warden Modal */}
      {showAssignModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white border border-slate-200 shadow-xl overflow-hidden max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  {onboardingMode === 'assign' ? 'Assign Hostel Warden' : 'Invite New Warden via Clerk'}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Grant operational warden access strictly to selected hostels you own.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAssignModal(false)}
                className="text-slate-400 hover:text-slate-700 text-lg font-bold"
                aria-label="Close modal"
              >
                ×
              </button>
            </div>

            <form onSubmit={(e) => void handleAssignSubmit(e)} className="p-6 space-y-4">
              <div className="flex gap-2 border-b border-slate-100 pb-3">
                <button
                  type="button"
                  onClick={() => {
                    setOnboardingMode('assign');
                    setModalError(null);
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                    onboardingMode === 'assign'
                      ? 'bg-[#2563EB] text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  Assign Existing User
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setOnboardingMode('invite');
                    setModalError(null);
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                    onboardingMode === 'invite'
                      ? 'bg-[#2563EB] text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  Invite New Warden (Clerk)
                </button>
              </div>

              {modalError && (
                <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
                  {modalError}
                </div>
              )}

              {onboardingMode === 'invite' ? (
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-slate-700">
                    New Warden Email Address *
                  </label>
                  <input
                    type="email"
                    required
                    value={inviteEmail}
                    onChange={(e) => setInviteEmail(e.target.value)}
                    placeholder="e.g. new.warden@example.com"
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              ) : (
                <>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setLookupMode('select')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                        lookupMode === 'select'
                          ? 'bg-slate-900 text-white'
                          : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                      }`}
                    >
                      Select Registered User
                    </button>
                    <button
                      type="button"
                      onClick={() => setLookupMode('email')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                        lookupMode === 'email'
                          ? 'bg-slate-900 text-white'
                          : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                      }`}
                    >
                      Lookup by Email
                    </button>
                  </div>

                  {lookupMode === 'select' ? (
                    <div className="space-y-2">
                      <label className="block text-xs font-semibold text-slate-700">
                        Search &amp; Select User
                      </label>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={candidateSearch}
                          onChange={(e) => setCandidateSearch(e.target.value)}
                          placeholder="Filter users by name or email..."
                          className="flex-1 rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
                        />
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          onClick={() => void loadCandidates(candidateSearch)}
                        >
                          Search
                        </Button>
                      </div>
                      <select
                        value={selectedUserId}
                        onChange={(e) => setSelectedUserId(e.target.value)}
                        disabled={loadingCandidates}
                        className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                      >
                        <option value="">
                          {loadingCandidates ? 'Loading candidates...' : '-- Select a registered user --'}
                        </option>
                        {candidates.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.displayName} ({c.email}) — {c.currentRoleName}
                          </option>
                        ))}
                      </select>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <label className="block text-xs font-semibold text-slate-700">
                        Registered User Email Address
                      </label>
                      <div className="flex gap-2">
                        <input
                          type="email"
                          value={lookupEmail}
                          onChange={(e) => {
                            setLookupEmail(e.target.value);
                            setLookupResult(null);
                          }}
                          placeholder="e.g. warden.candidate@example.com"
                          className="flex-1 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
                        />
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          disabled={isLookingUpEmail}
                          onClick={() => void handleLookupByEmail()}
                        >
                          {isLookingUpEmail ? 'Checking...' : 'Lookup'}
                        </Button>
                      </div>
                      {lookupResult && (
                        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs space-y-1.5">
                          {lookupResult.found && lookupResult.candidate ? (
                            <>
                              <div className="font-bold text-slate-900">
                                {lookupResult.candidate.displayName} ({lookupResult.candidate.email})
                              </div>
                              <div className="text-slate-600">
                                Current Role: {lookupResult.candidate.currentRoleName}
                              </div>
                              {!lookupResult.eligible && lookupResult.ineligibleReason && (
                                <div className="text-rose-700 font-semibold">
                                  {lookupResult.ineligibleReason}
                                </div>
                              )}
                            </>
                          ) : (
                            <div className="space-y-2">
                              <p className="text-slate-700">
                                No registered account found for <strong>{lookupEmail}</strong>.
                              </p>
                              <Button
                                type="button"
                                variant="primary"
                                size="sm"
                                onClick={() => {
                                  setInviteEmail(lookupEmail.trim());
                                  setOnboardingMode('invite');
                                }}
                              >
                                Switch to Invite New Warden →
                              </Button>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </>
              )}

              {/* Owned Hostels Checkboxes */}
              <div className="space-y-2">
                <label className="block text-xs font-semibold text-slate-700">
                  Assign to Owned Hostel(s)
                </label>
                <div className="max-h-40 overflow-y-auto rounded-lg border border-slate-200 divide-y divide-slate-100">
                  {ownedProperties.map((prop) => {
                    const checked = selectedPropertyIds.includes(prop.id);
                    return (
                      <label
                        key={prop.id}
                        className="flex items-center gap-3 px-3 py-2 text-sm hover:bg-slate-50 cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => togglePropertyId(prop.id, setSelectedPropertyIds)}
                          className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                        />
                        <span className="font-medium text-slate-800">{prop.name}</span>
                        <span className="text-xs text-slate-500 ml-auto">{prop.city}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700">
                  Assignment Note (Optional)
                </label>
                <input
                  type="text"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="e.g. Night shift warden for Block A"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={isSubmitting}
                  onClick={() => setShowAssignModal(false)}
                >
                  Cancel
                </Button>
                <Button type="submit" variant="primary" size="sm" disabled={isSubmitting}>
                  {isSubmitting ? 'Assigning Warden...' : 'Assign Warden'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Warden Hostels Modal */}
      {editingWarden && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white border border-slate-200 shadow-xl overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div>
                <h2 className="text-base font-bold text-slate-900">Update Assigned Hostels</h2>
                <p className="text-xs text-slate-500 mt-0.5">{editingWarden.displayName}</p>
              </div>
              <button
                type="button"
                onClick={() => setEditingWarden(null)}
                className="text-slate-400 hover:text-slate-700 text-lg font-bold"
                aria-label="Close modal"
              >
                ×
              </button>
            </div>
            <form onSubmit={(e) => void handleUpdateSubmit(e)} className="p-6 space-y-4">
              {editError && (
                <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
                  {editError}
                </div>
              )}
              <div className="max-h-48 overflow-y-auto rounded-lg border border-slate-200 divide-y divide-slate-100">
                {ownedProperties.map((prop) => {
                  const checked = editPropertyIds.includes(prop.id);
                  return (
                    <label
                      key={prop.id}
                      className="flex items-center gap-3 px-3 py-2 text-sm hover:bg-slate-50 cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => togglePropertyId(prop.id, setEditPropertyIds)}
                        className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                      />
                      <span className="font-medium text-slate-800">{prop.name}</span>
                      <span className="text-xs text-slate-500 ml-auto">{prop.city}</span>
                    </label>
                  );
                })}
              </div>
              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={isUpdating}
                  onClick={() => setEditingWarden(null)}
                >
                  Cancel
                </Button>
                <Button type="submit" variant="primary" size="sm" disabled={isUpdating}>
                  {isUpdating ? 'Saving...' : 'Save Hostels'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
