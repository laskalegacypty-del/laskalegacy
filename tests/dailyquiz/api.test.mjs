import path from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
process.env.DAILYQUIZ_SECRET = 'test-secret-test-secret-test-secret';
process.env.CRON_SECRET = 'cron-secret-123';
const { NextRequest } = createRequire(ROOT + '/package.json')('next/server');
const { handle, sendReleaseReminder } = await import(pathToFileURL(ROOT + '/lib/dailyquiz/routes.js').href);
const S = await import(pathToFileURL(ROOT + '/lib/dailyquiz/shared.js').href);
const { db, pushes } = await import(new URL('./stubs.mjs', import.meta.url).href);

function client(admin = false) {
  let cookie = '';
  const call = async (method, path, body, headers = {}) => {
    const req = new NextRequest(`http://localhost/api/websites/dq/${path}`, {
      method,
      headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}), ...(admin ? { 'x-admin-password': 'testpw' } : {}), ...headers },
      body: body ? JSON.stringify(body) : undefined,
    });
    const res = await handle(req, method, path.split('?')[0].split('/'));
    for (const sc of res.headers.getSetCookie?.() || []) {
      const pair = sc.split(';')[0];
      cookie = /Max-Age=0/i.test(sc) ? '' : pair;
    }
    return { status: res.status, json: await res.json() };
  };
  call.cookie = () => cookie;
  return call;
}
const ok = (r, msg) => assert.equal(r.status, 200, `${msg}: ${r.status} ${JSON.stringify(r.json)}`);
const A = client(true);
const correctOf = (text) => db.tables.dq_questions.find((q) => q.question === text).answer;

// ───── 1. empty site
const anon = client();
let r = await anon('GET', 'home');
ok(r, 'home'); assert.equal(r.json.player, null); assert.equal(r.json.hasQuiz, false);

// ───── 2. admin auth + import
assert.equal((await client()('GET', 'admin/overview')).status, 401);
const rows = [];
for (let l = 1; l <= 5; l++) for (let i = 1; i <= 14; i++) rows.push({ row: rows.length + 2, level: String(l), question: `L${l} question ${i}?`, answer: `Correct L${l}-${i}`, wrong1: `Wrong A L${l}-${i}`, wrong2: `Wrong B L${l}-${i}`, topic: 'Test' });
rows.push({ row: 100, level: '3', question: 'No options yet?', answer: 'Something', wrong1: '', wrong2: '' });
rows.push({ row: 101, level: '9', question: 'Bad level?', answer: 'x', wrong1: 'a', wrong2: 'b' });
rows.push({ row: 102, level: '1', question: 'L1 question 1?', answer: 'dup', wrong1: 'a', wrong2: 'b' });
rows.push({ row: 103, level: '2', question: 'Same options?', answer: 'Same', wrong1: 'same', wrong2: 'b' });
r = await A('POST', 'admin/questions/import', { rows, dryRun: true });
ok(r, 'dry run'); assert.equal(r.json.wouldAdd, 71); assert.equal(r.json.errors.length, 3, JSON.stringify(r.json.errors));
assert.equal(db.tables.dq_questions?.length ?? 0, 0, 'dry run must not write');
r = await A('POST', 'admin/questions/import', { rows });
ok(r, 'import'); assert.equal(r.json.added, 71);
r = await A('POST', 'admin/questions/import', { rows: rows.slice(0, 5) });
ok(r, 'reimport'); assert.equal(r.json.added, 0); assert.equal(r.json.skipped, 5);
r = await A('GET', 'admin/questions'); ok(r, 'list');
assert.equal(r.json.questions.filter((q) => q.options_status === 'approved').length, 70);
assert.equal(r.json.questions.filter((q) => q.options_status === 'missing').length, 1);

