'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { QUIZ_URL } from '@/lib/dailyquiz/shared';
import { drawPromoImage, shareOrDownload } from '@/lib/dailyquiz/images';
import { readSpreadsheet, mapRows, TEMPLATE } from '@/lib/dailyquiz/importParse';

const BRAND = {
  teal: '#0097b2', purple: '#5e17eb', black: '#000000', white: '#ffffff', offWhite: '#f7f8fa',
  tealDark: '#007a91', tealLight: '#e6f6f9', purpleLight: '#f0e8fd', grey: '#6b7280', greyLight: '#e5e7eb', red: '#dc2626', green: '#16a34a', amber: '#d97706',
};
const DISPLAY = "'Montserrat', sans-serif";
const LEVELS = [1, 2, 3, 4, 5];
const LEVEL_NAME = { 1: 'Level 1 · easiest', 2: 'Level 2', 3: 'Level 3', 4: 'Level 4', 5: 'Level 5 · hardest' };
const card = { background: BRAND.white, border: `1px solid ${BRAND.greyLight}`, borderRadius: 16, padding: 20 };
const field = { width: '100%', boxSizing: 'border-box', padding: '11px 12px', borderRadius: 10, border: `1.5px solid ${BRAND.greyLight}`, fontSize: 15, fontFamily: 'inherit', background: BRAND.white, color: BRAND.black };
const lab = { display: 'block', fontSize: 12, fontWeight: 800, letterSpacing: 1, textTransform: 'uppercase', color: BRAND.grey, margin: '0 0 5px' };
const small = (primary, danger) => ({ padding: '8px 16px', borderRadius: 100, border: primary || danger ? 'none' : `1px solid ${BRAND.greyLight}`, background: primary || danger || BRAND.white, color: primary || danger ? '#fff' : BRAND.black, fontWeight: 800, fontSize: 13, cursor: 'pointer', fontFamily: 'inherit' });
const chip = (bg, color) => ({ display: 'inline-block', background: bg, color, fontSize: 11.5, fontWeight: 800, borderRadius: 999, padding: '3px 10px', letterSpacing: 0.3 });

function useApi(password) {
  return useCallback(async (path, options = {}) => {
    const res = await fetch(`/api/websites/dq/${path}`, {
      ...options,
      headers: { ...(options.headers || {}), 'x-admin-password': password, 'Content-Type': 'application/json' },
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(res.status === 401 ? 'Not allowed. Check WEBSITE_ADMIN_PASSWORD matches your admin password.' : json.error || 'Request failed.');
    return json;
  }, [password]);
}

const fmtDate = (iso) => (iso ? new Date(iso).toLocaleDateString('en-ZA', { day: 'numeric', month: 'short', year: 'numeric' }) : '–');

// ─────────────────────────── dashboard banner ───────────────────────────

export function DailyQuizDashboardCard({ password, onOpen }) {
  const api = useApi(password);
  const [o, setO] = useState(null);
  useEffect(() => { api('admin/overview').then(setO).catch(() => setO(null)); }, [api]);
  if (!o) return null;

  const go = (tab) => { try { sessionStorage.setItem('dqTab', tab); } catch {} onOpen(); };
  let tone = null;
  if (!o.week.hasQuiz) tone = { bg: '#fef2f2', border: '#fecaca', color: '#991b1b', title: 'No quiz is scheduled for this week', body: 'Players will see “no quiz yet”. Fill this week now.', label: 'Fill the schedule', tab: 'schedule' };
  else if (!o.week.sharedAt) tone = { bg: BRAND.tealLight, border: BRAND.teal, color: BRAND.tealDark, title: 'This week’s quiz is out! 🐴', body: `${o.week.label}. Share the promo picture with your friends and groups. ${o.week.started} player${o.week.started === 1 ? ' has' : 's have'} started so far.`, label: 'Make the promo picture', tab: 'promo' };
  else if (o.scheduledAhead <= 2) tone = { bg: '#fffbeb', border: '#fcd34d', color: '#92400e', title: `Only ${o.scheduledAhead} week${o.scheduledAhead === 1 ? '' : 's'} of quizzes left`, body: 'Add more questions and fill the schedule before it runs out.', label: 'Open the schedule', tab: 'schedule' };
  if (!tone) return null;

  return (
    <div style={{ ...card, background: tone.bg, borderColor: tone.border, marginBottom: 24, display: 'flex', gap: 16, alignItems: 'center', flexWrap: 'wrap' }}>
      <div style={{ flex: '1 1 260px' }}>
        <div style={{ fontFamily: DISPLAY, fontSize: 17, fontWeight: 800, color: tone.color }}>{tone.title}</div>
        <div style={{ fontSize: 14, color: tone.color, marginTop: 3, lineHeight: 1.45 }}>{tone.body}</div>
      </div>
      <button onClick={() => go(tone.tab)} style={small(tone.color)}>{tone.label} →</button>
    </div>
  );
}

// ─────────────────────────── the page ───────────────────────────

const TABS = [['overview', 'Overview'], ['analytics', 'Analytics'], ['questions', 'Questions'], ['schedule', 'Schedule'], ['promo', 'Promo picture'], ['players', 'Players'], ['challenge', 'Monthly challenge']];

export default function AdminDailyQuiz({ password, onBack, showToast }) {
  const [tab, setTab] = useState('overview');
  useEffect(() => {
    try { const t = sessionStorage.getItem('dqTab'); if (t) { setTab(t); sessionStorage.removeItem('dqTab'); } } catch {}
  }, []);

  return (
    <div className="fade-in" style={{ maxWidth: 1000, margin: '0 auto', padding: '40px 24px 80px' }}>
      <button onClick={onBack} style={{ background: 'none', border: 'none', cursor: 'pointer', color: BRAND.grey, fontSize: 13, fontWeight: 700, letterSpacing: 1.5, textTransform: 'uppercase', marginBottom: 20 }}>← Back to Dashboard</button>
      <h1 style={{ fontFamily: DISPLAY, fontSize: 28, fontWeight: 800, margin: '0 0 4px' }}>Daily Quiz</h1>
      <p style={{ fontSize: 14, color: BRAND.grey, margin: '0 0 18px' }}>The weekly quiz at <a href="/dailyquiz" target="_blank" rel="noreferrer" style={{ color: BRAND.teal, fontWeight: 700 }}>laskalegacy.co.za/dailyquiz</a>. A new one opens every Monday morning (South African time) by itself.</p>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 22 }}>
        {TABS.map(([k, l]) => (
          <button key={k} onClick={() => setTab(k)} style={{ padding: '9px 18px', borderRadius: 100, border: `2px solid ${tab === k ? BRAND.black : 'transparent'}`, background: tab === k ? BRAND.black : BRAND.white, color: tab === k ? BRAND.white : BRAND.black, fontWeight: 800, fontSize: 13, cursor: 'pointer', fontFamily: 'inherit', boxShadow: tab === k ? 'none' : `inset 0 0 0 1px ${BRAND.greyLight}` }}>{l}</button>
        ))}
      </div>
      {tab === 'overview' && <Overview password={password} setTab={setTab} showToast={showToast} />}
      {tab === 'analytics' && <Analytics password={password} />}
      {tab === 'questions' && <Questions password={password} showToast={showToast} />}
      {tab === 'schedule' && <Schedule password={password} showToast={showToast} />}
      {tab === 'promo' && <Promo password={password} showToast={showToast} />}
      {tab === 'players' && <Players password={password} showToast={showToast} />}
      {tab === 'challenge' && <Challenge password={password} showToast={showToast} />}
    </div>
  );
}

const Loading = ({ error }) => <p style={{ color: error ? BRAND.red : BRAND.grey, textAlign: 'center', padding: 40, fontWeight: error ? 700 : 400 }}>{error || 'Loading…'}</p>;

