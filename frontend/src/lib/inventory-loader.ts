import { ApiError } from './api-client';
import { propertyApi } from './property-api';
import { inventoryApi } from './inventory-api';
import { ROLE_KEYS, RoleKey } from '../types/auth';
import { Building, Property } from '../types/property';

export function canRoleViewPropertyInventory(roleKey: RoleKey | null | undefined): boolean {
  return (
    roleKey === ROLE_KEYS.HOSTEL_OWNER ||
    roleKey === ROLE_KEYS.SUPER_ADMIN ||
    roleKey === ROLE_KEYS.PLATFORM_MANAGER ||
    roleKey === ROLE_KEYS.PROPERTY_MANAGER_WARDEN
  );
}

export function canRoleManagePropertyInventory(roleKey: RoleKey | null | undefined): boolean {
  return roleKey === ROLE_KEYS.HOSTEL_OWNER;
}

export function canRoleEditPropertySetup(roleKey: RoleKey | null | undefined): boolean {
  return roleKey === ROLE_KEYS.HOSTEL_OWNER || roleKey === ROLE_KEYS.SUPER_ADMIN;
}

export function formatInventoryLoadError(err: unknown): string {
  if (err instanceof ApiError) {
    switch (err.status) {
      case 400:
        return err.message || 'Invalid property ID or inventory request parameters (400).';
      case 401:
        return 'Your session has expired or is unauthorized. Please sign in again (401).';
      case 403:
        return err.message || 'Access denied: you do not have permission to view this property inventory (403).';
      case 404:
        return err.message || 'The requested property was not found or is outside your scope (404).';
      case 500:
      case 502:
      case 503:
        return 'A server error occurred while retrieving property inventory. Please retry.';
      case 0:
        return err.message || 'Network error: unable to reach the AV-Hostel backend service.';
      default:
        return err.message || `Failed to load property inventory (HTTP ${err.status}).`;
    }
  }
  if (err instanceof Error && err.message.trim()) {
    return err.message;
  }
  return 'Failed to load property and inventory hierarchy.';
}

export interface LoadedPropertyInventory {
  property: Property;
  buildings: Building[];
}

/**
 * Fetch property metadata and root buildings list in parallel using the caller's activeRole.
 */
export async function fetchPropertyAndBuildings(params: {
  token: string;
  propertyId: string;
  activeRole: RoleKey;
}): Promise<LoadedPropertyInventory> {
  const { token, propertyId, activeRole } = params;
  if (!propertyId || !propertyId.trim()) {
    throw new Error('Property ID is required to load inventory.');
  }

  const [property, buildings] = await Promise.all([
    propertyApi.getProperty(token, propertyId, activeRole),
    inventoryApi.listBuildings(token, propertyId, activeRole),
  ]);

  if (!property || typeof property !== 'object' || !property.id) {
    throw new Error('Received an invalid property response from the server.');
  }

  if (!Array.isArray(buildings)) {
    throw new Error('Received an invalid inventory buildings response from the server.');
  }

  return { property, buildings };
}
