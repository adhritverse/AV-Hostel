import { Types } from 'mongoose';
import {
  deleteAsset,
  AssetAccessType,
  AssetResourceType,
  isCloudinaryConfigured,
} from './cloudinary.service';
import {
  CloudinaryCleanupJobModel,
  ICloudinaryCleanupJob,
} from '../database/models/system/CloudinaryCleanupJob';
import { PropertyModel } from '../database/models/properties/Property';
import { OwnerProfileModel } from '../database/models/owners/OwnerProfile';
import { UserModel } from '../database/models/users/User';
import { TenantDocumentModel } from '../database/models/tenants/TenantDocument';
import { AgreementModel } from '../database/models/tenants/Agreement';
import { ComplaintModel } from '../database/models/operations/Complaint';
import { NoticeModel } from '../database/models/operations/Notice';
import { ExpenseModel } from '../database/models/finance/Expense';
import { AuditLogModel } from '../database/models/audit/AuditLog';

export interface CleanupAssetInput {
  publicId: string;
  resourceType?: AssetResourceType;
  deliveryType?: AssetAccessType;
  entityType: string;
  entityId: string;
  reason: string;
  requestedBy?: string;
}

export interface ReferenceCheckExclude {
  propertyId?: string;
  ownerProfileId?: string;
  userId?: string;
  tenantDocumentId?: string;
  agreementId?: string;
  noticeId?: string;
}

export interface AssetReferenceResult {
  referenced: boolean;
  referencedBy: string[];
}

export interface ProcessJobsResult {
  processed: number;
  completed: number;
  skipped: number;
  retried: number;
  failed: number;
}

export type AssetDeleterFn = (
  publicId: string,
  options?: { resourceType?: AssetResourceType; accessMode?: AssetAccessType }
) => Promise<{ result: string }>;

const MAX_BACKOFF_MS = 60 * 60 * 1000; // 1 hour
const BASE_BACKOFF_MS = 1000;

export function isValidCloudinaryPublicId(value?: string | null): value is string {
  if (!value) return false;
  const trimmed = value.trim();
  if (trimmed.length < 3 || trimmed.length > 300) return false;
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) return false;
  if (trimmed.includes('..')) return false;
  return true;
}

export class CloudinaryLifecycleService {
  private static customDeleter: AssetDeleterFn | null = null;
  private static workerTimer: ReturnType<typeof setInterval> | null = null;

  /**
   * Allow deterministic test doubles without creating a duplicate Cloudinary client.
   */
  public static setAssetDeleterForTesting(deleter: AssetDeleterFn | null): void {
    this.customDeleter = deleter;
  }

