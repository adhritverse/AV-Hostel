import { Types } from 'mongoose';
import { UserModel } from '../../models/users/User';
import { RoleModel } from '../../models/access-control/Role';
import { UserRoleAssignmentModel } from '../../models/access-control/UserRoleAssignment';
import { OwnerProfileModel } from '../../models/owners/OwnerProfile';
import { ROLE_KEYS } from '../../../authorization/types';
import { getDeterministicObjectId } from '../helpers/ids';

export interface SeededUsersResult {
  superAdmin: any;
  platformManagers: any[];
  owners: any[];
  propertyManagers: any[];
  wardens: any[];
  students: any[];
}

export async function seedUsers(cityMap: Map<string, any>): Promise<SeededUsersResult> {
  const superAdminRole = await RoleModel.findOne({ key: ROLE_KEYS.SUPER_ADMIN });
  const platformManagerRole = await RoleModel.findOne({ key: ROLE_KEYS.PLATFORM_MANAGER });
  const ownerRole = await RoleModel.findOne({ key: ROLE_KEYS.HOSTEL_OWNER });
  const pmWardenRole = await RoleModel.findOne({ key: ROLE_KEYS.PROPERTY_MANAGER_WARDEN });
  const studentRole = await RoleModel.findOne({ key: ROLE_KEYS.STUDENT_TENANT });

  // 1. Existing Clerk Super Admins & Primary Admin
  const primaryAdmin = await UserModel.findOneAndUpdate(
    { email: 'tanayagrawal.av@gmail.com' },
    {
      $setOnInsert: {
        _id: getDeterministicObjectId('user_superadmin_tanay'),
        clerkUserId: 'user_3MkVAvdVQbaJ0U2mc4HoTZbH4aw',
        displayName: 'Tanay Agrawal (Super Admin)',
        status: 'active',
      },
      $set: { normalizedEmail: 'tanayagrawal.av@gmail.com' },
    },
    { upsert: true, new: true }
  );

  await UserRoleAssignmentModel.findOneAndUpdate(
    { userId: primaryAdmin._id },
    {
      $set: {
        roleId: superAdminRole?._id,
        scopeType: 'platform_all',
        scopeIds: [],
        isActive: true,
      },
    },
    { upsert: true }
  );

  // 2. Platform Managers (2 PMs with different city scopes: Bengaluru vs Indore)
  const pm1 = await UserModel.findOneAndUpdate(
    { email: 'connectarox@gmail.com' },
    {
      $setOnInsert: {
        _id: getDeterministicObjectId('user_pm_arox'),
        clerkUserId: 'user_3MkRz3fKUfV4q27Ahccz3h9g92p',
        displayName: 'Arox (Bengaluru Platform Manager)',
        status: 'active',
      },
      $set: { normalizedEmail: 'connectarox@gmail.com' },
    },
    { upsert: true, new: true }
  );
  await UserRoleAssignmentModel.findOneAndUpdate(
    { userId: pm1._id },
    {
      $set: {
        roleId: platformManagerRole?._id,
        scopeType: 'assigned_city',
        scopeIds: ['Bengaluru'],
        isActive: true,
      },
    },
    { upsert: true }
  );

  const pm2 = await UserModel.findOneAndUpdate(
    { email: 'adhritverse@gmail.com' },
    {
      $setOnInsert: {
        _id: getDeterministicObjectId('user_pm_adhritverse'),
        clerkUserId: 'user_3Ml14sGWCNtE1l0UpZs9yMfFAHV',
        displayName: 'Adhritverse (Indore Platform Manager)',
        status: 'active',
      },
      $set: { normalizedEmail: 'adhritverse@gmail.com' },
    },
    { upsert: true, new: true }
  );
  await UserRoleAssignmentModel.findOneAndUpdate(
    { userId: pm2._id },
    {
      $set: {
        roleId: platformManagerRole?._id,
        scopeType: 'assigned_city',
        scopeIds: ['Indore'],
        isActive: true,
      },
    },
    { upsert: true }
  );

  // 3. Hostel Owners (At least 3 Owners)
  // Owner 1: Sharma Hospitality (Bengaluru)
  const ownerUser1 = await UserModel.findOneAndUpdate(
    { email: 'owner.sharma@avhostel.com' },
    {
      $setOnInsert: {
        _id: getDeterministicObjectId('owner_sharma'),
        clerkUserId: 'demo_clerk_owner_sharma',
        displayName: 'Rajesh Sharma (Owner)',
        phone: '+919876543210',
        status: 'active',
      },
      $set: { normalizedEmail: 'owner.sharma@avhostel.com' },
    },
    { upsert: true, new: true }
  );
  await UserRoleAssignmentModel.findOneAndUpdate(
    { userId: ownerUser1._id },
    {
      $set: {
        roleId: ownerRole?._id,
        scopeType: 'owned_property',
        scopeIds: [],
        isActive: true,
      },
    },
    { upsert: true }
  );
  await OwnerProfileModel.findOneAndUpdate(
    { userId: ownerUser1._id },
    {
      $set: {
        businessName: 'Sharma Hospitality & Student Residences',
        contact: {
          phone: '+919876543210',
          email: 'owner.sharma@avhostel.com',
          address: '100 Feet Ring Road, BTM 2nd Stage',
          city: 'Bengaluru',
          state: 'Karnataka',
          pincode: '560076',
          cityId: cityMap.get('Bengaluru')?._id,
        },
        verificationStatus: 'verified',
      },
    },
    { upsert: true }
  );

  // Owner 2: Gupta Living Spaces (Indore & Pune)
  const ownerUser2 = await UserModel.findOneAndUpdate(
    { email: 'owner.gupta@avhostel.com' },
    {
      $setOnInsert: {
        _id: getDeterministicObjectId('owner_gupta'),
        clerkUserId: 'demo_clerk_owner_gupta',
        displayName: 'Vikram Gupta (Owner)',
        phone: '+919876543220',
        status: 'active',
      },
      $set: { normalizedEmail: 'owner.gupta@avhostel.com' },
    },
    { upsert: true, new: true }
  );
  await UserRoleAssignmentModel.findOneAndUpdate(
    { userId: ownerUser2._id },
    {
      $set: {
        roleId: ownerRole?._id,
        scopeType: 'owned_property',
        scopeIds: [],
        isActive: true,
      },
    },
    { upsert: true }
  );
  await OwnerProfileModel.findOneAndUpdate(
    { userId: ownerUser2._id },
    {
      $set: {
        businessName: 'Gupta Living Spaces Pvt Ltd',
        contact: {
          phone: '+919876543220',
          email: 'owner.gupta@avhostel.com',
          address: 'MG Road, South Tukoganj',
          city: 'Indore',
          state: 'Madhya Pradesh',
          pincode: '452001',
          cityId: cityMap.get('Indore')?._id,
        },
        verificationStatus: 'verified',
      },
    },
    { upsert: true }
  );

  // Owner 3: Verma Elite Estates (Delhi & Kota)
  const ownerUser3 = await UserModel.findOneAndUpdate(
    { email: 'owner.verma@avhostel.com' },
    {
      $setOnInsert: {
        _id: getDeterministicObjectId('owner_verma'),
        clerkUserId: 'demo_clerk_owner_verma',
        displayName: 'Anil Verma (Owner)',
        phone: '+919876543230',
        status: 'active',
      },
      $set: { normalizedEmail: 'owner.verma@avhostel.com' },
    },
    { upsert: true, new: true }
  );
  await UserRoleAssignmentModel.findOneAndUpdate(
    { userId: ownerUser3._id },
    {
      $set: {
        roleId: ownerRole?._id,
        scopeType: 'owned_property',
        scopeIds: [],
        isActive: true,
      },
    },
    { upsert: true }
  );
  await OwnerProfileModel.findOneAndUpdate(
    { userId: ownerUser3._id },
    {
      $set: {
        businessName: 'Verma Elite Estates',
        contact: {
          phone: '+919876543230',
          email: 'owner.verma@avhostel.com',
          address: 'Vigyan Nagar, Near Allen Sangyan',
          city: 'Kota',
          state: 'Rajasthan',
          pincode: '324005',
          cityId: cityMap.get('Kota')?._id,
        },
        verificationStatus: 'verified',
      },
    },
    { upsert: true }
  );

  // 4. Property Managers and Wardens
  // sihk350@gmail.com - Primary Demo Property Manager & Warden
  const sihkUser = await UserModel.findOneAndUpdate(
    { email: 'sihk350@gmail.com' },
    {
      $setOnInsert: {
        clerkUserId: 'user_3MovYuKxwZDw2U77ySbZ7RiZJEN',
        displayName: 'SIH Property Manager (sihk350)',
        status: 'active',
      },
      $set: { normalizedEmail: 'sihk350@gmail.com' },
    },
    { upsert: true, new: true }
  );

  // avhostel1@gmail.com - Second Property Manager / Warden
  const avHostelUser = await UserModel.findOneAndUpdate(
    { email: 'avhostel1@gmail.com' },
    {
      $setOnInsert: {
        clerkUserId: 'user_3MnEPLCWWyKvtzoPdjKr9aE8EVP',
        displayName: 'AV Hostel Operations Staff',
        status: 'active',
      },
      $set: { normalizedEmail: 'avhostel1@gmail.com' },
    },
    { upsert: true, new: true }
  );

  // Dedicated Warden account
  const wardenUser = await UserModel.findOneAndUpdate(
    { email: 'warden.demo@avhostel.com' },
    {
      $setOnInsert: {
        _id: getDeterministicObjectId('warden_ramesh'),
        clerkUserId: 'demo_clerk_warden_ramesh',
        displayName: 'Ramesh Patel (Head Warden)',
        phone: '+919876543240',
        status: 'active',
      },
      $set: { normalizedEmail: 'warden.demo@avhostel.com' },
    },
    { upsert: true, new: true }
  );

  // 5. At least 15 Student Accounts
  const studentNames = [
    { name: 'Aarav Sharma', email: 'student.aarav@avhostel.com', phone: '+919811000001', gender: 'male' },
    { name: 'Diya Patel', email: 'student.diya@avhostel.com', phone: '+919811000002', gender: 'female' },
    { name: 'Rohan Mehra', email: 'student.rohan@avhostel.com', phone: '+919811000003', gender: 'male' },
    { name: 'Ananya Verma', email: 'student.ananya@avhostel.com', phone: '+919811000004', gender: 'female' },
    { name: 'Kabir Singh', email: 'student.kabir@avhostel.com', phone: '+919811000005', gender: 'male' },
    { name: 'Ishita Roy', email: 'student.ishita@avhostel.com', phone: '+919811000006', gender: 'female' },
    { name: 'Varun Nair', email: 'student.varun@avhostel.com', phone: '+919811000007', gender: 'male' },
    { name: 'Sneha Kulkarni', email: 'student.sneha@avhostel.com', phone: '+919811000008', gender: 'female' },
    { name: 'Aditya Rao', email: 'student.aditya@avhostel.com', phone: '+919811000009', gender: 'male' },
    { name: 'Pooja Hegde', email: 'student.pooja@avhostel.com', phone: '+919811000010', gender: 'female' },
    { name: 'Manish Tiwari', email: 'student.manish@avhostel.com', phone: '+919811000011', gender: 'male' },
    { name: 'Kavya Pillai', email: 'student.kavya@avhostel.com', phone: '+919811000012', gender: 'female' },
    { name: 'Karthik Reddy', email: 'student.karthik@avhostel.com', phone: '+919811000013', gender: 'male' },
    { name: 'Meera Iyer', email: 'student.meera@avhostel.com', phone: '+919811000014', gender: 'female' },
    { name: 'Siddharth Jain', email: 'student.siddharth@avhostel.com', phone: '+919811000015', gender: 'male' },
    { name: 'Tanvi Joshi', email: 'student.tanvi@avhostel.com', phone: '+919811000016', gender: 'female' },
  ];

  const students: any[] = [];
  for (const s of studentNames) {
    const studentUser = await UserModel.findOneAndUpdate(
      { email: s.email },
      {
        $setOnInsert: {
          _id: getDeterministicObjectId(`student_${s.email}`),
          clerkUserId: `demo_clerk_${s.email.replace(/[@.]/g, '_')}`,
          displayName: s.name,
          phone: s.phone,
          status: 'active',
        },
        $set: { normalizedEmail: s.email },
      },
      { upsert: true, new: true }
    );

    await UserRoleAssignmentModel.findOneAndUpdate(
      { userId: studentUser._id },
      {
        $set: {
          roleId: studentRole?._id,
          scopeType: 'own_record',
          scopeIds: [],
          isActive: true,
        },
      },
      { upsert: true }
    );

    students.push({ user: studentUser, gender: s.gender });
  }

  return {
    superAdmin: primaryAdmin,
    platformManagers: [pm1, pm2],
    owners: [ownerUser1, ownerUser2, ownerUser3],
    propertyManagers: [sihkUser, avHostelUser],
    wardens: [wardenUser],
    students,
  };
}
