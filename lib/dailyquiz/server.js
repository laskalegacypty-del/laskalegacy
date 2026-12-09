// Server-only helpers for the Weekly Quiz. Never import this from a client component.
import crypto from 'crypto';
import { QUESTION_SECONDS, GRACE_MS, QUIZ_SIZE } from './shared';

// ─── Passwords: scrypt with a random salt per player ───

const SCRYPT = { N: 16384, r: 8, p: 1, keylen: 32 };

export function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(password, salt, SCRYPT.keylen, { N: SCRYPT.N, r: SCRYPT.r, p: SCRYPT.p });
  return `scrypt$${salt.toString('hex')}$${hash.toString('hex')}`;
}

export function verifyPassword(password, stored) {
  const [kind, saltHex, hashHex] = String(stored || '').split('$');
  if (kind !== 'scrypt' || !saltHex || !hashHex) return false;
  const expected = Buffer.from(hashHex, 'hex');
  const got = crypto.scryptSync(password, Buffer.from(saltHex, 'hex'), expected.length, { N: SCRYPT.N, r: SCRYPT.r, p: SCRYPT.p });
  return got.length === expected.length && crypto.timingSafeEqual(got, expected);
}

// Used so a wrong username takes as long to reject as a wrong password (no username probing by timing).
export const DUMMY_HASH = hashPassword('not-a-real-password');

// ─── Sign-in cookie: signed, tamper-proof, expires. No session table needed. ───

export const COOKIE = 'dq_session';
const MAX_AGE_S = 60 * 60 * 24 * 60; // 60 days

function secret() {
  const s = process.env.DAILYQUIZ_SECRET;
  if (!s || s.length < 16) throw new Error('Server is missing DAILYQUIZ_SECRET (at least 16 characters).');
  return s;
}

const sign = (payload) => crypto.createHmac('sha256', secret()).update(payload).digest('base64url');

export function makeToken(player) {
  const payload = Buffer.from(JSON.stringify({ p: player.id, v: player.token_version, exp: Date.now() + MAX_AGE_S * 1000 })).toString('base64url');
  return `${payload}.${sign(payload)}`;
}

export function readToken(token) {
  if (!token || typeof token !== 'string') return null;
  const [payload, sig] = token.split('.');
  if (!payload || !sig) return null;
  const a = Buffer.from(sig), b = Buffer.from(sign(payload));
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString());
    if (!data.p || !data.exp || data.exp < Date.now()) return null;
    return data;
  } catch { return null; }
}

export const cookieOptions = () => ({
  httpOnly: true,
  sameSite: 'lax',
  secure: process.env.NODE_ENV === 'production',
  path: '/',
  maxAge: MAX_AGE_S,
});

// ─── Quiz building blocks ───

// The 3 or 4 options for a question in a stable, shuffled order that is the same for every player.
// Seeded by week + question so the correct answer is not always in the same slot.
export function optionsFor(weekStart, q) {
  const all = [q.answer, ...(q.wrong_answers || []).filter(Boolean).slice(0, 3)];
  return all
    .map((text) => ({ text, k: crypto.createHash('sha1').update(`${weekStart}|${q.id}|${text}`).digest('hex') }))
    .sort((a, b) => (a.k < b.k ? -1 : a.k > b.k ? 1 : 0))
    .map((o) => o.text);
}

export const questionIsReady = (q) =>
  q.options_status === 'approved' && Array.isArray(q.wrong_answers) && q.wrong_answers.filter(Boolean).length >= 2 && q.answer && q.question;

export function shuffled(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = crypto.randomInt(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// ─── The 15 second clock, kept on the server ───
// Each question has its own deadline measured from when it was shown. Leaving the page does not pause it:
// questions whose time ran out while you were away are marked unanswered the next time the quiz is loaded.

export const DEADLINE_MS = QUESTION_SECONDS * 1000;

// Moves an attempt forward past any questions whose time has run out. Pure: returns the new attempt state.
export function settleAttempt(attempt, now = Date.now()) {
  const a = { ...attempt, answers: [...(attempt.answers || [])] };
  let startedAt = new Date(a.q_started_at).getTime();
  while (a.q_index < QUIZ_SIZE && now > startedAt + DEADLINE_MS + GRACE_MS) {
    a.answers.push({ c: null, ms: DEADLINE_MS });
    a.q_index += 1;
    startedAt += DEADLINE_MS; // the next clock started the moment the last one ran out
  }
  a.q_started_at = new Date(startedAt).toISOString();
  return a;
}

// Records an answer for the current question. Late answers (past 15s + slack) count as unanswered.
export function applyAnswer(attempt, choiceText, now = Date.now()) {
  const a = { ...attempt, answers: [...(attempt.answers || [])] };
  const startedAt = new Date(a.q_started_at).getTime();
  const used = Math.max(0, now - startedAt);
  const late = used > DEADLINE_MS + GRACE_MS;
  a.answers.push({ c: late ? null : choiceText, ms: Math.min(used, DEADLINE_MS) });
  a.q_index += 1;
  a.q_started_at = new Date(now).toISOString();
  return a;
}

export function scoreAttempt(answers, correctAnswers) {
  let score = 0, totalMs = 0;
  correctAnswers.forEach((correct, i) => {
    const a = answers[i];
    if (a && a.c != null && a.c === correct) score += 1;
    totalMs += a ? a.ms : DEADLINE_MS;
  });
  return { score, totalMs };
}

export function randomPassword(len = 8) {
  const chars = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789';
  return Array.from({ length: len }, () => chars[crypto.randomInt(chars.length)]).join('');
}

// ─── Streak: consecutive weeks played, counting back from this week (or last week if this week is not played yet) ───
export function streakOf(finishedWeeks, thisWeek, addDays) {
  const set = new Set(finishedWeeks);
  let cursor = set.has(thisWeek) ? thisWeek : addDays(thisWeek, -7);
  let n = 0;
  while (set.has(cursor)) { n += 1; cursor = addDays(cursor, -7); }
  return n;
}
