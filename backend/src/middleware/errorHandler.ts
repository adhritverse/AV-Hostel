import { Request, Response, NextFunction } from 'express';
import { sendError } from '../shared/response';

/**
 * Centralized error handler.
 * Sanitizes errors, formats responses according to SRS envelope,
 * and prevents stack trace or credential leaks.
 */
export function errorHandler(
  err: any,
  req: Request,
  res: Response,
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  next: NextFunction
): void {
  const requestId = req.id || (res.locals.requestId as string) || 'unknown';

  // Handle body-parser JSON syntax error
  if (err instanceof SyntaxError && 'status' in err && err.status === 400 && 'body' in err) {
    sendError(res, 'INVALID_JSON', 'Malformed JSON payload provided in request body', 400);
    return;
  }

  // Handle payload too large error (413)
  if (err?.type === 'entity.too.large' || err?.status === 413) {
    sendError(res, 'PAYLOAD_TOO_LARGE', 'Request payload exceeds maximum allowed size', 413);
    return;
  }

  // Handle MongoDB duplicate key errors (11000)
  if (err?.code === 11000 || err?.name === 'MongoServerError' && err?.code === 11000) {
    const fieldMatch = err?.message?.match(/index: (?:.*_)?(\w+)_1/);
    const fieldName = fieldMatch ? fieldMatch[1] : 'field';
    sendError(
      res,
      'DUPLICATE_RESOURCE',
      `A resource with this ${fieldName} already exists.`,
      409,
      err.keyValue
    );
    return;
  }

  // Handle custom IdentityConflictError or 409 conflict errors
  if (err?.code === 'IDENTITY_CONFLICT' || err?.name === 'IdentityConflictError') {
    sendError(res, 'IDENTITY_CONFLICT', err.message || 'Identity conflict detected.', 409);
    return;
  }


  const statusCode =
    typeof err?.statusCode === 'number' && err.statusCode >= 400 && err.statusCode < 600
      ? err.statusCode
      : 500;

  const code = err?.code && typeof err.code === 'string' ? err.code : 'INTERNAL_SERVER_ERROR';
  const message =
    statusCode === 500 ? 'An unexpected internal error occurred' : err.message || 'Error processing request';

  // Log error with correlation ID for debugging, without exposing sensitive info
  console.error(`[ERROR] [${requestId}] ${err?.stack || err?.message || err}`);

  sendError(res, code, message, statusCode);
}
