import React from 'react';
import { RoleKey, ROLE_KEYS } from '../../types/auth';

interface RoleBadgeProps {
  roleKey: RoleKey | null | undefined;
  size?: 'sm' | 'md';
}

export const RoleBadge: React.FC<RoleBadgeProps> = ({ roleKey, size = 'md' }) => {
  if (!roleKey) return null;

  const sizeClasses = {
    sm: 'text-[10px] px-2.5 py-0.5',
    md: 'text-xs px-3 py-1',
  };

  switch (roleKey) {
    case ROLE_KEYS.SUPER_ADMIN:
      return (
        <span
          className={`inline-flex items-center gap-1.5 font-semibold rounded-full bg-[#102A43] text-white border border-[#102A43] uppercase tracking-wider ${sizeClasses[size]}`}
        >
          <span className="w-1.5 h-1.5 rounded-full bg-[#3B82F6]" />
          Super Admin
        </span>
      );

    case ROLE_KEYS.PLATFORM_MANAGER:
      return (
        <span
          className={`inline-flex items-center gap-1.5 font-semibold rounded-full bg-[#2563EB] text-white border border-[#2563EB] uppercase tracking-wider ${sizeClasses[size]}`}
        >
          <span className="w-1.5 h-1.5 rounded-full bg-[#EFF6FF]" />
          Platform Manager
        </span>
      );

    case ROLE_KEYS.HOSTEL_OWNER:
      return (
        <span
          className={`inline-flex items-center gap-1.5 font-semibold rounded-full bg-[#EFF6FF] text-[#102A43] border border-[#BFDBFE] uppercase tracking-wider ${sizeClasses[size]}`}
        >
          <span className="w-1.5 h-1.5 rounded-full bg-[#2563EB]" />
          Hostel Owner
        </span>
      );

    case ROLE_KEYS.PROPERTY_MANAGER_WARDEN:
      return (
        <span
          className={`inline-flex items-center gap-1.5 font-semibold rounded-full bg-[#F8FAFC] text-[#102A43] border border-[#E2E8F0] uppercase tracking-wider ${sizeClasses[size]}`}
        >
          <span className="w-1.5 h-1.5 rounded-full bg-[#3B82F6]" />
          Warden / Manager
        </span>
      );

    case ROLE_KEYS.STUDENT_TENANT:
    default:
      return (
        <span
          className={`inline-flex items-center gap-1.5 font-semibold rounded-full bg-[#EFF6FF] text-[#2563EB] border border-[#BFDBFE] uppercase tracking-wider ${sizeClasses[size]}`}
        >
          <span className="w-1.5 h-1.5 rounded-full bg-[#2563EB]" />
          Resident / Tenant
        </span>
      );
  }
};
