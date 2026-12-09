import { NextResponse } from 'next/server';
import { serviceClient, rateLimited } from '@/lib/websites/server';
import { parseInvoiceNumber, itemLineTotal } from '@/lib/jobs';

export const runtime = 'nodejs';

const NOT_FOUND = "We couldn't find an order with that invoice number. Please check the number on your invoice.";

// Public: look up a job by invoice number only. Invoice numbers are sequential, so the response
// leaves out the customer's name and contact details, and lookups are rate limited per connection.
export async function POST(req) {
  try {
    if (Number(req.headers.get('content-length') || 0) > 2_000) {
      return NextResponse.json({ error: 'That request is too large.' }, { status: 413 });
    }
    const body = await req.json().catch(() => ({}));
    const number = parseInvoiceNumber(body.invoice ?? body.order);
    if (number == null) {
      return NextResponse.json({ error: 'Please enter the invoice number from your invoice.' }, { status: 422 });
    }

    const db = serviceClient();
    if (await rateLimited(db, req, 'track', 12, 15)) {
      return NextResponse.json({ error: 'Too many tries. Please wait a few minutes and try again.' }, { status: 429 });
    }

    const { data: job } = await db.from('jobs').select('*').eq('invoice_number', number).maybeSingle();
    if (!job) return NextResponse.json({ error: NOT_FOUND }, { status: 404 });
    const { data: inv } = job.invoice_id
      ? await db.from('manual_invoices').select('invoice_date').eq('id', job.invoice_id).maybeSingle()
      : { data: null };

    const items = (job.items || []).map((it) => ({
      name: it.name,
      quantity: it.quantity,
      price: it.price ?? 0,
      discount: it.discount ?? 0,
      line_total: Math.round(itemLineTotal(it) * 100) / 100,
      status: it.status,
      image: it.image || '',
      comment: it.comment || '',
    }));
    const total = Math.round(items.reduce((s, it) => s + it.line_total, 0) * 100) / 100;

    return NextResponse.json({
      order: {
        invoice_number: job.invoice_number,
        invoice_date: inv?.invoice_date || job.created_at,
        reference: job.reference,
        title: job.title,
        items,
        total,
        courier: job.courier,
        waybill: job.waybill,
        shipped_at: job.shipped_at,
        note: job.customer_note,
        updates: [...(job.updates || [])].sort((a, b) => Date.parse(b.at) - Date.parse(a.at)),
        updated_at: job.updated_at,
      },
    }, { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return NextResponse.json({ error: 'Something went wrong. Please try again.' }, { status: 500 });
  }
}
