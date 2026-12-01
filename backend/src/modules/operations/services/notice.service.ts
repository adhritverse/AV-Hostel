import { Types } from 'mongoose';
import {
  NoticeModel,
  INotice,
} from '../../../database/models/operations/Notice';
import { PropertyModel } from '../../../database/models/properties/Property';
import { TenantModel } from '../../../database/models/tenants/Tenant';
import { UserAuthorizationContext, ROLE_KEYS } from '../../../authorization/types';
import { CloudinaryLifecycleService } from '../../../services/cloudinary-lifecycle.service';
import {
  SanitizedNotice,
  NoticeListResponse,
  CreateNoticeDto,
  UpdateNoticeDto,
  NoticeQueryDto,
} from '../types/notice.types';

export class NoticeNotFoundError extends Error {
  constructor(message = 'Notice record not found.') {
    super(message);
    this.name = 'NoticeNotFoundError';
  }
}

export class UnauthorizedNoticeActionError extends Error {
  constructor(message = 'You are not authorized to perform this action on notices.') {
    super(message);
    this.name = 'UnauthorizedNoticeActionError';
  }
}

export class NoticeService {
  /**
   * Format a notice document into a sanitized DTO.
   */
  public static sanitizeNotice(notice: any): SanitizedNotice {
    return {
      id: notice._id.toString(),
      propertyId: notice.propertyId.toString(),
      title: notice.title,
      body: notice.body,
      audience: notice.audience,
      priority: notice.priority,
      status: notice.status,
      publishedAt: notice.publishedAt,
      expiresAt: notice.expiresAt,
      createdBy: notice.createdBy.toString(),
      updatedBy: notice.updatedBy ? notice.updatedBy.toString() : undefined,
      createdAt: notice.createdAt,
      updatedAt: notice.updatedAt,
    };
  }

  /**
   * Check whether user has access to a property.
   */
  private static async canAccessProperty(
    userContext: UserAuthorizationContext,
    propertyId: Types.ObjectId
  ): Promise<boolean> {
    if (userContext.activeRole === ROLE_KEYS.SUPER_ADMIN) {
      return true;
    }

    if (userContext.activeRole === ROLE_KEYS.HOSTEL_OWNER) {
      const property = await PropertyModel.findOne({
        _id: propertyId,
        ownerId: new Types.ObjectId(userContext.internalUserId),
        isDeleted: { $ne: true },
      }).lean();
      return !!property;
    }

    if (userContext.activeRole === ROLE_KEYS.PROPERTY_MANAGER_WARDEN) {
      const assignedProps = userContext.activeRoleAssignment?.scopeIds || [];
      return assignedProps.some((id: string) => id === propertyId.toString());
    }

    if (userContext.activeRole === ROLE_KEYS.STUDENT_TENANT) {
      const tenant = await TenantModel.findOne({
        userId: new Types.ObjectId(userContext.internalUserId),
        propertyId,
        isDeleted: { $ne: true },
      }).lean();
      return !!tenant;
    }

    return false;
  }

  /**
   * Create a new notice (SRS §7.6 Table 23 POST /api/v1/notices).
   */
  public static async createNotice(
    userContext: UserAuthorizationContext,
    dto: CreateNoticeDto
  ): Promise<SanitizedNotice> {
    if (!Types.ObjectId.isValid(dto.propertyId)) {
      throw new Error('Invalid Property ID format.');
    }

    const propObjId = new Types.ObjectId(dto.propertyId);

    // Verify property existence and user management permissions
    const property = await PropertyModel.findOne({
      _id: propObjId,
      isDeleted: { $ne: true },
    }).lean();

    if (!property) {
      throw new NoticeNotFoundError('Property not found.');
    }

    // Role verification: Student cannot create notices
    if (userContext.activeRole === ROLE_KEYS.STUDENT_TENANT) {
      throw new UnauthorizedNoticeActionError('Residents are not authorized to publish notices.');
    }

    // Verify scope
    const hasAccess = await this.canAccessProperty(userContext, propObjId);
    if (!hasAccess) {
      throw new NoticeNotFoundError('Notice not found.'); // Anti-enumeration
    }

    const notice = await NoticeModel.create({
      propertyId: propObjId,
      title: dto.title.trim(),
      body: dto.body.trim(),
      audience: dto.audience || 'all',
      priority: dto.priority || 'standard',
      status: dto.status || 'published',
      publishedAt: dto.publishedAt ? new Date(dto.publishedAt) : new Date(),
      expiresAt: dto.expiresAt ? new Date(dto.expiresAt) : undefined,
      createdBy: new Types.ObjectId(userContext.internalUserId),
    });

    return this.sanitizeNotice(notice);
  }

