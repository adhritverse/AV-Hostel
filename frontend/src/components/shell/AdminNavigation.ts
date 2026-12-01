import { RoleKey, ROLE_KEYS } from '../../types/auth';

export interface RoleSubNavItem {
  id: string;
  label: string;
  href: string;
  badge?: string;
}

export interface RoleNavItem {
  id: string;
  label: string;
  href: string;
  iconName:
    | 'overview'
    | 'users'
    | 'platform-managers'
    | 'owner-kyc'
    | 'properties'
    | 'bookings'
    | 'support'
    | 'monetization'
    | 'metrics'
    | 'audit'
    | 'settings'
    | 'profile'
    | 'search'
    | 'favorites'
    | 'stay'
    | 'agreements'
    | 'finance'
    | 'operations'
    | 'notices'
    | 'visitors'
    | 'attendance'
    | 'moveout'
    | 'documents'
    | 'locations';
  badge?: string;
  children?: RoleSubNavItem[];
}

export const SUPER_ADMIN_NAVIGATION: RoleNavItem[] = [
  { id: 'overview', label: 'Overview', href: '/admin', iconName: 'overview' },
  {
    id: 'access-control-group',
    label: 'Access & Governance',
    href: '/workspace/users',
    iconName: 'users',
    children: [
      { id: 'users', label: 'Users & Roles', href: '/workspace/users' },
      { id: 'platform-managers', label: 'Platform Managers', href: '/workspace/platform-managers' },
    ],
  },
  {
    id: 'properties-group',
    label: 'Hostels & Onboarding',
    href: '/workspace/verifications',
    iconName: 'properties',
    children: [
      { id: 'verification-queue', label: 'Verification Queue', href: '/workspace/verifications' },
      { id: 'owner-kyc', label: 'Owner KYC & Licences', href: '/workspace/owner-kyc' },
      { id: 'properties-list', label: 'All Properties', href: '/workspace/properties' },
    ],
  },
  {
    id: 'locations-group',
    label: 'Locations',
    href: '/workspace/cities',
    iconName: 'locations',
    children: [
      { id: 'city-management', label: 'City Management', href: '/workspace/cities' },
    ],
  },
  { id: 'bookings', label: 'Bookings & Demand', href: '/workspace/bookings', iconName: 'bookings' },
  { id: 'support', label: 'Support & Disputes', href: '/workspace/support', iconName: 'support' },
  { id: 'monetization', label: 'Platform Monetization', href: '/workspace/finance/monetization', iconName: 'monetization' },
  {
    id: 'system-intelligence-group',
    label: 'Telemetry & Logs',
    href: '/workspace/metrics',
    iconName: 'metrics',
    children: [
      { id: 'metrics', label: 'Analytics & Reports', href: '/workspace/metrics' },
      { id: 'audit', label: 'Audit & Compliance', href: '/workspace/audit' },
      { id: 'settings', label: 'System Diagnostics', href: '/workspace/settings' },
    ],
  },
  { id: 'profile', label: 'Profile', href: '/workspace/profile', iconName: 'profile' },
];

export const PLATFORM_MANAGER_NAVIGATION: RoleNavItem[] = [
  { id: 'overview', label: 'City Operations', href: '/workspace', iconName: 'overview' },
  {
    id: 'hostel-owners',
    label: 'Hostel Owners',
    href: '/workspace/owners',
    iconName: 'users',
  },
  {
    id: 'verifications-group',
    label: 'Verifications & KYC',
    href: '/workspace/verifications',
    iconName: 'properties',
    children: [
      { id: 'property-verifications', label: 'Property Verifications', href: '/workspace/verifications' },
      { id: 'owner-kyc-review', label: 'Owner KYC Review', href: '/workspace/owner-kyc' },
    ],
  },
  {
    id: 'marketplace-group',
    label: 'Marketplace & Audits',
    href: '/workspace/metrics',
    iconName: 'metrics',
    children: [
      { id: 'city-metrics', label: 'Marketplace Metrics', href: '/workspace/metrics' },
      { id: 'audit-logs', label: 'System Audit Logs', href: '/workspace/audit' },
    ],
  },
  { id: 'support', label: 'Support Tickets', href: '/workspace/support', iconName: 'support' },
  { id: 'profile', label: 'Profile', href: '/workspace/profile', iconName: 'profile' },
];

