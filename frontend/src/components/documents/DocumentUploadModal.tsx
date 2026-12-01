'use client';

import React, { useState, useRef, useEffect } from 'react';
import { useAuth } from '@clerk/nextjs';
import { Button } from '../../design-system/Button';
import { SanitizedTenantDocument, TenantDocumentType } from '../../types/document';
import {
  uploadTenantDocumentFile,
  validateResidentDocumentFile,
  formatDocumentFileSize,
} from '../../lib/document-upload';

interface DocumentUploadModalProps {
  isOpen: boolean;
  onClose: () => void;
  tenantId: string;
  initialDocType?: TenantDocumentType;
  activeRole?: string | null;
  onSuccess: (document: SanitizedTenantDocument) => void;
}

const DOCUMENT_TYPE_OPTIONS: { value: TenantDocumentType; label: string }[] = [
  { value: 'id_proof', label: 'Government ID Proof (Aadhaar / Passport)' },
  { value: 'college_id', label: 'College / Student ID Card' },
  { value: 'admission_letter', label: 'College Admission Letter' },
  { value: 'police_verification', label: 'Police Verification Form' },
  { value: 'other', label: 'Other Document' },
];

export function DocumentUploadModal({
  isOpen,
  onClose,
  tenantId,
  initialDocType = 'id_proof',
  activeRole,
  onSuccess,
}: DocumentUploadModalProps) {
  const { getToken } = useAuth();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [docType, setDocType] = useState<TenantDocumentType>(initialDocType);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [displayName, setDisplayName] = useState('');
  const [isDragging, setIsDragging] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadStage, setUploadStage] = useState('');

  useEffect(() => {
    if (isOpen) {
      setDocType(initialDocType);
      setValidationError(null);
      setSubmitError(null);
      setUploadProgress(0);
      setUploadStage('');
    }
  }, [isOpen, initialDocType]);

  if (!isOpen) return null;

  const handleFileSelection = async (file: File | null) => {
    setValidationError(null);
    setSubmitError(null);
    if (!file) return;

    const result = await validateResidentDocumentFile(file);
    if (!result.valid) {
      setSelectedFile(null);
      setValidationError(result.error || 'Invalid file selected.');
      return;
    }

    setSelectedFile(file);
    if (!displayName.trim()) {
      setDisplayName(file.name);
    }
  };

  const handleClearFile = () => {
    if (isUploading) return;
    setSelectedFile(null);
    setValidationError(null);
    setSubmitError(null);
    setDisplayName('');
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleClose = () => {
    if (isUploading) return;
    handleClearFile();
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isUploading) return;

    if (!selectedFile) {
      setValidationError('Please select a PDF or JPG/JPEG file to upload.');
      return;
    }

    setIsUploading(true);
    setValidationError(null);
    setSubmitError(null);
    setUploadProgress(5);
    setUploadStage('Starting secure upload...');

    try {
      const token = await getToken();
      if (!token) {
        throw new Error('Authentication required. Please sign in again.');
      }

      const persistedDoc = await uploadTenantDocumentFile({
        token,
        tenantId,
        file: selectedFile,
        documentType: docType,
        displayName: displayName.trim() || selectedFile.name,
        activeRole: activeRole || undefined,
        onProgress: (pct, stage) => {
          setUploadProgress(pct);
          setUploadStage(stage);
        },
      });

      setSelectedFile(null);
      setDisplayName('');
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
      onSuccess(persistedDoc);
      onClose();
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : 'Failed to upload document. Please retry.'
      );
    } finally {
      setIsUploading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="upload-document-modal-title"
    >
      <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl border border-[#E2E8F0] space-y-4 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
          <h2 id="upload-document-modal-title" className="text-base font-bold text-[#102A43]">
            Upload Resident Document
          </h2>
          <button
            type="button"
            onClick={handleClose}
            disabled={isUploading}
            aria-label="Close upload modal"
            className="text-[#64748B] hover:text-[#102A43] font-bold disabled:opacity-40"
          >
            ✕
          </button>
        </div>

        {(validationError || submitError) && (
          <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 rounded-xl text-xs">
            {validationError || submitError}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="document-type-select"
              className="block text-xs font-bold text-[#172B4D] uppercase tracking-wider mb-1"
            >
              Document Type *
            </label>
            <select
              id="document-type-select"
              value={docType}
              disabled={isUploading}
              onChange={(e) => setDocType(e.target.value as TenantDocumentType)}
              className="w-full text-xs px-3 py-2 rounded-xl border border-[#E2E8F0] bg-white text-[#102A43] focus:outline-none focus:border-[#2563EB] disabled:bg-slate-50"
            >
              {DOCUMENT_TYPE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-[#172B4D] uppercase tracking-wider mb-1">
              Select Document File (PDF, JPG, JPEG — max 5 MB) *
            </label>

            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.jpg,.jpeg,application/pdf,image/jpeg"
              disabled={isUploading}
              onChange={(e) => void handleFileSelection(e.target.files?.[0] || null)}
              className="hidden"
            />

            {!selectedFile ? (
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  if (!isUploading) setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDragging(false);
                  if (!isUploading) {
                    void handleFileSelection(e.dataTransfer.files?.[0] || null);
                  }
                }}
                onClick={() => !isUploading && fileInputRef.current?.click()}
                className={`border-2 border-dashed rounded-xl p-5 text-center cursor-pointer transition ${
                  isDragging
                    ? 'border-[#2563EB] bg-[#EFF6FF]'
                    : 'border-[#CBD5E1] hover:border-[#2563EB] bg-[#F8FAFC]'
                }`}
              >
                <p className="text-xs font-semibold text-[#102A43]">
                  Drag &amp; drop your file here, or{' '}
                  <span className="text-[#2563EB] underline">browse files</span>
                </p>
                <p className="text-[11px] text-[#64748B] mt-1">
                  Supported formats: PDF (.pdf), JPEG (.jpg, .jpeg) • Max 5 MB
                </p>
              </div>
            ) : (
              <div className="p-3 rounded-xl border border-[#BFDBFE] bg-[#EFF6FF]/60 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[#102A43] truncate">
                      {selectedFile.name}
                    </p>
                    <p className="text-[11px] text-[#64748B]">
                      {formatDocumentFileSize(selectedFile.size)} •{' '}
                      {selectedFile.name.split('.').pop()?.toUpperCase()}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={isUploading}
                      onClick={() => fileInputRef.current?.click()}
                      className="text-[11px] font-semibold text-[#2563EB] hover:underline disabled:opacity-40"
                    >
                      Replace
                    </button>
                    <button
                      type="button"
                      disabled={isUploading}
                      onClick={handleClearFile}
                      className="text-[11px] font-semibold text-rose-600 hover:underline disabled:opacity-40"
                    >
                      Remove
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>

          <div>
            <label
              htmlFor="document-display-name"
              className="block text-xs font-bold text-[#172B4D] uppercase tracking-wider mb-1"
            >
              File Display Name (Optional)
            </label>
            <input
              id="document-display-name"
              type="text"
              value={displayName}
              disabled={isUploading}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="e.g. Aadhaar_Card_Front.pdf"
              className="w-full text-xs px-3 py-2 rounded-xl border border-[#E2E8F0] bg-white text-[#102A43] focus:outline-none focus:border-[#2563EB] disabled:bg-slate-50"
            />
          </div>

          {isUploading && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[11px] font-medium text-[#172B4D]">
                <span>{uploadStage || 'Uploading...'}</span>
                <span>{uploadProgress}%</span>
              </div>
              <div className="w-full h-2 bg-[#E2E8F0] rounded-full overflow-hidden">
                <div
                  className="h-full bg-[#2563EB] transition-all duration-200"
                  style={{ width: `${uploadProgress}%` }}
                />
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-3 border-t border-[#E2E8F0]">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={isUploading}
              onClick={handleClose}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="sm"
              disabled={isUploading || !selectedFile}
            >
              {isUploading ? 'Uploading...' : 'Upload & Submit'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