// editing: a draft saved with two wrong answers and approve
r = await A('POST', 'admin/questions', { level: 1, question: 'Editor q?', answer: 'Yes', wrong: ['No', 'Maybe'], approved: false });
ok(r, 'save draft'); assert.equal(r.json.question.options_status, 'draft');
r = await A('POST', 'admin/questions/approve', { ids: [r.json.question.id] }); ok(r, 'approve'); assert.equal(r.json.approved, 1);
r = await A('POST', 'admin/questions', { level: 1, question: 'x', answer: 'y', wrong: ['y', 'z'] });
assert.equal(r.status, 400, 'wrong answer equal to correct must be rejected');

// ───── 3. autofill: 2 per level, no repeats across weeks while the pool lasts
r = await A('POST', 'admin/quizzes/autofill', { weeks: 5 });
ok(r, 'autofill'); assert.equal(r.json.filled.length, 5); assert.deepEqual(r.json.warnings, []);
const thisWeek = S.weekStartOf();
assert.equal(r.json.filled[0], thisWeek);
const qz = db.tables.dq_quizzes; assert.equal(qz.length, 5);
const byId = new Map(db.tables.dq_questions.map((q) => [q.id, q]));
const seen = new Set();
for (const z of qz) {
  assert.equal(z.question_ids.length, 10);
  assert.deepEqual(z.question_ids.map((id) => byId.get(id).level), [1, 1, 2, 2, 3, 3, 4, 4, 5, 5]);
  assert.ok(z.question_ids.every((id) => byId.get(id).options_status === 'approved'));
  for (const id of z.question_ids) { assert.ok(!seen.has(id), 'question repeated across weeks'); seen.add(id); }
}
r = await A('POST', 'admin/quizzes/autofill', { weeks: 5 }); ok(r, 'refill'); assert.equal(r.json.filled.length, 0, 'filled weeks are left alone');
// 14 per level -> 7 weeks without a repeat; the 8th week must report reuse
r = await A('POST', 'admin/quizzes/autofill', { weeks: 9 }); ok(r, 'autofill more');
assert.equal(r.json.filled.length, 4); assert.ok(r.json.warnings.some((w) => /reuses/.test(w)), JSON.stringify(r.json.warnings));
r = await A('GET', 'admin/overview'); ok(r, 'overview');
assert.equal(r.json.week.hasQuiz, true); assert.equal(r.json.scheduledAhead, 9);

// ───── 4. players: sign up, log in
const p1 = client();
assert.equal((await p1('POST', 'signup', { username: 'ab', password: 'secret1', fairPlay: true })).status, 400);
assert.equal((await p1('POST', 'signup', { username: 'Rider One', password: 'secret1', fairPlay: true })).status, 400);
assert.equal((await p1('POST', 'signup', { username: 'RiderOne', password: '123', fairPlay: true })).status, 400);
assert.equal((await p1('POST', 'signup', { username: 'RiderOne', password: 'secret1', fairPlay: false })).status, 400);
assert.equal((await p1('POST', 'signup', { username: 'RiderOne', password: 'secret1', fairPlay: true, phone: '12345' })).status, 400);
r = await p1('POST', 'signup', { username: 'RiderOne', password: 'secret1', email: 'a@b.co', phone: '082 123 4567', fairPlay: true });
ok(r, 'signup'); assert.ok(p1.cookie().startsWith('dq_session='));
assert.equal(db.tables.dq_players[0].phone, '+27821234567');
assert.ok(!JSON.stringify(db.tables.dq_players[0]).includes('secret1'), 'password must not be stored in clear');
assert.equal((await client()('POST', 'signup', { username: 'riderone', password: 'secret1', fairPlay: true })).status, 409, 'usernames are case-insensitive unique');
const bad = client();
assert.equal((await bad('POST', 'login', { username: 'RiderOne', password: 'nope' })).status, 401);
assert.equal((await bad('POST', 'login', { username: 'ghost', password: 'nope' })).status, 401);
r = await bad('POST', 'login', { username: 'RIDERONE', password: 'secret1' }); ok(r, 'login (case-insensitive)');

