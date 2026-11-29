'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from '@clerk/nextjs';
import { AppShell } from '../../../components/shell/AppShell';
import { useWorkspace } from '../../../hooks/useWorkspace';
import { usePermissions } from '../../../hooks/usePermissions';
import { adminApi } from '../../../lib/admin-api';
import { PlatformManagerSummary, AdminUserListItem } from '../../../types/admin';
import { Card } from '../../../design-system/Card';
import { Badge } from '../../../design-system/Badge';
import { Button } from '../../../design-system/Button';
import { formatDate } from '../../../lib/format';

const AVAILABLE_PERMISSIONS = [
  { key: 'property.verification.approve', label: 'Property Listing Verifications & Approvals' },
  { key: 'property.verification.reject', label: 'Property Listing Rejections & Feedback' },
  { key: 'property.verification.view', label: 'View City/Assigned Property Submissions' },
  { key: 'owner.onboarding.manage', label: 'Owner KYC & Commercial Onboarding Review' },
  { key: 'operations.complaint.manage', label: 'Municipal Complaints & Issue Triage' },
  { key: 'report.metric.view', label: 'Operational Metrics & Analytics View' },
  { key: 'audit.log.view', label: 'City Operational Audit Log Inspection' },
];

export default function PlatformManagersPage() {
  const { getToken } = useAuth();
  const { isSuperAdmin } = usePermissions();

  const [managers, setManagers] = useState<PlatformManagerSummary[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [currentPage, setCurrentPage] = useState(1);
  const [cityFilter, setCityFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState<'active' | 'suspended' | 'pending' | ''>('');
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  // Delegation Modal State
  const [showModal, setShowModal] = useState(false);
  const [registeredUsers, setRegisteredUsers] = useState<AdminUserListItem[]>([]);
  const [selectedUserId, setSelectedUserId] = useState<string>('');
  const [isLoadingUsers, setIsLoadingUsers] = useState(false);
  const [formEmail, setFormEmail] = useState('');
  const [formDisplayName, setFormDisplayName] = useState('');
  const [formPhone, setFormPhone] = useState('');
  const [formClerkId, setFormClerkId] = useState('');
  const [formScopeType, setFormScopeType] = useState<'assigned_city' | 'assigned_property'>('assigned_city');
  const [formCities, setFormCities] = useState('Bengaluru');
  const [formProperties, setFormProperties] = useState('');
  const [selectedPermissions, setSelectedPermissions] = useState<string[]>([
    'property.verification.approve',
    'property.verification.reject',
    'owner.onboarding.manage',
    'operations.complaint.manage',
  ]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const loadRegisteredUsers = useCallback(async () => {
    setIsLoadingUsers(true);
    try {
      const token = await getToken();
      if (!token) return;
      const res = await adminApi.listUsers(token, { limit: 100 });
      setRegisteredUsers(res.users);
    } catch {
      // Non-blocking
    } finally {
      setIsLoadingUsers(false);
    }
  }, [getToken]);

  const fetchManagers = useCallback(async () => {
    if (!isSuperAdmin) return;
    setIsLoading(true);
    setError(null);
    try {
      const token = await getToken();
      if (!token) throw new Error('Authentication session required.');

      const res = await adminApi.listPlatformManagers(token, {
        page: currentPage,
        limit: 15,
        city: cityFilter.trim() || undefined,
        status: statusFilter || undefined,
      });

      setManagers(res.managers);
      setTotal(res.pagination.total);
      setTotalPages(res.pagination.totalPages);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to retrieve platform managers.');
    } finally {
      setIsLoading(false);
    }
  }, [getToken, isSuperAdmin, currentPage, cityFilter, statusFilter]);

  useEffect(() => {
    void fetchManagers();
    void loadRegisteredUsers();
  }, [fetchManagers, loadRegisteredUsers]);

  const handleSelectUser = (userId: string) => {
    setSelectedUserId(userId);
    if (!userId) {
      setFormEmail('');
      setFormDisplayName('');
      setFormPhone('');
      setFormClerkId('');
      return;
    }
    const found = registeredUsers.find((u) => u.id === userId);
    if (found) {
      setFormEmail(found.email);
      setFormDisplayName(found.displayName);
      setFormPhone(found.phone || '');
      setFormClerkId(found.clerkUserId || '');
    }
  };

  const handleTogglePermission = (key: string) => {
    setSelectedPermissions((prev) =>
      prev.includes(key) ? prev.filter((p) => p !== key) : [...prev, key]
    );
  };

  const handleCreateManager = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formEmail.trim() || !formDisplayName.trim()) {
      alert('Please fill out Email and Name.');
      return;
    }

    const citiesList = formCities
      .split(',')
      .map((c) => c.trim())
      .filter(Boolean);

    const propertiesList = formProperties
      .split(',')
      .map((p) => p.trim())
      .filter(Boolean);

    if (formScopeType === 'assigned_city' && citiesList.length === 0) {
      alert('At least one assigned city is required for city scope.');
      return;
    }

    if (formScopeType === 'assigned_property' && propertiesList.length === 0) {
      alert('At least one assigned property ID is required for property scope.');
      return;
    }

    setIsSubmitting(true);
    setActionSuccess(null);
    setError(null);

    try {
      const token = await getToken();
      if (!token) throw new Error('Authentication session required.');

      const grants = selectedPermissions.map((permKey) => ({
        permissionKey: permKey,
        effect: 'allow' as const,
      }));

      await adminApi.createPlatformManager(token, {
        email: formEmail.trim().toLowerCase(),
        displayName: formDisplayName.trim(),
        phone: formPhone.trim() || undefined,
        clerkUserId: formClerkId.trim() || undefined,
        scopeType: formScopeType,
        assignedCities: formScopeType === 'assigned_city' ? citiesList : undefined,
        assignedProperties: formScopeType === 'assigned_property' ? propertiesList : undefined,
        permissions: grants,
      });

      const scopeDesc = formScopeType === 'assigned_city' ? citiesList.join(', ') : `${propertiesList.length} properties`;
      setActionSuccess(`Successfully delegated Platform Manager "${formDisplayName}" for ${scopeDesc}.`);
      setShowModal(false);
      setSelectedUserId('');
      setFormEmail('');
      setFormDisplayName('');
      setFormPhone('');
      setFormClerkId('');
      setFormCities('Bengaluru');
      setFormProperties('');
      setFormScopeType('assigned_city');
      await fetchManagers();
      await loadRegisteredUsers();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delegate platform manager.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleToggleActive = async (m: PlatformManagerSummary) => {
    const nextIsActive = !m.assignment.isActive;
    const actionLabel = nextIsActive ? 'activate' : 'deactivate';

    if (!window.confirm(`Are you sure you want to ${actionLabel} delegated access for "${m.displayName}"?`)) {
      return;
    }

    setUpdatingId(m.id);
    setActionSuccess(null);
    setError(null);

    try {
      const token = await getToken();
      if (!token) throw new Error('Authentication session required.');

      await adminApi.updatePlatformManager(token, m.id, {
        isActive: nextIsActive,
      });

      setActionSuccess(`Platform Manager "${m.displayName}" status updated.`);
      await fetchManagers();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update manager status.');
    } finally {
      setUpdatingId(null);
    }
  };

  if (!isSuperAdmin) {
    return (
      <AppShell>
        <Card variant="base" padding="lg" rounded="card" className="text-center py-12 space-y-4">
          <span className="text-4xl block">🛡️</span>
          <h2 className="text-xl font-bold text-[#102A43]">Super Admin Restricted Area</h2>
          <p className="text-xs text-[#64748B] max-w-md mx-auto">
            Delegating platform managers and municipal scope governance requires an active Super Admin role with platform_all scope.
          </p>
          <div className="pt-2">
            <Button href="/workspace" variant="primary" size="sm">
              Return to Workspace
            </Button>
          </div>
        </Card>
      </AppShell>
    );
  }

  return (
    <AppShell>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 mb-1.5">
              <Badge variant="navy">Governance & Scopes</Badge>
              <span className="text-xs text-[#64748B] font-mono">Scope: platform_all</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[#102A43] tracking-tight">
              Platform Managers & Municipal Scopes
            </h1>
            <p className="text-xs sm:text-sm text-[#172B4D]">
              Delegate city-level authority scopes, KYC audit review, and localized property verification permissions.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <Button onClick={() => setShowModal(true)} variant="primary" size="md">
              + Delegate Platform Manager
            </Button>
          </div>
        </div>

        {/* Feedback Banners */}
        {actionSuccess && (
          <div className="p-4 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs rounded-xl flex items-center justify-between">
            <span>✅ {actionSuccess}</span>
            <button onClick={() => setActionSuccess(null)} className="font-bold text-sm">✕</button>
          </div>
        )}
        {error && (
          <div className="p-4 bg-rose-50 border border-rose-200 text-rose-800 text-xs rounded-xl flex items-center justify-between">
            <span>⚠️ {error}</span>
            <button onClick={() => setError(null)} className="font-bold text-sm">✕</button>
          </div>
        )}

        {/* Filters */}
        <Card variant="tint" padding="md" rounded="card">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="filter-city" className="block text-[11px] font-bold uppercase tracking-wider text-[#102A43] mb-1">
                Filter by Assigned City
              </label>
              <input
                id="filter-city"
                type="text"
                value={cityFilter}
                onChange={(e) => {
                  setCityFilter(e.target.value);
                  setCurrentPage(1);
                }}
                placeholder="e.g. Bengaluru, Kota, Delhi..."
                className="w-full px-3.5 py-2 text-xs rounded-lg border border-[#E2E8F0] bg-white text-[#102A43] focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
              />
            </div>
            <div>
              <label htmlFor="filter-status" className="block text-[11px] font-bold uppercase tracking-wider text-[#102A43] mb-1">
                Account Status
              </label>
              <select
                id="filter-status"
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value as any);
                  setCurrentPage(1);
                }}
                className="w-full px-3.5 py-2 text-xs rounded-lg border border-[#E2E8F0] bg-white text-[#102A43] focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
              >
                <option value="">All Statuses</option>
                <option value="active">Active</option>
                <option value="suspended">Suspended</option>
                <option value="pending">Pending</option>
              </select>
            </div>
          </div>
        </Card>

        {/* Managers Table */}
        <Card variant="base" padding="none" rounded="card" className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-[#172B4D]">
              <thead className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[11px] font-bold text-[#102A43] uppercase tracking-wider">
                <tr>
                  <th className="py-3 px-4">Manager Identity</th>
                  <th className="py-3 px-4">Assigned Cities</th>
                  <th className="py-3 px-4">Granted Permissions</th>
                  <th className="py-3 px-4">Assignment Status</th>
                  <th className="py-3 px-4">Created</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {isLoading ? (
                  <tr>
                    <td colSpan={6} className="py-12 text-center text-[#64748B]">
                      <div className="w-8 h-8 border-3 border-[#2563EB] border-t-transparent rounded-full animate-spin mx-auto mb-2" />
                      Loading Platform Managers...
                    </td>
                  </tr>
                ) : managers.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-12 text-center text-[#64748B] space-y-2">
                      <div className="w-10 h-10 mx-auto text-[#64748B]">
                        <svg className="w-full h-full" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75}>
                          <path strokeLinecap="round" strokeLinejoin="round" d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
                        </svg>
                      </div>
                      <p className="font-semibold text-[#102A43]">No Platform Managers Delegated</p>
                      <p className="text-xs">No Platform Managers have been assigned to municipal city or property scopes yet.</p>
                      <div className="pt-2">
                        <Button onClick={() => setShowModal(true)} variant="primary" size="sm">
                          + Delegate First Manager
                        </Button>
                      </div>
                    </td>
                  </tr>
                ) : (
                  managers.map((m) => (
                    <tr key={m.id} className="hover:bg-[#F8FAFC]/60 transition-colors">
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-3">
                          <div className="w-8 h-8 rounded-full bg-[#EFF6FF] text-[#2563EB] font-bold flex items-center justify-center shrink-0 border border-[#E2E8F0]">
                            {m.displayName.charAt(0).toUpperCase()}
                          </div>
                          <div>
                            <span className="font-bold text-[#102A43] block">{m.displayName}</span>
                            <span className="text-[11px] text-[#64748B] font-mono block">{m.email}</span>
                          </div>
                        </div>
                      </td>

                      <td className="py-3 px-4">
                        <div className="flex flex-wrap gap-1">
                          <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded uppercase tracking-wider ${
                            m.assignment.scopeType === 'assigned_property'
                              ? 'bg-purple-50 text-purple-700 border border-purple-200'
                              : 'bg-blue-50 text-blue-700 border border-blue-200'
                          }`}>
                            {m.assignment.scopeType === 'assigned_property' ? 'Prop Scope' : 'City Scope'}
                          </span>
                          {m.assignment.scopeIds.map((item) => (
                            <span
                              key={item}
                              className="text-[10px] font-medium px-2 py-0.5 rounded bg-[#F8FAFC] text-[#102A43] border border-[#E2E8F0] font-mono"
                            >
                              {item.length > 16 ? `${item.slice(0, 6)}...${item.slice(-4)}` : item}
                            </span>
                          ))}
                        </div>
                      </td>

                      <td className="py-3 px-4">
                        <span className="text-[11px] font-semibold text-[#102A43]">
                          {m.permissions?.length || 0} explicit grants
                        </span>
                        <div className="text-[10px] text-[#64748B] truncate max-w-xs">
                          {m.permissions?.map((p) => p.permissionKey.split('.').pop()).join(', ')}
                        </div>
                      </td>

                      <td className="py-3 px-4">
                        <span
                          className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full capitalize ${
                            m.assignment.isActive
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : 'bg-rose-50 text-rose-700 border border-rose-200'
                          }`}
                        >
                          {m.assignment.isActive ? 'Active' : 'Inactive'}
                        </span>
                      </td>

                      <td className="py-3 px-4 text-[11px] text-[#64748B]">
                        {formatDate(m.createdAt)}
                      </td>

                      <td className="py-3 px-4 text-right">
                        <Button
                          onClick={() => handleToggleActive(m)}
                          disabled={updatingId === m.id}
                          variant={m.assignment.isActive ? 'outline' : 'primary'}
                          size="sm"
                        >
                          {updatingId === m.id
                            ? 'Saving...'
                            : m.assignment.isActive
                            ? 'Deactivate'
                            : 'Activate'}
                        </Button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="p-4 border-t border-[#E2E8F0] bg-white flex items-center justify-between text-xs text-[#64748B]">
              <span>
                Page <strong className="text-[#102A43]">{currentPage}</strong> of{' '}
                <strong className="text-[#102A43]">{totalPages}</strong> ({total} total managers)
              </span>
              <div className="flex items-center gap-2">
                <Button
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  disabled={currentPage <= 1 || isLoading}
                  variant="outline"
                  size="sm"
                >
                  ← Previous
                </Button>
                <Button
                  onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                  disabled={currentPage >= totalPages || isLoading}
                  variant="outline"
                  size="sm"
                >
                  Next →
                </Button>
              </div>
            </div>
          )}
        </Card>

        {/* Delegate Modal */}
        {showModal && (
          <div className="fixed inset-0 z-50 bg-[#102A43]/40 backdrop-blur-xs flex items-center justify-center p-4">
            <Card variant="base" padding="lg" rounded="card" className="w-full max-w-lg space-y-5">
              <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
                <h3 className="text-base font-bold text-[#102A43]">
                  Delegate New Platform Manager
                </h3>
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="text-gray-400 hover:text-gray-600 font-bold"
                >
                  ✕
                </button>
              </div>

              <form onSubmit={handleCreateManager} className="space-y-4 text-xs">
                {/* Registered User Quick Selector */}
                <div className="bg-[#EFF6FF] p-3.5 rounded-xl border border-[#E2E8F0] space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label htmlFor="registered-user-select" className="block text-[11px] font-bold uppercase tracking-wider text-[#2563EB]">
                      Choose from Registered Users
                    </label>
                    {isLoadingUsers && (
                      <span className="text-[10px] text-[#64748B] animate-pulse">
                        Loading accounts...
                      </span>
                    )}
                  </div>
                  <select
                    id="registered-user-select"
                    value={selectedUserId}
                    onChange={(e) => handleSelectUser(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-lg border border-[#E2E8F0] bg-white text-[#102A43] focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                  >
                    <option value="">-- Select an existing user (or type manually below) --</option>
                    {registeredUsers.map((u) => {
                      const isAlreadyManager = managers.some(
                        (m) => m.email.toLowerCase() === u.email.toLowerCase() && m.assignment.isActive
                      );
                      return (
                        <option key={u.id} value={u.id} disabled={isAlreadyManager}>
                          {u.displayName} ({u.email}) {isAlreadyManager ? '— [Active Manager]' : ''}
                        </option>
                      );
                    })}
                  </select>
                  <p className="text-[10px] text-[#64748B]">
                    Selecting a registered user auto-populates their email, name, phone, and Clerk account link.
                  </p>
                </div>

                <div>
                  <label htmlFor="form-email" className="block text-[11px] font-bold uppercase tracking-wider text-[#102A43] mb-1">
                    Email Address *
                  </label>
                  <input
                    id="form-email"
                    type="email"
                    required
                    value={formEmail}
                    onChange={(e) => setFormEmail(e.target.value)}
                    placeholder="pm.bengaluru@avhostel.internal"
                    className="w-full px-3.5 py-2 rounded-lg border border-[#E2E8F0] text-[#102A43] focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                  />
                </div>

                <div>
                  <label htmlFor="form-display-name" className="block text-[11px] font-bold uppercase tracking-wider text-[#102A43] mb-1">
                    Full Name *
                  </label>
                  <input
                    id="form-display-name"
                    type="text"
                    required
                    value={formDisplayName}
                    onChange={(e) => setFormDisplayName(e.target.value)}
                    placeholder="e.g. Ramesh Kumar"
                    className="w-full px-3.5 py-2 rounded-lg border border-[#E2E8F0] text-[#102A43] focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                  />
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="form-phone" className="block text-[11px] font-bold uppercase tracking-wider text-[#102A43] mb-1">
                      Phone Number
                    </label>
                    <input
                      id="form-phone"
                      type="text"
                      value={formPhone}
                      onChange={(e) => setFormPhone(e.target.value)}
                      placeholder="+919876543210"
                      className="w-full px-3.5 py-2 rounded-lg border border-[#E2E8F0] text-[#102A43] focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                    />
                  </div>
                  <div>
                    <label htmlFor="form-clerk-id" className="block text-[11px] font-bold uppercase tracking-wider text-[#102A43] mb-1">
                      Clerk User ID (Optional)
                    </label>
                    <input
                      id="form-clerk-id"
                      type="text"
                      value={formClerkId}
                      onChange={(e) => setFormClerkId(e.target.value)}
                      placeholder="user_..."
                      className="w-full px-3.5 py-2 rounded-lg border border-[#E2E8F0] text-[#102A43] focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-[#102A43] mb-1.5">
                    Authority Scope Mode (SRS §5.3)
                  </label>
                  <div className="flex gap-4">
                    <label className="flex items-center gap-2 cursor-pointer text-xs text-[#102A43]">
                      <input
                        type="radio"
                        name="scopeType"
                        value="assigned_city"
                        checked={formScopeType === 'assigned_city'}
                        onChange={() => setFormScopeType('assigned_city')}
                        className="text-[#2563EB] focus:ring-[#2563EB]"
                      />
                      <span>City-level Delegation (Municipal)</span>
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer text-xs text-[#102A43]">
                      <input
                        type="radio"
                        name="scopeType"
                        value="assigned_property"
                        checked={formScopeType === 'assigned_property'}
                        onChange={() => setFormScopeType('assigned_property')}
                        className="text-[#2563EB] focus:ring-[#2563EB]"
                      />
                      <span>Property-specific Delegation</span>
                    </label>
                  </div>
                </div>

                {formScopeType === 'assigned_city' ? (
                  <div>
                    <label htmlFor="form-cities" className="block text-[11px] font-bold uppercase tracking-wider text-[#102A43] mb-1">
                      Assigned Cities (Comma-separated) *
                    </label>
                    <input
                      id="form-cities"
                      type="text"
                      required
                      value={formCities}
                      onChange={(e) => setFormCities(e.target.value)}
                      placeholder="Bengaluru, Pune, Kota"
                      className="w-full px-3.5 py-2 rounded-lg border border-[#E2E8F0] text-[#102A43] focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                    />
                    <span className="text-[10px] text-[#64748B] mt-1 block">
                      Manager will be strictly scoped to properties and verification queues in these cities.
                    </span>
                  </div>
                ) : (
                  <div>
                    <label htmlFor="form-properties" className="block text-[11px] font-bold uppercase tracking-wider text-[#102A43] mb-1">
                      Assigned Property IDs (Comma-separated ObjectId) *
                    </label>
                    <input
                      id="form-properties"
                      type="text"
                      required
                      value={formProperties}
                      onChange={(e) => setFormProperties(e.target.value)}
                      placeholder="6655a1b2c3d4e5f6a7b8c9d0, 6655a1b2c3d4e5f6a7b8c9d1"
                      className="w-full px-3.5 py-2 rounded-lg border border-[#E2E8F0] text-[#102A43] focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                    />
                    <span className="text-[10px] text-[#64748B] mt-1 block">
                      Manager will be strictly scoped only to these specific properties.
                    </span>
                  </div>
                )}

                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-[#102A43] mb-2">
                    Explicit Permission Grants (SRS §5.3)
                  </label>
                  <div className="space-y-2 border border-[#E2E8F0] rounded-lg p-3 bg-[#F8FAFC]">
                    {AVAILABLE_PERMISSIONS.map((perm) => (
                      <label key={perm.key} className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={selectedPermissions.includes(perm.key)}
                          onChange={() => handleTogglePermission(perm.key)}
                          className="rounded text-[#2563EB] focus:ring-[#2563EB]"
                        />
                        <span className="text-xs text-[#102A43] font-medium">{perm.label}</span>
                      </label>
                    ))}
                  </div>
                </div>

                <div className="flex justify-end gap-3 pt-3 border-t border-[#E2E8F0]">
                  <Button
                    type="button"
                    onClick={() => setShowModal(false)}
                    variant="outline"
                    size="sm"
                  >
                    Cancel
                  </Button>
                  <Button
                    type="submit"
                    disabled={isSubmitting}
                    variant="primary"
                    size="sm"
                  >
                    {isSubmitting ? 'Delegating...' : 'Confirm Delegation'}
                  </Button>
                </div>
              </form>
            </Card>
          </div>
        )}
      </div>
    </AppShell>
  );
}
