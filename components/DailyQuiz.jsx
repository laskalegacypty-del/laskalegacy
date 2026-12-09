'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { QUESTION_SECONDS, QUIZ_URL, weekLabel as fmtWeek } from '@/lib/dailyquiz/shared';
import { drawResultImage, shareOrDownload } from '@/lib/dailyquiz/images';

const BRAND = {
  teal: '#0097b2', purple: '#5e17eb', black: '#000000', white: '#ffffff', offWhite: '#f7f8fa',
  tealDark: '#007a91', tealLight: '#e6f6f9', purpleLight: '#f0e8fd', grey: '#6b7280', greyLight: '#e5e7eb', red: '#dc2626', green: '#16a34a',
};
const DISPLAY = "'Montserrat', sans-serif";

async function api(path, { method = 'GET', body } = {}) {
  try {
    const res = await fetch(`/api/websites/dq/${path}`, {
      method, credentials: 'same-origin',
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) return { ok: false, status: res.status, error: data.error || 'Something went wrong. Please try again.' };
    return { ok: true, data };
  } catch {
    return { ok: false, status: 0, error: 'No connection. Check your signal and try again.' };
  }
}

const card = { background: BRAND.white, border: `1px solid ${BRAND.greyLight}`, borderRadius: 18, padding: 24 };
const h2 = { fontFamily: DISPLAY, fontSize: 22, fontWeight: 800, margin: '0 0 6px', color: BRAND.black };
const btn = (bg = BRAND.black, color = BRAND.white) => ({ padding: '15px 26px', minHeight: 50, borderRadius: 12, border: 'none', background: bg, color, fontSize: 16, fontWeight: 800, cursor: 'pointer', fontFamily: 'inherit' });
const input = { width: '100%', boxSizing: 'border-box', padding: '13px 14px', minHeight: 48, borderRadius: 10, border: `1.5px solid ${BRAND.greyLight}`, fontSize: 16, fontFamily: 'inherit', background: BRAND.white, color: BRAND.black };

// ─────────────────────────── page shell ───────────────────────────

export default function DailyQuiz() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    const r = await api('home');
    if (r.ok) { setData(r.data); setError(''); } else setError(r.error);
  }, []);
  useEffect(() => { load(); }, [load]);

  async function logout() {
    await api('logout', { method: 'POST' });
    await load();
    window.scrollTo?.({ top: 0 });
  }

  return (
    <div style={{ minHeight: '100vh', background: BRAND.offWhite, fontFamily: "'Inter', sans-serif", color: BRAND.black }}>
      <link href="https://fonts.googleapis.com/css2?family=Montserrat:wght@600;700;800;900&family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet" />
      <style>{`
        *, *::before, *::after { box-sizing: border-box; }
        .dq-opt { transition: transform .12s ease, background .12s ease, border-color .12s ease; }
        .dq-opt:hover:not(:disabled) { border-color: ${BRAND.teal}; background: ${BRAND.tealLight}; }
        .dq-opt:active:not(:disabled) { transform: scale(0.985); }
        .dq-input:focus { outline: none; border-color: ${BRAND.teal} !important; }
        @keyframes dqPop { from { opacity: 0; transform: translateY(14px) scale(.98); } to { opacity: 1; transform: none; } }
        .dq-pop { animation: dqPop .4s ease both; }
        @media (prefers-reduced-motion: reduce) { .dq-pop { animation: none; } .dq-opt { transition: none; } }
        .dq-grid { display: grid; gap: 14px; grid-template-columns: repeat(auto-fit, minmax(250px, 1fr)); }
        .dq-link { background: none; border: none; padding: 0; color: ${BRAND.teal}; font-weight: 700; cursor: pointer; font-family: inherit; font-size: inherit; text-decoration: underline; }
      `}</style>

      <header style={{ background: BRAND.black }}>
        <div style={{ maxWidth: 1000, margin: '0 auto', padding: '0 20px', height: 64, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          <a href="/" style={{ display: 'flex', alignItems: 'center', gap: 10, textDecoration: 'none' }}>
            <img src="/logo-white.png" alt="Laska Legacy" style={{ height: 34 }} />
            <span style={{ fontFamily: DISPLAY, fontWeight: 800, color: BRAND.white, letterSpacing: 1, fontSize: 15 }}>LASKA LEGACY</span>
          </a>
          <div style={{ display: 'flex', alignItems: 'center', gap: 14, fontSize: 13 }}>
            {data?.player && <span style={{ color: 'rgba(255,255,255,0.75)' }}>{data.player.username}</span>}
            {data?.player && <button onClick={logout} className="dq-link" style={{ color: '#5fd3e8', textDecoration: 'none' }}>Log out</button>}
            <a href="/" style={{ color: 'rgba(255,255,255,0.7)', textDecoration: 'none', fontWeight: 600 }}>← Shop</a>
          </div>
        </div>
      </header>

      <main style={{ maxWidth: 1000, margin: '0 auto', padding: '28px 20px 80px' }}>
        {error && !data && (
          <div style={{ ...card, textAlign: 'center' }}>
            <p style={{ color: BRAND.red, fontWeight: 700, margin: '0 0 14px' }}>{error}</p>
            <button style={btn()} onClick={load}>Try again</button>
          </div>
        )}
        {!data && !error && <p style={{ textAlign: 'center', color: BRAND.grey, padding: 60 }}>Loading…</p>}
        {data && (data.player
          ? <PlayerView data={data} setData={setData} reload={load} />
          : <Landing data={data} reload={load} />)}
      </main>
    </div>
  );
}

// ─────────────────────────── landing + sign up / log in ───────────────────────────

const STEPS = [
  ['1', 'Make a free profile', 'Pick a username and password. That is all you need.'],
  ['2', 'A new quiz every Monday', 'It opens Monday morning and stays open until Sunday night. Play any day you like.'],
  ['3', '10 questions, 4 options', 'You get 15 seconds for each question. They start easy and get harder, from 1 to 10.'],
  ['4', 'No peeking, no retakes', 'You only find out what you got right at the very end, and you get one go per week.'],
  ['5', 'Share and compete', 'Share a Laska Legacy picture of your score, climb the weekly leaderboard and keep your streak going.'],
];

function Landing({ data, reload }) {
  const [mode, setMode] = useState('signup');
  const authRef = useRef(null);
  const jump = (m) => { setMode(m); authRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }); };

  return (
    <>
      <section style={{ background: `linear-gradient(135deg, ${BRAND.black} 55%, #2a0e6e 100%)`, borderRadius: 22, padding: 'clamp(28px, 6vw, 56px)', color: BRAND.white, marginBottom: 22 }}>
        <div style={{ fontSize: 12, fontWeight: 800, letterSpacing: 3, color: '#5fd3e8', textTransform: 'uppercase', marginBottom: 12 }}>Western Mounted Games &amp; horse knowledge</div>
        <h1 style={{ fontFamily: DISPLAY, fontSize: 'clamp(32px, 6vw, 54px)', fontWeight: 900, lineHeight: 1.08, margin: '0 0 14px', letterSpacing: -1 }}>The Laska Legacy<br />Weekly Quiz</h1>
        <p style={{ fontSize: 17, lineHeight: 1.6, color: 'rgba(255,255,255,0.78)', maxWidth: 560, margin: '0 0 22px' }}>
          Ten questions. Four options each. Fifteen seconds a question. Easy to hard, one go a week, free to play.
        </p>
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 10, background: 'rgba(255,255,255,0.1)', borderRadius: 999, padding: '9px 16px', fontSize: 14, fontWeight: 700, marginBottom: 22 }}>
          <span style={{ width: 9, height: 9, borderRadius: '50%', background: data.hasQuiz ? '#4ade80' : '#fbbf24' }} />
          {data.hasQuiz ? `This week’s quiz is live · closes Sunday night` : `Next quiz opens Monday ${fmtWeek(data.nextWeek.start).split(' –')[0].replace('Mon ', '')}`}
        </div>
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
          <button style={btn(BRAND.teal)} onClick={() => jump('signup')}>Sign up to play</button>
          <button style={{ ...btn('transparent'), border: '2px solid rgba(255,255,255,0.4)' }} onClick={() => jump('login')}>I have a profile</button>
        </div>
      </section>

      <h2 style={{ ...h2, margin: '30px 2px 12px' }}>How it works</h2>
      <div className="dq-grid" style={{ marginBottom: 24 }}>
        {STEPS.map(([n, t, d]) => (
          <div key={n} style={{ ...card, padding: 20 }}>
            <div style={{ width: 34, height: 34, borderRadius: '50%', background: BRAND.tealLight, color: BRAND.tealDark, fontFamily: DISPLAY, fontWeight: 900, display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: 10 }}>{n}</div>
            <div style={{ fontWeight: 800, fontSize: 16, marginBottom: 4 }}>{t}</div>
            <div style={{ fontSize: 14, color: BRAND.grey, lineHeight: 1.5 }}>{d}</div>
          </div>
        ))}
      </div>

      <FairPlay />

      <div ref={authRef} style={{ ...card, maxWidth: 520, margin: '26px auto', scrollMarginTop: 20 }}>
        <div style={{ display: 'flex', gap: 6, background: BRAND.offWhite, borderRadius: 12, padding: 5, marginBottom: 18 }}>
          {[['signup', 'Sign up'], ['login', 'Log in']].map(([k, label]) => (
            <button key={k} onClick={() => setMode(k)} style={{ flex: 1, padding: '11px 8px', borderRadius: 9, border: 'none', cursor: 'pointer', fontFamily: 'inherit', fontWeight: 800, fontSize: 15, background: mode === k ? BRAND.black : 'transparent', color: mode === k ? BRAND.white : BRAND.grey }}>{label}</button>
          ))}
        </div>
        <AuthForm mode={mode} onDone={reload} />
      </div>

      <Challenge challenge={data.challenge} />
      <Leaderboard board={data.board} weekLabel={data.week.label} />
      <LastWeek lastWeek={data.lastWeek} />
    </>
  );
}