// ─────────────────────────── overview ───────────────────────────

function Overview({ password, setTab, showToast }) {
  const api = useApi(password);
  const [o, setO] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => { api('admin/overview').then(setO).catch((e) => setError(e.message)); }, [api]);
  if (error) return <Loading error={error} />;
  if (!o) return <Loading />;
  const q = o.questions;

  const step = (done, title, body, action, tab) => (
    <div style={{ display: 'flex', gap: 14, alignItems: 'center', padding: '14px 0', borderTop: `1px solid ${BRAND.greyLight}` }}>
      <span style={{ width: 28, height: 28, borderRadius: '50%', flexShrink: 0, background: done ? BRAND.green : BRAND.greyLight, color: '#fff', fontWeight: 900, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{done ? '✓' : ''}</span>
      <div style={{ flex: 1 }}><div style={{ fontWeight: 800, fontSize: 15 }}>{title}</div><div style={{ fontSize: 13.5, color: BRAND.grey, marginTop: 2 }}>{body}</div></div>
      {!done && <button style={small(BRAND.black)} onClick={() => setTab(tab)}>{action}</button>}
    </div>
  );

  return (
    <>
      <div style={{ ...card, marginBottom: 16, borderColor: o.week.hasQuiz ? BRAND.teal : '#fecaca', background: o.week.hasQuiz ? BRAND.tealLight : '#fef2f2' }}>
        <div style={{ fontSize: 12, fontWeight: 800, letterSpacing: 2, textTransform: 'uppercase', color: BRAND.grey }}>This week · {o.week.label}</div>
        <div style={{ fontFamily: DISPLAY, fontSize: 22, fontWeight: 800, margin: '4px 0 6px' }}>{o.week.hasQuiz ? 'The quiz is live' : 'No quiz is scheduled this week'}</div>
        <div style={{ fontSize: 14.5, color: BRAND.grey, lineHeight: 1.5 }}>
          {o.week.hasQuiz ? `${o.week.started} started · ${o.week.finished} finished. ${o.week.sharedAt ? `You shared the promo on ${fmtDate(o.week.sharedAt)}.` : 'You have not shared the promo picture yet.'}` : 'Fill this week on the Schedule tab.'}
        </div>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 14 }}>
          {o.week.hasQuiz ? <button style={small(BRAND.teal)} onClick={() => setTab('promo')}>Promo picture</button> : <button style={small(BRAND.black)} onClick={() => setTab('schedule')}>Fill the schedule</button>}
          <button style={small()} onClick={async () => { try { const r = await api('admin/remind', { method: 'POST' }); showToast(r.skipped ? 'Notifications are not set up on a phone yet' : r.sent ? 'Reminder sent to your phone' : 'No phone is registered for notifications'); } catch (e) { showToast(e.message); } }}>Send me the Monday reminder now</button>
        </div>
      </div>

      <div className="dq-ov-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 14, marginBottom: 16 }}>
        {[[o.scheduledAhead, 'weeks scheduled ahead'], [q.ready, 'questions ready to use'], [q.draft, 'need your review'], [o.players, 'players']].map(([n, l]) => (
          <div key={l} style={card}><div style={{ fontFamily: DISPLAY, fontSize: 34, fontWeight: 900, lineHeight: 1 }}>{n}</div><div style={{ fontSize: 13, color: BRAND.grey, marginTop: 6, fontWeight: 600 }}>{l}</div></div>
        ))}
      </div>

      <div style={{ ...card, marginBottom: 16 }}>
        <h2 style={{ fontFamily: DISPLAY, fontSize: 17, fontWeight: 800, margin: '0 0 8px' }}>Ready questions per level</h2>
        <p style={{ fontSize: 13.5, color: BRAND.grey, margin: '0 0 12px' }}>Auto-fill takes 2 questions from each of the 5 levels per quiz. Imported quizzes (Easy, Medium, Hard) can be any mix. “Unused” means not in any quiz yet.</p>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 10 }}>
          {LEVELS.map((l) => (
            <div key={l} style={{ background: BRAND.offWhite, borderRadius: 12, padding: '12px 14px' }}>
              <div style={{ fontSize: 12, fontWeight: 800, color: BRAND.grey }}>LEVEL {l}</div>
              <div style={{ fontFamily: DISPLAY, fontWeight: 900, fontSize: 22 }}>{q.unusedReadyByLevel[l]} <span style={{ fontSize: 13, fontWeight: 600, color: BRAND.grey }}>unused</span></div>
              <div style={{ fontSize: 12.5, color: BRAND.grey }}>{q.readyByLevel[l]} ready in total</div>
            </div>
          ))}
        </div>
      </div>

      <div style={card}>
        <h2 style={{ fontFamily: DISPLAY, fontSize: 17, fontWeight: 800, margin: '0 0 4px' }}>Getting set up</h2>
        {step(q.draft === 0 && q.ready > 0, 'Review the drafted wrong answers', `${q.draft} question${q.draft === 1 ? '' : 's'} have wrong answers drafted for you to check. Nothing is used until you approve it.`, 'Review', 'questions')}
        {step(q.ready >= 130, 'Add more questions', `${q.ready} ready. Import a spreadsheet or add them one at a time. Aim for about 26 per level for 13 weeks.`, 'Import', 'questions')}
        {step(o.scheduledAhead >= 13, 'Fill the schedule', `${o.scheduledAhead} week${o.scheduledAhead === 1 ? '' : 's'} scheduled. The site publishes each quiz on its Monday by itself.`, 'Schedule', 'schedule')}
      </div>
    </>
  );
}

// ─────────────────────────── analytics ───────────────────────────

const RANGES = [[7, 'Last 7 days'], [30, 'Last 30 days'], [90, 'Last 90 days'], [0, 'All time']];
const SERIES = [
  { key: 'views', label: 'Landing page views', color: '#475569' },
  { key: 'started', label: 'Started', color: BRAND.purple },
  { key: 'finished', label: 'Finished', color: BRAND.teal },
  { key: 'shares', label: 'Shared', color: BRAND.amber },
];
const pct = (a, b) => (b > 0 ? Math.round((a / b) * 100) : null);
const niceTop = (m) => { const steps = [4, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000, 5000]; return steps.find((s) => s >= m) || Math.ceil(m / 1000) * 1000; };
const shortDay = (ymd) => new Date(`${ymd}T00:00:00Z`).toLocaleDateString('en-ZA', { day: 'numeric', month: 'short', timeZone: 'UTC' });

function DayLines({ daily }) {
  const W = 680, H = 210, L = 34, R = 10, T = 12, B = 26;
  const top = niceTop(Math.max(1, ...daily.flatMap((d) => SERIES.map((s) => d[s.key]))));
  const x = (i) => L + (daily.length === 1 ? 0 : (i * (W - L - R)) / (daily.length - 1));
  const y = (v) => T + (H - T - B) * (1 - v / top);
  const ticks = [0, top / 2, top];
  const labelAt = [0, Math.floor((daily.length - 1) / 2), daily.length - 1];
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Daily landing page views, starts, finishes and shares" style={{ width: '100%', height: 'auto', display: 'block' }}>
      {ticks.map((t) => (
        <g key={t}>
          <line x1={L} x2={W - R} y1={y(t)} y2={y(t)} stroke={BRAND.greyLight} strokeWidth="1" />
          <text x={L - 6} y={y(t) + 4} textAnchor="end" fontSize="11" fill={BRAND.grey}>{t}</text>
        </g>
      ))}
      {labelAt.map((i) => <text key={i} x={x(i)} y={H - 6} textAnchor={i === 0 ? 'start' : i === daily.length - 1 ? 'end' : 'middle'} fontSize="11" fill={BRAND.grey}>{shortDay(daily[i].date)}</text>)}
      {SERIES.map((s) => (
        <g key={s.key}>
          <polyline fill="none" stroke={s.color} strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" points={daily.map((d, i) => `${x(i)},${y(d[s.key])}`).join(' ')} />
          {daily.map((d, i) => (d[s.key] > 0 ? <circle key={i} cx={x(i)} cy={y(d[s.key])} r="3" fill={s.color}><title>{`${shortDay(d.date)}: ${d[s.key]} ${s.label.toLowerCase()}`}</title></circle> : null))}
        </g>
      ))}
    </svg>
  );
}