  /**
   * Check whether a Cloudinary publicId is still referenced by any active MongoDB entity.
   */
  public static async isAssetReferencedElsewhere(
    publicId: string,
    exclude: ReferenceCheckExclude = {}
  ): Promise<AssetReferenceResult> {
    if (!isValidCloudinaryPublicId(publicId)) {
      return { referenced: false, referencedBy: [] };
    }

    const trimmed = publicId.trim();
    const referencedBy: string[] = [];

    const propQuery: Record<string, unknown> = {
      'media.assetId': trimmed,
      isDeleted: { $ne: true },
    };
    if (exclude.propertyId && Types.ObjectId.isValid(exclude.propertyId)) {
      propQuery._id = { $ne: new Types.ObjectId(exclude.propertyId) };
    }

    const ownerQuery: Record<string, unknown> = {
      'documentRefs.assetId': trimmed,
    };
    if (exclude.ownerProfileId && Types.ObjectId.isValid(exclude.ownerProfileId)) {
      ownerQuery._id = { $ne: new Types.ObjectId(exclude.ownerProfileId) };
    }

    const userQuery: Record<string, unknown> = {
      avatarAssetId: trimmed,
    };
    if (exclude.userId && Types.ObjectId.isValid(exclude.userId)) {
      userQuery._id = { $ne: new Types.ObjectId(exclude.userId) };
    }

    const docQuery: Record<string, unknown> = {
      cloudinaryPublicId: trimmed,
      isDeleted: { $ne: true },
    };
    if (exclude.tenantDocumentId && Types.ObjectId.isValid(exclude.tenantDocumentId)) {
      docQuery._id = { $ne: new Types.ObjectId(exclude.tenantDocumentId) };
    }

    const agrQuery: Record<string, unknown> = {
      documentAssetId: trimmed,
      isDeleted: { $ne: true },
    };
    if (exclude.agreementId && Types.ObjectId.isValid(exclude.agreementId)) {
      agrQuery._id = { $ne: new Types.ObjectId(exclude.agreementId) };
    }

    const noticeQuery: Record<string, unknown> = {
      'attachments.assetId': trimmed,
      isDeleted: { $ne: true },
    };
    if (exclude.noticeId && Types.ObjectId.isValid(exclude.noticeId)) {
      noticeQuery._id = { $ne: new Types.ObjectId(exclude.noticeId) };
    }

    const [propRef, ownerRef, userRef, docRef, agrRef, complaintRef, noticeRef, expenseRef] =
      await Promise.all([
        PropertyModel.exists(propQuery),
        OwnerProfileModel.exists(ownerQuery),
        UserModel.exists(userQuery),
        TenantDocumentModel.exists(docQuery),
        AgreementModel.exists(agrQuery),
        ComplaintModel.exists({ 'attachments.assetId': trimmed, isDeleted: { $ne: true } }),
        NoticeModel.exists(noticeQuery),
        ExpenseModel.exists({ publicId: trimmed }),
      ]);

    if (propRef) referencedBy.push('Property');
    if (ownerRef) referencedBy.push('OwnerProfile');
    if (userRef) referencedBy.push('User');
    if (docRef) referencedBy.push('TenantDocument');
    if (agrRef) referencedBy.push('Agreement');
    if (complaintRef) referencedBy.push('Complaint');
    if (noticeRef) referencedBy.push('Notice');
    if (expenseRef) referencedBy.push('Expense');

    return {
      referenced: referencedBy.length > 0,
      referencedBy,
    };
  }

  /**
   * Enqueue eligible Cloudinary assets for idempotent cleanup after DB deletion/replacement succeeds.
   */
  public static async enqueueAssetCleanup(
    assets: CleanupAssetInput[],
    options: { processImmediately?: boolean; exclude?: ReferenceCheckExclude } = {}
  ): Promise<{ queued: ICloudinaryCleanupJob[]; skippedShared: string[] }> {
    const { processImmediately = true, exclude = {} } = options;
    const queued: ICloudinaryCleanupJob[] = [];
    const skippedShared: string[] = [];
    const seen = new Set<string>();

    for (const item of assets) {
      if (!isValidCloudinaryPublicId(item.publicId)) {
        continue;
      }

      const publicId = item.publicId.trim();
      const resourceType: AssetResourceType = item.resourceType || 'image';
      const deliveryType: AssetAccessType = item.deliveryType || 'public';
      const dedupeKey = `${publicId}::${resourceType}::${deliveryType}`;

      if (seen.has(dedupeKey)) continue;
      seen.add(dedupeKey);

      const refCheck = await this.isAssetReferencedElsewhere(publicId, exclude);
      if (refCheck.referenced) {
        skippedShared.push(publicId);
        continue;
      }

      // Idempotency: avoid duplicate active jobs for the same asset
      const existingActive = await CloudinaryCleanupJobModel.findOne({
        publicId,
        resourceType,
        deliveryType,
        status: { $in: ['pending', 'processing'] },
      });

      if (existingActive) {
        queued.push(existingActive);
        continue;
      }

      const job = await CloudinaryCleanupJobModel.create({
        publicId,
        resourceType,
        deliveryType,
        entityType: item.entityType,
        entityId: item.entityId,
        reason: item.reason,
        status: 'pending',
        attemptCount: 0,
        maxAttempts: 5,
        nextRetryAt: new Date(),
        requestedBy:
          item.requestedBy && Types.ObjectId.isValid(item.requestedBy)
            ? new Types.ObjectId(item.requestedBy)
            : undefined,
      });

      queued.push(job);
    }

    if (processImmediately && queued.length > 0) {
      try {
        await this.processPendingJobs(
          queued.length,
          queued.map((j) => j._id)
        );
      } catch {
        // Non-fatal: pending jobs remain persisted for retry worker
      }
    }

    return { queued, skippedShared };
  }

