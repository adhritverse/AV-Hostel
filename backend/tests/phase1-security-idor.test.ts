/// <reference types="node" />
import test from 'node:test';
import assert from 'node:assert/strict';
import { Types } from 'mongoose';
import { ROLE_KEYS, UserAuthorizationContext } from '../src/authorization/types';
import { AllocationService } from '../src/modules/tenants/services/allocation.service';
import { AgreementService } from '../src/modules/tenants/services/agreement.service';
import { ServicesService, PropertyServicesError } from '../src/modules/operations/services/services.service';
import { MaintenanceService, UnauthorizedMaintenanceActionError } from '../src/modules/operations/services/maintenance.service';
import { SupportService } from '../src/modules/support/services/support.service';
import { DocumentService, UnauthorizedDocumentAccessError } from '../src/modules/tenants/services/document.service';
import { TenantModel } from '../src/database/models/tenants/Tenant';
import { LaundryRequestModel } from '../src/database/models/operations/LaundryRequest';
import { PropertyModel } from '../src/database/models/properties/Property';

function makeStudentContext(userId: string): UserAuthorizationContext {
  return {
    internalUserId: userId,
    clerkUserId: `clerk_${userId}`,
    email: `student_${userId}@example.com`,
    displayName: 'Test Student',
    userStatus: 'active',
    activeRole: ROLE_KEYS.STUDENT_TENANT,
    activeRoleAssignment: {
      roleKey: ROLE_KEYS.STUDENT_TENANT,
      scopeType: 'global',
      scopeIds: [],
      status: 'active',
    },
    permissions: [],
    effectivePermissions: new Set(),
    explicitDenies: new Set(),
  } as unknown as UserAuthorizationContext;
}

test('Phase 1.1: Student A cannot list Student B allocations via query.tenantId', async () => {
  const studentAId = new Types.ObjectId().toString();
  const studentATenantId = new Types.ObjectId();
  const studentBTenantId = new Types.ObjectId().toString();

  const origFind = TenantModel.find;
  (TenantModel as any).find = () => ({
    select: () => ({
      lean: async () => [{ _id: studentATenantId }],
    }),
  });

  try {
    const res = await AllocationService.listAllocations(makeStudentContext(studentAId), {
      tenantId: studentBTenantId,
      page: 1,
      limit: 10,
    });
    assert.equal(res.allocations.length, 0);
    assert.equal(res.pagination.total, 0);
  } finally {
    (TenantModel as any).find = origFind;
  }
});

test('Phase 1.2: Student A cannot list Student B agreements via query.tenantId', async () => {
  const studentAId = new Types.ObjectId().toString();
  const studentATenantId = new Types.ObjectId();
  const studentBTenantId = new Types.ObjectId().toString();

  const origFind = TenantModel.find;
  (TenantModel as any).find = () => ({
    select: () => ({
      lean: async () => [{ _id: studentATenantId }],
    }),
  });

  try {
    const res = await AgreementService.listAgreements(makeStudentContext(studentAId), {
      tenantId: studentBTenantId,
      page: 1,
      limit: 10,
    });
    assert.equal(res.agreements.length, 0);
    assert.equal(res.pagination.total, 0);
  } finally {
    (TenantModel as any).find = origFind;
  }
});

test('Phase 1.3a: Student cannot access staff housekeeping task list or updates', async () => {
  const studentAId = new Types.ObjectId().toString();
  const ctx = makeStudentContext(studentAId);

  await assert.rejects(
    () => ServicesService.listHousekeepingTasks(ctx, { page: 1, limit: 10 }),
    (err: unknown) => err instanceof PropertyServicesError && err.statusCode === 403
  );

  await assert.rejects(
    () =>
      ServicesService.updateHousekeepingTask(ctx, new Types.ObjectId().toString(), {
        status: 'completed',
      }),
    (err: unknown) => err instanceof PropertyServicesError && err.statusCode === 403
  );
});

