import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  Archive,
  ArrowLeft,
  ArrowRight,
  Calendar,
  CheckCircle2,
  FolderKanban,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  UserCog,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  extractApiErrorMessage,
  isConflictError,
  teamsApi,
} from '../api/client';
import { PERMISSIONS, TeamDetail, TeamUserSummary } from '../types';
import { hasPermission } from '../utils/permissions';
import { Avatar } from '../components/Avatar';
import { StatusBadge } from '../components/StatusBadge';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { Modal } from '../components/Modal';
import { TeamStatusBadge } from '../components/teams/TeamStatusBadge';
import { TeamFormModal } from '../components/teams/TeamFormModal';
import { ManageTeamMembersModal } from '../components/teams/ManageTeamMembersModal';

function formatDateTime(dateIso: string | null): string {
  if (!dateIso) return '—';
  return new Date(dateIso).toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export const TeamDetailsPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();

  const canView = hasPermission(user, PERMISSIONS.TEAMS_VIEW);
  const canUpdate = hasPermission(user, PERMISSIONS.TEAMS_UPDATE);
  const canAssignPm = hasPermission(user, PERMISSIONS.TEAMS_ASSIGN_PM);
  const canManageMembers = hasPermission(user, PERMISSIONS.TEAMS_MANAGE_MEMBERS);
  const canDissolve = hasPermission(user, PERMISSIONS.TEAMS_DISSOLVE);
  const canDelete = hasPermission(user, PERMISSIONS.TEAMS_DELETE);

  const [team, setTeam] = useState<TeamDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [editOpen, setEditOpen] = useState(false);
  const [addMembersOpen, setAddMembersOpen] = useState(false);

  const [changePmOpen, setChangePmOpen] = useState(false);
  const [pmPool, setPmPool] = useState<TeamUserSummary[]>([]);
  const [selectedPmId, setSelectedPmId] = useState<number | ''>('');
  const [pmLoading, setPmLoading] = useState(false);
  const [pmSubmitting, setPmSubmitting] = useState(false);
  const [pmError, setPmError] = useState<string | null>(null);

  const [removeTarget, setRemoveTarget] = useState<{
    userId: number;
    fullName: string;
  } | null>(null);
  const [removing, setRemoving] = useState(false);
  const [removeError, setRemoveError] = useState<string | null>(null);

  const [dissolveOpen, setDissolveOpen] = useState(false);
  const [dissolving, setDissolving] = useState(false);
  const [dissolveError, setDissolveError] = useState<string | null>(null);

  const [undissolveOpen, setUndissolveOpen] = useState(false);
  const [undissolving, setUndissolving] = useState(false);
  const [undissolveError, setUndissolveError] = useState<string | null>(null);

  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteForceMode, setDeleteForceMode] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const teamId = Number(id);

  const loadTeam = useCallback(async () => {
    if (!canView || !Number.isInteger(teamId) || teamId < 1) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const data = await teamsApi.getById(teamId);
      setTeam(data);
    } catch (err) {
      setError(extractApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [canView, teamId]);

  useEffect(() => {
    void loadTeam();
  }, [loadTeam]);

  const handleOpenChangePm = async () => {
    if (!team) return;
    setPmError(null);
    setSelectedPmId(team.pmId);
    setChangePmOpen(true);
    setPmLoading(true);
    try {
      const pms = await teamsApi.getAssignablePms();
      setPmPool(pms);
    } catch (err) {
      setPmError(extractApiErrorMessage(err));
    } finally {
      setPmLoading(false);
    }
  };

  const handleConfirmChangePm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!team || !selectedPmId) return;
    setPmSubmitting(true);
    setPmError(null);
    try {
      const updated = await teamsApi.changePm(team.id, Number(selectedPmId));
      setTeam(updated);
      setChangePmOpen(false);
    } catch (err) {
      setPmError(extractApiErrorMessage(err));
    } finally {
      setPmSubmitting(false);
    }
  };

  const handleConfirmRemoveMember = async () => {
    if (!team || !removeTarget) return;
    setRemoving(true);
    setRemoveError(null);
    try {
      const updated = await teamsApi.removeMember(team.id, removeTarget.userId);
      setTeam(updated);
      setRemoveTarget(null);
    } catch (err) {
      setRemoveError(extractApiErrorMessage(err));
    } finally {
      setRemoving(false);
    }
  };

  const handleConfirmDissolve = async () => {
    if (!team) return;
    setDissolving(true);
    setDissolveError(null);
    try {
      const dissolved = await teamsApi.dissolve(team.id);
      setTeam(dissolved);
      setDissolveOpen(false);
      setSuccessMessage(`Team "${dissolved.name}" dissolved cleanly.`);
    } catch (err) {
      setDissolveError(extractApiErrorMessage(err));
    } finally {
      setDissolving(false);
    }
  };

  const handleConfirmUndissolve = async () => {
    if (!team) return;
    setUndissolving(true);
    setUndissolveError(null);
    try {
      const restored = await teamsApi.undissolve(team.id);
      setTeam(restored);
      setUndissolveOpen(false);
      setSuccessMessage(`Team "${restored.name}" restored to Active status.`);
    } catch (err) {
      setUndissolveError(extractApiErrorMessage(err));
    } finally {
      setUndissolving(false);
    }
  };

  const handleConfirmDelete = async (force = false) => {
    if (!team) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      await teamsApi.remove(team.id, force);
      setDeleteOpen(false);
      setDeleteForceMode(false);
      navigate('/teams', { replace: true });
    } catch (err) {
      if (!force && isConflictError(err)) {
        setDeleteForceMode(true);
      }
      setDeleteError(extractApiErrorMessage(err));
    } finally {
      setDeleting(false);
    }
  };

  if (!canView) {
    return (
      <div className="rounded-2xl border border-gray-200 bg-white p-10 text-center shadow-sm dark:border-[#242934] dark:bg-[#13161C]">
        <ShieldAlert className="mx-auto h-10 w-10 text-rose-500" />
        <h2 className="mt-3 text-base font-semibold text-gray-900 dark:text-gray-100">
          Access Restricted
        </h2>
        <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
          You do not have permission to view team details.
        </p>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-gray-200 border-t-amber-500 dark:border-[#242934]" />
      </div>
    );
  }

  if (error || !team) {
    return (
      <div className="space-y-4">
        <Link
          to="/teams"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-gray-600 hover:text-gray-900 dark:text-gray-400 dark:hover:text-gray-100"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Teams
        </Link>
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-300">
          {error || 'Team not found.'}
        </div>
      </div>
    );
  }

  const isDissolved = team.status === 'DISSOLVED';

  return (
    <div className="space-y-6">
      {/* Top Breadcrumb & Actions */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <Link
            to="/teams"
            className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-gray-500 transition hover:text-gray-900 dark:text-gray-400 dark:hover:text-gray-100"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Teams
          </Link>

          <div className="mt-2 flex flex-wrap items-center gap-3">
            <h2 className="text-2xl font-bold tracking-tight text-gray-900 dark:text-gray-100">
              {team.name}
            </h2>
            <TeamStatusBadge status={team.status} />
          </div>

          <p className="mt-1 max-w-2xl text-sm text-gray-500 dark:text-gray-400">
            {team.description || 'No description provided for this team.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void loadTeam()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-gray-200 bg-white px-3.5 py-2 text-sm font-medium text-gray-700 transition hover:bg-gray-50 dark:border-[#242934] dark:bg-[#13161C] dark:text-gray-200 dark:hover:bg-[#1A1E26]"
          >
            <RefreshCw className="h-4 w-4" />
            Refresh
          </button>

          {!isDissolved && canUpdate && (
            <button
              type="button"
              onClick={() => setEditOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-gray-200 bg-white px-3.5 py-2 text-sm font-medium text-gray-700 transition hover:bg-gray-50 dark:border-[#242934] dark:bg-[#13161C] dark:text-gray-200 dark:hover:bg-[#1A1E26]"
            >
              <Pencil className="h-4 w-4" />
              Edit Team
            </button>
          )}

          {!isDissolved && canDissolve && (
            <button
              type="button"
              onClick={() => {
                setDissolveError(null);
                setDissolveOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2 text-sm font-semibold text-amber-800 transition hover:bg-amber-100 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-300 dark:hover:bg-amber-500/25"
            >
              <Archive className="h-4 w-4" />
              Dissolve Team
            </button>
          )}

          {isDissolved && canDissolve && (
            <button
              type="button"
              onClick={() => {
                setUndissolveError(null);
                setUndissolveOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-sm font-semibold text-emerald-700 transition hover:bg-emerald-100 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300 dark:hover:bg-emerald-500/25"
            >
              <RotateCcw className="h-4 w-4" />
              Undissolve Team
            </button>
          )}

          {canDelete && (
            <button
              type="button"
              onClick={() => {
                setDeleteForceMode(false);
                setDeleteError(null);
                setDeleteOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-sm font-semibold text-rose-700 transition hover:bg-rose-100 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-300 dark:hover:bg-rose-500/25"
            >
              <Trash2 className="h-4 w-4" />
              Delete Team
            </button>
          )}
        </div>
      </div>

      {/* Success Banner */}
      {successMessage && (
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{successMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => setSuccessMessage(null)}
            aria-label="Dismiss notification"
            className="rounded-lg p-1 hover:bg-emerald-100 dark:hover:bg-emerald-500/20"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Dissolved Archive Notice */}
      {isDissolved && (
        <div className="flex items-start gap-3 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3.5 text-sm text-slate-700 dark:border-slate-500/30 dark:bg-slate-500/10 dark:text-slate-300">
          <Archive className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" />
          <div>
            <p className="font-semibold">
              Archived Team · Dissolved on {formatDateTime(team.dissolvedAt)}
            </p>
            <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
              Historical Project Manager and membership records are preserved in read-only mode. New members and new projects cannot be assigned.
            </p>
          </div>
        </div>
      )}

      {/* Info Grid: Team Metadata + PM + Project Slot */}
      <div className="grid gap-5 lg:grid-cols-3">
        {/* Team Metadata Card */}
        <div className="rounded-2xl border border-gray-200/80 bg-white p-5 shadow-sm dark:border-[#242934] dark:bg-[#13161C]">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
            <Calendar className="h-4 w-4 text-amber-500" />
            Team Info
          </div>
          <dl className="mt-4 space-y-3 text-sm">
            <div className="flex items-center justify-between gap-2">
              <dt className="text-gray-500 dark:text-gray-400">Status</dt>
              <dd>
                <TeamStatusBadge status={team.status} />
              </dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt className="text-gray-500 dark:text-gray-400">Created</dt>
              <dd className="font-medium text-gray-900 dark:text-gray-100">
                {formatDateTime(team.createdAt)}
              </dd>
            </div>
            {team.createdBy && (
              <div className="flex items-center justify-between gap-2">
                <dt className="text-gray-500 dark:text-gray-400">Created By</dt>
                <dd className="font-medium text-gray-900 dark:text-gray-100">
                  {team.createdBy.fullName}
                </dd>
              </div>
            )}
            <div className="flex items-center justify-between gap-2">
              <dt className="text-gray-500 dark:text-gray-400">Members</dt>
              <dd className="font-semibold text-gray-900 dark:text-gray-100">
                {team.members.length}
              </dd>
            </div>
            {team.dissolvedAt && (
              <div className="flex items-center justify-between gap-2">
                <dt className="text-gray-500 dark:text-gray-400">Dissolved</dt>
                <dd className="font-medium text-gray-900 dark:text-gray-100">
                  {formatDateTime(team.dissolvedAt)}
                </dd>
              </div>
            )}
          </dl>
        </div>

        {/* Project Manager Card */}
        <div className="rounded-2xl border border-gray-200/80 bg-white p-5 shadow-sm dark:border-[#242934] dark:bg-[#13161C]">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
              <ShieldCheck className="h-4 w-4 text-amber-500" />
              Project Manager
            </div>
            {!isDissolved && canAssignPm && (
              <button
                type="button"
                onClick={() => void handleOpenChangePm()}
                className="inline-flex items-center gap-1 rounded-lg border border-gray-200 px-2.5 py-1 text-xs font-medium text-gray-700 transition hover:bg-gray-50 dark:border-[#242934] dark:text-gray-200 dark:hover:bg-[#1A1E26]"
              >
                <UserCog className="h-3.5 w-3.5" />
                Change PM
              </button>
            )}
          </div>

          <div className="mt-4 flex items-center gap-3.5">
            <Avatar
              name={team.pm.fullName}
              src={team.pm.profilePicture}
              size="lg"
            />
            <div className="min-w-0 flex-1">
              <p className="truncate text-base font-semibold text-gray-900 dark:text-gray-100">
                {team.pm.fullName}
              </p>
              <p className="truncate text-xs text-gray-500 dark:text-gray-400">
                {team.pm.email}
              </p>
              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                <span className="rounded-md bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-700 dark:bg-amber-500/15 dark:text-amber-300">
                  {team.pm.role.name}
                </span>
                <StatusBadge status={team.pm.status} />
              </div>
            </div>
          </div>
        </div>

        {/* Current Project Placeholder Card */}
        <div className="rounded-2xl border border-gray-200/80 bg-white p-5 shadow-sm dark:border-[#242934] dark:bg-[#13161C]">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
            <FolderKanban className="h-4 w-4 text-sky-500" />
            Current Project
          </div>

          {team.currentProject ? (
            <div className="mt-4 flex items-center justify-between gap-3">
              <div className="min-w-0 space-y-1.5">
                <Link
                  to={`/projects/${team.currentProject.id}`}
                  className="block truncate text-base font-semibold text-gray-900 transition hover:text-amber-600 dark:text-gray-100 dark:hover:text-amber-400"
                >
                  {team.currentProject.name}
                </Link>
                <span className="inline-flex rounded-full bg-sky-50 px-2.5 py-0.5 text-xs font-medium text-sky-700 dark:bg-sky-500/15 dark:text-sky-300">
                  {team.currentProject.status}
                </span>
              </div>
              <Link
                to={`/projects/${team.currentProject.id}`}
                className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-[#111317] px-2.5 py-1.5 text-xs font-semibold text-white transition hover:bg-gray-800 dark:bg-amber-500 dark:text-[#111317] dark:hover:bg-amber-400"
              >
                <span>Open</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          ) : (
            <div className="mt-4 rounded-xl border border-dashed border-gray-200 bg-gray-50/70 p-4 dark:border-[#242934] dark:bg-[#0D0F14]">
              <p className="text-sm font-medium text-gray-700 dark:text-gray-200">
                No Active Project Assigned
              </p>
              <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                Each active team supports one project at a time once the Projects module is enabled.
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Team Members Table */}
      <div className="overflow-hidden rounded-2xl border border-gray-200/80 bg-white shadow-sm dark:border-[#242934] dark:bg-[#13161C]">
        <div className="flex flex-col gap-3 border-b border-gray-100 px-5 py-4 dark:border-[#242934] sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2.5">
            <Users className="h-5 w-5 text-amber-500" />
            <div>
              <h3 className="text-base font-semibold text-gray-900 dark:text-gray-100">
                Team Members ({team.members.length})
              </h3>
              <p className="text-xs text-gray-500 dark:text-gray-400">
                Employees assigned to this team. Employees can belong to multiple teams.
              </p>
            </div>
          </div>

          {!isDissolved && canManageMembers && (
            <button
              type="button"
              onClick={() => setAddMembersOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#111317] px-3.5 py-2 text-sm font-semibold text-white transition hover:bg-gray-800 dark:bg-amber-500 dark:text-[#111317] dark:hover:bg-amber-400"
            >
              <Plus className="h-4 w-4" />
              Add Members
            </button>
          )}
        </div>

        {team.members.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <Users className="mx-auto h-9 w-9 text-gray-300 dark:text-gray-600" />
            <p className="mt-2.5 text-sm font-medium text-gray-900 dark:text-gray-100">
              No team members assigned
            </p>
            <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
              {isDissolved
                ? 'This team had no regular members at dissolution.'
                : 'Add employees to collaborate under this team’s Project Manager.'}
            </p>
          </div>
        ) : (
          <>
            {/* Desktop Members Table */}
            <div className="hidden md:block">
              <table className="w-full table-fixed divide-y divide-gray-100 text-left dark:divide-[#242934]">
                <thead className="bg-gray-50/80 dark:bg-[#0D0F14]/70">
                  <tr className="text-[11px] font-semibold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                    <th className="w-[34%] px-5 py-3">Member</th>
                    <th className="w-[18%] px-4 py-3">Designation</th>
                    <th className="w-[14%] px-4 py-3">Status</th>
                    <th className="w-[16%] px-4 py-3">Joined</th>
                    <th className="w-[18%] px-5 py-3 text-right">
                      {!isDissolved && canManageMembers ? 'Action' : 'Added By'}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 text-sm dark:divide-[#242934]">
                  {team.members.map((member) => (
                    <tr
                      key={member.id}
                      className="transition-colors hover:bg-gray-50/80 dark:hover:bg-white/[0.02]"
                    >
                      <td className="px-5 py-3.5 align-middle">
                        <div className="flex min-w-0 items-center gap-3">
                          <Avatar
                            name={member.user.fullName}
                            src={member.user.profilePicture}
                            size="sm"
                          />
                          <div className="min-w-0">
                            <p className="truncate font-medium text-gray-900 dark:text-gray-100">
                              {member.user.fullName}
                            </p>
                            <p className="truncate text-xs text-gray-500 dark:text-gray-400">
                              {member.user.email}
                            </p>
                          </div>
                        </div>
                      </td>

                      <td className="px-4 py-3.5 align-middle">
                        <span className="inline-block truncate rounded-md bg-gray-100 px-2.5 py-0.5 text-xs font-medium text-gray-700 dark:bg-[#1A1E26] dark:text-gray-300">
                          {member.user.role.name}
                        </span>
                      </td>

                      <td className="px-4 py-3.5 align-middle">
                        <StatusBadge status={member.user.status} />
                      </td>

                      <td className="px-4 py-3.5 align-middle text-xs text-gray-500 dark:text-gray-400">
                        {formatDateTime(member.joinedAt)}
                      </td>

                      <td className="px-5 py-3.5 align-middle text-right">
                        {!isDissolved && canManageMembers ? (
                          <button
                            type="button"
                            onClick={() => {
                              setRemoveError(null);
                              setRemoveTarget({
                                userId: member.userId,
                                fullName: member.user.fullName,
                              });
                            }}
                            className="inline-flex items-center gap-1 rounded-lg border border-rose-200 px-2.5 py-1 text-xs font-medium text-rose-600 transition hover:bg-rose-50 dark:border-rose-500/30 dark:text-rose-400 dark:hover:bg-rose-500/15"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            Remove
                          </button>
                        ) : (
                          <span className="text-xs text-gray-500 dark:text-gray-400">
                            {member.addedBy?.fullName || '—'}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile Members Cards */}
            <div className="divide-y divide-gray-100 dark:divide-[#242934] md:hidden">
              {team.members.map((member) => (
                <div
                  key={member.id}
                  className="flex items-center justify-between gap-3 p-4"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <Avatar
                      name={member.user.fullName}
                      src={member.user.profilePicture}
                      size="sm"
                    />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-gray-900 dark:text-gray-100">
                        {member.user.fullName}
                      </p>
                      <p className="truncate text-xs text-gray-500 dark:text-gray-400">
                        {member.user.role.name} · {member.user.email}
                      </p>
                    </div>
                  </div>
                  {!isDissolved && canManageMembers && (
                    <button
                      type="button"
                      onClick={() => {
                        setRemoveError(null);
                        setRemoveTarget({
                          userId: member.userId,
                          fullName: member.user.fullName,
                        });
                      }}
                      aria-label={`Remove ${member.user.fullName}`}
                      className="rounded-lg p-2 text-rose-500 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-500/15"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </>
        )}
      </div>

      {/* Edit Team Modal */}
      <TeamFormModal
        isOpen={editOpen}
        onClose={() => setEditOpen(false)}
        onSaved={(updated, message) => {
          setTeam(updated);
          setSuccessMessage(message);
        }}
        mode="edit"
        initialTeam={team}
        canAssignPm={canAssignPm}
        canManageMembers={canManageMembers}
      />

      {/* Add Members Modal */}
      <ManageTeamMembersModal
        isOpen={addMembersOpen}
        onClose={() => setAddMembersOpen(false)}
        team={team}
        onUpdated={(updated) => {
          setTeam(updated);
          setSuccessMessage(`Members updated for "${updated.name}".`);
        }}
      />

      {/* Change PM Modal */}
      <Modal
        isOpen={changePmOpen}
        onClose={() => setChangePmOpen(false)}
        title="Change Project Manager"
        subtitle={`Assign an active Project Manager to lead ${team.name}. If the selected PM is currently a member of this team, their regular membership will be transitioned to Project Manager.`}
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleConfirmChangePm} className="space-y-4">
          {pmError && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-300">
              {pmError}
            </div>
          )}

          {pmLoading ? (
            <p className="py-6 text-center text-sm text-gray-500 dark:text-gray-400">
              Loading Project Managers...
            </p>
          ) : pmPool.length === 0 ? (
            <p className="py-6 text-center text-sm text-gray-500 dark:text-gray-400">
              No active Project Managers found.
            </p>
          ) : (
            <div className="max-h-64 space-y-1.5 overflow-y-auto rounded-xl border border-gray-200 bg-gray-50/70 p-2 dark:border-[#242934] dark:bg-[#0D0F14]">
              {pmPool.map((pm) => {
                const selected = Number(selectedPmId) === pm.id;
                const isRegularMember = team.members.some(
                  (m) => m.userId === pm.id,
                );
                return (
                  <button
                    key={pm.id}
                    type="button"
                    onClick={() => setSelectedPmId(pm.id)}
                    className={`flex w-full items-center justify-between rounded-lg border px-3 py-2 text-left transition ${
                      selected
                        ? 'border-amber-500 bg-amber-50/80 dark:border-amber-500/60 dark:bg-amber-500/10'
                        : 'border-transparent bg-white hover:border-gray-200 dark:bg-[#13161C] dark:hover:border-[#242934]'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <Avatar
                        name={pm.fullName}
                        src={pm.profilePicture}
                        size="sm"
                      />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-gray-900 dark:text-gray-100">
                          {pm.fullName}
                        </p>
                        <p className="truncate text-xs text-gray-500 dark:text-gray-400">
                          {pm.email}
                        </p>
                      </div>
                    </div>
                    {pm.id === team.pmId ? (
                      <span className="shrink-0 rounded-md bg-gray-100 px-2 py-0.5 text-[11px] font-medium text-gray-600 dark:bg-[#242934] dark:text-gray-300">
                        Current
                      </span>
                    ) : isRegularMember ? (
                      <span className="shrink-0 rounded-md bg-sky-50 px-2 py-0.5 text-[11px] font-medium text-sky-700 dark:bg-sky-500/15 dark:text-sky-300">
                        Member → PM
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </div>
          )}

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => setChangePmOpen(false)}
              disabled={pmSubmitting}
              className="rounded-xl border border-gray-200 bg-white px-4 py-2 text-sm font-medium text-gray-700 transition hover:bg-gray-50 disabled:opacity-50 dark:border-[#242934] dark:bg-[#1A1E26] dark:text-gray-200"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={pmSubmitting || pmLoading || !selectedPmId}
              className="rounded-xl bg-[#111317] px-4 py-2 text-sm font-semibold text-white transition hover:bg-gray-800 disabled:opacity-50 dark:bg-amber-500 dark:text-[#111317] dark:hover:bg-amber-400"
            >
              {pmSubmitting ? 'Updating...' : 'Save PM'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Remove Member Confirm */}
      <ConfirmDialog
        isOpen={Boolean(removeTarget)}
        onClose={() => setRemoveTarget(null)}
        onConfirm={() => void handleConfirmRemoveMember()}
        title="Remove Team Member"
        message={
          removeTarget
            ? `Remove ${removeTarget.fullName} from ${team.name}?`
            : ''
        }
        confirmLabel="Remove Member"
        isLoading={removing}
        error={removeError}
      />

      {/* Dissolve Team Confirm */}
      <ConfirmDialog
        isOpen={dissolveOpen}
        onClose={() => setDissolveOpen(false)}
        onConfirm={() => void handleConfirmDissolve()}
        title="Dissolve Team"
        message={`Dissolve "${team.name}"? The Project Manager and ${team.members.length} membership record(s) will be preserved, and the team will become read-only.`}
        confirmLabel="Dissolve Team"
        isLoading={dissolving}
        error={dissolveError}
      />

      {/* Undissolve Team Confirm */}
      <ConfirmDialog
        isOpen={undissolveOpen}
        onClose={() => setUndissolveOpen(false)}
        onConfirm={() => void handleConfirmUndissolve()}
        title="Undissolve Team"
        message={`Restore "${team.name}" back to Active status? The existing Project Manager (${team.pm.fullName}) and ${team.members.length} preserved member record(s) will become editable again.`}
        confirmLabel="Undissolve Team"
        isLoading={undissolving}
        error={undissolveError}
      />

      {/* Delete Team Permanently Confirm */}
      <ConfirmDialog
        isOpen={deleteOpen}
        onClose={() => {
          setDeleteOpen(false);
          setDeleteForceMode(false);
          setDeleteError(null);
        }}
        onConfirm={() => void handleConfirmDelete(false)}
        onForceConfirm={() => void handleConfirmDelete(true)}
        forceMode={deleteForceMode}
        forceConfirmText={team.name}
        title="Delete Team Permanently"
        message={`Permanently delete "${team.name}"? This action cannot be undone and will remove all ${team.members.length} membership assignment(s).`}
        confirmLabel="Delete Permanently"
        isLoading={deleting}
        error={deleteError}
      />
    </div>
  );
};
