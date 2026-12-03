import { Request, Response, NextFunction } from 'express';
import {
  InventoryService,
  InventoryNotFoundError,
  HierarchyConflictError,
  DeletionIntegrityError,
} from '../services/inventory.service';
import { TransactionRequiredError } from '../../../database/transaction';
import { sendSuccess, sendError } from '../../../shared/response';
import {
  CreateBuildingDto,
  UpdateBuildingDto,
  CreateFloorDto,
  UpdateFloorDto,
  CreateRoomDto,
  UpdateRoomDto,
  CreateBedDto,
  UpdateBedDto,
  InventoryQueryDto,
} from '../validation/inventory.validation';

export class InventoryController {
  // ==========================================
  // BUILDINGS
  // ==========================================

  public static async createBuilding(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const userContext = req.userContext!;
      const propertyId = Array.isArray(req.params.propertyId) ? req.params.propertyId[0] : req.params.propertyId;
      const dto = (req.validated?.body || req.body) as CreateBuildingDto;

      const building = await InventoryService.createBuilding(propertyId, dto, userContext);
      sendSuccess(res, { message: 'Building created successfully.', building }, 201);
    } catch (error) {
      if (error instanceof InventoryNotFoundError) {
        sendError(res, 'NOT_FOUND', error.message, 404);
        return;
      }
      if (error instanceof DeletionIntegrityError) {
        sendError(res, 'DELETION_INTEGRITY_CONFLICT', error.message, 409);
        return;
      }
      if (error instanceof HierarchyConflictError) {
        sendError(res, 'HIERARCHY_CONFLICT', error.message, 409);
        return;
      }
      if (error instanceof TransactionRequiredError) {
        sendError(res, 'TRANSACTION_REQUIRED', error.message, 503);
        return;
      }
      next(error);
    }
  }

  public static async listBuildings(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const userContext = req.userContext!;
      const propertyId = Array.isArray(req.params.propertyId) ? req.params.propertyId[0] : req.params.propertyId;
      const query = (req.validated?.query || req.query) as InventoryQueryDto;

      const result = await InventoryService.listBuildings(propertyId, query, userContext);
      sendSuccess(res, result.buildings, 200, { pagination: result.pagination });
    } catch (error) {
      if (error instanceof InventoryNotFoundError) {
        sendError(res, 'NOT_FOUND', error.message, 404);
        return;
      }
      if (error instanceof DeletionIntegrityError) {
        sendError(res, 'DELETION_INTEGRITY_CONFLICT', error.message, 409);
        return;
      }
      if (error instanceof HierarchyConflictError) {
        sendError(res, 'HIERARCHY_CONFLICT', error.message, 409);
        return;
      }
      if (error instanceof TransactionRequiredError) {
        sendError(res, 'TRANSACTION_REQUIRED', error.message, 503);
        return;
      }
      next(error);
    }
  }

  public static async getBuilding(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const userContext = req.userContext!;
      const propertyId = Array.isArray(req.params.propertyId) ? req.params.propertyId[0] : req.params.propertyId;
      const buildingId = Array.isArray(req.params.buildingId) ? req.params.buildingId[0] : req.params.buildingId;

      const building = await InventoryService.getBuilding(propertyId, buildingId, userContext);
      sendSuccess(res, building, 200);
    } catch (error) {
      if (error instanceof InventoryNotFoundError) {
        sendError(res, 'NOT_FOUND', error.message, 404);
        return;
      }
      if (error instanceof DeletionIntegrityError) {
        sendError(res, 'DELETION_INTEGRITY_CONFLICT', error.message, 409);
        return;
      }
      if (error instanceof HierarchyConflictError) {
        sendError(res, 'HIERARCHY_CONFLICT', error.message, 409);
        return;
      }
      if (error instanceof TransactionRequiredError) {
        sendError(res, 'TRANSACTION_REQUIRED', error.message, 503);
        return;
      }
      next(error);
    }
  }

  public static async updateBuilding(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const userContext = req.userContext!;
      const propertyId = Array.isArray(req.params.propertyId) ? req.params.propertyId[0] : req.params.propertyId;
      const buildingId = Array.isArray(req.params.buildingId) ? req.params.buildingId[0] : req.params.buildingId;
      const dto = (req.validated?.body || req.body) as UpdateBuildingDto;

      const building = await InventoryService.updateBuilding(propertyId, buildingId, dto, userContext);
      sendSuccess(res, { message: 'Building updated successfully.', building }, 200);
    } catch (error) {
      if (error instanceof InventoryNotFoundError) {
        sendError(res, 'NOT_FOUND', error.message, 404);
        return;
      }
      if (error instanceof DeletionIntegrityError) {
        sendError(res, 'DELETION_INTEGRITY_CONFLICT', error.message, 409);
        return;
      }
      if (error instanceof HierarchyConflictError) {
        sendError(res, 'HIERARCHY_CONFLICT', error.message, 409);
        return;
      }
      if (error instanceof TransactionRequiredError) {
        sendError(res, 'TRANSACTION_REQUIRED', error.message, 503);
        return;
      }
      next(error);
    }
  }

  public static async deleteBuilding(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const userContext = req.userContext!;
      const propertyId = Array.isArray(req.params.propertyId) ? req.params.propertyId[0] : req.params.propertyId;
      const buildingId = Array.isArray(req.params.buildingId) ? req.params.buildingId[0] : req.params.buildingId;

      const result = await InventoryService.deleteBuilding(propertyId, buildingId, userContext);
      sendSuccess(res, result, 200);
    } catch (error) {
      if (error instanceof InventoryNotFoundError) {
        sendError(res, 'NOT_FOUND', error.message, 404);
        return;
      }
      if (error instanceof DeletionIntegrityError) {
        sendError(res, 'DELETION_INTEGRITY_CONFLICT', error.message, 409);
        return;
      }
      next(error);
    }
  }

  // ==========================================
  // FLOORS
  // ==========================================

  public static async createFloor(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const userContext = req.userContext!;
      const propertyId = Array.isArray(req.params.propertyId) ? req.params.propertyId[0] : req.params.propertyId;
      const dto = (req.validated?.body || req.body) as CreateFloorDto;

      const floor = await InventoryService.createFloor(propertyId, dto, userContext);
      sendSuccess(res, { message: 'Floor created successfully.', floor }, 201);
    } catch (error) {
      if (error instanceof InventoryNotFoundError) {
        sendError(res, 'NOT_FOUND', error.message, 404);
        return;
      }
      if (error instanceof HierarchyConflictError) {
        sendError(res, 'HIERARCHY_CONFLICT', error.message, 400);
        return;
      }
      if (error instanceof TransactionRequiredError) {
        sendError(res, 'TRANSACTION_REQUIRED', error.message, 503);
        return;
      }
      next(error);
    }
  }

  public static async listFloors(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const userContext = req.userContext!;
      const propertyId = Array.isArray(req.params.propertyId) ? req.params.propertyId[0] : req.params.propertyId;
      const query = (req.validated?.query || req.query) as InventoryQueryDto;

      const result = await InventoryService.listFloors(propertyId, query, userContext);
      sendSuccess(res, result.floors, 200, { pagination: result.pagination });
    } catch (error) {
      if (error instanceof InventoryNotFoundError) {
        sendError(res, 'NOT_FOUND', error.message, 404);
        return;
      }
      if (error instanceof DeletionIntegrityError) {
        sendError(res, 'DELETION_INTEGRITY_CONFLICT', error.message, 409);
        return;
      }
      if (error instanceof HierarchyConflictError) {
        sendError(res, 'HIERARCHY_CONFLICT', error.message, 409);
        return;
      }
      if (error instanceof TransactionRequiredError) {
        sendError(res, 'TRANSACTION_REQUIRED', error.message, 503);
        return;
      }
      next(error);
    }
  }

  public static async getFloor(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const userContext = req.userContext!;
      const propertyId = Array.isArray(req.params.propertyId) ? req.params.propertyId[0] : req.params.propertyId;
      const floorId = Array.isArray(req.params.floorId) ? req.params.floorId[0] : req.params.floorId;

      const floor = await InventoryService.getFloor(propertyId, floorId, userContext);
      sendSuccess(res, floor, 200);
    } catch (error) {
      if (error instanceof InventoryNotFoundError) {
        sendError(res, 'NOT_FOUND', error.message, 404);
        return;
      }
      if (error instanceof DeletionIntegrityError) {
        sendError(res, 'DELETION_INTEGRITY_CONFLICT', error.message, 409);
        return;
      }
      if (error instanceof HierarchyConflictError) {
        sendError(res, 'HIERARCHY_CONFLICT', error.message, 409);
        return;
      }
      if (error instanceof TransactionRequiredError) {
        sendError(res, 'TRANSACTION_REQUIRED', error.message, 503);
        return;
      }
      next(error);
    }
  }

  public static async updateFloor(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const userContext = req.userContext!;
      const propertyId = Array.isArray(req.params.propertyId) ? req.params.propertyId[0] : req.params.propertyId;
      const floorId = Array.isArray(req.params.floorId) ? req.params.floorId[0] : req.params.floorId;
      const dto = (req.validated?.body || req.body) as UpdateFloorDto;

      const floor = await InventoryService.updateFloor(propertyId, floorId, dto, userContext);
      sendSuccess(res, { message: 'Floor updated successfully.', floor }, 200);
    } catch (error) {
      if (error instanceof InventoryNotFoundError) {
        sendError(res, 'NOT_FOUND', error.message, 404);
        return;
      }
      if (error instanceof DeletionIntegrityError) {
        sendError(res, 'DELETION_INTEGRITY_CONFLICT', error.message, 409);
        return;
      }
      if (error instanceof HierarchyConflictError) {
        sendError(res, 'HIERARCHY_CONFLICT', error.message, 409);
        return;
      }
      if (error instanceof TransactionRequiredError) {
        sendError(res, 'TRANSACTION_REQUIRED', error.message, 503);
        return;
      }
      next(error);
    }
  }

  public static async deleteFloor(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const userContext = req.userContext!;
      const propertyId = Array.isArray(req.params.propertyId) ? req.params.propertyId[0] : req.params.propertyId;
      const floorId = Array.isArray(req.params.floorId) ? req.params.floorId[0] : req.params.floorId;

      const result = await InventoryService.deleteFloor(propertyId, floorId, userContext);
      sendSuccess(res, result, 200);
    } catch (error) {
      if (error instanceof InventoryNotFoundError) {
        sendError(res, 'NOT_FOUND', error.message, 404);
        return;
      }
      if (error instanceof DeletionIntegrityError) {
        sendError(res, 'DELETION_INTEGRITY_CONFLICT', error.message, 409);
        return;
      }
      next(error);
    }
  }

  // ==========================================
  // ROOMS
  // ==========================================

  public static async createRoom(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const userContext = req.userContext!;
      const propertyId = Array.isArray(req.params.propertyId) ? req.params.propertyId[0] : req.params.propertyId;
      const dto = (req.validated?.body || req.body) as CreateRoomDto;

      const room = await InventoryService.createRoom(propertyId, dto, userContext);
      sendSuccess(res, { message: 'Room created successfully.', room }, 201);
    } catch (error) {
      if (error instanceof InventoryNotFoundError) {
        sendError(res, 'NOT_FOUND', error.message, 404);
        return;
      }
      if (error instanceof HierarchyConflictError) {
        sendError(res, 'HIERARCHY_CONFLICT', error.message, 400);
        return;
      }
      if (error instanceof TransactionRequiredError) {
        sendError(res, 'TRANSACTION_REQUIRED', error.message, 503);
        return;
      }
      next(error);
    }
  }

  public static async listRooms(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const userContext = req.userContext!;
      const propertyId = Array.isArray(req.params.propertyId) ? req.params.propertyId[0] : req.params.propertyId;
      const query = (req.validated?.query || req.query) as InventoryQueryDto;

      const result = await InventoryService.listRooms(propertyId, query, userContext);
      sendSuccess(res, result.rooms, 200, { pagination: result.pagination });
    } catch (error) {
      if (error instanceof InventoryNotFoundError) {
        sendError(res, 'NOT_FOUND', error.message, 404);
        return;
      }
      if (error instanceof DeletionIntegrityError) {
        sendError(res, 'DELETION_INTEGRITY_CONFLICT', error.message, 409);
        return;
      }
      if (error instanceof HierarchyConflictError) {
        sendError(res, 'HIERARCHY_CONFLICT', error.message, 409);
        return;
      }
      if (error instanceof TransactionRequiredError) {
        sendError(res, 'TRANSACTION_REQUIRED', error.message, 503);
        return;
      }
      next(error);
    }
  }

  public static async getRoom(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const userContext = req.userContext!;
      const propertyId = Array.isArray(req.params.propertyId) ? req.params.propertyId[0] : req.params.propertyId;
      const roomId = Array.isArray(req.params.roomId) ? req.params.roomId[0] : req.params.roomId;

      const room = await InventoryService.getRoom(propertyId, roomId, userContext);
      sendSuccess(res, room, 200);
    } catch (error) {
      if (error instanceof InventoryNotFoundError) {
        sendError(res, 'NOT_FOUND', error.message, 404);
        return;
      }
      if (error instanceof DeletionIntegrityError) {
        sendError(res, 'DELETION_INTEGRITY_CONFLICT', error.message, 409);
        return;
      }
      if (error instanceof HierarchyConflictError) {
        sendError(res, 'HIERARCHY_CONFLICT', error.message, 409);
        return;
      }
      if (error instanceof TransactionRequiredError) {
        sendError(res, 'TRANSACTION_REQUIRED', error.message, 503);
        return;
      }
      next(error);
    }
  }

  public static async updateRoom(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const userContext = req.userContext!;
      const propertyId = Array.isArray(req.params.propertyId) ? req.params.propertyId[0] : req.params.propertyId;
      const roomId = Array.isArray(req.params.roomId) ? req.params.roomId[0] : req.params.roomId;
      const dto = (req.validated?.body || req.body) as UpdateRoomDto;

      const room = await InventoryService.updateRoom(propertyId, roomId, dto, userContext);
      sendSuccess(res, { message: 'Room updated successfully.', room }, 200);
    } catch (error) {
      if (error instanceof InventoryNotFoundError) {
        sendError(res, 'NOT_FOUND', error.message, 404);
        return;
      }
      if (error instanceof DeletionIntegrityError) {
        sendError(res, 'DELETION_INTEGRITY_CONFLICT', error.message, 409);
        return;
      }
      if (error instanceof HierarchyConflictError) {
        sendError(res, 'HIERARCHY_CONFLICT', error.message, 409);
        return;
      }
      if (error instanceof TransactionRequiredError) {
        sendError(res, 'TRANSACTION_REQUIRED', error.message, 503);
        return;
      }
      next(error);
    }
  }

  public static async deleteRoom(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const userContext = req.userContext!;
      const propertyId = Array.isArray(req.params.propertyId) ? req.params.propertyId[0] : req.params.propertyId;
      const roomId = Array.isArray(req.params.roomId) ? req.params.roomId[0] : req.params.roomId;

      const result = await InventoryService.deleteRoom(propertyId, roomId, userContext);
      sendSuccess(res, result, 200);
    } catch (error) {
      if (error instanceof InventoryNotFoundError) {
        sendError(res, 'NOT_FOUND', error.message, 404);
        return;
      }
      if (error instanceof DeletionIntegrityError) {
        sendError(res, 'DELETION_INTEGRITY_CONFLICT', error.message, 409);
        return;
      }
      next(error);
    }
  }

  // ==========================================
  // BEDS
  // ==========================================

  public static async createBed(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const userContext = req.userContext!;
      const propertyId = Array.isArray(req.params.propertyId) ? req.params.propertyId[0] : req.params.propertyId;
      const dto = (req.validated?.body || req.body) as CreateBedDto;

      const bed = await InventoryService.createBed(propertyId, dto, userContext);
      sendSuccess(res, { message: 'Bed created successfully.', bed }, 201);
    } catch (error) {
      if (error instanceof InventoryNotFoundError) {
        sendError(res, 'NOT_FOUND', error.message, 404);
        return;
      }
      if (error instanceof HierarchyConflictError) {
        sendError(res, 'HIERARCHY_CONFLICT', error.message, 400);
        return;
      }
      if (error instanceof TransactionRequiredError) {
        sendError(res, 'TRANSACTION_REQUIRED', error.message, 503);
        return;
      }
      next(error);
    }
  }

  public static async listBeds(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const userContext = req.userContext!;
      const propertyId = Array.isArray(req.params.propertyId) ? req.params.propertyId[0] : req.params.propertyId;
      const query = (req.validated?.query || req.query) as InventoryQueryDto;

      const result = await InventoryService.listBeds(propertyId, query, userContext);
      sendSuccess(res, result.beds, 200, { pagination: result.pagination });
    } catch (error) {
      if (error instanceof InventoryNotFoundError) {
        sendError(res, 'NOT_FOUND', error.message, 404);
        return;
      }
      if (error instanceof DeletionIntegrityError) {
        sendError(res, 'DELETION_INTEGRITY_CONFLICT', error.message, 409);
        return;
      }
      if (error instanceof HierarchyConflictError) {
        sendError(res, 'HIERARCHY_CONFLICT', error.message, 409);
        return;
      }
      if (error instanceof TransactionRequiredError) {
        sendError(res, 'TRANSACTION_REQUIRED', error.message, 503);
        return;
      }
      next(error);
    }
  }

  public static async getBed(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const userContext = req.userContext!;
      const propertyId = Array.isArray(req.params.propertyId) ? req.params.propertyId[0] : req.params.propertyId;
      const bedId = Array.isArray(req.params.bedId) ? req.params.bedId[0] : req.params.bedId;

      const bed = await InventoryService.getBed(propertyId, bedId, userContext);
      sendSuccess(res, bed, 200);
    } catch (error) {
      if (error instanceof InventoryNotFoundError) {
        sendError(res, 'NOT_FOUND', error.message, 404);
        return;
      }
      if (error instanceof DeletionIntegrityError) {
        sendError(res, 'DELETION_INTEGRITY_CONFLICT', error.message, 409);
        return;
      }
      if (error instanceof HierarchyConflictError) {
        sendError(res, 'HIERARCHY_CONFLICT', error.message, 409);
        return;
      }
      if (error instanceof TransactionRequiredError) {
        sendError(res, 'TRANSACTION_REQUIRED', error.message, 503);
        return;
      }
      next(error);
    }
  }

  public static async updateBed(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const userContext = req.userContext!;
      const propertyId = Array.isArray(req.params.propertyId) ? req.params.propertyId[0] : req.params.propertyId;
      const bedId = Array.isArray(req.params.bedId) ? req.params.bedId[0] : req.params.bedId;
      const dto = (req.validated?.body || req.body) as UpdateBedDto;

      const bed = await InventoryService.updateBed(propertyId, bedId, dto, userContext);
      sendSuccess(res, { message: 'Bed updated successfully.', bed }, 200);
    } catch (error) {
      if (error instanceof InventoryNotFoundError) {
        sendError(res, 'NOT_FOUND', error.message, 404);
        return;
      }
      if (error instanceof DeletionIntegrityError) {
        sendError(res, 'DELETION_INTEGRITY_CONFLICT', error.message, 409);
        return;
      }
      if (error instanceof HierarchyConflictError) {
        sendError(res, 'HIERARCHY_CONFLICT', error.message, 409);
        return;
      }
      if (error instanceof TransactionRequiredError) {
        sendError(res, 'TRANSACTION_REQUIRED', error.message, 503);
        return;
      }
      next(error);
    }
  }

  public static async deleteBed(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const userContext = req.userContext!;
      const propertyId = Array.isArray(req.params.propertyId) ? req.params.propertyId[0] : req.params.propertyId;
      const bedId = Array.isArray(req.params.bedId) ? req.params.bedId[0] : req.params.bedId;

      const result = await InventoryService.deleteBed(propertyId, bedId, userContext);
      sendSuccess(res, result, 200);
    } catch (error) {
      if (error instanceof InventoryNotFoundError) {
        sendError(res, 'NOT_FOUND', error.message, 404);
        return;
      }
      if (error instanceof DeletionIntegrityError) {
        sendError(res, 'DELETION_INTEGRITY_CONFLICT', error.message, 409);
        return;
      }
      if (error instanceof HierarchyConflictError) {
        sendError(res, 'HIERARCHY_CONFLICT', error.message, 409);
        return;
      }
      if (error instanceof TransactionRequiredError) {
        sendError(res, 'TRANSACTION_REQUIRED', error.message, 503);
        return;
      }
      next(error);
    }
  }
}
