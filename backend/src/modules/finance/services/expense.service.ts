import { Types } from 'mongoose';
import { ExpenseModel, IExpense } from '../../../database/models/finance/Expense';
import { ManualPaymentModel } from '../../../database/models/finance/ManualPayment';
import { DepositModel } from '../../../database/models/finance/Deposit';
import { PropertyModel } from '../../../database/models/properties/Property';
import { AuditLogModel } from '../../../database/models/audit/AuditLog';
import { UserAuthorizationContext, ROLE_KEYS } from '../../../authorization/types';
import {
  SanitizedExpense,
  ExpenseListResponse,
  PropertyFinancialSummary,
  CategoryExpenseBreakdown,
} from '../types/expense.types';
import {
  RecordExpenseDto,
  VerifyExpenseDto,
  ReverseExpenseDto,
  QueryExpensesDto,
  ExpenseSummaryQueryDto,
} from '../validation/expense.validation';

export class ExpenseNotFoundError extends Error {
  constructor(message = 'Expense record not found.') {
    super(message);
    this.name = 'ExpenseNotFoundError';
  }
}

export class UnauthorizedExpenseActionError extends Error {
  constructor(message = 'Not authorized to perform this expense operation.') {
    super(message);
    this.name = 'UnauthorizedExpenseActionError';
  }
}

export class InvalidExpenseStateError extends Error {
  constructor(message = 'Invalid expense state transition.') {
    super(message);
    this.name = 'InvalidExpenseStateError';
  }
}

export class ExpenseService {
  /**
   * Helper: ensure caller has access to the given propertyId according to RBAC.
   */
  private static async assertPropertyScope(
    userContext: UserAuthorizationContext,
    propertyId: string
  ): Promise<any> {
    const property = await PropertyModel.findById(propertyId).lean();
    if (!property || property.isDeleted) {
      throw new ExpenseNotFoundError('Property not found.');
    }

    if (userContext.activeRole === ROLE_KEYS.SUPER_ADMIN) {
      return property;
    }

    if (userContext.activeRole === ROLE_KEYS.PLATFORM_MANAGER) {
      const assignedCities = userContext.activeRoleAssignment.scopeIds || [];
      if (!assignedCities.includes(property.city)) {
        throw new ExpenseNotFoundError('Property not found.');
      }
      return property;
    }

    if (userContext.activeRole === ROLE_KEYS.HOSTEL_OWNER) {
      if (property.ownerId.toString() !== userContext.internalUserId) {
        throw new ExpenseNotFoundError('Property not found.');
      }
      return property;
    }

    if (userContext.activeRole === ROLE_KEYS.PROPERTY_MANAGER_WARDEN) {
      const assignedPropIds = userContext.activeRoleAssignment.scopeIds || [];
      if (!assignedPropIds.includes(property._id.toString())) {
        throw new ExpenseNotFoundError('Property not found.');
      }
      return property;
    }

    throw new UnauthorizedExpenseActionError('Tenant users cannot access property expenses.');
  }

  /**
   * Helper: sanitize expense document for API response.
   */
  public static sanitizeExpense(expense: any, propertyName?: string): SanitizedExpense {
    const doc = expense.toObject ? expense.toObject() : expense;
    return {
      id: doc._id.toString(),
      propertyId: doc.propertyId?.toString?.() || doc.propertyId,
      propertyName,
      title: doc.title,
      category: doc.category,
      description: doc.description,
      amountMinor: doc.amountMinor,
      currency: doc.currency || 'INR',
      expenseDate: doc.expenseDate instanceof Date ? doc.expenseDate.toISOString() : new Date(doc.expenseDate).toISOString(),
      accountingPeriod: doc.accountingPeriod,
      vendorName: doc.vendorName,
      vendorContact: doc.vendorContact,
      vendorGst: doc.vendorGst,
      paymentMode: doc.paymentMode || 'bank_transfer',
      referenceNumber: doc.referenceNumber,
      receipts: doc.receipts || [],
      status: doc.status,
      recordedBy: doc.recordedBy?.toString?.() || doc.recordedBy,
      verifiedBy: doc.verifiedBy?.toString?.() || doc.verifiedBy,
      verifiedAt: doc.verifiedAt ? (doc.verifiedAt instanceof Date ? doc.verifiedAt.toISOString() : new Date(doc.verifiedAt).toISOString()) : undefined,
      rejectionReason: doc.rejectionReason,
      reversalReason: doc.reversalReason,
      reversedAt: doc.reversedAt ? (doc.reversedAt instanceof Date ? doc.reversedAt.toISOString() : new Date(doc.reversedAt).toISOString()) : undefined,
      createdAt: doc.createdAt instanceof Date ? doc.createdAt.toISOString() : new Date(doc.createdAt).toISOString(),
      updatedAt: doc.updatedAt instanceof Date ? doc.updatedAt.toISOString() : new Date(doc.updatedAt).toISOString(),
    };
  }

