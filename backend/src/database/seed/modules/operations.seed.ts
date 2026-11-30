import { Types } from 'mongoose';
import { ComplaintModel } from '../../models/operations/Complaint';
import { MaintenanceTaskModel } from '../../models/operations/MaintenanceTask';
import { AttendanceModel } from '../../models/operations/Attendance';
import { VisitorModel } from '../../models/operations/Visitor';
import { HousekeepingTaskModel } from '../../models/operations/HousekeepingTask';
import { NoticeModel } from '../../models/operations/Notice';
import { PropertyFoodConfigModel } from '../../models/operations/FoodConfig';
import { LaundryRequestModel } from '../../models/operations/LaundryRequest';
import { getDeterministicObjectId } from '../helpers/ids';
import { relativeDate, formatDateString } from '../helpers/dates';
import { SeededUsersResult } from './users.seed';
import { SeededPropertiesResult } from './properties.seed';
import { SeededBookingsAndTenantsResult } from './bookings.seed';

export async function seedOperations(
  users: SeededUsersResult,
  propertiesResult: SeededPropertiesResult,
  tenantsResult: SeededBookingsAndTenantsResult
): Promise<{
  complaintsCount: number;
  maintenanceCount: number;
  attendanceCount: number;
  visitorsCount: number;
  housekeepingCount: number;
  noticesCount: number;
}> {
  const primaryProp = propertiesResult.primaryProperty;
  const tenants = tenantsResult.tenants;
  const pmUser = users.propertyManagers[0]; // sihk350
  const wardenUser = users.wardens[0];

  let complaintsCount = 0;
  let maintenanceCount = 0;
  let attendanceCount = 0;
  let visitorsCount = 0;
  let housekeepingCount = 0;
  let noticesCount = 0;

  // 1. Complaints across statuses (open, assigned, in_progress, resolved)
  const complaintsData = [
    {
      num: 'CMP-2026-001',
      title: 'Geyser heating element not working in washroom',
      desc: 'Water remains lukewarm even after 30 minutes. Needs immediate electrical inspection.',
      category: 'electrical' as const,
      priority: 'high' as const,
      status: 'assigned' as const,
      tenant: tenants[0],
      assignedTo: wardenUser._id,
      assignedAt: relativeDate(-1),
      createdDaysAgo: -2,
    },
    {
      num: 'CMP-2026-002',
      title: 'Bathroom tap leaking continuously',
      desc: 'Minor continuous leakage from cold water tap causing floor slipperiness.',
      category: 'plumbing' as const,
      priority: 'medium' as const,
      status: 'in_progress' as const,
      tenant: tenants[1],
      assignedTo: wardenUser._id,
      assignedAt: relativeDate(-2),
      createdDaysAgo: -3,
    },
    {
      num: 'CMP-2026-003',
      title: 'High ping and intermittent drops on 2nd Floor WiFi',
      desc: 'Studying online lectures is getting interrupted due to weak 5GHz signal.',
      category: 'wifi_internet' as const,
      priority: 'high' as const,
      status: 'open' as const,
      tenant: tenants[2],
      createdDaysAgo: -1,
    },
    {
      num: 'CMP-2026-004',
      title: 'Study desk drawer hinge loose',
      desc: 'Drawer gets stuck when sliding. Screws need tightening.',
      category: 'carpentry' as const,
      priority: 'low' as const,
      status: 'resolved' as const,
      tenant: tenants[0],
      assignedTo: wardenUser._id,
      assignedAt: relativeDate(-10),
      resolvedBy: wardenUser._id,
      resolvedAt: relativeDate(-8),
      createdDaysAgo: -12,
    },
  ];

  const seededComplaints: any[] = [];
  for (const c of complaintsData) {
    const cId = getDeterministicObjectId(`complaint_${c.num}`);
    const complaint = await ComplaintModel.findOneAndUpdate(
      { complaintNumber: c.num },
      {
        $set: {
          _id: cId,
          complaintNumber: c.num,
          title: c.title,
          description: c.desc,
          category: c.category,
          priority: c.priority,
          status: c.status,
          propertyId: primaryProp._id,
          tenantId: c.tenant._id,
          assignedTo: c.assignedTo,
          assignedAt: c.assignedAt,
          resolvedBy: c.resolvedBy,
          resolvedAt: c.resolvedAt,
          createdBy: c.tenant.userId,
          createdAt: relativeDate(c.createdDaysAgo),
          updatedAt: relativeDate(c.createdDaysAgo),
          isDeleted: false,
        },
      },
      { upsert: true, new: true }
    );
    seededComplaints.push(complaint);
    complaintsCount++;
  }

  // 2. Maintenance Tasks (linked to complaints & scheduled maintenance)
  const maintenanceData = [
    {
      title: 'Replace Geyser Heating Coil',
      desc: 'Install new 2kW heating element in Room 101 geyser.',
      category: 'electrical' as const,
      priority: 'high' as const,
      status: 'in_progress' as const,
      complaint: seededComplaints[0],
      costMinor: 85000,
    },
    {
      title: 'Fix Tap Washer & Plumbing Seal',
      desc: 'Replace worn rubber washer in Room 102 washroom basin.',
      category: 'plumbing' as const,
      priority: 'medium' as const,
      status: 'scheduled' as const,
      complaint: seededComplaints[1],
      costMinor: 25000,
    },
    {
      title: 'Monthly Water Purifier Filter Servicing',
      desc: 'Filter replacement and TDS calibration for Floor 1 & 2 RO machines.',
      category: 'cleaning' as const,
      priority: 'medium' as const,
      status: 'pending' as const,
      costMinor: 150000,
    },
  ];

  for (let i = 0; i < maintenanceData.length; i++) {
    const m = maintenanceData[i];
    const mId = getDeterministicObjectId(`maint_task_${primaryProp._id}_${i}`);
    await MaintenanceTaskModel.findOneAndUpdate(
      { _id: mId },
      {
        $set: {
          propertyId: primaryProp._id,
          complaintId: m.complaint?._id,
          title: m.title,
          description: m.desc,
          category: m.category,
          priority: m.priority,
          status: m.status,
          assignedTo: wardenUser._id,
          estimatedCostMinor: m.costMinor,
          createdBy: pmUser._id,
          createdAt: relativeDate(-2),
          updatedAt: relativeDate(-1),
          isDeleted: false,
        },
      },
      { upsert: true }
    );
    maintenanceCount++;
  }

  // 3. Roll Call Attendance for Today & Yesterday
  const dates = [formatDateString(relativeDate(0)), formatDateString(relativeDate(-1))];
  const statuses = ['present', 'present', 'leave', 'late'] as const;

  for (const dt of dates) {
    for (let idx = 0; idx < tenants.length; idx++) {
      const t = tenants[idx];
      const st = statuses[idx % statuses.length];
      const attId = getDeterministicObjectId(`attendance_${primaryProp._id}_${t._id}_${dt}`);

      await AttendanceModel.findOneAndUpdate(
        { propertyId: primaryProp._id, tenantId: t._id, date: dt },
        {
          $set: {
            _id: attId,
            propertyId: primaryProp._id,
            tenantId: t._id,
            date: dt,
            status: st,
            markedBy: wardenUser._id,
            remarks: st === 'leave' ? 'Weekend family visit' : undefined,
            isDeleted: false,
          },
        },
        { upsert: true }
      );
      attendanceCount++;
    }
  }

  // 4. Visitors: Expected, Checked-in, and Checked-out
  const visitorData = [
    {
      name: 'Sunil Verma',
      phone: '+919822001122',
      relation: 'Father',
      purpose: 'Visiting student and delivering books',
      tenant: tenants[0],
      status: 'expected' as const,
      inAt: relativeDate(0, 2), // Expected in 2 hours
    },
    {
      name: 'Priya Sen',
      phone: '+919822001133',
      relation: 'Cousin',
      purpose: 'Weekend catchup in lounge',
      tenant: tenants[1],
      status: 'checked_in' as const,
      inAt: relativeDate(0, -1), // Checked in 1 hour ago
    },
    {
      name: 'Rahul Deshmukh',
      phone: '+919822001144',
      relation: 'Friend',
      purpose: 'Group project study',
      tenant: tenants[2],
      status: 'checked_out' as const,
      inAt: relativeDate(-1, -4),
      outAt: relativeDate(-1, -1),
    },
  ];

  for (let i = 0; i < visitorData.length; i++) {
    const v = visitorData[i];
    const vId = getDeterministicObjectId(`visitor_${primaryProp._id}_${i}`);
    await VisitorModel.findOneAndUpdate(
      { _id: vId },
      {
        $set: {
          propertyId: primaryProp._id,
          tenantId: v.tenant._id,
          visitorName: v.name,
          visitorPhone: v.phone,
          contactNumber: v.phone,
          relationship: v.relation,
          purpose: v.purpose,
          inAt: v.inAt,
          outAt: v.outAt,
          status: v.status,
          approvedBy: pmUser._id,
          createdBy: v.tenant.userId,
          isDeleted: false,
        },
      },
      { upsert: true }
    );
    visitorsCount++;
  }

  // 5. Housekeeping Tasks
  const hkTasks = [
    { title: 'Deep Cleaning - 1st Floor Common Washrooms', loc: 'washroom' as const, status: 'in_progress' as const, prio: 'high' as const },
    { title: 'Floor Mopping & Dusting - Dining Hall', loc: 'dining' as const, status: 'pending' as const, prio: 'medium' as const },
    { title: 'Room 101 Pre-arrival Sanitization', loc: 'room' as const, status: 'completed' as const, prio: 'urgent' as const },
  ];

  for (let i = 0; i < hkTasks.length; i++) {
    const hk = hkTasks[i];
    const hkId = getDeterministicObjectId(`hk_${primaryProp._id}_${i}`);
    await HousekeepingTaskModel.findOneAndUpdate(
      { _id: hkId },
      {
        $set: {
          propertyId: primaryProp._id,
          locationType: hk.loc,
          title: hk.title,
          priority: hk.prio,
          status: hk.status,
          scheduledDate: relativeDate(0),
          assignedStaffName: 'Ramu K. (Sanitation)',
          checklist: [
            { item: 'Sweep and scrub floor', completed: true },
            { item: 'Disinfect high-touch surfaces', completed: hk.status === 'completed' },
            { item: 'Restock liquid soap and paper towels', completed: false },
          ],
          createdBy: pmUser._id,
          isDeleted: false,
        },
      },
      { upsert: true }
    );
    housekeepingCount++;
  }

  // 6. Notices
  const notices = [
    {
      title: 'Scheduled Water Tank Cleaning Notice',
      body: 'Please note overhead water tanks will be sanitized on Wednesday from 10:00 AM to 02:00 PM. Water supply will be paused during this interval.',
      category: 'maintenance',
      priority: 'high',
    },
    {
      title: 'Special Diwali Dinner Celebration',
      body: 'Hostel mess invites all residents for a festive grand buffet dinner on Sunday from 07:30 PM to 10:30 PM.',
      category: 'food',
      priority: 'normal',
    },
  ];

  for (let i = 0; i < notices.length; i++) {
    const n = notices[i];
    const nId = getDeterministicObjectId(`notice_${primaryProp._id}_${i}`);
    await NoticeModel.findOneAndUpdate(
      { _id: nId },
      {
        $set: {
          propertyId: primaryProp._id,
          title: n.title,
          content: n.body,
          category: n.category,
          priority: n.priority,
          publishedAt: relativeDate(-1),
          createdBy: pmUser._id,
          isDeleted: false,
        },
      },
      { upsert: true }
    );
    noticesCount++;
  }

  // 7. Food Config and Laundry
  await PropertyFoodConfigModel.findOneAndUpdate(
    { propertyId: primaryProp._id },
    {
      $set: {
        isFoodServiceEnabled: true,
        serviceType: 'in_house_mess',
        dietaryOptions: ['veg', 'non_veg', 'jain'],
        monthlyPlanCostMinor: 450000,
        schedule: [
          { mealType: 'breakfast', startTime: '07:30', endTime: '09:30', description: 'Idli, Dosa, Poha, Eggs, Tea & Coffee' },
          { mealType: 'lunch', startTime: '12:30', endTime: '14:30', description: 'Rice, Dal, 2 Sabzi, Roti, Salad & Curd' },
          { mealType: 'snacks', startTime: '17:00', endTime: '18:00', description: 'Tea, Coffee, Samosa, Biscuits' },
          { mealType: 'dinner', startTime: '19:45', endTime: '22:00', description: 'Paneer / Chicken, Roti, Pulao, Dessert' },
        ],
        updatedBy: pmUser._id,
      },
    },
    { upsert: true }
  );

  await LaundryRequestModel.findOneAndUpdate(
    { propertyId: primaryProp._id, tenantId: tenants[0]._id },
    {
      $set: {
        totalClothCount: 8,
        items: [
          { category: 'Shirts', count: 4 },
          { category: 'Jeans', count: 2 },
          { category: 'Bedsheet', count: 2 },
        ],
        serviceType: 'wash_and_iron',
        status: 'processing',
        receivedAt: relativeDate(0, -3),
        chargeMinor: 0,
        paidStatus: 'free_included',
        isDeleted: false,
      },
    },
    { upsert: true }
  );

  return {
    complaintsCount,
    maintenanceCount,
    attendanceCount,
    visitorsCount,
    housekeepingCount,
    noticesCount,
  };
}
