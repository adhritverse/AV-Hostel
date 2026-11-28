import { Request, Response, NextFunction } from 'express';
import {
  ServicesService,
  PropertyServicesError,
} from '../services/services.service';
import {
  CreateHousekeepingTaskDto,
  UpdateHousekeepingTaskDto,
  QueryHousekeepingTasksDto,
  UpdateFoodConfigDto,
  CreateLaundryRequestDto,
  UpdateLaundryStatusDto,
  QueryLaundryRequestsDto,
} from '../validation/services.validation';
import { sendSuccess, sendError } from '../../../shared/response';

export class ServicesController {
  // Housekeeping
  public static async createHousekeepingTask(req: Request, res: Response, next: NextFunction) {
    try {
      const userContext = req.userContext;
      if (!userContext) {
        sendError(res, 'UNAUTHORIZED', 'Authentication context required.', 401);
        return;
      }
      const dto = (req.validated?.body || req.body) as CreateHousekeepingTaskDto;
      const task = await ServicesService.createHousekeepingTask(userContext, dto);
      sendSuccess(res, { message: 'Housekeeping task scheduled.', task }, 201);
    } catch (err: any) {
      if (err instanceof PropertyServicesError) {
        sendError(res, 'SERVICES_ERROR', err.message, err.statusCode);
        return;
      }
      next(err);
    }
  }

  public static async listHousekeepingTasks(req: Request, res: Response, next: NextFunction) {
    try {
      const userContext = req.userContext;
      if (!userContext) {
        sendError(res, 'UNAUTHORIZED', 'Authentication context required.', 401);
        return;
      }
      const query = (req.validated?.query || req.query) as QueryHousekeepingTasksDto;
      const result = await ServicesService.listHousekeepingTasks(userContext, query);
      sendSuccess(res, result.tasks, 200, { pagination: result.pagination });
    } catch (err: any) {
      if (err instanceof PropertyServicesError) {
        sendError(res, 'SERVICES_ERROR', err.message, err.statusCode);
        return;
      }
      next(err);
    }
  }

  public static async updateHousekeepingTask(req: Request, res: Response, next: NextFunction) {
    try {
      const userContext = req.userContext;
      if (!userContext) {
        sendError(res, 'UNAUTHORIZED', 'Authentication context required.', 401);
        return;
      }
      const id = String(req.params.id);
      const dto = (req.validated?.body || req.body) as UpdateHousekeepingTaskDto;
      const task = await ServicesService.updateHousekeepingTask(userContext, id, dto);
      sendSuccess(res, { message: 'Task updated.', task }, 200);
    } catch (err: any) {
      if (err instanceof PropertyServicesError) {
        sendError(res, 'SERVICES_ERROR', err.message, err.statusCode);
        return;
      }
      next(err);
    }
  }

  // Food Config
  public static async getFoodConfig(req: Request, res: Response, next: NextFunction) {
    try {
      const userContext = req.userContext;
      if (!userContext) {
        sendError(res, 'UNAUTHORIZED', 'Authentication context required.', 401);
        return;
      }
      const propertyId = String(req.params.propertyId);
      const config = await ServicesService.getFoodConfig(userContext, propertyId);
      sendSuccess(res, { config }, 200);
    } catch (err: any) {
      if (err instanceof PropertyServicesError) {
        sendError(res, 'SERVICES_ERROR', err.message, err.statusCode);
        return;
      }
      next(err);
    }
  }

  public static async updateFoodConfig(req: Request, res: Response, next: NextFunction) {
    try {
      const userContext = req.userContext;
      if (!userContext) {
        sendError(res, 'UNAUTHORIZED', 'Authentication context required.', 401);
        return;
      }
      const propertyId = String(req.params.propertyId);
      const dto = (req.validated?.body || req.body) as UpdateFoodConfigDto;
      const config = await ServicesService.updateFoodConfig(userContext, propertyId, dto);
      sendSuccess(res, { message: 'Food service configuration updated.', config }, 200);
    } catch (err: any) {
      if (err instanceof PropertyServicesError) {
        sendError(res, 'SERVICES_ERROR', err.message, err.statusCode);
        return;
      }
      next(err);
    }
  }

  // Laundry
  public static async createLaundryRequest(req: Request, res: Response, next: NextFunction) {
    try {
      const userContext = req.userContext;
      if (!userContext) {
        sendError(res, 'UNAUTHORIZED', 'Authentication context required.', 401);
        return;
      }
      const dto = (req.validated?.body || req.body) as CreateLaundryRequestDto;
      const request = await ServicesService.createLaundryRequest(userContext, dto);
      sendSuccess(res, { message: 'Laundry request logged.', request }, 201);
    } catch (err: any) {
      if (err instanceof PropertyServicesError) {
        sendError(res, 'SERVICES_ERROR', err.message, err.statusCode);
        return;
      }
      next(err);
    }
  }

  public static async listLaundryRequests(req: Request, res: Response, next: NextFunction) {
    try {
      const userContext = req.userContext;
      if (!userContext) {
        sendError(res, 'UNAUTHORIZED', 'Authentication context required.', 401);
        return;
      }
      const query = (req.validated?.query || req.query) as QueryLaundryRequestsDto;
      const result = await ServicesService.listLaundryRequests(userContext, query);
      sendSuccess(res, result.requests, 200, { pagination: result.pagination });
    } catch (err: any) {
      if (err instanceof PropertyServicesError) {
        sendError(res, 'SERVICES_ERROR', err.message, err.statusCode);
        return;
      }
      next(err);
    }
  }

  public static async updateLaundryStatus(req: Request, res: Response, next: NextFunction) {
    try {
      const userContext = req.userContext;
      if (!userContext) {
        sendError(res, 'UNAUTHORIZED', 'Authentication context required.', 401);
        return;
      }
      const id = String(req.params.id);
      const dto = (req.validated?.body || req.body) as UpdateLaundryStatusDto;
      const request = await ServicesService.updateLaundryStatus(userContext, id, dto);
      sendSuccess(res, { message: 'Laundry status updated.', request }, 200);
    } catch (err: any) {
      if (err instanceof PropertyServicesError) {
        sendError(res, 'SERVICES_ERROR', err.message, err.statusCode);
        return;
      }
      next(err);
    }
  }
}