function FairPlay() {
  return (
    <section style={{ ...card, borderColor: BRAND.purple, background: BRAND.purpleLight }}>
      <h2 style={{ ...h2, color: '#3b0f9e' }}>Please play fair</h2>
      <p style={{ margin: '0 0 10px', fontSize: 15.5, lineHeight: 1.6, color: '#2d1a63' }}>
        Please be truthful. Answer from your own knowledge only. <strong>Do not use AI</strong> (like ChatGPT), <strong>Google or any other outside source</strong>, and do not ask someone else for the answer.
      </p>
      <p style={{ margin: 0, fontSize: 14.5, lineHeight: 1.6, color: '#2d1a63' }}>
        Please do not share the questions or answers with other players until the week is over. Everyone is playing the same quiz, and the scores only mean something if they are honest. If you are not sure, take a guess. That is half the fun.
      </p>
    </section>
  );
}

function AuthForm({ mode, onDone }) {
  const [f, setF] = useState({ username: '', password: '', email: '', phone: '', fairPlay: false });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [show, setShow] = useState(false);
  const set = (k) => (e) => setF((p) => ({ ...p, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }));
  const signup = mode === 'signup';

  async function submit(e) {
    e.preventDefault();
    setError('');
    if (!f.username.trim() || !f.password) { setError('Enter your username and password.'); return; }
    if (signup && !f.fairPlay) { setError('Please tick the fair play promise to join.'); return; }
    setBusy(true);
    const r = await api(signup ? 'signup' : 'login', { method: 'POST', body: f });
    setBusy(false);
    if (!r.ok) { setError(r.error); return; }
    onDone();
  }

  const label = { display: 'block', fontSize: 13, fontWeight: 700, margin: '14px 0 6px' };
  return (
    <form onSubmit={submit} noValidate>
      <label style={{ ...label, marginTop: 0 }} htmlFor="dq-user">Username</label>
      <input id="dq-user" className="dq-input" style={input} value={f.username} onChange={set('username')} autoComplete="username" autoCapitalize="none" maxLength={20} placeholder={signup ? 'e.g. BarrelQueen' : ''} />
      {signup && <p style={{ fontSize: 12.5, color: BRAND.grey, margin: '5px 0 0' }}>3 to 20 letters, numbers, dots, dashes or underscores. It shows on the leaderboard, so you may prefer not to use your full name.</p>}

      <label style={label} htmlFor="dq-pass">Password</label>
      <div style={{ position: 'relative' }}>
        <input id="dq-pass" className="dq-input" style={{ ...input, paddingRight: 70 }} type={show ? 'text' : 'password'} value={f.password} onChange={set('password')} autoComplete={signup ? 'new-password' : 'current-password'} />
        <button type="button" onClick={() => setShow((s) => !s)} className="dq-link" style={{ position: 'absolute', right: 12, top: '50%', transform: 'translateY(-50%)', fontSize: 13, textDecoration: 'none' }}>{show ? 'Hide' : 'Show'}</button>
      </div>
      {signup && <p style={{ fontSize: 12.5, color: BRAND.grey, margin: '5px 0 0' }}>At least 6 characters.</p>}

      {signup && (
        <>
          <label style={label} htmlFor="dq-email">Email <span style={{ fontWeight: 500, color: BRAND.grey }}>(optional)</span></label>
          <input id="dq-email" className="dq-input" style={input} type="email" value={f.email} onChange={set('email')} autoComplete="email" />
          <label style={label} htmlFor="dq-phone">Cell number <span style={{ fontWeight: 500, color: BRAND.grey }}>(optional)</span></label>
          <input id="dq-phone" className="dq-input" style={input} type="tel" inputMode="tel" value={f.phone} onChange={set('phone')} autoComplete="tel" placeholder="082 123 4567" />
          <p style={{ fontSize: 12.5, color: BRAND.grey, margin: '6px 0 0', lineHeight: 1.5 }}>
            Your email and number are never shown to other players. Laska Legacy only uses them to contact you if you win a prize or need help getting back into your profile.
          </p>
          <label style={{ display: 'flex', gap: 10, alignItems: 'flex-start', margin: '18px 0 0', fontSize: 14.5, lineHeight: 1.5, cursor: 'pointer' }}>
            <input type="checkbox" checked={f.fairPlay} onChange={set('fairPlay')} style={{ width: 22, height: 22, marginTop: 1, accentColor: BRAND.purple, flexShrink: 0 }} />
            <span><strong>I promise to play fair.</strong> I will not use AI, Google or any outside source, and I will not share the answers.</span>
          </label>
        </>
      )}

      {error && <p role="alert" style={{ color: BRAND.red, fontWeight: 700, fontSize: 14, margin: '14px 0 0' }}>{error}</p>}
      <button type="submit" disabled={busy} style={{ ...btn(BRAND.teal), width: '100%', marginTop: 18, opacity: busy ? 0.6 : 1 }}>{busy ? 'One moment…' : signup ? 'Create my profile' : 'Log in'}</button>
      {!signup && <p style={{ fontSize: 13, color: BRAND.grey, margin: '14px 0 0', textAlign: 'center' }}>Forgot your password? Send Laska Legacy a message on WhatsApp and we will reset it for you.</p>}
    </form>
  );
}

