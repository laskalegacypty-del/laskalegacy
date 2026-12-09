'use client';

// The playful parts of the Weekly Quiz page: poles, rosettes, the arena scoreboard and the course map.
// Everything here is drawn from real data (the board, the player's result); nothing is made up.

import { useEffect, useRef, useState } from 'react';
import { loadMotion, reducedMotion, useMotion } from '@/lib/dailyquiz/motion';
import { titleFor } from '@/lib/dailyquiz/shared';
import { BRAND, DISPLAY } from '@/lib/dailyquiz/theme';

const AVATAR_COLOURS = ['#0097b2', '#5e17eb', '#d97706', '#dc2626', '#059669', '#2563eb', '#c026d3', '#475569'];
const colourFor = (name) => { let h = 0; for (const ch of String(name)) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return AVATAR_COLOURS[h % AVATAR_COLOURS.length]; };

export function Avatar({ name, size = 40 }) {
  return (
    <span aria-hidden="true" style={{ width: size, height: size, borderRadius: '50%', background: colourFor(name), color: '#fff', fontFamily: DISPLAY, fontWeight: 800, fontSize: size * 0.42, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
      {String(name).charAt(0).toUpperCase()}
    </span>
  );
}

// ─── rosette (1st gold, 2nd silver, 3rd bronze) ───
const RIBBON = { 1: ['#f5b301', '#b97f00'], 2: ['#b8c2cc', '#7b8794'], 3: ['#d98a4b', '#9a5a26'], 0: ['#e5e7eb', '#cbd5e1'] };

export function Rosette({ place = 1, size = 48, label, empty }) {
  const [main, dark] = RIBBON[empty ? 0 : place] || RIBBON[3];
  return (
    <svg width={size} height={size * 1.32} viewBox="0 0 60 79" role="img" aria-label={empty ? 'Empty rosette' : `Rosette ${place}`} style={{ display: 'block', overflow: 'visible' }}>
      <path d="M19 46 L10 78 L22 71 L29 78 L33 46Z" fill={dark} opacity={empty ? 0.5 : 1} />
      <path d="M41 46 L50 78 L38 71 L31 78 L27 46Z" fill={dark} opacity={empty ? 0.5 : 1} />
      <g transform="translate(30 30)">
        {Array.from({ length: 14 }, (_, i) => (
          <circle key={i} cx="0" cy="-20" r="7.5" fill={main} stroke={empty ? '#9ca3af' : 'none'} strokeDasharray={empty ? '3 3' : undefined} transform={`rotate(${(360 / 14) * i})`} />
        ))}
        <circle r="19" fill={empty ? '#f3f4f6' : main} />
        <circle r="14.5" fill="none" stroke={empty ? '#cbd5e1' : '#fff'} strokeOpacity={empty ? 1 : 0.55} strokeWidth="1.5" />
      </g>
      <text x="30" y="38" textAnchor="middle" fontFamily="Montserrat, sans-serif" fontWeight="900" fontSize="22" fill={empty ? '#9ca3af' : '#fff'}>{label ?? (empty ? '?' : place)}</text>
    </svg>
  );
}

// ─── poles: a standing pole is a right answer, a knocked-down pole a wrong one ───
export function Poles({ outcomes, size = 20, light = true, animate = true }) {
  const box = useRef(null);
  // 'gsap' = poles start standing and the wrong ones are knocked over with a bounce; 'still' = final pose straight away.
  const [mode] = useState(() => (animate && !reducedMotion() ? 'gsap' : 'still'));
  useEffect(() => {
    if (mode !== 'gsap') return undefined;
    let dead = false, tl;
    loadMotion().then(({ gsap }) => {
      if (dead || !box.current) return;
      const hit = box.current.querySelectorAll('[data-wrong]');
      tl = gsap.timeline({ delay: 0.7 });
      hit.forEach((g, i) => {
        const dir = Number(g.dataset.dir);
        tl.to(g, { rotation: dir * 82, svgOrigin: '11 56', duration: 0.75, ease: 'bounce.out' }, i * 0.16)
          .to(g.querySelector('rect'), { attr: { fill: '#f87171' }, duration: 0.2 }, i * 0.16);
      });
    }).catch(() => {});
    return () => { dead = true; tl?.kill(); };
  }, [mode]);
  const h = size * 2.4;
  return (
    <div ref={box} role="img" aria-label={`${outcomes.filter(Boolean).length} of ${outcomes.length} poles standing`} style={{ display: 'flex', justifyContent: 'center', gap: size * 0.5, alignItems: 'flex-end' }}>
      {outcomes.map((ok, i) => {
        const down = mode === 'still' && !ok;
        const wrongLive = mode === 'gsap' && !ok;
        return (
          <svg key={i} width={size} height={h} viewBox="0 0 22 60" style={{ overflow: 'visible', flexShrink: 0 }}>
            <g data-wrong={wrongLive ? '' : undefined} data-dir={i % 2 ? -1 : 1} style={down ? { transformOrigin: '11px 56px', transform: `rotate(${i % 2 ? -80 : 80}deg)` } : undefined}>
              <rect x="8.5" y="3" width="5" height="53" rx="2.5" fill={down ? '#f87171' : BRAND.teal} />
              <rect x="8.5" y="12" width="5" height="4" fill="#fff" opacity="0.85" />
              <rect x="8.5" y="26" width="5" height="4" fill="#fff" opacity="0.85" />
              <rect x="8.5" y="40" width="5" height="4" fill="#fff" opacity="0.85" />
            </g>
            <rect x="2" y="55" width="18" height="5" rx="2.5" fill={light ? '#e5e7eb' : '#111'} />
          </svg>
        );
      })}
    </div>
  );
}

// Ten tiny poles for a leaderboard row: as many standing as the rider scored.
function MiniPoles({ score }) {
  return (
    <span aria-hidden="true" style={{ display: 'inline-flex', gap: 3, alignItems: 'flex-end' }}>
      {Array.from({ length: 10 }, (_, i) => (
        <span key={i} style={{ width: 4, height: i < score ? 16 : 9, borderRadius: 2, background: i < score ? BRAND.tealBright : 'rgba(255,255,255,0.22)', transform: i < score ? 'none' : 'rotate(24deg)', transformOrigin: 'bottom' }} />
      ))}
    </span>
  );
}

export function useCountUp(target, ms = 900) {
  const [v, setV] = useState(0);
  useEffect(() => {
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) { setV(target); return undefined; }
    let raf; const t0 = performance.now();
    const tick = (now) => { const p = Math.min(1, (now - t0) / ms); setV(Math.round(target * (1 - (1 - p) ** 3))); if (p < 1) raf = requestAnimationFrame(tick); };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, ms]);
  return v;
}

// ─── the arena scoreboard ───

const PLACE_BLOCK = { 1: { h: 92, bg: BRAND.purple }, 2: { h: 64, bg: BRAND.teal }, 3: { h: 44, bg: '#3f3f46' } };

function PodiumSlot({ rider, place }) {
  const b = PLACE_BLOCK[place];
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', minWidth: 0, flex: 1 }}>
      <div className="dq-pod-rosette" data-place={place}><Rosette place={place} size={place === 1 ? 54 : 44} empty={!rider} /></div>
      <div className="dq-pod-text" data-place={place} style={{ marginTop: 8, height: 44, textAlign: 'center', width: '100%', minWidth: 0 }}>
        {rider ? (
          <>
            <div style={{ fontWeight: 800, fontSize: 14.5, color: '#fff', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', padding: '0 4px' }}>{rider.username}{rider.me ? ' (you)' : ''}</div>
            <div style={{ fontSize: 12.5, color: 'rgba(255,255,255,0.72)', fontVariantNumeric: 'tabular-nums' }}>{rider.score}/10 · {rider.seconds}s{rider.streak > 1 ? ` · 🔥${rider.streak}` : ''}</div>
          </>
        ) : <div style={{ fontSize: 12.5, color: 'rgba(255,255,255,0.45)', paddingTop: 4 }}>Up for grabs</div>}
      </div>
      <div className="dq-pod-block" data-place={place} style={{ width: '100%', height: b.h, background: b.bg, borderRadius: '10px 10px 0 0', display: 'flex', alignItems: 'flex-start', justifyContent: 'center', paddingTop: 8, fontFamily: DISPLAY, fontWeight: 900, fontSize: 30, color: 'rgba(255,255,255,0.9)', outline: rider?.me ? `3px solid ${BRAND.tealBright}` : 'none' }}>{place}</div>
    </div>
  );
}

function Stat({ value, label, count, suffix = '', dec = 0 }) {
  return (
    <div style={{ flex: 1, minWidth: 0, textAlign: 'center' }}>
      <div data-count={count ?? undefined} data-suffix={suffix} data-dec={dec} style={{ fontFamily: DISPLAY, fontWeight: 900, fontSize: 'clamp(22px, 6vw, 30px)', color: BRAND.tealBright, fontVariantNumeric: 'tabular-nums', letterSpacing: 1 }}>{value}</div>
      <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: 1.6, color: 'rgba(255,255,255,0.55)', textTransform: 'uppercase', marginTop: 2 }}>{label}</div>
    </div>
  );
}

