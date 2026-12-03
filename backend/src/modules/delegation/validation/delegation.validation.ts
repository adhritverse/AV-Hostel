import { z } from 'zod';

const objectIdRegex = /^[a-f\d]{24}$/i;

export const objectIdSchema = z
  .string()
  .trim()
  .regex(objectIdRegex, 'Invalid ObjectId format.');

export const candidateSearchQuerySchema = z.object({
  search: z.string().trim().max(120).optional(),
  limit: z.coerce.number().int().min(1).max(50).optional().default(20),
});

export const delegationListQuerySchema = z.object({
  search: z.string().trim().max(120).optional(),
  city: z.string().trim().max(100).optional(),
  propertyId: objectIdSchema.optional(),
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(50).optional().default(20),
});

export const assignHostelOwnerSchema = z
  .object({
    userId: objectIdSchema.optional(),
    email: z.string().trim().email('Please provide a valid email address.').max(255).optional(),
    city: z.string().trim().min(2, 'Target city is required.').max(100).optional(),
    propertyId: objectIdSchema.optional(),
    businessName: z.string().trim().min(2).max(160).optional(),
    reason: z.string().trim().max(500).optional(),
  })
  .refine((data) => Boolean(data.userId || data.email), {
    message: 'Either a registered userId or email address is required.',
    path: ['userId'],
  });

export const assignWardenSchema = z
  .object({
    userId: objectIdSchema.optional(),
    email: z.string().trim().email('Please provide a valid email address.').max(255).optional(),
    propertyIds: z
      .array(objectIdSchema)
      .min(1, 'Select at least one owned hostel/property to assign this warden to.')
      .max(50),
    reason: z.string().trim().max(500).optional(),
  })
  .refine((data) => Boolean(data.userId || data.email), {
    message: 'Either a registered userId or email address is required.',
    path: ['userId'],
  });

export const updateWardenPropertiesSchema = z.object({
  propertyIds: z
    .array(objectIdSchema)
    .min(1, 'Warden must remain assigned to at least one owned hostel. Use Remove to revoke warden access.')
    .max(50),
  reason: z.string().trim().max(500).optional(),
});

export const wardenUserIdParamSchema = z.object({
  userId: objectIdSchema,
});

export const ownerUserIdParamSchema = z.object({
  userId: objectIdSchema,
});

export const invitationIdParamSchema = z.object({
  invitationId: objectIdSchema,
});

export const emailLookupQuerySchema = z.object({
  email: z.string().trim().email('Please provide a valid email address.').max(255),
});

export const invitationListQuerySchema = z.object({
  status: z.enum(['pending', 'accepted', 'revoked', 'expired', 'failed']).optional(),
  city: z.string().trim().max(100).optional(),
  search: z.string().trim().max(120).optional(),
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(50).optional().default(20),
});

export const inviteHostelOwnerSchema = z.object({
  email: z.string().trim().email('Please provide a valid email address.').max(255),
  city: z.string().trim().min(2, 'Target city is required.').max(100).optional(),
  propertyId: objectIdSchema.optional(),
  businessName: z.string().trim().min(2).max(160).optional(),
  reason: z.string().trim().max(500).optional(),
});

export const inviteWardenSchema = z.object({
  email: z.string().trim().email('Please provide a valid email address.').max(255),
  propertyIds: z
    .array(objectIdSchema)
    .min(1, 'Select at least one owned hostel/property to assign this warden to.')
    .max(50),
  reason: z.string().trim().max(500).optional(),
});

export type CandidateSearchQueryDto = z.infer<typeof candidateSearchQuerySchema>;
export type DelegationListQueryDto = z.infer<typeof delegationListQuerySchema>;
export type AssignHostelOwnerDto = z.infer<typeof assignHostelOwnerSchema>;
export type AssignWardenDto = z.infer<typeof assignWardenSchema>;
export type UpdateWardenPropertiesDto = z.infer<typeof updateWardenPropertiesSchema>;
export type EmailLookupQueryDto = z.infer<typeof emailLookupQuerySchema>;
export type InvitationListQueryDto = z.infer<typeof invitationListQuerySchema>;
export type InviteHostelOwnerDto = z.infer<typeof inviteHostelOwnerSchema>;
export type InviteWardenDto = z.infer<typeof inviteWardenSchema>;
