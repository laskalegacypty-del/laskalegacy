import { NextResponse } from 'next/server';
import { requireAdmin, UUID_RE } from '@/lib/websites/server';
import { STAGE_KEYS, DEFAULT_COURIER, itemLineTotal } from '@/lib/jobs';

export const runtime = 'nodejs';

const bad = (error, status = 400) => NextResponse.json({ error }, { status });
const deny = () => bad('Not allowed.', 401);

const cleanUrl = (u) => {
  const s = String(u ?? '').trim();
  return /^https:\/\/\S+$/i.test(s) && s.length <= 600 ? s : '';
};

// First product photo for each product name, so jobs can show the product picture.
async function imageByName(db) {
  const { data } = await db.from('products').select('name, images');
  const map = new Map();
  (data || []).forEach((p) => {
    const img = cleanUrl(p.images?.[0]);
    if (img) map.set(String(p.name || '').trim().toLowerCase(), img);
  });
  return map;
}

const cleanItem = (it) => ({
  name: String(it.name || 'Item').slice(0, 200),
  quantity: Math.max(1, Number(it.quantity) || 1),
  price: Math.max(0, Number(it.price) || 0),
  discount: Math.min(100, Math.max(0, Number(it.discount) || 0)),
  status: STAGE_KEYS.includes(it.status) ? it.status : 'received',
  image: cleanUrl(it.image),
  comment: String(it.comment ?? '').trim().slice(0, 300),
});

const sumItems = (items) => Math.round(items.reduce((s, it) => s + itemLineTotal(it), 0) * 100) / 100;

// Admin: every job, the invoices to pick from, and product photos for the picker.
// Also serves /api/websites/jobs/admin/<id> (PATCH, DELETE).
export async function GET(req) {
  const owner = requireAdmin(req);
  if (!owner) return deny();
  const [jobs, invoices, images] = await Promise.all([
    owner.db.from('jobs').select('*').order('created_at', { ascending: false }).limit(500),
    owner.db.from('manual_invoices')
      .select('id, invoice_number, invoice_date, items, total, customer_name, customer_phone, customer_email, paid_at')
      .order('invoice_number', { ascending: false }).limit(300),
    imageByName(owner.db),
  ]);
  if (jobs.error || invoices.error) return bad('Could not load jobs.', 500);
  return NextResponse.json({ jobs: jobs.data, invoices: invoices.data, images: Object.fromEntries(images) });
}

