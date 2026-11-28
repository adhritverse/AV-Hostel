export type PlanBillingCycle = 'monthly' | 'quarterly' | 'annual';
export type SubscriptionStatus = 'trial' | 'active' | 'past_due' | 'expired' | 'cancelled';
export type CommissionStatus = 'pending' | 'payable' | 'paid' | 'reversed';

export interface SubscriptionPlan {
  _id: string;
  planCode: string;
  name: string;
  description?: string;
  billingCycle: PlanBillingCycle;
  priceMinor: number;
  currency: string;
  maxProperties: number;
  maxBeds: number;
  features: string[];
  isActive: boolean;
}

export interface Subscription {
  _id: string;
  ownerId: any;
  planId: any;
  propertyIds: string[];
  status: SubscriptionStatus;
  startDate: string;
  currentPeriodStart: string;
  currentPeriodEnd: string;
  trialEndsAt?: string;
  autoRenew: boolean;
  history: any[];
}

export interface Commission {
  _id: string;
  bookingId: any;
  propertyId: any;
  ownerId: any;
  bookingAmountMinor: number;
  commissionRateBasisPoints: number;
  commissionAmountMinor: number;
  currency: string;
  status: CommissionStatus;
  payoutRef?: string;
  payoutDate?: string;
  reversalReason?: string;
  createdAt: string;
}
