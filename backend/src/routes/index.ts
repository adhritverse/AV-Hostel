import { Router, Request, Response } from 'express';
import { meRouter } from '../modules/users/routes/me.routes';
import { sessionRouter } from '../modules/sessions/routes/session.routes';
import { adminRouter } from '../modules/admin/routes/admin.routes';
import { delegationRouter } from '../modules/delegation/routes/delegation.routes';
import { ownerRouter } from '../modules/owners/routes/owner.routes';
import { propertyRouter } from '../modules/properties/routes/property.routes';
import { operationsRouter } from '../modules/operations/routes/operations.routes';
import { marketplaceRouter } from '../modules/marketplace/routes/marketplace.routes';
import { savedPropertyRouter } from '../modules/marketplace/routes/saved-property.routes';
import { enquiryRouter } from '../modules/enquiries/routes/enquiry.routes';
import { visitRouter } from '../modules/enquiries/routes/visit.routes';
import { bookingRouter } from '../modules/bookings/routes/booking.routes';
import { tenantRouter } from '../modules/tenants/routes/tenant.routes';
import { allocationRouter } from '../modules/tenants/routes/allocation.routes';
import { agreementRouter } from '../modules/tenants/routes/agreement.routes';
import { uploadRouter, fileAccessRouter } from '../modules/tenants/routes/document.routes';
import { invoiceRouter } from '../modules/finance/routes/invoice.routes';
import { paymentRouter } from '../modules/finance/routes/payment.routes';
import { depositRouter } from '../modules/finance/routes/deposit.routes';
import { expenseRouter } from '../modules/finance/routes/expense.routes';
import { monetizationRouter } from '../modules/finance/routes/monetization.routes';
import { complaintRouter } from '../modules/operations/routes/complaint.routes';
import { maintenanceRouter } from '../modules/operations/routes/maintenance.routes';
import { noticeRouter } from '../modules/operations/routes/notice.routes';
import { visitorRouter } from '../modules/operations/routes/visitor.routes';
import { attendanceRouter } from '../modules/operations/routes/attendance.routes';
import { moveOutRouter } from '../modules/operations/routes/move-out.routes';
import { servicesRouter } from '../modules/operations/routes/services.routes';
import { notificationRouter } from '../modules/notifications/routes/notification.routes';
import { supportRouter } from '../modules/support/routes/support.routes';
import { auditRouter } from '../modules/audit/routes/audit.routes';
import { analyticsRouter } from '../modules/analytics/routes/analytics.routes';
import { cityPublicRouter } from '../modules/cities/routes/city.routes';
import { requireAuth } from '../middleware/auth';
import { sendSuccess } from '../shared/response';

/**
 * Central API Router for AV-Hostel backend.
 * Composes feature modules under the /api/v1 prefix.
 */
export const apiRouter = Router();

// Current user, workspace & profile feature routes (SRS §6.1, §7.2)
apiRouter.use('/me', meRouter);
apiRouter.use('/sessions', sessionRouter);

// Super Admin user & platform manager administration routes (SRS §6.2, §7.3)
apiRouter.use('/admin', adminRouter);

// Scoped Role Delegation routes: PM -> Hostel Owner & Owner -> Hostel Warden
apiRouter.use('/delegation', delegationRouter);

// Operations routes: verification review and decisions (SRS §4.3, §7.3)
apiRouter.use('/operations', operationsRouter);

// Hostel Owner profile & onboarding routes (SRS §4.4, §7.4)
apiRouter.use('/owner', ownerRouter);

// Property management routes (SRS §4.4, §7.4)
apiRouter.use('/properties', propertyRouter);

// Public marketplace discovery and property details routes (SRS §6.5, §7.5)
apiRouter.use('/marketplace', marketplaceRouter);

// Student Saved Properties (Favorites) routes (SRS Table 16, Table 22)
apiRouter.use('/saved-properties', savedPropertyRouter);
apiRouter.use('/marketplace/saved-properties', savedPropertyRouter);

// Enquiries and Visit Requests routes (SRS Table 10, Table 11, Table 22)
apiRouter.use('/enquiries', enquiryRouter);
apiRouter.use('/visits', visitRouter);

// Bookings routes (SRS Table 10, Table 11, Table 22, Table 26)
apiRouter.use('/bookings', bookingRouter);

// Tenant & Bed Allocation routes (SRS Table 10, Table 11, Table 23, Table 26)
apiRouter.use('/tenants', tenantRouter);
apiRouter.use('/allocations', allocationRouter);

// Agreements & Document Management routes (SRS §7.7, Table 23, Table 24, Table 26)
apiRouter.use('/agreements', agreementRouter);
apiRouter.use('/uploads', uploadRouter);
apiRouter.use('/files', fileAccessRouter);

// Financial Management routes: Invoices, Payments, Deposits, Expenses (SRS §3.3, §4.4, §7.6 Table 23, Table 26, Stage 3 Part 3.1)
apiRouter.use('/invoices', invoiceRouter);
apiRouter.use('/payments', paymentRouter);
apiRouter.use('/manual-payments', paymentRouter);
apiRouter.use('/deposits', depositRouter);
apiRouter.use('/expenses', expenseRouter);
apiRouter.use('/monetization', monetizationRouter);

// Hostel Operations, Complaints & Maintenance routes (SRS §4.5, §4.6, §4.7, §7.6 Table 23)
apiRouter.use('/complaints', complaintRouter);
apiRouter.use('/maintenance-tasks', maintenanceRouter);

// Notices, Visitors, Attendance & Move-Out routes (SRS §6.6, §7.6 Table 23, §9.0)
apiRouter.use('/notices', noticeRouter);
apiRouter.use('/visitors', visitorRouter);
apiRouter.use('/attendance', attendanceRouter);
apiRouter.use('/move-out-requests', moveOutRouter);

// Property Operations: Housekeeping, Food, Laundry (Stage 3 Part 3.3)
apiRouter.use('/services', servicesRouter);

// Notifications, Support & Audit routes (SRS §13, Table 14, Table 19, Table 20)
apiRouter.use('/notifications', notificationRouter);
apiRouter.use('/support-tickets', supportRouter);
apiRouter.use('/audit-logs', auditRouter);

// Analytics, Reporting & Business Intelligence routes (Stage 4 Part 4.1)
apiRouter.use('/analytics', analyticsRouter);
apiRouter.use('/reports', analyticsRouter);

// Public & Authenticated Cities route
apiRouter.use('/cities', cityPublicRouter);

// Authentication verification endpoint (Task 0.8)
apiRouter.get('/auth/protected', requireAuth, (req: Request, res: Response) => {
  const authUser = req.auth!;

  sendSuccess(res, {
    message: 'Access granted to protected endpoint',
    userId: authUser.userId,
    sessionId: authUser.sessionId,
    authenticatedAt: new Date().toISOString(),
  });
});
