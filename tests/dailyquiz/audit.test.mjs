// Usernames, anonymous tracking + analytics, history / monthly winners, and the 1000-row paging limit.
import assert from 'node:assert/strict';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
process.env.DAILYQUIZ_SECRET = 'test-secret-test-secret-test-secret';
const { NextRequest } = createRequire(ROOT + '/package.json')('next/server');
const { handle } = await import(pathToFileURL(ROOT + '/lib/dailyquiz/routes.js').href);
const S = await import(pathToFileURL(ROOT + '/lib/dailyquiz/shared.js').href);
const { db } = await import(new URL('./stubs.mjs', import.meta.url).href);

function client(admin = false) {
  let cookie = '';
  const call = async (method, p, body, headers = {}) => {
    const req = new NextRequest(`http://localhost/api/websites/dq/${p}`, {
      method,
      headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}), ...(admin ? { 'x-admin-password': 'testpw' } : {}), ...headers },
      body: body ? JSON.stringify(body) : undefined,
    });
    const res = await handle(req, method, p.split('?')[0].split('/'));
    for (const sc of res.headers.getSetCookie?.() || []) cookie = /Max-Age=0/i.test(sc) ? '' : sc.split(';')[0];
    return { status: res.status, json: await res.json() };
  };
  return call;
}
const A = client(true);
const signup = (c, username) => c('POST', 'signup', { username, password: 'secret1', fairPlay: true });

// ───── 1. usernames are unique
const first = client();
assert.equal((await signup(first, 'BarrelQueen')).status, 200);
for (const dupe of ['BarrelQueen', 'barrelqueen', 'BARRELQUEEN']) {
  const r = await signup(client(), dupe);
  assert.equal(r.status, 409, `${dupe} must be rejected`);
  assert.match(r.json.error, /taken/);
}
for (const lookalike of ['Barrel.Queen', 'barrel_queen', 'Barrel-Queen', 'b.a.r.r.e.l_queen']) {
  const r = await signup(client(), lookalike);
  assert.equal(r.status, 409, `${lookalike} must be rejected`);
  assert.match(r.json.error, /too close/);
}
for (const reserved of ['Admin', 'admin', 'Laska', 'Laska_Legacy', 'LaskaLegacy', 'admin2', 'Support']) {
  const r = await signup(client(), reserved);
  assert.equal(r.status, 409, `${reserved} is reserved`);
  assert.match(r.json.error, /reserved/);
}
assert.equal((await signup(client(), 'LaskaFan')).status, 200, 'a fan name that merely starts with Laska is fine');
// two people grabbing the same new name at the same moment: exactly one wins
const race = await Promise.all([signup(client(), 'Fastest'), signup(client(), 'fastest'), signup(client(), 'FASTEST')]);
assert.deepEqual(race.map((r) => r.status).sort(), [200, 409, 409]);
assert.equal(db.tables.dq_players.filter((p) => p.username_lower === 'fastest').length, 1);
// bad shapes never reach the database
for (const bad of ['ab', 'a'.repeat(21), 'has space', 'émile', 'no@good', '']) assert.equal((await signup(client(), bad)).status, 400, `"${bad}" is not a valid username`);
// the winner of the race can log in with any capitalisation, and the name list has no duplicates
assert.equal((await client()('POST', 'login', { username: 'FASTEST', password: 'secret1' })).status, 200);
const names = db.tables.dq_players.map((p) => p.username_key);
assert.equal(new Set(names).size, names.length);

