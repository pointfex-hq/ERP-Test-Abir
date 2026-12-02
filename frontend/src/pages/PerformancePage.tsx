import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  Award,
  CheckCircle2,
  Gavel,
  RefreshCw,
  Scale,
  Search,
  ShieldAlert,
  Sparkles,
  TrendingUp,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  extractApiErrorMessage,
  performanceApi,
  projectsApi,
  teamsApi,
} from '../api/client';
import {
  DisciplinaryActionRecord,
  EmployeesPerformanceResponse,
  EvaluationPeriodRef,
  ExecutiveTaskQueueItem,
  KpiStatus,
  PERMISSIONS,
  PerformanceProfileResponse,
  ProjectSummary,
  TaskWeightReviewItem,
} from '../types';
import { hasAnyPermission, hasPermission } from '../utils/permissions';
import { Avatar } from '../components/Avatar';
import { Modal } from '../components/Modal';
import {
  KpiTrendChart,
  XpStackedBarChart,
} from '../components/performance/PerformanceCharts';
import { WeightReviewGrid } from '../components/performance/WeightReviewGrid';
import { ExecutiveReviewGrid } from '../components/performance/ExecutiveReviewGrid';
import { LeaderboardView } from '../components/performance/LeaderboardView';

type PerfTab = 'my' | 'leaderboard' | 'weights' | 'executive' | 'team';

