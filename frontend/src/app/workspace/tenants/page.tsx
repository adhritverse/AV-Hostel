'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { useAuth } from '@clerk/nextjs';
import { useWorkspace } from '../../../context/WorkspaceContext';
import { usePermissions } from '../../../hooks/usePermissions';
import { tenantApi } from '../../../lib/tenant-api';
import { propertyApi } from '../../../lib/property-api';
import { SanitizedTenant, TenantStatus, CreateTenantPayload, CreateTenantResponse } from '../../../types/tenant';
import { Property } from '../../../types/property';
import {
  PropertyManagerPageHeader,
  PropertyManagerFilterBar,
  PropertyManagerStatusBadge,
  PropertyManagerEmptyState,
  PropertyManagerLoadingState,
  PropertyManagerPropertySelector,
} from '../../../components/property-manager';
import { formatDate } from '../../../lib/format';

export default function TenantsWorkspacePage() {
  const { getToken } = useAuth();
  const { activeRoleKey } = useWorkspace();
  const { isOwner, isWarden } = usePermissions();

  const canManageTenants = isOwner || isWarden;

  const [tenants, setTenants] = useState<SanitizedTenant[]>([]);
  const [total, setTotal] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Filters
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [properties, setProperties] = useState<Property[]>([]);
  const [selectedPropertyId, setSelectedPropertyId] = useState<string>('all');

  // Register / Onboard Tenant Modal (Owner/Warden action)
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formPropertyId, setFormPropertyId] = useState('');
  const [formFullName, setFormFullName] = useState('');
  const [formEmail, setFormEmail] = useState('');
  const [formPhone, setFormPhone] = useState('');
  const [formIdProofType, setFormIdProofType] = useState('aadhaar');
  const [formIdProofNumber, setFormIdProofNumber] = useState('');
  const [formEmergencyName, setFormEmergencyName] = useState('');
  const [formEmergencyRel, setFormEmergencyRel] = useState('Parent');
  const [formEmergencyPhone, setFormEmergencyPhone] = useState('');
  const [formInitialStatus, setFormInitialStatus] = useState<TenantStatus>('active');
  const [registrationResult, setRegistrationResult] = useState<CreateTenantResponse | null>(null);

  // Load properties for owner/warden to populate dropdown
  useEffect(() => {
    async function loadProperties() {
      if (!canManageTenants) return;
      try {
        const token = await getToken();
        if (token && activeRoleKey) {
          const props = await propertyApi.listProperties(token, undefined, activeRoleKey);
          setProperties(props);
          if (props.length > 0) {
            setFormPropertyId(props[0].id);
          }
        }
      } catch (err) {
        console.error('Failed to load properties for tenant onboarding:', err);
      }
    }
    loadProperties();
  }, [getToken, activeRoleKey, canManageTenants]);

  // Load Tenants
  const fetchTenants = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const token = await getToken();
      if (!token) throw new Error('Authentication required.');

      const queryStatus = statusFilter !== 'all' ? (statusFilter as TenantStatus) : undefined;
      const res = await tenantApi.listTenants(
        token,
        {
          status: queryStatus,
          search: searchQuery.trim() || undefined,
          limit: 50,
        },
        activeRoleKey || undefined
      );

      let filteredTenants = res.tenants;
      if (selectedPropertyId !== 'all') {
        filteredTenants = filteredTenants.filter(
          (t) => t.propertyId === selectedPropertyId || t.property?.id === selectedPropertyId
        );
      }

      setTenants(filteredTenants);
      setTotal(res.pagination.total);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load tenant records.');
    } finally {
      setIsLoading(false);
    }
  }, [getToken, activeRoleKey, statusFilter, searchQuery, selectedPropertyId]);

  useEffect(() => {
    let ignore = false;
    queueMicrotask(() => {
      if (!ignore) {
        void fetchTenants();
      }
    });
    return () => {
      ignore = true;
    };
  }, [fetchTenants]);

  // Handle Create Tenant
  const handleCreateTenant = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formPropertyId) {
      setError('Please select an accommodation property.');
      return;
    }
    if (!formFullName.trim() || !formEmail.trim()) {
      setError('Full name and email are mandatory.');
      return;
    }

    try {
      setIsSubmitting(true);
      setError(null);
      const token = await getToken();
      if (!token) throw new Error('Authentication required.');

      const payload: CreateTenantPayload = {
        propertyId: formPropertyId,
        status: formInitialStatus,
        profileSnapshot: {
          fullName: formFullName.trim(),
          email: formEmail.trim(),
          phone: formPhone.trim() || undefined,
          idProofType: formIdProofNumber.trim() ? formIdProofType : undefined,
          idProofNumber: formIdProofNumber.trim() || undefined,
        },
        emergencyContact: formEmergencyName.trim()
          ? {
              name: formEmergencyName.trim(),
              relationship: formEmergencyRel.trim() || undefined,
              phone: formEmergencyPhone.trim() || undefined,
            }
          : undefined,
      };

      const result = await tenantApi.createTenant(token, payload, activeRoleKey || undefined);

      setRegistrationResult(result);
      setSuccessMessage(result.message);
      await fetchTenants();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to register tenant.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCloseCreateModal = () => {
    setShowCreateModal(false);
    setRegistrationResult(null);
    setFormFullName('');
    setFormEmail('');
    setFormPhone('');
    setFormIdProofNumber('');
    setFormEmergencyName('');
    setFormEmergencyPhone('');
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <PropertyManagerPageHeader
        title="Resident Tenant Directory"
        subtitle="Manage resident student profiles, emergency contacts, bed allocations, and KYC dossiers."
        breadcrumbs={[
          { label: 'Workspace', href: '/workspace' },
          { label: 'Tenants' },
        ]}
        badge={
          <span className="text-xs font-semibold px-2 py-0.5 rounded-md bg-blue-50 text-[#2563EB] border border-blue-200">
            {total} Total Residents
          </span>
        }
        actions={
          canManageTenants && (
            <button
              type="button"
              onClick={() => setShowCreateModal(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#2563EB] text-white hover:bg-[#1D4ED8] transition-colors shadow-2xs"
            >
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
              </svg>
              <span>Add Tenant</span>
            </button>
          )
        }
      />

      {/* Alerts */}
      {successMessage && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl text-xs flex justify-between items-center animate-in fade-in">
          <span>{successMessage}</span>
          <button
            onClick={() => setSuccessMessage(null)}
            className="font-bold hover:text-emerald-950 p-1"
          >
            ✕
          </button>
        </div>
      )}

      {error && (
        <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 rounded-xl text-xs flex justify-between items-center animate-in fade-in">
          <span>{error}</span>
          <button
            onClick={() => setError(null)}
            className="font-bold hover:text-rose-950 p-1"
          >
            ✕
          </button>
        </div>
      )}

      {/* Filter and Search Bar */}
      <PropertyManagerFilterBar
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        searchPlaceholder="Search by name, email, phone..."
        filters={
          <>
            {/* Status Pills */}
            <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg">
              {(['all', 'active', 'pending', 'moved_out', 'inactive'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setStatusFilter(tab)}
                  className={`text-[11px] font-semibold px-2.5 py-1 rounded-md capitalize transition-colors ${
                    statusFilter === tab
                      ? 'bg-white text-[#2563EB] shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab === 'all' ? 'All' : tab.replace('_', ' ')}
                </button>
              ))}
            </div>

            {/* Property Selector */}
            {properties.length > 1 && (
              <PropertyManagerPropertySelector
                properties={properties}
                selectedPropertyId={selectedPropertyId}
                onChange={setSelectedPropertyId}
              />
            )}
          </>
        }
      />

      {/* Data Section */}
      {isLoading ? (
        <PropertyManagerLoadingState label="Loading tenant records..." />
      ) : tenants.length === 0 ? (
        <PropertyManagerEmptyState
          title="No Tenant Records Found"
          description={
            canManageTenants
              ? 'No residents match your filter criteria. Register a resident student to begin tenancy management.'
              : 'You do not currently have an active resident record associated with this account.'
          }
          action={
            canManageTenants
              ? {
                  label: 'Register New Tenant',
                  onClick: () => setShowCreateModal(true),
                }
              : undefined
          }
        />
      ) : (
        <div className="space-y-4">
          {/* Desktop Table View */}
          <div className="hidden lg:block bg-white rounded-xl border border-slate-200/90 shadow-[0_1px_3px_rgb(0,0,0,0.02)] overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="bg-slate-50/75 border-b border-slate-200 text-[#64748B] font-semibold">
                    <th className="py-3 px-4">Resident</th>
                    <th className="py-3 px-4">Property</th>
                    <th className="py-3 px-4">Bed Allocation</th>
                    <th className="py-3 px-4">Emergency Contact</th>
                    <th className="py-3 px-4">Registered Date</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-[#102A43]">
                  {tenants.map((t) => (
                    <tr key={t.id} className="hover:bg-slate-50/60 transition-colors">
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900">
                          {t.profileSnapshot.fullName}
                        </div>
                        <div className="text-[11px] text-slate-500 font-mono">
                          {t.profileSnapshot.email} {t.profileSnapshot.phone ? `• ${t.profileSnapshot.phone}` : ''}
                        </div>
                      </td>
                      <td className="py-3 px-4 font-medium text-slate-700">
                        {t.property?.name || 'Assigned Property'}
                      </td>
                      <td className="py-3 px-4">
                        {t.activeAllocation ? (
                          <span className="font-semibold text-[#2563EB]">
                            Active ({t.activeAllocation.bedId.substring(0, 6)}...)
                          </span>
                        ) : (
                          <span className="text-slate-400">Unallocated</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-slate-600">
                        {t.emergencyContact?.name ? (
                          <div>
                            <span className="font-medium text-slate-800">{t.emergencyContact.name}</span>
                            <span className="text-[11px] text-slate-400 block">
                              {t.emergencyContact.relationship || 'Contact'} {t.emergencyContact.phone ? `• ${t.emergencyContact.phone}` : ''}
                            </span>
                          </div>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-slate-500 font-mono">
                        {formatDate(t.createdAt)}
                      </td>
                      <td className="py-3 px-4">
                        <PropertyManagerStatusBadge status={t.status} />
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="flex items-center justify-end gap-2">
                          <Link
                            href={`/workspace/tenants/${t.id}`}
                            className="text-xs font-semibold text-[#2563EB] hover:underline"
                          >
                            Profile
                          </Link>
                          {canManageTenants && !t.activeAllocation && (
                            <Link
                              href={`/workspace/allocations?tenantId=${t.id}&propertyId=${t.propertyId}`}
                              className="px-2 py-1 rounded-md text-[11px] font-semibold bg-blue-50 text-blue-700 hover:bg-blue-100 transition-colors"
                            >
                              Allocate Bed
                            </Link>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Mobile / Tablet Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:hidden gap-4">
            {tenants.map((t) => (
              <div
                key={t.id}
                className="bg-white rounded-xl border border-slate-200/90 shadow-[0_1px_3px_rgb(0,0,0,0.02)] p-4 flex flex-col justify-between space-y-3"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="font-bold text-sm text-[#102A43]">
                        {t.profileSnapshot.fullName}
                      </h3>
                      <p className="text-xs text-[#64748B] truncate">{t.profileSnapshot.email}</p>
                    </div>
                    <PropertyManagerStatusBadge status={t.status} />
                  </div>

                  <div className="mt-3 space-y-1.5 text-xs bg-slate-50 p-2.5 rounded-lg border border-slate-100">
                    <div className="flex justify-between">
                      <span className="text-slate-500">Phone:</span>
                      <span className="font-medium text-slate-800">{t.profileSnapshot.phone || 'N/A'}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">Property:</span>
                      <span className="font-medium text-slate-800 truncate max-w-[150px]">
                        {t.property?.name || 'Assigned Property'}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">Allocation:</span>
                      <span className="font-semibold text-[#2563EB]">
                        {t.activeAllocation ? 'Allocated' : 'Unallocated'}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="pt-2 border-t border-slate-100 flex items-center justify-between">
                  <Link
                    href={`/workspace/tenants/${t.id}`}
                    className="text-xs font-semibold text-[#2563EB] hover:underline"
                  >
                    View KYC Dossier →
                  </Link>
                  {canManageTenants && !t.activeAllocation && (
                    <Link
                      href={`/workspace/allocations?tenantId=${t.id}&propertyId=${t.propertyId}`}
                      className="text-[11px] font-semibold px-2.5 py-1 rounded-lg bg-blue-50 text-blue-700 hover:bg-blue-100 transition-colors"
                    >
                      Allocate
                    </Link>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Onboard / Register Tenant Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs animate-in fade-in">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-xl border border-slate-200 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-base font-bold text-[#102A43]">
                {registrationResult ? 'Tenant Registered' : 'Register Resident Tenant'}
              </h2>
              <button
                type="button"
                onClick={handleCloseCreateModal}
                className="text-slate-400 hover:text-slate-700 font-bold p-1"
              >
                ✕
              </button>
            </div>

            {registrationResult ? (
              <div className="space-y-4 py-2 animate-in fade-in">
                <div className="flex items-center gap-3 p-4 rounded-xl border bg-slate-50 border-slate-200">
                  <div
                    className={`w-10 h-10 rounded-full flex items-center justify-center text-white shrink-0 ${
                      registrationResult.accountLinked ? 'bg-emerald-600' : 'bg-amber-500'
                    }`}
                  >
                    {registrationResult.accountLinked ? (
                      <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                      </svg>
                    ) : (
                      <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                      </svg>
                    )}
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">
                      {registrationResult.tenant.profileSnapshot.fullName}
                    </h3>
                    <p className="text-xs text-slate-600 font-medium">
                      {registrationResult.tenant.profileSnapshot.email}
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Property: <span className="font-semibold text-slate-700">{registrationResult.tenant.property?.name || properties.find((p) => p.id === formPropertyId)?.name || 'Hostel'}</span>
                    </p>
                  </div>
                </div>

                <div
                  className={`p-4 rounded-xl border text-xs leading-relaxed ${
                    registrationResult.accountLinked
                      ? 'bg-emerald-50/80 border-emerald-200 text-emerald-900'
                      : 'bg-amber-50/80 border-amber-200 text-amber-900'
                  }`}
                >
                  <div className="font-bold flex items-center gap-1.5 mb-1 text-sm">
                    {registrationResult.accountLinked ? (
                      <>
                        <span>Existing AV Hostel Account Linked</span>
                        <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-full bg-emerald-200 text-emerald-800">Linked</span>
                      </>
                    ) : (
                      <>
                        <span>Invitation Created (Account Linking Pending)</span>
                        <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-full bg-amber-200 text-amber-800">Pending</span>
                      </>
                    )}
                  </div>
                  <p>
                    {registrationResult.accountLinked
                      ? 'An existing AV Hostel user account matched this normalized email. The resident record is now connected to their account, and the student can immediately view and manage their stay from their Resident Hub.'
                      : `No existing user account was found with email ${registrationResult.tenant.profileSnapshot.email}. An invitation has been created. When this student registers or logs in with this email, their resident profile will be linked automatically.`}
                  </p>
                </div>

                <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-xs space-y-1.5">
                  <div className="flex justify-between">
                    <span className="text-slate-500">Tenant Status:</span>
                    <span className="font-semibold capitalize text-slate-800">{registrationResult.tenant.status}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Invitation Status:</span>
                    <span className="font-semibold capitalize text-slate-800">{registrationResult.invitationStatus}</span>
                  </div>
                  {registrationResult.tenant.userId && (
                    <div className="flex justify-between">
                      <span className="text-slate-500">Linked User ID:</span>
                      <span className="font-mono text-[11px] text-slate-700">{registrationResult.tenant.userId}</span>
                    </div>
                  )}
                </div>

                <div className="flex flex-col sm:flex-row gap-2 pt-3 border-t border-slate-100">
                  <Link
                    href={`/workspace/allocations?tenantId=${registrationResult.tenant.id}&propertyId=${registrationResult.tenant.propertyId}`}
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-[#2563EB] text-white hover:bg-[#1D4ED8] transition-colors"
                  >
                    <span>Allocate Bed Now</span>
                    <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M14 5l7 7m0 0l-7 7m7-7H3" />
                    </svg>
                  </Link>
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery(registrationResult.tenant.profileSnapshot.email);
                      handleCloseCreateModal();
                    }}
                    className="inline-flex items-center justify-center px-4 py-2 rounded-lg text-xs font-medium border border-slate-200 text-slate-700 hover:bg-slate-50 transition-colors"
                  >
                    View in Resident Directory
                  </button>
                  <button
                    type="button"
                    onClick={handleCloseCreateModal}
                    className="inline-flex items-center justify-center px-3 py-2 rounded-lg text-xs font-medium text-slate-500 hover:text-slate-700 transition-colors sm:ml-auto"
                  >
                    Close
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleCreateTenant} className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Hostel Property *
                  </label>
                  <select
                    value={formPropertyId}
                    onChange={(e) => setFormPropertyId(e.target.value)}
                    required
                    className="w-full text-xs px-3 py-2 rounded-lg border border-slate-200 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 focus:border-[#2563EB]"
                  >
                    {properties.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.city})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                      Full Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={formFullName}
                      onChange={(e) => setFormFullName(e.target.value)}
                      placeholder="e.g. Rahul Sharma"
                      className="w-full text-xs px-3 py-2 rounded-lg border border-slate-200 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 focus:border-[#2563EB]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                      Primary Email *
                    </label>
                    <input
                      type="email"
                      required
                      value={formEmail}
                      onChange={(e) => setFormEmail(e.target.value)}
                      placeholder="e.g. rahul@example.com"
                      className="w-full text-xs px-3 py-2 rounded-lg border border-slate-200 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 focus:border-[#2563EB]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                      Phone Contact
                    </label>
                    <input
                      type="text"
                      value={formPhone}
                      onChange={(e) => setFormPhone(e.target.value)}
                      placeholder="+91 98765 43210"
                      className="w-full text-xs px-3 py-2 rounded-lg border border-slate-200 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 focus:border-[#2563EB]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                      Status
                    </label>
                    <select
                      value={formInitialStatus}
                      onChange={(e) => setFormInitialStatus(e.target.value as TenantStatus)}
                      className="w-full text-xs px-3 py-2 rounded-lg border border-slate-200 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 focus:border-[#2563EB]"
                    >
                      <option value="active">Active</option>
                      <option value="pending">Pending Onboarding</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                      ID Proof Type
                    </label>
                    <select
                      value={formIdProofType}
                      onChange={(e) => setFormIdProofType(e.target.value)}
                      className="w-full text-xs px-3 py-2 rounded-lg border border-slate-200 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 focus:border-[#2563EB]"
                    >
                      <option value="aadhaar">Aadhaar Card</option>
                      <option value="passport">Passport</option>
                      <option value="voter_id">Voter ID</option>
                      <option value="driving_license">Driving License</option>
                      <option value="college_id">College ID</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                      ID Proof Number
                    </label>
                    <input
                      type="text"
                      value={formIdProofNumber}
                      onChange={(e) => setFormIdProofNumber(e.target.value)}
                      placeholder="e.g. XXXX-XXXX-1234"
                      className="w-full text-xs px-3 py-2 rounded-lg border border-slate-200 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 focus:border-[#2563EB]"
                    />
                  </div>
                </div>

                <div className="border-t border-slate-100 pt-3">
                  <span className="block text-xs font-bold text-blue-600 mb-2 uppercase tracking-wider">
                    Emergency Contact (Optional)
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input
                      type="text"
                      value={formEmergencyName}
                      onChange={(e) => setFormEmergencyName(e.target.value)}
                      placeholder="Contact Name"
                      className="text-xs px-3 py-2 rounded-lg border border-slate-200 bg-white text-slate-900 focus:outline-none focus:border-[#2563EB]"
                    />
                    <input
                      type="text"
                      value={formEmergencyRel}
                      onChange={(e) => setFormEmergencyRel(e.target.value)}
                      placeholder="Relationship"
                      className="text-xs px-3 py-2 rounded-lg border border-slate-200 bg-white text-slate-900 focus:outline-none focus:border-[#2563EB]"
                    />
                    <input
                      type="text"
                      value={formEmergencyPhone}
                      onChange={(e) => setFormEmergencyPhone(e.target.value)}
                      placeholder="Contact Phone"
                      className="text-xs px-3 py-2 rounded-lg border border-slate-200 bg-white text-slate-900 focus:outline-none focus:border-[#2563EB]"
                    />
                  </div>
                </div>

                <div className="flex justify-end gap-2.5 pt-3 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={handleCloseCreateModal}
                    className="px-3.5 py-1.5 rounded-lg text-xs font-medium border border-slate-200 text-slate-700 hover:bg-slate-50 transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="px-4 py-1.5 rounded-lg text-xs font-semibold bg-[#2563EB] text-white hover:bg-[#1D4ED8] transition-colors shadow-2xs disabled:opacity-50"
                  >
                    {isSubmitting ? 'Registering...' : 'Register Tenant'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
