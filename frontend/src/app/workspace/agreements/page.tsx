'use client';

import React, { useState, useEffect, useCallback, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { useAuth } from '@clerk/nextjs';
import { useWorkspace } from '../../../context/WorkspaceContext';
import { usePermissions } from '../../../hooks/usePermissions';
import { agreementApi } from '../../../lib/agreement-api';
import { documentApi } from '../../../lib/document-api';
import { tenantApi } from '../../../lib/tenant-api';
import { propertyApi } from '../../../lib/property-api';
import {
  SanitizedAgreement,
  AgreementStatus,
  CreateAgreementPayload,
  TerminateAgreementPayload,
  AttachAgreementDocumentPayload,
} from '../../../types/agreement';
import { SanitizedTenant } from '../../../types/tenant';
import { Property } from '../../../types/property';
import { Card } from '../../../design-system/Card';
import { Badge } from '../../../design-system/Badge';
import { Button } from '../../../design-system/Button';
import { formatDate } from '../../../lib/format';
import { APP_NAME } from '../../../config/site';
import {
  PropertyManagerPageHeader,
  PropertyManagerStatusBadge,
} from '../../../components/property-manager';

function AgreementsContent() {
  const searchParams = useSearchParams();
  const preselectedTenantId = searchParams.get('tenantId') || '';
  const preselectedPropertyId = searchParams.get('propertyId') || '';

  const { getToken } = useAuth();
  const { activeRoleKey } = useWorkspace();
  const { isOwner, isWarden } = usePermissions();
  const canManage = isOwner || isWarden;

  const [agreements, setAgreements] = useState<SanitizedAgreement[]>([]);
  const [total, setTotal] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Filters
  const [statusFilter, setStatusFilter] = useState<string>('all');

  // Create Agreement Modal
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [properties, setProperties] = useState<Property[]>([]);
  const [tenants, setTenants] = useState<SanitizedTenant[]>([]);

  // Form State
  const [formTenantId, setFormTenantId] = useState(preselectedTenantId);
  const [formPropertyId, setFormPropertyId] = useState(preselectedPropertyId);
  const [formStartDate, setFormStartDate] = useState('');
  const [formEndDate, setFormEndDate] = useState('');
  const [formTerms, setFormTerms] = useState(
    `Standard ${APP_NAME} academic stay agreement with 30-day notice period and house rules adherence.`
  );
  const [formDocAssetId, setFormDocAssetId] = useState('');

  // Attach Document Modal State
  const [showAttachModal, setShowAttachModal] = useState(false);
  const [selectedAgr, setSelectedAgr] = useState<SanitizedAgreement | null>(null);
  const [attachMode, setAttachMode] = useState<'upload' | 'manual'>('upload');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [attachAssetId, setAttachAssetId] = useState('');
  const [uploadStatus, setUploadStatus] = useState<string>('');
  const [isAttaching, setIsAttaching] = useState(false);
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);

  // Terminate Modal
  const [showTerminateModal, setShowTerminateModal] = useState(false);
  const [terminateReason, setTerminateReason] = useState('');
  const [isTerminating, setIsTerminating] = useState(false);

  // Fetch Agreements
  const fetchAgreements = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const token = await getToken();
      if (!token) throw new Error('Authentication required.');

      const queryStatus = statusFilter !== 'all' ? (statusFilter as AgreementStatus) : undefined;
      const res = await agreementApi.listAgreements(
        token,
        {
          status: queryStatus,
          limit: 50,
        },
        activeRoleKey || undefined
      );

      setAgreements(res.agreements);
      setTotal(res.pagination.total);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load agreements.');
    } finally {
      setIsLoading(false);
    }
  }, [getToken, activeRoleKey, statusFilter]);

  useEffect(() => {
    let ignore = false;
    queueMicrotask(() => {
      if (!ignore) {
        void fetchAgreements();
      }
    });
    return () => {
      ignore = true;
    };
  }, [fetchAgreements]);

  // Load properties & tenants for create modal
  useEffect(() => {
    if (!canManage) return;
    async function loadFormPrerequisites() {
      try {
        const token = await getToken();
        if (!token || !activeRoleKey) return;

        const [props, tenantsRes] = await Promise.all([
          propertyApi.listProperties(token, undefined, activeRoleKey),
          tenantApi.listTenants(token, { limit: 100 }, activeRoleKey),
        ]);

        setProperties(props);
        setTenants(tenantsRes.tenants);

        if (!formPropertyId && props.length > 0) {
          setFormPropertyId(props[0].id);
        }
        if (!formTenantId && tenantsRes.tenants.length > 0) {
          setFormTenantId(tenantsRes.tenants[0].id);
        }
      } catch (err) {
        console.error('Failed to load agreement prerequisites:', err);
      }
    }
    loadFormPrerequisites();
  }, [canManage, getToken, activeRoleKey, formPropertyId, formTenantId]);

  // Handle Create Agreement
  const handleCreateAgreement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formTenantId || !formPropertyId) {
      setError('Please select both a resident tenant and an accommodation property.');
      return;
    }

    const start = new Date(formStartDate).getTime();
    const end = new Date(formEndDate).getTime();
    if (end <= start) {
      setError('End date must be strictly after start date.');
      return;
    }

    setIsSubmitting(true);
    setError(null);
    try {
      const token = await getToken();
      if (!token) throw new Error('Authentication required.');

      const payload: CreateAgreementPayload = {
        tenantId: formTenantId,
        propertyId: formPropertyId,
        startDate: new Date(formStartDate).toISOString(),
        endDate: new Date(formEndDate).toISOString(),
        termsSummary: formTerms.trim() || undefined,
        documentAssetId: formDocAssetId.trim() || undefined,
      };

      await agreementApi.createAgreement(token, payload, activeRoleKey || undefined);
      setSuccessMessage('Rental agreement created successfully.');
      setShowCreateModal(false);
      fetchAgreements();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create agreement.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Handle Attach Signed Document (Direct File Upload PDF/JPG or Cloudinary Key)
  const handleAttachDocument = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedAgr) return;

    setError(null);
    setIsAttaching(true);

    try {
      const token = await getToken();
      if (!token) throw new Error('Authentication required.');

      let assetIdToAttach = '';

      if (attachMode === 'manual') {
        if (!attachAssetId.trim()) {
          setError('Document Asset ID / Cloudinary Key is required.');
          setIsAttaching(false);
          return;
        }
        assetIdToAttach = attachAssetId.trim();
      } else {
        // Mode: Upload file (PDF / JPG / PNG)
        if (!selectedFile) {
          setError('Please select a PDF or JPG/PNG document file to upload.');
          setIsAttaching(false);
          return;
        }

        if (selectedFile.size > 10 * 1024 * 1024) {
          setError('File size exceeds the 10MB limit.');
          setIsAttaching(false);
          return;
        }

        const ext = selectedFile.name.split('.').pop()?.toLowerCase();
        if (!['pdf', 'jpg', 'jpeg', 'png', 'webp'].includes(ext || '')) {
          setError('Unsupported file type. Please upload a PDF, JPG, JPEG, or PNG.');
          setIsAttaching(false);
          return;
        }

        // 1. Get restricted upload signature
        setUploadStatus('Requesting secure upload authorization...');
        const authRes = await documentApi.getUploadSignature(
          token,
          {
            folder: `agreements/${selectedAgr.propertyId || 'docs'}`,
            category: 'agreement',
          },
          activeRoleKey || undefined
        );
        const auth = (authRes as any)?.uploadAuth || authRes;

        // 2. Direct upload to Cloudinary storage
        setUploadStatus('Uploading signed contract to secure Cloudinary storage...');
        const formData = new FormData();
        formData.append('file', selectedFile);
        formData.append('api_key', auth.apiKey);
        formData.append('timestamp', String(auth.timestamp));
        formData.append('signature', auth.signature);
        formData.append('folder', auth.folder);

        const authObj = auth as unknown as Record<string, unknown>;
        if (authObj.accessMode === 'authenticated') {
          formData.append('type', 'authenticated');
        }
        if (authObj.allowedFormats) {
          formData.append('allowed_formats', String(authObj.allowedFormats));
        }
        if (authObj.publicId) {
          formData.append('public_id', String(authObj.publicId));
        }

        const resourceType = (auth as any).resourceType || 'image';
        const cloudinaryUploadUrl = `https://api.cloudinary.com/v1_1/${auth.cloudName}/${resourceType}/upload`;
        const cloudRes = await fetch(cloudinaryUploadUrl, {
          method: 'POST',
          body: formData,
        });

        if (!cloudRes.ok) {
          const errJson = await cloudRes.json().catch(() => ({}));
          throw new Error(errJson.error?.message || `Document upload failed with status ${cloudRes.status}`);
        }

        const cloudData = await cloudRes.json();
        assetIdToAttach = cloudData.public_id;
      }

      setUploadStatus('Activating agreement with signed contract...');
      const payload: AttachAgreementDocumentPayload = {
        documentAssetId: assetIdToAttach,
      };

      await agreementApi.attachAgreementDocument(token, selectedAgr.id, payload, activeRoleKey || undefined);
      setSuccessMessage('Signed agreement document attached successfully! Agreement is now active.');
      setShowAttachModal(false);
      setSelectedAgr(null);
      setSelectedFile(null);
      setAttachAssetId('');
      setUploadStatus('');
      fetchAgreements();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to attach agreement document.');
    } finally {
      setIsAttaching(false);
      setUploadStatus('');
    }
  };

  // Handle View / Download Document Access
  const handleViewDocument = async (agrId: string) => {
    setError(null);
    try {
      const token = await getToken();
      if (!token) throw new Error('Authentication required.');

      const access = await agreementApi.getAgreementDocumentAccess(token, agrId, activeRoleKey || undefined);
      if (access?.accessUrl) {
        window.open(access.accessUrl, '_blank', 'noopener,noreferrer');
      } else {
        setError('Secure agreement document URL was not returned.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load agreement document.');
    }
  };

  // Handle Terminate Agreement
  const handleTerminateAgreement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedAgr || !terminateReason.trim()) return;

    setIsTerminating(true);
    setError(null);
    try {
      const token = await getToken();
      if (!token) throw new Error('Authentication required.');

      const payload: TerminateAgreementPayload = {
        reason: terminateReason.trim(),
      };

      await agreementApi.terminateAgreement(token, selectedAgr.id, payload, activeRoleKey || undefined);
      setSuccessMessage('Agreement terminated successfully.');
      setShowTerminateModal(false);
      setSelectedAgr(null);
      setTerminateReason('');
      fetchAgreements();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to terminate agreement.');
    } finally {
      setIsTerminating(false);
    }
  };

  const statusBadge = (status: AgreementStatus) => {
    switch (status) {
      case 'active':
        return <Badge variant="lime" dot>Active Agreement</Badge>;
      case 'draft':
        return <Badge variant="neutral" dot>Draft (Unsigned)</Badge>;
      case 'expired':
        return <Badge variant="neutral">Expired</Badge>;
      case 'terminated':
      default:
        return <Badge variant="outline">Terminated</Badge>;
    }
  };

  return (
    <div className="space-y-6">
      {/* Property Manager Operational Header */}
      <PropertyManagerPageHeader
        title={canManage ? 'Rental Agreements & Contracts' : 'My Rental Agreement'}
        subtitle={
          canManage
            ? 'Draft, track, attach signed legal documents, and manage validity periods for resident accommodation agreements.'
            : 'Review your formal resident stay contract, terms, effective dates, and view signed agreement documents.'
        }
        breadcrumbs={[
          { label: 'Workspace', href: '/workspace' },
          { label: 'Agreements' },
        ]}
        badge={
          <span className="text-xs font-semibold px-2 py-0.5 rounded-md bg-blue-50 text-[#2563EB] border border-blue-200">
            {total} Agreements
          </span>
        }
        actions={
          canManage && (
            <button
              type="button"
              onClick={() => setShowCreateModal(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#2563EB] text-white hover:bg-[#1D4ED8] transition-colors shadow-2xs"
            >
              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
              </svg>
              <span>Create Agreement</span>
            </button>
          )
        }
      />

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

      {/* Filter Tabs */}
      <Card variant="base" padding="md" rounded="cardSm">
        <div className="flex flex-wrap gap-1 bg-[#F0F5F2] p-1 rounded-xl">
          {(['all', 'active', 'draft', 'expired', 'terminated'] as const).map((tab) => (
            <button
              key={tab}
              onClick={() => setStatusFilter(tab)}
              className={`text-xs font-semibold px-3 py-1.5 rounded-lg capitalize transition-colors ${
                statusFilter === tab
                  ? 'bg-white text-[#2563EB] shadow-xs'
                  : 'text-[#172B4D] hover:text-[#102A43]'
              }`}
            >
              {tab === 'all' ? 'All Agreements' : tab}
            </button>
          ))}
        </div>
      </Card>

      {/* Agreements Listing */}
      {isLoading ? (
        <div className="p-12 text-center text-[#64748B] text-sm animate-pulse">
          Loading agreements...
        </div>
      ) : agreements.length === 0 ? (
        <Card variant="base" padding="lg" rounded="card" className="text-center py-12 space-y-3">
          <div className="w-12 h-12 rounded-full bg-[#EFF6FF] text-[#2563EB] flex items-center justify-center mx-auto text-xl">
            📜
          </div>
          <h3 className="font-bold text-base text-[#102A43]">No Agreements Found</h3>
          <p className="text-xs text-[#64748B] max-w-sm mx-auto">
            {canManage
              ? 'There are no agreements recorded in this filter view. Click "Create Agreement" to generate a contract.'
              : 'You do not currently have a rental agreement recorded.'}
          </p>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {agreements.map((agr) => (
            <Card
              key={agr.id}
              variant="base"
              padding="md"
              rounded="card"
              className="flex flex-col justify-between space-y-4 hover:border-[#2563EB] transition-colors"
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-extrabold text-base text-[#102A43]">
                      {agr.tenant?.fullName || 'Resident Tenant'}
                    </h3>
                    <p className="text-xs text-[#64748B] truncate">
                      {agr.property?.name || 'Property'} ({agr.property?.city})
                    </p>
                  </div>
                  {statusBadge(agr.status)}
                </div>

                <div className="space-y-1.5 text-xs text-[#172B4D] bg-[#FAFDFB] p-3 rounded-xl border border-[#EFF6FF]">
                  <div className="flex justify-between">
                    <span className="text-[#64748B]">Validity Period:</span>
                    <span className="font-medium text-[#102A43]">
                      {formatDate(agr.startDate)} – {formatDate(agr.endDate)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#64748B]">Signed Document:</span>
                    <span className="font-semibold text-[#2563EB]">
                      {agr.hasDocument ? 'Attached & Signed' : 'Not Uploaded'}
                    </span>
                  </div>
                  {agr.signedAt && (
                    <div className="flex justify-between">
                      <span className="text-[#64748B]">Signed On:</span>
                      <span className="text-[#64748B]">{formatDate(agr.signedAt)}</span>
                    </div>
                  )}
                  {agr.terminatedAt && (
                    <div className="flex justify-between text-rose-600">
                      <span>Terminated:</span>
                      <span>{formatDate(agr.terminatedAt)}</span>
                    </div>
                  )}
                </div>

                {agr.termsSummary && (
                  <p className="text-[11px] text-[#64748B] line-clamp-2 px-1">
                    Terms: &quot;{agr.termsSummary}&quot;
                  </p>
                )}

                {agr.terminationReason && (
                  <p className="text-[11px] text-rose-700 bg-rose-50 p-2 rounded-lg">
                    Termination Reason: {agr.terminationReason}
                  </p>
                )}
              </div>

              <div className="pt-2 border-t border-[#EFF6FF] flex flex-wrap items-center justify-between gap-2">
                {agr.hasDocument ? (
                  <button
                    onClick={() => handleViewDocument(agr.id)}
                    className="text-xs font-bold text-[#2563EB] hover:underline flex items-center gap-1"
                  >
                    View Document ↗
                  </button>
                ) : (
                  <span className="text-[11px] text-[#64748B] italic">Pending Document</span>
                )}

                {canManage && (
                  <div className="flex items-center gap-1.5">
                    {!agr.hasDocument && (
                      <button
                        onClick={() => {
                          setSelectedAgr(agr);
                          setAttachMode('upload');
                          setSelectedFile(null);
                          setAttachAssetId('');
                          setUploadStatus('');
                          setShowAttachModal(true);
                        }}
                        className="text-xs font-semibold px-2.5 py-1 rounded-lg bg-[#EFF6FF] text-[#2563EB] hover:bg-[#E2E8F0] transition"
                      >
                        Attach Signed Copy
                      </button>
                    )}

                    {agr.status !== 'terminated' && agr.status !== 'expired' && (
                      <button
                        onClick={() => {
                          setSelectedAgr(agr);
                          setShowTerminateModal(true);
                        }}
                        className="text-xs font-semibold px-2 py-1 rounded-lg text-rose-600 hover:bg-rose-50 transition"
                      >
                        Terminate
                      </button>
                    )}
                  </div>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Create Agreement Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-xl border border-[#E2E8F0] space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
              <h2 className="text-lg font-bold text-[#102A43]">Draft Rental Agreement</h2>
              <button
                onClick={() => setShowCreateModal(false)}
                className="text-[#64748B] hover:text-[#102A43] font-bold"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleCreateAgreement} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-[#172B4D] uppercase tracking-wider mb-1">
                  Resident Tenant *
                </label>
                <select
                  value={formTenantId}
                  onChange={(e) => setFormTenantId(e.target.value)}
                  required
                  className="w-full text-xs px-3 py-2 rounded-xl border border-[#E2E8F0] bg-white text-[#102A43] focus:outline-none focus:border-[#2563EB]"
                >
                  <option value="">Select Resident...</option>
                  {tenants.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.profileSnapshot.fullName} ({t.profileSnapshot.email})
                    </option>
                  ))}
                </select>
              </div>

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
                    Start Date *
                  </label>
                  <input
                    type="date"
                    required
                    value={formStartDate}
                    onChange={(e) => setFormStartDate(e.target.value)}
                    className="w-full text-xs px-3 py-2 rounded-xl border border-[#E2E8F0] bg-white text-[#102A43] focus:outline-none focus:border-[#2563EB]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#172B4D] uppercase tracking-wider mb-1">
                    End Date *
                  </label>
                  <input
                    type="date"
                    required
                    value={formEndDate}
                    onChange={(e) => setFormEndDate(e.target.value)}
                    className="w-full text-xs px-3 py-2 rounded-xl border border-[#E2E8F0] bg-white text-[#102A43] focus:outline-none focus:border-[#2563EB]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#172B4D] uppercase tracking-wider mb-1">
                  Agreement Terms Summary
                </label>
                <textarea
                  rows={3}
                  value={formTerms}
                  onChange={(e) => setFormTerms(e.target.value)}
                  className="w-full text-xs px-3 py-2 rounded-xl border border-[#E2E8F0] bg-white text-[#102A43] focus:outline-none focus:border-[#2563EB]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#172B4D] uppercase tracking-wider mb-1">
                  Document Asset Key (Optional)
                </label>
                <input
                  type="text"
                  value={formDocAssetId}
                  onChange={(e) => setFormDocAssetId(e.target.value)}
                  placeholder="e.g. docs/signed_agreement_2026.pdf"
                  className="w-full text-xs px-3 py-2 rounded-xl border border-[#E2E8F0] bg-white text-[#102A43] focus:outline-none focus:border-[#2563EB]"
                />
                <span className="text-[11px] text-[#64748B] block mt-1">
                  If provided, agreement will immediately activate as signed.
                </span>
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
                  {isSubmitting ? 'Creating...' : 'Create Agreement'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Attach Document Modal */}
      {showAttachModal && selectedAgr && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl border border-[#E2E8F0] space-y-4">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
              <h2 className="text-base font-bold text-[#102A43]">Attach Signed Document</h2>
              <button
                onClick={() => setShowAttachModal(false)}
                className="text-[#64748B] hover:text-[#102A43] font-bold"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleAttachDocument} className="space-y-4">
              <p className="text-xs text-[#172B4D]">
                Attaching a signed document activates the agreement for{' '}
                <span className="font-bold text-[#102A43]">{selectedAgr.tenant?.fullName || 'Resident'}</span>.
              </p>

              {/* Mode Switcher */}
              <div className="flex items-center gap-1 p-1 bg-gray-100 rounded-xl">
                <button
                  type="button"
                  onClick={() => setAttachMode('upload')}
                  className={`flex-1 text-xs py-1.5 px-3 rounded-lg font-semibold transition-all ${
                    attachMode === 'upload'
                      ? 'bg-white text-[#102A43] shadow-xs'
                      : 'text-[#64748B] hover:text-[#102A43]'
                  }`}
                >
                  📄 Upload PDF / JPG
                </button>
                <button
                  type="button"
                  onClick={() => setAttachMode('manual')}
                  className={`flex-1 text-xs py-1.5 px-3 rounded-lg font-semibold transition-all ${
                    attachMode === 'manual'
                      ? 'bg-white text-[#102A43] shadow-xs'
                      : 'text-[#64748B] hover:text-[#102A43]'
                  }`}
                >
                  ⌨️ Cloudinary Key
                </button>
              </div>

              {attachMode === 'upload' ? (
                <div>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) setSelectedFile(file);
                    }}
                  />

                  {!selectedFile ? (
                    <div
                      onClick={() => fileInputRef.current?.click()}
                      className="border-2 border-dashed border-[#CBD5E1] hover:border-[#2563EB] bg-[#F8FAFC] hover:bg-blue-50/50 rounded-2xl p-6 text-center cursor-pointer transition-colors"
                    >
                      <div className="text-3xl mb-1.5">📑</div>
                      <p className="text-xs font-bold text-[#102A43]">
                        Click to select signed PDF or JPG/PNG contract
                      </p>
                      <p className="text-[11px] text-[#64748B] mt-1">
                        Supported formats: PDF, JPG, JPEG, PNG (max 10MB)
                      </p>
                    </div>
                  ) : (
                    <div className="p-3 bg-blue-50/70 border border-blue-200 rounded-xl flex items-center justify-between">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="text-2xl shrink-0">
                          {selectedFile.name.toLowerCase().endsWith('.pdf') ? '📄' : '🖼️'}
                        </span>
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-[#102A43] truncate">
                            {selectedFile.name}
                          </p>
                          <p className="text-[10px] text-[#64748B]">
                            {(selectedFile.size / 1024).toFixed(1)} KB •{' '}
                            {selectedFile.name.toLowerCase().endsWith('.pdf') ? 'PDF Document' : 'Image'}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={isAttaching}
                        onClick={() => {
                          setSelectedFile(null);
                          if (fileInputRef.current) fileInputRef.current.value = '';
                        }}
                        className="text-xs font-semibold text-rose-600 hover:text-rose-800 ml-2 shrink-0 hover:underline"
                      >
                        Change
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <div>
                  <label className="block text-xs font-bold text-[#172B4D] uppercase tracking-wider mb-1">
                    Document Asset ID / Cloudinary Key *
                  </label>
                  <input
                    type="text"
                    required={attachMode === 'manual'}
                    value={attachAssetId}
                    onChange={(e) => setAttachAssetId(e.target.value)}
                    placeholder="e.g. agreements/signed_contract_tenant_123.pdf"
                    className="w-full text-xs px-3 py-2 rounded-xl border border-[#E2E8F0] bg-white text-[#102A43] focus:outline-hidden focus:border-[#2563EB]"
                  />
                </div>
              )}

              {uploadStatus && (
                <div className="p-2.5 bg-blue-50 border border-blue-200 rounded-xl text-xs text-blue-800 flex items-center gap-2">
                  <span className="inline-block animate-spin text-sm">⏳</span>
                  <span>{uploadStatus}</span>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-3 border-t border-[#E2E8F0]">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={isAttaching}
                  onClick={() => setShowAttachModal(false)}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  size="sm"
                  disabled={
                    isAttaching ||
                    (attachMode === 'upload' ? !selectedFile : !attachAssetId.trim())
                  }
                >
                  {isAttaching ? (uploadStatus || 'Attaching...') : 'Attach & Activate'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Terminate Agreement Modal */}
      {showTerminateModal && selectedAgr && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl border border-[#E2E8F0] space-y-4">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
              <h2 className="text-base font-bold text-[#102A43]">Terminate Agreement</h2>
              <button
                onClick={() => setShowTerminateModal(false)}
                className="text-[#64748B] hover:text-[#102A43] font-bold"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleTerminateAgreement} className="space-y-4">
              <p className="text-xs text-[#172B4D]">
                Are you sure you want to terminate the agreement for{' '}
                <span className="font-bold text-[#102A43]">{selectedAgr.tenant?.fullName || 'Resident'}</span>?
              </p>

              <div>
                <label className="block text-xs font-bold text-[#172B4D] uppercase tracking-wider mb-1">
                  Termination Reason *
                </label>
                <textarea
                  rows={3}
                  required
                  value={terminateReason}
                  onChange={(e) => setTerminateReason(e.target.value)}
                  placeholder="e.g. Mutual consent move-out, course completion"
                  className="w-full text-xs px-3 py-2 rounded-xl border border-[#E2E8F0] bg-white text-[#102A43] focus:outline-none focus:border-[#2563EB]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-[#E2E8F0]">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setShowTerminateModal(false)}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  variant="secondary"
                  className="!bg-red-50 !text-red-700 !border-red-200 hover:!bg-red-100"
                  size="sm"
                  disabled={isTerminating || !terminateReason.trim()}
                >
                  {isTerminating ? 'Terminating...' : 'Terminate Agreement'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default function AgreementsWorkspacePage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-sm text-[#172B4D]">Loading agreements...</div>}>
      <AgreementsContent />
    </Suspense>
  );
}
