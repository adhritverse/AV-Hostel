import { Request, Response, NextFunction } from 'express';
import {
  AllocationService,
  AllocationNotFoundError,
  BedAlreadyAllocatedError,
  TenantAlreadyAllocatedError,
  BedUnavailableError,
  InvalidAllocationStateError,
  UnauthorizedAllocationAccessError,
} from '../services/allocation.service';
import {
  CreateAllocationDto,
  TransferAllocationDto,
  EndAllocationDto,
  AllocationQueryDto,
  AllocationIdParamDto,
} from '../validation/allocation.validation';
import { sendSuccess, sendError } from '../../../shared/response';
import { TransactionRequiredError } from '../../../database/transaction';

export class AllocationController {
  /**
   * POST /api/v1/allocations
   * Allocate bed to tenant (SRS Table 23).
   */
  public static async createAllocation(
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

      const dto = (req.validated?.body || req.body) as CreateAllocationDto;
      const allocation = await AllocationService.createAllocation(userContext, dto);

      sendSuccess(
        res,
        {
          message: 'Bed allocated to tenant successfully.',
          allocation,
        },
        201
      );
    } catch (error) {
      if (error instanceof AllocationNotFoundError) {
        sendError(res, 'TENANT_NOT_FOUND', error.message, 404);
        return;
      }

      if (error instanceof BedAlreadyAllocatedError) {
        sendError(res, 'BED_ALREADY_ALLOCATED', error.message, 409);
        return;
      }

      if (error instanceof TenantAlreadyAllocatedError) {
        sendError(res, 'TENANT_ALREADY_ALLOCATED', error.message, 409);
        return;
      }

      if (error instanceof BedUnavailableError) {
        sendError(res, 'BED_UNAVAILABLE', error.message, 400);
        return;
      }

      if (error instanceof UnauthorizedAllocationAccessError) {
        sendError(res, 'FORBIDDEN', error.message, 403);
        return;
      }

      if (error instanceof TransactionRequiredError) {
        sendError(res, 'TRANSACTION_REQUIRED', error.message, 503);
        return;
      }

      next(error);
    }
  }

  /**
   * POST /api/v1/allocations/:id/transfer
   * Transfer bed preserving old allocation history (SRS Table 23).
   */
  public static async transferAllocation(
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

      const params = (req.validated?.params || req.params) as AllocationIdParamDto;
      const allocationId = Array.isArray(params.id) ? params.id[0] : params.id;
      const dto = (req.validated?.body || req.body) as TransferAllocationDto;

      const allocation = await AllocationService.transferAllocation(allocationId, dto, userContext);

      sendSuccess(
        res,
        {
          message: 'Bed transferred successfully.',
          allocation,
        },
        200
      );
    } catch (error) {
      if (error instanceof AllocationNotFoundError) {
        sendError(res, 'ALLOCATION_NOT_FOUND', error.message, 404);
        return;
      }

      if (error instanceof InvalidAllocationStateError) {
        sendError(res, 'INVALID_ALLOCATION_STATE', error.message, 400);
        return;
      }

      if (error instanceof BedAlreadyAllocatedError) {
        sendError(res, 'BED_ALREADY_ALLOCATED', error.message, 409);
        return;
      }

      if (error instanceof BedUnavailableError) {
        sendError(res, 'BED_UNAVAILABLE', error.message, 400);
        return;
      }

      if (error instanceof UnauthorizedAllocationAccessError) {
        sendError(res, 'FORBIDDEN', error.message, 403);
        return;
      }

      if (error instanceof TransactionRequiredError) {
        sendError(res, 'TRANSACTION_REQUIRED', error.message, 503);
        return;
      }

      next(error);
    }
  }

  /**
   * POST /api/v1/allocations/:id/end
   * End / complete active allocation and release bed.
   */
  public static async endAllocation(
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

      const params = (req.validated?.params || req.params) as AllocationIdParamDto;
      const allocationId = Array.isArray(params.id) ? params.id[0] : params.id;
      const dto = (req.validated?.body || req.body) as EndAllocationDto;

      const allocation = await AllocationService.endAllocation(allocationId, dto, userContext);

      sendSuccess(
        res,
        {
          message: 'Allocation ended and bed released successfully.',
          allocation,
        },
        200
      );
    } catch (error) {
      if (error instanceof AllocationNotFoundError) {
        sendError(res, 'ALLOCATION_NOT_FOUND', error.message, 404);
        return;
      }

      if (error instanceof InvalidAllocationStateError) {
        sendError(res, 'INVALID_ALLOCATION_STATE', error.message, 400);
        return;
      }

      if (error instanceof UnauthorizedAllocationAccessError) {
        sendError(res, 'FORBIDDEN', error.message, 403);
        return;
      }

      if (error instanceof TransactionRequiredError) {
        sendError(res, 'TRANSACTION_REQUIRED', error.message, 503);
        return;
      }

      next(error);
    }
  }

  /**
   * GET /api/v1/allocations
   * List allocations visible within caller's authorized scope (SRS Table 11, Table 23).
   */
  public static async listAllocations(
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

      const query = (req.validated?.query || req.query) as AllocationQueryDto;
      const result = await AllocationService.listAllocations(userContext, query);

      sendSuccess(res, result.allocations, 200, {
        pagination: result.pagination,
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /api/v1/allocations/:id
   * Retrieve single allocation detail with anti-probing 404 (SRS Table 23).
   */
  public static async getAllocationById(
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

      const params = (req.validated?.params || req.params) as AllocationIdParamDto;
      const allocationId = Array.isArray(params.id) ? params.id[0] : params.id;

      const allocation = await AllocationService.getAllocationById(allocationId, userContext);
      sendSuccess(res, allocation, 200);
    } catch (error) {
      if (error instanceof AllocationNotFoundError) {
        sendError(res, 'ALLOCATION_NOT_FOUND', error.message, 404);
        return;
      }

      next(error);
    }
  }
}
