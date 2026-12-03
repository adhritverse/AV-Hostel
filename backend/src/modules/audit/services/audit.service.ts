import { ClientSession, Types } from 'mongoose';
import { AuditLogModel, IAuditLog } from '../../../database/models/audit/AuditLog';
import { UserAuthorizationContext, ROLE_KEYS } from '../../../authorization/types';
import { isCityInAssignedScope } from '../../../shared/city-scope.utils';
import {
  SanitizedAuditLog,
  AuditLogListResponse,
  AuditLogQueryDto,
  CreateAuditLogInput,
} from '../types/audit.types';

export class AuditLogNotFoundError extends Error {
  constructor(message = 'Audit log record not found.') {
    super(message);
    this.name = 'AuditLogNotFoundError';
  }
}

export class AuditService {
  /**
   * Keys to redact from before/after snapshots for data privacy (SRS §13.3).
   */
  private static readonly SENSITIVE_KEYS = [
    'password',
    'token',
    'secret',
    'auth',
    'clerk',
    'accountnumber',
    'ifsccode',
    'bankdetails',
    'bankdetailsforrefund',
    'idproofnumber',
    'pannumber',
    'aadhaarnumber',
  ];

  /**
   * Recursively redact sensitive values from objects before persisting in audit logs.
   */
  public static redactSensitiveData(data?: Record<string, any>): Record<string, any> | undefined {
    if (!data || typeof data !== 'object') {
      return data;
    }

    if (Array.isArray(data)) {
      return data.map((item) => this.redactSensitiveData(item));
    }

    const redacted: Record<string, any> = {};
    for (const [key, value] of Object.entries(data)) {
      const lowerKey = key.toLowerCase();
      if (this.SENSITIVE_KEYS.some((sensitive) => lowerKey.includes(sensitive))) {
        redacted[key] = '[REDACTED]';
      } else if (value && typeof value === 'object' && !(value instanceof Date) && !(value instanceof Types.ObjectId)) {
        redacted[key] = this.redactSensitiveData(value);
      } else {
        redacted[key] = value;
      }
    }
    return redacted;
  }

  /**
   * Format an audit document into a sanitized DTO.
   */
  public static sanitizeAuditLog(log: any): SanitizedAuditLog {
    return {
      id: log._id.toString(),
      actorId: log.actorId?._id ? log.actorId._id.toString() : log.actorId.toString(),
      activeRole: log.activeRole,
      action: log.action,
      entityType: log.entityType,
      entityId: log.entityId,
      scope: log.scope,
      reason: log.reason,
      before: log.before,
      after: log.after,
      ip: log.ip,
      userAgent: log.userAgent,
      requestId: log.requestId,
      occurredAt: log.occurredAt,
      actor: log.actorId && log.actorId.displayName
        ? {
            id: log.actorId._id.toString(),
            displayName: log.actorId.displayName,
            email: log.actorId.email,
          }
        : undefined,
    };
  }

  /**
   * Record an audit event (append-only, SRS §13.3).
   */
  public static async logEvent(
    input: CreateAuditLogInput,
    session?: ClientSession
  ): Promise<SanitizedAuditLog> {
    const created = await AuditLogModel.create(
      [
        {
          actorId: new Types.ObjectId(input.actorId),
          activeRole: input.activeRole,
          action: input.action.trim(),
          entityType: input.entityType.trim(),
          entityId: input.entityId.trim(),
          scope: input.scope?.trim(),
          reason: input.reason?.trim(),
          before: this.redactSensitiveData(input.before),
          after: this.redactSensitiveData(input.after),
          ip: input.ip?.trim(),
          userAgent: input.userAgent?.trim(),
          requestId: input.requestId?.trim(),
          occurredAt: input.occurredAt || new Date(),
        },
      ],
      session ? { session } : undefined
    );

    const log = Array.isArray(created) ? created[0] : created;
    if (!log?._id) {
      return log as unknown as SanitizedAuditLog;
    }
    return this.sanitizeAuditLog(log);
  }

  /**
   * Safe helper to record audit event without disrupting caller flow.
   */
  public static async recordEvent(input: CreateAuditLogInput): Promise<SanitizedAuditLog | null> {
    try {
      return await this.logEvent(input);
    } catch {
      return null;
    }
  }

