/**
 * AV-Hostel Resident Document Validation & Secure Cloudinary Upload Helper
 * Enforces file extension, MIME type, magic-byte content signature, and size constraints
 * before performing a signed authenticated upload to Cloudinary and persisting metadata to MongoDB.
 */

import { tenantApi } from './tenant-api';
import {
  SanitizedTenantDocument,
  TenantDocumentType,
  UploadSignatureResponse,
} from '../types/document';

export const MAX_DOCUMENT_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB
export const ALLOWED_DOCUMENT_EXTENSIONS = ['pdf', 'jpg', 'jpeg'] as const;
export const ALLOWED_DOCUMENT_MIME_TYPES = ['application/pdf', 'image/jpeg'] as const;

export type ValidatedDocumentFormat = (typeof ALLOWED_DOCUMENT_EXTENSIONS)[number];
export type ValidatedDocumentMime = (typeof ALLOWED_DOCUMENT_MIME_TYPES)[number];

export interface DocumentFileValidationResult {
  valid: boolean;
  error?: string;
  format?: ValidatedDocumentFormat;
  mimeType?: ValidatedDocumentMime;
}

export interface CloudinaryUploadResult {
  public_id: string;
  format?: string;
  bytes?: number;
}

export type UploadProgressCallback = (percent: number, stageText: string) => void;

export interface UploadTenantDocumentParams {
  token: string;
  tenantId: string;
  file: File;
  documentType: TenantDocumentType;
  displayName?: string;
  activeRole?: string;
  onProgress?: UploadProgressCallback;
  uploadToCloudinary?: (
    auth: UploadSignatureResponse,
    file: File,
    onProgress?: (percent: number) => void
  ) => Promise<CloudinaryUploadResult>;
}

/**
 * Format file size in human-readable units.
 */
export function formatDocumentFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

/**
 * Inspect magic bytes of a file to verify real content matches PDF or JPEG.
 */
export async function detectMagicFileType(file: Pick<File, 'slice'>): Promise<ValidatedDocumentMime | null> {
  const buffer = await file.slice(0, 8).arrayBuffer();
  const bytes = new Uint8Array(buffer);

  // PDF: "%PDF-" -> 0x25 0x50 0x44 0x46 0x2D
  if (
    bytes.length >= 5 &&
    bytes[0] === 0x25 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x44 &&
    bytes[3] === 0x46 &&
    bytes[4] === 0x2d
  ) {
    return 'application/pdf';
  }

  // JPEG: 0xFF 0xD8 0xFF
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'image/jpeg';
  }

  return null;
}

/**
 * Validate a selected document file on extension, MIME type, size, and magic bytes.
 */
export async function validateResidentDocumentFile(
  file: File
): Promise<DocumentFileValidationResult> {
  const name = file.name?.trim() || '';
  const ext = name.split('.').pop()?.toLowerCase() || '';

  if (
    !ALLOWED_DOCUMENT_EXTENSIONS.includes(ext as ValidatedDocumentFormat)
  ) {
    return {
      valid: false,
      error: 'Unsupported file type. Please select a PDF (.pdf) or JPEG (.jpg, .jpeg) file.',
    };
  }

  if (file.size <= 0) {
    return {
      valid: false,
      error: 'The selected file is empty. Please choose a valid document.',
    };
  }

  if (file.size > MAX_DOCUMENT_FILE_SIZE_BYTES) {
    return {
      valid: false,
      error: `File size (${formatDocumentFileSize(file.size)}) exceeds the 5 MB limit.`,
    };
  }

  if (
    file.type &&
    !ALLOWED_DOCUMENT_MIME_TYPES.includes(file.type.toLowerCase() as ValidatedDocumentMime)
  ) {
    return {
      valid: false,
      error: 'Invalid MIME type. Only application/pdf and image/jpeg files are accepted.',
    };
  }

  const detectedMime = await detectMagicFileType(file);
  if (!detectedMime) {
    return {
      valid: false,
      error: 'File content does not match a valid PDF or JPEG document.',
    };
  }

  if (ext === 'pdf' && detectedMime !== 'application/pdf') {
    return {
      valid: false,
      error: 'File extension is .pdf but the file content is not a valid PDF.',
    };
  }

  if ((ext === 'jpg' || ext === 'jpeg') && detectedMime !== 'image/jpeg') {
    return {
      valid: false,
      error: 'File extension is JPEG but the file content is not a valid JPEG image.',
    };
  }

  return {
    valid: true,
    format: ext as ValidatedDocumentFormat,
    mimeType: detectedMime,
  };
}

