import { ApiError } from './api-client';
import {
  ComplaintCategory,
  ComplaintPriority,
  CreateComplaintPayload,
} from '../types/operations';

export const COMPLAINT_TITLE_MIN_LENGTH = 3;
export const COMPLAINT_TITLE_MAX_LENGTH = 200;
export const COMPLAINT_DESCRIPTION_MIN_LENGTH = 5;
export const COMPLAINT_DESCRIPTION_MAX_LENGTH = 2000;

export const COMPLAINT_CATEGORIES: readonly { label: string; value: ComplaintCategory }[] = [
  { label: 'Plumbing', value: 'plumbing' },
  { label: 'Electrical', value: 'electrical' },
  { label: 'Carpentry', value: 'carpentry' },
  { label: 'Cleaning & Housekeeping', value: 'cleaning' },
  { label: 'Wi-Fi & Internet', value: 'wifi_internet' },
  { label: 'Food & Mess', value: 'food_mess' },
  { label: 'Security & Safety', value: 'security' },
  { label: 'Noise & Disturbance', value: 'noise_disturbance' },
  { label: 'Pest Control', value: 'pest_control' },
  { label: 'Other General Concern', value: 'other' },
];

export const COMPLAINT_PRIORITIES: readonly { label: string; value: ComplaintPriority }[] = [
  { label: 'Low (Standard)', value: 'low' },
  { label: 'Medium (Regular)', value: 'medium' },
  { label: 'High (Needs Prompt Fix)', value: 'high' },
  { label: 'Urgent (Emergency)', value: 'urgent' },
];

const VALID_CATEGORY_SET = new Set<string>(COMPLAINT_CATEGORIES.map((c) => c.value));
const VALID_PRIORITY_SET = new Set<string>(COMPLAINT_PRIORITIES.map((p) => p.value));

export interface ComplaintFormErrors {
  propertyId?: string;
  tenantId?: string;
  title?: string;
  category?: string;
  priority?: string;
  description?: string;
  general?: string;
}

export interface ValidateComplaintInput {
  propertyId?: string;
  tenantId?: string;
  title: string;
  category: string;
  priority: string;
  description: string;
  requirePropertySelection?: boolean;
  requireTenantSelection?: boolean;
}

export interface ValidateComplaintResult {
  valid: boolean;
  fieldErrors: ComplaintFormErrors;
  payload?: CreateComplaintPayload;
}

/**
 * Validates and normalizes the complaint form input against the backend DTO contract.
 * Preserves meaningful line breaks in `description` while rejecting whitespace-only input.
 */
export function validateComplaintFormInput(input: ValidateComplaintInput): ValidateComplaintResult {
  const fieldErrors: ComplaintFormErrors = {};

  const trimmedTitle = input.title.trim();
  if (!trimmedTitle) {
    fieldErrors.title = 'Issue Summary is required.';
  } else if (trimmedTitle.length < COMPLAINT_TITLE_MIN_LENGTH) {
    fieldErrors.title = `Issue Summary must be at least ${COMPLAINT_TITLE_MIN_LENGTH} characters.`;
  } else if (trimmedTitle.length > COMPLAINT_TITLE_MAX_LENGTH) {
    fieldErrors.title = `Issue Summary cannot exceed ${COMPLAINT_TITLE_MAX_LENGTH} characters.`;
  }

  const trimmedDescription = input.description.trim();
  if (!trimmedDescription) {
    fieldErrors.description = 'Detailed Description is required.';
  } else if (trimmedDescription.length < COMPLAINT_DESCRIPTION_MIN_LENGTH) {
    fieldErrors.description = `Detailed Description must be at least ${COMPLAINT_DESCRIPTION_MIN_LENGTH} characters.`;
  } else if (trimmedDescription.length > COMPLAINT_DESCRIPTION_MAX_LENGTH) {
    fieldErrors.description = `Detailed Description cannot exceed ${COMPLAINT_DESCRIPTION_MAX_LENGTH} characters.`;
  }

  if (!VALID_CATEGORY_SET.has(input.category)) {
    fieldErrors.category = 'Unsupported complaint category.';
  }

  if (!VALID_PRIORITY_SET.has(input.priority)) {
    fieldErrors.priority = 'Unsupported priority.';
  }

  const trimmedPropertyId = input.propertyId?.trim() || '';
  if (input.requirePropertySelection && !trimmedPropertyId) {
    fieldErrors.propertyId = 'Please select a hostel property.';
  }

  const trimmedTenantId = input.tenantId?.trim() || '';
  if (input.requireTenantSelection && !trimmedTenantId) {
    fieldErrors.tenantId = 'Please select a resident.';
  }

  const valid = Object.keys(fieldErrors).length === 0;
  if (!valid) {
    return { valid: false, fieldErrors };
  }

  const payload: CreateComplaintPayload = {
    title: trimmedTitle,
    description: trimmedDescription,
    category: input.category as ComplaintCategory,
    priority: input.priority as ComplaintPriority,
  };

  if (trimmedPropertyId) {
    payload.propertyId = trimmedPropertyId;
  }

  if (trimmedTenantId) {
    payload.tenantId = trimmedTenantId;
  }

  return { valid: true, fieldErrors: {}, payload };
}

interface BackendValidationDetail {
  field?: string;
  message?: string;
}

/**
 * Translates backend ApiError / validation responses into field-level and safe modal errors.
 */
export function parseComplaintApiError(err: unknown): {
  fieldErrors: ComplaintFormErrors;
  summaryMessage: string;
} {
  const fieldErrors: ComplaintFormErrors = {};

  if (err instanceof ApiError) {
    if (Array.isArray(err.details)) {
      for (const item of err.details as BackendValidationDetail[]) {
        if (!item || typeof item.message !== 'string') continue;
        switch (item.field) {
          case 'title':
            fieldErrors.title = item.message;
            break;
          case 'description':
            fieldErrors.description = item.message;
            break;
          case 'category':
            fieldErrors.category = item.message;
            break;
          case 'priority':
            fieldErrors.priority = item.message;
            break;
          case 'propertyId':
            fieldErrors.propertyId = item.message;
            break;
          case 'tenantId':
            fieldErrors.tenantId = item.message;
            break;
          default:
            if (!fieldErrors.general) {
              fieldErrors.general = item.message;
            }
            break;
        }
      }
    }

    const firstFieldMsg =
      fieldErrors.title ||
      fieldErrors.description ||
      fieldErrors.category ||
      fieldErrors.priority ||
      fieldErrors.propertyId ||
      fieldErrors.tenantId ||
      fieldErrors.general;

    if (err.status === 401) {
      return {
        fieldErrors,
        summaryMessage: 'Your authentication session has expired. Please sign in again.',
      };
    }

    if (err.code === 'VALIDATION_ERROR' && firstFieldMsg) {
      return {
        fieldErrors,
        summaryMessage: firstFieldMsg,
      };
    }

    if (err.status >= 500) {
      return {
        fieldErrors,
        summaryMessage: 'Unable to submit complaint due to a temporary server issue. Please try again.',
      };
    }

    return {
      fieldErrors,
      summaryMessage: firstFieldMsg || err.message || 'Failed to submit complaint.',
    };
  }

  const fallbackMsg =
    err instanceof Error && err.message ? err.message : 'Failed to submit complaint.';

  return {
    fieldErrors,
    summaryMessage: fallbackMsg,
  };
}