function Analytics({ password }) {
  const api = useApi(password);
  const [days, setDays] = useState(30);
  const [a, setA] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let live = true;
    setA(null); setError('');
    api(`admin/analytics?days=${days}`).then((r) => { if (live) setA(r); }).catch((e) => { if (live) setError(e.message); });
    return () => { live = false; };
  }, [api, days]);

  const t = a?.totals;
  const funnel = t && [
    ['Visited the landing page', t.visitors, 'unique visitors', '#475569', null],
    ['Signed up', t.signups, 'new players', BRAND.tealDark, t.visitors >= t.signups && t.visitors > 0 ? `${pct(t.signups, t.visitors)}% of visitors` : null],
    ['Started the quiz', t.started, 'quizzes started', BRAND.purple, null],
    ['Finished the quiz', t.finished, 'quizzes finished', BRAND.teal, pct(t.finished, t.started) != null ? `${pct(t.finished, t.started)}% of those who started` : null],
    ['Shared their result', t.sharedQuizzes, 'results shared', BRAND.amber, pct(t.sharedQuizzes, t.finished) != null ? `${pct(t.sharedQuizzes, t.finished)}% of finished quizzes` : null],
  ];
  const widest = funnel ? Math.max(1, ...funnel.map((f) => f[1])) : 1;

  return (
    <>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 16 }}>
        {RANGES.map(([d, l]) => (
          <button key={d} onClick={() => setDays(d)} style={{ ...small(), background: days === d ? BRAND.tealLight : BRAND.white, borderColor: days === d ? BRAND.teal : BRAND.greyLight, color: days === d ? BRAND.tealDark : BRAND.black, border: `1.5px solid ${days === d ? BRAND.teal : BRAND.greyLight}` }}>{l}</button>
        ))}
      </div>
      {error && <Loading error={error} />}
      {!error && !a && <Loading />}
      {a && (
        <>
          <p style={{ margin: '0 0 16px', fontSize: 13.5, color: BRAND.grey, lineHeight: 1.5 }}>
            {a.trackingSince
              ? <>Landing page views and shares are counted from <strong>{fmtDate(a.trackingSince)}</strong>, when this dashboard went live. Starts, finishes and sign-ups go back to the first quiz.</>
              : <>No landing page views have been recorded yet. They start counting from the first visit after this update. Starts, finishes and sign-ups are already here.</>}
          </p>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 14, marginBottom: 16 }}>
            {[
              [t.views, 'landing page views', `${t.visitors} unique visitor${t.visitors === 1 ? '' : 's'}`],
              [t.started, 'started the quiz', `${t.signups} new sign-up${t.signups === 1 ? '' : 's'}`],
              [t.finished, 'finished the quiz', pct(t.finished, t.started) != null ? `${pct(t.finished, t.started)}% completion` : 'none started yet'],
              [t.sharedQuizzes, 'results shared', pct(t.sharedQuizzes, t.finished) != null ? `${pct(t.sharedQuizzes, t.finished)}% of finishers` : 'none finished yet'],
            ].map(([n, l, sub]) => (
              <div key={l} style={card}>
                <div style={{ fontFamily: DISPLAY, fontSize: 34, fontWeight: 900, lineHeight: 1 }}>{n}</div>
                <div style={{ fontSize: 13, color: BRAND.grey, marginTop: 6, fontWeight: 700 }}>{l}</div>
                <div style={{ fontSize: 12.5, color: BRAND.tealDark, marginTop: 3, fontWeight: 700 }}>{sub}</div>
              </div>
            ))}
          </div>

          <div style={{ ...card, marginBottom: 16 }}>
            <h2 style={{ fontFamily: DISPLAY, fontSize: 17, fontWeight: 800, margin: '0 0 14px' }}>From landing page to shared result</h2>
            <div style={{ display: 'grid', gap: 14 }}>
              {funnel.map(([label, n, unit, color, note]) => (
                <div key={label}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, fontSize: 14, marginBottom: 5, flexWrap: 'wrap' }}>
                    <span style={{ fontWeight: 800 }}>{label}</span>
                    <span style={{ color: BRAND.grey }}><strong style={{ color: BRAND.black }}>{n}</strong> {unit}{note ? ` · ${note}` : ''}</span>
                  </div>
                  <div style={{ height: 14, borderRadius: 7, background: BRAND.offWhite }}>
                    <div style={{ height: '100%', width: `${Math.max(n ? 2 : 0, (n / widest) * 100)}%`, borderRadius: 7, background: color }} />
                  </div>
                </div>
              ))}
            </div>
            <p style={{ margin: '14px 0 0', fontSize: 12.5, color: BRAND.grey, lineHeight: 1.5 }}>Visitors are counted per browser. Players who signed up before this period can still start a quiz in it, so the bars are a guide, not a strict funnel.</p>
          </div>

          <div style={{ ...card, marginBottom: 16 }}>
            <h2 style={{ fontFamily: DISPLAY, fontSize: 17, fontWeight: 800, margin: '0 0 4px' }}>How results are shared</h2>
            <p style={{ margin: '0 0 12px', fontSize: 13.5, color: BRAND.grey }}>{t.sharers} player{t.sharers === 1 ? '' : 's'} shared at least once.</p>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 10 }}>
              {[
                [t.imageShares, 'score pictures shared', `${t.imageNative} through the phone share sheet · ${t.imageDownloads} saved to the device`],
                [t.textShares, 'score texts copied', 'the “I scored 7/10” message'],
              ].map(([n, l, sub]) => (
                <div key={l} style={{ background: BRAND.offWhite, borderRadius: 12, padding: '12px 14px' }}>
                  <div style={{ fontFamily: DISPLAY, fontWeight: 900, fontSize: 26 }}>{n}</div>
                  <div style={{ fontSize: 13, fontWeight: 800 }}>{l}</div>
                  <div style={{ fontSize: 12.5, color: BRAND.grey, marginTop: 2 }}>{sub}</div>
                </div>
              ))}
            </div>
          </div>

          <div style={{ ...card, marginBottom: 16 }}>
            <h2 style={{ fontFamily: DISPLAY, fontSize: 17, fontWeight: 800, margin: '0 0 8px' }}>Day by day</h2>
            <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', marginBottom: 8 }}>
              {SERIES.map((s) => <span key={s.key} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13, fontWeight: 700 }}><span style={{ width: 14, height: 4, borderRadius: 2, background: s.color }} />{s.label}</span>)}
            </div>
            <DayLines daily={a.daily} />
          </div>

          <div style={card}>
            <h2 style={{ fontFamily: DISPLAY, fontSize: 17, fontWeight: 800, margin: '0 0 12px' }}>Week by week</h2>
            {a.weeks.length === 0 ? <p style={{ margin: 0, color: BRAND.grey }}>Nothing to show for this period yet.</p> : (
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14, minWidth: 620 }}>
                  <thead>
                    <tr style={{ textAlign: 'left', color: BRAND.grey, fontSize: 12, textTransform: 'uppercase', letterSpacing: 0.8 }}>
                      {['Week', 'Page views', 'Started', 'Finished', 'Avg score', 'Pictures', 'Texts'].map((h, i) => <th key={h} style={{ padding: '6px 8px', textAlign: i ? 'right' : 'left', fontWeight: 800 }}>{h}</th>)}
                    </tr>
                  </thead>
                  <tbody>
                    {a.weeks.map((w) => (
                      <tr key={w.weekStart} style={{ borderTop: `1px solid ${BRAND.greyLight}` }}>
                        <td style={{ padding: '10px 8px', fontWeight: 700 }}>{w.label}</td>
                        <td style={{ padding: '10px 8px', textAlign: 'right' }}>{w.views}</td>
                        <td style={{ padding: '10px 8px', textAlign: 'right' }}>{w.started}</td>
                        <td style={{ padding: '10px 8px', textAlign: 'right' }}>{w.finished}{pct(w.finished, w.started) != null ? <span style={{ color: BRAND.grey }}> ({pct(w.finished, w.started)}%)</span> : null}</td>
                        <td style={{ padding: '10px 8px', textAlign: 'right' }}>{w.avgScore ?? '–'}</td>
                        <td style={{ padding: '10px 8px', textAlign: 'right' }}>{w.images}</td>
                        <td style={{ padding: '10px 8px', textAlign: 'right' }}>{w.texts}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </>
  );
}

// ─────────────────────────── questions ───────────────────────────

const STATUS = {
  approved: ['Ready', '#dcfce7', '#166534'],
  draft: ['Needs review', BRAND.purpleLight, '#3b0f9e'],
  missing: ['Needs wrong answers', '#fee2e2', '#991b1b'],
};

function Questions({ password, showToast }) {
  const api = useApi(password);
  const [rows, setRows] = useState(null);
  const [error, setError] = useState('');
  const [level, setLevel] = useState(0);
  const [status, setStatus] = useState('all');
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState(null); // id | 'new' | null
  const [importing, setImporting] = useState(false);

  const load = useCallback(() => { api('admin/questions').then((j) => setRows(j.questions)).catch((e) => setError(e.message)); }, [api]);
  useEffect(load, [load]);

  const counts = useMemo(() => {
    const c = { all: 0, approved: 0, draft: 0, missing: 0 };
    (rows || []).forEach((r) => { c.all += 1; c[r.options_status] += 1; });
    return c;
  }, [rows]);

  const shown = useMemo(() => (rows || []).filter((r) =>
    (!level || r.level === level) && (status === 'all' || r.options_status === status)
    && (!search || `${r.question} ${r.answer} ${r.wrong_answers.join(' ')}`.toLowerCase().includes(search.toLowerCase()))), [rows, level, status, search]);

  async function approve(body, msg) {
    try { const j = await api('admin/questions/approve', { method: 'POST', body: JSON.stringify(body) }); showToast(`${msg ?? 'Approved'} (${j.approved})`); load(); }
    catch (e) { showToast(e.message); }
  }
  async function remove(r) {
    if (!confirm(`Delete this question?\n\n${r.question}`)) return;
    try { await api(`admin/questions/${r.id}`, { method: 'DELETE' }); showToast('Question deleted'); load(); } catch (e) { showToast(e.message); }
  }

  if (error) return <Loading error={error} />;
  if (!rows) return <Loading />;

  const pillBtn = (active, label, onClick) => (
    <button key={label} onClick={onClick} style={{ padding: '7px 14px', borderRadius: 100, border: `2px solid ${active ? BRAND.black : BRAND.greyLight}`, background: active ? BRAND.black : BRAND.white, color: active ? '#fff' : BRAND.black, fontWeight: 700, fontSize: 12.5, cursor: 'pointer', fontFamily: 'inherit' }}>{label}</button>
  );

  return (
    <>
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 14 }}>
        <button style={small(BRAND.teal)} onClick={() => { setImporting(true); setEditing(null); }}>Import a spreadsheet</button>
        <button style={small(BRAND.black)} onClick={() => { setEditing('new'); setImporting(false); }}>+ Add a question</button>
        {counts.draft > 0 && <button style={small(BRAND.purple)} onClick={() => confirm(`Approve all ${counts.draft} drafted questions? Only do this once you have checked their wrong answers.`) && approve({ all: true }, 'Approved')}>Approve all {counts.draft} drafts</button>}
      </div>

      {importing && <ImportPanel api={api} showToast={showToast} onClose={() => setImporting(false)} onDone={() => { setImporting(false); load(); }} />}
      {editing === 'new' && <Editor api={api} showToast={showToast} row={null} defaultLevel={level || 1} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); load(); }} />}

      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 8 }}>
        {[['all', `All ${counts.all}`], ['approved', `Ready ${counts.approved}`], ['draft', `Needs review ${counts.draft}`], ['missing', `Missing answers ${counts.missing}`]].map(([k, l]) => pillBtn(status === k, l, () => setStatus(k)))}
      </div>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 12 }}>
        {pillBtn(level === 0, 'All levels', () => setLevel(0))}
        {LEVELS.map((l) => pillBtn(level === l, `Level ${l}`, () => setLevel(l)))}
      </div>
      <input style={{ ...field, marginBottom: 14 }} placeholder="Search questions and answers…" value={search} onChange={(e) => setSearch(e.target.value)} />

      {!shown.length && <p style={{ textAlign: 'center', color: BRAND.grey, padding: 36 }}>No questions match.</p>}
      <div style={{ display: 'grid', gap: 10 }}>
        {shown.map((r) => editing === r.id ? (
          <Editor key={r.id} api={api} showToast={showToast} row={r} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); load(); }} />
        ) : (
          <div key={r.id} style={{ ...card, padding: 16 }}>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', marginBottom: 8 }}>
              <span style={chip(BRAND.tealLight, BRAND.tealDark)}>Level {r.level}</span>
              <span style={chip(STATUS[r.options_status][1], STATUS[r.options_status][2])}>{STATUS[r.options_status][0]}</span>
              {r.topic && <span style={chip(BRAND.offWhite, BRAND.grey)}>{r.topic}</span>}
              {r.usedIn.length > 0 && <span style={chip('#e0f2fe', '#075985')}>In quiz: {r.usedIn.map((w) => new Date(w + 'T00:00:00').toLocaleDateString('en-ZA', { day: 'numeric', month: 'short' })).join(', ')}</span>}
            </div>
            <div style={{ fontWeight: 700, fontSize: 15.5, lineHeight: 1.4, marginBottom: 8 }}>{r.question}</div>
            <div style={{ display: 'grid', gap: 5, fontSize: 14 }}>
              <div><span style={{ color: BRAND.green, fontWeight: 800 }}>✓ </span>{r.answer}</div>
              {[0, 1, 2].filter((i) => i < 2 || r.wrong_answers[i]).map((i) => <div key={i} style={{ color: BRAND.grey }}><span style={{ color: BRAND.red, fontWeight: 800 }}>✗ </span>{r.wrong_answers[i] || <em>missing</em>}</div>)}
              {r.reference && <div style={{ fontSize: 12.5, color: BRAND.grey }}>Reference: {r.reference}</div>}
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 12 }}>
              {r.options_status === 'draft' && <button style={small(BRAND.purple)} onClick={() => approve({ ids: [r.id] })}>Approve</button>}
              <button style={small()} onClick={() => { setEditing(r.id); setImporting(false); }}>Edit</button>
              <button style={{ ...small(), color: BRAND.red }} onClick={() => remove(r)}>Delete</button>
            </div>
          </div>
        ))}
      </div>
    </>
  );
}

