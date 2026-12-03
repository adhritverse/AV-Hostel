import { Types } from 'mongoose';
import { PropertyModel, IProperty } from '../../../database/models/properties/Property';
import {
  BuildingModel,
  IBuilding,
  FloorModel,
  IFloor,
  RoomModel,
  IRoom,
  BedModel,
  IBed,
} from '../../../database/models/inventory';
import { AllocationModel } from '../../../database/models/tenants/Allocation';
import { BookingModel } from '../../../database/models/bookings/Booking';
import { AuditLogModel } from '../../../database/models/audit/AuditLog';
import { withRequiredTransaction } from '../../../database/transaction';
import { ROLE_KEYS, UserAuthorizationContext } from '../../../authorization/types';
import { SYSTEM_PERMISSIONS } from '../../../authorization/permissions';
import { isCityInAssignedScope } from '../../../shared/city-scope.utils';
import {
  SanitizedBuilding,
  SanitizedFloor,
  SanitizedRoom,
  SanitizedBed,
} from '../types/inventory.types';
import { PaginationInfo } from '../types';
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

export class InventoryNotFoundError extends Error {
  constructor(message = 'Inventory resource not found.') {
    super(message);
    this.name = 'InventoryNotFoundError';
  }
}

export class HierarchyConflictError extends Error {
  constructor(message = 'Inventory hierarchy relationship conflict or mismatch.') {
    super(message);
    this.name = 'HierarchyConflictError';
  }
}

export class DeletionIntegrityError extends Error {
  constructor(message = 'Cannot delete resource: child inventory entities exist.') {
    super(message);
    this.name = 'DeletionIntegrityError';
  }
}

