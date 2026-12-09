import crypto from 'crypto';
import { NextResponse } from 'next/server';
import { serviceClient, UUID_RE } from '@/lib/websites/server';
import { sendPushToAdmins, describeEvent, NOTIFY_TABLES } from '@/lib/websites/push';

export const runtime = 'nodejs';

// Called by a Supabase database trigger (see migration 026) whenever something worth noting is added.
// It only receives a table name and row id, then reads the row itself, so a forged call can at worst cause a spurious ping.
export async function POST(req) {
  const expected = process.env.PUSH_NOTIFY_SECRET || '';
  const given = req.headers.get('x-push-secret') || '';
  const a = Buffer.from(given), b = Buffer.from(expected);
  if (!expected || a.length !== b.length || !crypto.timingSafeEqual(a, b)) return NextResponse.json({ error: 'Not allowed.' }, { status: 401 });

  const { table, id, event } = await req.json();
  if (!NOTIFY_TABLES.includes(table) || !UUID_RE.test(id || '')) return NextResponse.json({ error: 'Bad request.' }, { status: 400 });

  try {
    const db = serviceClient();
    const { data: row } = await db.from(table).select('*').eq('id', id).maybeSingle();
    if (!row) return NextResponse.json({ error: 'Not found.' }, { status: 404 });
    const msg = describeEvent(table, row, event);
    if (!msg) return NextResponse.json({ ok: true, skipped: true });
    return NextResponse.json({ ok: true, ...(await sendPushToAdmins(msg, db)) });
  } catch (err) {
    console.error('[push/notify]', err);
    return NextResponse.json({ error: 'Failed.' }, { status: 500 });
  }
}