// ─────────────────────────── background music ───────────────────────────

const MUSIC_SRC = '/audio/quiz-music.mp3';
const MUSIC_KEY = 'dq_music_off';

// One looping track. Browsers only allow sound after a tap, so play() is called straight from the Start button.
function useQuizMusic(active) {
  const audio = useRef(null);
  const [on, setOn] = useState(true);
  const [blocked, setBlocked] = useState(false);

  useEffect(() => {
    try { if (localStorage.getItem(MUSIC_KEY) === '1') setOn(false); } catch {}
    const a = new Audio(MUSIC_SRC);
    a.loop = true; a.volume = 0.35; a.preload = 'none';
    audio.current = a;
    return () => { a.pause(); audio.current = null; };
  }, []);

  const tryPlay = useCallback(() => {
    const a = audio.current;
    if (!a) return;
    const p = a.play();
    if (p && p.catch) p.then(() => setBlocked(false)).catch(() => setBlocked(true));
  }, []);

  // Music only while a quiz is running; stops at the results and when the tab is hidden.
  useEffect(() => {
    const a = audio.current;
    if (!a) return undefined;
    if (!active || !on) { a.pause(); return undefined; }
    if (a.paused) tryPlay();
    const vis = () => { if (document.hidden) a.pause(); else if (on && active) tryPlay(); };
    document.addEventListener('visibilitychange', vis);
    return () => document.removeEventListener('visibilitychange', vis);
  }, [active, on, tryPlay]);

  const set = useCallback((next) => {
    setOn(next);
    try { localStorage.setItem(MUSIC_KEY, next ? '0' : '1'); } catch {}
    if (next) tryPlay(); else audio.current?.pause();
  }, [tryPlay]);

  return { on, blocked, set, prime: () => { if (on) tryPlay(); } };
}

