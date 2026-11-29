'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from '@clerk/nextjs';
import { AppShell } from '../../../components/shell/AppShell';
import { useWorkspace } from '../../../hooks/useWorkspace';
import { usePermissions } from '../../../hooks/usePermissions';
import { adminApi } from '../../../lib/admin-api';
import { propertyApi } from '../../../lib/property-api';
import { AdminUserListItem } from '../../../types/admin';
import { Property } from '../../../types/property';
import { RoleKey, ROLE_KEYS } from '../../../types/auth';
import { Card } from '../../../design-system/Card';
import { Badge } from '../../../design-system/Badge';
import { Button } from '../../../design-system/Button';
import { formatDate } from '../../../lib/format';

export default function UsersDirectoryPage() {
  const { getToken } = useAuth();
  const { user: currentUser } = useWorkspace();
  const { isSuperAdmin } = usePermissions();

  const [users, setUsers] = useState<AdminUserListItem[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [currentPage, setCurrentPage] = useState(1);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  // Filters
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'active' | 'suspended' | 'pending' | ''>('');
  const [roleFilter, setRoleFilter] = useState<RoleKey | ''>('');

  // Status Action Loading State
  const [updatingUserId, setUpdatingUserId] = useState<string | null>(null);
  const [isSyncing, setIsSyncing] = useState(false);

  // Role Management Modal State
  const [roleModalUser, setRoleModalUser] = useState<AdminUserListItem | null>(null);
  const [newRoleKey, setNewRoleKey] = useState<RoleKey>(ROLE_KEYS.PLATFORM_MANAGER);
  const [newRoleScopeIds, setNewRoleScopeIds] = useState('Bengaluru');
  const [isUpdatingRole, setIsUpdatingRole] = useState(false);
  const [availableProperties, setAvailableProperties] = useState<Property[]>([]);

  useEffect(() => {
    async function loadProperties() {
      try {
        const token = await getToken();
        if (token && isSuperAdmin) {
          const props = await propertyApi.listProperties(token, { limit: 50 }, ROLE_KEYS.SUPER_ADMIN);
          setAvailableProperties(Array.isArray(props) ? props : []);
        }
      } catch (err) {
        console.warn('Could not load properties for role assignment:', err);
      }
    }
    void loadProperties();
  }, [getToken, isSuperAdmin]);

  const fetchUsers = useCallback(async () => {
    if (!isSuperAdmin) return;
    setIsLoading(true);
    setError(null);
    try {
      const token = await getToken();
      if (!token) throw new Error('Authentication session required.');

      const res = await adminApi.listUsers(token, {
        page: currentPage,
        limit: 15,
        search: search.trim() || undefined,
        status: statusFilter || undefined,
        role: roleFilter || undefined,
      });

      setUsers(res.users);
      setTotal(res.pagination.total);
      setTotalPages(res.pagination.totalPages);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to retrieve user directory.');
    } finally {
      setIsLoading(false);
    }
  }, [getToken, isSuperAdmin, currentPage, search, statusFilter, roleFilter]);

  useEffect(() => {
    void fetchUsers();
  }, [fetchUsers]);

  const handleToggleStatus = async (targetUser: AdminUserListItem) => {
    if (targetUser.id === currentUser?.id || targetUser.clerkUserId === currentUser?.clerkUserId) {
      alert('Self-lockout safeguard: Super Admin cannot suspend their own account.');
      return;
    }

    const nextStatus = targetUser.status === 'active' ? 'suspended' : 'active';
    const actionLabel = nextStatus === 'active' ? 'reactivate' : 'suspend';

    if (!window.confirm(`Are you sure you want to ${actionLabel} account for "${targetUser.displayName}" (${targetUser.email})?`)) {
      return;
    }

    setUpdatingUserId(targetUser.id);
    setActionSuccess(null);
    setError(null);

    try {
      const token = await getToken();
      if (!token) throw new Error('Authentication session required.');

      await adminApi.updateUserStatus(token, targetUser.id, nextStatus);
      setActionSuccess(`User "${targetUser.displayName}" account status set to ${nextStatus}.`);
      await fetchUsers();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update user status.');
    } finally {
      setUpdatingUserId(null);
    }
  };

  const handleSyncClerk = async () => {
    setIsSyncing(true);
    setActionSuccess(null);
    setError(null);
    try {
      const token = await getToken();
      if (!token) throw new Error('Authentication session required.');
      const res = await adminApi.syncClerkUsers(token);
      setActionSuccess(res.message || `Successfully synced ${res.totalClerkUsers} users from Clerk.`);
      await fetchUsers();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to sync users with Clerk.');
    } finally {
      setIsSyncing(false);
    }
  };

  const handleRemoveRole = async (targetUser: AdminUserListItem, roleKey: string, roleName: string) => {
    if (targetUser.id === currentUser?.id && roleKey === ROLE_KEYS.SUPER_ADMIN) {
      alert('Self-lockout safeguard: Super Admin cannot revoke their own Super Admin role.');
      return;
    }

    if (!window.confirm(`Are you sure you want to revoke role "${roleName}" from "${targetUser.displayName}"?`)) {
      return;
    }

    setUpdatingUserId(targetUser.id);
    setActionSuccess(null);
    setError(null);

    try {
      const token = await getToken();
      if (!token) throw new Error('Authentication session required.');

      const res = await adminApi.removeUserRole(token, targetUser.id, roleKey);
      setActionSuccess(res.message || `Role "${roleName}" revoked from "${targetUser.displayName}".`);

      if (roleModalUser && roleModalUser.id === targetUser.id) {
        setRoleModalUser(res.user);
      }
      await fetchUsers();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to revoke role.');
    } finally {
      setUpdatingUserId(null);
    }
  };

  const handleAssignRole = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!roleModalUser) return;

    setIsUpdatingRole(true);
    setActionSuccess(null);
    setError(null);

    try {
      const token = await getToken();
      if (!token) throw new Error('Authentication session required.');

      const scopeIds = newRoleScopeIds
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

      const res = await adminApi.assignUserRole(token, roleModalUser.id, {
        roleKey: newRoleKey,
        scopeIds: scopeIds.length > 0 ? scopeIds : undefined,
      });

      setActionSuccess(res.message || `Role "${newRoleKey}" assigned to "${roleModalUser.displayName}".`);
      setRoleModalUser(res.user);
      await fetchUsers();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to assign role.');
    } finally {
      setIsUpdatingRole(false);
    }
  };

  if (!isSuperAdmin) {
    return (
      <AppShell>
        <Card variant="base" padding="lg" rounded="card" className="text-center py-12 space-y-4">
          <span className="text-4xl block">🛡️</span>
          <h2 className="text-xl font-bold text-[#102A43]">Super Admin Restricted Area</h2>
          <p className="text-xs text-[#64748B] max-w-md mx-auto">
            User directory access and platform-wide governance require an active Super Admin role with platform_all scope.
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
              <Badge variant="navy">Platform Administration</Badge>
              <span className="text-xs text-[#64748B] font-mono">Scope: platform_all</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[#102A43] tracking-tight">
              User Directory & Accounts
            </h1>
            <p className="text-xs sm:text-sm text-[#172B4D]">
              Manage registered platform identities, assigned authority roles, and account security status.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <span className="text-xs text-[#64748B]">
              Total Registered: <strong className="text-[#102A43] font-bold">{total}</strong>
            </span>
            <Button
              onClick={handleSyncClerk}
              disabled={isSyncing || isLoading}
              variant="outline"
              size="sm"
            >
              {isSyncing ? 'Syncing...' : '🔄 Sync from Clerk'}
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

        {/* Filters Bar */}
        <Card variant="tint" padding="md" rounded="card" className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {/* Search */}
            <div>
              <label htmlFor="search-input" className="block text-[11px] font-bold uppercase tracking-wider text-[#102A43] mb-1">
                Search Name / Email / Phone
              </label>
              <input
                id="search-input"
                type="text"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setCurrentPage(1);
                }}
                placeholder="e.g. Rajesh, student@avhostel.com..."
                className="w-full px-3.5 py-2 text-xs rounded-lg border border-[#E2E8F0] bg-white text-[#102A43] focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
              />
            </div>

            {/* Status Filter */}
            <div>
              <label htmlFor="status-select" className="block text-[11px] font-bold uppercase tracking-wider text-[#102A43] mb-1">
                Account Status
              </label>
              <select
                id="status-select"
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

            {/* Role Filter */}
            <div>
              <label htmlFor="role-select" className="block text-[11px] font-bold uppercase tracking-wider text-[#102A43] mb-1">
                Role Assignment
              </label>
              <select
                id="role-select"
                value={roleFilter}
                onChange={(e) => {
                  setRoleFilter(e.target.value as any);
                  setCurrentPage(1);
                }}
                className="w-full px-3.5 py-2 text-xs rounded-lg border border-[#E2E8F0] bg-white text-[#102A43] focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
              >
                <option value="">All Roles</option>
                <option value={ROLE_KEYS.SUPER_ADMIN}>Super Admin</option>
                <option value={ROLE_KEYS.PLATFORM_MANAGER}>Platform Manager</option>
                <option value={ROLE_KEYS.HOSTEL_OWNER}>Hostel Owner</option>
                <option value={ROLE_KEYS.PROPERTY_MANAGER_WARDEN}>Property Manager / Warden</option>
                <option value={ROLE_KEYS.STUDENT_TENANT}>Student / Tenant</option>
              </select>
            </div>
          </div>
        </Card>

        {/* Users Table */}
        <Card variant="base" padding="none" rounded="card" className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-[#172B4D]">
              <thead className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[11px] font-bold text-[#102A43] uppercase tracking-wider">
                <tr>
                  <th className="py-3 px-4">User Identity</th>
                  <th className="py-3 px-4">Contact</th>
                  <th className="py-3 px-4">Role Assignments</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Joined</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {isLoading ? (
                  <tr>
                    <td colSpan={6} className="py-12 text-center text-[#64748B]">
                      <div className="w-8 h-8 border-3 border-[#2563EB] border-t-transparent rounded-full animate-spin mx-auto mb-2" />
                      Loading user accounts...
                    </td>
                  </tr>
                ) : users.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-12 text-center text-[#64748B] space-y-2">
                      <span className="text-3xl block">👤</span>
                      <p className="font-semibold text-[#102A43]">No Users Found</p>
                      <p className="text-xs">No user accounts matched the filter criteria.</p>
                    </td>
                  </tr>
                ) : (
                  users.map((u) => {
                    const isSelf = u.id === currentUser?.id || u.clerkUserId === currentUser?.clerkUserId;

                    return (
                      <tr key={u.id} className="hover:bg-[#F8FAFC]/60 transition-colors">
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-3">
                            <div className="w-8 h-8 rounded-full bg-[#EFF6FF] text-[#2563EB] font-bold flex items-center justify-center shrink-0 border border-[#E2E8F0]">
                              {u.displayName.charAt(0).toUpperCase()}
                            </div>
                            <div>
                              <span className="font-bold text-[#102A43] block">
                                {u.displayName}
                                {isSelf && (
                                  <span className="ml-1.5 text-[10px] px-1.5 py-0.2 rounded bg-blue-100 text-[#2563EB] font-semibold">
                                    You
                                  </span>
                                )}
                              </span>
                              <span className="text-[11px] text-[#64748B] font-mono block">
                                {u.email}
                              </span>
                            </div>
                          </div>
                        </td>

                        <td className="py-3 px-4 font-mono text-[11px] text-[#64748B]">
                          {u.phone || '—'}
                        </td>

                        <td className="py-3 px-4">
                          <div className="flex flex-wrap items-center gap-1.5">
                            {u.roleAssignments && u.roleAssignments.length > 0 ? (
                              u.roleAssignments.map((a) => {
                                const canRemove = !(isSelf && a.roleKey === ROLE_KEYS.SUPER_ADMIN);
                                return (
                                  <span
                                    key={a.id || a.roleKey}
                                    className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded bg-[#EFF6FF] text-[#2563EB] border border-[#E2E8F0]"
                                  >
                                    <span>{a.roleName || a.roleKey} ({a.scopeType})</span>
                                    {canRemove && (
                                      <button
                                        type="button"
                                        onClick={() => handleRemoveRole(u, a.roleKey, a.roleName || a.roleKey)}
                                        disabled={updatingUserId === u.id}
                                        title={`Revoke role ${a.roleName || a.roleKey}`}
                                        className="ml-0.5 text-rose-500 hover:text-rose-700 font-bold hover:bg-rose-100 rounded px-1 transition-colors leading-none"
                                      >
                                        ✕
                                      </button>
                                    )}
                                  </span>
                                );
                              })
                            ) : (
                              <span className="text-[11px] text-gray-400 italic">No roles</span>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                setRoleModalUser(u);
                                setNewRoleKey(ROLE_KEYS.PLATFORM_MANAGER);
                                setNewRoleScopeIds('Bengaluru');
                              }}
                              className="text-[10px] font-semibold px-1.5 py-0.5 rounded border border-dashed border-[#2563EB]/50 text-[#2563EB] hover:bg-[#EFF6FF] transition-colors"
                              title="Add or manage roles"
                            >
                              + Role
                            </button>
                          </div>
                        </td>

                        <td className="py-3 px-4">
                          <span
                            className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full capitalize ${
                              u.status === 'active'
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : u.status === 'suspended'
                                ? 'bg-rose-50 text-rose-700 border border-rose-200'
                                : 'bg-amber-50 text-amber-700 border border-amber-200'
                            }`}
                          >
                            {u.status}
                          </span>
                        </td>

                        <td className="py-3 px-4 text-[11px] text-[#64748B]">
                          {formatDate(u.createdAt)}
                        </td>

                        <td className="py-3 px-4 text-right">
                          <div className="flex items-center justify-end gap-2">
                            <Button
                              onClick={() => {
                                setRoleModalUser(u);
                                setNewRoleKey(ROLE_KEYS.PLATFORM_MANAGER);
                                setNewRoleScopeIds('Bengaluru');
                              }}
                              variant="outline"
                              size="sm"
                            >
                              Roles
                            </Button>
                            <Button
                              onClick={() => handleToggleStatus(u)}
                              disabled={isSelf || updatingUserId === u.id}
                              variant={u.status === 'active' ? 'outline' : 'primary'}
                              size="sm"
                            >
                              {updatingUserId === u.id
                                ? 'Saving...'
                                : u.status === 'active'
                                ? 'Suspend'
                                : 'Reactivate'}
                            </Button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="p-4 border-t border-[#E2E8F0] bg-white flex items-center justify-between text-xs text-[#64748B]">
              <span>
                Page <strong className="text-[#102A43]">{currentPage}</strong> of{' '}
                <strong className="text-[#102A43]">{totalPages}</strong> ({total} total users)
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

        {/* Role Management Modal */}
        {roleModalUser && (
          <div className="fixed inset-0 z-50 bg-[#102A43]/40 backdrop-blur-xs flex items-center justify-center p-4">
            <Card variant="base" padding="lg" rounded="card" className="w-full max-w-lg space-y-5">
              <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
                <div>
                  <h3 className="text-base font-bold text-[#102A43]">
                    Manage Roles: {roleModalUser.displayName}
                  </h3>
                  <p className="text-xs text-[#64748B] font-mono">{roleModalUser.email}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setRoleModalUser(null)}
                  className="text-gray-400 hover:text-gray-600 font-bold"
                >
                  ✕
                </button>
              </div>

              {/* Current Assigned Roles List */}
              <div className="space-y-2">
                <label className="block text-[11px] font-bold uppercase tracking-wider text-[#102A43]">
                  Active Role Assignments
                </label>
                {roleModalUser.roleAssignments && roleModalUser.roleAssignments.length > 0 ? (
                  <div className="space-y-2 max-h-48 overflow-y-auto">
                    {roleModalUser.roleAssignments.map((a) => {
                      const isCurrentUserSelf =
                        (roleModalUser.id === currentUser?.id || roleModalUser.clerkUserId === currentUser?.clerkUserId) &&
                        a.roleKey === ROLE_KEYS.SUPER_ADMIN;

                      return (
                        <div
                          key={a.id || a.roleKey}
                          className="flex items-center justify-between p-2.5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC]"
                        >
                          <div>
                            <span className="font-bold text-xs text-[#102A43] block">
                              {a.roleName || a.roleKey}
                            </span>
                            <span className="text-[10px] text-[#64748B] font-mono">
                              Scope: {a.scopeType}{' '}
                              {a.scopeIds && a.scopeIds.length > 0
                                ? `(${a.scopeIds
                                    .map((id) => {
                                      const matched = availableProperties.find(
                                        (p) => (p.id || (p as unknown as { _id?: string })._id) === id
                                      );
                                      return matched ? `${matched.name} [${id}]` : id;
                                    })
                                    .join(', ')})`
                                : ''}
                            </span>
                          </div>

                          <Button
                            onClick={() => handleRemoveRole(roleModalUser, a.roleKey, a.roleName || a.roleKey)}
                            disabled={isCurrentUserSelf || updatingUserId === roleModalUser.id}
                            variant="outline"
                            size="sm"
                            className="text-rose-600 hover:text-rose-700 hover:bg-rose-50 border-rose-200"
                          >
                            {updatingUserId === roleModalUser.id ? 'Revoking...' : 'Revoke'}
                          </Button>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <p className="text-xs text-[#64748B] italic">No active roles assigned to this account.</p>
                )}
              </div>

              {/* Add New Role Form */}
              <form onSubmit={handleAssignRole} className="pt-3 border-t border-[#E2E8F0] space-y-3 text-xs">
                <label className="block text-[11px] font-bold uppercase tracking-wider text-[#2563EB]">
                  Assign Additional Role
                </label>

                <div>
                  <label htmlFor="new-role-select" className="block text-[10px] font-semibold text-[#64748B] mb-1">
                    Select Role
                  </label>
                  <select
                    id="new-role-select"
                    value={newRoleKey}
                    onChange={(e) => {
                      const val = e.target.value as RoleKey;
                      setNewRoleKey(val);
                      if (val === ROLE_KEYS.PLATFORM_MANAGER) {
                        setNewRoleScopeIds('Bengaluru');
                      } else if (val === ROLE_KEYS.PROPERTY_MANAGER_WARDEN || val === ROLE_KEYS.HOSTEL_OWNER) {
                        const firstId =
                          availableProperties[0]?.id ||
                          (availableProperties[0] as unknown as { _id?: string })?._id ||
                          '';
                        setNewRoleScopeIds(firstId);
                      } else {
                        setNewRoleScopeIds('');
                      }
                    }}
                    className="w-full px-3 py-2 text-xs rounded-lg border border-[#E2E8F0] bg-white text-[#102A43] focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                  >
                    <option value={ROLE_KEYS.PLATFORM_MANAGER}>Platform Manager / Sub-Super Admin</option>
                    <option value={ROLE_KEYS.HOSTEL_OWNER}>Hostel Owner</option>
                    <option value={ROLE_KEYS.PROPERTY_MANAGER_WARDEN}>Property Manager / Warden</option>
                    <option value={ROLE_KEYS.STUDENT_TENANT}>Student / Tenant</option>
                    <option value={ROLE_KEYS.SUPER_ADMIN}>Super Admin (Platform All)</option>
                  </select>
                </div>

                {newRoleKey === ROLE_KEYS.PLATFORM_MANAGER && (
                  <div>
                    <label htmlFor="assigned-cities-input" className="block text-[10px] font-semibold text-[#64748B] mb-1">
                      Assigned Municipal Cities (Comma-separated)
                    </label>
                    <input
                      id="assigned-cities-input"
                      type="text"
                      value={newRoleScopeIds}
                      onChange={(e) => setNewRoleScopeIds(e.target.value)}
                      placeholder="e.g. Bengaluru, Kota"
                      className="w-full px-3 py-2 text-xs rounded-lg border border-[#E2E8F0] bg-white text-[#102A43] focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                    />
                  </div>
                )}

                {(newRoleKey === ROLE_KEYS.PROPERTY_MANAGER_WARDEN || newRoleKey === ROLE_KEYS.HOSTEL_OWNER) && (
                  <div className="space-y-2">
                    {availableProperties.length > 0 && (
                      <div>
                        <label htmlFor="assigned-property-select" className="block text-[10px] font-semibold text-[#64748B] mb-1">
                          Select Hostel / Property
                        </label>
                        <select
                          id="assigned-property-select"
                          value={newRoleScopeIds}
                          onChange={(e) => setNewRoleScopeIds(e.target.value)}
                          className="w-full px-3 py-2 text-xs rounded-lg border border-[#E2E8F0] bg-white text-[#102A43] focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                        >
                          <option value="">-- Select an Existing Hostel --</option>
                          {availableProperties.map((p) => {
                            const pid = p.id || (p as unknown as { _id?: string })._id;
                            return (
                              <option key={pid} value={pid}>
                                {p.name} ({p.locality ? `${p.locality}, ` : ''}{p.city || 'City'})
                              </option>
                            );
                          })}
                        </select>
                      </div>
                    )}

                    <div>
                      <label htmlFor="assigned-properties-input" className="block text-[10px] font-semibold text-[#64748B] mb-1">
                        Assigned Property IDs (Comma-separated)
                      </label>
                      <input
                        id="assigned-properties-input"
                        type="text"
                        value={newRoleScopeIds}
                        onChange={(e) => setNewRoleScopeIds(e.target.value)}
                        placeholder="e.g. 6b0487d327e5dd32f46f0d3c"
                        className="w-full px-3 py-2 text-xs rounded-lg border border-[#E2E8F0] bg-white text-[#102A43] focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                      />
                      <p className="text-[10px] text-[#64748B] mt-1">
                        Pick a hostel from the dropdown above or enter MongoDB Property IDs manually.
                      </p>
                    </div>
                  </div>
                )}

                <div className="flex justify-end gap-2 pt-2">
                  <Button
                    type="button"
                    onClick={() => setRoleModalUser(null)}
                    variant="outline"
                    size="sm"
                  >
                    Close
                  </Button>
                  <Button
                    type="submit"
                    disabled={isUpdatingRole}
                    variant="primary"
                    size="sm"
                  >
                    {isUpdatingRole ? 'Assigning...' : '+ Assign Role'}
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
