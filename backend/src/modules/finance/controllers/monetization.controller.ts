import { Request, Response, NextFunction } from 'express';
import {
  MonetizationService,
  MonetizationError,
} from '../services/monetization.service';
import {
  CreateSubscriptionPlanDto,
  AssignSubscriptionDto,
  ChangeSubscriptionPlanDto,
  CalculateCommissionDto,
  UpdateCommissionStatusDto,
  QuerySubscriptionsDto,
  QueryCommissionsDto,
} from '../validation/monetization.validation';
import { sendSuccess, sendError } from '../../../shared/response';

export class MonetizationController {
  // Plans
  public static async createPlan(req: Request, res: Response, next: NextFunction) {
    try {
      const userContext = req.userContext;
      if (!userContext) {
        sendError(res, 'UNAUTHORIZED', 'Authentication context required.', 401);
        return;
      }
      const dto = (req.validated?.body || req.body) as CreateSubscriptionPlanDto;
      const plan = await MonetizationService.createPlan(userContext, dto);
      sendSuccess(res, { message: 'Subscription plan created.', plan }, 201);
    } catch (err: any) {
      if (err instanceof MonetizationError) {
        sendError(res, 'MONETIZATION_ERROR', err.message, err.statusCode);
        return;
      }
      next(err);
    }
  }

  public static async listPlans(req: Request, res: Response, next: NextFunction) {
    try {
      const plans = await MonetizationService.listPlans();
      sendSuccess(res, { plans }, 200);
    } catch (err: any) {
      next(err);
    }
  }

  // Subscriptions
  public static async assignSubscription(req: Request, res: Response, next: NextFunction) {
    try {
      const userContext = req.userContext;
      if (!userContext) {
        sendError(res, 'UNAUTHORIZED', 'Authentication context required.', 401);
        return;
      }
      const dto = (req.validated?.body || req.body) as AssignSubscriptionDto;
      const subscription = await MonetizationService.assignSubscription(userContext, dto);
      sendSuccess(res, { message: 'Subscription activated.', subscription }, 201);
    } catch (err: any) {
      if (err instanceof MonetizationError) {
        sendError(res, 'MONETIZATION_ERROR', err.message, err.statusCode);
        return;
      }
      next(err);
    }
  }

  public static async changePlan(req: Request, res: Response, next: NextFunction) {
    try {
      const userContext = req.userContext;
      if (!userContext) {
        sendError(res, 'UNAUTHORIZED', 'Authentication context required.', 401);
        return;
      }
      const id = String(req.params.id);
      const dto = (req.validated?.body || req.body) as ChangeSubscriptionPlanDto;
      const subscription = await MonetizationService.changePlan(userContext, id, dto);
      sendSuccess(res, { message: 'Subscription plan updated.', subscription }, 200);
    } catch (err: any) {
      if (err instanceof MonetizationError) {
        sendError(res, 'MONETIZATION_ERROR', err.message, err.statusCode);
        return;
      }
      next(err);
    }
  }

  public static async listSubscriptions(req: Request, res: Response, next: NextFunction) {
    try {
      const userContext = req.userContext;
      if (!userContext) {
        sendError(res, 'UNAUTHORIZED', 'Authentication context required.', 401);
        return;
      }
      const query = (req.validated?.query || req.query) as QuerySubscriptionsDto;
      const result = await MonetizationService.listSubscriptions(userContext, query);
      sendSuccess(res, result.subscriptions, 200, { pagination: result.pagination });
    } catch (err: any) {
      if (err instanceof MonetizationError) {
        sendError(res, 'MONETIZATION_ERROR', err.message, err.statusCode);
        return;
      }
      next(err);
    }
  }

  // Commissions
  public static async calculateCommission(req: Request, res: Response, next: NextFunction) {
    try {
      const userContext = req.userContext;
      if (!userContext) {
        sendError(res, 'UNAUTHORIZED', 'Authentication context required.', 401);
        return;
      }
      const dto = (req.validated?.body || req.body) as CalculateCommissionDto;
      const commission = await MonetizationService.calculateBookingCommission(userContext, dto);
      sendSuccess(res, { message: 'Commission calculated.', commission }, 201);
    } catch (err: any) {
      if (err instanceof MonetizationError) {
        sendError(res, 'MONETIZATION_ERROR', err.message, err.statusCode);
        return;
      }
      next(err);
    }
  }

  public static async updateCommissionStatus(req: Request, res: Response, next: NextFunction) {
    try {
      const userContext = req.userContext;
      if (!userContext) {
        sendError(res, 'UNAUTHORIZED', 'Authentication context required.', 401);
        return;
      }
      const id = String(req.params.id);
      const dto = (req.validated?.body || req.body) as UpdateCommissionStatusDto;
      const commission = await MonetizationService.updateCommissionStatus(userContext, id, dto);
      sendSuccess(res, { message: 'Commission status updated.', commission }, 200);
    } catch (err: any) {
      if (err instanceof MonetizationError) {
        sendError(res, 'MONETIZATION_ERROR', err.message, err.statusCode);
        return;
      }
      next(err);
    }
  }

  public static async listCommissions(req: Request, res: Response, next: NextFunction) {
    try {
      const userContext = req.userContext;
      if (!userContext) {
        sendError(res, 'UNAUTHORIZED', 'Authentication context required.', 401);
        return;
      }
      const query = (req.validated?.query || req.query) as QueryCommissionsDto;
      const result = await MonetizationService.listCommissions(userContext, query);
      sendSuccess(res, result.commissions, 200, { pagination: result.pagination });
    } catch (err: any) {
      if (err instanceof MonetizationError) {
        sendError(res, 'MONETIZATION_ERROR', err.message, err.statusCode);
        return;
      }
      next(err);
    }
  }
}
