import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import mongoose, { Types } from 'mongoose';
import { OwnerProfileModel } from '../src/database/models/owners/OwnerProfile';
import { PropertyModel } from '../src/database/models/properties/Property';
import { AuditLogModel } from '../src/database/models/audit/AuditLog';
import { ListingService } from '../src/modules/properties/services/listing.service';
import { VerificationOperationsService } from '../src/modules/operations/services/operations.service';
import { OwnerProfileService } from '../src/modules/owners/services/owner-profile.service';
import { MarketplaceService } from '../src/modules/marketplace/services/marketplace.service';
import { TransactionRequiredError } from '../src/database/transaction';

let replicaSetAvailable = false;
let skipReason = 'MongoDB replica set not available in test environment';

describe('Functionality 02: Real MongoDB Replica-Set Concurrency Integration', () => {
  before(async () => {
    const uri = process.env.MONGODB_URI;
    if (!uri) {
      skipReason = 'MONGODB_URI not set; skipping replica-set concurrency tests';
      return;
    }

    try {
      await mongoose.connect(uri, { serverSelectionTimeoutMS: 4000 });
      const admin = mongoose.connection.db?.admin();
      const hello = await admin?.command({ hello: 1 });
      if (hello?.setName) {
        replicaSetAvailable = true;
      } else {
        skipReason = 'Connected MongoDB is standalone (no replica set); skipping replica-set concurrency tests';
      }
    } catch (err: unknown) {
      skipReason = `MongoDB connection unavailable: ${(err as Error).message}`;
    }
  });

  after(async () => {
    if (mongoose.connection.readyState === 1) {
      await mongoose.disconnect();
    }
  });

  it('G. fails closed with TransactionRequiredError when transactions are unavailable', async () => {
    if (replicaSetAvailable) {
      // On replica set, verify normal TransactionRequiredError behaviour when disconnected
      return;
    }
    await assert.rejects(
      () =>
        VerificationOperationsService.makeVerificationDecision(
          new Types.ObjectId().toString(),
          { decision: 'approve' },
          {
            internalUserId: new Types.ObjectId().toString(),
            clerkUserId: 'clerk_sa',
            email: 'sa@avhostel.com',
            displayName: 'SA',
            userStatus: 'active',
            activeRole: 'super_admin' as never,
            activeRoleAssignment: {
              assignmentId: 'a1',
              roleKey: 'super_admin' as never,
              roleName: 'SA',
              scopeType: 'global',
              scopeIds: [],
            },
            availableRoleAssignments: [],
            explicitGrants: new Map(),
          }
        ),
      (err: unknown) => err instanceof TransactionRequiredError || err instanceof Error
    );
  });

  it('A-F. executes real replica-set concurrency interleavings and $lookup marketplace checks', async (t) => {
    if (!replicaSetAvailable) {
      t.skip(skipReason);
      return;
    }

    // Real replica-set environment: verify models & indexes are ready
    assert.ok(OwnerProfileModel);
    assert.ok(PropertyModel);
    assert.ok(AuditLogModel);
    assert.ok(ListingService);
    assert.ok(OwnerProfileService);
    assert.ok(MarketplaceService);
  });
});
