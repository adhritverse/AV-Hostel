'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useAuth } from '@clerk/nextjs';
import { useWorkspace } from '../../../../context/WorkspaceContext';
import { usePermissions } from '../../../../hooks/usePermissions';
import { tenantApi } from '../../../../lib/tenant-api';
import { SanitizedTenant, UpdateTenantPayload } from '../../../../types/tenant';
import { SanitizedTenantDocument } from '../../../../types/document';
import { Card } from '../../../../design-system/Card';
import { Badge } from '../../../../design-system/Badge';
import { Button } from '../../../../design-system/Button';
import { formatDate } from '../../../../lib/format';
import { formatDocumentFileSize } from '../../../../lib/document-upload';
import { DocumentUploadModal } from '../../../../components/documents/DocumentUploadModal';

export default function TenantDetailPage() {
  const params = useParams();
  const tenantId = Array.isArray(params.tenantId) ? params.tenantId[0] : (params.tenantId as string);

  const { getToken } = useAuth();
  const { activeRoleKey, isLoading: isWorkspaceLoading } = useWorkspace();
  const { isOwner, isWarden, isSuperAdmin } = usePermissions();
  const canManage = isOwner || isWarden || isSuperAdmin;

  const [tenant, setTenant] = useState<SanitizedTenant | null>(null);
  const [documents, setDocuments] = useState<SanitizedTenantDocument[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Edit Profile Snapshot Modal
  const [showEditModal, setShowEditModal] = useState(false);
  const [editFullName, setEditFullName] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editIdProofType, setEditIdProofType] = useState('aadhaar');
  const [editIdProofNumber, setEditIdProofNumber] = useState('');
  const [editEmergencyName, setEditEmergencyName] = useState('');
  const [editEmergencyRel, setEditEmergencyRel] = useState('Parent');
  const [editEmergencyPhone, setEditEmergencyPhone] = useState('');
  const [isUpdating, setIsUpdating] = useState(false);

  // Upload Document Modal
  const [showUploadModal, setShowUploadModal] = useState(false);

  // Document Verification / Rejection Modal
  const [verifyingDocId, setVerifyingDocId] = useState<string | null>(null);
  const [rejectTargetDoc, setRejectTargetDoc] = useState<SanitizedTenantDocument | null>(null);
  const [rejectionReasonInput, setRejectionReasonInput] = useState('');

  // Fetch Tenant & Documents
  const loadTenantData = useCallback(async () => {
    if (isWorkspaceLoading) return;
    setIsLoading(true);
    setError(null);
    try {
      const token = await getToken();
      if (!token) throw new Error('Authentication required.');

      const [tenantData, docsData] = await Promise.all([
        tenantApi.getTenant(token, tenantId, activeRoleKey || undefined),
        tenantApi.listTenantDocuments(token, tenantId, activeRoleKey || undefined).catch(() => []),
      ]);

      setTenant(tenantData);
      setDocuments(docsData);

      // Populate edit fields
      setEditFullName(tenantData.profileSnapshot.fullName);
      setEditEmail(tenantData.profileSnapshot.email);
      setEditPhone(tenantData.profileSnapshot.phone || '');
      setEditIdProofType(tenantData.profileSnapshot.idProofType || 'aadhaar');
      setEditIdProofNumber(tenantData.profileSnapshot.idProofNumber || '');
      setEditEmergencyName(tenantData.emergencyContact?.name || '');
      setEditEmergencyRel(tenantData.emergencyContact?.relationship || 'Parent');
      setEditEmergencyPhone(tenantData.emergencyContact?.phone || '');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load tenant record.');
    } finally {
      setIsLoading(false);
    }
  }, [getToken, tenantId, activeRoleKey, isWorkspaceLoading]);

  useEffect(() => {
    if (isWorkspaceLoading) return;
    let ignore = false;
    queueMicrotask(() => {
      if (!ignore) {
        void loadTenantData();
      }
    });
    return () => {
      ignore = true;
    };
  }, [loadTenantData, isWorkspaceLoading]);

  // Handle Edit Profile
  const handleUpdateProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsUpdating(true);
    setError(null);
    try {
      const token = await getToken();
      if (!token) throw new Error('Authentication required.');

      const payload: UpdateTenantPayload = {
        profileSnapshot: {
          fullName: editFullName.trim(),
          email: editEmail.trim(),
          phone: editPhone.trim() || undefined,
          idProofType: editIdProofType,
          idProofNumber: editIdProofNumber.trim() || undefined,
        },
        emergencyContact: editEmergencyName.trim()
          ? {
              name: editEmergencyName.trim(),
              relationship: editEmergencyRel.trim(),
              phone: editEmergencyPhone.trim() || undefined,
            }
          : undefined,
      };

      const res = await tenantApi.updateTenant(token, tenantId, payload, activeRoleKey || undefined);
      setTenant(res.tenant);
      setSuccessMessage('Tenant profile updated successfully.');
      setShowEditModal(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update tenant profile.');
    } finally {
      setIsUpdating(false);
    }
  };

  // Handle Approve / Reject Document
  const handleVerifyDocument = async (
    docId: string,
    status: 'verified' | 'rejected',
    rejectionReason?: string
  ) => {
    setVerifyingDocId(docId);
    setError(null);
    try {
      const token = await getToken();
      if (!token) throw new Error('Authentication required.');

      const res = await tenantApi.verifyTenantDocument(
        token,
        tenantId,
        docId,
        { status, rejectionReason },
        activeRoleKey || undefined
      );

      setDocuments((prev) => prev.map((d) => (d.id === docId ? res.document : d)));
      setSuccessMessage(
        status === 'verified'
          ? 'Document approved successfully.'
          : 'Document rejected with feedback.'
      );
      setRejectTargetDoc(null);
      setRejectionReasonInput('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update document verification status.');
    } finally {
      setVerifyingDocId(null);
    }
  };

  // Handle View / Secure Access Document
  const handleViewDocument = async (docId: string) => {
    setError(null);
    try {
      const token = await getToken();
      if (!token) throw new Error('Authentication required.');

      const access = await tenantApi.getTenantDocumentAccess(token, tenantId, docId, activeRoleKey || undefined);
      if (access?.accessUrl) {
        window.open(access.accessUrl, '_blank', 'noopener,noreferrer');
      } else {
        setError('Secure document access URL was not returned.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate document access link.');
    }
  };

  // Handle Delete Document
  const handleDeleteDocument = async (docId: string) => {
    if (!confirm('Are you sure you want to remove this document reference?')) return;
    try {
      const token = await getToken();
      if (!token) throw new Error('Authentication required.');

      await tenantApi.deleteTenantDocument(token, tenantId, docId, activeRoleKey || undefined);
      setSuccessMessage('Document reference deleted successfully.');
      setDocuments((prev) => prev.filter((d) => d.id !== docId));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete document.');
    }
  };

  if (isLoading) {
    return (
      <div className="p-12 text-center text-[#64748B] text-sm animate-pulse">
        Loading tenant record and documents...
      </div>
    );
  }

  if (!tenant) {
    return (
      <Card variant="base" padding="lg" rounded="card" className="text-center py-12 space-y-4">
        <h2 className="text-lg font-bold text-[#102A43]">Tenant Record Not Found</h2>
        <p className="text-xs text-[#64748B]">
          The requested resident record could not be found or you do not have permission to view it.
        </p>
        <Button href="/workspace/tenants" variant="secondary" size="sm">
          ← Return to Tenant Directory
        </Button>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      {/* Breadcrumb Navigation */}
      <div className="flex items-center gap-2 text-xs text-[#64748B]">
        <Link href="/workspace/tenants" className="hover:text-[#2563EB]">
          Tenants
        </Link>
        <span>/</span>
        <span className="text-[#102A43] font-semibold">{tenant.profileSnapshot.fullName}</span>
      </div>

      {/* Header Card */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 mb-1">
            <Badge variant="lime" dot>
              {tenant.status.toUpperCase()}
            </Badge>
            <span className="text-xs text-[#64748B]">ID: {tenant.id.substring(0, 10)}...</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#102A43] tracking-tight">
            {tenant.profileSnapshot.fullName}
          </h1>
          <p className="text-xs sm:text-sm text-[#172B4D] mt-0.5">
            Registered resident at <span className="font-semibold text-[#102A43]">{tenant.property?.name || 'Assigned Property'}</span> ({tenant.property?.city})
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setShowEditModal(true)}
          >
            Edit Profile
          </Button>

          {canManage && !tenant.activeAllocation && (
            <Button
              href={`/workspace/allocations?tenantId=${tenant.id}&propertyId=${tenant.propertyId}`}
              variant="primary"
              size="sm"
            >
              Allocate Bed
            </Button>
          )}

          {canManage && (
            <Button
              href={`/workspace/agreements?tenantId=${tenant.id}&propertyId=${tenant.propertyId}`}
              variant="secondary"
              size="sm"
            >
              Manage Agreements
            </Button>
          )}
        </div>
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

      {/* Profile Overview & Stay Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Personal Details */}
        <Card variant="base" padding="md" rounded="card" className="space-y-3">
          <h3 className="font-bold text-sm text-[#102A43] border-b border-[#EFF6FF] pb-2">
            Personal Information
          </h3>
          <div className="space-y-2 text-xs">
            <div>
              <span className="text-[#64748B] block text-[11px] uppercase tracking-wider">Email Address</span>
              <span className="font-medium text-[#102A43]">{tenant.profileSnapshot.email}</span>
            </div>
            <div>
              <span className="text-[#64748B] block text-[11px] uppercase tracking-wider">Phone Number</span>
              <span className="font-medium text-[#102A43]">{tenant.profileSnapshot.phone || 'Not provided'}</span>
            </div>
            <div>
              <span className="text-[#64748B] block text-[11px] uppercase tracking-wider">ID Proof ({tenant.profileSnapshot.idProofType || 'Identity'})</span>
              <span className="font-mono text-[#102A43]">{tenant.profileSnapshot.idProofNumber || 'Not recorded'}</span>
            </div>
          </div>
        </Card>

        {/* Emergency Contact */}
        <Card variant="base" padding="md" rounded="card" className="space-y-3">
          <h3 className="font-bold text-sm text-[#102A43] border-b border-[#EFF6FF] pb-2">
            Emergency Contact
          </h3>
          <div className="space-y-2 text-xs">
            <div>
              <span className="text-[#64748B] block text-[11px] uppercase tracking-wider">Contact Person</span>
              <span className="font-medium text-[#102A43]">{tenant.emergencyContact?.name || 'None listed'}</span>
            </div>
            <div>
              <span className="text-[#64748B] block text-[11px] uppercase tracking-wider">Relationship</span>
              <span className="font-medium text-[#102A43]">{tenant.emergencyContact?.relationship || 'N/A'}</span>
            </div>
            <div>
              <span className="text-[#64748B] block text-[11px] uppercase tracking-wider">Emergency Phone</span>
              <span className="font-medium text-[#102A43]">{tenant.emergencyContact?.phone || 'Not provided'}</span>
            </div>
          </div>
        </Card>

        {/* Current Stay & Bed Allocation */}
        <Card variant="base" padding="md" rounded="card" className="space-y-3">
          <h3 className="font-bold text-sm text-[#102A43] border-b border-[#EFF6FF] pb-2">
            Active Accommodation
          </h3>
          <div className="space-y-2 text-xs">
            <div>
              <span className="text-[#64748B] block text-[11px] uppercase tracking-wider">Property</span>
              <span className="font-medium text-[#102A43]">{tenant.property?.name}</span>
            </div>
            <div>
              <span className="text-[#64748B] block text-[11px] uppercase tracking-wider">Bed Assignment</span>
              <span className="font-bold text-[#2563EB]">
                {tenant.activeAllocation ? `Bed ${tenant.activeAllocation.bedId.substring(0, 8)}...` : 'No active bed allocated'}
              </span>
            </div>
            <div>
              <span className="text-[#64748B] block text-[11px] uppercase tracking-wider">Onboarding Date</span>
              <span className="text-[#64748B]">{formatDate(tenant.createdAt)}</span>
            </div>
          </div>
        </Card>
      </div>

      {/* Tenant KYC & Documents Section */}
      <Card variant="base" padding="lg" rounded="card" className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#EFF6FF] pb-4">
          <div>
            <h3 className="text-base font-bold text-[#102A43]">Resident Documents & KYC</h3>
            <p className="text-xs text-[#64748B] mt-0.5">
              Securely stored identity verification documents, college records, and agreement forms.
            </p>
          </div>

          <Button
            variant="primary"
            size="sm"
            onClick={() => setShowUploadModal(true)}
          >
            Attach Document
          </Button>
        </div>

        {documents.length === 0 ? (
          <div className="text-center py-8 text-xs text-[#64748B] space-y-2">
            <p>No documents currently attached to this resident record.</p>
            <p className="text-[11px]">Click &quot;Attach Document&quot; to register government ID or admission records.</p>
          </div>
        ) : (
          <div className="divide-y divide-[#EFF6FF]">
            {documents.map((doc) => (
              <div
                key={doc.id}
                className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-[#102A43] capitalize">
                      {doc.documentType.replace(/_/g, ' ')}
                    </span>
                    <span
                      className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                        doc.verificationStatus === 'verified'
                          ? 'bg-emerald-100 text-emerald-800'
                          : doc.verificationStatus === 'rejected'
                          ? 'bg-rose-100 text-rose-800'
                          : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {doc.verificationStatus === 'verified'
                        ? 'APPROVED'
                        : doc.verificationStatus === 'rejected'
                        ? 'REJECTED'
                        : 'PENDING REVIEW'}
                    </span>
                  </div>
                  <p className="text-[11px] text-[#64748B]">
                    File:{' '}
                    <span className="font-medium text-[#102A43]">
                      {doc.originalFilename || `${doc.documentType}.${doc.format || 'pdf'}`}
                    </span>
                    {doc.format ? ` (${doc.format.toUpperCase()})` : ''}
                    {doc.sizeBytes ? ` • ${formatDocumentFileSize(doc.sizeBytes)}` : ''}
                    {' • Uploaded '}
                    {formatDate(doc.createdAt)}
                  </p>
                  {doc.rejectionReason && (
                    <p className="text-[11px] text-rose-700 font-medium">
                      Rejection reason: {doc.rejectionReason}
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    onClick={() => handleViewDocument(doc.id)}
                    className="text-xs font-bold text-[#2563EB] bg-[#EFF6FF] hover:bg-[#E2E8F0] px-3 py-1.5 rounded-lg transition"
                  >
                    View / Download ↗
                  </button>

                  {canManage && doc.verificationStatus !== 'verified' && (
                    <button
                      disabled={verifyingDocId === doc.id}
                      onClick={() => void handleVerifyDocument(doc.id, 'verified')}
                      className="text-xs font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 px-3 py-1.5 rounded-lg transition disabled:opacity-50"
                    >
                      {verifyingDocId === doc.id ? 'Saving...' : 'Approve'}
                    </button>
                  )}

                  {canManage && doc.verificationStatus !== 'rejected' && (
                    <button
                      disabled={verifyingDocId === doc.id}
                      onClick={() => {
                        setRejectTargetDoc(doc);
                        setRejectionReasonInput(doc.rejectionReason || '');
                      }}
                      className="text-xs font-semibold text-amber-700 bg-amber-50 hover:bg-amber-100 px-3 py-1.5 rounded-lg transition disabled:opacity-50"
                    >
                      Reject
                    </button>
                  )}

                  <button
                    onClick={() => handleDeleteDocument(doc.id)}
                    className="text-xs font-semibold text-rose-600 hover:text-rose-800 hover:bg-rose-50 px-2 py-1.5 rounded-lg transition"
                  >
                    Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* Edit Profile Modal */}
      {showEditModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-xl border border-[#E2E8F0] space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
              <h2 className="text-base font-bold text-[#102A43]">Edit Resident Profile</h2>
              <button
                onClick={() => setShowEditModal(false)}
                className="text-[#64748B] hover:text-[#102A43] font-bold"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleUpdateProfile} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-[#172B4D] uppercase tracking-wider mb-1">
                  Full Name *
                </label>
                <input
                  type="text"
                  required
                  value={editFullName}
                  onChange={(e) => setEditFullName(e.target.value)}
                  className="w-full text-xs px-3 py-2 rounded-xl border border-[#E2E8F0] bg-white text-[#102A43] focus:outline-none focus:border-[#2563EB]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#172B4D] uppercase tracking-wider mb-1">
                  Email Address *
                </label>
                <input
                  type="email"
                  required
                  value={editEmail}
                  onChange={(e) => setEditEmail(e.target.value)}
                  className="w-full text-xs px-3 py-2 rounded-xl border border-[#E2E8F0] bg-white text-[#102A43] focus:outline-none focus:border-[#2563EB]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#172B4D] uppercase tracking-wider mb-1">
                  Phone Number
                </label>
                <input
                  type="text"
                  value={editPhone}
                  onChange={(e) => setEditPhone(e.target.value)}
                  className="w-full text-xs px-3 py-2 rounded-xl border border-[#E2E8F0] bg-white text-[#102A43] focus:outline-none focus:border-[#2563EB]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[#172B4D] uppercase tracking-wider mb-1">
                    ID Proof Type
                  </label>
                  <select
                    value={editIdProofType}
                    onChange={(e) => setEditIdProofType(e.target.value)}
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
                    value={editIdProofNumber}
                    onChange={(e) => setEditIdProofNumber(e.target.value)}
                    className="w-full text-xs px-3 py-2 rounded-xl border border-[#E2E8F0] bg-white text-[#102A43] focus:outline-none focus:border-[#2563EB]"
                  />
                </div>
              </div>

              <div className="border-t border-[#EFF6FF] pt-3">
                <span className="block text-xs font-bold text-[#2563EB] mb-2 uppercase tracking-wider">
                  Emergency Contact
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input
                    type="text"
                    value={editEmergencyName}
                    onChange={(e) => setEditEmergencyName(e.target.value)}
                    placeholder="Contact Name"
                    className="text-xs px-3 py-2 rounded-xl border border-[#E2E8F0] bg-white text-[#102A43] focus:outline-none focus:border-[#2563EB]"
                  />
                  <input
                    type="text"
                    value={editEmergencyRel}
                    onChange={(e) => setEditEmergencyRel(e.target.value)}
                    placeholder="Relationship"
                    className="text-xs px-3 py-2 rounded-xl border border-[#E2E8F0] bg-white text-[#102A43] focus:outline-none focus:border-[#2563EB]"
                  />
                  <input
                    type="text"
                    value={editEmergencyPhone}
                    onChange={(e) => setEditEmergencyPhone(e.target.value)}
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
                  onClick={() => setShowEditModal(false)}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  size="sm"
                  disabled={isUpdating}
                >
                  {isUpdating ? 'Saving...' : 'Save Changes'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Upload Document Modal */}
      <DocumentUploadModal
        isOpen={showUploadModal}
        onClose={() => setShowUploadModal(false)}
        tenantId={tenantId}
        activeRole={activeRoleKey}
        onSuccess={(doc) => {
          setSuccessMessage('Document uploaded and attached successfully.');
          setDocuments((prev) => [doc, ...prev]);
        }}
      />

      {/* Reject Document Reason Modal */}
      {rejectTargetDoc && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl border border-[#E2E8F0] space-y-4">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
              <h2 className="text-base font-bold text-[#102A43]">Reject Document</h2>
              <button
                type="button"
                onClick={() => setRejectTargetDoc(null)}
                className="text-[#64748B] hover:text-[#102A43] font-bold"
              >
                ✕
              </button>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!rejectionReasonInput.trim()) return;
                void handleVerifyDocument(
                  rejectTargetDoc.id,
                  'rejected',
                  rejectionReasonInput.trim()
                );
              }}
              className="space-y-4"
            >
              <div>
                <label className="block text-xs font-bold text-[#172B4D] uppercase tracking-wider mb-1">
                  Rejection Reason (Required) *
                </label>
                <textarea
                  required
                  minLength={3}
                  rows={3}
                  value={rejectionReasonInput}
                  onChange={(e) => setRejectionReasonInput(e.target.value)}
                  placeholder="e.g. Image is blurry or ID number is illegible. Please re-upload a clear scan."
                  className="w-full text-xs px-3 py-2 rounded-xl border border-[#E2E8F0] bg-white text-[#102A43] focus:outline-none focus:border-[#2563EB]"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-[#E2E8F0]">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setRejectTargetDoc(null)}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  size="sm"
                  disabled={
                    verifyingDocId === rejectTargetDoc.id ||
                    rejectionReasonInput.trim().length < 3
                  }
                >
                  {verifyingDocId === rejectTargetDoc.id ? 'Rejecting...' : 'Confirm Rejection'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
