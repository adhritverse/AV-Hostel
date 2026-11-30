import rateLimit, { Options } from 'express-rate-limit';
import { Request, Response } from 'express';
import { sendError } from '../shared/response';

/**
 * Standard factory for rate limiter middleware with unified AV-Hostel error envelopes.
 */
function createRateLimiter(options: Partial<Options>) {
  return rateLimit({
    standardHeaders: true, // draft-6 RateLimit headers
    legacyHeaders: false, // X-RateLimit-* disabled
    validate: { xForwardedForHeader: false, default: true },
    handler: (req: Request, res: Response) => {
      sendError(
        res,
        'RATE_LIMIT_EXCEEDED',
        'Too many requests from this IP. Please wait before retrying.',
        429,
        {
          retryAfterSeconds: Math.ceil((options.windowMs || 60000) / 1000),
        }
      );
    },
    ...options,
  });
}

/**
 * Public marketplace browsing and read limiter: 120 requests per minute per IP.
 */
export const publicMarketplaceRateLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  limit: 120,
  message: 'Public marketplace request rate limit exceeded.',
});

/**
 * Lead generation (Enquiries & Visits) rate limiter: 15 requests per 10 minutes per IP.
 */
export const leadSubmissionRateLimiter = createRateLimiter({
  windowMs: 10 * 60 * 1000,
  limit: 15,
  message: 'Enquiry submission rate limit exceeded.',
});

/**
 * Booking creation rate limiter: 10 booking requests per 10 minutes per IP.
 */
export const bookingSubmissionRateLimiter = createRateLimiter({
  windowMs: 10 * 60 * 1000,
  limit: 10,
  message: 'Booking submission rate limit exceeded.',
});

/**
 * Upload signature and asset operations rate limiter: 30 requests per minute per IP.
 */
export const uploadRateLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  limit: 30,
  message: 'Upload signature generation rate limit exceeded.',
});

/**
 * Authentication and sensitive profile rate limiter: 60 requests per minute per IP.
 */
export const authSensitiveRateLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  limit: 60,
  message: 'Authentication request rate limit exceeded.',
});

/**
 * General authenticated API rate limiter: 300 requests per minute per IP.
 */
export const standardApiRateLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  limit: 300,
  message: 'API request rate limit exceeded.',
});