// ───── 5. play the quiz
r = await p1('GET', 'home'); ok(r, 'home');
assert.equal(r.json.status, 'not_started'); assert.equal(r.json.question, null);
assert.equal(r.json.player.username, 'RiderOne');
assert.ok(!JSON.stringify(r.json).includes('Correct L'), 'no answers may leak before play');
assert.equal((await client()('POST', 'start')).status, 401);
r = await p1('POST', 'start'); ok(r, 'start');
assert.equal(r.json.status, 'in_progress'); assert.equal(r.json.question.index, 0); assert.equal(r.json.question.options.length, 3);
assert.ok(r.json.question.secondsLeft > 14);
assert.ok(!JSON.stringify(r.json).includes('"answer"'), 'start must not reveal the answer');
const first = r.json.question;
// restarting just returns the same state
r = await p1('POST', 'start'); ok(r, 'restart'); assert.equal(r.json.question.index, 0);
// refresh mid-quiz keeps your place
r = await p1('GET', 'home'); assert.equal(r.json.status, 'in_progress'); assert.equal(r.json.question.index, 0);

let q = first, last;
const outcomes = [];
for (let i = 0; i < 10; i++) {
  const right = i !== 2 && i !== 5 && i !== 9;          // get questions 3, 6, 10 wrong
  const correct = correctOf(q.text);
  const idx = right ? q.options.indexOf(correct) : q.options.findIndex((o) => o !== correct);
  assert.ok(idx >= 0);
  if (i === 3) { // a wrong index (stale double tap) is resynced, not applied twice
    const stale = await p1('POST', 'answer', { index: 2, choice: 0, weekStart: thisWeek }); ok(stale, 'stale'); assert.equal(stale.json.resync, true); assert.equal(stale.json.question.index, 3);
  }
  last = await p1('POST', 'answer', { index: i, choice: idx, weekStart: thisWeek }); ok(last, `answer ${i}`);
  if (i < 9) assert.deepEqual(Object.keys(last.json).sort(), ['question', 'status'], 'no right/wrong feedback mid-quiz');
  outcomes.push(right);
  if (i < 9) { assert.equal(last.json.status, 'in_progress'); q = last.json.question; assert.equal(q.index, i + 1); }
}
assert.equal(last.json.status, 'finished');
const res = last.json.result;
assert.equal(res.score, 7); assert.equal(res.title, 'Seasoned Competitor');
assert.deepEqual(res.items.map((x) => x.ok), outcomes);
assert.ok(res.items.filter((it) => it.ok).every((it) => !('answer' in it)), 'right answers are not echoed back');
assert.ok(res.items.filter((it) => !it.ok).every((it) => it.answer === correctOf(it.question) && it.yours !== it.answer), 'a missed question shows the right answer and the players own');
assert.equal(last.json.streak, 1); assert.equal(last.json.board.me.rank, 1);
// no retake
r = await p1('POST', 'start'); ok(r, 'start again'); assert.equal(r.json.status, 'finished'); assert.equal(r.json.result.score, 7);
r = await p1('POST', 'answer', { index: 0, choice: 0, weekStart: thisWeek }); ok(r, 'answer after finish'); assert.equal(r.json.status, 'finished'); assert.equal(r.json.result.score, 7);
assert.equal(db.tables.dq_attempts.filter((a) => a.player_id === db.tables.dq_players[0].id).length, 1);

