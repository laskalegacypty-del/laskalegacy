'use client';

import { useEffect, useRef, useState } from 'react';
import { JOB_STAGES, STAGE_KEYS, STAGE_MESSAGES, stageLabel, overallStage, courierTrackUrl, invoiceLabel, zar } from '@/lib/jobs';

const BRAND = {
  teal: '#0097b2', purple: '#5e17eb', black: '#000', white: '#fff', offWhite: '#f7f8fa',
  tealDark: '#007a91', tealLight: '#e6f6f9', purpleLight: '#f0e8fd', grey: '#6b7280', greyLight: '#e5e7eb', red: '#dc2626',
};

const fmtDate = (iso) => new Date(iso).toLocaleDateString('en-ZA', { day: 'numeric', month: 'long', year: 'numeric' });
const fmtDateTime = (iso) => new Date(iso).toLocaleString('en-ZA', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

// ─── Horse on a path ───
// The path is a gentle winding trail. Markers sit at equal distances along it, and the horse
// gallops from the start to the current stage when the page opens.

const VB_W = 720;
const VB_H = 170;
const PATH_D = 'M 34 128 C 120 28, 215 28, 290 92 S 450 160, 540 88 S 650 38, 688 56';
const STEPS = STAGE_KEYS.length - 1;

function HorseTrack({ stageIndex }) {
  const pathRef = useRef(null);
  const doneRef = useRef(null);
  const horseRef = useRef(null);
  const [pts, setPts] = useState(null);

  useEffect(() => {
    const path = pathRef.current, done = doneRef.current, horse = horseRef.current;
    if (!path || !done || !horse) return undefined;
    const len = path.getTotalLength();
    setPts(STAGE_KEYS.map((_, i) => { const p = path.getPointAtLength((len * i) / STEPS); return { x: p.x, y: p.y }; }));

    const place = (frac) => {
      const f = Math.min(1, Math.max(0, frac));
      const p = path.getPointAtLength(len * f);
      const a = path.getPointAtLength(len * Math.max(0, f - 0.015));
      const b = path.getPointAtLength(len * Math.min(1, f + 0.015));
      const tilt = Math.max(-18, Math.min(18, (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI)) * 0.6;
      horse.style.left = `${(p.x / VB_W) * 100}%`;
      horse.style.top = `${(p.y / VB_H) * 100}%`;
      horse.style.transform = `translate(-50%, -80%) rotate(${tilt}deg) scaleX(-1)`;
      done.style.strokeDasharray = `${len * f} ${len * 2}`;
      done.style.opacity = f > 0 ? 1 : 0;
    };

    const target = stageIndex / STEPS;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) { place(target); return undefined; }

    place(0);
    let raf;
    const start = performance.now();
    const duration = 500 + 650 * stageIndex;
    const tick = (now) => {
      const t = Math.min(1, (now - start) / duration);
      place(target * (1 - Math.pow(1 - t, 3)));
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    const kick = setTimeout(() => { raf = requestAnimationFrame(tick); }, 350);
    return () => { clearTimeout(kick); cancelAnimationFrame(raf); };
  }, [stageIndex]);

  return (
    <div className="tk-track" role="img" aria-label={`Progress: step ${stageIndex + 1} of ${STAGE_KEYS.length}, ${stageLabel(STAGE_KEYS[stageIndex])}`}>
      <div className="tk-stage">
        <svg viewBox={`0 0 ${VB_W} ${VB_H}`} preserveAspectRatio="none" aria-hidden="true">
          <defs>
            <linearGradient id="tk-grad" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0" stopColor="#3dd9c4" />
              <stop offset="1" stopColor="#0097b2" />
            </linearGradient>
          </defs>
          <path ref={pathRef} d={PATH_D} fill="none" stroke="rgba(255,255,255,.22)" strokeWidth="5" strokeLinecap="round" strokeDasharray="1 13" vectorEffect="non-scaling-stroke" />
          <path ref={doneRef} d={PATH_D} fill="none" stroke="url(#tk-grad)" strokeWidth="6" strokeLinecap="round" vectorEffect="non-scaling-stroke" style={{ opacity: 0 }} />
        </svg>
        {pts && pts.map((p, i) => (
          <span key={i} className={`tk-dot ${i < stageIndex ? 'done' : i === stageIndex ? 'cur' : ''}`} style={{ left: `${(p.x / VB_W) * 100}%`, top: `${(p.y / VB_H) * 100}%` }}>
            {i < stageIndex ? '✓' : ''}
          </span>
        ))}
        <img ref={horseRef} className="tk-horse" src="/horse-gallop.gif" alt="" width="120" height="84" style={{ left: '4.7%', top: '75%' }} />
      </div>
      <div className="tk-labels" aria-hidden="true">
        {pts && JOB_STAGES.map((s, i) => (
          <span key={s.key} className={`tk-lab ${i === stageIndex ? 'cur' : ''} ${i < stageIndex ? 'done' : ''}`} style={{ left: `${(pts[i].x / VB_W) * 100}%` }}>{s.short}</span>
        ))}
      </div>
    </div>
  );
}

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

function ItemImage({ src, size = 76 }) {
  const [failed, setFailed] = useState(false);
  const box = { width: size, height: size, borderRadius: 10, flexShrink: 0, background: BRAND.offWhite, border: `1px solid ${BRAND.greyLight}`, overflow: 'hidden', display: 'grid', placeItems: 'center' };
  return (
    <div style={box}>
      {src && !failed
        ? <img src={src} alt="" loading="lazy" onError={() => setFailed(true)} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
        : <img src="/logo-icon.png" alt="" style={{ width: '46%', opacity: 0.35 }} />}
    </div>
  );
}

export default function TrackPage() {
  const [invoice, setInvoice] = useState('');
  const [contact, setContact] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [order, setOrder] = useState(null);

  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const n = q.get('invoice') || q.get('order');
    if (n) setInvoice(n.slice(0, 20));
  }, []);

  async function lookup(e) {
    e?.preventDefault();
    if (busy) return;
    setBusy(true); setError('');
    try {
      const res = await fetch('/api/websites/jobs/track', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ invoice, contact }) });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) { setError(json.error || 'Something went wrong. Please try again.'); setOrder(null); }
      else { setOrder(json.order); window.scrollTo?.({ top: 0 }); }
    } catch { setError('Could not reach the server. Please check your connection and try again.'); }
    setBusy(false);
  }

  const input = { width: '100%', boxSizing: 'border-box', padding: '14px 16px', minHeight: 50, borderRadius: 10, border: `1.5px solid ${BRAND.greyLight}`, fontSize: 16, fontFamily: 'inherit', background: '#fff' };
  const card = { background: '#fff', border: '1px solid rgba(0,0,0,.06)', borderRadius: 14, padding: 24 };
  const eyebrow = (color) => ({ fontSize: 11, letterSpacing: 4, textTransform: 'uppercase', fontWeight: 700, color });

  const stage = order ? overallStage(order.items) : 'received';
  const stageIndex = STAGE_KEYS.indexOf(stage);
  const saved = order ? order.items.reduce((s, it) => s + it.quantity * it.price - it.line_total, 0) : 0;
  const mixed = order ? new Set(order.items.map((i) => i.status)).size > 1 : false;

  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', background: BRAND.offWhite, color: BRAND.black, fontFamily: "'Inter', sans-serif" }}>
      <style dangerouslySetInnerHTML={{ __html: css }} />
      <header style={{ background: BRAND.black, padding: '0 24px', height: 68, display: 'flex', alignItems: 'center', gap: 12 }}>
        <img src="/logo-white.png" alt="Laska Legacy" style={{ height: 38 }} />
        <div>
          <div style={{ fontFamily: "'Montserrat', sans-serif", fontSize: 17, fontWeight: 800, color: '#fff', letterSpacing: 1, lineHeight: 1 }}>LASKA LEGACY</div>
          <div style={{ fontSize: 9, letterSpacing: 3, textTransform: 'uppercase', color: BRAND.teal, marginTop: 2, fontWeight: 600 }}>Leather &amp; Canvas</div>
        </div>
      </header>

      <main style={{ flex: 1, width: '100%', maxWidth: 680, margin: '0 auto', padding: '32px 16px 40px', boxSizing: 'border-box', display: 'flex', flexDirection: 'column', gap: 20 }}>
        {!order && (
          <>
            <div>
              <div style={eyebrow(BRAND.teal)}>Order tracking</div>
              <h1 style={{ fontFamily: "'Montserrat', sans-serif", fontSize: 30, fontWeight: 900, margin: '8px 0 6px' }}>Where is my order?</h1>
              <p style={{ margin: 0, color: BRAND.grey, fontSize: 15, lineHeight: 1.5 }}>Enter the invoice number from your invoice and the phone number or email address on it.</p>
            </div>
            <form onSubmit={lookup} style={{ ...card, display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div>
                <label htmlFor="trk-invoice" style={{ display: 'block', fontSize: 14, fontWeight: 700, marginBottom: 6 }}>Invoice number</label>
                <input id="trk-invoice" style={input} value={invoice} onChange={(e) => setInvoice(e.target.value)} placeholder="e.g. 42" inputMode="numeric" autoComplete="off" required />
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
          </>
        )}

        {order && (
          <>
            {/* Progress hero */}
            <section className="tk-hero" aria-live="polite">
              <div className="tk-hero-top">
                <span style={eyebrow(BRAND.teal)}>{invoiceLabel(order.invoice_number)}{order.reference ? ` · Ref ${order.reference}` : ''}</span>
                <button onClick={() => { setOrder(null); setContact(''); }} className="tk-link">Look up another order</button>
              </div>
              <h1 className="tk-hero-title">{order.title || 'Your order'}</h1>
              {order.customer_name && <p className="tk-hero-for">For {order.customer_name}</p>}

              <HorseTrack key={order.invoice_number + stage} stageIndex={stageIndex} />

              <div className="tk-status">
                <div className="tk-step">Step {stageIndex + 1} of {STAGE_KEYS.length}</div>
                <div className="tk-stage-name">{stageLabel(stage)}</div>
                <p className="tk-msg">{STAGE_MESSAGES[stage]}{mixed && stage !== 'delivered' ? ' Some items are further along than others, see below.' : ''}</p>
                {order.note && <p className="tk-note">{order.note}</p>}
                <p className="tk-upd">Last updated {fmtDate(order.updated_at)}</p>
              </div>
            </section>

            {/* Items */}
            <section style={card}>
              <div style={eyebrow(BRAND.purple)}>Your order</div>
              <ul style={{ listStyle: 'none', margin: '12px 0 0', padding: 0 }}>
                {order.items.map((it, i) => (
                  <li key={i} style={{ display: 'flex', gap: 14, padding: '16px 0', borderTop: i ? `1px solid ${BRAND.greyLight}` : 'none' }}>
                    <ItemImage src={it.image} />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, alignItems: 'flex-start' }}>
                        <div style={{ fontFamily: "'Montserrat', sans-serif", fontSize: 16, fontWeight: 700, overflowWrap: 'anywhere' }}>{it.name}</div>
                        <div style={{ fontWeight: 800, fontSize: 16, whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>{zar(it.line_total)}</div>
                      </div>
                      <div style={{ fontSize: 13, color: BRAND.grey, marginTop: 3 }}>
                        Qty {it.quantity} × {zar(it.price)}
                        {Number(it.discount) > 0 && <span style={{ marginLeft: 8, background: BRAND.purpleLight, color: BRAND.purple, fontSize: 11, fontWeight: 700, padding: '2px 9px', borderRadius: 100 }}>{it.discount}% off</span>}
                      </div>
                      <div style={{ marginTop: 8 }}>
                        <span style={{ fontSize: 12, fontWeight: 800, color: BRAND.tealDark, background: BRAND.tealLight, padding: '4px 12px', borderRadius: 100, whiteSpace: 'nowrap' }}>{stageLabel(it.status)}</span>
                      </div>
                      {it.comment && <p style={{ margin: '8px 0 0', fontSize: 13.5, lineHeight: 1.5, color: '#374151', overflowWrap: 'anywhere' }}>{it.comment}</p>}
                    </div>
                  </li>
                ))}
              </ul>
              <div style={{ marginTop: 6, padding: '16px 18px', background: BRAND.tealLight, borderRadius: 10 }}>
                {saved > 0.004 && <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, color: BRAND.tealDark, marginBottom: 6 }}><span>You saved</span><span style={{ fontWeight: 700 }}>{zar(saved)}</span></div>}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', fontFamily: "'Montserrat', sans-serif", color: BRAND.tealDark }}>
                  <span style={{ fontWeight: 700, fontSize: 14 }}>Order total <span style={{ fontWeight: 500, fontSize: 12 }}>· {order.items.reduce((s, it) => s + it.quantity, 0)} item{order.items.reduce((s, it) => s + it.quantity, 0) !== 1 ? 's' : ''}</span></span>
                  <span style={{ fontWeight: 800, fontSize: 22 }}>{zar(order.total)}</span>
                </div>
              </div>
              <p style={{ margin: '12px 0 0', fontSize: 12, color: BRAND.grey }}>Invoice dated {fmtDate(order.invoice_date)}</p>
            </section>

            {/* Delivery */}
            <section style={card}>
              <div style={eyebrow(BRAND.teal)}>Delivery</div>
              {order.waybill ? (
                <>
                  <p style={{ margin: '10px 0 14px', color: BRAND.grey, fontSize: 14, lineHeight: 1.5 }}>
                    Sent with {order.courier || 'the courier'}{order.shipped_at ? ` on ${fmtDate(order.shipped_at)}` : ''}. Copy the waybill number and paste it on the courier's tracking page.
                  </p>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, padding: '14px 16px', borderRadius: 10, border: `1px solid ${BRAND.greyLight}` }}>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: 10, letterSpacing: 2, textTransform: 'uppercase', color: BRAND.grey, fontWeight: 700 }}>Waybill number</div>
                      <div style={{ fontSize: 20, fontWeight: 800, fontVariantNumeric: 'tabular-nums', overflowWrap: 'anywhere' }}>{order.waybill}</div>
                    </div>
                    <CopyButton value={order.waybill} label="waybill number" />
                  </div>
                  <a href={courierTrackUrl(order.waybill)} target="_blank" rel="noreferrer" style={{ display: 'block', textAlign: 'center', marginTop: 12, padding: '14px 20px', borderRadius: 100, background: BRAND.black, color: '#fff', fontWeight: 700, fontSize: 15, textDecoration: 'none' }}>
                    Track on The Courier Guy
                  </a>
                </>
              ) : (
                <p style={{ margin: '10px 0 0', color: BRAND.grey, fontSize: 14, lineHeight: 1.5 }}>Your waybill number will appear here as soon as your order is handed to the courier.</p>
              )}
            </section>

            {/* Timeline */}
            {order.updates.length > 0 && (
              <section style={card}>
                <div style={eyebrow(BRAND.purple)}>Progress updates</div>
                <ol className="tk-tl">
                  {order.updates.map((u, i) => (
                    <li key={i} className={u.kind === 'stage' ? 'stage' : ''}>
                      <div className="tk-tl-text">{u.text}</div>
                      <div className="tk-tl-time">{fmtDateTime(u.at)}</div>
                    </li>
                  ))}
                </ol>
              </section>
            )}
          </>
        )}

        <p style={{ textAlign: 'center', color: BRAND.grey, fontSize: 13, margin: '8px 0 0' }}>Questions? WhatsApp 072 585 8288 or email laskalegacy@gmail.com</p>
      </main>
    </div>
  );
}

