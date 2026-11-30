import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { Request, Response } from 'express';
import handler from '../api/index';
import { dbConnectionManager } from '../src/database/connection';

describe('Serverless API Handler (backend/api/index.ts)', () => {
  it('returns HTTP 503 and consistent JSON envelope when database connection fails', async () => {
    const originalConnect = dbConnectionManager.connect;
    dbConnectionManager.connect = async () => {
      throw new Error('Connection timeout to Mongo cluster');
    };

    let statusCode = 0;
    let jsonBody: any = null;
    const headersSet: Record<string, string> = {};

    const req = {
      headers: {
        'x-request-id': 'req-test-uuid-503',
      },
    } as unknown as Request;

    const res = {
      locals: {},
      setHeader(name: string, val: string) {
        headersSet[name] = val;
      },
      status(code: number) {
        statusCode = code;
        return this;
      },
      json(body: any) {
        jsonBody = body;
        return this;
      },
    } as unknown as Response;

    try {
      await handler(req, res);

      assert.strictEqual(statusCode, 503, 'Must return HTTP 503 Service Unavailable');
      assert.strictEqual(jsonBody.success, false);
      assert.strictEqual(jsonBody.error.code, 'SERVICE_UNAVAILABLE');
      assert.strictEqual(jsonBody.meta.requestId, 'req-test-uuid-503');
      assert.strictEqual(headersSet['X-Request-Id'], 'req-test-uuid-503');
    } finally {
      dbConnectionManager.connect = originalConnect;
    }
  });

  it('generates a fresh requestId when no incoming header is provided on failure', async () => {
    const originalConnect = dbConnectionManager.connect;
    dbConnectionManager.connect = async () => {
      throw new Error('DB Cluster down');
    };

    let statusCode = 0;
    let jsonBody: any = null;
    const headersSet: Record<string, string> = {};

    const req = {
      headers: {},
    } as unknown as Request;

    const res = {
      locals: {},
      setHeader(name: string, val: string) {
        headersSet[name] = val;
      },
      status(code: number) {
        statusCode = code;
        return this;
      },
      json(body: any) {
        jsonBody = body;
        return this;
      },
    } as unknown as Response;

    try {
      await handler(req, res);

      assert.strictEqual(statusCode, 503);
      assert.strictEqual(jsonBody.success, false);
      assert.ok(jsonBody.meta.requestId);
      assert.strictEqual(headersSet['X-Request-Id'], jsonBody.meta.requestId);
    } finally {
      dbConnectionManager.connect = originalConnect;
    }
  });
});

