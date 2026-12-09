-- ============================================
-- Jobs: progress log + order total
-- `updates` is the progress log shown to customers on /track:
--   [{ "at": "2026-12-09T10:00:00Z", "text": "Stitching in progress", "kind": "note" | "stage" }]
-- Item rows (jobs.items) now also carry price, discount, image and comment:
--   { name, quantity, status, price, discount, image, comment }
-- Run this in your Supabase SQL Editor (027_jobs_tracking.sql first)
-- ============================================

ALTER TABLE jobs ADD COLUMN IF NOT EXISTS updates JSONB NOT NULL DEFAULT '[]';
ALTER TABLE jobs ADD COLUMN IF NOT EXISTS total NUMERIC NOT NULL DEFAULT 0;
