// Server-only: every /api/websites/dq/* endpoint for the Weekly Quiz.
// Dispatched from app/api/websites/[...path]/route.js (one serverless function for the whole /api/websites tree).
import { NextResponse } from 'next/server';
import crypto from 'crypto';
import { serviceClient, requireAdmin, rateLimited, UUID_RE, SITE_URL } from '@/lib/websites/server';
import { sendPushToAdmins } from '@/lib/websites/push';
import {
  QUIZ_SIZE, PER_LEVEL, QUESTION_SECONDS, USERNAME_RE, EMAIL_RE,
  weekStartOf, addDays, isMonday, isYmd, weekLabel, monthName, currentMonth, monthOfWeek, titleFor,
} from './shared';
import {
  hashPassword, verifyPassword, DUMMY_HASH, COOKIE, makeToken, readToken, cookieOptions,
  optionsFor, questionIsReady, shuffled, settleAttempt, applyAnswer, scoreAttempt, randomPassword, streakOf,
} from './server';

// ─── tiny helpers ───

const json = (data, status = 200) => NextResponse.json(data, { status, headers: { 'Cache-Control': 'no-store' } });
const fail = (message, status = 400) => json({ error: message }, status);
const must = (res) => { if (res.error) throw res.error; return res.data; };
const clean = (v, max) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
const body = async (req) => { try { return (await req.json()) || {}; } catch { return {}; } };

function normalizePhone(raw) {
  const digits = String(raw || '').replace(/[\s()-]/g, '');
  const m = digits.match(/^(?:\+?27|0)(\d{9})$/);
  return m ? `+27${m[1]}` : null;
}

// ─── who is calling ───

async function getPlayer(req, db) {
  const tok = readToken(req.cookies.get(COOKIE)?.value);
  if (!tok) return null;
  const { data } = await db.from('dq_players').select('*').eq('id', tok.p).maybeSingle();
  if (!data || data.blocked || data.token_version !== tok.v) return null;
  return data;
}

// Names nobody but Laska Legacy should be wearing on the leaderboard (compared without dots, dashes and underscores).
const nameKey = (n) => String(n).toLowerCase().replace(/[._-]/g, '');
const RESERVED = ['admin', 'administrator', 'laska', 'laskalegacy', 'liani', 'moderator', 'staff', 'support', 'official', 'weeklyquiz', 'quiz'];
const isReserved = (n) => { const k = nameKey(n); return RESERVED.includes(k) || k.startsWith('admin') || k.startsWith('laskalegacy'); };

const publicPlayer = (p) => ({ username: p.username, hasEmail: !!p.email, hasPhone: !!p.phone });

// ─── a week's quiz, a player's attempt ───

async function loadQuiz(db, weekStart) {
  const quiz = (await db.from('dq_quizzes').select('*').eq('week_start', weekStart).maybeSingle()).data;
  if (!quiz) return null;
  const rows = must(await db.from('dq_questions').select('*').in('id', quiz.question_ids));
  const byId = new Map(rows.map((r) => [r.id, r]));
  const questions = quiz.question_ids.map((id) => byId.get(id));
  if (questions.length !== QUIZ_SIZE || !questions.every(Boolean)) return null;
  return { weekStart, questions };
}

// Moves the attempt past any questions whose clock ran out, scores it if it is done, and saves the result.
async function settleAndSave(db, attempt, questions) {
  const next = settleAttempt(attempt);
  if (next.q_index >= QUIZ_SIZE && !attempt.finished_at) {
    const { score, totalMs } = scoreAttempt(next.answers, questions.map((q) => q.answer));
    next.score = score; next.total_ms = totalMs; next.finished_at = new Date().toISOString();
  }
  if (next.q_index === attempt.q_index && next.finished_at === attempt.finished_at) return attempt;
  const res = await db.from('dq_attempts')
    .update({ answers: next.answers, q_index: next.q_index, q_started_at: next.q_started_at, score: next.score ?? null, total_ms: next.total_ms ?? null, finished_at: next.finished_at ?? null })
    .eq('id', attempt.id).eq('q_index', attempt.q_index).select().maybeSingle();
  if (res.error) throw res.error;
  if (res.data) return res.data;
  return must(await db.from('dq_attempts').select('*').eq('id', attempt.id).single()); // someone else moved it first
}

function questionView(quiz, attempt) {
  const i = attempt.q_index;
  const q = quiz.questions[i];
  const elapsed = Date.now() - new Date(attempt.q_started_at).getTime();
  return {
    weekStart: quiz.weekStart,
    index: i,
    total: QUIZ_SIZE,
    difficulty: i + 1,
    text: q.question,
    options: optionsFor(quiz.weekStart, q),
    secondsLeft: Math.max(0, Math.min(QUESTION_SECONDS, QUESTION_SECONDS - elapsed / 1000)),
  };
}

// A question the player missed shows its right answer next to theirs. Questions they got right do not echo the answer,
// so the full answer sheet is not handed out; the whole sheet appears the following week under "Last week's answers".
function resultView(quiz, attempt) {
  const answers = attempt.answers || [];
  return {
    weekStart: quiz.weekStart,
    score: attempt.score,
    title: titleFor(attempt.score),
    seconds: Math.round((attempt.total_ms || 0) / 100) / 10,
    items: quiz.questions.map((q, i) => {
      const ok = answers[i]?.c != null && answers[i].c === q.answer;
      return { difficulty: i + 1, question: q.question, yours: answers[i]?.c ?? null, ok, ...(ok ? {} : { answer: q.answer, reference: q.reference || '' }) };
    }),
  };
}

async function attemptFor(db, playerId, weekStart) {
  return (await db.from('dq_attempts').select('*').eq('player_id', playerId).eq('week_start', weekStart).maybeSingle()).data;
}

// ─── leaderboard, streak, monthly challenge ───

async function loadBoard(db, weekStart, meId) {
  const rows = await fetchAll(() => db.from('dq_attempts').select('player_id, score, total_ms').eq('week_start', weekStart).not('finished_at', 'is', null).order('id'));
  rows.sort((a, b) => b.score - a.score || a.total_ms - b.total_ms);
  const top = rows.slice(0, 10);
  const ids = top.map((r) => r.player_id);
  const names = ids.length ? must(await db.from('dq_players').select('id, username').in('id', ids)) : [];
  const nameOf = new Map(names.map((n) => [n.id, n.username]));
  const myIdx = meId ? rows.findIndex((r) => r.player_id === meId) : -1;
  // Weeks in a row, for the little flame next to each rider.
  const played = ids.length ? must(await db.from('dq_attempts').select('player_id, week_start').in('player_id', ids).not('finished_at', 'is', null)) : [];
  const weeksOf = new Map();
  for (const a of played) { if (!weeksOf.has(a.player_id)) weeksOf.set(a.player_id, []); weeksOf.get(a.player_id).push(a.week_start); }
  const nowWeek = weekStartOf();
  return {
    top: top.map((r, i) => ({
      rank: i + 1, username: nameOf.get(r.player_id) || 'Player', score: r.score, seconds: Math.round(r.total_ms / 100) / 10, me: r.player_id === meId,
      streak: streakOf(weeksOf.get(r.player_id) || [], nowWeek, addDays),
    })),
    total: rows.length,
    me: myIdx >= 0 ? { rank: myIdx + 1, score: rows[myIdx].score } : null,
    avgScore: rows.length ? Math.round((rows.reduce((t, r) => t + r.score, 0) / rows.length) * 10) / 10 : null,
    fastest: rows.length ? Math.round(Math.min(...rows.map((r) => r.total_ms)) / 100) / 10 : null,
  };
}

