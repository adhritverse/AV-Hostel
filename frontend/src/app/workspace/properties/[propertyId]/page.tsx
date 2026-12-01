'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useAuth } from '@clerk/nextjs';
import { usePermissions } from '@/hooks/usePermissions';
import { propertyApi } from '@/lib/property-api';
import { Property, PropertyVerificationStatus, PropertyMedia, PropertyVerificationHistoryItem } from '@/types/property';
import { Card } from '@/design-system/Card';
import { Badge } from '@/design-system/Badge';
import { Button } from '@/design-system/Button';
import { formatDate } from '@/lib/format';

export default function PropertyDetailPage() {
  const params = useParams();
  const router = useRouter();
  const { getToken } = useAuth();
  const { isOwner, isSuperAdmin, activeRole } = usePermissions();

  const propertyId = params.propertyId as string;

  const [property, setProperty] = useState<Property | null>(null);
  const [readiness, setReadiness] = useState<any | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isPublishing, setIsPublishing] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const loadPropertyData = useCallback(async () => {
    if (!propertyId) return;
    setIsLoading(true);
    setError(null);
    try {
      const token = await getToken();
      if (!token) throw new Error('Authentication session token is required.');

      const [propData, readyData] = await Promise.all([
        propertyApi.getProperty(token, propertyId, activeRole || undefined),
        isOwner || isSuperAdmin
          ? propertyApi.getReadiness(token, propertyId, activeRole || undefined).catch(() => null)
          : Promise.resolve(null),
      ]);

      setProperty(propData);
      setReadiness(readyData);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to retrieve property details.');
    } finally {
      setIsLoading(false);
    }
  }, [propertyId, getToken, activeRole, isOwner, isSuperAdmin]);

  useEffect(() => {
    loadPropertyData();
  }, [loadPropertyData]);

  const handleSubmitForVerification = async () => {
    if (!propertyId) return;
    setIsSubmitting(true);
    setError(null);
    setSuccessMessage(null);
    try {
      const token = await getToken();
      if (!token) throw new Error('Authentication required.');
      const updated = await propertyApi.submitProperty(token, propertyId, activeRole || undefined);
      setProperty(updated.property);
      setSuccessMessage('Property successfully submitted for platform verification.');
      await loadPropertyData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to submit property for verification.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handlePublish = async () => {
    if (!propertyId) return;
    setIsPublishing(true);
    setError(null);
    setSuccessMessage(null);
    try {
      const token = await getToken();
      if (!token) throw new Error('Authentication required.');
      await propertyApi.publishProperty(token, propertyId, activeRole || undefined);
      setSuccessMessage('Property published successfully to the student accommodation marketplace!');
      await loadPropertyData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to publish property.');
    } finally {
      setIsPublishing(false);
    }
  };

  const handleDeleteProperty = async () => {
    if (!propertyId) return;
    setIsDeleting(true);
    setError(null);
    setSuccessMessage(null);
    try {
      const token = await getToken();
      if (!token) throw new Error('Authentication required.');
      await propertyApi.deleteProperty(token, propertyId, activeRole || undefined);
      setShowDeleteModal(false);
      router.push('/workspace/properties');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete property.');
      setShowDeleteModal(false);
    } finally {
      setIsDeleting(false);
    }
  };

  const getVerificationBadge = (status: PropertyVerificationStatus) => {
    switch (status) {
      case 'verified':
        return <Badge variant="lime" dot>Verified & Approved</Badge>;
      case 'submitted':
        return <Badge variant="brand" dot>Under Review</Badge>;
      case 'changes_requested':
        return <Badge variant="neutral" dot>Changes Requested</Badge>;
      case 'rejected':
        return <Badge variant="forest" dot>Rejected</Badge>;
      case 'unverified':
      default:
        return <Badge variant="outline" dot>Unverified Draft</Badge>;
    }
  };

  if (isLoading) {
    return (
      <>
        <div className="space-y-6 max-w-6xl mx-auto py-8">
          <div className="h-8 w-64 bg-slate-100 rounded-lg animate-pulse" />
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="md:col-span-2 h-96 bg-slate-100 rounded-xl animate-pulse" />
            <div className="h-96 bg-slate-100 rounded-xl animate-pulse" />
          </div>
        </div>
      </>
    );
  }

  if (error && !property) {
    return (
      <>
        <div className="max-w-4xl mx-auto py-12">
          <Card variant="base" padding="lg" rounded="card" className="border-red-200 bg-red-50/40 text-center space-y-4">
            <h2 className="text-xl font-bold text-red-900">Property Not Found or Inaccessible</h2>
            <p className="text-sm text-red-700">{error}</p>
            <Button href="/workspace/properties" variant="secondary" size="sm">
              Back to Properties
            </Button>
          </Card>
        </div>
      </>
    );
  }

  if (!property) return null;

  const canResubmit =
    isOwner && (property.verificationStatus === 'unverified' || property.verificationStatus === 'changes_requested' || property.verificationStatus === 'rejected');

  const canPublishListing =
    (isOwner || isSuperAdmin) && property.verificationStatus === 'verified' && property.status !== 'active';

  return (
    <>
      <div className="space-y-6 max-w-6xl mx-auto pb-12 font-sans">
        {/* Header Navigation & Actions */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-slate-200 pb-5">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Button href="/workspace/properties" variant="secondary" size="sm">
                ← Properties
              </Button>
              {getVerificationBadge(property.verificationStatus)}
              <span className="text-xs font-mono text-slate-500 uppercase tracking-wider bg-slate-100 px-2 py-0.5 rounded">
                {property.propertyType} • {property.genderCategory}
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[#102A43] tracking-tight">{property.name}</h1>
            <p className="text-xs sm:text-sm text-slate-500">
              {property.address}, {property.locality}, {property.city}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {(isOwner || isSuperAdmin) && (
              <>
                <Button href={`/workspace/properties/${property.id}/edit`} variant="secondary" size="sm">
                  Edit Details & Media
                </Button>
                <button
                  type="button"
                  onClick={() => setShowDeleteModal(true)}
                  className="text-xs font-semibold px-3 py-1.5 rounded-full text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 transition-colors cursor-pointer"
                >
                  Delete Property
                </button>
              </>
            )}
            <Button href={`/workspace/properties/${property.id}/inventory`} variant="secondary" size="sm">
              Manage Inventory
            </Button>
            {canResubmit && (
              <Button
                variant="primary"
                size="sm"
                onClick={handleSubmitForVerification}
                disabled={isSubmitting}
                arrowIcon
              >
                {isSubmitting ? 'Submitting...' : property.verificationStatus === 'unverified' ? 'Submit for Verification' : 'Resubmit for Verification'}
              </Button>
            )}
            {canPublishListing && (
              <Button
                variant="primary"
                size="sm"
                onClick={handlePublish}
                disabled={isPublishing}
                arrowIcon
              >
                {isPublishing ? 'Publishing...' : 'Publish Listing'}
              </Button>
            )}
          </div>
        </div>

        {/* Feedback Alerts */}
        {successMessage && (
          <div className="p-4 rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-900 text-sm font-medium">
            {successMessage}
          </div>
        )}
        {error && (
          <div className="p-4 rounded-xl border border-red-200 bg-red-50 text-red-900 text-sm font-medium">
            {error}
          </div>
        )}

        {/* Verification Status & Reviewer Feedback Card */}
        {property.verificationDecision && (
          <Card
            variant="base"
            padding="md"
            rounded="card"
            className={
              property.verificationDecision.decision === 'approve'
                ? 'border-emerald-200 bg-emerald-50/40'
                : property.verificationDecision.decision === 'request_changes'
                ? 'border-amber-200 bg-amber-50/40'
                : 'border-rose-200 bg-rose-50/40'
            }
          >
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-600">
                  Official Verification Review Decision
                </span>
                <span className="text-xs text-slate-500 font-mono">
                  {formatDate(property.verificationDecision.decidedAt)}
                </span>
              </div>
              <p className="text-sm font-semibold text-slate-900">
                Decision: <span className="uppercase">{property.verificationDecision.decision.replace('_', ' ')}</span>
              </p>
              {property.verificationDecision.reason && (
                <div className="p-3 bg-white/80 rounded-lg border border-slate-200 text-xs text-slate-800">
                  <strong className="block text-[11px] text-slate-500 mb-0.5">Reviewer Notes & Feedback:</strong>
                  {property.verificationDecision.reason}
                </div>
              )}
            </div>
          </Card>
        )}

        {/* Content Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Main Details (Col 1 & 2) */}
          <div className="lg:col-span-2 space-y-6">
            <Card variant="base" padding="lg" rounded="card" className="space-y-5">
              <h2 className="text-base font-bold text-[#102A43]">Property Profile & Specifications</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs sm:text-sm">
                <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200">
                  <span className="block text-[11px] font-semibold uppercase text-slate-500 tracking-wider">Property Slug</span>
                  <span className="font-mono text-xs font-bold text-slate-800 mt-1 block">{property.slug}</span>
                </div>
                <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200">
                  <span className="block text-[11px] font-semibold uppercase text-slate-500 tracking-wider">Status</span>
                  <span className="font-bold text-slate-800 mt-1 block uppercase">{property.status}</span>
                </div>
                <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 sm:col-span-2">
                  <span className="block text-[11px] font-semibold uppercase text-slate-500 tracking-wider">Description</span>
                  <p className="text-xs text-slate-700 mt-1 whitespace-pre-wrap leading-relaxed">
                    {property.description || 'No description provided.'}
                  </p>
                </div>
              </div>

              {/* Amenities */}
              <div className="space-y-2 pt-2 border-t border-slate-100">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">Facilities & Amenities</h3>
                {property.amenities.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5">
                    {property.amenities.map((a: string, i: number) => (
                      <span key={i} className="text-xs px-2.5 py-1 bg-slate-100 text-slate-700 rounded-md font-medium border border-slate-200">
                        {a}
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-slate-500 italic">No amenities specified.</p>
                )}
              </div>

              {/* Rules */}
              <div className="space-y-2 pt-2 border-t border-slate-100">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">Hostel Rules & Policies</h3>
                {property.rules.length > 0 ? (
                  <ul className="list-disc pl-5 text-xs text-slate-700 space-y-1">
                    {property.rules.map((r: string, i: number) => (
                      <li key={i}>{r}</li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-xs text-slate-500 italic">No rules specified.</p>
                )}
              </div>
            </Card>

            {/* Media Gallery Preview */}
            <Card variant="base" padding="lg" rounded="card" className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-[#102A43]">Uploaded Media ({property.media.length})</h2>
                {(isOwner || isSuperAdmin) && (
                  <Button href={`/workspace/properties/${property.id}/edit#media`} variant="secondary" size="sm">
                    Manage Media
                  </Button>
                )}
              </div>
              {property.media.length > 0 ? (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {property.media.map((m: PropertyMedia) => (
                    <div key={m.id || m.assetId} className="relative rounded-lg overflow-hidden border border-slate-200 group bg-slate-50 aspect-video flex items-center justify-center">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={`https://res.cloudinary.com/rbxeal7i/image/upload/c_fill,w_300,h_200,q_auto,f_auto/${m.assetId}`}
                        alt={m.caption || 'Property image'}
                        className="object-cover w-full h-full"
                      />
                      {m.isCover && (
                        <span className="absolute top-1.5 left-1.5 text-[10px] font-bold uppercase bg-emerald-600 text-white px-2 py-0.5 rounded shadow">
                          Cover
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-500 italic">No photos uploaded yet.</p>
              )}
            </Card>
          </div>

          {/* Sidebar & Verification Audit History (Col 3) */}
          <div className="space-y-6">
            {/* Publication Readiness */}
            {readiness && (
              <Card variant="base" padding="md" rounded="card" className="space-y-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">Marketplace Readiness</h3>
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span>Listing Verified:</span>
                    <span className={readiness.isVerified ? 'text-emerald-600 font-bold' : 'text-amber-600 font-bold'}>
                      {readiness.isVerified ? 'Yes' : 'No'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-xs">
                    <span>Ready to Publish:</span>
                    <span className={readiness.isReadyToPublish ? 'text-emerald-600 font-bold' : 'text-rose-600 font-bold'}>
                      {readiness.isReadyToPublish ? 'Eligible' : 'Incomplete'}
                    </span>
                  </div>
                </div>
              </Card>
            )}

            {/* Verification Audit Trail */}
            <Card variant="base" padding="md" rounded="card" className="space-y-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">Verification History Trail</h3>
              {property.verificationHistory && property.verificationHistory.length > 0 ? (
                <div className="space-y-3 border-l-2 border-slate-200 pl-3">
                  {property.verificationHistory.map((h: PropertyVerificationHistoryItem, i: number) => (
                    <div key={i} className="space-y-1 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-slate-800 uppercase tracking-tight">{h.status}</span>
                        <span className="text-[10px] text-slate-400 font-mono">{formatDate(h.occurredAt)}</span>
                      </div>
                      {h.reason && <p className="text-slate-600 text-[11px] italic bg-slate-50 p-1.5 rounded">{h.reason}</p>}
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-500 italic">No historical transitions recorded.</p>
              )}
            </Card>
          </div>
        </div>
      </div>

      {/* Delete Property Confirmation Modal */}
      {showDeleteModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl border border-[#E2E8F0] space-y-4">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
              <h2 className="text-base font-bold text-[#102A43]">Delete Property</h2>
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => setShowDeleteModal(false)}
                className="text-[#64748B] hover:text-[#102A43] font-bold"
              >
                ✕
              </button>
            </div>
            <p className="text-xs text-[#172B4D] leading-relaxed">
              Are you sure you want to delete <span className="font-bold text-[#102A43]">{property.name}</span>?
              This will archive its building/floor/room/bed inventory and permanently remove its exclusively owned Cloudinary media. Properties with active bookings or active residents cannot be deleted.
            </p>
            <div className="flex justify-end gap-2 pt-2 border-t border-[#E2E8F0]">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={isDeleting}
                onClick={() => setShowDeleteModal(false)}
              >
                Cancel
              </Button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => void handleDeleteProperty()}
                className="text-xs font-semibold px-4 py-2 rounded-full bg-rose-600 hover:bg-rose-700 text-white transition-colors disabled:opacity-50 cursor-pointer"
              >
                {isDeleting ? 'Deleting...' : 'Confirm Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
