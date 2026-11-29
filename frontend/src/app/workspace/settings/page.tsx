'use client';

import React, { useState, useEffect } from 'react';
import { AppShell } from '../../../components/shell/AppShell';
import { usePermissions } from '../../../hooks/usePermissions';
import { adminApi } from '../../../lib/admin-api';
import { Card } from '../../../design-system/Card';
import { Badge } from '../../../design-system/Badge';
import { Button } from '../../../design-system/Button';
import { APP_NAME, APP_TAGLINE, API_BASE_URL } from '../../../config/site';

interface HealthData {
  appName: string;
  environment: string;
  status: string;
  uptimeSeconds: number;
  timestamp: string;
  services: {
    process: { status: string };
    database: { status: string; readyState: number };
  };
}

export default function PlatformSettingsPage() {
  const { isSuperAdmin } = usePermissions();

  const [health, setHealth] = useState<HealthData | null>(null);
  const [isLoadingHealth, setIsLoadingHealth] = useState(true);
  const [healthError, setHealthError] = useState<string | null>(null);

  useEffect(() => {
    async function loadHealth() {
      setIsLoadingHealth(true);
      setHealthError(null);
      try {
        const data = await adminApi.getHealth();
        setHealth(data);
      } catch (err) {
        setHealthError(err instanceof Error ? err.message : 'Unable to connect to health endpoint.');
      } finally {
        setIsLoadingHealth(false);
      }
    }
    void loadHealth();
  }, []);

  if (!isSuperAdmin) {
    return (
      <AppShell>
        <Card variant="base" padding="lg" rounded="card" className="text-center py-12 space-y-4">
          <span className="text-4xl block">🛡️</span>
          <h2 className="text-xl font-bold text-[#102A43]">Super Admin Restricted Area</h2>
          <p className="text-xs text-[#64748B] max-w-md mx-auto">
            Viewing platform configuration and system health parameters requires an active Super Admin role with platform_all scope.
          </p>
          <div className="pt-2">
            <Button href="/workspace" variant="primary" size="sm">
              Return to Workspace
            </Button>
          </div>
        </Card>
      </AppShell>
    );
  }

  const formatUptime = (seconds: number) => {
    const d = Math.floor(seconds / 86400);
    const h = Math.floor((seconds % 86400) / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    const s = seconds % 60;
    return `${d > 0 ? `${d}d ` : ''}${h > 0 ? `${h}h ` : ''}${m}m ${s}s`;
  };

  return (
    <AppShell>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 mb-1.5">
              <Badge variant="navy">System Configuration</Badge>
              <span className="text-xs text-[#64748B] font-mono">Scope: platform_all</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[#102A43] tracking-tight">
              Platform Settings & System Status
            </h1>
            <p className="text-xs sm:text-sm text-[#172B4D]">
              Inspect global environment parameters, operational policies, and underlying service connectivity.
            </p>
          </div>
        </div>

        {/* Live System Health */}
        <Card variant="base" padding="lg" rounded="card" className="space-y-4">
          <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
            <h2 className="text-sm font-bold text-[#102A43] uppercase tracking-wider">
              Live Infrastructure & Health Telemetry
            </h2>
            <span
              className={`text-xs font-bold px-2.5 py-0.5 rounded-full capitalize ${
                health?.status === 'operational'
                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                  : 'bg-amber-50 text-amber-700 border border-amber-200'
              }`}
            >
              {health?.status || 'Unknown'}
            </span>
          </div>

          {isLoadingHealth ? (
            <div className="py-6 text-center text-xs text-[#64748B]">
              <div className="w-6 h-6 border-2 border-[#2563EB] border-t-transparent rounded-full animate-spin mx-auto mb-2" />
              Checking service health...
            </div>
          ) : healthError ? (
            <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 text-xs rounded-lg">
              ⚠️ {healthError}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
              <div className="p-3 bg-[#F8FAFC] rounded-xl border border-[#E2E8F0]">
                <span className="text-[10px] uppercase font-bold text-[#64748B] block">Database Status</span>
                <span className="text-sm font-bold text-emerald-700 mt-0.5 block capitalize">
                  {health?.services.database.status} (ReadyState: {health?.services.database.readyState})
                </span>
              </div>
              <div className="p-3 bg-[#F8FAFC] rounded-xl border border-[#E2E8F0]">
                <span className="text-[10px] uppercase font-bold text-[#64748B] block">API Service Uptime</span>
                <span className="text-sm font-bold text-[#2563EB] mt-0.5 block">
                  {health ? formatUptime(health.uptimeSeconds) : '—'}
                </span>
              </div>
              <div className="p-3 bg-[#F8FAFC] rounded-xl border border-[#E2E8F0]">
                <span className="text-[10px] uppercase font-bold text-[#64748B] block">Server Timestamp</span>
                <span className="text-xs font-mono text-[#102A43] mt-1 block">
                  {health?.timestamp ? new Date(health.timestamp).toLocaleTimeString() : '—'}
                </span>
              </div>
            </div>
          )}
        </Card>

        {/* Global Configuration Parameters */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <Card variant="base" padding="lg" rounded="card" className="space-y-4">
            <h3 className="text-sm font-bold text-[#102A43] uppercase tracking-wider border-b border-[#E2E8F0] pb-3">
              Application Identity & Environment
            </h3>

            <div className="space-y-3 text-xs">
              <div className="flex items-center justify-between py-1.5 border-b border-[#E2E8F0]/50">
                <span className="text-[#64748B]">Application Name</span>
                <span className="font-bold text-[#102A43]">{APP_NAME}</span>
              </div>
              <div className="flex items-center justify-between py-1.5 border-b border-[#E2E8F0]/50">
                <span className="text-[#64748B]">Tagline</span>
                <span className="font-semibold text-[#102A43]">{APP_TAGLINE}</span>
              </div>
              <div className="flex items-center justify-between py-1.5 border-b border-[#E2E8F0]/50">
                <span className="text-[#64748B]">API Base Endpoint</span>
                <code className="font-mono text-[11px] text-[#2563EB]">{API_BASE_URL}</code>
              </div>
              <div className="flex items-center justify-between py-1.5 border-b border-[#E2E8F0]/50">
                <span className="text-[#64748B]">Active Environment</span>
                <span className="font-mono text-xs uppercase px-2 py-0.5 rounded bg-blue-50 text-[#2563EB] font-bold">
                  {health?.environment || 'staging'}
                </span>
              </div>
              <div className="flex items-center justify-between py-1.5">
                <span className="text-[#64748B]">Currency & Denomination</span>
                <span className="font-semibold text-[#102A43]">INR (Paise / Minor Units)</span>
              </div>
            </div>
          </Card>

          <Card variant="base" padding="lg" rounded="card" className="space-y-4">
            <h3 className="text-sm font-bold text-[#102A43] uppercase tracking-wider border-b border-[#E2E8F0] pb-3">
              Access Control & Scope Hierarchy
            </h3>

            <div className="space-y-3 text-xs">
              <div className="flex items-center justify-between py-1.5 border-b border-[#E2E8F0]/50">
                <span className="text-[#64748B]">Supported System Roles</span>
                <span className="font-bold text-[#102A43]">5 Canonical Roles</span>
              </div>
              <div className="flex items-center justify-between py-1.5 border-b border-[#E2E8F0]/50">
                <span className="text-[#64748B]">Authority Scopes</span>
                <span className="font-semibold text-[#102A43]">platform_all, assigned_city, owned_property, assigned_property, own_record</span>
              </div>
              <div className="flex items-center justify-between py-1.5 border-b border-[#E2E8F0]/50">
                <span className="text-[#64748B]">Multi-Role Isolation</span>
                <span className="font-bold text-emerald-700">Strict (No silent permission merge)</span>
              </div>
              <div className="flex items-center justify-between py-1.5">
                <span className="text-[#64748B]">Authentication Provider</span>
                <span className="font-semibold text-[#102A43]">Clerk with JWT Verification</span>
              </div>
            </div>
          </Card>
        </div>

        {/* Configuration Notice */}
        <Card variant="tint" padding="md" rounded="card" className="space-y-2">
          <h4 className="text-xs font-bold text-[#102A43] uppercase tracking-wider">
            Configuration Management Policy (SRS §11)
          </h4>
          <p className="text-xs text-[#64748B] leading-relaxed">
            In compliance with security standards, secrets, API keys, database connection strings, and storage credentials
            cannot be altered from the web interface. To update platform parameters or credentials, modify the environment
            variables in your staging deployment configuration and restart the service containers.
          </p>
        </Card>
      </div>
    </AppShell>
  );
}
