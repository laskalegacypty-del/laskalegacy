'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { QUESTION_SECONDS, QUIZ_URL, weekLabel as fmtWeek } from '@/lib/dailyquiz/shared';
import { drawResultImage, shareOrDownload } from '@/lib/dailyquiz/images';
import { BRAND, DISPLAY } from '@/lib/dailyquiz/theme';
import { Scoreboard, Champion, RosetteHunt, CourseGraphic, Course, Poles, Rosette, FloatingRosettes, useReveal, useCountUp } from './DailyQuizFun';
import { tick, lock, timeUp } from '@/lib/dailyquiz/sound';
import { useMotion, loadMotion, reducedMotion } from '@/lib/dailyquiz/motion';
import { api, card, h2, btn, input, track, trackOnce } from '@/lib/dailyquiz/ui';
import { NavBar, NextQuizPane, StatsRow, HistoryPane } from './DailyQuizHub';
import { Sk, PageSkeleton, QuestionSkeleton, HistorySkeleton } from './DailyQuizSkeleton';

// ─────────────────────────── page shell ───────────────────────────

export default function DailyQuiz() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  const load = useCallback(async (blank) => {
    if (blank === true) setData(null); // show the skeleton while a fresh login or logout loads
    const r = await api('home');
    if (r.ok) { setData({ ...r.data, clockSkew: (r.data.serverNow || Date.now()) - Date.now() }); setError(''); } else setError(r.error);
  }, []);
  useEffect(() => { load(); }, [load]);
  const counted = useRef(false);
  useEffect(() => {
    if (!data || counted.current) return;
    counted.current = true;
    trackOnce(data.player ? 'app_view' : 'landing_view');
  }, [data]);

  async function logout() {
    await api('logout', { method: 'POST' });
    await load(true);
    window.scrollTo?.({ top: 0 });
  }

  return (
    <div className="dq-root" style={{ minHeight: '100vh', background: BRAND.offWhite, fontFamily: "'Inter', sans-serif", color: BRAND.black }}>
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
        .dq-root button:not(:disabled):not(.dq-opt):not(.dq-tab) { transition: transform .18s cubic-bezier(.175,.885,.32,1.275), filter .15s; }
        .dq-root button:not(:disabled):not(.dq-opt):not(.dq-tab):hover { transform: translateY(-1px) scale(1.025); }
        .dq-root button:not(:disabled):not(.dq-opt):not(.dq-tab):active { transform: scale(.94); transition-duration: .08s; }
        @keyframes dqRipple { 0% { box-shadow: 0 0 0 0 rgba(0,151,178,.6); } 70%, 100% { box-shadow: 0 0 0 16px rgba(0,151,178,0); } }
        .dq-cta { animation: dqRipple 2.4s ease-out 1.6s infinite; }
        .dq-row { transition: transform .18s cubic-bezier(.2,0,0,1); }
        .dq-row:hover { transform: translateX(5px); }
        @media (max-width: 640px) { .dq-float { display: none; } }
        .dq-sk { background: linear-gradient(90deg, #e9ecef 25%, #f6f7f9 50%, #e9ecef 75%); background-size: 300% 100%; animation: dqShimmer 1.5s ease-in-out infinite; }
        .dq-sk.dark { background: linear-gradient(90deg, #1b1b1b 25%, #2d2d2d 50%, #1b1b1b 75%); background-size: 300% 100%; }
        @keyframes dqShimmer { 0% { background-position: 100% 0; } 100% { background-position: -100% 0; } }
        @keyframes dqSec { from { transform: translateY(-6px); opacity: .45; } to { transform: none; opacity: 1; } }
        .dq-sec { animation: dqSec .35s cubic-bezier(.2,0,0,1) both; }
        .dq-navscroll::-webkit-scrollbar { display: none; }
        .dq-tab:focus-visible { outline: 2px solid ${BRAND.teal}; outline-offset: -2px; }
        @media (max-width: 480px) { .dq-wordmark { display: none; } .dq-main { padding: 14px 12px 60px !important; } .dq-opt { padding: 11px 14px !important; min-height: 52px !important; font-size: 16px !important; gap: 12px !important; } .dq-opt > span:first-child { width: 28px !important; height: 28px !important; } .dq-qtext { margin-bottom: 16px !important; } }
        @media (max-width: 520px) { .dq-tab { padding: 0 5px !important; gap: 0 !important; font-size: 13px !important; } .dq-navscroll > div { gap: 2px !important; } .dq-tab svg { display: none; } }
        @keyframes dqTick { 0% { transform: scale(1.5); } 100% { transform: scale(1); } }
        .dq-tick { display: inline-block; animation: dqTick .4s cubic-bezier(.3,1.6,.5,1) both; }
        @keyframes dqDraw { from { stroke-dashoffset: 1; } to { stroke-dashoffset: 0; } }
        .dq-draw { animation: dqDraw 2.4s ease-out .3s both; }
        @media (max-width: 440px) { .dq-minipoles { display: none; } }
        @media (prefers-reduced-motion: reduce) { .dq-draw, .dq-tick, .dq-cta, .dq-sk, .dq-sec { animation: none; } .dq-nav span { transition: none !important; } .dq-root button { transition: none !important; } }
        .dq-link { background: none; border: none; padding: 0; color: ${BRAND.teal}; font-weight: 700; cursor: pointer; font-family: inherit; font-size: inherit; text-decoration: underline; }
      `}</style>

      <header style={{ background: BRAND.black }}>
        <div style={{ maxWidth: 1000, margin: '0 auto', padding: '0 20px', height: 64, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          <a href="/" style={{ display: 'flex', alignItems: 'center', gap: 10, textDecoration: 'none' }}>
            <img src="/logo-white.png" alt="Laska Legacy" style={{ height: 34 }} />
            <span className="dq-wordmark" style={{ fontFamily: DISPLAY, fontWeight: 800, color: BRAND.white, letterSpacing: 1, fontSize: 15 }}>LASKA LEGACY</span>
          </a>
          <div style={{ display: 'flex', alignItems: 'center', gap: 14, fontSize: 13 }}>
            {data?.player && <span style={{ color: 'rgba(255,255,255,0.75)' }}>{data.player.username}</span>}
            {data?.player && <button onClick={logout} className="dq-link" style={{ color: '#5fd3e8', textDecoration: 'none' }}>Log out</button>}
            <a href="/" style={{ color: 'rgba(255,255,255,0.7)', textDecoration: 'none', fontWeight: 600 }}>← Shop</a>
          </div>
        </div>
      </header>

      <main className="dq-main" style={{ maxWidth: 1000, margin: '0 auto', padding: '28px 20px 80px' }}>
        {error && !data && (
          <div style={{ ...card, textAlign: 'center' }}>
            <p style={{ color: BRAND.red, fontWeight: 700, margin: '0 0 14px' }}>{error}</p>
            <button style={btn()} onClick={() => load(true)}>Try again</button>
          </div>
        )}
        {!data && !error && <PageSkeleton />}
        {data && (data.player
          ? <PlayerView data={data} setData={setData} reload={() => load()} onLogout={logout} />
          : <Landing data={data} reload={() => load(true)} />)}
      </main>
    </div>
  );
}

// ─────────────────────────── landing + sign up / log in ───────────────────────────

function Landing({ data, reload }) {
  const [mode, setMode] = useState('signup');
  const authRef = useRef(null);
  const root = useRef(null);
  useReveal(root, []);
  useMotion(root, ({ gsap, SplitText }) => {
    SplitText.create('.dq-h1', {
      type: 'words', mask: 'words', autoSplit: true,
      onSplit(self) { return gsap.from(self.words, { yPercent: 115, rotation: 6, duration: 0.85, ease: 'power4.out', stagger: 0.09, delay: 0.1 }); },
    });
    gsap.timeline()
      .from('.dq-eyebrow', { opacity: 0, x: -18, duration: 0.5, ease: 'power3.out' }, 0)
      .from('.dq-sub', { opacity: 0, y: 18, duration: 0.6, ease: 'power3.out' }, 0.6)
      .from('.dq-status', { opacity: 0, y: 12, duration: 0.5, ease: 'power3.out' }, 0.8)
      .from('.dq-ctas > button', { opacity: 0, y: 24, scale: 0.85, duration: 0.55, ease: 'back.out(2.2)', stagger: 0.1, clearProps: 'opacity,transform' }, 0.9);
    gsap.utils.toArray('.dq-float').forEach((el, i) => gsap.to(el, { y: i % 2 ? 12 : -12, rotation: i % 2 ? -7 : 7, duration: 3.5 + i * 1.2, repeat: -1, yoyo: true, ease: 'sine.inOut', delay: i * 0.4 }));
  }, []);
  const jump = (m) => { setMode(m); authRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }); };

  return (
    <div ref={root}>
      <section style={{ position: 'relative', background: BRAND.black, borderRadius: 22, padding: 'clamp(26px, 6vw, 52px)', color: BRAND.white, marginBottom: 8, display: 'grid', gap: 28, gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', alignItems: 'center' }}>
        <div>
          <div className="dq-eyebrow" style={{ fontSize: 13, fontWeight: 800, letterSpacing: 2.4, color: BRAND.tealBright, textTransform: 'uppercase', marginBottom: 12 }}>The Laska Legacy Weekly Quiz</div>
          <h1 className="dq-h1" style={{ fontFamily: DISPLAY, fontSize: 'clamp(34px, 7vw, 56px)', fontWeight: 900, lineHeight: 1.04, margin: '0 0 16px', letterSpacing: -1.2 }}>Think you know your rulebook?</h1>
          <p className="dq-sub" style={{ fontSize: 17, lineHeight: 1.55, color: 'rgba(255,255,255,0.8)', maxWidth: 480, margin: '0 0 20px' }}>
            Ten questions on Western Mounted Games and horse know-how, easy to tough. Fifteen seconds each, four options, one go a week. Your score goes on the public scoreboard.
          </p>
          <p className="dq-status" style={{ fontSize: 15, fontWeight: 700, margin: '0 0 22px', color: data.hasQuiz ? '#86efac' : '#fcd34d' }}>
            {data.hasQuiz
              ? (data.board?.total ? `This week’s quiz is open. ${data.board.total} rider${data.board.total === 1 ? ' is' : 's are'} home already.` : 'This week’s quiz is open. Nobody is home yet, so the top spot is free.')
              : `Next quiz opens Monday ${fmtWeek(data.nextWeek.start).split(' –')[0].replace('Mon ', '')}.`}
          </p>
          <div className="dq-ctas" style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
            <button className="dq-cta" style={btn(BRAND.teal)} onClick={() => jump('signup')}>Sign up to play</button>
            <button style={{ ...btn('transparent'), border: '2px solid rgba(255,255,255,0.4)' }} onClick={() => jump('login')}>I have a profile</button>
          </div>
        </div>
        <div style={{ display: 'flex', justifyContent: 'center' }}><CourseGraphic /></div>
        <FloatingRosettes />
      </section>

      <div className="dq-reveal"><Champion champion={data.champion} /></div>
      <Scoreboard board={data.board} weekLabel={data.week.label} hasQuiz={data.hasQuiz} />
      <RosetteHunt challenge={data.challenge} />

      <h2 className="dq-reveal" style={{ ...h2, margin: '36px 2px 4px', fontSize: 26 }}>How a week works</h2>
      <Course />

      <div className="dq-reveal"><FairPlay /></div>

      <div ref={authRef} className="dq-reveal" style={{ ...card, maxWidth: 520, margin: '26px auto', scrollMarginTop: 20 }}>
        <div style={{ display: 'flex', gap: 6, background: BRAND.offWhite, borderRadius: 12, padding: 5, marginBottom: 18 }}>
          {[['signup', 'Sign up'], ['login', 'Log in']].map(([k, label]) => (
            <button key={k} onClick={() => setMode(k)} style={{ flex: 1, padding: '11px 8px', borderRadius: 9, border: 'none', cursor: 'pointer', fontFamily: 'inherit', fontWeight: 800, fontSize: 15, background: mode === k ? BRAND.black : 'transparent', color: mode === k ? BRAND.white : BRAND.grey }}>{label}</button>
          ))}
        </div>
        <AuthForm mode={mode} onDone={reload} />
      </div>

      <div className="dq-reveal"><LastWeek lastWeek={data.lastWeek} /></div>
    </div>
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
        <span style={{ display: 'block', fontWeight: 800, fontSize: 15 }}>Music and sounds: {music.on ? 'On' : 'Off'}</span>
        <span style={{ display: 'block', fontSize: 12.5, color: BRAND.grey }}>Tap to turn it {music.on ? 'off' : 'on'}. You can also mute it during the quiz.</span>
      </span>
    </button>
  );
}

// ─────────────────────────── signed in ───────────────────────────

function PlayerView({ data, setData, reload, onLogout }) {
  const [msg, setMsg] = useState('');
  const [starting, setStarting] = useState(false);
  const music = useQuizMusic(data.status === 'in_progress' || starting);
  const finished = data.status === 'finished' && !!data.result;

  const TABS = ['home', 'ride', 'board', 'history', 'account'];
  const [tab, setTab] = useState(() => { const h = typeof window !== 'undefined' ? window.location.hash.slice(1) : ''; return TABS.includes(h) ? h : 'home'; });
  const active = tab === 'ride' && !finished ? 'home' : tab;
  const tabs = [
    { id: 'home', label: 'Home', icon: 'home' },
    ...(finished ? [{ id: 'ride', label: 'Result', icon: 'ride' }] : []),
    { id: 'board', label: 'Leaderboard', icon: 'board' },
    { id: 'history', label: 'History', icon: 'history' },
    { id: 'account', label: 'Account', icon: 'account' },
  ];
  function go(id) {
    setTab(id);
    try { window.history.replaceState(null, '', '#' + id); } catch { /* the address bar is not essential */ }
    window.scrollTo?.({ top: 0 });
  }

  // History is fetched the first time the tab opens (and again after a quiz is finished).
  const [hist, setHist] = useState(null);
  const [histErr, setHistErr] = useState('');
  const loadHist = useCallback(async () => {
    setHistErr('');
    const r = await api('history');
    if (r.ok) setHist(r.data); else setHistErr(r.error);
  }, []);
  useEffect(() => { if (active === 'history' && !hist && !histErr) loadHist(); }, [active, hist, histErr, loadHist]);
  useEffect(() => { setHist(null); setHistErr(''); }, [data.week.start]); // a new week has begun: the history needs a fresh look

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
    if (j.status === 'finished') {
      setHist(null);
      setTab('ride');
      setData((d) => ({ ...d, status: 'finished', question: null, result: j.result, streak: j.streak ?? d.streak, board: j.board ?? d.board, stats: j.stats ?? d.stats, justFinished: true }));
    } else setData((d) => ({ ...d, status: 'in_progress', question: j.question }));
    return true;
  }

  if (data.status === 'in_progress' && data.question) return <Player key={data.question.index} q={data.question} onAnswer={submitAnswer} msg={msg} music={music} />;
  if (starting) return <QuestionSkeleton />;

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', margin: '0 2px 16px' }}>
        <div>
          <div style={{ fontSize: 13, color: BRAND.grey, fontWeight: 600 }}>{data.week.label}</div>
          <h1 style={{ fontFamily: DISPLAY, fontSize: 28, fontWeight: 900, margin: '2px 0 0' }}>Hi, {data.player.username}</h1>
        </div>
        {data.streak > 0 && (
          <div style={{ background: BRAND.purpleLight, color: '#3b0f9e', borderRadius: 999, padding: '8px 16px', fontWeight: 800, fontSize: 14 }}>
            🔥 {data.streak} week streak
          </div>
        )}
      </div>

      <NavBar tabs={tabs} active={active} onChange={go} />

      <div key={active} className="dq-pop">
        {active === 'home' && (
          <>
            {data.status === 'not_started' && <StartCard data={data} onStart={start} busy={starting} msg={msg} music={music} />}
            {data.status !== 'not_started' && <NextQuizPane data={data} onReview={() => go('ride')} onDone={reload} />}
            <StatsRow stats={data.stats} streak={data.streak} />
            <RosetteHunt challenge={data.challenge} />
          </>
        )}
        {active === 'ride' && finished && <Results data={data} />}
        {active === 'board' && (
          <>
            <Scoreboard board={data.board} weekLabel={data.week.label} hasQuiz={data.hasQuiz} />
            <Champion champion={data.champion} />
          </>
        )}
        {active === 'history' && (hist
          ? <HistoryPane hist={hist} streak={data.streak} onPlay={() => go('home')}><LastWeek lastWeek={data.lastWeek} /></HistoryPane>
          : histErr
            ? <section style={{ ...card, textAlign: 'center' }}><p style={{ color: BRAND.red, fontWeight: 700, margin: '0 0 14px' }}>{histErr}</p><button style={btn()} onClick={loadHist}>Try again</button></section>
            : <HistorySkeleton />)}
        {active === 'account' && <Account username={data.player.username} onLogout={onLogout} />}
      </div>
    </div>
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
  const box = useRef(null);
  useMotion(box, ({ gsap }) => {
    gsap.from('.dq-sc', { opacity: 0, y: 18, duration: 0.5, ease: 'power3.out', stagger: 0.07, clearProps: 'opacity,transform' });
  }, []);
  return (
    <section ref={box} style={{ ...card, padding: 'clamp(22px, 5vw, 36px)' }}>
      <h2 className="dq-sc" style={h2}>This week’s quiz is ready</h2>
      <p className="dq-sc" style={{ color: BRAND.grey, margin: '0 0 18px' }}>Open until Sunday night ({data.week.label}).</p>
      <ul className="dq-sc" style={{ margin: '0 0 20px', paddingLeft: 20, lineHeight: 1.8, fontSize: 15.5 }}>
        <li><strong>10 questions</strong>, easy to hard, with 4 options each.</li>
        <li><strong>{QUESTION_SECONDS} seconds</strong> per question. Once you press Start the clock runs, even if you leave the page, so find a quiet moment first.</li>
        <li>You find out your answers at the end. <strong>One go only.</strong></li>
      </ul>
      <p className="dq-sc" style={{ margin: '0 0 18px', padding: '12px 14px', borderRadius: 12, background: BRAND.purpleLight, color: '#3b0f9e', fontSize: 14.5, lineHeight: 1.5 }}>
        <strong>Play fair:</strong> your own knowledge only. No AI, no Google, no asking a friend.
      </p>
      <div className="dq-sc"><MusicToggle music={music} /></div>
      {msg && <p role="alert" style={{ color: BRAND.red, fontWeight: 700 }}>{msg}</p>}
      <button className="dq-sc dq-cta" style={{ ...btn(BRAND.teal), opacity: busy ? 0.6 : 1 }} disabled={busy} onClick={onStart}>{busy ? 'Starting…' : 'I’ll play fair. Start the quiz'}</button>
    </section>
  );
}

// ─────────────────────────── a question ───────────────────────────

function Player({ q, onAnswer, msg, music }) {
  const deadline = useRef(Date.now() + q.secondsLeft * 1000);
  const sent = useRef(false);
  const lastTry = useRef(0);
  const lastSec = useRef(null);
  const timer = useRef(null);
  const box = useRef(null);
  const [left, setLeft] = useState(q.secondsLeft);
  const [picked, setPicked] = useState(null);
  const soundOn = music.on;

  const send = useCallback(async (choice) => {
    if (sent.current || Date.now() - lastTry.current < 1500) return;
    sent.current = true; lastTry.current = Date.now();
    setPicked(choice);
    if (soundOn) { if (choice == null) timeUp(); else lock(); }
    const ok = await onAnswer(q.index, choice);
    if (!ok) { sent.current = false; setPicked(null); }
  }, [onAnswer, q.index, soundOn]);

  useEffect(() => {
    const t = setInterval(() => {
      const l = Math.max(0, (deadline.current - Date.now()) / 1000);
      setLeft(l);
      if (l <= 0) send(null);
    }, 100);
    return () => clearInterval(t);
  }, [send]);

  // A clock that ticks every second. The last five seconds tick sharper and the timer jolts.
  const sec = Math.ceil(left);
  useEffect(() => {
    if (picked !== null || sec <= 0 || lastSec.current === sec) return;
    lastSec.current = sec;
    if (soundOn) tick(sec);
    if (sec <= 5 && !reducedMotion()) {
      loadMotion().then(({ gsap }) => {
        if (timer.current) gsap.fromTo(timer.current, { scale: 1.2, rotation: sec % 2 ? -7 : 7 }, { scale: 1, rotation: 0, duration: 0.45, ease: 'back.out(3)', overwrite: true });
      }).catch(() => {});
    }
  }, [sec, picked, soundOn]);

  const R = 34, C = 2 * Math.PI * R;
  const urgent = left <= 5;
  const pct = Math.max(0, Math.min(1, left / QUESTION_SECONDS));
  const barColor = left <= 5 ? BRAND.red : left <= 8 ? '#f59e0b' : BRAND.teal;
  const last = q.total - 1;

  useMotion(box, ({ gsap }) => {
    const from = q.index === 0 ? 0 : (q.index - 1) / last;
    gsap.from('.dq-stage', { opacity: 0, y: 10, scale: 0.9, duration: 0.45, ease: 'back.out(2)' });
    gsap.from('.dq-qtext', { opacity: 0, y: 14, duration: 0.35, ease: 'power2.out' });
    gsap.from('.dq-opt', { opacity: 0, y: 22, duration: 0.4, ease: 'back.out(1.6)', stagger: 0.07, delay: 0.15, clearProps: 'opacity,transform' });
    // the progress line slides on from the last question, the node you just passed turns teal, the new one pops and breathes
    gsap.fromTo('.dq-pfill', { scaleX: from }, { scaleX: q.index / last, duration: 0.8, ease: 'power2.inOut', delay: 0.1 });
    if (q.index > 0) gsap.from(`[data-node="${q.index - 1}"]`, { scale: 1.5, backgroundColor: BRAND.purple, borderColor: BRAND.purple, duration: 0.6, ease: 'back.out(3)' });
    gsap.fromTo('.dq-pnow', { scale: 0.3 }, { scale: 1, duration: 0.6, ease: 'back.out(3)', delay: 0.45 });
    gsap.to('.dq-pnow', { scale: 1.22, duration: 0.9, repeat: -1, yoyo: true, ease: 'sine.inOut', delay: 1.1 });
    // the horse that races the clock
    gsap.to('.dq-gallop', { y: -4, rotation: -9, duration: 0.16, repeat: -1, yoyo: true, ease: 'sine.inOut' });
  }, []);

  return (
    <section ref={box} role="group" aria-label={`Question ${q.index + 1} of ${q.total}`} style={{ ...card, padding: 'clamp(18px, 4vw, 32px)' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 8 }}>
        <div>
          <div style={{ fontSize: 12, fontWeight: 800, letterSpacing: 2, color: BRAND.grey, textTransform: 'uppercase' }}>Question {q.index + 1} of {q.total}</div>
          <div className="dq-stage" style={{ fontFamily: DISPLAY, fontSize: 18, fontWeight: 900, color: q.index >= 7 ? BRAND.purple : q.index >= 3 ? BRAND.tealDark : BRAND.green, marginTop: 2 }}>{q.index === 9 ? 'Last pole!' : q.index >= 7 ? 'Final stretch' : q.index >= 3 ? 'Getting tricky' : 'Warm-up'}</div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexShrink: 0 }}>
          <MusicToggle music={music} compact />
          <div ref={timer} role="timer" aria-label={`${Math.ceil(left)} seconds left`} style={{ position: 'relative', width: 80, height: 80, flexShrink: 0 }}>
            <svg width="80" height="80" viewBox="0 0 80 80" style={{ transform: 'rotate(-90deg)' }}>
              <circle cx="40" cy="40" r={R} fill="none" stroke={BRAND.greyLight} strokeWidth="7" />
              <circle cx="40" cy="40" r={R} fill="none" stroke={barColor} strokeWidth="7" strokeLinecap="round" strokeDasharray={C} strokeDashoffset={C * (1 - pct)} style={{ transition: 'stroke-dashoffset .1s linear, stroke .35s' }} />
            </svg>
            <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: DISPLAY, fontWeight: 900, fontSize: 26, color: urgent ? BRAND.red : BRAND.black }}>{Math.ceil(left)}</div>
          </div>
        </div>
      </div>

      {/* the clock as a bar that drains, with a horse racing the end of it */}
      <div aria-hidden="true" style={{ position: 'relative', margin: '30px 0 16px' }}>
        <div style={{ height: 14, borderRadius: 7, background: BRAND.greyLight, overflow: 'hidden' }}>
          <div style={{ height: '100%', width: `${pct * 100}%`, background: barColor, borderRadius: 7, transition: 'width .1s linear, background-color .35s' }} />
        </div>
        <div style={{ position: 'absolute', top: -26, left: `${pct * 100}%`, marginLeft: -15, fontSize: 25, lineHeight: 1, transition: 'left .1s linear' }}>
          <span style={{ display: 'inline-block', transform: 'scaleX(-1)' }}><span className="dq-gallop" style={{ display: 'inline-block' }}>🐎</span></span>
        </div>
      </div>

      {/* progress through the ten questions */}
      <div aria-hidden="true" style={{ position: 'relative', height: 26, margin: '0 9px 22px' }}>
        <div style={{ position: 'absolute', left: 0, right: 0, top: 11, height: 4, borderRadius: 2, background: BRAND.greyLight }} />
        <div className="dq-pfill" style={{ position: 'absolute', left: 0, right: 0, top: 11, height: 4, borderRadius: 2, background: BRAND.teal, transformOrigin: 'left center', transform: `scaleX(${q.index / last})` }} />
        {Array.from({ length: q.total }, (_, i) => (
          <span key={i} data-node={i} className={i === q.index ? 'dq-pnow' : undefined}
            style={{ position: 'absolute', top: 4, left: `${(i / last) * 100}%`, width: 18, height: 18, marginLeft: -9, borderRadius: '50%', boxSizing: 'border-box',
              background: i < q.index ? BRAND.teal : i === q.index ? BRAND.purple : BRAND.white,
              border: `2px solid ${i < q.index ? BRAND.teal : i === q.index ? BRAND.purple : BRAND.greyLight}` }} />
        ))}
      </div>

      <h2 className="dq-qtext" style={{ fontFamily: DISPLAY, fontSize: 'clamp(21px, 4.6vw, 28px)', fontWeight: 800, lineHeight: 1.3, margin: '0 0 22px' }}>{q.text}</h2>

      <div style={{ display: 'grid', gap: 12 }}>
        {q.options.map((o, i) => {
          const chosen = picked === i;
          const dim = picked !== null && !chosen;
          return (
            <button key={i} className="dq-opt" disabled={picked !== null} onClick={() => send(i)}
              style={{ textAlign: 'left', padding: '16px 18px', minHeight: 60, borderRadius: 14, fontFamily: 'inherit', fontSize: 17, fontWeight: 600, lineHeight: 1.4, cursor: picked !== null ? 'default' : 'pointer', color: BRAND.black,
                border: `2px solid ${chosen ? BRAND.purple : BRAND.greyLight}`, background: chosen ? BRAND.purpleLight : BRAND.white, display: 'flex', gap: 14, alignItems: 'center',
                opacity: dim ? 0.4 : 1, transform: chosen ? 'scale(1.025)' : 'none', boxShadow: chosen ? '0 8px 22px rgba(94,23,235,0.25)' : 'none',
                transition: 'opacity .2s, transform .22s cubic-bezier(.175,.885,.32,1.275), box-shadow .2s, border-color .15s, background .15s' }}>
              <span style={{ width: 32, height: 32, borderRadius: '50%', background: chosen ? BRAND.purple : BRAND.offWhite, color: chosen ? BRAND.white : BRAND.grey, fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>{'ABCD'[i]}</span>
              <span>{o}</span>
            </button>
          );
        })}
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
  const shown = useCountUp(r.score);
  const resBox = useRef(null);
  useMotion(resBox, ({ gsap }) => {
    gsap.from('.dq-res-rosette', { scale: 0, rotation: -35, duration: 0.7, ease: 'back.out(2.6)', delay: 1.6 });
    gsap.from('.dq-res-line', { opacity: 0, y: 14, duration: 0.45, ease: 'power2.out', stagger: 0.18, delay: 2.0 });
  }, []);
  const beat = me && data.board?.total ? data.board.total - me.rank : 0;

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
    if (how === 'shared' || how === 'downloaded') track('share_image', { channel: how, weekStart: data.week.start });
    if (how === 'downloaded') setNote('Picture saved. Share it from your gallery or Photos.');
  }
  async function copy() {
    try { await navigator.clipboard.writeText(text); setNote('Copied. Paste it into WhatsApp or anywhere.'); track('share_text', { channel: 'copied', weekStart: data.week.start }); }
    catch { setNote('Could not copy. Long press the text to copy it.'); }
  }

  return (
    <>
      <section ref={resBox} className="dq-pop" style={{ background: BRAND.black, color: BRAND.white, borderRadius: 20, textAlign: 'center', padding: 'clamp(24px, 5vw, 40px) clamp(16px, 4vw, 32px)' }}>
        <div style={{ fontSize: 13, fontWeight: 800, letterSpacing: 2.4, color: BRAND.tealBright, textTransform: 'uppercase' }}>Your ride</div>
        <div style={{ fontFamily: DISPLAY, fontWeight: 900, fontSize: 'clamp(76px, 22vw, 124px)', lineHeight: 1, margin: '6px 0 14px', fontVariantNumeric: 'tabular-nums' }}>{shown}<span style={{ fontSize: '0.38em', opacity: 0.55 }}>/10</span></div>
        <Poles outcomes={outcomes} />
        <p style={{ margin: '14px 0 20px', fontSize: 15, color: 'rgba(255,255,255,0.72)' }}>{r.score} pole{r.score === 1 ? '' : 's'} standing, {10 - r.score} knocked down</p>
        <div className="dq-res-rosette" style={{ display: 'inline-flex', alignItems: 'center', gap: 14, background: 'rgba(255,255,255,0.08)', borderRadius: 16, padding: '10px 20px 10px 16px' }}>
          <Rosette place={r.score >= 8 ? 1 : r.score >= 5 ? 2 : 3} size={34} label={r.score} />
          <span style={{ fontFamily: DISPLAY, fontWeight: 900, fontSize: 20, textAlign: 'left' }}>{r.title}</span>
        </div>
        <div className="dq-res-line" style={{ marginTop: 16, fontSize: 15, color: 'rgba(255,255,255,0.8)', lineHeight: 1.6 }}>
          {r.seconds}s on the clock{me ? ` · rank #${me.rank} of ${data.board.total}` : ''}
          {me && beat > 0 ? <><br /><strong style={{ color: BRAND.tealBright }}>You beat {beat} other rider{beat === 1 ? '' : 's'} this week.</strong></> : null}
          {data.streak > 1 ? <><br />🔥 {data.streak} weeks in a row</> : null}
        </div>
      </section>

      <section style={{ ...card, marginTop: 16 }}>
        <h2 style={h2}>How you did</h2>
        <p style={{ margin: '0 0 14px', fontSize: 14, color: BRAND.grey }}>Easiest to hardest. Where you slipped, the right answer is shown. Please keep it to yourself until the week is over.</p>
        <div style={{ display: 'grid', gap: 8 }}>
          {r.items.map((it) => (
            <div key={it.difficulty} style={{ display: 'flex', gap: 12, alignItems: 'flex-start', padding: '12px 14px', borderRadius: 12, background: it.ok ? '#f0fdf4' : '#fef2f2', border: `1px solid ${it.ok ? '#bbf7d0' : '#fecaca'}` }}>
              <span style={{ width: 28, height: 28, borderRadius: '50%', flexShrink: 0, background: it.ok ? BRAND.green : BRAND.red, color: BRAND.white, fontWeight: 900, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 15 }}>{it.ok ? '✓' : '✗'}</span>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 12, fontWeight: 800, color: BRAND.grey, letterSpacing: 1 }}>QUESTION {it.difficulty}</div>
                <div style={{ fontSize: 15, fontWeight: 600, lineHeight: 1.4 }}>{it.question}</div>
                {it.ok ? <div style={{ fontSize: 13.5, color: BRAND.green, fontWeight: 700, marginTop: 3 }}>Your answer: {it.yours}</div> : (
                  <div style={{ fontSize: 13.5, marginTop: 4, display: 'grid', gap: 2 }}>
                    <div style={{ color: BRAND.red, fontWeight: 700 }}>{it.yours ? `Your answer: ${it.yours}` : 'You ran out of time'}</div>
                    <div style={{ color: BRAND.green, fontWeight: 800 }}>Right answer: {it.answer}</div>
                    {it.reference ? <div style={{ color: BRAND.grey, fontSize: 12.5 }}>{it.reference}</div> : null}
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      </section>

      <section style={{ ...card, marginTop: 16, textAlign: 'center' }}>
        <h2 style={h2}>Share your result</h2>
        <p style={{ margin: '0 0 16px', fontSize: 14, color: BRAND.grey }}>A Laska Legacy picture, made for WhatsApp Status and Instagram Stories.</p>
        {img ? <img src={img} alt={`Your score: ${r.score} out of 10`} style={{ display: 'block', margin: '0 auto', width: 'min(260px, 70%)', borderRadius: 14, boxShadow: '0 10px 30px rgba(0,0,0,0.25)' }} /> : <Sk w="min(260px, 70%)" h="auto" r={14} style={{ aspectRatio: '9 / 16', margin: '0 auto' }} />}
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

function Account({ username, onLogout }) {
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
    <>
      <section style={card}>
        <h2 style={h2}>Your account</h2>
        <p style={{ margin: '0 0 16px', color: BRAND.grey }}>Signed in as <strong style={{ color: BRAND.black }}>{username}</strong>.</p>
        <button style={{ ...btn(BRAND.white, BRAND.black), border: `2px solid ${BRAND.black}` }} onClick={onLogout}>Log out</button>
      </section>
      <section style={{ ...card, marginTop: 16 }}>
        <h2 style={h2}>Change my password</h2>
        <form onSubmit={save} style={{ display: 'grid', gap: 10, marginTop: 14, maxWidth: 380 }}>
          <input className="dq-input" style={input} type="password" placeholder="Current password" autoComplete="current-password" value={f.current} onChange={(e) => setF({ ...f, current: e.target.value })} />
          <input className="dq-input" style={input} type="password" placeholder="New password (6+ characters)" autoComplete="new-password" value={f.next} onChange={(e) => setF({ ...f, next: e.target.value })} />
          <button style={btn()} disabled={busy}>{busy ? 'Saving…' : 'Change password'}</button>
          {note && <p role="status" style={{ margin: 0, fontSize: 14, fontWeight: 700, color: note === 'Password changed.' ? BRAND.green : BRAND.red }}>{note}</p>}
        </form>
      </section>
    </>
  );
}
