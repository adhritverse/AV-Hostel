'use client';

import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useMemo,
} from 'react';
import { useAuth, useUser } from '@clerk/nextjs';
import {
  SanitizedUser,
  UserRoleAssignmentSummary,
  WorkspaceSummary,
  RoleKey,
  UpdateProfilePayload,
  OwnerInvitationState,
} from '../types/auth';
import { userApi, ApiError } from '../lib/api-client';

const ACTIVE_ROLE_STORAGE_KEY = 'av_hostel_active_role';

interface WorkspaceContextValue {
  user: SanitizedUser | null;
  activeWorkspace: UserRoleAssignmentSummary | null;
  availableRoles: UserRoleAssignmentSummary[];
  workspaces: WorkspaceSummary[];
  ownerInvitationState: OwnerInvitationState | null;
  needsActiveRoleSelection: boolean;
  activeRoleKey: RoleKey | null;
  isLoading: boolean;
  isSwitching: boolean;
  error: string | null;
  refreshProfile: (roleOverride?: RoleKey) => Promise<void>;
  reconcileInvitation: () => Promise<boolean>;
  switchWorkspace: (roleKey: RoleKey) => Promise<boolean>;
  updateProfile: (payload: UpdateProfilePayload) => Promise<boolean>;
  clearError: () => void;
}

const WorkspaceContext = createContext<WorkspaceContextValue | undefined>(undefined);

