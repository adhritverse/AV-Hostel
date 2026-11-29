import { Request, Response, NextFunction } from 'express';
import {
  CityService,
  CityDuplicateError,
  CityNotFoundError,
  CityReferencedError,
} from '../services/city.service';
import { sendSuccess, sendError } from '../../../shared/response';
import {
  CityQueryDto,
  CreateCityDto,
  UpdateCityDto,
  UpdateCityStatusDto,
} from '../validation/city.validation';

export class CityController {
  /**
   * GET /api/v1/cities
   * Public / Authenticated dropdown endpoint: returns active cities.
   */
  public static async listActiveCities(
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> {
    try {
      const query = (req.validated?.query || req.query) as CityQueryDto;
      const result = await CityService.listActiveCities(query);

      sendSuccess(res, result.cities, 200, {
        pagination: result.pagination,
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /api/v1/admin/cities
   * Super Admin directory endpoint: returns all cities with property & PM counts.
   */
  public static async listAdminCities(
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> {
    try {
      const query = (req.validated?.query || req.query) as CityQueryDto;
      const result = await CityService.listAdminCities(query);

      sendSuccess(res, result.cities, 200, {
        pagination: result.pagination,
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * POST /api/v1/admin/cities
   * Super Admin: create new city master record.
   */
  public static async createCity(
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> {
    try {
      const body = (req.validated?.body || req.body) as CreateCityDto;
      const actingUserId = req.userContext?.user?._id?.toString() || req.auth?.userId;

      const city = await CityService.createCity(body, actingUserId);
      sendSuccess(res, city, 201);
    } catch (error) {
      if (error instanceof CityDuplicateError) {
        sendError(res, 'CITY_DUPLICATE', error.message, 409);
        return;
      }
      next(error);
    }
  }

  /**
   * PATCH /api/v1/admin/cities/:id
   * Super Admin: edit existing city master record.
   */
  public static async updateCity(
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> {
    try {
      const cityId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
      const body = (req.validated?.body || req.body) as UpdateCityDto;
      const actingUserId = req.userContext?.user?._id?.toString() || req.auth?.userId;

      const city = await CityService.updateCity(cityId, body, actingUserId);
      sendSuccess(res, city, 200);
    } catch (error) {
      if (error instanceof CityNotFoundError) {
        sendError(res, 'CITY_NOT_FOUND', error.message, 404);
        return;
      }
      if (error instanceof CityDuplicateError) {
        sendError(res, 'CITY_DUPLICATE', error.message, 409);
        return;
      }
      next(error);
    }
  }

  /**
   * PATCH /api/v1/admin/cities/:id/status
   * Super Admin: activate or deactivate a city.
   */
  public static async updateCityStatus(
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> {
    try {
      const cityId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
      const body = (req.validated?.body || req.body) as UpdateCityStatusDto;
      const actingUserId = req.userContext?.user?._id?.toString() || req.auth?.userId;

      const city = await CityService.updateCityStatus(cityId, body.status, actingUserId);
      sendSuccess(res, city, 200);
    } catch (error) {
      if (error instanceof CityNotFoundError) {
        sendError(res, 'CITY_NOT_FOUND', error.message, 404);
        return;
      }
      next(error);
    }
  }

  /**
   * DELETE /api/v1/admin/cities/:id
   * Super Admin: delete city only if unreferenced.
   */
  public static async deleteCity(
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> {
    try {
      const cityId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
      await CityService.deleteCity(cityId);
      sendSuccess(res, { message: 'City deleted successfully.' }, 200);
    } catch (error) {
      if (error instanceof CityNotFoundError) {
        sendError(res, 'CITY_NOT_FOUND', error.message, 404);
        return;
      }
      if (error instanceof CityReferencedError) {
        sendError(res, 'CITY_REFERENCED', error.message, 400);
        return;
      }
      next(error);
    }
  }
}
