-- Rollback for 0001_employees_shifts_refunds.
--
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f 0001_..._down.sql
--
-- DESTRUCTIVE. Dropping refunds and shifts destroys every refund record
-- and cash-up in the system, and dropping transactions.user_id destroys
-- cashier attribution on all sales. Take a dump first:
--
--   pg_dump "$DATABASE_URL" > pre-rollback-$(date +%F-%H%M).sql
--
-- WHAT THIS CANNOT UNDO: the enum labels 'employee' (user_role) and
-- 'partially_refunded' (transaction_status). PostgreSQL has no
-- ALTER TYPE ... DROP VALUE. Any rows still carrying them must be
-- migrated off first, which the guards below enforce.

BEGIN;

-- Refuse to run while data still depends on the new enum labels, rather
-- than failing halfway with a broken schema.
DO $$
DECLARE
  employee_count integer;
  partial_count integer;
BEGIN
  SELECT count(*) INTO employee_count FROM users WHERE role = 'employee';
  IF employee_count > 0 THEN
    RAISE EXCEPTION
      'Cannot roll back: % employee account(s) exist. Reassign or delete them first.',
      employee_count;
  END IF;

  SELECT count(*) INTO partial_count
    FROM transactions WHERE status = 'partially_refunded';
  IF partial_count > 0 THEN
    RAISE EXCEPTION
      'Cannot roll back: % transaction(s) are partially_refunded. Set them to completed or refunded first.',
      partial_count;
  END IF;
END $$;

DROP TABLE IF EXISTS refund_items;
DROP TABLE IF EXISTS refunds;

ALTER TABLE transactions DROP CONSTRAINT IF EXISTS transactions_shift_id_fkey;
ALTER TABLE transactions DROP CONSTRAINT IF EXISTS transactions_user_id_fkey;
DROP INDEX IF EXISTS transactions_shift_id_idx;
DROP INDEX IF EXISTS transactions_user_id_idx;
ALTER TABLE transactions DROP COLUMN IF EXISTS refunded_amount;
ALTER TABLE transactions DROP COLUMN IF EXISTS change_given;
ALTER TABLE transactions DROP COLUMN IF EXISTS amount_tendered;
ALTER TABLE transactions DROP COLUMN IF EXISTS shift_id;
ALTER TABLE transactions DROP COLUMN IF EXISTS user_id;

DROP TABLE IF EXISTS shifts;

ALTER TABLE users DROP CONSTRAINT IF EXISTS users_shop_id_fkey;
DROP INDEX IF EXISTS users_shop_id_idx;
ALTER TABLE users DROP COLUMN IF EXISTS pin_hash;
ALTER TABLE users DROP COLUMN IF EXISTS shop_id;

DROP TYPE IF EXISTS refund_type;
DROP TYPE IF EXISTS shift_status;

-- Restoring NOT NULL on users.email will fail if any row has a null
-- email, which is exactly the case if employees were created and then
-- hard-deleted rather than reassigned. Backfill before uncommenting.
--
-- ALTER TABLE users ALTER COLUMN email SET NOT NULL;

COMMIT;
