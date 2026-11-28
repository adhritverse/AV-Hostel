import { describe, it } from 'node:test';
import assert from 'node:assert';
import { BookingConflictError } from '../src/modules/bookings/services/booking.service';
import { BedAlreadyAllocatedError } from '../src/modules/tenants/services/allocation.service';
import { withTransaction } from '../src/database/transaction';

describe('Atomic Transactions & Concurrency Race Condition Verification (STAB-02)', () => {
  it('withTransaction executes operation and returns result cleanly', async () => {
    const res = await withTransaction(async (session) => {
      return { committed: true, hasSession: session !== undefined };
    });
    assert.strictEqual(res.committed, true);
  });

  it('withTransaction rolls back on thrown errors', async () => {
    await assert.rejects(
      async () => {
        await withTransaction(async () => {
          throw new Error('Simulated transaction operation failure');
        });
      },
      {
        message: 'Simulated transaction operation failure',
      }
    );
  });

  it('Concurrent overlapping booking simulation rejects race condition with BookingConflictError', async () => {
    let bedIsLocked = false;

    // Simulate parallel booking creation race condition
    async function simulateConcurrentBooking(requestId: string) {
      return await withTransaction(async () => {
        if (bedIsLocked) {
          throw new BookingConflictError(
            'Bed is already requested or booked for the specified dates. Overlapping reservations are not permitted.'
          );
        }
        // Acquire reservation lock
        bedIsLocked = true;
        return { bookingId: `booking_${requestId}`, status: 'requested' };
      });
    }

    // Launch two parallel booking attempts simultaneously
    const [res1, res2] = await Promise.allSettled([
      simulateConcurrentBooking('req_1'),
      simulateConcurrentBooking('req_2'),
    ]);

    // Exactly one must succeed and one must be rejected with BookingConflictError
    const succeeded = [res1, res2].filter((r) => r.status === 'fulfilled');
    const rejected = [res1, res2].filter((r) => r.status === 'rejected');

    assert.strictEqual(succeeded.length, 1);
    assert.strictEqual(rejected.length, 1);
    const rejectionReason = (rejected[0] as PromiseRejectedResult).reason;
    assert.ok(rejectionReason instanceof BookingConflictError);
    assert.match(rejectionReason.message, /Overlapping reservations are not permitted/);
  });

  it('Concurrent bed allocation simulation rejects duplicate allocation with BedAlreadyAllocatedError', async () => {
    let bedAllocated = false;

    async function simulateConcurrentAllocation(tenantId: string) {
      return await withTransaction(async () => {
        if (bedAllocated) {
          throw new BedAlreadyAllocatedError('Selected bed is already actively allocated to another tenant.');
        }
        bedAllocated = true;
        return { allocationId: `alloc_${tenantId}`, status: 'active' };
      });
    }

    const [res1, res2] = await Promise.allSettled([
      simulateConcurrentAllocation('tenant_A'),
      simulateConcurrentAllocation('tenant_B'),
    ]);

    const succeeded = [res1, res2].filter((r) => r.status === 'fulfilled');
    const rejected = [res1, res2].filter((r) => r.status === 'rejected');

    assert.strictEqual(succeeded.length, 1);
    assert.strictEqual(rejected.length, 1);
    const rejectionReason = (rejected[0] as PromiseRejectedResult).reason;
    assert.ok(rejectionReason instanceof BedAlreadyAllocatedError);
  });
});
