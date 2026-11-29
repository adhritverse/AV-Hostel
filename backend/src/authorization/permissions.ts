import { RoleKey, ROLE_KEYS, ScopeType, SUPPORTED_SCOPES } from './types';

/**
 * Standard regex for permission keys: module.resource.action
 * Lowercase alphanumeric and underscores separated by periods.
 */
export const PERMISSION_KEY_REGEX = /^[a-z0-9_]+\.[a-z0-9_]+\.[a-z0-9_]+$/;

/**
 * Validates whether a permission key matches module.resource.action format.
 */
export function isValidPermissionKey(key: string): boolean {
  if (typeof key !== 'string') return false;
  return PERMISSION_KEY_REGEX.test(key.trim());
}

/**
 * Formats a permission with its scope as specified in SRS §5.1:
 * "module.resource.action + scope"
 * Example: "property.verification.approve + assigned_city"
 */
export function formatScopedPermission(permissionKey: string, scope: ScopeType): string {
  if (!isValidPermissionKey(permissionKey)) {
    throw new Error(`Invalid permission key format: ${permissionKey}. Expected format: module.resource.action`);
  }
  if (!SUPPORTED_SCOPES.includes(scope)) {
    throw new Error(`Unsupported scope: ${scope}. Supported scopes: ${SUPPORTED_SCOPES.join(', ')}`);
  }
  return `${permissionKey} + ${scope}`;
}

/**
 * Parses a scoped permission string formatted as "module.resource.action + scope"
 */
export function parseScopedPermission(scopedPermission: string): { permissionKey: string; scope: ScopeType } {
  const parts = scopedPermission.split('+').map((p) => p.trim());
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    throw new Error(
      `Invalid scoped permission format: "${scopedPermission}". Expected format: "module.resource.action + scope"`
    );
  }

  const [permissionKey, scopeStr] = parts;

  if (!isValidPermissionKey(permissionKey)) {
    throw new Error(`Invalid permission key: "${permissionKey}". Expected module.resource.action`);
  }

  if (!SUPPORTED_SCOPES.includes(scopeStr as ScopeType)) {
    throw new Error(
      `Invalid scope in permission string: "${scopeStr}". Supported scopes: ${SUPPORTED_SCOPES.join(', ')}`
    );
  }

  return {
    permissionKey,
    scope: scopeStr as ScopeType,
  };
}

/**
 * Authoritative system permission keys derived from SRS §5.2 (Role Permission Matrix).
 */
