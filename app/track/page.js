'use client';

import { useEffect, useState } from 'react';
import { JOB_STAGES, STAGE_KEYS, stageLabel, overallStage, courierTrackUrl } from '@/lib/jobs';

const BRAND = {
  teal: '#0097b2', purple: '#5e17eb', black: '#000', white: '#fff', offWhite: '#f7f8fa',
  tealDark: '#007a91', tealLight: '#e6f6f9', grey: '#6b7280', greyLight: '#e5e7eb', red: '#dc2626',
};

const fmtDate = (iso) => new Date(iso).toLocaleDateString('en-ZA', { day: 'numeric', month: 'long', year: 'numeric' });

function CopyButton({ value, label }) {
  const [done, setDone] = useState(false);
  const copy = async () => {
    try { await navigator.clipboard.writeText(value); } catch { window.prompt(`Copy ${label}:`, value); return; }
    setDone(true);
    setTimeout(() => setDone(false), 1800);
  };
  return (
    <button onClick={copy} style={{ padding: '10px 20px', borderRadius: 100, border: 'none', background: done ? BRAND.teal : BRAND.tealLight, color: done ? '#fff' : BRAND.tealDark, fontWeight: 800, fontSize: 14, cursor: 'pointer', fontFamily: 'inherit' }}>
      {done ? 'Copied' : 'Copy'}
    </button>
  );
}

function Progress({ stage }) {
  const at = STAGE_KEYS.indexOf(stage);
  return (
    <ol style={{ listStyle: 'none', margin: '18px 0 0', padding: 0, display: 'flex', flexDirection: 'column', gap: 0 }}>
      {JOB_STAGES.map((s, i) => {
        const done = i <= at;
        return (
          <li key={s.key} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '7px 0' }}>
            <span style={{ width: 22, height: 22, borderRadius: '50%', flexShrink: 0, display: 'grid', placeItems: 'center', fontSize: 12, fontWeight: 800, background: done ? BRAND.teal : BRAND.greyLight, color: done ? '#fff' : BRAND.grey, outline: i === at ? `3px solid ${BRAND.tealLight}` : 'none' }}>{done ? '✓' : ''}</span>
            <span style={{ fontSize: 14, fontWeight: i === at ? 800 : 500, color: done ? BRAND.black : BRAND.grey }}>{s.label}</span>
          </li>
        );
      })}
    </ol>
  );
}

