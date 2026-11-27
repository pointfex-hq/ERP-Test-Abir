import React, { useEffect, useState } from 'react';
import { CheckCircle2, KeyRound, Save, ShieldCheck, User as UserIcon } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { authApi, extractApiErrorMessage } from '../api/client';
import { Avatar } from '../components/Avatar';
import { StatusBadge } from '../components/StatusBadge';
import { ThemeToggle } from '../components/ThemeToggle';

const INPUT_CLASS =
  'w-full rounded-xl border border-gray-200 bg-white px-3.5 py-2 text-sm text-gray-900 outline-none focus:border-gray-900 focus:ring-2 focus:ring-gray-900/10 dark:border-[#242934] dark:bg-[#1A1E26] dark:text-gray-100 dark:placeholder-gray-500 dark:focus:border-amber-400 dark:focus:ring-amber-400/20';

export const ProfileSettingsPage: React.FC = () => {
  const { user, refreshProfile } = useAuth();

  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [profilePicture, setProfilePicture] = useState('');
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileSuccess, setProfileSuccess] = useState<string | null>(null);
  const [profileError, setProfileError] = useState<string | null>(null);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordSaving, setPasswordSaving] = useState(false);
  const [passwordSuccess, setPasswordSuccess] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);

  useEffect(() => {
    if (user) {
      setFullName(user.fullName);
      setPhone(user.phone || '');
      setProfilePicture(user.profilePicture || '');
    }
  }, [user]);

  if (!user) return null;

  const handleProfileSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileError(null);
    setProfileSuccess(null);
    setProfileSaving(true);
    try {
      await authApi.updateProfile({
        fullName: fullName.trim(),
        phone: phone.trim() || null,
        profilePicture: profilePicture.trim() || null,
      });
      await refreshProfile();
      setProfileSuccess('Profile updated.');
    } catch (err) {
      setProfileError(extractApiErrorMessage(err));
    } finally {
      setProfileSaving(false);
    }
  };

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordError(null);
    setPasswordSuccess(null);

    if (newPassword !== confirmPassword) {
      setPasswordError('New passwords do not match.');
      return;
    }

    setPasswordSaving(true);
    try {
      const res = await authApi.changePassword({
        currentPassword,
        newPassword,
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPasswordSuccess(res.message);
    } catch (err) {
      setPasswordError(extractApiErrorMessage(err));
    } finally {
      setPasswordSaving(false);
    }
  };

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      {/* Left Column: Profile Summary & Theme */}
      <div className="space-y-6 lg:col-span-5">
        <div className="rounded-2xl border border-gray-200/80 bg-white p-6 shadow-sm dark:border-[#242934] dark:bg-[#13161C]">
          <div className="flex items-center gap-4">
            <Avatar
              name={fullName || user.fullName}
              src={profilePicture || user.profilePicture}
              size="lg"
            />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="truncate text-lg font-bold text-gray-900 dark:text-gray-100">
                  {user.fullName}
                </h2>
                {user.isProtected && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-800 dark:bg-amber-500/20 dark:text-amber-300">
                    <ShieldCheck className="h-3 w-3" />
                    Protected
                  </span>
                )}
              </div>
              <p className="truncate text-sm text-gray-500 dark:text-gray-400">
                {user.email}
              </p>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <span className="rounded-lg bg-gray-100 px-2.5 py-0.5 text-xs font-medium text-gray-700 dark:bg-[#1A1E26] dark:text-gray-300">
                  {user.role.name}
                </span>
                <StatusBadge status={user.status} />
              </div>
            </div>
          </div>

          <div className="mt-5 border-t border-gray-100 pt-4 text-xs text-gray-500 dark:border-[#242934] dark:text-gray-400">
            <div className="flex items-center justify-between py-1">
              <span>Joined</span>
              <span className="font-medium text-gray-900 dark:text-gray-200">
                {new Date(user.createdAt).toLocaleDateString('en-US', {
                  timeZone: 'Asia/Dhaka',
                  year: 'numeric',
                  month: 'short',
                  day: 'numeric',
                })}
              </span>
            </div>
            <div className="flex items-center justify-between py-1">
              <span>Phone</span>
              <span className="font-medium text-gray-900 dark:text-gray-200">
                {user.phone || '—'}
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between rounded-2xl border border-gray-200/80 bg-white p-5 shadow-sm dark:border-[#242934] dark:bg-[#13161C]">
          <div>
            <h3 className="text-sm font-semibold text-gray-900 dark:text-gray-100">
              Appearance
            </h3>
            <p className="text-xs text-gray-500 dark:text-gray-400">
              Defaults to system preference
            </p>
          </div>
          <ThemeToggle />
        </div>
      </div>

      {/* Right Column: Editable Details & Password */}
      <div className="space-y-6 lg:col-span-7">
        <form
          onSubmit={handleProfileSubmit}
          className="space-y-4 rounded-2xl border border-gray-200/80 bg-white p-6 shadow-sm dark:border-[#242934] dark:bg-[#13161C]"
        >
          <div className="flex items-center gap-2 border-b border-gray-100 pb-3 dark:border-[#242934]">
            <UserIcon className="h-4 w-4 text-gray-500 dark:text-amber-400" />
            <h3 className="text-base font-semibold text-gray-900 dark:text-gray-100">
              Personal Information
            </h3>
          </div>

          {profileSuccess && (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{profileSuccess}</span>
            </div>
          )}

          {profileError && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-300">
              {profileError}
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-700 dark:text-gray-300">
                Full Name <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                required
                maxLength={100}
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-gray-700 dark:text-gray-300">
                Email
              </label>
              <input
                type="email"
                disabled
                value={user.email}
                className={`${INPUT_CLASS} cursor-not-allowed bg-gray-100 text-gray-500 dark:bg-[#111317] dark:text-gray-500`}
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-700 dark:text-gray-300">
                Phone Number
              </label>
              <input
                type="text"
                maxLength={20}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+880 1700-000000"
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-gray-700 dark:text-gray-300">
                Profile Picture URL
              </label>
              <input
                type="url"
                maxLength={500}
                value={profilePicture}
                onChange={(e) => setProfilePicture(e.target.value)}
                placeholder="https://..."
                className={INPUT_CLASS}
              />
            </div>
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="submit"
              disabled={profileSaving}
              className="inline-flex items-center gap-2 rounded-xl bg-[#111317] px-5 py-2 text-sm font-semibold text-white hover:bg-black disabled:opacity-50 dark:bg-amber-500 dark:text-[#111317] dark:hover:bg-amber-400"
            >
              <Save className="h-4 w-4" />
              <span>{profileSaving ? 'Saving...' : 'Save Changes'}</span>
            </button>
          </div>
        </form>

        {/* Password Section */}
        <div className="rounded-2xl border border-gray-200/80 bg-white p-6 shadow-sm dark:border-[#242934] dark:bg-[#13161C]">
          <div className="flex items-center gap-2 border-b border-gray-100 pb-3 dark:border-[#242934]">
            <KeyRound className="h-4 w-4 text-gray-500 dark:text-amber-400" />
            <h3 className="text-base font-semibold text-gray-900 dark:text-gray-100">
              Password
            </h3>
          </div>

          {user.isProtected ? (
            <p className="mt-4 text-sm text-gray-500 dark:text-gray-400">
              Protected CEO credentials cannot be changed through account settings.
            </p>
          ) : (
            <form onSubmit={handlePasswordSubmit} className="mt-4 space-y-4">
              {passwordSuccess && (
                <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  <span>{passwordSuccess}</span>
                </div>
              )}

              {passwordError && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-300">
                  {passwordError}
                </div>
              )}

              <div>
                <label className="mb-1 block text-xs font-medium text-gray-700 dark:text-gray-300">
                  Current Password
                </label>
                <input
                  type="password"
                  required
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  className={INPUT_CLASS}
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-gray-700 dark:text-gray-300">
                    New Password
                  </label>
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    className={INPUT_CLASS}
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-gray-700 dark:text-gray-300">
                    Confirm New Password
                  </label>
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className={INPUT_CLASS}
                  />
                </div>
              </div>

              <div className="flex justify-end pt-1">
                <button
                  type="submit"
                  disabled={passwordSaving}
                  className="rounded-xl border border-gray-200 bg-gray-900 px-5 py-2 text-sm font-semibold text-white hover:bg-black disabled:opacity-50 dark:border-[#242934] dark:bg-[#1A1E26] dark:hover:bg-[#222733]"
                >
                  {passwordSaving ? 'Updating...' : 'Update Password'}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
