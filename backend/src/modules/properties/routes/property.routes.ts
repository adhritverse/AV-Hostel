import { Router } from 'express';
import { requireAuth } from '../../../middleware/auth';
import { loadUserContextMiddleware, requireRole } from '../../../authorization/middleware';
import { validate } from '../../../middleware/validate';
import { ROLE_KEYS } from '../../../authorization/types';
import { PropertyController } from '../controllers/property.controller';
import { InventoryController } from '../controllers/inventory.controller';
import { ListingController } from '../controllers/listing.controller';
import {
  propertyIdParamSchema,
  propertyMediaParamSchema,
  createPropertySchema,
  updatePropertySchema,
  propertyQuerySchema,
  propertyUploadAuthSchema,
  addPropertyMediaSchema,
} from '../validation/property.validation';
import {
  buildingIdParamSchema,
  floorIdParamSchema,
  roomIdParamSchema,
  bedIdParamSchema,
  createBuildingSchema,
  updateBuildingSchema,
  createFloorSchema,
  updateFloorSchema,
  createRoomSchema,
  updateRoomSchema,
  createBedSchema,
  updateBedSchema,
  inventoryQuerySchema,
} from '../validation/inventory.validation';

export const propertyRouter = Router();

// All Property management endpoints require verified Clerk authentication and loaded application user context
propertyRouter.use(requireAuth);
propertyRouter.use(loadUserContextMiddleware);

// Property Creation: Restricted strictly to authenticated Hostel Owners (SRS §4.4, §7.4)
propertyRouter.post(
  '/',
  requireRole(ROLE_KEYS.HOSTEL_OWNER),
  validate({ body: createPropertySchema }),
  PropertyController.createProperty
);

// Property Listing: Visible based on caller's active role & scope isolation (SRS §5.3, §7.4)
propertyRouter.get(
  '/',
  requireRole([
    ROLE_KEYS.HOSTEL_OWNER,
    ROLE_KEYS.SUPER_ADMIN,
    ROLE_KEYS.PLATFORM_MANAGER,
    ROLE_KEYS.PROPERTY_MANAGER_WARDEN,
  ]),
  validate({ query: propertyQuerySchema }),
  PropertyController.listProperties
);

// Property Details: Enforces owner/scope isolation with ID-guessing mitigation (SRS §5.3, §7.4)
propertyRouter.get(
  '/:propertyId',
  requireRole([
    ROLE_KEYS.HOSTEL_OWNER,
    ROLE_KEYS.SUPER_ADMIN,
    ROLE_KEYS.PLATFORM_MANAGER,
    ROLE_KEYS.PROPERTY_MANAGER_WARDEN,
  ]),
  validate({ params: propertyIdParamSchema }),
  PropertyController.getProperty
);

// Property Update: Enforces property ownership before applying permitted field updates (SRS §4.4, §7.4)
propertyRouter.patch(
  '/:propertyId',
  requireRole([ROLE_KEYS.HOSTEL_OWNER, ROLE_KEYS.SUPER_ADMIN]),
  validate({ params: propertyIdParamSchema, body: updatePropertySchema }),
  PropertyController.updateProperty
);

// Property Delete: Enforces ownership/Super Admin and cleans up exclusively owned Cloudinary assets
propertyRouter.delete(
  '/:propertyId',
  requireRole([ROLE_KEYS.HOSTEL_OWNER, ROLE_KEYS.SUPER_ADMIN]),
  validate({ params: propertyIdParamSchema }),
  PropertyController.deleteProperty
);

// Property Media Upload Authorization: Server-signed Cloudinary parameters (SRS §7.7)
propertyRouter.post(
  '/:propertyId/media/upload-auth',
  requireRole(ROLE_KEYS.HOSTEL_OWNER),
  validate({ params: propertyIdParamSchema, body: propertyUploadAuthSchema }),
  PropertyController.getMediaUploadAuth
);

// Property Media Reference Management: Attach media reference to owned property (SRS §7.4, §9)
propertyRouter.post(
  '/:propertyId/media',
  requireRole(ROLE_KEYS.HOSTEL_OWNER),
  validate({ params: propertyIdParamSchema, body: addPropertyMediaSchema }),
  PropertyController.addMedia
);

