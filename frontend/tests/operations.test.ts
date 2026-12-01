/**
 * AV-Hostel Frontend Phase F6: Hostel Operations, Complaints & Maintenance Verification Tests
 * Authoritative Reference: AV-Hostel MVP SRS v1.1 §3.3, §5.2, §7.4.
 *
 * Covers:
 * 1. Operations Dashboard KPI Aggregation (GET /api/v1/operations/dashboard)
 * 2. Complaints API Lifecycle & Audit Events (POST, GET, PATCH /api/v1/complaints)
 * 3. Maintenance Work Orders & Cost Minor Units (POST, GET, PATCH /api/v1/maintenance-tasks)
 * 4. Financial & Cost Minor Unit Integrity (INR conversion)
 * 5. Role Permission Catalog & Scope Checks (Owner, Warden, Tenant)
 */

import { describe, it } from 'node:test';
import assert from 'node:assert';
import { operationsApi } from '../src/lib/operations-api';
import { ApiError } from '../src/lib/api-client';
import {
  COMPLAINT_CATEGORIES,
  COMPLAINT_PRIORITIES,
  validateComplaintFormInput,
  parseComplaintApiError,
} from '../src/lib/complaint-validation';
import {
  CreateComplaintPayload,
  UpdateComplaintPayload,
  AddComplaintEventPayload,
  CreateMaintenanceTaskPayload,
  UpdateMaintenanceTaskPayload,
} from '../src/types/operations';
import { checkPermission, SYSTEM_PERMISSIONS } from '../src/lib/permissions';
import { ROLE_KEYS } from '../src/types/auth';
import { formatMinorUnitsToInr, inrToMinorUnits } from '../src/lib/format';