// ───── 6. the clock
const p2 = client(); ok(await p2('POST', 'signup', { username: 'SlowPoke', password: 'secret2', fairPlay: true }), 'signup2');
ok(await p2('POST', 'start'), 'start2');
const att2 = db.tables.dq_attempts.find((a) => a.player_id === db.tables.dq_players[1].id);
att2.q_started_at = new Date(Date.now() - 40000).toISOString();           // away for 40 seconds
r = await p2('GET', 'home'); ok(r, 'home2');
assert.equal(r.json.question.index, 2, 'two questions ran out while away');
assert.deepEqual(db.tables.dq_attempts.find((a) => a.id === att2.id).answers.map((a) => a.c), [null, null]);
r = await p2('POST', 'answer', { index: 2, choice: 0, weekStart: thisWeek }); ok(r, 'late-ish answer'); assert.equal(r.json.question.index, 3);
// a very late answer is recorded as unanswered
db.tables.dq_attempts.find((a) => a.id === att2.id).q_started_at = new Date(Date.now() - 18000).toISOString();
r = await p2('POST', 'answer', { index: 3, choice: 0, weekStart: thisWeek }); ok(r, 'late answer');
assert.equal(db.tables.dq_attempts.find((a) => a.id === att2.id).answers[3].c, null);
db.tables.dq_attempts.find((a) => a.id === att2.id).q_started_at = new Date(Date.now() - 20 * 60000).toISOString(); // gone for 20 minutes
r = await p2('GET', 'home'); ok(r, 'abandoned'); assert.equal(r.json.status, 'finished');
assert.ok(r.json.result.score <= 1); // only the one answer that might have been right
assert.equal(r.json.board.total, 2);

// ───── 7. leaderboard order + public view
const pub = await client()('GET', 'home'); ok(pub, 'public home');
assert.equal(pub.json.board.top[0].username, 'RiderOne'); assert.equal(pub.json.board.top.length, 2);
assert.ok(!('email' in pub.json.board.top[0]));

// ───── 8. played quizzes are locked
const wkIds = db.tables.dq_quizzes.find((z) => z.week_start === thisWeek).question_ids;
r = await A('PUT', `admin/quizzes/${thisWeek}`, { questionIds: wkIds }); assert.equal(r.status, 409);
r = await A('DELETE', `admin/quizzes/${thisWeek}`); assert.equal(r.status, 409);
r = await A('DELETE', `admin/questions/${wkIds[0]}`); assert.equal(r.status, 409);
const playedQ = db.tables.dq_questions.find((x) => x.id === wkIds[0]);
r = await A('POST', 'admin/questions', { id: playedQ.id, level: playedQ.level, question: playedQ.question, answer: 'Changed', wrong: ['a', 'b'] }); assert.equal(r.status, 409);
// a future week can still be swapped and cleared
const future = S.addDays(thisWeek, 7);
r = await A('GET', 'admin/quizzes?weeks=4'); ok(r, 'quizzes');
const fw = r.json.weeks.find((w) => w.start === future);
const spare = db.tables.dq_questions.find((x) => x.level === fw.questions[0].level && x.options_status === 'approved' && !fw.questions.some((y) => y.id === x.id));
const ids = fw.questions.map((x) => x.id); ids[0] = spare.id;
r = await A('PUT', `admin/quizzes/${future}`, { questionIds: ids }); ok(r, 'swap');
r = await A('PUT', `admin/quizzes/${future}`, { questionIds: ids.slice(1) }); assert.equal(r.status, 400);
const wrongLevel = [...ids]; wrongLevel[0] = db.tables.dq_questions.find((x) => x.level === 5 && !ids.includes(x.id)).id;
r = await A('PUT', `admin/quizzes/${future}`, { questionIds: wrongLevel }); assert.equal(r.status, 200, 'hand-built quizzes may mix difficulty freely');
r = await A('DELETE', `admin/quizzes/${future}`); ok(r, 'clear'); assert.ok(!db.tables.dq_quizzes.some((z) => z.week_start === future));