// Property Media Reference Removal: Delete media reference from owned property
propertyRouter.delete(
  '/:propertyId/media/:mediaId',
  requireRole(ROLE_KEYS.HOSTEL_OWNER),
  validate({ params: propertyMediaParamSchema }),
  PropertyController.removeMedia
);

// Property Verification Submission: Submit property for verification (SRS §4.4, §4.7, §7.4)
propertyRouter.post(
  '/:propertyId/submit',
  requireRole(ROLE_KEYS.HOSTEL_OWNER),
  validate({ params: propertyIdParamSchema }),
  PropertyController.submitProperty
);

// Listing Readiness: Returns readiness checklist and publication eligibility for authorized owner (SRS §4.4, §6.4, §7.4)
propertyRouter.get(
  '/:propertyId/readiness',
  requireRole([ROLE_KEYS.HOSTEL_OWNER, ROLE_KEYS.SUPER_ADMIN]),
  validate({ params: propertyIdParamSchema }),
  ListingController.getReadiness
);

// Listing Preview: Returns sanitized preview of property, media and inventory for authorized owner (SRS §4.4, §6.4, §7.4)
propertyRouter.get(
  '/:propertyId/preview',
  requireRole([ROLE_KEYS.HOSTEL_OWNER, ROLE_KEYS.SUPER_ADMIN]),
  validate({ params: propertyIdParamSchema }),
  ListingController.getPreview
);

// Publish Property Listing: Atomically transitions draft -> active for verified and ready properties (SRS §4.4, §4.7, §7.4)
propertyRouter.post(
  '/:propertyId/publish',
  requireRole([ROLE_KEYS.HOSTEL_OWNER, ROLE_KEYS.SUPER_ADMIN]),
  validate({ params: propertyIdParamSchema }),
  ListingController.publishProperty
);

// ==========================================
// INVENTORY HIERARCHY ROUTES (SRS §4.4, §7.4, §9)
// ==========================================

// --- Buildings ---
propertyRouter.post(
  '/:propertyId/buildings',
  requireRole(ROLE_KEYS.HOSTEL_OWNER),
  validate({ params: propertyIdParamSchema, body: createBuildingSchema }),
  InventoryController.createBuilding
);

propertyRouter.get(
  '/:propertyId/buildings',
  requireRole([
    ROLE_KEYS.HOSTEL_OWNER,
    ROLE_KEYS.SUPER_ADMIN,
    ROLE_KEYS.PLATFORM_MANAGER,
    ROLE_KEYS.PROPERTY_MANAGER_WARDEN,
  ]),
  validate({ params: propertyIdParamSchema, query: inventoryQuerySchema }),
  InventoryController.listBuildings
);

propertyRouter.get(
  '/:propertyId/buildings/:buildingId',
  requireRole([
    ROLE_KEYS.HOSTEL_OWNER,
    ROLE_KEYS.SUPER_ADMIN,
    ROLE_KEYS.PLATFORM_MANAGER,
    ROLE_KEYS.PROPERTY_MANAGER_WARDEN,
  ]),
  validate({ params: buildingIdParamSchema }),
  InventoryController.getBuilding
);

propertyRouter.patch(
  '/:propertyId/buildings/:buildingId',
  requireRole(ROLE_KEYS.HOSTEL_OWNER),
  validate({ params: buildingIdParamSchema, body: updateBuildingSchema }),
  InventoryController.updateBuilding
);

propertyRouter.delete(
  '/:propertyId/buildings/:buildingId',
  requireRole(ROLE_KEYS.HOSTEL_OWNER),
  validate({ params: buildingIdParamSchema }),
  InventoryController.deleteBuilding
);

// --- Floors ---
propertyRouter.post(
  '/:propertyId/floors',
  requireRole(ROLE_KEYS.HOSTEL_OWNER),
  validate({ params: propertyIdParamSchema, body: createFloorSchema }),
  InventoryController.createFloor
);

propertyRouter.get(
  '/:propertyId/floors',
  requireRole([
    ROLE_KEYS.HOSTEL_OWNER,
    ROLE_KEYS.SUPER_ADMIN,
    ROLE_KEYS.PLATFORM_MANAGER,
    ROLE_KEYS.PROPERTY_MANAGER_WARDEN,
  ]),
  validate({ params: propertyIdParamSchema, query: inventoryQuerySchema }),
  InventoryController.listFloors
);