  /**
   * Record a new property expense.
   */
  public static async recordExpense(
    userContext: UserAuthorizationContext,
    dto: RecordExpenseDto
  ): Promise<SanitizedExpense> {
    await this.assertPropertyScope(userContext, dto.propertyId);

    const expenseDate = new Date(dto.expenseDate);
    const accountingPeriod =
      dto.accountingPeriod ||
      `${expenseDate.getFullYear()}-${String(expenseDate.getMonth() + 1).padStart(2, '0')}`;

    // Owners and Super Admins auto-verify; Wardens create verified or pending_verification based on role
    const initialStatus =
      userContext.activeRole === ROLE_KEYS.PROPERTY_MANAGER_WARDEN
        ? 'pending_verification'
        : 'verified';

    const expense = await ExpenseModel.create({
      propertyId: new Types.ObjectId(dto.propertyId),
      title: dto.title,
      category: dto.category,
      description: dto.description,
      amountMinor: dto.amountMinor,
      currency: dto.currency || 'INR',
      expenseDate,
      accountingPeriod,
      vendorName: dto.vendorName,
      vendorContact: dto.vendorContact,
      vendorGst: dto.vendorGst,
      paymentMode: dto.paymentMode || 'bank_transfer',
      referenceNumber: dto.referenceNumber,
      receipts: dto.receipts || [],
      status: initialStatus,
      recordedBy: new Types.ObjectId(userContext.internalUserId),
      verifiedBy: initialStatus === 'verified' ? new Types.ObjectId(userContext.internalUserId) : undefined,
      verifiedAt: initialStatus === 'verified' ? new Date() : undefined,
    });

    // Record audit log
    await AuditLogModel.create({
      actorId: new Types.ObjectId(userContext.internalUserId),
      activeRole: userContext.activeRole,
      action: 'expense.record',
      entityType: 'expense',
      entityId: expense._id.toString(),
      scope: dto.propertyId,
      after: {
        amountMinor: dto.amountMinor,
        category: dto.category,
        status: initialStatus,
        accountingPeriod,
      },
      occurredAt: new Date(),
    });

    return this.sanitizeExpense(expense);
  }

  /**
   * Verify or reject an expense (Hostel Owner / Super Admin only).
   */
  public static async verifyExpense(
    userContext: UserAuthorizationContext,
    expenseId: string,
    dto: VerifyExpenseDto
  ): Promise<SanitizedExpense> {
    const expense = await ExpenseModel.findOne({ _id: expenseId, isDeleted: false });
    if (!expense) {
      throw new ExpenseNotFoundError();
    }

    await this.assertPropertyScope(userContext, expense.propertyId.toString());

    // Only owners and super admins can verify expenses
    if (
      userContext.activeRole !== ROLE_KEYS.HOSTEL_OWNER &&
      userContext.activeRole !== ROLE_KEYS.SUPER_ADMIN
    ) {
      throw new UnauthorizedExpenseActionError('Only hostel owners or super admins can verify expenses.');
    }

    if (expense.status === 'verified' && dto.action === 'verify') {
      return this.sanitizeExpense(expense);
    }

    if (expense.status === 'reversed') {
      throw new InvalidExpenseStateError('Cannot modify a reversed expense.');
    }

    const previousStatus = expense.status;

    if (dto.action === 'verify') {
      expense.status = 'verified';
      expense.verifiedBy = new Types.ObjectId(userContext.internalUserId);
      expense.verifiedAt = new Date();
      expense.rejectionReason = undefined;
    } else {
      expense.status = 'rejected';
      expense.rejectionReason = dto.rejectionReason || 'Expense rejected by property owner.';
    }

    await expense.save();

    await AuditLogModel.create({
      actorId: new Types.ObjectId(userContext.internalUserId),
      activeRole: userContext.activeRole,
      action: `expense.${dto.action}`,
      entityType: 'expense',
      entityId: expense._id.toString(),
      scope: expense.propertyId.toString(),
      before: { status: previousStatus },
      after: { status: expense.status, reason: dto.rejectionReason },
      occurredAt: new Date(),
    });

    return this.sanitizeExpense(expense);
  }

