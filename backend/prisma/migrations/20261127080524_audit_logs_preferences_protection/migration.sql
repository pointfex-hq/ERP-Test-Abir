-- AlterTable
ALTER TABLE "roles" ADD COLUMN     "is_protected" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "is_protected" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "user_preferences" (
    "id" BIGSERIAL NOT NULL,
    "user_id" BIGINT NOT NULL,
    "theme" VARCHAR(20) NOT NULL DEFAULT 'SYSTEM',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "user_preferences_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_logs" (
    "id" BIGSERIAL NOT NULL,
    "user_id" BIGINT,
    "user_name" VARCHAR(100),
    "user_email" VARCHAR(150),
    "user_role" VARCHAR(100),
    "module" VARCHAR(50) NOT NULL,
    "action" VARCHAR(50) NOT NULL,
    "entity_type" VARCHAR(50),
    "entity_id" VARCHAR(100),
    "description" TEXT NOT NULL,
    "old_values" JSONB,
    "new_values" JSONB,
    "ip_address" VARCHAR(64),
    "user_agent" VARCHAR(500),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "user_preferences_user_id_key" ON "user_preferences"("user_id");

-- CreateIndex
CREATE INDEX "idx_audit_logs_user_id" ON "audit_logs"("user_id");

-- CreateIndex
CREATE INDEX "idx_audit_logs_module" ON "audit_logs"("module");

-- CreateIndex
CREATE INDEX "idx_audit_logs_action" ON "audit_logs"("action");

-- CreateIndex
CREATE INDEX "idx_audit_logs_user_role" ON "audit_logs"("user_role");

-- CreateIndex
CREATE INDEX "idx_audit_logs_created_at" ON "audit_logs"("created_at");

-- AddForeignKey
ALTER TABLE "user_preferences" ADD CONSTRAINT "user_preferences_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Enforce valid theme preference values
ALTER TABLE "user_preferences" ADD CONSTRAINT "chk_user_preferences_theme" CHECK ("theme" IN ('LIGHT', 'DARK', 'SYSTEM'));

-- Mark core CEO role as protected
UPDATE "roles" SET "is_protected" = true WHERE LOWER("name") = 'ceo';

-- Append-only enforcement on audit_logs
CREATE OR REPLACE FUNCTION prevent_audit_log_mutation()
RETURNS TRIGGER AS $$
BEGIN
    RAISE EXCEPTION 'Audit logs are append-only and cannot be modified or deleted';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_audit_logs_immutable
BEFORE UPDATE OR DELETE ON "audit_logs"
FOR EACH ROW
EXECUTE FUNCTION prevent_audit_log_mutation();

-- Database-level protection for initial protected CEO account
CREATE OR REPLACE FUNCTION protect_immutable_ceo_user()
RETURNS TRIGGER AS $$
BEGIN
    IF current_setting('erp.emergency_recovery', true) = 'true' THEN
        RETURN COALESCE(NEW, OLD);
    END IF;

    IF TG_OP = 'DELETE' THEN
        IF OLD."is_protected" = true THEN
            RAISE EXCEPTION 'Protected CEO account cannot be deleted';
        END IF;
        RETURN OLD;
    END IF;

    IF TG_OP = 'UPDATE' AND OLD."is_protected" = true THEN
        IF NEW."is_protected" IS DISTINCT FROM OLD."is_protected"
           OR NEW."email" IS DISTINCT FROM OLD."email"
           OR NEW."password" IS DISTINCT FROM OLD."password"
           OR NEW."role_id" IS DISTINCT FROM OLD."role_id"
           OR NEW."status" IS DISTINCT FROM OLD."status" THEN
            RAISE EXCEPTION 'Protected CEO account email, password, role, status, and protection flag cannot be modified';
        END IF;
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_users_protect_ceo
BEFORE UPDATE OR DELETE ON "users"
FOR EACH ROW
EXECUTE FUNCTION protect_immutable_ceo_user();

-- Database-level protection for protected CEO role
CREATE OR REPLACE FUNCTION protect_immutable_ceo_role()
RETURNS TRIGGER AS $$
BEGIN
    IF current_setting('erp.emergency_recovery', true) = 'true' THEN
        RETURN COALESCE(NEW, OLD);
    END IF;

    IF TG_OP = 'DELETE' THEN
        IF OLD."is_protected" = true THEN
            RAISE EXCEPTION 'Protected CEO role cannot be deleted';
        END IF;
        RETURN OLD;
    END IF;

    IF TG_OP = 'UPDATE' AND OLD."is_protected" = true THEN
        IF NEW."is_protected" IS DISTINCT FROM OLD."is_protected"
           OR NEW."name" IS DISTINCT FROM OLD."name" THEN
            RAISE EXCEPTION 'Protected CEO role cannot be renamed or unprotected';
        END IF;
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_roles_protect_ceo
BEFORE UPDATE OR DELETE ON "roles"
FOR EACH ROW
EXECUTE FUNCTION protect_immutable_ceo_role();
