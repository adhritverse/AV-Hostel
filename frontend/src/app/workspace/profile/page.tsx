'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useUser, useClerk } from '@clerk/nextjs';
import { AppShell } from '../../../components/shell/AppShell';
import { useWorkspace } from '../../../hooks/useWorkspace';
import { usePermissions } from '../../../hooks/usePermissions';
import { Card } from '../../../design-system/Card';
import { Badge } from '../../../design-system/Badge';
import { Button } from '../../../design-system/Button';
import { ROLE_KEYS } from '../../../types/auth';

type ActiveTab = 'profile' | 'security' | 'sessions' | 'developer';

export default function NativeProfilePage() {
  const { user: clerkUser, isLoaded: isClerkLoaded } = useUser();
  const { signOut } = useClerk();
  const { user: dbUser, updateProfile, activeRoleKey } = useWorkspace();
  const { isSuperAdmin } = usePermissions();

  const [activeTab, setActiveTab] = useState<ActiveTab>('profile');

  // Handle URL hash routing
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const hash = window.location.hash.replace('#', '');
      if (['profile', 'security', 'sessions', 'developer'].includes(hash)) {
        setActiveTab(hash as ActiveTab);
      }
    }
  }, []);

  // Form State: Personal Information
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [phone, setPhone] = useState('');
  const [isSavingProfile, setIsSavingProfile] = useState(false);

  // Password state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isUpdatingPassword, setIsUpdatingPassword] = useState(false);

  // Status feedback
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Active Sessions State
  const [sessions, setSessions] = useState<any[]>([]);
  const [isLoadingSessions, setIsLoadingSessions] = useState(false);
  const [revokingSessionId, setRevokingSessionId] = useState<string | null>(null);

  // 2FA Setup State
  const [totpSecret, setTotpSecret] = useState<any | null>(null);
  const [totpCode, setTotpCode] = useState('');
  const [isSettingUp2FA, setIsSettingUp2FA] = useState(false);
  const [isVerifying2FA, setIsVerifying2FA] = useState(false);
  const [isDisabling2FA, setIsDisabling2FA] = useState(false);
  const [backupCodes, setBackupCodes] = useState<string[]>([]);

  // Populate form from Clerk and Backend user state
  useEffect(() => {
    if (clerkUser) {
      setFirstName(clerkUser.firstName || '');
      setLastName(clerkUser.lastName || '');
    }
    if (dbUser) {
      setDisplayName(dbUser.displayName || '');
      setPhone(dbUser.phone || '');
    }
  }, [clerkUser, dbUser]);

  // Load User Active Sessions from Clerk
  const loadSessions = async () => {
    if (!clerkUser) return;
    try {
      setIsLoadingSessions(true);
      const userSessions = await clerkUser.getSessions();
      setSessions(userSessions || []);
    } catch {
      // Fallback if session listing fails
      setSessions([]);
    } finally {
      setIsLoadingSessions(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'sessions') {
      void loadSessions();
    }
  }, [activeTab, clerkUser]);

  // Handle Personal Details Update
  const handleProfileSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSuccessMessage(null);
    setErrorMessage(null);
    setIsSavingProfile(true);

    try {
      // 1. Update Clerk user identity
      if (clerkUser) {
        await clerkUser.update({
          firstName: firstName.trim() || undefined,
          lastName: lastName.trim() || undefined,
        });
      }

      // 2. Update Database Profile
      const combinedName = `${firstName.trim()} ${lastName.trim()}`.trim() || displayName.trim();
      await updateProfile({
        displayName: combinedName,
        phone: phone.trim() || undefined,
      });

      setSuccessMessage('Your profile and contact details have been updated.');
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to update personal details.');
    } finally {
      setIsSavingProfile(false);
    }
  };

  // Handle Native Password Update via Clerk
  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSuccessMessage(null);
    setErrorMessage(null);

    if (newPassword !== confirmPassword) {
      setErrorMessage('New passwords do not match. Please verify and retry.');
      return;
    }
    if (newPassword.length < 8) {
      setErrorMessage('Password must be at least 8 characters in length.');
      return;
    }

    setIsUpdatingPassword(true);
    try {
      if (!clerkUser) throw new Error('Authentication session unavailable.');
      await clerkUser.updatePassword({
        currentPassword: currentPassword || undefined,
        newPassword,
      });

      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setSuccessMessage('Your password has been changed securely.');
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to update password.');
    } finally {
      setIsUpdatingPassword(false);
    }
  };

  // Start 2FA Setup
  const handleStart2FASetup = async () => {
    if (!clerkUser) return;
    setErrorMessage(null);
    setSuccessMessage(null);
    setIsSettingUp2FA(true);
    try {
      const totp = await clerkUser.createTOTP();
      setTotpSecret(totp);
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Could not initiate 2FA setup. Check if Multi-Factor is enabled in Clerk dashboard.'
      );
      setTotpSecret(null);
    } finally {
      setIsSettingUp2FA(false);
    }
  };

  // Verify and activate 2FA
  const handleVerify2FA = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!clerkUser || !totpCode.trim()) return;
    setErrorMessage(null);
    setSuccessMessage(null);
    setIsVerifying2FA(true);
    try {
      const res = await clerkUser.verifyTOTP({ code: totpCode.trim() });
      if (res.backupCodes && res.backupCodes.length > 0) {
        setBackupCodes(res.backupCodes);
      }
      setTotpSecret(null);
      setTotpCode('');
      setSuccessMessage('Two-Factor Authentication (2FA) is now verified and active on your account!');
      await clerkUser.reload();
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Invalid verification code. Please check your authenticator app.');
    } finally {
      setIsVerifying2FA(false);
    }
  };

  // Disable 2FA
  const handleDisable2FA = async () => {
    if (!clerkUser) return;
    setErrorMessage(null);
    setSuccessMessage(null);
    setIsDisabling2FA(true);
    try {
      await clerkUser.disableTOTP();
      setSuccessMessage('Two-Factor Authentication has been disabled.');
      await clerkUser.reload();
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to disable 2FA.');
    } finally {
      setIsDisabling2FA(false);
    }
  };

  // Revoke a secondary session
  const handleRevokeSession = async (sessionId: string) => {
    try {
      setRevokingSessionId(sessionId);
      const targetSession = sessions.find((s) => s.id === sessionId);
      if (targetSession) {
        await targetSession.revoke();
        setSessions((prev) => prev.filter((s) => s.id !== sessionId));
        setSuccessMessage('Selected device session has been signed out.');
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Could not revoke session.');
    } finally {
      setRevokingSessionId(null);
    }
  };

  const userInitial = (firstName || dbUser?.displayName || 'A').charAt(0).toUpperCase();

  return (
    <AppShell>
      <div className="max-w-5xl mx-auto space-y-6 font-sans">
        {/* Compact Navigation Breadcrumbs & Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-slate-200/80 pb-4">
          <div>
            <nav className="flex items-center gap-1.5 text-xs text-slate-500 mb-1">
              <Link href="/workspace" className="hover:text-slate-800 transition-colors">
                Workspace
              </Link>
              <span>/</span>
              <span className="text-slate-800 font-medium">Account Settings</span>
            </nav>
            <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-slate-900">
              Account & Security Settings
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
              Manage personal credentials, two-factor authentication, active devices, and role privileges.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <Badge variant="lime" dot>
              {dbUser?.status === 'active' ? 'Active Verified' : dbUser?.status || 'Active'}
            </Badge>
          </div>
        </div>

        {/* Global Feedback Banners */}
        {successMessage && (
          <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs rounded-xl flex items-center justify-between animate-in fade-in">
            <div className="flex items-center gap-2">
              <svg className="w-4 h-4 text-emerald-600 shrink-0" fill="currentColor" viewBox="0 0 20 20">
                <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
              </svg>
              <span>{successMessage}</span>
            </div>
            <button onClick={() => setSuccessMessage(null)} className="font-bold text-emerald-700 hover:text-emerald-900">
              ✕
            </button>
          </div>
        )}

        {errorMessage && (
          <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 text-xs rounded-xl flex items-center justify-between animate-in fade-in">
            <span>{errorMessage}</span>
            <button onClick={() => setErrorMessage(null)} className="font-bold text-rose-700 hover:text-rose-900">
              ✕
            </button>
          </div>
        )}

        {/* Tab Navigation Toolbar */}
        <div className="flex items-center gap-2 border-b border-slate-200 overflow-x-auto pb-px scrollbar-none">
          <button
            type="button"
            onClick={() => setActiveTab('profile')}
            className={`flex items-center gap-2 px-3 py-2 text-xs font-medium border-b-2 transition-colors whitespace-nowrap ${
              activeTab === 'profile'
                ? 'border-blue-600 text-blue-600'
                : 'border-transparent text-slate-600 hover:text-slate-900 hover:border-slate-300'
            }`}
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.75">
              <path strokeLinecap="round" strokeLinejoin="round" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
            </svg>
            Personal Information
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('security')}
            className={`flex items-center gap-2 px-3 py-2 text-xs font-medium border-b-2 transition-colors whitespace-nowrap ${
              activeTab === 'security'
                ? 'border-blue-600 text-blue-600'
                : 'border-transparent text-slate-600 hover:text-slate-900 hover:border-slate-300'
            }`}
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.75">
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
            </svg>
            Login & Security
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('sessions')}
            className={`flex items-center gap-2 px-3 py-2 text-xs font-medium border-b-2 transition-colors whitespace-nowrap ${
              activeTab === 'sessions'
                ? 'border-blue-600 text-blue-600'
                : 'border-transparent text-slate-600 hover:text-slate-900 hover:border-slate-300'
            }`}
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.75">
              <path strokeLinecap="round" strokeLinejoin="round" d="M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
            </svg>
            Active Devices & Sessions
          </button>

          {/* Super Admin Restricted Tab - API & Developer Credentials */}
          {isSuperAdmin && (
            <button
              type="button"
              onClick={() => setActiveTab('developer')}
              className={`flex items-center gap-2 px-3 py-2 text-xs font-medium border-b-2 transition-colors whitespace-nowrap ${
                activeTab === 'developer'
                  ? 'border-blue-600 text-blue-600'
                  : 'border-transparent text-slate-600 hover:text-slate-900 hover:border-slate-300'
              }`}
            >
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.75">
                <path strokeLinecap="round" strokeLinejoin="round" d="M10 20l4-16m4 4l4 4-4 4M6 16l-4-4 4-4" />
              </svg>
              Developer & API Gateway
            </button>
          )}
        </div>

        {/* TAB 1: Personal Information */}
        {activeTab === 'profile' && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <Card variant="base" padding="lg" rounded="card" className="md:col-span-2 space-y-5 bg-white border border-slate-200/90 shadow-2xs">
              <div className="flex items-center gap-4 pb-4 border-b border-slate-100">
                <div className="w-14 h-14 rounded-full bg-blue-50 text-blue-600 font-bold text-lg flex items-center justify-center border border-blue-200 overflow-hidden shrink-0 shadow-2xs">
                  {clerkUser?.imageUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={clerkUser.imageUrl} alt="Profile" className="w-full h-full object-cover" />
                  ) : (
                    <span>{userInitial}</span>
                  )}
                </div>
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">Profile Photo & Identity</h2>
                  <p className="text-xs text-slate-500">
                    Your avatar and contact information are synchronized across the verified AV Hostel ecosystem.
                  </p>
                </div>
              </div>

              <form onSubmit={handleProfileSubmit} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">First Name</label>
                    <input
                      type="text"
                      value={firstName}
                      onChange={(e) => setFirstName(e.target.value)}
                      className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 bg-slate-50/50 text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-colors"
                      placeholder="First name"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Last Name</label>
                    <input
                      type="text"
                      value={lastName}
                      onChange={(e) => setLastName(e.target.value)}
                      className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 bg-slate-50/50 text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-colors"
                      placeholder="Last name"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Display Alias</label>
                  <input
                    type="text"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    required
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 bg-slate-50/50 text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-colors"
                    placeholder="e.g. Alex Kumar"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Contact Phone</label>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 bg-slate-50/50 text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-colors"
                    placeholder="+91 98765 43210"
                  />
                  <span className="text-[11px] text-slate-500 mt-1 block">
                    Used by wardens and hostel owners for urgent verification and room notices.
                  </span>
                </div>

                <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
                  <Button
                    type="submit"
                    variant="primary"
                    size="sm"
                    disabled={isSavingProfile}
                  >
                    {isSavingProfile ? 'Saving...' : 'Save Profile Changes'}
                  </Button>
                </div>
              </form>
            </Card>

            {/* Read-Only Identity Card */}
            <Card variant="soft" padding="lg" rounded="card" className="space-y-4 bg-slate-50/80 border border-slate-200/80 shadow-2xs h-fit">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Managed Identity
              </h3>
              <div className="space-y-3 text-xs">
                <div className="p-3 bg-white rounded-lg border border-slate-200/80">
                  <span className="text-[10px] text-slate-400 uppercase tracking-wider block">Primary Email</span>
                  <span className="font-medium text-slate-900 break-all block mt-0.5">
                    {clerkUser?.primaryEmailAddress?.emailAddress || dbUser?.email}
                  </span>
                </div>

                <div className="p-3 bg-white rounded-lg border border-slate-200/80">
                  <span className="text-[10px] text-slate-400 uppercase tracking-wider block">Assigned Role</span>
                  <span className="font-semibold text-blue-700 capitalize block mt-0.5">
                    {activeRoleKey?.replace('_', ' ') || 'Student Resident'}
                  </span>
                </div>

                <div className="p-3 bg-white rounded-lg border border-slate-200/80">
                  <span className="text-[10px] text-slate-400 uppercase tracking-wider block">Account Created</span>
                  <span className="text-slate-700 block mt-0.5">
                    {clerkUser?.createdAt ? new Date(clerkUser.createdAt).toLocaleDateString() : 'N/A'}
                  </span>
                </div>
              </div>
            </Card>
          </div>
        )}

        {/* TAB 2: Login & Security */}
        {activeTab === 'security' && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <Card variant="base" padding="lg" rounded="card" className="md:col-span-2 space-y-6 bg-white border border-slate-200/90 shadow-2xs">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">Change Password</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Update your authentication password managed via Clerk security.
                </p>
              </div>

              <form onSubmit={handlePasswordSubmit} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Current Password</label>
                  <input
                    type="password"
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 bg-slate-50/50 text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-colors"
                    placeholder="Enter current password"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">New Password</label>
                    <input
                      type="password"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      required
                      className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 bg-slate-50/50 text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-colors"
                      placeholder="Minimum 8 characters"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Confirm New Password</label>
                    <input
                      type="password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      required
                      className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 bg-slate-50/50 text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-colors"
                      placeholder="Confirm password"
                    />
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-100 flex justify-end">
                  <Button
                    type="submit"
                    variant="primary"
                    size="sm"
                    disabled={isUpdatingPassword}
                  >
                    {isUpdatingPassword ? 'Updating Password...' : 'Update Password'}
                  </Button>
                </div>
              </form>
            </Card>

            {/* Two-Factor Authentication Status Card */}
            <Card variant="soft" padding="lg" rounded="card" className="space-y-4 bg-slate-50/80 border border-slate-200/80 shadow-2xs h-fit">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Two-Factor Security
              </h3>

              <div className="p-3.5 bg-white rounded-lg border border-slate-200/80 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-slate-800">2FA Verification</span>
                  <span
                    className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                      clerkUser?.twoFactorEnabled
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : 'bg-amber-50 text-amber-700 border border-amber-200'
                    }`}
                  >
                    {clerkUser?.twoFactorEnabled ? 'Enabled' : 'Not Configured'}
                  </span>
                </div>
                <p className="text-[11px] text-slate-500">
                  Protects your AV Hostel account using time-based authenticator codes (TOTP) upon logging in.
                </p>

                {/* 2FA Action Button */}
                <div className="pt-2 border-t border-slate-100 flex items-center justify-between">
                  {clerkUser?.twoFactorEnabled ? (
                    <button
                      type="button"
                      onClick={handleDisable2FA}
                      disabled={isDisabling2FA}
                      className="px-2.5 py-1 text-xs font-medium rounded-lg text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 transition-colors disabled:opacity-50"
                    >
                      {isDisabling2FA ? 'Disabling...' : 'Disable 2FA'}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={handleStart2FASetup}
                      disabled={isSettingUp2FA}
                      className="px-2.5 py-1 text-xs font-semibold rounded-lg text-white bg-blue-600 hover:bg-blue-700 shadow-2xs transition-colors disabled:opacity-50"
                    >
                      {isSettingUp2FA ? 'Loading Secret...' : 'Set Up 2FA'}
                    </button>
                  )}
                </div>
              </div>

              {/* 2FA Interactive Setup Card / Modal Inline */}
              {totpSecret && (
                <div className="p-4 bg-white rounded-xl border border-blue-200 shadow-md space-y-3 animate-in fade-in">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-900">Scan Authenticator QR</span>
                    <button
                      type="button"
                      onClick={() => setTotpSecret(null)}
                      className="text-slate-400 hover:text-slate-600 text-xs font-bold"
                    >
                      ✕
                    </button>
                  </div>
                  <p className="text-[11px] text-slate-600 leading-normal">
                    Open Google Authenticator, 1Password, or Apple Keychain and add code using the secret below:
                  </p>
                  <div className="p-2.5 bg-slate-50 rounded-lg border border-slate-200 font-mono text-[11px] text-blue-700 break-all select-all text-center">
                    {totpSecret.secret}
                  </div>
                  <form onSubmit={handleVerify2FA} className="space-y-2 pt-1">
                    <input
                      type="text"
                      maxLength={6}
                      value={totpCode}
                      onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, ''))}
                      placeholder="Enter 6-digit code"
                      className="w-full text-center tracking-widest text-sm font-mono px-3 py-1.5 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                    />
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => setTotpSecret(null)}
                        className="w-1/2 py-1.5 text-xs font-medium rounded-lg text-slate-600 bg-slate-100 hover:bg-slate-200 transition-colors"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={totpCode.length !== 6 || isVerifying2FA}
                        className="w-1/2 py-1.5 text-xs font-semibold rounded-lg text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50 transition-colors"
                      >
                        {isVerifying2FA ? 'Verifying...' : 'Activate 2FA'}
                      </button>
                    </div>
                  </form>
                </div>
              )}

              {/* Display Backup Codes if freshly verified */}
              {backupCodes.length > 0 && (
                <div className="p-3 bg-amber-50 rounded-xl border border-amber-200 text-xs space-y-2">
                  <span className="font-semibold text-amber-900 block">Save Your 2FA Backup Codes:</span>
                  <div className="grid grid-cols-2 gap-1 font-mono text-[10px] text-amber-800 bg-white p-2 rounded border border-amber-200">
                    {backupCodes.map((c, i) => (
                      <span key={i}>{c}</span>
                    ))}
                  </div>
                  <p className="text-[10px] text-amber-700">Store these securely in case you lose your device.</p>
                </div>
              )}

              {/* Connected Accounts */}
              <div className="p-3.5 bg-white rounded-lg border border-slate-200/80 space-y-2">
                <span className="text-xs font-medium text-slate-800 block">Connected Login Identity</span>
                <div className="space-y-1">
                  {(clerkUser?.externalAccounts || []).length > 0 ? (
                    clerkUser?.externalAccounts.map((acc) => (
                      <div key={acc.id} className="text-xs text-slate-600 flex items-center justify-between py-1">
                        <span className="capitalize">{acc.provider} SSO</span>
                        <span className="text-[10px] font-mono text-slate-400">{acc.emailAddress}</span>
                      </div>
                    ))
                  ) : (
                    <p className="text-[11px] text-slate-500">Standard Email & Password Authentication.</p>
                  )}
                </div>
              </div>
            </Card>
          </div>
        )}

        {/* TAB 3: Active Devices & Sessions */}
        {activeTab === 'sessions' && (
          <Card variant="base" padding="lg" rounded="card" className="space-y-5 bg-white border border-slate-200/90 shadow-2xs">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">Active Devices & Sessions</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Inspect logged-in web browsers and terminate unrecognized sessions.
                </p>
              </div>
              <button
                type="button"
                onClick={loadSessions}
                disabled={isLoadingSessions}
                className="text-xs text-blue-600 hover:text-blue-700 font-medium disabled:opacity-50"
              >
                {isLoadingSessions ? 'Refreshing...' : 'Refresh List'}
              </button>
            </div>

            <div className="space-y-3">
              {isLoadingSessions ? (
                <div className="py-8 text-center text-xs text-slate-400">Loading active sessions...</div>
              ) : sessions.length === 0 ? (
                <div className="p-4 bg-slate-50 rounded-lg text-xs text-slate-500 text-center">
                  Current browser session active. No external devices detected.
                </div>
              ) : (
                sessions.map((s) => {
                  const isCurrent = s.status === 'active';
                  return (
                    <div
                      key={s.id}
                      className="p-3.5 rounded-xl border border-slate-200/80 bg-slate-50/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-slate-900">
                            {s.latestActivity?.browserName || 'Web Browser'} on {s.latestActivity?.deviceType || 'Computer'}
                          </span>
                          {isCurrent && (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                              Current Session
                            </span>
                          )}
                        </div>
                        <p className="text-slate-500 font-mono text-[10px]">
                          Session ID: {s.id.slice(-8)} • Last active: {new Date(s.lastActiveAt).toLocaleString()}
                        </p>
                      </div>

                      {!isCurrent && (
                        <button
                          type="button"
                          onClick={() => handleRevokeSession(s.id)}
                          disabled={revokingSessionId === s.id}
                          className="px-2.5 py-1 text-xs font-medium rounded-lg text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 transition-colors w-fit"
                        >
                          {revokingSessionId === s.id ? 'Revoking...' : 'Revoke Session'}
                        </button>
                      )}
                    </div>
                  );
                })
              )}
            </div>

            {/* Account Sign Out Action */}
            <div className="pt-4 border-t border-slate-100 flex items-center justify-between">
              <span className="text-xs text-slate-500">Sign out of your AV Hostel account on this device.</span>
              <button
                type="button"
                onClick={() => signOut()}
                className="px-3 py-1.5 text-xs font-semibold rounded-lg text-rose-600 bg-rose-50 hover:bg-rose-100 border border-rose-200 transition-colors"
              >
                Sign Out Everywhere
              </button>
            </div>
          </Card>
        )}

        {/* TAB 4: Super Admin Restricted Developer & API Gateway */}
        {activeTab === 'developer' && isSuperAdmin && (
          <Card variant="base" padding="lg" rounded="card" className="space-y-5 bg-white border border-slate-200/90 shadow-2xs">
            <div className="border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold uppercase bg-slate-900 text-white">
                  Restricted
                </span>
                <h2 className="text-sm font-semibold text-slate-900">Platform API & Gateway Governance</h2>
              </div>
              <p className="text-xs text-slate-500 mt-1">
                Restricted to authorized Super Administrators only. Normal tenants, wardens, and owners have zero exposure to API credential provisioning.
              </p>
            </div>

            <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="text-xs font-semibold text-slate-900">Backend System Telemetry Endpoint</h4>
                  <p className="text-[11px] text-slate-500">Authenticated server-to-server endpoints.</p>
                </div>
                <Badge variant="brand" size="sm">Active Protected</Badge>
              </div>
              <div className="p-2.5 bg-white rounded-lg border border-slate-200 text-xs font-mono text-slate-600 select-all">
                https://api.avhostel.internal/v1/telemetry
              </div>
            </div>
          </Card>
        )}
      </div>
    </AppShell>
  );
}