export function Scoreboard({ board, weekLabel, hasQuiz }) {
  const box = useRef(null);
  const top = board?.top || [];
  const sig = `${board?.total}|${top.map((t) => t.username + t.score).join(',')}`;
  const podiumOrder = (i, el) => (3 - Number(el.dataset.place)) * 0.22; // 3rd place first, the winner last
  useMotion(box, ({ gsap }) => {
    const tl = gsap.timeline({ scrollTrigger: { trigger: box.current, start: 'top 75%', once: true } });
    tl.from('.dq-pod-block', { scaleY: 0, transformOrigin: 'bottom', duration: 0.55, ease: 'power3.out', stagger: podiumOrder })
      .from('.dq-pod-rosette', { y: -70, opacity: 0, scale: 0.4, duration: 0.7, ease: 'bounce.out', stagger: podiumOrder }, 0.25)
      .from('.dq-pod-text', { opacity: 0, y: 8, duration: 0.35, stagger: podiumOrder }, 0.7)
      .from('.dq-row', { opacity: 0, x: -18, duration: 0.35, ease: 'power2.out', stagger: 0.06 }, 0.9);
    const originals = [];
    box.current.querySelectorAll('[data-count]').forEach((el) => {
      originals.push([el, el.textContent]);
      const end = Number(el.dataset.count), dec = Number(el.dataset.dec) || 0, suf = el.dataset.suffix || '';
      if (!Number.isFinite(end)) return;
      const o = { v: 0 };
      tl.to(o, { v: end, duration: 1, ease: 'power2.out', onUpdate: () => { el.textContent = o.v.toFixed(dec) + suf; } }, 0);
    });
    return () => originals.forEach(([el, t]) => { el.textContent = t; });
  }, [sig]);
  if (!board) return null;
  const rest = top.slice(3);
  const none = !top.length;
  return (
    <section ref={box} style={{ marginTop: 22, background: BRAND.black, color: '#fff', borderRadius: 20, padding: 'clamp(18px, 4vw, 28px)' }}>
      <h2 style={{ fontFamily: DISPLAY, fontSize: 'clamp(22px, 5vw, 28px)', fontWeight: 900, margin: 0, letterSpacing: -0.3 }}>This week’s scoreboard</h2>
      <p style={{ margin: '4px 0 18px', fontSize: 13.5, color: 'rgba(255,255,255,0.6)' }}>{weekLabel} · highest score wins, the fastest time breaks a tie</p>

      <div style={{ display: 'flex', gap: 8, padding: '14px 6px', borderTop: '1px solid rgba(255,255,255,0.14)', borderBottom: '1px solid rgba(255,255,255,0.14)', marginBottom: 22 }}>
        <Stat value={board.total || '–'} count={board.total || undefined} label="Riders home" />
        <Stat value={board.fastest != null ? `${board.fastest}s` : '–'} count={board.fastest ?? undefined} suffix="s" dec={1} label="Fastest ride" />
        <Stat value={board.avgScore != null ? `${board.avgScore}` : '–'} count={board.avgScore ?? undefined} dec={1} label="Average score" />
      </div>

      <div style={{ display: 'flex', gap: 'clamp(6px, 2vw, 14px)', alignItems: 'flex-end', maxWidth: 520, margin: '0 auto' }}>
        <PodiumSlot rider={top[1]} place={2} />
        <PodiumSlot rider={top[0]} place={1} />
        <PodiumSlot rider={top[2]} place={3} />
      </div>

      {none && (
        <p style={{ textAlign: 'center', margin: '18px 0 0', fontSize: 15, color: 'rgba(255,255,255,0.8)', lineHeight: 1.5 }}>
          {hasQuiz ? 'Nobody has crossed the line yet. The first rider home takes the top spot.' : 'The scoreboard opens when this week’s quiz does.'}
        </p>
      )}

      {rest.length > 0 && (
        <ol style={{ listStyle: 'none', margin: '20px 0 0', padding: 0, display: 'grid', gap: 6 }}>
          {rest.map((p) => (
            <li key={p.rank} className="dq-row" style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '9px 12px', borderRadius: 12, background: p.me ? 'rgba(95,211,232,0.16)' : 'rgba(255,255,255,0.06)', border: `1px solid ${p.me ? BRAND.tealBright : 'transparent'}` }}>
              <span style={{ width: 26, fontFamily: DISPLAY, fontWeight: 900, fontSize: 17, color: 'rgba(255,255,255,0.55)', textAlign: 'center' }}>{p.rank}</span>
              <Avatar name={p.username} size={34} />
              <span style={{ flex: 1, minWidth: 0 }}>
                <span style={{ display: 'block', fontWeight: 700, fontSize: 15, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.username}{p.me ? ' (you)' : ''}{p.streak > 1 ? ` 🔥${p.streak}` : ''}</span>
                <span style={{ display: 'block', fontSize: 12, color: 'rgba(255,255,255,0.55)' }}>{titleFor(p.score)}</span>
              </span>
              <span style={{ textAlign: 'right' }}>
                <span style={{ display: 'block', fontFamily: DISPLAY, fontWeight: 900, fontSize: 16, fontVariantNumeric: 'tabular-nums' }}>{p.score}/10</span>
                <span style={{ display: 'block', fontSize: 12, color: 'rgba(255,255,255,0.6)', fontVariantNumeric: 'tabular-nums' }}>{p.seconds}s</span>
              </span>
              <span className="dq-minipoles"><MiniPoles score={p.score} /></span>
            </li>
          ))}
        </ol>
      )}

      {board.me && board.me.rank > 10 && (
        <p style={{ margin: '16px 0 0', textAlign: 'center', fontSize: 14.5, fontWeight: 700, color: BRAND.tealBright }}>You are #{board.me.rank} of {board.total}. Keep going, the top ten is close.</p>
      )}
    </section>
  );
}

