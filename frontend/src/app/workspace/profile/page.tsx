'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { AppShell } from '../../../components/shell/AppShell';
import { useWorkspace } from '../../../hooks/useWorkspace';
import { Card } from '../../../design-system/Card';
import { Button } from '../../../design-system/Button';
import { Badge } from '../../../design-system/Badge';
import { SanitizedUser, UpdateProfilePayload } from '../../../types/auth';

interface ProfileFormProps {
  user: SanitizedUser;
  updateProfile: (payload: UpdateProfilePayload) => Promise<boolean>;
}

const ProfileForm: React.FC<ProfileFormProps> = ({ user, updateProfile }) => {
  const [displayName, setDisplayName] = useState(user.displayName || '');
  const [phone, setPhone] = useState(user.phone || '');
  const [avatarAssetId, setAvatarAssetId] = useState(user.avatarAssetId || '');

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSuccessMessage(null);
    setFormError(null);

    if (!displayName.trim()) {
      setFormError('Display name is required.');
      return;
    }

    setIsSubmitting(true);
    try {
      const ok = await updateProfile({
        displayName: displayName.trim(),
        phone: phone.trim() || undefined,
        avatarAssetId: avatarAssetId.trim() || undefined,
      });

      if (ok) {
        setSuccessMessage('Profile information saved successfully.');
      }
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to update profile.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Feedback Messages */}
      {successMessage && (
        <div className="p-4 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs rounded-2xl flex items-center gap-2 animate-in fade-in">
          <svg className="w-4 h-4 text-emerald-600 shrink-0" fill="currentColor" viewBox="0 0 20 20">
            <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
          </svg>
          <span>{successMessage}</span>
        </div>
      )}

      {formError && (
        <div className="p-4 bg-red-50 border border-red-200 text-red-800 text-xs rounded-2xl">
          {formError}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Editable Application Fields */}
        <Card variant="base" padding="lg" rounded="card" className="md:col-span-2 space-y-5">
          <h2 className="text-base font-bold text-[#102A43]">
            Editable Details (SRS §6.1, §7.2)
          </h2>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold uppercase text-[#172B4D] mb-1.5 tracking-wider">
                Display Name
              </label>
              <input
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                required
                className="w-full px-4 py-2.5 rounded-xl border border-[#E2E8F0] text-sm text-[#102A43] bg-[#F8FAFC] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 focus:border-[#2563EB] transition-all"
                placeholder="e.g. Alex Kumar"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase text-[#172B4D] mb-1.5 tracking-wider">
                Contact Phone Number
              </label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full px-4 py-2.5 rounded-xl border border-[#E2E8F0] text-sm text-[#102A43] bg-[#F8FAFC] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 focus:border-[#2563EB] transition-all"
                placeholder="+91 98765 43210"
              />
              <span className="text-[11px] text-[#64748B] mt-1 block">
                Used by wardens and hostel owners for urgent stay notifications.
              </span>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase text-[#172B4D] mb-1.5 tracking-wider">
                Avatar Asset ID (Cloudinary Reference)
              </label>
              <input
                type="text"
                value={avatarAssetId}
                onChange={(e) => setAvatarAssetId(e.target.value)}
                className="w-full px-4 py-2.5 rounded-xl border border-[#E2E8F0] text-xs font-mono text-[#102A43] bg-[#F8FAFC] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 focus:border-[#2563EB] transition-all"
                placeholder="e.g. user_avatars/alex_profile"
              />
            </div>

            <div className="pt-2 flex items-center justify-end gap-3">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setDisplayName(user.displayName)}
              >
                Reset
              </Button>
              <Button
                type="submit"
                variant="primary"
                size="sm"
                disabled={isSubmitting}
              >
                {isSubmitting ? 'Saving...' : 'Save Profile Changes'}
              </Button>
            </div>
          </form>
        </Card>

        {/* Immutable Identity Fields */}
        <Card variant="soft" padding="lg" rounded="card" className="space-y-4">
          <h3 className="text-sm font-bold text-[#102A43]">Managed Identity</h3>
          <p className="text-xs text-[#64748B]">
            These properties are managed via Clerk single sign-on and database records.
          </p>

          <div className="space-y-3 text-xs">
            <div className="p-3 bg-white rounded-xl border border-[#E2E8F0]">
              <span className="block text-[10px] font-semibold uppercase text-[#64748B]">
                Primary Email
              </span>
              <span className="font-semibold text-[#102A43] break-all block mt-0.5">
                {user.email}
              </span>
            </div>

            <div className="p-3 bg-white rounded-xl border border-[#E2E8F0]">
              <span className="block text-[10px] font-semibold uppercase text-[#64748B]">
                Clerk Identity ID
              </span>
              <code className="font-mono text-[11px] text-[#64748B] break-all block mt-0.5">
                {user.clerkUserId}
              </code>
            </div>

            <div className="p-3 bg-white rounded-xl border border-[#E2E8F0]">
              <span className="block text-[10px] font-semibold uppercase text-[#64748B]">
                Member Since
              </span>
              <span className="text-[#102A43] font-medium block mt-0.5">
                {user.createdAt ? new Date(user.createdAt).toLocaleDateString() : 'N/A'}
              </span>
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
};

export default function ProfilePage() {
  const { user, updateProfile } = useWorkspace();

  return (
    <AppShell>
      <div className="max-w-4xl mx-auto space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <div className="inline-flex items-center gap-2 mb-2">
              <Link
                href="/workspace"
                className="text-xs font-semibold text-[#64748B] hover:text-[#2563EB] transition-colors"
              >
                ← Back to Workspace
              </Link>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[#102A43] tracking-tight">
              Application Profile Settings
            </h1>
            <p className="mt-1 text-xs sm:text-sm text-[#172B4D]">
              Manage your personal identity details visible across hostel communications.
            </p>
          </div>

          <Badge variant="lime" dot>
            {user?.status === 'active' ? 'Active Account' : user?.status || 'Active'}
          </Badge>
        </div>

        {user ? (
          <ProfileForm user={user} updateProfile={updateProfile} />
        ) : (
          <div className="p-8 text-center text-xs text-[#64748B]">
            Loading profile information...
          </div>
        )}
      </div>
    </AppShell>
  );
}
