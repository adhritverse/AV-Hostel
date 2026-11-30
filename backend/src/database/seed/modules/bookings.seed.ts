import { Types } from 'mongoose';
import { BookingModel } from '../../models/bookings/Booking';
import { BookingEventModel } from '../../models/bookings/BookingEvent';
import { TenantModel } from '../../models/tenants/Tenant';
import { AllocationModel } from '../../models/tenants/Allocation';
import { BedModel } from '../../models/inventory/Bed';
import { getDeterministicObjectId } from '../helpers/ids';
import { relativeDate } from '../helpers/dates';
import { SeededUsersResult } from './users.seed';
import { SeededPropertiesResult } from './properties.seed';

export interface SeededBookingsAndTenantsResult {
  bookings: any[];
  tenants: any[];
  allocations: any[];
}

export async function seedBookingsAndTenants(
  users: SeededUsersResult,
  propertiesResult: SeededPropertiesResult
): Promise<SeededBookingsAndTenantsResult> {
  const seededBookings: any[] = [];
  const seededTenants: any[] = [];
  const seededAllocations: any[] = [];

  const primaryProp = propertiesResult.primaryProperty;
  const primaryBeds = propertiesResult.allBeds.filter((b) => b.propertyId.equals(primaryProp._id));

  // Clean any existing demo allocations to ensure complete idempotency when run repeatedly across test suites
  await AllocationModel.deleteMany({ propertyId: primaryProp._id });

  // We assign 8 students to Greenview to create diverse tenancy and booking scenarios:
  // Tenant 0-3: Active Checked-in Residents occupying beds
  // Tenant 4: Notice Period resident (moving out soon)
  // Student 5: Confirmed booking awaiting check-in (Arrival scheduled today)
  // Student 6: Accepted booking awaiting payment
  // Student 7: Requested booking (Pending approval)

  const studentUsers = users.students;

  // 1. Resident 1: Active Checked-in
  const s0 = studentUsers[0].user;
  const bed0 = primaryBeds[0];
  const b0Id = getDeterministicObjectId(`booking_active_1_${s0._id}`);
  const b0 = await BookingModel.findOneAndUpdate(
    { _id: b0Id },
    {
      $set: {
        studentId: s0._id,
        ownerId: primaryProp.ownerId,
        propertyId: primaryProp._id,
        bedId: bed0._id,
        requestedStart: relativeDate(-45),
        requestedEnd: relativeDate(135),
        status: 'checked_in',
        decisionBy: primaryProp.ownerId,
        decidedAt: relativeDate(-46),
        isDeleted: false,
      },
    },
    { upsert: true, new: true }
  );
  seededBookings.push(b0);

  const t0Id = getDeterministicObjectId(`tenant_active_1_${s0._id}`);
  const t0 = await TenantModel.findOneAndUpdate(
    { _id: t0Id },
    {
      $set: {
        userId: s0._id,
        propertyId: primaryProp._id,
        bookingId: b0._id,
        profileSnapshot: {
          fullName: s0.displayName,
          email: s0.email,
          phone: s0.phone,
          idProofType: 'Aadhaar',
          idProofNumber: 'XXXX-XXXX-1011',
        },
        emergencyContact: {
          name: 'Mukesh Sharma',
          relationship: 'Father',
          phone: '+919811999901',
        },
        moveInDate: relativeDate(-45),
        expectedMoveOutDate: relativeDate(135),
        status: 'active',
        isDeleted: false,
      },
    },
    { upsert: true, new: true }
  );
  seededTenants.push(t0);

  // Clean any competing active allocations for this tenant to ensure strict idempotency
  await AllocationModel.deleteMany({
    tenantId: t0._id,
    bedId: { $ne: bed0._id },
  });

  const a0 = await AllocationModel.findOneAndUpdate(
    { tenantId: t0._id, bedId: bed0._id },
    {
      $set: {
        tenantId: t0._id,
        propertyId: primaryProp._id,
        bedId: bed0._id,
        startDate: relativeDate(-45),
        status: 'active',
        checkInAt: relativeDate(-45),
        isDeleted: false,
      },
    },
    { upsert: true, new: true }
  );
  seededAllocations.push(a0);
  await BedModel.findByIdAndUpdate(bed0._id, { status: 'occupied' });

  // 2. Resident 2: Active Checked-in
  const s1 = studentUsers[1].user;
  const bed1 = primaryBeds[1];
  const b1Id = getDeterministicObjectId(`booking_active_2_${s1._id}`);
  const b1 = await BookingModel.findOneAndUpdate(
    { _id: b1Id },
    {
      $set: {
        studentId: s1._id,
        ownerId: primaryProp.ownerId,
        propertyId: primaryProp._id,
        bedId: bed1._id,
        requestedStart: relativeDate(-60),
        requestedEnd: relativeDate(120),
        status: 'checked_in',
        decisionBy: primaryProp.ownerId,
        decidedAt: relativeDate(-61),
        isDeleted: false,
      },
    },
    { upsert: true, new: true }
  );
  seededBookings.push(b1);

  const t1Id = getDeterministicObjectId(`tenant_active_2_${s1._id}`);
  const t1 = await TenantModel.findOneAndUpdate(
    { _id: t1Id },
    {
      $set: {
        userId: s1._id,
        propertyId: primaryProp._id,
        bookingId: b1._id,
        profileSnapshot: {
          fullName: s1.displayName,
          email: s1.email,
          phone: s1.phone,
          idProofType: 'Aadhaar',
          idProofNumber: 'XXXX-XXXX-2022',
        },
        emergencyContact: {
          name: 'Nilesh Patel',
          relationship: 'Father',
          phone: '+919811999902',
        },
        moveInDate: relativeDate(-60),
        expectedMoveOutDate: relativeDate(120),
        status: 'active',
        isDeleted: false,
      },
    },
    { upsert: true, new: true }
  );
  seededTenants.push(t1);

  await AllocationModel.deleteMany({
    tenantId: t1._id,
    bedId: { $ne: bed1._id },
  });

  const a1 = await AllocationModel.findOneAndUpdate(
    { tenantId: t1._id, bedId: bed1._id },
    {
      $set: {
        tenantId: t1._id,
        propertyId: primaryProp._id,
        bedId: bed1._id,
        startDate: relativeDate(-60),
        status: 'active',
        checkInAt: relativeDate(-60),
        isDeleted: false,
      },
    },
    { upsert: true, new: true }
  );
  seededAllocations.push(a1);
  await BedModel.findByIdAndUpdate(bed1._id, { status: 'occupied' });

  // 3. Resident 3: Active Checked-in
  const s2 = studentUsers[2].user;
  const bed2 = primaryBeds[2];
  const b2Id = getDeterministicObjectId(`booking_active_3_${s2._id}`);
  const b2 = await BookingModel.findOneAndUpdate(
    { _id: b2Id },
    {
      $set: {
        studentId: s2._id,
        ownerId: primaryProp.ownerId,
        propertyId: primaryProp._id,
        bedId: bed2._id,
        requestedStart: relativeDate(-30),
        requestedEnd: relativeDate(150),
        status: 'checked_in',
        decisionBy: primaryProp.ownerId,
        decidedAt: relativeDate(-31),
        isDeleted: false,
      },
    },
    { upsert: true, new: true }
  );
  seededBookings.push(b2);

  const t2Id = getDeterministicObjectId(`tenant_active_3_${s2._id}`);
  const t2 = await TenantModel.findOneAndUpdate(
    { _id: t2Id },
    {
      $set: {
        userId: s2._id,
        propertyId: primaryProp._id,
        bookingId: b2._id,
        profileSnapshot: {
          fullName: s2.displayName,
          email: s2.email,
          phone: s2.phone,
          idProofType: 'PAN',
          idProofNumber: 'ABCDE1234F',
        },
        emergencyContact: {
          name: 'Sunil Mehra',
          relationship: 'Father',
          phone: '+919811999903',
        },
        moveInDate: relativeDate(-30),
        expectedMoveOutDate: relativeDate(150),
        status: 'active',
        isDeleted: false,
      },
    },
    { upsert: true, new: true }
  );
  seededTenants.push(t2);

  await AllocationModel.deleteMany({
    tenantId: t2._id,
    bedId: { $ne: bed2._id },
  });

  const a2 = await AllocationModel.findOneAndUpdate(
    { tenantId: t2._id, bedId: bed2._id },
    {
      $set: {
        tenantId: t2._id,
        propertyId: primaryProp._id,
        bedId: bed2._id,
        startDate: relativeDate(-30),
        status: 'active',
        checkInAt: relativeDate(-30),
        isDeleted: false,
      },
    },
    { upsert: true, new: true }
  );
  seededAllocations.push(a2);
  await BedModel.findByIdAndUpdate(bed2._id, { status: 'occupied' });

  // 4. Resident 4: Notice Period resident (Departure scheduled today!)
  const s3 = studentUsers[3].user;
  const bed3 = primaryBeds[3];
  const b3Id = getDeterministicObjectId(`booking_notice_${s3._id}`);
  const b3 = await BookingModel.findOneAndUpdate(
    { _id: b3Id },
    {
      $set: {
        studentId: s3._id,
        ownerId: primaryProp.ownerId,
        propertyId: primaryProp._id,
        bedId: bed3._id,
        requestedStart: relativeDate(-120),
        requestedEnd: relativeDate(0), // Today is the departure date!
        status: 'checked_in',
        decisionBy: primaryProp.ownerId,
        decidedAt: relativeDate(-121),
        isDeleted: false,
      },
    },
    { upsert: true, new: true }
  );
  seededBookings.push(b3);

  const t3Id = getDeterministicObjectId(`tenant_notice_${s3._id}`);
  const t3 = await TenantModel.findOneAndUpdate(
    { _id: t3Id },
    {
      $set: {
        userId: s3._id,
        propertyId: primaryProp._id,
        bookingId: b3._id,
        profileSnapshot: {
          fullName: s3.displayName,
          email: s3.email,
          phone: s3.phone,
          idProofType: 'Passport',
          idProofNumber: 'P1234567',
        },
        emergencyContact: {
          name: 'Alok Verma',
          relationship: 'Uncle',
          phone: '+919811999904',
        },
        moveInDate: relativeDate(-120),
        expectedMoveOutDate: relativeDate(0), // Today
        status: 'active',
        isDeleted: false,
      },
    },
    { upsert: true, new: true }
  );
  seededTenants.push(t3);

  await AllocationModel.deleteMany({
    tenantId: t3._id,
    bedId: { $ne: bed3._id },
  });

  const a3 = await AllocationModel.findOneAndUpdate(
    { tenantId: t3._id, bedId: bed3._id },
    {
      $set: {
        tenantId: t3._id,
        propertyId: primaryProp._id,
        bedId: bed3._id,
        startDate: relativeDate(-120),
        endDate: relativeDate(0), // Scheduled departure today
        status: 'active',
        checkInAt: relativeDate(-120),
        isDeleted: false,
      },
    },
    { upsert: true, new: true }
  );
  seededAllocations.push(a3);
  await BedModel.findByIdAndUpdate(bed3._id, { status: 'notice_period' });

  // 5. Student 4: Confirmed booking with scheduled Arrival TODAY (Kabir Singh)
  // Booking status: confirmed, Tenant status: pending, Bed status: booked, NO active allocation until checked in!
  const s4 = studentUsers[4].user;
  const bed4 = primaryBeds[4];
  const b4Id = getDeterministicObjectId(`booking_arrival_today_${s4._id}`);
  const b4 = await BookingModel.findOneAndUpdate(
    { _id: b4Id },
    {
      $set: {
        studentId: s4._id,
        ownerId: primaryProp.ownerId,
        propertyId: primaryProp._id,
        bedId: bed4._id,
        requestedStart: relativeDate(0), // Today!
        requestedEnd: relativeDate(180),
        status: 'confirmed',
        decisionBy: primaryProp.ownerId,
        decidedAt: relativeDate(-2),
        isDeleted: false,
      },
    },
    { upsert: true, new: true }
  );
  seededBookings.push(b4);
  await BedModel.findByIdAndUpdate(bed4._id, { status: 'booked' });

  // Create pending tenant eligible for check-in / allocation!
  const t4Id = getDeterministicObjectId(`tenant_arrival_today_${s4._id}`);
  const t4 = await TenantModel.findOneAndUpdate(
    { _id: t4Id },
    {
      $set: {
        userId: s4._id,
        propertyId: primaryProp._id,
        bookingId: b4._id,
        profileSnapshot: {
          fullName: s4.displayName,
          email: s4.email,
          phone: s4.phone,
          idProofType: 'Aadhaar',
          idProofNumber: 'XXXX-XXXX-4044',
        },
        emergencyContact: {
          name: 'Narendra Rao',
          relationship: 'Father',
          phone: '+919811999905',
        },
        moveInDate: relativeDate(0),
        expectedMoveOutDate: relativeDate(180),
        status: 'pending',
        isDeleted: false,
      },
    },
    { upsert: true, new: true }
  );
  seededTenants.push(t4);

  // Remove any legacy premature active allocation for this pending resident
  await AllocationModel.deleteMany({
    tenantId: t4._id,
  });

  // 6. Student 5: Accepted booking awaiting payment (Reserved bed)
  const s5 = studentUsers[5].user;
  const bed5 = primaryBeds[5];
  const b5Id = getDeterministicObjectId(`booking_accepted_${s5._id}`);
  const b5 = await BookingModel.findOneAndUpdate(
    { _id: b5Id },
    {
      $set: {
        studentId: s5._id,
        ownerId: primaryProp.ownerId,
        propertyId: primaryProp._id,
        bedId: bed5._id,
        requestedStart: relativeDate(3),
        requestedEnd: relativeDate(183),
        status: 'accepted',
        decisionBy: primaryProp.ownerId,
        decidedAt: relativeDate(-1),
        isDeleted: false,
      },
    },
    { upsert: true, new: true }
  );
  seededBookings.push(b5);
  await BedModel.findByIdAndUpdate(bed5._id, { status: 'reserved' });

  // 7. Student 6: Requested booking (Pending owner approval)
  const s6 = studentUsers[6].user;
  const bed6 = primaryBeds[6];
  const b6Id = getDeterministicObjectId(`booking_requested_${s6._id}`);
  const b6 = await BookingModel.findOneAndUpdate(
    { _id: b6Id },
    {
      $set: {
        studentId: s6._id,
        ownerId: primaryProp.ownerId,
        propertyId: primaryProp._id,
        bedId: bed6._id,
        requestedStart: relativeDate(7),
        requestedEnd: relativeDate(187),
        status: 'requested',
        isDeleted: false,
      },
    },
    { upsert: true, new: true }
  );
  seededBookings.push(b6);

  // 8. Bed 7: Maintenance bed for operations testing
  const bed7 = primaryBeds[7];
  if (bed7) {
    await BedModel.findByIdAndUpdate(bed7._id, { status: 'maintenance' });
  }

  return {
    bookings: seededBookings,
    tenants: seededTenants,
    allocations: seededAllocations,
  };
}