  /**
   * Reverse a verified expense (correction/reversal preserving auditable trail).
   */
  public static async reverseExpense(
    userContext: UserAuthorizationContext,
    expenseId: string,
    dto: ReverseExpenseDto
  ): Promise<SanitizedExpense> {
    const expense = await ExpenseModel.findOne({ _id: expenseId, isDeleted: false });
    if (!expense) {
      throw new ExpenseNotFoundError();
    }

    await this.assertPropertyScope(userContext, expense.propertyId.toString());

    if (
      userContext.activeRole !== ROLE_KEYS.HOSTEL_OWNER &&
      userContext.activeRole !== ROLE_KEYS.SUPER_ADMIN
    ) {
      throw new UnauthorizedExpenseActionError('Only hostel owners or super admins can reverse expenses.');
    }

    if (expense.status === 'reversed') {
      throw new InvalidExpenseStateError('Expense is already reversed.');
    }

    const previousStatus = expense.status;
    expense.status = 'reversed';
    expense.reversalReason = dto.reversalReason;
    expense.reversedAt = new Date();

    await expense.save();

    await AuditLogModel.create({
      actorId: new Types.ObjectId(userContext.internalUserId),
      activeRole: userContext.activeRole,
      action: 'expense.reverse',
      entityType: 'expense',
      entityId: expense._id.toString(),
      scope: expense.propertyId.toString(),
      before: { status: previousStatus },
      after: { status: 'reversed', reversalReason: dto.reversalReason },
      occurredAt: new Date(),
    });

    return this.sanitizeExpense(expense);
  }

  /**
   * List expenses with filters and pagination.
   */
  public static async listExpenses(
    userContext: UserAuthorizationContext,
    query: QueryExpensesDto
  ): Promise<ExpenseListResponse> {
    if (userContext.activeRole === ROLE_KEYS.STUDENT_TENANT) {
      throw new UnauthorizedExpenseActionError('Tenant users cannot view property expenses.');
    }

    const filter: any = { isDeleted: false };

    if (query.propertyId) {
      await this.assertPropertyScope(userContext, query.propertyId);
      filter.propertyId = new Types.ObjectId(query.propertyId);
    } else {
      if (userContext.activeRole === ROLE_KEYS.HOSTEL_OWNER) {
        const ownedProps = await PropertyModel.find({
          ownerId: userContext.internalUserId,
          isDeleted: false,
        }).select('_id');
        filter.propertyId = { $in: ownedProps.map((p) => p._id) };
      } else if (userContext.activeRole === ROLE_KEYS.PROPERTY_MANAGER_WARDEN) {
        const assignedIds = userContext.activeRoleAssignment.scopeIds || [];
        filter.propertyId = { $in: assignedIds.map((id) => new Types.ObjectId(id)) };
      } else if (userContext.activeRole === ROLE_KEYS.PLATFORM_MANAGER) {
        const assignedCities = userContext.activeRoleAssignment.scopeIds || [];
        const cityProps = await PropertyModel.find({
          city: { $in: assignedCities },
          isDeleted: false,
        }).select('_id');
        filter.propertyId = { $in: cityProps.map((p) => p._id) };
      }
    }

    if (query.category) {
      filter.category = query.category;
    }

    if (query.status) {
      filter.status = query.status;
    }

    if (query.accountingPeriod) {
      filter.accountingPeriod = query.accountingPeriod;
    }

    if (query.startDate || query.endDate) {
      filter.expenseDate = {};
      if (query.startDate) filter.expenseDate.$gte = new Date(query.startDate);
      if (query.endDate) filter.expenseDate.$lte = new Date(query.endDate);
    }

    const page = query.page || 1;
    const limit = query.limit || 20;
    const skip = (page - 1) * limit;

    const [expenses, total] = await Promise.all([
      ExpenseModel.find(filter)
        .sort({ expenseDate: -1, createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      ExpenseModel.countDocuments(filter),
    ]);

    return {
      expenses: expenses.map((e) => this.sanitizeExpense(e)),
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit) || 1,
      },
    };
  }

