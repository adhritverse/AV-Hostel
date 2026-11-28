'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

export interface BreadcrumbItem {
  label: string;
  href?: string;
}

interface AdminBreadcrumbsProps {
  items?: BreadcrumbItem[];
}

const ROUTE_NAME_MAP: Record<string, string> = {
  admin: 'Overview',
  workspace: 'Workspace',
  users: 'User & Role Management',
  'platform-managers': 'Platform Manager Delegation',
  'owner-kyc': 'Owner Onboarding & KYC',
  verifications: 'Verification Queue',
  properties: 'Properties',
  new: 'Create Property',
  inventory: 'Inventory',
  edit: 'Edit Listing',
  bookings: 'Bookings & Demand',
  support: 'Support & Disputes',
  finance: 'Finance',
  monetization: 'Platform Monetization',
  metrics: 'Analytics & Reports',
  audit: 'Audit & Compliance',
  settings: 'System Health & Diagnostics',
  profile: 'Profile',
  notifications: 'Notifications',
};

export const AdminBreadcrumbs: React.FC<AdminBreadcrumbsProps> = ({ items }) => {
  const pathname = usePathname();

  // If custom items are provided, use them; otherwise automatically infer from pathname
  const breadcrumbItems: BreadcrumbItem[] = React.useMemo(() => {
    if (items && items.length > 0) return items;

    const segments = pathname.split('/').filter(Boolean);
    const crumbs: BreadcrumbItem[] = [
      { label: 'Command Center', href: '/admin' },
    ];

    let accumulatedPath = '';
    for (let i = 0; i < segments.length; i++) {
      const seg = segments[i];
      accumulatedPath += `/${seg}`;

      // Skip root 'workspace' if already at '/workspace/...' to keep crumbs concise
      if (seg === 'workspace' && segments.length > 1) {
        continue;
      }
      if (seg === 'admin') {
        continue;
      }

      const isLast = i === segments.length - 1;
      const label = ROUTE_NAME_MAP[seg] || seg;

      crumbs.push({
        label,
        href: isLast ? undefined : accumulatedPath,
      });
    }

    return crumbs;
  }, [items, pathname]);

  return (
    <nav aria-label="Breadcrumb" className="flex items-center text-xs">
      <ol className="flex items-center gap-1.5 text-slate-500 flex-wrap">
        {breadcrumbItems.map((crumb, idx) => {
          const isLast = idx === breadcrumbItems.length - 1;

          return (
            <li key={idx} className="flex items-center gap-1.5">
              {idx > 0 && (
                <svg
                  className="w-3.5 h-3.5 text-slate-400 shrink-0"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth="2"
                  aria-hidden="true"
                >
                  <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
                </svg>
              )}
              {isLast || !crumb.href ? (
                <span
                  className="font-semibold text-slate-900 truncate max-w-[200px] sm:max-w-[300px]"
                  aria-current={isLast ? 'page' : undefined}
                >
                  {crumb.label}
                </span>
              ) : (
                <Link
                  href={crumb.href}
                  className="hover:text-slate-900 transition-colors truncate max-w-[150px] sm:max-w-[200px]"
                >
                  {crumb.label}
                </Link>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
};
