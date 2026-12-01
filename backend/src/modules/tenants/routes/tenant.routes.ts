import { Router } from 'express';
import { requireAuth } from '../../../middleware/auth';
import { loadUserContextMiddleware, requirePermission } from '../../../authorization/middleware';
import { validate } from '../../../middleware/validate';
import { SYSTEM_PERMISSIONS } from '../../../authorization/permissions';
import { TenantController } from '../controllers/tenant.controller';
import { DocumentController } from '../controllers/document.controller';
import {
  createTenantSchema,
  updateTenantSchema,
  tenantQuerySchema,
  tenantIdParamSchema,
} from '../validation/tenant.validation';
import {
  attachTenantDocumentSchema,
  documentIdParamSchema,
  verifyTenantDocumentSchema,
} from '../validation/document.validation';

export const tenantRouter = Router();

// All tenant routes require valid authentication and loaded user context
tenantRouter.use(requireAuth);
tenantRouter.use(loadUserContextMiddleware);

// Create Tenant: Owner / assigned staff grant (SRS Table 11, Table 23)
tenantRouter.post(
  '/',
  requirePermission(SYSTEM_PERMISSIONS.TENANT_ALLOCATION_MANAGE),
  validate({ body: createTenantSchema }),
  TenantController.createTenant
);

// List Tenants: Role-scoped list (SRS Table 11, Table 23)
tenantRouter.get(
  '/',
  validate({ query: tenantQuerySchema }),
  TenantController.listTenants
);

// Get My Stay: Student / resident active stay and bed allocation details
tenantRouter.get('/my-stay', TenantController.getMyStay);

// Get Tenant Detail: Scoped staff; student own profile subset (SRS Table 23)
tenantRouter.get(
  '/:id',
  validate({ params: tenantIdParamSchema }),
  TenantController.getTenantById
);

// Update Tenant: Scoped staff or student own profile subset (SRS Table 23)
tenantRouter.patch(
  '/:id',
  validate({ params: tenantIdParamSchema, body: updateTenantSchema }),
  TenantController.updateTenant
);

// Tenant Documents (SRS §7.7, §10, Table 24)
// Generate upload signature for tenant document
tenantRouter.post(
  '/:id/documents/upload-auth',
  validate({ params: tenantIdParamSchema }),
  DocumentController.getTenantDocumentUploadAuth
);

// Attach uploaded document reference to tenant
tenantRouter.post(
  '/:id/documents',
  validate({ params: tenantIdParamSchema, body: attachTenantDocumentSchema }),
  DocumentController.attachTenantDocument
);

// List documents attached to tenant
tenantRouter.get(
  '/:id/documents',
  validate({ params: tenantIdParamSchema }),
  DocumentController.listTenantDocuments
);

// Issue short-lived signed access URL for private tenant document
tenantRouter.get(
  '/:id/documents/:docId/access',
  validate({ params: documentIdParamSchema }),
  DocumentController.getTenantDocumentAccess
);

// Verify or reject a submitted tenant document (Owner / Warden / Super Admin)
tenantRouter.patch(
  '/:id/documents/:docId/verify',
  requirePermission(SYSTEM_PERMISSIONS.TENANT_ALLOCATION_MANAGE),
  validate({ params: documentIdParamSchema, body: verifyTenantDocumentSchema }),
  DocumentController.verifyTenantDocument
);

// Soft-delete a tenant document reference
tenantRouter.delete(
  '/:id/documents/:docId',
  validate({ params: documentIdParamSchema }),
  DocumentController.deleteTenantDocument
);
