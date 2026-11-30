import { connectDatabase } from '../index';
import { runCompleteSeed } from './index';
import { BookingModel } from '../models/bookings/Booking';
import { TenantModel } from '../models/tenants/Tenant';
import { AllocationModel } from '../models/tenants/Allocation';
import { InvoiceModel } from '../models/finance/Invoice';
import { ManualPaymentModel } from '../models/finance/ManualPayment';
import { DepositModel } from '../models/finance/Deposit';
import { ExpenseModel } from '../models/finance/Expense';
import { ComplaintModel } from '../models/operations/Complaint';
import { MaintenanceTaskModel } from '../models/operations/MaintenanceTask';
import { AttendanceModel } from '../models/operations/Attendance';
import { VisitorModel } from '../models/operations/Visitor';
import { HousekeepingTaskModel } from '../models/operations/HousekeepingTask';
import { NoticeModel } from '../models/operations/Notice';
import { EnquiryModel } from '../models/enquiries/Enquiry';
import { VisitModel } from '../models/enquiries/Visit';
import { NotificationModel } from '../models/notifications/Notification';

export async function resetDemoData(): Promise<void> {
  console.log('[AV-Hostel Seeder] Safety check: verifying environment...');
  if (process.env.NODE_ENV === 'production') {
    throw new Error('SAFETY VIOLATION: db:seed:reset cannot be run in production!');
  }

  await connectDatabase();
  console.log('[AV-Hostel Seeder] Safely resetting demo-seeded records...');

  // Target collections created/modified by demo seeder
  await Promise.all([
    ComplaintModel.deleteMany({ complaintNumber: { $regex: /^CMP-2026/ } }),
    AttendanceModel.deleteMany({ remarks: 'Weekend family visit' }),
    VisitorModel.deleteMany({ visitorName: { $in: ['Sunil Verma', 'Priya Sen', 'Rahul Deshmukh'] } }),
    HousekeepingTaskModel.deleteMany({ assignedStaffName: 'Ramu K. (Sanitation)' }),
    NoticeModel.deleteMany({ title: { $in: ['Scheduled Water Tank Cleaning Notice', 'Special Diwali Dinner Celebration'] } }),
    InvoiceModel.deleteMany({ invoiceNumber: { $regex: /^INV-/ } }),
    ManualPaymentModel.deleteMany({ reference: { $regex: /^(UPI\/20261105|NEFT-HDFC-9912001)/ } }),
    EnquiryModel.deleteMany({ message: { $regex: /Looking for a double room/ } }),
    VisitModel.deleteMany({ status: 'scheduled' }),
  ]);

  console.log('✅ Demo records safely cleaned.');
}

if (require.main === module || process.argv[1]?.includes('seed/reset')) {
  resetDemoData()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error(err);
      process.exit(1);
    });
}
