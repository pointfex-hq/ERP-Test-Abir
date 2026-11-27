import React, { useEffect, useState } from 'react';
import {
  Calendar,
  Eye,
  EyeOff,
  Mail,
  Phone,
  Shield,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { Modal } from '../Modal';
import { Avatar } from '../Avatar';
import { StatusBadge } from '../StatusBadge';
import { extractApiErrorMessage, usersApi } from '../../api/client';
import { Role, User, UserStatus } from '../../types';

const INPUT_CLASS =
  'w-full rounded-xl border border-gray-200 bg-white px-3.5 py-2 text-sm text-gray-900 outline-none focus:border-gray-900 focus:ring-2 focus:ring-gray-900/10 dark:border-[#242934] dark:bg-[#1A1E26] dark:text-gray-100 dark:placeholder-gray-500 dark:focus:border-amber-400 dark:focus:ring-amber-400/20';

const LABEL_CLASS =
  'mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300';

interface AddPersonModalProps {
  isOpen: boolean;
  onClose: () => void;
  roles: Role[];
  onCreated: (user: User) => void;
}

export const AddPersonModal: React.FC<AddPersonModalProps> = ({
  isOpen,
  onClose,
  roles,
  onCreated,
}) => {
  const assignableRoles = roles.filter((r) => !r.isProtected);

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [phone, setPhone] = useState('');
  const [profilePicture, setProfilePicture] = useState('');
  const [roleId, setRoleId] = useState<string>('');
  const [status, setStatus] = useState<UserStatus>('ACTIVE');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setFullName('');
      setEmail('');
      setPassword('');
      setShowPassword(false);
      setPhone('');
      setProfilePicture('');
      const available = roles.filter((r) => !r.isProtected);
      const defaultRole =
        available.find((r) => r.name.toLowerCase() === 'developer') ||
        available[0];
      setRoleId(defaultRole ? String(defaultRole.id) : '');
      setStatus('ACTIVE');
      setError(null);
    }
  }, [isOpen, roles]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!roleId) {
      setError('Please select a designation/role.');
      return;
    }

    setIsSubmitting(true);
    try {
      const created = await usersApi.create({
        fullName: fullName.trim(),
        email: email.trim().toLowerCase(),
        password,
        phone: phone.trim() || null,
        profilePicture: profilePicture.trim() || null,
        roleId: Number(roleId),
        status,
      });
      onCreated(created);
      onClose();
    } catch (err) {
      setError(extractApiErrorMessage(err));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Add Person"
      subtitle="Create a new Pointfex member account and assign their organizational role."
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-300">
            {error}
          </div>
        )}

        <div>
          <label className={LABEL_CLASS}>
            Full name <span className="text-rose-500">*</span>
          </label>
          <input
            type="text"
            required
            maxLength={100}
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder="e.g. Nadia Rahman"
            className={INPUT_CLASS}
          />
        </div>

        <div>
          <label className={LABEL_CLASS}>
            Email address <span className="text-rose-500">*</span>
          </label>
          <input
            type="email"
            required
            maxLength={150}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="nadia@pointfex.com"
            className={INPUT_CLASS}
          />
        </div>

        <div>
          <label className={LABEL_CLASS}>
            Initial password <span className="text-rose-500">*</span>
          </label>
          <div className="relative">
            <input
              type={showPassword ? 'text' : 'password'}
              required
              minLength={8}
              maxLength={100}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Minimum 8 characters"
              className={`${INPUT_CLASS} pr-10`}
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-700 dark:hover:text-gray-200"
              aria-label={showPassword ? 'Hide password' : 'Show password'}
            >
              {showPassword ? (
                <EyeOff className="h-4 w-4" />
              ) : (
                <Eye className="h-4 w-4" />
              )}
            </button>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className={LABEL_CLASS}>
              Designation / Role <span className="text-rose-500">*</span>
            </label>
            <select
              required
              value={roleId}
              onChange={(e) => setRoleId(e.target.value)}
              className={INPUT_CLASS}
            >
              <option value="" disabled>
                Select role
              </option>
              {assignableRoles.map((role) => (
                <option key={role.id} value={role.id}>
                  {role.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className={LABEL_CLASS}>Account status</label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as UserStatus)}
              className={INPUT_CLASS}
            >
              <option value="ACTIVE">Active</option>
              <option value="INACTIVE">Inactive</option>
              <option value="SUSPENDED">Suspended</option>
            </select>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className={LABEL_CLASS}>
              Phone number{' '}
              <span className="text-xs text-gray-400">(optional)</span>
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
            <label className={LABEL_CLASS}>
              Profile picture URL{' '}
              <span className="text-xs text-gray-400">(optional)</span>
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

        <div className="flex items-center justify-end gap-2.5 border-t border-gray-100 pt-4 dark:border-[#242934]">
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="rounded-xl border border-gray-200 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50 dark:border-[#242934] dark:bg-[#1A1E26] dark:text-gray-200 dark:hover:bg-[#222733]"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={isSubmitting}
            className="rounded-xl bg-[#111317] px-5 py-2 text-sm font-semibold text-white hover:bg-black disabled:opacity-50 dark:bg-amber-500 dark:text-[#111317] dark:hover:bg-amber-400"
          >
            {isSubmitting ? 'Creating...' : 'Create Person'}
          </button>
        </div>
      </form>
    </Modal>
  );
};

