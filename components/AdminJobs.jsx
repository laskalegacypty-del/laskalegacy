'use client';

import { Fragment, useCallback, useEffect, useMemo, useState } from 'react';
import { BRAND, inputStyle } from '@/components/websites/ui';
import * as db from '@/lib/supabase';
import {
  JOB_STAGES, QUICK_COMMENTS, DEFAULT_COURIER, stageLabel, overallStage, invoiceLabel, courierTrackUrl, itemLineTotal, zar,
} from '@/lib/jobs';

const fmtDate = (iso) => new Date(iso).toLocaleDateString('en-ZA', { day: 'numeric', month: 'short' });
const fmtDateTime = (iso) => new Date(iso).toLocaleString('en-ZA', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const todayISO = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const STAGE_COLOR = { received: BRAND.grey, in_progress: BRAND.purple, quality_check: '#d97706', ready: BRAND.teal, shipped: '#2563eb', delivered: '#16a34a' };

const cell = { padding: '10px 12px', borderBottom: `1px solid ${BRAND.greyLight}`, verticalAlign: 'middle', fontSize: 14 };
const head = { ...cell, fontSize: 11, fontWeight: 700, letterSpacing: 1, color: BRAND.grey, textTransform: 'uppercase', textAlign: 'left', background: BRAND.offWhite, position: 'sticky', top: 0 };
const compact = { ...inputStyle(), minHeight: 40, padding: '8px 10px', fontSize: 14 };

function Label({ children }) {
  return <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: 1, color: BRAND.grey, textTransform: 'uppercase', marginBottom: 4 }}>{children}</div>;
}