/**
 * Upload file to Cloudinary using XMLHttpRequest to support real upload progress events.
 */
export function uploadFileWithCloudinaryAuth(
  auth: UploadSignatureResponse,
  file: File,
  onProgress?: (percent: number) => void
): Promise<CloudinaryUploadResult> {
  return new Promise((resolve, reject) => {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('api_key', auth.apiKey);
    formData.append('timestamp', String(auth.timestamp));
    formData.append('signature', auth.signature);
    formData.append('folder', auth.folder);

    if (auth.accessMode === 'authenticated') {
      formData.append('type', 'authenticated');
    }
    if (auth.allowedFormats) {
      formData.append('allowed_formats', String(auth.allowedFormats));
    }
    if (auth.publicId) {
      formData.append('public_id', String(auth.publicId));
    }

    const resourceType = auth.resourceType || 'image';
    const uploadUrl =
      auth.uploadUrl || `https://api.cloudinary.com/v1_1/${auth.cloudName}/${resourceType}/upload`;

    const xhr = new XMLHttpRequest();
    xhr.open('POST', uploadUrl, true);

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && onProgress) {
        const pct = Math.min(99, Math.round((event.loaded / event.total) * 100));
        onProgress(pct);
      }
    };

    xhr.onload = () => {
      try {
        const parsed = JSON.parse(xhr.responseText || '{}');
        if (xhr.status >= 200 && xhr.status < 300 && parsed.public_id) {
          onProgress?.(100);
          resolve({
            public_id: parsed.public_id,
            format: parsed.format,
            bytes: parsed.bytes,
          });
        } else {
          reject(
            new Error(
              parsed?.error?.message || `Secure storage upload failed with status ${xhr.status}.`
            )
          );
        }
      } catch {
        reject(new Error(`Secure storage upload failed with status ${xhr.status}.`));
      }
    };

    xhr.onerror = () => {
      reject(new Error('Network error during secure document upload. Please retry.'));
    };

    xhr.send(formData);
  });
}

/**
 * End-to-end student/staff document upload lifecycle:
 * 1. Validate file locally (extension, size, MIME, magic bytes)
 * 2. Request signed upload parameters from backend
 * 3. Upload file to authenticated Cloudinary folder
 * 4. Persist metadata to MongoDB via backend API
 */
export async function uploadTenantDocumentFile(
  params: UploadTenantDocumentParams
): Promise<SanitizedTenantDocument> {
  const {
    token,
    tenantId,
    file,
    documentType,
    displayName,
    activeRole,
    onProgress,
    uploadToCloudinary = uploadFileWithCloudinaryAuth,
  } = params;

  onProgress?.(5, 'Validating document file...');
  const validation = await validateResidentDocumentFile(file);
  if (!validation.valid || !validation.format) {
    throw new Error(validation.error || 'Invalid document file.');
  }

  onProgress?.(15, 'Requesting secure upload authorization...');
  const auth = await tenantApi.getTenantUploadAuth(token, tenantId, activeRole);
  if (!auth?.signature || !auth?.cloudName || !auth?.apiKey || !auth?.folder) {
    throw new Error('Failed to obtain valid upload authorization from server.');
  }

  onProgress?.(25, 'Uploading document to secure storage...');
  const cloudResult = await uploadToCloudinary(auth, file, (pct) => {
    const mapped = Math.min(85, 25 + Math.round(pct * 0.6));
    onProgress?.(mapped, `Uploading document (${pct}%)...`);
  });

  if (!cloudResult?.public_id) {
    throw new Error('Secure storage did not return a valid asset identifier.');
  }

  onProgress?.(92, 'Saving document metadata...');
  const persisted = await tenantApi.attachTenantDocument(
    token,
    tenantId,
    {
      documentType,
      cloudinaryPublicId: cloudResult.public_id,
      originalFilename: displayName?.trim() || file.name,
      format: (cloudResult.format || validation.format).toLowerCase(),
      sizeBytes: cloudResult.bytes || file.size,
      mimeType: validation.mimeType,
    },
    activeRole
  );

  onProgress?.(100, 'Upload complete.');
  return persisted.document;
}
