import React, { useCallback, useEffect, useState } from 'react';
import { Award, CheckCircle2, Scale, Sparkles } from 'lucide-react';
import { extractApiErrorMessage, performanceApi } from '../../api/client';
import {
  TASK_WEIGHT_PRESET_MAP,
  TaskEvaluationDetailResponse,
  TaskWeightCategory,
} from '../../types';

interface TaskPerformancePanelProps {
  taskId: number;
  taskStatus: string;
  onUpdated?: () => void;
}

export const TaskPerformancePanel: React.FC<TaskPerformancePanelProps> = ({
  taskId,
  taskStatus,
  onUpdated,
}) => {
  const [detail, setDetail] = useState<TaskEvaluationDetailResponse | null>(
    null,
  );
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Weight proposal / revision state
  const [weightFormOpen, setWeightFormOpen] = useState(false);
  const [category, setCategory] = useState<TaskWeightCategory>('MEDIUM');
  const [customWeight, setCustomWeight] = useState('3');
  const [weightSubmitting, setWeightSubmitting] = useState(false);

  // PM evaluation state
  const [pmScoreInput, setPmScoreInput] = useState('85');
  const [pmNoteInput, setPmNoteInput] = useState('');
  const [pmSubmitting, setPmSubmitting] = useState(false);

  // Executive Score Override & CEO Task Deduction state
  const [execOverrideScore, setExecOverrideScore] = useState('');
  const [execOverrideNote, setExecOverrideNote] = useState('');
  const [approvingExec, setApprovingExec] = useState(false);
  const [ceoDeductPts, setCeoDeductPts] = useState('');
  const [ceoDeductNote, setCeoDeductNote] = useState('');
  const [applyingDeduction, setApplyingDeduction] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await performanceApi.getTaskEvaluation(taskId);
      setDetail(res);
      if (res.taskWeight) {
        setCategory(
          (res.taskWeight.category as TaskWeightCategory) || 'MEDIUM',
        );
        setCustomWeight(String(res.taskWeight.proposedWeight));
      }
      if (res.evaluation) {
        const myComp = res.capabilities.executiveComponent
          ? res.evaluation.components.find(
              (c) => c.component === res.capabilities.executiveComponent,
            )
          : undefined;
        setExecOverrideScore(
          String(
            myComp?.score ??
              res.evaluation.pmScore ??
              res.evaluation.officialScore ??
              '',
          ),
        );
        setCeoDeductPts(String(res.evaluation.ceoDeduction ?? 0));
        setCeoDeductNote(res.evaluation.ceoDeductionNote ?? '');
      }
    } catch {
      // Non-critical if user has minimal permissions
    } finally {
      setLoading(false);
    }
  }, [taskId]);

  useEffect(() => {
    void load();
  }, [load, taskStatus]);

  const handleProposeWeight = async (e: React.FormEvent) => {
    e.preventDefault();
    setWeightSubmitting(true);
    setError(null);
    try {
      await performanceApi.proposeTaskWeight(taskId, {
        category,
        ...(category === 'CUSTOM'
          ? { proposedWeight: Number(customWeight) }
          : {}),
      });
      setWeightFormOpen(false);
      setFeedback('Task weight proposal saved for CHRO review.');
      await load();
      onUpdated?.();
    } catch (err) {
      setError(extractApiErrorMessage(err));
    } finally {
      setWeightSubmitting(false);
    }
  };

  const handleSubmitPmScore = async (e: React.FormEvent) => {
    e.preventDefault();
    const numeric = Number(pmScoreInput);
    if (Number.isNaN(numeric) || numeric < 0 || numeric > 100) {
      setError('Satisfaction score must be between 0 and 100.');
      return;
    }
    setPmSubmitting(true);
    setError(null);
    try {
      const updated = await performanceApi.submitPmEvaluation(taskId, {
        score: numeric,
        note: pmNoteInput.trim() || null,
      });
      setDetail(updated);
      setFeedback(
        'PM satisfaction submitted. Executive components prepopulated as Provisional.',
      );
      onUpdated?.();
    } catch (err) {
      setError(extractApiErrorMessage(err));
    } finally {
      setPmSubmitting(false);
    }
  };

  const handleReadApprove = async () => {
    const num = Number(execOverrideScore);
    if (
      execOverrideScore.trim() === '' ||
      Number.isNaN(num) ||
      num < 0 ||
      num > 100
    ) {
      setError('Executive score must be between 0 and 100.');
      return;
    }
    setApprovingExec(true);
    setError(null);
    try {
      const updated = await performanceApi.readApproveExecutiveEvaluation(
        taskId,
        {
          score: num,
          note: execOverrideNote.trim() || null,
        },
      );
      setDetail(updated);
      setExecOverrideNote('');
      setFeedback('Executive task score saved.');
      onUpdated?.();
    } catch (err) {
      setError(extractApiErrorMessage(err));
    } finally {
      setApprovingExec(false);
    }
  };

  const handleApplyCeoDeduction = async () => {
    const pts = Number(ceoDeductPts);
    if (ceoDeductPts.trim() === '' || Number.isNaN(pts) || pts < 0 || pts > 100) {
      setError('CEO deduction must be between 0 and 100 points.');
      return;
    }
    setApplyingDeduction(true);
    setError(null);
    try {
      const updated = await performanceApi.applyCeoTaskDeduction(taskId, {
        deductionPoints: pts,
        note: ceoDeductNote.trim() || null,
      });
      setDetail(updated);
      setFeedback(`Applied -${pts} pts CEO task deduction.`);
      onUpdated?.();
    } catch (err) {
      setError(extractApiErrorMessage(err));
    } finally {
      setApplyingDeduction(false);
    }
  };

  if (loading || !detail) return null;

  const tw = detail.taskWeight;
  const ev = detail.evaluation;
  const caps = detail.capabilities;

  return (
    <div className="space-y-3 rounded-xl border border-gray-200/80 bg-gray-50/70 p-3.5 dark:border-[#242934] dark:bg-[#0D0F14]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <Scale className="h-4 w-4 text-amber-500" />
          <h4 className="text-xs font-semibold uppercase tracking-wide text-gray-700 dark:text-gray-200">
            Performance Weight & Evaluation
          </h4>
        </div>

        {caps.canProposeWeight && !weightFormOpen && (
          <button
            type="button"
            onClick={() => setWeightFormOpen(true)}
            className="rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-800 hover:bg-amber-100 dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-300"
          >
            {tw ? 'Revise Pending Weight' : 'Propose Task Weight'}
          </button>
        )}
      </div>

      {feedback && (
        <p className="rounded-lg bg-emerald-50 px-2.5 py-1.5 text-xs font-medium text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
          {feedback}
        </p>
      )}
      {error && (
        <p className="rounded-lg bg-rose-50 px-2.5 py-1.5 text-xs font-medium text-rose-700 dark:bg-rose-500/15 dark:text-rose-300">
          {error}
        </p>
      )}

      {/* Weight Display */}
      {tw && !weightFormOpen && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-gray-200/80 bg-white px-3 py-2 text-xs dark:border-[#242934] dark:bg-[#13161C]">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold text-gray-900 dark:text-gray-100">
              {tw.category}
            </span>
            <span className="text-gray-500 dark:text-gray-400">
              Weight: <strong>{tw.approvedWeight ?? tw.proposedWeight}</strong> (
              {tw.approvedXp ?? tw.proposedXp} XP provisional)
            </span>
          </div>
          <span
            className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${
              tw.status === 'APPROVED'
                ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'
                : 'bg-amber-50 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300'
            }`}
          >
            CHRO: {tw.status === 'APPROVED' ? 'Verified' : 'Provisional'}
          </span>
        </div>
      )}

      {/* Propose/Revise Weight Form */}
      {weightFormOpen && (
        <form
          onSubmit={handleProposeWeight}
          className="space-y-2 rounded-lg border border-gray-200 bg-white p-3 text-xs dark:border-[#242934] dark:bg-[#13161C]"
        >
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            <select
              value={category}
              onChange={(e) =>
                setCategory(e.target.value as TaskWeightCategory)
              }
              className="rounded-lg border border-gray-200 bg-white px-2.5 py-1.5 text-xs dark:border-[#242934] dark:bg-[#0D0F14] dark:text-gray-100"
            >
              <option value="SMALL">Small (1 = 10 XP)</option>
              <option value="MEDIUM">Medium (3 = 30 XP)</option>
              <option value="LARGE">Large (5 = 50 XP)</option>
              <option value="CRITICAL">Critical (7 = 70 XP)</option>
              <option value="CUSTOM">Custom</option>
            </select>
            {category === 'CUSTOM' && (
              <input
                type="number"
                min={0.5}
                max={100}
                step="0.5"
                value={customWeight}
                onChange={(e) => setCustomWeight(e.target.value)}
                className="rounded-lg border border-gray-200 bg-white px-2.5 py-1.5 text-xs dark:border-[#242934] dark:bg-[#0D0F14] dark:text-gray-100"
              />
            )}
            <span className="inline-flex items-center font-semibold text-amber-700 dark:text-amber-300">
              <Sparkles className="mr-1 h-3.5 w-3.5" />
              {category === 'CUSTOM'
                ? Math.round((Number(customWeight) || 0) * 10)
                : TASK_WEIGHT_PRESET_MAP[category] * 10}{' '}
              XP
            </span>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setWeightFormOpen(false)}
              className="rounded-lg border border-gray-200 px-2.5 py-1 text-gray-600 dark:border-[#242934] dark:text-gray-300"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={weightSubmitting}
              className="rounded-lg bg-amber-500 px-2.5 py-1 font-semibold text-[#111317]"
            >
              {weightSubmitting ? 'Saving...' : 'Save Weight'}
            </button>
          </div>
        </form>
      )}

      {/* PM Satisfaction Form */}
      {caps.canSubmitPmScore && (
        <form
          onSubmit={handleSubmitPmScore}
          className="space-y-2 rounded-lg border border-amber-200/80 bg-white p-3 text-xs dark:border-amber-500/30 dark:bg-[#13161C]"
        >
          <p className="font-semibold text-gray-800 dark:text-gray-100">
            Submit Mandatory PM Satisfaction Score (0–100)
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="number"
              min={0}
              max={100}
              step="0.5"
              required
              value={pmScoreInput}
              onChange={(e) => setPmScoreInput(e.target.value)}
              className="w-24 rounded-lg border border-gray-200 bg-white px-2.5 py-1.5 text-xs dark:border-[#242934] dark:bg-[#0D0F14] dark:text-gray-100"
            />
            <input
              type="text"
              value={pmNoteInput}
              onChange={(e) => setPmNoteInput(e.target.value)}
              placeholder="Evaluation note (optional)"
              className="min-w-[180px] flex-1 rounded-lg border border-gray-200 bg-white px-2.5 py-1.5 text-xs dark:border-[#242934] dark:bg-[#0D0F14] dark:text-gray-100"
            />
            <button
              type="submit"
              disabled={pmSubmitting}
              className="rounded-lg bg-[#111317] px-3 py-1.5 font-semibold text-white dark:bg-amber-500 dark:text-[#111317]"
            >
              {pmSubmitting ? 'Submitting...' : 'Submit Score'}
            </button>
          </div>
        </form>
      )}

      {/* Satisfaction Breakdown & C-Level Scoring / CEO Deduction */}
      {(ev || caps.canReadApproveExecutive) && (
        <div className="space-y-2.5 rounded-lg border border-gray-200/80 bg-white p-3 text-xs dark:border-[#242934] dark:bg-[#13161C]">
          {ev && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Award className="h-4 w-4 text-emerald-500" />
                  <span className="font-semibold text-gray-900 dark:text-gray-100">
                    Official Satisfaction:{' '}
                    <strong className="text-sm">
                      {ev.officialScore !== null ? ev.officialScore : 'Pending'}
                    </strong>
                  </span>
                  <span className="rounded bg-gray-100 px-1.5 py-0.5 text-[10px] font-medium text-gray-600 dark:bg-[#1A1E26] dark:text-gray-300">
                    {ev.isCLevelTask
                      ? 'Equal C-Level (25% target)'
                      : ev.hasExecutiveAdjustment
                        ? 'PM 40% + C-Level 60% split'
                        : 'Default: PM Score (100%)'}
                  </span>
                  {(ev.ceoDeduction ?? 0) > 0 && (
                    <span className="rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-bold text-rose-700 dark:bg-rose-500/20 dark:text-rose-300">
                      CEO -{ev.ceoDeduction} pts
                    </span>
                  )}
                  <span className="text-[11px] text-gray-400">
                    ({ev.evaluationPeriod.label})
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                {ev.components.map((c) => (
                  <div
                    key={c.component}
                    className="rounded-lg border border-emerald-200 bg-emerald-50/70 px-2.5 py-1.5 dark:border-emerald-500/30 dark:bg-emerald-500/10"
                  >
                    <p className="text-[10px] font-semibold text-gray-600 dark:text-gray-300">
                      {c.component} ({Math.round(c.weight * 100)}%)
                    </p>
                    <p className="mt-0.5 text-sm font-bold text-gray-900 dark:text-gray-100">
                      {c.score}
                    </p>
                  </div>
                ))}
              </div>
            </>
          )}

          {caps.canReadApproveExecutive && (
            <div className="flex flex-wrap items-center gap-2 border-t border-gray-100 pt-2 dark:border-[#242934]">
              <span className="text-[11px] font-medium text-gray-500 dark:text-gray-400">
                {ev?.isCLevelTask
                  ? `${caps.executiveComponent} Score (Equal Share):`
                  : `Optional ${caps.executiveComponent} Override:`}
              </span>
              <input
                type="number"
                min={0}
                max={100}
                step="0.5"
                value={execOverrideScore}
                onChange={(e) => setExecOverrideScore(e.target.value)}
                placeholder="0-100"
                className="w-20 rounded-lg border border-gray-200 bg-white px-2 py-1 text-xs dark:border-[#242934] dark:bg-[#0D0F14] dark:text-gray-100"
              />
              <input
                type="text"
                value={execOverrideNote}
                onChange={(e) => setExecOverrideNote(e.target.value)}
                placeholder="Note (optional)"
                className="min-w-[140px] flex-1 rounded-lg border border-gray-200 bg-white px-2 py-1 text-xs dark:border-[#242934] dark:bg-[#0D0F14] dark:text-gray-100"
              />
              <button
                type="button"
                disabled={approvingExec}
                onClick={() => void handleReadApprove()}
                className="inline-flex items-center gap-1 rounded-lg bg-[#111317] px-2.5 py-1 text-xs font-semibold text-white hover:bg-gray-800 disabled:opacity-50 dark:bg-amber-500 dark:text-[#111317]"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                {approvingExec ? 'Saving...' : ev ? 'Save Score' : 'Score Task'}
              </button>
            </div>
          )}

          {caps.canCeoApplyDeduction && (
            <div className="flex flex-wrap items-center gap-2 border-t border-gray-100 pt-2 dark:border-[#242934]">
              <span className="text-[11px] font-semibold text-rose-600 dark:text-rose-400">
                CEO Deduction (pts):
              </span>
              <input
                type="number"
                min={0}
                max={100}
                step="0.5"
                value={ceoDeductPts}
                onChange={(e) => setCeoDeductPts(e.target.value)}
                placeholder="0-100"
                className="w-20 rounded-lg border border-gray-200 bg-white px-2 py-1 text-xs dark:border-[#242934] dark:bg-[#0D0F14] dark:text-gray-100"
              />
              <input
                type="text"
                value={ceoDeductNote}
                onChange={(e) => setCeoDeductNote(e.target.value)}
                placeholder="Reason (optional)"
                className="min-w-[140px] flex-1 rounded-lg border border-gray-200 bg-white px-2 py-1 text-xs dark:border-[#242934] dark:bg-[#0D0F14] dark:text-gray-100"
              />
              <button
                type="button"
                disabled={applyingDeduction}
                onClick={() => void handleApplyCeoDeduction()}
                className="rounded-lg bg-rose-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
              >
                {applyingDeduction ? 'Applying...' : 'Apply Deduction'}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
