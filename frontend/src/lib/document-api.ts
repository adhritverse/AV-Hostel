/**
 * AV-Hostel Document & Upload API Client Service
 * Aligned with backend /api/v1/uploads and /api/v1/files endpoints (SRS §7.7, Table 24).
 */

import { apiFetch } from './api-client';
import {
  UploadSignatureRequestPayload,
  UploadSignatureResponse,
  DocumentAccessResponse,
} from '../types/document';

export const documentApi = {
  /**
   * POST /api/v1/uploads/signature
   * Create restricted Cloudinary signed upload parameters (SRS Table 24).
   */
  async getUploadSignature(
    token: string,
    payload: UploadSignatureRequestPayload,
    activeRole?: string
  ): Promise<UploadSignatureResponse> {
    const res = await apiFetch<any>('/api/v1/uploads/signature', {
      method: 'POST',
      token,
      activeRole,
      body: JSON.stringify(payload),
    });
    return res?.uploadAuth || res;
  },

  /**
   * GET /api/v1/files/:assetId/access
   * Issue short-lived signed/private access URL for protected asset (SRS Table 24).
   */
  async getFileAccess(
    token: string,
    assetId: string,
    activeRole?: string
  ): Promise<DocumentAccessResponse> {
    return apiFetch<DocumentAccessResponse>(`/api/v1/files/${encodeURIComponent(assetId)}/access`, {
      method: 'GET',
      token,
      activeRole,
    });
  },
};
