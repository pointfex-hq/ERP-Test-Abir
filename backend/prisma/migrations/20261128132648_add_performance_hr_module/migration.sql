-- AlterTable
ALTER TABLE "tasks" ADD COLUMN     "assigned_period_id" BIGINT;

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "xp_balance" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "evaluation_periods" (
    "id" BIGSERIAL NOT NULL,
    "period_key" VARCHAR(30) NOT NULL,
    "label" VARCHAR(80) NOT NULL,
    "start_at" TIMESTAMPTZ(3) NOT NULL,
    "end_at" TIMESTAMPTZ(3) NOT NULL,
    "timezone" VARCHAR(50) NOT NULL DEFAULT 'Asia/Dhaka',
    "status" VARCHAR(20) NOT NULL DEFAULT 'OPEN',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "evaluation_periods_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "task_weights" (
    "id" BIGSERIAL NOT NULL,
    "task_id" BIGINT NOT NULL,
    "category" VARCHAR(20) NOT NULL,
    "proposed_weight" DOUBLE PRECISION NOT NULL,
    "approved_weight" DOUBLE PRECISION,
    "status" VARCHAR(20) NOT NULL DEFAULT 'PENDING',
    "proposed_by" BIGINT,
    "reviewed_by" BIGINT,
    "reviewed_at" TIMESTAMPTZ(3),
    "review_note" VARCHAR(500),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "task_weights_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "task_weight_history" (
    "id" BIGSERIAL NOT NULL,
    "task_weight_id" BIGINT NOT NULL,
    "task_id" BIGINT NOT NULL,
    "action" VARCHAR(30) NOT NULL,
    "category" VARCHAR(20) NOT NULL,
    "proposed_weight" DOUBLE PRECISION NOT NULL,
    "approved_weight" DOUBLE PRECISION,
    "status" VARCHAR(20) NOT NULL,
    "actor_id" BIGINT,
    "note" VARCHAR(500),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "task_weight_history_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "xp_transactions" (
    "id" BIGSERIAL NOT NULL,
    "user_id" BIGINT NOT NULL,
    "task_id" BIGINT NOT NULL,
    "transaction_type" VARCHAR(40) NOT NULL,
    "xp_delta" INTEGER NOT NULL,
    "previous_balance" INTEGER NOT NULL,
    "new_balance" INTEGER NOT NULL,
    "previous_weight" DOUBLE PRECISION,
    "new_weight" DOUBLE PRECISION,
    "authorized_by" BIGINT,
    "reference_note" VARCHAR(500),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "xp_transactions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "task_satisfaction_summaries" (
    "id" BIGSERIAL NOT NULL,
    "task_id" BIGINT NOT NULL,
    "employee_id" BIGINT NOT NULL,
    "project_id" BIGINT,
    "team_id" BIGINT,
    "evaluation_period_id" BIGINT NOT NULL,
    "pm_score" DOUBLE PRECISION,
    "official_score" DOUBLE PRECISION,
    "status" VARCHAR(20) NOT NULL DEFAULT 'PENDING',
    "pm_submitted_by" BIGINT,
    "pm_submitted_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "task_satisfaction_summaries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "task_evaluator_scores" (
    "id" BIGSERIAL NOT NULL,
    "summary_id" BIGINT NOT NULL,
    "task_id" BIGINT NOT NULL,
    "component" VARCHAR(20) NOT NULL,
    "weight" DOUBLE PRECISION NOT NULL,
    "evaluator_id" BIGINT,
    "score" DOUBLE PRECISION NOT NULL,
    "approval_status" VARCHAR(20) NOT NULL DEFAULT 'PROVISIONAL',
    "submitted_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "approved_by" BIGINT,
    "approved_at" TIMESTAMPTZ(3),

    CONSTRAINT "task_evaluator_scores_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "squad_weekly_kpis" (
    "id" BIGSERIAL NOT NULL,
    "user_id" BIGINT NOT NULL,
    "team_id" BIGINT NOT NULL,
    "evaluation_period_id" BIGINT NOT NULL,
    "raw_kpi" DOUBLE PRECISION,
    "status" VARCHAR(20) NOT NULL,
    "completed_task_count" INTEGER NOT NULL DEFAULT 0,
    "evaluated_task_count" INTEGER NOT NULL DEFAULT 0,
    "calculated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "squad_weekly_kpis_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "employee_weekly_kpis" (
    "id" BIGSERIAL NOT NULL,
    "user_id" BIGINT NOT NULL,
    "evaluation_period_id" BIGINT NOT NULL,
    "pre_deduction_kpi" DOUBLE PRECISION,
    "deduction_total" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "final_kpi" DOUBLE PRECISION,
    "status" VARCHAR(20) NOT NULL,
    "calculated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "employee_weekly_kpis_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "disciplinary_actions" (
    "id" BIGSERIAL NOT NULL,
    "user_id" BIGINT NOT NULL,
    "evaluation_period_id" BIGINT NOT NULL,
    "deduction_points" DOUBLE PRECISION NOT NULL,
    "reason" VARCHAR(500) NOT NULL,
    "authorized_by" BIGINT,
    "previous_kpi" DOUBLE PRECISION NOT NULL,
    "updated_kpi" DOUBLE PRECISION NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "disciplinary_actions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "executive_weekly_evaluations" (
    "id" BIGSERIAL NOT NULL,
    "target_user_id" BIGINT NOT NULL,
    "evaluation_period_id" BIGINT NOT NULL,
    "component" VARCHAR(20) NOT NULL,
    "weight" DOUBLE PRECISION NOT NULL,
    "evaluator_id" BIGINT,
    "score" DOUBLE PRECISION NOT NULL,
    "note" VARCHAR(500),
    "submitted_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "executive_weekly_evaluations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "kpi_history_entries" (
    "id" BIGSERIAL NOT NULL,
    "user_id" BIGINT NOT NULL,
    "evaluation_period_id" BIGINT NOT NULL,
    "team_id" BIGINT,
    "task_id" BIGINT,
    "event_type" VARCHAR(40) NOT NULL,
    "previous_score" DOUBLE PRECISION,
    "updated_score" DOUBLE PRECISION,
    "score_delta" DOUBLE PRECISION,
    "pm_score" DOUBLE PRECISION,
    "components_snapshot" JSONB,
    "reason" VARCHAR(500),
    "authorized_by" BIGINT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "kpi_history_entries_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "evaluation_periods_period_key_key" ON "evaluation_periods"("period_key");

-- CreateIndex
CREATE UNIQUE INDEX "evaluation_periods_start_at_key" ON "evaluation_periods"("start_at");

-- CreateIndex
CREATE INDEX "idx_evaluation_periods_bounds" ON "evaluation_periods"("start_at", "end_at");

-- CreateIndex
CREATE UNIQUE INDEX "task_weights_task_id_key" ON "task_weights"("task_id");

-- CreateIndex
CREATE INDEX "idx_task_weights_status" ON "task_weights"("status");

-- CreateIndex
CREATE INDEX "idx_task_weight_history_task_id" ON "task_weight_history"("task_id");

-- CreateIndex
CREATE INDEX "idx_task_weight_history_weight_id" ON "task_weight_history"("task_weight_id");

-- CreateIndex
CREATE INDEX "idx_xp_transactions_user_created" ON "xp_transactions"("user_id", "created_at");

-- CreateIndex
CREATE INDEX "idx_xp_transactions_task_id" ON "xp_transactions"("task_id");

-- CreateIndex
CREATE UNIQUE INDEX "task_satisfaction_summaries_task_id_key" ON "task_satisfaction_summaries"("task_id");

-- CreateIndex
CREATE INDEX "idx_task_satisfaction_emp_period" ON "task_satisfaction_summaries"("employee_id", "evaluation_period_id");

-- CreateIndex
CREATE INDEX "idx_task_satisfaction_team_period" ON "task_satisfaction_summaries"("team_id", "evaluation_period_id");

-- CreateIndex
CREATE INDEX "idx_task_evaluator_scores_summary_id" ON "task_evaluator_scores"("summary_id");

-- CreateIndex
CREATE INDEX "idx_task_evaluator_scores_status" ON "task_evaluator_scores"("component", "approval_status");

-- CreateIndex
CREATE UNIQUE INDEX "uq_task_evaluator_component" ON "task_evaluator_scores"("task_id", "component");

-- CreateIndex
CREATE INDEX "idx_squad_weekly_kpi_period" ON "squad_weekly_kpis"("evaluation_period_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_squad_weekly_kpi_user_team_period" ON "squad_weekly_kpis"("user_id", "team_id", "evaluation_period_id");

-- CreateIndex
CREATE INDEX "idx_employee_weekly_kpi_period" ON "employee_weekly_kpis"("evaluation_period_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_employee_weekly_kpi_user_period" ON "employee_weekly_kpis"("user_id", "evaluation_period_id");

-- CreateIndex
CREATE INDEX "idx_disciplinary_actions_user_period" ON "disciplinary_actions"("user_id", "evaluation_period_id");

-- CreateIndex
CREATE INDEX "idx_executive_eval_period" ON "executive_weekly_evaluations"("evaluation_period_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_executive_eval_target_period_comp" ON "executive_weekly_evaluations"("target_user_id", "evaluation_period_id", "component");

-- CreateIndex
CREATE INDEX "idx_kpi_history_user_period" ON "kpi_history_entries"("user_id", "evaluation_period_id");

-- CreateIndex
CREATE INDEX "idx_kpi_history_task_id" ON "kpi_history_entries"("task_id");

-- CreateIndex
CREATE INDEX "idx_tasks_assigned_period_id" ON "tasks"("assigned_period_id");

-- AddForeignKey
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_assigned_period_id_fkey" FOREIGN KEY ("assigned_period_id") REFERENCES "evaluation_periods"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "task_weights" ADD CONSTRAINT "task_weights_task_id_fkey" FOREIGN KEY ("task_id") REFERENCES "tasks"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "task_weights" ADD CONSTRAINT "task_weights_proposed_by_fkey" FOREIGN KEY ("proposed_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "task_weights" ADD CONSTRAINT "task_weights_reviewed_by_fkey" FOREIGN KEY ("reviewed_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "task_weight_history" ADD CONSTRAINT "task_weight_history_task_weight_id_fkey" FOREIGN KEY ("task_weight_id") REFERENCES "task_weights"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "task_weight_history" ADD CONSTRAINT "task_weight_history_task_id_fkey" FOREIGN KEY ("task_id") REFERENCES "tasks"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "task_weight_history" ADD CONSTRAINT "task_weight_history_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "xp_transactions" ADD CONSTRAINT "xp_transactions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "xp_transactions" ADD CONSTRAINT "xp_transactions_task_id_fkey" FOREIGN KEY ("task_id") REFERENCES "tasks"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "xp_transactions" ADD CONSTRAINT "xp_transactions_authorized_by_fkey" FOREIGN KEY ("authorized_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "task_satisfaction_summaries" ADD CONSTRAINT "task_satisfaction_summaries_task_id_fkey" FOREIGN KEY ("task_id") REFERENCES "tasks"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "task_satisfaction_summaries" ADD CONSTRAINT "task_satisfaction_summaries_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "task_satisfaction_summaries" ADD CONSTRAINT "task_satisfaction_summaries_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "task_satisfaction_summaries" ADD CONSTRAINT "task_satisfaction_summaries_team_id_fkey" FOREIGN KEY ("team_id") REFERENCES "teams"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "task_satisfaction_summaries" ADD CONSTRAINT "task_satisfaction_summaries_evaluation_period_id_fkey" FOREIGN KEY ("evaluation_period_id") REFERENCES "evaluation_periods"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "task_satisfaction_summaries" ADD CONSTRAINT "task_satisfaction_summaries_pm_submitted_by_fkey" FOREIGN KEY ("pm_submitted_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "task_evaluator_scores" ADD CONSTRAINT "task_evaluator_scores_summary_id_fkey" FOREIGN KEY ("summary_id") REFERENCES "task_satisfaction_summaries"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "task_evaluator_scores" ADD CONSTRAINT "task_evaluator_scores_task_id_fkey" FOREIGN KEY ("task_id") REFERENCES "tasks"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "task_evaluator_scores" ADD CONSTRAINT "task_evaluator_scores_evaluator_id_fkey" FOREIGN KEY ("evaluator_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "task_evaluator_scores" ADD CONSTRAINT "task_evaluator_scores_approved_by_fkey" FOREIGN KEY ("approved_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "squad_weekly_kpis" ADD CONSTRAINT "squad_weekly_kpis_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "squad_weekly_kpis" ADD CONSTRAINT "squad_weekly_kpis_team_id_fkey" FOREIGN KEY ("team_id") REFERENCES "teams"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "squad_weekly_kpis" ADD CONSTRAINT "squad_weekly_kpis_evaluation_period_id_fkey" FOREIGN KEY ("evaluation_period_id") REFERENCES "evaluation_periods"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employee_weekly_kpis" ADD CONSTRAINT "employee_weekly_kpis_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employee_weekly_kpis" ADD CONSTRAINT "employee_weekly_kpis_evaluation_period_id_fkey" FOREIGN KEY ("evaluation_period_id") REFERENCES "evaluation_periods"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "disciplinary_actions" ADD CONSTRAINT "disciplinary_actions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "disciplinary_actions" ADD CONSTRAINT "disciplinary_actions_evaluation_period_id_fkey" FOREIGN KEY ("evaluation_period_id") REFERENCES "evaluation_periods"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "disciplinary_actions" ADD CONSTRAINT "disciplinary_actions_authorized_by_fkey" FOREIGN KEY ("authorized_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "executive_weekly_evaluations" ADD CONSTRAINT "executive_weekly_evaluations_target_user_id_fkey" FOREIGN KEY ("target_user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "executive_weekly_evaluations" ADD CONSTRAINT "executive_weekly_evaluations_evaluation_period_id_fkey" FOREIGN KEY ("evaluation_period_id") REFERENCES "evaluation_periods"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "executive_weekly_evaluations" ADD CONSTRAINT "executive_weekly_evaluations_evaluator_id_fkey" FOREIGN KEY ("evaluator_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "kpi_history_entries" ADD CONSTRAINT "kpi_history_entries_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "kpi_history_entries" ADD CONSTRAINT "kpi_history_entries_evaluation_period_id_fkey" FOREIGN KEY ("evaluation_period_id") REFERENCES "evaluation_periods"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "kpi_history_entries" ADD CONSTRAINT "kpi_history_entries_team_id_fkey" FOREIGN KEY ("team_id") REFERENCES "teams"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "kpi_history_entries" ADD CONSTRAINT "kpi_history_entries_task_id_fkey" FOREIGN KEY ("task_id") REFERENCES "tasks"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "kpi_history_entries" ADD CONSTRAINT "kpi_history_entries_authorized_by_fkey" FOREIGN KEY ("authorized_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