export function sanitizeBuilding(doc: IBuilding): SanitizedBuilding {
  return {
    id: doc._id.toString(),
    propertyId: doc.propertyId.toString(),
    name: doc.name,
    code: doc.code || undefined,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

export function sanitizeFloor(doc: IFloor): SanitizedFloor {
  return {
    id: doc._id.toString(),
    propertyId: doc.propertyId.toString(),
    buildingId: doc.buildingId.toString(),
    name: doc.name,
    level: doc.level,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

export function sanitizeRoom(doc: IRoom): SanitizedRoom {
  return {
    id: doc._id.toString(),
    propertyId: doc.propertyId.toString(),
    buildingId: doc.buildingId.toString(),
    floorId: doc.floorId.toString(),
    roomNumber: doc.roomNumber,
    sharingType: doc.sharingType,
    capacity: doc.capacity,
    amenities: doc.amenities || [],
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

export function sanitizeBed(doc: IBed): SanitizedBed {
  return {
    id: doc._id.toString(),
    propertyId: doc.propertyId.toString(),
    roomId: doc.roomId.toString(),
    bedCode: doc.bedCode,
    status: doc.status,
    rentAmountMinor: doc.rentAmountMinor,
    depositAmountMinor: doc.depositAmountMinor,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

export class InventoryService {
  /**
   * Helper to verify property existence and authorization/scope.
   */
  public static async verifyPropertyAccess(
    propertyId: string,
    userContext: UserAuthorizationContext
  ): Promise<IProperty> {
    if (!Types.ObjectId.isValid(propertyId)) {
      throw new InventoryNotFoundError('Property not found.');
    }

    const property = await PropertyModel.findOne({
      _id: new Types.ObjectId(propertyId),
      isDeleted: { $ne: true },
    });

    if (!property) {
      throw new InventoryNotFoundError('Property not found.');
    }

    if (userContext.activeRole === ROLE_KEYS.HOSTEL_OWNER) {
      if (property.ownerId.toString() !== userContext.internalUserId) {
        // Return 404 to mitigate ID probing / guessing (SRS §5.3)
        throw new InventoryNotFoundError('Property not found.');
      }
    } else if (userContext.activeRole === ROLE_KEYS.PLATFORM_MANAGER) {
      const scopeType = userContext.activeRoleAssignment.scopeType;
      const scopeIds = userContext.activeRoleAssignment.scopeIds || [];
      if (scopeIds.length === 0) {
        throw new InventoryNotFoundError('Property not found.');
      }
      if (scopeType === 'assigned_property') {
        if (!scopeIds.includes(property._id.toString())) {
          throw new InventoryNotFoundError('Property not found.');
        }
      } else if (!isCityInAssignedScope(property.city, scopeIds, scopeType)) {
        throw new InventoryNotFoundError('Property not found.');
      }
    } else if (userContext.activeRole === ROLE_KEYS.PROPERTY_MANAGER_WARDEN) {
      const assignedPropIds = userContext.activeRoleAssignment.scopeIds || [];
      if (!assignedPropIds.includes(property._id.toString())) {
        throw new InventoryNotFoundError('Property not found.');
      }
    } else if (userContext.activeRole === ROLE_KEYS.SUPER_ADMIN) {
      // platform_all scope allowed
    } else {
      throw new InventoryNotFoundError('Property not found.');
    }

    return property;
  }

  // ==========================================
  // BUILDINGS
  // ==========================================

  public static async createBuilding(
    propertyId: string,
    dto: CreateBuildingDto,
    userContext: UserAuthorizationContext
  ): Promise<SanitizedBuilding> {
    await this.verifyPropertyAccess(propertyId, userContext);

    const building = await BuildingModel.create({
      propertyId: new Types.ObjectId(propertyId),
      name: dto.name.trim(),
      code: dto.code?.trim(),
    });

    return sanitizeBuilding(building);
  }

  public static async listBuildings(
    propertyId: string,
    query: InventoryQueryDto,
    userContext: UserAuthorizationContext
  ): Promise<{ buildings: SanitizedBuilding[]; pagination: PaginationInfo }> {
    await this.verifyPropertyAccess(propertyId, userContext);

    const page = query.page || 1;
    const limit = query.limit || 50;
    const skip = (page - 1) * limit;

    const filter: Record<string, unknown> = {
      propertyId: new Types.ObjectId(propertyId),
      isDeleted: { $ne: true },
    };

    const [total, docs] = await Promise.all([
      BuildingModel.countDocuments(filter),
      BuildingModel.find(filter).sort({ name: 1 }).skip(skip).limit(limit),
    ]);

    return {
      buildings: docs.map(sanitizeBuilding),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit) || 0,
      },
    };
  }

  public static async getBuilding(
    propertyId: string,
    buildingId: string,
    userContext: UserAuthorizationContext
  ): Promise<SanitizedBuilding> {
    await this.verifyPropertyAccess(propertyId, userContext);

    if (!Types.ObjectId.isValid(buildingId)) {
      throw new InventoryNotFoundError('Building not found.');
    }

    const building = await BuildingModel.findOne({
      _id: new Types.ObjectId(buildingId),
      propertyId: new Types.ObjectId(propertyId),
      isDeleted: { $ne: true },
    });

    if (!building) {
      throw new InventoryNotFoundError('Building not found.');
    }

    return sanitizeBuilding(building);
  }

  public static async updateBuilding(
    propertyId: string,
    buildingId: string,
    dto: UpdateBuildingDto,
    userContext: UserAuthorizationContext
  ): Promise<SanitizedBuilding> {
    await this.verifyPropertyAccess(propertyId, userContext);

    if (!Types.ObjectId.isValid(buildingId)) {
      throw new InventoryNotFoundError('Building not found.');
    }

    const building = await BuildingModel.findOne({
      _id: new Types.ObjectId(buildingId),
      propertyId: new Types.ObjectId(propertyId),
      isDeleted: { $ne: true },
    });

    if (!building) {
      throw new InventoryNotFoundError('Building not found.');
    }

    if (dto.name !== undefined) building.name = dto.name.trim();
    if (dto.code !== undefined) building.code = dto.code.trim();

    await building.save();
    return sanitizeBuilding(building);
  }

  public static async deleteBuilding(
    propertyId: string,
    buildingId: string,
    userContext: UserAuthorizationContext
  ): Promise<{ success: boolean; message: string }> {
    await this.verifyPropertyAccess(propertyId, userContext);

    if (!Types.ObjectId.isValid(buildingId)) {
      throw new InventoryNotFoundError('Building not found.');
    }

    const building = await BuildingModel.findOne({
      _id: new Types.ObjectId(buildingId),
      propertyId: new Types.ObjectId(propertyId),
      isDeleted: { $ne: true },
    });

    if (!building) {
      throw new InventoryNotFoundError('Building not found.');
    }

    // Deletion integrity: check for active floors under this building
    const hasFloors = await FloorModel.exists({
      buildingId: building._id,
      isDeleted: { $ne: true },
    });

    if (hasFloors) {
      throw new DeletionIntegrityError('Cannot delete building: floors are attached to this building.');
    }

    building.isDeleted = true;
    await building.save();

    return { success: true, message: 'Building deleted successfully.' };
  }

  // ==========================================
  // FLOORS
  // ==========================================

  public static async createFloor(
    propertyId: string,
    dto: CreateFloorDto,
    userContext: UserAuthorizationContext
  ): Promise<SanitizedFloor> {
    await this.verifyPropertyAccess(propertyId, userContext);

    // Verify building belongs to this property
    const building = await BuildingModel.findOne({
      _id: new Types.ObjectId(dto.buildingId),
      propertyId: new Types.ObjectId(propertyId),
      isDeleted: { $ne: true },
    });

    if (!building) {
      throw new HierarchyConflictError('Building does not belong to the specified property or does not exist.');
    }

    const floor = await FloorModel.create({
      propertyId: new Types.ObjectId(propertyId),
      buildingId: building._id,
      name: dto.name.trim(),
      level: dto.level,
    });

    return sanitizeFloor(floor);
  }

  public static async listFloors(
    propertyId: string,
    query: InventoryQueryDto,
    userContext: UserAuthorizationContext
  ): Promise<{ floors: SanitizedFloor[]; pagination: PaginationInfo }> {
    await this.verifyPropertyAccess(propertyId, userContext);

    const page = query.page || 1;
    const limit = query.limit || 50;
    const skip = (page - 1) * limit;

    const filter: Record<string, unknown> = {
      propertyId: new Types.ObjectId(propertyId),
      isDeleted: { $ne: true },
    };

    if (query.buildingId) {
      filter.buildingId = new Types.ObjectId(query.buildingId);
    }

    const [total, docs] = await Promise.all([
      FloorModel.countDocuments(filter),
      FloorModel.find(filter).sort({ level: 1 }).skip(skip).limit(limit),
    ]);

    return {
      floors: docs.map(sanitizeFloor),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit) || 0,
      },
    };
  }

  public static async getFloor(
    propertyId: string,
    floorId: string,
    userContext: UserAuthorizationContext
  ): Promise<SanitizedFloor> {
    await this.verifyPropertyAccess(propertyId, userContext);

    if (!Types.ObjectId.isValid(floorId)) {
      throw new InventoryNotFoundError('Floor not found.');
    }

    const floor = await FloorModel.findOne({
      _id: new Types.ObjectId(floorId),
      propertyId: new Types.ObjectId(propertyId),
      isDeleted: { $ne: true },
    });

    if (!floor) {
      throw new InventoryNotFoundError('Floor not found.');
    }

    return sanitizeFloor(floor);
  }

  public static async updateFloor(
    propertyId: string,
    floorId: string,
    dto: UpdateFloorDto,
    userContext: UserAuthorizationContext
  ): Promise<SanitizedFloor> {
    await this.verifyPropertyAccess(propertyId, userContext);

    if (!Types.ObjectId.isValid(floorId)) {
      throw new InventoryNotFoundError('Floor not found.');
    }

    const floor = await FloorModel.findOne({
      _id: new Types.ObjectId(floorId),
      propertyId: new Types.ObjectId(propertyId),
      isDeleted: { $ne: true },
    });

    if (!floor) {
      throw new InventoryNotFoundError('Floor not found.');
    }

    if (dto.name !== undefined) floor.name = dto.name.trim();
    if (dto.level !== undefined) floor.level = dto.level;

    await floor.save();
    return sanitizeFloor(floor);
  }

  public static async deleteFloor(
    propertyId: string,
    floorId: string,
    userContext: UserAuthorizationContext
  ): Promise<{ success: boolean; message: string }> {
    await this.verifyPropertyAccess(propertyId, userContext);

    if (!Types.ObjectId.isValid(floorId)) {
      throw new InventoryNotFoundError('Floor not found.');
    }

    const floor = await FloorModel.findOne({
      _id: new Types.ObjectId(floorId),
      propertyId: new Types.ObjectId(propertyId),
      isDeleted: { $ne: true },
    });

    if (!floor) {
      throw new InventoryNotFoundError('Floor not found.');
    }

    const hasRooms = await RoomModel.exists({
      floorId: floor._id,
      isDeleted: { $ne: true },
    });

    if (hasRooms) {
      throw new DeletionIntegrityError('Cannot delete floor: rooms are attached to this floor.');
    }

    floor.isDeleted = true;
    await floor.save();

    return { success: true, message: 'Floor deleted successfully.' };
  }

  // ==========================================
  // ROOMS
  // ==========================================

  public static async createRoom(
    propertyId: string,
    dto: CreateRoomDto,
    userContext: UserAuthorizationContext
  ): Promise<SanitizedRoom> {
    await this.verifyPropertyAccess(propertyId, userContext);

    // Validate Building belongs to Property
    const building = await BuildingModel.findOne({
      _id: new Types.ObjectId(dto.buildingId),
      propertyId: new Types.ObjectId(propertyId),
      isDeleted: { $ne: true },
    });
    if (!building) {
      throw new HierarchyConflictError('Building does not belong to the specified property or does not exist.');
    }

    // Validate Floor belongs to Property and Building
    const floor = await FloorModel.findOne({
      _id: new Types.ObjectId(dto.floorId),
      buildingId: building._id,
      propertyId: new Types.ObjectId(propertyId),
      isDeleted: { $ne: true },
    });
    if (!floor) {
      throw new HierarchyConflictError('Floor does not belong to the specified building and property.');
    }

    const room = await RoomModel.create({
      propertyId: new Types.ObjectId(propertyId),
      buildingId: building._id,
      floorId: floor._id,
      roomNumber: dto.roomNumber.trim(),
      sharingType: dto.sharingType?.trim() || 'single',
      capacity: dto.capacity,
      amenities: dto.amenities || [],
    });

    return sanitizeRoom(room);
  }

  public static async listRooms(
    propertyId: string,
    query: InventoryQueryDto,
    userContext: UserAuthorizationContext
  ): Promise<{ rooms: SanitizedRoom[]; pagination: PaginationInfo }> {
    await this.verifyPropertyAccess(propertyId, userContext);

    const page = query.page || 1;
    const limit = query.limit || 50;
    const skip = (page - 1) * limit;

    const filter: Record<string, unknown> = {
      propertyId: new Types.ObjectId(propertyId),
      isDeleted: { $ne: true },
    };

    if (query.buildingId) filter.buildingId = new Types.ObjectId(query.buildingId);
    if (query.floorId) filter.floorId = new Types.ObjectId(query.floorId);

    const [total, docs] = await Promise.all([
      RoomModel.countDocuments(filter),
      RoomModel.find(filter).sort({ roomNumber: 1 }).skip(skip).limit(limit),
    ]);

    return {
      rooms: docs.map(sanitizeRoom),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit) || 0,
      },
    };
  }

  public static async getRoom(
    propertyId: string,
    roomId: string,
    userContext: UserAuthorizationContext
  ): Promise<SanitizedRoom> {
    await this.verifyPropertyAccess(propertyId, userContext);

    if (!Types.ObjectId.isValid(roomId)) {
      throw new InventoryNotFoundError('Room not found.');
    }

    const room = await RoomModel.findOne({
      _id: new Types.ObjectId(roomId),
      propertyId: new Types.ObjectId(propertyId),
      isDeleted: { $ne: true },
    });

    if (!room) {
      throw new InventoryNotFoundError('Room not found.');
    }

    return sanitizeRoom(room);
  }

  public static async updateRoom(
    propertyId: string,
    roomId: string,
    dto: UpdateRoomDto,
    userContext: UserAuthorizationContext
  ): Promise<SanitizedRoom> {
    await this.verifyPropertyAccess(propertyId, userContext);

    if (!Types.ObjectId.isValid(roomId)) {
      throw new InventoryNotFoundError('Room not found.');
    }

    return withRequiredTransaction(async (session) => {
      const room = await RoomModel.findOne({
        _id: new Types.ObjectId(roomId),
        propertyId: new Types.ObjectId(propertyId),
        isDeleted: { $ne: true },
      }).session(session);

      if (!room) {
        throw new InventoryNotFoundError('Room not found.');
      }

      if (dto.capacity !== undefined) {
        const activeBedCount = await BedModel.countDocuments({
          roomId: room._id,
          isDeleted: { $ne: true },
        }).session(session);
        if (dto.capacity < activeBedCount) {
          throw new HierarchyConflictError(
            `Cannot reduce room capacity to ${dto.capacity}: ${activeBedCount} active bed(s) already exist in this room.`
          );
        }
        room.capacity = dto.capacity;
      }

      if (dto.roomNumber !== undefined) room.roomNumber = dto.roomNumber.trim();
      if (dto.sharingType !== undefined) room.sharingType = dto.sharingType.trim();
      if (dto.amenities !== undefined) room.amenities = dto.amenities;

      await room.save({ session });
      return sanitizeRoom(room);
    });
  }

  public static async deleteRoom(
    propertyId: string,
    roomId: string,
    userContext: UserAuthorizationContext
  ): Promise<{ success: boolean; message: string }> {
    await this.verifyPropertyAccess(propertyId, userContext);

    if (!Types.ObjectId.isValid(roomId)) {
      throw new InventoryNotFoundError('Room not found.');
    }

    const room = await RoomModel.findOne({
      _id: new Types.ObjectId(roomId),
      propertyId: new Types.ObjectId(propertyId),
      isDeleted: { $ne: true },
    });

    if (!room) {
      throw new InventoryNotFoundError('Room not found.');
    }

    const hasBeds = await BedModel.exists({
      roomId: room._id,
      isDeleted: { $ne: true },
    });

    if (hasBeds) {
      throw new DeletionIntegrityError('Cannot delete room: beds are attached to this room.');
    }

    room.isDeleted = true;
    await room.save();

    return { success: true, message: 'Room deleted successfully.' };
  }

  // ==========================================
  // BEDS
  // ==========================================

  public static async createBed(
    propertyId: string,
    dto: CreateBedDto,
    userContext: UserAuthorizationContext
  ): Promise<SanitizedBed> {
    await this.verifyPropertyAccess(propertyId, userContext);

    const normalizedCode = dto.bedCode.trim();
    const roomObjId = new Types.ObjectId(dto.roomId);
    const propObjId = new Types.ObjectId(propertyId);

    return withRequiredTransaction(async (session) => {
      // Acquire atomic write lock on the Room document so concurrent bed creations serialize
      const lockedRoom = await RoomModel.findOneAndUpdate(
        {
          _id: roomObjId,
          propertyId: propObjId,
          isDeleted: { $ne: true },
        },
        { $inc: { __v: 1 } },
        { session, returnDocument: 'after' }
      );

      if (!lockedRoom) {
        throw new HierarchyConflictError(
          'Room does not belong to the specified property or does not exist.'
        );
      }

      const existingBedsCount = await BedModel.countDocuments({
        roomId: lockedRoom._id,
        isDeleted: { $ne: true },
      }).session(session);

      if (existingBedsCount >= lockedRoom.capacity) {
        throw new HierarchyConflictError(
          `Room capacity limit reached (${lockedRoom.capacity} ${lockedRoom.capacity === 1 ? 'bed' : 'beds'}). Cannot add more beds to this room.`
        );
      }

      const duplicateCode = await BedModel.exists({
        roomId: lockedRoom._id,
        bedCode: normalizedCode,
        isDeleted: { $ne: true },
      }).session(session);

      if (duplicateCode) {
        throw new HierarchyConflictError(
          `Bed code '${normalizedCode}' already exists in this room.`
        );
      }

      try {
        const [bed] = await BedModel.create(
          [
            {
              propertyId: propObjId,
              roomId: lockedRoom._id,
              bedCode: normalizedCode,
              status: dto.status || 'available',
              rentAmountMinor: dto.rentAmountMinor,
              depositAmountMinor: dto.depositAmountMinor,
              isDeleted: false,
            },
          ],
          { session }
        );

        await AuditLogModel.create(
          [
            {
              actorId: new Types.ObjectId(userContext.internalUserId),
              activeRole: userContext.activeRole,
              action: 'inventory.bed.created',
              entityType: 'bed',
              entityId: bed._id.toString(),
              scope: userContext.activeRoleAssignment.scopeType,
              after: {
                propertyId,
                roomId: lockedRoom._id.toString(),
                bedCode: bed.bedCode,
                status: bed.status,
              },
              occurredAt: new Date(),
            },
          ],
          { session }
        );

        return sanitizeBed(bed);
      } catch (err: unknown) {
        const mongoErr = err as { code?: number };
        if (mongoErr?.code === 11000) {
          throw new HierarchyConflictError(
            `Bed code '${normalizedCode}' already exists in this room.`
          );
        }
        throw err;
      }
    });
  }

  public static async listBeds(
    propertyId: string,
    query: InventoryQueryDto,
    userContext: UserAuthorizationContext
  ): Promise<{ beds: SanitizedBed[]; pagination: PaginationInfo }> {
    await this.verifyPropertyAccess(propertyId, userContext);

    const page = query.page || 1;
    const limit = query.limit || 50;
    const skip = (page - 1) * limit;

    const filter: Record<string, unknown> = {
      propertyId: new Types.ObjectId(propertyId),
      isDeleted: { $ne: true },
    };

    if (query.roomId) filter.roomId = new Types.ObjectId(query.roomId);
    if (query.status) filter.status = query.status;

    const [total, docs] = await Promise.all([
      BedModel.countDocuments(filter),
      BedModel.find(filter).sort({ bedCode: 1 }).skip(skip).limit(limit),
    ]);

    return {
      beds: docs.map(sanitizeBed),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit) || 0,
      },
    };
  }

  public static async getBed(
    propertyId: string,
    bedId: string,
    userContext: UserAuthorizationContext
  ): Promise<SanitizedBed> {
    await this.verifyPropertyAccess(propertyId, userContext);

    if (!Types.ObjectId.isValid(bedId)) {
      throw new InventoryNotFoundError('Bed not found.');
    }

    const bed = await BedModel.findOne({
      _id: new Types.ObjectId(bedId),
      propertyId: new Types.ObjectId(propertyId),
      isDeleted: { $ne: true },
    });

    if (!bed) {
      throw new InventoryNotFoundError('Bed not found.');
    }

    return sanitizeBed(bed);
  }

  public static async updateBed(
    propertyId: string,
    bedId: string,
    dto: UpdateBedDto,
    userContext: UserAuthorizationContext
  ): Promise<SanitizedBed> {
    await this.verifyPropertyAccess(propertyId, userContext);

    if (!Types.ObjectId.isValid(bedId)) {
      throw new InventoryNotFoundError('Bed not found.');
    }

    return withRequiredTransaction(async (session) => {
      const bed = await BedModel.findOne({
        _id: new Types.ObjectId(bedId),
        propertyId: new Types.ObjectId(propertyId),
        isDeleted: { $ne: true },
      }).session(session);

      if (!bed) {
        throw new InventoryNotFoundError('Bed not found.');
      }

      const previousStatus = bed.status;
      const previousBedCode = bed.bedCode;

      if (dto.status !== undefined && dto.status !== bed.status) {
        const [activeAlloc, activeBooking] = await Promise.all([
          AllocationModel.exists({
            bedId: bed._id,
            status: 'active',
            isDeleted: { $ne: true },
          }).session(session),
          BookingModel.exists({
            bedId: bed._id,
            status: { $in: ['requested', 'accepted', 'confirmed', 'checked_in'] },
            isDeleted: { $ne: true },
          }).session(session),
        ]);

        if (bed.status === 'occupied' || activeAlloc) {
          if (['available', 'maintenance', 'blocked'].includes(dto.status)) {
            throw new HierarchyConflictError(
              'Cannot manually change bed status while bed is occupied or has an active allocation. End or transfer the allocation first.'
            );
          }
        }

        if (activeBooking && ['available', 'maintenance', 'blocked'].includes(dto.status)) {
          throw new HierarchyConflictError(
            'Cannot manually mark bed as available, maintenance, or blocked while active or future bookings exist. Resolve the booking first.'
          );
        }
      }

      if (dto.bedCode !== undefined && dto.bedCode.trim() !== bed.bedCode) {
        const normalizedCode = dto.bedCode.trim();
        const duplicateCode = await BedModel.exists({
          _id: { $ne: bed._id },
          roomId: bed.roomId,
          bedCode: normalizedCode,
          isDeleted: { $ne: true },
        }).session(session);
        if (duplicateCode) {
          throw new HierarchyConflictError(
            `Bed code '${normalizedCode}' already exists in this room.`
          );
        }
        bed.bedCode = normalizedCode;
      }

      if (dto.status !== undefined) bed.status = dto.status;
      if (dto.rentAmountMinor !== undefined) bed.rentAmountMinor = dto.rentAmountMinor;
      if (dto.depositAmountMinor !== undefined) bed.depositAmountMinor = dto.depositAmountMinor;

      try {
        await bed.save({ session });
      } catch (err: unknown) {
        const mongoErr = err as { code?: number };
        if (mongoErr?.code === 11000) {
          throw new HierarchyConflictError(
            `Bed code '${bed.bedCode}' already exists in this room.`
          );
        }
        throw err;
      }

      if (previousStatus !== bed.status || previousBedCode !== bed.bedCode) {
        await AuditLogModel.create(
          [
            {
              actorId: new Types.ObjectId(userContext.internalUserId),
              activeRole: userContext.activeRole,
              action: 'inventory.bed.updated',
              entityType: 'bed',
              entityId: bed._id.toString(),
              scope: userContext.activeRoleAssignment.scopeType,
              before: { status: previousStatus, bedCode: previousBedCode },
              after: { status: bed.status, bedCode: bed.bedCode, propertyId },
              occurredAt: new Date(),
            },
          ],
          { session }
        );
      }

      return sanitizeBed(bed);
    });
  }

  public static async deleteBed(
    propertyId: string,
    bedId: string,
    userContext: UserAuthorizationContext
  ): Promise<{ success: boolean; message: string }> {
    await this.verifyPropertyAccess(propertyId, userContext);

    if (!Types.ObjectId.isValid(bedId)) {
      throw new InventoryNotFoundError('Bed not found.');
    }

    return withRequiredTransaction(async (session) => {
      const bed = await BedModel.findOneAndUpdate(
        {
          _id: new Types.ObjectId(bedId),
          propertyId: new Types.ObjectId(propertyId),
          isDeleted: { $ne: true },
        },
        { $inc: { __v: 1 } },
        { session, returnDocument: 'after' }
      );

      if (!bed) {
        throw new InventoryNotFoundError('Bed not found.');
      }

      const [activeAlloc, activeBooking] = await Promise.all([
        AllocationModel.exists({
          bedId: bed._id,
          status: 'active',
          isDeleted: { $ne: true },
        }).session(session),
        BookingModel.exists({
          bedId: bed._id,
          status: { $in: ['requested', 'accepted', 'confirmed', 'checked_in'] },
          isDeleted: { $ne: true },
        }).session(session),
      ]);

      if (bed.status === 'occupied' || activeAlloc) {
        throw new DeletionIntegrityError(
          'Cannot delete bed: bed is currently occupied or has an active resident allocation.'
        );
      }

      if (activeBooking) {
        throw new DeletionIntegrityError(
          'Cannot delete bed: active or upcoming bookings depend on this bed.'
        );
      }

      bed.isDeleted = true;
      await bed.save({ session });

      await AuditLogModel.create(
        [
          {
            actorId: new Types.ObjectId(userContext.internalUserId),
            activeRole: userContext.activeRole,
            action: 'inventory.bed.deleted',
            entityType: 'bed',
            entityId: bed._id.toString(),
            scope: userContext.activeRoleAssignment.scopeType,
            before: { status: bed.status, bedCode: bed.bedCode, propertyId },
            after: { isDeleted: true },
            occurredAt: new Date(),
          },
        ],
        { session }
      );

      return { success: true, message: 'Bed deleted successfully.' };
    });
  }
}
