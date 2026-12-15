'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from '@clerk/nextjs';
import { usePermissions } from '../../../hooks/usePermissions';
import { propertyApi } from '../../../lib/property-api';
import { Property, PropertyVerificationStatus, PropertyStatus } from '../../../types/property';
import { Card } from '../../../design-system/Card';
import { Badge } from '../../../design-system/Badge';
import { Button } from '../../../design-system/Button';

export default function PropertiesListPage() {
  const { getToken } = useAuth();
  const { isOwner, isPlatformManager, isSuperAdmin, activeRole } = usePermissions();
  const canViewProperties = isOwner || isPlatformManager || isSuperAdmin;
  const canDeleteProperties = isOwner || isSuperAdmin;

  const [properties, setProperties] = useState<Property[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [actionInProgressId, setActionInProgressId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Property | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');

  const loadProperties = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const token = await getToken();
      if (!token) throw new Error('Authentication session token is required.');

      const list = await propertyApi.listProperties(token, undefined, activeRole || undefined);
      setProperties(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to retrieve properties.');
    } finally {
      setIsLoading(false);
    }
  }, [getToken, activeRole]);

  useEffect(() => {
    let ignore = false;
    queueMicrotask(() => {
      if (ignore) return;
      if (canViewProperties) {
        void loadProperties();
      } else {
        setIsLoading(false);
      }
    });
    return () => {
      ignore = true;
    };
  }, [canViewProperties, loadProperties]);

  const handleSubmitForVerification = async (propertyId: string) => {
    setActionInProgressId(propertyId);
    setError(null);
    setSuccessMessage(null);
    try {
      const token = await getToken();
      if (!token) throw new Error('Authentication session required.');

      await propertyApi.submitProperty(token, propertyId);
      setSuccessMessage('Property submitted for verification review.');
      await loadProperties();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to submit property.');
    } finally {
      setActionInProgressId(null);
    }
  };

  const handlePublishProperty = async (propertyId: string) => {
    setActionInProgressId(propertyId);
    setError(null);
    setSuccessMessage(null);
    try {
      const token = await getToken();
      if (!token) throw new Error('Authentication session required.');

      await propertyApi.publishProperty(token, propertyId, activeRole || undefined);
      setSuccessMessage('Property published to marketplace successfully.');
      await loadProperties();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to publish property.');
    } finally {
      setActionInProgressId(null);
    }
  };

  const handleDeleteProperty = async () => {
    if (!deleteTarget) return;
    setActionInProgressId(deleteTarget.id);
    setError(null);
    setSuccessMessage(null);
    try {
      const token = await getToken();
      if (!token) throw new Error('Authentication session required.');

      await propertyApi.deleteProperty(token, deleteTarget.id, activeRole || undefined);
      setSuccessMessage(`Property "${deleteTarget.name}" deleted successfully.`);
      setDeleteTarget(null);
      await loadProperties();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete property.');
      setDeleteTarget(null);
    } finally {
      setActionInProgressId(null);
    }
  };

  const filteredProperties = properties.filter((prop) => {
    const matchesSearch =
      prop.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      prop.city.toLowerCase().includes(searchQuery.toLowerCase()) ||
      prop.locality.toLowerCase().includes(searchQuery.toLowerCase());

    const matchesStatus =
      statusFilter === 'all' ||
      prop.verificationStatus === statusFilter ||
      prop.status === statusFilter;

    return matchesSearch && matchesStatus;
  });

  const getVerificationBadge = (vStatus: PropertyVerificationStatus) => {
    switch (vStatus) {
      case 'verified':
        return <Badge variant="forest">Verified</Badge>;
      case 'submitted':
      case 'under_review':
        return <Badge variant="lime">Under Review</Badge>;
      case 'changes_requested':
        return (
          <span className="text-xs px-2.5 py-0.5 rounded-full uppercase tracking-wider font-semibold bg-amber-100 text-amber-800 border border-amber-300">
            Changes Requested
          </span>
        );
      case 'rejected':
        return (
          <span className="text-xs px-2.5 py-0.5 rounded-full uppercase tracking-wider font-semibold bg-rose-100 text-rose-800 border border-rose-300">
            Rejected
          </span>
        );
      case 'unverified':
      default:
        return <Badge variant="neutral">Draft (Unverified)</Badge>;
    }
  };

  const getLifecycleBadge = (status: PropertyStatus) => {
    switch (status) {
      case 'active':
        return (
          <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200">
            Marketplace Active
          </span>
        );
      case 'inactive':
        return (
          <span className="text-[11px] font-bold text-gray-600 bg-gray-100 px-2 py-0.5 rounded-md">
            Inactive
          </span>
        );
      case 'archived':
        return (
          <span className="text-[11px] font-bold text-rose-700 bg-rose-50 px-2 py-0.5 rounded-md border border-rose-200">
            Archived
          </span>
        );
      case 'draft':
      default:
        return (
          <span className="text-[11px] font-bold text-[#172B4D] bg-[#EFF6FF] px-2 py-0.5 rounded-md">
            Draft Setup
          </span>
        );
    }
  };

  // Metrics computation
  const totalCount = properties.length;
  const verifiedCount = properties.filter((p) => p.verificationStatus === 'verified').length;
  const inReviewCount = properties.filter(
    (p) => p.verificationStatus === 'submitted' || p.verificationStatus === 'under_review'
  ).length;
  const activeCount = properties.filter((p) => p.status === 'active').length;

  return (
    <>
      <div className="space-y-8">
        {/* Header Section */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 mb-2">
              <Badge variant="lime" dot>
                Properties
              </Badge>
              <span className="text-xs text-[#64748B] font-mono">
                Hostel Owner Operations
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[#102A43] tracking-tight">
              My Hostel Properties & Inventories
            </h1>
            <p className="mt-1 text-xs sm:text-sm text-[#172B4D]">
              Manage property listings, room & bed hierarchies, and verification submissions.
            </p>
          </div>

          {isOwner && (
            <div className="flex items-center gap-3">
              <Button href="/workspace/properties/new" variant="primary" size="sm" arrowIcon>
                + Add Property
              </Button>
            </div>
          )}
        </div>

        {/* Feedback Banners */}
        {error && (
          <div className="p-4 bg-rose-50 border border-rose-200 rounded-2xl text-rose-800 text-sm flex items-start justify-between">
            <div>
              <strong className="font-bold">Error: </strong>
              <span>{error}</span>
            </div>
            <button onClick={() => setError(null)} className="text-rose-500 hover:text-rose-700 font-bold ml-3">
              ✕
            </button>
          </div>
        )}

        {successMessage && (
          <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-2xl text-emerald-800 text-sm flex items-start justify-between">
            <div>
              <strong className="font-bold">Success: </strong>
              <span>{successMessage}</span>
            </div>
            <button onClick={() => setSuccessMessage(null)} className="text-emerald-500 hover:text-emerald-700 font-bold ml-3">
              ✕
            </button>
          </div>
        )}

        {!canViewProperties && !isLoading && (
          <Card variant="base" padding="lg">
            <div className="text-center py-8">
              <h3 className="text-base font-bold text-[#102A43]">Access Restricted</h3>
              <p className="text-xs text-[#64748B] mt-1">
                You must switch to an active Hostel Owner, Platform Manager, or Super Admin workspace to view properties.
              </p>
            </div>
          </Card>
        )}

        {canViewProperties && (
          <>
            {/* KPI Cards */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <Card variant="soft" padding="md" rounded="card" className="space-y-1">
                <span className="text-[11px] font-bold uppercase text-[#64748B] tracking-wider">
                  Total Properties
                </span>
                <span className="text-2xl font-black text-[#102A43] block">
                  {totalCount}
                </span>
              </Card>

              <Card variant="soft" padding="md" rounded="card" className="space-y-1">
                <span className="text-[11px] font-bold uppercase text-[#64748B] tracking-wider">
                  In Verification
                </span>
                <span className="text-2xl font-black text-amber-600 block">
                  {inReviewCount}
                </span>
              </Card>

              <Card variant="soft" padding="md" rounded="card" className="space-y-1">
                <span className="text-[11px] font-bold uppercase text-[#64748B] tracking-wider">
                  Verified Properties
                </span>
                <span className="text-2xl font-black text-[#2563EB] block">
                  {verifiedCount}
                </span>
              </Card>

              <Card variant="soft" padding="md" rounded="card" className="space-y-1">
                <span className="text-[11px] font-bold uppercase text-[#64748B] tracking-wider">
                  Live on Marketplace
                </span>
                <span className="text-2xl font-black text-[#2563EB] block">
                  {activeCount}
                </span>
              </Card>
            </div>

            {/* Filters Bar */}
            <div className="flex flex-col sm:flex-row items-center justify-between gap-4 bg-white p-4 rounded-2xl border border-[#E2E8F0]">
              <div className="w-full sm:w-72">
                <input
                  type="text"
                  placeholder="Search by name, locality, or city..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full text-xs px-3.5 py-2 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] focus:bg-white focus:outline-none focus:border-[#2563EB] text-[#102A43]"
                />
              </div>

              <div className="flex items-center gap-2 w-full sm:w-auto">
                <span className="text-xs font-semibold text-[#64748B] shrink-0">Filter:</span>
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="text-xs px-3 py-2 rounded-xl border border-[#E2E8F0] bg-white text-[#102A43]"
                >
                  <option value="all">All Properties</option>
                  <option value="unverified">Draft / Unverified</option>
                  <option value="submitted">Submitted / In Review</option>
                  <option value="changes_requested">Changes Requested</option>
                  <option value="verified">Verified</option>
                  <option value="active">Active Listing</option>
                </select>
              </div>
            </div>

            {/* Properties List */}
            {isLoading ? (
              <div className="p-12 text-center text-xs text-[#64748B]">
                Loading property records...
              </div>
            ) : filteredProperties.length === 0 ? (
              <Card variant="base" padding="xl" className="text-center space-y-4">
                <div className="w-12 h-12 mx-auto rounded-full bg-[#EFF6FF] flex items-center justify-center text-[#2563EB] font-bold text-lg">
                  🏢
                </div>
                <h3 className="text-base font-bold text-[#102A43]">No Properties Found</h3>
                <p className="text-xs text-[#64748B] max-w-sm mx-auto">
                  {searchQuery || statusFilter !== 'all'
                    ? 'No properties match the applied filter criteria.'
                    : 'Start your onboarding by adding your first hostel or PG property.'}
                </p>
                <div>
                  <Button href="/workspace/properties/new" variant="primary" size="sm">
                    + Create Property Draft
                  </Button>
                </div>
              </Card>
            ) : (
              <div className="grid grid-cols-1 gap-6">
                {filteredProperties.map((prop) => {
                  const isActionBusy = actionInProgressId === prop.id;
                  const canSubmit = prop.verificationStatus === 'unverified';
                  const isChangesRequested = prop.verificationStatus === 'changes_requested';
                  const canPublish =
                    prop.verificationStatus === 'verified' && prop.status === 'draft';

                  return (
                    <Card
                      key={prop.id}
                      variant="base"
                      padding="lg"
                      rounded="card"
                      className="space-y-4"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
                        <div className="space-y-1.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="text-lg font-bold text-[#102A43]">
                              {prop.name}
                            </h3>
                            {getVerificationBadge(prop.verificationStatus)}
                            {getLifecycleBadge(prop.status)}
                          </div>
                          <p className="text-xs text-[#172B4D]">
                            {prop.address}, {prop.locality}, <strong className="text-[#102A43]">{prop.city}</strong>
                          </p>
                          <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px] text-[#64748B]">
                            <span className="capitalize font-semibold text-[#2563EB] bg-[#EFF6FF] px-2 py-0.5 rounded-full">
                              {prop.propertyType}
                            </span>
                            <span>•</span>
                            <span className="capitalize font-semibold text-[#2563EB] bg-[#EFF6FF] px-2 py-0.5 rounded-full">
                              {prop.genderCategory} category
                            </span>
                            <span>•</span>
                            <span>{prop.media?.length || 0} media assets</span>
                          </div>
                        </div>

                        {/* Actions */}
                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <Button
                            href={`/workspace/properties/${prop.id}`}
                            variant="secondary"
                            size="sm"
                          >
                            View Overview
                          </Button>

                          <Button
                            href={`/workspace/properties/${prop.id}/inventory`}
                            variant="primary"
                            size="sm"
                          >
                            Inventory
                          </Button>

                          <Button
                            href={`/workspace/properties/${prop.id}/edit`}
                            variant="secondary"
                            size="sm"
                          >
                            Edit
                          </Button>

                          {canSubmit && (
                            <button
                              onClick={() => handleSubmitForVerification(prop.id)}
                              disabled={isActionBusy}
                              className="text-xs font-semibold px-3 py-1.5 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white transition-colors disabled:opacity-50"
                            >
                              {isActionBusy ? 'Submitting...' : 'Submit for Verification'}
                            </button>
                          )}

                          {isChangesRequested && (
                            <span className="text-[11px] font-semibold text-amber-800 bg-amber-50 border border-amber-300 px-2.5 py-1 rounded-full">
                              Update &amp; Save in Edit Setup
                            </span>
                          )}

                          {canPublish && (
                            <button
                              onClick={() => handlePublishProperty(prop.id)}
                              disabled={isActionBusy}
                              className="text-xs font-semibold px-3.5 py-2 rounded-full bg-[#2563EB] hover:bg-[#1D4ED8] text-white shadow-sm transition-colors disabled:opacity-50 cursor-pointer"
                            >
                              {isActionBusy ? 'Publishing...' : 'Publish to Marketplace'}
                            </button>
                          )}

                          {canDeleteProperties && (
                            <button
                              onClick={() => setDeleteTarget(prop)}
                              disabled={isActionBusy}
                              className="text-xs font-semibold px-3 py-1.5 rounded-full text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 transition-colors disabled:opacity-50 cursor-pointer"
                            >
                              Delete
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Verification Decision Alert */}
                      {prop.verificationDecision && prop.verificationDecision.reason && (
                        <div
                          className={`p-3.5 rounded-xl text-xs flex items-start gap-2.5 ${
                            prop.verificationDecision.decision === 'approve'
                              ? 'bg-emerald-50 border border-emerald-200 text-emerald-900'
                              : prop.verificationDecision.decision === 'request_changes'
                              ? 'bg-amber-50 border border-amber-200 text-amber-900'
                              : 'bg-rose-50 border border-rose-200 text-rose-900'
                          }`}
                        >
                          <span className="font-bold shrink-0">
                            {prop.verificationDecision.decision === 'approve'
                              ? '✅ Approval Note:'
                              : prop.verificationDecision.decision === 'request_changes'
                              ? '⚠️ Reviewer Feedback:'
                              : '⛔ Rejection Reason:'}
                          </span>
                          <span>{prop.verificationDecision.reason}</span>
                        </div>
                      )}
                    </Card>
                  );
                })}
              </div>
            )}
          </>
        )}
      </div>

      {/* Delete Property Confirmation Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl border border-[#E2E8F0] space-y-4">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
              <h2 className="text-base font-bold text-[#102A43]">Delete Property</h2>
              <button
                type="button"
                disabled={actionInProgressId === deleteTarget.id}
                onClick={() => setDeleteTarget(null)}
                className="text-[#64748B] hover:text-[#102A43] font-bold"
              >
                ✕
              </button>
            </div>
            <p className="text-xs text-[#172B4D] leading-relaxed">
              Are you sure you want to delete <span className="font-bold text-[#102A43]">{deleteTarget.name}</span>?
              This will archive its building/floor/room/bed inventory and permanently remove its exclusively owned Cloudinary media. Properties with active bookings or active residents cannot be deleted.
            </p>
            <div className="flex justify-end gap-2 pt-2 border-t border-[#E2E8F0]">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={actionInProgressId === deleteTarget.id}
                onClick={() => setDeleteTarget(null)}
              >
                Cancel
              </Button>
              <button
                type="button"
                disabled={actionInProgressId === deleteTarget.id}
                onClick={() => void handleDeleteProperty()}
                className="text-xs font-semibold px-4 py-2 rounded-full bg-rose-600 hover:bg-rose-700 text-white transition-colors disabled:opacity-50 cursor-pointer"
              >
                {actionInProgressId === deleteTarget.id ? 'Deleting...' : 'Confirm Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
