import crypto from 'crypto';
import { Types } from 'mongoose';
import { createClerkClient } from '@clerk/express';
import { config } from '../../../config';
import { UserSessionModel, IUserSession } from '../../../database/models/sessions';
import { UserModel } from '../../../database/models/users/User';

export interface DeviceMetadata {
  deviceLabel?: string;
  browser?: string;
  operatingSystem?: string;
  ipAddress?: string;
}

export function hashIp(ip?: string): string | undefined {
  if (!ip) return undefined;
  return crypto.createHash('sha256').update(ip.trim()).digest('hex').slice(0, 16);
}

export class SessionReplacedError extends Error {
  constructor(message = 'Your account was signed in on another device. This session has been securely signed out.') {
    super(message);
    this.name = 'SessionReplacedError';
  }
}

export class SessionRevokedError extends Error {
  constructor(message = 'Your session has been revoked. Please sign in again.') {
    super(message);
    this.name = 'SessionRevokedError';
  }
}

export class SessionService {
  /**
   * Register a new active session or replace an existing active session for single-session enforcement (Requirement E).
   * Policy: Latest successful login replaces the previous active session.
   */
  public static async registerOrTouchSession(
    clerkUserId: string,
    clerkSessionId: string,
    metadata?: DeviceMetadata
  ): Promise<IUserSession> {
    const user = await UserModel.findOne({ clerkUserId });
    if (!user) {
      throw new Error(`User not provisioned for Clerk ID ${clerkUserId}`);
    }

    const ipAddressHash = hashIp(metadata?.ipAddress);

    // 1. Check if this exact clerkSessionId is already registered and active
    const existingCurrent = await UserSessionModel.findOne({
      clerkUserId,
      clerkSessionId,
      isActive: true,
    });

    if (existingCurrent) {
      existingCurrent.lastSeenAt = new Date();
      if (metadata?.browser && !existingCurrent.browser) existingCurrent.browser = metadata.browser;
      if (metadata?.operatingSystem && !existingCurrent.operatingSystem)
        existingCurrent.operatingSystem = metadata.operatingSystem;
      if (metadata?.deviceLabel && !existingCurrent.deviceLabel)
        existingCurrent.deviceLabel = metadata.deviceLabel;
      if (ipAddressHash && !existingCurrent.ipAddressHash)
        existingCurrent.ipAddressHash = ipAddressHash;
      await existingCurrent.save();
      return existingCurrent;
    }

    // 2. Single-Session Enforcement: Revoke any older active sessions for this user
    const olderActiveSessions = await UserSessionModel.find({
      clerkUserId,
      isActive: true,
      clerkSessionId: { $ne: clerkSessionId },
    });

    if (olderActiveSessions.length > 0) {
      const now = new Date();
      for (const oldSession of olderActiveSessions) {
        oldSession.isActive = false;
        oldSession.revokedAt = now;
        oldSession.revocationReason = 'REPLACED_BY_NEW_LOGIN';
        await oldSession.save();

        // Attempt remote revocation via Clerk API if secretKey is available
        if (config.clerkSecretKey && oldSession.clerkSessionId) {
          try {
            const clerk = createClerkClient({ secretKey: config.clerkSecretKey });
            await clerk.sessions.revokeSession(oldSession.clerkSessionId);
          } catch (clerkErr) {
            console.warn(
              `[SessionService] Notice: Clerk remote session revocation for ${oldSession.clerkSessionId}:`,
              clerkErr instanceof Error ? clerkErr.message : clerkErr
            );
          }
        }
      }
    }

    // 3. Create or reactivate the new active session record
    const latestVersionDoc = await UserSessionModel.findOne({ clerkUserId }).sort({
      sessionVersion: -1,
    });
    const nextVersion = (latestVersionDoc?.sessionVersion || 0) + 1;

    const newSession = await UserSessionModel.create({
      userId: user._id,
      clerkUserId,
      clerkSessionId,
      sessionVersion: nextVersion,
      deviceLabel: metadata?.deviceLabel || 'Browser Session',
      browser: metadata?.browser,
      operatingSystem: metadata?.operatingSystem,
      ipAddressHash,
      lastSeenAt: new Date(),
      isActive: true,
    });

    return newSession;
  }

  /**
   * Validate that the incoming request's Clerk session is valid and active in the application session registry.
   */
  public static async validateActiveSession(
    clerkUserId: string,
    clerkSessionId: string
  ): Promise<IUserSession> {
    if (!clerkSessionId) {
      // If no sessionId was provided (e.g. backend integration test without explicit session), allow touch
      return SessionService.registerOrTouchSession(clerkUserId, `fallback_${clerkUserId}`);
    }

    const session = await UserSessionModel.findOne({
      clerkUserId,
      clerkSessionId,
    });

    if (!session) {
      // Lazy register if first request
      return SessionService.registerOrTouchSession(clerkUserId, clerkSessionId);
    }

    if (!session.isActive) {
      if (session.revocationReason === 'REPLACED_BY_NEW_LOGIN') {
        throw new SessionReplacedError();
      }
      throw new SessionRevokedError(session.revocationReason || 'Session has been revoked.');
    }

    session.lastSeenAt = new Date();
    await session.save();
    return session;
  }

  /**
   * Revoke a single active session.
   */
  public static async revokeSession(
    sessionIdOrClerkId: string,
    reason: string = 'USER_LOGOUT'
  ): Promise<boolean> {
    const query = Types.ObjectId.isValid(sessionIdOrClerkId)
      ? { _id: sessionIdOrClerkId }
      : { clerkSessionId: sessionIdOrClerkId };

    const session = await UserSessionModel.findOne(query);
    if (!session) return false;

    session.isActive = false;
    session.revokedAt = new Date();
    session.revocationReason = reason;
    await session.save();

    if (config.clerkSecretKey && session.clerkSessionId) {
      try {
        const clerk = createClerkClient({ secretKey: config.clerkSecretKey });
        await clerk.sessions.revokeSession(session.clerkSessionId);
      } catch (err) {
        console.warn(`[SessionService] Remote revocation skipped:`, err);
      }
    }

    return true;
  }

  /**
   * Revoke all sessions for a user (Super Admin or security action).
   */
  public static async revokeAllUserSessions(
    userIdOrClerkId: string,
    reason: string = 'ADMIN_REVOKE_ALL'
  ): Promise<number> {
    const isObjectId = Types.ObjectId.isValid(userIdOrClerkId);
    const filter = isObjectId
      ? { userId: new Types.ObjectId(userIdOrClerkId), isActive: true }
      : { clerkUserId: userIdOrClerkId, isActive: true };

    const activeSessions = await UserSessionModel.find(filter);
    const now = new Date();

    for (const session of activeSessions) {
      session.isActive = false;
      session.revokedAt = now;
      session.revocationReason = reason;
      await session.save();

      if (config.clerkSecretKey && session.clerkSessionId) {
        try {
          const clerk = createClerkClient({ secretKey: config.clerkSecretKey });
          await clerk.sessions.revokeSession(session.clerkSessionId);
        } catch {
          // ignore
        }
      }
    }

    return activeSessions.length;
  }

  /**
   * List sessions for a user.
   */
  public static async listUserSessions(targetUserId: string): Promise<IUserSession[]> {
    const isObjectId = Types.ObjectId.isValid(targetUserId);
    const filter = isObjectId
      ? { userId: new Types.ObjectId(targetUserId) }
      : { clerkUserId: targetUserId };

    return UserSessionModel.find(filter).sort({ createdAt: -1 }).limit(20);
  }
}