export const SYSTEM_PERMISSIONS = {
  // Platform settings & management
  PLATFORM_SETTINGS_VIEW: 'platform.settings.view',
  PLATFORM_SETTINGS_MANAGE: 'platform.settings.manage',
  PLATFORM_MANAGERS_VIEW: 'platform.manager_accounts.view',
  PLATFORM_MANAGERS_MANAGE: 'platform.manager_accounts.manage',

  // Owner onboarding & verification
  OWNER_ONBOARDING_VIEW: 'owner.onboarding.view',
  OWNER_ONBOARDING_MANAGE: 'owner.onboarding.manage',
  PROPERTY_VERIFICATION_VIEW: 'property.verification.view',
  PROPERTY_VERIFICATION_APPROVE: 'property.verification.approve',
  PROPERTY_VERIFICATION_REJECT: 'property.verification.reject',
  PROPERTY_VERIFICATION_OVERRIDE: 'property.verification.override',

  // Property profile
  PROPERTY_PROFILE_VIEW: 'property.profile.view',
  PROPERTY_PROFILE_CREATE: 'property.profile.create',
  PROPERTY_PROFILE_UPDATE: 'property.profile.update',
  PROPERTY_PROFILE_DELETE: 'property.profile.delete',

  // Inventory
  INVENTORY_VIEW: 'inventory.item.view',
  INVENTORY_MANAGE: 'inventory.item.manage',

  // Marketplace listings
  MARKETPLACE_LISTINGS_VIEW: 'marketplace.listing.view',
  MARKETPLACE_LISTINGS_MANAGE: 'marketplace.listing.manage',
  MARKETPLACE_LISTINGS_MODERATE: 'marketplace.listing.moderate',

  // Enquiries & visits
  ENQUIRIES_VIEW: 'enquiry.visit.view',
  ENQUIRIES_MANAGE: 'enquiry.visit.manage',

  // Bookings
  BOOKINGS_VIEW: 'booking.request.view',
  BOOKINGS_MANAGE: 'booking.request.manage',

  // Tenant & allocation
  TENANT_ALLOCATION_VIEW: 'tenant.allocation.view',
  TENANT_ALLOCATION_MANAGE: 'tenant.allocation.manage',

  // Financial records
  FINANCE_INVOICE_VIEW: 'finance.invoice.view',
  FINANCE_INVOICE_MANAGE: 'finance.invoice.manage',
  FINANCE_PAYMENT_VIEW: 'finance.payment.view',
  FINANCE_PAYMENT_VERIFY: 'finance.payment.verify',
  FINANCE_DEPOSIT_VIEW: 'finance.deposit.view',
  FINANCE_DEPOSIT_MANAGE: 'finance.deposit.manage',

  // Operations: complaints & maintenance
  COMPLAINTS_VIEW: 'operations.complaint.view',
  COMPLAINTS_MANAGE: 'operations.complaint.manage',
  MAINTENANCE_VIEW: 'operations.maintenance.view',
  MAINTENANCE_MANAGE: 'operations.maintenance.manage',

  // Staff assignments
  STAFF_ASSIGNMENTS_VIEW: 'staff.assignment.view',
  STAFF_ASSIGNMENTS_MANAGE: 'staff.assignment.manage',

  // Reports & audit
  REPORTS_VIEW: 'report.metric.view',
  REPORTS_EXPORT: 'report.metric.export',
  AUDIT_LOGS_VIEW: 'audit.log.view',
} as const;

export type SystemPermissionKey = typeof SYSTEM_PERMISSIONS[keyof typeof SYSTEM_PERMISSIONS];

/**
 * Detailed permission definition interface for catalog registration.
 */
export interface PermissionDefinition {
  key: string;
  module: string;
  resource: string;
  action: string;
  name: string;
  description: string;
  allowedScopes: ScopeType[];
}

/**
 * Centralized, authoritative permission catalog strictly aligned with SRS §5.2.
 */
