/**
 * AV-Hostel Operations, Complaints & Maintenance API Client
 * Interfaces with backend /api/v1/operations/dashboard, /api/v1/complaints, /api/v1/maintenance-tasks
 * Strictly conforms to SRS v1.1 §4.5, §4.6, §4.7, §7.6.
 */

import { apiFetch, apiFetchEnvelope, API_BASE_URL, ApiError } from './api-client';
import {
  SanitizedComplaint,
  CreateComplaintPayload,
  UpdateComplaintPayload,
  AddComplaintEventPayload,
  ComplaintQueryOptions,
  ComplaintListResponse,
  SanitizedComplaintEvent,
  SanitizedMaintenanceTask,
  CreateMaintenanceTaskPayload,
  UpdateMaintenanceTaskPayload,
  MaintenanceQueryOptions,
  MaintenanceTaskListResponse,
  OperationsDashboardData,
} from '../types/operations';

export const operationsApi = {
  dashboard: {
    /**
     * GET /api/v1/operations/dashboard
     * Aggregates occupancy, beds, active tenants, complaints, and maintenance for active scope.
     */
    async getDashboard(
      token: string,
      propertyId?: string,
      activeRole?: string
    ): Promise<OperationsDashboardData> {
      const endpoint = propertyId
        ? `/api/v1/operations/dashboard?propertyId=${encodeURIComponent(propertyId)}`
        : '/api/v1/operations/dashboard';
      return apiFetch<OperationsDashboardData>(endpoint, {
        token,
        activeRole,
      });
    },
  },

  complaints: {
    /**
     * POST /api/v1/complaints
     * Logs a new resident complaint ticket.
     */
    async createComplaint(
      token: string,
      payload: CreateComplaintPayload,
      activeRole?: string
    ): Promise<{ message: string; complaint: SanitizedComplaint }> {
      return apiFetch<{ message: string; complaint: SanitizedComplaint }>(
        '/api/v1/complaints',
        {
          method: 'POST',
          token,
          activeRole,
          body: JSON.stringify(payload),
        }
      );
    },

    /**
     * GET /api/v1/complaints
     * Lists visible complaints scoped to caller's authority.
     */
    async listComplaints(
      token: string,
      options: ComplaintQueryOptions = {},
      activeRole?: string
    ): Promise<ComplaintListResponse> {
      const params = new URLSearchParams();
      if (options.propertyId) params.append('propertyId', options.propertyId);
      if (options.tenantId) params.append('tenantId', options.tenantId);
      if (options.status) params.append('status', options.status);
      if (options.category) params.append('category', options.category);
      if (options.priority) params.append('priority', options.priority);
      if (options.assignedTo) params.append('assignedTo', options.assignedTo);
      if (options.page) params.append('page', options.page.toString());
      if (options.limit) params.append('limit', options.limit.toString());

      const qs = params.toString() ? `?${params.toString()}` : '';
      const endpoint = `/api/v1/complaints${qs}`;
      const url = endpoint.startsWith('http')
        ? endpoint
        : `${API_BASE_URL}${endpoint.startsWith('/') ? '' : '/'}${endpoint}`;

      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (token) headers['Authorization'] = `Bearer ${token}`;
      if (activeRole) headers['X-Active-Role'] = activeRole;

      let res: Response;
      try {
        res = await fetch(url, { method: 'GET', headers });
      } catch (netErr) {
        throw new ApiError(
          netErr instanceof Error ? netErr.message : 'Network error connecting to complaints service.',
          'NETWORK_ERROR',
          0
        );
      }

      let json: {
        success?: boolean;
        data?: SanitizedComplaint[];
        meta?: { pagination?: ComplaintListResponse['pagination'] };
        error?: { code?: string; message?: string; details?: unknown };
      };
      try {
        json = await res.json();
      } catch {
        throw new ApiError('Failed to parse response from complaints endpoint', 'INVALID_RESPONSE', res.status);
      }

      if (!res.ok || !json.success) {
        throw new ApiError(
          json.error?.message || 'Failed to fetch complaints',
          json.error?.code || 'FETCH_ERROR',
          res.status,
          json.error?.details
        );
      }

      const complaints = (json.data || []) as SanitizedComplaint[];
      const pagination = json.meta?.pagination || {
        page: options.page || 1,
        limit: options.limit || 20,
        total: complaints.length,
        totalPages: 1,
      };

      return { complaints, pagination };
    },

    /**
     * GET /api/v1/complaints/:id
     * Returns full complaint detail including timeline events.
     */
    async getComplaint(
      token: string,
      id: string,
      activeRole?: string
    ): Promise<{ complaint: SanitizedComplaint }> {
      return apiFetch<{ complaint: SanitizedComplaint }>(`/api/v1/complaints/${id}`, {
        token,
        activeRole,
      });
    },

    /**
     * PATCH /api/v1/complaints/:id
     * Updates complaint status, priority, assignee, or reopens ticket.
     */
    async updateComplaint(
      token: string,
      id: string,
      payload: UpdateComplaintPayload,
      activeRole?: string
    ): Promise<{ message: string; complaint: SanitizedComplaint }> {
      return apiFetch<{ message: string; complaint: SanitizedComplaint }>(
        `/api/v1/complaints/${id}`,
        {
          method: 'PATCH',
          token,
          activeRole,
          body: JSON.stringify(payload),
        }
      );
    },

    /**
     * POST /api/v1/complaints/:id/events
     * Adds an audit event / comment note to the complaint timeline.
     */
    async addEventNote(
      token: string,
      id: string,
      payload: AddComplaintEventPayload,
      activeRole?: string
    ): Promise<{ message: string; event: SanitizedComplaintEvent }> {
      return apiFetch<{ message: string; event: SanitizedComplaintEvent }>(
        `/api/v1/complaints/${id}/events`,
        {
          method: 'POST',
          token,
          activeRole,
          body: JSON.stringify(payload),
        }
      );
    },
  },

  maintenance: {
    /**
     * POST /api/v1/maintenance-tasks
     * Creates a new maintenance work order.
     */
    async createTask(
      token: string,
      payload: CreateMaintenanceTaskPayload,
      activeRole?: string
    ): Promise<{ message: string; task: SanitizedMaintenanceTask }> {
      return apiFetch<{ message: string; task: SanitizedMaintenanceTask }>(
        '/api/v1/maintenance-tasks',
        {
          method: 'POST',
          token,
          activeRole,
          body: JSON.stringify(payload),
        }
      );
    },

    /**
     * GET /api/v1/maintenance-tasks
     * Lists visible maintenance tasks.
     */
    async listTasks(
      token: string,
      options: MaintenanceQueryOptions = {},
      activeRole?: string
    ): Promise<MaintenanceTaskListResponse> {
      const params = new URLSearchParams();
      if (options.propertyId) params.append('propertyId', options.propertyId);
      if (options.complaintId) params.append('complaintId', options.complaintId);
      if (options.status) params.append('status', options.status);
      if (options.priority) params.append('priority', options.priority);
      if (options.assigneeId) params.append('assigneeId', options.assigneeId);
      if (options.page) params.append('page', options.page.toString());
      if (options.limit) params.append('limit', options.limit.toString());

      const qs = params.toString() ? `?${params.toString()}` : '';
      const endpoint = `/api/v1/maintenance-tasks${qs}`;
      const url = endpoint.startsWith('http')
        ? endpoint
        : `${API_BASE_URL}${endpoint.startsWith('/') ? '' : '/'}${endpoint}`;

      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (token) headers['Authorization'] = `Bearer ${token}`;
      if (activeRole) headers['X-Active-Role'] = activeRole;

      let res: Response;
      try {
        res = await fetch(url, { method: 'GET', headers });
      } catch (netErr) {
        throw new ApiError(
          netErr instanceof Error ? netErr.message : 'Network error connecting to maintenance service.',
          'NETWORK_ERROR',
          0
        );
      }

      let json: {
        success?: boolean;
        data?: SanitizedMaintenanceTask[];
        meta?: { pagination?: MaintenanceTaskListResponse['pagination'] };
        error?: { code?: string; message?: string };
      };
      try {
        json = await res.json();
      } catch {
        throw new ApiError('Failed to parse response from maintenance endpoint', 'INVALID_RESPONSE', res.status);
      }

      if (!res.ok || !json.success) {
        throw new ApiError(
          json.error?.message || 'Failed to fetch maintenance tasks',
          json.error?.code || 'FETCH_ERROR',
          res.status
        );
      }

      const tasks = (json.data || []) as SanitizedMaintenanceTask[];
      const pagination = json.meta?.pagination || {
        page: options.page || 1,
        limit: options.limit || 20,
        total: tasks.length,
        totalPages: 1,
      };

      return { tasks, pagination };
    },

    /**
     * GET /api/v1/maintenance-tasks/:id
     * Returns full maintenance task detail.
     */
    async getTask(
      token: string,
      id: string,
      activeRole?: string
    ): Promise<{ task: SanitizedMaintenanceTask }> {
      return apiFetch<{ task: SanitizedMaintenanceTask }>(`/api/v1/maintenance-tasks/${id}`, {
        token,
        activeRole,
      });
    },

    /**
     * PATCH /api/v1/maintenance-tasks/:id
     * Updates task status, assignee, cost, or proof.
     */
    async updateTask(
      token: string,
      id: string,
      payload: UpdateMaintenanceTaskPayload,
      activeRole?: string
    ): Promise<{ message: string; task: SanitizedMaintenanceTask }> {
      return apiFetch<{ message: string; task: SanitizedMaintenanceTask }>(
        `/api/v1/maintenance-tasks/${id}`,
        {
          method: 'PATCH',
          token,
          activeRole,
          body: JSON.stringify(payload),
        }
      );
    },
  },

  verifications: {
    /**
     * GET /api/v1/operations/verifications
     * Retrieve property verification queue.
     */
    async getQueue(
      token: string,
      options: { page?: number; limit?: number; status?: string; city?: string } = {},
      activeRole?: string
    ): Promise<{ queue: any[]; pagination: { page: number; limit: number; total: number; totalPages: number } }> {
      const params = new URLSearchParams();
      if (options.page) params.append('page', options.page.toString());
      if (options.limit) params.append('limit', options.limit.toString());
      if (options.status) params.append('status', options.status);
      if (options.city) params.append('city', options.city);

      const qs = params.toString() ? `?${params.toString()}` : '';
      const envelope = await apiFetchEnvelope<any[]>(
        `/api/v1/operations/verifications${qs}`,
        {
          token,
          activeRole,
        }
      );
      const queue = Array.isArray(envelope.data)
        ? envelope.data
        : (envelope.data as any)?.queue || [];
      return {
        queue,
        pagination: envelope.meta?.pagination || {
          page: options.page || 1,
          limit: options.limit || 20,
          total: queue.length,
          totalPages: 1,
        },
      };
    },

    /**
     * GET /api/v1/operations/verifications/:id
     * Retrieve verification review detail for a property.
     */
    async getReviewDetail(
      token: string,
      id: string,
      activeRole?: string
    ): Promise<any> {
      return apiFetch<any>(`/api/v1/operations/verifications/${id}`, {
        token,
        activeRole,
      });
    },

    /**
     * POST /api/v1/operations/verifications/:id/decision
     * Issue an authoritative verification decision on a property.
     */
    async makeDecision(
      token: string,
      id: string,
      payload: { decision: 'approve' | 'reject' | 'request_changes'; reason?: string },
      activeRole?: string
    ): Promise<{ message: string; decision: any }> {
      return apiFetch<{ message: string; decision: any }>(
        `/api/v1/operations/verifications/${id}/decision`,
        {
          method: 'POST',
          token,
          activeRole,
          body: JSON.stringify(payload),
        }
      );
    },
  },

  // Direct convenience aliases
  getDashboard(token: string, propertyId?: string, activeRole?: string) {
    return operationsApi.dashboard.getDashboard(token, propertyId, activeRole);
  },
  createComplaint(token: string, payload: CreateComplaintPayload, activeRole?: string) {
    return operationsApi.complaints.createComplaint(token, payload, activeRole);
  },
  listComplaints(token: string, options?: ComplaintQueryOptions, activeRole?: string) {
    return operationsApi.complaints.listComplaints(token, options, activeRole);
  },
  getComplaint(token: string, id: string, activeRole?: string) {
    return operationsApi.complaints.getComplaint(token, id, activeRole);
  },
  updateComplaint(token: string, id: string, payload: UpdateComplaintPayload, activeRole?: string) {
    return operationsApi.complaints.updateComplaint(token, id, payload, activeRole);
  },
  addEventNote(token: string, id: string, payload: AddComplaintEventPayload, activeRole?: string) {
    return operationsApi.complaints.addEventNote(token, id, payload, activeRole);
  },
  createMaintenanceTask(token: string, payload: CreateMaintenanceTaskPayload, activeRole?: string) {
    return operationsApi.maintenance.createTask(token, payload, activeRole);
  },
  listMaintenanceTasks(token: string, options?: MaintenanceQueryOptions, activeRole?: string) {
    return operationsApi.maintenance.listTasks(token, options, activeRole);
  },
  getMaintenanceTask(token: string, id: string, activeRole?: string) {
    return operationsApi.maintenance.getTask(token, id, activeRole);
  },
  updateMaintenanceTask(token: string, id: string, payload: UpdateMaintenanceTaskPayload, activeRole?: string) {
    return operationsApi.maintenance.updateTask(token, id, payload, activeRole);
  },
};
