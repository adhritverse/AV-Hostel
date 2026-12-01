'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useAuth } from '@clerk/nextjs';
import { usePermissions } from '@/hooks/usePermissions';
import { useWorkspace } from '@/hooks/useWorkspace';
import { delegationApi } from '@/lib/delegation-api';
import {
  DelegatedOwnerSummary,
  DelegationCandidate,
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

  const [owners, setOwners] = useState<DelegatedOwnerSummary[]>([]);
  const [authorizedCities, setAuthorizedCities] = useState<string[]>([]);
  const [cityProperties, setCityProperties] = useState<ScopedPropertyOption[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  const [search, setSearch] = useState('');
  const [cityFilter, setCityFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Assign Hostel Owner Modal
  const [showModal, setShowModal] = useState(false);
  const [candidates, setCandidates] = useState<DelegationCandidate[]>([]);
  const [candidateSearch, setCandidateSearch] = useState('');
  const [loadingCandidates, setLoadingCandidates] = useState(false);
  const [lookupMode, setLookupMode] = useState<'select' | 'email'>('select');
  const [selectedUserId, setSelectedUserId] = useState('');
  const [lookupEmail, setLookupEmail] = useState('');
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

  useEffect(() => {
    void fetchCityOwners();
  }, [fetchCityOwners]);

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

  const openAssignModal = () => {
    setModalError(null);
    setSuccessMsg(null);
    setLookupMode('select');
    setSelectedUserId('');
    setLookupEmail('');
    setSelectedCity(authorizedCities[0] || '');
    setSelectedPropertyId('');
    setBusinessName('');
    setReason('');
    setCandidateSearch('');
    setShowModal(true);
    void loadCandidates();
  };

  const propertiesForSelectedCity = useMemo(() => {
    if (!selectedCity) return cityProperties;
    const norm = selectedCity.trim().toLowerCase();
    return cityProperties.filter((p) => p.city.trim().toLowerCase() === norm);
  }, [cityProperties, selectedCity]);

  const handleAssignSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    setModalError(null);
    if (lookupMode === 'select' && !selectedUserId) {
      setModalError('Please select a registered user to assign as Hostel Owner.');
      return;
    }
    if (lookupMode === 'email' && !lookupEmail.trim()) {
      setModalError('Please enter the user’s registered email address.');
      return;
    }
    if (!selectedCity) {
      setModalError('Please select an authorized city within your scope.');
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
          <h1 className="text-xl font-bold text-slate-900">Hostel Owner Delegation</h1>
          <p className="text-xs text-slate-600 mt-0.5">
            Assign the Hostel Owner role to registered users and link hostels strictly inside your assigned city scope.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="secondary" size="sm" onClick={() => void fetchCityOwners()}>
            Refresh
          </Button>
          <Button variant="primary" size="sm" onClick={openAssignModal}>
            + Assign Hostel Owner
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
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card variant="base" padding="md" rounded="card">
          <span className="text-xs font-semibold text-slate-500">City Hostel Owners</span>
          <p className="text-2xl font-extrabold text-slate-900 mt-1">{total}</p>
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

      {/* Filter Bar */}
      <Card variant="base" padding="md" rounded="card">
        <div className="flex flex-col sm:flex-row gap-3">
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setPage(1);
              setSearch(e.target.value);
            }}
            placeholder="Search city owners by name, email, or phone..."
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
        </div>
      </Card>

      {/* City Owners Table */}
      <Card variant="base" padding="none" rounded="card" className="overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">Loading city Hostel Owners...</div>
        ) : owners.length === 0 ? (
          <div className="p-8 text-center space-y-3">
            <p className="text-sm font-semibold text-slate-800">
              No Hostel Owners found in your assigned city scope yet.
            </p>
            <p className="text-xs text-slate-500">
              Use &ldquo;Assign Hostel Owner&rdquo; to delegate Hostel Owner privileges to a registered user.
            </p>
            <div>
              <Button variant="primary" size="sm" onClick={openAssignModal}>
                Assign First Hostel Owner
              </Button>
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <th className="py-3 px-4">Owner</th>
                  <th className="py-3 px-4">Business & City</th>
                  <th className="py-3 px-4">Hostels in Scope</th>
                  <th className="py-3 px-4">KYC Status</th>
                  <th className="py-3 px-4">Assigned</th>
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
                              {p.name} ({p.city})
                            </Badge>
                          ))}
                        </div>
                      )}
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

      {/* Assign Hostel Owner Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white border border-slate-200 shadow-xl overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div>
                <h2 className="text-base font-bold text-slate-900">Assign Hostel Owner</h2>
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

            <form onSubmit={(e) => void handleAssignSubmit(e)} className="p-6 space-y-4">
              {modalError && (
                <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
                  {modalError}
                </div>
              )}

              {/* User Selection Mode */}
              <div className="flex gap-2 border-b border-slate-100 pb-3">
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
                    Search & Select Registered User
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
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-slate-700">
                    Registered User Email Address
                  </label>
                  <input
                    type="email"
                    value={lookupEmail}
                    onChange={(e) => setLookupEmail(e.target.value)}
                    placeholder="e.g. owner.candidate@example.com"
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              )}

              {/* City */}
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700">
                  Authorized City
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
                  {isSubmitting ? 'Assigning Role...' : 'Assign Hostel Owner'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
