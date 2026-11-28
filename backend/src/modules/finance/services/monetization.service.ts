import { Types } from 'mongoose';
import {
  SubscriptionPlanModel,
  SubscriptionModel,
} from '../../../database/models/finance/Subscription';
import { CommissionModel } from '../../../database/models/finance/Commission';
import { BookingModel } from '../../../database/models/bookings/Booking';
import { BedModel } from '../../../database/models/inventory/Bed';
import { PropertyModel } from '../../../database/models/properties/Property';
import { UserModel } from '../../../database/models/users/User';
import { AuditLogModel } from '../../../database/models/audit/AuditLog';
import { UserAuthorizationContext, ROLE_KEYS } from '../../../authorization/types';
import {
  CreateSubscriptionPlanDto,
  UpdateSubscriptionPlanDto,
  AssignSubscriptionDto,
  ChangeSubscriptionPlanDto,
  CalculateCommissionDto,
  UpdateCommissionStatusDto,
  QuerySubscriptionsDto,
  QueryCommissionsDto,
} from '../validation/monetization.validation';

export class MonetizationError extends Error {
  constructor(message: string, public statusCode = 400) {
    super(message);
    this.name = 'MonetizationError';
  }
}

export class MonetizationService {
  // ==========================================
  // SUBSCRIPTION PLANS (Super Admin)
  // ==========================================
  public static async createPlan(userContext: UserAuthorizationContext, dto: CreateSubscriptionPlanDto) {
    if (userContext.activeRole !== ROLE_KEYS.SUPER_ADMIN) {
      throw new MonetizationError('Only Super Admin can manage subscription plans.', 403);
    }

    const existing = await SubscriptionPlanModel.findOne({ planCode: dto.planCode });
    if (existing) {
      throw new MonetizationError(`Plan code '${dto.planCode}' already exists.`, 409);
    }

    const plan = await SubscriptionPlanModel.create({
      ...dto,
      createdBy: new Types.ObjectId(userContext.internalUserId),
    });

    await AuditLogModel.create({
      actorId: new Types.ObjectId(userContext.internalUserId),
      activeRole: userContext.activeRole,
      action: 'subscription_plan.create',
      entityType: 'subscription_plan',
      entityId: plan._id.toString(),
      after: { planCode: plan.planCode, priceMinor: plan.priceMinor },
      occurredAt: new Date(),
    });

    return plan;
  }

  public static async listPlans(includeInactive = false) {
    const filter = includeInactive ? {} : { isActive: true };
    return SubscriptionPlanModel.find(filter).sort({ priceMinor: 1 }).lean();
  }

  // ==========================================
  // OWNER SUBSCRIPTIONS (Super Admin / Owner)
  // ==========================================
  public static async assignSubscription(
    userContext: UserAuthorizationContext,
    dto: AssignSubscriptionDto
  ) {
    if (userContext.activeRole !== ROLE_KEYS.SUPER_ADMIN && userContext.activeRole !== ROLE_KEYS.HOSTEL_OWNER) {
      throw new MonetizationError('Unauthorized to manage subscriptions.', 403);
    }

    const plan = await SubscriptionPlanModel.findById(dto.planId);
    if (!plan || !plan.isActive) {
      throw new MonetizationError('Selected subscription plan not found or inactive.', 404);
    }

    const now = new Date();
    const periodEnd = new Date(now);
    periodEnd.setMonth(periodEnd.getMonth() + dto.durationMonths);

    const subscription = await SubscriptionModel.create({
      ownerId: new Types.ObjectId(dto.ownerId),
      planId: plan._id,
      propertyIds: dto.propertyIds.map((id) => new Types.ObjectId(id)),
      status: dto.isTrial ? 'trial' : 'active',
      startDate: now,
      currentPeriodStart: now,
      currentPeriodEnd: periodEnd,
      trialEndsAt: dto.isTrial ? periodEnd : undefined,
      autoRenew: true,
      history: [
        {
          action: 'activated',
          toPlanId: plan._id,
          performedBy: new Types.ObjectId(userContext.internalUserId),
          note: `Subscribed to ${plan.name} (${dto.durationMonths} months)`,
          occurredAt: now,
        },
      ],
    });

    await AuditLogModel.create({
      actorId: new Types.ObjectId(userContext.internalUserId),
      activeRole: userContext.activeRole,
      action: 'subscription.assign',
      entityType: 'subscription',
      entityId: subscription._id.toString(),
      after: { ownerId: dto.ownerId, planId: dto.planId, status: subscription.status },
      occurredAt: new Date(),
    });

    return subscription;
  }

  public static async changePlan(
    userContext: UserAuthorizationContext,
    subscriptionId: string,
    dto: ChangeSubscriptionPlanDto
  ) {
    const sub = await SubscriptionModel.findById(subscriptionId);
    if (!sub) {
      throw new MonetizationError('Subscription record not found.', 404);
    }

    if (
      userContext.activeRole !== ROLE_KEYS.SUPER_ADMIN &&
      sub.ownerId.toString() !== userContext.internalUserId
    ) {
      throw new MonetizationError('Unauthorized to change this subscription.', 403);
    }

    const newPlan = await SubscriptionPlanModel.findById(dto.newPlanId);
    if (!newPlan || !newPlan.isActive) {
      throw new MonetizationError('Target plan not found or inactive.', 404);
    }

    const oldPlanId = sub.planId;
    sub.planId = newPlan._id;
    sub.history.push({
      action: 'plan_changed',
      fromPlanId: oldPlanId,
      toPlanId: newPlan._id,
      performedBy: new Types.ObjectId(userContext.internalUserId),
      note: dto.note || `Changed plan to ${newPlan.name}`,
      occurredAt: new Date(),
    });

    await sub.save();
    return sub;
  }