  /**
   * List notices visible within caller's scope (SRS Table 23 GET /api/v1/notices).
   */
  public static async listNotices(
    userContext: UserAuthorizationContext,
    query: NoticeQueryDto
  ): Promise<NoticeListResponse> {
    const filter: Record<string, any> = { isDeleted: { $ne: true } };

    // Property scoping
    if (query.propertyId) {
      if (!Types.ObjectId.isValid(query.propertyId)) {
        throw new Error('Invalid Property ID format.');
      }
      const propObjId = new Types.ObjectId(query.propertyId);
      const hasAccess = await this.canAccessProperty(userContext, propObjId);
      if (!hasAccess) {
        return {
          notices: [],
          pagination: { total: 0, page: query.page, limit: query.limit, totalPages: 0 },
        };
      }
      filter.propertyId = propObjId;
    } else {
      // Unspecified propertyId: scope by role
      if (userContext.activeRole === ROLE_KEYS.SUPER_ADMIN) {
        // all
      } else if (userContext.activeRole === ROLE_KEYS.HOSTEL_OWNER) {
        const properties = await PropertyModel.find({
          ownerId: new Types.ObjectId(userContext.internalUserId),
          isDeleted: { $ne: true },
        })
          .select('_id')
          .lean();
        filter.propertyId = { $in: properties.map((p) => p._id) };
      } else if (userContext.activeRole === ROLE_KEYS.PROPERTY_MANAGER_WARDEN) {
        const assignedProps = userContext.activeRoleAssignment?.scopeIds || [];
        filter.propertyId = { $in: assignedProps.map((p: string) => new Types.ObjectId(p)) };
      } else if (userContext.activeRole === ROLE_KEYS.STUDENT_TENANT) {
        const tenancies = await TenantModel.find({
          userId: new Types.ObjectId(userContext.internalUserId),
          isDeleted: { $ne: true },
        })
          .select('propertyId')
          .lean();
        filter.propertyId = { $in: tenancies.map((t: any) => t.propertyId) };
      } else {
        return {
          notices: [],
          pagination: { total: 0, page: query.page, limit: query.limit, totalPages: 0 },
        };
      }
    }

    // Role-based audience filtering
    if (userContext.activeRole === ROLE_KEYS.STUDENT_TENANT) {
      // Resident can only view notices intended for 'all', 'students', or 'residents'
      filter.audience = { $in: ['all', 'students', 'residents'] };
      filter.status = 'published';
      filter.publishedAt = { $lte: new Date() };
      filter.$or = [{ expiresAt: { $exists: false } }, { expiresAt: null }, { expiresAt: { $gt: new Date() } }];
    } else {
      if (query.audience) {
        filter.audience = query.audience;
      }
      if (query.status) {
        filter.status = query.status;
      }
    }

    const page = Math.max(1, query.page || 1);
    const limit = Math.min(100, Math.max(1, query.limit || 20));
    const skip = (page - 1) * limit;

    const [notices, total] = await Promise.all([
      NoticeModel.find(filter).sort({ publishedAt: -1, createdAt: -1 }).skip(skip).limit(limit).lean(),
      NoticeModel.countDocuments(filter),
    ]);

    return {
      notices: notices.map(this.sanitizeNotice),
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * Get single notice by ID (SRS §5.3, Table 23 GET /api/v1/notices/:id).
   */
  public static async getNoticeById(
    userContext: UserAuthorizationContext,
    noticeId: string
  ): Promise<SanitizedNotice> {
    if (!Types.ObjectId.isValid(noticeId)) {
      throw new NoticeNotFoundError();
    }

    const notice = await NoticeModel.findOne({
      _id: new Types.ObjectId(noticeId),
      isDeleted: { $ne: true },
    }).lean();

    if (!notice) {
      throw new NoticeNotFoundError();
    }

    const hasAccess = await this.canAccessProperty(userContext, notice.propertyId);
    if (!hasAccess) {
      throw new NoticeNotFoundError(); // Anti-enumeration 404
    }

    if (userContext.activeRole === ROLE_KEYS.STUDENT_TENANT) {
      if (notice.audience === 'staff' || notice.status !== 'published') {
        throw new NoticeNotFoundError();
      }
      if (notice.expiresAt && notice.expiresAt < new Date()) {
        throw new NoticeNotFoundError();
      }
    }

    return this.sanitizeNotice(notice);
  }

  /**
   * Update notice by ID (SRS Table 23 PATCH /api/v1/notices/:id).
   */
  public static async updateNotice(
    userContext: UserAuthorizationContext,
    noticeId: string,
    dto: UpdateNoticeDto
  ): Promise<SanitizedNotice> {
    if (!Types.ObjectId.isValid(noticeId)) {
      throw new NoticeNotFoundError();
    }

    const notice = await NoticeModel.findOne({
      _id: new Types.ObjectId(noticeId),
      isDeleted: { $ne: true },
    });

    if (!notice) {
      throw new NoticeNotFoundError();
    }

    // Role check: Student cannot update notices
    if (userContext.activeRole === ROLE_KEYS.STUDENT_TENANT) {
      throw new UnauthorizedNoticeActionError('Residents are not authorized to update notices.');
    }

    const hasAccess = await this.canAccessProperty(userContext, notice.propertyId);
    if (!hasAccess) {
      throw new NoticeNotFoundError(); // Anti-enumeration 404
    }

    if (dto.title !== undefined) notice.title = dto.title.trim();
    if (dto.body !== undefined) notice.body = dto.body.trim();
    if (dto.audience !== undefined) notice.audience = dto.audience;
    if (dto.priority !== undefined) notice.priority = dto.priority;
    if (dto.status !== undefined) notice.status = dto.status;
    if (dto.expiresAt !== undefined) {
      notice.expiresAt = dto.expiresAt ? new Date(dto.expiresAt) : undefined;
    }
    notice.updatedBy = new Types.ObjectId(userContext.internalUserId);

    await notice.save();

    return this.sanitizeNotice(notice);
  }

  /**
   * Delete notice by ID (Soft delete, SRS §7.6 Table 23 DELETE /api/v1/notices/:id).
   */
  public static async deleteNotice(
    userContext: UserAuthorizationContext,
    noticeId: string
  ): Promise<void> {
    if (!Types.ObjectId.isValid(noticeId)) {
      throw new NoticeNotFoundError();
    }

    const notice = await NoticeModel.findOne({
      _id: new Types.ObjectId(noticeId),
      isDeleted: { $ne: true },
    });

    if (!notice) {
      throw new NoticeNotFoundError();
    }

    if (userContext.activeRole === ROLE_KEYS.STUDENT_TENANT) {
      throw new UnauthorizedNoticeActionError('Residents are not authorized to delete notices.');
    }

    const hasAccess = await this.canAccessProperty(userContext, notice.propertyId);
    if (!hasAccess) {
      throw new NoticeNotFoundError(); // Anti-enumeration 404
    }

    notice.isDeleted = true;
    notice.deletedAt = new Date();
    notice.deletedBy = new Types.ObjectId(userContext.internalUserId);
    await notice.save();

    if (notice.attachments && notice.attachments.length > 0) {
      const assets = notice.attachments
        .filter((a) => Boolean(a.assetId))
        .map((a) => ({
          publicId: a.assetId as string,
          resourceType: 'image' as const,
          deliveryType: 'public' as const,
          entityType: 'notice',
          entityId: notice._id.toString(),
          reason: 'notice_deleted',
          requestedBy: userContext.internalUserId,
        }));
      if (assets.length > 0) {
        await CloudinaryLifecycleService.enqueueAssetCleanup(assets);
      }
    }
  }
}
