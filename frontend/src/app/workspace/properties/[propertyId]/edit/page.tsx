'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useAuth } from '@clerk/nextjs';
import { useWorkspace } from '../../../../../hooks/useWorkspace';
import { usePermissions } from '../../../../../hooks/usePermissions';
import { canRoleEditPropertySetup, formatInventoryLoadError } from '../../../../../lib/inventory-loader';
import { propertyApi } from '../../../../../lib/property-api';
import {
  Property,
  PropertyType,
  GenderCategory,
  PropertyMedia,
  PropertyMediaCategory,
} from '../../../../../types/property';
import { CitySelect } from '../../../../../components/common/CitySelect';
import { Card } from '../../../../../design-system/Card';
import { Badge } from '../../../../../design-system/Badge';
import { Button } from '../../../../../design-system/Button';

const COMMON_AMENITIES = [
  'Wi-Fi',
  'Air Conditioning',
  'Power Backup',
  'Attached Bathroom',
  'CCTV Surveillance',
  'Laundry Service',
  'Daily Housekeeping',
  'Hot Water / Geyser',
  'Nutritious Meals Included',
  'Study Desk & Chair',
  'Biometric Access',
  'Gym / Recreation Room',
];

export default function EditPropertyPage() {
  const params = useParams();
  const router = useRouter();
  const propertyId = Array.isArray(params.propertyId)
    ? params.propertyId[0]
    : (params.propertyId as string);

  const { getToken } = useAuth();
  const { isLoading: isWorkspaceLoading } = useWorkspace();
  const { activeRole } = usePermissions();
  const canEditSetup = canRoleEditPropertySetup(activeRole);
  const effectiveRole = activeRole || undefined;

  const [property, setProperty] = useState<Property | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Form Fields
  const [name, setName] = useState('');
  const [address, setAddress] = useState('');
  const [locality, setLocality] = useState('');
  const [city, setCity] = useState('');
  const [propertyType, setPropertyType] = useState<PropertyType>('hostel');
  const [genderCategory, setGenderCategory] = useState<GenderCategory>('coed');
  const [description, setDescription] = useState('');
  const [rules, setRules] = useState<string[]>([]);
  const [newRule, setNewRule] = useState('');
  const [selectedAmenities, setSelectedAmenities] = useState<string[]>([]);
  const [customAmenity, setCustomAmenity] = useState('');

  // Media addition state
  const [isAddingMedia, setIsAddingMedia] = useState(false);
  const [uploadMode, setUploadMode] = useState<'file' | 'manual'>('file');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [filePreview, setFilePreview] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadStatus, setUploadStatus] = useState<string>('');
  const [isDragging, setIsDragging] = useState(false);
  const [mediaAssetId, setMediaAssetId] = useState('');
  const [mediaCategory, setMediaCategory] = useState<PropertyMediaCategory>('image');
  const [mediaCaption, setMediaCaption] = useState('');
  const [isCover, setIsCover] = useState(false);
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);

  const loadProperty = useCallback(async () => {
    if (!propertyId) return;
    setIsLoading(true);
    setError(null);
    try {
      const token = await getToken();
      if (!token) throw new Error('Authentication session required.');

      const p = await propertyApi.getProperty(token, propertyId, effectiveRole);
      setProperty(p);
      setName(p.name || '');
      setAddress(p.address || '');
      setLocality(p.locality || '');
      setCity(p.city || '');
      setPropertyType(p.propertyType || 'hostel');
      setGenderCategory(p.genderCategory || 'coed');
      setDescription(p.description || '');
      setRules(p.rules || []);
      setSelectedAmenities(p.amenities || []);
    } catch (err) {
      setError(formatInventoryLoadError(err));
    } finally {
      setIsLoading(false);
    }
  }, [propertyId, getToken, effectiveRole]);

  useEffect(() => {
    if (isWorkspaceLoading) return;
    let ignore = false;
    queueMicrotask(() => {
      if (ignore) return;
      if (canEditSetup && propertyId) {
        void loadProperty();
      } else {
        setIsLoading(false);
      }
    });
    return () => {
      ignore = true;
    };
  }, [isWorkspaceLoading, canEditSetup, propertyId, loadProperty]);

  const toggleAmenity = (amenity: string) => {
    setSelectedAmenities((prev) =>
      prev.includes(amenity) ? prev.filter((a) => a !== amenity) : [...prev, amenity]
    );
  };

  const handleAddCustomAmenity = (e: React.FormEvent) => {
    e.preventDefault();
    if (customAmenity.trim() && !selectedAmenities.includes(customAmenity.trim())) {
      setSelectedAmenities([...selectedAmenities, customAmenity.trim()]);
      setCustomAmenity('');
    }
  };

  const handleAddRule = (e: React.FormEvent) => {
    e.preventDefault();
    if (newRule.trim() && !rules.includes(newRule.trim())) {
      setRules([...rules, newRule.trim()]);
      setNewRule('');
    }
  };

  const handleRemoveRule = (index: number) => {
    setRules(rules.filter((_, idx) => idx !== index));
  };

  const handleSaveProperty = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !address.trim() || !locality.trim() || !city.trim()) {
      setError('Please fill in all mandatory location and property identity fields.');
      return;
    }

    setIsSaving(true);
    setError(null);
    setSuccessMessage(null);

    try {
      const token = await getToken();
      if (!token) throw new Error('Authentication session required.');

      const res = await propertyApi.updateProperty(
        token,
        propertyId,
        {
          name: name.trim(),
          address: address.trim(),
          locality: locality.trim(),
          city: city.trim(),
          propertyType,
          genderCategory,
          description: description.trim() || undefined,
          rules,
          amenities: selectedAmenities,
        },
        effectiveRole
      );

      setProperty(res.property);
      setSuccessMessage('Property setup updated successfully. Redirecting to Bed Inventory...');
      router.push(`/workspace/properties/${propertyId}/inventory`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update property.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 10 * 1024 * 1024) {
      setError('File size exceeds the 10MB limit.');
      return;
    }

    setSelectedFile(file);
    if (!mediaCaption) {
      setMediaCaption(file.name.replace(/\.[^/.]+$/, '').replace(/[-_]/g, ' '));
    }
    if (file.type.startsWith('image/')) {
      const url = URL.createObjectURL(file);
      setFilePreview(url);
    } else {
      setFilePreview(null);
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (!file) return;

    if (file.size > 10 * 1024 * 1024) {
      setError('File size exceeds the 10MB limit.');
      return;
    }

    setSelectedFile(file);
    if (!mediaCaption) {
      setMediaCaption(file.name.replace(/\.[^/.]+$/, '').replace(/[-_]/g, ' '));
    }
    if (file.type.startsWith('image/')) {
      const url = URL.createObjectURL(file);
      setFilePreview(url);
    } else {
      setFilePreview(null);
    }
  };

  const handleClearSelectedFile = () => {
    setSelectedFile(null);
    setFilePreview(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleAddMedia = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMessage(null);

    // Mode A: Manual Asset ID attachment
    if (uploadMode === 'manual') {
      if (!mediaAssetId.trim()) {
        setError('Asset ID / media reference is required.');
        return;
      }

      setIsSaving(true);
      try {
        const token = await getToken();
        if (!token) throw new Error('Authentication session required.');

        const res = await propertyApi.addMedia(token, propertyId, {
          assetId: mediaAssetId.trim(),
          category: mediaCategory,
          caption: mediaCaption.trim() || undefined,
          isCover,
        });

        setProperty(res.property);
        setIsAddingMedia(false);
        setMediaAssetId('');
        setMediaCaption('');
        setIsCover(false);
        setSuccessMessage('Media reference attached successfully.');
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to attach media.');
      } finally {
        setIsSaving(false);
      }
      return;
    }

    // Mode B: Direct File Upload stored via Cloudinary
    if (!selectedFile) {
      setError('Please select or drag an image file to upload.');
      return;
    }

    setIsUploading(true);
    setUploadStatus('Requesting secure Cloudinary authorization...');

    try {
      const token = await getToken();
      if (!token) throw new Error('Authentication session required.');

      // 1. Fetch short-lived signed upload parameters from backend
      const authRes = await propertyApi.getMediaUploadAuth(token, propertyId, mediaCategory);
      const auth = authRes.uploadAuth;

      setUploadStatus('Uploading file to Cloudinary storage...');

      // 2. Direct upload to Cloudinary API using signature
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

      const cloudinaryUploadUrl = `https://api.cloudinary.com/v1_1/${auth.cloudName}/image/upload`;
      const cloudRes = await fetch(cloudinaryUploadUrl, {
        method: 'POST',
        body: formData,
      });

      if (!cloudRes.ok) {
        const errJson = await cloudRes.json().catch(() => ({}));
        throw new Error(errJson.error?.message || `Cloudinary upload failed with status ${cloudRes.status}`);
      }

      const cloudData = await cloudRes.json();
      const uploadedPublicId = cloudData.public_id;

      setUploadStatus('Attaching uploaded media to property...');

      // 3. Attach verified Cloudinary asset reference to property record
      const res = await propertyApi.addMedia(token, propertyId, {
        assetId: uploadedPublicId,
        category: mediaCategory,
        caption: mediaCaption.trim() || selectedFile.name.replace(/\.[^/.]+$/, ''),
        isCover,
      });

      setProperty(res.property);
      setIsAddingMedia(false);
      handleClearSelectedFile();
      setMediaCaption('');
      setIsCover(false);
      setSuccessMessage('Photo successfully uploaded to Cloudinary and attached to property!');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to upload photo to Cloudinary.');
    } finally {
      setIsUploading(false);
      setUploadStatus('');
    }
  };

  const handleRemoveMedia = async (mediaId: string) => {
    if (!confirm('Are you sure you want to remove this media reference?')) return;
    setIsSaving(true);
    setError(null);

    try {
      const token = await getToken();
      if (!token) throw new Error('Authentication session required.');

      const res = await propertyApi.removeMedia(token, propertyId, mediaId);
      setProperty(res.property);
      setSuccessMessage('Media removed successfully.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to remove media.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleSubmitForVerification = async () => {
    setIsSaving(true);
    setError(null);
    setSuccessMessage(null);

    try {
      const token = await getToken();
      if (!token) throw new Error('Authentication session required.');

      const res = await propertyApi.submitProperty(token, propertyId);
      setProperty(res.property);
      setSuccessMessage('Property submitted for verification review.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to submit property.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <>
      <div className="space-y-8 max-w-4xl">
        {/* Header Section */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 mb-2">
              <Badge variant="lime" dot>
                Property Setup
              </Badge>
              <span className="text-xs text-[#64748B] font-mono">
                ID: {propertyId}
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[#102A43] tracking-tight">
              Edit {property?.name || 'Property'}
            </h1>
            <p className="mt-1 text-xs sm:text-sm text-[#172B4D]">
              Configure property classification, amenities, house rules, and showcase media.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <Button
              href={`/workspace/properties/${propertyId}/inventory`}
              variant="primary"
              size="sm"
            >
              📦 Open Inventory Builder
            </Button>
            <Button href="/workspace/properties" variant="secondary" size="sm">
              ← Property List
            </Button>
          </div>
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

        {/* Verification Status & Reviewer Feedback */}
        {property?.verificationDecision && property.verificationDecision.reason && (
          <div
            className={`p-4 rounded-2xl text-xs flex items-start gap-3 ${
              property.verificationDecision.decision === 'approve'
                ? 'bg-emerald-50 border border-emerald-200 text-emerald-900'
                : property.verificationDecision.decision === 'request_changes'
                ? 'bg-amber-50 border border-amber-200 text-amber-900'
                : 'bg-rose-50 border border-rose-200 text-rose-900'
            }`}
          >
            <span className="font-bold text-sm shrink-0">
              {property.verificationDecision.decision === 'approve'
                ? '✅'
                : property.verificationDecision.decision === 'request_changes'
                ? '⚠️'
                : '⛔'}
            </span>
            <div>
              <strong className="font-bold block text-sm">
                {property.verificationDecision.decision === 'approve'
                  ? 'Verification Approved'
                  : property.verificationDecision.decision === 'request_changes'
                  ? 'Verification Changes Requested'
                  : 'Verification Rejected'}
              </strong>
              <p className="mt-1">{property.verificationDecision.reason}</p>
            </div>
          </div>
        )}

        {isLoading ? (
          <div className="p-12 text-center text-xs text-[#64748B]">
            Loading property details...
          </div>
        ) : (
          <form onSubmit={handleSaveProperty} className="space-y-6">
            {/* Identity & Classification */}
            <Card variant="base" padding="lg" rounded="card" className="space-y-5">
              <h2 className="text-base font-bold text-[#102A43] border-b border-[#E2E8F0] pb-3">
                1. Property Identity & Type
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-[#102A43] mb-1.5">
                    Property Name <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={150}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full text-sm px-4 py-2.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] focus:bg-white focus:outline-none focus:border-[#2563EB] text-[#102A43]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#102A43] mb-1.5">
                    Property Type <span className="text-rose-500">*</span>
                  </label>
                  <select
                    value={propertyType}
                    onChange={(e) => setPropertyType(e.target.value as PropertyType)}
                    className="w-full text-xs px-3.5 py-2.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] text-[#102A43]"
                  >
                    <option value="hostel">Hostel</option>
                    <option value="pg">Paying Guest (PG)</option>
                    <option value="apartment">Serviced Apartment</option>
                    <option value="co_living">Co-Living Space</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#102A43] mb-1.5">
                    Gender Policy <span className="text-rose-500">*</span>
                  </label>
                  <select
                    value={genderCategory}
                    onChange={(e) => setGenderCategory(e.target.value as GenderCategory)}
                    className="w-full text-xs px-3.5 py-2.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] text-[#102A43]"
                  >
                    <option value="coed">Co-Ed (All Welcome)</option>
                    <option value="boys">Boys Only</option>
                    <option value="girls">Girls Only</option>
                  </select>
                </div>
              </div>
            </Card>

            {/* Location & Address */}
            <Card variant="base" padding="lg" rounded="card" className="space-y-5">
              <h2 className="text-base font-bold text-[#102A43] border-b border-[#E2E8F0] pb-3">
                2. Location & Address Details
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-[#102A43] mb-1.5">
                    Physical Address <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={300}
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    className="w-full text-sm px-4 py-2.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] focus:bg-white focus:outline-none focus:border-[#2563EB] text-[#102A43]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#102A43] mb-1.5">
                    Locality / Sector <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={100}
                    value={locality}
                    onChange={(e) => setLocality(e.target.value)}
                    className="w-full text-sm px-4 py-2.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] focus:bg-white focus:outline-none focus:border-[#2563EB] text-[#102A43]"
                  />
                </div>

                <div>
                  <CitySelect
                    label="City"
                    required
                    value={city}
                    placeholder="Select verified city..."
                    onChange={(selected) => setCity(selected ? selected.name : '')}
                  />
                </div>
              </div>
            </Card>

            {/* Description, Rules & Amenities */}
            <Card variant="base" padding="lg" rounded="card" className="space-y-5">
              <h2 className="text-base font-bold text-[#102A43] border-b border-[#E2E8F0] pb-3">
                3. Description, Rules & Amenities
              </h2>

              <div>
                <label className="block text-xs font-bold text-[#102A43] mb-1.5">
                  About this Property
                </label>
                <textarea
                  rows={4}
                  maxLength={2000}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full text-sm p-4 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] focus:bg-white focus:outline-none focus:border-[#2563EB] text-[#102A43]"
                />
              </div>

              {/* Amenities */}
              <div>
                <label className="block text-xs font-bold text-[#102A43] mb-2">
                  Provided Amenities
                </label>
                <div className="flex flex-wrap gap-2">
                  {COMMON_AMENITIES.map((item) => {
                    const isSelected = selectedAmenities.includes(item);
                    return (
                      <button
                        key={item}
                        type="button"
                        onClick={() => toggleAmenity(item)}
                        className={`text-xs px-3 py-1.5 rounded-full border transition-all ${
                          isSelected
                            ? 'bg-[#2563EB] text-white border-[#2563EB] font-semibold'
                            : 'bg-white text-[#172B4D] border-[#E2E8F0] hover:bg-[#F8FAFC]'
                        }`}
                      >
                        {isSelected ? '✓ ' : '+ '}
                        {item}
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center gap-2 mt-3">
                  <input
                    type="text"
                    placeholder="Add custom amenity..."
                    value={customAmenity}
                    onChange={(e) => setCustomAmenity(e.target.value)}
                    className="text-xs px-3 py-1.5 rounded-xl border border-[#E2E8F0] bg-white text-[#102A43] w-64"
                  />
                  <button
                    type="button"
                    onClick={handleAddCustomAmenity}
                    className="text-xs font-semibold px-3 py-1.5 rounded-xl bg-[#EFF6FF] text-[#2563EB] hover:bg-[#2563EB] hover:text-white transition-colors"
                  >
                    Add
                  </button>
                </div>
              </div>

              {/* Rules */}
              <div>
                <label className="block text-xs font-bold text-[#102A43] mb-2">
                  House Rules
                </label>
                <div className="space-y-2 mb-3">
                  {rules.map((rule, idx) => (
                    <div
                      key={idx}
                      className="flex items-center justify-between p-2.5 bg-[#F8FAFC] rounded-xl border border-[#E2E8F0] text-xs text-[#102A43]"
                    >
                      <span>• {rule}</span>
                      <button
                        type="button"
                        onClick={() => handleRemoveRule(idx)}
                        className="text-rose-500 hover:text-rose-700 font-bold px-2"
                      >
                        ✕
                      </button>
                    </div>
                  ))}
                </div>

                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    placeholder="Add rule..."
                    value={newRule}
                    onChange={(e) => setNewRule(e.target.value)}
                    className="text-xs px-3 py-1.5 rounded-xl border border-[#E2E8F0] bg-white text-[#102A43] flex-1"
                  />
                  <button
                    type="button"
                    onClick={handleAddRule}
                    className="text-xs font-semibold px-3 py-1.5 rounded-xl bg-[#EFF6FF] text-[#2563EB] hover:bg-[#2563EB] hover:text-white transition-colors"
                  >
                    Add Rule
                  </button>
                </div>
              </div>
            </Card>

            {/* Media & Showcase Photos */}
            <Card variant="base" padding="lg" rounded="card" className="space-y-5">
              <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
                <div>
                  <h2 className="text-base font-bold text-[#102A43]">
                    4. Photos & Media Assets
                  </h2>
                  <p className="text-xs text-[#64748B] mt-0.5">
                    Showcase images displayed on public search cards and details pages.
                  </p>
                </div>
                {!isAddingMedia && (
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => setIsAddingMedia(true)}
                  >
                    + Add Media Reference
                  </Button>
                )}
              </div>

              {isAddingMedia && (
                <div className="p-5 bg-[#F8FAFC] border border-[#2563EB]/25 rounded-2xl space-y-5 shadow-xs">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#E2E8F0] pb-3">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-[#2563EB] flex items-center gap-2">
                      <span>📸</span> Upload & Attach Property Media
                    </h3>
                    <div className="flex items-center gap-1 bg-white p-1 rounded-xl border border-[#E2E8F0]">
                      <button
                        type="button"
                        onClick={() => {
                          setUploadMode('file');
                          setError(null);
                        }}
                        className={`text-[11px] font-semibold px-2.5 py-1 rounded-lg transition-all ${
                          uploadMode === 'file'
                            ? 'bg-[#2563EB] text-white shadow-xs'
                            : 'text-[#64748B] hover:text-[#102A43]'
                        }`}
                      >
                        Upload Photo File
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setUploadMode('manual');
                          setError(null);
                        }}
                        className={`text-[11px] font-semibold px-2.5 py-1 rounded-lg transition-all ${
                          uploadMode === 'manual'
                            ? 'bg-[#2563EB] text-white shadow-xs'
                            : 'text-[#64748B] hover:text-[#102A43]'
                        }`}
                      >
                        Enter Asset ID
                      </button>
                    </div>
                  </div>

                  {uploadMode === 'file' ? (
                    /* Direct File Upload via Cloudinary */
                    <div className="space-y-4">
                      <div
                        onDragOver={handleDragOver}
                        onDragLeave={handleDragLeave}
                        onDrop={handleDrop}
                        onClick={() => fileInputRef.current?.click()}
                        className={`relative border-2 border-dashed rounded-2xl p-6 text-center cursor-pointer transition-all ${
                          isDragging
                            ? 'border-[#2563EB] bg-[#EFF6FF]'
                            : 'border-[#BDD6EE] hover:border-[#2563EB] bg-white'
                        }`}
                      >
                        <input
                          ref={fileInputRef}
                          type="file"
                          accept="image/jpeg,image/png,image/webp,image/jpg,application/pdf"
                          onChange={handleFileChange}
                          className="hidden"
                        />

                        {filePreview ? (
                          <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={filePreview}
                              alt="Selected preview"
                              className="w-24 h-24 object-cover rounded-xl border border-[#E2E8F0] shadow-xs"
                            />
                            <div className="text-left space-y-1">
                              <p className="text-xs font-bold text-[#102A43] truncate max-w-xs">
                                {selectedFile?.name}
                              </p>
                              <p className="text-[11px] text-[#64748B]">
                                {selectedFile ? (selectedFile.size / (1024 * 1024)).toFixed(2) : 0} MB • Ready for Cloudinary
                              </p>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleClearSelectedFile();
                                }}
                                className="text-xs text-rose-600 hover:text-rose-800 font-semibold"
                              >
                                Change photo
                              </button>
                            </div>
                          </div>
                        ) : selectedFile ? (
                          <div className="space-y-1">
                            <span className="text-2xl">📄</span>
                            <p className="text-xs font-bold text-[#102A43]">{selectedFile.name}</p>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleClearSelectedFile();
                              }}
                              className="text-xs text-rose-600 hover:text-rose-800 font-semibold"
                            >
                              Remove file
                            </button>
                          </div>
                        ) : (
                          <div className="space-y-2">
                            <div className="w-10 h-10 mx-auto rounded-full bg-[#EFF6FF] text-[#2563EB] flex items-center justify-center text-lg">
                              ☁️
                            </div>
                            <div>
                              <span className="text-xs font-bold text-[#2563EB] hover:underline">
                                Click to choose a file
                              </span>{' '}
                              <span className="text-xs text-[#64748B]">or drag and drop here</span>
                            </div>
                            <p className="text-[11px] text-[#64748B]">
                              PNG, JPG, JPEG, WEBP or PDF (max 10MB)
                            </p>
                          </div>
                        )}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label className="block text-xs font-semibold text-[#102A43] mb-1">
                            Photo Caption / Title
                          </label>
                          <input
                            type="text"
                            value={mediaCaption}
                            onChange={(e) => setMediaCaption(e.target.value)}
                            placeholder="e.g. Front Elevation, Deluxe Double Room"
                            className="w-full text-xs px-3 py-2 rounded-xl border border-[#E2E8F0] bg-white text-[#102A43]"
                          />
                        </div>

                        <div>
                          <label className="block text-xs font-semibold text-[#102A43] mb-1">
                            Category
                          </label>
                          <select
                            value={mediaCategory}
                            onChange={(e) => setMediaCategory(e.target.value as PropertyMediaCategory)}
                            className="w-full text-xs px-3 py-2 rounded-xl border border-[#E2E8F0] bg-white text-[#102A43]"
                          >
                            <option value="image">Showcase Image (Public)</option>
                            <option value="document">Floor Plan / Document (Authenticated)</option>
                          </select>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          id="isCoverCheckbox"
                          checked={isCover}
                          onChange={(e) => setIsCover(e.target.checked)}
                          className="rounded text-[#2563EB] focus:ring-[#2563EB]"
                        />
                        <label htmlFor="isCoverCheckbox" className="text-xs font-semibold text-[#102A43]">
                          Set as primary cover photo for listing
                        </label>
                      </div>
                    </div>
                  ) : (
                    /* Manual Asset ID Entry */
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-semibold text-[#102A43] mb-1">
                          Asset ID / Public ID <span className="text-rose-500">*</span>
                        </label>
                        <input
                          type="text"
                          required
                          value={mediaAssetId}
                          onChange={(e) => setMediaAssetId(e.target.value)}
                          placeholder="e.g. properties/hostel_front_view"
                          className="w-full text-xs px-3 py-2 rounded-xl border border-[#E2E8F0] bg-white text-[#102A43]"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-[#102A43] mb-1">
                          Caption
                        </label>
                        <input
                          type="text"
                          value={mediaCaption}
                          onChange={(e) => setMediaCaption(e.target.value)}
                          placeholder="e.g. Spacious Double Sharing Room"
                          className="w-full text-xs px-3 py-2 rounded-xl border border-[#E2E8F0] bg-white text-[#102A43]"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-[#102A43] mb-1">
                          Category
                        </label>
                        <select
                          value={mediaCategory}
                          onChange={(e) => setMediaCategory(e.target.value as PropertyMediaCategory)}
                          className="w-full text-xs px-3 py-2 rounded-xl border border-[#E2E8F0] bg-white text-[#102A43]"
                        >
                          <option value="image">Showcase Image</option>
                          <option value="document">Floor Plan / Document</option>
                        </select>
                      </div>

                      <div className="flex items-center gap-2 pt-6">
                        <input
                          type="checkbox"
                          id="isCoverCheckboxManual"
                          checked={isCover}
                          onChange={(e) => setIsCover(e.target.checked)}
                          className="rounded text-[#2563EB] focus:ring-[#2563EB]"
                        />
                        <label htmlFor="isCoverCheckboxManual" className="text-xs font-semibold text-[#102A43]">
                          Set as primary cover photo
                        </label>
                      </div>
                    </div>
                  )}

                  {uploadStatus && (
                    <div className="p-3 bg-[#EFF6FF] border border-[#BDD6EE] rounded-xl flex items-center gap-2.5 text-xs text-[#2563EB] font-semibold">
                      <div className="w-3.5 h-3.5 border-2 border-[#2563EB] border-t-transparent rounded-full animate-spin shrink-0" />
                      <span>{uploadStatus}</span>
                    </div>
                  )}

                  <div className="flex justify-end gap-2 pt-2 border-t border-[#E2E8F0]">
                    <button
                      type="button"
                      disabled={isUploading}
                      onClick={() => {
                        setIsAddingMedia(false);
                        handleClearSelectedFile();
                      }}
                      className="px-3.5 py-1.5 text-xs text-[#172B4D] hover:text-[#102A43] disabled:opacity-50"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={isUploading || isSaving}
                      onClick={handleAddMedia}
                      className="text-xs font-semibold px-4 py-2 rounded-xl bg-[#2563EB] text-white hover:bg-[#1D4ED8] disabled:opacity-60 flex items-center gap-2"
                    >
                      {isUploading ? (
                        <>
                          <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                          <span>Uploading...</span>
                        </>
                      ) : (
                        <span>{uploadMode === 'file' ? 'Upload & Save Photo' : 'Attach Asset ID'}</span>
                      )}
                    </button>
                  </div>
                </div>
              )}

              {/* Media List */}
              {property?.media && property.media.length > 0 ? (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                  {property.media.map((item: PropertyMedia, idx: number) => {
                    const isImageUrl =
                      item.category === 'image' &&
                      item.assetId &&
                      !item.assetId.endsWith('.pdf');
                    const imageUrl = item.assetId.startsWith('http')
                      ? item.assetId
                      : `https://res.cloudinary.com/rbxeal7i/image/upload/c_fill,w_300,h_200,q_auto,f_auto/${item.assetId}`;

                    return (
                      <div
                        key={item.id || idx}
                        className="relative p-3 bg-[#F8FAFC] rounded-2xl border border-[#E2E8F0] space-y-2 group shadow-2xs hover:shadow-xs transition-shadow"
                      >
                        <div className="w-full h-28 bg-[#E2E8F0]/60 rounded-xl overflow-hidden flex items-center justify-center text-xl relative">
                          {isImageUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={imageUrl}
                              alt={item.caption || 'Property image'}
                              className="w-full h-full object-cover"
                              onError={(e) => {
                                // If image fails to load via CDN, show fallback icon
                                (e.target as HTMLElement).style.display = 'none';
                              }}
                            />
                          ) : (
                            <span className="text-2xl">📄</span>
                          )}
                          {item.isCover && (
                            <span className="absolute top-2 left-2 text-[10px] bg-[#2563EB] text-white px-2 py-0.5 rounded-full font-bold shadow-xs">
                              Cover
                            </span>
                          )}
                        </div>

                        <div className="min-w-0">
                          <span className="text-[11px] font-bold text-[#102A43] truncate block" title={item.caption || item.assetId}>
                            {item.caption || item.assetId}
                          </span>
                          <div className="flex items-center gap-1.5 mt-0.5">
                            <span className="text-[10px] text-[#64748B] capitalize">
                              {item.category}
                            </span>
                            <span className="text-[10px] text-[#64748B]">•</span>
                            <span className="text-[10px] font-mono text-[#64748B] truncate max-w-[90px]" title={item.assetId}>
                              {item.assetId.split('/').pop()}
                            </span>
                          </div>
                        </div>

                        {item.id && (
                          <button
                            type="button"
                            onClick={() => handleRemoveMedia(item.id!)}
                            className="text-[11px] text-rose-600 hover:text-rose-800 font-semibold block pt-1 hover:underline"
                          >
                            Remove
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="p-6 text-center bg-[#F8FAFC] rounded-2xl border border-dashed border-[#E2E8F0]">
                  <p className="text-xs text-[#64748B]">
                    No media attached yet. Add photos to attract prospective residents.
                  </p>
                </div>
              )}
            </Card>

            {/* Bottom Actions */}
            <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-4 border-t border-[#E2E8F0]">
              <div className="flex items-center gap-2">
                {property && property.verificationStatus === 'unverified' && (
                  <button
                    type="button"
                    onClick={handleSubmitForVerification}
                    disabled={isSaving}
                    className="text-xs font-semibold px-4 py-2.5 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white transition-colors"
                  >
                    Submit for Verification
                  </button>
                )}
                {property && property.verificationStatus === 'changes_requested' && (
                  <span className="text-xs font-semibold text-amber-800 bg-amber-50 border border-amber-300 px-3 py-1.5 rounded-full">
                    Changes requested: Save your changes below to update the property for platform re-evaluation.
                  </span>
                )}
              </div>

              <div className="flex items-center gap-3">
                <Button href="/workspace/properties" variant="secondary" size="md">
                  Cancel
                </Button>
                <Button
                  href={`/workspace/properties/${propertyId}/inventory`}
                  variant="secondary"
                  size="md"
                >
                  📦 Inventory Builder →
                </Button>
                <Button type="submit" variant="primary" size="md" disabled={isSaving}>
                  {isSaving ? 'Saving & Redirecting...' : 'Save & Continue to Inventory →'}
                </Button>
              </div>
            </div>
          </form>
        )}
      </div>
    </>
  );
}