  /**
   * Query audit logs within caller's scope (SRS Table 11, Table 20 GET /api/v1/audit-logs).
   */
  public static async queryAuditLogs(
    userContext: UserAuthorizationContext,
    query: AuditLogQueryDto
  ): Promise<AuditLogListResponse> {
    const filter: Record<string, any> = {};

    // Role scoping (SRS Table 11)
    if (userContext.activeRole === ROLE_KEYS.SUPER_ADMIN) {
      // Global platform visibility
    } else if (userContext.activeRole === ROLE_KEYS.PLATFORM_MANAGER) {
      // Assigned city scope
      const assignedCities = userContext.activeRoleAssignment?.scopeIds || [];
      filter.scope = { $in: assignedCities };
    } else if (userContext.activeRole === ROLE_KEYS.HOSTEL_OWNER) {
      // Owned properties scope
      const ownedPropertyIds = userContext.activeRoleAssignment?.scopeIds || [];
      filter.scope = { $in: ownedPropertyIds };
    } else if (userContext.activeRole === ROLE_KEYS.PROPERTY_MANAGER_WARDEN) {
      // Assigned property scope
      const assignedPropIds = userContext.activeRoleAssignment?.scopeIds || [];
      filter.scope = { $in: assignedPropIds };
    } else {
      return {
        logs: [],
        pagination: { total: 0, page: query.page, limit: query.limit, totalPages: 0 },
      };
    }

    if (query.actorId) {
      if (Types.ObjectId.isValid(query.actorId)) {
        filter.actorId = new Types.ObjectId(query.actorId);
      }
    }
    if (query.action) {
      filter.action = query.action;
    }
    if (query.entityType) {
      filter.entityType = query.entityType;
    }
    if (query.entityId) {
      filter.entityId = query.entityId;
    }
    if (query.scope && !filter.scope) {
      filter.scope = query.scope;
    }

    if (query.startDate || query.endDate) {
      filter.occurredAt = {};
      if (query.startDate) filter.occurredAt.$gte = new Date(query.startDate);
      if (query.endDate) filter.occurredAt.$lte = new Date(query.endDate);
    }

    const page = Math.max(1, query.page || 1);
    const limit = Math.min(100, Math.max(1, query.limit || 20));
    const skip = (page - 1) * limit;

    const [logs, total] = await Promise.all([
      AuditLogModel.find(filter)
        .populate('actorId', 'displayName email')
        .sort({ occurredAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      AuditLogModel.countDocuments(filter),
    ]);

    return {
      logs: logs.map(this.sanitizeAuditLog),
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * Get single audit record by ID (SRS Table 20).
   */
  public static async getAuditLogById(
    userContext: UserAuthorizationContext,
    logId: string
  ): Promise<SanitizedAuditLog> {
    if (!Types.ObjectId.isValid(logId)) {
      throw new AuditLogNotFoundError();
    }

    const log = await AuditLogModel.findById(logId)
      .populate('actorId', 'displayName email')
      .lean();

    if (!log) {
      throw new AuditLogNotFoundError();
    }

    // Role-based scope verification
    if (userContext.activeRole === ROLE_KEYS.SUPER_ADMIN) {
      // allowed
    } else if (userContext.activeRole === ROLE_KEYS.PLATFORM_MANAGER) {
      const assignedCities = userContext.activeRoleAssignment?.scopeIds || [];
      if (!log.scope || !isCityInAssignedScope(log.scope, assignedCities)) {
        throw new AuditLogNotFoundError(); // Anti-probing 404
      }
    } else if (userContext.activeRole === ROLE_KEYS.HOSTEL_OWNER) {
      const ownedPropertyIds = userContext.activeRoleAssignment?.scopeIds || [];
      if (!log.scope || !ownedPropertyIds.includes(log.scope)) {
        throw new AuditLogNotFoundError(); // Anti-probing 404
      }
    } else if (userContext.activeRole === ROLE_KEYS.PROPERTY_MANAGER_WARDEN) {
      const assignedPropIds = userContext.activeRoleAssignment?.scopeIds || [];
      if (!log.scope || !assignedPropIds.includes(log.scope)) {
        throw new AuditLogNotFoundError(); // Anti-probing 404
      }
    } else {
      throw new AuditLogNotFoundError();
    }

    return this.sanitizeAuditLog(log);
  }
}
