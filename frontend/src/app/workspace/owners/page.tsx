'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useAuth } from '@clerk/nextjs';
import { usePermissions } from '@/hooks/usePermissions';
import { useWorkspace } from '@/hooks/useWorkspace';
import { delegationApi } from '@/lib/delegation-api';
import {
  DelegatedOwnerSummary,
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

export default function PlatformManagerHostelOwnersPage() {
  const { getToken } = useAuth();
  const { isPlatformManager } = usePermissions();
  const { activeRoleKey } = useWorkspace();

  const [activeTab, setActiveTab] = useState<'owners' | 'invitations'>('owners');

  // Directory State
  const [owners, setOwners] = useState<DelegatedOwnerSummary[]>([]);
  const [authorizedCities, setAuthorizedCities] = useState<string[]>([]);
  const [cityProperties, setCityProperties] = useState<ScopedPropertyOption[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  // Invitations State
  const [invitations, setInvitations] = useState<DelegationInvitationSummary[]>([]);
  const [invTotal, setInvTotal] = useState(0);
  const [invStatusFilter, setInvStatusFilter] = useState('');
  const [loadingInvitations, setLoadingInvitations] = useState(false);
  const [invitationActionId, setInvitationActionId] = useState<string | null>(null);
  const [revokeInvTarget, setRevokeInvTarget] = useState<DelegationInvitationSummary | null>(null);

  // Owner Details & Revoke State
  const [detailOwner, setDetailOwner] = useState<DelegatedOwnerSummary | null>(null);
  const [revokeOwnerTarget, setRevokeOwnerTarget] = useState<DelegatedOwnerSummary | null>(null);
  const [isRevokingOwner, setIsRevokingOwner] = useState(false);

  const [search, setSearch] = useState('');
  const [cityFilter, setCityFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Onboarding Modal State (Assign Existing User vs Invite New User)
  const [showModal, setShowModal] = useState(false);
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
  const [selectedCity, setSelectedCity] = useState('');
  const [selectedPropertyId, setSelectedPropertyId] = useState('');
  const [businessName, setBusinessName] = useState('');
  const [reason, setReason] = useState('');
  const [modalError, setModalError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const effectiveRole = activeRoleKey || ROLE_KEYS.PLATFORM_MANAGER;

  const fetchCityOwners = useCallback(async () => {
    if (!isPlatformManager) return;
    setLoading(true);
    setError(null);
    try {
      const token = (await getToken()) || '';
      const res = await delegationApi.listCityOwners(
        token,
        {
          search: search.trim() || undefined,
          city: cityFilter || undefined,
          page,
          limit: 15,
        },
        effectiveRole
      );
      setOwners(res.owners);
      setAuthorizedCities(res.authorizedCities);
      setCityProperties(res.cityProperties);
      setTotal(res.pagination.total);
      setTotalPages(Math.max(1, res.pagination.totalPages));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load city Hostel Owners.');
    } finally {
      setLoading(false);
    }
  }, [getToken, isPlatformManager, search, cityFilter, page, effectiveRole]);

  const fetchInvitations = useCallback(async () => {
    if (!isPlatformManager) return;
    setLoadingInvitations(true);
    try {
      const token = (await getToken()) || '';
      const res = await delegationApi.listOwnerInvitations(
        token,
        {
          status: invStatusFilter || undefined,
          city: cityFilter || undefined,
          search: search.trim() || undefined,
          page: 1,
          limit: 30,
        },
        effectiveRole
      );
      setInvitations(res.invitations);
      setInvTotal(res.pagination.total);
    } catch {
      // Non-blocking on initial background load
    } finally {
      setLoadingInvitations(false);
    }
  }, [getToken, isPlatformManager, invStatusFilter, cityFilter, search, effectiveRole]);

  useEffect(() => {
    void fetchCityOwners();
    void fetchInvitations();
  }, [fetchCityOwners, fetchInvitations]);

  const loadCandidates = useCallback(
    async (queryText?: string) => {
      if (!isPlatformManager) return;
      setLoadingCandidates(true);
      try {
        const token = (await getToken()) || '';
        const list = await delegationApi.searchOwnerCandidates(
          token,
          queryText,
          30,
          effectiveRole
        );
        setCandidates(list);
      } catch {
        // Non-blocking; direct email lookup still works
      } finally {
        setLoadingCandidates(false);
      }
    },
    [getToken, isPlatformManager, effectiveRole]
  );

  const openOnboardingModal = (mode: 'assign' | 'invite') => {
    setModalError(null);
    setSuccessMsg(null);
    setOnboardingMode(mode);
    setLookupMode('select');
    setSelectedUserId('');
    setLookupEmail('');
    setLookupResult(null);
    setInviteEmail('');
    setSelectedCity(authorizedCities[0] || '');
    setSelectedPropertyId('');
    setBusinessName('');
    setReason('');
    setCandidateSearch('');
    setShowModal(true);
    if (mode === 'assign') {
      void loadCandidates();
    }
  };

  const propertiesForSelectedCity = useMemo(() => {
    if (!selectedCity) return cityProperties;
    const norm = selectedCity.trim().toLowerCase();
    return cityProperties.filter((p) => p.city.trim().toLowerCase() === norm);
  }, [cityProperties, selectedCity]);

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
      const res = await delegationApi.lookupOwnerByEmail(token, lookupEmail.trim(), effectiveRole);
      setLookupResult(res);
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'Failed to look up email.');
    } finally {
      setIsLookingUpEmail(false);
    }
  };

  const handleModalSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setModalError(null);

    if (!selectedCity) {
      setModalError('Please select an authorized city within your scope.');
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
        const res = await delegationApi.inviteHostelOwner(
          token,
          {
            email: inviteEmail.trim(),
            city: selectedCity,
            propertyId: selectedPropertyId || undefined,
            businessName: businessName.trim() || undefined,
            reason: reason.trim() || undefined,
          },
          effectiveRole
        );
        setShowModal(false);
        setActiveTab('invitations');
        setSuccessMsg(res.message);
        await fetchInvitations();
      } catch (err) {
        setModalError(err instanceof Error ? err.message : 'Failed to send Clerk invitation.');
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    if (lookupMode === 'select' && !selectedUserId) {
      setModalError('Please select a registered user to assign as Hostel Owner.');
      return;
    }
    if (lookupMode === 'email' && !lookupEmail.trim()) {
      setModalError('Please enter the user’s registered email address.');
      return;
    }

    setIsSubmitting(true);
    try {
      const token = (await getToken()) || '';
      const result = await delegationApi.assignHostelOwner(
        token,
        {
          userId: lookupMode === 'select' ? selectedUserId : undefined,
          email: lookupMode === 'email' ? lookupEmail.trim() : undefined,
          city: selectedCity,
          propertyId: selectedPropertyId || undefined,
          businessName: businessName.trim() || undefined,
          reason: reason.trim() || undefined,
        },
        effectiveRole
      );
      setShowModal(false);
      setSuccessMsg(result.message);
      await fetchCityOwners();
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'Failed to assign Hostel Owner.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleResendInvitation = async (inv: DelegationInvitationSummary) => {
    setInvitationActionId(inv.id);
    setError(null);
    setSuccessMsg(null);
    try {
      const token = (await getToken()) || '';
      const res = await delegationApi.resendOwnerInvitation(token, inv.id, effectiveRole);
      setSuccessMsg(res.message);
      await fetchInvitations();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to resend invitation.');
    } finally {
      setInvitationActionId(null);
    }
  };

  const handleConfirmRevokeInvitation = async () => {
    if (!revokeInvTarget) return;
    setInvitationActionId(revokeInvTarget.id);
    setError(null);
    setSuccessMsg(null);
    try {
      const token = (await getToken()) || '';
      const res = await delegationApi.revokeOwnerInvitation(
        token,
        revokeInvTarget.id,
        effectiveRole
      );
      setSuccessMsg(res.message);
      setRevokeInvTarget(null);
      await fetchInvitations();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to revoke invitation.');
      setRevokeInvTarget(null);
    } finally {
      setInvitationActionId(null);
    }
  };

  const handleConfirmRevokeOwner = async () => {
    if (!revokeOwnerTarget) return;
    setIsRevokingOwner(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const token = (await getToken()) || '';
      const res = await delegationApi.revokeHostelOwner(
        token,
        revokeOwnerTarget.userId,
        effectiveRole
      );
      setSuccessMsg(res.message);
      setRevokeOwnerTarget(null);
      await fetchCityOwners();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to revoke Hostel Owner access.');
      setRevokeOwnerTarget(null);
    } finally {
      setIsRevokingOwner(false);
    }
  };

  if (!isPlatformManager) {
    return (
      <Card variant="base" padding="lg" rounded="card" className="border-rose-200 bg-rose-50/40">
        <h2 className="text-base font-bold text-rose-900">Restricted Workspace</h2>
        <p className="text-sm text-rose-700 mt-1">
          Only active Platform Managers can access city-scoped Hostel Owner delegation.
        </p>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-slate-200/80 pb-4">
        <div>
          <div className="flex flex-wrap items-center gap-2 mb-1.5">
            <Badge variant="brand" dot>
              City Delegation
            </Badge>
            {authorizedCities.map((c) => (
              <Badge key={c} variant="neutral">
                {c}
              </Badge>
            ))}
          </div>
          <h1 className="text-xl font-bold text-slate-900">Hostel Owner Onboarding &amp; Directory</h1>
          <p className="text-xs text-slate-600 mt-0.5">
            Assign existing users or send Clerk invitations to onboard Hostel Owners strictly inside your assigned city scope.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              void fetchCityOwners();
              void fetchInvitations();
            }}
          >
            Refresh
          </Button>
          <Button variant="secondary" size="sm" onClick={() => openOnboardingModal('invite')}>
            + Invite New User
          </Button>
          <Button variant="primary" size="sm" onClick={() => openOnboardingModal('assign')}>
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
            <Button variant="secondary" size="sm" onClick={() => void fetchCityOwners()}>
              Retry
            </Button>
          </div>
        </Card>
      )}

      {/* Metrics Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
        <Card variant="base" padding="md" rounded="card">
          <span className="text-xs font-semibold text-slate-500">City Hostel Owners</span>
          <p className="text-2xl font-extrabold text-slate-900 mt-1">{total}</p>
        </Card>
        <Card variant="base" padding="md" rounded="card">
          <span className="text-xs font-semibold text-slate-500">Invitations Tracked</span>
          <p className="text-2xl font-extrabold text-slate-900 mt-1">{invTotal}</p>
        </Card>
        <Card variant="base" padding="md" rounded="card">
          <span className="text-xs font-semibold text-slate-500">Authorized Cities</span>
          <p className="text-2xl font-extrabold text-slate-900 mt-1">{authorizedCities.length}</p>
        </Card>
        <Card variant="base" padding="md" rounded="card">
          <span className="text-xs font-semibold text-slate-500">Hostels In Scope</span>
          <p className="text-2xl font-extrabold text-slate-900 mt-1">{cityProperties.length}</p>
        </Card>
      </div>

      {/* Tabs + Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('owners')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition ${
              activeTab === 'owners'
                ? 'bg-slate-900 text-white'
                : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            Hostel Owners ({total})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('invitations')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition ${
              activeTab === 'invitations'
                ? 'bg-slate-900 text-white'
                : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            Clerk Invitations ({invTotal})
          </button>
        </div>
      </div>

      <Card variant="base" padding="md" rounded="card">
        <div className="flex flex-col sm:flex-row gap-3">
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setPage(1);
              setSearch(e.target.value);
            }}
            placeholder={
              activeTab === 'owners'
                ? 'Search city owners by name, email, or phone...'
                : 'Search invitations by email or business name...'
            }
            className="flex-1 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
          {authorizedCities.length > 1 && (
            <select
              value={cityFilter}
              onChange={(e) => {
                setPage(1);
                setCityFilter(e.target.value);
              }}
              className="rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="">All Assigned Cities</option>
              {authorizedCities.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          )}
          {activeTab === 'invitations' && (
            <select
              value={invStatusFilter}
              onChange={(e) => setInvStatusFilter(e.target.value)}
              className="rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="">All Statuses</option>
              <option value="pending">Pending</option>
              <option value="accepted">Accepted</option>
              <option value="revoked">Revoked</option>
              <option value="expired">Expired</option>
              <option value="failed">Failed</option>
            </select>
          )}
        </div>
      </Card>

      {activeTab === 'owners' ? (
        <Card variant="base" padding="none" rounded="card" className="overflow-hidden">
          {loading ? (
            <div className="p-8 text-center text-sm text-slate-500">Loading city Hostel Owners...</div>
          ) : owners.length === 0 ? (
            <div className="p-8 text-center space-y-3">
              <p className="text-sm font-semibold text-slate-800">
                No Hostel Owners found in your assigned city scope yet.
              </p>
              <p className="text-xs text-slate-500">
                Assign an existing registered user or invite a new owner via Clerk.
              </p>
              <div className="flex justify-center gap-2">
                <Button variant="secondary" size="sm" onClick={() => openOnboardingModal('invite')}>
                  Invite New User
                </Button>
                <Button variant="primary" size="sm" onClick={() => openOnboardingModal('assign')}>
                  Assign Existing User
                </Button>
              </div>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    <th className="py-3 px-4">Owner</th>
                    <th className="py-3 px-4">Business &amp; City</th>
                    <th className="py-3 px-4">Hostels</th>
                    <th className="py-3 px-4">Wardens</th>
                    <th className="py-3 px-4">Onboarding</th>
                    <th className="py-3 px-4">Assigned</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {owners.map((owner) => (
                    <tr key={owner.userId} className="hover:bg-slate-50/60">
                      <td className="py-3.5 px-4">
                        <div className="font-semibold text-slate-900">{owner.displayName}</div>
                        <div className="text-xs text-slate-500">{owner.email}</div>
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="font-medium text-slate-800">
                          {owner.ownerProfile?.businessName || 'Profile Pending'}
                        </div>
                        <div className="text-xs text-slate-500">
                          {owner.ownerProfile?.city || authorizedCities.join(', ')}
                        </div>
                      </td>
                      <td className="py-3.5 px-4">
                        {owner.properties.length === 0 ? (
                          <span className="text-xs text-slate-400">No properties yet</span>
                        ) : (
                          <div className="flex flex-wrap gap-1.5">
                            {owner.properties.map((p) => (
                              <Badge key={p.id} variant="neutral">
                                {p.name}
                              </Badge>
                            ))}
                          </div>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-xs font-bold text-slate-700">
                        {owner.wardenCount ?? 0}
                      </td>
                      <td className="py-3.5 px-4">
                        <Badge
                          variant={
                            owner.ownerProfile?.verificationStatus === 'verified'
                              ? 'lime'
                              : owner.ownerProfile?.verificationStatus === 'rejected'
                              ? 'neutral'
                              : 'brand'
                          }
                        >
                          {(owner.ownerProfile?.verificationStatus || 'pending').toUpperCase()}
                        </Badge>
                      </td>
                      <td className="py-3.5 px-4 text-xs text-slate-500">
                        {owner.assignedAt ? formatDate(owner.assignedAt) : '—'}
                      </td>
                      <td className="py-3.5 px-4 text-right space-x-2 whitespace-nowrap">
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => setDetailOwner(owner)}
                        >
                          Details
                        </Button>
                        <button
                          type="button"
                          onClick={() => setRevokeOwnerTarget(owner)}
                          className="text-xs font-semibold text-rose-700 hover:bg-rose-50 px-2.5 py-1.5 rounded-lg transition"
                        >
                          Revoke
                        </button>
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
      ) : (
        <Card variant="base" padding="none" rounded="card" className="overflow-hidden">
          {loadingInvitations ? (
            <div className="p-8 text-center text-sm text-slate-500">Loading invitations...</div>
          ) : invitations.length === 0 ? (
            <div className="p-8 text-center space-y-3">
              <p className="text-sm font-semibold text-slate-800">No Clerk invitations found.</p>
              <Button variant="primary" size="sm" onClick={() => openOnboardingModal('invite')}>
                Send First Hostel Owner Invitation
              </Button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    <th className="py-3 px-4">Invited Email</th>
                    <th className="py-3 px-4">City</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Expires</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {invitations.map((inv) => (
                    <tr key={inv.id} className="hover:bg-slate-50/60">
                      <td className="py-3.5 px-4">
                        <div className="font-semibold text-slate-900">{inv.email}</div>
                        {inv.businessName && (
                          <div className="text-xs text-slate-500">{inv.businessName}</div>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-xs text-slate-700">{inv.city || '—'}</td>
                      <td className="py-3.5 px-4">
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
                      </td>
                      <td className="py-3.5 px-4 text-xs text-slate-500">
                        {formatDate(inv.expiresAt)}
                      </td>
                      <td className="py-3.5 px-4 text-right space-x-2 whitespace-nowrap">
                        {(inv.status === 'pending' ||
                          inv.status === 'expired' ||
                          inv.status === 'failed') && (
                          <Button
                            variant="secondary"
                            size="sm"
                            disabled={invitationActionId === inv.id}
                            onClick={() => void handleResendInvitation(inv)}
                          >
                            {invitationActionId === inv.id ? 'Sending...' : 'Resend'}
                          </Button>
                        )}
                        {inv.status === 'pending' && (
                          <button
                            type="button"
                            disabled={invitationActionId === inv.id}
                            onClick={() => setRevokeInvTarget(inv)}
                            className="text-xs font-semibold text-rose-700 hover:bg-rose-50 px-2.5 py-1.5 rounded-lg transition"
                          >
                            Revoke
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {/* Onboarding Modal (Assign Existing User or Invite New User via Clerk) */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white border border-slate-200 shadow-xl overflow-hidden max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  {onboardingMode === 'assign'
                    ? 'Assign Existing User as Hostel Owner'
                    : 'Invite New Hostel Owner via Clerk'}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Scoped to authorized city: {authorizedCities.join(', ')}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="text-slate-400 hover:text-slate-700 text-lg font-bold"
                aria-label="Close modal"
              >
                ×
              </button>
            </div>

            <form onSubmit={(e) => void handleModalSubmit(e)} className="p-6 space-y-4">
              {/* Workflow Switcher */}
              <div className="flex gap-2 border-b border-slate-100 pb-3">
                <button
                  type="button"
                  onClick={() => {
                    setOnboardingMode('assign');
                    setModalError(null);
                    void loadCandidates(candidateSearch);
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
                  Invite New User (Clerk)
                </button>
              </div>

              {modalError && (
                <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
                  {modalError}
                </div>
              )}

              {onboardingMode === 'assign' ? (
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
                      Search Users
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
                      Direct Email Lookup
                    </button>
                  </div>

                  {lookupMode === 'select' ? (
                    <div className="space-y-2">
                      <label className="block text-xs font-semibold text-slate-700">
                        Search &amp; Select Registered User
                      </label>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={candidateSearch}
                          onChange={(e) => setCandidateSearch(e.target.value)}
                          placeholder="Filter candidates by name or email..."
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
                          {loadingCandidates ? 'Loading users...' : '-- Select a registered user --'}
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
                          placeholder="e.g. owner.candidate@example.com"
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
                                Current Role: {lookupResult.candidate.currentRoleName} • Status:{' '}
                                {lookupResult.candidate.status}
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
                                Switch to Invite New User →
                              </Button>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </>
              ) : (
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-slate-700">
                    New Owner Email Address *
                  </label>
                  <input
                    type="email"
                    required
                    value={inviteEmail}
                    onChange={(e) => setInviteEmail(e.target.value)}
                    placeholder="e.g. new.owner@example.com"
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                  <p className="text-[11px] text-slate-500">
                    Clerk will send an invitation email. The Hostel Owner role is granted only after the recipient accepts and verifies their email.
                  </p>
                </div>
              )}

              {/* City */}
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700">
                  Authorized City *
                </label>
                <select
                  value={selectedCity}
                  onChange={(e) => {
                    setSelectedCity(e.target.value);
                    setSelectedPropertyId('');
                  }}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  {authorizedCities.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              {/* Optional Hostel Linking */}
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700">
                  Associate Existing Hostel in {selectedCity || 'City'} (Optional)
                </label>
                <select
                  value={selectedPropertyId}
                  onChange={(e) => setSelectedPropertyId(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="">-- No existing hostel (owner can create new hostels) --</option>
                  {propertiesForSelectedCity.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} — {p.city} ({p.verificationStatus})
                    </option>
                  ))}
                </select>
              </div>

              {/* Business Name */}
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700">
                  Business / Hostel Group Name (Optional)
                </label>
                <input
                  type="text"
                  value={businessName}
                  onChange={(e) => setBusinessName(e.target.value)}
                  placeholder="e.g. Koramangala Student Residences"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              {/* Reason */}
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700">
                  Onboarding Note / Audit Reason (Optional)
                </label>
                <input
                  type="text"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="e.g. Verified commercial hostel partner"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={isSubmitting}
                  onClick={() => setShowModal(false)}
                >
                  Cancel
                </Button>
                <Button type="submit" variant="primary" size="sm" disabled={isSubmitting}>
                  {isSubmitting
                    ? onboardingMode === 'invite'
                      ? 'Sending Invitation...'
                      : 'Assigning Role...'
                    : onboardingMode === 'invite'
                    ? 'Send Clerk Invitation'
                    : 'Assign Hostel Owner'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Owner Details Modal */}
      {detailOwner && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white border border-slate-200 shadow-xl p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h2 className="text-base font-bold text-slate-900">{detailOwner.displayName}</h2>
              <button
                type="button"
                onClick={() => setDetailOwner(null)}
                className="text-slate-400 hover:text-slate-700 font-bold"
              >
                ×
              </button>
            </div>
            <div className="space-y-2 text-xs text-slate-700">
              <div>
                <span className="font-semibold text-slate-500">Email:</span> {detailOwner.email}
              </div>
              <div>
                <span className="font-semibold text-slate-500">Business:</span>{' '}
                {detailOwner.ownerProfile?.businessName || 'Profile Pending'}
              </div>
              <div>
                <span className="font-semibold text-slate-500">City:</span>{' '}
                {detailOwner.ownerProfile?.city || '—'}
              </div>
              <div>
                <span className="font-semibold text-slate-500">Active Wardens:</span>{' '}
                {detailOwner.wardenCount ?? 0}
              </div>
              <div>
                <span className="font-semibold text-slate-500">KYC Status:</span>{' '}
                {(detailOwner.ownerProfile?.verificationStatus || 'pending').toUpperCase()}
              </div>
              <div>
                <span className="font-semibold text-slate-500">Properties ({detailOwner.properties.length}):</span>
                <div className="mt-1 flex flex-wrap gap-1.5">
                  {detailOwner.properties.length === 0 ? (
                    <span className="text-slate-400">None assigned</span>
                  ) : (
                    detailOwner.properties.map((p) => (
                      <Badge key={p.id} variant="neutral">
                        {p.name} ({p.verificationStatus})
                      </Badge>
                    ))
                  )}
                </div>
              </div>
            </div>
            <div className="flex justify-end pt-2 border-t border-slate-100">
              <Button variant="secondary" size="sm" onClick={() => setDetailOwner(null)}>
                Close
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Revoke Hostel Owner Confirmation */}
      {revokeOwnerTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white border border-slate-200 shadow-xl p-6 space-y-4">
            <h2 className="text-base font-bold text-slate-900">Revoke Hostel Owner Access</h2>
            <p className="text-xs text-slate-600 leading-relaxed">
              Revoke Hostel Owner delegation for <strong>{revokeOwnerTarget.displayName}</strong> (
              {revokeOwnerTarget.email})? This reverts their role to Student / Tenant. Owners with active properties cannot be revoked until properties are transferred or removed.
            </p>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <Button
                variant="secondary"
                size="sm"
                disabled={isRevokingOwner}
                onClick={() => setRevokeOwnerTarget(null)}
              >
                Cancel
              </Button>
              <button
                type="button"
                disabled={isRevokingOwner}
                onClick={() => void handleConfirmRevokeOwner()}
                className="text-xs font-semibold px-4 py-2 rounded-full bg-rose-600 hover:bg-rose-700 text-white disabled:opacity-50"
              >
                {isRevokingOwner ? 'Revoking...' : 'Confirm Revoke'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Revoke Invitation Confirmation */}
      {revokeInvTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white border border-slate-200 shadow-xl p-6 space-y-4">
            <h2 className="text-base font-bold text-slate-900">Revoke Clerk Invitation</h2>
            <p className="text-xs text-slate-600 leading-relaxed">
              Revoke the pending Hostel Owner invitation for <strong>{revokeInvTarget.email}</strong>? They will no longer be able to accept this invitation.
            </p>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <Button
                variant="secondary"
                size="sm"
                disabled={invitationActionId === revokeInvTarget.id}
                onClick={() => setRevokeInvTarget(null)}
              >
                Cancel
              </Button>
              <button
                type="button"
                disabled={invitationActionId === revokeInvTarget.id}
                onClick={() => void handleConfirmRevokeInvitation()}
                className="text-xs font-semibold px-4 py-2 rounded-full bg-rose-600 hover:bg-rose-700 text-white disabled:opacity-50"
              >
                {invitationActionId === revokeInvTarget.id ? 'Revoking...' : 'Confirm Revoke'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