test('Phase 1.3b: Student A cannot cancel Student B laundry request', async () => {
  const studentAId = new Types.ObjectId().toString();
  const studentBTenantId = new Types.ObjectId();
  const propId = new Types.ObjectId();

  const origLaundryFindOne = LaundryRequestModel.findOne;
  const origTenantFindOne = TenantModel.findOne;
  const origPropFindOne = PropertyModel.findOne;

  (LaundryRequestModel as any).findOne = async () => ({
    _id: new Types.ObjectId(),
    propertyId: propId,
    tenantId: studentBTenantId,
    status: 'received',
  });
  (PropFindOneMock(propId));
  (TenantModel as any).findOne = (query: any) => {
    // assertPropertyAccess checks { userId, propertyId, isDeleted: false }
    if (query.propertyId) {
      return { lean: async () => ({ _id: new Types.ObjectId() }) };
    }
    // Ownership check checks { _id: reqDoc.tenantId, userId, isDeleted: false }
    return {
      select: () => ({
        lean: async () => null,
      }),
    };
  };

  function PropFindOneMock(id: Types.ObjectId) {
    (PropertyModel as any).findOne = () => ({
      lean: async () => ({ _id: id }),
    });
  }

  try {
    await assert.rejects(
      () =>
        ServicesService.updateLaundryStatus(
          makeStudentContext(studentAId),
          new Types.ObjectId().toString(),
          { status: 'cancelled' }
        ),
      (err: unknown) => err instanceof PropertyServicesError && err.statusCode === 403
    );
  } finally {
    (LaundryRequestModel as any).findOne = origLaundryFindOne;
    (TenantModel as any).findOne = origTenantFindOne;
    (PropertyModel as any).findOne = origPropFindOne;
  }
});

test('Phase 1.4: Student cannot create staff maintenance tasks', async () => {
  const studentAId = new Types.ObjectId().toString();
  const propId = new Types.ObjectId();
  const origPropFindOne = PropertyModel.findOne;
  (PropertyModel as any).findOne = () => ({
    lean: async () => ({ _id: propId, city: 'Pune', ownerId: new Types.ObjectId() }),
  });

  try {
    await assert.rejects(
      () =>
        MaintenanceService.createTask(makeStudentContext(studentAId), {
          propertyId: propId.toString(),
          title: 'Unauthorized task',
          description: 'Attempted bed lock',
          priority: 'high',
          bedId: new Types.ObjectId().toString(),
        }),
      (err: unknown) => err instanceof UnauthorizedMaintenanceActionError
    );
  } finally {
    (PropertyModel as any).findOne = origPropFindOne;
  }
});

test('Phase 1.5: Support internalNotes are stripped for students and preserved for staff', () => {
  const rawTicket = {
    _id: new Types.ObjectId(),
    ticketNumber: 'TKT-001',
    createdBy: new Types.ObjectId(),
    subject: 'Help',
    description: 'Need help',
    category: 'billing',
    priority: 'medium',
    status: 'open',
    scope: 'general',
    resolutionNotes: 'Public note',
    internalNotes: 'SECRET_STAFF_NOTE',
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  const studentView = SupportService.sanitizeSupportTicket(rawTicket, false);
  assert.equal('internalNotes' in studentView, false);
  assert.equal(studentView.resolutionNotes, 'Public note');

  const staffView = SupportService.sanitizeSupportTicket(rawTicket, true);
  assert.equal(staffView.internalNotes, 'SECRET_STAFF_NOTE');
});

test('Phase 1.7: Student cannot generate Cloudinary upload signature for another tenant folder', async () => {
  const studentAId = new Types.ObjectId().toString();
  const origTenantFind = TenantModel.find;
  (TenantModel as any).find = () => ({
    select: () => ({
      lean: async () => [{ _id: new Types.ObjectId(), propertyId: new Types.ObjectId() }],
    }),
  });

  try {
    await assert.rejects(
      () =>
        DocumentService.generateGenericUploadSignature(
          {
            folder: `properties/${new Types.ObjectId()}/tenants/${new Types.ObjectId()}/documents`,
            category: 'image',
          },
          makeStudentContext(studentAId)
        ),
      (err: unknown) => err instanceof UnauthorizedDocumentAccessError
    );

    await assert.rejects(
      () =>
        DocumentService.generateGenericUploadSignature(
          {
            folder: `students/${studentAId}/../other`,
            category: 'image',
          },
          makeStudentContext(studentAId)
        ),
      (err: unknown) => err instanceof UnauthorizedDocumentAccessError
    );
  } finally {
    (TenantModel as any).find = origTenantFind;
  }
});