function MusicToggle({ music, compact }) {
  const live = music.on && !music.blocked;
  const label = live ? 'Music on. Tap to mute' : music.on ? 'Tap to start the music' : 'Music off. Tap to turn on';
  const icon = (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M11 5 6 9H3v6h3l5 4V5z" fill="currentColor" />
      {live ? <><path d="M15.5 8.5a5 5 0 0 1 0 7" /><path d="M18.5 5.5a9 9 0 0 1 0 13" /></> : <><path d="m16 9 5 6" /><path d="m21 9-5 6" /></>}
    </svg>
  );
  const onClick = () => (music.on && music.blocked ? music.set(true) : music.set(!music.on));
  if (compact) {
    return (
      <button type="button" onClick={onClick} aria-label={label} aria-pressed={live} title={label}
        style={{ width: 44, height: 44, borderRadius: '50%', border: `2px solid ${live ? BRAND.teal : BRAND.greyLight}`, background: live ? BRAND.tealLight : BRAND.white, color: live ? BRAND.tealDark : BRAND.grey, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', flexShrink: 0, padding: 0 }}>
        {icon}
      </button>
    );
  }
  return (
    <button type="button" onClick={onClick} aria-pressed={live}
      style={{ display: 'flex', alignItems: 'center', gap: 12, width: '100%', textAlign: 'left', padding: '12px 14px', minHeight: 54, borderRadius: 12, border: `1.5px solid ${live ? BRAND.teal : BRAND.greyLight}`, background: live ? BRAND.tealLight : BRAND.offWhite, color: BRAND.black, fontFamily: 'inherit', cursor: 'pointer', marginBottom: 18 }}>
      <span style={{ color: live ? BRAND.tealDark : BRAND.grey, display: 'flex' }}>{icon}</span>
      <span style={{ flex: 1 }}>
        <span style={{ display: 'block', fontWeight: 800, fontSize: 15 }}>Background music: {music.on ? 'On' : 'Off'}</span>
        <span style={{ display: 'block', fontSize: 12.5, color: BRAND.grey }}>Tap to turn it {music.on ? 'off' : 'on'}. You can also mute it during the quiz.</span>
      </span>
    </button>
  );
}

// ─────────────────────────── signed in ───────────────────────────

function PlayerView({ data, setData, reload }) {
  const [msg, setMsg] = useState('');
  const [starting, setStarting] = useState(false);
  const music = useQuizMusic(data.status === 'in_progress' || starting);

  async function start() {
    music.prime();
    setStarting(true); setMsg('');
    const r = await api('start', { method: 'POST' });
    setStarting(false);
    if (!r.ok) { setMsg(r.error); return; }
    setData((d) => ({ ...d, status: r.data.status, question: r.data.question || null, result: r.data.result || d.result }));
    window.scrollTo?.({ top: 0 });
  }

  async function submitAnswer(index, choice) {
    const r = await api('answer', { method: 'POST', body: { index, choice, weekStart: data.question.weekStart } });
    if (!r.ok) { setMsg(r.error); return false; }
    setMsg('');
    const j = r.data;
    if (j.status === 'finished') setData((d) => ({ ...d, status: 'finished', question: null, result: j.result, streak: j.streak ?? d.streak, board: j.board ?? d.board, justFinished: true }));
    else setData((d) => ({ ...d, status: 'in_progress', question: j.question }));
    return true;
  }

  return (
    <>
      {data.status !== 'in_progress' && (
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', margin: '0 2px 16px' }}>
          <div>
            <div style={{ fontSize: 13, color: BRAND.grey, fontWeight: 600 }}>{data.week.label}</div>
            <h1 style={{ fontFamily: DISPLAY, fontSize: 28, fontWeight: 900, margin: '2px 0 0' }}>Hi, {data.player.username}</h1>
          </div>
          {data.streak > 0 && (
            <div style={{ background: BRAND.purpleLight, color: '#3b0f9e', borderRadius: 999, padding: '8px 16px', fontWeight: 800, fontSize: 14 }}>
              {data.streak} week streak
            </div>
          )}
        </div>
      )}

      {data.status === 'none' && <NoQuiz data={data} />}
      {data.status === 'not_started' && <StartCard data={data} onStart={start} busy={starting} msg={msg} music={music} />}
      {data.status === 'in_progress' && data.question && <Player key={data.question.index} q={data.question} onAnswer={submitAnswer} msg={msg} music={music} />}
      {data.status === 'finished' && data.result && <Results data={data} />}

      {data.status !== 'in_progress' && (
        <>
          <Challenge challenge={data.challenge} />
          <Leaderboard board={data.board} weekLabel={data.week.label} />
          <LastWeek lastWeek={data.lastWeek} />
          <Account />
        </>
      )}
    </>
  );
}

function NoQuiz({ data }) {
  return (
    <section style={{ ...card, textAlign: 'center', padding: 36 }}>
      <h2 style={h2}>No quiz this week yet</h2>
      <p style={{ color: BRAND.grey, margin: '6px 0 0', lineHeight: 1.6 }}>The next quiz opens on Monday ({data.nextWeek.label.split(' –')[0].replace('Mon ', '')}). Check back then.</p>
    </section>
  );
}

function StartCard({ data, onStart, busy, msg, music }) {
  return (
    <section style={{ ...card, padding: 'clamp(22px, 5vw, 36px)' }}>
      <h2 style={h2}>This week’s quiz is ready</h2>
      <p style={{ color: BRAND.grey, margin: '0 0 18px' }}>Open until Sunday night ({data.week.label}).</p>
      <ul style={{ margin: '0 0 20px', paddingLeft: 20, lineHeight: 1.8, fontSize: 15.5 }}>
        <li><strong>10 questions</strong>, easy to hard, with 4 options each.</li>
        <li><strong>{QUESTION_SECONDS} seconds</strong> per question. Once you press Start the clock runs, even if you leave the page, so find a quiet moment first.</li>
        <li>You find out your answers at the end. <strong>One go only.</strong></li>
      </ul>
      <p style={{ margin: '0 0 18px', padding: '12px 14px', borderRadius: 12, background: BRAND.purpleLight, color: '#3b0f9e', fontSize: 14.5, lineHeight: 1.5 }}>
        <strong>Play fair:</strong> your own knowledge only. No AI, no Google, no asking a friend.
      </p>
      <MusicToggle music={music} />
      {msg && <p role="alert" style={{ color: BRAND.red, fontWeight: 700 }}>{msg}</p>}
      <button style={{ ...btn(BRAND.teal), opacity: busy ? 0.6 : 1 }} disabled={busy} onClick={onStart}>{busy ? 'Starting…' : 'I’ll play fair. Start the quiz'}</button>
    </section>
  );
}

// ─────────────────────────── a question ───────────────────────────

function Player({ q, onAnswer, msg, music }) {
  const deadline = useRef(Date.now() + q.secondsLeft * 1000);
  const sent = useRef(false);
  const lastTry = useRef(0);
  const [left, setLeft] = useState(q.secondsLeft);
  const [picked, setPicked] = useState(null);

  const send = useCallback(async (choice) => {
    if (sent.current || Date.now() - lastTry.current < 1500) return;
    sent.current = true; lastTry.current = Date.now();
    setPicked(choice);
    const ok = await onAnswer(q.index, choice);
    if (!ok) { sent.current = false; setPicked(null); }
  }, [onAnswer, q.index]);

  useEffect(() => {
    const t = setInterval(() => {
      const l = Math.max(0, (deadline.current - Date.now()) / 1000);
      setLeft(l);
      if (l <= 0) send(null);
    }, 100);
    return () => clearInterval(t);
  }, [send]);

  const R = 34, C = 2 * Math.PI * R;
  const urgent = left <= 5;

  return (
    <section className="dq-pop" style={{ ...card, padding: 'clamp(18px, 4vw, 32px)' }} aria-live="polite">
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 14 }}>
        <div>
          <div style={{ fontSize: 12, fontWeight: 800, letterSpacing: 2, color: BRAND.grey, textTransform: 'uppercase' }}>Question {q.index + 1} of {q.total}</div>
          
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexShrink: 0 }}>
        <MusicToggle music={music} compact />
        <div role="timer" aria-label={`${Math.ceil(left)} seconds left`} style={{ position: 'relative', width: 80, height: 80, flexShrink: 0 }}>
          <svg width="80" height="80" viewBox="0 0 80 80" style={{ transform: 'rotate(-90deg)' }}>
            <circle cx="40" cy="40" r={R} fill="none" stroke={BRAND.greyLight} strokeWidth="7" />
            <circle cx="40" cy="40" r={R} fill="none" stroke={urgent ? BRAND.red : BRAND.teal} strokeWidth="7" strokeLinecap="round" strokeDasharray={C} strokeDashoffset={C * (1 - left / QUESTION_SECONDS)} />
          </svg>
          <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: DISPLAY, fontWeight: 900, fontSize: 26, color: urgent ? BRAND.red : BRAND.black }}>{Math.ceil(left)}</div>
        </div>
        </div>
      </div>

      <div style={{ display: 'flex', gap: 5, marginBottom: 20 }}>
        {Array.from({ length: q.total }, (_, i) => (
          <span key={i} style={{ flex: 1, height: 6, borderRadius: 3, background: i < q.index ? BRAND.teal : i === q.index ? BRAND.purple : BRAND.greyLight }} />
        ))}
      </div>

      <h2 style={{ fontFamily: DISPLAY, fontSize: 'clamp(21px, 4.6vw, 28px)', fontWeight: 800, lineHeight: 1.3, margin: '0 0 22px' }}>{q.text}</h2>

      <div style={{ display: 'grid', gap: 12 }}>
        {q.options.map((o, i) => (
          <button key={i} className="dq-opt" disabled={picked !== null} onClick={() => send(i)}
            style={{ textAlign: 'left', padding: '16px 18px', minHeight: 60, borderRadius: 14, fontFamily: 'inherit', fontSize: 17, fontWeight: 600, lineHeight: 1.4, cursor: picked !== null ? 'default' : 'pointer', color: BRAND.black,
              border: `2px solid ${picked === i ? BRAND.purple : BRAND.greyLight}`, background: picked === i ? BRAND.purpleLight : BRAND.white, display: 'flex', gap: 14, alignItems: 'center' }}>
            <span style={{ width: 32, height: 32, borderRadius: '50%', background: picked === i ? BRAND.purple : BRAND.offWhite, color: picked === i ? BRAND.white : BRAND.grey, fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>{'ABCD'[i]}</span>
            <span>{o}</span>
          </button>
        ))}
      </div>
      {msg && <p role="alert" style={{ color: BRAND.red, fontWeight: 700, margin: '16px 0 0' }}>{msg} Tap your answer again.</p>}
      <p style={{ fontSize: 12.5, color: BRAND.grey, margin: '18px 0 0', textAlign: 'center' }}>You will see how you did at the end.</p>
    </section>
  );
}

