import { Types } from 'mongoose';
import { PropertyModel } from '../../../database/models/properties/Property';
import { BedModel } from '../../../database/models/inventory/Bed';
import { TenantModel } from '../../../database/models/tenants/Tenant';
import { AllocationModel } from '../../../database/models/tenants/Allocation';
import { InvoiceModel } from '../../../database/models/finance/Invoice';
import { ManualPaymentModel } from '../../../database/models/finance/ManualPayment';
import { ExpenseModel } from '../../../database/models/finance/Expense';
import { DepositModel } from '../../../database/models/finance/Deposit';
import { VisitorModel } from '../../../database/models/operations/Visitor';
import { AttendanceModel } from '../../../database/models/operations/Attendance';
import { HousekeepingTaskModel } from '../../../database/models/operations/HousekeepingTask';
import { LaundryRequestModel } from '../../../database/models/operations/LaundryRequest';
import { CommissionModel, SubscriptionModel } from '../../../database/models/finance';
import { UserAuthorizationContext, ROLE_KEYS } from '../../../authorization/types';
import { ExportReportQueryInput } from '../validation/analytics.validation';
import { AnalyticsService } from './analytics.service';
import { buildCitiesRegex } from '../../../shared/city-scope.utils';

export class ReportExportService {
  /**
   * Helper to format values as CSV row with CSV formula injection mitigation.
   * If a string value starts with =, +, -, @, \t, or \r, it is prefixed with a single quote (').
   */
  private static toCsvRow(values: (string | number | boolean | null | undefined)[]): string {
    return values
      .map((val) => {
        if (val === null || val === undefined) return '""';
        let str = String(val);
        // Formula injection mitigation (OWASP CSV Injection)
        if (str.length > 0 && /^[=+\-@\t\r]/.test(str)) {
          str = `'${str}`;
        }
        str = str.replace(/"/g, '""');
        return `"${str}"`;
      })
      .join(',');
  }

  /**
   * Resolves authorized property IDs for the requesting user context.
   */
  private static async resolvePermittedPropertyIds(
    userContext: UserAuthorizationContext,
    targetPropertyId?: string
  ): Promise<Types.ObjectId[]> {
    let propFilter: any = { isDeleted: { $ne: true } };

    if (userContext.activeRole === ROLE_KEYS.SUPER_ADMIN) {
      // Global
    } else if (userContext.activeRole === ROLE_KEYS.PLATFORM_MANAGER) {
      const assignedCities = userContext.activeRoleAssignment.scopeIds || [];
      const cityRegex = buildCitiesRegex(assignedCities);
      if (cityRegex) propFilter.city = cityRegex;
      else propFilter.city = { $in: assignedCities };
    } else if (userContext.activeRole === ROLE_KEYS.HOSTEL_OWNER) {
      propFilter.ownerId = new Types.ObjectId(userContext.internalUserId);
    } else if (userContext.activeRole === ROLE_KEYS.PROPERTY_MANAGER_WARDEN) {
      const assigned = (userContext.activeRoleAssignment.scopeIds || []).map((id) => new Types.ObjectId(id));
      propFilter._id = { $in: assigned };
    } else {
      return [];
    }

    if (targetPropertyId && Types.ObjectId.isValid(targetPropertyId)) {
      const targetObjId = new Types.ObjectId(targetPropertyId);
      if (userContext.activeRole === ROLE_KEYS.PROPERTY_MANAGER_WARDEN) {
        const assigned = (userContext.activeRoleAssignment.scopeIds || []).map((id) => id.toString());
        if (!assigned.includes(targetPropertyId)) {
          return [];
        }
      }
      propFilter._id = targetObjId;
    }

    const properties = await PropertyModel.find(propFilter).select('_id');
    return properties.map((p) => p._id);
  }

  /**
   * Generates downloadable CSV or structured JSON report.
   */
  public static async generateReport(
    userContext: UserAuthorizationContext,
    query: ExportReportQueryInput
  ): Promise<{ filename: string; contentType: string; data: string | object }> {
    // 1. Role-level permission guard before any database query
    if (
      (query.reportType === 'rent_collection' ||
        query.reportType === 'expenses_operating' ||
        query.reportType === 'deposits_settlements') &&
      userContext.activeRole !== ROLE_KEYS.SUPER_ADMIN &&
      userContext.activeRole !== ROLE_KEYS.HOSTEL_OWNER
    ) {
      throw new Error('FORBIDDEN_FINANCIAL_REPORT_ACCESS');
    }

    if (
      query.reportType === 'subscriptions_commissions' &&
      userContext.activeRole !== ROLE_KEYS.SUPER_ADMIN
    ) {
      throw new Error('FORBIDDEN_PLATFORM_REPORT_ACCESS');
    }

    const propertyIds = await this.resolvePermittedPropertyIds(userContext, query.propertyId);
    const { startDate, endDate, period } = AnalyticsService.resolvePeriodDates(query);
    const generationDate = new Date().toISOString();
    const queryLimit = query.limit || 1000;

    const dateMatch: any = {};
    if (startDate || endDate) {
      dateMatch.createdAt = {};
      if (startDate) dateMatch.createdAt.$gte = startDate;
      if (endDate) dateMatch.createdAt.$lte = endDate;
    }

    switch (query.reportType) {
      // 1. Occupancy & Inventory Report
      case 'occupancy_inventory': {
        const beds = await BedModel.find({
          propertyId: { $in: propertyIds },
          isDeleted: { $ne: true },
        })
          .limit(queryLimit)
          .populate('propertyId', 'name city');

        const headers = ['Bed ID', 'Bed Number', 'Room Number', 'Property Name', 'City', 'Status', 'Rent Minor', 'Currency'];
        const rows = beds.map((b: any) =>
          this.toCsvRow([
            b._id.toString(),
            b.bedNumber || 'N/A',
            b.roomNumber || 'N/A',
            b.propertyId?.name || 'N/A',
            b.propertyId?.city || 'N/A',
            b.status,
            b.defaultPriceMinor || 0,
            'INR',
          ])
        );

        const metadata = [
          `# Report: Bed Occupancy & Inventory`,
          `# Generated: ${generationDate}`,
          `# Period: ${period}`,
          `# Scope: ${userContext.activeRole}`,
          `# Total Records: ${rows.length}`,
        ];

        if (query.format === 'json') {
          return {
            filename: `occupancy_inventory_${Date.now()}.json`,
            contentType: 'application/json',
            data: {
              reportType: 'occupancy_inventory',
              generatedAt: generationDate,
              period,
              scope: userContext.activeRole,
              totalRecords: beds.length,
              records: beds.map((b: any) => ({
                bedId: b._id.toString(),
                bedNumber: b.bedNumber || 'N/A',
                roomNumber: b.roomNumber || 'N/A',
                propertyName: b.propertyId?.name || 'N/A',
                city: b.propertyId?.city || 'N/A',
                status: b.status,
                rentMinor: b.defaultPriceMinor || 0,
                currency: 'INR',
              })),
            },
          };
        }

        return {
          filename: `occupancy_inventory_${Date.now()}.csv`,
          contentType: 'text/csv',
          data: `${metadata.join('\n')}\n${headers.join(',')}\n${rows.join('\n')}`,
        };
      }

      // 2. Tenants & Allocations Report
      case 'tenants_allocations': {
        const allocations = await AllocationModel.find({
          propertyId: { $in: propertyIds },
          isDeleted: { $ne: true },
        })
          .limit(queryLimit)
          .populate('tenantId', 'name email phone status')
          .populate('propertyId', 'name')
          .populate('bedId', 'bedNumber roomNumber');

        const headers = ['Allocation ID', 'Tenant Name', 'Tenant Phone', 'Property', 'Room', 'Bed', 'Start Date', 'End Date', 'Status'];
        const rows = allocations.map((a: any) =>
          this.toCsvRow([
            a._id.toString(),
            a.tenantId?.name || 'Unknown',
            a.tenantId?.phone || 'N/A',
            a.propertyId?.name || 'N/A',
            a.bedId?.roomNumber || 'N/A',
            a.bedId?.bedNumber || 'N/A',
            a.startDate ? a.startDate.toISOString().split('T')[0] : 'N/A',
            a.endDate ? a.endDate.toISOString().split('T')[0] : 'N/A',
            a.status,
          ])
        );

        const metadata = [
          `# Report: Tenants & Allocations`,
          `# Generated: ${generationDate}`,
          `# Period: ${period}`,
          `# Scope: ${userContext.activeRole}`,
        ];

        if (query.format === 'json') {
          return {
            filename: `tenants_allocations_${Date.now()}.json`,
            contentType: 'application/json',
            data: {
              reportType: 'tenants_allocations',
              generatedAt: generationDate,
              period,
              scope: userContext.activeRole,
              totalRecords: allocations.length,
              records: allocations.map((a: any) => ({
                allocationId: a._id.toString(),
                tenantName: a.tenantId?.name || 'Unknown',
                tenantPhone: a.tenantId?.phone || 'N/A',
                propertyName: a.propertyId?.name || 'N/A',
                roomNumber: a.bedId?.roomNumber || 'N/A',
                bedNumber: a.bedId?.bedNumber || 'N/A',
                startDate: a.startDate ? a.startDate.toISOString().split('T')[0] : 'N/A',
                endDate: a.endDate ? a.endDate.toISOString().split('T')[0] : 'N/A',
                status: a.status,
              })),
            },
          };
        }

        return {
          filename: `tenants_allocations_${Date.now()}.csv`,
          contentType: 'text/csv',
          data: `${metadata.join('\n')}\n${headers.join(',')}\n${rows.join('\n')}`,
        };
      }

      // 3. Rent Collection & Overdue Invoices Report
      case 'rent_collection': {
        if (
          userContext.activeRole !== ROLE_KEYS.SUPER_ADMIN &&
          userContext.activeRole !== ROLE_KEYS.HOSTEL_OWNER
        ) {
          throw new Error('FORBIDDEN_FINANCIAL_REPORT_ACCESS');
        }

        const invoices = await InvoiceModel.find({
          propertyId: { $in: propertyIds },
          isDeleted: { $ne: true },
          ...(startDate || endDate ? { periodStart: dateMatch.createdAt } : {}),
        })
          .limit(queryLimit)
          .populate('propertyId', 'name');

        const headers = [
          'Invoice ID',
          'Invoice Number',
          'Property',
          'Period Start',
          'Period End',
          'Due Date',
          'Total (Minor/Paise)',
          'Balance (Minor/Paise)',
          'Status',
          'Currency',
        ];

        const rows = invoices.map((inv: any) =>
          this.toCsvRow([
            inv._id.toString(),
            inv.invoiceNumber,
            inv.propertyId?.name || 'N/A',
            inv.periodStart ? inv.periodStart.toISOString().split('T')[0] : 'N/A',
            inv.periodEnd ? inv.periodEnd.toISOString().split('T')[0] : 'N/A',
            inv.dueDate ? inv.dueDate.toISOString().split('T')[0] : 'N/A',
            inv.totalMinor,
            inv.balanceMinor,
            inv.status,
            'INR',
          ])
        );

        const metadata = [
          `# Report: Rent Invoices & Overdue Collections`,
          `# Note: Amounts in Integer Minor Units (INR Paise)`,
          `# Generated: ${generationDate}`,
          `# Period: ${period}`,
        ];

        if (query.format === 'json') {
          return {
            filename: `rent_collection_${Date.now()}.json`,
            contentType: 'application/json',
            data: {
              reportType: 'rent_collection',
              generatedAt: generationDate,
              period,
              totalRecords: invoices.length,
              records: invoices.map((inv: any) => ({
                invoiceId: inv._id.toString(),
                invoiceNumber: inv.invoiceNumber,
                propertyName: inv.propertyId?.name || 'N/A',
                periodStart: inv.periodStart ? inv.periodStart.toISOString().split('T')[0] : 'N/A',
                periodEnd: inv.periodEnd ? inv.periodEnd.toISOString().split('T')[0] : 'N/A',
                dueDate: inv.dueDate ? inv.dueDate.toISOString().split('T')[0] : 'N/A',
                totalMinor: inv.totalMinor,
                balanceMinor: inv.balanceMinor,
                status: inv.status,
                currency: 'INR',
              })),
            },
          };
        }

        return {
          filename: `rent_collection_${Date.now()}.csv`,
          contentType: 'text/csv',
          data: `${metadata.join('\n')}\n${headers.join(',')}\n${rows.join('\n')}`,
        };
      }

      // 4. Expenses & Operating Summary Report
      case 'expenses_operating': {
        if (
          userContext.activeRole !== ROLE_KEYS.SUPER_ADMIN &&
          userContext.activeRole !== ROLE_KEYS.HOSTEL_OWNER
        ) {
          throw new Error('FORBIDDEN_FINANCIAL_REPORT_ACCESS');
        }

        const expenses = await ExpenseModel.find({
          propertyId: { $in: propertyIds },
          isDeleted: { $ne: true },
          ...(startDate || endDate ? { expenseDate: dateMatch.createdAt } : {}),
        })
          .limit(queryLimit)
          .populate('propertyId', 'name');

        const headers = ['Expense ID', 'Title', 'Category', 'Property', 'Date', 'Amount (Paise)', 'Currency', 'Payment Mode', 'Status'];
        const rows = expenses.map((exp: any) =>
          this.toCsvRow([
            exp._id.toString(),
            exp.title,
            exp.category,
            exp.propertyId?.name || 'N/A',
            exp.expenseDate ? exp.expenseDate.toISOString().split('T')[0] : 'N/A',
            exp.amountMinor,
            exp.currency || 'INR',
            exp.paymentMode,
            exp.status,
          ])
        );

        const metadata = [
          `# Report: Operating Expenses Summary`,
          `# Note: Verified expenses reflect operating costs; unverified items pending review`,
          `# Generated: ${generationDate}`,
          `# Period: ${period}`,
        ];

        if (query.format === 'json') {
          return {
            filename: `expenses_operating_${Date.now()}.json`,
            contentType: 'application/json',
            data: {
              reportType: 'expenses_operating',
              generatedAt: generationDate,
              period,
              totalRecords: expenses.length,
              records: expenses.map((exp: any) => ({
                expenseId: exp._id.toString(),
                title: exp.title,
                category: exp.category,
                propertyName: exp.propertyId?.name || 'N/A',
                date: exp.expenseDate ? exp.expenseDate.toISOString().split('T')[0] : 'N/A',
                amountMinor: exp.amountMinor,
                currency: exp.currency || 'INR',
                paymentMode: exp.paymentMode,
                status: exp.status,
              })),
            },
          };
        }

        return {
          filename: `expenses_operating_${Date.now()}.csv`,
          contentType: 'text/csv',
          data: `${metadata.join('\n')}\n${headers.join(',')}\n${rows.join('\n')}`,
        };
      }

      // 5. Deposits & Settlements Report
      case 'deposits_settlements': {
        if (
          userContext.activeRole !== ROLE_KEYS.SUPER_ADMIN &&
          userContext.activeRole !== ROLE_KEYS.HOSTEL_OWNER
        ) {
          throw new Error('FORBIDDEN_FINANCIAL_REPORT_ACCESS');
        }

        const deposits = await DepositModel.find({
          propertyId: { $in: propertyIds },
          isDeleted: { $ne: true },
        })
          .limit(queryLimit)
          .populate('propertyId', 'name');

        const headers = ['Deposit ID', 'Property', 'Original Deposit (Paise)', 'Deductions (Paise)', 'Refunded (Paise)', 'Status', 'Settlement Date'];
        const rows = deposits.map((d: any) =>
          this.toCsvRow([
            d._id.toString(),
            d.propertyId?.name || 'N/A',
            d.amountMinor,
            d.totalDeductionsMinor,
            d.refundedAmountMinor,
            d.status,
            d.settlementDate ? d.settlementDate.toISOString().split('T')[0] : 'Held',
          ])
        );

        const metadata = [
          `# Report: Security Deposits & Settlements`,
          `# Note: Amounts in Integer Minor Units (Paise)`,
          `# Generated: ${generationDate}`,
        ];

        if (query.format === 'json') {
          return {
            filename: `deposits_settlements_${Date.now()}.json`,
            contentType: 'application/json',
            data: {
              reportType: 'deposits_settlements',
              generatedAt: generationDate,
              totalRecords: deposits.length,
              records: deposits.map((d: any) => ({
                depositId: d._id.toString(),
                propertyName: d.propertyId?.name || 'N/A',
                amountMinor: d.amountMinor,
                totalDeductionsMinor: d.totalDeductionsMinor,
                refundedAmountMinor: d.refundedAmountMinor,
                status: d.status,
                settlementDate: d.settlementDate ? d.settlementDate.toISOString().split('T')[0] : null,
              })),
            },
          };
        }

        return {
          filename: `deposits_settlements_${Date.now()}.csv`,
          contentType: 'text/csv',
          data: `${metadata.join('\n')}\n${headers.join(',')}\n${rows.join('\n')}`,
        };
      }

      // 6. Visitors & Attendance Report
      case 'visitors_attendance': {
        const [visitors, attendance] = await Promise.all([
          VisitorModel.find({
            propertyId: { $in: propertyIds },
            isDeleted: { $ne: true },
            ...(startDate || endDate ? { inAt: dateMatch.createdAt } : {}),
          })
            .limit(queryLimit)
            .populate('propertyId', 'name'),
          AttendanceModel.find({
            propertyId: { $in: propertyIds },
            isDeleted: { $ne: true },
          })
            .limit(queryLimit)
            .populate('propertyId', 'name'),
        ]);

        const visitorHeaders = ['Visitor Name', 'Property', 'Purpose', 'Status', 'Check-In', 'Check-Out'];
        const visitorRows = visitors.map((v: any) =>
          this.toCsvRow([
            v.visitorName,
            v.propertyId?.name || 'N/A',
            v.purpose,
            v.status,
            v.inAt ? v.inAt.toISOString() : 'N/A',
            v.outAt ? v.outAt.toISOString() : 'N/A',
          ])
        );

        const attendanceHeaders = ['Attendance Record ID', 'Property', 'Date', 'Status'];
        const attendanceRows = attendance.map((a: any) =>
          this.toCsvRow([
            a._id.toString(),
            a.propertyId?.name || 'N/A',
            a.date,
            a.status,
          ])
        );

        const metadata = [
          `# Report: Visitors and Attendance Summary`,
          `# Generated: ${generationDate}`,
          `# Period: ${period}`,
        ];

        if (query.format === 'json') {
          return {
            filename: `visitors_attendance_${Date.now()}.json`,
            contentType: 'application/json',
            data: {
              reportType: 'visitors_attendance',
              generatedAt: generationDate,
              period,
              totalVisitors: visitors.length,
              totalAttendance: attendance.length,
              visitors: visitors.map((v: any) => ({
                visitorName: v.visitorName,
                propertyName: v.propertyId?.name || 'N/A',
                purpose: v.purpose,
                status: v.status,
                inAt: v.inAt ? v.inAt.toISOString() : null,
                outAt: v.outAt ? v.outAt.toISOString() : null,
              })),
              attendance: attendance.map((a: any) => ({
                attendanceRecordId: a._id.toString(),
                propertyName: a.propertyId?.name || 'N/A',
                date: a.date,
                status: a.status,
              })),
            },
          };
        }

        return {
          filename: `visitors_attendance_${Date.now()}.csv`,
          contentType: 'text/csv',
          data: `${metadata.join('\n')}\n=== VISITORS ===\n${visitorHeaders.join(',')}\n${visitorRows.join('\n')}\n\n=== ATTENDANCE ===\n${attendanceHeaders.join(',')}\n${attendanceRows.join('\n')}`,
        };
      }

      // 7. Service Operations (Housekeeping & Laundry)
      case 'service_operations': {
        const [housekeeping, laundry] = await Promise.all([
          HousekeepingTaskModel.find({
            propertyId: { $in: propertyIds },
            isDeleted: { $ne: true },
          })
            .limit(queryLimit)
            .populate('propertyId', 'name'),
          LaundryRequestModel.find({
            propertyId: { $in: propertyIds },
            isDeleted: { $ne: true },
          })
            .limit(queryLimit)
            .populate('propertyId', 'name'),
        ]);

        const hkHeaders = ['Task ID', 'Title', 'Location Type', 'Property', 'Priority', 'Status', 'Scheduled Date'];
        const hkRows = housekeeping.map((h: any) =>
          this.toCsvRow([
            h._id.toString(),
            h.title,
            h.locationType,
            h.propertyId?.name || 'N/A',
            h.priority,
            h.status,
            h.scheduledDate ? h.scheduledDate.toISOString().split('T')[0] : 'N/A',
          ])
        );

        const lHeaders = ['Laundry ID', 'Property', 'Service Type', 'Cloth Count', 'Status', 'Paid Status', 'Charge (Paise)'];
        const lRows = laundry.map((l: any) =>
          this.toCsvRow([
            l._id.toString(),
            l.propertyId?.name || 'N/A',
            l.serviceType,
            l.totalClothCount,
            l.status,
            l.paidStatus,
            l.chargeMinor,
          ])
        );

        const metadata = [
          `# Report: Housekeeping & Laundry Service Operations`,
          `# Generated: ${generationDate}`,
        ];

        if (query.format === 'json') {
          return {
            filename: `service_operations_${Date.now()}.json`,
            contentType: 'application/json',
            data: {
              reportType: 'service_operations',
              generatedAt: generationDate,
              totalHousekeeping: housekeeping.length,
              totalLaundry: laundry.length,
              housekeeping: housekeeping.map((h: any) => ({
                taskId: h._id.toString(),
                title: h.title,
                locationType: h.locationType,
                propertyName: h.propertyId?.name || 'N/A',
                priority: h.priority,
                status: h.status,
                scheduledDate: h.scheduledDate ? h.scheduledDate.toISOString().split('T')[0] : null,
              })),
              laundry: laundry.map((l: any) => ({
                laundryId: l._id.toString(),
                propertyName: l.propertyId?.name || 'N/A',
                serviceType: l.serviceType,
                clothCount: l.totalClothCount,
                status: l.status,
                paidStatus: l.paidStatus,
                chargeMinor: l.chargeMinor,
              })),
            },
          };
        }

        return {
          filename: `service_operations_${Date.now()}.csv`,
          contentType: 'text/csv',
          data: `${metadata.join('\n')}\n=== HOUSEKEEPING ===\n${hkHeaders.join(',')}\n${hkRows.join('\n')}\n\n=== LAUNDRY ===\n${lHeaders.join(',')}\n${lRows.join('\n')}`,
        };
      }

      // 8. Subscriptions & Commissions (Super Admin Only)
      case 'subscriptions_commissions': {
        if (userContext.activeRole !== ROLE_KEYS.SUPER_ADMIN) {
          throw new Error('FORBIDDEN_PLATFORM_REPORT_ACCESS');
        }

        const [commissions, subscriptions] = await Promise.all([
          CommissionModel.find({}).limit(queryLimit),
          SubscriptionModel.find({}).limit(queryLimit),
        ]);

        const commHeaders = ['Commission ID', 'Booking ID', 'Booking Amount (Paise)', 'Rate Basis Points', 'Commission (Paise)', 'Status'];
        const commRows = commissions.map((c: any) =>
          this.toCsvRow([
            c._id.toString(),
            c.bookingId?.toString(),
            c.bookingAmountMinor,
            c.commissionRateBasisPoints,
            c.commissionAmountMinor,
            c.status,
          ])
        );

        const subHeaders = ['Subscription ID', 'Owner ID', 'Plan ID', 'Status', 'Auto Renew', 'Current Period End'];
        const subRows = subscriptions.map((s: any) =>
          this.toCsvRow([
            s._id.toString(),
            s.ownerId?.toString(),
            s.planId?.toString(),
            s.status,
            s.autoRenew,
            s.currentPeriodEnd ? s.currentPeriodEnd.toISOString().split('T')[0] : 'N/A',
          ])
        );

        const metadata = [
          `# Report: Platform Subscriptions & Commissions`,
          `# Note: Strictly confidential. Super Admin authorized only.`,
          `# Generated: ${generationDate}`,
        ];

        if (query.format === 'json') {
          return {
            filename: `subscriptions_commissions_${Date.now()}.json`,
            contentType: 'application/json',
            data: {
              reportType: 'subscriptions_commissions',
              generatedAt: generationDate,
              totalCommissions: commissions.length,
              totalSubscriptions: subscriptions.length,
              commissions: commissions.map((c: any) => ({
                commissionId: c._id.toString(),
                bookingId: c.bookingId?.toString(),
                bookingAmountMinor: c.bookingAmountMinor,
                commissionRateBasisPoints: c.commissionRateBasisPoints,
                commissionAmountMinor: c.commissionAmountMinor,
                status: c.status,
              })),
              subscriptions: subscriptions.map((s: any) => ({
                subscriptionId: s._id.toString(),
                ownerId: s.ownerId?.toString(),
                planId: s.planId?.toString(),
                status: s.status,
                autoRenew: s.autoRenew,
                currentPeriodEnd: s.currentPeriodEnd ? s.currentPeriodEnd.toISOString().split('T')[0] : null,
              })),
            },
          };
        }

        return {
          filename: `subscriptions_commissions_${Date.now()}.csv`,
          contentType: 'text/csv',
          data: `${metadata.join('\n')}\n=== COMMISSIONS ===\n${commHeaders.join(',')}\n${commRows.join('\n')}\n\n=== SUBSCRIPTIONS ===\n${subHeaders.join(',')}\n${subRows.join('\n')}`,
        };
      }

      default:
        throw new Error('INVALID_REPORT_TYPE');
    }
  }
}
