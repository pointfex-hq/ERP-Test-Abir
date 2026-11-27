-- Allow FK ON DELETE SET NULL on audit_logs.user_id when a referenced user is deleted,
-- while keeping all audit log content and snapshots strictly immutable and append-only.
CREATE OR REPLACE FUNCTION prevent_audit_log_mutation()
RETURNS TRIGGER AS $$
BEGIN
    IF TG_OP = 'UPDATE'
       AND OLD."user_id" IS NOT NULL
       AND NEW."user_id" IS NULL
       AND NEW."id" IS NOT DISTINCT FROM OLD."id"
       AND NEW."user_name" IS NOT DISTINCT FROM OLD."user_name"
       AND NEW."user_email" IS NOT DISTINCT FROM OLD."user_email"
       AND NEW."user_role" IS NOT DISTINCT FROM OLD."user_role"
       AND NEW."module" IS NOT DISTINCT FROM OLD."module"
       AND NEW."action" IS NOT DISTINCT FROM OLD."action"
       AND NEW."entity_type" IS NOT DISTINCT FROM OLD."entity_type"
       AND NEW."entity_id" IS NOT DISTINCT FROM OLD."entity_id"
       AND NEW."description" IS NOT DISTINCT FROM OLD."description"
       AND NEW."old_values" IS NOT DISTINCT FROM OLD."old_values"
       AND NEW."new_values" IS NOT DISTINCT FROM OLD."new_values"
       AND NEW."ip_address" IS NOT DISTINCT FROM OLD."ip_address"
       AND NEW."user_agent" IS NOT DISTINCT FROM OLD."user_agent"
       AND NEW."created_at" IS NOT DISTINCT FROM OLD."created_at"
       AND NOT EXISTS (SELECT 1 FROM "users" WHERE "id" = OLD."user_id") THEN
        RETURN NEW;
    END IF;

    RAISE EXCEPTION 'Audit logs are append-only and cannot be modified or deleted';
END;
$$ LANGUAGE plpgsql;
