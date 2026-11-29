'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { useAuth } from '@clerk/nextjs';
import { useWorkspace } from '../../../context/WorkspaceContext';
import { usePermissions } from '../../../hooks/usePermissions';
import { tenantApi } from '../../../lib/tenant-api';
import { propertyApi } from '../../../lib/property-api';
import { SanitizedTenant, TenantStatus, CreateTenantPayload } from '../../../types/tenant';
import { Property } from '../../../types/property';
import { Card } from '../../../design-system/Card';
import { Badge } from '../../../design-system/Badge';
import { Button } from '../../../design-system/Button';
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

      setTenants(res.tenants);
      setTotal(res.pagination.total);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load tenant records.');
    } finally {
      setIsLoading(false);
    }
  }, [getToken, activeRoleKey, statusFilter, searchQuery]);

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

    setIsSubmitting(true);
    setError(null);
    try {
      const token = await getToken();
      if (!token) throw new Error('Authentication required.');

      const payload: CreateTenantPayload = {
        propertyId: formPropertyId,
        profileSnapshot: {
          fullName: formFullName.trim(),
          email: formEmail.trim(),
          phone: formPhone.trim() || undefined,
          idProofType: formIdProofType,
          idProofNumber: formIdProofNumber.trim() || undefined,
        },
        emergencyContact: formEmergencyName.trim()
          ? {
              name: formEmergencyName.trim(),
              relationship: formEmergencyRel.trim(),
              phone: formEmergencyPhone.trim() || undefined,
            }
          : undefined,
        status: formInitialStatus,
      };

      await tenantApi.createTenant(token, payload, activeRoleKey || undefined);
      setSuccessMessage('Tenant record registered successfully.');
      setShowCreateModal(false);

      // Reset form
      setFormFullName('');
      setFormEmail('');
      setFormPhone('');
      setFormIdProofNumber('');
      setFormEmergencyName('');
      setFormEmergencyPhone('');

      fetchTenants();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create tenant record.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const statusBadge = (status: TenantStatus) => {
    switch (status) {
      case 'active':
        return <Badge variant="lime" dot>Active Resident</Badge>;
      case 'pending':
        return <Badge variant="neutral" dot>Onboarding Pending</Badge>;
      case 'moved_out':
        return <Badge variant="neutral">Moved Out</Badge>;
      case 'inactive':
      default:
        return <Badge variant="outline">Inactive</Badge>;
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 mb-1">
            <span className="text-xs font-bold text-[#2563EB] uppercase tracking-wider">
              {canManageTenants ? 'Resident Management' : 'Resident Profile'}
            </span>
            <span className="text-xs text-[#64748B]">({total} records)</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#102A43] tracking-tight">
            {canManageTenants ? 'Tenant Records & Onboarding' : 'My Resident Profile'}
          </h1>
          <p className="text-xs sm:text-sm text-[#172B4D] mt-1 max-w-2xl">
            {canManageTenants
              ? 'Maintain verified tenant identity snapshots, emergency contacts, bed assignments, and compliance documents.'
              : 'Your verified resident registration details, allocated bed, and stay information.'}
          </p>
        </div>

        {canManageTenants && (
          <Button
            variant="primary"
            size="sm"
            onClick={() => setShowCreateModal(true)}
            arrowIcon
          >
            Register New Tenant
          </Button>
        )}
      </div>

      {/* Success / Error Alerts */}
      {successMessage && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl text-xs flex justify-between items-center">
          <span>{successMessage}</span>
          <button onClick={() => setSuccessMessage(null)} className="font-bold hover:underline">
            ✕
          </button>
        </div>
      )}

      {error && (
        <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 rounded-xl text-xs flex justify-between items-center">
          <span>{error}</span>
          <button onClick={() => setError(null)} className="font-bold hover:underline">
            ✕
          </button>
        </div>
      )}

      {/* Filter and Search Bar */}
      <Card variant="base" padding="md" rounded="cardSm" className="space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          {/* Status Tabs */}
          <div className="flex flex-wrap gap-1 bg-[#F0F5F2] p-1 rounded-xl">
            {(['all', 'active', 'pending', 'moved_out', 'inactive'] as const).map((tab) => (
              <button
                key={tab}
                onClick={() => setStatusFilter(tab)}
                className={`text-xs font-semibold px-3 py-1.5 rounded-lg capitalize transition-colors ${
                  statusFilter === tab
                    ? 'bg-white text-[#2563EB] shadow-xs'
                    : 'text-[#172B4D] hover:text-[#102A43]'
                }`}
              >
                {tab === 'all' ? 'All Records' : tab.replace('_', ' ')}
              </button>
            ))}
          </div>

          {/* Search box */}
          <div className="flex items-center gap-2">
            <input
              type="text"
              placeholder="Search by name, email..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="text-xs px-3 py-1.5 rounded-xl border border-[#E2E8F0] bg-white text-[#102A43] placeholder-[#64748B] w-48 sm:w-64 focus:outline-none focus:border-[#2563EB]"
            />
          </div>
        </div>
      </Card>

      {/* Tenants Listing */}
      {isLoading ? (
        <div className="p-12 text-center text-[#64748B] text-sm animate-pulse">
          Loading tenant records...
        </div>
      ) : tenants.length === 0 ? (
        <Card variant="base" padding="lg" rounded="card" className="text-center py-12 space-y-3">
          <div className="w-12 h-12 rounded-full bg-[#EFF6FF] text-[#2563EB] flex items-center justify-center mx-auto text-xl">
            👤
          </div>
          <h3 className="font-bold text-base text-[#102A43]">No Tenant Records Found</h3>
          <p className="text-xs text-[#64748B] max-w-sm mx-auto">
            {canManageTenants
              ? 'There are no tenant records matching the current filter criteria. Click "Register New Tenant" to onboard a resident.'
              : 'You do not currently have an active resident record associated with this account.'}
          </p>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {tenants.map((t) => (
            <Card
              key={t.id}
              variant="base"
              padding="md"
              rounded="card"
              className="flex flex-col justify-between space-y-4 hover:border-[#2563EB] transition-colors"
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-extrabold text-base text-[#102A43]">
                      {t.profileSnapshot.fullName}
                    </h3>
                    <p className="text-xs text-[#64748B] truncate">{t.profileSnapshot.email}</p>
                  </div>
                  {statusBadge(t.status)}
                </div>

                <div className="space-y-1.5 text-xs text-[#172B4D] bg-[#FAFDFB] p-3 rounded-xl border border-[#EFF6FF]">
                  <div className="flex justify-between">
                    <span className="text-[#64748B]">Phone:</span>
                    <span className="font-medium text-[#102A43]">{t.profileSnapshot.phone || 'N/A'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#64748B]">Property:</span>
                    <span className="font-medium text-[#102A43] truncate max-w-[160px]">
                      {t.property?.name || 'Assigned Property'}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#64748B]">Bed Allocation:</span>
                    <span className="font-medium text-[#2563EB]">
                      {t.activeAllocation
                        ? `Bed ${t.activeAllocation.bedId.substring(0, 6)}...`
                        : 'Unallocated'}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#64748B]">Registered:</span>
                    <span className="text-[#64748B]">{formatDate(t.createdAt)}</span>
                  </div>
                </div>

                {t.emergencyContact?.name && (
                  <div className="text-[11px] text-[#64748B] px-1">
                    Emergency: <span className="font-medium text-[#102A43]">{t.emergencyContact.name}</span> ({t.emergencyContact.relationship || 'Contact'})
                  </div>
                )}
              </div>

              <div className="pt-2 border-t border-[#EFF6FF] flex items-center justify-between gap-2">
                <Link
                  href={`/workspace/tenants/${t.id}`}
                  className="text-xs font-bold text-[#2563EB] hover:underline"
                >
                  View Details & Documents →
                </Link>

                {canManageTenants && !t.activeAllocation && (
                  <Link
                    href={`/workspace/allocations?tenantId=${t.id}&propertyId=${t.propertyId}`}
                    className="text-[11px] font-semibold px-2.5 py-1 rounded-lg bg-[#EFF6FF] text-[#2563EB] hover:bg-[#2563EB] hover:text-white transition"
                  >
                    Allocate Bed
                  </Link>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Onboard / Register Tenant Modal (Owner/Warden) */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-xl border border-[#E2E8F0] space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
              <h2 className="text-lg font-bold text-[#102A43]">Register Resident Tenant</h2>
              <button
                onClick={() => setShowCreateModal(false)}
                className="text-[#64748B] hover:text-[#102A43] font-bold"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleCreateTenant} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-[#172B4D] uppercase tracking-wider mb-1">
                  Hostel Property *
                </label>
                <select
                  value={formPropertyId}
                  onChange={(e) => setFormPropertyId(e.target.value)}
                  required
                  className="w-full text-xs px-3 py-2 rounded-xl border border-[#E2E8F0] bg-white text-[#102A43] focus:outline-none focus:border-[#2563EB]"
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
                  <label className="block text-xs font-bold text-[#172B4D] uppercase tracking-wider mb-1">
                    Full Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={formFullName}
                    onChange={(e) => setFormFullName(e.target.value)}
                    placeholder="e.g. Rahul Sharma"
                    className="w-full text-xs px-3 py-2 rounded-xl border border-[#E2E8F0] bg-white text-[#102A43] focus:outline-none focus:border-[#2563EB]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#172B4D] uppercase tracking-wider mb-1">
                    Primary Email *
                  </label>
                  <input
                    type="email"
                    required
                    value={formEmail}
                    onChange={(e) => setFormEmail(e.target.value)}
                    placeholder="e.g. rahul@example.com"
                    className="w-full text-xs px-3 py-2 rounded-xl border border-[#E2E8F0] bg-white text-[#102A43] focus:outline-none focus:border-[#2563EB]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[#172B4D] uppercase tracking-wider mb-1">
                    Phone Contact
                  </label>
                  <input
                    type="text"
                    value={formPhone}
                    onChange={(e) => setFormPhone(e.target.value)}
                    placeholder="+91 98765 43210"
                    className="w-full text-xs px-3 py-2 rounded-xl border border-[#E2E8F0] bg-white text-[#102A43] focus:outline-none focus:border-[#2563EB]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#172B4D] uppercase tracking-wider mb-1">
                    Status
                  </label>
                  <select
                    value={formInitialStatus}
                    onChange={(e) => setFormInitialStatus(e.target.value as TenantStatus)}
                    className="w-full text-xs px-3 py-2 rounded-xl border border-[#E2E8F0] bg-white text-[#102A43] focus:outline-none focus:border-[#2563EB]"
                  >
                    <option value="active">Active</option>
                    <option value="pending">Pending Onboarding</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[#172B4D] uppercase tracking-wider mb-1">
                    ID Proof Type
                  </label>
                  <select
                    value={formIdProofType}
                    onChange={(e) => setFormIdProofType(e.target.value)}
                    className="w-full text-xs px-3 py-2 rounded-xl border border-[#E2E8F0] bg-white text-[#102A43] focus:outline-none focus:border-[#2563EB]"
                  >
                    <option value="aadhaar">Aadhaar Card</option>
                    <option value="passport">Passport</option>
                    <option value="voter_id">Voter ID</option>
                    <option value="driving_license">Driving License</option>
                    <option value="college_id">College ID</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#172B4D] uppercase tracking-wider mb-1">
                    ID Proof Number
                  </label>
                  <input
                    type="text"
                    value={formIdProofNumber}
                    onChange={(e) => setFormIdProofNumber(e.target.value)}
                    placeholder="e.g. XXXX-XXXX-1234"
                    className="w-full text-xs px-3 py-2 rounded-xl border border-[#E2E8F0] bg-white text-[#102A43] focus:outline-none focus:border-[#2563EB]"
                  />
                </div>
              </div>

              <div className="border-t border-[#EFF6FF] pt-3">
                <span className="block text-xs font-bold text-[#2563EB] mb-2 uppercase tracking-wider">
                  Emergency Contact (Optional)
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input
                    type="text"
                    value={formEmergencyName}
                    onChange={(e) => setFormEmergencyName(e.target.value)}
                    placeholder="Contact Name"
                    className="text-xs px-3 py-2 rounded-xl border border-[#E2E8F0] bg-white text-[#102A43] focus:outline-none focus:border-[#2563EB]"
                  />
                  <input
                    type="text"
                    value={formEmergencyRel}
                    onChange={(e) => setFormEmergencyRel(e.target.value)}
                    placeholder="Relationship"
                    className="text-xs px-3 py-2 rounded-xl border border-[#E2E8F0] bg-white text-[#102A43] focus:outline-none focus:border-[#2563EB]"
                  />
                  <input
                    type="text"
                    value={formEmergencyPhone}
                    onChange={(e) => setFormEmergencyPhone(e.target.value)}
                    placeholder="Contact Phone"
                    className="text-xs px-3 py-2 rounded-xl border border-[#E2E8F0] bg-white text-[#102A43] focus:outline-none focus:border-[#2563EB]"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-[#E2E8F0]">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setShowCreateModal(false)}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  size="sm"
                  disabled={isSubmitting}
                >
                  {isSubmitting ? 'Registering...' : 'Register Tenant'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
