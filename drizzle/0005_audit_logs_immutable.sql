-- Enforce the append-only audit log at the database level, not by convention.
-- Drop the actor FK first: ON DELETE SET NULL would mutate the immutable log.
ALTER TABLE audit_logs DROP CONSTRAINT IF EXISTS audit_logs_actor_id_users_id_fk;

CREATE OR REPLACE FUNCTION prevent_audit_log_mutation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'audit_logs is append-only: % is not allowed', TG_OP
    USING ERRCODE = 'check_violation';
END;
$$;

CREATE TRIGGER audit_logs_no_update_delete
BEFORE UPDATE OR DELETE ON audit_logs
FOR EACH ROW
EXECUTE FUNCTION prevent_audit_log_mutation();
