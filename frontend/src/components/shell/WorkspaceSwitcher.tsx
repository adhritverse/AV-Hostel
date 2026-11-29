'use client';

import React, { useState, useRef, useEffect } from 'react';
import { useWorkspace } from '../../hooks/useWorkspace';
import { RoleKey } from '../../types/auth';

export const WorkspaceSwitcher: React.FC = () => {
  const {
    activeWorkspace,
    workspaces,
    availableRoles,
    activeRoleKey,
    isSwitching,
    switchWorkspace,
  } = useWorkspace();

  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Close dropdown on click outside
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const totalRoles = availableRoles.length;
  if (totalRoles === 0) return null;

  const currentRoleName = activeWorkspace?.roleName || 'Select Workspace';

  const handleSelect = async (roleKey: RoleKey) => {
    if (roleKey === activeRoleKey) {
      setIsOpen(false);
      return;
    }
    const success = await switchWorkspace(roleKey);
    if (success) {
      setIsOpen(false);
    }
  };

  return (
    <div className="relative" ref={dropdownRef}>
      <button
        onClick={() => totalRoles > 1 && setIsOpen(!isOpen)}
        disabled={totalRoles <= 1 || isSwitching}
        className={`inline-flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold border transition-all min-h-[44px] ${
          totalRoles > 1
            ? 'bg-white hover:bg-[#F8FAFC] text-[#102A43] border-[#E2E8F0] cursor-pointer shadow-2xs'
            : 'bg-[#F8FAFC] text-[#102A43] border-[#E2E8F0] cursor-default'
        }`}
        title={totalRoles > 1 ? 'Click to switch active role workspace' : 'Single workspace role'}
      >
        <span className="w-2 h-2 rounded-full bg-[#2563EB] shrink-0" />
        <span className="truncate max-w-[140px] sm:max-w-[200px]">
          {isSwitching ? 'Switching...' : currentRoleName}
        </span>
        {totalRoles > 1 && (
          <svg
            className={`w-3.5 h-3.5 text-[#64748B] transition-transform ${
              isOpen ? 'rotate-180' : ''
            }`}
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
          >
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7" />
          </svg>
        )}
      </button>

      {/* Dropdown Menu */}
      {isOpen && (
        <div className="absolute right-0 mt-1.5 w-64 bg-white rounded-xl shadow-lg border border-[#E2E8F0] py-1.5 z-50 animate-in fade-in slide-in-from-top-1">
          <div className="px-3.5 py-2 border-b border-[#E2E8F0]">
            <p className="text-[10px] font-bold uppercase tracking-wider text-[#64748B]">
              Authorized Roles ({totalRoles})
            </p>
          </div>
          <div className="py-1">
            {workspaces.map((ws) => {
              const isSelected = ws.roleKey === activeRoleKey;
              return (
                <button
                  key={ws.roleKey}
                  onClick={() => handleSelect(ws.roleKey)}
                  disabled={isSwitching}
                  className={`w-full text-left px-3.5 py-2.5 text-xs flex items-center justify-between transition-colors min-h-[44px] ${
                    isSelected
                      ? 'bg-[#EFF6FF] text-[#2563EB] font-bold'
                      : 'text-[#172B4D] hover:bg-[#F8FAFC] hover:text-[#102A43]'
                  }`}
                >
                  <div className="flex flex-col">
                    <span>{ws.roleName}</span>
                    <span className="text-[10px] text-[#64748B] font-normal capitalize">
                      Scope: {ws.scopeType.replace('_', ' ')}
                    </span>
                  </div>
                  {isSelected && (
                    <svg className="w-4 h-4 text-[#2563EB]" fill="currentColor" viewBox="0 0 20 20">
                      <path
                        fillRule="evenodd"
                        d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z"
                        clipRule="evenodd"
                      />
                    </svg>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
