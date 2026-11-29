-- AlterTable
ALTER TABLE "task_satisfaction_summaries" ADD COLUMN     "ceo_deduction" DOUBLE PRECISION NOT NULL DEFAULT 0,
ADD COLUMN     "ceo_deduction_note" VARCHAR(500);

-- CreateTable
CREATE TABLE "company_fund" (
    "id" BIGSERIAL NOT NULL,
    "total_capital_received" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "current_balance" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "total_salary_paid" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "total_bonus_paid" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "total_penalty_deducted" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "company_fund_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "capital_requests" (
    "id" BIGSERIAL NOT NULL,
    "request_type" VARCHAR(30) NOT NULL,
    "amount" DOUBLE PRECISION NOT NULL,
    "reason" VARCHAR(500) NOT NULL,
    "description" TEXT,
    "status" VARCHAR(20) NOT NULL DEFAULT 'PENDING',
    "requested_by" BIGINT NOT NULL,
    "reviewed_by" BIGINT,
    "review_note" VARCHAR(500),
    "reviewed_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "capital_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "project_budget_requests" (
    "id" BIGSERIAL NOT NULL,
    "team_id" BIGINT NOT NULL,
    "project_id" BIGINT,
    "amount" DOUBLE PRECISION NOT NULL,
    "reason" VARCHAR(500) NOT NULL,
    "status" VARCHAR(20) NOT NULL DEFAULT 'PENDING',
    "requested_by" BIGINT NOT NULL,
    "reviewed_by" BIGINT,
    "review_note" VARCHAR(500),
    "reviewed_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "project_budget_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "budget_allocations" (
    "id" BIGSERIAL NOT NULL,
    "team_id" BIGINT NOT NULL,
    "project_id" BIGINT,
    "evaluation_period_id" BIGINT,
    "round_label" VARCHAR(120) NOT NULL,
    "allocated_amount" DOUBLE PRECISION NOT NULL,
    "spent_amount" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "status" VARCHAR(20) NOT NULL DEFAULT 'ACTIVE',
    "note" VARCHAR(500),
    "created_by" BIGINT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "budget_allocations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "developer_budget_commitments" (
    "id" BIGSERIAL NOT NULL,
    "budget_allocation_id" BIGINT NOT NULL,
    "user_id" BIGINT NOT NULL,
    "committed_amount" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "paid_amount" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "note" VARCHAR(500),
    "updated_by" BIGINT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "developer_budget_commitments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "budget_adjustment_history" (
    "id" BIGSERIAL NOT NULL,
    "budget_allocation_id" BIGINT NOT NULL,
    "action_type" VARCHAR(30) NOT NULL,
    "amount_delta" DOUBLE PRECISION NOT NULL,
    "previous_allocated" DOUBLE PRECISION NOT NULL,
    "new_allocated" DOUBLE PRECISION NOT NULL,
    "previous_spent" DOUBLE PRECISION NOT NULL,
    "new_spent" DOUBLE PRECISION NOT NULL,
    "related_budget_id" BIGINT,
    "reason" VARCHAR(500) NOT NULL,
    "actor_id" BIGINT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "budget_adjustment_history_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "finance_settings" (
    "id" BIGSERIAL NOT NULL,
    "default_weekly_base_salary" DOUBLE PRECISION NOT NULL DEFAULT 2500,
    "kpi_bonus_threshold" DOUBLE PRECISION NOT NULL DEFAULT 70,
    "kpi_bonus_rate_per_point" DOUBLE PRECISION NOT NULL DEFAULT 5,
    "max_bonus_percent" DOUBLE PRECISION DEFAULT 100,
    "max_bonus_amount" DOUBLE PRECISION,
    "kpi_penalty_threshold" DOUBLE PRECISION NOT NULL DEFAULT 60,
    "kpi_penalty_rate_per_point" DOUBLE PRECISION NOT NULL DEFAULT 2,
    "max_penalty_percent" DOUBLE PRECISION DEFAULT 50,
    "max_penalty_amount" DOUBLE PRECISION,
    "payment_frequency" VARCHAR(20) NOT NULL DEFAULT 'WEEKLY',
    "require_ceo_approval_for_major_changes" BOOLEAN NOT NULL DEFAULT true,
    "require_ceo_approval_for_c_level_salaries" BOOLEAN NOT NULL DEFAULT true,
    "require_approval_for_manual_adjustments" BOOLEAN NOT NULL DEFAULT true,
    "require_approval_for_kpi_penalties" BOOLEAN NOT NULL DEFAULT false,
    "updated_by" BIGINT,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "finance_settings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "role_compensation_rules" (
    "id" BIGSERIAL NOT NULL,
    "role_id" BIGINT NOT NULL,
    "weekly_base_salary" DOUBLE PRECISION NOT NULL,
    "kpi_bonus_threshold" DOUBLE PRECISION,
    "kpi_bonus_rate_per_point" DOUBLE PRECISION,
    "max_bonus_percent" DOUBLE PRECISION,
    "max_bonus_amount" DOUBLE PRECISION,
    "kpi_penalty_threshold" DOUBLE PRECISION,
    "kpi_penalty_rate_per_point" DOUBLE PRECISION,
    "max_penalty_percent" DOUBLE PRECISION,
    "max_penalty_amount" DOUBLE PRECISION,
    "updated_by" BIGINT,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "role_compensation_rules_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "employee_salary_overrides" (
    "id" BIGSERIAL NOT NULL,
    "user_id" BIGINT NOT NULL,
    "weekly_base_salary" DOUBLE PRECISION NOT NULL,
    "reason" VARCHAR(500),
    "status" VARCHAR(30) NOT NULL DEFAULT 'APPROVED',
    "pending_salary" DOUBLE PRECISION,
    "pending_reason" VARCHAR(500),
    "updated_by" BIGINT,
    "approved_by" BIGINT,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "employee_salary_overrides_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "finance_policy_change_requests" (
    "id" BIGSERIAL NOT NULL,
    "title" VARCHAR(160) NOT NULL,
    "payload" JSONB NOT NULL,
    "reason" VARCHAR(500) NOT NULL,
    "status" VARCHAR(20) NOT NULL DEFAULT 'PENDING',
    "requested_by" BIGINT NOT NULL,
    "reviewed_by" BIGINT,
    "review_note" VARCHAR(500),
    "reviewed_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "finance_policy_change_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "employee_wallets" (
    "id" BIGSERIAL NOT NULL,
    "user_id" BIGINT NOT NULL,
    "balance" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "total_salary_received" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "total_bonuses_received" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "total_penalties_deducted" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "total_earnings" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "employee_wallets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "manual_adjustments" (
    "id" BIGSERIAL NOT NULL,
    "user_id" BIGINT NOT NULL,
    "team_id" BIGINT,
    "project_id" BIGINT,
    "evaluation_period_id" BIGINT,
    "budget_allocation_id" BIGINT,
    "adjustment_type" VARCHAR(20) NOT NULL,
    "category" VARCHAR(60) NOT NULL,
    "amount" DOUBLE PRECISION NOT NULL,
    "reason" VARCHAR(500) NOT NULL,
    "status" VARCHAR(20) NOT NULL DEFAULT 'PENDING',
    "apply_timing" VARCHAR(20) NOT NULL DEFAULT 'IMMEDIATE',
    "payroll_item_id" BIGINT,
    "issued_by" BIGINT NOT NULL,
    "approved_by" BIGINT,
    "approved_at" TIMESTAMPTZ(3),
    "review_note" VARCHAR(500),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "manual_adjustments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payroll_runs" (
    "id" BIGSERIAL NOT NULL,
    "team_id" BIGINT NOT NULL,
    "project_id" BIGINT,
    "budget_allocation_id" BIGINT,
    "evaluation_period_id" BIGINT NOT NULL,
    "round_label" VARCHAR(120),
    "status" VARCHAR(20) NOT NULL DEFAULT 'DRAFT',
    "total_base_salary" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "total_kpi_bonus" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "total_manual_bonus" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "total_kpi_penalty" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "total_manual_penalty" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "total_net_payout" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "prepared_by" BIGINT,
    "approved_by" BIGINT,
    "approved_at" TIMESTAMPTZ(3),
    "processed_by" BIGINT,
    "processed_at" TIMESTAMPTZ(3),
    "note" VARCHAR(500),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "payroll_runs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payroll_items" (
    "id" BIGSERIAL NOT NULL,
    "payroll_run_id" BIGINT NOT NULL,
    "user_id" BIGINT NOT NULL,
    "team_id" BIGINT,
    "evaluation_period_id" BIGINT NOT NULL,
    "budget_allocation_id" BIGINT,
    "role_name_snapshot" VARCHAR(100) NOT NULL,
    "base_salary_snapshot" DOUBLE PRECISION NOT NULL,
    "kpi_score_snapshot" DOUBLE PRECISION,
    "squad_kpi_score" DOUBLE PRECISION,
    "kpi_status_snapshot" VARCHAR(20) NOT NULL,
    "kpi_deduction_points_snapshot" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "kpi_bonus_amount" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "kpi_penalty_amount" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "manual_bonus_amount" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "manual_penalty_amount" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "net_earnings" DOUBLE PRECISION NOT NULL,
    "rule_snapshot" JSONB,
    "status" VARCHAR(20) NOT NULL DEFAULT 'PENDING',
    "paid_at" TIMESTAMPTZ(3),
    "paid_by" BIGINT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "payroll_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "disciplinary_penalty_charges" (
    "id" BIGSERIAL NOT NULL,
    "disciplinary_action_id" BIGINT NOT NULL,
    "payroll_item_id" BIGINT,
    "user_id" BIGINT NOT NULL,
    "amount_charged" DOUBLE PRECISION NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "disciplinary_penalty_charges_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "finance_transactions" (
    "id" BIGSERIAL NOT NULL,
    "tx_reference" VARCHAR(40) NOT NULL,
    "tx_type" VARCHAR(40) NOT NULL,
    "direction" VARCHAR(10),
    "amount" DOUBLE PRECISION NOT NULL,
    "source_account" VARCHAR(120) NOT NULL,
    "destination_account" VARCHAR(120) NOT NULL,
    "team_id" BIGINT,
    "project_id" BIGINT,
    "employee_id" BIGINT,
    "evaluation_period_id" BIGINT,
    "budget_allocation_id" BIGINT,
    "payroll_item_id" BIGINT,
    "reversed_tx_id" BIGINT,
    "status" VARCHAR(20) NOT NULL DEFAULT 'COMPLETED',
    "description" VARCHAR(500) NOT NULL,
    "initiated_by" BIGINT,
    "approved_by" BIGINT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "finance_transactions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notifications" (
    "id" BIGSERIAL NOT NULL,
    "user_id" BIGINT NOT NULL,
    "type" VARCHAR(60) NOT NULL,
    "title" VARCHAR(180) NOT NULL,
    "message" VARCHAR(600) NOT NULL,
    "link" VARCHAR(300),
    "metadata" JSONB,
    "is_read" BOOLEAN NOT NULL DEFAULT false,
    "read_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "idx_capital_requests_status" ON "capital_requests"("status");

-- CreateIndex
CREATE INDEX "idx_project_budget_requests_team_status" ON "project_budget_requests"("team_id", "status");

-- CreateIndex
CREATE INDEX "idx_budget_allocations_team_status" ON "budget_allocations"("team_id", "status");

-- CreateIndex
CREATE INDEX "idx_budget_allocations_project" ON "budget_allocations"("project_id");

-- CreateIndex
CREATE INDEX "idx_dev_commitments_user_id" ON "developer_budget_commitments"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_dev_commitment_alloc_user" ON "developer_budget_commitments"("budget_allocation_id", "user_id");

-- CreateIndex
CREATE INDEX "idx_budget_history_alloc_created" ON "budget_adjustment_history"("budget_allocation_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "role_compensation_rules_role_id_key" ON "role_compensation_rules"("role_id");

-- CreateIndex
CREATE UNIQUE INDEX "employee_salary_overrides_user_id_key" ON "employee_salary_overrides"("user_id");

-- CreateIndex
CREATE INDEX "idx_finance_policy_requests_status" ON "finance_policy_change_requests"("status");

-- CreateIndex
CREATE UNIQUE INDEX "employee_wallets_user_id_key" ON "employee_wallets"("user_id");

-- CreateIndex
CREATE INDEX "idx_manual_adjustments_user_status" ON "manual_adjustments"("user_id", "status");

-- CreateIndex
CREATE INDEX "idx_manual_adjustments_team_status" ON "manual_adjustments"("team_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "uq_payroll_run_team_period" ON "payroll_runs"("team_id", "evaluation_period_id");

-- CreateIndex
CREATE INDEX "idx_payroll_items_run" ON "payroll_items"("payroll_run_id");

-- CreateIndex
CREATE INDEX "idx_payroll_items_user_period" ON "payroll_items"("user_id", "evaluation_period_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_payroll_item_run_user" ON "payroll_items"("payroll_run_id", "user_id");

-- CreateIndex
CREATE UNIQUE INDEX "disciplinary_penalty_charges_disciplinary_action_id_key" ON "disciplinary_penalty_charges"("disciplinary_action_id");

-- CreateIndex
CREATE UNIQUE INDEX "finance_transactions_tx_reference_key" ON "finance_transactions"("tx_reference");

-- CreateIndex
CREATE INDEX "idx_finance_tx_type_created" ON "finance_transactions"("tx_type", "created_at");

-- CreateIndex
CREATE INDEX "idx_finance_tx_emp_created" ON "finance_transactions"("employee_id", "created_at");

-- CreateIndex
CREATE INDEX "idx_finance_tx_team_created" ON "finance_transactions"("team_id", "created_at");

-- CreateIndex
CREATE INDEX "idx_finance_tx_project_created" ON "finance_transactions"("project_id", "created_at");

-- CreateIndex
CREATE INDEX "idx_notifications_user_read_created" ON "notifications"("user_id", "is_read", "created_at");

-- AddForeignKey
ALTER TABLE "capital_requests" ADD CONSTRAINT "capital_requests_requested_by_fkey" FOREIGN KEY ("requested_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "capital_requests" ADD CONSTRAINT "capital_requests_reviewed_by_fkey" FOREIGN KEY ("reviewed_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "project_budget_requests" ADD CONSTRAINT "project_budget_requests_team_id_fkey" FOREIGN KEY ("team_id") REFERENCES "teams"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "project_budget_requests" ADD CONSTRAINT "project_budget_requests_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "project_budget_requests" ADD CONSTRAINT "project_budget_requests_requested_by_fkey" FOREIGN KEY ("requested_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "project_budget_requests" ADD CONSTRAINT "project_budget_requests_reviewed_by_fkey" FOREIGN KEY ("reviewed_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "budget_allocations" ADD CONSTRAINT "budget_allocations_team_id_fkey" FOREIGN KEY ("team_id") REFERENCES "teams"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "budget_allocations" ADD CONSTRAINT "budget_allocations_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "budget_allocations" ADD CONSTRAINT "budget_allocations_evaluation_period_id_fkey" FOREIGN KEY ("evaluation_period_id") REFERENCES "evaluation_periods"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "budget_allocations" ADD CONSTRAINT "budget_allocations_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "developer_budget_commitments" ADD CONSTRAINT "developer_budget_commitments_budget_allocation_id_fkey" FOREIGN KEY ("budget_allocation_id") REFERENCES "budget_allocations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "developer_budget_commitments" ADD CONSTRAINT "developer_budget_commitments_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "developer_budget_commitments" ADD CONSTRAINT "developer_budget_commitments_updated_by_fkey" FOREIGN KEY ("updated_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "budget_adjustment_history" ADD CONSTRAINT "budget_adjustment_history_budget_allocation_id_fkey" FOREIGN KEY ("budget_allocation_id") REFERENCES "budget_allocations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "budget_adjustment_history" ADD CONSTRAINT "budget_adjustment_history_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "finance_settings" ADD CONSTRAINT "finance_settings_updated_by_fkey" FOREIGN KEY ("updated_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "role_compensation_rules" ADD CONSTRAINT "role_compensation_rules_role_id_fkey" FOREIGN KEY ("role_id") REFERENCES "roles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "role_compensation_rules" ADD CONSTRAINT "role_compensation_rules_updated_by_fkey" FOREIGN KEY ("updated_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employee_salary_overrides" ADD CONSTRAINT "employee_salary_overrides_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employee_salary_overrides" ADD CONSTRAINT "employee_salary_overrides_updated_by_fkey" FOREIGN KEY ("updated_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employee_salary_overrides" ADD CONSTRAINT "employee_salary_overrides_approved_by_fkey" FOREIGN KEY ("approved_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "finance_policy_change_requests" ADD CONSTRAINT "finance_policy_change_requests_requested_by_fkey" FOREIGN KEY ("requested_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "finance_policy_change_requests" ADD CONSTRAINT "finance_policy_change_requests_reviewed_by_fkey" FOREIGN KEY ("reviewed_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employee_wallets" ADD CONSTRAINT "employee_wallets_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "manual_adjustments" ADD CONSTRAINT "manual_adjustments_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "manual_adjustments" ADD CONSTRAINT "manual_adjustments_team_id_fkey" FOREIGN KEY ("team_id") REFERENCES "teams"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "manual_adjustments" ADD CONSTRAINT "manual_adjustments_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "manual_adjustments" ADD CONSTRAINT "manual_adjustments_evaluation_period_id_fkey" FOREIGN KEY ("evaluation_period_id") REFERENCES "evaluation_periods"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "manual_adjustments" ADD CONSTRAINT "manual_adjustments_budget_allocation_id_fkey" FOREIGN KEY ("budget_allocation_id") REFERENCES "budget_allocations"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "manual_adjustments" ADD CONSTRAINT "manual_adjustments_payroll_item_id_fkey" FOREIGN KEY ("payroll_item_id") REFERENCES "payroll_items"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "manual_adjustments" ADD CONSTRAINT "manual_adjustments_issued_by_fkey" FOREIGN KEY ("issued_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "manual_adjustments" ADD CONSTRAINT "manual_adjustments_approved_by_fkey" FOREIGN KEY ("approved_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payroll_runs" ADD CONSTRAINT "payroll_runs_team_id_fkey" FOREIGN KEY ("team_id") REFERENCES "teams"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payroll_runs" ADD CONSTRAINT "payroll_runs_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payroll_runs" ADD CONSTRAINT "payroll_runs_budget_allocation_id_fkey" FOREIGN KEY ("budget_allocation_id") REFERENCES "budget_allocations"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payroll_runs" ADD CONSTRAINT "payroll_runs_evaluation_period_id_fkey" FOREIGN KEY ("evaluation_period_id") REFERENCES "evaluation_periods"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payroll_runs" ADD CONSTRAINT "payroll_runs_prepared_by_fkey" FOREIGN KEY ("prepared_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payroll_runs" ADD CONSTRAINT "payroll_runs_approved_by_fkey" FOREIGN KEY ("approved_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payroll_runs" ADD CONSTRAINT "payroll_runs_processed_by_fkey" FOREIGN KEY ("processed_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payroll_items" ADD CONSTRAINT "payroll_items_payroll_run_id_fkey" FOREIGN KEY ("payroll_run_id") REFERENCES "payroll_runs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payroll_items" ADD CONSTRAINT "payroll_items_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payroll_items" ADD CONSTRAINT "payroll_items_team_id_fkey" FOREIGN KEY ("team_id") REFERENCES "teams"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payroll_items" ADD CONSTRAINT "payroll_items_evaluation_period_id_fkey" FOREIGN KEY ("evaluation_period_id") REFERENCES "evaluation_periods"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payroll_items" ADD CONSTRAINT "payroll_items_budget_allocation_id_fkey" FOREIGN KEY ("budget_allocation_id") REFERENCES "budget_allocations"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payroll_items" ADD CONSTRAINT "payroll_items_paid_by_fkey" FOREIGN KEY ("paid_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "disciplinary_penalty_charges" ADD CONSTRAINT "disciplinary_penalty_charges_disciplinary_action_id_fkey" FOREIGN KEY ("disciplinary_action_id") REFERENCES "disciplinary_actions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "disciplinary_penalty_charges" ADD CONSTRAINT "disciplinary_penalty_charges_payroll_item_id_fkey" FOREIGN KEY ("payroll_item_id") REFERENCES "payroll_items"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "disciplinary_penalty_charges" ADD CONSTRAINT "disciplinary_penalty_charges_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "finance_transactions" ADD CONSTRAINT "finance_transactions_team_id_fkey" FOREIGN KEY ("team_id") REFERENCES "teams"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "finance_transactions" ADD CONSTRAINT "finance_transactions_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "finance_transactions" ADD CONSTRAINT "finance_transactions_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "finance_transactions" ADD CONSTRAINT "finance_transactions_evaluation_period_id_fkey" FOREIGN KEY ("evaluation_period_id") REFERENCES "evaluation_periods"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "finance_transactions" ADD CONSTRAINT "finance_transactions_budget_allocation_id_fkey" FOREIGN KEY ("budget_allocation_id") REFERENCES "budget_allocations"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "finance_transactions" ADD CONSTRAINT "finance_transactions_payroll_item_id_fkey" FOREIGN KEY ("payroll_item_id") REFERENCES "payroll_items"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "finance_transactions" ADD CONSTRAINT "finance_transactions_initiated_by_fkey" FOREIGN KEY ("initiated_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "finance_transactions" ADD CONSTRAINT "finance_transactions_approved_by_fkey" FOREIGN KEY ("approved_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

