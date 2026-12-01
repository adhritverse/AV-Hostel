/**
 * AV-Hostel Operations, Complaints & Maintenance Types
 * Strictly aligned with backend/src/modules/operations and SRS v1.1 §4.5, §4.6, §4.7, §7.6.
 */

export type ComplaintCategory =
  | 'plumbing'
  | 'electrical'
  | 'carpentry'
  | 'cleaning'
  | 'wifi_internet'
  | 'food_mess'
  | 'security'
  | 'noise_disturbance'
  | 'pest_control'
  | 'other';

export type ComplaintPriority = 'low' | 'medium' | 'high' | 'urgent';

export type ComplaintStatus =
  | 'open'
  | 'assigned'
  | 'in_progress'
  | 'resolved'
  | 'closed';

export type ComplaintEventType =
  | 'created'
  | 'assigned'
  | 'status_changed'
  | 'priority_changed'
  | 'note_added'
  | 'resolved'
  | 'closed'
  | 'reopened';

export interface ComplaintAttachment {
  assetId?: string;
  url: string;
  fileName?: string;
}

export interface SanitizedComplaintEvent {
  id: string;
  complaintId: string;
  fromStatus?: string;
  toStatus?: string;
  eventType: ComplaintEventType;
  actorId: string;
  actorRole: string;
  note?: string;
  occurredAt: string | Date;
}

export interface SanitizedComplaint {
  id: string;
  complaintNumber: string;
  title: string;
  description: string;
  category: ComplaintCategory;
  priority: ComplaintPriority;
  status: ComplaintStatus;
  propertyId: string;
  tenantId: string;
  roomId?: string;
  bedId?: string;
  assignedTo?: {
    id: string;
    fullName?: string;
    email?: string;
  };
  assignedAt?: string | Date;
  attachments: ComplaintAttachment[];
  resolutionNotes?: string;
  resolvedAt?: string | Date;
  resolvedBy?: string;
  closedAt?: string | Date;
  closedBy?: string;
  reopenedAt?: string | Date;
  reopenReason?: string;
  createdBy: string;
  property?: {
    id: string;
    name: string;
    slug?: string;
    city?: string;
  };
  tenant?: {
    id: string;
    fullName: string;
    email: string;
    phone?: string;
    roomNumber?: string;
    bedCode?: string;
  };
  events?: SanitizedComplaintEvent[];
  createdAt: string | Date;
  updatedAt: string | Date;
}

export interface CreateComplaintPayload {
  propertyId?: string;
  tenantId?: string;
  roomId?: string;
  bedId?: string;
  title: string;
  description: string;
  category: ComplaintCategory;
  priority?: ComplaintPriority;
  attachments?: ComplaintAttachment[];
}

export interface UpdateComplaintPayload {
  status?: ComplaintStatus;
  priority?: ComplaintPriority;
  assignedTo?: string;
  resolutionNotes?: string;
  reopenReason?: string;
  note?: string;
}

export interface AddComplaintEventPayload {
  note: string;
}

export interface ComplaintQueryOptions {
  propertyId?: string;
  tenantId?: string;
  status?: ComplaintStatus;
  category?: ComplaintCategory;
  priority?: ComplaintPriority;
  assignedTo?: string;
  page?: number;
  limit?: number;
}

export interface ComplaintListResponse {
  complaints: SanitizedComplaint[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

// Maintenance Task types
export type MaintenancePriority = 'low' | 'medium' | 'high' | 'urgent';

export type MaintenanceStatus =
  | 'open'
  | 'assigned'
  | 'in_progress'
  | 'completed'
  | 'cancelled';

export interface SanitizedMaintenanceTask {
  id: string;
  propertyId: string;
  complaintId?: string;
  roomId?: string;
  bedId?: string;
  title: string;
  description: string;
  priority: MaintenancePriority;
  status: MaintenanceStatus;
  assigneeId?: {
    id: string;
    fullName?: string;
    email?: string;
  };
  assigneeName?: string;
  costMinor?: number;
  proofAssetId?: string;
  proofUrl?: string;
  scheduledDate?: string | Date;
  completedAt?: string | Date;
  completedBy?: string;
  cancelledAt?: string | Date;
  cancelledBy?: string;
  cancellationReason?: string;
  notes?: string;
  createdBy: string;
  property?: {
    id: string;
    name: string;
    slug?: string;
    city?: string;
  };
  createdAt: string | Date;
  updatedAt: string | Date;
}

export interface CreateMaintenanceTaskPayload {
  propertyId: string;
  complaintId?: string;
  roomId?: string;
  bedId?: string;
  title: string;
  description: string;
  priority?: MaintenancePriority;
  status?: 'open' | 'assigned';
  assigneeId?: string;
  assigneeName?: string;
  costMinor?: number;
  proofAssetId?: string;
  proofUrl?: string;
  scheduledDate?: string;
  notes?: string;
}

export interface UpdateMaintenanceTaskPayload {
  status?: MaintenanceStatus;
  priority?: MaintenancePriority;
  assigneeId?: string;
  assigneeName?: string;
  costMinor?: number;
  proofAssetId?: string;
  proofUrl?: string;
  scheduledDate?: string;
  cancellationReason?: string;
  notes?: string;
}

export interface MaintenanceQueryOptions {
  propertyId?: string;
  complaintId?: string;
  status?: MaintenanceStatus;
  priority?: MaintenancePriority;
  assigneeId?: string;
  page?: number;
  limit?: number;
}

export interface MaintenanceTaskListResponse {
  tasks: SanitizedMaintenanceTask[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

// Operations Dashboard Aggregate Data
export interface OperationsDashboardData {
  scopeSummary: {
    propertyCount: number;
    propertyIds: string[];
  };
  metrics: {
    totalBeds: number;
    occupiedBeds: number;
    vacantBeds: number;
    occupancyRatePercentage: number;
    activeTenants: number;
    openComplaints: number;
    pendingMaintenanceTasks: number;
    todayArrivals: number;
    todayDepartures: number;
  };
  recentComplaints: Array<{
    id: string;
    complaintNumber: string;
    title: string;
    category: ComplaintCategory;
    priority: ComplaintPriority;
    status: ComplaintStatus;
    propertyId: string;
    propertyName?: string;
    createdAt: string | Date;
  }>;
  recentMaintenanceTasks: Array<{
    id: string;
    title: string;
    priority: MaintenancePriority;
    status: MaintenanceStatus;
    propertyId: string;
    propertyName?: string;
    costMinor?: number;
    createdAt: string | Date;
  }>;
}