// Create a job from a PAID invoice. Pick which invoice lines to make with `include` (indexes).
export async function POST(req) {
  const owner = requireAdmin(req);
  if (!owner) return deny();
  const body = await req.json().catch(() => ({}));
  const invoiceNumber = Number(body.invoice_number);
  if (!Number.isInteger(invoiceNumber)) return bad('Pick an invoice first.');

  const { data: inv, error } = await owner.db.from('manual_invoices').select('*').eq('invoice_number', invoiceNumber).maybeSingle();
  if (error) return bad('Could not look up that invoice.', 500);
  if (!inv) return bad('That invoice does not exist.', 404);
  const { data: existing } = await owner.db.from('jobs').select('id').eq('invoice_number', invoiceNumber).maybeSingle();
  if (existing) return bad('That invoice already has a job.', 409);

  // Only the invoice number is really needed. If the invoice is not paid yet, `mark_paid` marks it
  // paid in the same step, and a missing phone/email can be supplied here and saved onto the invoice.
  const invPatch = {};
  if (!inv.paid_at) {
    if (body.mark_paid !== true) return bad(`Invoice #${invoiceNumber} is not marked as paid yet.`, 409);
    invPatch.paid_at = new Date().toISOString();
  }
  if (!inv.customer_phone && !inv.customer_email) {
    const phone = String(body.customer_phone ?? '').trim().slice(0, 30);
    const email = String(body.customer_email ?? '').trim().slice(0, 120);
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return bad('That email address does not look right.', 422);
    if (phone && phone.replace(/\D/g, '').length < 9) return bad('That phone number does not look right.', 422);
    if (!phone && !email) return bad('This invoice has no customer phone or email. Add one so the customer can look up their order.', 422);
    if (phone) invPatch.customer_phone = phone;
    if (email) invPatch.customer_email = email;
  }
  if (Object.keys(invPatch).length) {
    const { error: upErr } = await owner.db.from('manual_invoices').update(invPatch).eq('id', inv.id);
    if (upErr) return bad('Could not update that invoice.', 500);
  }

  const lines = inv.items || [];
  const include = Array.isArray(body.include) ? new Set(body.include.map(Number)) : null;
  const picked = lines.filter((_, i) => !include || include.has(i));
  if (!picked.length) return bad('Pick at least one product to make.');

  const images = await imageByName(owner.db);
  const items = picked.map((it) => cleanItem({ ...it, status: 'received', image: images.get(String(it.name || '').trim().toLowerCase()) || '' }));
  const { data, error: insErr } = await owner.db.from('jobs').insert({
    invoice_id: inv.id,
    invoice_number: invoiceNumber,
    reference: String(body.reference ?? '').trim().slice(0, 100),
    title: String(body.title ?? '').trim().slice(0, 120),
    items,
    total: sumItems(items),
    updates: [{ at: new Date().toISOString(), text: 'Order received', kind: 'stage' }],
  }).select().single();
  if (insErr) return bad('Could not create the job.', 500);
  return NextResponse.json({ job: data });
}

export async function PATCH(req, { params }) {
  const owner = requireAdmin(req);
  if (!owner) return deny();
  if (!UUID_RE.test(params.id || '')) return bad('Bad id.');
  const body = await req.json().catch(() => ({}));
  const patch = { updated_at: new Date().toISOString() };

  const text = (key, max) => { if (body[key] !== undefined) patch[key] = String(body[key] ?? '').trim().slice(0, max); };
  text('reference', 100); text('title', 120); text('courier', 60); text('customer_note', 1000);
  if (body.waybill !== undefined) patch.waybill = String(body.waybill ?? '').replace(/\s+/g, '').slice(0, 60);
  if (body.courier !== undefined && !patch.courier) patch.courier = DEFAULT_COURIER;
  if (body.shipped_at !== undefined) {
    if (body.shipped_at && !/^\d{4}-\d{2}-\d{2}$/.test(body.shipped_at)) return bad('Bad shipped date.');
    patch.shipped_at = body.shipped_at || null;
  }
  if (body.items !== undefined) {
    if (!Array.isArray(body.items) || body.items.length < 1 || body.items.length > 100) return bad('Bad items.');
    patch.items = body.items.map(cleanItem);
    patch.total = sumItems(patch.items);
  }
  if (body.updates !== undefined) {
    if (!Array.isArray(body.updates) || body.updates.length > 200) return bad('Bad updates.');
    patch.updates = body.updates
      .map((u) => ({
        at: Number.isNaN(Date.parse(u.at)) ? new Date().toISOString() : new Date(u.at).toISOString(),
        text: String(u.text ?? '').trim().slice(0, 500),
        kind: u.kind === 'stage' ? 'stage' : 'note',
      }))
      .filter((u) => u.text);
  }

  const { data, error } = await owner.db.from('jobs').update(patch).eq('id', params.id).select().maybeSingle();
  if (error) return bad('Could not save that change.', 500);
  if (!data) return bad('Not found.', 404);
  return NextResponse.json({ job: data });
}

export async function DELETE(req, { params }) {
  const owner = requireAdmin(req);
  if (!owner) return deny();
  if (!UUID_RE.test(params.id || '')) return bad('Bad id.');
  const { error } = await owner.db.from('jobs').delete().eq('id', params.id);
  if (error) return bad('Could not delete that job.', 500);
  return NextResponse.json({ ok: true });
}
