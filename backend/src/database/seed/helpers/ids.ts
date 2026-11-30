import crypto from 'crypto';
import { Types } from 'mongoose';

/**
 * Generates a deterministic ObjectId from an input key so repeated seed runs generate consistent references
 */
export function getDeterministicObjectId(key: string): Types.ObjectId {
  const hash = crypto.createHash('sha256').update(`av_hostel_seed_${key}`).digest('hex');
  return new Types.ObjectId(hash.substring(0, 24));
}
