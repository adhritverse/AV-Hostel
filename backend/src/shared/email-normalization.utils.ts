/**
 * Server-side email normalization utility.
 *
 * Requirements (Requirement A1):
 * - Trim leading and trailing whitespace.
 * - Normalize casing consistently to lowercase.
 * - Validate email format.
 * - Do NOT strip '+' aliases or periods (preserves RFC compliance and user identity boundaries).
 */

export function normalizeEmail(email: string): string {
  if (!email || typeof email !== 'string') {
    throw new Error('Email must be a non-empty string.');
  }

  const trimmed = email.trim();
  const normalized = trimmed.toLowerCase();

  // Basic RFC 5322 regex validation
  const emailRegex = /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)+$/;

  if (!emailRegex.test(normalized)) {
    throw new Error(`Invalid email format: "${email}".`);
  }

  return normalized;
}

export function isValidEmail(email: string): boolean {
  try {
    normalizeEmail(email);
    return true;
  } catch {
    return false;
  }
}