// ─── last week's winner ───
export function Champion({ champion }) {
  if (!champion) return null;
  return (
    <section style={{ marginTop: 22, display: 'flex', alignItems: 'center', gap: 16, padding: '14px 18px', borderRadius: 16, background: '#fff8e1', border: '1px solid #fde68a' }}>
      <Rosette place={1} size={36} />
      <div style={{ minWidth: 0 }}>
        <div style={{ fontSize: 12, fontWeight: 800, letterSpacing: 1.6, color: '#92400e', textTransform: 'uppercase' }}>Last week’s champion</div>
        <div style={{ fontWeight: 800, fontSize: 17, color: '#000', overflow: 'hidden', textOverflow: 'ellipsis' }}>{champion.username}</div>
        <div style={{ fontSize: 13.5, color: '#78350f' }}>{champion.score}/10 in {champion.seconds}s, ahead of {Math.max(0, champion.riders - 1)} other rider{champion.riders === 2 ? '' : 's'}</div>
      </div>
    </section>
  );
}

// ─── monthly challenge: one rosette per qualifying quiz ───
export function RosetteHunt({ challenge: c }) {
  const box = useRef(null);
  useMotion(box, ({ gsap }) => {
    gsap.from('.dq-hunt-r', { scale: 0, rotation: -40, duration: 0.6, ease: 'back.out(3)', stagger: 0.12, scrollTrigger: { trigger: box.current, start: 'top 85%', once: true } });
  }, [c?.have]);
  if (!c) return null;
  const left = Math.max(0, c.minQuizzes - c.have);
  return (
    <section ref={box} style={{ marginTop: 22, padding: 'clamp(18px, 4vw, 28px)', borderRadius: 20, border: `2px solid ${BRAND.teal}`, background: '#fff' }}>
      <div style={{ fontSize: 12, fontWeight: 800, letterSpacing: 2, color: BRAND.tealDark, textTransform: 'uppercase' }}>{c.monthName} rosette hunt</div>
      <h2 style={{ fontFamily: DISPLAY, fontSize: 'clamp(22px, 5vw, 28px)', fontWeight: 900, margin: '4px 0 10px', letterSpacing: -0.3 }}>{c.title}</h2>
      <p style={{ margin: '0 0 16px', fontSize: 16, lineHeight: 1.5 }}><strong>Prize:</strong> {c.prize}</p>
      <div style={{ display: 'flex', gap: 'clamp(8px, 3vw, 18px)', flexWrap: 'wrap', alignItems: 'flex-end', marginBottom: 14 }}>
        {Array.from({ length: c.minQuizzes }, (_, i) => <span key={i} className="dq-hunt-r" style={{ display: 'block' }}><Rosette place={1} label={i + 1} size={44} empty={i >= c.have} /></span>)}
      </div>
      <p style={{ margin: 0, fontSize: 15, lineHeight: 1.5 }}>
        Score <strong>{c.minScore}/10 or more</strong> in <strong>{c.minQuizzes}</strong> of this month’s {c.quizzesThisMonth} quizzes to enter the prize draw.
      </p>
      <p style={{ margin: '8px 0 0', fontSize: 15, fontWeight: 800, color: c.qualified ? BRAND.green : BRAND.tealDark }}>
        {c.qualified ? 'You are in the draw. Good luck!' : c.have > 0 ? `${left} more ${left === 1 ? 'rosette' : 'rosettes'} to go.` : 'Win your first rosette with a quiz score of ' + c.minScore + ' or more.'}
      </p>
      {c.winner && <p style={{ margin: '12px 0 0', fontSize: 16, fontWeight: 900 }}>🏆 Winner: {c.winner}</p>}
    </section>
  );
}