const css = `
.tk-hero{background:#000;border-radius:18px;padding:26px 22px 24px;color:#fff;position:relative;overflow:hidden}
.tk-hero::before{content:"";position:absolute;inset:0;opacity:.14;pointer-events:none;background:radial-gradient(ellipse at 15% 0%,#0097b2,transparent 55%),radial-gradient(ellipse at 90% 100%,#5e17eb,transparent 55%)}
.tk-hero>*{position:relative}
.tk-hero-top{display:flex;justify-content:space-between;gap:12px;align-items:center;flex-wrap:wrap}
.tk-link{background:none;border:none;color:rgba(255,255,255,.6);font-size:12px;font-weight:700;cursor:pointer;text-decoration:underline;font-family:inherit;padding:0}
.tk-link:hover{color:#fff}
.tk-hero-title{font-family:'Montserrat',sans-serif;font-size:clamp(22px,5vw,30px);font-weight:900;margin:10px 0 0;line-height:1.15}
.tk-hero-for{margin:4px 0 0;color:rgba(255,255,255,.55);font-size:14px}

.tk-track{margin:22px -6px 0}
.tk-stage{position:relative;width:100%;aspect-ratio:720/170}
.tk-stage svg{position:absolute;inset:0;width:100%;height:100%;overflow:visible}
.tk-horse{position:absolute;width:20%;min-width:72px;height:auto;mix-blend-mode:screen;pointer-events:none;will-change:left,top,transform}
.tk-dot{position:absolute;width:20px;height:20px;margin:-10px 0 0 -10px;border-radius:50%;background:#111;border:2px solid rgba(255,255,255,.3);display:grid;place-items:center;font-size:11px;font-weight:900;color:#000;line-height:1}
.tk-dot.done{background:#3dd9c4;border-color:#3dd9c4}
.tk-dot.cur{background:#0097b2;border-color:#fff;box-shadow:0 0 0 0 rgba(0,151,178,.6);animation:tk-pulse 1.8s ease-out infinite}
@keyframes tk-pulse{0%{box-shadow:0 0 0 0 rgba(0,151,178,.6)}100%{box-shadow:0 0 0 14px rgba(0,151,178,0)}}
.tk-labels{position:relative;height:34px;margin-top:2px}
.tk-lab{position:absolute;top:0;transform:translateX(-50%);width:76px;text-align:center;font-size:11.5px;line-height:1.25;color:rgba(255,255,255,.4);font-weight:600}
.tk-lab.done{color:rgba(255,255,255,.75)}
.tk-lab.cur{color:#fff;font-weight:800}
.tk-lab:first-child{transform:translateX(-30%)}
.tk-lab:last-child{transform:translateX(-70%)}

.tk-status{margin-top:14px;padding-top:18px;border-top:1px solid rgba(255,255,255,.12)}
.tk-step{font-size:11px;letter-spacing:3px;text-transform:uppercase;color:#0097b2;font-weight:700}
.tk-stage-name{font-family:'Montserrat',sans-serif;font-size:clamp(26px,6vw,34px);font-weight:900;margin-top:6px;line-height:1.1}
.tk-msg{margin:10px 0 0;color:rgba(255,255,255,.82);font-size:15.5px;line-height:1.55}
.tk-note{margin:14px 0 0;background:rgba(255,255,255,.08);border-left:3px solid #0097b2;border-radius:6px;padding:12px 14px;font-size:14px;line-height:1.55;white-space:pre-wrap;overflow-wrap:anywhere}
.tk-upd{margin:14px 0 0;font-size:12px;color:rgba(255,255,255,.45)}

.tk-tl{list-style:none;margin:14px 0 0;padding:0 0 0 18px;border-left:2px solid #e5e7eb}
.tk-tl li{position:relative;padding:0 0 18px 14px}
.tk-tl li:last-child{padding-bottom:0}
.tk-tl li::before{content:"";position:absolute;left:-25px;top:4px;width:12px;height:12px;border-radius:50%;background:#fff;border:2px solid #5e17eb}
.tk-tl li.stage::before{background:#0097b2;border-color:#0097b2}
.tk-tl-text{font-size:14.5px;line-height:1.5;overflow-wrap:anywhere}
.tk-tl li.stage .tk-tl-text{font-weight:800}
.tk-tl-time{font-size:12px;color:#6b7280;margin-top:2px}

@media (max-width:540px){
  .tk-hero{padding:22px 16px 20px}
  .tk-lab:not(.cur){display:none}
  .tk-lab.cur{width:110px}
  .tk-labels{height:22px}
  .tk-dot{width:16px;height:16px;margin:-8px 0 0 -8px;font-size:9px}
}
@media (prefers-reduced-motion:reduce){
  .tk-dot.cur{animation:none}
}
`;
