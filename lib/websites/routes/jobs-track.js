import { NextResponse } from 'next/server';
import { serviceClient, rateLimited } from '@/lib/websites/server';
import { parseOrderNumber, phoneKey, emailKey, orderLabel } from '@/lib/jobs';

export const runtime = 'nodejs';

const NOT_FOUND = "We couldn't find an order matching those details. Check the order number and the phone number or email on your invoice.";

// Public: look up a job by order number (ON42) PLUS the phone or email on the invoice.
// Every failure returns the same message so nobody can probe which order numbers exist.
export async function POST(req) {
  try {
    if (Number(req.headers.get('content-length') || 0) > 2_000) {
      return NextResponse.json({ error: 'That request is too large.' }, { status: 413 });
    }
    const body = await req.json().catch(() => ({}));
    const number = parseOrderNumber(body.order);
    const contact = String(body.contact ?? '').trim();
    if (number == null || !contact) {
      return NextResponse.json({ error: 'Please enter your order number and the phone number or email on your invoice.' }, { status: 422 });
    }

    const db = serviceClient();
    if (await rateLimited(db, req, 'track', 12, 15)) {
      return NextResponse.json({ error: 'Too many tries. Please wait a few minutes and try again.' }, { status: 429 });
    }

    const { data: job } = await db.from('jobs').select('*').eq('invoice_number', number).maybeSingle();
    if (!job || !job.invoice_id) return NextResponse.json({ error: NOT_FOUND }, { status: 404 });
    const { data: inv } = await db.from('manual_invoices').select('customer_name, customer_phone, customer_email').eq('id', job.invoice_id).maybeSingle();
    if (!inv) return NextResponse.json({ error: NOT_FOUND }, { status: 404 });

    const typedPhone = phoneKey(contact);
    const okPhone = typedPhone && typedPhone === phoneKey(inv.customer_phone);
    const okEmail = contact.includes('@') && emailKey(contact) === emailKey(inv.customer_email);
    if (!okPhone && !okEmail) return NextResponse.json({ error: NOT_FOUND }, { status: 404 });

    return NextResponse.json({
      order: {
        number: orderLabel(job.invoice_number),
        reference: job.reference,
        title: job.title,
        customer_name: inv.customer_name || '',
        items: job.items,
        courier: job.courier,
        waybill: job.waybill,
        shipped_at: job.shipped_at,
        note: job.customer_note,
        updated_at: job.updated_at,
      },
    }, { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return NextResponse.json({ error: 'Something went wrong. Please try again.' }, { status: 500 });
  }
}