// Anything marked className="dq-reveal" rises into place the first time it scrolls into view.
export function useReveal(ref, deps = []) {
  useMotion(ref, ({ gsap, ScrollTrigger }) => {
    const items = gsap.utils.toArray('.dq-reveal', ref.current);
    if (!items.length) return;
    gsap.set(items, { opacity: 0, y: 30 });
    ScrollTrigger.batch(items, {
      start: 'top 90%', once: true,
      onEnter: (batch) => gsap.to(batch, { opacity: 1, y: 0, duration: 0.65, ease: 'power3.out', stagger: 0.1, overwrite: true }),
    });
  }, deps);
}

// Three rosettes drifting slowly behind the hero. Hidden on phones where there is no room.
export function FloatingRosettes() {
  const spec = [
    { place: 1, size: 36, style: { top: '7%', right: '4%' } },
    { place: 2, size: 28, style: { bottom: '9%', right: '8%' } },
    { place: 3, size: 26, style: { bottom: '14%', right: '34%' } },
  ];
  return (
    <>
      {spec.map((r) => (
        <span key={r.place} aria-hidden="true" className="dq-float" style={{ position: 'absolute', pointerEvents: 'none', opacity: 0.9, ...r.style }}>
          <Rosette place={r.place} size={r.size} />
        </span>
      ))}
    </>
  );
}

