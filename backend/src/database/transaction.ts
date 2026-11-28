import mongoose, { ClientSession } from 'mongoose';

/**
 * Executes an operation inside a MongoDB ClientSession transaction when supported by the deployment.
 * If running on a standalone MongoDB instance (e.g. local dev / memory server without replica set),
 * gracefully falls back to non-transactional execution without throwing UnsupportedOperation errors.
 */
export async function withTransaction<T>(
  operation: (session: ClientSession | null) => Promise<T>
): Promise<T> {
  // If no connection is active, run without session
  if (mongoose.connection.readyState !== 1) {
    return operation(null);
  }

  let session: ClientSession | null = null;
  try {
    session = await mongoose.startSession();
  } catch {
    // If sessions are not supported by the environment, fall back to null
    return operation(null);
  }

  try {
    let result: T;
    // Attempt transaction block
    try {
      session.startTransaction({
        readConcern: { level: 'majority' },
        writeConcern: { w: 'majority' },
      });

      result = await operation(session);
      await session.commitTransaction();
      return result;
    } catch (txnError: any) {
      // Check if MongoDB deployment is standalone (transactions not supported)
      if (
        txnError &&
        (txnError.message?.includes('Transaction numbers are only allowed on a replica set') ||
          txnError.message?.includes('replica set') ||
          txnError.codeName === 'CommandNotSupportedOnStandalone')
      ) {
        if (session.inTransaction()) {
          await session.abortTransaction();
        }
        // Fall back to direct non-transaction execution
        return operation(null);
      }

      if (session.inTransaction()) {
        await session.abortTransaction();
      }
      throw txnError;
    }
  } finally {
    await session.endSession();
  }
}
