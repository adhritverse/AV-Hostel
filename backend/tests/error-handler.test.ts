import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { Request, Response, NextFunction } from 'express';
import { errorHandler } from '../src/middleware/errorHandler';

describe('errorHandler Middleware — F-03 Regression', () => {
  it('should not leak err.keyValue in 409 DUPLICATE_RESOURCE responses', () => {
    const req = { id: 'req-test-123' } as unknown as Request;
    let statusCode = 0;
    let body: unknown;

    const res = {
      locals: { requestId: 'req-test-123' },
      status(code: number) {
        statusCode = code;
        return this;
      },
      json(payload: unknown) {
        body = payload;
        return this;
      },
    } as unknown as Response;

    const next = (() => {}) as NextFunction;

    const duplicateErr = {
      code: 11000,
      name: 'MongoServerError',
      message: 'E11000 duplicate key error collection: av-hostel.users index: email_1 dup key: { email: "secret@example.com" }',
      keyValue: { email: 'secret@example.com' },
    };

    errorHandler(duplicateErr, req, res, next);

    assert.equal(statusCode, 409);
    const serialized = JSON.stringify(body);
    assert.ok(!serialized.includes('secret@example.com'), 'Response must not leak raw keyValue');
    assert.equal((body as { error?: { code?: string } }).error?.code, 'DUPLICATE_RESOURCE');
  });
});
