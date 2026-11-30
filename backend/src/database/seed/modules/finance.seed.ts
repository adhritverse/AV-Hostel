import { Types } from 'mongoose';
import { InvoiceModel } from '../../models/finance/Invoice';
import { ManualPaymentModel } from '../../models/finance/ManualPayment';
import { DepositModel } from '../../models/finance/Deposit';
import { ExpenseModel } from '../../models/finance/Expense';
import { SubscriptionPlanModel, SubscriptionModel } from '../../models/finance/Subscription';
import { getDeterministicObjectId } from '../helpers/ids';
import { relativeDate } from '../helpers/dates';
import { SeededUsersResult } from './users.seed';
import { SeededPropertiesResult } from './properties.seed';
import { SeededBookingsAndTenantsResult } from './bookings.seed';

export async function seedFinance(
  users: SeededUsersResult,
  propertiesResult: SeededPropertiesResult,
  tenantsResult: SeededBookingsAndTenantsResult
): Promise<{
  invoicesCount: number;
  paymentsCount: number;
  depositsCount: number;
  expensesCount: number;
  plansCount: number;
  subscriptionsCount: number;
}> {
  const primaryProp = propertiesResult.primaryProperty;
  const tenants = tenantsResult.tenants;
  const ownerUser = users.owners[0];
  const pmUser = users.propertyManagers[0];

  let invoicesCount = 0;
  let paymentsCount = 0;
  let depositsCount = 0;
  let expensesCount = 0;
  let plansCount = 0;
  let subscriptionsCount = 0;

  // 1. Subscription Plans
  const plans = [
    {
      code: 'GROWTH',
      name: 'Growth Hostel Operator Plan',
      cycle: 'monthly' as const,
      priceMinor: 499900,
      maxProps: 3,
      maxBeds: 50,
      features: ['inventory', 'attendance', 'finance', 'notices', 'complaints'],
    },
    {
      code: 'SCALE_ENTERPRISE',
      name: 'Enterprise Co-Living Operator Plan',
      cycle: 'annual' as const,
      priceMinor: 4999900,
      maxProps: 15,
      maxBeds: 500,
      features: ['inventory', 'attendance', 'finance', 'notices', 'complaints', 'food_services', 'analytics_export', 'priority_support'],
    },
  ];

  const seededPlans: any[] = [];
  for (const p of plans) {
    const plId = getDeterministicObjectId(`plan_${p.code}`);
    const plan = await SubscriptionPlanModel.findOneAndUpdate(
      { planCode: p.code },
      {
        $set: {
          _id: plId,
          planCode: p.code,
          name: p.name,
          billingCycle: p.cycle,
          priceMinor: p.priceMinor,
          currency: 'INR',
          maxProperties: p.maxProps,
          maxBeds: p.maxBeds,
          features: p.features,
          isActive: true,
          createdBy: users.superAdmin._id,
        },
      },
      { upsert: true, new: true }
    );
    seededPlans.push(plan);
    plansCount++;
  }

  // Active Subscription for Owner
  const subId = getDeterministicObjectId(`sub_owner_${ownerUser._id}`);
  await SubscriptionModel.findOneAndUpdate(
    { _id: subId },
    {
      $set: {
        ownerId: ownerUser._id,
        planId: seededPlans[0]._id,
        propertyIds: [primaryProp._id, propertiesResult.properties[1]._id],
        status: 'active',
        startDate: relativeDate(-60),
        currentPeriodStart: relativeDate(-30),
        currentPeriodEnd: relativeDate(335),
        autoRenew: true,
        lastPaymentRef: 'UPI-TXN-SUB-99881',
      },
    },
    { upsert: true }
  );
  subscriptionsCount++;

  // 2. Deposits for Active Residents
  for (let idx = 0; idx < tenants.length; idx++) {
    const t = tenants[idx];
    const depId = getDeterministicObjectId(`deposit_${primaryProp._id}_${t._id}`);
    await DepositModel.findOneAndUpdate(
      { tenantId: t._id, propertyId: primaryProp._id },
      {
        $set: {
          _id: depId,
          tenantId: t._id,
          propertyId: primaryProp._id,
          amountMinor: 2800000, // ₹28,000 security deposit
          status: 'held',
          deductions: [],
          totalDeductionsMinor: 0,
          refundedAmountMinor: 0,
          evidenceRefs: [],
          isDeleted: false,
        },
      },
      { upsert: true }
    );
    depositsCount++;
  }

  // 3. Rent Invoices (Paid, Partially Paid, Overdue, Upcoming)
  // Tenant 0: Fully Paid Invoices (Last month and current month)
  const t0 = tenants[0];
  const inv0Id = getDeterministicObjectId(`inv_${t0._id}_2026_11`);
  const inv0 = await InvoiceModel.findOneAndUpdate(
    { invoiceNumber: `INV-${primaryProp.name.substring(0, 3).toUpperCase()}-202611-001` },
    {
      $set: {
        _id: inv0Id,
        tenantId: t0._id,
        propertyId: primaryProp._id,
        invoiceNumber: `INV-${primaryProp.name.substring(0, 3).toUpperCase()}-202611-001`,
        periodStart: relativeDate(-30),
        periodEnd: relativeDate(0),
        dueDate: relativeDate(-25),
        lineItems: [
          { description: 'Monthly Room Rent (Double Sharing)', amountMinor: 1400000, category: 'rent' },
          { description: 'Mess & Meal Subscription', amountMinor: 450000, category: 'other' },
        ],
        totalMinor: 1850000,
        balanceMinor: 0,
        status: 'paid',
        paidAt: relativeDate(-26),
        createdBy: ownerUser._id,
        isDeleted: false,
      },
    },
    { upsert: true, new: true }
  );
  invoicesCount++;

  // Payment for inv0
  const pay0Id = getDeterministicObjectId(`pay_${inv0._id}`);
  await ManualPaymentModel.findOneAndUpdate(
    { invoiceId: inv0._id },
    {
      $set: {
        _id: pay0Id,
        invoiceId: inv0._id,
        tenantId: t0._id,
        propertyId: primaryProp._id,
        amountMinor: 1850000,
        mode: 'upi',
        reference: 'UPI/20261105/9981827718',
        idempotencyKey: `seed_pay_${inv0._id}`,
        status: 'verified',
        verifiedBy: pmUser._id,
        verifiedAt: relativeDate(-26),
        recordedBy: pmUser._id,
        paymentDate: relativeDate(-26),
      },
    },
    { upsert: true }
  );
  paymentsCount++;

  // Tenant 1: Partially Paid Invoice (Paid rent, balance remaining for food)
  const t1 = tenants[1];
  const inv1Id = getDeterministicObjectId(`inv_${t1._id}_2026_11`);
  const inv1 = await InvoiceModel.findOneAndUpdate(
    { invoiceNumber: `INV-${primaryProp.name.substring(0, 3).toUpperCase()}-202611-002` },
    {
      $set: {
        _id: inv1Id,
        tenantId: t1._id,
        propertyId: primaryProp._id,
        invoiceNumber: `INV-${primaryProp.name.substring(0, 3).toUpperCase()}-202611-002`,
        periodStart: relativeDate(-30),
        periodEnd: relativeDate(0),
        dueDate: relativeDate(-20),
        lineItems: [
          { description: 'Monthly Room Rent (Double Sharing)', amountMinor: 1400000, category: 'rent' },
          { description: 'Mess & Food Services', amountMinor: 450000, category: 'other' },
        ],
        totalMinor: 1850000,
        balanceMinor: 450000, // ₹4,500 outstanding
        status: 'partially_paid',
        createdBy: ownerUser._id,
        isDeleted: false,
      },
    },
    { upsert: true, new: true }
  );
  invoicesCount++;

  // Partial payment for inv1
  const pay1Id = getDeterministicObjectId(`pay_${inv1._id}`);
  await ManualPaymentModel.findOneAndUpdate(
    { invoiceId: inv1._id },
    {
      $set: {
        _id: pay1Id,
        invoiceId: inv1._id,
        tenantId: t1._id,
        propertyId: primaryProp._id,
        amountMinor: 1400000,
        mode: 'bank_transfer',
        reference: 'NEFT-HDFC-9912001',
        idempotencyKey: `seed_pay_${inv1._id}`,
        status: 'verified',
        verifiedBy: pmUser._id,
        verifiedAt: relativeDate(-19),
        recordedBy: pmUser._id,
        paymentDate: relativeDate(-19),
      },
    },
    { upsert: true }
  );
  paymentsCount++;

  // Tenant 2: Overdue Invoice
  const t2 = tenants[2];
  const inv2Id = getDeterministicObjectId(`inv_${t2._id}_2026_11`);
  await InvoiceModel.findOneAndUpdate(
    { invoiceNumber: `INV-${primaryProp.name.substring(0, 3).toUpperCase()}-202611-003` },
    {
      $set: {
        _id: inv2Id,
        tenantId: t2._id,
        propertyId: primaryProp._id,
        invoiceNumber: `INV-${primaryProp.name.substring(0, 3).toUpperCase()}-202611-003`,
        periodStart: relativeDate(-30),
        periodEnd: relativeDate(0),
        dueDate: relativeDate(-5), // 5 days overdue
        lineItems: [
          { description: 'Monthly Room Rent (Single Room)', amountMinor: 2200000, category: 'rent' },
        ],
        totalMinor: 2200000,
        balanceMinor: 2200000,
        status: 'overdue',
        createdBy: ownerUser._id,
        isDeleted: false,
      },
    },
    { upsert: true }
  );
  invoicesCount++;

  // Tenant 3: Issued / Upcoming Invoice for next period
  const t3 = tenants[3];
  const inv3Id = getDeterministicObjectId(`inv_${t3._id}_2026_12`);
  await InvoiceModel.findOneAndUpdate(
    { invoiceNumber: `INV-${primaryProp.name.substring(0, 3).toUpperCase()}-202612-004` },
    {
      $set: {
        _id: inv3Id,
        tenantId: t3._id,
        propertyId: primaryProp._id,
        invoiceNumber: `INV-${primaryProp.name.substring(0, 3).toUpperCase()}-202612-004`,
        periodStart: relativeDate(0),
        periodEnd: relativeDate(30),
        dueDate: relativeDate(5), // Due in 5 days
        lineItems: [
          { description: 'Advance Monthly Room Rent (Double Sharing)', amountMinor: 1400000, category: 'rent' },
        ],
        totalMinor: 1400000,
        balanceMinor: 1400000,
        status: 'issued',
        createdBy: ownerUser._id,
        isDeleted: false,
      },
    },
    { upsert: true }
  );
  invoicesCount++;

  // 4. Property Expenses (Operating expenses)
  const expenses = [
    {
      title: 'Bescom Commercial Electricity Bill - Floor 1 & 2',
      category: 'utilities_electricity' as const,
      amountMinor: 2450000,
      mode: 'bank_transfer' as const,
      vendor: 'Bangalore Electricity Supply Company Ltd',
      status: 'verified' as const,
    },
    {
      title: 'ACT Fibernet 1Gbps Dedicated Leased Line Internet',
      category: 'utilities_internet' as const,
      amountMinor: 650000,
      mode: 'upi' as const,
      vendor: 'ACT Fibernet Ltd',
      status: 'verified' as const,
    },
    {
      title: 'Hostel Mess Vegetable & Grocery Bulk Purchase',
      category: 'food_groceries' as const,
      amountMinor: 1850000,
      mode: 'upi' as const,
      vendor: 'City Mart Wholesale',
      status: 'verified' as const,
    },
    {
      title: 'Security Staff Monthly Salary (2 Guards)',
      category: 'staff_salary' as const,
      amountMinor: 3800000,
      mode: 'bank_transfer' as const,
      vendor: 'SIS Security Solutions Pvt Ltd',
      status: 'verified' as const,
    },
  ];

  for (let i = 0; i < expenses.length; i++) {
    const ex = expenses[i];
    const exId = getDeterministicObjectId(`exp_${primaryProp._id}_${i}`);
    await ExpenseModel.findOneAndUpdate(
      { _id: exId },
      {
        $set: {
          propertyId: primaryProp._id,
          title: ex.title,
          category: ex.category,
          amountMinor: ex.amountMinor,
          currency: 'INR',
          expenseDate: relativeDate(-10),
          accountingPeriod: '2026-11',
          vendorName: ex.vendor,
          paymentMode: ex.mode,
          status: ex.status,
          recordedBy: pmUser._id,
          verifiedBy: ownerUser._id,
          verifiedAt: relativeDate(-5),
          receipts: [],
          isDeleted: false,
        },
      },
      { upsert: true }
    );
    expensesCount++;
  }

  return {
    invoicesCount,
    paymentsCount,
    depositsCount,
    expensesCount,
    plansCount,
    subscriptionsCount,
  };
}