propertyRouter.get(
  '/:propertyId/floors/:floorId',
  requireRole([
    ROLE_KEYS.HOSTEL_OWNER,
    ROLE_KEYS.SUPER_ADMIN,
    ROLE_KEYS.PLATFORM_MANAGER,
    ROLE_KEYS.PROPERTY_MANAGER_WARDEN,
  ]),
  validate({ params: floorIdParamSchema }),
  InventoryController.getFloor
);

propertyRouter.patch(
  '/:propertyId/floors/:floorId',
  requireRole(ROLE_KEYS.HOSTEL_OWNER),
  validate({ params: floorIdParamSchema, body: updateFloorSchema }),
  InventoryController.updateFloor
);

propertyRouter.delete(
  '/:propertyId/floors/:floorId',
  requireRole(ROLE_KEYS.HOSTEL_OWNER),
  validate({ params: floorIdParamSchema }),
  InventoryController.deleteFloor
);

// --- Rooms ---
propertyRouter.post(
  '/:propertyId/rooms',
  requireRole(ROLE_KEYS.HOSTEL_OWNER),
  validate({ params: propertyIdParamSchema, body: createRoomSchema }),
  InventoryController.createRoom
);

propertyRouter.get(
  '/:propertyId/rooms',
  requireRole([
    ROLE_KEYS.HOSTEL_OWNER,
    ROLE_KEYS.SUPER_ADMIN,
    ROLE_KEYS.PLATFORM_MANAGER,
    ROLE_KEYS.PROPERTY_MANAGER_WARDEN,
  ]),
  validate({ params: propertyIdParamSchema, query: inventoryQuerySchema }),
  InventoryController.listRooms
);

propertyRouter.get(
  '/:propertyId/rooms/:roomId',
  requireRole([
    ROLE_KEYS.HOSTEL_OWNER,
    ROLE_KEYS.SUPER_ADMIN,
    ROLE_KEYS.PLATFORM_MANAGER,
    ROLE_KEYS.PROPERTY_MANAGER_WARDEN,
  ]),
  validate({ params: roomIdParamSchema }),
  InventoryController.getRoom
);

propertyRouter.patch(
  '/:propertyId/rooms/:roomId',
  requireRole(ROLE_KEYS.HOSTEL_OWNER),
  validate({ params: roomIdParamSchema, body: updateRoomSchema }),
  InventoryController.updateRoom
);

propertyRouter.delete(
  '/:propertyId/rooms/:roomId',
  requireRole(ROLE_KEYS.HOSTEL_OWNER),
  validate({ params: roomIdParamSchema }),
  InventoryController.deleteRoom
);

// --- Beds ---
propertyRouter.post(
  '/:propertyId/beds',
  requireRole(ROLE_KEYS.HOSTEL_OWNER),
  validate({ params: propertyIdParamSchema, body: createBedSchema }),
  InventoryController.createBed
);

propertyRouter.get(
  '/:propertyId/beds',
  requireRole([
    ROLE_KEYS.HOSTEL_OWNER,
    ROLE_KEYS.SUPER_ADMIN,
    ROLE_KEYS.PLATFORM_MANAGER,
    ROLE_KEYS.PROPERTY_MANAGER_WARDEN,
  ]),
  validate({ params: propertyIdParamSchema, query: inventoryQuerySchema }),
  InventoryController.listBeds
);

propertyRouter.get(
  '/:propertyId/beds/:bedId',
  requireRole([
    ROLE_KEYS.HOSTEL_OWNER,
    ROLE_KEYS.SUPER_ADMIN,
    ROLE_KEYS.PLATFORM_MANAGER,
    ROLE_KEYS.PROPERTY_MANAGER_WARDEN,
  ]),
  validate({ params: bedIdParamSchema }),
  InventoryController.getBed
);

propertyRouter.patch(
  '/:propertyId/beds/:bedId',
  requireRole(ROLE_KEYS.HOSTEL_OWNER),
  validate({ params: bedIdParamSchema, body: updateBedSchema }),
  InventoryController.updateBed
);

propertyRouter.delete(
  '/:propertyId/beds/:bedId',
  requireRole(ROLE_KEYS.HOSTEL_OWNER),
  validate({ params: bedIdParamSchema }),
  InventoryController.deleteBed
);
