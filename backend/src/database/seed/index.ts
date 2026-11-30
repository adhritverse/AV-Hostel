import { connectDatabase } from '../index';
import { seedRolesAndPermissions } from './modules/roles.seed';
import { seedCities } from './modules/cities.seed';
import { seedUsers } from './modules/users.seed';
import { seedPropertiesAndInventory } from './modules/properties.seed';
import { seedBookingsAndTenants } from './modules/bookings.seed';
import { seedOperations } from './modules/operations.seed';
import { seedFinance } from './modules/finance.seed';
import { seedEnquiriesVisitsAndAudit } from './modules/enquiries.seed';

export interface SeedSummary {
  rolesAndPermissions: { rolesSeeded: number; permissionsSeeded: number };
  citiesCount: number;
  users: {
    superAdmin: string;
    platformManagersCount: number;
    ownersCount: number;
    propertyManagersCount: number;
    wardensCount: number;
    studentsCount: number;
  };
  inventory: {
    propertiesCount: number;
    totalBedsCount: number;
    primaryPropertyAssigned: string;
  };
  bookingsAndTenants: {
    bookingsCount: number;
    tenantsCount: number;
    allocationsCount: number;
  };
  operations: {
    complaintsCount: number;
    maintenanceCount: number;
    attendanceCount: number;
    visitorsCount: number;
    housekeepingCount: number;
    noticesCount: number;
  };
  finance: {
    invoicesCount: number;
    paymentsCount: number;
    depositsCount: number;
    expensesCount: number;
    plansCount: number;
    subscriptionsCount: number;
  };
  enquiriesAndAudit: {
    enquiriesCount: number;
    visitsCount: number;
    notificationsCount: number;
    auditLogsCount: number;
  };
}

export async function runCompleteSeed(selectiveModule?: string): Promise<SeedSummary> {
  console.log('[AV-Hostel Seeder] Connecting to database...');
  await connectDatabase();

  console.log(`[AV-Hostel Seeder] Executing seed (Module: ${selectiveModule || 'ALL'})...`);

  // 1. Roles & Permissions
  const rolesAndPerms = await seedRolesAndPermissions();

  // 2. Cities
  const cityMap = await seedCities();

  // 3. Users & Auth Roles
  const users = await seedUsers(cityMap);

  // 4. Properties, Buildings, Floors, Rooms, Beds
  const propertiesResult = await seedPropertiesAndInventory(cityMap, users);

  // 5. Bookings, Tenants, Allocations
  let bookingsResult: { bookings: any[]; tenants: any[]; allocations: any[] } = { bookings: [], tenants: [], allocations: [] };
  if (!selectiveModule || selectiveModule === 'bookings' || selectiveModule === 'tenants' || selectiveModule === 'operations' || selectiveModule === 'finance') {
    bookingsResult = await seedBookingsAndTenants(users, propertiesResult);
  }

  // 6. Operations: Complaints, Maintenance, Attendance, Visitors, Housekeeping, Notices
  let operationsSummary = { complaintsCount: 0, maintenanceCount: 0, attendanceCount: 0, visitorsCount: 0, housekeepingCount: 0, noticesCount: 0 };
  if (!selectiveModule || selectiveModule === 'operations') {
    operationsSummary = await seedOperations(users, propertiesResult, bookingsResult);
  }

  // 7. Finance: Plans, Subscriptions, Deposits, Invoices, Payments, Expenses
  let financeSummary = { invoicesCount: 0, paymentsCount: 0, depositsCount: 0, expensesCount: 0, plansCount: 0, subscriptionsCount: 0 };
  if (!selectiveModule || selectiveModule === 'finance') {
    financeSummary = await seedFinance(users, propertiesResult, bookingsResult);
  }

  // 8. Enquiries, Visits, Notifications, Audit Logs
  let auditSummary = { enquiriesCount: 0, visitsCount: 0, notificationsCount: 0, auditLogsCount: 0 };
  if (!selectiveModule || selectiveModule === 'enquiries' || selectiveModule === 'audit') {
    auditSummary = await seedEnquiriesVisitsAndAudit(users, propertiesResult);
  }

  const summary: SeedSummary = {
    rolesAndPermissions: rolesAndPerms,
    citiesCount: cityMap.size,
    users: {
      superAdmin: users.superAdmin.email,
      platformManagersCount: users.platformManagers.length,
      ownersCount: users.owners.length,
      propertyManagersCount: users.propertyManagers.length,
      wardensCount: users.wardens.length,
      studentsCount: users.students.length,
    },
    inventory: {
      propertiesCount: propertiesResult.properties.length,
      totalBedsCount: propertiesResult.allBeds.length,
      primaryPropertyAssigned: `${propertiesResult.primaryProperty.name} (${propertiesResult.primaryProperty._id})`,
    },
    bookingsAndTenants: {
      bookingsCount: bookingsResult.bookings.length,
      tenantsCount: bookingsResult.tenants.length,
      allocationsCount: bookingsResult.allocations.length,
    },
    operations: operationsSummary,
    finance: financeSummary,
    enquiriesAndAudit: auditSummary,
  };

  console.log('\n======================================================');
  console.log('       AV-HOSTEL COMPLETE SEED EXECUTION SUMMARY       ');
  console.log('======================================================');
  console.log(JSON.stringify(summary, null, 2));
  console.log('======================================================\n');

  return summary;
}

if (require.main === module || process.argv[1]?.includes('seed/index')) {
  const targetModule = process.argv[2];
  runCompleteSeed(targetModule)
    .then(() => {
      console.log('✅ Seeding completed successfully.');
      process.exit(0);
    })
    .catch((err) => {
      console.error('❌ Seeding failed with error:', err);
      process.exit(1);
    });
}
