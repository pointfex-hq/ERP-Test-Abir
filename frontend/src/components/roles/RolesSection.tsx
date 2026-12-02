import React, { useEffect, useState } from 'react';
import {
  Edit2,
  Eye,
  Plus,
  Shield,
  ShieldCheck,
  Trash2,
  Users,
} from 'lucide-react';
import { Modal } from '../Modal';
import { ConfirmDialog } from '../ConfirmDialog';
import {
  extractApiErrorMessage,
  isConflictError,
  rolesApi,
} from '../../api/client';
import { Role, RolePermissionDetailResponse } from '../../types';

interface RolesSectionProps {
  roles: Role[];
  isLoading: boolean;
  canCreate: boolean;
  canUpdate: boolean;
  canDelete: boolean;
  canViewPermissions: boolean;
  onRolesChanged: () => Promise<void> | void;
  onSuccessMessage: (msg: string) => void;
}

const INPUT_CLASS =
  'w-full rounded-xl border border-gray-200 bg-white px-3.5 py-2 text-sm text-gray-900 outline-none focus:border-gray-900 focus:ring-2 focus:ring-gray-900/10 dark:border-[#242934] dark:bg-[#1A1E26] dark:text-gray-100 dark:placeholder-gray-500 dark:focus:border-amber-400 dark:focus:ring-amber-400/20';

