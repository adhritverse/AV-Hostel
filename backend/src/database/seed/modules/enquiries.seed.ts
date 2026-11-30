import { Types } from 'mongoose';
import { EnquiryModel } from '../../models/enquiries/Enquiry';
import { VisitModel } from '../../models/enquiries/Visit';
import { NotificationModel } from '../../models/notifications/Notification';
import { AuditLogModel } from '../../models/audit/AuditLog';
import { getDeterministicObjectId } from '../helpers/ids';
import { relativeDate } from '../helpers/dates';
import { SeededUsersResult } from './users.seed';
import { SeededPropertiesResult } from './properties.seed';

export async function seedEnquiriesVisitsAndAudit(
  users: SeededUsersResult,
  propertiesResult: SeededPropertiesResult
): Promise<{
  enquiriesCount: number;
  visitsCount: number;
  notificationsCount: number;
  auditLogsCount: number;
}> {
  const primaryProp = propertiesResult.primaryProperty;
  const pmUser = users.propertyManagers[0]; // sihk350
  const studentUsers = users.students;

  let enquiriesCount = 0;
  let visitsCount = 0;
  let notificationsCount = 0;
  let auditLogsCount = 0;

  // 1. Enquiries
  const s8 = studentUsers[8].user;
  const enq1Id = getDeterministicObjectId(`enq_${primaryProp._id}_${s8._id}`);
  const enq1 = await EnquiryModel.findOneAndUpdate(
    { _id: enq1Id },
    {
      $set: {
        studentId: s8._id,
        propertyId: primaryProp._id,
        status: 'visit_scheduled',
        sharingType: 'double',
        message: 'Looking for a double room starting next month. Would love to schedule a visit.',
        contactPhone: s8.phone,
        isDeleted: false,
      },
    },
    { upsert: true, new: true }
  );
  enquiriesCount++;

  // 2. Visits
  const visit1Id = getDeterministicObjectId(`visit_${primaryProp._id}_${s8._id}`);
  await VisitModel.findOneAndUpdate(
    { _id: visit1Id },
    {
      $set: {
        enquiryId: enq1._id,
        studentId: s8._id,
        propertyId: primaryProp._id,
        scheduledDate: relativeDate(1), // Tomorrow
        status: 'scheduled',
        isDeleted: false,
      },
    },
    { upsert: true }
  );
  visitsCount++;

  // 3. Notifications for sihk350 (Property Manager / Warden)
  const notificationsData = [
    {
      title: 'New Booking Request',
      body: 'Student requested a double sharing room at Greenview Luxury Student Living.',
      category: 'booking',
    },
    {
      title: 'Urgent Maintenance Assigned',
      body: 'Heating element repair assigned for Room 101 washroom.',
      category: 'operations',
    },
    {
      title: 'Upcoming Resident Arrival Today',
      body: 'Aditya Rao is scheduled for room check-in and inventory handover today.',
      category: 'operations',
    },
    {
      title: 'Rent Payment Received',
      body: 'Payment of ₹18,500 verified for Invoice INV-GRE-202611-001.',
      category: 'finance',
    },
  ];

  for (let i = 0; i < notificationsData.length; i++) {
    const nd = notificationsData[i];
    const nId = getDeterministicObjectId(`notif_${pmUser._id}_${i}`);
    await NotificationModel.findOneAndUpdate(
      { _id: nId },
      {
        $set: {
          recipientId: pmUser._id,
          title: nd.title,
          body: nd.body,
          category: nd.category,
          isRead: i > 1,
          createdAt: relativeDate(0, -i * 2),
        },
      },
      { upsert: true }
    );
    notificationsCount++;
  }

  // 4. Audit Logs
  const auditData = [
    {
      action: 'property:verified',
      entity: 'Property',
      entityId: primaryProp._id,
      actor: users.superAdmin._id,
      meta: { name: primaryProp.name, status: 'verified' },
    },
    {
      action: 'role:assigned',
      entity: 'UserRoleAssignment',
      entityId: pmUser._id,
      actor: users.superAdmin._id,
      meta: { role: 'property_manager_warden', scope: 'assigned_property' },
    },
    {
      action: 'invoice:issued',
      entity: 'Invoice',
      entityId: primaryProp._id,
      actor: users.owners[0]._id,
      meta: { period: '2026-11' },
    },
  ];

  for (let i = 0; i < auditData.length; i++) {
    const ad = auditData[i];
    const aId = getDeterministicObjectId(`audit_${i}`);
    await AuditLogModel.findOneAndUpdate(
      { _id: aId },
      {
        $set: {
          actorId: ad.actor,
          action: ad.action,
          targetModel: ad.entity,
          targetId: ad.entityId,
          metadata: ad.meta,
          occurredAt: relativeDate(-5 + i),
        },
      },
      { upsert: true }
    );
    auditLogsCount++;
  }

  return {
    enquiriesCount,
    visitsCount,
    notificationsCount,
    auditLogsCount,
  };
}