function Editor({ api, showToast, row, defaultLevel = 1, onClose, onSaved }) {
  const [f, setF] = useState({
    level: row?.level ?? defaultLevel, topic: row?.topic ?? '', question: row?.question ?? '', answer: row?.answer ?? '',
    w1: row?.wrong_answers?.[0] ?? '', w2: row?.wrong_answers?.[1] ?? '', w3: row?.wrong_answers?.[2] ?? '', reference: row?.reference ?? '',
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const set = (k) => (e) => setF((p) => ({ ...p, [k]: e.target.value }));
  const locked = row?.locked;

  async function save(approved) {
    setBusy(true); setError('');
    try {
      await api('admin/questions', { method: 'POST', body: JSON.stringify({ id: row?.id, level: Number(f.level), topic: f.topic, question: f.question, answer: f.answer, wrong: [f.w1, f.w2, f.w3], reference: f.reference, approved }) });
      showToast(approved ? 'Saved and approved' : 'Saved');
      onSaved();
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  }

  return (
    <div style={{ ...card, borderColor: BRAND.teal, borderWidth: 2 }}>
      <h3 style={{ fontFamily: DISPLAY, fontSize: 17, fontWeight: 800, margin: '0 0 12px' }}>{row ? 'Edit question' : 'Add a question'}</h3>
      {locked && <p style={{ background: '#fffbeb', border: '1px solid #fcd34d', color: '#92400e', borderRadius: 10, padding: '10px 12px', fontSize: 13.5, margin: '0 0 12px' }}>Players have already played a quiz with this question, so it cannot be changed. Add a new question instead.</p>}
      <fieldset disabled={locked || busy} style={{ border: 'none', padding: 0, margin: 0, display: 'grid', gap: 12 }}>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
          <div><label style={lab}>Level (difficulty)</label><select style={field} value={f.level} onChange={set('level')}>{LEVELS.map((l) => <option key={l} value={l}>{LEVEL_NAME[l]}</option>)}</select></div>
          <div><label style={lab}>Topic (optional)</label><input style={field} value={f.topic} onChange={set('topic')} placeholder="e.g. Rules" /></div>
        </div>
        <div><label style={lab}>Question</label><textarea style={{ ...field, minHeight: 74 }} value={f.question} onChange={set('question')} /></div>
        <div><label style={{ ...lab, color: BRAND.green }}>✓ Correct answer</label><input style={field} value={f.answer} onChange={set('answer')} /></div>
        <div><label style={{ ...lab, color: BRAND.red }}>✗ Wrong answer 1</label><input style={field} value={f.w1} onChange={set('w1')} /></div>
        <div><label style={{ ...lab, color: BRAND.red }}>✗ Wrong answer 2</label><input style={field} value={f.w2} onChange={set('w2')} /></div>
        <div><label style={{ ...lab, color: BRAND.red }}>✗ Wrong answer 3 <span style={{ fontWeight: 500, color: BRAND.grey }}>(optional, gives players 4 options)</span></label><input style={field} value={f.w3} onChange={set('w3')} /></div>
        <div><label style={lab}>Reference (optional)</label><input style={field} value={f.reference} onChange={set('reference')} placeholder="e.g. Rulebook 8.4.1" /></div>
      </fieldset>
      {error && <p role="alert" style={{ color: BRAND.red, fontWeight: 700, fontSize: 14, margin: '12px 0 0' }}>{error}</p>}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 14 }}>
        {!locked && <button style={small(BRAND.teal)} disabled={busy} onClick={() => save(true)}>Save and approve</button>}
        {!locked && <button style={small()} disabled={busy} onClick={() => save(false)}>Save as draft</button>}
        <button style={small()} onClick={onClose}>{locked ? 'Close' : 'Cancel'}</button>
      </div>
    </div>
  );
}

// ─── spreadsheet import ───

function ImportPanel({ api, showToast, onClose, onDone }) {
  const [rows, setRows] = useState(null);
  const [name, setName] = useState('');
  const [preview, setPreview] = useState(null);
  const [overwrite, setOverwrite] = useState(false);
  const [schedule, setSchedule] = useState(true);
  const [start, setStart] = useState('next');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const fileRef = useRef(null);

  const dry = useCallback(async (r, ow, sch, st) => {
    setBusy(true); setError('');
    try { setPreview(await api('admin/questions/import', { method: 'POST', body: JSON.stringify({ rows: r, overwrite: ow, schedule: sch, start: st, dryRun: true }) })); }
    catch (e) { setError(e.message); setPreview(null); } finally { setBusy(false); }
  }, [api]);

  async function onFile(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(''); setPreview(null); setName(file.name);
    try {
      const mapped = mapRows(await readSpreadsheet(file));
      if (!mapped.length) throw new Error('The file has headings but no questions under them.');
      setRows(mapped);
      await dry(mapped, overwrite, schedule, start);
    } catch (err) { setRows(null); setError(err.message); }
  }

  async function run() {
    setBusy(true); setError('');
    try {
      const j = await api('admin/questions/import', { method: 'POST', body: JSON.stringify({ rows, overwrite, schedule, start }) });
      showToast(`Imported: ${j.added} added${j.updated ? `, ${j.updated} updated` : ''}${j.skipped ? `, ${j.skipped} already there` : ''}${j.scheduled?.length ? `, ${j.scheduled.length} quiz${j.scheduled.length === 1 ? '' : 'zes'} scheduled` : ''}`);
      onDone();
    } catch (err) { setError(err.message); } finally { setBusy(false); }
  }

  function template() {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([TEMPLATE], { type: 'text/csv' }));
    a.download = 'weekly-quiz-template.csv';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 3000);
  }

  return (
    <div style={{ ...card, borderColor: BRAND.teal, borderWidth: 2, marginBottom: 16 }}>
      <h3 style={{ fontFamily: DISPLAY, fontSize: 17, fontWeight: 800, margin: '0 0 6px' }}>Import questions from a spreadsheet</h3>
      <p style={{ fontSize: 14, color: BRAND.grey, margin: '0 0 12px', lineHeight: 1.55 }}>
        Use an Excel (.xlsx) or CSV file with headings in the first row. Your question bank layout works as it is: <strong>Set</strong>, <strong>Q#</strong>, <strong>Difficulty</strong> (Easy, Medium or Hard), <strong>Question</strong>, <strong>Option A</strong> to <strong>Option D</strong>, <strong>Correct Answer</strong> (a letter) and <strong>Reference</strong>.
        A simpler layout also works: Level, Question, Correct Answer, Wrong Answer 1, 2 and 3.
        Each <strong>Set</strong> of 10 becomes one weekly quiz, in order. Questions already in the bank are skipped.
      </p>
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
        <button style={small()} onClick={template}>Download the template</button>
        <input ref={fileRef} type="file" accept=".xlsx,.csv,.txt" onChange={onFile} style={{ fontSize: 14 }} />
      </div>
      {name && <p style={{ fontSize: 13, color: BRAND.grey, margin: '10px 0 0' }}>File: {name}{rows ? ` · ${rows.length} rows found` : ''}</p>}
      {error && <p role="alert" style={{ color: BRAND.red, fontWeight: 700, fontSize: 14, margin: '12px 0 0' }}>{error}</p>}
      {preview && (
        <div style={{ marginTop: 14 }}>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <span style={chip('#dcfce7', '#166534')}>{preview.wouldAdd} will be added</span>
            {preview.wouldUpdate > 0 && <span style={chip('#e0f2fe', '#075985')}>{preview.wouldUpdate} will be updated</span>}
            {preview.skipped > 0 && <span style={chip(BRAND.offWhite, BRAND.grey)}>{preview.skipped} already in the bank</span>}
            {preview.errors.length > 0 && <span style={chip('#fee2e2', '#991b1b')}>{preview.errors.length} with problems</span>}
          </div>
          {preview.errors.length > 0 && (
            <ul style={{ margin: '10px 0 0', paddingLeft: 20, fontSize: 13.5, color: '#991b1b', maxHeight: 160, overflow: 'auto' }}>
              {preview.errors.slice(0, 50).map((e, i) => <li key={i}>Row {e.row}: {e.message}</li>)}
            </ul>
          )}
          <label style={{ display: 'flex', gap: 8, alignItems: 'center', margin: '14px 0', fontSize: 14, cursor: 'pointer' }}>
            <input type="checkbox" checked={overwrite} onChange={(e) => { setOverwrite(e.target.checked); dry(rows, e.target.checked, schedule, start); }} /> Also update questions that are already in the bank (matched by level and question text)
          </label>
          {rows.some((r) => r.set !== '') && (
            <div style={{ margin: '0 0 14px', padding: '12px 14px', background: BRAND.offWhite, borderRadius: 12 }}>
              <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 14, fontWeight: 700, cursor: 'pointer' }}>
                <input type="checkbox" checked={schedule} onChange={(e) => { setSchedule(e.target.checked); dry(rows, overwrite, e.target.checked, start); }} /> Schedule each Set as a weekly quiz
              </label>
              {schedule && (
                <div style={{ marginTop: 8, display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', fontSize: 14 }}>
                  First quiz opens
                  <select style={{ ...field, width: 'auto' }} value={start} onChange={(e) => { setStart(e.target.value); dry(rows, overwrite, schedule, e.target.value); }}>
                    <option value="next">next Monday</option>
                    <option value="current">this week (the Monday just gone)</option>
                  </select>
                  <span style={{ color: BRAND.grey }}>Weeks that already have a quiz are skipped.</span>
                </div>
              )}
              {preview.scheduled?.length > 0 && (
                <ul style={{ margin: '10px 0 0', paddingLeft: 20, fontSize: 13.5, lineHeight: 1.6 }}>
                  {preview.scheduled.map((x) => <li key={x.set}>Set {x.set}: {x.label}</li>)}
                </ul>
              )}
              {preview.setNotes?.length > 0 && (
                <ul style={{ margin: '8px 0 0', paddingLeft: 20, fontSize: 13.5, color: '#92400e' }}>
                  {preview.setNotes.map((x) => <li key={x.set}>Set {x.set} {x.message}.</li>)}
                </ul>
              )}
            </div>
          )}
        </div>
      )}
      <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
        <button style={{ ...small(BRAND.teal), opacity: busy || !preview || !(preview.wouldAdd + preview.wouldUpdate + (preview.scheduled?.length || 0)) ? 0.5 : 1 }} disabled={busy || !preview || !(preview.wouldAdd + preview.wouldUpdate + (preview.scheduled?.length || 0))} onClick={run}>{busy ? 'Working…' : 'Import now'}</button>
        <button style={small()} onClick={onClose}>Cancel</button>
      </div>
    </div>
  );
}