// ─── hero graphic: ten poles, easy to tough, with the weaving line of a pole bending ride ───
export function CourseGraphic() {
  const svg = useRef(null);
  useMotion(svg, ({ gsap }) => {
    const path = svg.current.querySelector('path');
    gsap.fromTo('.dq-horse', { opacity: 0 }, { opacity: 1, duration: 0.2, delay: 0.3 });
    gsap.to('.dq-horse', { motionPath: { path, align: path, alignOrigin: [0.5, 0.5] }, duration: 2.4, delay: 0.3, ease: 'power1.inOut' });
    gsap.from('.dq-pole-dot', { scale: 0, transformOrigin: '50% 50%', duration: 0.4, ease: 'back.out(2.5)', stagger: 0.1 });
  }, []);
  const n = 10, x0 = 26, step = 36, base = 66;
  const xs = Array.from({ length: n }, (_, i) => x0 + i * step);
  let d = `M ${x0 - 22} ${base}`;
  xs.forEach((x, i) => { const y = base + (i % 2 ? 32 : -32); d += ` C ${x - 18} ${y}, ${x + 18} ${y}, ${x + step / 2} ${base}`; });
  const mix = (i) => `hsl(${190 + (i / (n - 1)) * 85}, 85%, ${46 - (i / (n - 1)) * 6}%)`;
  return (
    <svg ref={svg} viewBox="0 0 400 150" role="img" aria-label="A course of ten poles from easy to tough" style={{ width: '100%', maxWidth: 440, display: 'block' }}>
      <path d={d} pathLength="1" fill="none" stroke="rgba(255,255,255,0.55)" strokeWidth="3" strokeLinecap="round" strokeDasharray="1" className="dq-draw" />
      {xs.map((x, i) => (
        <g key={i} className="dq-pole-dot">
          <circle cx={x} cy={base} r="11" fill={mix(i)} />
          <text x={x} y={base + 4.5} textAnchor="middle" fontFamily="Montserrat, sans-serif" fontWeight="900" fontSize="12" fill="#fff">{i + 1}</text>
        </g>
      ))}
      <text className="dq-horse" x="0" y="0" fontSize="22" textAnchor="middle" opacity="0" style={{ transform: 'scaleX(-1)', transformBox: 'fill-box', transformOrigin: 'center' }}>🐎</text>
      <text x={xs[0] - 10} y="142" fontFamily="Montserrat, sans-serif" fontWeight="800" fontSize="10.5" letterSpacing="1.6" fill="#5fd3e8">EASY</text>
      <text x={xs[n - 1] + 10} y="142" textAnchor="end" fontFamily="Montserrat, sans-serif" fontWeight="800" fontSize="10.5" letterSpacing="1.6" fill="#c4a6ff">TOUGH</text>
    </svg>
  );
}

