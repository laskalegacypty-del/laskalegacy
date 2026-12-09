-- ============================================
-- Phone push notifications for the Admin app
-- 1. push_subscriptions: one row per phone that turned notifications on.
-- 2. push_config: the website address + shared secret the triggers call.
-- 3. Triggers: when an order, message, website brief, review, training
--    contract, horse box rental or birthday order is added (or a website
--    brief is paid), ping the website, which sends the push.
--
-- AFTER RUNNING THIS, run the two lines at the bottom (commented out)
-- with your real secret. It must equal PUSH_NOTIFY_SECRET in Vercel.
-- ============================================

CREATE EXTENSION IF NOT EXISTS pg_net WITH SCHEMA extensions;

CREATE TABLE IF NOT EXISTS push_subscriptions (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  endpoint TEXT NOT NULL UNIQUE,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  label TEXT DEFAULT '',
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Locked down: RLS on and no policies, so only the server (service role) can read or write.
ALTER TABLE push_subscriptions ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS push_config (
  id INT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  notify_url TEXT NOT NULL,
  secret TEXT NOT NULL
);
ALTER TABLE push_config ENABLE ROW LEVEL SECURITY; -- no policies: the anon key can never read the secret

CREATE OR REPLACE FUNCTION notify_admin_push() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions AS $$
DECLARE
  cfg push_config%ROWTYPE;
  ev TEXT := 'insert';
BEGIN
  IF TG_OP = 'UPDATE' THEN ev := 'paid'; END IF;
  SELECT * INTO cfg FROM push_config WHERE id = 1;
  IF NOT FOUND THEN RETURN NEW; END IF;
  -- Never let a notification problem block the customer's submission.
  BEGIN
    PERFORM net.http_post(
      url := cfg.notify_url,
      body := jsonb_build_object('table', TG_TABLE_NAME, 'id', NEW.id, 'event', ev),
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-secret', cfg.secret)
    );
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'push notify failed: %', SQLERRM;
  END;
  RETURN NEW;
END $$;

DO $$
DECLARE t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['orders','messages','website_submissions','reviews','training_agreements','horse_box_rentals','birthday_orders'] LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS push_on_insert ON %I', t);
    EXECUTE format('CREATE TRIGGER push_on_insert AFTER INSERT ON %I FOR EACH ROW EXECUTE FUNCTION notify_admin_push()', t);
  END LOOP;
END $$;

-- A website brief changing from unpaid to paid.
DROP TRIGGER IF EXISTS push_on_paid ON website_submissions;
CREATE TRIGGER push_on_paid AFTER UPDATE ON website_submissions
  FOR EACH ROW WHEN (OLD.payment_status IS DISTINCT FROM NEW.payment_status AND NEW.payment_status = 'paid')
  EXECUTE FUNCTION notify_admin_push();

-- ============================================
-- RUN THESE TWO LINES ONCE (replace the secret with the value of PUSH_NOTIFY_SECRET):
--
-- INSERT INTO push_config (id, notify_url, secret)
-- VALUES (1, 'https://www.laskalegacy.co.za/api/websites/push/notify', 'PASTE_YOUR_SECRET_HERE')
-- ON CONFLICT (id) DO UPDATE SET notify_url = EXCLUDED.notify_url, secret = EXCLUDED.secret;
-- ============================================
