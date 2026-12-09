import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/websites/server';
import { sendPushToAdmins } from '@/lib/websites/push';

export const runtime = 'nodejs';

// Admin phone registers for notifications.
export async function POST(req) {
  const owner = requireAdmin(req);
  if (!owner) return NextResponse.json({ error: 'Not allowed.' }, { status: 401 });
  const { subscription, label } = await req.json();
  const keys = subscription?.keys;
  if (typeof subscription?.endpoint !== 'string' || !subscription.endpoint.startsWith('https://') || !keys?.p256dh || !keys?.auth) {
    return NextResponse.json({ error: 'Bad subscription.' }, { status: 400 });
  }
  const { error } = await owner.db.from('push_subscriptions').upsert(
    { endpoint: subscription.endpoint, p256dh: keys.p256dh, auth: keys.auth, label: String(label || '').slice(0, 120) },
    { onConflict: 'endpoint' },
  );
  if (error) { console.error('[push/subscribe]', error); return NextResponse.json({ error: 'Could not save.' }, { status: 500 }); }
  return NextResponse.json({ ok: true });
}

// Admin phone turns notifications off.
export async function DELETE(req) {
  const owner = requireAdmin(req);
  if (!owner) return NextResponse.json({ error: 'Not allowed.' }, { status: 401 });
  const { endpoint } = await req.json();
  if (typeof endpoint === 'string') await owner.db.from('push_subscriptions').delete().eq('endpoint', endpoint);
  return NextResponse.json({ ok: true });
}

// "Send a test notification" button.
export async function PATCH(req) {
  const owner = requireAdmin(req);
  if (!owner) return NextResponse.json({ error: 'Not allowed.' }, { status: 401 });
  const r = await sendPushToAdmins({ title: '✅ Laska Legacy', body: 'Notifications are working on this phone.', tag: 'test' }, owner.db);
  return NextResponse.json({ ok: true, ...r });
}
