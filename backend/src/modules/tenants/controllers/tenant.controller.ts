import { Request, Response, NextFunction } from 'express';
import {
  TenantService,
  TenantNotFoundError,
  IneligiblePropertyError,
  InvalidBookingAssociationError,
  DuplicateTenantError,
  UnauthorizedTenantAccessError,
} from '../services/tenant.service';
import {
  CreateTenantDto,
  UpdateTenantDto,
  TenantQueryDto,
  TenantIdParamDto,
} from '../validation/tenant.validation';
import { sendSuccess, sendError } from '../../../shared/response';

export class TenantController {
  /**
   * POST /api/v1/tenants
   * Create a tenant record (SRS Table 23).
   */
  public static async createTenant(
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> {
    try {
      const userContext = req.userContext;
      if (!userContext) {
        sendError(res, 'UNAUTHORIZED', 'Authentication context required.', 401);
        return;
      }

      const dto = (req.validated?.body || req.body) as CreateTenantDto;
      const tenant = await TenantService.createTenant(userContext, dto);

      sendSuccess(
        res,
        {
          message: tenant.accountLinked
            ? 'Tenant record created and linked to existing AV Hostel account.'
            : 'Tenant record created. Account invitation generated.',
          tenant,
          accountLinked: tenant.accountLinked,
          invitationStatus: tenant.invitationStatus,
        },
        201
      );
    } catch (error) {
      if (error instanceof IneligiblePropertyError) {
        sendError(res, 'INELIGIBLE_PROPERTY', error.message, 400);
        return;
      }

      if (error instanceof InvalidBookingAssociationError) {
        sendError(res, 'INVALID_BOOKING_ASSOCIATION', error.message, 400);
        return;
      }

      if (error instanceof DuplicateTenantError) {
        sendError(res, 'DUPLICATE_TENANT', error.message, 409);
        return;
      }

      if (error instanceof UnauthorizedTenantAccessError) {
        sendError(res, 'FORBIDDEN', error.message, 403);
        return;
      }

      next(error);
    }
  }

  /**
   * GET /api/v1/tenants
   * List tenants visible within caller's authorized scope (SRS Table 11, Table 23).
   */
  public static async listTenants(
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> {
    try {
      const userContext = req.userContext;
      if (!userContext) {
        sendError(res, 'UNAUTHORIZED', 'Authentication context required.', 401);
        return;
      }

      const query = (req.validated?.query || req.query) as TenantQueryDto;
      const result = await TenantService.listTenants(userContext, query);

      sendSuccess(res, result.tenants, 200, {
        pagination: result.pagination,
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /api/v1/tenants/:id
   * Retrieve single tenant detail with anti-probing 404 (SRS Table 23).
   */
  public static async getTenantById(
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> {
    try {
      const userContext = req.userContext;
      if (!userContext) {
        sendError(res, 'UNAUTHORIZED', 'Authentication context required.', 401);
        return;
      }

      const params = (req.validated?.params || req.params) as TenantIdParamDto;
      const tenantId = Array.isArray(params.id) ? params.id[0] : params.id;

      const tenant = await TenantService.getTenantById(tenantId, userContext);
      sendSuccess(res, tenant, 200);
    } catch (error) {
      if (error instanceof TenantNotFoundError) {
        sendError(res, 'TENANT_NOT_FOUND', error.message, 404);
        return;
      }

      next(error);
    }
  }

  /**
   * PATCH /api/v1/tenants/:id
   * Update tenant record (SRS Table 23).
   */
  public static async updateTenant(
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> {
    try {
      const userContext = req.userContext;
      if (!userContext) {
        sendError(res, 'UNAUTHORIZED', 'Authentication context required.', 401);
        return;
      }

      const params = (req.validated?.params || req.params) as TenantIdParamDto;
      const tenantId = Array.isArray(params.id) ? params.id[0] : params.id;
      const dto = (req.validated?.body || req.body) as UpdateTenantDto;

      const tenant = await TenantService.updateTenant(tenantId, dto, userContext);

      sendSuccess(
        res,
        {
          message: 'Tenant record updated successfully.',
          tenant,
        },
        200
      );
    } catch (error) {
      if (error instanceof TenantNotFoundError) {
        sendError(res, 'TENANT_NOT_FOUND', error.message, 404);
        return;
      }

      if (error instanceof UnauthorizedTenantAccessError) {
        sendError(res, 'FORBIDDEN', error.message, 403);
        return;
      }

      next(error);
    }
  }

  /**
   * GET /api/v1/tenants/my-stay
   * Retrieve the authenticated student's tenancy stay, room/bed allocation, invoices, and notices.
   */
  public static async getMyStay(
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> {
    try {
      const userContext = req.userContext;
      if (!userContext) {
        sendError(res, 'UNAUTHORIZED', 'Authentication context required.', 401);
        return;
      }

      const myStay = await TenantService.getMyStay(userContext);
      sendSuccess(res, myStay, 200);
    } catch (error) {
      if (error instanceof UnauthorizedTenantAccessError) {
        sendError(res, 'FORBIDDEN', error.message, 403);
        return;
      }

      next(error);
    }
  }
}