function StageSelect({ value, onChange, mixed }) {
  const c = STAGE_COLOR[value] || BRAND.grey;
  return (
    <div>
      <select value={value} onChange={(e) => onChange(e.target.value)} aria-label="Stage"
        style={{ ...compact, width: 'auto', minWidth: 150, fontWeight: 800, color: c, borderColor: `${c}66`, background: `${c}10` }}>
        {JOB_STAGES.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
      </select>
      {mixed && <div style={{ fontSize: 11, color: BRAND.grey, marginTop: 3 }}>Items differ, open to see</div>}
    </div>
  );
}

function JobRows({ job, customer, onSaved, onDelete, showToast, password }) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(job);
  const [saving, setSaving] = useState(false);
  const [comment, setComment] = useState('');
  const [uploading, setUploading] = useState(null);
  useEffect(() => setDraft(job), [job]);

  const dirty = JSON.stringify(draft) !== JSON.stringify(job);
  const stage = overallStage(draft.items);
  const mixed = new Set(draft.items.map((i) => i.status)).size > 1;
  const set = (patch) => setDraft((d) => ({ ...d, ...patch }));
  const setItem = (i, patch) => set({ items: draft.items.map((it, idx) => (idx === i ? { ...it, ...patch } : it)) });
  const setAllStages = (status) => set({
    items: draft.items.map((it) => ({ ...it, status })),
    ...(status === 'shipped' && !draft.shipped_at ? { shipped_at: todayISO() } : {}),
  });

  const postComment = (text) => {
    const t = String(text).trim();
    if (!t) return;
    set({ updates: [...(draft.updates || []), { at: new Date().toISOString(), text: t, kind: 'note' }] });
    setComment('');
  };
  const removeUpdate = (idx) => set({ updates: draft.updates.filter((_, i) => i !== idx) });

  async function uploadPhoto(i, file) {
    if (!file) return;
    if (!db.isImageFile(file)) { showToast('Choose an image file (JPG, PNG, WebP).'); return; }
    if (file.size > 8 * 1024 * 1024) { showToast('That photo is over 8 MB. Please use a smaller one.'); return; }
    setUploading(i);
    try { setItem(i, { image: await db.uploadImage('products', file) }); }
    catch (e) { showToast('Could not upload that photo.'); console.error(e); }
    setUploading(null);
  }

  async function save() {
    setSaving(true);
    try {
      let updates = draft.updates || [];
      const before = overallStage(job.items), after = overallStage(draft.items);
      if (before !== after) updates = [...updates, { at: new Date().toISOString(), text: stageLabel(after), kind: 'stage' }];
      const res = await fetch(`/api/websites/jobs/admin/${job.id}`, {
        method: 'PATCH',
        headers: { 'x-admin-password': password, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          reference: draft.reference, title: draft.title, items: draft.items, courier: draft.courier || DEFAULT_COURIER,
          waybill: draft.waybill, shipped_at: draft.shipped_at || '', customer_note: draft.customer_note, updates,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || 'Could not save.');
      onSaved(json.job);
      showToast(`${invoiceLabel(job.invoice_number)} saved`);
    } catch (e) { showToast(e.message); }
    setSaving(false);
  }

  const bg = dirty ? '#fffbeb' : BRAND.white;
  const total = draft.items.reduce((s, it) => s + itemLineTotal(it), 0);

  return (
    <Fragment>
      <tr style={{ background: bg }}>
        <td style={cell}>
          <div style={{ fontWeight: 800 }}>{invoiceLabel(job.invoice_number)}</div>
          <div style={{ fontSize: 12, color: BRAND.grey }}>{customer || '—'}</div>
          {dirty && <button className="ll-btn ll-btn-sm" disabled={saving} onClick={save} style={{ marginTop: 8 }}>{saving ? 'Saving…' : 'Save'}</button>}
        </td>
        <td style={cell}>
          <div style={{ fontWeight: 600 }}>{draft.title || <span style={{ color: BRAND.grey }}>No title</span>}</div>
          {draft.reference && <div style={{ fontSize: 12, color: BRAND.grey }}>Ref {draft.reference}</div>}
        </td>
        <td style={cell}>{draft.items.length} item{draft.items.length !== 1 ? 's' : ''}<div style={{ fontSize: 12, color: BRAND.grey }}>{zar(total)}</div></td>
        <td style={cell}><StageSelect value={stage} mixed={mixed} onChange={setAllStages} /></td>
        <td style={cell}><input style={{ ...compact, minWidth: 150 }} value={draft.waybill} onChange={(e) => set({ waybill: e.target.value })} placeholder="Waybill" aria-label="Waybill number" /></td>
        <td style={{ ...cell, fontSize: 12, color: BRAND.grey, whiteSpace: 'nowrap' }}>{fmtDate(job.updated_at)}</td>
        <td style={{ ...cell, whiteSpace: 'nowrap', textAlign: 'right' }}>
          <button className="ll-btn ll-btn-outline ll-btn-sm" onClick={() => setOpen(!open)} aria-expanded={open}>{open ? 'Close' : 'Details'}</button>
        </td>
      </tr>

      {open && (
        <tr style={{ background: bg }}>
          <td colSpan={7} style={{ ...cell, padding: '4px 18px 22px' }}>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', margin: '10px 0 16px' }}>
              <div style={{ flex: '1 1 160px' }}><Label>PO / project ref</Label><input style={compact} value={draft.reference} onChange={(e) => set({ reference: e.target.value })} /></div>
              <div style={{ flex: '2 1 240px' }}><Label>Job title</Label><input style={compact} value={draft.title} onChange={(e) => set({ title: e.target.value })} placeholder="Shown to the customer" /></div>
            </div>

            <Label>Products</Label>
            {draft.items.map((it, i) => (
              <div key={i} style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap', padding: '10px 0', borderBottom: `1px solid ${BRAND.greyLight}` }}>
                <div style={{ position: 'relative', flexShrink: 0 }}>
                  {it.image
                    ? <img src={it.image} alt="" style={{ width: 56, height: 56, objectFit: 'cover', borderRadius: 8 }} />
                    : <div style={{ width: 56, height: 56, borderRadius: 8, border: `1px dashed ${BRAND.greyLight}`, background: BRAND.offWhite }} />}
                </div>
                <div style={{ flex: '1 1 200px', minWidth: 0 }}>
                  <div style={{ fontWeight: 700, overflowWrap: 'anywhere' }}>{it.quantity} × {it.name}</div>
                  <div style={{ fontSize: 12, color: BRAND.grey }}>
                    {zar(itemLineTotal(it))} ·{' '}
                    <label style={{ color: BRAND.teal, fontWeight: 700, cursor: 'pointer' }}>
                      {uploading === i ? 'Uploading…' : it.image ? 'Change photo' : 'Add photo'}
                      <input type="file" accept="image/*" style={{ display: 'none' }} onChange={(e) => { uploadPhoto(i, e.target.files?.[0]); e.target.value = ''; }} />
                    </label>
                    {it.image && <button onClick={() => setItem(i, { image: '' })} style={{ background: 'none', border: 'none', color: BRAND.red, fontWeight: 700, fontSize: 12, cursor: 'pointer', marginLeft: 8 }}>Remove</button>}
                  </div>
                </div>
                <select value={it.status} onChange={(e) => setItem(i, { status: e.target.value })} style={{ ...compact, width: 'auto' }} aria-label={`Stage for ${it.name}`}>
                  {JOB_STAGES.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
                </select>
                <input style={{ ...compact, flex: '2 1 220px' }} value={it.comment || ''} onChange={(e) => setItem(i, { comment: e.target.value })} placeholder="Comment on this item (customer sees it)" maxLength={300} />
              </div>
            ))}

            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', margin: '18px 0 12px' }}>
              <div style={{ flex: '1 1 140px' }}><Label>Courier</Label><input style={compact} value={draft.courier} onChange={(e) => set({ courier: e.target.value })} /></div>
              <div style={{ flex: '1 1 150px' }}><Label>Date shipped</Label><input type="date" style={compact} value={draft.shipped_at || ''} onChange={(e) => set({ shipped_at: e.target.value })} /></div>
            </div>
            <Label>Message to customer (shown under the progress bar)</Label>
            <textarea rows={2} style={{ ...inputStyle(), resize: 'vertical' }} value={draft.customer_note} onChange={(e) => set({ customer_note: e.target.value })} placeholder="e.g. Waiting on the leather, expect it Friday" />

            <div style={{ marginTop: 18 }}>
              <Label>Progress updates (customer sees these as a timeline)</Label>
              <div style={{ display: 'flex', gap: 8 }}>
                <input style={{ ...compact, flex: 1 }} value={comment} onChange={(e) => setComment(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); postComment(comment); } }} placeholder="Type your own update, e.g. Dyeing the leather today" maxLength={500} />
                <button className="ll-btn ll-btn-sm" onClick={() => postComment(comment)} disabled={!comment.trim()} style={{ opacity: comment.trim() ? 1 : 0.5 }}>Add update</button>
              </div>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 8 }}>
                {QUICK_COMMENTS.map((q) => (
                  <button key={q} onClick={() => postComment(q)} style={{ padding: '5px 12px', borderRadius: 100, border: `1px solid ${BRAND.greyLight}`, background: BRAND.white, fontSize: 12, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit' }}>+ {q}</button>
                ))}
              </div>
              <ul style={{ listStyle: 'none', margin: '12px 0 0', padding: 0 }}>
                {[...(draft.updates || [])].map((u, idx) => ({ u, idx })).reverse().map(({ u, idx }) => (
                  <li key={idx} style={{ display: 'flex', gap: 10, alignItems: 'center', padding: '7px 0', borderTop: `1px solid ${BRAND.greyLight}`, fontSize: 13 }}>
                    <span style={{ color: BRAND.grey, whiteSpace: 'nowrap', width: 110, flexShrink: 0 }}>{fmtDateTime(u.at)}</span>
                    <span style={{ flex: 1, overflowWrap: 'anywhere', fontWeight: u.kind === 'stage' ? 700 : 500 }}>{u.kind === 'stage' ? `Stage: ${u.text}` : u.text}</span>
                    <button onClick={() => removeUpdate(idx)} aria-label="Remove update" style={{ background: 'none', border: 'none', color: BRAND.red, cursor: 'pointer', fontSize: 16 }}>✕</button>
                  </li>
                ))}
              </ul>
            </div>

            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 18, alignItems: 'center' }}>
              <button className="ll-btn ll-btn-sm" disabled={!dirty || saving} onClick={save} style={{ opacity: dirty && !saving ? 1 : 0.5 }}>{saving ? 'Saving…' : dirty ? 'Save changes' : 'Saved'}</button>
              <button className="ll-btn ll-btn-outline ll-btn-sm" onClick={() => navigator.clipboard?.writeText(String(job.invoice_number)).then(() => showToast('Invoice number copied'))}>Copy invoice number</button>
              {draft.waybill && <a className="ll-btn ll-btn-outline ll-btn-sm" href={courierTrackUrl(draft.waybill)} target="_blank" rel="noreferrer">Test tracking link</a>}
              <span style={{ flex: 1 }} />
              <button onClick={onDelete} style={{ background: 'none', border: 'none', color: BRAND.red, fontWeight: 700, fontSize: 13, cursor: 'pointer' }}>Delete job</button>
            </div>
          </td>
        </tr>
      )}
    </Fragment>
  );
}

