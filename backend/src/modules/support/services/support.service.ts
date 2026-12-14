import { Types } from 'mongoose';
import {
  SupportTicketModel,
  ISupportTicket,
  SupportTicketStatus,
} from '../../../database/models/support/SupportTicket';
import { PropertyModel } from '../../../database/models/properties/Property';
import { CityModel } from '../../../database/models/cities/City';
import { UserAuthorizationContext, ROLE_KEYS } from '../../../authorization/types';
import {
  SanitizedSupportTicket,
  SupportTicketListResponse,
  CreateSupportTicketDto,
  UpdateSupportTicketDto,
  SupportTicketQueryDto,
} from '../types/support.types';

export class SupportTicketNotFoundError extends Error {
  constructor(message = 'Support ticket not found.') {
    super(message);
    this.name = 'SupportTicketNotFoundError';
  }
}

export class UnauthorizedSupportActionError extends Error {
  constructor(message = 'You are not authorized to perform this action on support tickets.') {
    super(message);
    this.name = 'UnauthorizedSupportActionError';
  }
}

export class SupportService {
  /**
   * Format a support ticket document into a sanitized DTO.
   */
  public static sanitizeSupportTicket(ticket: any, includeInternalNotes = false): SanitizedSupportTicket {
    return {
      id: ticket._id.toString(),
      ticketNumber: ticket.ticketNumber,
      createdBy: ticket.createdBy?._id ? ticket.createdBy._id.toString() : ticket.createdBy.toString(),
      subject: ticket.subject,
      description: ticket.description,
      category: ticket.category,
      priority: ticket.priority,
      status: ticket.status,
      assignedTo: ticket.assignedTo?._id
        ? ticket.assignedTo._id.toString()
        : ticket.assignedTo
        ? ticket.assignedTo.toString()
        : undefined,
      scope: ticket.scope,
      resolutionNotes: ticket.resolutionNotes,
      ...(includeInternalNotes ? { internalNotes: ticket.internalNotes } : {}),
      resolvedAt: ticket.resolvedAt,
      resolvedBy: ticket.resolvedBy ? ticket.resolvedBy.toString() : undefined,
      creator: ticket.createdBy && ticket.createdBy.displayName
        ? {
            id: ticket.createdBy._id.toString(),
            displayName: ticket.createdBy.displayName,
            email: ticket.createdBy.email,
          }
        : undefined,
      assignee: ticket.assignedTo && ticket.assignedTo.displayName
        ? {
            id: ticket.assignedTo._id.toString(),
            displayName: ticket.assignedTo.displayName,
            email: ticket.assignedTo.email,
          }
        : undefined,
      createdAt: ticket.createdAt,
      updatedAt: ticket.updatedAt,
    };
  }

  /**
   * Generate ticket number (SPT-YYYYMM-XXXX).
   */
  private static generateTicketNumber(): string {
    const now = new Date();
    const yearMonth = now.toISOString().slice(0, 7).replace('-', '');
    const randomSuffix = Math.floor(1000 + Math.random() * 9000).toString();
    const timestampMillis = Date.now().toString().slice(-4);
    return `SPT-${yearMonth}-${timestampMillis}${randomSuffix}`;
  }

  /**
   * Create a new support ticket (SRS Table 8, Table 14).
   */
  public static async createTicket(
    userContext: UserAuthorizationContext,
    dto: CreateSupportTicketDto
  ): Promise<SanitizedSupportTicket> {
    const ticketNumber = this.generateTicketNumber();

    const ticket = await SupportTicketModel.create({
      ticketNumber,
      createdBy: new Types.ObjectId(userContext.internalUserId),
      subject: dto.subject.trim(),
      description: dto.description.trim(),
      category: dto.category,
      priority: dto.priority || 'medium',
      status: 'open',
      scope: dto.scope?.trim(),
      isDeleted: false,
    });

    return this.sanitizeSupportTicket(ticket);
  }

