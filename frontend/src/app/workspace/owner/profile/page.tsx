'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from '@clerk/nextjs';
import { useWorkspace } from '../../../../hooks/useWorkspace';
import { usePermissions } from '../../../../hooks/usePermissions';
import { ownerApi } from '../../../../lib/owner-api';
import { ApiError } from '../../../../lib/api-client';
import { formatDate } from '../../../../lib/format';
import {
  SanitizedOwnerProfile,
  OnboardingStateSummary,
  OwnerDocumentRef,
} from '../../../../types/owner';
import { Card } from '../../../../design-system/Card';
import { Badge } from '../../../../design-system/Badge';
import { Button } from '../../../../design-system/Button';
import { documentApi } from '../../../../lib/document-api';
import { CitySelect } from '../../../../components/common/CitySelect';

export default function OwnerProfilePage() {
  const { getToken } = useAuth();
  const { activeRoleKey, ownerInvitationState, reconcileInvitation, isSwitching } = useWorkspace();
  const { isOwner } = usePermissions();

  const [profile, setProfile] = useState<SanitizedOwnerProfile | null>(null);
  const [onboarding, setOnboarding] = useState<OnboardingStateSummary | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Form State
  const [businessName, setBusinessName] = useState('');
  const [phone, setPhone] = useState('');
  const [alternatePhone, setAlternatePhone] = useState('');
  const [email, setEmail] = useState('');
  const [address, setAddress] = useState('');
  const [city, setCity] = useState('');
  const [stateName, setStateName] = useState('');
  const [pincode, setPincode] = useState('');

  // Document attachment state
  const [isAddingDoc, setIsAddingDoc] = useState(false);
  const [docUploadMode, setDocUploadMode] = useState<'file' | 'manual'>('file');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploadStatus, setUploadStatus] = useState('');
  const [newAssetId, setNewAssetId] = useState('');
  const [newDocType, setNewDocType] = useState('Business Registration');
  const [newFilename, setNewFilename] = useState('');

  const loadProfile = useCallback(async () => {
    setIsLoading(true);
    setError(null);

    try {
      const token = await getToken();
      if (!token) throw new Error('Authentication session token is required.');

      const [profData, onbData] = await Promise.allSettled([
        ownerApi.getProfile(token),
        ownerApi.getOnboardingStatus(token),
      ]);

      if (profData.status === 'fulfilled') {
        const p = profData.value;
        setProfile(p);
        setBusinessName(p.businessName || '');
        setPhone(p.contact?.phone || '');
        setAlternatePhone(p.contact?.alternatePhone || '');
        setEmail(p.contact?.email || '');
        setAddress(p.contact?.address || '');
        setCity(p.contact?.city || '');
        setStateName(p.contact?.state || '');
        setPincode(p.contact?.pincode || '');
      } else {
        if (
          profData.reason instanceof ApiError &&
          profData.reason.code === 'OWNER_PROFILE_NOT_FOUND'
        ) {
          setProfile(null);
        } else {
          setError(
            profData.reason instanceof Error
              ? profData.reason.message
              : 'Failed to load owner profile.'
          );
        }
      }

      if (onbData.status === 'fulfilled') {
        setOnboarding(onbData.value);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error loading profile.');
    } finally {
      setIsLoading(false);
    }
  }, [getToken]);

  useEffect(() => {
    let ignore = false;
    queueMicrotask(() => {
      if (ignore) return;
      if (isOwner) {
        void loadProfile();
      } else {
        setIsLoading(false);
      }
    });
    return () => {
      ignore = true;
    };
  }, [isOwner, loadProfile]);

  const handleSubmitProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!businessName.trim() || businessName.trim().length < 2) {
      setError('Business name must be at least 2 characters long.');
      return;
    }
    if (
      !phone.trim() ||
      !alternatePhone.trim() ||
      !email.trim() ||
      !pincode.trim() ||
      !address.trim() ||
      !city.trim() ||
      !stateName.trim()
    ) {
      setError('Please fill in all required business details.');
      return;
    }
    if (profile && (!profile.documentRefs || profile.documentRefs.length === 0)) {
      setError('Please attach at least one KYC & Compliance document.');
      return;
    }

    setIsSaving(true);
    setError(null);
    setSuccessMessage(null);

    try {
      const token = await getToken();
      if (!token) throw new Error('Authentication session required.');

      const contactPayload = {
        phone: phone.trim() || undefined,
        alternatePhone: alternatePhone.trim() || undefined,
        email: email.trim() || undefined,
        address: address.trim() || undefined,
        city: city.trim() || undefined,
        state: stateName.trim() || undefined,
        pincode: pincode.trim() || undefined,
      };

      if (!profile) {
        // Initialize Profile
        const res = await ownerApi.initializeProfile(token, {
          businessName: businessName.trim(),
          contact: contactPayload,
        });
        setProfile(res.profile);
        setSuccessMessage('Owner profile initialized successfully.');
      } else {
        // Update Profile
        const res = await ownerApi.updateProfile(token, {
          businessName: businessName.trim(),
          contact: contactPayload,
        });
        setProfile(res.profile);
        setSuccessMessage('Owner profile updated successfully.');
      }

      // Refresh onboarding state
      const onb = await ownerApi.getOnboardingStatus(token);
      setOnboarding(onb);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save owner profile.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleAddDocument = async (e: React.FormEvent) => {
    e.preventDefault();

    let assetIdToAttach = newAssetId.trim();
    let filenameToAttach = newFilename.trim() || undefined;

    if (docUploadMode === 'file') {
      if (!selectedFile) {
        setError('Please select a file to upload.');
        return;
      }

      // Allowed MIME types check: PDF and images up to 10MB
      const allowedTypes = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'];
      if (!allowedTypes.includes(selectedFile.type)) {
        setError('Invalid file type. Only PDF, JPG, PNG, and WebP documents are supported.');
        return;
      }
      if (selectedFile.size > 10 * 1024 * 1024) {
        setError('File size exceeds the 10MB limit.');
        return;
      }

      setIsSaving(true);
      setError(null);
      setUploadStatus('Requesting signed upload authorization...');

      try {
        const token = await getToken();
        if (!token) throw new Error('Authentication session required.');

        // 1. Get restricted signed parameters from Owner KYC endpoint
        const authRes = await ownerApi.getKycUploadSignature(
          token,
          {
            mimeType: selectedFile.type,
          },
          activeRoleKey || undefined
        );
        const auth = (authRes as any)?.uploadAuth || authRes;
        setUploadStatus('Uploading securely to Cloudinary...');

        // 2. Direct upload to Cloudinary
        const formData = new FormData();
        formData.append('file', selectedFile);
        formData.append('api_key', auth.apiKey);
        formData.append('timestamp', String(auth.timestamp));
        formData.append('signature', auth.signature);
        formData.append('folder', auth.folder);

        const authObj = auth as unknown as Record<string, unknown>;
        if (authObj.accessMode === 'authenticated') {
          formData.append('type', 'authenticated');
        }
        if (authObj.allowedFormats) {
          formData.append('allowed_formats', String(authObj.allowedFormats));
        }
        if (authObj.publicId) {
          formData.append('public_id', String(authObj.publicId));
        }
        if (authObj.context) {
          formData.append('context', String(authObj.context));
        }
        if (authObj.tags) {
          formData.append('tags', String(authObj.tags));
        }

        const resourceType = (auth as any).resourceType || 'image';
        const cloudinaryUploadUrl = `https://api.cloudinary.com/v1_1/${auth.cloudName}/${resourceType}/upload`;
        const cloudRes = await fetch(cloudinaryUploadUrl, {
          method: 'POST',
          body: formData,
        });

        if (!cloudRes.ok) {
          const errJson = await cloudRes.json().catch(() => ({}));
          throw new Error(errJson.error?.message || `Cloudinary upload failed with status ${cloudRes.status}`);
        }

        const cloudData = await cloudRes.json();
        assetIdToAttach = cloudData.public_id;
        filenameToAttach = selectedFile.name;
      } catch (uploadErr) {
        setError(uploadErr instanceof Error ? uploadErr.message : 'Failed to upload document file.');
        setIsSaving(false);
        setUploadStatus('');
        return;
      }
    } else {
      if (!assetIdToAttach) {
        setError('Asset ID / Cloudinary reference is required.');
        return;
      }
    }

    setIsSaving(true);
    setError(null);
    setUploadStatus('Attaching KYC document reference...');

    try {
      const token = await getToken();
      if (!token) throw new Error('Authentication session required.');

      const existingDocs = profile?.documentRefs || [];
      const updatedDocs = [
        ...existingDocs.map((d) => ({
          assetId: d.assetId,
          documentType: d.documentType,
          originalFilename: d.originalFilename,
        })),
        {
          assetId: assetIdToAttach,
          documentType: newDocType.trim(),
          originalFilename: filenameToAttach,
        },
      ];

      const res = await ownerApi.updateProfile(token, {
        documentRefs: updatedDocs,
      });

      setProfile(res.profile);
      setIsAddingDoc(false);
      setNewAssetId('');
      setNewFilename('');
      setSelectedFile(null);
      setUploadStatus('');
      setSuccessMessage('KYC Document reference attached successfully.');

      const onb = await ownerApi.getOnboardingStatus(token);
      setOnboarding(onb);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to attach KYC document.');
    } finally {
      setIsSaving(false);
      setUploadStatus('');
    }
  };

  const getStatusBadge = (status?: string) => {
    switch (status) {
      case 'verified':
        return <Badge variant="forest">Verified Owner</Badge>;
      case 'pending':
      case 'unverified':
        return <Badge variant="lime">Pending Verification</Badge>;
      case 'rejected':
        return (
          <span className="text-xs px-3 py-1 rounded-full uppercase tracking-wider font-semibold bg-rose-100 text-rose-800 border border-rose-300">
            Rejected
          </span>
        );
      default:
        return <Badge variant="neutral">Setup Required</Badge>;
    }
  };

  return (
    <>
      <div className="space-y-8 max-w-5xl">
        {/* Header Section */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 mb-2">
              <Badge variant="lime" dot>
                Owner Portal
              </Badge>
              <span className="text-xs text-[#64748B] font-mono">
                Role: {activeRoleKey || 'hostel_owner'}
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[#102A43] tracking-tight">
              Hostel Owner Profile & KYC
            </h1>
            <p className="mt-1 text-xs sm:text-sm text-[#172B4D]">
              Manage business credentials, official contact details, and compliance documents.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <Button href="/workspace/properties" variant="secondary" size="sm">
              View Properties
            </Button>
          </div>
        </div>

        {/* Alerts */}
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

        {!isOwner && !isLoading && (
          <Card variant="base" padding="lg">
            <div className="text-center py-8 space-y-3 max-w-lg mx-auto">
              {ownerInvitationState?.status === 'pending' && (
                <>
                  <h3 className="text-base font-bold text-[#102A43]">
                    Owner Account Activation Pending
                  </h3>
                  <p className="text-xs text-[#64748B]">
                    Your Hostel Owner invitation has not finished activating yet. Click below to
                    complete activation and initialize your Owner profile.
                  </p>
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    disabled={isSwitching}
                    onClick={() => void reconcileInvitation()}
                  >
                    {isSwitching ? 'Activating...' : 'Activate Owner Account'}
                  </Button>
                </>
              )}
              {ownerInvitationState?.status === 'failed' && (
                <>
                  <h3 className="text-base font-bold text-rose-800">
                    Owner Account Activation Failed
                  </h3>
                  <p className="text-xs text-[#64748B]">
                    {ownerInvitationState.lastError ||
                      'We could not finish activating your Hostel Owner role. You can retry safely below or contact platform support.'}
                  </p>
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    disabled={isSwitching}
                    onClick={() => void reconcileInvitation()}
                  >
                    {isSwitching ? 'Retrying...' : 'Retry Activation'}
                  </Button>
                </>
              )}
              {(ownerInvitationState?.status === 'expired' ||
                ownerInvitationState?.status === 'revoked') && (
                <>
                  <h3 className="text-base font-bold text-rose-800">
                    {ownerInvitationState.status === 'expired'
                      ? 'Invitation Expired'
                      : 'Invitation Revoked'}
                  </h3>
                  <p className="text-xs text-[#64748B]">
                    {ownerInvitationState.status === 'expired'
                      ? 'Your Hostel Owner invitation has expired and Owner access was not granted. Please request a new invitation from a Platform Manager.'
                      : 'Your Hostel Owner invitation was revoked and Owner access was not granted. Please contact your Platform Manager for support.'}
                  </p>
                </>
              )}
              {(!ownerInvitationState || ownerInvitationState.status === 'accepted') && (
                <>
                  <h3 className="text-base font-bold text-[#102A43]">Access Restricted</h3>
                  <p className="text-xs text-[#64748B]">
                    You must switch to an active Hostel Owner workspace to view this page.
                  </p>
                </>
              )}
            </div>
          </Card>
        )}

        {isOwner && (
          <>
            {/* Invitation & KYC Lifecycle Callout */}
            <div
              className={`p-4 rounded-2xl border text-xs ${
                (onboarding?.verificationStatus || profile?.verificationStatus) === 'verified'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : (onboarding?.verificationStatus || profile?.verificationStatus) === 'rejected'
                  ? 'bg-rose-50 border-rose-200 text-rose-900'
                  : 'bg-blue-50 border-blue-200 text-blue-900'
              }`}
            >
              {(onboarding?.verificationStatus || profile?.verificationStatus) === 'verified' ? (
                <p>
                  <strong>KYC Verified:</strong> Your Hostel Owner account is verified and ready
                  for property publishing.
                </p>
              ) : (onboarding?.verificationStatus || profile?.verificationStatus) === 'rejected' ? (
                <p>
                  <strong>KYC Rejected:</strong> Please review your business details, re-upload
                  valid compliance documents below, or contact your Platform Manager for assistance.
                </p>
              ) : !onboarding?.profileComplete ? (
                <p>
                  <strong>
                    {ownerInvitationState?.status === 'accepted'
                      ? 'Invitation Accepted — Profile Completion Required:'
                      : 'Profile Completion Required:'}
                  </strong>{' '}
                  Complete your registered business details and attach KYC documents below to submit
                  for review.
                </p>
              ) : (
                <p>
                  <strong>KYC Pending Review:</strong> Your Owner profile is initialized and
                  awaiting Platform Manager KYC verification.
                </p>
              )}
            </div>
            {/* Onboarding State & Verification Summary Card */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <Card variant="soft" padding="md" rounded="card" className="space-y-3">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                  Verification Status
                </span>
                <div className="pt-1">
                  {getStatusBadge(onboarding?.verificationStatus || profile?.verificationStatus)}
                </div>
                <p className="text-xs text-[#172B4D]">
                  Platform Managers review owner profiles during property verification.
                </p>
              </Card>

              <Card variant="soft" padding="md" rounded="card" className="space-y-3">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                  Profile Completeness
                </span>
                <div className="flex items-center gap-2 pt-1">
                  <span
                    className={`text-lg font-extrabold ${
                      onboarding?.profileComplete ? 'text-[#2563EB]' : 'text-amber-600'
                    }`}
                  >
                    {onboarding?.profileComplete ? 'Complete' : 'Incomplete'}
                  </span>
                </div>
                <p className="text-xs text-[#172B4D]">
                  {onboarding?.profileComplete
                    ? 'Business profile meets initialization requirements.'
                    : 'Please fill in your registered business name.'}
                </p>
              </Card>

              <Card variant="soft" padding="md" rounded="card" className="space-y-3">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                  KYC Documents Attached
                </span>
                <div className="pt-1">
                  <span className="text-2xl font-black text-[#2563EB]">
                    {profile?.documentRefs?.length || 0}
                  </span>
                  <span className="text-xs text-[#64748B] ml-1.5">documents</span>
                </div>
                <p className="text-xs text-[#172B4D]">
                  {profile?.documentRefs?.length
                    ? 'Compliance files on record.'
                    : 'Upload identity / commercial certificates below.'}
                </p>
              </Card>
            </div>

            {/* Profile & Business Details Form */}
            <Card variant="base" padding="lg" rounded="card" className="space-y-6">
              <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-4">
                <div>
                  <h2 className="text-base font-bold text-[#102A43]">
                    Commercial Business & Contact Details
                  </h2>
                  <p className="text-xs text-[#64748B] mt-0.5">
                    Information displayed on official rent agreements and verified receipts.
                  </p>
                </div>
                {profile && (
                  <span className="text-[11px] text-[#64748B] font-mono">
                    Owner ID: {profile.id.substring(0, 8)}...
                  </span>
                )}
              </div>

              <form onSubmit={handleSubmitProfile} className="space-y-5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-bold text-[#102A43] mb-1.5">
                      Registered Business / Enterprise Name <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      minLength={2}
                      maxLength={150}
                      value={businessName}
                      onChange={(e) => setBusinessName(e.target.value)}
                      placeholder="e.g. Sri Balaji Luxury Hostels & PG Services"
                      className="w-full text-sm px-4 py-2.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] focus:bg-white focus:outline-none focus:border-[#2563EB] text-[#102A43]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-[#102A43] mb-1.5">
                      Business Phone Number <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="tel"
                      required
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+919876543210"
                      className="w-full text-sm px-4 py-2.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] focus:bg-white focus:outline-none focus:border-[#2563EB] text-[#102A43]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-[#102A43] mb-1.5">
                      Alternate / Manager Contact <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="tel"
                      required
                      value={alternatePhone}
                      onChange={(e) => setAlternatePhone(e.target.value)}
                      placeholder="+919876543211"
                      className="w-full text-sm px-4 py-2.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] focus:bg-white focus:outline-none focus:border-[#2563EB] text-[#102A43]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-[#102A43] mb-1.5">
                      Business Email Address <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="contact@balajihostel.in"
                      className="w-full text-sm px-4 py-2.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] focus:bg-white focus:outline-none focus:border-[#2563EB] text-[#102A43]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-[#102A43] mb-1.5">
                      Postal Code / PIN <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={pincode}
                      onChange={(e) => setPincode(e.target.value)}
                      placeholder="560001"
                      className="w-full text-sm px-4 py-2.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] focus:bg-white focus:outline-none focus:border-[#2563EB] text-[#102A43]"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-xs font-bold text-[#102A43] mb-1.5">
                      Registered Business Address <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={300}
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      placeholder="Door No, Street Name, Cross, Landmark"
                      className="w-full text-sm px-4 py-2.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] focus:bg-white focus:outline-none focus:border-[#2563EB] text-[#102A43]"
                    />
                  </div>

                  <div>
                    <CitySelect
                      label="City"
                      required
                      value={city}
                      placeholder="Select city..."
                      onChange={(selected) => {
                        setCity(selected ? selected.name : '');
                        if (selected?.state && !stateName) {
                          setStateName(selected.state);
                        }
                      }}
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-[#102A43] mb-1.5">
                      State <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={100}
                      value={stateName}
                      onChange={(e) => setStateName(e.target.value)}
                      placeholder="Karnataka"
                      className="w-full text-sm px-4 py-2.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] focus:bg-white focus:outline-none focus:border-[#2563EB] text-[#102A43]"
                    />
                  </div>
                </div>

                <div className="flex justify-end gap-3 pt-3">
                  <Button type="submit" variant="primary" disabled={isSaving}>
                    {isSaving ? 'Saving...' : profile ? 'Save Changes' : 'Initialize Owner Profile'}
                  </Button>
                </div>
              </form>
            </Card>

            {/* KYC Compliance Document References Section */}
            <Card variant="base" padding="lg" rounded="card" className="space-y-5">
              <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-4">
                <div>
                  <h2 className="text-base font-bold text-[#102A43]">
                    KYC & Compliance Documents <span className="text-rose-500">*</span>
                  </h2>
                  <p className="text-xs text-[#64748B] mt-0.5">
                    Official business ownership certificates and identification documents.
                  </p>
                </div>
                {!isAddingDoc && (
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => setIsAddingDoc(true)}
                  >
                    + Attach Document
                  </Button>
                )}
              </div>

              {/* Add Document Inline Form */}
              {isAddingDoc && (
                <form
                  onSubmit={handleAddDocument}
                  className="p-4 bg-[#F8FAFC] border border-[#2563EB]/20 rounded-2xl space-y-4"
                >
                  <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-[#2563EB]">
                      Attach KYC Verification Document
                    </h3>
                    <div className="inline-flex rounded-lg border border-slate-200 p-0.5 bg-slate-50">
                      <button
                        type="button"
                        onClick={() => setDocUploadMode('file')}
                        className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors ${
                          docUploadMode === 'file' ? 'bg-white text-[#102A43] shadow-sm' : 'text-slate-500 hover:text-slate-900'
                        }`}
                      >
                        File Upload
                      </button>
                      <button
                        type="button"
                        onClick={() => setDocUploadMode('manual')}
                        className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors ${
                          docUploadMode === 'manual' ? 'bg-white text-[#102A43] shadow-sm' : 'text-slate-500 hover:text-slate-900'
                        }`}
                      >
                        Manual Asset ID
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-[#102A43] mb-1">
                        Document Classification <span className="text-rose-500">*</span>
                      </label>
                      <select
                        value={newDocType}
                        onChange={(e) => setNewDocType(e.target.value)}
                        className="w-full text-xs px-3 py-2 rounded-xl border border-[#E2E8F0] bg-white text-[#102A43]"
                      >
                        <option value="Business Registration">Business Registration Certificate</option>
                        <option value="Property Deed / Lease">Property Ownership Deed / Lease Contract</option>
                        <option value="Aadhaar / Government ID">Authorized Representative Government ID</option>
                        <option value="Electricity / Utility Bill">Municipal Utility / Electricity Bill</option>
                        <option value="Trade License / NOC">Fire NOC / Trade License</option>
                        <option value="Tax Certificate / PAN">Tax Assessment / GSTIN / PAN</option>
                      </select>
                    </div>

                    {docUploadMode === 'file' ? (
                      <div key="mode-file-upload">
                        <label className="block text-xs font-semibold text-[#102A43] mb-1">
                          Select Document (PDF, JPG, PNG up to 10MB) <span className="text-rose-500">*</span>
                        </label>
                        <input
                          key="input-file-doc"
                          type="file"
                          accept=".pdf,.jpg,.jpeg,.png,.webp"
                          required
                          onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
                          className="w-full text-xs px-3 py-1.5 rounded-xl border border-[#E2E8F0] bg-white text-[#102A43]"
                        />
                      </div>
                    ) : (
                      <div key="mode-manual-upload">
                        <label className="block text-xs font-semibold text-[#102A43] mb-1">
                          Asset ID / Cloudinary Reference <span className="text-rose-500">*</span>
                        </label>
                        <input
                          key="input-manual-asset"
                          type="text"
                          required
                          value={newAssetId}
                          onChange={(e) => setNewAssetId(e.target.value)}
                          placeholder="e.g. kyc_docs/trade_lic_2026"
                          className="w-full text-xs px-3 py-2 rounded-xl border border-[#E2E8F0] bg-white text-[#102A43]"
                        />
                      </div>
                    )}
                  </div>

                  {uploadStatus && (
                    <div className="text-xs text-blue-700 bg-blue-50 border border-blue-200 p-2.5 rounded-xl font-medium">
                      {uploadStatus}
                    </div>
                  )}

                  <div className="flex justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setIsAddingDoc(false)}
                      className="px-3 py-1.5 text-xs text-[#172B4D] hover:text-[#102A43]"
                    >
                      Cancel
                    </button>
                    <Button type="submit" variant="primary" size="sm" disabled={isSaving}>
                      {isSaving ? 'Attaching...' : 'Attach Reference'}
                    </Button>
                  </div>
                </form>
              )}

              {/* Documents List */}
              {profile?.documentRefs && profile.documentRefs.length > 0 ? (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-[#E2E8F0] text-[#64748B] font-semibold">
                        <th className="py-2.5 px-3">Type</th>
                        <th className="py-2.5 px-3">Asset ID</th>
                        <th className="py-2.5 px-3">Filename</th>
                        <th className="py-2.5 px-3">Uploaded</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E8F0]/60">
                      {profile.documentRefs.map((doc: OwnerDocumentRef, idx: number) => (
                        <tr key={idx} className="hover:bg-[#F8FAFC]">
                          <td className="py-2.5 px-3 font-bold text-[#102A43]">
                            {doc.documentType}
                          </td>
                          <td className="py-2.5 px-3 font-mono text-[#172B4D]">
                            {doc.assetId}
                          </td>
                          <td className="py-2.5 px-3 text-[#64748B]">
                            {doc.originalFilename || '—'}
                          </td>
                          <td className="py-2.5 px-3 text-[#64748B]">
                            {formatDate(doc.uploadedAt)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="p-6 text-center bg-[#F8FAFC] rounded-2xl border border-dashed border-[#E2E8F0]">
                  <p className="text-xs text-[#64748B]">
                    No KYC documents attached yet. Attach your business certificates to facilitate fast listing verification.
                  </p>
                </div>
              )}
            </Card>
          </>
        )}
      </div>
    </>
  );
}