export const PERMISSION_CATALOG: readonly PermissionDefinition[] = [
  // Platform Settings
  {
    key: SYSTEM_PERMISSIONS.PLATFORM_SETTINGS_VIEW,
    module: 'platform',
    resource: 'settings',
    action: 'view',
    name: 'View Platform Settings',
    description: 'View global platform configurations and operational thresholds.',
    allowedScopes: ['platform_all'],
  },
  {
    key: SYSTEM_PERMISSIONS.PLATFORM_SETTINGS_MANAGE,
    module: 'platform',
    resource: 'settings',
    action: 'manage',
    name: 'Manage Platform Settings',
    description: 'Update and manage global platform configurations and parameters.',
    allowedScopes: ['platform_all'],
  },

  // Platform Managers
  {
    key: SYSTEM_PERMISSIONS.PLATFORM_MANAGERS_VIEW,
    module: 'platform',
    resource: 'manager_accounts',
    action: 'view',
    name: 'View Platform Managers',
    description: 'View list of Platform Manager accounts and assigned scopes.',
    allowedScopes: ['platform_all'],
  },
  {
    key: SYSTEM_PERMISSIONS.PLATFORM_MANAGERS_MANAGE,
    module: 'platform',
    resource: 'manager_accounts',
    action: 'manage',
    name: 'Manage Platform Managers',
    description: 'Create, edit, suspend, and assign scopes to Platform Manager accounts.',
    allowedScopes: ['platform_all'],
  },

  // Owner Onboarding
  {
    key: SYSTEM_PERMISSIONS.OWNER_ONBOARDING_VIEW,
    module: 'owner',
    resource: 'onboarding',
    action: 'view',
    name: 'View Owner Onboarding',
    description: 'View owner onboarding profiles and submitted documentation.',
    allowedScopes: ['platform_all', 'assigned_city', 'owned_property', 'own_record'],
  },
  {
    key: SYSTEM_PERMISSIONS.OWNER_ONBOARDING_MANAGE,
    module: 'owner',
    resource: 'onboarding',
    action: 'manage',
    name: 'Manage Owner Onboarding',
    description: 'Submit or process owner onboarding profiles and verification steps.',
    allowedScopes: ['platform_all', 'assigned_city', 'owned_property', 'own_record'],
  },

  // Property Verification
  {
    key: SYSTEM_PERMISSIONS.PROPERTY_VERIFICATION_VIEW,
    module: 'property',
    resource: 'verification',
    action: 'view',
    name: 'View Property Verification',
    description: 'View property verification queue and submission records.',
    allowedScopes: ['platform_all', 'assigned_city', 'owned_property', 'assigned_property'],
  },
  {
    key: SYSTEM_PERMISSIONS.PROPERTY_VERIFICATION_APPROVE,
    module: 'property',
    resource: 'verification',
    action: 'approve',
    name: 'Approve Property Verification',
    description: 'Approve verified properties for marketplace listing.',
    allowedScopes: ['platform_all', 'assigned_city', 'assigned_property'],
  },
  {
    key: SYSTEM_PERMISSIONS.PROPERTY_VERIFICATION_REJECT,
    module: 'property',
    resource: 'verification',
    action: 'reject',
    name: 'Reject Property Verification',
    description: 'Reject property verification submissions with reason.',
    allowedScopes: ['platform_all', 'assigned_city', 'assigned_property'],
  },
  {
    key: SYSTEM_PERMISSIONS.PROPERTY_VERIFICATION_OVERRIDE,
    module: 'property',
    resource: 'verification',
    action: 'override',
    name: 'Override Property Verification',
    description: 'Override property verification status with administrative audit log.',
    allowedScopes: ['platform_all'],
  },

  // Property Profile
  {
    key: SYSTEM_PERMISSIONS.PROPERTY_PROFILE_VIEW,
    module: 'property',
    resource: 'profile',
    action: 'view',
    name: 'View Property Profile',
    description: 'View property specifications, amenities, and details.',
    allowedScopes: ['platform_all', 'assigned_city', 'owned_property', 'assigned_property', 'own_record'],
  },
  {
    key: SYSTEM_PERMISSIONS.PROPERTY_PROFILE_CREATE,
    module: 'property',
    resource: 'profile',
    action: 'create',
    name: 'Create Property Profile',
    description: 'Create new property profiles under ownership.',
    allowedScopes: ['platform_all', 'owned_property'],
  },
  {
    key: SYSTEM_PERMISSIONS.PROPERTY_PROFILE_UPDATE,
    module: 'property',
    resource: 'profile',
    action: 'update',
    name: 'Update Property Profile',
    description: 'Modify property profiles, amenities, media, and configurations.',
    allowedScopes: ['platform_all', 'owned_property', 'assigned_property'],
  },
  {
    key: SYSTEM_PERMISSIONS.PROPERTY_PROFILE_DELETE,
    module: 'property',
    resource: 'profile',
    action: 'delete',
    name: 'Delete Property Profile',
    description: 'Archive or remove property profiles under ownership.',
    allowedScopes: ['platform_all', 'owned_property'],
  },

  // Inventory
  {
    key: SYSTEM_PERMISSIONS.INVENTORY_VIEW,
    module: 'inventory',
    resource: 'item',
    action: 'view',
    name: 'View Inventory',
    description: 'View building, floor, room, and bed inventory.',
    allowedScopes: ['platform_all', 'assigned_city', 'owned_property', 'assigned_property', 'own_record'],
  },
  {
    key: SYSTEM_PERMISSIONS.INVENTORY_MANAGE,
    module: 'inventory',
    resource: 'item',
    action: 'manage',
    name: 'Manage Inventory',
    description: 'Create, update, and manage inventory allocations and bed pricing.',
    allowedScopes: ['platform_all', 'owned_property', 'assigned_property'],
  },

  // Marketplace Listings
  {
    key: SYSTEM_PERMISSIONS.MARKETPLACE_LISTINGS_VIEW,
    module: 'marketplace',
    resource: 'listing',
    action: 'view',
    name: 'View Marketplace Listings',
    description: 'Browse, search, and view approved marketplace listings.',
    allowedScopes: ['platform_all', 'assigned_city', 'owned_property', 'assigned_property', 'own_record'],
  },
  {
    key: SYSTEM_PERMISSIONS.MARKETPLACE_LISTINGS_MANAGE,
    module: 'marketplace',
    resource: 'listing',
    action: 'manage',
    name: 'Manage Marketplace Listings',
    description: 'Publish, pause, or edit marketplace listing details.',
    allowedScopes: ['platform_all', 'owned_property'],
  },
  {
    key: SYSTEM_PERMISSIONS.MARKETPLACE_LISTINGS_MODERATE,
    module: 'marketplace',
    resource: 'listing',
    action: 'moderate',
    name: 'Moderate Marketplace Listings',
    description: 'Moderate, suspend, or delist public property listings.',
    allowedScopes: ['platform_all', 'assigned_city'],
  },

  // Enquiries & Visits
  {
    key: SYSTEM_PERMISSIONS.ENQUIRIES_VIEW,
    module: 'enquiry',
    resource: 'visit',
    action: 'view',
    name: 'View Enquiries & Visits',
    description: 'View student enquiries, visit requests, and visit logs.',
    allowedScopes: ['platform_all', 'assigned_city', 'owned_property', 'assigned_property', 'own_record'],
  },
  {
    key: SYSTEM_PERMISSIONS.ENQUIRIES_MANAGE,
    module: 'enquiry',
    resource: 'visit',
    action: 'manage',
    name: 'Manage Enquiries & Visits',
    description: 'Schedule, update, confirm, or respond to visit requests.',
    allowedScopes: ['platform_all', 'assigned_city', 'owned_property', 'assigned_property', 'own_record'],
  },

  // Bookings
  {
    key: SYSTEM_PERMISSIONS.BOOKINGS_VIEW,
    module: 'booking',
    resource: 'request',
    action: 'view',
    name: 'View Bookings',
    description: 'View booking requests, reservation state, and tenant allocations.',
    allowedScopes: ['platform_all', 'assigned_city', 'owned_property', 'assigned_property', 'own_record'],
  },
  {
    key: SYSTEM_PERMISSIONS.BOOKINGS_MANAGE,
    module: 'booking',
    resource: 'request',
    action: 'manage',
    name: 'Manage Bookings',
    description: 'Approve, reject, cancel, or modify booking requests.',
    allowedScopes: ['platform_all', 'assigned_city', 'owned_property', 'assigned_property', 'own_record'],
  },

  // Tenant & Allocation
  {
    key: SYSTEM_PERMISSIONS.TENANT_ALLOCATION_VIEW,
    module: 'tenant',
    resource: 'allocation',
    action: 'view',
    name: 'View Tenant Allocation',
    description: 'View resident check-in, check-out, and bed allocations.',
    allowedScopes: ['platform_all', 'assigned_city', 'owned_property', 'assigned_property', 'own_record'],
  },
  {
    key: SYSTEM_PERMISSIONS.TENANT_ALLOCATION_MANAGE,
    module: 'tenant',
    resource: 'allocation',
    action: 'manage',
    name: 'Manage Tenant Allocation',
    description: 'Allocate beds, perform check-ins, record check-outs, and reallocate.',
    allowedScopes: ['platform_all', 'owned_property', 'assigned_property'],
  },

  // Financial Records
  {
    key: SYSTEM_PERMISSIONS.FINANCE_INVOICE_VIEW,
    module: 'finance',
    resource: 'invoice',
    action: 'view',
    name: 'View Rent Invoices',
    description: 'View rent invoices, payment dues, and fee breakdowns.',
    allowedScopes: ['platform_all', 'assigned_city', 'owned_property', 'assigned_property', 'own_record'],
  },
  {
    key: SYSTEM_PERMISSIONS.FINANCE_INVOICE_MANAGE,
    module: 'finance',
    resource: 'invoice',
    action: 'manage',
    name: 'Manage Rent Invoices',
    description: 'Generate, adjust, cancel, or reissue rent invoices.',
    allowedScopes: ['platform_all', 'owned_property'],
  },
  {
    key: SYSTEM_PERMISSIONS.FINANCE_PAYMENT_VIEW,
    module: 'finance',
    resource: 'payment',
    action: 'view',
    name: 'View Payments',
    description: 'View payment claims, receipts, and offline verification records.',
    allowedScopes: ['platform_all', 'assigned_city', 'owned_property', 'assigned_property', 'own_record'],
  },
  {
    key: SYSTEM_PERMISSIONS.FINANCE_PAYMENT_VERIFY,
    module: 'finance',
    resource: 'payment',
    action: 'verify',
    name: 'Verify Payments',
    description: 'Verify, accept, or reject manually recorded offline payment claims.',
    allowedScopes: ['platform_all', 'owned_property', 'assigned_property'],
  },
  {
    key: SYSTEM_PERMISSIONS.FINANCE_DEPOSIT_VIEW,
    module: 'finance',
    resource: 'deposit',
    action: 'view',
    name: 'View Deposits',
    description: 'View security deposits and move-out settlements.',
    allowedScopes: ['platform_all', 'assigned_city', 'owned_property', 'assigned_property', 'own_record'],
  },
  {
    key: SYSTEM_PERMISSIONS.FINANCE_DEPOSIT_MANAGE,
    module: 'finance',
    resource: 'deposit',
    action: 'manage',
    name: 'Manage Deposits',
    description: 'Process deposit refunds, deductions, and settlement records.',
    allowedScopes: ['platform_all', 'owned_property'],
  },

  // Operations: Complaints & Maintenance
  {
    key: SYSTEM_PERMISSIONS.COMPLAINTS_VIEW,
    module: 'operations',
    resource: 'complaint',
    action: 'view',
    name: 'View Complaints',
    description: 'View complaint tickets, priority, and resolution logs.',
    allowedScopes: ['platform_all', 'assigned_city', 'owned_property', 'assigned_property', 'own_record'],
  },
  {
    key: SYSTEM_PERMISSIONS.COMPLAINTS_MANAGE,
    module: 'operations',
    resource: 'complaint',
    action: 'manage',
    name: 'Manage Complaints',
    description: 'Create, assign, update, and resolve complaint tickets.',
    allowedScopes: ['platform_all', 'assigned_city', 'owned_property', 'assigned_property', 'own_record'],
  },
  {
    key: SYSTEM_PERMISSIONS.MAINTENANCE_VIEW,
    module: 'operations',
    resource: 'maintenance',
    action: 'view',
    name: 'View Maintenance',
    description: 'View maintenance tasks, work orders, and completion proof.',
    allowedScopes: ['platform_all', 'assigned_city', 'owned_property', 'assigned_property', 'own_record'],
  },
  {
    key: SYSTEM_PERMISSIONS.MAINTENANCE_MANAGE,
    module: 'operations',
    resource: 'maintenance',
    action: 'manage',
    name: 'Manage Maintenance',
    description: 'Create, assign, execute, and verify maintenance tasks.',
    allowedScopes: ['platform_all', 'assigned_city', 'owned_property', 'assigned_property', 'own_record'],
  },

  // Staff Assignments
  {
    key: SYSTEM_PERMISSIONS.STAFF_ASSIGNMENTS_VIEW,
    module: 'staff',
    resource: 'assignment',
    action: 'view',
    name: 'View Staff Assignments',
    description: 'View property staff assignments and operational workloads.',
    allowedScopes: ['platform_all', 'assigned_city', 'owned_property'],
  },
  {
    key: SYSTEM_PERMISSIONS.STAFF_ASSIGNMENTS_MANAGE,
    module: 'staff',
    resource: 'assignment',
    action: 'manage',
    name: 'Manage Staff Assignments',
    description: 'Assign, modify permissions for, or deactivate property staff.',
    allowedScopes: ['platform_all', 'owned_property'],
  },

  // Reports & Audit
  {
    key: SYSTEM_PERMISSIONS.REPORTS_VIEW,
    module: 'report',
    resource: 'metric',
    action: 'view',
    name: 'View Reports',
    description: 'View operational, financial, and occupancy reports.',
    allowedScopes: ['platform_all', 'assigned_city', 'owned_property', 'assigned_property', 'own_record'],
  },
  {
    key: SYSTEM_PERMISSIONS.REPORTS_EXPORT,
    module: 'report',
    resource: 'metric',
    action: 'export',
    name: 'Export Reports',
    description: 'Export report data and aggregates to CSV format.',
    allowedScopes: ['platform_all', 'assigned_city', 'owned_property'],
  },
  {
    key: SYSTEM_PERMISSIONS.AUDIT_LOGS_VIEW,
    module: 'audit',
    resource: 'log',
    action: 'view',
    name: 'View Audit Logs',
    description: 'View operational and security audit logs within assigned scope.',
    allowedScopes: ['platform_all', 'assigned_city', 'owned_property', 'assigned_property'],
  },
];

