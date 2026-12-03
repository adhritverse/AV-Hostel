import { createClerkClient } from '@clerk/express';
import { config } from '../../../config';

export interface ClerkInvitationCreateInput {
  emailAddress: string;
  redirectUrl?: string;
  publicMetadata?: Record<string, unknown>;
}

export interface ClerkInvitationRecord {
  id: string;
  emailAddress: string;
  status: string;
  expiresAt?: number | null;
}

export interface ClerkInvitationClientAdapter {
  createInvitation(input: ClerkInvitationCreateInput): Promise<ClerkInvitationRecord>;
  revokeInvitation(invitationId: string): Promise<{ id: string; status: string }>;
}

export class ClerkConfigurationError extends Error {
  constructor(
    message = 'Clerk invitation service is not configured. Please set CLERK_SECRET_KEY.'
  ) {
    super(message);
    this.name = 'ClerkConfigurationError';
  }
}

export class ClerkInvitationService {
  private static customClientForTesting: ClerkInvitationClientAdapter | null = null;

  public static setClientForTesting(client: ClerkInvitationClientAdapter | null): void {
    this.customClientForTesting = client;
  }

  private static getClient(): ClerkInvitationClientAdapter {
    if (this.customClientForTesting) {
      return this.customClientForTesting;
    }

    if (!config.clerkSecretKey) {
      throw new ClerkConfigurationError();
    }

    const clerk = createClerkClient({ secretKey: config.clerkSecretKey });
    return {
      async createInvitation(input) {
        const inv = await clerk.invitations.createInvitation({
          emailAddress: input.emailAddress,
          redirectUrl: input.redirectUrl,
          publicMetadata: input.publicMetadata,
          ignoreExisting: false,
        });
        return {
          id: inv.id,
          emailAddress: inv.emailAddress,
          status: inv.status,
          expiresAt: (inv as unknown as { expiresAt?: number | null }).expiresAt ?? null,
        };
      },
      async revokeInvitation(invitationId) {
        const inv = await clerk.invitations.revokeInvitation(invitationId);
        return {
          id: inv.id,
          status: inv.status,
        };
      },
    };
  }

  public static async createInvitation(
    input: ClerkInvitationCreateInput
  ): Promise<ClerkInvitationRecord> {
    const client = this.getClient();
    const redirectUrl =
      input.redirectUrl || `${config.frontendUrl.replace(/\/+$/, '')}/sign-up`;
    return client.createInvitation({
      emailAddress: input.emailAddress,
      redirectUrl,
      publicMetadata: input.publicMetadata,
    });
  }

  public static async revokeInvitation(
    clerkInvitationId: string
  ): Promise<{ id: string; status: string }> {
    const client = this.getClient();
    return client.revokeInvitation(clerkInvitationId);
  }
}