export const WorkspaceProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const { isLoaded: isAuthLoaded, isSignedIn, getToken } = useAuth();
  const { user: clerkUser } = useUser();

  const [user, setUser] = useState<SanitizedUser | null>(null);
  const [activeWorkspace, setActiveWorkspace] =
    useState<UserRoleAssignmentSummary | null>(null);
  const [availableRoles, setAvailableRoles] = useState<UserRoleAssignmentSummary[]>([]);
  const [workspaces, setWorkspaces] = useState<WorkspaceSummary[]>([]);
  const [ownerInvitationState, setOwnerInvitationState] =
    useState<OwnerInvitationState | null>(null);
  const [needsActiveRoleSelection, setNeedsActiveRoleSelection] = useState(false);

  // Initialized to null to guarantee 100% identical SSR and client initial hydration tree
  const [activeRoleKey, setActiveRoleKey] = useState<RoleKey | null>(null);

  // Sync active role key from localStorage after client mounts
  useEffect(() => {
    try {
      if (typeof window !== 'undefined') {
        const stored = localStorage.getItem(ACTIVE_ROLE_STORAGE_KEY) as RoleKey | null;
        if (stored) {
          setActiveRoleKey(stored);
        }
      }
    } catch {
      // Ignore localStorage access failures (e.g. storage disabled/blocked)
    }
  }, []);

  const [isLoading, setIsLoading] = useState(true);
  const [isSwitching, setIsSwitching] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const clearError = useCallback(() => setError(null), []);

  /**
   * Refreshes the user profile and workspace lists from backend.
   */
  const refreshProfile = useCallback(
    async (roleOverride?: RoleKey) => {
      if (!isSignedIn) {
        setUser(null);
        setActiveWorkspace(null);
        setAvailableRoles([]);
        setWorkspaces([]);
        setNeedsActiveRoleSelection(false);
        setIsLoading(false);
        return;
      }

      setIsLoading(true);
      setError(null);

      try {
        const token = await getToken();
        if (!token) {
          throw new Error('No Clerk authentication token available.');
        }

        let storedRole: RoleKey | null = null;
        try {
          if (typeof window !== 'undefined') {
            storedRole = localStorage.getItem(ACTIVE_ROLE_STORAGE_KEY) as RoleKey | null;
          }
        } catch {
          // ignore
        }

        const roleToRequest = roleOverride || activeRoleKey || storedRole || undefined;

        // Fetch /me profile and /me/workspaces in parallel
        const [profileRes, workspacesRes] = await Promise.allSettled([
          userApi.getProfile(token, roleToRequest),
          userApi.getWorkspaces(token, roleToRequest),
        ]);

        if (profileRes.status === 'fulfilled') {
          const profileData = profileRes.value;
          setUser(profileData.user);
          setActiveWorkspace(profileData.activeWorkspace);
          setAvailableRoles(profileData.availableRoles);
          setOwnerInvitationState(profileData.ownerInvitationState ?? null);
          setNeedsActiveRoleSelection(profileData.needsActiveRoleSelection);

          if (profileData.activeWorkspace) {
            const resolvedKey = profileData.activeWorkspace.roleKey;
            setActiveRoleKey(resolvedKey);
            if (typeof window !== 'undefined') {
              localStorage.setItem(ACTIVE_ROLE_STORAGE_KEY, resolvedKey);
            }
          } else if (profileData.needsActiveRoleSelection) {
            // Unset stored role if user needs active role selection
            setActiveRoleKey(null);
            if (typeof window !== 'undefined') {
              localStorage.removeItem(ACTIVE_ROLE_STORAGE_KEY);
            }
          }
        } else {
          const reason = profileRes.reason;

          // Self-Healing: If requested role is invalid or stale (e.g. changed role or forged localStorage),
          // evict stale role key and retry without role override to let backend resolve default or multi-role state.
          if (reason instanceof ApiError && reason.code === 'ROLE_NOT_ASSIGNED') {
            if (typeof window !== 'undefined') {
              localStorage.removeItem(ACTIVE_ROLE_STORAGE_KEY);
            }
            setActiveRoleKey(null);

            try {
              const fallbackProfile = await userApi.getProfile(token);
              setUser(fallbackProfile.user);
              setActiveWorkspace(fallbackProfile.activeWorkspace);
              setAvailableRoles(fallbackProfile.availableRoles);
              setOwnerInvitationState(fallbackProfile.ownerInvitationState ?? null);
              setNeedsActiveRoleSelection(fallbackProfile.needsActiveRoleSelection);

              if (fallbackProfile.activeWorkspace) {
                const resolvedKey = fallbackProfile.activeWorkspace.roleKey;
                setActiveRoleKey(resolvedKey);
                if (typeof window !== 'undefined') {
                  localStorage.setItem(ACTIVE_ROLE_STORAGE_KEY, resolvedKey);
                }
              }
            } catch (fallbackErr) {
              const fallbackMsg =
                fallbackErr instanceof ApiError
                  ? `[${fallbackErr.code}] ${fallbackErr.message}`
                  : 'Failed to retrieve user profile from backend.';
              setError(fallbackMsg);
            }
          } else {
            const msg =
              reason instanceof ApiError
                ? `[${reason.code}] ${reason.message}`
                : 'Failed to retrieve user profile from backend.';
            setError(msg);
          }
        }

        if (workspacesRes.status === 'fulfilled') {
          setWorkspaces(workspacesRes.value.workspaces);
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unknown error during profile sync.');
      } finally {
        setIsLoading(false);
      }
    },
    [isSignedIn, getToken, activeRoleKey]
  );

  /**
   * Switch the active workspace role context.
   */
  const switchWorkspace = useCallback(
    async (targetRoleKey: RoleKey): Promise<boolean> => {
      setIsSwitching(true);
      setError(null);

      try {
        const token = await getToken();
        if (!token) {
          throw new Error('No Clerk authentication token available.');
        }

        // Validate and set active workspace on backend
        const switchRes = await userApi.setActiveWorkspace(token, targetRoleKey);

        // Update local active role state & storage
        setActiveRoleKey(targetRoleKey);
        setActiveWorkspace(switchRes.activeWorkspace);
        setNeedsActiveRoleSelection(false);

        if (typeof window !== 'undefined') {
          localStorage.setItem(ACTIVE_ROLE_STORAGE_KEY, targetRoleKey);
        }

        // Re-sync full profile with the new X-Active-Role context
        await refreshProfile(targetRoleKey);
        return true;
      } catch (err) {
        const msg =
          err instanceof ApiError
            ? `[${err.code}] ${err.message}`
            : 'Failed to switch workspace context.';
        setError(msg);
        return false;
      } finally {
        setIsSwitching(false);
      }
    },
    [getToken, refreshProfile]
  );

  /**
   * Update application-managed profile fields.
   */
  const updateProfile = useCallback(
    async (payload: UpdateProfilePayload): Promise<boolean> => {
      setError(null);

      try {
        const token = await getToken();
        if (!token) {
          throw new Error('No Clerk authentication token available.');
        }

        const res = await userApi.updateProfile(token, payload, activeRoleKey);
        setUser(res.user);
        return true;
      } catch (err) {
        const msg =
          err instanceof ApiError
            ? `[${err.code}] ${err.message}`
            : 'Failed to update user profile.';
        setError(msg);
        return false;
      }
    },
    [getToken, activeRoleKey]
  );

  const reconcileInvitation = useCallback(async (): Promise<boolean> => {
    setError(null);
    setIsSwitching(true);
    try {
      const token = await getToken();
      if (!token) {
        throw new Error('No Clerk authentication token available.');
      }

      const res = await userApi.reconcileInvitation(token);
      if (res.profile) {
        setUser(res.profile.user);
        setActiveWorkspace(res.profile.activeWorkspace);
        setAvailableRoles(res.profile.availableRoles);
        setOwnerInvitationState(res.profile.ownerInvitationState ?? null);
        setNeedsActiveRoleSelection(res.profile.needsActiveRoleSelection);
      }
      await refreshProfile();
      return Boolean(res.accepted);
    } catch (err) {
      const msg =
        err instanceof ApiError
          ? `[${err.code}] ${err.message}`
          : 'Failed to activate invitation. Please contact support if the issue persists.';
      setError(msg);
      return false;
    } finally {
      setIsSwitching(false);
    }
  }, [getToken, refreshProfile]);

  // Sync profile when authentication finishes loading or changes
  useEffect(() => {
    let ignore = false;
    if (isAuthLoaded) {
      if (isSignedIn) {
        queueMicrotask(() => {
          if (!ignore) {
            void refreshProfile();
          }
        });
      } else {
        queueMicrotask(() => {
          if (!ignore) {
            setIsLoading(false);
            setUser(null);
            setActiveWorkspace(null);
            setAvailableRoles([]);
            setWorkspaces([]);
            setOwnerInvitationState(null);
            setActiveRoleKey(null);
            setNeedsActiveRoleSelection(false);
            setError(null);
            if (typeof window !== 'undefined') {
              localStorage.removeItem(ACTIVE_ROLE_STORAGE_KEY);
            }
          }
        });
      }
    }
    return () => {
      ignore = true;
    };
  }, [isAuthLoaded, isSignedIn, clerkUser?.id, refreshProfile]);

  const value = useMemo<WorkspaceContextValue>(
    () => ({
      user,
      activeWorkspace,
      availableRoles,
      workspaces,
      ownerInvitationState,
      needsActiveRoleSelection,
      activeRoleKey,
      isLoading,
      isSwitching,
      error,
      refreshProfile,
      reconcileInvitation,
      switchWorkspace,
      updateProfile,
      clearError,
    }),
    [
      user,
      activeWorkspace,
      availableRoles,
      workspaces,
      ownerInvitationState,
      needsActiveRoleSelection,
      activeRoleKey,
      isLoading,
      isSwitching,
      error,
      refreshProfile,
      reconcileInvitation,
      switchWorkspace,
      updateProfile,
      clearError,
    ]
  );

  return (
    <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>
  );
};

export function useWorkspaceContext(): WorkspaceContextValue {
  const context = useContext(WorkspaceContext);
  if (!context) {
    throw new Error('useWorkspaceContext must be used within a WorkspaceProvider');
  }
  return context;
}

export const useWorkspace = useWorkspaceContext;
