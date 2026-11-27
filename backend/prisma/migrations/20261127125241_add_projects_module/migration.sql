-- CreateTable
CREATE TABLE "clients" (
    "id" BIGSERIAL NOT NULL,
    "name" VARCHAR(150) NOT NULL,
    "contact_person" VARCHAR(120),
    "email" VARCHAR(150),
    "phone" VARCHAR(30),
    "organization" VARCHAR(150),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "clients_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "projects" (
    "id" BIGSERIAL NOT NULL,
    "name" VARCHAR(160) NOT NULL,
    "slug" VARCHAR(180) NOT NULL,
    "description" TEXT,
    "project_type" VARCHAR(30) NOT NULL,
    "priority" VARCHAR(20) NOT NULL DEFAULT 'MEDIUM',
    "status" VARCHAR(20) NOT NULL DEFAULT 'DRAFT',
    "team_id" BIGINT,
    "client_id" BIGINT,
    "start_date" TIMESTAMPTZ(3),
    "deadline" TIMESTAMPTZ(3),
    "completed_at" TIMESTAMPTZ(3),
    "cancelled_at" TIMESTAMPTZ(3),
    "created_by" BIGINT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "projects_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "project_team_snapshots" (
    "id" BIGSERIAL NOT NULL,
    "project_id" BIGINT NOT NULL,
    "team_id" BIGINT,
    "team_name" VARCHAR(120) NOT NULL,
    "pm_id" BIGINT,
    "pm_name" VARCHAR(100) NOT NULL,
    "pm_email" VARCHAR(150),
    "pm_profile_picture" VARCHAR(500),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "project_team_snapshots_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "project_team_members" (
    "id" BIGSERIAL NOT NULL,
    "project_id" BIGINT NOT NULL,
    "user_id" BIGINT,
    "member_name" VARCHAR(100) NOT NULL,
    "member_email" VARCHAR(150) NOT NULL,
    "member_role" VARCHAR(100) NOT NULL,
    "member_profile_picture" VARCHAR(500),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "project_team_members_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "project_resources" (
    "id" BIGSERIAL NOT NULL,
    "project_id" BIGINT NOT NULL,
    "resource_type" VARCHAR(40) NOT NULL,
    "display_name" VARCHAR(160) NOT NULL,
    "url" VARCHAR(1000) NOT NULL,
    "description" TEXT,
    "created_by" BIGINT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "project_resources_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "project_milestones" (
    "id" BIGSERIAL NOT NULL,
    "project_id" BIGINT NOT NULL,
    "title" VARCHAR(160) NOT NULL,
    "description" TEXT,
    "due_date" TIMESTAMPTZ(3) NOT NULL,
    "status" VARCHAR(20) NOT NULL DEFAULT 'PENDING',
    "completed_at" TIMESTAMPTZ(3),
    "created_by" BIGINT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "project_milestones_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "idx_clients_name" ON "clients"("name");

-- CreateIndex
CREATE UNIQUE INDEX "projects_slug_key" ON "projects"("slug");

-- CreateIndex
CREATE INDEX "idx_projects_name" ON "projects"("name");

-- CreateIndex
CREATE INDEX "idx_projects_status" ON "projects"("status");

-- CreateIndex
CREATE INDEX "idx_projects_type" ON "projects"("project_type");

-- CreateIndex
CREATE INDEX "idx_projects_priority" ON "projects"("priority");

-- CreateIndex
CREATE INDEX "idx_projects_team_id" ON "projects"("team_id");

-- CreateIndex
CREATE INDEX "idx_projects_client_id" ON "projects"("client_id");

-- CreateIndex
CREATE INDEX "idx_projects_deadline" ON "projects"("deadline");

-- CreateIndex
CREATE INDEX "idx_projects_created_at" ON "projects"("created_at");

-- CreateIndex
CREATE UNIQUE INDEX "project_team_snapshots_project_id_key" ON "project_team_snapshots"("project_id");

-- CreateIndex
CREATE INDEX "idx_project_team_snapshots_team_id" ON "project_team_snapshots"("team_id");

-- CreateIndex
CREATE INDEX "idx_project_team_members_project_id" ON "project_team_members"("project_id");

-- CreateIndex
CREATE INDEX "idx_project_team_members_user_id" ON "project_team_members"("user_id");

-- CreateIndex
CREATE INDEX "idx_project_resources_project_id" ON "project_resources"("project_id");

-- CreateIndex
CREATE INDEX "idx_project_resources_type" ON "project_resources"("resource_type");

-- CreateIndex
CREATE INDEX "idx_project_milestones_project_id" ON "project_milestones"("project_id");

-- CreateIndex
CREATE INDEX "idx_project_milestones_status" ON "project_milestones"("status");

-- CreateIndex
CREATE INDEX "idx_project_milestones_due_date" ON "project_milestones"("due_date");

-- AddForeignKey
ALTER TABLE "projects" ADD CONSTRAINT "projects_team_id_fkey" FOREIGN KEY ("team_id") REFERENCES "teams"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "projects" ADD CONSTRAINT "projects_client_id_fkey" FOREIGN KEY ("client_id") REFERENCES "clients"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "projects" ADD CONSTRAINT "projects_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "project_team_snapshots" ADD CONSTRAINT "project_team_snapshots_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "project_team_snapshots" ADD CONSTRAINT "project_team_snapshots_team_id_fkey" FOREIGN KEY ("team_id") REFERENCES "teams"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "project_team_snapshots" ADD CONSTRAINT "project_team_snapshots_pm_id_fkey" FOREIGN KEY ("pm_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "project_team_members" ADD CONSTRAINT "project_team_members_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "project_team_members" ADD CONSTRAINT "project_team_members_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "project_resources" ADD CONSTRAINT "project_resources_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "project_resources" ADD CONSTRAINT "project_resources_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "project_milestones" ADD CONSTRAINT "project_milestones_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "project_milestones" ADD CONSTRAINT "project_milestones_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Domain check constraints
ALTER TABLE "projects" ADD CONSTRAINT "chk_projects_type" CHECK ("project_type" IN ('INTERNAL_PRODUCT', 'PAID_CLIENT', 'UNPAID_CLIENT', 'SIMULATED_CLIENT'));
ALTER TABLE "projects" ADD CONSTRAINT "chk_projects_priority" CHECK ("priority" IN ('LOW', 'MEDIUM', 'HIGH', 'URGENT'));
ALTER TABLE "projects" ADD CONSTRAINT "chk_projects_status" CHECK ("status" IN ('DRAFT', 'PLANNING', 'IN_PROGRESS', 'ON_HOLD', 'COMPLETED', 'CANCELLED'));
ALTER TABLE "project_resources" ADD CONSTRAINT "chk_project_resources_type" CHECK ("resource_type" IN ('GITHUB_REPOSITORY', 'LIVE_DEMO', 'SRS_DOCUMENT', 'PROJECT_CHARTER', 'FIGMA_DESIGN', 'OTHER'));
ALTER TABLE "project_milestones" ADD CONSTRAINT "chk_project_milestones_status" CHECK ("status" IN ('PENDING', 'IN_PROGRESS', 'COMPLETED'));

-- Enforce one active occupied project per team (DRAFT, COMPLETED, CANCELLED do not occupy the team)
CREATE UNIQUE INDEX "uq_projects_one_active_team"
ON "projects"("team_id")
WHERE "team_id" IS NOT NULL AND "status" IN ('PLANNING', 'IN_PROGRESS', 'ON_HOLD');
