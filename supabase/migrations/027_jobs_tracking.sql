-- ============================================
-- Jobs & customer order tracking
-- 1. manual_invoices.paid_at: set by the "Mark as paid" button on /invoice.
-- 2. jobs: one job per PAID invoice. Order number shown to customers is
--    "ON" + the invoice number (invoice 42 -> ON42).
-- Customers look a job up on /track with the order number PLUS the phone
-- number or email on the invoice. There are NO public policies on jobs:
-- every read and write goes through /api/websites/jobs* (service role),
-- which validates, rate limits and returns only customer-safe fields.
-- Run this in your Supabase SQL Editor
-- ============================================

ALTER TABLE manual_invoices ADD COLUMN IF NOT EXISTS paid_at TIMESTAMPTZ;

CREATE TABLE IF NOT EXISTS jobs (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  invoice_id UUID REFERENCES manual_invoices(id) ON DELETE SET NULL,
  invoice_number INT NOT NULL UNIQUE,
  reference TEXT NOT NULL DEFAULT '',          -- customer PO / project reference
  title TEXT NOT NULL DEFAULT '',
  -- [{ "name": "...", "quantity": 1, "status": "received" }]
  items JSONB NOT NULL DEFAULT '[]',
  courier TEXT NOT NULL DEFAULT 'The Courier Guy',
  waybill TEXT NOT NULL DEFAULT '',
  shipped_at DATE,
  customer_note TEXT NOT NULL DEFAULT '',      -- shown to the customer
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS jobs_created_idx ON jobs (created_at DESC);

ALTER TABLE jobs ENABLE ROW LEVEL SECURITY;
