'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { BRAND, inputStyle } from '@/components/websites/ui';
import { invoiceLabel, itemLineTotal, parseInvoiceNumber, zar } from '@/lib/jobs';

const fmtDate = (iso) => new Date(iso).toLocaleDateString('en-ZA', { day: 'numeric', month: 'short', year: 'numeric' });
const keyOf = (name) => String(name || '').trim().toLowerCase();

function Label({ children }) {
  return <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: 1, color: BRAND.grey, textTransform: 'uppercase', marginBottom: 4 }}>{children}</div>;
}

function Thumb({ src, size = 48 }) {
  return src
    ? <img src={src} alt="" style={{ width: size, height: size, objectFit: 'cover', borderRadius: 8, flexShrink: 0, background: BRAND.offWhite }} />
    : <div aria-hidden="true" style={{ width: size, height: size, borderRadius: 8, flexShrink: 0, background: BRAND.offWhite, border: `1px dashed ${BRAND.greyLight}` }} />;
}

// Screen 1 of 2. Type an invoice number and the job is one click away: the products fill in,
// an unpaid invoice can be marked paid in the same step, and a missing phone/email can be added here.
export default function AdminJobAdd({ password, prefill, onConsumePrefill, onBack, onGoToProgress, showToast }) {
  const [jobs, setJobs] = useState(null);
  const [invoices, setInvoices] = useState([]);
  const [images, setImages] = useState({});
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [chosen, setChosen] = useState(null);
  const [include, setInclude] = useState(new Set());
  const [reference, setReference] = useState('');
  const [title, setTitle] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [creating, setCreating] = useState(false);
  const [created, setCreated] = useState(null);

  const api = useCallback(async (path, options = {}) => {
    const res = await fetch(path, { ...options, headers: { ...(options.headers || {}), 'x-admin-password': password, 'Content-Type': 'application/json' } });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(res.status === 401 ? 'Not allowed. Check WEBSITE_ADMIN_PASSWORD matches your admin password.' : json.error || 'Request failed.');
    return json;
  }, [password]);

  const load = useCallback(() => {
    setError('');
    api('/api/websites/jobs/admin').then((j) => { setJobs(j.jobs); setInvoices(j.invoices); setImages(j.images || {}); }).catch((e) => setError(e.message));
  }, [api]);
  useEffect(load, [load]);

  // Arriving from the Invoices tab with a number already chosen.
  useEffect(() => {
    if (prefill == null || !jobs) return;
    setQuery(String(prefill));
    onConsumePrefill?.();
  }, [prefill, jobs, onConsumePrefill]);

  const jobbed = useMemo(() => new Set((jobs || []).map((j) => j.invoice_number)), [jobs]);

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase().replace(/^(inv(oice)?|on)?[\s#:.-]*/, '');
    if (!q) return [];
    return invoices.filter((inv) => String(inv.invoice_number).includes(q) || (inv.customer_name || '').toLowerCase().includes(q)).slice(0, 8);
  }, [query, invoices]);

  // An exact invoice number picks that invoice automatically.
  const typed = parseInvoiceNumber(query);
  const exact = typed != null ? invoices.find((i) => i.invoice_number === typed) : null;
  const picked = chosen || exact || null;

  useEffect(() => {
    setInclude(new Set((picked?.items || []).map((_, i) => i)));
    setPhone(''); setEmail('');
  }, [picked?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  function reset() {
    setQuery(''); setChosen(null); setReference(''); setTitle(''); setInclude(new Set()); setPhone(''); setEmail(''); setCreated(null);
  }

  const toggle = (i) => setInclude((prev) => { const n = new Set(prev); if (n.has(i)) n.delete(i); else n.add(i); return n; });

  const hasJob = picked ? jobbed.has(picked.invoice_number) : false;
  const needsPaid = picked ? !picked.paid_at : false;
  const needsContact = picked ? (!picked.customer_phone && !picked.customer_email) : false;
  const contactGiven = phone.trim() || email.trim();
  const canCreate = Boolean(picked) && !hasJob && include.size > 0 && (!needsContact || contactGiven);
  const selectedTotal = picked ? (picked.items || []).reduce((s, it, i) => s + (include.has(i) ? itemLineTotal(it) : 0), 0) : 0;

  async function create() {
    if (!canCreate || creating) return;
    setCreating(true);
    try {
      const { job } = await api('/api/websites/jobs/admin', {
        method: 'POST',
        body: JSON.stringify({
          invoice_number: picked.invoice_number, reference, title, include: [...include],
          mark_paid: needsPaid, customer_phone: phone, customer_email: email,
        }),
      });
      setJobs((prev) => [job, ...(prev || [])]);
      setCreated(job);
      showToast(`Job for ${invoiceLabel(job.invoice_number)} created`);
      load(); // refresh invoices so paid status and contact details are current
    } catch (e) { showToast(e.message); }
    setCreating(false);
  }

  return (
    <div className="fade-in" style={{ maxWidth: 900, margin: '0 auto', padding: '48px 24px' }}>
      <button onClick={onBack} style={{ background: 'none', border: 'none', cursor: 'pointer', color: BRAND.grey, fontSize: 13, fontWeight: 700, letterSpacing: 1.5, textTransform: 'uppercase', marginBottom: 24 }}>← Back to Dashboard</button>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: 12, marginBottom: 20 }}>
        <div>
          <h1 style={{ fontFamily: "'Montserrat', sans-serif", fontSize: 28, color: BRAND.black, fontWeight: 800, margin: 0 }}>Add Job</h1>
          <p style={{ fontSize: 13, color: BRAND.grey, margin: '4px 0 0' }}>Type the invoice number, check the products, create the job. Customers then track it with that invoice number.</p>
        </div>
        <button className="ll-btn ll-btn-outline ll-btn-sm" onClick={onGoToProgress}>Update Progress →</button>
      </div>

      {error && <p role="alert" style={{ color: BRAND.red, fontWeight: 700, fontSize: 14 }}>{error}</p>}
      {!jobs && !error && <p style={{ color: BRAND.grey, textAlign: 'center', padding: 40 }}>Loading…</p>}

      {jobs && created && (
        <div style={{ background: '#dcfce7', border: '1px solid #86efac', borderRadius: 14, padding: 22, textAlign: 'center' }}>
          <div style={{ fontFamily: "'Montserrat', sans-serif", fontSize: 20, fontWeight: 800, color: '#15803d' }}>Job created for {invoiceLabel(created.invoice_number)}</div>
          <p style={{ color: '#166534', fontSize: 14, margin: '6px 0 16px' }}>{created.items.length} product{created.items.length !== 1 ? 's' : ''} to make. The customer can track it now with that invoice number. Update the progress as you go.</p>
          <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
            <button className="ll-btn ll-btn-sm" onClick={onGoToProgress}>Go to Update Progress</button>
            <button className="ll-btn ll-btn-outline ll-btn-sm" onClick={reset}>Add another job</button>
          </div>
        </div>
      )}

      {jobs && !created && (
        <>
          <div style={{ background: BRAND.tealLight, borderRadius: 14, padding: 18, marginBottom: 20 }}>
            <Label>Invoice number</Label>
            <input
              style={inputStyle()} value={query} inputMode="search" autoFocus
              onChange={(e) => { setQuery(e.target.value); setChosen(null); }}
              onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); create(); } }}
              placeholder="Type the invoice number, e.g. 42 (or a customer name)"
            />
            {matches.length > 0 && !picked && (
              <div style={{ background: BRAND.white, borderRadius: 10, marginTop: 8, overflow: 'hidden', border: `1px solid ${BRAND.greyLight}` }}>
                {matches.map((inv) => {
                  const has = jobbed.has(inv.invoice_number);
                  return (
                    <button key={inv.id} onClick={() => { setChosen(inv); setQuery(String(inv.invoice_number)); }} style={{ all: 'unset', boxSizing: 'border-box', width: '100%', display: 'flex', justifyContent: 'space-between', gap: 10, padding: '12px 14px', cursor: 'pointer', borderBottom: `1px solid ${BRAND.greyLight}` }}>
                      <span style={{ fontSize: 14, fontWeight: 700 }}>#{inv.invoice_number}{inv.customer_name ? ` · ${inv.customer_name}` : ''} <span style={{ color: BRAND.grey, fontWeight: 500 }}>· {zar(inv.total)} · {fmtDate(inv.invoice_date)}</span></span>
                      <span style={{ fontSize: 11, fontWeight: 800, textTransform: 'uppercase', color: has ? BRAND.grey : inv.paid_at ? '#16a34a' : '#d97706' }}>{has ? 'Has job' : inv.paid_at ? 'Paid' : 'Unpaid'}</span>
                    </button>
                  );
                })}
              </div>
            )}
            {query.trim() && !matches.length && !picked && <p style={{ color: BRAND.grey, fontSize: 13, margin: '10px 0 0' }}>No invoice matches that.</p>}
          </div>

          {picked && (
            <div style={{ background: BRAND.white, border: `1px solid ${BRAND.greyLight}`, borderRadius: 14, padding: 20 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', marginBottom: 14 }}>
                <div>
                  <div style={{ fontFamily: "'Montserrat', sans-serif", fontSize: 20, fontWeight: 800 }}>
                    {invoiceLabel(picked.invoice_number)}
                    <span style={{ marginLeft: 10, fontSize: 11, fontWeight: 800, letterSpacing: 0.5, textTransform: 'uppercase', padding: '3px 10px', borderRadius: 100, verticalAlign: 'middle', background: picked.paid_at ? '#dcfce7' : '#fef3c7', color: picked.paid_at ? '#15803d' : '#b45309' }}>{picked.paid_at ? 'Paid' : 'Unpaid'}</span>
                  </div>
                  <div style={{ fontSize: 13, color: BRAND.grey, marginTop: 2 }}>
                    {picked.customer_name || 'No customer name'}{picked.customer_phone ? ` · ${picked.customer_phone}` : ''}{picked.customer_email ? ` · ${picked.customer_email}` : ''}
                  </div>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <div style={{ fontWeight: 800, fontSize: 18, color: BRAND.purple }}>{zar(picked.total)}</div>
                  <div style={{ fontSize: 12, color: BRAND.grey }}>{fmtDate(picked.invoice_date)}</div>
                </div>
              </div>

              {hasJob && <p role="alert" style={{ color: BRAND.red, fontWeight: 700, fontSize: 13, margin: '0 0 12px' }}>This invoice already has a job. Use Update Progress to edit it.</p>}

              {!hasJob && needsContact && (
                <div style={{ background: '#fffbeb', border: '1px solid #fde68a', borderRadius: 10, padding: 14, marginBottom: 16 }}>
                  <p style={{ margin: '0 0 10px', fontSize: 13, fontWeight: 700, color: '#92400e' }}>This invoice has no phone or email. The customer needs one to look up their order. Add one (it is saved on the invoice).</p>
                  <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                    <input style={{ ...inputStyle(), flex: '1 1 180px', width: 'auto' }} value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Customer phone" inputMode="tel" />
                    <input style={{ ...inputStyle(), flex: '1 1 220px', width: 'auto' }} value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Customer email" inputMode="email" />
                  </div>
                </div>
              )}

              <Label>Products to make</Label>
              <div style={{ borderTop: `1px solid ${BRAND.greyLight}` }}>
                {(picked.items || []).map((it, i) => (
                  <label key={i} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 0', borderBottom: `1px solid ${BRAND.greyLight}`, cursor: 'pointer', opacity: include.has(i) ? 1 : 0.5 }}>
                    <input type="checkbox" checked={include.has(i)} onChange={() => toggle(i)} style={{ width: 20, height: 20, accentColor: BRAND.teal, flexShrink: 0 }} />
                    <Thumb src={images[keyOf(it.name)]} />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 14, fontWeight: 700, overflowWrap: 'anywhere' }}>{it.name}</div>
                      <div style={{ fontSize: 12, color: BRAND.grey }}>{it.quantity} × {zar(it.price)}{Number(it.discount) > 0 ? ` · ${it.discount}% off` : ''}</div>
                    </div>
                    <div style={{ fontWeight: 800, fontSize: 14, color: BRAND.purple, whiteSpace: 'nowrap' }}>{zar(itemLineTotal(it))}</div>
                  </label>
                ))}
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '12px 0 0', fontSize: 13, color: BRAND.grey }}>
                <span>{include.size} of {(picked.items || []).length} selected</span>
                <span style={{ fontWeight: 800, color: BRAND.black }}>{zar(selectedTotal)}</span>
              </div>

              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 16 }}>
                <div style={{ flex: '1 1 160px' }}><Label>PO / project ref (optional)</Label><input style={inputStyle()} value={reference} onChange={(e) => setReference(e.target.value)} /></div>
                <div style={{ flex: '2 1 240px' }}><Label>Job title (optional)</Label><input style={inputStyle()} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Custom bridle set" /></div>
              </div>
              <div style={{ display: 'flex', gap: 10, marginTop: 18, flexWrap: 'wrap' }}>
                <button className="ll-btn" disabled={!canCreate || creating} onClick={create} style={{ opacity: canCreate && !creating ? 1 : 0.5 }}>
                  {creating ? 'Creating…' : needsPaid ? 'Mark as paid & create job' : 'Create job'}
                </button>
                <button className="ll-btn ll-btn-outline" onClick={reset}>Cancel</button>
              </div>
              {needsPaid && !hasJob && <p style={{ margin: '10px 0 0', fontSize: 12, color: BRAND.grey }}>This invoice is not marked as paid yet. Creating the job will mark it as paid.</p>}
            </div>
          )}
        </>
      )}
    </div>
  );
}
