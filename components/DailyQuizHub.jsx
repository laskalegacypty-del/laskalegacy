'use client';

// What a rider sees once the week's quiz is done (or not open yet): the nav bar, the countdown to the next quiz,
// their numbers, and their history with the monthly winners.

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { shortDate } from '@/lib/dailyquiz/shared';
import { useMotion } from '@/lib/dailyquiz/motion';
import { BRAND, DISPLAY } from '@/lib/dailyquiz/theme';
import { card, h2, btn } from '@/lib/dailyquiz/ui';
import { Avatar, Rosette } from './DailyQuizFun';

const nextDate = (label) => label.split(' –')[0]; // "Mon 14 Dec"

// ─────────────────────────── nav bar ───────────────────────────

const ICONS = {
  home: <><path d="M3 11l9-8 9 8" /><path d="M5 10v10h14V10" /></>,
  ride: <><path d="M5 21V4" /><path d="M5 4h12l-2 4 2 4H5" /></>,
  board: <path d="M6 20V10M12 20V4M18 20v-7" />,
  history: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
  account: <><circle cx="12" cy="8" r="4" /><path d="M4 21c0-4 4-6 8-6s8 2 8 6" /></>,
};

function Icon({ name }) {
  return <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flexShrink: 0 }}>{ICONS[name]}</svg>;
}

// tabs: [{ id, label, icon }]. A black pill slides under the active tab.
export function NavBar({ tabs, active, onChange }) {
  const scroller = useRef(null);
  const [pill, setPill] = useState({ x: 0, w: 0, on: false });

  useLayoutEffect(() => {
    const place = () => {
      const el = scroller.current?.querySelector(`[data-tab="${active}"]`);
      if (!el) return;
      setPill((p) => ({ x: el.offsetLeft, w: el.offsetWidth, on: p.w > 0 }));
      const box = scroller.current;
      box.scrollTo?.({ left: el.offsetLeft - (box.clientWidth - el.offsetWidth) / 2, behavior: 'smooth' });
    };
    place();
    window.addEventListener('resize', place);
    return () => window.removeEventListener('resize', place);
  }, [active, tabs.length]);

  return (
    <nav aria-label="Quiz sections" className="dq-nav" style={{ position: 'sticky', top: 10, zIndex: 30, margin: '0 0 18px', background: BRAND.white, border: `1px solid ${BRAND.greyLight}`, borderRadius: 16, padding: 5, boxShadow: '0 6px 18px rgba(0,0,0,0.06)' }}>
      <div ref={scroller} className="dq-navscroll" style={{ overflowX: 'auto', scrollbarWidth: 'none' }}>
        <div style={{ position: 'relative', display: 'flex', gap: 4, minWidth: 'min-content' }}>
          <span aria-hidden="true" style={{ position: 'absolute', top: 0, bottom: 0, left: 0, width: pill.w, borderRadius: 12, background: BRAND.black, transform: `translateX(${pill.x}px)`, transition: pill.on ? 'transform .35s cubic-bezier(.2,0,0,1), width .35s cubic-bezier(.2,0,0,1)' : 'none' }} />
          {tabs.map((t) => (
            <button key={t.id} type="button" data-tab={t.id} className="dq-tab" aria-current={t.id === active ? 'page' : undefined} onClick={() => onChange(t.id)}
              style={{ position: 'relative', flex: '1 0 auto', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 44, padding: '0 16px', border: 'none', background: 'transparent', borderRadius: 12, fontFamily: 'inherit', fontSize: 14.5, fontWeight: 800, whiteSpace: 'nowrap', cursor: 'pointer', color: t.id === active ? BRAND.white : BRAND.grey, transition: 'color .25s' }}>
              <Icon name={t.icon} />{t.label}
            </button>
          ))}
        </div>
      </div>
    </nav>
  );
}

// ─────────────────────────── countdown + next quiz pane ───────────────────────────

const pad2 = (n) => String(n).padStart(2, '0');