  public static async listSubscriptions(
    userContext: UserAuthorizationContext,
    query: QuerySubscriptionsDto
  ) {
    const filter: any = {};
    if (userContext.activeRole === ROLE_KEYS.HOSTEL_OWNER) {
      filter.ownerId = new Types.ObjectId(userContext.internalUserId);
    } else if (userContext.activeRole === ROLE_KEYS.SUPER_ADMIN) {
      if (query.ownerId) filter.ownerId = new Types.ObjectId(query.ownerId);
    } else {
      throw new MonetizationError('Unauthorized to view subscriptions.', 403);
    }

    if (query.status) filter.status = query.status;

    const page = query.page || 1;
    const limit = query.limit || 20;
    const skip = (page - 1) * limit;

    const [subscriptions, total] = await Promise.all([
      SubscriptionModel.find(filter)
        .populate('planId')
        .populate('ownerId', 'firstName lastName email')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      SubscriptionModel.countDocuments(filter),
    ]);

    return {
      subscriptions,
      pagination: { total, page, limit, totalPages: Math.ceil(total / limit) || 1 },
    };
  }

  // ==========================================
  // COMMISSIONS ENGINE
  // ==========================================
  public static async calculateBookingCommission(
    userContext: UserAuthorizationContext,
    dto: CalculateCommissionDto
  ) {
    // 1. Check duplicate
    const existing = await CommissionModel.findOne({ bookingId: new Types.ObjectId(dto.bookingId) });
    if (existing) {
      throw new MonetizationError('Commission record already generated for this booking.', 409);
    }

    // 2. Fetch booking and associated Bed to determine amount in paise
    const booking = await BookingModel.findById(dto.bookingId).lean();
    if (!booking) {
      throw new MonetizationError('Booking not found.', 404);
    }

    const prop = await PropertyModel.findById(booking.propertyId).lean();
    if (!prop) {
      throw new MonetizationError('Property not found for booking.', 404);
    }

    // Determine booking amount from Bed rent or default to 0
    let bookingAmountMinor = 0;
    if (booking.bedId) {
      const bed = await BedModel.findById(booking.bedId).lean();
      if (bed && typeof bed.rentAmountMinor === 'number') {
        bookingAmountMinor = bed.rentAmountMinor;
      }
    }
    const rateBps = dto.commissionRateBasisPoints;
    const commissionAmountMinor = Math.round((bookingAmountMinor * rateBps) / 10000);

    const commission = await CommissionModel.create({
      bookingId: booking._id,
      propertyId: prop._id,
      ownerId: prop.ownerId,
      bookingAmountMinor,
      commissionRateBasisPoints: rateBps,
      commissionAmountMinor,
      currency: 'INR',
      status: 'pending',
      history: [
        {
          status: 'pending',
          actorId: new Types.ObjectId(userContext.internalUserId),
          note: `Commission calculated at ${(rateBps / 100).toFixed(2)}% on ₹${(bookingAmountMinor / 100).toFixed(2)}`,
          occurredAt: new Date(),
        },
      ],
    });

    return commission;
  }

  public static async updateCommissionStatus(
    userContext: UserAuthorizationContext,
    commissionId: string,
    dto: UpdateCommissionStatusDto
  ) {
    if (userContext.activeRole !== ROLE_KEYS.SUPER_ADMIN) {
      throw new MonetizationError('Only Super Admin can update commission payout status.', 403);
    }

    const comm = await CommissionModel.findById(commissionId);
    if (!comm) {
      throw new MonetizationError('Commission record not found.', 404);
    }

    comm.status = dto.status;
    if (dto.status === 'paid') {
      comm.payoutRef = dto.payoutRef;
      comm.payoutDate = new Date();
    } else if (dto.status === 'reversed') {
      comm.reversalReason = dto.reversalReason;
      comm.reversedAt = new Date();
    }

    comm.history.push({
      status: dto.status,
      actorId: new Types.ObjectId(userContext.internalUserId),
      note: dto.payoutRef ? `Payout Ref: ${dto.payoutRef}` : dto.reversalReason,
      occurredAt: new Date(),
    });

    await comm.save();
    return comm;
  }

  public static async listCommissions(
    userContext: UserAuthorizationContext,
    query: QueryCommissionsDto
  ) {
    const filter: any = {};
    if (userContext.activeRole === ROLE_KEYS.HOSTEL_OWNER) {
      filter.ownerId = new Types.ObjectId(userContext.internalUserId);
    } else if (userContext.activeRole === ROLE_KEYS.SUPER_ADMIN) {
      if (query.ownerId) filter.ownerId = new Types.ObjectId(query.ownerId);
      if (query.propertyId) filter.propertyId = new Types.ObjectId(query.propertyId);
    } else {
      throw new MonetizationError('Unauthorized to view commissions.', 403);
    }

    if (query.status) filter.status = query.status;

    const page = query.page || 1;
    const limit = query.limit || 20;
    const skip = (page - 1) * limit;

    const [commissions, total] = await Promise.all([
      CommissionModel.find(filter)
        .populate('propertyId', 'name city')
        .populate('bookingId', 'bookingReference totalAmountMinor')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      CommissionModel.countDocuments(filter),
    ]);

    return {
      commissions,
      pagination: { total, page, limit, totalPages: Math.ceil(total / limit) || 1 },
    };
  }
}