interface ViewPersonModalProps {
  user: User | null;
  canEdit: boolean;
  onClose: () => void;
  onEdit: (user: User) => void;
}

export const ViewPersonModal: React.FC<ViewPersonModalProps> = ({
  user,
  canEdit,
  onClose,
  onEdit,
}) => {
  if (!user) return null;

  return (
    <Modal isOpen={Boolean(user)} onClose={onClose} title="Member Profile">
      <div className="space-y-5">
        <div className="flex items-center gap-4 rounded-2xl border border-gray-100 bg-gray-50/70 p-4 dark:border-[#242934] dark:bg-[#1A1E26]">
          <Avatar name={user.fullName} src={user.profilePicture} size="lg" />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="truncate text-lg font-bold text-gray-900 dark:text-gray-100">
                {user.fullName}
              </h3>
              {user.isProtected && (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800 dark:bg-amber-500/20 dark:text-amber-300">
                  <ShieldCheck className="h-3 w-3" />
                  Protected System Account
                </span>
              )}
            </div>
            <p className="mt-0.5 text-sm font-medium text-gray-600 dark:text-gray-300">
              {user.role.name}
            </p>
            <div className="mt-2">
              <StatusBadge status={user.status} />
            </div>
          </div>
        </div>

        <div className="grid gap-3 text-sm">
          <div className="flex items-center gap-3 rounded-xl border border-gray-100 px-3.5 py-2.5 dark:border-[#242934]">
            <Mail className="h-4 w-4 shrink-0 text-gray-400" />
            <div>
              <p className="text-xs text-gray-400">Email</p>
              <p className="font-medium text-gray-900 dark:text-gray-100">
                {user.email}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3 rounded-xl border border-gray-100 px-3.5 py-2.5 dark:border-[#242934]">
            <Phone className="h-4 w-4 shrink-0 text-gray-400" />
            <div>
              <p className="text-xs text-gray-400">Phone</p>
              <p className="font-medium text-gray-900 dark:text-gray-100">
                {user.phone || 'Not provided'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3 rounded-xl border border-gray-100 px-3.5 py-2.5 dark:border-[#242934]">
            <Shield className="h-4 w-4 shrink-0 text-gray-400" />
            <div>
              <p className="text-xs text-gray-400">Role Description</p>
              <p className="font-medium text-gray-900 dark:text-gray-100">
                {user.role.description || user.role.name}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3 rounded-xl border border-gray-100 px-3.5 py-2.5 dark:border-[#242934]">
            <Calendar className="h-4 w-4 shrink-0 text-gray-400" />
            <div>
              <p className="text-xs text-gray-400">Date Joined</p>
              <p className="font-medium text-gray-900 dark:text-gray-100">
                {new Date(user.createdAt).toLocaleDateString('en-US', {
                  timeZone: 'Asia/Dhaka',
                  year: 'numeric',
                  month: 'long',
                  day: 'numeric',
                })}
              </p>
            </div>
          </div>
        </div>

        <div className="flex justify-end gap-2.5 border-t border-gray-100 pt-4 dark:border-[#242934]">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-gray-200 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 dark:border-[#242934] dark:text-gray-200 dark:hover:bg-[#1A1E26]"
          >
            Close
          </button>
          {canEdit && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onEdit(user);
              }}
              className="rounded-xl bg-[#111317] px-4 py-2 text-sm font-semibold text-white hover:bg-black dark:bg-amber-500 dark:text-[#111317] dark:hover:bg-amber-400"
            >
              Edit Profile
            </button>
          )}
        </div>
      </div>
    </Modal>
  );
};

interface EditPersonModalProps {
  user: User | null;
  roles: Role[];
  canChangeRole?: boolean;
  canChangeStatus?: boolean;
  onClose: () => void;
  onUpdated: (user: User) => void;
}

export const EditPersonModal: React.FC<EditPersonModalProps> = ({
  user,
  roles,
  canChangeRole = false,
  canChangeStatus = false,
  onClose,
  onUpdated,
}) => {
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [profilePicture, setProfilePicture] = useState('');
  const [roleId, setRoleId] = useState<string>('');
  const [status, setStatus] = useState<UserStatus>('ACTIVE');
  const [newPassword, setNewPassword] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (user) {
      setFullName(user.fullName);
      setEmail(user.email);
      setPhone(user.phone || '');
      setProfilePicture(user.profilePicture || '');
      setRoleId(String(user.roleId));
      setStatus(user.status);
      setNewPassword('');
      setError(null);
    }
  }, [user]);

  if (!user) return null;

  const isProtected = Boolean(user.isProtected);
  const assignableRoles = roles.filter((r) => !r.isProtected);
  const roleOptions =
    assignableRoles.length > 0
      ? isProtected
        ? roles
        : assignableRoles.some((r) => r.id === user.role.id)
          ? assignableRoles
          : [{ ...user.role, isProtected: false, createdAt: '', updatedAt: '' }, ...assignableRoles]
      : [{ ...user.role, isProtected: isProtected, createdAt: '', updatedAt: '' }];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsSubmitting(true);
    try {
      const normalizedFullName = fullName.trim();
      const normalizedEmail = email.trim().toLowerCase();
      const normalizedPhone = phone.trim() || null;
      const normalizedPicture = profilePicture.trim() || null;

      const hasProfileChanges =
        normalizedFullName !== user.fullName ||
        (!isProtected && normalizedEmail !== user.email.toLowerCase()) ||
        normalizedPhone !== (user.phone || null) ||
        normalizedPicture !== (user.profilePicture || null) ||
        (!isProtected && newPassword.length > 0);

      let latestUser = user;

      if (hasProfileChanges) {
        latestUser = await usersApi.update(user.id, {
          fullName: normalizedFullName,
          ...(isProtected ? {} : { email: normalizedEmail }),
          phone: normalizedPhone,
          profilePicture: normalizedPicture,
          ...(!isProtected && newPassword ? { password: newPassword } : {}),
        });
      }

      if (!isProtected && canChangeRole && Number(roleId) !== user.roleId) {
        latestUser = await usersApi.updateRole(user.id, Number(roleId));
      }

      if (!isProtected && canChangeStatus && status !== user.status) {
        latestUser = await usersApi.updateStatus(user.id, status);
      }

      onUpdated(latestUser);
      onClose();
    } catch (err) {
      setError(extractApiErrorMessage(err));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={Boolean(user)}
      onClose={onClose}
      title={isProtected ? 'Edit Protected CEO Profile' : 'Edit Profile'}
      subtitle={
        isProtected
          ? 'Permitted personal information (name, phone, avatar) can be updated.'
          : `Update profile details, role, and account status for ${user.fullName}.`
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-300">
            {error}
          </div>
        )}

        <div>
          <label className={LABEL_CLASS}>
            Full name <span className="text-rose-500">*</span>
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
          <label className={LABEL_CLASS}>
            Email address <span className="text-rose-500">*</span>
          </label>
          <input
            type="email"
            required
            disabled={isProtected}
            maxLength={150}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className={`${INPUT_CLASS} disabled:cursor-not-allowed disabled:bg-gray-100 disabled:text-gray-500 dark:disabled:bg-[#111317] dark:disabled:text-gray-500`}
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className={LABEL_CLASS}>Designation / Role</label>
            <select
              value={roleId}
              disabled={isProtected || !canChangeRole}
              onChange={(e) => setRoleId(e.target.value)}
              className={`${INPUT_CLASS} disabled:cursor-not-allowed disabled:bg-gray-100 disabled:text-gray-500 dark:disabled:bg-[#111317] dark:disabled:text-gray-500`}
            >
              {roleOptions.map((role) => (
                <option key={role.id} value={role.id}>
                  {role.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className={LABEL_CLASS}>Account status</label>
            <select
              value={status}
              disabled={isProtected || !canChangeStatus}
              onChange={(e) => setStatus(e.target.value as UserStatus)}
              className={`${INPUT_CLASS} disabled:cursor-not-allowed disabled:bg-gray-100 disabled:text-gray-500 dark:disabled:bg-[#111317] dark:disabled:text-gray-500`}
            >
              <option value="ACTIVE">Active</option>
              <option value="INACTIVE">Inactive</option>
              <option value="SUSPENDED">Suspended</option>
            </select>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className={LABEL_CLASS}>Phone number</label>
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
            <label className={LABEL_CLASS}>Profile picture URL</label>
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

        {!isProtected && (
          <div>
            <label className={LABEL_CLASS}>
              Reset password{' '}
              <span className="text-xs text-gray-400">
                (leave blank to keep current password)
              </span>
            </label>
            <input
              type="password"
              minLength={8}
              maxLength={100}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Minimum 8 characters"
              className={INPUT_CLASS}
            />
          </div>
        )}

        <div className="flex justify-end gap-2.5 border-t border-gray-100 pt-4 dark:border-[#242934]">
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="rounded-xl border border-gray-200 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 dark:border-[#242934] dark:text-gray-200 dark:hover:bg-[#1A1E26]"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={isSubmitting}
            className="rounded-xl bg-[#111317] px-5 py-2 text-sm font-semibold text-white hover:bg-black disabled:opacity-50 dark:bg-amber-500 dark:text-[#111317] dark:hover:bg-amber-400"
          >
            {isSubmitting ? 'Saving...' : 'Save Changes'}
          </button>
        </div>
      </form>
    </Modal>
  );
};

interface ChangeRoleModalProps {
  user: User | null;
  roles: Role[];
  onClose: () => void;
  onUpdated: (user: User) => void;
}

export const ChangeRoleModal: React.FC<ChangeRoleModalProps> = ({
  user,
  roles,
  onClose,
  onUpdated,
}) => {
  const assignableRoles = roles.filter((r) => !r.isProtected);
  const [roleId, setRoleId] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (user) {
      const currentIsProtectedRole = roles.some(
        (r) => r.id === user.roleId && r.isProtected,
      );
      if (currentIsProtectedRole) {
        const fallback = roles.find((r) => !r.isProtected);
        setRoleId(fallback ? String(fallback.id) : '');
      } else {
        setRoleId(String(user.roleId));
      }
      setError(null);
    }
  }, [user, roles]);

  if (!user) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsSubmitting(true);
    try {
      const updated = await usersApi.updateRole(user.id, Number(roleId));
      onUpdated(updated);
      onClose();
    } catch (err) {
      setError(extractApiErrorMessage(err));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={Boolean(user)}
      onClose={onClose}
      title="Change Role"
      subtitle={`Reassign organizational role for ${user.fullName}.`}
      maxWidthClass="max-w-md"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-300">
            {error}
          </div>
        )}

        <div className="flex items-center gap-3 rounded-xl border border-gray-100 bg-gray-50 p-3 dark:border-[#242934] dark:bg-[#1A1E26]">
          <UserCheck className="h-5 w-5 text-gray-500 dark:text-gray-400" />
          <div className="text-sm">
            <p className="font-semibold text-gray-900 dark:text-gray-100">
              {user.fullName}
            </p>
            <p className="text-xs text-gray-500 dark:text-gray-400">
              Current role: {user.role.name}
            </p>
          </div>
        </div>

        <div>
          <label className={LABEL_CLASS}>New designation / role</label>
          <select
            value={roleId}
            onChange={(e) => setRoleId(e.target.value)}
            className={INPUT_CLASS}
          >
            {assignableRoles.map((role) => (
              <option key={role.id} value={role.id}>
                {role.name}
              </option>
            ))}
          </select>
        </div>

        <div className="flex justify-end gap-2.5 border-t border-gray-100 pt-4 dark:border-[#242934]">
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="rounded-xl border border-gray-200 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 dark:border-[#242934] dark:text-gray-200 dark:hover:bg-[#1A1E26]"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={isSubmitting}
            className="rounded-xl bg-[#111317] px-5 py-2 text-sm font-semibold text-white hover:bg-black disabled:opacity-50 dark:bg-amber-500 dark:text-[#111317] dark:hover:bg-amber-400"
          >
            {isSubmitting ? 'Updating...' : 'Update Role'}
          </button>
        </div>
      </form>
    </Modal>
  );
};