export default function TrackPage() {
  const [order, setOrder] = useState('');
  const [contact, setContact] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);

  useEffect(() => {
    const o = new URLSearchParams(window.location.search).get('order');
    if (o) setOrder(o.slice(0, 20));
  }, []);

  async function lookup(e) {
    e?.preventDefault();
    if (busy) return;
    setBusy(true); setError(''); setResult(null);
    try {
      const res = await fetch('/api/websites/jobs/track', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ order, contact }) });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) setError(json.error || 'Something went wrong. Please try again.');
      else setResult(json.order);
    } catch { setError('Could not reach the server. Please check your connection and try again.'); }
    setBusy(false);
  }

  const input = { width: '100%', boxSizing: 'border-box', padding: '14px 16px', minHeight: 50, borderRadius: 10, border: `1.5px solid ${BRAND.greyLight}`, fontSize: 16, fontFamily: 'inherit', background: '#fff' };
  const card = { background: '#fff', border: '1px solid rgba(0,0,0,.06)', borderRadius: 12, padding: 24 };
  const eyebrow = (color) => ({ fontSize: 11, letterSpacing: 4, textTransform: 'uppercase', fontWeight: 700, color });

  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', background: BRAND.offWhite, color: BRAND.black, fontFamily: "'Inter', sans-serif" }}>
      <header style={{ background: BRAND.black, padding: '0 24px', height: 68, display: 'flex', alignItems: 'center', gap: 12 }}>
        <img src="/logo-white.png" alt="Laska Legacy" style={{ height: 38 }} />
        <div>
          <div style={{ fontFamily: "'Montserrat', sans-serif", fontSize: 17, fontWeight: 800, color: '#fff', letterSpacing: 1, lineHeight: 1 }}>LASKA LEGACY</div>
          <div style={{ fontSize: 9, letterSpacing: 3, textTransform: 'uppercase', color: BRAND.teal, marginTop: 2, fontWeight: 600 }}>Leather &amp; Canvas</div>
        </div>
      </header>

      <main style={{ flex: 1, width: '100%', maxWidth: 600, margin: '0 auto', padding: '40px 16px', boxSizing: 'border-box', display: 'flex', flexDirection: 'column', gap: 20 }}>
        <div>
          <div style={eyebrow(BRAND.teal)}>Order tracking</div>
          <h1 style={{ fontFamily: "'Montserrat', sans-serif", fontSize: 30, fontWeight: 900, margin: '8px 0 6px' }}>Where is my order?</h1>
          <p style={{ margin: 0, color: BRAND.grey, fontSize: 15, lineHeight: 1.5 }}>Enter the order number from your invoice (for example ON42) and the phone number or email address on it.</p>
        </div>

        <form onSubmit={lookup} style={{ ...card, display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div>
            <label htmlFor="trk-order" style={{ display: 'block', fontSize: 14, fontWeight: 700, marginBottom: 6 }}>Order number</label>
            <input id="trk-order" style={input} value={order} onChange={(e) => setOrder(e.target.value)} placeholder="ON42" autoCapitalize="characters" autoComplete="off" required />
          </div>
          <div>
            <label htmlFor="trk-contact" style={{ display: 'block', fontSize: 14, fontWeight: 700, marginBottom: 6 }}>Phone number or email on the invoice</label>
            <input id="trk-contact" style={input} value={contact} onChange={(e) => setContact(e.target.value)} placeholder="072 123 4567 or you@example.com" autoComplete="off" required />
          </div>
          {error && <p role="alert" style={{ margin: 0, color: BRAND.red, fontWeight: 700, fontSize: 14, lineHeight: 1.45 }}>{error}</p>}
          <button type="submit" disabled={busy} style={{ padding: '16px 24px', borderRadius: 100, border: 'none', background: BRAND.teal, color: '#fff', fontSize: 15, fontWeight: 700, cursor: busy ? 'progress' : 'pointer', fontFamily: 'inherit', opacity: busy ? 0.8 : 1 }}>
            {busy ? 'Looking…' : 'Track my order'}
          </button>
        </form>

        {result && (() => {
          const stage = overallStage(result.items);
          const hasWaybill = Boolean(result.waybill);
          return (
            <>
              <section style={card} aria-live="polite">
                <div style={eyebrow(BRAND.purple)}>{result.number}{result.reference ? ` · Ref ${result.reference}` : ''}</div>
                <h2 style={{ fontFamily: "'Montserrat', sans-serif", fontSize: 22, fontWeight: 800, margin: '8px 0 0' }}>{result.title || 'Your order'}</h2>
                {result.customer_name && <p style={{ margin: '4px 0 0', color: BRAND.grey, fontSize: 14 }}>For {result.customer_name}</p>}
                <div style={{ display: 'inline-block', marginTop: 14, background: BRAND.tealLight, color: BRAND.tealDark, fontWeight: 800, fontSize: 13, padding: '6px 16px', borderRadius: 100 }}>{stageLabel(stage)}</div>
                {result.note && <p style={{ margin: '16px 0 0', fontSize: 14, lineHeight: 1.55, background: BRAND.offWhite, borderRadius: 8, padding: '12px 14px', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{result.note}</p>}
                <Progress stage={stage} />
                <p style={{ margin: '14px 0 0', fontSize: 12, color: BRAND.grey }}>Last updated {fmtDate(result.updated_at)}</p>
              </section>

              <section style={card}>
                <div style={eyebrow(BRAND.teal)}>Items</div>
                <ul style={{ listStyle: 'none', margin: '10px 0 0', padding: 0 }}>
                  {result.items.map((it, i) => (
                    <li key={i} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, padding: '12px 0', borderTop: i ? `1px solid ${BRAND.greyLight}` : 'none' }}>
                      <span style={{ fontSize: 15, fontWeight: 600, overflowWrap: 'anywhere' }}>{it.quantity} × {it.name}</span>
                      <span style={{ fontSize: 12, fontWeight: 800, color: BRAND.tealDark, background: BRAND.tealLight, padding: '4px 12px', borderRadius: 100, whiteSpace: 'nowrap' }}>{stageLabel(it.status)}</span>
                    </li>
                  ))}
                </ul>
              </section>

              <section style={card}>
                <div style={eyebrow(BRAND.purple)}>Delivery</div>
                {hasWaybill ? (
                  <>
                    <p style={{ margin: '10px 0 14px', color: BRAND.grey, fontSize: 14, lineHeight: 1.5 }}>
                      Sent with {result.courier || 'the courier'}{result.shipped_at ? ` on ${fmtDate(result.shipped_at)}` : ''}. Copy the waybill number and paste it on the courier's tracking page.
                    </p>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, padding: '14px 16px', borderRadius: 10, border: `1px solid ${BRAND.greyLight}` }}>
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontSize: 10, letterSpacing: 2, textTransform: 'uppercase', color: BRAND.grey, fontWeight: 700 }}>Waybill number</div>
                        <div style={{ fontSize: 20, fontWeight: 800, fontVariantNumeric: 'tabular-nums', overflowWrap: 'anywhere' }}>{result.waybill}</div>
                      </div>
                      <CopyButton value={result.waybill} label="waybill number" />
                    </div>
                    <a href={courierTrackUrl(result.waybill)} target="_blank" rel="noreferrer" style={{ display: 'block', textAlign: 'center', marginTop: 12, padding: '14px 20px', borderRadius: 100, background: BRAND.black, color: '#fff', fontWeight: 700, fontSize: 15, textDecoration: 'none' }}>
                      Track on The Courier Guy
                    </a>
                  </>
                ) : (
                  <p style={{ margin: '10px 0 0', color: BRAND.grey, fontSize: 14, lineHeight: 1.5 }}>Your waybill number will appear here as soon as your order is handed to the courier.</p>
                )}
              </section>
            </>
          );
        })()}

        <p style={{ textAlign: 'center', color: BRAND.grey, fontSize: 13, margin: '8px 0 0' }}>Questions? WhatsApp 072 585 8288 or email laskalegacy@gmail.com</p>
      </main>
    </div>
  );
}
