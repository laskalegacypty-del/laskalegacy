'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { BRAND, inputStyle } from '@/components/websites/ui';
import { JOB_STAGES, stageLabel, overallStage, orderLabel, DEFAULT_COURIER, courierTrackUrl } from '@/lib/jobs';

const fmtDate = (iso) => new Date(iso).toLocaleDateString('en-ZA', { day: 'numeric', month: 'short', year: 'numeric' });
const zar = (n) => 'R' + Number(n || 0).toLocaleString('en-ZA', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const STAGE_COLOR = { received: BRAND.grey, in_progress: BRAND.purple, quality_check: '#d97706', ready: BRAND.teal, shipped: '#2563eb', delivered: '#16a34a' };

function Pill({ stage }) {
  const c = STAGE_COLOR[stage] || BRAND.grey;
  return <span style={{ background: `${c}18`, color: c, fontSize: 11, fontWeight: 800, letterSpacing: 0.5, textTransform: 'uppercase', padding: '3px 10px', borderRadius: 100, whiteSpace: 'nowrap' }}>{stageLabel(stage)}</span>;
}

function Label({ children }) {
  return <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: 1, color: BRAND.grey, textTransform: 'uppercase', marginBottom: 4 }}>{children}</div>;
}

function JobCard({ job, api, onChange, onDelete, showToast }) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(job);
  const [saving, setSaving] = useState(false);
  useEffect(() => setDraft(job), [job]);

  const dirty = JSON.stringify(draft) !== JSON.stringify(job);
  const stage = overallStage(draft.items);
  const set = (patch) => setDraft((d) => ({ ...d, ...patch }));
  const setItem = (i, patch) => set({ items: draft.items.map((it, idx) => (idx === i ? { ...it, ...patch } : it)) });
  const copy = (text, msg) => navigator.clipboard?.writeText(text).then(() => showToast(msg)).catch(() => window.prompt('Copy:', text));

  async function save() {
    setSaving(true);
    try {
      const { job: saved } = await api(`/api/websites/jobs/admin/${job.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          reference: draft.reference, title: draft.title, items: draft.items, courier: draft.courier || DEFAULT_COURIER,
          waybill: draft.waybill, shipped_at: draft.shipped_at || '', customer_note: draft.customer_note,
        }),
      });
      onChange(saved);
      showToast(`${orderLabel(job.invoice_number)} saved`);
    } catch (e) { showToast(e.message); }
    setSaving(false);
  }

  const markAll = (status) => set({ items: draft.items.map((it) => ({ ...it, status })) });

  return (
    <div style={{ background: BRAND.white, border: `1px solid ${BRAND.greyLight}`, borderRadius: 14, marginBottom: 12, overflow: 'hidden' }}>
      <button onClick={() => setOpen(!open)} style={{ all: 'unset', boxSizing: 'border-box', width: '100%', display: 'flex', alignItems: 'center', gap: 12, padding: '14px 18px', cursor: 'pointer' }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontWeight: 800, fontSize: 15 }}>
            {orderLabel(job.invoice_number)}{job.title ? ` · ${job.title}` : ''}
          </div>
          <div style={{ fontSize: 12, color: BRAND.grey, marginTop: 2 }}>
            {job.reference ? `Ref ${job.reference} · ` : ''}{job.items.length} item{job.items.length !== 1 ? 's' : ''}
            {job.waybill ? ` · Waybill ${job.waybill}` : ''}
          </div>
        </div>
        <Pill stage={overallStage(job.items)} />
        <span style={{ color: BRAND.grey, transform: open ? 'rotate(180deg)' : 'none', transition: 'transform .2s' }}>▾</span>
      </button>

      {open && (
        <div style={{ padding: '4px 18px 18px', borderTop: `1px solid ${BRAND.greyLight}` }}>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', margin: '14px 0' }}>
            <div style={{ flex: '1 1 180px' }}><Label>PO / project ref</Label><input style={inputStyle()} value={draft.reference} onChange={(e) => set({ reference: e.target.value })} /></div>
            <div style={{ flex: '2 1 240px' }}><Label>Job title</Label><input style={inputStyle()} value={draft.title} onChange={(e) => set({ title: e.target.value })} placeholder="Shown to the customer" /></div>
          </div>

          <Label>Items</Label>
          {draft.items.map((it, i) => (
            <div key={i} style={{ display: 'flex', gap: 10, alignItems: 'center', padding: '8px 0', borderBottom: `1px solid ${BRAND.greyLight}` }}>
              <div style={{ flex: 1, minWidth: 0, fontSize: 14, fontWeight: 600, overflowWrap: 'anywhere' }}>{it.quantity} × {it.name}</div>
              <select value={it.status} onChange={(e) => setItem(i, { status: e.target.value })} style={{ ...inputStyle(), width: 'auto', minHeight: 40, padding: '8px 10px', fontSize: 14 }}>
                {JOB_STAGES.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
              </select>
            </div>
          ))}
          {draft.items.length > 1 && (
            <div style={{ fontSize: 12, color: BRAND.grey, marginTop: 8 }}>
              Set every item to:{' '}
              {JOB_STAGES.map((s) => (
                <button key={s.key} onClick={() => markAll(s.key)} style={{ background: 'none', border: 'none', color: BRAND.teal, fontWeight: 700, cursor: 'pointer', fontSize: 12, padding: '2px 6px' }}>{s.label}</button>
              ))}
            </div>
          )}

          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', margin: '18px 0 12px' }}>
            <div style={{ flex: '1 1 140px' }}><Label>Courier</Label><input style={inputStyle()} value={draft.courier} onChange={(e) => set({ courier: e.target.value })} /></div>
            <div style={{ flex: '2 1 200px' }}><Label>Waybill number</Label><input style={inputStyle()} value={draft.waybill} onChange={(e) => set({ waybill: e.target.value })} placeholder="Paste from Courier Guy" /></div>
            <div style={{ flex: '1 1 150px' }}><Label>Date shipped</Label><input type="date" style={inputStyle()} value={draft.shipped_at || ''} onChange={(e) => set({ shipped_at: e.target.value })} /></div>
          </div>
          <Label>Note to customer (optional)</Label>
          <textarea rows={2} style={{ ...inputStyle(), resize: 'vertical' }} value={draft.customer_note} onChange={(e) => set({ customer_note: e.target.value })} placeholder="e.g. Waiting on the leather, expect Friday" />

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 16, alignItems: 'center' }}>
            <button className="ll-btn ll-btn-sm" disabled={!dirty || saving} onClick={save} style={{ opacity: !dirty || saving ? 0.5 : 1 }}>{saving ? 'Saving…' : dirty ? 'Save changes' : 'Saved'}</button>
            <button className="ll-btn ll-btn-outline ll-btn-sm" onClick={() => copy(orderLabel(job.invoice_number), 'Order number copied')}>Copy order number</button>
            {job.waybill && <a className="ll-btn ll-btn-outline ll-btn-sm" href={courierTrackUrl(job.waybill)} target="_blank" rel="noreferrer">Test tracking link</a>}
            <span style={{ flex: 1 }} />
            <button onClick={onDelete} style={{ background: 'none', border: 'none', color: BRAND.red, fontWeight: 700, fontSize: 13, cursor: 'pointer' }}>Delete job</button>
          </div>
          <div style={{ fontSize: 12, color: BRAND.grey, marginTop: 10 }}>Overall: <Pill stage={stage} /> · Created {fmtDate(job.created_at)}</div>
        </div>
      )}
    </div>
  );
}

export default function AdminJobs({ password, onBack, showToast }) {
  const [jobs, setJobs] = useState(null);
  const [invoices, setInvoices] = useState([]);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [picked, setPicked] = useState(null);
  const [reference, setReference] = useState('');
  const [title, setTitle] = useState('');
  const [creating, setCreating] = useState(false);
  const [filter, setFilter] = useState('active');

  const api = useCallback(async (path, options = {}) => {
    const res = await fetch(path, { ...options, headers: { ...(options.headers || {}), 'x-admin-password': password, 'Content-Type': 'application/json' } });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(res.status === 401 ? 'Not allowed. Check WEBSITE_ADMIN_PASSWORD matches your admin password.' : json.error || 'Request failed.');
    return json;
  }, [password]);

  const load = useCallback(() => {
    setError('');
    api('/api/websites/jobs/admin').then((j) => { setJobs(j.jobs); setInvoices(j.invoices); }).catch((e) => setError(e.message));
  }, [api]);
  useEffect(load, [load]);

  const jobbed = useMemo(() => new Set((jobs || []).map((j) => j.invoice_number)), [jobs]);

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase().replace(/^(on|#)\s*/, '');
    if (!q) return [];
    return invoices.filter((inv) => String(inv.invoice_number).includes(q) || (inv.customer_name || '').toLowerCase().includes(q)).slice(0, 6);
  }, [query, invoices]);

  async function create() {
    if (!picked || creating) return;
    setCreating(true);
    try {
      const { job } = await api('/api/websites/jobs/admin', { method: 'POST', body: JSON.stringify({ invoice_number: picked.invoice_number, reference, title }) });
      setJobs((prev) => [job, ...prev]);
      showToast(`Job ${orderLabel(job.invoice_number)} created`);
      setPicked(null); setQuery(''); setReference(''); setTitle('');
    } catch (e) { showToast(e.message); }
    setCreating(false);
  }

  async function remove(job) {
    if (!confirm(`Delete job ${orderLabel(job.invoice_number)}? The customer will no longer be able to track it. The invoice stays.`)) return;
    try {
      await api(`/api/websites/jobs/admin/${job.id}`, { method: 'DELETE' });
      setJobs((prev) => prev.filter((j) => j.id !== job.id));
      showToast('Job deleted');
    } catch (e) { showToast(e.message); }
  }

  const shown = (jobs || []).filter((j) => (filter === 'all' ? true : filter === 'done' ? overallStage(j.items) === 'delivered' : overallStage(j.items) !== 'delivered'));
  const canCreate = picked && picked.paid_at && !jobbed.has(picked.invoice_number);

  return (
    <div className="fade-in" style={{ maxWidth: 900, margin: '0 auto', padding: '48px 24px' }}>
      <button onClick={onBack} style={{ background: 'none', border: 'none', cursor: 'pointer', color: BRAND.grey, fontSize: 13, fontWeight: 700, letterSpacing: 1.5, textTransform: 'uppercase', marginBottom: 24 }}>← Back to Dashboard</button>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: 12, marginBottom: 20 }}>
        <div>
          <h1 style={{ fontFamily: "'Montserrat', sans-serif", fontSize: 28, color: BRAND.black, fontWeight: 800, margin: 0 }}>Jobs &amp; Tracking</h1>
          <p style={{ fontSize: 13, color: BRAND.grey, margin: '4px 0 0' }}>Create a job from a paid invoice. Customers follow it at /track with their order number (ON + invoice number).</p>
        </div>
        <button className="ll-btn ll-btn-outline ll-btn-sm" onClick={() => { navigator.clipboard?.writeText(`${window.location.origin}/track`); showToast('Tracking link copied'); }}>Copy tracking link</button>
      </div>

      {/* New job */}
      <div style={{ background: BRAND.tealLight, borderRadius: 14, padding: 18, marginBottom: 24 }}>
        <Label>New job: find the invoice</Label>
        <input style={inputStyle()} value={query} onChange={(e) => { setQuery(e.target.value); setPicked(null); }} placeholder="Invoice number or customer name, e.g. 42" />
        {matches.length > 0 && !picked && (
          <div style={{ background: BRAND.white, borderRadius: 10, marginTop: 8, overflow: 'hidden', border: `1px solid ${BRAND.greyLight}` }}>
            {matches.map((inv) => (
              <button key={inv.id} onClick={() => { setPicked(inv); setQuery(`Invoice #${inv.invoice_number}`); }} style={{ all: 'unset', boxSizing: 'border-box', width: '100%', display: 'flex', justifyContent: 'space-between', gap: 10, padding: '11px 14px', cursor: 'pointer', borderBottom: `1px solid ${BRAND.greyLight}` }}>
                <span style={{ fontSize: 14, fontWeight: 700 }}>#{inv.invoice_number}{inv.customer_name ? ` · ${inv.customer_name}` : ''} <span style={{ color: BRAND.grey, fontWeight: 500 }}>· {zar(inv.total)}</span></span>
                <span style={{ fontSize: 11, fontWeight: 800, textTransform: 'uppercase', color: jobbed.has(inv.invoice_number) ? BRAND.grey : inv.paid_at ? '#16a34a' : BRAND.red }}>{jobbed.has(inv.invoice_number) ? 'Has job' : inv.paid_at ? 'Paid' : 'Unpaid'}</span>
              </button>
            ))}
          </div>
        )}
        {picked && (
          <div style={{ marginTop: 12 }}>
            {!picked.paid_at && <p role="alert" style={{ color: BRAND.red, fontWeight: 700, fontSize: 13, margin: '0 0 8px' }}>This invoice is not marked as paid. Open /invoice and tap "Mark as paid", then come back.</p>}
            {picked.paid_at && jobbed.has(picked.invoice_number) && <p style={{ color: BRAND.grey, fontWeight: 700, fontSize: 13, margin: '0 0 8px' }}>This invoice already has a job.</p>}
            {picked.paid_at && !picked.customer_phone && !picked.customer_email && <p role="alert" style={{ color: BRAND.red, fontWeight: 700, fontSize: 13, margin: '0 0 8px' }}>This invoice has no customer phone or email. Edit it on /invoice first, customers need one to look up their order.</p>}
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              <input style={{ ...inputStyle(), flex: '1 1 160px', width: 'auto' }} value={reference} onChange={(e) => setReference(e.target.value)} placeholder="PO / project ref" />
              <input style={{ ...inputStyle(), flex: '2 1 220px', width: 'auto' }} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Job title (shown to customer)" />
              <button className="ll-btn ll-btn-sm" disabled={!canCreate || creating} onClick={create} style={{ opacity: canCreate && !creating ? 1 : 0.5 }}>{creating ? 'Creating…' : 'Create job'}</button>
            </div>
          </div>
        )}
      </div>

      <div style={{ display: 'flex', gap: 8, marginBottom: 14 }}>
        {[['active', 'In progress'], ['done', 'Delivered'], ['all', 'All']].map(([k, l]) => (
          <button key={k} onClick={() => setFilter(k)} style={{ padding: '8px 16px', borderRadius: 100, cursor: 'pointer', fontFamily: 'inherit', fontWeight: 700, fontSize: 13, border: `1px solid ${filter === k ? BRAND.teal : BRAND.greyLight}`, background: filter === k ? BRAND.tealLight : BRAND.white, color: filter === k ? BRAND.tealDark : BRAND.black }}>{l}</button>
        ))}
      </div>

      {error && <p role="alert" style={{ color: BRAND.red, fontWeight: 700, fontSize: 14 }}>{error}</p>}
      {!jobs && !error && <p style={{ color: BRAND.grey, textAlign: 'center', padding: 40 }}>Loading jobs…</p>}
      {jobs && !shown.length && <p style={{ color: BRAND.grey, textAlign: 'center', padding: 40 }}>No jobs here yet.</p>}
      {shown.map((j) => (
        <JobCard key={j.id} job={j} api={api} showToast={showToast} onDelete={() => remove(j)} onChange={(saved) => setJobs((prev) => prev.map((x) => (x.id === saved.id ? saved : x)))} />
      ))}
    </div>
  );
}