// ─────────────────────────── schedule ───────────────────────────

function Schedule({ password, showToast }) {
  const api = useApi(password);
  const [weeks, setWeeks] = useState(null);
  const [bank, setBank] = useState(null);
  const [error, setError] = useState('');
  const [open, setOpen] = useState(null);
  const [count, setCount] = useState(13);
  const [warnings, setWarnings] = useState([]);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    Promise.all([api('admin/quizzes?weeks=26'), api('admin/questions')]).then(([a, b]) => { setWeeks(a.weeks); setBank(b.questions); }).catch((e) => setError(e.message));
  }, [api]);
  useEffect(load, [load]);

  async function autofill() {
    setBusy(true); setWarnings([]);
    try {
      const j = await api('admin/quizzes/autofill', { method: 'POST', body: JSON.stringify({ weeks: count }) });
      setWarnings(j.warnings);
      showToast(j.filled.length ? `Filled ${j.filled.length} week${j.filled.length === 1 ? '' : 's'}` : 'Nothing to fill');
      load();
    } catch (e) { showToast(e.message); } finally { setBusy(false); }
  }

  async function replace(week, idx, newId) {
    const ids = week.questions.map((q) => q.id);
    ids[idx] = newId;
    try { await api(`admin/quizzes/${week.start}`, { method: 'PUT', body: JSON.stringify({ questionIds: ids }) }); showToast('Question swapped'); load(); }
    catch (e) { showToast(e.message); }
  }
  async function clear(week) {
    if (!confirm(`Clear the quiz for ${week.label}?`)) return;
    try { await api(`admin/quizzes/${week.start}`, { method: 'DELETE' }); showToast('Week cleared'); load(); } catch (e) { showToast(e.message); }
  }

  if (error) return <Loading error={error} />;
  if (!weeks || !bank) return <Loading />;
  const usedIds = new Set(weeks.flatMap((w) => (w.questions || []).map((q) => q.id)));
  const filled = weeks.filter((w) => w.questions).length;

  return (
    <>
      <div style={{ ...card, marginBottom: 16 }}>
        <h2 style={{ fontFamily: DISPLAY, fontSize: 17, fontWeight: 800, margin: '0 0 4px' }}>Fill the schedule automatically</h2>
        <p style={{ fontSize: 14, color: BRAND.grey, margin: '0 0 12px', lineHeight: 1.55 }}>
          Auto-fill gives each quiz 2 questions from each of the 5 levels, easy to hard. Imported sets keep their own order. Only questions marked <strong>Ready</strong> are used, and a question is not repeated until the others have been used. Weeks that already have a quiz are left alone. Each quiz opens by itself on its Monday at midnight.
        </p>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          <label style={{ fontSize: 14, fontWeight: 700 }}>Weeks to fill</label>
          <input type="number" min={1} max={26} value={count} onChange={(e) => setCount(e.target.value)} style={{ ...field, width: 90 }} />
          <button style={small(BRAND.teal)} disabled={busy} onClick={autofill}>{busy ? 'Working…' : 'Auto-fill'}</button>
          <span style={{ fontSize: 13.5, color: BRAND.grey }}>{filled} of the next {weeks.length} weeks are filled</span>
        </div>
        {warnings.length > 0 && <ul style={{ margin: '12px 0 0', paddingLeft: 20, fontSize: 13.5, color: '#92400e' }}>{warnings.map((w, i) => <li key={i}>{w}</li>)}</ul>}
      </div>

      <div style={{ display: 'grid', gap: 10 }}>
        {weeks.map((w) => {
          const locked = w.started > 0;
          const isOpen = open === w.start;
          return (
            <div key={w.start} style={{ ...card, padding: 0, borderColor: w.isCurrent ? BRAND.teal : BRAND.greyLight, borderWidth: w.isCurrent ? 2 : 1 }}>
              <button onClick={() => setOpen(isOpen ? null : w.start)} style={{ width: '100%', textAlign: 'left', background: 'none', border: 'none', padding: '14px 18px', cursor: 'pointer', fontFamily: 'inherit', display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                <span style={{ fontWeight: 800, fontSize: 15 }}>{w.label}</span>
                {w.isCurrent && <span style={chip(BRAND.teal, '#fff')}>This week</span>}
                {w.questions ? <span style={chip('#dcfce7', '#166534')}>Quiz ready</span> : <span style={chip('#fee2e2', '#991b1b')}>Empty</span>}
                {locked && <span style={chip(BRAND.purpleLight, '#3b0f9e')}>{w.started} playing · {w.finished} finished</span>}
                <span style={{ marginLeft: 'auto', color: BRAND.grey, fontSize: 13 }}>{isOpen ? 'Hide' : 'Show'}</span>
              </button>
              {isOpen && (
                <div style={{ padding: '0 18px 18px', borderTop: `1px solid ${BRAND.greyLight}` }}>
                  {!w.questions ? <p style={{ color: BRAND.grey, fontSize: 14 }}>Nothing here yet. Use Auto-fill above.</p> : (
                    <div style={{ display: 'grid', gap: 8, marginTop: 12 }}>
                      {w.questions.map((q, i) => (
                        <div key={q.id} style={{ display: 'flex', gap: 10, alignItems: 'flex-start', padding: '10px 12px', background: BRAND.offWhite, borderRadius: 12 }}>
                          <span style={{ fontFamily: DISPLAY, fontWeight: 900, width: 26, color: BRAND.purple }}>{i + 1}</span>
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <div style={{ fontWeight: 600, fontSize: 14.5, lineHeight: 1.4 }}>{q.question}</div>
                            <div style={{ fontSize: 13, color: BRAND.green, marginTop: 2 }}>✓ {q.answer}</div>
                            <div style={{ fontSize: 12, color: BRAND.grey }}>Level {q.level}</div>
                          </div>
                          {!locked && (
                            <select aria-label={`Swap question ${i + 1}`} style={{ ...field, width: 130, padding: '7px 8px', fontSize: 13 }} value="" onChange={(e) => e.target.value && replace(w, i, e.target.value)}>
                              <option value="">Swap…</option>
                              {bank.filter((b) => b.level === q.level && b.options_status === 'approved' && b.wrong_answers.length >= 2 && !usedIds.has(b.id)).map((b) => <option key={b.id} value={b.id}>{b.question.slice(0, 70)}</option>)}
                            </select>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                  <div style={{ display: 'flex', gap: 8, marginTop: 12, alignItems: 'center', flexWrap: 'wrap' }}>
                    {w.questions && !locked && <button style={{ ...small(), color: BRAND.red }} onClick={() => clear(w)}>Clear this week</button>}
                    {locked && <span style={{ fontSize: 13, color: BRAND.grey }}>Players have started this quiz, so it can no longer be changed.</span>}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </>
  );
}

// ─────────────────────────── promo picture ───────────────────────────

function Promo({ password, showToast }) {
  const api = useApi(password);
  const [o, setO] = useState(null);
  const [format, setFormat] = useState('story');
  const [img, setImg] = useState(null);
  const canvasRef = useRef(null);
  useEffect(() => { api('admin/overview').then(setO).catch((e) => showToast(e.message)); }, [api, showToast]);

  useEffect(() => {
    if (!o) return;
    let live = true;
    setImg(null);
    drawPromoImage({ weekLabel: o.week.label, format }).then((c) => { if (live) { canvasRef.current = c; setImg(c.toDataURL('image/png')); } });
    return () => { live = false; };
  }, [o, format]);

  if (!o) return <Loading />;
  const message = `🐴 The Laska Legacy Weekly Quiz is out!\n10 questions about Western Mounted Games and horse knowledge. 15 seconds each, easy to hard, one go. Free to play.\nCan you get 10/10? ${QUIZ_URL}`;

  async function share() {
    const how = await shareOrDownload(canvasRef.current, { filename: `laska-legacy-quiz-promo-${format}.png`, text: message });
    if (how !== 'cancelled') {
      api('admin/shared', { method: 'POST', body: JSON.stringify({ weekStart: o.week.start }) }).then(() => setO((p) => ({ ...p, week: { ...p.week, sharedAt: new Date().toISOString() } }))).catch(() => {});
      showToast(how === 'shared' ? 'Shared' : 'Picture downloaded');
    }
  }

  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 20, alignItems: 'start' }}>
      <div style={{ ...card, textAlign: 'center' }}>
        <div style={{ display: 'flex', gap: 6, justifyContent: 'center', marginBottom: 14 }}>
          {[['story', 'Story (WhatsApp Status, Instagram)'], ['square', 'Square (posts, chats)']].map(([k, l]) => (
            <button key={k} onClick={() => setFormat(k)} style={{ ...small(format === k ? BRAND.black : null), fontSize: 12 }}>{l}</button>
          ))}
        </div>
        {img ? <img src={img} alt="Promo picture preview" style={{ display: 'block', margin: '0 auto', width: format === 'story' ? 'min(260px, 80%)' : 'min(380px, 100%)', borderRadius: 14, boxShadow: '0 10px 30px rgba(0,0,0,0.25)' }} /> : <p style={{ color: BRAND.grey, padding: 40 }}>Making the picture…</p>}
      </div>
      <div style={card}>
        <h2 style={{ fontFamily: DISPLAY, fontSize: 18, fontWeight: 800, margin: '0 0 6px' }}>Share the quiz</h2>
        <p style={{ fontSize: 14, color: BRAND.grey, lineHeight: 1.55, margin: '0 0 14px' }}>
          The picture has this week’s dates and a QR code that opens the quiz. On your phone, <strong>Share picture</strong> opens WhatsApp and the other apps with the picture attached.
        </p>
        <div style={{ display: 'grid', gap: 8 }}>
          <button style={small(BRAND.teal)} disabled={!img} onClick={share}>Share picture</button>
          <button style={small()} disabled={!img} onClick={() => { const a = document.createElement('a'); a.href = img; a.download = `laska-legacy-quiz-promo-${format}.png`; a.click(); }}>Download picture</button>
          <a style={{ ...small(), textDecoration: 'none', textAlign: 'center', display: 'block' }} href={`https://wa.me/?text=${encodeURIComponent(message)}`} target="_blank" rel="noreferrer">Open WhatsApp with the message</a>
          <button style={small()} onClick={() => { navigator.clipboard?.writeText(message); showToast('Message copied'); }}>Copy the message</button>
        </div>
        <label style={{ ...lab, marginTop: 18 }}>Message</label>
        <textarea readOnly style={{ ...field, minHeight: 130, fontSize: 14 }} value={message} />
        <p style={{ fontSize: 13, color: BRAND.grey, margin: '12px 0 0' }}>{o.week.sharedAt ? `Marked as shared on ${fmtDate(o.week.sharedAt)}.` : 'Sharing or downloading marks this week as done and clears the reminder on your dashboard.'}</p>
      </div>
    </div>
  );
}

// ─────────────────────────── players ───────────────────────────

function Players({ password, showToast }) {
  const api = useApi(password);
  const [rows, setRows] = useState(null);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [temp, setTemp] = useState(null);

  const load = useCallback(() => { api('admin/players').then((j) => setRows(j.players)).catch((e) => setError(e.message)); }, [api]);
  useEffect(load, [load]);

  async function reset(p) {
    if (!confirm(`Reset the password for ${p.username}? They will be signed out everywhere.`)) return;
    try { setTemp(await api(`admin/players/${p.id}/reset`, { method: 'POST', body: '{}' })); load(); } catch (e) { showToast(e.message); }
  }
  async function block(p) {
    try { await api(`admin/players/${p.id}/block`, { method: 'POST', body: JSON.stringify({ blocked: !p.blocked }) }); showToast(p.blocked ? 'Player restored' : 'Player paused'); load(); } catch (e) { showToast(e.message); }
  }
  async function remove(p) {
    if (!confirm(`Permanently delete ${p.username} and all their results? This cannot be undone.`)) return;
    try { await api(`admin/players/${p.id}`, { method: 'DELETE' }); showToast('Player deleted'); load(); } catch (e) { showToast(e.message); }
  }

  if (error) return <Loading error={error} />;
  if (!rows) return <Loading />;
  const shown = rows.filter((p) => !search || `${p.username} ${p.email || ''} ${p.phone || ''}`.toLowerCase().includes(search.toLowerCase()));
  const waLink = (p, pw) => `https://wa.me/${(p.phone || '').replace(/\D/g, '')}?text=${encodeURIComponent(`Hi ${p.username}! Your Laska Legacy quiz password has been reset. Your temporary password is: ${pw}\nLog in at ${QUIZ_URL} and change it under "Change my password".`)}`;

  return (
    <>
      {temp && (
        <div style={{ ...card, borderColor: BRAND.teal, borderWidth: 2, marginBottom: 14, background: BRAND.tealLight }}>
          <div style={{ fontWeight: 800, marginBottom: 4 }}>New password for {temp.username}</div>
          <div style={{ fontFamily: 'monospace', fontSize: 24, fontWeight: 800, letterSpacing: 2, margin: '6px 0' }}>{temp.password}</div>
          <p style={{ fontSize: 13.5, color: BRAND.grey, margin: '0 0 10px' }}>Send it to the player. This is the only time you will see it. They can change it after logging in.</p>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button style={small()} onClick={() => { navigator.clipboard?.writeText(temp.password); showToast('Copied'); }}>Copy</button>
            {rows.find((p) => p.username === temp.username)?.phone && <a style={{ ...small(BRAND.green), textDecoration: 'none' }} href={waLink(rows.find((p) => p.username === temp.username), temp.password)} target="_blank" rel="noreferrer">Send on WhatsApp</a>}
            <button style={small()} onClick={() => setTemp(null)}>Done</button>
          </div>
        </div>
      )}
      <input style={{ ...field, marginBottom: 14 }} placeholder="Search players…" value={search} onChange={(e) => setSearch(e.target.value)} />
      <p style={{ fontSize: 13.5, color: BRAND.grey, margin: '0 0 10px' }}>{rows.length} player{rows.length === 1 ? '' : 's'}. Emails and cell numbers are only visible to you.</p>
      {!shown.length && <p style={{ textAlign: 'center', color: BRAND.grey, padding: 30 }}>No players yet.</p>}
      <div style={{ display: 'grid', gap: 8 }}>
        {shown.map((p) => (
          <div key={p.id} style={{ ...card, padding: 14, display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
            <div style={{ flex: '1 1 220px', minWidth: 0 }}>
              <div style={{ fontWeight: 800, fontSize: 15.5 }}>{p.username} {p.blocked && <span style={chip('#fee2e2', '#991b1b')}>Paused</span>}</div>
              <div style={{ fontSize: 13, color: BRAND.grey, marginTop: 2 }}>{[p.email, p.phone].filter(Boolean).join(' · ') || 'No contact details'}</div>
              <div style={{ fontSize: 12.5, color: BRAND.grey }}>Joined {fmtDate(p.created_at)} · Played {p.played}{p.best != null ? ` · Best ${p.best}/10` : ''}</div>
            </div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              <button style={small()} onClick={() => reset(p)}>Reset password</button>
              <button style={small()} onClick={() => block(p)}>{p.blocked ? 'Restore' : 'Pause'}</button>
              <button style={{ ...small(), color: BRAND.red }} onClick={() => remove(p)}>Delete</button>
            </div>
          </div>
        ))}
      </div>
    </>
  );
}

// ─────────────────────────── monthly challenge ───────────────────────────

function monthOptions() {
  const out = [];
  const d = new Date();
  for (let i = -1; i < 4; i++) {
    const x = new Date(d.getFullYear(), d.getMonth() + i, 1);
    out.push({ value: `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}`, label: x.toLocaleDateString('en-ZA', { month: 'long', year: 'numeric' }) });
  }
  return out;
}

function Challenge({ password, showToast }) {
  const api = useApi(password);
  const months = useMemo(monthOptions, []);
  const [month, setMonth] = useState(months[1].value);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [f, setF] = useState({ title: '', prize: '', minScore: 7, minQuizzes: 3 });

  const load = useCallback(() => {
    setData(null);
    api(`admin/challenge?month=${month}`).then((j) => {
      setData(j);
      setF(j.challenge ? { title: j.challenge.title, prize: j.challenge.prize, minScore: j.challenge.min_score, minQuizzes: j.challenge.min_quizzes } : { title: '', prize: '', minScore: 7, minQuizzes: 3 });
    }).catch((e) => setError(e.message));
  }, [api, month]);
  useEffect(load, [load]);

  async function save() {
    try { await api('admin/challenge', { method: 'PUT', body: JSON.stringify({ month, ...f, minScore: Number(f.minScore), minQuizzes: Number(f.minQuizzes) }) }); showToast('Challenge saved'); load(); } catch (e) { showToast(e.message); }
  }
  async function pick() {
    if (data.winner && !confirm('A winner is already picked. Pick again?')) return;
    try { const j = await api('admin/challenge/winner', { method: 'POST', body: JSON.stringify({ month }) }); showToast(`Winner: ${j.winner.username}`); load(); } catch (e) { showToast(e.message); }
  }

  if (error) return <Loading error={error} />;
  const set = (k) => (e) => setF((p) => ({ ...p, [k]: e.target.value }));
  const contact = (p) => [p.email, p.phone].filter(Boolean).join(' · ') || 'No contact details';

  return (
    <>
      <div style={{ ...card, marginBottom: 16 }}>
        <p style={{ fontSize: 14, color: BRAND.grey, margin: '0 0 14px', lineHeight: 1.55 }}>
          Players who score at least the minimum in enough of the month’s quizzes qualify for the prize. A quiz counts towards the month its Monday falls in. Players see the challenge, the prize and their progress on the quiz page.
        </p>
        <label style={lab}>Month</label>
        <select style={{ ...field, maxWidth: 260, marginBottom: 14 }} value={month} onChange={(e) => setMonth(e.target.value)}>{months.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}</select>
        {!data ? <Loading /> : (
          <div style={{ display: 'grid', gap: 12 }}>
            <p style={{ margin: 0, fontSize: 13.5, color: BRAND.grey }}>{data.quizzesThisMonth} quiz{data.quizzesThisMonth === 1 ? '' : 'zes'} scheduled in {data.monthName}.</p>
            <div><label style={lab}>Title</label><input style={field} value={f.title} onChange={set('title')} placeholder="e.g. Quiz Champion of the Month" /></div>
            <div><label style={lab}>Prize</label><input style={field} value={f.prize} onChange={set('prize')} placeholder="e.g. A Laska Legacy paracord bridle" /></div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              <div><label style={lab}>Minimum score (out of 10)</label><input type="number" min={1} max={10} style={field} value={f.minScore} onChange={set('minScore')} /></div>
              <div><label style={lab}>In how many quizzes</label><input type="number" min={1} max={6} style={field} value={f.minQuizzes} onChange={set('minQuizzes')} /></div>
            </div>
            <div><button style={small(BRAND.teal)} onClick={save}>{data.challenge ? 'Save changes' : 'Start this challenge'}</button></div>
          </div>
        )}
      </div>

      {data?.challenge && (
        <div style={card}>
          <h2 style={{ fontFamily: DISPLAY, fontSize: 17, fontWeight: 800, margin: '0 0 8px' }}>Qualified so far: {data.qualifiers.length}</h2>
          {data.winner && <p style={{ background: '#dcfce7', borderRadius: 10, padding: '10px 12px', fontWeight: 700, margin: '0 0 12px' }}>Winner: {data.winner.username} · {contact(data.winner)}{data.winner.phone && <> · <a href={`https://wa.me/${data.winner.phone.replace(/\D/g, '')}`} target="_blank" rel="noreferrer" style={{ color: BRAND.tealDark }}>WhatsApp</a></>}</p>}
          {!data.qualifiers.length ? <p style={{ color: BRAND.grey, margin: 0 }}>Nobody has qualified yet.</p> : (
            <div style={{ display: 'grid', gap: 6, marginBottom: 14 }}>
              {data.qualifiers.map((p) => (
                <div key={p.id} style={{ display: 'flex', gap: 10, padding: '9px 12px', background: BRAND.offWhite, borderRadius: 10, flexWrap: 'wrap' }}>
                  <strong>{p.username}</strong><span style={{ color: BRAND.grey, fontSize: 13.5 }}>{contact(p)}</span><span style={{ marginLeft: 'auto', fontSize: 13, fontWeight: 700 }}>{p.qualifyingQuizzes} qualifying quizzes</span>
                </div>
              ))}
            </div>
          )}
          <button style={small(BRAND.purple)} disabled={!data.qualifiers.length} onClick={pick}>Pick a random winner</button>
        </div>
      )}
    </>
  );
}
