export interface MetricDefinition {
  name: string;
  businessMeaning: string;
  formula: string;
  sourceModels: string[];
  sourceFields: string[];
  dateRangeBehavior: 'snapshot' | 'period_cumulative' | 'cohort';
  allowedScopes: ('platform_all' | 'assigned_city' | 'owned_property' | 'assigned_property' | 'own_record')[];
  requiredPermissions: string[];
  knownLimitations: string;
}

export interface DateRangeFilter {
  startDate?: string | Date;
  endDate?: string | Date;
}

export interface AnalyticsQueryFilters extends DateRangeFilter {
  propertyId?: string;
  city?: string;
  period?: 'today' | '7d' | '30d' | '90d' | 'custom' | 'all_time';
}

// Super Admin Overview Analytics
export interface SuperAdminAnalytics {
  scope: 'platform_all';
  reportingPeriod: {
    startDate?: string;
    endDate?: string;
    period: string;
  };
  userGrowth?: {
    month: string;
    label: string;
    count: number;
  }[];
  properties: {
    total: number;
    verified: number;
    pendingVerification: number;
    rejected: number;
    unverified: number;
  };
  inventory: {
    totalBeds: number;
    occupiedBeds: number;
    availableBeds: number;
    maintenanceBeds: number;
    occupancyRatePercentage: number;
  };
  bookings: {
    totalBookings: number;
    confirmedBookings: number;
    cancelledBookings: number;
    checkedInBookings: number;
    enquiriesTotal: number;
    visitsScheduled: number;
    visitsCompleted: number;
    conversionRatePercentage: number;
  };
  monetization: {
    totalCommissionCount: number;
    totalCommissionAmountMinor: number;
    paidCommissionAmountMinor: number;
    pendingCommissionAmountMinor: number;
    payableCommissionAmountMinor: number;
    reversedCommissionAmountMinor: number;
    activeSubscriptionsCount: number;
    trialSubscriptionsCount: number;
    subscriptionPlansBreakdown: {
      planCode: string;
      planName: string;
      count: number;
    }[];
  };
  cityPerformance: {
    city: string;
    propertyCount: number;
    totalBeds: number;
    occupiedBeds: number;
    occupancyRatePercentage: number;
    activeTenants: number;
  }[];
}

// Platform Manager Overview Analytics
export interface PlatformManagerAnalytics {
  scope: 'assigned_city' | 'assigned_property';
  assignedCities: string[];
  reportingPeriod: {
    startDate?: string;
    endDate?: string;
    period: string;
  };
  properties: {
    total: number;
    verified: number;
    pendingVerification: number;
    rejected: number;
    unverified: number;
    pipeline: {
      onboardingPendingReview: number;
      propertyPendingReview: number;
    };
  };
  inventory: {
    totalBeds: number;
    occupiedBeds: number;
    availableBeds: number;
    maintenanceBeds: number;
    occupancyRatePercentage: number;
  };
  demand: {
    enquiriesCount: number;
    visitsScheduled: number;
    visitsCompleted: number;
    bookingsCount: number;
    confirmedBookingsCount: number;
  };
  operations: {
    openComplaints: number;
    escalatedComplaints: number;
    pendingMaintenance: number;
  };
  cityBreakdown: {
    city: string;
    propertyCount: number;
    totalBeds: number;
    occupiedBeds: number;
    occupancyRatePercentage: number;
  }[];
}

// Hostel Owner Overview Analytics
export interface OwnerAnalytics {
  scope: 'owned_property';
  propertyCount: number;
  reportingPeriod: {
    startDate?: string;
    endDate?: string;
    period: string;
  };
  occupancy: {
    totalBeds: number;
    occupiedBeds: number;
    availableBeds: number;
    maintenanceBeds: number;
    occupancyRatePercentage: number;
    activeTenants: number;
    upcomingCheckIns: number; // Next 7-14 days or in period
    upcomingCheckOuts: number;
  };
  financials: {
    currency: string;
    // Invoices & Rent collection
    totalInvoicedMinor: number;
    totalCollectedMinor: number; // Verified payments only
    totalOverdueMinor: number;
    collectionRatePercentage: number;
    unverifiedPaymentsMinor: number; // Submitted but not verified
    // Security Deposits
    totalDepositsHeldMinor: number;
    totalDepositsDeductedMinor: number;
    totalDepositsRefundedMinor: number;
    settledDepositsCount: number;
    // Expenses
    totalExpensesMinor: number; // Verified expenses
    unverifiedExpensesMinor: number; // Draft/pending verification
    // Net Operating Income (NOI = verified rent collections - verified expenses)
    netOperatingIncomeMinor: number;
    isNoiReliable: boolean;
    noiNotice: string;
  };
  operations: {
    openComplaints: number;
    resolvedComplaints: number;
    pendingMaintenance: number;
    completedMaintenance: number;
    housekeepingTaskCompletionRate: number;
    laundryRequestsPending: number;
  };
}

// Property Manager / Warden Analytics
export interface WardenAnalytics {
  scope: 'assigned_property';
  assignedPropertyCount: number;
  reportingPeriod: {
    startDate?: string;
    endDate?: string;
    period: string;
  };
  occupancy: {
    totalBeds: number;
    occupiedBeds: number;
    availableBeds: number;
    maintenanceBeds: number;
    occupancyRatePercentage: number;
    currentResidents: number;
    arrivalsInPeriod: number;
    departuresInPeriod: number;
  };
  attendance: {
    recordsCount: number;
    presentCount: number;
    absentCount: number;
    leaveCount: number;
    lateCount: number;
  };
  visitors: {
    totalVisitors: number;
    expectedVisitors: number;
    checkedInVisitors: number;
    checkedOutVisitors: number;
  };
  operations: {
    openComplaints: number;
    inProgressComplaints: number;
    resolvedComplaints: number;
    pendingMaintenance: number;
    completedMaintenance: number;
    housekeepingTasksTotal: number;
    housekeepingCompleted: number;
    laundryActiveRequests: number;
  };
}

// Student / Tenant Analytics (Own-Record Scope)
export interface StudentAnalytics {
  scope: 'own_record';
  stay: {
    hasActiveStay: boolean;
    propertyId?: string;
    propertyName?: string;
    bedId?: string;
    bedNumber?: string;
    roomNumber?: string;
    checkInDate?: string;
    expectedCheckOutDate?: string;
  };
  financialSummary: {
    currency: string;
    totalBilledMinor: number;
    totalPaidMinor: number;
    totalOutstandingMinor: number;
    unverifiedPaymentsCount: number;
    depositHeldMinor: number;
    depositDeductedMinor: number;
    depositRefundedMinor: number;
    depositStatus?: string;
  };
  activity: {
    openComplaintsCount: number;
    resolvedComplaintsCount: number;
    attendancePresentDays: number;
    attendanceAbsentDays: number;
    activeLaundryRequests: number;
    visitorsLogged: number;
  };
}

export type ExportReportType =
  | 'occupancy_inventory'
  | 'tenants_allocations'
  | 'rent_collection'
  | 'expenses_operating'
  | 'deposits_settlements'
  | 'visitors_attendance'
  | 'service_operations'
  | 'subscriptions_commissions';
