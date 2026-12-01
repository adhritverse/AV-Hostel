import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  validateResidentDocumentFile,
  detectMagicFileType,
  formatDocumentFileSize,
  uploadTenantDocumentFile,
  MAX_DOCUMENT_FILE_SIZE_BYTES,
} from '../src/lib/document-upload';
import { tenantApi } from '../src/lib/tenant-api';
import { ROLE_KEYS } from '../src/types/auth';

function createMockFile(name: string, type: string, bytes: Uint8Array, sizeOverride?: number): File {
  const blob = new Blob([bytes.buffer as ArrayBuffer], { type });
  const file = new File([blob], name, { type });
  if (sizeOverride !== undefined) {
    Object.defineProperty(file, 'size', { value: sizeOverride });
  }
  return file;
}

const PDF_BYTES = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34]); // %PDF-1.4
const JPEG_BYTES = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
const TEXT_BYTES = new Uint8Array([0x48, 0x65, 0x6c, 0x6c, 0x6f]); // "Hello"

describe('Frontend Resident Document Validation, Upload Lifecycle & Verification API', () => {
  it('detects magic bytes and validates PDF, JPG, and JPEG files accurately', async () => {
    const pdfFile = createMockFile('aadhaar.pdf', 'application/pdf', PDF_BYTES);
    const jpgFile = createMockFile('student_id.jpg', 'image/jpeg', JPEG_BYTES);
    const jpegFile = createMockFile('admission.jpeg', 'image/jpeg', JPEG_BYTES);

    assert.strictEqual(await detectMagicFileType(pdfFile), 'application/pdf');
    assert.strictEqual(await detectMagicFileType(jpgFile), 'image/jpeg');

    const pdfRes = await validateResidentDocumentFile(pdfFile);
    assert.strictEqual(pdfRes.valid, true);
    assert.strictEqual(pdfRes.format, 'pdf');

    const jpgRes = await validateResidentDocumentFile(jpgFile);
    assert.strictEqual(jpgRes.valid, true);
    assert.strictEqual(jpgRes.format, 'jpg');

    const jpegRes = await validateResidentDocumentFile(jpegFile);
    assert.strictEqual(jpegRes.valid, true);
    assert.strictEqual(jpegRes.format, 'jpeg');
  });

  it('rejects unsupported extensions, oversized files, empty files, and spoofed magic bytes', async () => {
    const invalidExt = createMockFile('malware.exe', 'application/octet-stream', TEXT_BYTES);
    const resExt = await validateResidentDocumentFile(invalidExt);
    assert.strictEqual(resExt.valid, false);
    assert.ok(resExt.error?.includes('Unsupported file type'));

    const emptyPdf = createMockFile('empty.pdf', 'application/pdf', new Uint8Array(0));
    const resEmpty = await validateResidentDocumentFile(emptyPdf);
    assert.strictEqual(resEmpty.valid, false);
    assert.ok(resEmpty.error?.includes('empty'));

    const oversizedPdf = createMockFile(
      'huge.pdf',
      'application/pdf',
      PDF_BYTES,
      MAX_DOCUMENT_FILE_SIZE_BYTES + 1024
    );
    const resOversized = await validateResidentDocumentFile(oversizedPdf);
    assert.strictEqual(resOversized.valid, false);
    assert.ok(resOversized.error?.includes('5 MB'));

    const spoofedPdf = createMockFile('spoofed.pdf', 'application/pdf', TEXT_BYTES);
    const resSpoofed = await validateResidentDocumentFile(spoofedPdf);
    assert.strictEqual(resSpoofed.valid, false);
    assert.ok(resSpoofed.error?.includes('does not match'));

    assert.strictEqual(formatDocumentFileSize(512), '512 B');
    assert.strictEqual(formatDocumentFileSize(1536), '1.5 KB');
    assert.strictEqual(formatDocumentFileSize(2 * 1024 * 1024), '2.00 MB');
  });

  it('executes full uploadTenantDocumentFile lifecycle and aborts before MongoDB persistence if Cloudinary fails', async () => {
    const originalFetch = globalThis.fetch;
    const fetchCalls: { url: string; method: string; body?: any; headers?: any }[] = [];

    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input.toString();
      fetchCalls.push({
        url,
        method: init?.method || 'GET',
        body: init?.body ? JSON.parse(String(init.body)) : undefined,
        headers: init?.headers,
      });

      if (url.endsWith('/documents/upload-auth')) {
        return new Response(
          JSON.stringify({
            success: true,
            data: {
              message: 'ok',
              uploadAuth: {
                signature: 'sig_123',
                timestamp: 1700000000,
                apiKey: 'key_123',
                cloudName: 'mock-cloud',
                folder: 'properties/prop-1/tenants/tenant-1/documents',
                resourceType: 'image',
                accessMode: 'authenticated',
              },
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }

      if (url.endsWith('/documents')) {
        return new Response(
          JSON.stringify({
            success: true,
            data: {
              message: 'attached',
              document: {
                id: 'doc-999',
                tenantId: 'tenant-1',
                propertyId: 'prop-1',
                documentType: 'id_proof',
                cloudinaryPublicId: 'properties/prop-1/tenants/tenant-1/documents/aadhaar_abc',
                originalFilename: 'My_Aadhaar.pdf',
                format: 'pdf',
                sizeBytes: PDF_BYTES.length,
                accessMode: 'authenticated',
                verificationStatus: 'pending',
                uploadedBy: 'user-1',
                createdAt: new Date().toISOString(),
                updatedAt: new Date().toISOString(),
              },
            },
          }),
          { status: 201, headers: { 'Content-Type': 'application/json' } }
        );
      }

      return new Response(JSON.stringify({ success: false }), { status: 404 });
    }) as typeof fetch;

    try {
      const pdfFile = createMockFile('aadhaar.pdf', 'application/pdf', PDF_BYTES);
      const progressEvents: number[] = [];

      const doc = await uploadTenantDocumentFile({
        token: 'tok_student',
        tenantId: 'tenant-1',
        file: pdfFile,
        documentType: 'id_proof',
        displayName: 'My_Aadhaar.pdf',
        activeRole: ROLE_KEYS.STUDENT_TENANT,
        onProgress: (pct) => progressEvents.push(pct),
        uploadToCloudinary: async (auth, _file, onPct) => {
          assert.strictEqual(auth.accessMode, 'authenticated');
          onPct?.(50);
          onPct?.(100);
          return {
            public_id: `${auth.folder}/aadhaar_abc`,
            format: 'pdf',
            bytes: PDF_BYTES.length,
          };
        },
      });

      assert.strictEqual(doc.id, 'doc-999');
      assert.strictEqual(doc.verificationStatus, 'pending');
      assert.ok(progressEvents.includes(100));
      assert.strictEqual(fetchCalls.length, 2);
      assert.strictEqual(fetchCalls[1].body.cloudinaryPublicId, 'properties/prop-1/tenants/tenant-1/documents/aadhaar_abc');
      assert.strictEqual(fetchCalls[1].headers['X-Active-Role'], ROLE_KEYS.STUDENT_TENANT);

      // Verify failed Cloudinary upload does NOT create MongoDB document record
      fetchCalls.length = 0;
      await assert.rejects(
        uploadTenantDocumentFile({
          token: 'tok_student',
          tenantId: 'tenant-1',
          file: pdfFile,
          documentType: 'id_proof',
          activeRole: ROLE_KEYS.STUDENT_TENANT,
          uploadToCloudinary: async () => {
            throw new Error('Cloudinary upload failed');
          },
        }),
        /Cloudinary upload failed/
      );
      assert.strictEqual(fetchCalls.length, 1); // Only upload-auth was called; attach was NOT called
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it('calls PATCH /api/v1/tenants/:id/documents/:docId/verify with X-Active-Role header', async () => {
    const originalFetch = globalThis.fetch;
    let capturedUrl = '';
    let capturedMethod = '';
    let capturedBody: any = null;
    let capturedRole = '';

    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      capturedUrl = typeof input === 'string' ? input : input.toString();
      capturedMethod = init?.method || 'GET';
      capturedBody = init?.body ? JSON.parse(String(init.body)) : null;
      capturedRole = (init?.headers as Record<string, string>)['X-Active-Role'];

      return new Response(
        JSON.stringify({
          success: true,
          data: {
            message: 'Document rejected with feedback.',
            document: {
              id: 'doc-123',
              verificationStatus: 'rejected',
              rejectionReason: 'Blurry scan',
            },
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }) as typeof fetch;

    try {
      const res = await tenantApi.verifyTenantDocument(
        'tok_owner',
        'tenant-1',
        'doc-123',
        { status: 'rejected', rejectionReason: 'Blurry scan' },
        ROLE_KEYS.HOSTEL_OWNER
      );

      assert.ok(capturedUrl.endsWith('/api/v1/tenants/tenant-1/documents/doc-123/verify'));
      assert.strictEqual(capturedMethod, 'PATCH');
      assert.strictEqual(capturedRole, ROLE_KEYS.HOSTEL_OWNER);
      assert.strictEqual(capturedBody.status, 'rejected');
      assert.strictEqual(res.document.verificationStatus, 'rejected');
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});
