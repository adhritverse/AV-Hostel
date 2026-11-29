'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useAuth } from '@clerk/nextjs';
import { AdminShell } from '../../../components/shell/AdminShell';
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

  // Drawers & Modals
  const [selectedUserDetail, setSelectedUserDetail] = useState<AdminUserListItem | null>(null);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<AdminUserListItem | null>(null);

  // Role Management Modal State
  const [roleModalUser, setRoleModalUser] = useState<AdminUserListItem | null>(null);
  const [newRoleKey, setNewRoleKey] = useState<RoleKey>(ROLE_KEYS.PLATFORM_MANAGER);
  const [newRoleScopeIds, setNewRoleScopeIds] = useState('Bengaluru');
  const [isUpdatingRole, setIsUpdatingRole] = useState(false);
  const [availableProperties, setAvailableProperties] = useState<Property[]>([]);

  // Session Drawer State
  const [sessionModalUser, setSessionModalUser] = useState<AdminUserListItem | null>(null);
  const [userSessions, setUserSessions] = useState<any[]>([]);
  const [isLoadingSessions, setIsLoadingSessions] = useState(false);

  // Provisioning form state
  const [createEmail, setCreateEmail] = useState('');
  const [createDisplayName, setCreateDisplayName] = useState('');
  const [createPhone, setCreatePhone] = useState('');
  const [createRoleKey, setCreateRoleKey] = useState<RoleKey>(ROLE_KEYS.STUDENT_TENANT);
  const [isCreating, setIsCreating] = useState(false);

  // Edit form state
  const [editDisplayName, setEditDisplayName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [isSavingEdit, setIsSavingEdit] = useState(false);

  // KPI Metrics computed from current user list
  const activeCount = useMemo(() => users.filter((u) => u.status === 'active').length, [users]);
  const suspendedCount = useMemo(() => users.filter((u) => u.status === 'suspended').length, [users]);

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

  // Targeted status update without full-page reload
  const handleToggleStatus = async (targetUser: AdminUserListItem) => {
    if (targetUser.id === currentUser?.id || targetUser.clerkUserId === currentUser?.clerkUserId) {
      setError('Self-lockout safeguard: Super Admin cannot suspend their own account.');
      return;
    }

    const nextStatus = targetUser.status === 'active' ? 'suspended' : 'active';
    const actionLabel = nextStatus === 'active' ? 'reactivate' : 'suspend';

    setUpdatingUserId(targetUser.id);
    setError(null);
    setActionSuccess(null);

    try {
      const token = await getToken();
      if (!token) throw new Error('Authentication session required.');

      const updated = await adminApi.updateUserStatus(token, targetUser.id, nextStatus);

      // Targeted state update: mutate row in-place
      setUsers((prev) =>
        prev.map((u) => (u.id === targetUser.id ? { ...u, status: updated.status } : u))
      );
      if (selectedUserDetail?.id === targetUser.id) {
        setSelectedUserDetail((prev) => (prev ? { ...prev, status: updated.status } : null));
      }

      setActionSuccess(`Account for "${targetUser.displayName}" successfully set to ${nextStatus}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : `Failed to ${actionLabel} user.`);
    } finally {
      setUpdatingUserId(null);
    }
  };

  // Safe delete / deactivation without full reload
  const handleDeleteUser = async (targetUser: AdminUserListItem) => {
    if (!window.confirm(`Are you sure you want to delete or deactivate "${targetUser.displayName}"?`)) {
      return;
    }

    setError(null);
    setActionSuccess(null);
    setUpdatingUserId(targetUser.id);

    try {
      const token = await getToken();
      if (!token) throw new Error('Authentication session required.');

      const res = await adminApi.deleteUser(token, targetUser.id);

      if (res.mode === 'deleted') {
        setUsers((prev) => prev.filter((u) => u.id !== targetUser.id));
        setTotal((prev) => Math.max(0, prev - 1));
      } else {
        setUsers((prev) =>
          prev.map((u) => (u.id === targetUser.id ? { ...u, status: 'suspended' } : u))
        );
      }

      if (selectedUserDetail?.id === targetUser.id) {
        setSelectedUserDetail(null);
      }

      setActionSuccess(res.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete user.');
    } finally {
      setUpdatingUserId(null);
    }
  };

  // Targeted role revocation without full reload
  const handleRemoveRole = async (targetUser: AdminUserListItem, roleKey: string) => {
    setUpdatingUserId(targetUser.id);
    setError(null);
    setActionSuccess(null);

    try {
      const token = await getToken();
      if (!token) throw new Error('Authentication session required.');

      const res = await adminApi.removeUserRole(token, targetUser.id, roleKey);

      setUsers((prev) =>
        prev.map((u) => (u.id === targetUser.id ? { ...u, roleAssignments: res.user.roleAssignments } : u))
      );
      if (selectedUserDetail?.id === targetUser.id) {
        setSelectedUserDetail((prev) =>
          prev ? { ...prev, roleAssignments: res.user.roleAssignments } : null
        );
      }

      setActionSuccess(`Role "${roleKey}" revoked from "${targetUser.displayName}".`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to revoke role.');
    } finally {
      setUpdatingUserId(null);
    }
  };

  // Targeted role assignment without full reload
  const handleAddRoleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!roleModalUser) return;

    setIsUpdatingRole(true);
    setError(null);
    setActionSuccess(null);

    try {
      const token = await getToken();
      if (!token) throw new Error('Authentication session required.');

      let scopeType = 'own_record';
      let scopeIds: string[] = [];

      if (newRoleKey === ROLE_KEYS.SUPER_ADMIN) {
        scopeType = 'platform_all';
      } else if (newRoleKey === ROLE_KEYS.PLATFORM_MANAGER) {
        scopeType = 'assigned_city';
        scopeIds = newRoleScopeIds ? [newRoleScopeIds.trim()] : ['Bengaluru'];
      } else if (newRoleKey === ROLE_KEYS.HOSTEL_OWNER) {
        scopeType = 'owned_property';
      } else if (newRoleKey === ROLE_KEYS.PROPERTY_MANAGER_WARDEN) {
        scopeType = 'assigned_property';
        scopeIds = newRoleScopeIds ? [newRoleScopeIds.trim()] : [];
      }

      const res = await adminApi.assignUserRole(token, roleModalUser.id, {
        roleKey: newRoleKey,
        scopeType,
        scopeIds,
      });

      setUsers((prev) =>
        prev.map((u) => (u.id === roleModalUser.id ? { ...u, roleAssignments: res.user.roleAssignments } : u))
      );
      if (selectedUserDetail?.id === roleModalUser.id) {
        setSelectedUserDetail((prev) =>
          prev ? { ...prev, roleAssignments: res.user.roleAssignments } : null
        );
      }

      setActionSuccess(`Role "${newRoleKey}" assigned to "${roleModalUser.displayName}".`);
      setRoleModalUser(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to assign role.');
    } finally {
      setIsUpdatingRole(false);
    }
  };

  // Targeted user creation without full reload
  const handleCreateUserSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsCreating(true);
    setError(null);
    setActionSuccess(null);

    try {
      const token = await getToken();
      if (!token) throw new Error('Authentication session required.');

      const newUser = await adminApi.createUser(token, {
        email: createEmail.trim(),
        displayName: createDisplayName.trim(),
        phone: createPhone.trim() || undefined,
        roleKey: createRoleKey,
      });

      setUsers((prev) => [newUser, ...prev]);
      setTotal((prev) => prev + 1);
      setIsCreateOpen(false);
      setCreateEmail('');
      setCreateDisplayName('');
      setCreatePhone('');
      setActionSuccess(`User "${newUser.displayName}" created successfully.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to provision user.');
    } finally {
      setIsCreating(false);
    }
  };

  // Targeted edit user without full reload
  const handleEditUserSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;

    setIsSavingEdit(true);
    setError(null);
    setActionSuccess(null);

    try {
      const token = await getToken();
      if (!token) throw new Error('Authentication session required.');

      const updated = await adminApi.updateUser(token, editingUser.id, {
        displayName: editDisplayName.trim() || undefined,
        phone: editPhone.trim() || undefined,
      });

      setUsers((prev) => prev.map((u) => (u.id === editingUser.id ? updated : u)));
      if (selectedUserDetail?.id === editingUser.id) {
        setSelectedUserDetail(updated);
      }

      setIsEditOpen(false);
      setEditingUser(null);
      setActionSuccess(`Profile for "${updated.displayName}" updated successfully.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update user profile.');
    } finally {
      setIsSavingEdit(false);
    }
  };

  // Open session drawer
  const handleOpenSessions = async (targetUser: AdminUserListItem) => {
    setSessionModalUser(targetUser);
    setIsLoadingSessions(true);
    try {
      const token = await getToken();
      if (!token) return;
      const sessions = await adminApi.listUserSessions(token, targetUser.id);
      setUserSessions(sessions || []);
    } catch {
      setUserSessions([]);
    } finally {
      setIsLoadingSessions(false);
    }
  };

  // Revoke all sessions
  const handleRevokeAllSessions = async () => {
    if (!sessionModalUser) return;
    try {
      const token = await getToken();
      if (!token) return;
      await adminApi.revokeAllUserSessions(token, sessionModalUser.id);
      setUserSessions((prev) =>
        prev.map((s) => ({ ...s, isActive: false, revocationReason: 'ADMIN_MANUAL_REVOCATION' }))
      );
      setActionSuccess(`All sessions revoked for "${sessionModalUser.displayName}".`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to revoke sessions.');
    }
  };

  if (!isSuperAdmin) {
    return (
      <AdminShell>
        <div className="p-8 max-w-4xl mx-auto">
          <Card className="p-8 text-center border-amber-200 bg-amber-50">
            <h2 className="text-xl font-bold text-amber-900">Access Restricted</h2>
            <p className="mt-2 text-sm text-amber-700">
              Only authorized Super Administrators have permission to inspect and manage platform user identities.
            </p>
          </Card>
        </div>
      </AdminShell>
    );
  }

  return (
    <AdminShell>
      <div className="p-6 max-w-7xl mx-auto space-y-6">
        {/* Header & Quick Action Bar */}
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 border-b border-slate-200 pb-5">
          <div>
            <h1 className="text-2xl font-bold text-slate-900 tracking-tight">User Directory & Identity Management</h1>
            <p className="text-sm text-slate-500 mt-1">
              Global identity registry, Clerk synchronization, RBAC role authority, and single-session enforcement.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <Button
              variant="outline"
              size="sm"
              onClick={async () => {
                setIsSyncing(true);
                try {
                  const token = await getToken();
                  if (token) await adminApi.syncClerkUsers(token);
                  await fetchUsers();
                  setActionSuccess('Successfully synchronized identities with Clerk.');
                } catch (err) {
                  setError(err instanceof Error ? err.message : 'Sync failed.');
                } finally {
                  setIsSyncing(false);
                }
              }}
              disabled={isSyncing}
            >
              {isSyncing ? 'Syncing...' : 'Sync from Clerk'}
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={() => setIsCreateOpen(true)}
            >
              + Provision New User
            </Button>
          </div>
        </div>

        {/* Feedback Alerts */}
        {error && (
          <div className="p-4 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-sm flex justify-between items-center">
            <span>{error}</span>
            <button onClick={() => setError(null)} className="font-semibold text-rose-600 hover:text-rose-900">
              Dismiss
            </button>
          </div>
        )}
        {actionSuccess && (
          <div className="p-4 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm flex justify-between items-center">
            <span>{actionSuccess}</span>
            <button onClick={() => setActionSuccess(null)} className="font-semibold text-emerald-600 hover:text-emerald-900">
              Dismiss
            </button>
          </div>
        )}

        {/* Summary KPI Cards */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <Card className="p-4 bg-white border border-slate-200 shadow-xs">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Total Users</span>
            <p className="text-2xl font-bold text-slate-900 mt-1">{total}</p>
          </Card>
          <Card className="p-4 bg-white border border-slate-200 shadow-xs">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Active Status</span>
            <p className="text-2xl font-bold text-emerald-600 mt-1">{activeCount}</p>
          </Card>
          <Card className="p-4 bg-white border border-slate-200 shadow-xs">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Suspended</span>
            <p className="text-2xl font-bold text-rose-600 mt-1">{suspendedCount}</p>
          </Card>
          <Card className="p-4 bg-white border border-slate-200 shadow-xs">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Current Page Limit</span>
            <p className="text-2xl font-bold text-indigo-600 mt-1">15 / page</p>
          </Card>
        </div>

        {/* Filter and Search Bar */}
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex flex-col md:flex-row gap-4 items-center justify-between">
          <div className="w-full md:w-1/3">
            <input
              type="text"
              placeholder="Search by name, email, or phone..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>
          <div className="flex flex-wrap items-center gap-3 w-full md:w-auto">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as any)}
              className="px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
            >
              <option value="">All Statuses</option>
              <option value="active">Active</option>
              <option value="suspended">Suspended</option>
              <option value="pending">Pending</option>
            </select>
            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value as any)}
              className="px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
            >
              <option value="">All Roles</option>
              <option value={ROLE_KEYS.SUPER_ADMIN}>Super Admin</option>
              <option value={ROLE_KEYS.PLATFORM_MANAGER}>Platform Manager</option>
              <option value={ROLE_KEYS.HOSTEL_OWNER}>Hostel Owner</option>
              <option value={ROLE_KEYS.PROPERTY_MANAGER_WARDEN}>Property Manager / Warden</option>
              <option value={ROLE_KEYS.STUDENT_TENANT}>Student / Tenant</option>
            </select>
            {(search || statusFilter || roleFilter) && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setSearch('');
                  setStatusFilter('');
                  setRoleFilter('');
                }}
              >
                Clear Filters
              </Button>
            )}
          </div>
        </div>

        {/* User Table */}
        <Card className="overflow-hidden border border-slate-200 shadow-xs bg-white">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm text-slate-600">
              <thead className="bg-slate-50 text-xs uppercase font-semibold text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="px-5 py-3">User & Identity</th>
                  <th className="px-5 py-3">Assigned Roles</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3">Created</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {isLoading ? (
                  <tr>
                    <td colSpan={5} className="py-12 text-center text-slate-400">
                      Loading user records...
                    </td>
                  </tr>
                ) : users.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-12 text-center text-slate-400">
                      No matching users found.
                    </td>
                  </tr>
                ) : (
                  users.map((u) => {
                    const isSelf = u.id === currentUser?.id || u.clerkUserId === currentUser?.clerkUserId;
                    return (
                      <tr key={u.id} className="hover:bg-slate-50/80 transition-colors">
                        <td className="px-5 py-3.5">
                          <div className="flex items-center gap-3">
                            <div className="w-9 h-9 rounded-full bg-indigo-100 text-indigo-700 flex items-center justify-center font-bold text-sm shrink-0">
                              {u.displayName.charAt(0).toUpperCase()}
                            </div>
                            <div>
                              <button
                                onClick={() => setSelectedUserDetail(u)}
                                className="font-semibold text-slate-900 hover:text-indigo-600 text-left transition-colors"
                              >
                                {u.displayName} {isSelf && <span className="text-xs text-indigo-500 font-normal">(You)</span>}
                              </button>
                              <p className="text-xs text-slate-500">{u.email}</p>
                              {u.phone && <p className="text-xs text-slate-400">{u.phone}</p>}
                            </div>
                          </div>
                        </td>
                        <td className="px-5 py-3.5">
                          <div className="flex flex-wrap gap-1.5 max-w-xs">
                            {u.roleAssignments && u.roleAssignments.length > 0 ? (
                              u.roleAssignments.map((ra) => (
                                <Badge
                                  key={ra.id}
                                  variant={ra.roleKey === ROLE_KEYS.SUPER_ADMIN ? 'brand' : 'neutral'}
                                  size="sm"
                                >
                                  {ra.roleName}
                                </Badge>
                              ))
                            ) : (
                              <span className="text-xs text-slate-400">None</span>
                            )}
                          </div>
                        </td>
                        <td className="px-5 py-3.5">
                          <Badge
                            variant={u.status === 'active' ? 'success' : 'danger'}
                            size="sm"
                          >
                            {u.status}
                          </Badge>
                        </td>
                        <td className="px-5 py-3.5 text-xs text-slate-500">
                          {formatDate(u.createdAt)}
                        </td>
                        <td className="px-5 py-3.5 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => setSelectedUserDetail(u)}
                            >
                              View
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => {
                                setEditingUser(u);
                                setEditDisplayName(u.displayName);
                                setEditPhone(u.phone || '');
                                setIsEditOpen(true);
                              }}
                            >
                              Edit
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => setRoleModalUser(u)}
                            >
                              Roles
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => handleOpenSessions(u)}
                            >
                              Sessions
                            </Button>
                            <Button
                              variant={u.status === 'active' ? 'danger' : 'outline'}
                              size="sm"
                              disabled={isSelf || updatingUserId === u.id}
                              onClick={() => handleToggleStatus(u)}
                            >
                              {u.status === 'active' ? 'Suspend' : 'Activate'}
                            </Button>
                            <Button
                              variant="danger"
                              size="sm"
                              disabled={isSelf || updatingUserId === u.id}
                              onClick={() => handleDeleteUser(u)}
                            >
                              Delete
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

          {/* Pagination Bar */}
          {totalPages > 1 && (
            <div className="p-4 border-t border-slate-200 flex items-center justify-between">
              <span className="text-xs text-slate-500">
                Page {currentPage} of {totalPages} ({total} total users)
              </span>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={currentPage <= 1}
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                >
                  Previous
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={currentPage >= totalPages}
                  onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                >
                  Next
                </Button>
              </div>
            </div>
          )}
        </Card>

        {/* User Detail Drawer / Modal */}
        {selectedUserDetail && (
          <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs flex justify-end z-50 animate-fadeIn">
            <div className="w-full max-w-lg bg-white h-full shadow-2xl p-6 overflow-y-auto space-y-6">
              <div className="flex items-center justify-between border-b border-slate-200 pb-4">
                <div>
                  <h2 className="text-lg font-bold text-slate-900">User Profile Inspection</h2>
                  <p className="text-xs text-slate-500">ID: {selectedUserDetail.id}</p>
                </div>
                <button
                  onClick={() => setSelectedUserDetail(null)}
                  className="text-slate-400 hover:text-slate-600 text-lg font-semibold"
                >
                  ✕
                </button>
              </div>

              <div className="space-y-4">
                <div>
                  <label className="text-xs font-semibold text-slate-500 uppercase">Display Name</label>
                  <p className="text-sm font-medium text-slate-900">{selectedUserDetail.displayName}</p>
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-500 uppercase">Email Address</label>
                  <p className="text-sm font-medium text-slate-900">{selectedUserDetail.email}</p>
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-500 uppercase">Normalized Email Identity</label>
                  <p className="text-sm font-mono text-slate-700 bg-slate-50 p-2 rounded">
                    {selectedUserDetail.normalizedEmail || selectedUserDetail.email.toLowerCase()}
                  </p>
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-500 uppercase">Clerk User Authority ID</label>
                  <p className="text-sm font-mono text-slate-700 bg-slate-50 p-2 rounded">{selectedUserDetail.clerkUserId}</p>
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-500 uppercase">Phone Number</label>
                  <p className="text-sm font-medium text-slate-900">{selectedUserDetail.phone || 'Not provided'}</p>
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-500 uppercase">Account Status</label>
                  <div className="mt-1">
                    <Badge variant={selectedUserDetail.status === 'active' ? 'success' : 'danger'}>
                      {selectedUserDetail.status}
                    </Badge>
                  </div>
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-500 uppercase">Two-Factor Authentication</label>
                  <p className="text-sm text-slate-700 mt-0.5">
                    {selectedUserDetail.twoFactorEnabled ? 'Enabled (Clerk Verified)' : 'Not Enabled'}
                  </p>
                </div>

                <div className="border-t border-slate-200 pt-4">
                  <div className="flex items-center justify-between mb-2">
                    <label className="text-xs font-semibold text-slate-500 uppercase">Assigned Roles</label>
                    <Button variant="ghost" size="sm" onClick={() => setRoleModalUser(selectedUserDetail)}>
                      Manage Roles
                    </Button>
                  </div>
                  <div className="space-y-2">
                    {selectedUserDetail.roleAssignments?.map((ra) => (
                      <div key={ra.id} className="p-3 bg-slate-50 rounded-lg flex items-center justify-between text-xs">
                        <div>
                          <span className="font-semibold text-slate-800">{ra.roleName}</span>
                          <span className="text-slate-400 block">Scope: {ra.scopeType}</span>
                        </div>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleRemoveRole(selectedUserDetail, ra.roleKey)}
                        >
                          Revoke
                        </Button>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="border-t border-slate-200 pt-4 flex gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    className="w-full"
                    onClick={() => handleOpenSessions(selectedUserDetail)}
                  >
                    Manage Sessions
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    className="w-full"
                    onClick={async () => {
                      const token = await getToken();
                      if (token) {
                        const res = await adminApi.initiateRecovery(token, selectedUserDetail.id);
                        setActionSuccess(res.message);
                      }
                    }}
                  >
                    Send Recovery Email
                  </Button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Provision New User Modal */}
        {isCreateOpen && (
          <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 z-50">
            <div className="bg-white rounded-xl max-w-md w-full p-6 shadow-2xl space-y-4">
              <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                <h3 className="text-lg font-bold text-slate-900">Provision New Platform User</h3>
                <button onClick={() => setIsCreateOpen(false)} className="text-slate-400 hover:text-slate-600">
                  ✕
                </button>
              </div>
              <form onSubmit={handleCreateUserSubmit} className="space-y-3">
                <div>
                  <label className="text-xs font-semibold text-slate-700">Email Address (Unique)</label>
                  <input
                    type="email"
                    required
                    value={createEmail}
                    onChange={(e) => setCreateEmail(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 mt-1"
                    placeholder="user@example.com"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-700">Display Name</label>
                  <input
                    type="text"
                    required
                    value={createDisplayName}
                    onChange={(e) => setCreateDisplayName(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 mt-1"
                    placeholder="Full Name"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-700">Phone Number (Optional)</label>
                  <input
                    type="text"
                    value={createPhone}
                    onChange={(e) => setCreatePhone(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 mt-1"
                    placeholder="+91..."
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-700">Initial Role</label>
                  <select
                    value={createRoleKey}
                    onChange={(e) => setCreateRoleKey(e.target.value as any)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 mt-1"
                  >
                    <option value={ROLE_KEYS.STUDENT_TENANT}>Student / Tenant</option>
                    <option value={ROLE_KEYS.HOSTEL_OWNER}>Hostel Owner</option>
                    <option value={ROLE_KEYS.PROPERTY_MANAGER_WARDEN}>Property Manager / Warden</option>
                    <option value={ROLE_KEYS.PLATFORM_MANAGER}>Platform Manager</option>
                    <option value={ROLE_KEYS.SUPER_ADMIN}>Super Admin</option>
                  </select>
                </div>
                <div className="flex justify-end gap-2 pt-3">
                  <Button variant="outline" size="sm" type="button" onClick={() => setIsCreateOpen(false)}>
                    Cancel
                  </Button>
                  <Button variant="primary" size="sm" type="submit" disabled={isCreating}>
                    {isCreating ? 'Provisioning...' : 'Provision User'}
                  </Button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Edit User Modal */}
        {isEditOpen && editingUser && (
          <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 z-50">
            <div className="bg-white rounded-xl max-w-md w-full p-6 shadow-2xl space-y-4">
              <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                <h3 className="text-lg font-bold text-slate-900">Edit User Details</h3>
                <button onClick={() => setIsEditOpen(false)} className="text-slate-400 hover:text-slate-600">
                  ✕
                </button>
              </div>
              <form onSubmit={handleEditUserSubmit} className="space-y-3">
                <div>
                  <label className="text-xs font-semibold text-slate-700">Display Name</label>
                  <input
                    type="text"
                    required
                    value={editDisplayName}
                    onChange={(e) => setEditDisplayName(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 mt-1"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-700">Phone Number</label>
                  <input
                    type="text"
                    value={editPhone}
                    onChange={(e) => setEditPhone(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 mt-1"
                  />
                </div>
                <div className="flex justify-end gap-2 pt-3">
                  <Button variant="outline" size="sm" type="button" onClick={() => setIsEditOpen(false)}>
                    Cancel
                  </Button>
                  <Button variant="primary" size="sm" type="submit" disabled={isSavingEdit}>
                    {isSavingEdit ? 'Saving...' : 'Save Changes'}
                  </Button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Role Assignment Modal */}
        {roleModalUser && (
          <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 z-50">
            <div className="bg-white rounded-xl max-w-md w-full p-6 shadow-2xl space-y-4">
              <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                <h3 className="text-lg font-bold text-slate-900">Assign Role to {roleModalUser.displayName}</h3>
                <button onClick={() => setRoleModalUser(null)} className="text-slate-400 hover:text-slate-600">
                  ✕
                </button>
              </div>
              <form onSubmit={handleAddRoleSubmit} className="space-y-4">
                <div>
                  <label className="text-xs font-semibold text-slate-700">Role</label>
                  <select
                    value={newRoleKey}
                    onChange={(e) => setNewRoleKey(e.target.value as any)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 mt-1"
                  >
                    <option value={ROLE_KEYS.PLATFORM_MANAGER}>Platform Manager</option>
                    <option value={ROLE_KEYS.HOSTEL_OWNER}>Hostel Owner</option>
                    <option value={ROLE_KEYS.PROPERTY_MANAGER_WARDEN}>Property Manager / Warden</option>
                    <option value={ROLE_KEYS.STUDENT_TENANT}>Student / Tenant</option>
                    <option value={ROLE_KEYS.SUPER_ADMIN}>Super Admin</option>
                  </select>
                </div>

                {newRoleKey === ROLE_KEYS.PLATFORM_MANAGER && (
                  <div>
                    <label className="text-xs font-semibold text-slate-700">Assigned City Scope</label>
                    <input
                      type="text"
                      value={newRoleScopeIds}
                      onChange={(e) => setNewRoleScopeIds(e.target.value)}
                      className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 mt-1"
                      placeholder="e.g. Bengaluru, Kota"
                    />
                  </div>
                )}

                {newRoleKey === ROLE_KEYS.PROPERTY_MANAGER_WARDEN && (
                  <div>
                    <label className="text-xs font-semibold text-slate-700">Assigned Property</label>
                    <select
                      value={newRoleScopeIds}
                      onChange={(e) => setNewRoleScopeIds(e.target.value)}
                      className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 mt-1"
                    >
                      <option value="">Select Property</option>
                      {availableProperties.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} ({p.city})
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                  <Button variant="outline" size="sm" type="button" onClick={() => setRoleModalUser(null)}>
                    Cancel
                  </Button>
                  <Button variant="primary" size="sm" type="submit" disabled={isUpdatingRole}>
                    {isUpdatingRole ? 'Assigning...' : 'Confirm Assignment'}
                  </Button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Sessions Inspection Drawer */}
        {sessionModalUser && (
          <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs flex justify-end z-50 animate-fadeIn">
            <div className="w-full max-w-lg bg-white h-full shadow-2xl p-6 overflow-y-auto space-y-6">
              <div className="flex items-center justify-between border-b border-slate-200 pb-4">
                <div>
                  <h2 className="text-lg font-bold text-slate-900">Device & Session Registry</h2>
                  <p className="text-xs text-slate-500">User: {sessionModalUser.displayName}</p>
                </div>
                <button
                  onClick={() => setSessionModalUser(null)}
                  className="text-slate-400 hover:text-slate-600 text-lg font-semibold"
                >
                  ✕
                </button>
              </div>

              <div className="flex items-center justify-between bg-slate-50 p-3 rounded-lg">
                <span className="text-xs text-slate-600 font-medium">Single active session enforced.</span>
                <Button variant="danger" size="sm" onClick={handleRevokeAllSessions}>
                  Revoke All Sessions
                </Button>
              </div>

              <div className="space-y-3">
                {isLoadingSessions ? (
                  <p className="text-sm text-slate-400 py-6 text-center">Loading registered sessions...</p>
                ) : userSessions.length === 0 ? (
                  <p className="text-sm text-slate-400 py-6 text-center">No active or historical sessions recorded.</p>
                ) : (
                  userSessions.map((s) => (
                    <div
                      key={s._id}
                      className={`p-3.5 rounded-lg border text-xs space-y-1 ${
                        s.isActive ? 'border-emerald-200 bg-emerald-50/40' : 'border-slate-200 bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-slate-900">
                          {s.deviceLabel || 'Browser Session'} ({s.browser || 'Unknown'} on {s.operatingSystem || 'OS'})
                        </span>
                        <Badge variant={s.isActive ? 'success' : 'neutral'} size="sm">
                          {s.isActive ? 'Active' : 'Revoked'}
                        </Badge>
                      </div>
                      <p className="text-slate-500 font-mono">Clerk Session: {s.clerkSessionId}</p>
                      <p className="text-slate-400">Created: {formatDate(s.createdAt)}</p>
                      {s.revokedAt && (
                        <p className="text-rose-500">
                          Revoked at: {formatDate(s.revokedAt)} ({s.revocationReason})
                        </p>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </AdminShell>
  );
}