  /**
   * Process due pending cleanup jobs with atomic claim, reference re-check, and exponential backoff.
   */
  public static async processPendingJobs(
    limit = 20,
    onlyJobIds?: Types.ObjectId[]
  ): Promise<ProcessJobsResult> {
    const summary: ProcessJobsResult = {
      processed: 0,
      completed: 0,
      skipped: 0,
      retried: 0,
      failed: 0,
    };

    const deleter = this.customDeleter || deleteAsset;
    const configured = Boolean(this.customDeleter) || isCloudinaryConfigured();

    for (let i = 0; i < limit; i++) {
      const now = new Date();
      const query: Record<string, unknown> = {
        status: 'pending',
        nextRetryAt: { $lte: now },
        $expr: { $lt: ['$attemptCount', '$maxAttempts'] },
      };
      if (onlyJobIds && onlyJobIds.length > 0) {
        query._id = { $in: onlyJobIds };
      }

      const job = await CloudinaryCleanupJobModel.findOneAndUpdate(
        query,
        {
          $set: { status: 'processing' },
        },
        {
          sort: { nextRetryAt: 1, createdAt: 1 },
          new: true,
        }
      );

      if (!job) break;
      summary.processed += 1;

      try {
        // Re-verify no active reference was created before executing destroy
        const refCheck = await this.isAssetReferencedElsewhere(job.publicId);
        if (refCheck.referenced) {
          job.status = 'skipped';
          job.lastError = `Asset still referenced by: ${refCheck.referencedBy.join(', ')}`;
          job.completedAt = new Date();
          await job.save();
          summary.skipped += 1;
          continue;
        }

        if (!configured) {
          throw new Error('Cloudinary is not configured on this server.');
        }

        const result = await deleter(job.publicId, {
          resourceType: job.resourceType,
          accessMode: job.deliveryType,
        });

        // Cloudinary returns 'ok' or 'not found' (missing asset counts as clean final state)
        if (result?.result === 'ok' || result?.result === 'not found') {
          job.status = 'completed';
          job.completedAt = new Date();
          job.lastError = undefined;
          await job.save();
          summary.completed += 1;

          try {
            await AuditLogModel.create({
              actorId: job.requestedBy || new Types.ObjectId('000000000000000000000000'),
              activeRole: 'system',
              action: 'cloudinary.asset_deleted',
              entityType: job.entityType,
              entityId: job.entityId,
              reason: job.reason,
              after: {
                cleanupJobId: job._id.toString(),
                publicId: job.publicId,
                resourceType: job.resourceType,
                deliveryType: job.deliveryType,
                cloudinaryResult: result.result,
              },
              occurredAt: new Date(),
            });
          } catch {
            // Non-fatal audit log failure
          }
        } else {
          throw new Error(`Unexpected Cloudinary destroy result: ${result?.result || 'unknown'}`);
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Unknown Cloudinary cleanup error.';
        job.attemptCount += 1;
        job.lastError = message.slice(0, 1000);

        if (job.attemptCount >= job.maxAttempts) {
          job.status = 'failed';
          summary.failed += 1;
        } else {
          const delayMs = Math.min(MAX_BACKOFF_MS, BASE_BACKOFF_MS * Math.pow(2, job.attemptCount));
          job.status = 'pending';
          job.nextRetryAt = new Date(Date.now() + delayMs);
          summary.retried += 1;
        }

        await job.save();
      }
    }

    return summary;
  }

  /**
   * Operational visibility metrics for admins.
   */
  public static async getCleanupStats(): Promise<Record<string, number>> {
    const rows = await CloudinaryCleanupJobModel.aggregate<{ _id: string; count: number }>([
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]);

    const stats: Record<string, number> = {
      pending: 0,
      processing: 0,
      completed: 0,
      failed: 0,
      skipped: 0,
    };
    for (const r of rows) {
      stats[r._id] = r.count;
    }
    return stats;
  }

  /**
   * Start background retry worker (idempotent).
   */
  public static startCleanupWorker(intervalMs = 60_000): void {
    if (this.workerTimer) return;
    this.workerTimer = setInterval(() => {
      void this.processPendingJobs(25).catch(() => {});
    }, intervalMs);
    if (typeof this.workerTimer.unref === 'function') {
      this.workerTimer.unref();
    }
  }

  public static stopCleanupWorker(): void {
    if (this.workerTimer) {
      clearInterval(this.workerTimer);
      this.workerTimer = null;
    }
  }
}
