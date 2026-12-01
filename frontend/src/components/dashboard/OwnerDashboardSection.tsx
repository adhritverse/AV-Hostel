'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from '@clerk/nextjs';
import { ownerApi } from '../../lib/owner-api';
import { propertyApi } from '../../lib/property-api';
import { OnboardingStateSummary, SanitizedOwnerProfile } from '../../types/owner';
import { Property } from '../../types/property';
import { DashboardStatCard } from '../../design-system/DashboardStatCard';
import { Badge } from '../../design-system/Badge';
import { Button } from '../../design-system/Button';
import { Card } from '../../design-system/Card';

export function OwnerDashboardSection() {
  const { getToken } = useAuth();
  const [profile, setProfile] = useState<SanitizedOwnerProfile | null>(null);
  const [onboarding, setOnboarding] = useState<OnboardingStateSummary | null>(null);
  const [properties, setProperties] = useState<Property[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchOwnerData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const token = (await getToken()) || '';

      const [profRes, onbRes, propsRes] = await Promise.allSettled([
        ownerApi.getProfile(token),
        ownerApi.getOnboardingStatus(token),
        propertyApi.listProperties(token),
      ]);

      if (profRes.status === 'fulfilled') setProfile(profRes.value);
      if (onbRes.status === 'fulfilled') setOnboarding(onbRes.value);
      if (propsRes.status === 'fulfilled') setProperties(propsRes.value || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load owner telemetry.');
    } finally {
      setLoading(false);
    }
  }, [getToken]);

  useEffect(() => {
    fetchOwnerData();
  }, [fetchOwnerData]);

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between border-b border-slate-200/80 pb-3">
          <h2 className="text-lg font-bold text-slate-900">Hostel Owner Command Overview</h2>
          <span className="text-xs text-slate-500 font-medium">Loading portfolio metrics...</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 animate-pulse">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 bg-slate-100 rounded-xl border border-slate-200/80" />
          ))}
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <Card variant="base" padding="md" rounded="card" className="border-rose-200 bg-rose-50/50">
        <div className="flex items-center justify-between">
          <div className="space-y-1">
            <h3 className="text-sm font-bold text-rose-900">Telemetry Error</h3>
            <p className="text-xs text-rose-700">{error}</p>
          </div>
          <Button variant="secondary" size="sm" onClick={fetchOwnerData}>
            Retry
          </Button>
        </div>
      </Card>
    );
  }

  // Calculate property verification metrics
  const totalProps = properties.length;
  const verifiedProps = properties.filter((p) => p.verificationStatus === 'verified').length;
  const submittedProps = properties.filter((p) => p.verificationStatus === 'submitted').length;
  const draftProps = properties.filter((p) => p.verificationStatus === 'unverified').length;
  const rejectedProps = properties.filter(
    (p) => p.verificationStatus === 'rejected' || p.verificationStatus === 'changes_requested'
  ).length;

  const isKycComplete = onboarding?.hasDocuments && onboarding?.profileComplete;
  const kycStatus =
    onboarding?.verificationStatus || profile?.verificationStatus || 'uninitialized';

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-slate-200/80 pb-4">
        <div>
          <div className="flex items-center gap-2 mb-1.5">
            <Badge variant={kycStatus === 'verified' ? 'lime' : 'neutral'} dot>
              KYC Status: {kycStatus.toUpperCase()}
            </Badge>
            <span className="text-xs text-slate-600 font-mono bg-slate-100 px-2 py-0.5 rounded border border-slate-200">
              Entity: {profile?.businessName || 'Setup Incomplete'}
            </span>
          </div>
          <h2 className="text-xl font-bold tracking-tight text-slate-900">
            Hostel Portfolio & Onboarding Hub
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Real-time compliance status, hostel verification queues, and publication readiness.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button href="/workspace/properties/new" variant="primary" size="sm" arrowIcon>
            Add New Property
          </Button>
          <Button href="/workspace/owner/profile" variant="secondary" size="sm">
            Edit KYC & Entity
          </Button>
        </div>
      </div>

      {/* Onboarding Checklist Banner if incomplete */}
      {(!isKycComplete || kycStatus !== 'verified') && (
        <div className="bg-amber-50/70 border border-amber-200/90 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-2xs">
          <div className="space-y-1">
            <h3 className="text-sm font-bold text-amber-900">Commercial Onboarding Checklist</h3>
            <p className="text-xs text-amber-800">
              {!onboarding?.profileComplete
                ? 'Step 1: Complete your business name and commercial contact address.'
                : !onboarding?.hasDocuments
                ? 'Step 2: Upload mandatory ownership deed / lease contract or business registration certificate.'
                : kycStatus === 'pending'
                ? 'Step 3: Your KYC documents have been submitted and are pending municipal review.'
                : 'Action Required: Your KYC review requires resubmission or update.'}
            </p>
          </div>
          <Button href="/workspace/owner/profile" variant="secondary" size="sm" arrowIcon>
            Complete Verification
          </Button>
        </div>
      )}

      {/* KPI Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <DashboardStatCard
          label="Total Hostels"
          value={totalProps}
          subValue={`${verifiedProps} Verified`}
          badge={{ text: 'Portfolio', variant: 'blue' }}
          footerLabel="Published Active:"
          footerValue={properties.filter((p) => p.status === 'active').length}
          footerHighlight="text-emerald-700"
        />

        <DashboardStatCard
          label="Under Review"
          value={submittedProps}
          subValue="Submitted"
          badge={{ text: 'Pipeline', variant: 'amber' }}
          footerLabel="Unsubmitted Drafts:"
          footerValue={draftProps}
          footerHighlight="text-slate-800"
        />

        <DashboardStatCard
          label="Action Required"
          value={rejectedProps}
          subValue="Attention Needed"
          badge={{ text: 'Compliance', variant: 'rose' }}
          footerLabel="Corrections:"
          footerValue="Resubmission allowed"
          footerHighlight="text-[#2563EB]"
        />

        <DashboardStatCard
          label="KYC Compliance"
          value={kycStatus.toUpperCase()}
          subValue={`${profile?.documentRefs?.length || 0} docs`}
          badge={{ text: 'Identity', variant: kycStatus === 'verified' ? 'emerald' : 'slate' }}
          footerLabel="Next Step:"
          footerValue={kycStatus === 'verified' ? 'Fully Compliant' : 'Awaiting Audit'}
          footerHighlight={kycStatus === 'verified' ? 'text-emerald-700' : 'text-amber-700'}
        />
      </div>

      {/* Workflow Navigation */}
      <div className="space-y-3">
        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600">
          Portfolio Workflows
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white p-5 rounded-xl border border-slate-200/80 shadow-[0_4px_20px_rgb(0,0,0,0.02)] flex items-center justify-between">
            <div>
              <span className="block text-xs font-semibold text-slate-700">Inventory & Beds</span>
              <span className="text-xl font-extrabold text-slate-900 mt-0.5 block">Hierarchy</span>
            </div>
            <Button href="/workspace/properties" variant="secondary" size="sm" arrowIcon>
              Manage
            </Button>
          </div>

          <div className="bg-white p-5 rounded-xl border border-slate-200/80 shadow-[0_4px_20px_rgb(0,0,0,0.02)] flex items-center justify-between">
            <div>
              <span className="block text-xs font-semibold text-slate-700">Wardens & Staff</span>
              <span className="text-xl font-extrabold text-slate-900 mt-0.5 block">Delegation</span>
            </div>
            <Button href="/workspace/staff" variant="secondary" size="sm" arrowIcon>
              Assign
            </Button>
          </div>

          <div className="bg-white p-5 rounded-xl border border-slate-200/80 shadow-[0_4px_20px_rgb(0,0,0,0.02)] flex items-center justify-between">
            <div>
              <span className="block text-xs font-semibold text-slate-700">Inbound Bookings</span>
              <span className="text-xl font-extrabold text-slate-900 mt-0.5 block">Pipeline</span>
            </div>
            <Button href="/workspace/bookings" variant="secondary" size="sm" arrowIcon>
              Bookings
            </Button>
          </div>

          <div className="bg-white p-5 rounded-xl border border-slate-200/80 shadow-[0_4px_20px_rgb(0,0,0,0.02)] flex items-center justify-between">
            <div>
              <span className="block text-xs font-semibold text-slate-700">Tenants & Allocations</span>
              <span className="text-xl font-extrabold text-slate-900 mt-0.5 block">Residents</span>
            </div>
            <Button href="/workspace/tenants" variant="secondary" size="sm" arrowIcon>
              Tenants
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
