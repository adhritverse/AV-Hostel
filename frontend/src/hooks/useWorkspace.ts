import { useWorkspaceContext } from '../context/WorkspaceContext';

export function useWorkspace() {
  const context = useWorkspaceContext();

  return {
    user: context.user,
    activeWorkspace: context.activeWorkspace,
    availableRoles: context.availableRoles,
    workspaces: context.workspaces,
    ownerInvitationState: context.ownerInvitationState,
    activeRoleKey: context.activeRoleKey,
    isMultiRole: context.availableRoles.length > 1,
    needsActiveRoleSelection: context.needsActiveRoleSelection,
    isLoading: context.isLoading,
    isSwitching: context.isSwitching,
    error: context.error,
    refreshProfile: context.refreshProfile,
    reconcileInvitation: context.reconcileInvitation,
    switchWorkspace: context.switchWorkspace,
    updateProfile: context.updateProfile,
    clearError: context.clearError,
  };
}
