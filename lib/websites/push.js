// Server-only: sends Web Push notifications to every phone registered in push_subscriptions.
import { serviceClient, SITE_URL } from './server';

// web-push is CommonJS; require() avoids bundler default-export interop problems.
const webpush = require('web-push');

let configured = false;
function configure() {
  if (configured) return true;
  const pub = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const priv = process.env.VAPID_PRIVATE_KEY;
  if (!pub || !priv) return false;
  webpush.setVapidDetails(process.env.VAPID_SUBJECT || 'mailto:laskalegacypty@gmail.com', pub, priv);
  configured = true;
  return true;
}

// payload: { title, body, url, tag }. Dead subscriptions (uninstalled app, revoked permission) are removed.
export async function sendPushToAdmins(payload, db = serviceClient()) {
  if (!configure()) { console.warn('[push] VAPID keys not set, skipped'); return { sent: 0, skipped: true }; }
  const { data: subs, error } = await db.from('push_subscriptions').select('id, endpoint, p256dh, auth');
  if (error) throw error;
  const body = JSON.stringify({ ...payload, url: payload.url || `${SITE_URL}/admin` });
  let sent = 0;
  const dead = [];
  await Promise.all((subs || []).map(async (s) => {
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, body, { TTL: 60 * 60 * 24 });
      sent++;
    } catch (err) {
      if (err.statusCode === 404 || err.statusCode === 410) dead.push(s.id);
      else console.error('[push] send failed', err.statusCode || err.message);
    }
  }));
  if (dead.length) await db.from('push_subscriptions').delete().in('id', dead);
  return { sent, removed: dead.length };
}

const clip = (s, n = 90) => { s = String(s ?? '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1) + '…' : s; };
const rand = (n) => `R${Math.round(Number(n) || 0).toLocaleString('en-ZA')}`;

// Turns a database row into the message you see on your phone.
export function describeEvent(table, row, event = 'insert') {
  switch (table) {
    case 'orders': {
      const c = row.client || {};
      const n = Array.isArray(row.items) ? row.items.length : 0;
      return { title: '🛍️ New order', body: `${clip(c.name || 'A customer')} · ${n} item${n === 1 ? '' : 's'} · ${rand(row.total)}`, tag: `order-${row.id}` };
    }
    case 'messages':
      return { title: '✉️ New message', body: `${clip(row.name, 30)}: ${clip(row.message)}`, tag: `msg-${row.id}` };
    case 'website_submissions':
      if (event === 'paid') return { title: '💰 Website brief paid', body: `${clip(row.answers?.about?.businessName || row.client_name)} has paid`, tag: `paid-${row.id}` };
      return { title: '🌐 New website brief', body: `${clip(row.answers?.about?.businessName || row.client_name)} · ${clip(row.client_name, 30)}`, tag: `brief-${row.id}` };
    case 'reviews':
      return { title: '⭐ New review to approve', body: `${'★'.repeat(row.rating || 0)} ${clip(row.name, 30)}: ${clip(row.message, 70)}`, tag: `review-${row.id}` };
    case 'training_agreements':
      return { title: '📝 Training contract signed', body: `${clip(row.owner_name, 30)} · ${clip(row.horse_name, 30)}`, tag: `train-${row.id}` };
    case 'horse_box_rentals':
      return { title: '🐴 Horse box rental', body: `${clip(row.name, 30)} · collecting ${row.collection_date || ''}`, tag: `box-${row.id}` };
    case 'birthday_orders':
      return { title: '🎂 Birthday breakfast order', body: `${clip(row.name, 40)} placed an order`, tag: `bday-${row.id}` };
    default:
      return null;
  }
}

export const NOTIFY_TABLES = ['orders', 'messages', 'website_submissions', 'reviews', 'training_agreements', 'horse_box_rentals', 'birthday_orders'];