// ─────────────────────────── results + sharing ───────────────────────────

function Results({ data }) {
  const r = data.result;
  const outcomes = r.items.map((i) => i.ok);
  const [img, setImg] = useState(null);
  const [note, setNote] = useState('');
  const canvasRef = useRef(null);
  const me = data.board?.me;

  useEffect(() => {
    let live = true;
    drawResultImage({ username: data.player.username, score: r.score, title: r.title, weekLabel: data.week.label, outcomes, streak: data.streak, rank: me?.rank, total: data.board?.total })
      .then((canvas) => { if (live) { canvasRef.current = canvas; setImg(canvas.toDataURL('image/png')); } })
      .catch(() => {});
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [r.score, data.streak, me?.rank, data.board?.total]);

  useEffect(() => {
    if (data.justFinished && r.score >= 7) import('canvas-confetti').then(({ default: confetti }) => {
      confetti({ particleCount: 140, spread: 80, origin: { y: 0.4 }, colors: ['#0097b2', '#5e17eb', '#facc15', '#ffffff'] });
    }).catch(() => {});
  }, [data.justFinished, r.score]);

  const text = `Laska Legacy Weekly WMG Quiz 🐴\n${data.week.label}\nI scored ${r.score}/10, ${r.title}!\n${outcomes.map((o) => (o ? '✅' : '❌')).join('')}\nCan you beat me? ${QUIZ_URL}`;

  async function share() {
    if (!canvasRef.current) return;
    const how = await shareOrDownload(canvasRef.current, { filename: `laska-legacy-quiz-${data.week.start}.png`, text });
    if (how === 'downloaded') setNote('Picture saved. Share it from your gallery or Photos.');
  }
  async function copy() {
    try { await navigator.clipboard.writeText(text); setNote('Copied. Paste it into WhatsApp or anywhere.'); }
    catch { setNote('Could not copy. Long press the text to copy it.'); }
  }

  return (
    <>
      <section className="dq-pop" style={{ ...card, textAlign: 'center', padding: 'clamp(22px, 5vw, 36px)', background: `linear-gradient(135deg, ${BRAND.black} 55%, #2a0e6e 100%)`, color: BRAND.white, border: 'none' }}>
        <div style={{ fontSize: 12, fontWeight: 800, letterSpacing: 3, color: '#5fd3e8', textTransform: 'uppercase' }}>Your result</div>
        <div style={{ fontFamily: DISPLAY, fontWeight: 900, fontSize: 'clamp(72px, 20vw, 120px)', lineHeight: 1, margin: '8px 0' }}>{r.score}<span style={{ fontSize: '0.4em', opacity: 0.6 }}>/10</span></div>
        <div style={{ display: 'inline-block', background: BRAND.purple, borderRadius: 999, padding: '9px 22px', fontFamily: DISPLAY, fontWeight: 800, fontSize: 18 }}>{r.title}</div>
        <div style={{ marginTop: 14, fontSize: 15, color: 'rgba(255,255,255,0.75)' }}>
          {me ? `Rank #${me.rank} of ${data.board.total} this week · ` : ''}{r.seconds}s total
        </div>
      </section>

      <section style={{ ...card, marginTop: 16 }}>
        <h2 style={h2}>How you did</h2>
        <p style={{ margin: '0 0 14px', fontSize: 14, color: BRAND.grey }}>Easiest to hardest. The correct answers are shown here on Monday, once the week is over, so nobody can pass them on.</p>
        <div style={{ display: 'grid', gap: 8 }}>
          {r.items.map((it) => (
            <div key={it.difficulty} style={{ display: 'flex', gap: 12, alignItems: 'flex-start', padding: '12px 14px', borderRadius: 12, background: it.ok ? '#f0fdf4' : '#fef2f2', border: `1px solid ${it.ok ? '#bbf7d0' : '#fecaca'}` }}>
              <span style={{ width: 28, height: 28, borderRadius: '50%', flexShrink: 0, background: it.ok ? BRAND.green : BRAND.red, color: BRAND.white, fontWeight: 900, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 15 }}>{it.ok ? '✓' : '✗'}</span>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 12, fontWeight: 800, color: BRAND.grey, letterSpacing: 1 }}>QUESTION {it.difficulty}</div>
                <div style={{ fontSize: 15, fontWeight: 600, lineHeight: 1.4 }}>{it.question}</div>
                <div style={{ fontSize: 13.5, color: BRAND.grey, marginTop: 3 }}>{it.yours ? `You answered: ${it.yours}` : 'You ran out of time'}</div>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section style={{ ...card, marginTop: 16, textAlign: 'center' }}>
        <h2 style={h2}>Share your result</h2>
        <p style={{ margin: '0 0 16px', fontSize: 14, color: BRAND.grey }}>A Laska Legacy picture, made for WhatsApp Status and Instagram Stories.</p>
        {img ? <img src={img} alt={`Your score: ${r.score} out of 10`} style={{ display: 'block', margin: '0 auto', width: 'min(260px, 70%)', borderRadius: 14, boxShadow: '0 10px 30px rgba(0,0,0,0.25)' }} /> : <p style={{ color: BRAND.grey }}>Making your picture…</p>}
        <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap', marginTop: 18 }}>
          <button style={btn(BRAND.teal)} onClick={share} disabled={!img}>Share picture</button>
          <button style={{ ...btn(BRAND.white, BRAND.black), border: `2px solid ${BRAND.black}` }} onClick={copy}>Copy text</button>
        </div>
        {note && <p role="status" style={{ margin: '12px 0 0', fontSize: 13.5, color: BRAND.tealDark, fontWeight: 600 }}>{note}</p>}
        <p style={{ margin: '16px 0 0', fontSize: 13.5, color: BRAND.grey }}>Next quiz: Monday {data.nextWeek.label.split(' –')[0].replace('Mon ', '')}</p>
      </section>
    </>
  );
}

// ─────────────────────────── leaderboard, challenge, last week, account ───────────────────────────

function Leaderboard({ board, weekLabel }) {
  if (!board) return null;
  return (
    <section style={{ ...card, marginTop: 16 }}>
      <h2 style={h2}>This week’s leaderboard</h2>
      <p style={{ margin: '0 0 12px', fontSize: 13.5, color: BRAND.grey }}>{weekLabel}. Highest score first, fastest time breaks a tie.</p>
      {!board.top.length ? <p style={{ color: BRAND.grey, margin: 0 }}>Nobody has finished yet. Be the first!</p> : (
        <div style={{ display: 'grid', gap: 6 }}>
          {board.top.map((p) => (
            <div key={p.rank} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 14px', borderRadius: 12, background: p.me ? BRAND.tealLight : BRAND.offWhite, border: `1px solid ${p.me ? BRAND.teal : 'transparent'}` }}>
              <span style={{ width: 30, fontFamily: DISPLAY, fontWeight: 900, color: p.rank <= 3 ? BRAND.purple : BRAND.grey }}>{p.rank}</span>
              <span style={{ flex: 1, fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.username}{p.me ? ' (you)' : ''}</span>
              <span style={{ fontSize: 13, color: BRAND.grey }}>{p.seconds}s</span>
              <span style={{ fontFamily: DISPLAY, fontWeight: 900, minWidth: 44, textAlign: 'right' }}>{p.score}/10</span>
            </div>
          ))}
        </div>
      )}
      {board.me && board.me.rank > 10 && <p style={{ margin: '12px 0 0', fontSize: 14, fontWeight: 700 }}>You are #{board.me.rank} of {board.total}.</p>}
    </section>
  );
}

function Challenge({ challenge: c }) {
  if (!c) return null;
  return (
    <section style={{ ...card, marginTop: 16, borderColor: BRAND.teal, background: BRAND.tealLight }}>
      <div style={{ fontSize: 12, fontWeight: 800, letterSpacing: 2, color: BRAND.tealDark, textTransform: 'uppercase' }}>{c.monthName} challenge</div>
      <h2 style={{ ...h2, marginTop: 4 }}>{c.title}</h2>
      <p style={{ margin: '0 0 12px', fontSize: 15.5, lineHeight: 1.5 }}><strong>Prize:</strong> {c.prize}</p>
      <p style={{ margin: '0 0 12px', fontSize: 14.5, lineHeight: 1.5 }}>Score <strong>{c.minScore}/10 or more</strong> in <strong>{c.minQuizzes}</strong> of this month’s {c.quizzesThisMonth} quizzes to qualify.</p>
      <div style={{ display: 'flex', gap: 6 }}>
        {Array.from({ length: c.minQuizzes }, (_, i) => (
          <span key={i} style={{ flex: 1, maxWidth: 70, height: 10, borderRadius: 5, background: i < c.have ? BRAND.teal : '#b6dde5' }} />
        ))}
      </div>
      <p style={{ margin: '8px 0 0', fontSize: 13.5, fontWeight: 700, color: BRAND.tealDark }}>
        {c.qualified ? 'You have qualified for the prize draw!' : `${Math.min(c.have, c.minQuizzes)} of ${c.minQuizzes} so far`}
      </p>
      {c.winner && <p style={{ margin: '10px 0 0', fontSize: 14.5, fontWeight: 800 }}>Winner: {c.winner}</p>}
    </section>
  );
}

function LastWeek({ lastWeek }) {
  if (!lastWeek) return null;
  return (
    <section style={{ ...card, marginTop: 16 }}>
      <details>
        <summary style={{ cursor: 'pointer', fontWeight: 800, fontSize: 17, fontFamily: DISPLAY }}>Last week’s answers</summary>
        <p style={{ margin: '10px 0 12px', fontSize: 13.5, color: BRAND.grey }}>{lastWeek.label}</p>
        <ol style={{ margin: 0, paddingLeft: 22, display: 'grid', gap: 10 }}>
          {lastWeek.items.map((it) => (
            <li key={it.difficulty} style={{ fontSize: 14.5, lineHeight: 1.45 }}>{it.question}<br /><strong style={{ color: BRAND.tealDark }}>{it.answer}</strong>{it.reference ? <span style={{ color: BRAND.grey, fontSize: 12.5 }}> · {it.reference}</span> : null}</li>
          ))}
        </ol>
      </details>
    </section>
  );
}

function Account() {
  const [f, setF] = useState({ current: '', next: '' });
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  async function save(e) {
    e.preventDefault();
    setBusy(true); setNote('');
    const r = await api('password', { method: 'POST', body: f });
    setBusy(false);
    if (!r.ok) { setNote(r.error); return; }
    setF({ current: '', next: '' }); setNote('Password changed.');
  }
  return (
    <section style={{ ...card, marginTop: 16 }}>
      <details>
        <summary style={{ cursor: 'pointer', fontWeight: 800, fontSize: 17, fontFamily: DISPLAY }}>Change my password</summary>
        <form onSubmit={save} style={{ display: 'grid', gap: 10, marginTop: 14, maxWidth: 380 }}>
          <input className="dq-input" style={input} type="password" placeholder="Current password" autoComplete="current-password" value={f.current} onChange={(e) => setF({ ...f, current: e.target.value })} />
          <input className="dq-input" style={input} type="password" placeholder="New password (6+ characters)" autoComplete="new-password" value={f.next} onChange={(e) => setF({ ...f, next: e.target.value })} />
          <button style={btn()} disabled={busy}>{busy ? 'Saving…' : 'Change password'}</button>
          {note && <p role="status" style={{ margin: 0, fontSize: 14, fontWeight: 700, color: note === 'Password changed.' ? BRAND.green : BRAND.red }}>{note}</p>}
        </form>
      </details>
    </section>
  );
}