// Counts down to Monday 00:00 South African time. When it reaches zero it asks the page to reload once, so the new quiz appears.
export function Countdown({ target, skew = 0, onDone }) {
  const end = new Date(`${target}T00:00:00+02:00`).getTime();
  const [now, setNow] = useState(() => Date.now() + skew);
  const fired = useRef(false);
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now() + skew), 1000);
    return () => clearInterval(t);
  }, [skew]);
  const ms = Math.max(0, end - now);
  useEffect(() => {
    if (ms === 0 && !fired.current) { fired.current = true; onDone?.(); }
  }, [ms, onDone]);

  const s = Math.floor(ms / 1000);
  const parts = [['days', Math.floor(s / 86400)], ['hours', Math.floor(s / 3600) % 24], ['minutes', Math.floor(s / 60) % 60], ['seconds', s % 60]];
  return (
    <div role="timer" aria-label={`${parts[0][1]} days ${parts[1][1]} hours ${parts[2][1]} minutes left`} style={{ display: 'flex', gap: 'clamp(8px, 2vw, 14px)' }}>
      {parts.map(([label, n]) => (
        <div key={label} style={{ flex: '1 1 0', maxWidth: 124, textAlign: 'center', background: 'rgba(255,255,255,0.08)', borderRadius: 16, padding: 'clamp(12px, 3vw, 18px) 4px 10px' }}>
          <div key={label === 'seconds' ? n : label} className={label === 'seconds' ? 'dq-sec' : undefined} style={{ fontFamily: DISPLAY, fontWeight: 900, fontSize: 'clamp(30px, 8vw, 54px)', lineHeight: 1, color: BRAND.white, fontVariantNumeric: 'tabular-nums' }}>{label === 'days' ? n : pad2(n)}</div>
          <div style={{ marginTop: 8, fontSize: 11, fontWeight: 800, letterSpacing: 1.6, textTransform: 'uppercase', color: 'rgba(255,255,255,0.55)' }}>{label}</div>
        </div>
      ))}
    </div>
  );
}