  /**
   * List support tickets within caller's scope (SRS Table 14).
   */
  public static async listTickets(
    userContext: UserAuthorizationContext,
    query: SupportTicketQueryDto
  ): Promise<SupportTicketListResponse> {
    const filter: Record<string, any> = { isDeleted: { $ne: true } };

    // Role-based scope filtering
    if (userContext.activeRole === ROLE_KEYS.SUPER_ADMIN) {
      // Global platform visibility
    } else if (userContext.activeRole === ROLE_KEYS.PLATFORM_MANAGER) {
      // Assigned scope: city or property
      const scopeType = userContext.activeRoleAssignment?.scopeType;
      const scopeIds = userContext.activeRoleAssignment?.scopeIds || [];

      if (scopeType === 'assigned_property' && scopeIds.length > 0) {
        // Look up city values from assigned properties to match ticket scope
        const propertyObjectIds = scopeIds
          .filter((id) => Types.ObjectId.isValid(id))
          .map((id) => new Types.ObjectId(id));
        const props = await PropertyModel.find({
          _id: { $in: propertyObjectIds },
          isDeleted: { $ne: true },
        }).select('city').lean();
        const citiesFromProps = [...new Set(props.map((p) => p.city).filter(Boolean))];
        filter.$or = [
          { scope: { $in: citiesFromProps } },
          { scope: { $in: scopeIds } }, // tickets scoped directly by property ID
          { createdBy: new Types.ObjectId(userContext.internalUserId) },
        ];
      } else {
        // assigned_city scope: expand scopeIds to match both city ID and canonical city name
        const cityObjectIds = scopeIds
          .filter((id) => Types.ObjectId.isValid(id))
          .map((id) => new Types.ObjectId(id));
        const matchedCities = await CityModel.find({ _id: { $in: cityObjectIds } }).select('name').lean();
        const cityNames = matchedCities.map((c) => c.name);
        const allAllowedScopes = Array.from(new Set([...scopeIds, ...cityNames]));

        filter.$or = [
          { scope: { $in: allAllowedScopes } },
          { createdBy: new Types.ObjectId(userContext.internalUserId) },
        ];
      }
    } else {
      // Regular users (Student, Owner, PM): see only own tickets
      filter.createdBy = new Types.ObjectId(userContext.internalUserId);
    }

    if (query.status) {
      filter.status = query.status;
    }
    if (query.category) {
      filter.category = query.category;
    }
    if (query.priority) {
      filter.priority = query.priority;
    }
    if (query.assignedTo) {
      if (Types.ObjectId.isValid(query.assignedTo)) {
        filter.assignedTo = new Types.ObjectId(query.assignedTo);
      }
    }
    if (query.scope) {
      filter.scope = query.scope;
    }

    const page = Math.max(1, query.page || 1);
    const limit = Math.min(100, Math.max(1, query.limit || 20));
    const skip = (page - 1) * limit;

    const [tickets, total] = await Promise.all([
      SupportTicketModel.find(filter)
        .populate('createdBy', 'displayName email')
        .populate('assignedTo', 'displayName email')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      SupportTicketModel.countDocuments(filter),
    ]);

    return {
      tickets: tickets.map((t) =>
        this.sanitizeSupportTicket(t, userContext.activeRole !== ROLE_KEYS.STUDENT_TENANT)
      ),
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * Get single ticket by ID.
   */
  public static async getTicketById(
    userContext: UserAuthorizationContext,
    ticketId: string
  ): Promise<SanitizedSupportTicket> {
    if (!Types.ObjectId.isValid(ticketId)) {
      throw new SupportTicketNotFoundError();
    }

    const ticket = await SupportTicketModel.findOne({
      _id: new Types.ObjectId(ticketId),
      isDeleted: { $ne: true },
    })
      .populate('createdBy', 'displayName email')
      .populate('assignedTo', 'displayName email')
      .lean();

    if (!ticket) {
      throw new SupportTicketNotFoundError();
    }

    // Authorization check
    if (userContext.activeRole === ROLE_KEYS.SUPER_ADMIN) {
      // allowed
    } else if (userContext.activeRole === ROLE_KEYS.PLATFORM_MANAGER) {
      const scopeType = userContext.activeRoleAssignment?.scopeType;
      const scopeIds = userContext.activeRoleAssignment?.scopeIds || [];
      let allowedScopes: string[] = [...scopeIds];

      if (scopeType === 'assigned_property' && scopeIds.length > 0) {
        const propertyObjectIds = scopeIds
          .filter((id) => Types.ObjectId.isValid(id))
          .map((id) => new Types.ObjectId(id));
        const props = await PropertyModel.find({
          _id: { $in: propertyObjectIds },
          isDeleted: { $ne: true },
        }).select('city').lean();
        const citiesFromProps = props.map((p) => p.city).filter(Boolean);
        allowedScopes = [...scopeIds, ...citiesFromProps];
      } else {
        const cityObjectIds = scopeIds
          .filter((id) => Types.ObjectId.isValid(id))
          .map((id) => new Types.ObjectId(id));
        const matchedCities = await CityModel.find({ _id: { $in: cityObjectIds } }).select('name').lean();
        const cityNames = matchedCities.map((c) => c.name);
        allowedScopes = Array.from(new Set([...scopeIds, ...cityNames]));
      }

      const hasAccess =
        (ticket.scope && allowedScopes.includes(ticket.scope)) ||
        ticket.createdBy.toString() === userContext.internalUserId;
      if (!hasAccess) {
        throw new SupportTicketNotFoundError(); // Anti-probing 404
      }
    } else {
      if ((ticket.createdBy as any)._id?.toString() !== userContext.internalUserId &&
          ticket.createdBy.toString() !== userContext.internalUserId) {
        throw new SupportTicketNotFoundError(); // Anti-probing 404
      }
    }

    return this.sanitizeSupportTicket(ticket, userContext.activeRole !== ROLE_KEYS.STUDENT_TENANT);
  }

  /**
   * Update support ticket (SRS Table 14).
   */
  public static async updateTicket(
    userContext: UserAuthorizationContext,
    ticketId: string,
    dto: UpdateSupportTicketDto
  ): Promise<SanitizedSupportTicket> {
    if (!Types.ObjectId.isValid(ticketId)) {
      throw new SupportTicketNotFoundError();
    }

    const ticket = await SupportTicketModel.findOne({
      _id: new Types.ObjectId(ticketId),
      isDeleted: { $ne: true },
    });

    if (!ticket) {
      throw new SupportTicketNotFoundError();
    }

    const isPlatformStaff =
      userContext.activeRole === ROLE_KEYS.SUPER_ADMIN ||
      userContext.activeRole === ROLE_KEYS.PLATFORM_MANAGER;

    if (!isPlatformStaff) {
      // Regular user: can only cancel their own open ticket
      if (ticket.createdBy.toString() !== userContext.internalUserId) {
        throw new SupportTicketNotFoundError(); // Anti-probing 404
      }
      if (dto.status !== 'cancelled' || ticket.status !== 'open') {
        throw new UnauthorizedSupportActionError(
          'Users can only cancel their own open support tickets.'
        );
      }
      ticket.status = 'cancelled';
    } else {
      // Platform Staff: can manage status, assign, notes
      if (userContext.activeRole === ROLE_KEYS.PLATFORM_MANAGER) {
        const scopeType = userContext.activeRoleAssignment?.scopeType;
        const scopeIds = userContext.activeRoleAssignment?.scopeIds || [];
        let allowedScopes: string[] = [...scopeIds];

        if (scopeType === 'assigned_property' && scopeIds.length > 0) {
          const propertyObjectIds = scopeIds
            .filter((id) => Types.ObjectId.isValid(id))
            .map((id) => new Types.ObjectId(id));
          const props = await PropertyModel.find({
            _id: { $in: propertyObjectIds },
            isDeleted: { $ne: true },
          }).select('city').lean();
          const citiesFromProps = props.map((p) => p.city).filter(Boolean);
          allowedScopes = [...scopeIds, ...citiesFromProps];
        }

        if (ticket.scope && !allowedScopes.includes(ticket.scope)) {
          throw new SupportTicketNotFoundError(); // Anti-probing 404
        }
      }

      if (dto.status) {
        ticket.status = dto.status;
        if (dto.status === 'resolved' || dto.status === 'closed') {
          ticket.resolvedAt = new Date();
          ticket.resolvedBy = new Types.ObjectId(userContext.internalUserId);
        }
      }

      if (dto.priority) {
        ticket.priority = dto.priority;
      }

      if (dto.assignedTo) {
        ticket.assignedTo = new Types.ObjectId(dto.assignedTo);
      }

      if (dto.resolutionNotes) {
        ticket.resolutionNotes = dto.resolutionNotes.trim();
      }

      if (dto.internalNotes) {
        ticket.internalNotes = dto.internalNotes.trim();
      }
    }

    await ticket.save();

    return this.sanitizeSupportTicket(ticket, userContext.activeRole !== ROLE_KEYS.STUDENT_TENANT);
  }
}
