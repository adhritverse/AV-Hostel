'use client';

import { useState } from 'react';
import { useAuth, useUser } from '@clerk/nextjs';
import { AppShell } from '../../components/shell/AppShell';
import { Card } from '../../design-system/Card';
import { Badge } from '../../design-system/Badge';
import { Button } from '../../design-system/Button';
import { useWorkspace } from '../../hooks/useWorkspace';

interface ApiResponseData {
  success: boolean;
  data?: {
    message: string;
    userId: string;
    sessionId: string;
    authenticatedAt: string;
  };
  error?: {
    code: string;
    message: string;
  };
  meta?: {
    requestId: string;
  };
}

export default function ProtectedPage() {
  const { isLoaded, isSignedIn, getToken } = useAuth();
  const { user: clerkUser } = useUser();
  const { activeWorkspace, activeRoleKey } = useWorkspace();

  const [apiResponse, setApiResponse] = useState<ApiResponseData | null>(null);
  const [httpStatus, setHttpStatus] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [clientError, setClientError] = useState<string | null>(null);

  const apiBaseUrl = (process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:5001').replace(/\/+$/, '');

  async function handleVerifyApi() {
    setLoading(true);
    setClientError(null);
    setApiResponse(null);
    setHttpStatus(null);

    try {
      const token = await getToken();
      if (!token) {
        throw new Error('No active Clerk session token found. Please sign in again.');
      }

      const headers: Record<string, string> = {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      };

      if (activeRoleKey) {
        headers['X-Active-Role'] = activeRoleKey;
      }

      const res = await fetch(`${apiBaseUrl}/api/v1/auth/protected`, {
        method: 'GET',
        headers,
      });

      setHttpStatus(res.status);
      const data = (await res.json()) as ApiResponseData;
      setApiResponse(data);
    } catch (err) {
      setClientError(err instanceof Error ? err.message : 'Unknown network or API error');
    } finally {
      setLoading(false);
    }
  }

  if (!isLoaded) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F8FAFC] p-6">
        <div className="text-[#2563EB] font-semibold animate-pulse flex items-center gap-2">
          <span className="w-2.5 h-2.5 rounded-full bg-[#2563EB]" />
          Verifying authenticated session...
        </div>
      </div>
    );
  }

  return (
    <AppShell>
      <div className="max-w-5xl mx-auto space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 mb-2">
              <Badge variant="lime" dot>
                Gateway Verification
              </Badge>
              <span className="text-xs text-[#64748B] font-mono">
                X-Active-Role: {activeRoleKey || 'none'}
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[#102A43] tracking-tight">
              Backend Integration Gateway
            </h1>
            <p className="mt-1 text-xs sm:text-sm text-[#172B4D]">
              Live diagnostic utility testing token transport and workspace scope headers against the Express backend.
            </p>
          </div>

          <Button href="/workspace" variant="primary" size="sm">
            Go to Active Workspace →
          </Button>
        </div>

        {/* User Identity Summary Card */}
        <Card variant="base" padding="lg" rounded="card" className="space-y-5">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-[#102A43]">Clerk & Scope Identity</h2>
            <Badge variant="neutral">
              {isSignedIn ? 'Active Session' : 'Signed Out'}
            </Badge>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs sm:text-sm">
            <div className="p-4 bg-[#F8FAFC] rounded-[18px] border border-[#E2E8F0]">
              <span className="block text-[11px] font-semibold uppercase text-[#64748B] tracking-wider">
                Clerk User ID
              </span>
              <code className="text-xs text-[#2563EB] font-mono break-all font-medium">
                {clerkUser?.id || 'N/A'}
              </code>
            </div>

            <div className="p-4 bg-[#F8FAFC] rounded-[18px] border border-[#E2E8F0]">
              <span className="block text-[11px] font-semibold uppercase text-[#64748B] tracking-wider">
                Primary Email
              </span>
              <span className="text-sm font-medium text-[#102A43]">
                {clerkUser?.primaryEmailAddress?.emailAddress || 'N/A'}
              </span>
            </div>

            <div className="p-4 bg-[#F8FAFC] rounded-[18px] border border-[#E2E8F0]">
              <span className="block text-[11px] font-semibold uppercase text-[#64748B] tracking-wider">
                Resolved Workspace Role
              </span>
              <span className="text-sm font-semibold text-[#2563EB]">
                {activeWorkspace?.roleName || 'Unassigned'}
              </span>
            </div>

            <div className="p-4 bg-[#F8FAFC] rounded-[18px] border border-[#E2E8F0]">
              <span className="block text-[11px] font-semibold uppercase text-[#64748B] tracking-wider">
                Backend API Target
              </span>
              <code className="text-xs text-[#172B4D] font-mono">{apiBaseUrl}</code>
            </div>
          </div>
        </Card>

        {/* Backend API Verification Card */}
        <Card variant="base" padding="lg" rounded="card" className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <h2 className="text-base font-bold text-[#102A43]">
                Protected Backend Gateway Probe
              </h2>
              <p className="text-xs sm:text-sm text-[#172B4D] mt-1 max-w-xl">
                Validates JWT Bearer authentication against Express backend endpoint{' '}
                <code className="text-xs bg-[#EFF6FF] text-[#2563EB] px-1.5 py-0.5 rounded-md font-mono">
                  GET /api/v1/auth/protected
                </code>{' '}
                passing the active workspace role header.
              </p>
            </div>
            <Button
              onClick={handleVerifyApi}
              disabled={loading}
              variant="primary"
              size="md"
              arrowIcon
            >
              {loading ? 'Probing...' : 'Test Protected API'}
            </Button>
          </div>

          {/* Client Error Display */}
          {clientError && (
            <div className="p-4 bg-red-50 border border-red-200 rounded-[18px] text-xs text-red-800">
              <strong>Error:</strong> {clientError}
            </div>
          )}

          {/* Response Payload Viewer */}
          {apiResponse && (
            <div className="mt-4 space-y-2">
              <div className="flex items-center justify-between text-xs font-medium text-[#172B4D]">
                <span>
                  Response Status:{' '}
                  <strong className={httpStatus === 200 ? 'text-emerald-700 font-bold' : 'text-red-700'}>
                    HTTP {httpStatus}
                  </strong>
                </span>
                {apiResponse.meta?.requestId && (
                  <span>
                    Request ID: <code className="text-[#2563EB] font-mono">{apiResponse.meta.requestId}</code>
                  </span>
                )}
              </div>
              <pre className="p-4 bg-[#1D4ED8] text-emerald-300 rounded-[18px] text-xs font-mono overflow-x-auto border border-emerald-950">
                {JSON.stringify(apiResponse, null, 2)}
              </pre>
            </div>
          )}
        </Card>
      </div>
    </AppShell>
  );
}
