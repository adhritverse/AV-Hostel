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
import { MultiCitySelect } from '../../../components/common/MultiCitySelect';

// Helper for compact role badges
const ROLE_DISPLAY_NAMES: Record<string, string> = {
  [ROLE_KEYS.SUPER_ADMIN]: 'Super Admin',
  [ROLE_KEYS.PLATFORM_MANAGER]: 'Platform Manager',
  [ROLE_KEYS.HOSTEL_OWNER]: 'Hostel Owner',
  [ROLE_KEYS.PROPERTY_MANAGER_WARDEN]: 'Warden / Manager',
  [ROLE_KEYS.STUDENT_TENANT]: 'Student / Tenant',
};

function getRoleLabel(roleKey: string, fallbackName?: string): string {
  return ROLE_DISPLAY_NAMES[roleKey] || fallbackName || roleKey;
}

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

  // Active dropdown action menu state (user id or null)
  const [openActionMenuId, setOpenActionMenuId] = useState<string | null>(null);

  // Close action menu when clicking outside or scrolling
  useEffect(() => {
    const handleWindowClick = () => setOpenActionMenuId(null);
    window.addEventListener('click', handleWindowClick);
    return () => window.removeEventListener('click', handleWindowClick);
  }, []);

  // Provisioning form state
  const [createEmail, setCreateEmail] = useState('');
  const [createDisplayName, setCreateDisplayName] = useState('');
  const [createPhone, setCreatePhone] = useState('');
  const [createRoleKey, setCreateRoleKey] = useState<RoleKey>(ROLE_KEYS.STUDENT_TENANT);
  const [isCreating, setIsCreating] = useState(false);

  // Edit form state
  const [editDisplayName, setEditDisplayName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editRoleKey, setEditRoleKey] = useState<RoleKey>(ROLE_KEYS.STUDENT_TENANT);
  const [editScopeIds, setEditScopeIds] = useState('');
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

      // Check if role is changing
      const currentRole = editingUser.roleAssignments && editingUser.roleAssignments[0]?.roleKey;
      if (currentRole && currentRole !== editRoleKey) {
        const confirmChange = window.confirm(
          `Are you sure you want to change role from "${getRoleLabel(currentRole)}" to "${getRoleLabel(editRoleKey)}"?\n\nThis will replace the previous role and revoke previous permissions.`
        );
        if (!confirmChange) {
          setIsSavingEdit(false);
          return;
        }
      }

      let scopeType: any = undefined;
      let scopeIds: string[] = [];

      if (editRoleKey === ROLE_KEYS.SUPER_ADMIN) {
        scopeType = 'platform_all';
      } else if (editRoleKey === ROLE_KEYS.PLATFORM_MANAGER) {
        scopeType = 'assigned_city';
        scopeIds = editScopeIds ? editScopeIds.split(',').map((s) => s.trim()).filter(Boolean) : ['Bengaluru'];
      } else if (editRoleKey === ROLE_KEYS.HOSTEL_OWNER) {
        scopeType = 'owned_property';
      } else if (editRoleKey === ROLE_KEYS.PROPERTY_MANAGER_WARDEN) {
        scopeType = 'assigned_property';
        scopeIds = editScopeIds ? [editScopeIds.trim()] : [];
      } else {
        scopeType = 'own_record';
      }

      const updated = await adminApi.updateUser(token, editingUser.id, {
        displayName: editDisplayName.trim() || undefined,
        phone: editPhone.trim() || undefined,
        roleKey: editRoleKey,
        scopeType,
        scopeIds,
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
              onChange={(e) => setStatusFilter(e.target.value as 'active' | 'suspended' | 'pending' | '')}
              className="px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
            >
              <option value="">All Statuses</option>
              <option value="active">Active</option>
              <option value="suspended">Suspended</option>
              <option value="pending">Pending</option>
            </select>
            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value as RoleKey | '')}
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

        {/* User Directory - Responsive Table & Mobile Cards */}
        <Card className="overflow-visible border border-slate-200/80 shadow-xs bg-white rounded-xl">
          {/* Desktop & Tablet Table */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-600">
              <thead className="bg-slate-50/90 text-[11px] uppercase tracking-wider font-semibold text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="px-5 py-3 w-[30%]">User Identity</th>
                  <th className="px-4 py-3 w-[26%]">Assigned Role</th>
                  <th className="px-4 py-3 w-[12%]">Status</th>
                  <th className="px-4 py-3 w-[14%] whitespace-nowrap">Created</th>
                  <th className="px-5 py-3 w-[18%] text-right">Actions</th>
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
                    const primaryRole = u.roleAssignments && u.roleAssignments.length > 0 ? u.roleAssignments[0] : null;

                    return (
                      <tr key={u.id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="px-5 py-3">
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="w-8 h-8 rounded-full bg-[#EFF6FF] text-[#2563EB] font-bold text-xs flex items-center justify-center shrink-0 border border-blue-200">
                              {u.displayName.charAt(0).toUpperCase()}
                            </div>
                            <div className="min-w-0">
                              <button
                                onClick={() => setSelectedUserDetail(u)}
                                className="font-semibold text-slate-900 hover:text-[#2563EB] text-left transition-colors truncate block max-w-[200px]"
                                title={u.displayName}
                              >
                                {u.displayName} {isSelf && <span className="text-[10px] text-blue-600 font-normal">(You)</span>}
                              </button>
                              <p className="text-[11px] text-slate-500 truncate max-w-[200px]" title={u.email}>
                                {u.email}
                              </p>
                              {u.phone && <p className="text-[10px] text-slate-400 truncate">{u.phone}</p>}
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          {primaryRole ? (
                            <span
                              title={`${primaryRole.roleName} (${primaryRole.scopeType})`}
                              className={`inline-flex items-center px-2.5 py-1 rounded-md text-[11px] font-semibold tracking-tight whitespace-nowrap ${
                                primaryRole.roleKey === ROLE_KEYS.SUPER_ADMIN
                                  ? 'bg-purple-50 text-purple-700 border border-purple-200'
                                  : primaryRole.roleKey === ROLE_KEYS.PLATFORM_MANAGER
                                  ? 'bg-blue-50 text-blue-700 border border-blue-200'
                                  : primaryRole.roleKey === ROLE_KEYS.HOSTEL_OWNER
                                  ? 'bg-amber-50 text-amber-700 border border-amber-200'
                                  : 'bg-slate-100 text-slate-700 border border-slate-200'
                              }`}
                            >
                              {getRoleLabel(primaryRole.roleKey, primaryRole.roleName)}
                            </span>
                          ) : (
                            <span className="text-xs text-slate-400">Student / Tenant</span>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                              u.status === 'active'
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : u.status === 'suspended'
                                ? 'bg-rose-50 text-rose-700 border border-rose-200'
                                : 'bg-amber-50 text-amber-700 border border-amber-200'
                            }`}
                          >
                            <span
                              className={`w-1.5 h-1.5 rounded-full ${
                                u.status === 'active'
                                  ? 'bg-emerald-500'
                                  : u.status === 'suspended'
                                  ? 'bg-rose-500'
                                  : 'bg-amber-500'
                              }`}
                            />
                            {u.status}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-500 whitespace-nowrap">
                          {formatDate(u.createdAt)}
                        </td>
                        <td className="px-5 py-3 text-right">
                          <div className="flex items-center justify-end gap-1 relative">
                            <button
                              type="button"
                              onClick={() => setSelectedUserDetail(u)}
                              className="px-2 py-1 text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors"
                            >
                              View
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingUser(u);
                                setEditDisplayName(u.displayName);
                                setEditPhone(u.phone || '');
                                const existingRole = u.roleAssignments && u.roleAssignments[0];
                                setEditRoleKey((existingRole?.roleKey as RoleKey) || ROLE_KEYS.STUDENT_TENANT);
                                setEditScopeIds(existingRole?.scopeIds ? existingRole.scopeIds.join(', ') : '');
                                setIsEditOpen(true);
                              }}
                              className="px-2 py-1 text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors"
                            >
                              Edit
                            </button>

                            {/* Dropdown 3-dot Action Menu for secondary operations */}
                            <div className="relative inline-block text-left">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setOpenActionMenuId(openActionMenuId === u.id ? null : u.id);
                                }}
                                aria-label="Open user actions"
                                className="p-1 rounded-md text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                              >
                                <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 20 20">
                                  <path d="M10 6a2 2 0 110-4 2 2 0 010 4zM10 12a2 2 0 110-4 2 2 0 010 4zM10 18a2 2 0 110-4 2 2 0 010 4z" />
                                </svg>
                              </button>

                              {openActionMenuId === u.id && (
                                <div
                                  onClick={(e) => e.stopPropagation()}
                                  className="absolute right-0 mt-1 w-44 rounded-lg bg-white shadow-xl border border-slate-200 py-1 z-50 animate-in fade-in zoom-in-95 duration-100"
                                >
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setRoleModalUser(u);
                                      setOpenActionMenuId(null);
                                    }}
                                    className="w-full text-left px-3 py-1.5 text-xs text-slate-700 hover:bg-slate-50 flex items-center gap-2"
                                  >
                                    <svg className="w-3.5 h-3.5 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
                                    </svg>
                                    Manage Roles
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      handleOpenSessions(u);
                                      setOpenActionMenuId(null);
                                    }}
                                    className="w-full text-left px-3 py-1.5 text-xs text-slate-700 hover:bg-slate-50 flex items-center gap-2"
                                  >
                                    <svg className="w-3.5 h-3.5 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                                    </svg>
                                    Active Sessions
                                  </button>
                                  <div className="my-1 border-t border-slate-100" />
                                  <button
                                    type="button"
                                    disabled={isSelf || updatingUserId === u.id}
                                    onClick={() => {
                                      handleToggleStatus(u);
                                      setOpenActionMenuId(null);
                                    }}
                                    className={`w-full text-left px-3 py-1.5 text-xs flex items-center gap-2 ${
                                      u.status === 'active'
                                        ? 'text-amber-700 hover:bg-amber-50'
                                        : 'text-emerald-700 hover:bg-emerald-50'
                                    } disabled:opacity-50`}
                                  >
                                    {u.status === 'active' ? 'Suspend Account' : 'Reactivate Account'}
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isSelf || updatingUserId === u.id}
                                    onClick={() => {
                                      handleDeleteUser(u);
                                      setOpenActionMenuId(null);
                                    }}
                                    className="w-full text-left px-3 py-1.5 text-xs text-rose-600 hover:bg-rose-50 flex items-center gap-2 disabled:opacity-50"
                                  >
                                    Delete User
                                  </button>
                                </div>
                              )}
                            </div>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Mobile User Cards Layout */}
          <div className="md:hidden divide-y divide-slate-100">
            {isLoading ? (
              <div className="p-8 text-center text-xs text-slate-400">Loading user directory...</div>
            ) : users.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-400">No users found.</div>
            ) : (
              users.map((u) => {
                const isSelf = u.id === currentUser?.id || u.clerkUserId === currentUser?.clerkUserId;
                const roles = u.roleAssignments || [];
                return (
                  <div key={u.id} className="p-4 space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-8 h-8 rounded-full bg-blue-50 text-blue-600 font-bold text-xs flex items-center justify-center shrink-0 border border-blue-200">
                          {u.displayName.charAt(0).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <button
                            onClick={() => setSelectedUserDetail(u)}
                            className="font-semibold text-slate-900 text-xs text-left truncate block max-w-[180px]"
                          >
                            {u.displayName} {isSelf && <span className="text-[10px] text-blue-600">(You)</span>}
                          </button>
                          <p className="text-[11px] text-slate-500 truncate max-w-[180px]">{u.email}</p>
                        </div>
                      </div>
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider shrink-0 ${
                          u.status === 'active'
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : 'bg-rose-50 text-rose-700 border border-rose-200'
                        }`}
                      >
                        <span className={`w-1.5 h-1.5 rounded-full ${u.status === 'active' ? 'bg-emerald-500' : 'bg-rose-500'}`} />
                        {u.status}
                      </span>
                    </div>

                    {/* Roles Badges */}
                    <div className="flex flex-wrap gap-1">
                      {roles.map((ra) => (
                        <span
                          key={ra.id}
                          className="inline-flex px-1.5 py-0.5 rounded text-[10px] font-medium bg-slate-100 text-slate-700 border border-slate-200"
                        >
                          {getRoleLabel(ra.roleKey, ra.roleName)}
                        </span>
                      ))}
                    </div>

                    {/* Actions Row */}
                    <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-xs">
                      <span className="text-[10px] text-slate-400">{formatDate(u.createdAt)}</span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setSelectedUserDetail(u)}
                          className="px-2 py-1 rounded bg-slate-100 text-slate-700 font-medium text-[11px]"
                        >
                          View
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingUser(u);
                            setEditDisplayName(u.displayName);
                            setEditPhone(u.phone || '');
                            const existingRole = u.roleAssignments && u.roleAssignments[0];
                            setEditRoleKey((existingRole?.roleKey as RoleKey) || ROLE_KEYS.STUDENT_TENANT);
                            setEditScopeIds(existingRole?.scopeIds ? existingRole.scopeIds.join(', ') : '');
                            setIsEditOpen(true);
                          }}
                          className="px-2 py-1 rounded bg-slate-100 text-slate-700 font-medium text-[11px]"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => setRoleModalUser(u)}
                          className="px-2 py-1 rounded bg-blue-50 text-blue-700 font-medium text-[11px]"
                        >
                          Roles
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Pagination Bar */}
          {totalPages > 1 && (
            <div className="p-3 sm:p-4 border-t border-slate-200 flex items-center justify-between">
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
                    <label className="text-xs font-semibold text-slate-500 uppercase">Assigned Primary Role</label>
                    <Button variant="ghost" size="sm" onClick={() => setRoleModalUser(selectedUserDetail)}>
                      Change Role
                    </Button>
                  </div>
                  <div className="space-y-2">
                    {selectedUserDetail.roleAssignments && selectedUserDetail.roleAssignments.length > 0 ? (
                      selectedUserDetail.roleAssignments.slice(0, 1).map((ra) => (
                        <div key={ra.id} className="p-3 bg-slate-50 rounded-lg flex items-center justify-between text-xs border border-slate-200/60">
                          <div>
                            <span className="font-semibold text-slate-800">{getRoleLabel(ra.roleKey, ra.roleName)}</span>
                            <span className="text-slate-400 block">Scope: {ra.scopeType} {ra.scopeIds.length > 0 ? `(${ra.scopeIds.join(', ')})` : ''}</span>
                          </div>
                          <span className="text-[10px] font-bold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                            Active Primary
                          </span>
                        </div>
                      ))
                    ) : (
                      <p className="text-xs text-slate-400">No active role assigned.</p>
                    )}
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
                    onChange={(e) => setCreateRoleKey(e.target.value as RoleKey)}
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
                <div>
                  <label className="text-xs font-semibold text-slate-700">Assigned Primary Role (Single Role)</label>
                  <select
                    value={editRoleKey}
                    onChange={(e) => setEditRoleKey(e.target.value as RoleKey)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 mt-1"
                  >
                    <option value={ROLE_KEYS.STUDENT_TENANT}>Student / Tenant</option>
                    <option value={ROLE_KEYS.HOSTEL_OWNER}>Hostel Owner</option>
                    <option value={ROLE_KEYS.PLATFORM_MANAGER}>Platform Manager</option>
                    <option value={ROLE_KEYS.PROPERTY_MANAGER_WARDEN}>Property Manager / Warden</option>
                    <option value={ROLE_KEYS.SUPER_ADMIN}>Super Admin</option>
                  </select>
                  <p className="text-[11px] text-slate-500 mt-1">
                    Changing the role replaces the previous role assignment immediately.
                  </p>
                </div>
                {editRoleKey === ROLE_KEYS.PLATFORM_MANAGER && (
                  <div>
                    <MultiCitySelect
                      label="Assigned Cities"
                      required
                      value={editScopeIds ? editScopeIds.split(',').map((s) => s.trim()).filter(Boolean) : []}
                      placeholder="Select authorized cities..."
                      onChange={(selectedCities) => {
                        setEditScopeIds(selectedCities.map((c) => c.name).join(', '));
                      }}
                    />
                    <span className="text-[10px] text-slate-500 mt-1 block">
                      Platform Manager will be granted oversight across these selected cities.
                    </span>
                  </div>
                )}
                {editRoleKey === ROLE_KEYS.PROPERTY_MANAGER_WARDEN && (
                  <div>
                    <label className="text-xs font-semibold text-slate-700">Assigned Property</label>
                    <select
                      value={editScopeIds}
                      onChange={(e) => setEditScopeIds(e.target.value)}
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
                <div>
                  <h3 className="text-lg font-bold text-slate-900">Change Role for {roleModalUser.displayName}</h3>
                  <p className="text-xs text-slate-500">Each user has exactly one primary role. Assigning a new role replaces the current role.</p>
                </div>
                <button onClick={() => setRoleModalUser(null)} className="text-slate-400 hover:text-slate-600">
                  ✕
                </button>
              </div>
              <form onSubmit={handleAddRoleSubmit} className="space-y-4">
                <div>
                  <label className="text-xs font-semibold text-slate-700">Role</label>
                  <select
                    value={newRoleKey}
                    onChange={(e) => setNewRoleKey(e.target.value as RoleKey)}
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
                    <MultiCitySelect
                      label="Assigned City Scope"
                      required
                      value={newRoleScopeIds ? newRoleScopeIds.split(',').map((s) => s.trim()).filter(Boolean) : []}
                      placeholder="Select authorized cities..."
                      onChange={(selectedCities) => {
                        setNewRoleScopeIds(selectedCities.map((c) => c.name).join(', '));
                      }}
                    />
                    <span className="text-[10px] text-slate-500 mt-1 block">
                      Platform Manager will be granted oversight across these selected cities.
                    </span>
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
                    {isUpdatingRole ? 'Updating Role...' : 'Confirm Role Replacement'}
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