// ─── how it works, as a course to ride rather than five identical boxes ───
const COURSE = [
  ['Make a profile', 'A username and password is all it takes. Email and cell number are optional.'],
  ['Ride on Monday', 'A new quiz opens at midnight on Monday and closes Sunday night. Play any day you like.'],
  ['Ten questions, four options', 'Easy ones first, tough ones last, fifteen seconds each. The clock keeps running if you leave.'],
  ['No peeking', 'You find out what you got right only after question 10. One go per week, no retakes.'],
  ['Collect your rosette', 'Share your score picture, climb the scoreboard, keep your streak alive and qualify for the monthly prize.'],
];

export function Course() {
  const box = useRef(null);
  useMotion(box, ({ gsap }) => {
    gsap.utils.toArray('.dq-step', box.current).forEach((li) => {
      const tl = gsap.timeline({ scrollTrigger: { trigger: li, start: 'top 88%', once: true } });
      tl.from(li.querySelector('.dq-dot'), { scale: 0, rotation: -120, duration: 0.55, ease: 'back.out(3)' })
        .from(li.querySelector('.dq-stext'), { opacity: 0, x: 28, duration: 0.5, ease: 'power3.out' }, 0.12);
      const conn = li.querySelector('.dq-conn');
      if (conn) tl.from(conn, { scaleY: 0, transformOrigin: 'top', duration: 0.5, ease: 'power2.inOut' }, 0.3);
    });
  }, []);
  return (
    <ol ref={box} style={{ listStyle: 'none', margin: '10px 0 0', padding: 0, position: 'relative' }}>
      {COURSE.map(([t, d], i) => (
        <li key={t} className="dq-step" style={{ display: 'flex', gap: 18, alignItems: 'flex-start', padding: '9px 0', position: 'relative' }}>
          {i < COURSE.length - 1 && <span aria-hidden="true" className="dq-conn" style={{ position: 'absolute', left: 21, top: 53, bottom: -9, width: 2, background: `repeating-linear-gradient(${BRAND.teal} 0 6px, transparent 6px 12px)` }} />}
          <span className="dq-dot" style={{ width: 44, height: 44, borderRadius: '50%', background: i === COURSE.length - 1 ? BRAND.purple : BRAND.black, color: '#fff', fontFamily: DISPLAY, fontWeight: 900, fontSize: 18, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, border: '4px solid #f7f8fa' }}>{i + 1}</span>
          <span className="dq-stext">
            <span style={{ display: 'block', fontFamily: DISPLAY, fontWeight: 800, fontSize: 18, lineHeight: 1.25 }}>{t}</span>
            <span style={{ display: 'block', fontSize: 15, color: BRAND.grey, lineHeight: 1.5, marginTop: 2 }}>{d}</span>
          </span>
        </li>
      ))}
    </ol>
  );
}
