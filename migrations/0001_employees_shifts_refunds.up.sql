-- Employees, till shifts and refunds.
--
-- Target: PostgreSQL 16 (verified against 16.1).
--
-- Run STEP 1 on its own, then STEP 2. They are separate because
-- PostgreSQL will not let a newly added enum value be *used* in the
-- same transaction that added it, and STEP 2 writes rows that depend on
-- the new 'employee' and 'partially_refunded' labels existing already.
--
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f 0001_..._up.sql
--
-- Every statement is guarded, so re-running the file is safe.
--
-- IRREVERSIBLE: the two ALTER TYPE ... ADD VALUE statements in STEP 1
-- cannot be undone. PostgreSQL has no DROP VALUE. The down migration
-- removes everything else and leaves the two unused labels in place;
-- they are harmless. Read the down migration before you run this.


-- ===========================================================
-- STEP 1 — enum labels and new types
-- ===========================================================

BEGIN;

-- Cashiers. Distinct from shop_owner so the API can refuse management
-- endpoints purely on the token's role.
ALTER TYPE user_role ADD VALUE IF NOT EXISTS 'employee';

-- A sale that has had some, but not all, of its value refunded.
ALTER TYPE transaction_status ADD VALUE IF NOT EXISTS 'partially_refunded';

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'shift_status') THEN
    CREATE TYPE shift_status AS ENUM ('open', 'closed');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'refund_type') THEN
    CREATE TYPE refund_type AS ENUM ('full', 'partial');
  END IF;
END $$;

COMMIT;


-- ===========================================================
-- STEP 2 — tables, columns, constraints, indexes
-- ===========================================================

BEGIN;

-- ---- users: shop membership and till PIN ----

-- Employees are created on the POS by their shop owner and have no
-- email address. Existing rows are unaffected.
ALTER TABLE users ALTER COLUMN email DROP NOT NULL;

ALTER TABLE users ADD COLUMN IF NOT EXISTS shop_id varchar;
ALTER TABLE users ADD COLUMN IF NOT EXISTS pin_hash text;

COMMENT ON COLUMN users.shop_id IS
  'Employees only: the shop they work at. Owners resolve their shop via shops.owner_id.';
COMMENT ON COLUMN users.pin_hash IS
  'bcrypt hash of the till PIN. Null for every role except employee.';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'users_shop_id_fkey'
  ) THEN
    ALTER TABLE users
      ADD CONSTRAINT users_shop_id_fkey
      FOREIGN KEY (shop_id) REFERENCES shops(id) ON DELETE CASCADE;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS users_shop_id_idx ON users (shop_id);

-- ---- shifts: till sessions ----

CREATE TABLE IF NOT EXISTS shifts (
  id                  varchar PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id             varchar NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  user_id             varchar NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status              shift_status NOT NULL DEFAULT 'open',
  opening_float       numeric(15,2) NOT NULL DEFAULT '0.00',
  opened_at           timestamp NOT NULL DEFAULT now(),
  closed_at           timestamp,
  counted_cash        numeric(15,2),
  expected_cash       numeric(15,2),
  variance            numeric(15,2),
  cash_sales          numeric(15,2) DEFAULT '0.00',
  card_sales          numeric(15,2) DEFAULT '0.00',
  mobile_money_sales  numeric(15,2) DEFAULT '0.00',
  credit_sales        numeric(15,2) DEFAULT '0.00',
  cash_refunds        numeric(15,2) DEFAULT '0.00',
  sales_count         integer DEFAULT 0,
  refund_count        integer DEFAULT 0,
  notes               text,
  closed_by_user_id   varchar REFERENCES users(id) ON DELETE SET NULL,
  created_at          timestamp NOT NULL DEFAULT now(),
  updated_at          timestamp NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS shifts_shop_id_opened_at_idx ON shifts (shop_id, opened_at DESC);

-- One cashier cannot hold two tills open at once. This is the database
-- half of the guard; the API returns the existing shift rather than
-- letting the insert fail.
CREATE UNIQUE INDEX IF NOT EXISTS shifts_one_open_per_user_idx
  ON shifts (shop_id, user_id)
  WHERE status = 'open';

-- ---- transactions: attribution, tender, refund total ----

ALTER TABLE transactions ADD COLUMN IF NOT EXISTS user_id varchar;
ALTER TABLE transactions ADD COLUMN IF NOT EXISTS shift_id varchar;
ALTER TABLE transactions ADD COLUMN IF NOT EXISTS amount_tendered numeric(15,2);
ALTER TABLE transactions ADD COLUMN IF NOT EXISTS change_given numeric(15,2);
ALTER TABLE transactions ADD COLUMN IF NOT EXISTS refunded_amount numeric(15,2) DEFAULT '0.00';

COMMENT ON COLUMN transactions.user_id IS
  'Who rang the sale up. Null for rows written before attribution existed.';
COMMENT ON COLUMN transactions.refunded_amount IS
  'Running total refunded against this sale. Never exceeds amount.';

-- Existing sales predate refunds; treat them as nothing refunded rather
-- than null so the POS can do arithmetic without coalescing everywhere.
UPDATE transactions SET refunded_amount = '0.00' WHERE refunded_amount IS NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'transactions_user_id_fkey'
  ) THEN
    ALTER TABLE transactions
      ADD CONSTRAINT transactions_user_id_fkey
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'transactions_shift_id_fkey'
  ) THEN
    ALTER TABLE transactions
      ADD CONSTRAINT transactions_shift_id_fkey
      FOREIGN KEY (shift_id) REFERENCES shifts(id) ON DELETE SET NULL;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS transactions_shift_id_idx ON transactions (shift_id);
CREATE INDEX IF NOT EXISTS transactions_user_id_idx ON transactions (user_id);

-- ---- refunds ----

CREATE TABLE IF NOT EXISTS refunds (
  id              varchar PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id         varchar NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  transaction_id  varchar NOT NULL REFERENCES transactions(id) ON DELETE CASCADE,
  user_id         varchar REFERENCES users(id) ON DELETE SET NULL,
  shift_id        varchar REFERENCES shifts(id) ON DELETE SET NULL,
  type            refund_type NOT NULL,
  amount          numeric(15,2) NOT NULL,
  payment_method  payment_method NOT NULL,
  reason          text NOT NULL,
  reference       text UNIQUE,
  restocked       boolean NOT NULL DEFAULT true,
  created_at      timestamp NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS refunds_transaction_id_idx ON refunds (transaction_id);
CREATE INDEX IF NOT EXISTS refunds_shop_id_created_at_idx ON refunds (shop_id, created_at DESC);
CREATE INDEX IF NOT EXISTS refunds_shift_id_idx ON refunds (shift_id);

CREATE TABLE IF NOT EXISTS refund_items (
  id            varchar PRIMARY KEY DEFAULT gen_random_uuid(),
  refund_id     varchar NOT NULL REFERENCES refunds(id) ON DELETE CASCADE,
  sale_item_id  varchar REFERENCES sale_items(id) ON DELETE SET NULL,
  product_id    varchar REFERENCES products(id),
  product_name  text NOT NULL,
  quantity      integer NOT NULL,
  unit_price    numeric(10,2) NOT NULL,
  total_price   numeric(10,2) NOT NULL,
  created_at    timestamp NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS refund_items_refund_id_idx ON refund_items (refund_id);

COMMIT;