export const RolesSection: React.FC<RolesSectionProps> = ({
  roles,
  isLoading,
  canCreate,
  canUpdate,
  canDelete,
  canViewPermissions,
  onRolesChanged,
  onSuccessMessage,
}) => {
  const [createOpen, setCreateOpen] = useState(false);
  const [viewingRole, setViewingRole] = useState<Role | null>(null);
  const [rolePermsDetail, setRolePermsDetail] =
    useState<RolePermissionDetailResponse | null>(null);
  const [rolePermsLoading, setRolePermsLoading] = useState(false);

  const [editingRole, setEditingRole] = useState<Role | null>(null);
  const [deletingRole, setDeletingRole] = useState<Role | null>(null);

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [formLoading, setFormLoading] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [deleteLoading, setDeleteLoading] = useState(false);
  const [deleteForceMode, setDeleteForceMode] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  useEffect(() => {
    if (createOpen) {
      setName('');
      setDescription('');
      setFormError(null);
    }
  }, [createOpen]);

  useEffect(() => {
    if (editingRole) {
      setName(editingRole.name);
      setDescription(editingRole.description || '');
      setFormError(null);
    }
  }, [editingRole]);

  useEffect(() => {
    if (!viewingRole) {
      setRolePermsDetail(null);
      return;
    }
    if (!canViewPermissions) return;
    setRolePermsLoading(true);
    void rolesApi
      .getPermissions(viewingRole.id)
      .then(setRolePermsDetail)
      .catch(() => setRolePermsDetail(null))
      .finally(() => setRolePermsLoading(false));
  }, [viewingRole, canViewPermissions]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setFormLoading(true);
    try {
      const created = await rolesApi.create({
        name: name.trim(),
        description: description.trim() || null,
      });
      setCreateOpen(false);
      await onRolesChanged();
      onSuccessMessage(`Designation "${created.name}" created successfully.`);
    } catch (err) {
      setFormError(extractApiErrorMessage(err));
    } finally {
      setFormLoading(false);
    }
  };

  const handleUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRole) return;
    setFormError(null);
    setFormLoading(true);
    try {
      const updated = await rolesApi.update(editingRole.id, {
        ...(editingRole.isProtected ? {} : { name: name.trim() }),
        description: description.trim() || null,
      });
      setEditingRole(null);
      await onRolesChanged();
      onSuccessMessage(`Designation "${updated.name}" updated successfully.`);
    } catch (err) {
      setFormError(extractApiErrorMessage(err));
    } finally {
      setFormLoading(false);
    }
  };

  const handleDelete = async (force = false) => {
    if (!deletingRole) return;
    setDeleteError(null);
    setDeleteLoading(true);
    try {
      const roleName = deletingRole.name;
      await rolesApi.remove(deletingRole.id, force);
      setDeletingRole(null);
      setDeleteForceMode(false);
      await onRolesChanged();
      onSuccessMessage(`Designation "${roleName}" deleted successfully.`);
    } catch (err) {
      if (!force && isConflictError(err)) {
        setDeleteForceMode(true);
      }
      setDeleteError(extractApiErrorMessage(err));
    } finally {
      setDeleteLoading(false);
    }
  };

  return (
    <section className="space-y-4">
      <div className="flex flex-col gap-3 rounded-2xl border border-gray-200/80 bg-white p-4 shadow-sm dark:border-[#242934] dark:bg-[#13161C] sm:flex-row sm:items-center sm:justify-between">
        <h3 className="text-base font-semibold text-gray-900 dark:text-gray-100">
          Role Management
        </h3>
        {canCreate && (
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-[#111317] px-4 py-2 text-xs font-semibold text-white transition hover:bg-black dark:bg-amber-500 dark:text-[#111317] dark:hover:bg-amber-400"
          >
            <Plus className="h-4 w-4" />
            <span>Add Role</span>
          </button>
        )}
      </div>

      <div className="overflow-hidden rounded-2xl border border-gray-200/80 bg-white shadow-sm dark:border-[#242934] dark:bg-[#13161C]">
        {isLoading ? (
          <div className="divide-y divide-gray-100 p-4 dark:divide-[#242934]">
            {[1, 2, 3, 4].map((n) => (
              <div key={n} className="flex items-center justify-between py-3.5">
                <div className="h-4 w-36 animate-pulse rounded bg-gray-200 dark:bg-[#242934]" />
                <div className="h-4 w-48 animate-pulse rounded bg-gray-100 dark:bg-[#1A1E26]" />
                <div className="h-6 w-20 animate-pulse rounded bg-gray-100 dark:bg-[#1A1E26]" />
              </div>
            ))}
          </div>
        ) : roles.length === 0 ? (
          <div className="p-10 text-center">
            <Shield className="mx-auto h-9 w-9 text-gray-400" />
            <p className="mt-3 text-sm font-semibold text-gray-900 dark:text-gray-100">
              No designations found
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[540px] border-collapse text-left">
              <thead>
                <tr className="border-b border-gray-100 bg-gray-50/70 text-[11px] font-semibold uppercase tracking-wider text-gray-500 dark:border-[#242934] dark:bg-[#1A1E26] dark:text-gray-400">
                  <th className="w-[26%] px-4 py-3">Designation</th>
                  <th className="hidden w-[36%] px-3 py-3 md:table-cell">Description</th>
                  <th className="w-[14%] px-3 py-3">Users</th>
                  <th className="hidden w-[12%] px-3 py-3 sm:table-cell">Created</th>
                  <th className="w-[12%] px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 text-sm dark:divide-[#242934]">
                {roles.map((role) => {
                  const isProtected = Boolean(role.isProtected);
                  const assignedCount = role.userCount ?? 0;
                  const canRemoveRole = canDelete && !isProtected;

                  return (
                    <tr
                      key={role.id}
                      className="transition-colors hover:bg-gray-50/70 dark:hover:bg-[#1A1E26]/60"
                    >
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-2.5">
                          <div
                            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                              isProtected
                                ? 'bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300'
                                : 'bg-gray-100 text-gray-600 dark:bg-[#1A1E26] dark:text-gray-300'
                            }`}
                          >
                            <Shield className="h-4 w-4" />
                          </div>
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-semibold text-gray-900 dark:text-gray-100">
                                {role.name}
                              </span>
                              {isProtected && (
                                <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-800 dark:bg-amber-500/20 dark:text-amber-300">
                                  <ShieldCheck className="h-3 w-3" />
                                  Protected
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      </td>

                      <td className="hidden truncate px-3 py-3 text-xs text-gray-600 dark:text-gray-300 md:table-cell">
                        {role.description || '—'}
                      </td>

                      <td className="whitespace-nowrap px-3 py-3">
                        <span className="inline-flex items-center gap-1.5 rounded-lg bg-gray-100 px-2.5 py-1 text-xs font-medium text-gray-700 dark:bg-[#1A1E26] dark:text-gray-300">
                          <Users className="h-3.5 w-3.5" />
                          {assignedCount}
                        </span>
                      </td>

                      <td className="hidden whitespace-nowrap px-3 py-3 text-xs text-gray-500 dark:text-gray-400 sm:table-cell">
                        {new Date(role.createdAt).toLocaleDateString('en-US', {
                          timeZone: 'Asia/Dhaka',
                          year: 'numeric',
                          month: 'short',
                          day: 'numeric',
                        })}
                      </td>

                      <td className="whitespace-nowrap px-5 py-3.5">
                        <div className="flex items-center justify-end gap-1">
                          {canUpdate && (
                            <button
                              type="button"
                              onClick={() => setEditingRole(role)}
                              title="Edit designation"
                              className="rounded-lg p-1.5 text-gray-500 transition hover:bg-gray-100 hover:text-gray-900 dark:text-gray-400 dark:hover:bg-white/10 dark:hover:text-white"
                            >
                              <Edit2 className="h-4 w-4" />
                            </button>
                          )}

                          {canDelete && (
                            <button
                              type="button"
                              disabled={!canRemoveRole}
                              title={
                                isProtected
                                  ? 'Protected CEO role cannot be deleted'
                                  : assignedCount > 0
                                    ? 'Delete designation (requires force confirmation)'
                                    : 'Delete designation'
                              }
                              onClick={() => {
                                setDeleteForceMode(false);
                                setDeleteError(null);
                                setDeletingRole(role);
                              }}
                              className="rounded-lg p-1.5 text-rose-500 transition hover:bg-rose-50 hover:text-rose-700 disabled:cursor-not-allowed disabled:opacity-35 dark:text-rose-400 dark:hover:bg-rose-500/10"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => setViewingRole(role)}
                            title="View designation details"
                            className="rounded-lg p-1.5 text-gray-500 transition hover:bg-gray-100 hover:text-gray-900 dark:text-gray-400 dark:hover:bg-white/10 dark:hover:text-white"
                          >
                            <Eye className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* View Role Modal */}
      <Modal
        isOpen={Boolean(viewingRole)}
        onClose={() => setViewingRole(null)}
        title={viewingRole?.name || 'Designation Details'}
        subtitle={viewingRole?.description || 'Role summary and permissions'}
      >
        {viewingRole && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="rounded-lg bg-gray-100 px-2.5 py-1 font-medium text-gray-700 dark:bg-[#1A1E26] dark:text-gray-300">
                {viewingRole.userCount ?? 0} assigned user(s)
              </span>
              {viewingRole.isProtected && (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 font-semibold text-amber-800 dark:bg-amber-500/20 dark:text-amber-300">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  Protected System Role
                </span>
              )}
            </div>

            {canViewPermissions && (
              <div>
                <h4 className="mb-2 text-xs font-semibold uppercase tracking-wider text-gray-400">
                  Assigned Permissions
                </h4>
                {rolePermsLoading ? (
                  <div className="h-20 animate-pulse rounded-xl bg-gray-100 dark:bg-[#1A1E26]" />
                ) : !rolePermsDetail ||
                  rolePermsDetail.permissions.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-gray-200 p-4 text-xs text-gray-500 dark:border-[#242934] dark:text-gray-400">
                    No configurable permissions assigned to this designation.
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {rolePermsDetail.permissions.map((perm) => (
                      <span
                        key={perm.id}
                        className="rounded-lg border border-gray-200 bg-gray-50 px-2.5 py-1 text-xs font-medium text-gray-800 dark:border-[#242934] dark:bg-[#1A1E26] dark:text-gray-200"
                      >
                        {perm.name}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* Create Role Modal */}
      <Modal
        isOpen={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Add Role"
        subtitle="Create a new organizational designation for Pointfex members."
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleCreate} className="space-y-4">
          {formError && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-300">
              {formError}
            </div>
          )}

          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
              Designation name <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              required
              maxLength={100}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. QA Lead"
              className={INPUT_CLASS}
            />
          </div>

          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
              Description
            </label>
            <textarea
              rows={3}
              maxLength={255}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Brief overview of responsibilities..."
              className={INPUT_CLASS}
            />
          </div>

          <div className="flex justify-end gap-2.5 border-t border-gray-100 pt-4 dark:border-[#242934]">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="rounded-xl border border-gray-200 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 dark:border-[#242934] dark:text-gray-200 dark:hover:bg-[#1A1E26]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={formLoading}
              className="rounded-xl bg-[#111317] px-5 py-2 text-sm font-semibold text-white hover:bg-black disabled:opacity-50 dark:bg-amber-500 dark:text-[#111317] dark:hover:bg-amber-400"
            >
              {formLoading ? 'Creating...' : 'Create Role'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Edit Role Modal */}
      <Modal
        isOpen={Boolean(editingRole)}
        onClose={() => setEditingRole(null)}
        title="Edit Role"
        subtitle={
          editingRole ? `Update details for "${editingRole.name}".` : undefined
        }
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleUpdate} className="space-y-4">
          {formError && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-300">
              {formError}
            </div>
          )}

          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
              Designation name <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              required
              disabled={Boolean(editingRole?.isProtected)}
              maxLength={100}
              value={name}
              onChange={(e) => setName(e.target.value)}
              className={`${INPUT_CLASS} disabled:cursor-not-allowed disabled:bg-gray-100 disabled:text-gray-500 dark:disabled:bg-[#111317] dark:disabled:text-gray-500`}
            />
          </div>

          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
              Description
            </label>
            <textarea
              rows={3}
              maxLength={255}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className={INPUT_CLASS}
            />
          </div>

          <div className="flex justify-end gap-2.5 border-t border-gray-100 pt-4 dark:border-[#242934]">
            <button
              type="button"
              onClick={() => setEditingRole(null)}
              className="rounded-xl border border-gray-200 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 dark:border-[#242934] dark:text-gray-200 dark:hover:bg-[#1A1E26]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={formLoading}
              className="rounded-xl bg-[#111317] px-5 py-2 text-sm font-semibold text-white hover:bg-black disabled:opacity-50 dark:bg-amber-500 dark:text-[#111317] dark:hover:bg-amber-400"
            >
              {formLoading ? 'Saving...' : 'Save Role'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Delete Role Confirm */}
      <ConfirmDialog
        isOpen={Boolean(deletingRole)}
        onClose={() => {
          setDeletingRole(null);
          setDeleteForceMode(false);
          setDeleteError(null);
        }}
        onConfirm={() => void handleDelete(false)}
        onForceConfirm={() => void handleDelete(true)}
        forceMode={deleteForceMode}
        forceConfirmText={deletingRole?.name ?? ''}
        title="Delete Designation"
        message={`Are you sure you want to delete the "${deletingRole?.name}" designation? This action cannot be undone.`}
        confirmLabel="Delete Role"
        isLoading={deleteLoading}
        error={deleteError}
      />
    </section>
  );
};
