'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from '@clerk/nextjs';
import { ownerApi } from '../../lib/owner-api';
import { propertyApi } from '../../lib/property-api';
import { OnboardingStateSummary, SanitizedOwnerProfile } from '../../types/owner';
import { Property } from '../../types/property';
import { Card } from '../../design-system/Card';
import { Badge } from '../../design-system/Badge';
import { Button } from '../../design-system/Button';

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
        <div className="flex items-center justify-between border-b border-slate-200 pb-3">
          <h2 className="text-lg font-bold text-[#0B1F3A]">Hostel Owner Command Overview</h2>
          <span className="text-xs text-slate-500">Loading portfolio metrics...</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 animate-pulse">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 bg-slate-100 rounded-xl border border-slate-200" />
          ))}
        </div>
      </div>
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
  const kycStatus = onboarding?.verificationStatus || profile?.verificationStatus || 'uninitialized';

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-slate-200 pb-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <Badge variant={kycStatus === 'verified' ? 'lime' : 'neutral'} dot>
              KYC Status: {kycStatus.toUpperCase()}
            </Badge>
            <span className="text-xs text-slate-500 font-mono">
              Business Entity: {profile?.businessName || 'Profile Setup Incomplete'}
            </span>
          </div>
          <h2 className="text-xl font-bold text-[#0B1F3A]">Hostel Portfolio & Onboarding Hub</h2>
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
        <Card variant="base" padding="md" rounded="card" className="border-amber-200 bg-amber-50/40">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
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
        </Card>
      )}

      {/* KPI Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Total Properties */}
        <Card variant="base" padding="md" rounded="card" className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">Total Hostels</span>
            <span className="w-2.5 h-2.5 rounded-full bg-blue-500" />
          </div>
          <div className="flex items-baseline justify-between">
            <span className="text-2xl font-black text-[#0B1F3A]">{totalProps}</span>
            <span className="text-xs text-emerald-600 font-semibold">{verifiedProps} Verified</span>
          </div>
          <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs">
            <span className="text-slate-500">Published Active:</span>
            <span className="font-semibold text-slate-800">
              {properties.filter((p) => p.status === 'active').length}
            </span>
          </div>
        </Card>

        {/* Verification Pipeline */}
        <Card variant="base" padding="md" rounded="card" className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">Under Review</span>
            <span className="w-2.5 h-2.5 rounded-full bg-indigo-500" />
          </div>
          <div className="flex items-baseline justify-between">
            <span className="text-2xl font-black text-[#0B1F3A]">{submittedProps}</span>
            <span className="text-xs text-slate-500">Submitted</span>
          </div>
          <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs">
            <span className="text-slate-500">Unsubmitted Drafts:</span>
            <span className="font-semibold text-slate-800">{draftProps}</span>
          </div>
        </Card>

        {/* Action Required */}
        <Card variant="base" padding="md" rounded="card" className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">Action Required</span>
            <span className="w-2.5 h-2.5 rounded-full bg-rose-500" />
          </div>
          <div className="flex items-baseline justify-between">
            <span className="text-2xl font-black text-[#0B1F3A]">{rejectedProps}</span>
            <span className="text-xs text-rose-600 font-semibold">Changes / Rejected</span>
          </div>
          <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs">
            <span className="text-slate-500">Corrections:</span>
            <span className="font-semibold text-blue-700">Resubmission allowed</span>
          </div>
        </Card>

        {/* KYC Compliance */}
        <Card variant="base" padding="md" rounded="card" className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">KYC Compliance</span>
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
          </div>
          <div className="flex items-baseline justify-between">
            <span className="text-base font-black text-[#0B1F3A] uppercase tracking-tight">{kycStatus}</span>
            <span className="text-xs text-slate-500">{profile?.documentRefs?.length || 0} docs attached</span>
          </div>
          <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs">
            <span className="text-slate-500">Next Step:</span>
            <span className="font-semibold text-emerald-700">
              {kycStatus === 'verified' ? 'Fully Compliant' : 'Awaiting Audit'}
            </span>
          </div>
        </Card>
      </div>
    </div>
  );
}