const KpiBadge: React.FC<{
  status: KpiStatus | string;
  value: number | null;
}> = ({ status, value }) => {
  if (status === 'N_A') {
    return (
      <span className="inline-flex items-center gap-1 rounded-lg bg-rose-100 px-2.5 py-0.5 text-xs font-bold text-rose-700 dark:bg-rose-500/20 dark:text-rose-300">
        <span className="h-1.5 w-1.5 rounded-full bg-rose-600 dark:bg-rose-400" />
        N/A (Inactive)
      </span>
    );
  }
  if (status === 'PENDING' || value === null) {
    return (
      <span className="inline-flex items-center rounded-lg bg-sky-100 px-2.5 py-0.5 text-xs font-semibold text-sky-700 dark:bg-sky-500/20 dark:text-sky-300">
        Pending
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded-lg bg-emerald-100 px-2.5 py-0.5 text-xs font-bold text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300">
      {value}
    </span>
  );
};

export const PerformancePage: React.FC = () => {
  const { user } = useAuth();

  const canViewOwn = hasAnyPermission(user, [
    PERMISSIONS.PERFORMANCE_VIEW_OWN,
    PERMISSIONS.PERFORMANCE_VIEW_TEAM,
    PERMISSIONS.PERFORMANCE_VIEW_ALL,
  ]);
  const canViewTeamOrAll = hasAnyPermission(user, [
    PERMISSIONS.PERFORMANCE_VIEW_TEAM,
    PERMISSIONS.PERFORMANCE_VIEW_ALL,
    PERMISSIONS.PERFORMANCE_MANAGE_DISCIPLINARY_ACTIONS,
  ]);
  const canViewWeights = hasAnyPermission(user, [
    PERMISSIONS.PERFORMANCE_REVIEW_TASK_WEIGHTS,
    PERMISSIONS.PERFORMANCE_VIEW_TEAM,
    PERMISSIONS.PERFORMANCE_VIEW_ALL,
  ]);
  const canReviewWeights = hasPermission(
    user,
    PERMISSIONS.PERFORMANCE_REVIEW_TASK_WEIGHTS,
  );
  const canModifyWeights = hasPermission(
    user,
    PERMISSIONS.PERFORMANCE_MODIFY_TASK_WEIGHTS,
  );
  const canViewExecutiveTab = hasAnyPermission(user, [
    PERMISSIONS.PERFORMANCE_APPROVE_TASK_EVALUATION,
    PERMISSIONS.PERFORMANCE_CEO_TASK_DEDUCTION,
    PERMISSIONS.PERFORMANCE_VIEW_ALL,
  ]);
  const canManageDisciplinary =
    Boolean(user?.isProtected) ||
    (hasPermission(user, PERMISSIONS.PERFORMANCE_MANAGE_DISCIPLINARY_ACTIONS) &&
      ['CEO', 'CHRO'].includes(user?.role?.name?.toUpperCase() ?? ''));

  const [searchParams, setSearchParams] = useSearchParams();
  const [activeTab, setActiveTabState] = useState<PerfTab>(() => {
    const requested = searchParams.get('tab') as PerfTab | null;
    if (
      requested === 'my' ||
      requested === 'leaderboard' ||
      requested === 'weights' ||
      requested === 'executive' ||
      requested === 'team'
    ) {
      return requested;
    }
    return 'my';
  });
  const setActiveTab = (tab: PerfTab) => {
    setActiveTabState(tab);
    setSearchParams({ tab }, { replace: true });
  };
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Shared lookup lists
  const [periods, setPeriods] = useState<EvaluationPeriodRef[]>([]);
  const [selectedPeriodId, setSelectedPeriodId] = useState<number | undefined>(
    undefined,
  );
  const [teamsList, setTeamsList] = useState<Array<{ id: number; name: string }>>(
    [],
  );

  // My Performance
  const [myProfile, setMyProfile] =
    useState<PerformanceProfileResponse | null>(null);

  // Central Leaderboard (viewable by everyone)
  const [leaderboardData, setLeaderboardData] =
    useState<EmployeesPerformanceResponse | null>(null);
  const [leaderboardTeamId, setLeaderboardTeamId] = useState<
    number | undefined
  >(undefined);

  // Weight Review Queue
  const [weightStatusFilter, setWeightStatusFilter] = useState<string>('');
  const [weightReviews, setWeightReviews] = useState<TaskWeightReviewItem[]>(
    [],
  );

  // Executive Reviews
  const [execTaskQueue, setExecTaskQueue] = useState<ExecutiveTaskQueueItem[]>(
    [],
  );

  // Team & Disciplinary Overview + Enhanced Filters
  const [employeesData, setEmployeesData] =
    useState<EmployeesPerformanceResponse | null>(null);
  const [projectsList, setProjectsList] = useState<ProjectSummary[]>([]);
  const [selectedTeamId, setSelectedTeamId] = useState<number | undefined>(
    undefined,
  );
  const [selectedProjectId, setSelectedProjectId] = useState<
    number | undefined
  >(undefined);
  const [teamSearch, setTeamSearch] = useState('');
  const [teamRoleFilter, setTeamRoleFilter] = useState<
    'ALL' | 'C_LEVEL' | 'PM' | 'DEV'
  >('ALL');
  const [teamStatusFilter, setTeamStatusFilter] = useState<
    'ALL' | 'AVAILABLE' | 'N_A' | 'DEDUCTED'
  >('ALL');
  const [disciplinaryList, setDisciplinaryList] = useState<
    DisciplinaryActionRecord[]
  >([]);
  const [deductTarget, setDeductTarget] = useState<{
    userId: number;
    fullName: string;
    currentKpi: number;
  } | null>(null);
  const [deductPoints, setDeductPoints] = useState('5');
  const [deductReason, setDeductReason] = useState('');
  const [deductSubmitting, setDeductSubmitting] = useState(false);

  // Inspected employee modal
  const [inspectedProfile, setInspectedProfile] =
    useState<PerformanceProfileResponse | null>(null);

  useEffect(() => {
    if (!successMessage) return;
    const t = setTimeout(() => setSuccessMessage(null), 5000);
    return () => clearTimeout(t);
  }, [successMessage]);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [periodList, fetchedTeams] = await Promise.all([
        performanceApi.listPeriods().catch(() => []),
        teamsApi
          .list({ status: 'ACTIVE', limit: 50 })
          .then((r) => r.data.map((t) => ({ id: t.id, name: t.name })))
          .catch(() => []),
      ]);
      setPeriods(periodList);
      setTeamsList(fetchedTeams);
      const effectivePeriodId = selectedPeriodId ?? periodList[0]?.id;

      if (activeTab === 'my' && canViewOwn) {
        const profile = await performanceApi.getMyPerformance();
        setMyProfile(profile);
      } else if (activeTab === 'leaderboard') {
        const lb = await performanceApi.getLeaderboard({
          evaluationPeriodId: effectivePeriodId,
          teamId: leaderboardTeamId,
        });
        setLeaderboardData(lb);
      } else if (activeTab === 'weights' && canViewWeights) {
        const list = await performanceApi.listTaskWeights({
          ...(weightStatusFilter ? { status: weightStatusFilter } : {}),
        });
        setWeightReviews(list);
      } else if (activeTab === 'executive' && canViewExecutiveTab) {
        const queue = await performanceApi
          .listExecutiveTaskQueue()
          .catch(() => []);
        setExecTaskQueue(queue);
      } else if (activeTab === 'team' && canViewTeamOrAll) {
        const [empRes, projRes, discRes] = await Promise.all([
          performanceApi.listEmployees({
            evaluationPeriodId: effectivePeriodId,
            teamId: selectedTeamId,
            projectId: selectedProjectId,
          }),
          projectsApi
            .list({ status: 'ACTIVE', limit: 50 })
            .then((r) => r.data)
            .catch(() => []),
          performanceApi
            .listDisciplinaryActions({ evaluationPeriodId: effectivePeriodId })
            .catch(() => []),
        ]);
        setEmployeesData(empRes);
        setProjectsList(projRes);
        setDisciplinaryList(discRes);
      }
    } catch (err) {
      setError(extractApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [
    activeTab,
    canViewOwn,
    canViewWeights,
    canViewExecutiveTab,
    canViewTeamOrAll,
    weightStatusFilter,
    selectedPeriodId,
    selectedTeamId,
    selectedProjectId,
    leaderboardTeamId,
  ]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const effectiveTeamsList = useMemo(() => {
    if (teamsList.length > 0) return teamsList;
    const map = new Map<number, string>();
    for (const w of weightReviews) {
      if (w.project?.teamId && w.project.teamName) {
        map.set(w.project.teamId, w.project.teamName);
      }
    }
    for (const q of execTaskQueue) {
      if (q.teamId && q.teamName) map.set(q.teamId, q.teamName);
    }
    for (const emp of leaderboardData?.employees ?? []) {
      for (const s of emp.squads) map.set(s.teamId, s.teamName);
    }
    return Array.from(map.entries())
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [teamsList, weightReviews, execTaskQueue, leaderboardData]);

  const filteredTeamEmployees = useMemo(() => {
    if (!employeesData) return [];
    const q = teamSearch.trim().toLowerCase();
    return employeesData.employees.filter((row) => {
      const roleUpper = row.user.roleName.toUpperCase();
      if (
        teamRoleFilter === 'C_LEVEL' &&
        !['CEO', 'CTO', 'CFO', 'CHRO', 'CPO'].includes(roleUpper)
      ) {
        return false;
      }
      if (teamRoleFilter === 'PM' && roleUpper !== 'PROJECT MANAGER') {
        return false;
      }
      if (teamRoleFilter === 'DEV' && roleUpper !== 'DEVELOPER') {
        return false;
      }
      if (
        teamStatusFilter === 'AVAILABLE' &&
        row.weeklyKpi.status !== 'AVAILABLE'
      ) {
        return false;
      }
      if (teamStatusFilter === 'N_A' && row.weeklyKpi.status !== 'N_A') {
        return false;
      }
      if (
        teamStatusFilter === 'DEDUCTED' &&
        row.weeklyKpi.deductionTotal <= 0
      ) {
        return false;
      }
      if (
        q &&
        !row.user.fullName.toLowerCase().includes(q) &&
        !row.user.email.toLowerCase().includes(q) &&
        !row.squads.some((s) => s.teamName.toLowerCase().includes(q))
      ) {
        return false;
      }
      return true;
    });
  }, [employeesData, teamSearch, teamRoleFilter, teamStatusFilter]);

  const filteredDisciplinaryList = useMemo(() => {
    const allowedUserIds = new Set(
      filteredTeamEmployees.map((e) => e.user.id),
    );
    const hasFilter = Boolean(teamSearch || teamRoleFilter !== 'ALL' || selectedTeamId || selectedProjectId);
    return disciplinaryList.filter((d) =>
      hasFilter ? allowedUserIds.has(d.user.id) : true,
    );
  }, [
    disciplinaryList,
    filteredTeamEmployees,
    teamSearch,
    teamRoleFilter,
    selectedTeamId,
    selectedProjectId,
  ]);

  const handleReviewWeight = async (
    item: TaskWeightReviewItem,
    decision: 'APPROVE' | 'MODIFY',
    approvedWeight?: number,
    reviewNote?: string,
  ) => {
    setError(null);
    try {
      await performanceApi.reviewTaskWeight(item.id, {
        decision,
        ...(approvedWeight !== undefined ? { approvedWeight } : {}),
        ...(reviewNote ? { reviewNote } : {}),
      });
      setSuccessMessage(
        `Weight for ${item.taskNumber} updated (${decision}).`,
      );
      await loadData();
    } catch (err) {
      setError(extractApiErrorMessage(err));
    }
  };

  const handleAdjustTaskScore = async (
    taskId: number,
    score: number,
    note?: string | null,
  ) => {
    setError(null);
    try {
      await performanceApi.readApproveExecutiveEvaluation(taskId, {
        score,
        note: note ?? null,
      });
      setSuccessMessage(`Executive score (${score}) saved.`);
      await loadData();
    } catch (err) {
      setError(extractApiErrorMessage(err));
    }
  };

  const handleApplyCeoDeduction = async (
    taskId: number,
    deductionPoints: number,
    note?: string | null,
  ) => {
    setError(null);
    try {
      await performanceApi.applyCeoTaskDeduction(taskId, {
        deductionPoints,
        note: note ?? null,
      });
      setSuccessMessage(
        deductionPoints > 0
          ? `CEO task deduction (-${deductionPoints} pts) applied.`
          : 'CEO task deduction cleared.',
      );
      await loadData();
    } catch (err) {
      setError(extractApiErrorMessage(err));
    }
  };

  const handleIssueDeduction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!deductTarget || !employeesData) return;
    const pts = Number(deductPoints);
    if (Number.isNaN(pts) || pts <= 0 || pts > 100) {
      setError('Deduction must be between 0.01 and 100 percentage points.');
      return;
    }
    if (!deductReason.trim()) {
      setError('A mandatory reason is required for disciplinary deductions.');
      return;
    }
    setDeductSubmitting(true);
    setError(null);
    try {
      await performanceApi.issueDisciplinaryDeduction({
        userId: deductTarget.userId,
        evaluationPeriodId: employeesData.evaluationPeriod.id,
        deductionPoints: pts,
        reason: deductReason.trim(),
      });
      setSuccessMessage(
        `Issued -${pts} percentage-point KPI deduction to ${deductTarget.fullName}.`,
      );
      setDeductTarget(null);
      setDeductReason('');
      await loadData();
    } catch (err) {
      setError(extractApiErrorMessage(err));
    } finally {
      setDeductSubmitting(false);
    }
  };

  const handleInspectEmployee = async (userId: number) => {
    setError(null);
    try {
      const prof = await performanceApi.getEmployeePerformance(userId);
      setInspectedProfile(prof);
    } catch (err) {
      setError(extractApiErrorMessage(err));
    }
  };

  if (!canViewOwn && !canViewTeamOrAll && !canViewWeights && !canViewExecutiveTab) {
    return (
      <div className="rounded-2xl border border-gray-200 bg-white p-10 text-center shadow-sm dark:border-[#242934] dark:bg-[#13161C]">
        <ShieldAlert className="mx-auto h-10 w-10 text-rose-500" />
        <h2 className="mt-3 text-base font-semibold text-gray-900 dark:text-gray-100">
          Access Restricted
        </h2>
        <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
          You do not have permission to view Performance &amp; HR Management.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Header Row */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-gray-900 dark:text-gray-100">
            Performance &amp; HR
          </h2>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2">
          <button
            type="button"
            onClick={() => void loadData()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-xl border border-gray-200 bg-white px-3 py-2 text-xs font-medium text-gray-700 transition hover:bg-gray-50 disabled:opacity-50 dark:border-[#242934] dark:bg-[#13161C] dark:text-gray-200"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>

          <div className="inline-flex flex-wrap rounded-xl border border-gray-200/80 bg-white p-1 shadow-xs dark:border-[#242934] dark:bg-[#13161C]">
            {canViewOwn && (
              <button
                type="button"
                onClick={() => setActiveTab('my')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  activeTab === 'my'
                    ? 'bg-[#111317] text-white dark:bg-amber-500 dark:text-[#111317]'
                    : 'text-gray-600 hover:text-gray-900 dark:text-gray-300 dark:hover:text-white'
                }`}
              >
                <TrendingUp className="h-3.5 w-3.5" />
                <span>My Performance</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setActiveTab('leaderboard')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                activeTab === 'leaderboard'
                  ? 'bg-[#111317] text-white dark:bg-amber-500 dark:text-[#111317]'
                  : 'text-gray-600 hover:text-gray-900 dark:text-gray-300 dark:hover:text-white'
              }`}
            >
              <Trophy className="h-3.5 w-3.5" />
              <span>Leaderboard</span>
            </button>
            {canViewWeights && (
              <button
                type="button"
                onClick={() => setActiveTab('weights')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  activeTab === 'weights'
                    ? 'bg-[#111317] text-white dark:bg-amber-500 dark:text-[#111317]'
                    : 'text-gray-600 hover:text-gray-900 dark:text-gray-300 dark:hover:text-white'
                }`}
              >
                <Scale className="h-3.5 w-3.5" />
                <span>Weight Review</span>
              </button>
            )}
            {canViewExecutiveTab && (
              <button
                type="button"
                onClick={() => setActiveTab('executive')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  activeTab === 'executive'
                    ? 'bg-[#111317] text-white dark:bg-amber-500 dark:text-[#111317]'
                    : 'text-gray-600 hover:text-gray-900 dark:text-gray-300 dark:hover:text-white'
                }`}
              >
                <Award className="h-3.5 w-3.5" />
                <span>Executive Reviews</span>
              </button>
            )}
            {canViewTeamOrAll && (
              <button
                type="button"
                onClick={() => setActiveTab('team')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  activeTab === 'team'
                    ? 'bg-[#111317] text-white dark:bg-amber-500 dark:text-[#111317]'
                    : 'text-gray-600 hover:text-gray-900 dark:text-gray-300 dark:hover:text-white'
                }`}
              >
                <Users className="h-3.5 w-3.5" />
                <span>Team &amp; Disciplinary</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Banners */}
      {successMessage && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            {successMessage}
          </span>
          <button
            type="button"
            onClick={() => setSuccessMessage(null)}
            className="rounded p-1 hover:bg-emerald-100 dark:hover:bg-emerald-500/20"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {error && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-300">
          <span className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            {error}
          </span>
          <button
            type="button"
            onClick={() => setError(null)}
            className="rounded p-1 hover:bg-rose-100 dark:hover:bg-rose-500/20"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center rounded-2xl border border-gray-200/80 bg-white py-20 dark:border-[#242934] dark:bg-[#13161C]">
          <div className="h-7 w-7 animate-spin rounded-full border-2 border-gray-200 border-t-amber-500 dark:border-[#242934]" />
        </div>
      ) : (
        <>
          {/* ==================== TAB 1: MY PERFORMANCE (CLEAN OVERVIEW) ==================== */}
          {activeTab === 'my' && myProfile && (
            <div className="space-y-5">
              {/* Top Stats Cards */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
                <div className="rounded-2xl border border-gray-200/80 bg-white p-4 shadow-xs dark:border-[#242934] dark:bg-[#13161C]">
                  <p className="text-xs font-medium text-gray-500 dark:text-gray-400">
                    Current Week KPI
                  </p>
                  <div className="mt-2 flex items-center justify-between">
                    <span className="text-2xl font-bold text-gray-900 dark:text-gray-100">
                      {myProfile.currentWeek?.status === 'AVAILABLE' &&
                      myProfile.currentWeek.finalKpi !== null
                        ? myProfile.currentWeek.finalKpi
                        : myProfile.currentWeek?.status === 'PENDING'
                          ? 'Pending'
                          : 'N/A'}
                    </span>
                    {myProfile.currentWeek && (
                      <KpiBadge
                        status={myProfile.currentWeek.status}
                        value={myProfile.currentWeek.finalKpi}
                      />
                    )}
                  </div>
                  <p className="mt-1 text-[11px] text-gray-400">
                    {myProfile.currentWeek?.evaluationPeriod.label ?? '—'}
                  </p>
                </div>

                <div className="rounded-2xl border border-gray-200/80 bg-white p-4 shadow-xs dark:border-[#242934] dark:bg-[#13161C]">
                  <p className="text-xs font-medium text-gray-500 dark:text-gray-400">
                    Lifetime XP Balance
                  </p>
                  <div className="mt-2 flex items-center justify-between">
                    <span className="text-2xl font-bold text-amber-600 dark:text-amber-400">
                      {myProfile.xpSummary.currentXpBalance.toLocaleString()} XP
                    </span>
                    <Sparkles className="h-5 w-5 text-amber-500" />
                  </div>
                  <p className="mt-1 text-[11px] text-gray-400">
                    Tasks: +{myProfile.xpSummary.totalEarnedFromTasks} · Adj:{' '}
                    {myProfile.xpSummary.totalWeightAdjustments >= 0
                      ? `+${myProfile.xpSummary.totalWeightAdjustments}`
                      : myProfile.xpSummary.totalWeightAdjustments}
                  </p>
                </div>

                <div className="rounded-2xl border border-gray-200/80 bg-white p-4 shadow-xs dark:border-[#242934] dark:bg-[#13161C]">
                  <p className="text-xs font-medium text-gray-500 dark:text-gray-400">
                    Completed Tasks
                  </p>
                  <p className="mt-2 text-2xl font-bold text-gray-900 dark:text-gray-100">
                    {myProfile.taskPerformances.length}
                  </p>
                  <p className="mt-1 text-[11px] text-gray-400">
                    Evaluated deliverables
                  </p>
                </div>

                <div className="rounded-2xl border border-gray-200/80 bg-white p-4 shadow-xs dark:border-[#242934] dark:bg-[#13161C]">
                  <p className="text-xs font-medium text-gray-500 dark:text-gray-400">
                    Active Squads
                  </p>
                  <p className="mt-2 text-2xl font-bold text-gray-900 dark:text-gray-100">
                    {myProfile.employee.squads.length}
                  </p>
                  <p className="mt-1 truncate text-[11px] text-gray-400">
                    {myProfile.employee.squads.map((s) => s.name).join(', ') ||
                      'No active squad'}
                  </p>
                </div>
              </div>

              {/* Multi-Squad Breakdown for Latest Week */}
              {myProfile.currentWeek &&
                myProfile.currentWeek.squads.length > 0 && (
                  <div className="rounded-2xl border border-gray-200/80 bg-white p-4 shadow-xs dark:border-[#242934] dark:bg-[#13161C]">
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-sm font-semibold text-gray-900 dark:text-gray-100">
                        Current Week Squad KPI ({myProfile.currentWeek.evaluationPeriod.label})
                      </h3>
                      <Link
                        to="/performance/details"
                        className="inline-flex items-center gap-1 rounded-lg bg-[#111317] px-3 py-1.5 text-xs font-semibold text-white hover:bg-gray-800 dark:bg-amber-500 dark:text-[#111317]"
                      >
                        Full Tables &amp; Ledgers
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Link>
                    </div>
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                      {myProfile.currentWeek.squads.map((sq) => (
                        <div
                          key={sq.teamId}
                          className="flex items-center justify-between rounded-xl border border-gray-200/80 bg-gray-50/70 px-3.5 py-2.5 dark:border-[#242934] dark:bg-[#0D0F14]"
                        >
                          <div>
                            <p className="text-xs font-semibold text-gray-900 dark:text-gray-100">
                              {sq.teamName}
                            </p>
                            <p className="text-[11px] text-gray-500">
                              {sq.completedTaskCount} completed ·{' '}
                              {sq.evaluatedTaskCount} evaluated
                            </p>
                          </div>
                          <KpiBadge status={sq.status} value={sq.rawKpi} />
                        </div>
                      ))}
                    </div>
                  </div>
                )}

              {/* Charts Row */}
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                <div className="rounded-2xl border border-gray-200/80 bg-white p-4 shadow-xs dark:border-[#242934] dark:bg-[#13161C]">
                  <h3 className="mb-2 text-sm font-semibold text-gray-900 dark:text-gray-100">
                    Weekly KPI Trend
                  </h3>
                  <KpiTrendChart timeline={myProfile.weeklyTimeline} />
                </div>

                <div className="rounded-2xl border border-gray-200/80 bg-white p-4 shadow-xs dark:border-[#242934] dark:bg-[#13161C]">
                  <h3 className="mb-2 text-sm font-semibold text-gray-900 dark:text-gray-100">
                    XP Contributions by Task Weight Category
                  </h3>
                  <XpStackedBarChart data={myProfile.xpStackedByPeriod} />
                </div>
              </div>

              {/* Clean Preview Tables (Top rows only, simplified columns) */}
              <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
                {/* Recent Weekly KPIs */}
                <div className="overflow-hidden rounded-2xl border border-gray-200/80 bg-white shadow-xs dark:border-[#242934] dark:bg-[#13161C]">
                  <div className="flex items-center justify-between border-b border-gray-100 px-4 py-3 dark:border-[#242934]">
                    <h3 className="text-sm font-semibold text-gray-900 dark:text-gray-100">
                      Recent Weekly KPIs
                    </h3>
                    <Link
                      to="/performance/details?tab=weekly"
                      className="inline-flex items-center gap-1 text-xs font-semibold text-amber-600 hover:underline dark:text-amber-400"
                    >
                      View all ({myProfile.weeklyTimeline.length})
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full divide-y divide-gray-100 text-left text-xs dark:divide-[#242934]">
                      <thead className="bg-gray-50/80 text-[11px] font-semibold uppercase tracking-wider text-gray-500 dark:bg-[#0D0F14] dark:text-gray-400">
                        <tr>
                          <th className="px-4 py-2.5">Week</th>
                          <th className="px-3 py-2.5">Pre-Ded</th>
                          <th className="px-3 py-2.5">Deduction</th>
                          <th className="px-4 py-2.5 text-right">Final KPI</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100 dark:divide-[#242934]">
                        {[...myProfile.weeklyTimeline]
                          .reverse()
                          .slice(0, 4)
                          .map((wk) => (
                            <tr key={wk.evaluationPeriod.id}>
                              <td className="px-4 py-2.5 font-medium text-gray-900 dark:text-gray-100">
                                {wk.evaluationPeriod.label}
                              </td>
                              <td className="px-3 py-2.5 text-gray-600 dark:text-gray-300">
                                {wk.preDeductionKpi ?? '—'}
                              </td>
                              <td className="px-3 py-2.5">
                                {wk.deductionTotal > 0 ? (
                                  <span className="font-semibold text-rose-600">
                                    -{wk.deductionTotal}
                                  </span>
                                ) : (
                                  <span className="text-gray-400">0</span>
                                )}
                              </td>
                              <td className="px-4 py-2.5 text-right">
                                <KpiBadge status={wk.status} value={wk.finalKpi} />
                              </td>
                            </tr>
                          ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Recent XP Ledger Preview */}
                <div className="overflow-hidden rounded-2xl border border-gray-200/80 bg-white shadow-xs dark:border-[#242934] dark:bg-[#13161C]">
                  <div className="flex items-center justify-between border-b border-gray-100 px-4 py-3 dark:border-[#242934]">
                    <h3 className="text-sm font-semibold text-gray-900 dark:text-gray-100">
                      Recent XP Activity
                    </h3>
                    <Link
                      to="/performance/details?tab=xp"
                      className="inline-flex items-center gap-1 text-xs font-semibold text-amber-600 hover:underline dark:text-amber-400"
                    >
                      Full Ledger ({myProfile.xpSummary.transactions.length})
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full divide-y divide-gray-100 text-left text-xs dark:divide-[#242934]">
                      <thead className="bg-gray-50/80 text-[11px] font-semibold uppercase tracking-wider text-gray-500 dark:bg-[#0D0F14] dark:text-gray-400">
                        <tr>
                          <th className="px-4 py-2.5">Task</th>
                          <th className="px-3 py-2.5">Delta</th>
                          <th className="px-4 py-2.5 text-right">Balance</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100 dark:divide-[#242934]">
                        {myProfile.xpSummary.transactions
                          .slice(0, 4)
                          .map((tx) => (
                            <tr key={tx.id}>
                              <td className="px-4 py-2.5 font-medium text-gray-900 dark:text-gray-100">
                                <span className="font-mono text-[10px] text-gray-400">
                                  {tx.taskNumber}
                                </span>{' '}
                                · {tx.taskTitle}
                              </td>
                              <td
                                className={`px-3 py-2.5 font-bold ${
                                  tx.xpDelta >= 0
                                    ? 'text-emerald-600 dark:text-emerald-400'
                                    : 'text-rose-600 dark:text-rose-400'
                                }`}
                              >
                                {tx.xpDelta >= 0 ? `+${tx.xpDelta}` : tx.xpDelta} XP
                              </td>
                              <td className="px-4 py-2.5 text-right font-semibold text-gray-700 dark:text-gray-300">
                                {tx.newBalance.toLocaleString()} XP
                              </td>
                            </tr>
                          ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>

              {/* Clean Recent Completed Tasks Preview (NO Evaluator Components column) */}
              <div className="overflow-hidden rounded-2xl border border-gray-200/80 bg-white shadow-xs dark:border-[#242934] dark:bg-[#13161C]">
                <div className="flex items-center justify-between border-b border-gray-100 px-4 py-3 dark:border-[#242934]">
                  <h3 className="text-sm font-semibold text-gray-900 dark:text-gray-100">
                    Recent Task Satisfaction &amp; XP
                  </h3>
                  <Link
                    to="/performance/details?tab=tasks"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-amber-600 hover:underline dark:text-amber-400"
                  >
                    View all tasks ({myProfile.taskPerformances.length})
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full divide-y divide-gray-100 text-left text-xs dark:divide-[#242934]">
                    <thead className="bg-gray-50/80 text-[11px] font-semibold uppercase tracking-wider text-gray-500 dark:bg-[#0D0F14] dark:text-gray-400">
                      <tr>
                        <th className="px-4 py-2.5">Task</th>
                        <th className="px-3 py-2.5">Squad / Project</th>
                        <th className="px-3 py-2.5">Weight &amp; XP</th>
                        <th className="px-4 py-2.5 text-right">Official Score</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100 dark:divide-[#242934]">
                      {myProfile.taskPerformances.slice(0, 5).map((tp) => (
                        <tr key={tp.taskId}>
                          <td className="px-4 py-2.5">
                            <span className="font-mono text-[10px] font-semibold text-gray-500">
                              {tp.taskNumber}
                            </span>{' '}
                            <span className="font-semibold text-gray-900 dark:text-gray-100">
                              {tp.title}
                            </span>
                          </td>
                          <td className="px-3 py-2.5 text-gray-600 dark:text-gray-300">
                            {tp.project
                              ? `${tp.project.teamName ?? ''} · ${tp.project.name}`
                              : 'General'}
                          </td>
                          <td className="px-3 py-2.5">
                            {tp.weight ? (
                              <span className="font-semibold text-amber-600 dark:text-amber-400">
                                {tp.weight.category} (
                                {tp.weight.approvedWeight ??
                                  tp.weight.proposedWeight}
                                ) · +{tp.xpEarned} XP
                              </span>
                            ) : (
                              <span className="text-gray-400">—</span>
                            )}
                          </td>
                          <td className="px-4 py-2.5 text-right">
                            <span className="font-bold text-gray-900 dark:text-gray-100">
                              {tp.satisfaction?.officialScore ?? 'Pending'}
                            </span>
                            {tp.satisfaction?.hasExecutiveAdjustment && (
                              <span className="ml-1.5 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800 dark:bg-amber-500/20 dark:text-amber-300">
                                Exec Adj
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* ==================== TAB 2: CENTRAL LEADERBOARD (EVERYONE) ==================== */}
          {activeTab === 'leaderboard' && leaderboardData && (
            <LeaderboardView
              data={leaderboardData}
              periods={periods}
              teams={effectiveTeamsList}
              selectedPeriodId={selectedPeriodId}
              selectedTeamId={leaderboardTeamId}
              onPeriodChange={setSelectedPeriodId}
              onTeamChange={setLeaderboardTeamId}
            />
          )}

          {/* ==================== TAB 3: COMPACT WEIGHT REVIEW QUEUE ==================== */}
          {activeTab === 'weights' && canViewWeights && (
            <WeightReviewGrid
              items={weightReviews}
              teams={effectiveTeamsList}
              currentUserId={user?.id}
              canReviewWeights={canReviewWeights}
              canModifyWeights={canModifyWeights}
              statusFilter={weightStatusFilter}
              onStatusFilterChange={setWeightStatusFilter}
              onReviewWeight={handleReviewWeight}
            />
          )}

          {/* ==================== TAB 4: EXECUTIVE REVIEWS (COMPACT CARDS) ==================== */}
          {activeTab === 'executive' && canViewExecutiveTab && (
            <ExecutiveReviewGrid
              taskQueue={execTaskQueue}
              periods={periods}
              teams={effectiveTeamsList}
              onAdjustTaskScore={handleAdjustTaskScore}
              onApplyCeoDeduction={handleApplyCeoDeduction}
            />
          )}

          {/* ==================== TAB 5: TEAM & DISCIPLINARY ==================== */}
          {activeTab === 'team' && canViewTeamOrAll && employeesData && (
            <div className="space-y-4">
              {/* Enhanced Filters */}
              <div className="space-y-2.5 rounded-2xl border border-gray-200/80 bg-white p-3.5 shadow-xs dark:border-[#242934] dark:bg-[#13161C]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="relative min-w-[200px]">
                      <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-gray-400" />
                      <input
                        type="text"
                        value={teamSearch}
                        onChange={(e) => setTeamSearch(e.target.value)}
                        placeholder="Search employee or squad..."
                        className="w-full rounded-xl border border-gray-200 bg-gray-50/70 py-1.5 pl-8 pr-3 text-xs dark:border-[#242934] dark:bg-[#0D0F14] dark:text-gray-100"
                      />
                    </div>

                    <select
                      value={
                        selectedPeriodId ?? employeesData.evaluationPeriod.id
                      }
                      onChange={(e) =>
                        setSelectedPeriodId(
                          e.target.value ? Number(e.target.value) : undefined,
                        )
                      }
                      className="rounded-xl border border-gray-200 bg-white px-3 py-1.5 text-xs font-medium dark:border-[#242934] dark:bg-[#0D0F14]"
                    >
                      {periods.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.label}
                        </option>
                      ))}
                    </select>

                    <select
                      value={selectedTeamId ?? ''}
                      onChange={(e) =>
                        setSelectedTeamId(
                          e.target.value ? Number(e.target.value) : undefined,
                        )
                      }
                      className="rounded-xl border border-gray-200 bg-white px-3 py-1.5 text-xs font-medium dark:border-[#242934] dark:bg-[#0D0F14]"
                    >
                      <option value="">All Teams</option>
                      {effectiveTeamsList.map((tm) => (
                        <option key={tm.id} value={tm.id}>
                          {tm.name}
                        </option>
                      ))}
                    </select>

                    <select
                      value={selectedProjectId ?? ''}
                      onChange={(e) =>
                        setSelectedProjectId(
                          e.target.value ? Number(e.target.value) : undefined,
                        )
                      }
                      className="rounded-xl border border-gray-200 bg-white px-3 py-1.5 text-xs font-medium dark:border-[#242934] dark:bg-[#0D0F14]"
                    >
                      <option value="">All Authorized Projects</option>
                      {projectsList.map((pr) => (
                        <option key={pr.id} value={pr.id}>
                          {pr.name}
                        </option>
                      ))}
                    </select>

                    <select
                      value={teamRoleFilter}
                      onChange={(e) =>
                        setTeamRoleFilter(
                          e.target.value as 'ALL' | 'C_LEVEL' | 'PM' | 'DEV',
                        )
                      }
                      className="rounded-xl border border-gray-200 bg-white px-3 py-1.5 text-xs font-medium dark:border-[#242934] dark:bg-[#0D0F14]"
                    >
                      <option value="ALL">All Roles</option>
                      <option value="DEV">Developers</option>
                      <option value="PM">Project Managers</option>
                      <option value="C_LEVEL">C-Level</option>
                    </select>

                    <select
                      value={teamStatusFilter}
                      onChange={(e) =>
                        setTeamStatusFilter(
                          e.target.value as
                            | 'ALL'
                            | 'AVAILABLE'
                            | 'N_A'
                            | 'DEDUCTED',
                        )
                      }
                      className="rounded-xl border border-gray-200 bg-white px-3 py-1.5 text-xs font-medium dark:border-[#242934] dark:bg-[#0D0F14]"
                    >
                      <option value="ALL">All KPI Statuses</option>
                      <option value="AVAILABLE">Active KPI</option>
                      <option value="N_A">Inactive (N/A)</option>
                      <option value="DEDUCTED">Has Deduction</option>
                    </select>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 text-xs">
                    <span>
                      Avg KPI:{' '}
                      <strong>
                        {employeesData.summary.averageWeeklyKpi ?? '—'}
                      </strong>
                    </span>
                    <span>
                      Active:{' '}
                      <strong className="text-emerald-600">
                        {employeesData.summary.availableCount}
                      </strong>
                    </span>
                    <span>
                      N/A:{' '}
                      <strong className="text-rose-600">
                        {employeesData.summary.inactiveCount}
                      </strong>
                    </span>
                    <span>
                      XP:{' '}
                      <strong className="text-amber-600">
                        {employeesData.summary.totalXp.toLocaleString()}
                      </strong>
                    </span>
                  </div>
                </div>
              </div>

              {/* Employee Table */}
              <div className="overflow-hidden rounded-2xl border border-gray-200/80 bg-white shadow-xs dark:border-[#242934] dark:bg-[#13161C]">
                <div className="overflow-x-auto">
                  <table className="w-full divide-y divide-gray-100 text-left text-xs dark:divide-[#242934]">
                    <thead className="bg-gray-50/80 text-[11px] font-semibold uppercase tracking-wider text-gray-500 dark:bg-[#0D0F14] dark:text-gray-400">
                      <tr>
                        <th className="px-4 py-3">Employee</th>
                        <th className="px-3 py-3">Squad KPIs</th>
                        <th className="px-3 py-3">Pre-Deduction</th>
                        <th className="px-3 py-3">Deduction</th>
                        <th className="px-3 py-3">Final KPI</th>
                        <th className="px-3 py-3">Lifetime XP</th>
                        <th className="px-4 py-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100 dark:divide-[#242934]">
                      {filteredTeamEmployees.map((row) => {
                        const canDeduct =
                          canManageDisciplinary &&
                          row.weeklyKpi.status === 'AVAILABLE' &&
                          row.weeklyKpi.finalKpi !== null;
                        return (
                          <tr key={row.user.id}>
                            <td className="px-4 py-3">
                              <div className="flex items-center gap-2.5">
                                <Avatar
                                  name={row.user.fullName}
                                  src={row.user.profilePicture}
                                  size="sm"
                                />
                                <div>
                                  <p className="font-semibold text-gray-900 dark:text-gray-100">
                                    {row.user.fullName}
                                  </p>
                                  <p className="text-[11px] text-gray-500">
                                    {row.user.roleName} ·{' '}
                                    {row.completedTasksCount} completed
                                  </p>
                                </div>
                              </div>
                            </td>
                            <td className="px-3 py-3">
                              <div className="flex flex-wrap gap-1">
                                {row.squads.length === 0 ? (
                                  <span className="text-gray-400">—</span>
                                ) : (
                                  row.squads.map((sq) => (
                                    <span
                                      key={sq.teamId}
                                      className="rounded border border-gray-200 px-1.5 py-0.5 text-[10px] dark:border-[#242934]"
                                    >
                                      {sq.teamName}:{' '}
                                      <strong>
                                        {sq.status === 'N_A'
                                          ? 'N/A'
                                          : sq.status === 'PENDING'
                                            ? 'Pending'
                                            : sq.rawKpi}
                                      </strong>
                                    </span>
                                  ))
                                )}
                              </div>
                            </td>
                            <td className="px-3 py-3 font-medium">
                              {row.weeklyKpi.preDeductionKpi ?? '—'}
                            </td>
                            <td className="px-3 py-3">
                              {row.weeklyKpi.deductionTotal > 0 ? (
                                <span className="font-semibold text-rose-600">
                                  -{row.weeklyKpi.deductionTotal} pts
                                </span>
                              ) : (
                                <span className="text-gray-400">0</span>
                              )}
                            </td>
                            <td className="px-3 py-3">
                              <KpiBadge
                                status={row.weeklyKpi.status}
                                value={row.weeklyKpi.finalKpi}
                              />
                            </td>
                            <td className="px-3 py-3 font-bold text-amber-600 dark:text-amber-400">
                              {row.xpBalance.toLocaleString()} XP
                            </td>
                            <td className="px-4 py-3 text-right">
                              <div className="inline-flex items-center gap-1.5">
                                {canManageDisciplinary && (
                                  <button
                                    type="button"
                                    disabled={!canDeduct}
                                    title={
                                      canDeduct
                                        ? 'Issue disciplinary KPI deduction'
                                        : 'Deductions apply only to AVAILABLE numerical weekly KPIs'
                                    }
                                    onClick={() => {
                                      setDeductPoints('5');
                                      setDeductReason('');
                                      setDeductTarget({
                                        userId: row.user.id,
                                        fullName: row.user.fullName,
                                        currentKpi: row.weeklyKpi.finalKpi!,
                                      });
                                    }}
                                    className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-100 disabled:cursor-not-allowed disabled:opacity-40 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-300"
                                  >
                                    <Gavel className="h-3.5 w-3.5" />
                                    Deduct
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() =>
                                    void handleInspectEmployee(row.user.id)
                                  }
                                  className="rounded-lg bg-[#111317] px-2.5 py-1 text-[11px] font-semibold text-white dark:bg-amber-500 dark:text-[#111317]"
                                >
                                  Details
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Filtered Disciplinary Log */}
              {filteredDisciplinaryList.length > 0 && (
                <div className="rounded-2xl border border-gray-200/80 bg-white p-4 shadow-xs dark:border-[#242934] dark:bg-[#13161C]">
                  <h3 className="mb-2.5 text-sm font-semibold text-gray-900 dark:text-gray-100">
                    Disciplinary Deductions ({employeesData.evaluationPeriod.label})
                  </h3>
                  <div className="divide-y divide-gray-100 dark:divide-[#242934]">
                    {filteredDisciplinaryList.map((d) => (
                      <div
                        key={d.id}
                        className="flex flex-wrap items-center justify-between gap-2 py-2 text-xs"
                      >
                        <div>
                          <span className="font-semibold text-gray-900 dark:text-gray-100">
                            {d.user.fullName}
                          </span>{' '}
                          <span className="font-bold text-rose-600">
                            -{d.deductionPoints} pts
                          </span>{' '}
                          <span className="text-gray-500">
                            ({d.previousKpi} → {d.updatedKpi}) · “{d.reason}”
                          </span>
                        </div>
                        <span className="text-[11px] text-gray-400">
                          By {d.authorizedBy?.fullName} (
                          {d.authorizedBy?.roleName})
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </>
      )}

      {/* Disciplinary Deduction Modal */}
      <Modal
        isOpen={Boolean(deductTarget)}
        onClose={() => setDeductTarget(null)}
        title="Issue Disciplinary KPI Deduction"
        subtitle={
          deductTarget
            ? `${deductTarget.fullName} · Current Weekly KPI: ${deductTarget.currentKpi}`
            : ''
        }
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleIssueDeduction} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
              Deduction (Percentage Points)
            </label>
            <input
              type="number"
              min={0.5}
              max={100}
              step="0.5"
              required
              value={deductPoints}
              onChange={(e) => setDeductPoints(e.target.value)}
              className="w-full rounded-xl border border-gray-200 bg-white px-3.5 py-2 text-sm dark:border-[#242934] dark:bg-[#0D0F14]"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
              Mandatory Reason <span className="text-rose-500">*</span>
            </label>
            <textarea
              rows={3}
              required
              maxLength={500}
              value={deductReason}
              onChange={(e) => setDeductReason(e.target.value)}
              placeholder="Document the conduct or policy issue..."
              className="w-full rounded-xl border border-gray-200 bg-white px-3.5 py-2 text-sm dark:border-[#242934] dark:bg-[#0D0F14]"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setDeductTarget(null)}
              className="rounded-xl border border-gray-200 px-4 py-2 text-sm font-medium text-gray-700 dark:border-[#242934] dark:text-gray-200"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={deductSubmitting}
              className="rounded-xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700"
            >
              {deductSubmitting ? 'Applying...' : 'Confirm Deduction'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Inspected Employee Performance Modal */}
      <Modal
        isOpen={Boolean(inspectedProfile)}
        onClose={() => setInspectedProfile(null)}
        title={
          inspectedProfile
            ? `${inspectedProfile.employee.fullName} — Performance`
            : ''
        }
        subtitle={inspectedProfile?.employee.roleName}
        maxWidthClass="max-w-4xl"
      >
        {inspectedProfile && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="rounded-xl border border-gray-200 p-3 dark:border-[#242934]">
                <p className="text-xs text-gray-500">Current Weekly KPI</p>
                <div className="mt-1">
                  {inspectedProfile.currentWeek && (
                    <KpiBadge
                      status={inspectedProfile.currentWeek.status}
                      value={inspectedProfile.currentWeek.finalKpi}
                    />
                  )}
                </div>
              </div>
              <div className="rounded-xl border border-gray-200 p-3 dark:border-[#242934]">
                <p className="text-xs text-gray-500">Lifetime XP</p>
                <p className="mt-1 text-lg font-bold text-amber-600">
                  {inspectedProfile.xpSummary.currentXpBalance.toLocaleString()}{' '}
                  XP
                </p>
              </div>
              <div className="rounded-xl border border-gray-200 p-3 dark:border-[#242934]">
                <p className="text-xs text-gray-500">Completed Tasks</p>
                <p className="mt-1 text-lg font-bold">
                  {inspectedProfile.taskPerformances.length}
                </p>
              </div>
            </div>
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <div className="rounded-xl border border-gray-200 p-3 dark:border-[#242934]">
                <p className="mb-1 text-xs font-semibold">KPI Trend</p>
                <KpiTrendChart timeline={inspectedProfile.weeklyTimeline} />
              </div>
              <div className="rounded-xl border border-gray-200 p-3 dark:border-[#242934]">
                <p className="mb-1 text-xs font-semibold">
                  XP by Weight Category
                </p>
                <XpStackedBarChart data={inspectedProfile.xpStackedByPeriod} />
              </div>
            </div>
            <div className="flex justify-end">
              <Link
                to={`/performance/details?userId=${inspectedProfile.employee.id}`}
                className="inline-flex items-center gap-1 rounded-xl bg-[#111317] px-3.5 py-2 text-xs font-semibold text-white hover:bg-gray-800 dark:bg-amber-500 dark:text-[#111317]"
              >
                Open Full Breakdown &amp; Ledgers
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