async function playerStreak(db, playerId, thisWeek) {
  const rows = must(await db.from('dq_attempts').select('week_start').eq('player_id', playerId).not('finished_at', 'is', null));
  return streakOf(rows.map((r) => r.week_start), thisWeek, addDays);
}

const nextMonth = (ym) => { const [y, m] = ym.split('-').map(Number); return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`; };

async function challengeFor(db, month, meId) {
  const c = (await db.from('dq_challenges').select('*').eq('month', month).maybeSingle()).data;
  if (!c) return null;
  const quizzes = must(await db.from('dq_quizzes').select('week_start').gte('week_start', `${month}-01`).lt('week_start', `${nextMonth(month)}-01`));
  const weeks = quizzes.map((q) => q.week_start);
  let have = 0;
  if (meId && weeks.length) {
    const mine = must(await db.from('dq_attempts').select('score').eq('player_id', meId).in('week_start', weeks).not('finished_at', 'is', null));
    have = mine.filter((a) => a.score >= c.min_score).length;
  }
  let winner = null;
  if (c.winner_player_id) winner = (await db.from('dq_players').select('username').eq('id', c.winner_player_id).maybeSingle()).data?.username || null;
  return {
    month, monthName: monthName(month), title: c.title, prize: c.prize, minScore: c.min_score, minQuizzes: c.min_quizzes,
    quizzesThisMonth: weeks.length, have, qualified: have >= c.min_quizzes, winner,
  };
}

// Played, average and best, for the little stats row.
async function playerStats(db, playerId) {
  const rows = must(await db.from('dq_attempts').select('score').eq('player_id', playerId).not('finished_at', 'is', null));
  const scores = rows.map((r) => r.score).filter((x) => typeof x === 'number');
  return {
    played: scores.length,
    avg: scores.length ? Math.round((scores.reduce((t, x) => t + x, 0) / scores.length) * 10) / 10 : null,
    best: scores.length ? Math.max(...scores) : null,
  };
}

// Who topped last week's board: shown as "Last week's champion".
async function lastChampion(db, thisWeek) {
  const b = await loadBoard(db, addDays(thisWeek, -7), null);
  const w = b.top[0];
  return w ? { username: w.username, score: w.score, seconds: w.seconds, riders: b.total } : null;
}

// Last week's questions with their answers: unlocked once the week is over.
async function lastWeekReveal(db, thisWeek) {
  const quiz = await loadQuiz(db, addDays(thisWeek, -7));
  if (!quiz) return null;
  return {
    label: weekLabel(quiz.weekStart),
    items: quiz.questions.map((q, i) => ({ difficulty: i + 1, question: q.question, answer: q.answer, reference: q.reference || '' })),
  };
}

// ─── player endpoints ───

async function home(req, db) {
  const player = await getPlayer(req, db);
  const thisWeek = weekStartOf();
  const out = {
    player: player ? publicPlayer(player) : null,
    week: { start: thisWeek, label: weekLabel(thisWeek), closes: addDays(thisWeek, 6) },
    nextWeek: { start: addDays(thisWeek, 7), label: weekLabel(addDays(thisWeek, 7)) },
    serverNow: Date.now(), // lets the countdown ignore a wrong clock on the player's phone
    hasQuiz: false, status: 'none', question: null, result: null, streak: 0,
    board: await loadBoard(db, thisWeek, player?.id),
    challenge: await challengeFor(db, currentMonth(), player?.id),
    lastWeek: await lastWeekReveal(db, thisWeek),
    champion: await lastChampion(db, thisWeek),
  };
  const quiz = await loadQuiz(db, thisWeek);
  out.hasQuiz = !!quiz;
  if (!quiz) return json(out);

  if (player) {
    let attempt = await attemptFor(db, player.id, thisWeek);
    out.status = 'not_started';
    if (attempt) {
      attempt = await settleAndSave(db, attempt, quiz.questions);
      if (attempt.finished_at) { out.status = 'finished'; out.result = resultView(quiz, attempt); }
      else { out.status = 'in_progress'; out.question = questionView(quiz, attempt); }
    }
    out.streak = await playerStreak(db, player.id, thisWeek);
    out.stats = await playerStats(db, player.id);
    if (out.status === 'finished') out.board = await loadBoard(db, thisWeek, player.id);
  }
  return json(out);
}

// Monthly standing: highest average score wins. A rider has to have played at least half of that month's quizzes,
// so one lucky 10 cannot beat someone who kept turning up. Ties go to whoever played more, then to the faster rider.
function monthStanding(weeks, byWeek) {
  const per = new Map();
  for (const w of weeks) for (const a of byWeek.get(w) || []) {
    const e = per.get(a.player_id) || { id: a.player_id, n: 0, sum: 0, ms: 0 };
    e.n += 1; e.sum += a.score; e.ms += a.total_ms || 0;
    per.set(a.player_id, e);
  }
  const needed = Math.max(1, Math.ceil(weeks.length / 2));
  const list = [...per.values()].map((e) => ({ ...e, avg: e.sum / e.n, avgMs: e.ms / e.n }));
  const ranked = list.filter((e) => e.n >= needed).sort((a, b) => b.avg - a.avg || b.n - a.n || a.avgMs - b.avgMs);
  return { needed, ranked, riders: list.length };
}

async function history(req, db) {
  const p = await getPlayer(req, db);
  if (!p) return fail('Please log in.', 401);
  const thisWeek = weekStartOf();
  const quizzes = must(await db.from('dq_quizzes').select('week_start').lt('week_start', addDays(thisWeek, 1)));
  const weeks = quizzes.map((q) => q.week_start).sort().reverse();
  const monthKeys = [...new Set(weeks.map(monthOfWeek))].slice(0, 6);
  const wanted = weeks.filter((w) => monthKeys.includes(monthOfWeek(w)));
  const byWeek = new Map();
  await Promise.all(wanted.map(async (w) => {
    byWeek.set(w, await fetchAll(() => db.from('dq_attempts').select('player_id, score, total_ms').eq('week_start', w).not('finished_at', 'is', null).order('id')));
  }));

  const rows = wanted.slice(0, 12).map((w) => {
    const all = [...(byWeek.get(w) || [])].sort((a, b) => b.score - a.score || a.total_ms - b.total_ms);
    const idx = all.findIndex((a) => a.player_id === p.id);
    const base = { weekStart: w, label: weekLabel(w), riders: all.length, avg: all.length ? Math.round((all.reduce((t, a) => t + a.score, 0) / all.length) * 10) / 10 : null };
    if (idx < 0) return { ...base, state: w === thisWeek ? 'open' : 'missed' };
    return { ...base, state: 'done', score: all[idx].score, title: titleFor(all[idx].score), seconds: Math.round((all[idx].total_ms || 0) / 100) / 10, rank: idx + 1 };
  });

  const months = monthKeys.map((m) => {
    const ws = wanted.filter((w) => monthOfWeek(w) === m);
    const st = monthStanding(ws, byWeek);
    const myIdx = st.ranked.findIndex((e) => e.id === p.id);
    return { month: m, ws, st, myIdx };
  });
  const ids = [...new Set(months.flatMap((m) => m.st.ranked.slice(0, 3).map((e) => e.id)))];
  const names = ids.length ? must(await db.from('dq_players').select('id, username').in('id', ids)) : [];
  const nameOf = new Map(names.map((n) => [n.id, n.username]));
  const r1 = (x) => Math.round(x * 10) / 10;
  const mineAvg = (m) => { const e = m.st.ranked[m.myIdx]; return e ? { avg: r1(e.avg), played: e.n, rank: m.myIdx + 1 } : null; };

  return json({
    stats: { ...(await playerStats(db, p.id)), streak: await playerStreak(db, p.id, thisWeek) },
    weeks: rows,
    months: months.map((m) => ({
      month: m.month, monthName: monthName(m.month), current: m.month === currentMonth(), quizzes: m.ws.length, needed: m.st.needed, riders: m.st.riders,
      top: m.st.ranked.slice(0, 3).map((e, i) => ({ rank: i + 1, username: nameOf.get(e.id) || 'Player', avg: r1(e.avg), played: e.n, me: e.id === p.id })),
      me: mineAvg(m),
    })),
  });
}

async function signup(req, db) {
  const b = await body(req);
  const username = clean(b.username, 64); // not cut short: a name that is too long is refused, not quietly shortened
  const password = String(b.password ?? '');
  const email = clean(b.email, 120).toLowerCase();
  const phoneRaw = clean(b.phone, 30);
  if (!USERNAME_RE.test(username)) return fail('Pick a username of 3 to 20 letters, numbers, dots, dashes or underscores.');
  if (isReserved(username)) return fail('That username is reserved. Please pick another.', 409);
  if (password.length < 6 || password.length > 72) return fail('Your password must be 6 to 72 characters.');
  if (email && !EMAIL_RE.test(email)) return fail('That email address does not look right. You can also leave it empty.');
  const phone = phoneRaw ? normalizePhone(phoneRaw) : null;
  if (phoneRaw && !phone) return fail('Enter a valid South African cell number, or leave it empty.');
  if (b.fairPlay !== true) return fail('Please tick the fair play promise to join.');
  if (await rateLimited(db, req, 'dq_signup', 30, 60)) return fail('Too many sign ups from this connection. Please try again later.', 429);

  const { data, error } = await db.from('dq_players').insert({
    username, password_hash: hashPassword(password), email: email || null, phone, fair_play_accepted_at: new Date().toISOString(),
  }).select().single();
  if (error) {
    if (error.code === '23505') return fail(/username_key/.test(error.message || '') ? 'That name is too close to one that is already taken. Please pick another.' : 'That username is taken. Please pick another.', 409);
    throw error;
  }
  const res = json({ ok: true, player: publicPlayer(data) });
  res.cookies.set(COOKIE, makeToken(data), cookieOptions());
  return res;
}

async function login(req, db) {
  const b = await body(req);
  const username = clean(b.username, 20);
  const password = String(b.password ?? '');
  if (await rateLimited(db, req, 'dq_login', 60, 15)) return fail('Too many tries. Please wait a few minutes and try again.', 429);
  const p = username ? (await db.from('dq_players').select('*').eq('username_lower', username.toLowerCase()).maybeSingle()).data : null;
  const ok = verifyPassword(password.slice(0, 72), p ? p.password_hash : DUMMY_HASH) && !!p;
  if (!ok) return fail('Wrong username or password.', 401);
  if (p.blocked) return fail('This account has been paused. Please contact Laska Legacy.', 403);
  await db.from('dq_players').update({ last_login_at: new Date().toISOString() }).eq('id', p.id);
  const res = json({ ok: true, player: publicPlayer(p) });
  res.cookies.set(COOKIE, makeToken(p), cookieOptions());
  return res;
}

function logout() {
  const res = json({ ok: true });
  res.cookies.set(COOKIE, '', { ...cookieOptions(), maxAge: 0 });
  return res;
}

async function changePassword(req, db) {
  const p = await getPlayer(req, db);
  if (!p) return fail('Please log in.', 401);
  const b = await body(req);
  const next = String(b.next ?? '');
  if (!verifyPassword(String(b.current ?? '').slice(0, 72), p.password_hash)) return fail('Your current password is not right.', 401);
  if (next.length < 6 || next.length > 72) return fail('Your new password must be 6 to 72 characters.');
  const updated = must(await db.from('dq_players').update({ password_hash: hashPassword(next), token_version: p.token_version + 1 }).eq('id', p.id).select().single());
  const res = json({ ok: true });
  res.cookies.set(COOKIE, makeToken(updated), cookieOptions());
  return res;
}

async function start(req, db) {
  const p = await getPlayer(req, db);
  if (!p) return fail('Please log in.', 401);
  const thisWeek = weekStartOf();
  const quiz = await loadQuiz(db, thisWeek);
  if (!quiz) return fail('There is no quiz this week yet. Check back on Monday.', 404);
  let attempt = await attemptFor(db, p.id, thisWeek);
  if (!attempt) {
    const ins = await db.from('dq_attempts').insert({ player_id: p.id, week_start: thisWeek }).select().single();
    if (ins.error && ins.error.code !== '23505') throw ins.error;
    attempt = ins.data || (await attemptFor(db, p.id, thisWeek));
  }
  attempt = await settleAndSave(db, attempt, quiz.questions);
  if (attempt.finished_at) return json({ status: 'finished', result: resultView(quiz, attempt) });
  return json({ status: 'in_progress', question: questionView(quiz, attempt) });
}

async function answer(req, db) {
  const p = await getPlayer(req, db);
  if (!p) return fail('Please log in.', 401);
  const b = await body(req);
  const thisWeek = weekStartOf();
  const week = b.weekStart === addDays(thisWeek, -7) ? b.weekStart : thisWeek; // a quiz begun just before Monday can be finished
  const quiz = await loadQuiz(db, week);
  let attempt = quiz ? await attemptFor(db, p.id, week) : null;
  if (!quiz || !attempt) return fail('Start the quiz first.', 404);
  attempt = await settleAndSave(db, attempt, quiz.questions);
  if (attempt.finished_at) return json({ status: 'finished', result: resultView(quiz, attempt) });

  const index = Number(b.index);
  if (index !== attempt.q_index) return json({ status: 'in_progress', resync: true, question: questionView(quiz, attempt) });
  const choice = b.choice == null ? null : Number(b.choice);
  const options = optionsFor(week, quiz.questions[attempt.q_index]);
  if (choice != null && !(Number.isInteger(choice) && choice >= 0 && choice < options.length)) return fail('That is not one of the options.');

  const next = applyAnswer(attempt, choice == null ? null : options[choice]);
  if (next.q_index >= QUIZ_SIZE) {
    const { score, totalMs } = scoreAttempt(next.answers, quiz.questions.map((q) => q.answer));
    next.score = score; next.total_ms = totalMs; next.finished_at = new Date().toISOString();
  }
  const res = await db.from('dq_attempts')
    .update({ answers: next.answers, q_index: next.q_index, q_started_at: next.q_started_at, score: next.score ?? null, total_ms: next.total_ms ?? null, finished_at: next.finished_at ?? null })
    .eq('id', attempt.id).eq('q_index', attempt.q_index).select().maybeSingle();
  if (res.error) throw res.error;
  const saved = res.data || (await attemptFor(db, p.id, week)); // a double tap lands here and just gets the current state
  if (saved.finished_at) {
    const streak = await playerStreak(db, p.id, thisWeek);
    return json({ status: 'finished', result: resultView(quiz, saved), streak, stats: await playerStats(db, p.id), board: await loadBoard(db, week, p.id) });
  }
  return json({ status: 'in_progress', question: questionView(quiz, saved) });
}

// ─── analytics: what visitors and players do ───

const EVENT_KINDS = new Set(['landing_view', 'app_view', 'share_image', 'share_text']);
const EVENT_CHANNELS = new Set(['shared', 'downloaded', 'copied']);

// Records one thing a visitor did. It must never get in the player's way, so every problem just answers ok.
async function track(req, db) {
  try {
    const b = await body(req);
    const kind = String(b.kind || '');
    if (!EVENT_KINDS.has(kind)) return json({ ok: true });
    if (/bot|crawl|spider|slurp|facebookexternalhit|headless/i.test(req.headers.get('user-agent') || '')) return json({ ok: true });
    const player = await getPlayer(req, db);
    const isShare = kind.startsWith('share_');
    if (isShare && !player) return json({ ok: true });
    if (await rateLimited(db, req, 'dq_track', 600, 60)) return json({ ok: true });
    const week = isYmd(b.weekStart) && b.weekStart <= weekStartOf() ? b.weekStart : null;
    await db.from('dq_events').insert({
      kind,
      visitor: /^[A-Za-z0-9-]{8,64}$/.test(String(b.visitor || '')) ? b.visitor : null,
      player_id: player && (isShare || kind === 'app_view') ? player.id : null,
      week_start: isShare ? week : null,
      channel: EVENT_CHANNELS.has(b.channel) ? b.channel : null,
    });
  } catch (err) { console.error('[dq track]', err); }
  return json({ ok: true });
}

// supabase returns at most 1000 rows a call, so read in pages.
async function fetchAll(make) {
  const out = [];
  for (let from = 0; ; from += 1000) {
    const rows = must(await make().range(from, from + 999));
    out.push(...rows);
    if (rows.length < 1000) break;
  }
  return out;
}

const sastDay = (iso) => new Date(Date.parse(iso) + 2 * 3600 * 1000).toISOString().slice(0, 10);
const r1 = (x) => Math.round(x * 10) / 10;

async function adminAnalytics(db, url) {
  const raw = url.searchParams.get('days');
  const asked = raw == null ? 30 : Number(raw);
  const days = [7, 30, 90].includes(asked) ? asked : asked === 0 ? 0 : 30; // 0 = all time
  const since = days ? new Date(Date.now() - days * 86400000).toISOString() : null;

  const events = await fetchAll(() => { let q = db.from('dq_events').select('kind, visitor, player_id, week_start, channel, created_at').order('created_at'); if (since) q = q.gte('created_at', since); return q; });
  const attempts = await fetchAll(() => { let q = db.from('dq_attempts').select('player_id, week_start, started_at, finished_at, score').order('started_at'); if (since) q = q.gte('started_at', since); return q; });
  let pq = db.from('dq_players').select('id', { count: 'exact', head: true });
  if (since) pq = pq.gte('created_at', since);
  const signups = (await pq).count || 0;
  const first = (await db.from('dq_events').select('created_at').order('created_at').limit(1)).data?.[0];

  const of = (k) => events.filter((e) => e.kind === k);
  const landing = of('landing_view');
  const images = of('share_image');
  const texts = of('share_text');
  const finished = attempts.filter((a) => a.finished_at);
  const sharedQuizzes = new Set([...images, ...texts].filter((e) => e.player_id && e.week_start).map((e) => e.player_id + '|' + e.week_start));
  const totals = {
    visitors: new Set(landing.map((e) => e.visitor).filter(Boolean)).size,
    views: landing.length,
    signups,
    started: attempts.length,
    finished: finished.length,
    avgScore: finished.length ? r1(finished.reduce((t, a) => t + a.score, 0) / finished.length) : null,
    sharedQuizzes: sharedQuizzes.size,
    sharers: new Set([...images, ...texts].map((e) => e.player_id).filter(Boolean)).size,
    imageShares: images.length,
    imageNative: images.filter((e) => e.channel === 'shared').length,
    imageDownloads: images.filter((e) => e.channel === 'downloaded').length,
    textShares: texts.length,
  };

  // The last 30 days (or the range, if shorter), one entry per South African day.
  const span = Math.min(days || 30, 30);
  const today = sastDay(new Date().toISOString());
  const daily = Array.from({ length: span }, (_, i) => ({ date: addDays(today, i - span + 1), views: 0, started: 0, finished: 0, shares: 0 }));
  const slot = new Map(daily.map((d) => [d.date, d]));
  for (const e of landing) { const d = slot.get(sastDay(e.created_at)); if (d) d.views++; }
  for (const a of attempts) { const d = slot.get(sastDay(a.started_at)); if (d) d.started++; }
  for (const a of finished) { const d = slot.get(sastDay(a.finished_at)); if (d) d.finished++; }
  for (const e of [...images, ...texts]) { const d = slot.get(sastDay(e.created_at)); if (d) d.shares++; }

  // One row per quiz week.
  const weeks = new Map();
  const row = (w) => { if (!weeks.has(w)) weeks.set(w, { weekStart: w, label: weekLabel(w), views: 0, started: 0, finished: 0, scoreSum: 0, images: 0, texts: 0 }); return weeks.get(w); };
  for (const e of landing) row(weekStartOf(Date.parse(e.created_at))).views++;
  for (const a of attempts) { const r = row(a.week_start); r.started++; if (a.finished_at) { r.finished++; r.scoreSum += a.score; } }
  for (const e of images) if (e.week_start) row(e.week_start).images++;
  for (const e of texts) if (e.week_start) row(e.week_start).texts++;
  const weekRows = [...weeks.values()].sort((a, b) => (a.weekStart < b.weekStart ? 1 : -1)).slice(0, 12)
    .map(({ scoreSum, ...r }) => ({ ...r, avgScore: r.finished ? r1(scoreSum / r.finished) : null }));

  return json({ days, trackingSince: first?.created_at || null, totals, daily, weeks: weekRows });
}

// ─── admin: overview ───

async function adminOverview(db) {
  const thisWeek = weekStartOf();
  const questions = must(await db.from('dq_questions').select('id, level, options_status, wrong_answers, answer, question'));
  const quizzes = must(await db.from('dq_quizzes').select('week_start, question_ids').gte('week_start', thisWeek));
  const used = new Set(must(await db.from('dq_quizzes').select('question_ids')).flatMap((q) => q.question_ids));
  const ready = questions.filter(questionIsReady);
  const byLevel = (list) => Object.fromEntries([1, 2, 3, 4, 5].map((l) => [l, list.filter((q) => q.level === l).length]));
  const scheduled = new Set(quizzes.map((q) => q.week_start));
  let firstGap = null;
  for (let i = 0; i < 26 && !firstGap; i++) { const w = addDays(thisWeek, i * 7); if (!scheduled.has(w)) firstGap = w; }
  const attempts = must(await db.from('dq_attempts').select('finished_at').eq('week_start', thisWeek));
  const log = (await db.from('dq_release_log').select('*').eq('week_start', thisWeek).maybeSingle()).data;
  const { count: players } = await db.from('dq_players').select('id', { count: 'exact', head: true });
  return {
    week: { start: thisWeek, label: weekLabel(thisWeek), hasQuiz: scheduled.has(thisWeek), started: attempts.length, finished: attempts.filter((a) => a.finished_at).length, notifiedAt: log?.notified_at || null, sharedAt: log?.shared_at || null },
    scheduledAhead: scheduled.size,
    firstGap: firstGap ? { start: firstGap, label: weekLabel(firstGap) } : null,
    questions: {
      total: questions.length,
      ready: ready.length,
      draft: questions.filter((q) => q.options_status === 'draft').length,
      missing: questions.filter((q) => q.options_status === 'missing').length,
      readyByLevel: byLevel(ready),
      unusedReadyByLevel: byLevel(ready.filter((q) => !used.has(q.id))),
    },
    players: players || 0,
  };
}

// ─── admin: questions ───

async function lockedQuestionIds(db) {
  // Questions in a quiz somebody has already started must not change, or their results would stop making sense.
  // A quiz can only have attempts once its week has started, so ask each of those weeks whether anyone played.
  const quizzes = must(await db.from('dq_quizzes').select('week_start, question_ids').lt('week_start', addDays(weekStartOf(), 1)));
  const played = await Promise.all(quizzes.map(async (z) => ((await db.from('dq_attempts').select('id').eq('week_start', z.week_start).limit(1)).data?.length ? z : null)));
  return new Set(played.filter(Boolean).flatMap((z) => z.question_ids));
}

async function usedMap(db) {
  const map = new Map();
  for (const q of must(await db.from('dq_quizzes').select('week_start, question_ids'))) {
    for (const id of q.question_ids) map.set(id, [...(map.get(id) || []), q.week_start].sort());
  }
  return map;
}

function validateQuestion(b) {
  const level = Number(b.level);
  const question = clean(b.question, 500);
  const answer = clean(b.answer, 300);
  const wrong = (Array.isArray(b.wrong) ? b.wrong : []).map((w) => clean(w, 300)).filter(Boolean);
  const topic = clean(b.topic, 60);
  const reference = clean(b.reference, 120);
  if (!Number.isInteger(level) || level < 1 || level > 5) return { error: 'Level must be 1 to 5.' };
  if (!question) return { error: 'The question is empty.' };
  if (!answer) return { error: 'The correct answer is empty.' };
  if (wrong.length > 3) return { error: 'Give two or three wrong answers.' };
  const all = [answer, ...wrong].map((x) => x.toLowerCase());
  if (new Set(all).size !== all.length) return { error: 'The options must all be different.' };
  return { value: { level, question, answer, wrong, topic, reference } };
}

async function adminQuestions(db) {
  const rows = must(await db.from('dq_questions').select('*').order('level').order('sort_order').order('created_at'));
  const used = await usedMap(db);
  const locked = await lockedQuestionIds(db);
  return json({ questions: rows.map((q) => ({ ...q, usedIn: used.get(q.id) || [], locked: locked.has(q.id) })) });
}

async function adminSaveQuestion(db, b) {
  const v = validateQuestion(b);
  if (v.error) return fail(v.error);
  const { level, question, answer, wrong, topic, reference } = v.value;
  const status = wrong.length >= 2 ? (b.approved ? 'approved' : 'draft') : 'missing';
  const patch = { level, topic, reference, question, answer, wrong_answers: wrong, options_status: status, updated_at: new Date().toISOString() };
  if (b.id) {
    if (!UUID_RE.test(b.id)) return fail('Bad id.');
    if ((await lockedQuestionIds(db)).has(b.id)) return fail('This question is in a quiz players have already started, so it cannot be changed. Add a new question instead.', 409);
    const res = await db.from('dq_questions').update(patch).eq('id', b.id).select().single();
    if (res.error) { if (res.error.code === '23505') return fail('That question already exists at this level.', 409); throw res.error; }
    return json({ question: res.data });
  }
  const { data: last } = await db.from('dq_questions').select('sort_order').eq('level', level).order('sort_order', { ascending: false }).limit(1).maybeSingle();
  const res = await db.from('dq_questions').insert({ ...patch, sort_order: (last?.sort_order || 0) + 1 }).select().single();
  if (res.error) { if (res.error.code === '23505') return fail('That question already exists at this level.', 409); throw res.error; }
  return json({ question: res.data });
}

async function adminImport(db, b) {
  const rows = Array.isArray(b.rows) ? b.rows : [];
  if (!rows.length) return fail('The file has no rows.');
  if (rows.length > 1000) return fail('Please import at most 1000 rows at a time.');
  const existing = must(await db.from('dq_questions').select('id, level, question, options_status'));
  const key = (l, q) => `${l}|${q.toLowerCase()}`;
  const have = new Map(existing.map((e) => [key(e.level, e.question), e]));
  const locked = await lockedQuestionIds(db);
  const errors = [];
  let skipped = 0;
  const seen = new Set();
  const toInsert = [];
  const toUpdate = [];
  const lastOrder = {};
  for (const l of [1, 2, 3, 4, 5]) {
    const { data } = await db.from('dq_questions').select('sort_order').eq('level', l).order('sort_order', { ascending: false }).limit(1).maybeSingle();
    lastOrder[l] = data?.sort_order || 0;
  }
  const sets = new Map(); // set number -> [{ qnum, row, key, ready }]
  rows.forEach((r, i) => {
    const n = r.row || i + 2;
    if (r.problem) { errors.push({ row: n, message: r.problem }); return; }
    const v = validateQuestion({ level: r.level, question: r.question, answer: r.answer, wrong: [r.wrong1, r.wrong2, r.wrong3], topic: r.topic, reference: r.reference });
    if (v.error) { errors.push({ row: n, message: v.error }); return; }
    const { level, question, answer, wrong, topic, reference } = v.value;
    const k = key(level, question);
    if (seen.has(k)) { errors.push({ row: n, message: 'Duplicate of an earlier row in this file.' }); return; }
    seen.add(k);
    const fields = { level, topic, reference, question, answer, wrong_answers: wrong, options_status: wrong.length >= 2 ? 'approved' : 'missing', updated_at: new Date().toISOString() };
    const ex = have.get(k);
    let ready = fields.options_status === 'approved';
    if (ex) {
      if (ex.options_status !== 'approved' && fields.options_status === 'approved' && !locked.has(ex.id)) {
        toUpdate.push({ id: ex.id, fields }); // your spreadsheet answers replace a still-unapproved draft
      } else if (b.overwrite) {
        if (locked.has(ex.id)) { errors.push({ row: n, message: 'Already played by players, so it cannot be changed.' }); return; }
        toUpdate.push({ id: ex.id, fields });
      } else { skipped += 1; ready = ex.options_status === 'approved'; }
    } else {
      lastOrder[level] += 1;
      toInsert.push({ ...fields, sort_order: lastOrder[level] });
    }
    const setNo = b.schedule === false || r.set == null || r.set === '' ? null : Number(r.set);
    if (setNo != null && Number.isFinite(setNo)) {
      if (!sets.has(setNo)) sets.set(setNo, []);
      sets.get(setNo).push({ qnum: Number(r.qnum) || 0, row: n, key: k, ready });
    }
  });

  // Each Set of 10 becomes one weekly quiz, in Set order, on the next free Mondays.
  const quizzes = must(await db.from('dq_quizzes').select('week_start, question_ids'));
  const taken = new Set(quizzes.map((z) => z.week_start));
  const signatures = new Set(quizzes.map((z) => [...z.question_ids].sort().join(',')));
  let cursor = b.start === 'current' ? weekStartOf() : addDays(weekStartOf(), 7);
  const plan = [];
  const setNotes = [];
  for (const [setNo, items] of [...sets.entries()].sort((a, c) => a[0] - c[0])) {
    items.sort((a, c) => a.qnum - c.qnum || a.row - c.row);
    if (items.length !== QUIZ_SIZE) { setNotes.push({ set: setNo, message: `has ${items.length} usable question${items.length === 1 ? '' : 's'} (a quiz needs ${QUIZ_SIZE}), so it was not scheduled` }); continue; }
    if (items.some((x) => !x.ready)) { setNotes.push({ set: setNo, message: 'includes a question that still needs its wrong answers approved, so it was not scheduled' }); continue; }
    const known = items.map((x) => have.get(x.key)?.id);
    if (known.every(Boolean) && signatures.has([...known].sort().join(','))) { setNotes.push({ set: setNo, message: 'is already scheduled as a quiz, so it was left alone' }); continue; }
    while (taken.has(cursor)) cursor = addDays(cursor, 7);
    taken.add(cursor);
    plan.push({ set: setNo, week: cursor, label: weekLabel(cursor), keys: items.map((x) => x.key) });
  }

  if (b.dryRun) return json({ dryRun: true, wouldAdd: toInsert.length, wouldUpdate: toUpdate.length, skipped, errors, scheduled: plan.map(({ set, week, label }) => ({ set, week, label })), setNotes });

  const idOf = new Map(existing.map((e) => [key(e.level, e.question), e.id]));
  if (toInsert.length) {
    const added = must(await db.from('dq_questions').insert(toInsert).select('id, level, question'));
    for (const a of added) idOf.set(key(a.level, a.question), a.id);
  }
  for (const u of toUpdate) must(await db.from('dq_questions').update(u.fields).eq('id', u.id));
  const scheduled = [];
  if (plan.length) {
    const inserts = plan.map((p) => ({ week_start: p.week, question_ids: p.keys.map((k) => idOf.get(k)) }));
    must(await db.from('dq_quizzes').insert(inserts));
    scheduled.push(...plan.map(({ set, week, label }) => ({ set, week, label })));
  }
  return json({ added: toInsert.length, updated: toUpdate.length, skipped, errors, scheduled, setNotes });
}

async function adminApprove(db, b) {
  let q = db.from('dq_questions').update({ options_status: 'approved', updated_at: new Date().toISOString() }).eq('options_status', 'draft');
  if (!b.all) {
    const ids = (Array.isArray(b.ids) ? b.ids : []).filter((x) => UUID_RE.test(x));
    if (!ids.length) return fail('Nothing selected.');
    q = q.in('id', ids);
  }
  const rows = must(await q.select('id'));
  return json({ approved: rows.length });
}

async function adminDeleteQuestion(db, id) {
  if (!UUID_RE.test(id)) return fail('Bad id.');
  const used = (await usedMap(db)).get(id);
  if (used?.length) return fail(`This question is in the quiz for ${used.map((w) => weekLabel(w)).join(', ')}. Clear or change that week first.`, 409);
  must(await db.from('dq_questions').delete().eq('id', id));
  return json({ ok: true });
}

// ─── admin: weekly quizzes ───

async function adminQuizzes(db, url) {
  const thisWeek = weekStartOf();
  const weeks = Math.min(Math.max(Number(url.searchParams.get('weeks')) || 16, 1), 40);
  const wanted = Array.from({ length: weeks }, (_, i) => addDays(thisWeek, i * 7));
  const quizzes = must(await db.from('dq_quizzes').select('*').in('week_start', wanted));
  const ids = [...new Set(quizzes.flatMap((q) => q.question_ids))];
  const qs = ids.length ? must(await db.from('dq_questions').select('*').in('id', ids)) : [];
  const byId = new Map(qs.map((q) => [q.id, q]));
  const attempts = await fetchAll(() => db.from('dq_attempts').select('week_start, finished_at').in('week_start', wanted).order('id'));
  const logs = must(await db.from('dq_release_log').select('*').in('week_start', wanted));
  const quizOf = new Map(quizzes.map((q) => [q.week_start, q]));
  return json({
    weeks: wanted.map((w) => {
      const q = quizOf.get(w);
      const mine = attempts.filter((a) => a.week_start === w);
      const log = logs.find((l) => l.week_start === w);
      return {
        start: w, label: weekLabel(w), isCurrent: w === thisWeek, month: monthName(monthOfWeek(w)),
        questions: q ? q.question_ids.map((id) => byId.get(id)).filter(Boolean) : null,
        started: mine.length, finished: mine.filter((a) => a.finished_at).length,
        sharedAt: log?.shared_at || null,
      };
    }),
  });
}

async function adminAutofill(db, b) {
  const thisWeek = weekStartOf();
  const count = Math.min(Math.max(Number(b.weeks) || 13, 1), 40);
  const ready = must(await db.from('dq_questions').select('*')).filter(questionIsReady);
  const allQuizzes = must(await db.from('dq_quizzes').select('week_start, question_ids'));
  const stat = new Map(); // question id -> { uses, last }
  for (const q of allQuizzes) for (const id of q.question_ids) { const s = stat.get(id) || { uses: 0, last: '' }; s.uses += 1; if (q.week_start > s.last) s.last = q.week_start; stat.set(id, s); }
  const scheduled = new Set(allQuizzes.map((q) => q.week_start));

  const filled = [], warnings = [];
  const inserts = [];
  for (let i = 0; i < count; i++) {
    const week = addDays(thisWeek, i * 7);
    if (scheduled.has(week)) continue;
    const picked = [];
    let blocked = null;
    for (let level = 1; level <= 5 && !blocked; level++) {
      const pool = shuffled(ready.filter((q) => q.level === level && !picked.includes(q.id)));
      if (pool.length < PER_LEVEL) { blocked = `Level ${level} has only ${pool.length} ready question${pool.length === 1 ? '' : 's'}; each quiz needs ${PER_LEVEL}.`; break; }
      pool.sort((a, b2) => {
        const sa = stat.get(a.id) || { uses: 0, last: '' }, sb = stat.get(b2.id) || { uses: 0, last: '' };
        return sa.uses - sb.uses || (sa.last < sb.last ? -1 : sa.last > sb.last ? 1 : 0);
      });
      picked.push(...pool.slice(0, PER_LEVEL).map((q) => q.id));
    }
    if (blocked) { warnings.push(`Stopped at ${weekLabel(week)}: ${blocked}`); break; }
    const reused = picked.filter((id) => (stat.get(id)?.uses || 0) > 0).length;
    if (reused) warnings.push(`${weekLabel(week)} reuses ${reused} question${reused === 1 ? '' : 's'} already used in another week. Add more questions to avoid repeats.`);
    for (const id of picked) { const s = stat.get(id) || { uses: 0, last: '' }; stat.set(id, { uses: s.uses + 1, last: week }); }
    inserts.push({ week_start: week, question_ids: picked });
    filled.push(week);
  }
  if (inserts.length) must(await db.from('dq_quizzes').insert(inserts));
  return json({ filled, warnings });
}

async function weekHasAttempts(db, week) {
  const { count } = await db.from('dq_attempts').select('id', { count: 'exact', head: true }).eq('week_start', week);
  return (count || 0) > 0;
}

async function adminSetQuiz(db, week, b) {
  if (!isYmd(week) || !isMonday(week)) return fail('That is not a Monday.');
  if (week < weekStartOf()) return fail('You cannot change a quiz from a past week.');
  const ids = Array.isArray(b.questionIds) ? b.questionIds : [];
  if (ids.length !== QUIZ_SIZE || new Set(ids).size !== QUIZ_SIZE || !ids.every((x) => UUID_RE.test(x))) return fail(`A quiz needs ${QUIZ_SIZE} different questions.`);
  if (await weekHasAttempts(db, week)) return fail('Players have already started this quiz, so it cannot be changed.', 409);
  const rows = must(await db.from('dq_questions').select('*').in('id', ids));
  if (rows.length !== QUIZ_SIZE) return fail('One of those questions no longer exists.');
  if (!rows.every(questionIsReady)) return fail('Every question needs two approved wrong answers first.');
  must(await db.from('dq_quizzes').upsert({ week_start: week, question_ids: ids, updated_at: new Date().toISOString() }));
  return json({ ok: true });
}

async function adminClearQuiz(db, week) {
  if (!isYmd(week) || !isMonday(week)) return fail('That is not a Monday.');
  if (await weekHasAttempts(db, week)) return fail('Players have already started this quiz, so it cannot be removed.', 409);
  must(await db.from('dq_quizzes').delete().eq('week_start', week));
  return json({ ok: true });
}

// ─── admin: players ───

async function adminPlayers(db) {
  const players = await fetchAll(() => db.from('dq_players').select('id, username, email, phone, blocked, created_at, last_login_at').order('created_at', { ascending: false }).order('id'));
  const attempts = await fetchAll(() => db.from('dq_attempts').select('player_id, score, finished_at').order('id'));
  return json({
    players: players.map((p) => {
      const mine = attempts.filter((a) => a.player_id === p.id && a.finished_at);
      return { ...p, played: mine.length, best: mine.length ? Math.max(...mine.map((a) => a.score)) : null };
    }),
  });
}

async function adminPlayerAction(db, id, action, b) {
  if (!UUID_RE.test(id)) return fail('Bad id.');
  const p = (await db.from('dq_players').select('*').eq('id', id).maybeSingle()).data;
  if (!p) return fail('Player not found.', 404);
  if (action === 'reset') {
    const password = randomPassword(8);
    must(await db.from('dq_players').update({ password_hash: hashPassword(password), token_version: p.token_version + 1 }).eq('id', id));
    return json({ username: p.username, password });
  }
  if (action === 'block') {
    must(await db.from('dq_players').update({ blocked: !!b.blocked, token_version: p.token_version + 1 }).eq('id', id));
    return json({ ok: true });
  }
  return fail('Unknown action.', 404);
}

// ─── admin: monthly challenge ───

async function qualifiersFor(db, month, c) {
  const quizzes = must(await db.from('dq_quizzes').select('week_start').gte('week_start', `${month}-01`).lt('week_start', `${nextMonth(month)}-01`));
  const weeks = quizzes.map((q) => q.week_start);
  if (!weeks.length) return [];
  const atts = must(await db.from('dq_attempts').select('player_id, score').in('week_start', weeks).not('finished_at', 'is', null));
  const counts = new Map();
  for (const a of atts) if (a.score >= c.min_score) counts.set(a.player_id, (counts.get(a.player_id) || 0) + 1);
  const ids = [...counts.entries()].filter(([, n]) => n >= c.min_quizzes).map(([id]) => id);
  if (!ids.length) return [];
  const players = must(await db.from('dq_players').select('id, username, email, phone').in('id', ids));
  return players.map((p) => ({ ...p, qualifyingQuizzes: counts.get(p.id) }));
}

async function adminChallenge(db, url) {
  const month = url.searchParams.get('month') || currentMonth();
  if (!/^\d{4}-\d{2}$/.test(month)) return fail('Bad month.');
  const c = (await db.from('dq_challenges').select('*').eq('month', month).maybeSingle()).data;
  const quizzes = must(await db.from('dq_quizzes').select('week_start').gte('week_start', `${month}-01`).lt('week_start', `${nextMonth(month)}-01`));
  if (!c) return json({ month, monthName: monthName(month), challenge: null, quizzesThisMonth: quizzes.length, qualifiers: [] });
  const winner = c.winner_player_id ? (await db.from('dq_players').select('username, email, phone').eq('id', c.winner_player_id).maybeSingle()).data : null;
  return json({ month, monthName: monthName(month), challenge: c, quizzesThisMonth: quizzes.length, qualifiers: await qualifiersFor(db, month, c), winner });
}

async function adminSaveChallenge(db, b) {
  const month = String(b.month || '');
  if (!/^\d{4}-\d{2}$/.test(month)) return fail('Bad month.');
  const title = clean(b.title, 80), prize = clean(b.prize, 200);
  const minScore = Number(b.minScore), minQuizzes = Number(b.minQuizzes);
  if (!title || !prize) return fail('Give the challenge a title and a prize.');
  if (!(Number.isInteger(minScore) && minScore >= 1 && minScore <= 10)) return fail('Minimum score must be 1 to 10.');
  if (!(Number.isInteger(minQuizzes) && minQuizzes >= 1 && minQuizzes <= 6)) return fail('Minimum quizzes must be 1 to 6.');
  must(await db.from('dq_challenges').upsert({ month, title, prize, min_score: minScore, min_quizzes: minQuizzes }));
  return json({ ok: true });
}

async function adminPickWinner(db, b) {
  const month = String(b.month || '');
  const c = (await db.from('dq_challenges').select('*').eq('month', month).maybeSingle()).data;
  if (!c) return fail('Set up the challenge first.', 404);
  const q = await qualifiersFor(db, month, c);
  if (!q.length) return fail('Nobody has qualified yet.', 409);
  const winner = q[crypto.randomInt(q.length)];
  must(await db.from('dq_challenges').update({ winner_player_id: winner.id }).eq('month', month));
  return json({ winner });
}

async function adminMarkShared(db, b) {
  if (!isYmd(b.weekStart)) return fail('Bad week.');
  must(await db.from('dq_release_log').upsert({ week_start: b.weekStart, shared_at: new Date().toISOString() }, { onConflict: 'week_start' }));
  return json({ ok: true });
}

// ─── Monday release reminder (called by the Vercel cron job) ───

export async function sendReleaseReminder(db, { force = false } = {}) {
  const week = weekStartOf();
  const log = (await db.from('dq_release_log').select('*').eq('week_start', week).maybeSingle()).data;
  if (log?.notified_at && !force) return { skipped: 'already sent' };
  const quiz = await loadQuiz(db, week);
  const future = must(await db.from('dq_quizzes').select('week_start').gt('week_start', week)).length;
  const lowStock = future < 2 ? ` Only ${future} more week${future === 1 ? '' : 's'} of quizzes scheduled after this one.` : '';
  const msg = quiz
    ? { title: '🐴 This week’s quiz is out!', body: `${weekLabel(week)} is live. Open Admin to grab the promo image and share it.${lowStock}`, tag: `dq-${week}` }
    : { title: '⚠️ No quiz scheduled this week', body: `Nothing is scheduled for ${weekLabel(week)}. Open Admin, Daily Quiz, and fill the week.`, tag: `dq-${week}` };
  const sent = await sendPushToAdmins({ ...msg, url: `${SITE_URL}/admin` }, db);
  if (!force) must(await db.from('dq_release_log').upsert({ week_start: week, notified_at: new Date().toISOString() }, { onConflict: 'week_start' }));
  return { week, hasQuiz: !!quiz, ...sent };
}

async function cron(req, db) {
  const expected = process.env.CRON_SECRET || '';
  const given = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  const a = Buffer.from(given), b = Buffer.from(expected);
  if (!expected || a.length !== b.length || !crypto.timingSafeEqual(a, b)) return fail('Not allowed.', 401);
  return json({ ok: true, ...(await sendReleaseReminder(db)) });
}

// ─── the router ───

export async function handle(req, method, segs) {
  try {
    const db = serviceClient();
    const route = `${method} ${segs.join('/')}`;
    const url = new URL(req.url);

    // public + player
    if (route === 'GET home') return await home(req, db);
    if (route === 'POST track') return await track(req, db);
    if (route === 'GET history') return await history(req, db);
    if (route === 'POST signup') return await signup(req, db);
    if (route === 'POST login') return await login(req, db);
    if (route === 'POST logout') return logout();
    if (route === 'POST password') return await changePassword(req, db);
    if (route === 'POST start') return await start(req, db);
    if (route === 'POST answer') return await answer(req, db);
    if (route === 'GET cron/release') return await cron(req, db);

    // admin
    if (segs[0] === 'admin') {
      if (!requireAdmin(req)) return fail('Not allowed.', 401);
      const [, a, b2, c] = segs;
      if (method === 'GET' && a === 'overview') return json(await adminOverview(db));
      if (method === 'GET' && a === 'analytics') return await adminAnalytics(db, url);
      if (a === 'questions') {
        if (method === 'GET' && !b2) return await adminQuestions(db);
        if (method === 'POST' && !b2) return await adminSaveQuestion(db, await body(req));
        if (method === 'POST' && b2 === 'import') return await adminImport(db, await body(req));
        if (method === 'POST' && b2 === 'approve') return await adminApprove(db, await body(req));
        if (method === 'DELETE' && b2) return await adminDeleteQuestion(db, b2);
      }
      if (a === 'quizzes') {
        if (method === 'GET' && !b2) return await adminQuizzes(db, url);
        if (method === 'POST' && b2 === 'autofill') return await adminAutofill(db, await body(req));
        if (method === 'PUT' && b2) return await adminSetQuiz(db, b2, await body(req));
        if (method === 'DELETE' && b2) return await adminClearQuiz(db, b2);
      }
      if (a === 'players') {
        if (method === 'GET' && !b2) return await adminPlayers(db);
        if (method === 'POST' && b2 && c) return await adminPlayerAction(db, b2, c, await body(req));
        if (method === 'DELETE' && b2) {
          if (!UUID_RE.test(b2)) return fail('Bad id.');
          must(await db.from('dq_players').delete().eq('id', b2));
          return json({ ok: true });
        }
      }
      if (a === 'challenge') {
        if (method === 'GET' && !b2) return await adminChallenge(db, url);
        if (method === 'PUT' && !b2) return await adminSaveChallenge(db, await body(req));
        if (method === 'POST' && b2 === 'winner') return await adminPickWinner(db, await body(req));
      }
      if (method === 'POST' && a === 'shared') return await adminMarkShared(db, await body(req));
      if (method === 'POST' && a === 'remind') return json({ ok: true, ...(await sendReleaseReminder(db, { force: true })) });
    }
    return fail('Not found.', 404);
  } catch (err) {
    console.error('[dq]', err);
    const missing = /DAILYQUIZ_SECRET/.test(err?.message || '');
    const noTables = err?.code === 'PGRST205' || err?.code === '42P01';
    return fail(missing ? 'The server is not set up for the quiz yet (missing DAILYQUIZ_SECRET).' : noTables ? 'The quiz tables are not in the database yet. Run migration 029 in Supabase.' : 'Something went wrong. Please try again.', 500);
  }
}