interface ChangeStatusModalProps {
  user: User | null;
  onClose: () => void;
  onUpdated: (user: User) => void;
}

export const ChangeStatusModal: React.FC<ChangeStatusModalProps> = ({
  user,
  onClose,
  onUpdated,
}) => {
  const [status, setStatus] = useState<UserStatus>('ACTIVE');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (user) {
      setStatus(user.status);
      setError(null);
    }
  }, [user]);

  if (!user) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsSubmitting(true);
    try {
      const updated = await usersApi.updateStatus(user.id, status);
      onUpdated(updated);
      onClose();
    } catch (err) {
      setError(extractApiErrorMessage(err));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={Boolean(user)}
      onClose={onClose}
      title="Change Account Status"
      subtitle={`Manage login and access status for ${user.fullName}.`}
      maxWidthClass="max-w-md"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-300">
            {error}
          </div>
        )}

        <div className="space-y-2.5">
          {(['ACTIVE', 'INACTIVE', 'SUSPENDED'] as UserStatus[]).map((option) => (
            <label
              key={option}
              className={`flex cursor-pointer items-center justify-between rounded-xl border p-3.5 transition ${
                status === option
                  ? 'border-gray-900 bg-gray-50 dark:border-amber-400 dark:bg-[#1A1E26]'
                  : 'border-gray-200 hover:bg-gray-50/50 dark:border-[#242934] dark:hover:bg-[#1A1E26]/60'
              }`}
            >
              <div className="flex items-center gap-3">
                <input
                  type="radio"
                  name="accountStatus"
                  value={option}
                  checked={status === option}
                  onChange={() => setStatus(option)}
                  className="h-4 w-4 text-gray-900 focus:ring-gray-900 dark:accent-amber-500"
                />
                <div>
                  <p className="text-sm font-semibold text-gray-900 dark:text-gray-100">
                    {option === 'ACTIVE'
                      ? 'Active'
                      : option === 'INACTIVE'
                        ? 'Inactive'
                        : 'Suspended'}
                  </p>
                  <p className="text-xs text-gray-500 dark:text-gray-400">
                    {option === 'ACTIVE'
                      ? 'Member can sign in and access authorized ERP features.'
                      : option === 'INACTIVE'
                        ? 'Account is disabled and cannot sign in.'
                        : 'Access is suspended immediately across active sessions.'}
                  </p>
                </div>
              </div>
              <StatusBadge status={option} />
            </label>
          ))}
        </div>

        <div className="flex justify-end gap-2.5 border-t border-gray-100 pt-4 dark:border-[#242934]">
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="rounded-xl border border-gray-200 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 dark:border-[#242934] dark:text-gray-200 dark:hover:bg-[#1A1E26]"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={isSubmitting}
            className="rounded-xl bg-[#111317] px-5 py-2 text-sm font-semibold text-white hover:bg-black disabled:opacity-50 dark:bg-amber-500 dark:text-[#111317] dark:hover:bg-amber-400"
          >
            {isSubmitting ? 'Updating...' : 'Update Status'}
          </button>
        </div>
      </form>
    </Modal>
  );
};