// The big pane on Home once there is nothing to play: the new quiz is coming. After a finished quiz it also holds your result.
export function NextQuizPane({ data, onReview, onDone }) {
  const done = data.status === 'finished' && data.result;
  const me = data.board?.me;
  const box = useRef(null);
  useMotion(box, ({ gsap }) => {
    gsap.from('.dq-np', { opacity: 0, y: 18, duration: 0.55, ease: 'power3.out', stagger: 0.09, clearProps: 'opacity,transform' });
    gsap.from('.dq-npdot', { scale: 0, duration: 0.4, ease: 'back.out(3)', stagger: 0.04, delay: 0.5, clearProps: 'transform' });
  }, []);

  return (
    <section ref={box} style={{ background: BRAND.black, color: BRAND.white, borderRadius: 22, padding: 'clamp(22px, 5vw, 40px)' }}>
      <div className="dq-np" style={{ fontSize: 13, fontWeight: 800, letterSpacing: 2.4, color: BRAND.tealBright, textTransform: 'uppercase' }}>{done ? 'You are done for the week' : 'No quiz open right now'}</div>
      <h2 className="dq-np" style={{ fontFamily: DISPLAY, fontWeight: 900, fontSize: 'clamp(26px, 5.4vw, 42px)', lineHeight: 1.15, margin: '8px 0 6px', letterSpacing: -0.4 }}>New quiz opens {nextDate(data.nextWeek.label)}</h2>
      <p className="dq-np" style={{ margin: '0 0 22px', fontSize: 16, color: 'rgba(255,255,255,0.72)', lineHeight: 1.5 }}>Ten new questions at midnight. Fifteen seconds each, one go.</p>
      <div className="dq-np"><Countdown target={data.nextWeek.start} skew={data.clockSkew || 0} onDone={onDone} /></div>

      {done && (
        <div className="dq-np" style={{ marginTop: 26, paddingTop: 22, borderTop: '1px solid rgba(255,255,255,0.14)', display: 'flex', gap: 18, alignItems: 'center', flexWrap: 'wrap', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', gap: 16, alignItems: 'center', minWidth: 0 }}>
            <Rosette place={data.result.score >= 8 ? 1 : data.result.score >= 5 ? 2 : 3} size={38} label={data.result.score} />
            <div style={{ minWidth: 0 }}>
              <div style={{ fontFamily: DISPLAY, fontWeight: 900, fontSize: 20 }}>{data.result.score}/10 · {data.result.title}</div>
              <div style={{ fontSize: 14, color: 'rgba(255,255,255,0.7)', marginTop: 2 }}>
                {data.result.seconds}s{me ? ` · rank #${me.rank} of ${data.board.total}` : ''}
              </div>
              <div aria-hidden="true" style={{ display: 'flex', gap: 5, marginTop: 9 }}>
                {data.result.items.map((it) => <span key={it.difficulty} className="dq-npdot" style={{ width: 11, height: 11, borderRadius: '50%', background: it.ok ? '#4ade80' : '#f87171' }} />)}
              </div>
            </div>
          </div>
          <button style={btn(BRAND.teal)} onClick={onReview}>Review and share</button>
        </div>
      )}
      {done && data.streak > 0 && (
        <p className="dq-np" style={{ margin: '18px 0 0', fontSize: 14.5, color: 'rgba(255,255,255,0.8)' }}>🔥 {data.streak} week streak. Play on {nextDate(data.nextWeek.label).replace('Mon ', 'Monday ')} to make it {data.streak + 1}.</p>
      )}
    </section>
  );
}

// ─────────────────────────── numbers ───────────────────────────

// One white strip, four numbers, thin dividers. Not four cards.
export function StatsRow({ stats, streak }) {
  const cells = [
    ['Streak', streak > 0 ? `🔥 ${streak}` : '0', streak === 1 ? 'week' : 'weeks'],
    ['Quizzes played', stats?.played ?? 0, ''],
    ['Average score', stats?.avg ?? '–', stats?.avg != null ? '/10' : ''],
    ['Best score', stats?.best ?? '–', stats?.best != null ? '/10' : ''],
  ];
  return (
    <section style={{ ...card, marginTop: 16, padding: 0, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', overflow: 'hidden' }}>
      {cells.map(([label, value, unit], i) => (
        <div key={label} style={{ padding: '18px 20px', borderLeft: i ? `1px solid ${BRAND.greyLight}` : 'none', borderTop: 'none' }}>
          <div style={{ fontSize: 12, fontWeight: 800, letterSpacing: 1.2, textTransform: 'uppercase', color: BRAND.grey }}>{label}</div>
          <div style={{ fontFamily: DISPLAY, fontWeight: 900, fontSize: 30, marginTop: 4, fontVariantNumeric: 'tabular-nums' }}>{value}<span style={{ fontSize: 15, color: BRAND.grey, fontWeight: 700, marginLeft: 3 }}>{unit}</span></div>
        </div>
      ))}
    </section>
  );
}

// ─────────────────────────── history ───────────────────────────

const tone = (score) => (score >= 8 ? BRAND.purple : score >= 5 ? BRAND.teal : '#f59e0b');

function ScoreBars({ weeks }) {
  const ordered = [...weeks].reverse(); // oldest on the left
  const box = useRef(null);
  useMotion(box, ({ gsap }) => {
    gsap.from('.dq-bar', { scaleY: 0, transformOrigin: 'bottom', duration: 0.6, ease: 'back.out(1.4)', stagger: 0.05 });
  }, [ordered.length]);
  return (
    <div ref={box} role="img" aria-label={`Your scores for the last ${ordered.length} quizzes`} style={{ display: 'flex', alignItems: 'flex-end', gap: 'clamp(6px, 2vw, 14px)', height: 140, padding: '16px 0 0' }}>
      {ordered.map((w) => {
        const done = w.state === 'done';
        return (
          <div key={w.weekStart} title={done ? `${w.label}: ${w.score}/10` : `${w.label}: ${w.state === 'open' ? 'not played yet' : 'not played'}`} style={{ flex: 1, minWidth: 0, height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', alignItems: 'center', gap: 6 }}>
            <span style={{ fontSize: 12, fontWeight: 800, color: done ? BRAND.black : BRAND.grey }}>{done ? w.score : '–'}</span>
            <div style={{ width: '100%', maxWidth: 46, flex: '0 0 auto', height: done ? Math.max(w.score * 8, 4) : 5, minHeight: 4, borderRadius: done ? '8px 8px 3px 3px' : 3, background: done ? tone(w.score) : BRAND.greyLight }} className="dq-bar" />
            <span style={{ fontSize: 10.5, color: BRAND.grey, fontWeight: 700, whiteSpace: 'nowrap' }}>{shortDate(w.weekStart)}</span>
          </div>
        );
      })}
    </div>
  );
}

function WeekRow({ w, onPlay }) {
  const done = w.state === 'done';
  return (
    <div className="dq-row" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px 18px', padding: '14px 4px', borderTop: `1px solid ${BRAND.greyLight}` }}>
      <div style={{ flex: '1 1 170px', minWidth: 0 }}>
        <div style={{ fontWeight: 800, fontSize: 15 }}>{w.label}</div>
        <div style={{ fontSize: 13, color: BRAND.grey, marginTop: 2 }}>{done ? w.title : w.state === 'open' ? 'This week' : 'Not played'}</div>
      </div>
      {done ? (
        <>
          <div style={{ fontFamily: DISPLAY, fontWeight: 900, fontSize: 24, color: tone(w.score), minWidth: 64 }}>{w.score}<span style={{ fontSize: 13, color: BRAND.grey }}>/10</span></div>
          <div style={{ fontSize: 13.5, color: BRAND.grey, flex: '1 1 150px' }}>
            <strong style={{ color: BRAND.black }}>#{w.rank}</strong> of {w.riders} · {w.seconds}s
            {w.avg != null ? <><br />Field average {w.avg}</> : null}
          </div>
        </>
      ) : w.state === 'open' ? (
        <button type="button" className="dq-link" onClick={onPlay} style={{ fontSize: 14 }}>Play this week’s quiz</button>
      ) : (
        <span style={{ fontSize: 13.5, color: BRAND.grey }}>{w.riders} {w.riders === 1 ? 'rider' : 'riders'} played</span>
      )}
    </div>
  );
}

function MonthTile({ m }) {
  const win = m.top[0];
  return (
    <section style={{ ...card, padding: 20, display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div>
        <div style={{ fontSize: 12, fontWeight: 800, letterSpacing: 1.6, textTransform: 'uppercase', color: m.current ? BRAND.tealDark : BRAND.grey }}>{m.current ? 'Leading this month' : 'Monthly winner'}</div>
        <h3 style={{ fontFamily: DISPLAY, fontSize: 20, fontWeight: 900, margin: '2px 0 0' }}>{m.monthName}</h3>
      </div>
      {win ? (
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <Rosette place={1} size={30} />
          <Avatar name={win.username} size={40} />
          <div style={{ minWidth: 0 }}>
            <div style={{ fontWeight: 900, fontSize: 17, overflow: 'hidden', textOverflow: 'ellipsis' }}>{win.username}{win.me ? ' (you)' : ''}</div>
            <div style={{ fontSize: 13.5, color: BRAND.grey }}><strong style={{ color: BRAND.black }}>{win.avg}</strong> average over {win.played} {win.played === 1 ? 'quiz' : 'quizzes'}</div>
          </div>
        </div>
      ) : (
        <p style={{ margin: 0, fontSize: 14, color: BRAND.grey }}>Nobody has played enough quizzes to qualify yet.</p>
      )}
      {m.top.length > 1 && (
        <ol start={2} style={{ margin: 0, paddingLeft: 22, fontSize: 14, color: BRAND.grey, display: 'grid', gap: 3 }}>
          {m.top.slice(1).map((t) => <li key={t.rank}><strong style={{ color: BRAND.black }}>{t.username}{t.me ? ' (you)' : ''}</strong> · {t.avg} average</li>)}
        </ol>
      )}
      <p style={{ margin: 'auto 0 0', paddingTop: 10, borderTop: `1px solid ${BRAND.greyLight}`, fontSize: 13.5, color: BRAND.grey, lineHeight: 1.5 }}>
        {m.me
          ? <>You: <strong style={{ color: BRAND.black }}>{m.me.avg}</strong> average · rank #{m.me.rank} of {m.riders}</>
          : <>Play at least {m.needed} of this month’s {m.quizzes} {m.quizzes === 1 ? 'quiz' : 'quizzes'} to qualify.</>}
      </p>
    </section>
  );
}

export function HistoryPane({ hist, streak, onPlay, children }) {
  const played = hist.weeks.filter((w) => w.state === 'done').length;
  return (
    <>
      <StatsRow stats={hist.stats} streak={streak} />

      <section style={{ ...card, marginTop: 16 }}>
        <h2 style={h2}>My quizzes</h2>
        {hist.weeks.length === 0 ? (
          <p style={{ margin: 0, color: BRAND.grey }}>There are no past quizzes yet. Your scores will build up here, week by week.</p>
        ) : (
          <>
            <p style={{ margin: 0, fontSize: 14, color: BRAND.grey }}>{played === 0 ? 'You have not finished a quiz yet.' : `Your last ${hist.weeks.length} ${hist.weeks.length === 1 ? 'quiz' : 'quizzes'}, oldest to newest.`}</p>
            <ScoreBars weeks={hist.weeks} />
            <div style={{ marginTop: 14 }}>
              {hist.weeks.map((w) => <WeekRow key={w.weekStart} w={w} onPlay={onPlay} />)}
            </div>
          </>
        )}
      </section>

      <h2 style={{ ...h2, margin: '30px 2px 4px' }}>Monthly winners</h2>
      <p style={{ margin: '0 2px 14px', fontSize: 14, color: BRAND.grey, lineHeight: 1.5 }}>The rider with the highest average score for the month. Play at least half of that month’s quizzes to qualify.</p>
      {hist.months.length === 0
        ? <section style={{ ...card, color: BRAND.grey }}>The first month’s standings will show up here once a quiz has been played.</section>
        : <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(270px, 1fr))', gap: 14 }}>{hist.months.map((m) => <MonthTile key={m.month} m={m} />)}</div>}

      {children}
    </>
  );
}
