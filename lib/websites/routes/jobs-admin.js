import { NextResponse } from 'next/server';
import { requireAdmin, UUID_RE } from '@/lib/websites/server';
import { STAGE_KEYS, DEFAULT_COURIER } from '@/lib/jobs';

export const runtime = 'nodejs';

const bad = (error, status = 400) => NextResponse.json({ error }, { status });
const deny = () => bad('Not allowed.', 401);

// Admin: every job, plus the invoices to pick from when creating one.
// Also serves /api/websites/jobs/admin/<id> (PATCH, DELETE).
export async function GET(req) {
  const owner = requireAdmin(req);
  if (!owner) return deny();
  const [jobs, invoices] = await Promise.all([
    owner.db.from('jobs').select('*').order('created_at', { ascending: false }).limit(500),
    owner.db.from('manual_invoices')
      .select('id, invoice_number, invoice_date, items, total, customer_name, customer_phone, customer_email, paid_at')
      .order('invoice_number', { ascending: false }).limit(300),
  ]);
  if (jobs.error || invoices.error) return bad('Could not load jobs.', 500);
  return NextResponse.json({ jobs: jobs.data, invoices: invoices.data });
}

// Create a job from a PAID invoice. Items are copied from the invoice.
export async function POST(req) {
  const owner = requireAdmin(req);
  if (!owner) return deny();
  const body = await req.json().catch(() => ({}));
  const invoiceNumber = Number(body.invoice_number);
  if (!Number.isInteger(invoiceNumber)) return bad('Pick an invoice first.');

  const { data: inv, error } = await owner.db.from('manual_invoices').select('*').eq('invoice_number', invoiceNumber).maybeSingle();
  if (error) return bad('Could not look up that invoice.', 500);
  if (!inv) return bad('That invoice does not exist.', 404);
  if (!inv.paid_at) return bad(`Invoice #${invoiceNumber} is not marked as paid yet. Mark it as paid on the invoice page first.`, 409);
  if (!inv.customer_phone && !inv.customer_email) {
    return bad('Add the customer phone or email to this invoice first (Edit on the invoice page). Customers need it to look up their order.', 422);
  }
  const { data: existing } = await owner.db.from('jobs').select('id').eq('invoice_number', invoiceNumber).maybeSingle();
  if (existing) return bad('That invoice already has a job.', 409);

  const items = (inv.items || []).map((it) => ({ name: String(it.name || 'Item'), quantity: Number(it.quantity) || 1, status: 'received' }));
  const { data, error: insErr } = await owner.db.from('jobs').insert({
    invoice_id: inv.id,
    invoice_number: invoiceNumber,
    reference: String(body.reference ?? '').trim().slice(0, 100),
    title: String(body.title ?? '').trim().slice(0, 120),
    items,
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
    if (!Array.isArray(body.items) || body.items.length > 100) return bad('Bad items.');
    patch.items = body.items.map((it) => ({
      name: String(it.name || 'Item').slice(0, 200),
      quantity: Math.max(1, Number(it.quantity) || 1),
      status: STAGE_KEYS.includes(it.status) ? it.status : 'received',
    }));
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