export const HOSTEL_OWNER_NAVIGATION: RoleNavItem[] = [
  { id: 'overview', label: 'Overview', href: '/workspace', iconName: 'overview' },
  {
    id: 'properties-group',
    label: 'Properties & Pipeline',
    href: '/workspace/properties',
    iconName: 'properties',
    children: [
      { id: 'properties-list', label: 'Properties & Inventory', href: '/workspace/properties' },
      { id: 'owner-profile', label: 'Owner KYC & Profile', href: '/workspace/owner/profile' },
      { id: 'bookings', label: 'Bookings', href: '/workspace/bookings' },
      { id: 'enquiries', label: 'Enquiries', href: '/workspace/enquiries' },
      { id: 'visits', label: 'Visits', href: '/workspace/visits' },
    ],
  },
  {
    id: 'wardens-staff',
    label: 'Wardens & Staff',
    href: '/workspace/staff',
    iconName: 'platform-managers',
  },
  {
    id: 'residents-group',
    label: 'Residents & Leases',
    href: '/workspace/tenants',
    iconName: 'users',
    children: [
      { id: 'tenants', label: 'Tenants & KYC', href: '/workspace/tenants' },
      { id: 'allocations', label: 'Bed Allocations', href: '/workspace/allocations' },
      { id: 'agreements', label: 'Rental Agreements', href: '/workspace/agreements' },
      { id: 'attendance', label: 'Roll Call Attendance', href: '/workspace/attendance' },
      { id: 'visitors', label: 'Visitor Passes', href: '/workspace/visitors' },
    ],
  },
  {
    id: 'finances-ops-group',
    label: 'Finances & Operations',
    href: '/workspace/finance',
    iconName: 'finance',
    children: [
      { id: 'finances', label: 'Finances & Invoices', href: '/workspace/finance' },
      { id: 'expenses', label: 'Expenses', href: '/workspace/finance/expenses' },
      { id: 'operations', label: 'Operations & Maintenance', href: '/workspace/operations' },
      { id: 'services', label: 'Housekeeping & Laundry', href: '/workspace/operations/services' },
      { id: 'notices', label: 'Notice Board', href: '/workspace/notices' },
      { id: 'move-out', label: 'Move-Out Requests', href: '/workspace/move-out' },
    ],
  },
  {
    id: 'governance-group',
    label: 'Governance & Support',
    href: '/workspace/support',
    iconName: 'support',
    children: [
      { id: 'audit-logs', label: 'System Audit Logs', href: '/workspace/audit' },
      { id: 'support-help', label: 'Help & Support', href: '/workspace/support' },
    ],
  },
  { id: 'profile', label: 'Profile', href: '/workspace/profile', iconName: 'profile' },
];

export const PROPERTY_MANAGER_WARDEN_NAVIGATION: RoleNavItem[] = [
  { id: 'overview', label: 'Warden Dashboard', href: '/workspace', iconName: 'overview' },
  {
    id: 'residents-group',
    label: 'Residents & Beds',
    href: '/workspace/tenants',
    iconName: 'users',
    children: [
      { id: 'tenants', label: 'Tenants & KYC', href: '/workspace/tenants' },
      { id: 'allocations', label: 'Bed Allocations', href: '/workspace/allocations' },
      { id: 'attendance', label: 'Daily Roll Call', href: '/workspace/attendance' },
      { id: 'visitors', label: 'Visitor Passes', href: '/workspace/visitors' },
    ],
  },
  {
    id: 'agreements-group',
    label: 'Agreements & Dues',
    href: '/workspace/agreements',
    iconName: 'agreements',
    children: [
      { id: 'agreements', label: 'Rental Agreements', href: '/workspace/agreements' },
      { id: 'dues', label: 'Finances & Dues', href: '/workspace/finance' },
    ],
  },
  {
    id: 'operations-group',
    label: 'Operations & Living',
    href: '/workspace/operations',
    iconName: 'operations',
    children: [
      { id: 'complaints', label: 'Operations & Complaints', href: '/workspace/operations' },
      { id: 'services', label: 'Housekeeping & Laundry', href: '/workspace/operations/services' },
      { id: 'notices', label: 'Notice Board', href: '/workspace/notices' },
      { id: 'move-out', label: 'Move-Out Inspections', href: '/workspace/move-out' },
    ],
  },
  { id: 'support', label: 'Help & Support', href: '/workspace/support', iconName: 'support' },
  { id: 'profile', label: 'Profile', href: '/workspace/profile', iconName: 'profile' },
];