// ───── 9. monthly challenge
const month = S.currentMonth();
r = await A('PUT', 'admin/challenge', { month, title: 'Quiz Champion', prize: 'A bridle', minScore: 7, minQuizzes: 1 }); ok(r, 'challenge');
r = await A('PUT', 'admin/challenge', { month, title: '', prize: 'x', minScore: 7, minQuizzes: 1 }); assert.equal(r.status, 400);
r = await p1('GET', 'home'); assert.equal(r.json.challenge.title, 'Quiz Champion');
// Monday-in-month rule: only count if this week's Monday is in the current month; otherwise skip the assertion
if (S.monthOfWeek(thisWeek) === month) { assert.equal(r.json.challenge.have, 1); assert.equal(r.json.challenge.qualified, true); }
r = await A('GET', `admin/challenge?month=${month}`); ok(r, 'qualifiers');
if (S.monthOfWeek(thisWeek) === month) {
  assert.deepEqual(r.json.qualifiers.map((x) => x.username), ['RiderOne']); assert.equal(r.json.qualifiers[0].phone, '+27821234567');
  r = await A('POST', 'admin/challenge/winner', { month }); ok(r, 'winner'); assert.equal(r.json.winner.username, 'RiderOne');
  r = await p1('GET', 'home'); assert.equal(r.json.challenge.winner, 'RiderOne');
}

// ───── 10. account management
r = await p1('POST', 'password', { current: 'wrong', next: 'newpass1' }); assert.equal(r.status, 401);
r = await p1('POST', 'password', { current: 'secret1', next: 'newpass1' }); ok(r, 'change pw');
const stale = client(); ok(await stale('POST', 'login', { username: 'RiderOne', password: 'newpass1' }), 'new pw works');
const oldCookie = stale.cookie();
const pid = db.tables.dq_players[0].id;
r = await A('POST', `admin/players/${pid}/reset`, {}); ok(r, 'reset'); assert.equal(r.json.password.length, 8);
assert.equal((await client()('POST', 'login', { username: 'RiderOne', password: 'newpass1' })).status, 401);
ok(await client()('POST', 'login', { username: 'RiderOne', password: r.json.password }), 'temp password works');
const afterReset = await new NextRequest('http://x/', { headers: { cookie: oldCookie } }) && await (async () => { const c = client(); return c; })();
// the old cookie no longer identifies the player
const reuse = client(); const probe = await (async () => { const req = new NextRequest('http://localhost/api/websites/dq/home', { headers: { cookie: oldCookie } }); const res = await handle(req, 'GET', ['home']); return res.json(); })();
assert.equal(probe.player, null, 'password reset signs the player out everywhere');
r = await A('POST', `admin/players/${pid}/block`, { blocked: true }); ok(r, 'block');
assert.equal((await client()('POST', 'login', { username: 'RiderOne', password: 'x' })).status, 401);
r = await A('GET', 'admin/players'); ok(r, 'players'); assert.equal(r.json.players.length, 2);
assert.ok(r.json.players.every((p) => !('password_hash' in p)), 'admin list must not include hashes');
// logout clears the cookie
const lo = client(); ok(await lo('POST', 'signup', { username: 'Leaver', password: 'secret3', fairPlay: true }), 'signup3');
ok(await lo('POST', 'logout'), 'logout'); assert.equal(lo.cookie(), '');

// ───── 11. Monday reminder
const cronNoAuth = await client()('GET', 'cron/release'); assert.equal(cronNoAuth.status, 401);
const cron = await client()('GET', 'cron/release', undefined, { authorization: 'Bearer cron-secret-123' });
ok(cron, 'cron'); assert.equal(pushes.length, 1); assert.match(pushes[0].title, /quiz is out/i);
const again = await client()('GET', 'cron/release', undefined, { authorization: 'Bearer cron-secret-123' });
ok(again, 'cron again'); assert.equal(again.json.skipped, 'already sent'); assert.equal(pushes.length, 1);
// no quiz scheduled -> warning ping
db.tables.dq_release_log.length = 0; db.tables.dq_quizzes.length = 0;
await sendReleaseReminder(db); assert.match(pushes[1].title, /No quiz scheduled/);
r = await A('POST', 'admin/shared', { weekStart: thisWeek }); ok(r, 'mark shared'); assert.ok(db.tables.dq_release_log.find((l) => l.week_start === thisWeek).shared_at);

console.log('ALL END-TO-END CHECKS PASSED');
