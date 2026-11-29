import {
  AuthorizationResult,
  ResourceContext,
  ROLE_KEYS,
  ScopeType,
  UserAuthorizationContext,
} from './types';
import { isValidPermissionKey, ROLE_BASELINE_PERMISSIONS } from './permissions';

export interface EvaluateAuthorizationParams {
  userContext: UserAuthorizationContext;
  permissionKey: string;
  resourceContext?: ResourceContext;
  requiredScope?: ScopeType;
}

/**
 * Pure authorization evaluation engine.
 *
 * Evaluates active role, explicit grants, baseline permissions, and authority scopes
 * strictly according to AV-Hostel MVP SRS v1.1 (§2.2, §5.1, §5.2, §5.3).
 */
export function evaluateAuthorization(params: EvaluateAuthorizationParams): AuthorizationResult {
  const { userContext, permissionKey, resourceContext, requiredScope } = params;

  // 1. Validate user context presence and active account status
  if (!userContext || !userContext.internalUserId) {
    return {
      allowed: false,
      code: 'UNAUTHENTICATED',
      reason: 'No user authorization context provided.',
    };
  }

  if (userContext.userStatus !== 'active') {
    return {
      allowed: false,
      code: 'USER_INACTIVE',
      reason: `User account is ${userContext.userStatus || 'inactive'}. Access denied.`,
    };
  }

  // 2. Validate permission key format
  if (!isValidPermissionKey(permissionKey)) {
    return {
      allowed: false,
      code: 'INVALID_PERMISSION_KEY',
      reason: `Permission key '${permissionKey}' is invalid. Format must be module.resource.action.`,
    };
  }

  // 3. Validate active role assignment
  const { activeRole, activeRoleAssignment, explicitGrants } = userContext;
  if (!activeRoleAssignment || activeRoleAssignment.roleKey !== activeRole) {
    return {
      allowed: false,
      code: 'INVALID_ROLE_ASSIGNMENT',
      reason: `Active role '${activeRole}' does not match active role assignment.`,
    };
  }

  // 4. Check explicit grant denials (Deny overrides Allow)
  const explicitGrant = explicitGrants?.get(permissionKey);
  if (explicitGrant && explicitGrant.effect === 'deny') {
    return {
      allowed: false,
      code: 'PERMISSION_EXPLICITLY_DENIED',
      reason: `Permission '${permissionKey}' is explicitly denied by grant on active role assignment.`,
    };
  }

  // 5. Permission Resolution by Role Authority Hierarchy (SRS §2.2 & §5.3)
  if (activeRole === ROLE_KEYS.SUPER_ADMIN) {
    // Super Admin: Full platform governance authority (SRS §2.1, §2.2)
    // Permitted across all platform modules unless explicitly denied.
  } else if (activeRole === ROLE_KEYS.PLATFORM_MANAGER) {
    // Platform Manager: SRS §5.3: "A Platform Manager must never infer global authority from the label
    // 'Sub-Super Admin'; each permission must be explicitly granted."
    if (!explicitGrant || explicitGrant.effect !== 'allow') {
      return {
        allowed: false,
        code: 'PERMISSION_NOT_GRANTED',
        reason: `Platform Manager requires an explicit permission grant for '${permissionKey}'.`,
      };
    }
  } else {
    // Other roles: Check explicit allow grant first; otherwise fallback to role baseline permissions
    const hasExplicitAllow = explicitGrant && explicitGrant.effect === 'allow';
    const roleBaselines = ROLE_BASELINE_PERMISSIONS[activeRole];
    const hasBaseline = roleBaselines && roleBaselines.has(permissionKey);

    if (!hasExplicitAllow && !hasBaseline) {
      return {
        allowed: false,
        code: 'PERMISSION_NOT_GRANTED',
        reason: `Permission '${permissionKey}' is not granted for role '${activeRole}'.`,
      };
    }
  }

  // 6. Scope Validation
  const userScopeType = activeRoleAssignment.scopeType;
  const userScopeIds = activeRoleAssignment.scopeIds || [];

  // 6a. Explicit requiredScope constraint (e.g. platform_all actions can only be executed by platform_all scope)
  if (requiredScope && requiredScope !== userScopeType) {
    if (requiredScope === 'platform_all' && userScopeType !== 'platform_all') {
      return {
        allowed: false,
        code: 'SCOPE_MISMATCH',
        reason: `Action requires 'platform_all' scope, but active role operates under '${userScopeType}'.`,
      };
    }
  }

  // 6b. Resource-specific Scope Evaluation
  if (resourceContext) {
    // If user has platform_all scope, they have platform-wide authority
    if (userScopeType === 'platform_all') {
      return {
        allowed: true,
        matchedScope: 'platform_all',
      };
    }

    // Platform Manager with assigned_city scope
    if (userScopeType === 'assigned_city') {
      if (resourceContext.cityId) {
        const isCityMatched = userScopeIds.some(
          (c) => c.toLowerCase() === resourceContext.cityId?.toLowerCase()
        );
        if (!isCityMatched) {
          return {
            allowed: false,
            code: 'SCOPE_MISMATCH',
            reason: `Target city '${resourceContext.cityId}' is not in assigned city scope.`,
          };
        }
      } else {
        // Resource requires city context or targets outside city scope
        return {
          allowed: false,
          code: 'SCOPE_MISMATCH',
          reason: `Target resource cannot be verified within assigned city scope.`,
        };
      }
    }

    // Hostel Owner with owned_property scope
    if (userScopeType === 'owned_property') {
      if (resourceContext.propertyId) {
        if (!userScopeIds.includes(resourceContext.propertyId)) {
          return {
            allowed: false,
            code: 'SCOPE_MISMATCH',
            reason: `Property '${resourceContext.propertyId}' is not in owned property scope.`,
          };
        }
      } else if (resourceContext.ownerId) {
        const isOwner =
          resourceContext.ownerId === userContext.internalUserId ||
          resourceContext.ownerId === userContext.clerkUserId;
        if (!isOwner) {
          return {
            allowed: false,
            code: 'SCOPE_MISMATCH',
            reason: `Record owner '${resourceContext.ownerId}' does not match authenticated user.`,
          };
        }
      }
    }

    // Property Manager / Warden with assigned_property scope
    if (userScopeType === 'assigned_property') {
      if (resourceContext.propertyId) {
        // SRS §5.3: "A staff user must be denied access to unassigned property IDs even if the ID is guessed or copied from another URL."
        if (!userScopeIds.includes(resourceContext.propertyId)) {
          return {
            allowed: false,
            code: 'SCOPE_MISMATCH',
            reason: `Property '${resourceContext.propertyId}' is not in assigned property scope.`,
          };
        }
      } else {
        return {
          allowed: false,
          code: 'SCOPE_MISMATCH',
          reason: `Property context required for assigned_property scope.`,
        };
      }
    }

    // Student / Tenant with own_record scope
    if (userScopeType === 'own_record') {
      // SRS §5.3: "A student may access only their own profile, enquiry, booking, invoice, payment claim and complaint."
      const targetUserId = resourceContext.ownerId || resourceContext.tenantId;
      if (targetUserId) {
        const isSelf =
          targetUserId === userContext.internalUserId ||
          targetUserId === userContext.clerkUserId;
        if (!isSelf) {
          return {
            allowed: false,
            code: 'SCOPE_MISMATCH',
            reason: `User is authorized for own_record scope only. Cannot access record belonging to user '${targetUserId}'.`,
          };
        }
      }
    }
  }

  return {
    allowed: true,
    matchedScope: userScopeType,
  };
}
