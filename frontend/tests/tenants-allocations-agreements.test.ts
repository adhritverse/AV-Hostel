import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { tenantApi } from '../src/lib/tenant-api';
import { allocationApi } from '../src/lib/allocation-api';
import { agreementApi } from '../src/lib/agreement-api';
import { documentApi } from '../src/lib/document-api';
import {
  SanitizedTenant,
  TenantStatus,
  CreateTenantPayload,
} from '../src/types/tenant';
import {
  AllocationStatus,
  CreateAllocationPayload,
  TransferAllocationPayload,
  EndAllocationPayload,
} from '../src/types/allocation';
import {
  AgreementStatus,
  CreateAgreementPayload,
} from '../src/types/agreement';
import {
  TenantDocumentType,
  DocumentVerificationStatus,
} from '../src/types/document';

describe('Frontend Phase F4: Tenant Onboarding, Allocation, Agreements & Documents', () => {
  const fakeToken = 'mock-bearer-token-12345';

  describe('1. Tenant API Service & Lifecycle (SRS §4.5, Table 23)', () => {
    it('tenantApi should expose create, list, get, update, and document methods', () => {
      assert.strictEqual(typeof tenantApi.createTenant, 'function');
      assert.strictEqual(typeof tenantApi.listTenants, 'function');
      assert.strictEqual(typeof tenantApi.getTenant, 'function');
      assert.strictEqual(typeof tenantApi.updateTenant, 'function');
      assert.strictEqual(typeof tenantApi.getTenantUploadAuth, 'function');
      assert.strictEqual(typeof tenantApi.attachTenantDocument, 'function');
      assert.strictEqual(typeof tenantApi.listTenantDocuments, 'function');
      assert.strictEqual(typeof tenantApi.getTenantDocumentAccess, 'function');
      assert.strictEqual(typeof tenantApi.deleteTenantDocument, 'function');
    });

    it('createTenant should post tenant snapshot to /api/v1/tenants', async () => {
      const originalFetch = globalThis.fetch;
      let capturedUrl = '';
      let capturedBody: Record<string, unknown> = {};
      let capturedHeaders: Record<string, string> | undefined;

      try {
        globalThis.fetch = async (url: RequestInfo | URL, init?: RequestInit) => {
          capturedUrl = url.toString();
          capturedBody = JSON.parse((init?.body as string) || '{}');
          capturedHeaders = (init?.headers as Record<string, string>) || {};
          return {
            ok: true,
            status: 201,
            json: async () => ({
              success: true,
              data: {
                message: 'Tenant record created successfully.',
                tenant: {
                  id: 'tenant-100',
                  propertyId: 'prop-100',
                  profileSnapshot: capturedBody.profileSnapshot,
                  emergencyContact: capturedBody.emergencyContact,
                  status: 'active',
                  createdAt: new Date().toISOString(),
                  updatedAt: new Date().toISOString(),
                },
              },
            }),
          } as Response;
        };

        const payload: CreateTenantPayload = {
          propertyId: 'prop-100',
          profileSnapshot: {
            fullName: 'Rahul Verma',
            email: 'rahul.verma@example.com',
            phone: '+91 98765 11111',
            idProofType: 'aadhaar',
            idProofNumber: '1234-5678-9012',
          },
          emergencyContact: {
            name: 'Sunil Verma',
            relationship: 'Father',
            phone: '+91 98765 22222',
          },
          status: 'active',
        };

        const res = await tenantApi.createTenant(fakeToken, payload);

        assert.ok(capturedUrl.includes('/api/v1/tenants'));
        assert.strictEqual(capturedHeaders ? capturedHeaders['Authorization'] : '', `Bearer ${fakeToken}`);
        assert.strictEqual((capturedBody.profileSnapshot as Record<string, unknown>).fullName, 'Rahul Verma');
        assert.strictEqual(res.tenant.id, 'tenant-100');
        assert.strictEqual(res.tenant.status, 'active');
      } finally {
        globalThis.fetch = originalFetch;
      }
    });

    it('listTenants should query with filters and map pagination metadata', async () => {
      const originalFetch = globalThis.fetch;
      let capturedUrl = '';

      try {
        globalThis.fetch = async (url: RequestInfo | URL) => {
          capturedUrl = url.toString();
          return {
            ok: true,
            status: 200,
            json: async () => ({
              success: true,
              data: [
                {
                  id: 't-1',
                  propertyId: 'p-1',
                  profileSnapshot: { fullName: 'Aarav Patel', email: 'aarav@example.com' },
                  status: 'active',
                  createdAt: new Date().toISOString(),
                },
              ],
              meta: {
                pagination: { page: 1, limit: 10, total: 1, totalPages: 1 },
              },
            }),
          } as Response;
        };

        const res = await tenantApi.listTenants(fakeToken, {
          propertyId: 'p-1',
          status: 'active',
          search: 'Aarav',
          page: 1,
          limit: 10,
        });

        assert.ok(capturedUrl.includes('/api/v1/tenants'));
        assert.ok(capturedUrl.includes('propertyId=p-1'));
        assert.ok(capturedUrl.includes('status=active'));
        assert.ok(capturedUrl.includes('search=Aarav'));
        assert.strictEqual(res.tenants.length, 1);
        assert.strictEqual(res.pagination.total, 1);
      } finally {
        globalThis.fetch = originalFetch;
      }
    });

    it('updateTenant should patch profile snapshot to /api/v1/tenants/:id', async () => {
      const originalFetch = globalThis.fetch;
      let capturedMethod = '';
      let capturedUrl = '';

      try {
        globalThis.fetch = async (url: RequestInfo | URL, init?: RequestInit) => {
          capturedUrl = url.toString();
          capturedMethod = init?.method || '';
          return {
            ok: true,
            status: 200,
            json: async () => ({
              success: true,
              data: {
                message: 'Tenant record updated successfully.',
                tenant: {
                  id: 't-1',
                  propertyId: 'p-1',
                  profileSnapshot: { fullName: 'Aarav K. Patel', email: 'aarav@example.com' },
                  status: 'active',
                },
              },
            }),
          } as Response;
        };

        const res = await tenantApi.updateTenant(fakeToken, 't-1', {
          profileSnapshot: { fullName: 'Aarav K. Patel' },
        });

        assert.strictEqual(capturedMethod, 'PATCH');
        assert.ok(capturedUrl.includes('/api/v1/tenants/t-1'));
        assert.strictEqual(res.tenant.profileSnapshot.fullName, 'Aarav K. Patel');
      } finally {
        globalThis.fetch = originalFetch;
      }
    });
  });

  describe('2. Bed Allocation API & State Transitions (SRS §4.7, Table 23)', () => {
    it('allocationApi should expose create, transfer, end, list, and get methods', () => {
      assert.strictEqual(typeof allocationApi.createAllocation, 'function');
      assert.strictEqual(typeof allocationApi.transferAllocation, 'function');
      assert.strictEqual(typeof allocationApi.endAllocation, 'function');
      assert.strictEqual(typeof allocationApi.listAllocations, 'function');
      assert.strictEqual(typeof allocationApi.getAllocation, 'function');
    });

    it('createAllocation should post allocation payload to /api/v1/allocations', async () => {
      const originalFetch = globalThis.fetch;
      let capturedUrl = '';
      let capturedBody: Record<string, unknown> = {};

      try {
        globalThis.fetch = async (url: RequestInfo | URL, init?: RequestInit) => {
          capturedUrl = url.toString();
          capturedBody = JSON.parse((init?.body as string) || '{}');
          return {
            ok: true,
            status: 201,
            json: async () => ({
              success: true,
              data: {
                message: 'Bed allocated to tenant successfully.',
                allocation: {
                  id: 'alloc-200',
                  tenantId: capturedBody.tenantId as string,
                  propertyId: 'prop-1',
                  bedId: capturedBody.bedId as string,
                  startDate: capturedBody.startDate as string,
                  status: 'active',
                  createdAt: new Date().toISOString(),
                },
              },
            }),
          } as Response;
        };

        const startDate = new Date(Date.now() + 86400000).toISOString();
        const payload: CreateAllocationPayload = {
          tenantId: 'tenant-100',
          bedId: 'bed-101',
          startDate,
          notes: 'Corner bed preference',
        };

        const res = await allocationApi.createAllocation(fakeToken, payload);

        assert.ok(capturedUrl.includes('/api/v1/allocations'));
        assert.strictEqual(res.allocation.id, 'alloc-200');
        assert.strictEqual(res.allocation.status, 'active');
        assert.strictEqual(capturedBody.tenantId, 'tenant-100');
      } finally {
        globalThis.fetch = originalFetch;
      }
    });

    it('transferAllocation should post newBedId to /api/v1/allocations/:id/transfer', async () => {
      const originalFetch = globalThis.fetch;
      let capturedUrl = '';
      let capturedBody: Record<string, unknown> = {};

      try {
        globalThis.fetch = async (url: RequestInfo | URL, init?: RequestInit) => {
          capturedUrl = url.toString();
          capturedBody = JSON.parse((init?.body as string) || '{}');
          return {
            ok: true,
            status: 200,
            json: async () => ({
              success: true,
              data: {
                message: 'Bed transferred successfully.',
                allocation: {
                  id: 'alloc-201',
                  bedId: capturedBody.newBedId as string,
                  status: 'active',
                },
              },
            }),
          } as Response;
        };

        const payload: TransferAllocationPayload = {
          newBedId: 'bed-202',
          transferDate: new Date().toISOString(),
          notes: 'Upgraded to single occupancy',
        };

        const res = await allocationApi.transferAllocation(fakeToken, 'alloc-200', payload);

        assert.ok(capturedUrl.includes('/api/v1/allocations/alloc-200/transfer'));
        assert.strictEqual(res.allocation.bedId, 'bed-202');
      } finally {
        globalThis.fetch = originalFetch;
      }
    });

    it('endAllocation should post checkout timestamp to /api/v1/allocations/:id/end', async () => {
      const originalFetch = globalThis.fetch;
      let capturedUrl = '';
      let capturedBody: Record<string, unknown> = {};

      try {
        globalThis.fetch = async (url: RequestInfo | URL, init?: RequestInit) => {
          capturedUrl = url.toString();
          capturedBody = JSON.parse((init?.body as string) || '{}');
          return {
            ok: true,
            status: 200,
            json: async () => ({
              success: true,
              data: {
                message: 'Allocation ended successfully. Bed marked as available.',
                allocation: {
                  id: 'alloc-200',
                  status: 'completed',
                  checkOutAt: capturedBody.checkOutAt as string,
                },
              },
            }),
          } as Response;
        };

        const payload: EndAllocationPayload = {
          checkOutAt: new Date().toISOString(),
          notes: 'Keys returned, room cleared',
        };

        const res = await allocationApi.endAllocation(fakeToken, 'alloc-200', payload);

        assert.ok(capturedUrl.includes('/api/v1/allocations/alloc-200/end'));
        assert.strictEqual(res.allocation.status, 'completed');
      } finally {
        globalThis.fetch = originalFetch;
      }
    });
  });

  describe('3. Agreement API & Legal Lifecycle (SRS §5.3, Table 26)', () => {
    it('agreementApi should expose create, list, get, update, terminate, and document methods', () => {
      assert.strictEqual(typeof agreementApi.createAgreement, 'function');
      assert.strictEqual(typeof agreementApi.listAgreements, 'function');
      assert.strictEqual(typeof agreementApi.getAgreement, 'function');
      assert.strictEqual(typeof agreementApi.updateAgreement, 'function');
      assert.strictEqual(typeof agreementApi.terminateAgreement, 'function');
      assert.strictEqual(typeof agreementApi.getAgreementUploadAuth, 'function');
      assert.strictEqual(typeof agreementApi.attachAgreementDocument, 'function');
      assert.strictEqual(typeof agreementApi.getAgreementDocumentAccess, 'function');
    });

    it('createAgreement should post agreement terms to /api/v1/agreements', async () => {
      const originalFetch = globalThis.fetch;
      let capturedUrl = '';
      let capturedBody: Record<string, unknown> = {};

      try {
        globalThis.fetch = async (url: RequestInfo | URL, init?: RequestInit) => {
          capturedUrl = url.toString();
          capturedBody = JSON.parse((init?.body as string) || '{}');
          return {
            ok: true,
            status: 201,
            json: async () => ({
              success: true,
              data: {
                message: 'Agreement created successfully.',
                agreement: {
                  id: 'agr-300',
                  tenantId: capturedBody.tenantId as string,
                  propertyId: capturedBody.propertyId as string,
                  startDate: capturedBody.startDate as string,
                  endDate: capturedBody.endDate as string,
                  status: 'draft',
                  hasDocument: false,
                },
              },
            }),
          } as Response;
        };

        const startDate = new Date().toISOString();
        const endDate = new Date(Date.now() + 180 * 86400000).toISOString();
        const payload: CreateAgreementPayload = {
          tenantId: 'tenant-100',
          propertyId: 'prop-100',
          startDate,
          endDate,
          termsSummary: '180 days stay agreement',
        };

        const res = await agreementApi.createAgreement(fakeToken, payload);

        assert.ok(capturedUrl.includes('/api/v1/agreements'));
        assert.strictEqual(res.agreement.id, 'agr-300');
        assert.strictEqual(res.agreement.status, 'draft');
      } finally {
        globalThis.fetch = originalFetch;
      }
    });

    it('attachAgreementDocument should activate agreement and set document reference', async () => {
      const originalFetch = globalThis.fetch;
      let capturedUrl = '';
      let capturedBody: Record<string, unknown> = {};

      try {
        globalThis.fetch = async (url: RequestInfo | URL, init?: RequestInit) => {
          capturedUrl = url.toString();
          capturedBody = JSON.parse((init?.body as string) || '{}');
          return {
            ok: true,
            status: 200,
            json: async () => ({
              success: true,
              data: {
                message: 'Agreement document attached successfully.',
                agreement: {
                  id: 'agr-300',
                  documentAssetId: capturedBody.documentAssetId as string,
                  status: 'active',
                  signedAt: new Date().toISOString(),
                  hasDocument: true,
                },
              },
            }),
          } as Response;
        };

        const res = await agreementApi.attachAgreementDocument(fakeToken, 'agr-300', {
          documentAssetId: 'agreements/signed_contract_123.pdf',
        });

        assert.ok(capturedUrl.includes('/api/v1/agreements/agr-300/document'));
        assert.strictEqual(res.agreement.status, 'active');
        assert.strictEqual(res.agreement.hasDocument, true);
        assert.strictEqual(capturedBody.documentAssetId, 'agreements/signed_contract_123.pdf');
      } finally {
        globalThis.fetch = originalFetch;
      }
    });

    it('terminateAgreement should post termination reason to /api/v1/agreements/:id/terminate', async () => {
      const originalFetch = globalThis.fetch;
      let capturedUrl = '';
      let capturedBody: Record<string, unknown> = {};

      try {
        globalThis.fetch = async (url: RequestInfo | URL, init?: RequestInit) => {
          capturedUrl = url.toString();
          capturedBody = JSON.parse((init?.body as string) || '{}');
          return {
            ok: true,
            status: 200,
            json: async () => ({
              success: true,
              data: {
                message: 'Agreement terminated successfully.',
                agreement: {
                  id: 'agr-300',
                  status: 'terminated',
                  terminationReason: capturedBody.reason as string,
                  terminatedAt: new Date().toISOString(),
                },
              },
            }),
          } as Response;
        };

        const res = await agreementApi.terminateAgreement(fakeToken, 'agr-300', {
          reason: 'Semester exchange concluded early',
        });

        assert.ok(capturedUrl.includes('/api/v1/agreements/agr-300/terminate'));
        assert.strictEqual(res.agreement.status, 'terminated');
        assert.strictEqual(res.agreement.terminationReason, 'Semester exchange concluded early');
      } finally {
        globalThis.fetch = originalFetch;
      }
    });

    it('getAgreementDocumentAccess should query /api/v1/agreements/:id/document-access', async () => {
      const originalFetch = globalThis.fetch;
      let capturedUrl = '';

      try {
        globalThis.fetch = async (url: RequestInfo | URL) => {
          capturedUrl = url.toString();
          return {
            ok: true,
            status: 200,
            json: async () => ({
              success: true,
              data: {
                accessUrl: 'https://res.cloudinary.com/demo/image/upload/s--abc--/agreements/signed_123.pdf',
                expiresInSeconds: 300,
                publicId: 'agreements/signed_123.pdf',
              },
            }),
          } as Response;
        };

        const res = await agreementApi.getAgreementDocumentAccess(fakeToken, 'agr-300');

        assert.ok(capturedUrl.includes('/api/v1/agreements/agr-300/document-access'));
        assert.ok(res.accessUrl.includes('cloudinary.com'));
        assert.strictEqual(res.expiresInSeconds, 300);
      } finally {
        globalThis.fetch = originalFetch;
      }
    });
  });

  describe('4. Tenant Document & Cloudinary Integration (SRS §7.7, Table 24)', () => {
    it('attachTenantDocument should attach document reference to tenant record', async () => {
      const originalFetch = globalThis.fetch;
      let capturedUrl = '';
      let capturedBody: Record<string, unknown> = {};

      try {
        globalThis.fetch = async (url: RequestInfo | URL, init?: RequestInit) => {
          capturedUrl = url.toString();
          capturedBody = JSON.parse((init?.body as string) || '{}');
          return {
            ok: true,
            status: 201,
            json: async () => ({
              success: true,
              data: {
                message: 'Tenant document attached successfully.',
                document: {
                  id: 'doc-400',
                  tenantId: 'tenant-100',
                  documentType: capturedBody.documentType as TenantDocumentType,
                  cloudinaryPublicId: capturedBody.cloudinaryPublicId as string,
                  verificationStatus: 'pending',
                },
              },
            }),
          } as Response;
        };

        const res = await tenantApi.attachTenantDocument(fakeToken, 'tenant-100', {
          documentType: 'id_proof',
          cloudinaryPublicId: 'properties/p-1/tenants/t-1/aadhaar.pdf',
          originalFilename: 'Aadhaar_Card.pdf',
        });

        assert.ok(capturedUrl.includes('/api/v1/tenants/tenant-100/documents'));
        assert.strictEqual(res.document.id, 'doc-400');
        assert.strictEqual(res.document.documentType, 'id_proof');
        assert.strictEqual(res.document.verificationStatus, 'pending');
      } finally {
        globalThis.fetch = originalFetch;
      }
    });

    it('listTenantDocuments should query /api/v1/tenants/:id/documents', async () => {
      const originalFetch = globalThis.fetch;
      let capturedUrl = '';

      try {
        globalThis.fetch = async (url: RequestInfo | URL) => {
          capturedUrl = url.toString();
          return {
            ok: true,
            status: 200,
            json: async () => ({
              success: true,
              data: [
                {
                  id: 'doc-400',
                  tenantId: 'tenant-100',
                  documentType: 'id_proof',
                  verificationStatus: 'verified',
                },
              ],
            }),
          } as Response;
        };

        const docs = await tenantApi.listTenantDocuments(fakeToken, 'tenant-100');

        assert.ok(capturedUrl.includes('/api/v1/tenants/tenant-100/documents'));
        assert.strictEqual(docs.length, 1);
        assert.strictEqual(docs[0].verificationStatus, 'verified');
      } finally {
        globalThis.fetch = originalFetch;
      }
    });

    it('deleteTenantDocument should dispatch DELETE /api/v1/tenants/:id/documents/:docId', async () => {
      const originalFetch = globalThis.fetch;
      let capturedUrl = '';
      let capturedMethod = '';

      try {
        globalThis.fetch = async (url: RequestInfo | URL, init?: RequestInit) => {
          capturedUrl = url.toString();
          capturedMethod = init?.method || '';
          return {
            ok: true,
            status: 200,
            json: async () => ({
              success: true,
              data: {
                message: 'Tenant document deleted successfully.',
                id: 'doc-400',
              },
            }),
          } as Response;
        };

        const res = await tenantApi.deleteTenantDocument(fakeToken, 'tenant-100', 'doc-400');

        assert.strictEqual(capturedMethod, 'DELETE');
        assert.ok(capturedUrl.includes('/api/v1/tenants/tenant-100/documents/doc-400'));
        assert.strictEqual(res.id, 'doc-400');
      } finally {
        globalThis.fetch = originalFetch;
      }
    });

    it('documentApi.getUploadSignature should post to /api/v1/uploads/signature', async () => {
      const originalFetch = globalThis.fetch;
      let capturedUrl = '';

      try {
        globalThis.fetch = async (url: RequestInfo | URL) => {
          capturedUrl = url.toString();
          return {
            ok: true,
            status: 200,
            json: async () => ({
              success: true,
              data: {
                signature: 'mock-sig-abc',
                timestamp: 1700000000,
                apiKey: 'mock-api-key',
                cloudName: 'mock-cloud',
                folder: 'properties/p-1/documents',
                uploadUrl: 'https://api.cloudinary.com/v1_1/mock-cloud/image/upload',
              },
            }),
          } as Response;
        };

        const res = await documentApi.getUploadSignature(fakeToken, {
          folder: 'properties/p-1/documents',
          category: 'document',
        });

        assert.ok(capturedUrl.includes('/api/v1/uploads/signature'));
        assert.strictEqual(res.signature, 'mock-sig-abc');
      } finally {
        globalThis.fetch = originalFetch;
      }
    });
  });

  describe('5. Data Model Integrity & Status Mappings (SRS §9, Table 26)', () => {
    it('should validate complete SanitizedTenant model and valid status values', () => {
      const validTenantStatuses: TenantStatus[] = ['active', 'inactive', 'pending', 'moved_out'];
      assert.strictEqual(validTenantStatuses.length, 4);

      const sampleTenant: SanitizedTenant = {
        id: 't-1',
        propertyId: 'p-1',
        profileSnapshot: {
          fullName: 'Divya Rao',
          email: 'divya@example.com',
          phone: '+91 99999 88888',
          idProofType: 'passport',
          idProofNumber: 'P1234567',
        },
        emergencyContact: {
          name: 'Meena Rao',
          relationship: 'Mother',
          phone: '+91 99999 77777',
        },
        status: 'active',
        invitationStatus: 'none',
        accountLinked: false,
        property: {
          id: 'p-1',
          name: 'Silver Palms PG',
          slug: 'silver-palms-pg',
          city: 'Hyderabad',
        },
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      assert.strictEqual(sampleTenant.status, 'active');
      assert.strictEqual(sampleTenant.profileSnapshot.fullName, 'Divya Rao');
      assert.strictEqual(sampleTenant.property?.city, 'Hyderabad');
    });

    it('should validate Allocation and Agreement lifecycle status types', () => {
      const validAllocStatuses: AllocationStatus[] = ['active', 'transferred', 'completed', 'cancelled'];
      const validAgrStatuses: AgreementStatus[] = ['draft', 'active', 'expired', 'terminated'];
      const validDocTypes: TenantDocumentType[] = [
        'id_proof',
        'college_id',
        'admission_letter',
        'police_verification',
        'agreement',
        'other',
      ];
      const validDocStatuses: DocumentVerificationStatus[] = ['pending', 'verified', 'rejected'];

      assert.strictEqual(validAllocStatuses.length, 4);
      assert.strictEqual(validAgrStatuses.length, 4);
      assert.strictEqual(validDocTypes.length, 6);
      assert.strictEqual(validDocStatuses.length, 3);
    });
  });
});
