-- Shipping Business System - initial schema (portable: PostgreSQL 13+ and SQLite 3.35+)
CREATE TABLE IF NOT EXISTS users (
  email TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('ADMIN', 'MANAGEMENT', 'SALES', 'OPERATIONS')),
  sales_pic TEXT NOT NULL DEFAULT '',
  active INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT,
  updated_by TEXT
);

CREATE TABLE IF NOT EXISTS transactions (
  id TEXT PRIMARY KEY,
  version INTEGER NOT NULL DEFAULT 1,
  deleted INTEGER NOT NULL DEFAULT 0,
  transaction_number TEXT NOT NULL,
  invoice_group_id TEXT,
  number_of_shipment NUMERIC(6,2) NOT NULL CHECK (number_of_shipment > 0 AND number_of_shipment <= 1),
  year INTEGER NOT NULL,
  month INTEGER NOT NULL CHECK (month BETWEEN 1 AND 12),
  sales_pic TEXT NOT NULL,
  vessel_name TEXT,
  vessel_size NUMERIC(12,2),
  deadweight_df NUMERIC(14,2),
  ownership_company TEXT,
  ownership_name TEXT,
  route TEXT,
  pol TEXT,
  pod TEXT,
  freight_description TEXT,
  freight_rate NUMERIC(20,2),
  customer_company TEXT,
  customer_name TEXT,
  fee NUMERIC(20,2),
  payment_fee_status TEXT,
  project_status TEXT NOT NULL,
  total_business NUMERIC(20,2),
  prorate TEXT,
  demurrage NUMERIC(20,2),
  demurrage_note TEXT,
  stay_pol NUMERIC(8,2),
  stay_pod NUMERIC(8,2),
  total_stay NUMERIC(8,2),
  performance_shipment TEXT,
  issue TEXT,
  notes TEXT,
  created_at TEXT,
  created_by TEXT,
  updated_at TEXT,
  updated_by TEXT
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_tx_number_year ON transactions (transaction_number, year) WHERE deleted = 0;
CREATE INDEX IF NOT EXISTS ix_tx_period ON transactions (year, month, project_status);
CREATE INDEX IF NOT EXISTS ix_tx_sales ON transactions (sales_pic, year, month);
CREATE INDEX IF NOT EXISTS ix_tx_owner ON transactions (ownership_company, year, month);
CREATE INDEX IF NOT EXISTS ix_tx_customer ON transactions (customer_company, year, month);

CREATE TABLE IF NOT EXISTS targets (
  id TEXT PRIMARY KEY,
  target_type TEXT NOT NULL CHECK (target_type IN ('SALES', 'OWNERSHIP', 'CUSTOMER')),
  entity TEXT NOT NULL,
  year INTEGER NOT NULL,
  month INTEGER NOT NULL CHECK (month BETWEEN 1 AND 12),
  target_amount NUMERIC(20,2) NOT NULL CHECK (target_amount > 0),
  updated_at TEXT,
  updated_by TEXT,
  UNIQUE (target_type, entity, year, month)
);

CREATE TABLE IF NOT EXISTS audit_log (
  id TEXT PRIMARY KEY,
  at TEXT NOT NULL,
  actor TEXT NOT NULL,
  role TEXT,
  action TEXT NOT NULL,
  entity TEXT,
  entity_id TEXT,
  summary TEXT
);
CREATE INDEX IF NOT EXISTS ix_audit_at ON audit_log (at);
