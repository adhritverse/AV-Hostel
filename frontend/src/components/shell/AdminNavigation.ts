export interface AdminSubNavItem {
  id: string;
  label: string;
  href: string;
  badge?: string;
}

export interface AdminNavItem {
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
    | 'profile';
  badge?: string;
  children?: AdminSubNavItem[];
}

export const ADMIN_NAVIGATION: AdminNavItem[] = [
  {
    id: 'overview',
    label: 'Overview',
    href: '/admin',
    iconName: 'overview',
  },
  {
    id: 'users',
    label: 'User & Role Management',
    href: '/workspace/users',
    iconName: 'users',
  },
  {
    id: 'platform-managers',
    label: 'Platform Manager Delegation',
    href: '/workspace/platform-managers',
    iconName: 'platform-managers',
  },
  {
    id: 'owner-kyc',
    label: 'Owner Onboarding & KYC',
    href: '/workspace/owner-kyc',
    iconName: 'owner-kyc',
  },
  {
    id: 'properties-group',
    label: 'Properties & Verifications',
    href: '/workspace/verifications',
    iconName: 'properties',
    children: [
      {
        id: 'verification-queue',
        label: 'Verification Queue',
        href: '/workspace/verifications',
      },
      {
        id: 'properties-list',
        label: 'Properties',
        href: '/workspace/properties',
      },
    ],
  },
  {
    id: 'bookings',
    label: 'Bookings & Demand',
    href: '/workspace/bookings',
    iconName: 'bookings',
  },
  {
    id: 'support',
    label: 'Support & Disputes',
    href: '/workspace/support',
    iconName: 'support',
  },
  {
    id: 'monetization',
    label: 'Platform Monetization',
    href: '/workspace/finance/monetization',
    iconName: 'monetization',
  },
  {
    id: 'metrics',
    label: 'Analytics & Reports',
    href: '/workspace/metrics',
    iconName: 'metrics',
  },
  {
    id: 'audit',
    label: 'Audit & Compliance',
    href: '/workspace/audit',
    iconName: 'audit',
  },
  {
    id: 'settings',
    label: 'System Health & Diagnostics',
    href: '/workspace/settings',
    iconName: 'settings',
  },
  {
    id: 'profile',
    label: 'Profile',
    href: '/workspace/profile',
    iconName: 'profile',
  },
];

/**
 * Helper to determine if a route or any of its sub-items matches the current pathname.
 */
export function isRouteActive(itemHref: string, pathname: string): boolean {
  if (itemHref === '/admin') {
    return pathname === '/admin';
  }
  return pathname === itemHref || pathname.startsWith(`${itemHref}/`);
}

export function isGroupActive(item: AdminNavItem, pathname: string): boolean {
  if (isRouteActive(item.href, pathname)) return true;
  if (item.children) {
    return item.children.some((child) => isRouteActive(child.href, pathname));
  }
  return false;
}