  /**
   * Get single expense by ID.
   */
  public static async getExpenseById(
    userContext: UserAuthorizationContext,
    expenseId: string
  ): Promise<SanitizedExpense> {
    const expense = await ExpenseModel.findOne({ _id: expenseId, isDeleted: false }).lean();
    if (!expense) {
      throw new ExpenseNotFoundError();
    }

    const property = await this.assertPropertyScope(userContext, expense.propertyId.toString());
    return this.sanitizeExpense(expense, property.name);
  }

  /**
   * Financial summary and cash-flow reporting for a property.
   */
  public static async getPropertyFinancialSummary(
    userContext: UserAuthorizationContext,
    query: ExpenseSummaryQueryDto
  ): Promise<PropertyFinancialSummary> {
    const property = await this.assertPropertyScope(userContext, query.propertyId);

    const expenseFilter: any = {
      propertyId: new Types.ObjectId(query.propertyId),
      status: 'verified',
      isDeleted: false,
    };

    const paymentFilter: any = {
      propertyId: new Types.ObjectId(query.propertyId),
      status: 'verified',
      isDeleted: false,
    };

    if (query.accountingPeriod) {
      expenseFilter.accountingPeriod = query.accountingPeriod;
    }

    if (query.startDate || query.endDate) {
      expenseFilter.expenseDate = {};
      paymentFilter.paidAt = {};
      if (query.startDate) {
        expenseFilter.expenseDate.$gte = new Date(query.startDate);
        paymentFilter.paidAt.$gte = new Date(query.startDate);
      }
      if (query.endDate) {
        expenseFilter.expenseDate.$lte = new Date(query.endDate);
        paymentFilter.paidAt.$lte = new Date(query.endDate);
      }
    }

    // 1. Aggregate expenses by category
    const categoryAgg = await ExpenseModel.aggregate([
      { $match: expenseFilter },
      {
        $group: {
          _id: '$category',
          totalMinor: { $sum: '$amountMinor' },
          count: { $sum: 1 },
        },
      },
    ]);

    const expensesByCategory: CategoryExpenseBreakdown[] = categoryAgg.map((item) => ({
      category: item._id,
      totalMinor: item.totalMinor,
      count: item.count,
    }));

    const totalExpensesMinor = expensesByCategory.reduce((acc, curr) => acc + curr.totalMinor, 0);

    // 2. Aggregate verified income (payments)
    const incomeAgg = await ManualPaymentModel.aggregate([
      { $match: paymentFilter },
      {
        $group: {
          _id: null,
          totalIncomeMinor: { $sum: '$amountPaidMinor' },
        },
      },
    ]);

    const totalIncomeMinor = incomeAgg.length > 0 ? incomeAgg[0].totalIncomeMinor : 0;

    // 3. Aggregate held security deposits
    const depositAgg = await DepositModel.aggregate([
      {
        $match: {
          propertyId: new Types.ObjectId(query.propertyId),
          status: 'held',
          isDeleted: false,
        },
      },
      {
        $group: {
          _id: null,
          totalDepositsHeldMinor: { $sum: '$balanceMinor' },
        },
      },
    ]);

    const totalDepositsHeldMinor = depositAgg.length > 0 ? depositAgg[0].totalDepositsHeldMinor : 0;

    return {
      propertyId: query.propertyId,
      propertyName: property.name,
      accountingPeriod: query.accountingPeriod,
      totalIncomeMinor,
      totalExpensesMinor,
      netOperatingIncomeMinor: totalIncomeMinor - totalExpensesMinor,
      totalDepositsHeldMinor,
      expensesByCategory,
    };
  }
}
