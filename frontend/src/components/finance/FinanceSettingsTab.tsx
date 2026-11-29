import React, { useCallback, useEffect, useState } from 'react';
import {
  Award,
  Save,
  Settings,
  ShieldAlert,
  Trash2,
  UserPlus,
} from 'lucide-react';
import {
  extractApiErrorMessage,
  financeApi,
  usersApi,
} from '../../api/client';
import {
  FinanceSettingsResponse,
  User,
} from '../../types';
import { formatBdt } from './formatBdt';

interface FinanceSettingsTabProps {
  canEditSettings: boolean;
  onSuccess: (msg: string) => void;
  onError: (msg: string) => void;
}

export const FinanceSettingsTab: React.FC<FinanceSettingsTabProps> = ({
  canEditSettings,
  onSuccess,
  onError,
}) => {
  const [data, setData] = useState<FinanceSettingsResponse | null>(null);
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // Form states for Section 1, 2, 3
  const [defaultWeeklyBaseSalary, setDefaultWeeklyBaseSalary] = useState('2500');
  const [roleSalaries, setRoleSalaries] = useState<Record<number, string>>({});

  const [kpiBonusThreshold, setKpiBonusThreshold] = useState('70');
  const [kpiBonusRatePerPoint, setKpiBonusRatePerPoint] = useState('5');
  const [maxBonusPercent, setMaxBonusPercent] = useState('100');
  const [maxBonusAmount, setMaxBonusAmount] = useState('');

  const [kpiPenaltyThreshold, setKpiPenaltyThreshold] = useState('60');
  const [kpiPenaltyRatePerPoint, setKpiPenaltyRatePerPoint] = useState('2');
  const [maxPenaltyPercent, setMaxPenaltyPercent] = useState('50');
  const [maxPenaltyAmount, setMaxPenaltyAmount] = useState('');

  // Individual salary override form
  const [overrideUserId, setOverrideUserId] = useState('');
  const [overrideSalary, setOverrideSalary] = useState('');
  const [overrideReason, setOverrideReason] = useState('');
  const [savingOverride, setSavingOverride] = useState(false);

  const syncFromResponse = useCallback((res: FinanceSettingsResponse) => {
    setData(res);
    setDefaultWeeklyBaseSalary(String(res.settings.defaultWeeklyBaseSalary));
    const map: Record<number, string> = {};
    for (const rr of res.roleRules) {
      map[rr.roleId] = String(rr.weeklyBaseSalary);
    }
    setRoleSalaries(map);
    setKpiBonusThreshold(String(res.settings.kpiBonusThreshold));
    setKpiBonusRatePerPoint(String(res.settings.kpiBonusRatePerPoint));
    setMaxBonusPercent(
      res.settings.maxBonusPercent !== null
        ? String(res.settings.maxBonusPercent)
        : '',
    );
    setMaxBonusAmount(
      res.settings.maxBonusAmount !== null
        ? String(res.settings.maxBonusAmount)
        : '',
    );
    setKpiPenaltyThreshold(String(res.settings.kpiPenaltyThreshold));
    setKpiPenaltyRatePerPoint(String(res.settings.kpiPenaltyRatePerPoint));
    setMaxPenaltyPercent(
      res.settings.maxPenaltyPercent !== null
        ? String(res.settings.maxPenaltyPercent)
        : '',
    );
    setMaxPenaltyAmount(
      res.settings.maxPenaltyAmount !== null
        ? String(res.settings.maxPenaltyAmount)
        : '',
    );
  }, []);

  const loadSettings = useCallback(async () => {
    setLoading(true);
    try {
      const [settingsRes, usersRes] = await Promise.all([
        financeApi.getSettings(),
        usersApi.list({ status: 'ACTIVE', limit: 100 }).catch(() => null),
      ]);
      syncFromResponse(settingsRes);
      if (usersRes) setUsers(usersRes.data);
    } catch (err) {
      onError(extractApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [syncFromResponse, onError]);

  useEffect(() => {
    void loadSettings();
  }, [loadSettings]);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!data) return;
    const bonusThresh = Number(kpiBonusThreshold);
    const penaltyThresh = Number(kpiPenaltyThreshold);
    if (penaltyThresh > bonusThresh) {
      onError('KPI penalty threshold cannot be higher than bonus threshold.');
      return;
    }

    setSaving(true);
    try {
      const res = await financeApi.updateSettings({
        defaultWeeklyBaseSalary: Number(defaultWeeklyBaseSalary) || 0,
        kpiBonusThreshold: bonusThresh,
        kpiBonusRatePerPoint: Number(kpiBonusRatePerPoint) || 0,
        maxBonusPercent: maxBonusPercent ? Number(maxBonusPercent) : null,
        maxBonusAmount: maxBonusAmount ? Number(maxBonusAmount) : null,
        kpiPenaltyThreshold: penaltyThresh,
        kpiPenaltyRatePerPoint: Number(kpiPenaltyRatePerPoint) || 0,
        maxPenaltyPercent: maxPenaltyPercent ? Number(maxPenaltyPercent) : null,
        maxPenaltyAmount: maxPenaltyAmount ? Number(maxPenaltyAmount) : null,
        roleRules: data.roleRules.map((rr) => ({
          roleId: rr.roleId,
          weeklyBaseSalary:
            Number(roleSalaries[rr.roleId]) || rr.weeklyBaseSalary,
          kpiBonusThreshold: rr.kpiBonusThreshold,
          kpiBonusRatePerPoint: rr.kpiBonusRatePerPoint,
          maxBonusPercent: rr.maxBonusPercent,
          maxBonusAmount: rr.maxBonusAmount,
          kpiPenaltyThreshold: rr.kpiPenaltyThreshold,
          kpiPenaltyRatePerPoint: rr.kpiPenaltyRatePerPoint,
          maxPenaltyPercent: rr.maxPenaltyPercent,
          maxPenaltyAmount: rr.maxPenaltyAmount,
        })),
      });
      syncFromResponse(res);
      onSuccess(
        'Finance settings saved. Updated rules will apply to future payroll preparations.',
      );
    } catch (err) {
      onError(extractApiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleAddOverride = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!overrideUserId || !overrideSalary) return;
    setSavingOverride(true);
    try {
      const res = await financeApi.upsertSalaryOverride({
        userId: Number(overrideUserId),
        weeklyBaseSalary: Number(overrideSalary),
        reason: overrideReason.trim() || undefined,
      });
      syncFromResponse(res);
      setOverrideUserId('');
      setOverrideSalary('');
      setOverrideReason('');
      onSuccess('Individual salary override saved.');
    } catch (err) {
      onError(extractApiErrorMessage(err));
    } finally {
      setSavingOverride(false);
    }
  };

  const handleRemoveOverride = async (userId: number) => {
    try {
      const res = await financeApi.removeSalaryOverride(userId);
      syncFromResponse(res);
      onSuccess('Individual salary override removed.');
    } catch (err) {
      onError(extractApiErrorMessage(err));
    }
  };

  if (loading || !data) {
    return (
      <div className="flex justify-center py-14">
        <div className="h-6 w-6 animate-spin rounded-full border-2 border-gray-200 border-t-amber-500" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-gray-200/80 bg-white p-4 shadow-xs dark:border-[#242934] dark:bg-[#13161C]">
        <div className="flex items-center gap-2">
          <Settings className="h-4 w-4 text-amber-500" />
          <h2 className="text-sm font-semibold text-gray-900 dark:text-gray-100">
            Finance Policy &amp; Compensation Settings
          </h2>
        </div>
        <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
          Changes apply strictly to future payroll runs. Previously completed
          payrolls preserve their historical salary and KPI rule snapshots.
        </p>
      </div>

      <form onSubmit={handleSaveSettings} className="space-y-6">
        {/* SECTION 1: Default Salary Settings */}
        <div className="rounded-2xl border border-gray-200/80 bg-white p-5 shadow-xs dark:border-[#242934] dark:bg-[#13161C]">
          <h3 className="text-sm font-semibold text-gray-900 dark:text-gray-100">
            1. Default Salary Settings (Weekly BDT)
          </h3>
          <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
            Configure weekly base salaries for every company role.
          </p>

          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {data.roleRules.map((rr) => (
              <div
                key={rr.roleId}
                className="rounded-xl border border-gray-100 bg-gray-50/60 p-3 dark:border-[#242934] dark:bg-[#0D0F14]"
              >
                <label className="block text-xs font-semibold text-gray-700 dark:text-gray-200">
                  {rr.roleName}
                </label>
                <input
                  type="number"
                  min={0}
                  step="50"
                  disabled={!canEditSettings}
                  value={roleSalaries[rr.roleId] ?? String(rr.weeklyBaseSalary)}
                  onChange={(e) =>
                    setRoleSalaries((prev) => ({
                      ...prev,
                      [rr.roleId]: e.target.value,
                    }))
                  }
                  className="mt-1.5 w-full rounded-lg border border-gray-200 bg-white px-2.5 py-1.5 text-sm font-semibold dark:border-[#242934] dark:bg-[#13161C] dark:text-gray-100"
                />
              </div>
            ))}
          </div>

          <div className="mt-4 max-w-xs">
            <label className="block text-xs font-semibold text-gray-700 dark:text-gray-200">
              Fallback Default Weekly Salary (৳)
            </label>
            <input
              type="number"
              min={0}
              disabled={!canEditSettings}
              value={defaultWeeklyBaseSalary}
              onChange={(e) => setDefaultWeeklyBaseSalary(e.target.value)}
              className="mt-1 w-full rounded-xl border border-gray-200 bg-white px-3 py-1.5 text-sm dark:border-[#242934] dark:bg-[#0D0F14] dark:text-gray-100"
            />
          </div>
        </div>

        {/* SECTION 2: KPI Bonus Settings */}
        <div className="rounded-2xl border border-gray-200/80 bg-white p-5 shadow-xs dark:border-[#242934] dark:bg-[#13161C]">
          <div className="flex items-center gap-2">
            <Award className="h-4 w-4 text-emerald-500" />
            <h3 className="text-sm font-semibold text-gray-900 dark:text-gray-100">
              2. KPI Bonus Settings
            </h3>
          </div>
          <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
            Applied automatically when finalized weekly KPI score exceeds the
            bonus threshold.
          </p>

          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="block text-xs font-semibold text-gray-700 dark:text-gray-200">
                Minimum KPI Score for Bonus
              </label>
              <input
                type="number"
                min={0}
                max={100}
                step="0.5"
                disabled={!canEditSettings}
                value={kpiBonusThreshold}
                onChange={(e) => setKpiBonusThreshold(e.target.value)}
                className="mt-1 w-full rounded-xl border border-gray-200 bg-white px-3 py-1.5 text-sm dark:border-[#242934] dark:bg-[#0D0F14]"
              />
              <p className="mt-1 text-[11px] text-gray-400">
                Score must be above this threshold
              </p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 dark:text-gray-200">
                Bonus Rate (% of base per KPI pt)
              </label>
              <input
                type="number"
                min={0}
                max={100}
                step="0.5"
                disabled={!canEditSettings}
                value={kpiBonusRatePerPoint}
                onChange={(e) => setKpiBonusRatePerPoint(e.target.value)}
                className="mt-1 w-full rounded-xl border border-gray-200 bg-white px-3 py-1.5 text-sm dark:border-[#242934] dark:bg-[#0D0F14]"
              />
              <p className="mt-1 text-[11px] text-gray-400">
                e.g. 5% × points above threshold
              </p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 dark:text-gray-200">
                Max Bonus % Cap (Optional)
              </label>
              <input
                type="number"
                min={0}
                max={500}
                disabled={!canEditSettings}
                value={maxBonusPercent}
                onChange={(e) => setMaxBonusPercent(e.target.value)}
                placeholder="No % cap"
                className="mt-1 w-full rounded-xl border border-gray-200 bg-white px-3 py-1.5 text-sm dark:border-[#242934] dark:bg-[#0D0F14]"
              />
              <p className="mt-1 text-[11px] text-gray-400">
                Maximum bonus as % of base salary
              </p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 dark:text-gray-200">
                Max Bonus Amount ৳ (Optional)
              </label>
              <input
                type="number"
                min={0}
                disabled={!canEditSettings}
                value={maxBonusAmount}
                onChange={(e) => setMaxBonusAmount(e.target.value)}
                placeholder="No ৳ cap"
                className="mt-1 w-full rounded-xl border border-gray-200 bg-white px-3 py-1.5 text-sm dark:border-[#242934] dark:bg-[#0D0F14]"
              />
              <p className="mt-1 text-[11px] text-gray-400">
                Hard BDT bonus ceiling per week
              </p>
            </div>
          </div>
        </div>

        {/* SECTION 3: KPI Penalty Settings */}
        <div className="rounded-2xl border border-gray-200/80 bg-white p-5 shadow-xs dark:border-[#242934] dark:bg-[#13161C]">
          <div className="flex items-center gap-2">
            <ShieldAlert className="h-4 w-4 text-rose-500" />
            <h3 className="text-sm font-semibold text-gray-900 dark:text-gray-100">
              3. KPI Penalty Settings
            </h3>
          </div>
          <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
            Applied automatically when finalized weekly KPI score falls below
            the penalty threshold.
          </p>

          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="block text-xs font-semibold text-gray-700 dark:text-gray-200">
                KPI Penalty Threshold
              </label>
              <input
                type="number"
                min={0}
                max={100}
                step="0.5"
                disabled={!canEditSettings}
                value={kpiPenaltyThreshold}
                onChange={(e) => setKpiPenaltyThreshold(e.target.value)}
                className="mt-1 w-full rounded-xl border border-gray-200 bg-white px-3 py-1.5 text-sm dark:border-[#242934] dark:bg-[#0D0F14]"
              />
              <p className="mt-1 text-[11px] text-gray-400">
                Penalty triggers if KPI &lt; threshold
              </p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 dark:text-gray-200">
                Penalty Rate (% of base per KPI pt)
              </label>
              <input
                type="number"
                min={0}
                max={100}
                step="0.5"
                disabled={!canEditSettings}
                value={kpiPenaltyRatePerPoint}
                onChange={(e) => setKpiPenaltyRatePerPoint(e.target.value)}
                className="mt-1 w-full rounded-xl border border-gray-200 bg-white px-3 py-1.5 text-sm dark:border-[#242934] dark:bg-[#0D0F14]"
              />
              <p className="mt-1 text-[11px] text-gray-400">
                e.g. 2% × points below threshold
              </p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 dark:text-gray-200">
                Max Penalty % Cap (Optional)
              </label>
              <input
                type="number"
                min={0}
                max={100}
                disabled={!canEditSettings}
                value={maxPenaltyPercent}
                onChange={(e) => setMaxPenaltyPercent(e.target.value)}
                placeholder="No % cap"
                className="mt-1 w-full rounded-xl border border-gray-200 bg-white px-3 py-1.5 text-sm dark:border-[#242934] dark:bg-[#0D0F14]"
              />
              <p className="mt-1 text-[11px] text-gray-400">
                Maximum deduction as % of base salary
              </p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 dark:text-gray-200">
                Max Penalty Amount ৳ (Optional)
              </label>
              <input
                type="number"
                min={0}
                disabled={!canEditSettings}
                value={maxPenaltyAmount}
                onChange={(e) => setMaxPenaltyAmount(e.target.value)}
                placeholder="No ৳ cap"
                className="mt-1 w-full rounded-xl border border-gray-200 bg-white px-3 py-1.5 text-sm dark:border-[#242934] dark:bg-[#0D0F14]"
              />
              <p className="mt-1 text-[11px] text-gray-400">
                Hard BDT penalty ceiling per week
              </p>
            </div>
          </div>
        </div>

        {canEditSettings && (
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-xl bg-[#111317] px-5 py-2.5 text-xs font-semibold text-white hover:bg-black disabled:opacity-50 dark:bg-amber-500 dark:text-[#111317] dark:hover:bg-amber-400"
            >
              <Save className="h-4 w-4" />
              {saving ? 'Saving Settings...' : 'Save Finance Settings'}
            </button>
          </div>
        )}
      </form>

      {/* Individual Employee Salary Overrides */}
      <div className="rounded-2xl border border-gray-200/80 bg-white p-5 shadow-xs dark:border-[#242934] dark:bg-[#13161C]">
        <div className="flex items-center gap-2">
          <UserPlus className="h-4 w-4 text-amber-500" />
          <h3 className="text-sm font-semibold text-gray-900 dark:text-gray-100">
            Individual Salary Overrides
          </h3>
        </div>
        <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
          Override the default role base salary for specific employees when
          required.
        </p>

        {canEditSettings && (
          <form
            onSubmit={handleAddOverride}
            className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-4"
          >
            <select
              required
              value={overrideUserId}
              onChange={(e) => setOverrideUserId(e.target.value)}
              className="rounded-xl border border-gray-200 bg-white px-3 py-2 text-xs dark:border-[#242934] dark:bg-[#0D0F14]"
            >
              <option value="">Select Employee</option>
              {users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.fullName} ({u.role.name})
                </option>
              ))}
            </select>
            <input
              type="number"
              min={0}
              step="50"
              required
              placeholder="Weekly Base Salary (৳)"
              value={overrideSalary}
              onChange={(e) => setOverrideSalary(e.target.value)}
              className="rounded-xl border border-gray-200 bg-white px-3 py-2 text-xs dark:border-[#242934] dark:bg-[#0D0F14]"
            />
            <input
              type="text"
              placeholder="Reason (optional)"
              value={overrideReason}
              onChange={(e) => setOverrideReason(e.target.value)}
              className="rounded-xl border border-gray-200 bg-white px-3 py-2 text-xs dark:border-[#242934] dark:bg-[#0D0F14]"
            />
            <button
              type="submit"
              disabled={savingOverride}
              className="rounded-xl bg-[#111317] px-4 py-2 text-xs font-semibold text-white dark:bg-amber-500 dark:text-[#111317]"
            >
              {savingOverride ? 'Applying...' : 'Set Salary Override'}
            </button>
          </form>
        )}

        {data.salaryOverrides.length > 0 && (
          <div className="mt-4 overflow-x-auto rounded-xl border border-gray-200 dark:border-[#242934]">
            <table className="w-full divide-y divide-gray-100 text-left text-xs dark:divide-[#242934]">
              <thead className="bg-gray-50 dark:bg-[#0D0F14]">
                <tr>
                  <th className="px-3 py-2">Employee</th>
                  <th className="px-3 py-2">Role</th>
                  <th className="px-3 py-2 text-right">Override Salary</th>
                  <th className="px-3 py-2">Reason</th>
                  {canEditSettings && (
                    <th className="px-3 py-2 text-right">Remove</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-[#242934]">
                {data.salaryOverrides.map((ov) => (
                  <tr key={ov.id}>
                    <td className="px-3 py-2 font-semibold">
                      {ov.user.fullName}
                    </td>
                    <td className="px-3 py-2">{ov.user.roleName}</td>
                    <td className="px-3 py-2 text-right font-bold text-amber-600">
                      {formatBdt(ov.weeklyBaseSalary)}
                    </td>
                    <td className="px-3 py-2 text-gray-500">
                      {ov.reason ?? '—'}
                    </td>
                    {canEditSettings && (
                      <td className="px-3 py-2 text-right">
                        <button
                          type="button"
                          onClick={() => void handleRemoveOverride(ov.userId)}
                          className="rounded-lg p-1 text-rose-600 hover:bg-rose-50 dark:text-rose-400"
                          title="Remove override"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