// ───── 2. anonymous tracking and the admin analytics
const anon = client();
const ua = { 'user-agent': 'Mozilla/5.0 (iPhone)' };
await anon('POST', 'track', { kind: 'landing_view', visitor: 'visitor-aaaa-1111' }, ua);
await anon('POST', 'track', { kind: 'landing_view', visitor: 'visitor-aaaa-1111' }, ua);
await anon('POST', 'track', { kind: 'landing_view', visitor: 'visitor-bbbb-2222' }, ua);
await anon('POST', 'track', { kind: 'landing_view', visitor: '<script>alert(1)</script>' }, ua);                 // junk id is dropped, the view still counts
await anon('POST', 'track', { kind: 'nonsense', visitor: 'visitor-cccc-3333' }, ua);                              // unknown kind ignored
await anon('POST', 'track', { kind: 'landing_view', visitor: 'visitor-dddd-4444' }, { 'user-agent': 'Googlebot/2.1' }); // bots ignored
await anon('POST', 'track', { kind: 'share_image', visitor: 'visitor-bbbb-2222', channel: 'shared' }, ua);       // sharing needs a login
const thisWeek = S.weekStartOf();
await first('POST', 'track', { kind: 'share_image', visitor: 'visitor-eeee-5555', channel: 'shared', weekStart: thisWeek }, ua);
await first('POST', 'track', { kind: 'share_image', visitor: 'visitor-eeee-5555', channel: 'downloaded', weekStart: thisWeek }, ua);
await first('POST', 'track', { kind: 'share_text', visitor: 'visitor-eeee-5555', channel: 'copied', weekStart: thisWeek }, ua);
await first('POST', 'track', { kind: 'share_text', visitor: 'visitor-eeee-5555', channel: 'copied', weekStart: S.addDays(thisWeek, 70) }, ua); // a future week is not trusted
assert.equal((await client()('GET', 'admin/analytics')).status, 401);
let r = await A('GET', 'admin/analytics?days=30');
assert.equal(r.status, 200);
const t = r.json.totals;
assert.equal(t.views, 4); assert.equal(t.visitors, 2); assert.equal(t.imageShares, 2); assert.equal(t.imageNative, 1); assert.equal(t.imageDownloads, 1);
assert.equal(t.textShares, 2); assert.equal(t.sharers, 1); assert.equal(t.sharedQuizzes, 1, 'one player sharing one week counts once, however they shared');
assert.equal(r.json.daily.length, 30);
assert.equal(r.json.daily.at(-1).views, 4);
assert.ok(r.json.trackingSince);
r = await A('GET', 'admin/analytics?days=7'); assert.equal(r.json.daily.length, 7);
r = await A('GET', 'admin/analytics?days=bogus'); assert.equal(r.json.days, 30);

// ───── 3. history and monthly winners (average score; must have played half the month)
const mk = async (username) => (await db.from('dq_players').insert({ username, password_hash: 'x' }).select().single()).data;
const [pa, pb] = [await mk('Lucky'), await mk('Steady')];
const me = client(); await signup(me, 'Third');
const meRow = db.tables.dq_players.find((p) => p.username === 'Third');
const weeks = ['2025-03-03', '2025-03-10', '2025-03-17'];
for (const w of weeks) await db.from('dq_quizzes').insert({ week_start: w, question_ids: [] });
const play = (p, w, score, ms = 60000) => db.from('dq_attempts').insert({ player_id: p.id, week_start: w, answers: [], q_index: 10, q_started_at: new Date().toISOString(), score, total_ms: ms, finished_at: new Date().toISOString() });
await play(pa, weeks[0], 10);                                                       // one perfect week: not enough quizzes to qualify
await play(pb, weeks[0], 8); await play(pb, weeks[1], 8); await play(pb, weeks[2], 7); // average 7.7 over three
await play(meRow, weeks[0], 9); await play(meRow, weeks[2], 6);                      // average 7.5 over two
assert.equal((await client()('GET', 'history')).status, 401);
r = await me('GET', 'history');
assert.equal(r.status, 200);
const mar = r.json.months.find((m) => m.month === '2025-03');
assert.equal(mar.monthName, 'March 2025'); assert.equal(mar.quizzes, 3); assert.equal(mar.needed, 2);
assert.deepEqual(mar.top.map((x) => x.username), ['Steady', 'Third'], 'Lucky has the best single score but did not play enough quizzes');
assert.equal(mar.top[0].avg, 7.7); assert.equal(mar.top[1].me, true); assert.deepEqual(mar.me, { avg: 7.5, played: 2, rank: 2 });
const mine = r.json.weeks.filter((w) => weeks.includes(w.weekStart)).sort((a, b) => (a.weekStart < b.weekStart ? -1 : 1));
assert.deepEqual(mine.map((w) => [w.state, w.score ?? null, w.rank ?? null]), [['done', 9, 2], ['missed', null, null], ['done', 6, 2]]);
assert.equal(r.json.stats.played, 2); assert.equal(r.json.stats.best, 9); assert.equal(r.json.stats.avg, 7.5);

// ───── 4. nothing is cut off at supabase's 1000 row limit
const heavy = S.addDays(thisWeek, 0);
await db.from('dq_quizzes').insert({ week_start: heavy, question_ids: [] });
const crowd = Array.from({ length: 1500 }, (_, i) => ({ player_id: `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`, week_start: heavy, answers: [], q_index: 10, q_started_at: new Date().toISOString(), score: i % 11, total_ms: 50000 + i, finished_at: new Date().toISOString() }));
await db.from('dq_attempts').insert(crowd);
r = await client()('GET', 'home');
assert.equal(r.json.board.total, 1500, 'every rider counts, not just the first 1000');
assert.equal(r.json.board.top[0].score, 10);

console.log('audit tests passed');
