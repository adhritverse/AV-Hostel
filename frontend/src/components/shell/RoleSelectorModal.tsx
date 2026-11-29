'use client';

import React from 'react';
import { useWorkspace } from '../../hooks/useWorkspace';
import { Card } from '../../design-system/Card';
import { RoleKey } from '../../types/auth';

export const RoleSelectorModal: React.FC = () => {
  const {
    needsActiveRoleSelection,
    workspaces,
    availableRoles,
    isSwitching,
    switchWorkspace,
  } = useWorkspace();

  if (!needsActiveRoleSelection) return null;

  const rolesToDisplay = workspaces.length > 0 ? workspaces : availableRoles;

  const handleSelect = async (roleKey: RoleKey) => {
    await switchWorkspace(roleKey);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200">
      <Card
        variant="base"
        padding="xl"
        rounded="card"
        className="w-full max-w-lg shadow-xl border border-[#E2E8F0]"
      >
        <div className="text-center mb-6">
          <div className="w-12 h-12 rounded-xl bg-[#102A43] text-white flex items-center justify-center mx-auto mb-3 shadow-xs font-bold text-lg">
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="w-6 h-6 text-[#2F80C3]"
            >
              <path d="M3 10.5L12 3l9 7.5" stroke="currentColor" />
              <path d="M5 9.5V20a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V9.5" stroke="currentColor" />
              <path d="M9 21v-7h6v7" stroke="#2563EB" fill="#EFF6FF" />
            </svg>
          </div>
          <h2 className="text-xl sm:text-2xl font-extrabold text-[#102A43] tracking-tight">
            Select Active Workspace Role
          </h2>
          <p className="mt-1.5 text-xs sm:text-sm text-[#172B4D]">
            Your account is assigned multiple functional roles. Choose your active workspace context to continue.
          </p>
        </div>

        <div className="space-y-3 mb-6">
          {rolesToDisplay.map((role) => {
            const roleKey = role.roleKey;
            const roleName = role.roleName;
            const description =
              'description' in role && typeof (role as { description?: unknown }).description === 'string'
                ? ((role as { description?: string }).description || '')
                : '';

            return (
              <button
                key={role.assignmentId}
                onClick={() => handleSelect(roleKey)}
                disabled={isSwitching}
                className="w-full p-4 rounded-xl border border-[#E2E8F0] hover:border-[#2563EB] hover:bg-[#F8FAFC] transition-all text-left flex items-center justify-between group min-h-[44px]"
              >
                <div>
                  <h3 className="text-sm font-bold text-[#102A43] group-hover:text-[#2563EB] transition-colors">
                    {roleName}
                  </h3>
                  {description && (
                    <p className="text-xs text-[#64748B] mt-0.5">{description}</p>
                  )}
                  <span className="inline-block mt-1.5 text-[10px] font-mono uppercase text-[#2563EB] bg-[#EFF6FF] px-2 py-0.5 rounded border border-[#E2E8F0]">
                    Scope: {role.scopeType}
                  </span>
                </div>

                <div className="w-8 h-8 rounded-lg bg-[#EFF6FF] text-[#2563EB] flex items-center justify-center group-hover:bg-[#2563EB] group-hover:text-white transition-colors">
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.2" d="M9 5l7 7-7 7" />
                  </svg>
                </div>
              </button>
            );
          })}
        </div>

        <div className="text-center text-xs text-[#64748B]">
          You can switch your active workspace at any time from the top header navigation.
        </div>
      </Card>
    </div>
  );
};