/**
 * Fast lookup map for permission definitions.
 */
export const PERMISSION_CATALOG_MAP: ReadonlyMap<string, PermissionDefinition> = new Map(
  PERMISSION_CATALOG.map((p) => [p.key, p])
);

/**
 * Helper to retrieve all permission definitions belonging to a specific module.
 */
export function getPermissionsByModule(moduleName: string): PermissionDefinition[] {
  return PERMISSION_CATALOG.filter((p) => p.module === moduleName);
}

/**
 * Helper to check if a permission key exists in the authoritative catalog.
 */
export function isPermissionKeyInCatalog(key: string): boolean {
  return PERMISSION_CATALOG_MAP.has(key);
}

/**
 * Authoritative Role Baseline Permissions.
 *
 * SRS §2.2 & §5.3 Critical Rules:
 * - Super Admin has platform-wide authority.
 * - Platform Manager has NO automatic baseline permissions; every permission must be explicitly granted.
 * - Hostel Owner has full permissions over owned properties.
 * - Student/Tenant has permissions over own records and discovering listings.
 * - Property Manager / Warden has operational permissions over assigned properties.
 */
export const ROLE_BASELINE_PERMISSIONS: Record<RoleKey, ReadonlySet<string>> = {
  // Super Admin: Inherits all platform permissions with platform_all scope
  [ROLE_KEYS.SUPER_ADMIN]: new Set(Object.values(SYSTEM_PERMISSIONS)),

  // Platform Manager: EMPTY SET! SRS §5.3: "A Platform Manager must never infer global authority
  // from the label 'Sub-Super Admin'; each permission must be explicitly granted."
  [ROLE_KEYS.PLATFORM_MANAGER]: new Set<string>(),

  // Hostel Owner: Full management over owned properties (SRS §5.2)
  [ROLE_KEYS.HOSTEL_OWNER]: new Set([
    SYSTEM_PERMISSIONS.OWNER_ONBOARDING_VIEW,
    SYSTEM_PERMISSIONS.OWNER_ONBOARDING_MANAGE,
    SYSTEM_PERMISSIONS.PROPERTY_VERIFICATION_VIEW,
    SYSTEM_PERMISSIONS.PROPERTY_PROFILE_VIEW,
    SYSTEM_PERMISSIONS.PROPERTY_PROFILE_CREATE,
    SYSTEM_PERMISSIONS.PROPERTY_PROFILE_UPDATE,
    SYSTEM_PERMISSIONS.PROPERTY_PROFILE_DELETE,
    SYSTEM_PERMISSIONS.INVENTORY_VIEW,
    SYSTEM_PERMISSIONS.INVENTORY_MANAGE,
    SYSTEM_PERMISSIONS.MARKETPLACE_LISTINGS_VIEW,
    SYSTEM_PERMISSIONS.MARKETPLACE_LISTINGS_MANAGE,
    SYSTEM_PERMISSIONS.ENQUIRIES_VIEW,
    SYSTEM_PERMISSIONS.ENQUIRIES_MANAGE,
    SYSTEM_PERMISSIONS.BOOKINGS_VIEW,
    SYSTEM_PERMISSIONS.BOOKINGS_MANAGE,
    SYSTEM_PERMISSIONS.TENANT_ALLOCATION_VIEW,
    SYSTEM_PERMISSIONS.TENANT_ALLOCATION_MANAGE,
    SYSTEM_PERMISSIONS.FINANCE_INVOICE_VIEW,
    SYSTEM_PERMISSIONS.FINANCE_INVOICE_MANAGE,
    SYSTEM_PERMISSIONS.FINANCE_PAYMENT_VIEW,
    SYSTEM_PERMISSIONS.FINANCE_PAYMENT_VERIFY,
    SYSTEM_PERMISSIONS.FINANCE_DEPOSIT_VIEW,
    SYSTEM_PERMISSIONS.FINANCE_DEPOSIT_MANAGE,
    SYSTEM_PERMISSIONS.COMPLAINTS_VIEW,
    SYSTEM_PERMISSIONS.COMPLAINTS_MANAGE,
    SYSTEM_PERMISSIONS.MAINTENANCE_VIEW,
    SYSTEM_PERMISSIONS.MAINTENANCE_MANAGE,
    SYSTEM_PERMISSIONS.STAFF_ASSIGNMENTS_VIEW,
    SYSTEM_PERMISSIONS.STAFF_ASSIGNMENTS_MANAGE,
    SYSTEM_PERMISSIONS.REPORTS_VIEW,
    SYSTEM_PERMISSIONS.REPORTS_EXPORT,
    SYSTEM_PERMISSIONS.AUDIT_LOGS_VIEW,
  ]),

  // Student / Tenant: Discover listings and manage own profile, enquiries, bookings, stay, payments (SRS §5.2)
  [ROLE_KEYS.STUDENT_TENANT]: new Set([
    SYSTEM_PERMISSIONS.MARKETPLACE_LISTINGS_VIEW,
    SYSTEM_PERMISSIONS.ENQUIRIES_VIEW,
    SYSTEM_PERMISSIONS.ENQUIRIES_MANAGE,
    SYSTEM_PERMISSIONS.BOOKINGS_VIEW,
    SYSTEM_PERMISSIONS.BOOKINGS_MANAGE,
    SYSTEM_PERMISSIONS.TENANT_ALLOCATION_VIEW,
    SYSTEM_PERMISSIONS.FINANCE_INVOICE_VIEW,
    SYSTEM_PERMISSIONS.FINANCE_PAYMENT_VIEW,
    SYSTEM_PERMISSIONS.FINANCE_DEPOSIT_VIEW,
    SYSTEM_PERMISSIONS.COMPLAINTS_VIEW,
    SYSTEM_PERMISSIONS.COMPLAINTS_MANAGE,
    SYSTEM_PERMISSIONS.MAINTENANCE_VIEW,
    SYSTEM_PERMISSIONS.MAINTENANCE_MANAGE,
    SYSTEM_PERMISSIONS.REPORTS_VIEW,
  ]),

  // Property Manager / Warden: Operational access on assigned properties (SRS §5.2)
  [ROLE_KEYS.PROPERTY_MANAGER_WARDEN]: new Set([
    SYSTEM_PERMISSIONS.PROPERTY_PROFILE_VIEW,
    SYSTEM_PERMISSIONS.INVENTORY_VIEW,
    SYSTEM_PERMISSIONS.INVENTORY_MANAGE,
    SYSTEM_PERMISSIONS.ENQUIRIES_VIEW,
    SYSTEM_PERMISSIONS.ENQUIRIES_MANAGE,
    SYSTEM_PERMISSIONS.BOOKINGS_VIEW,
    SYSTEM_PERMISSIONS.BOOKINGS_MANAGE,
    SYSTEM_PERMISSIONS.TENANT_ALLOCATION_VIEW,
    SYSTEM_PERMISSIONS.TENANT_ALLOCATION_MANAGE,
    SYSTEM_PERMISSIONS.FINANCE_INVOICE_VIEW,
    SYSTEM_PERMISSIONS.FINANCE_PAYMENT_VIEW,
    SYSTEM_PERMISSIONS.COMPLAINTS_VIEW,
    SYSTEM_PERMISSIONS.COMPLAINTS_MANAGE,
    SYSTEM_PERMISSIONS.MAINTENANCE_VIEW,
    SYSTEM_PERMISSIONS.MAINTENANCE_MANAGE,
    SYSTEM_PERMISSIONS.REPORTS_VIEW,
  ]),
};
