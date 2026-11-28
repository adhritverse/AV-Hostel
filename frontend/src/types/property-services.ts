export type HousekeepingStatus = 'pending' | 'assigned' | 'in_progress' | 'completed' | 'cancelled';
export type HousekeepingPriority = 'low' | 'medium' | 'high' | 'urgent';
export type HousekeepingLocationType = 'room' | 'floor' | 'common_area' | 'washroom' | 'dining';

export interface SanitizedHousekeepingTask {
  _id: string;
  propertyId: string;
  roomId?: string;
  floorId?: string;
  locationType: HousekeepingLocationType;
  title: string;
  description?: string;
  priority: HousekeepingPriority;
  status: HousekeepingStatus;
  scheduledDate: string;
  assignedStaffId?: string;
  assignedStaffName?: string;
  completedAt?: string;
  completedNotes?: string;
  checklist: { item: string; completed: boolean }[];
  createdAt: string;
  updatedAt: string;
}

export interface MealSchedule {
  mealType: 'breakfast' | 'lunch' | 'dinner' | 'snacks';
  startTime: string;
  endTime: string;
  description?: string;
}

export interface WeeklyMenuItem {
  dayOfWeek: number;
  breakfast?: string;
  lunch?: string;
  dinner?: string;
  snacks?: string;
}

export interface PropertyFoodConfig {
  propertyId: string;
  isFoodServiceEnabled: boolean;
  serviceType: 'in_house_mess' | 'catering_partner' | 'none';
  dietaryOptions: string[];
  monthlyPlanCostMinor: number;
  schedule: MealSchedule[];
  weeklyMenu: WeeklyMenuItem[];
  notes?: string;
}

export type LaundryStatus = 'received' | 'processing' | 'ready' | 'delivered' | 'cancelled';

export interface LaundryItemCount {
  category: string;
  count: number;
}

export interface SanitizedLaundryRequest {
  _id: string;
  propertyId: string;
  tenantId: string;
  totalClothCount: number;
  items: LaundryItemCount[];
  serviceType: 'regular_wash' | 'wash_and_iron' | 'dry_cleaning';
  specialInstructions?: string;
  status: LaundryStatus;
  receivedAt: string;
  readyAt?: string;
  deliveredAt?: string;
  chargeMinor: number;
  paidStatus: 'free_included' | 'pending' | 'paid';
  createdAt: string;
  updatedAt: string;
}