describe('Frontend Phase F6: Hostel Operations, Complaints & Maintenance', () => {
  const fakeToken = 'test-operations-clerk-token';

  describe('1. Operations Dashboard Aggregation (SRS §3.3, §7.4)', () => {
    it('getDashboard should fetch GET /api/v1/operations/dashboard with propertyId filter', async () => {
      const originalFetch = globalThis.fetch;
      let capturedUrl = '';
      let capturedHeaders: Record<string, string> = {};

      try {
        globalThis.fetch = async (url: RequestInfo | URL, init?: RequestInit) => {
          capturedUrl = url.toString();
          capturedHeaders = (init?.headers as Record<string, string>) || {};

          return {
            ok: true,
            status: 200,
            json: async () => ({
              success: true,
              data: {
                scopeSummary: {
                  propertyCount: 1,
                  propertyIds: ['prop-abc-123'],
                },
                metrics: {
                  totalBeds: 120,
                  occupiedBeds: 96,
                  vacantBeds: 24,
                  occupancyRatePercentage: 80,
                  activeTenants: 96,
                  openComplaints: 4,
                  pendingMaintenanceTasks: 2,
                  todayArrivals: 3,
                  todayDepartures: 1,
                },
                recentComplaints: [
                  {
                    id: 'comp-1',
                    complaintNumber: 'CMP-2026-0001',
                    title: 'Water leakage in 2nd floor bathroom',
                    category: 'plumbing',
                    priority: 'high',
                    status: 'open',
                    propertyId: 'prop-abc-123',
                    createdAt: new Date().toISOString(),
                  },
                ],
                recentMaintenanceTasks: [
                  {
                    id: 'maint-1',
                    title: 'Fix geyser wiring',
                    priority: 'high',
                    status: 'in_progress',
                    propertyId: 'prop-abc-123',
                    costMinor: 150000,
                    createdAt: new Date().toISOString(),
                  },
                ],
              },
            }),
          } as Response;
        };

        const data = await operationsApi.getDashboard(fakeToken, 'prop-abc-123', ROLE_KEYS.HOSTEL_OWNER);

        assert.ok(capturedUrl.includes('/api/v1/operations/dashboard?propertyId=prop-abc-123'));
        assert.strictEqual(capturedHeaders['Authorization'], `Bearer ${fakeToken}`);
        assert.strictEqual(capturedHeaders['X-Active-Role'], ROLE_KEYS.HOSTEL_OWNER);

        assert.strictEqual(data.metrics.totalBeds, 120);
        assert.strictEqual(data.metrics.occupancyRatePercentage, 80);
        assert.strictEqual(data.metrics.openComplaints, 4);
        assert.strictEqual(data.recentComplaints.length, 1);
        assert.strictEqual(data.recentMaintenanceTasks.length, 1);
      } finally {
        globalThis.fetch = originalFetch;
      }
    });
  });

  describe('2. Complaints API & Lifecycle (SRS §3.3, §7.4)', () => {
    it('createComplaint should send POST /api/v1/complaints with category and priority', async () => {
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
                message: 'Complaint logged successfully.',
                complaint: {
                  id: 'comp-99',
                  complaintNumber: 'CMP-2026-0099',
                  propertyId: capturedBody.propertyId,
                  title: capturedBody.title,
                  description: capturedBody.description,
                  category: capturedBody.category,
                  priority: capturedBody.priority,
                  status: 'open',
                  attachments: [],
                  createdBy: 'user-1',
                  createdAt: new Date().toISOString(),
                  updatedAt: new Date().toISOString(),
                },
              },
            }),
          } as Response;
        };

        const payload: CreateComplaintPayload = {
          propertyId: 'prop-xyz',
          title: 'Wi-Fi router down in corridor',
          description: 'No internet access on 3rd floor since morning.',
          category: 'wifi_internet',
          priority: 'urgent',
        };

        const res = await operationsApi.createComplaint(fakeToken, payload, ROLE_KEYS.STUDENT_TENANT);

        assert.ok(capturedUrl.includes('/api/v1/complaints'));
        assert.strictEqual(capturedBody.title, 'Wi-Fi router down in corridor');
        assert.strictEqual(capturedBody.category, 'wifi_internet');
        assert.strictEqual(capturedBody.priority, 'urgent');
        assert.strictEqual(res.complaint.complaintNumber, 'CMP-2026-0099');
        assert.strictEqual(res.complaint.status, 'open');
      } finally {
        globalThis.fetch = originalFetch;
      }
    });

    it('listComplaints should query with status, category, priority, and pagination', async () => {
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
                  id: 'comp-10',
                  complaintNumber: 'CMP-2026-0010',
                  title: 'Broken window latch',
                  category: 'carpentry',
                  priority: 'medium',
                  status: 'open',
                  propertyId: 'prop-1',
                  tenantId: 't-1',
                  attachments: [],
                  createdBy: 'u-1',
                  createdAt: new Date().toISOString(),
                  updatedAt: new Date().toISOString(),
                },
              ],
              meta: {
                pagination: {
                  page: 2,
                  limit: 10,
                  total: 15,
                  totalPages: 2,
                },
              },
            }),
          } as Response;
        };

        const res = await operationsApi.listComplaints(
          fakeToken,
          {
            propertyId: 'prop-1',
            status: 'open',
            category: 'carpentry',
            priority: 'medium',
            page: 2,
            limit: 10,
          },
          ROLE_KEYS.PROPERTY_MANAGER_WARDEN
        );

        assert.ok(capturedUrl.includes('status=open'));
        assert.ok(capturedUrl.includes('category=carpentry'));
        assert.ok(capturedUrl.includes('priority=medium'));
        assert.ok(capturedUrl.includes('page=2'));
        assert.strictEqual(res.complaints.length, 1);
        assert.strictEqual(res.pagination.total, 15);
      } finally {
        globalThis.fetch = originalFetch;
      }
    });

    it('updateComplaint should support status transitions and reopening with mandatory reason', async () => {
      const originalFetch = globalThis.fetch;
      let capturedBody: Record<string, unknown> = {};

      try {
        globalThis.fetch = async (_url: RequestInfo | URL, init?: RequestInit) => {
          capturedBody = JSON.parse((init?.body as string) || '{}');
          return {
            ok: true,
            status: 200,
            json: async () => ({
              success: true,
              data: {
                message: 'Complaint updated successfully.',
                complaint: {
                  id: 'comp-10',
                  status: capturedBody.status,
                  reopenReason: capturedBody.reopenReason,
                },
              },
            }),
          } as Response;
        };

        // Reopen complaint
        const payload: UpdateComplaintPayload = {
          status: 'open',
          reopenReason: 'Tap is leaking again after initial technician visit.',
        };

        const res = await operationsApi.updateComplaint(fakeToken, 'comp-10', payload);
        assert.strictEqual(capturedBody.status, 'open');
        assert.strictEqual(capturedBody.reopenReason, 'Tap is leaking again after initial technician visit.');
        assert.strictEqual(res.complaint.status, 'open');
      } finally {
        globalThis.fetch = originalFetch;
      }
    });

    it('addEventNote should append a comment note to complaint timeline', async () => {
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
                message: 'Note added to complaint.',
                event: {
                  id: 'ev-1',
                  complaintId: 'comp-10',
                  eventType: 'note_added',
                  actorId: 'user-tenant',
                  actorRole: 'student_tenant',
                  note: capturedBody.note,
                  occurredAt: new Date().toISOString(),
                },
              },
            }),
          } as Response;
        };

        const payload: AddComplaintEventPayload = {
          note: 'Technician arrived at 4 PM and took measurements.',
        };

        const res = await operationsApi.addEventNote(fakeToken, 'comp-10', payload);
        assert.ok(capturedUrl.includes('/api/v1/complaints/comp-10/events'));
        assert.strictEqual(capturedBody.note, 'Technician arrived at 4 PM and took measurements.');
        assert.strictEqual(res.event.eventType, 'note_added');
      } finally {
        globalThis.fetch = originalFetch;
      }
    });
  });

  describe('3. Maintenance Tasks & Work Orders (SRS §3.3, §7.4)', () => {
    it('createMaintenanceTask should post task with cost minor units and priority', async () => {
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
                message: 'Maintenance task created successfully.',
                task: {
                  id: 'task-55',
                  propertyId: capturedBody.propertyId,
                  title: capturedBody.title,
                  description: capturedBody.description,
                  priority: capturedBody.priority,
                  status: 'open',
                  costMinor: capturedBody.costMinor,
                  assigneeName: capturedBody.assigneeName,
                  createdBy: 'u-owner',
                  createdAt: new Date().toISOString(),
                  updatedAt: new Date().toISOString(),
                },
              },
            }),
          } as Response;
        };

        const payload: CreateMaintenanceTaskPayload = {
          propertyId: 'prop-alpha',
          title: 'Replace burnt water pump capacitor',
          description: 'Borewell pump failing to start.',
          priority: 'urgent',
          costMinor: 450000, // ₹4,500.00
          assigneeName: 'Suresh Kumar',
        };

        const res = await operationsApi.createMaintenanceTask(fakeToken, payload, ROLE_KEYS.HOSTEL_OWNER);

        assert.ok(capturedUrl.includes('/api/v1/maintenance-tasks'));
        assert.strictEqual(capturedBody.costMinor, 450000);
        assert.strictEqual(res.task.status, 'open');
        assert.strictEqual(res.task.assigneeName, 'Suresh Kumar');
      } finally {
        globalThis.fetch = originalFetch;
      }
    });

    it('updateMaintenanceTask should support costMinor and completion/cancellation', async () => {
      const originalFetch = globalThis.fetch;
      let capturedBody: Record<string, unknown> = {};

      try {
        globalThis.fetch = async (_url: RequestInfo | URL, init?: RequestInit) => {
          capturedBody = JSON.parse((init?.body as string) || '{}');
          return {
            ok: true,
            status: 200,
            json: async () => ({
              success: true,
              data: {
                message: 'Maintenance task updated successfully.',
                task: {
                  id: 'task-55',
                  status: capturedBody.status,
                  costMinor: capturedBody.costMinor,
                  completedAt: new Date().toISOString(),
                },
              },
            }),
          } as Response;
        };

        const payload: UpdateMaintenanceTaskPayload = {
          status: 'completed',
          costMinor: 420000, // ₹4,200.00
        };

        const res = await operationsApi.updateMaintenanceTask(fakeToken, 'task-55', payload);
        assert.strictEqual(capturedBody.status, 'completed');
        assert.strictEqual(capturedBody.costMinor, 420000);
        assert.strictEqual(res.task.status, 'completed');
      } finally {
        globalThis.fetch = originalFetch;
      }
    });
  });

  describe('4. Mathematical & Financial Minor Units Integrity', () => {
    it('should correctly convert between Rupees and minor units (paise)', () => {
      assert.strictEqual(inrToMinorUnits(1500), 150000);
      assert.strictEqual(inrToMinorUnits(4250.75), 425075);
      assert.strictEqual(inrToMinorUnits(0), 0);

      assert.strictEqual(formatMinorUnitsToInr(150000), '₹1,500');
      assert.strictEqual(formatMinorUnitsToInr(0), '₹0');
    });
  });

  describe('5. Role Permission Catalog & Scope Checks (SRS §3.3, §5.2)', () => {
    it('HOSTEL_OWNER should possess operations, complaint, and maintenance permissions', () => {
      assert.ok(checkPermission(ROLE_KEYS.HOSTEL_OWNER, SYSTEM_PERMISSIONS.COMPLAINT_MANAGE));
      assert.ok(checkPermission(ROLE_KEYS.HOSTEL_OWNER, SYSTEM_PERMISSIONS.COMPLAINT_VIEW));
      assert.ok(checkPermission(ROLE_KEYS.HOSTEL_OWNER, SYSTEM_PERMISSIONS.MAINTENANCE_MANAGE));
      assert.ok(checkPermission(ROLE_KEYS.HOSTEL_OWNER, SYSTEM_PERMISSIONS.MAINTENANCE_VIEW));
    });

    it('PROPERTY_MANAGER_WARDEN should possess operational complaints and maintenance permissions', () => {
      assert.ok(checkPermission(ROLE_KEYS.PROPERTY_MANAGER_WARDEN, SYSTEM_PERMISSIONS.COMPLAINT_MANAGE));
      assert.ok(checkPermission(ROLE_KEYS.PROPERTY_MANAGER_WARDEN, SYSTEM_PERMISSIONS.COMPLAINT_VIEW));
      assert.ok(checkPermission(ROLE_KEYS.PROPERTY_MANAGER_WARDEN, SYSTEM_PERMISSIONS.MAINTENANCE_MANAGE));
      assert.ok(checkPermission(ROLE_KEYS.PROPERTY_MANAGER_WARDEN, SYSTEM_PERMISSIONS.MAINTENANCE_VIEW));
    });

    it('STUDENT_TENANT should possess complaint and maintenance permissions', () => {
      assert.ok(checkPermission(ROLE_KEYS.STUDENT_TENANT, SYSTEM_PERMISSIONS.COMPLAINT_CREATE));
      assert.ok(checkPermission(ROLE_KEYS.STUDENT_TENANT, SYSTEM_PERMISSIONS.COMPLAINT_VIEW));
      assert.ok(checkPermission(ROLE_KEYS.STUDENT_TENANT, SYSTEM_PERMISSIONS.COMPLAINT_MANAGE));
      assert.ok(checkPermission(ROLE_KEYS.STUDENT_TENANT, SYSTEM_PERMISSIONS.MAINTENANCE_VIEW));
      assert.ok(checkPermission(ROLE_KEYS.STUDENT_TENANT, SYSTEM_PERMISSIONS.MAINTENANCE_MANAGE));
    });
  });

  describe('6. Complaint Form Validation & Backend Error Mapping', () => {
    it('validates 4-field student form with default Plumbing + Medium and omits empty propertyId', () => {
      const res = validateComplaintFormInput({
        propertyId: '',
        title: '  Bathroom faucet leaking continuously  ',
        category: 'plumbing',
        priority: 'medium',
        description: '  Started yesterday.\nWater pools near door.  ',
        requirePropertySelection: false,
      });

      assert.strictEqual(res.valid, true);
      assert.strictEqual(res.payload?.title, 'Bathroom faucet leaking continuously');
      assert.strictEqual(res.payload?.description, 'Started yesterday.\nWater pools near door.');
      assert.strictEqual(res.payload?.category, 'plumbing');
      assert.strictEqual(res.payload?.priority, 'medium');
      assert.strictEqual('propertyId' in (res.payload || {}), false);
    });

    it('rejects empty and whitespace-only Issue Summary and Detailed Description', () => {
      const res = validateComplaintFormInput({
        title: '    ',
        category: 'plumbing',
        priority: 'medium',
        description: '  \n   ',
      });

      assert.strictEqual(res.valid, false);
      assert.strictEqual(res.fieldErrors.title, 'Issue Summary is required.');
      assert.strictEqual(res.fieldErrors.description, 'Detailed Description is required.');
    });

    it('accepts every canonical category and priority value and rejects invalid enum values', () => {
      for (const c of COMPLAINT_CATEGORIES) {
        for (const p of COMPLAINT_PRIORITIES) {
          const ok = validateComplaintFormInput({
            title: 'Room issue summary',
            category: c.value,
            priority: p.value,
            description: 'Detailed issue description.',
          });
          assert.strictEqual(ok.valid, true);
        }
      }

      const invalid = validateComplaintFormInput({
        title: 'Room issue summary',
        category: 'Plumbing',
        priority: 'NORMAL',
        description: 'Detailed issue description.',
      });
      assert.strictEqual(invalid.valid, false);
      assert.strictEqual(invalid.fieldErrors.category, 'Unsupported complaint category.');
      assert.strictEqual(invalid.fieldErrors.priority, 'Unsupported priority.');
    });

    it('requires property selection only when multi-property context requires it', () => {
      const missingMulti = validateComplaintFormInput({
        propertyId: '',
        title: 'Broken switch',
        category: 'electrical',
        priority: 'high',
        description: 'Switch sparks on toggle.',
        requirePropertySelection: true,
      });
      assert.strictEqual(missingMulti.valid, false);
      assert.strictEqual(missingMulti.fieldErrors.propertyId, 'Please select a hostel property.');
    });

    it('maps backend VALIDATION_ERROR details onto form fields instead of showing generic validation banner', () => {
      const apiErr = new ApiError(
        'Request validation failed. Please check the provided parameters.',
        'VALIDATION_ERROR',
        400,
        [
          { field: 'title', message: 'Issue Summary must be at least 3 characters.' },
          { field: 'description', message: 'Detailed Description must be at least 5 characters.' },
        ]
      );

      const parsed = parseComplaintApiError(apiErr);
      assert.strictEqual(parsed.fieldErrors.title, 'Issue Summary must be at least 3 characters.');
      assert.strictEqual(
        parsed.fieldErrors.description,
        'Detailed Description must be at least 5 characters.'
      );
      assert.strictEqual(parsed.summaryMessage, 'Issue Summary must be at least 3 characters.');
    });
  });
});
