'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from '@clerk/nextjs';
import { useWorkspace } from '../../../context/WorkspaceContext';
import { tenantApi } from '../../../lib/tenant-api';
import { SanitizedTenant } from '../../../types/tenant';
import {
  SanitizedTenantDocument,
  TenantDocumentType,
  AttachTenantDocumentPayload,
} from '../../../types/document';
import { Card } from '../../../design-system/Card';
import { Button } from '../../../design-system/Button';
import { formatDate } from '../../../lib/format';

export default function TenantDocumentsWorkspacePage() {
  const { getToken } = useAuth();
  const { activeRoleKey } = useWorkspace();

  const [tenant, setTenant] = useState<SanitizedTenant | null>(null);
  const [documents, setDocuments] = useState<SanitizedTenantDocument[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Upload Modal
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [docType, setDocType] = useState<TenantDocumentType>('id_proof');
  const [docPublicId, setDocPublicId] = useState('');
  const [docFileName, setDocFileName] = useState('');
  const [isUploading, setIsUploading] = useState(false);

  // Load tenant & documents
  const loadDocuments = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const token = await getToken();
      if (!token) throw new Error('Authentication required.');

      const tenantsRes = await tenantApi.listTenants(token, { limit: 1 }, activeRoleKey || undefined);
      if (tenantsRes.tenants.length > 0) {
        const myTenant = tenantsRes.tenants[0];
        setTenant(myTenant);

        const docs = await tenantApi.listTenantDocuments(token, myTenant.id, activeRoleKey || undefined);
        setDocuments(docs);
      } else {
        setTenant(null);
        setDocuments([]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load resident documents.');
    } finally {
      setIsLoading(false);
    }
  }, [getToken, activeRoleKey]);

  useEffect(() => {
    let ignore = false;
    queueMicrotask(() => {
      if (!ignore) {
        void loadDocuments();
      }
    });
    return () => {
      ignore = true;
    };
  }, [loadDocuments]);

  // Handle Attach Document
  const handleAttachDocument = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenant) return;
    if (!docPublicId.trim()) {
      setError('Please provide a document reference or asset key.');
      return;
    }

    setIsUploading(true);
    setError(null);
    try {
      const token = await getToken();
      if (!token) throw new Error('Authentication required.');

      const payload: AttachTenantDocumentPayload = {
        documentType: docType,
        cloudinaryPublicId: docPublicId.trim(),
        originalFilename: docFileName.trim() || `${docType}_document.pdf`,
        format: 'pdf',
      };

      await tenantApi.attachTenantDocument(token, tenant.id, payload, activeRoleKey || undefined);
      setSuccessMessage('Document uploaded and submitted for verification.');
      setShowUploadModal(false);
      setDocPublicId('');
      setDocFileName('');
      loadDocuments();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to attach document.');
    } finally {
      setIsUploading(false);
    }
  };

  // Handle View Document Access
  const handleViewDocument = async (docId: string) => {
    if (!tenant) return;
    setError(null);
    try {
      const token = await getToken();
      if (!token) throw new Error('Authentication required.');

      const access = await tenantApi.getTenantDocumentAccess(token, tenant.id, docId, activeRoleKey || undefined);
      if (access?.accessUrl) {
        window.open(access.accessUrl, '_blank', 'noopener,noreferrer');
      } else {
        setError('Secure document access URL was not returned.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to open document.');
    }
  };

  // Handle Delete Document
  const handleDeleteDocument = async (docId: string) => {
    if (!tenant) return;
    if (!confirm('Are you sure you want to remove this document?')) return;
    try {
      const token = await getToken();
      if (!token) throw new Error('Authentication required.');

      await tenantApi.deleteTenantDocument(token, tenant.id, docId, activeRoleKey || undefined);
      setSuccessMessage('Document removed.');
      setDocuments((prev) => prev.filter((d) => d.id !== docId));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete document.');
    }
  };

  const documentChecklist: { type: TenantDocumentType; label: string; desc: string; required: boolean }[] = [
    {
      type: 'id_proof',
      label: 'Government ID Proof',
      desc: 'Aadhaar Card, Passport, or Voter ID for national resident verification.',
      required: true,
    },
    {
      type: 'college_id',
      label: 'College / Student ID',
      desc: 'Valid institutional identification showing active student enrollment.',
      required: true,
    },
    {
      type: 'admission_letter',
      label: 'College Admission Letter',
      desc: 'Official admission letter or bonafide certificate from university.',
      required: false,
    },
    {
      type: 'police_verification',
      label: 'Police Verification Form',
      desc: 'Required by select municipal jurisdictions for hostel stays.',
      required: false,
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 mb-1">
            <span className="text-xs font-bold text-[#2563EB] uppercase tracking-wider">
              Compliance & Verification
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#102A43] tracking-tight">
            My Resident Documents & KYC
          </h1>
          <p className="text-xs sm:text-sm text-[#172B4D] mt-1 max-w-2xl">
            Upload and track status of identity proofs, student ID cards, and admission documentation required for hostel accommodation.
          </p>
        </div>

        {tenant && (
          <Button
            variant="primary"
            size="sm"
            onClick={() => setShowUploadModal(true)}
            arrowIcon
          >
            Upload Document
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

      {isLoading ? (
        <div className="p-12 text-center text-[#64748B] text-sm animate-pulse">
          Loading resident documentation...
        </div>
      ) : !tenant ? (
        <Card variant="base" padding="lg" rounded="card" className="text-center py-12 space-y-4">
          <div className="w-12 h-12 rounded-full bg-[#EFF6FF] text-[#2563EB] flex items-center justify-center mx-auto text-xl">
            📋
          </div>
          <h2 className="text-lg font-bold text-[#102A43]">No Active Resident Record Found</h2>
          <p className="text-xs text-[#64748B] max-w-md mx-auto">
            Once you confirm a booking and your hostel owner or warden registers your resident record, your KYC document portal will activate here.
          </p>
          <div className="pt-2 flex justify-center gap-3">
            <Button href="/workspace/bookings" variant="secondary" size="sm">
              View My Bookings
            </Button>
            <Button href="/marketplace" variant="primary" size="sm">
              Explore Hostels
            </Button>
          </div>
        </Card>
      ) : (
        <div className="space-y-6">
          {/* Onboarding Checklist Card */}
          <Card variant="base" padding="md" rounded="card" className="space-y-3">
            <h3 className="font-bold text-sm text-[#102A43] border-b border-[#EFF6FF] pb-2">
              Resident KYC Checklist
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {documentChecklist.map((item) => {
                const uploaded = documents.find((d) => d.documentType === item.type);
                return (
                  <div
                    key={item.type}
                    className="p-3 rounded-xl border border-[#EFF6FF] bg-[#FAFDFB] flex items-start justify-between gap-3"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-[#102A43]">{item.label}</span>
                        {item.required && (
                          <span className="text-[10px] bg-rose-100 text-rose-800 font-bold px-1.5 py-0.2 rounded">
                            Required
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-[#64748B]">{item.desc}</p>
                    </div>

                    <div>
                      {uploaded ? (
                        <span
                          className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                            uploaded.verificationStatus === 'verified'
                              ? 'bg-emerald-100 text-emerald-800'
                              : uploaded.verificationStatus === 'rejected'
                              ? 'bg-rose-100 text-rose-800'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {uploaded.verificationStatus.toUpperCase()}
                        </span>
                      ) : (
                        <button
                          onClick={() => {
                            setDocType(item.type);
                            setShowUploadModal(true);
                          }}
                          className="text-[11px] font-semibold text-[#2563EB] hover:underline whitespace-nowrap"
                        >
                          Upload →
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </Card>

          {/* Uploaded Documents List */}
          <Card variant="base" padding="md" rounded="card" className="space-y-4">
            <h3 className="font-bold text-sm text-[#102A43] border-b border-[#EFF6FF] pb-2">
              Attached Documents ({documents.length})
            </h3>

            {documents.length === 0 ? (
              <p className="text-xs text-[#64748B] py-4 text-center">
                No documents uploaded yet. Use the checklist above or the &quot;Upload Document&quot; button.
              </p>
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
                          {doc.documentType.replace('_', ' ')}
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
                          {doc.verificationStatus.toUpperCase()}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#64748B]">
                        File: <span className="font-mono">{doc.originalFilename || doc.cloudinaryPublicId}</span> • Uploaded {formatDate(doc.createdAt)}
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => handleViewDocument(doc.id)}
                        className="text-xs font-bold text-[#2563EB] bg-[#EFF6FF] hover:bg-[#E2E8F0] px-3 py-1.5 rounded-lg transition"
                      >
                        View / Access ↗
                      </button>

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
        </div>
      )}

      {/* Upload Document Modal */}
      {showUploadModal && tenant && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl border border-[#E2E8F0] space-y-4">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
              <h2 className="text-base font-bold text-[#102A43]">Upload Resident Document</h2>
              <button
                onClick={() => setShowUploadModal(false)}
                className="text-[#64748B] hover:text-[#102A43] font-bold"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleAttachDocument} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-[#172B4D] uppercase tracking-wider mb-1">
                  Document Type *
                </label>
                <select
                  value={docType}
                  onChange={(e) => setDocType(e.target.value as TenantDocumentType)}
                  className="w-full text-xs px-3 py-2 rounded-xl border border-[#E2E8F0] bg-white text-[#102A43] focus:outline-none focus:border-[#2563EB]"
                >
                  <option value="id_proof">Government ID Proof (Aadhaar / Passport)</option>
                  <option value="college_id">College / Student ID Card</option>
                  <option value="admission_letter">College Admission Letter</option>
                  <option value="police_verification">Police Verification Form</option>
                  <option value="other">Other Document</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#172B4D] uppercase tracking-wider mb-1">
                  Cloudinary Public ID / Asset Key *
                </label>
                <input
                  type="text"
                  required
                  value={docPublicId}
                  onChange={(e) => setDocPublicId(e.target.value)}
                  placeholder="e.g. docs/my_college_id"
                  className="w-full text-xs px-3 py-2 rounded-xl border border-[#E2E8F0] bg-white text-[#102A43] focus:outline-none focus:border-[#2563EB]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#172B4D] uppercase tracking-wider mb-1">
                  File Display Name
                </label>
                <input
                  type="text"
                  value={docFileName}
                  onChange={(e) => setDocFileName(e.target.value)}
                  placeholder="e.g. University_ID_Card.pdf"
                  className="w-full text-xs px-3 py-2 rounded-xl border border-[#E2E8F0] bg-white text-[#102A43] focus:outline-none focus:border-[#2563EB]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-[#E2E8F0]">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setShowUploadModal(false)}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  size="sm"
                  disabled={isUploading}
                >
                  {isUploading ? 'Uploading...' : 'Upload & Submit'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