export const STUDENT_TENANT_NAVIGATION: RoleNavItem[] = [
  { id: 'overview', label: 'Resident Hub', href: '/workspace', iconName: 'overview' },
  {
    id: 'explore-group',
    label: 'Explore & Bookings',
    href: '/marketplace',
    iconName: 'search',
    children: [
      { id: 'explore', label: 'Explore Hostels', href: '/marketplace' },
      { id: 'saved', label: 'Saved Favorites', href: '/workspace/saved' },
      { id: 'bookings', label: 'My Bookings', href: '/workspace/bookings' },
      { id: 'enquiries', label: 'My Enquiries', href: '/workspace/enquiries' },
      { id: 'visits', label: 'My Visits', href: '/workspace/visits' },
    ],
  },
  {
    id: 'stay-group',
    label: 'Stay & Leases',
    href: '/workspace/allocations',
    iconName: 'stay',
    children: [
      { id: 'my-stay', label: 'My Stay & Bed', href: '/workspace/allocations' },
      { id: 'agreements', label: 'Rental Agreement', href: '/workspace/agreements' },
      { id: 'documents', label: 'Resident Documents', href: '/workspace/documents' },
      { id: 'finance', label: 'Rent & Invoices', href: '/workspace/finance' },
    ],
  },
  {
    id: 'living-group',
    label: 'Hostel Life & Services',
    href: '/workspace/operations',
    iconName: 'operations',
    children: [
      { id: 'complaints', label: 'Complaints & Requests', href: '/workspace/operations' },
      { id: 'notices', label: 'Notice Board', href: '/workspace/notices' },
      { id: 'visitors', label: 'Visitor Passes', href: '/workspace/visitors' },
      { id: 'attendance', label: 'My Attendance', href: '/workspace/attendance' },
      { id: 'move-out', label: 'Move-Out Request', href: '/workspace/move-out' },
    ],
  },
  { id: 'support', label: 'Help & Support', href: '/workspace/support', iconName: 'support' },
  { id: 'profile', label: 'Profile', href: '/workspace/profile', iconName: 'profile' },
];

// Compatibility export
export const ADMIN_NAVIGATION = SUPER_ADMIN_NAVIGATION;
export type AdminNavItem = RoleNavItem;
export type AdminSubNavItem = RoleSubNavItem;

export function getNavigationForRole(roleKey: RoleKey | null): RoleNavItem[] {
  switch (roleKey) {
    case ROLE_KEYS.SUPER_ADMIN:
      return SUPER_ADMIN_NAVIGATION;
    case ROLE_KEYS.PLATFORM_MANAGER:
      return PLATFORM_MANAGER_NAVIGATION;
    case ROLE_KEYS.HOSTEL_OWNER:
      return HOSTEL_OWNER_NAVIGATION;
    case ROLE_KEYS.PROPERTY_MANAGER_WARDEN:
      return PROPERTY_MANAGER_WARDEN_NAVIGATION;
    case ROLE_KEYS.STUDENT_TENANT:
    default:
      return STUDENT_TENANT_NAVIGATION;
  }
}

export function isRouteActive(itemHref: string, pathname: string): boolean {
  if (itemHref === '/admin') {
    return pathname === '/admin';
  }
  if (itemHref === '/workspace') {
    return pathname === '/workspace';
  }
  if (itemHref === '/marketplace') {
    return pathname === '/marketplace';
  }
  return pathname === itemHref || pathname.startsWith(`${itemHref}/`);
}

export function isGroupActive(item: RoleNavItem, pathname: string): boolean {
  if (isRouteActive(item.href, pathname)) return true;
  if (item.children) {
    return item.children.some((child) => isRouteActive(child.href, pathname));
  }
  return false;
}