// Screen 2 of 2: every job in one table. Change the stage or waybill right in the row.
export default function AdminJobs({ password, onBack, onGoToAdd, showToast }) {
  const [jobs, setJobs] = useState(null);
  const [invoices, setInvoices] = useState([]);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState('active');
  const [search, setSearch] = useState('');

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

  const customerOf = useMemo(() => {
    const m = new Map(invoices.map((i) => [i.invoice_number, i.customer_name]));
    return (n) => m.get(n) || '';
  }, [invoices]);

  async function remove(job) {
    if (!confirm(`Delete the job for ${invoiceLabel(job.invoice_number)}? The customer will no longer be able to track it. The invoice stays.`)) return;
    try {
      await api(`/api/websites/jobs/admin/${job.id}`, { method: 'DELETE' });
      setJobs((prev) => prev.filter((j) => j.id !== job.id));
      showToast('Job deleted');
    } catch (e) { showToast(e.message); }
  }

  const q = search.trim().toLowerCase().replace(/^(inv(oice)?|on)?[\s#:.-]*/, '');
  const shown = (jobs || []).filter((j) => {
    const done = overallStage(j.items) === 'delivered';
    if (filter === 'active' && done) return false;
    if (filter === 'done' && !done) return false;
    if (!q) return true;
    return String(j.invoice_number).includes(q) || customerOf(j.invoice_number).toLowerCase().includes(q) || (j.title || '').toLowerCase().includes(q) || (j.reference || '').toLowerCase().includes(q) || (j.waybill || '').toLowerCase().includes(q);
  });
  const counts = { active: (jobs || []).filter((j) => overallStage(j.items) !== 'delivered').length, done: (jobs || []).filter((j) => overallStage(j.items) === 'delivered').length };

  return (
    <div className="fade-in" style={{ maxWidth: 1100, margin: '0 auto', padding: '48px 24px' }}>
      <button onClick={onBack} style={{ background: 'none', border: 'none', cursor: 'pointer', color: BRAND.grey, fontSize: 13, fontWeight: 700, letterSpacing: 1.5, textTransform: 'uppercase', marginBottom: 24 }}>← Back to Dashboard</button>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: 12, marginBottom: 20 }}>
        <div>
          <h1 style={{ fontFamily: "'Montserrat', sans-serif", fontSize: 28, color: BRAND.black, fontWeight: 800, margin: 0 }}>Update Progress</h1>
          <p style={{ fontSize: 13, color: BRAND.grey, margin: '4px 0 0' }}>Change a job's stage or waybill right in the table. Open Details for per-product progress, photos and comments. Customers track at /track with their invoice number.</p>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button className="ll-btn ll-btn-outline ll-btn-sm" onClick={() => { navigator.clipboard?.writeText(`${window.location.origin}/track`); showToast('Tracking link copied'); }}>Copy tracking link</button>
          <button className="ll-btn ll-btn-sm" onClick={onGoToAdd}>+ Add job</button>
        </div>
      </div>

      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 14, alignItems: 'center' }}>
        {[['active', `In progress (${counts.active})`], ['done', `Delivered (${counts.done})`], ['all', 'All']].map(([k, l]) => (
          <button key={k} onClick={() => setFilter(k)} style={{ padding: '8px 16px', borderRadius: 100, cursor: 'pointer', fontFamily: 'inherit', fontWeight: 700, fontSize: 13, border: `1px solid ${filter === k ? BRAND.teal : BRAND.greyLight}`, background: filter === k ? BRAND.tealLight : BRAND.white, color: filter === k ? BRAND.tealDark : BRAND.black }}>{l}</button>
        ))}
        <input style={{ ...compact, flex: '1 1 200px', maxWidth: 320, marginLeft: 'auto' }} value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search invoice, customer, waybill…" aria-label="Search jobs" />
      </div>

      {error && <p role="alert" style={{ color: BRAND.red, fontWeight: 700, fontSize: 14 }}>{error}</p>}
      {!jobs && !error && <p style={{ color: BRAND.grey, textAlign: 'center', padding: 40 }}>Loading jobs…</p>}
      {jobs && !shown.length && <p style={{ color: BRAND.grey, textAlign: 'center', padding: 40 }}>No jobs here yet. Use "Add job" to create one from a paid invoice.</p>}
      {jobs && shown.length > 0 && (
        <div style={{ overflowX: 'auto', border: `1px solid ${BRAND.greyLight}`, borderRadius: 14, background: BRAND.white }}>
          <table style={{ width: '100%', minWidth: 880, borderCollapse: 'collapse' }}>
            <thead>
              <tr>{['Invoice', 'Job', 'Items', 'Stage', 'Waybill', 'Updated', ''].map((h) => <th key={h} style={head}>{h}</th>)}</tr>
            </thead>
            <tbody>
              {shown.map((j) => (
                <JobRows key={j.id} job={j} customer={customerOf(j.invoice_number)} password={password} showToast={showToast}
                  onDelete={() => remove(j)} onSaved={(saved) => setJobs((prev) => prev.map((x) => (x.id === saved.id ? saved : x)))} />
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
