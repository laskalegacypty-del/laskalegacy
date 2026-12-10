import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
process.env.DAILYQUIZ_SECRET = 'x'.repeat(32);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const lib = (f) => import(pathToFileURL(path.join(ROOT, 'lib/dailyquiz', f)).href);
const S = await lib('shared.js');
const V = await lib('server.js');
const P = await lib('importParse.js');

// week maths (SAST = UTC+2)
assert.equal(S.weekStartOf(Date.UTC(2026, 11, 9, 10)), '2026-12-07');           // Wed
assert.equal(S.weekStartOf(Date.UTC(2026, 11, 13, 21, 30)), '2026-12-07');      // Sun 23:30 SAST
assert.equal(S.weekStartOf(Date.UTC(2026, 11, 13, 22, 10)), '2026-12-14');      // Mon 00:10 SAST
assert.equal(S.weekStartOf(Date.UTC(2026, 11, 6, 21, 59)), '2026-11-30');       // Sun 23:59 SAST => previous Monday
assert.equal(S.addDays('2026-12-28', 7), '2027-01-04');
assert.ok(S.isMonday('2026-12-07') && !S.isMonday('2026-12-08'));
assert.equal(S.weekLabel('2026-12-28'), 'Mon 28 Dec – Sun 3 Jan');
assert.equal(S.titleFor(10), 'WMG Champion'); assert.equal(S.titleFor(0), 'Foal'); assert.equal(S.titleFor(7), 'Seasoned Competitor');
assert.equal(S.levelOf(0), 1); assert.equal(S.levelOf(9), 5); assert.equal(S.levelOf(3), 2);

// options: stable, 3 distinct, contain the answer
const q = { id: 'abc', answer: 'A foal', wrong_answers: ['A calf', 'A cub'] };
const o1 = V.optionsFor('2026-12-07', q), o2 = V.optionsFor('2026-12-07', q);
assert.deepEqual(o1, o2); assert.equal(new Set(o1).size, 3); assert.ok(o1.includes('A foal'));
const positions = new Set(Array.from({ length: 40 }, (_, i) => V.optionsFor('2026-12-07', { ...q, id: 'q' + i }).indexOf('A foal')));
assert.ok(positions.size === 3, 'correct answer should land in all three slots across questions');

// clock
const t0 = Date.parse('2026-12-07T10:00:00Z');
const att = (extra = {}) => ({ q_index: 0, q_started_at: new Date(t0).toISOString(), answers: [], ...extra });
let a = V.settleAttempt(att(), t0 + 10000);                     // inside 15s
assert.equal(a.q_index, 0);
a = V.settleAttempt(att(), t0 + 16500);                         // inside the grace
assert.equal(a.q_index, 0);
a = V.settleAttempt(att(), t0 + 40000);                         // away 40s: two questions lost
assert.equal(a.q_index, 2); assert.deepEqual(a.answers.map((x) => x.c), [null, null]);
assert.equal(new Date(a.q_started_at).getTime(), t0 + 30000);
a = V.settleAttempt(att(), t0 + 10 * 60 * 1000);                // gone for ages: all ten lost
assert.equal(a.q_index, 10);
let b = V.applyAnswer(att(), 'A foal', t0 + 4000);
assert.equal(b.q_index, 1); assert.deepEqual(b.answers[0], { c: 'A foal', ms: 4000 });
b = V.applyAnswer(att(), 'A foal', t0 + 30000);                 // far too late
assert.equal(b.answers[0].c, null); assert.equal(b.answers[0].ms, 15000);

// scoring
const sc = V.scoreAttempt([{ c: 'x', ms: 1000 }, { c: 'bad', ms: 2000 }, { c: null, ms: 15000 }], ['x', 'y', 'z', 'w']);
assert.equal(sc.score, 1); assert.equal(sc.totalMs, 1000 + 2000 + 15000 + 15000);

// streak
assert.equal(V.streakOf(['2026-12-07', '2026-11-30', '2026-11-23', '2026-11-02'], '2026-12-07', S.addDays), 3);
assert.equal(V.streakOf(['2026-11-30', '2026-11-23'], '2026-12-07', S.addDays), 2);   // not played this week yet: streak still alive
assert.equal(V.streakOf(['2026-11-23'], '2026-12-07', S.addDays), 0);                  // missed last week: broken

// passwords + cookie
const h = V.hashPassword('hunter22');
assert.ok(V.verifyPassword('hunter22', h) && !V.verifyPassword('hunter23', h) && !V.verifyPassword('', h));
assert.ok(!V.verifyPassword('x', 'garbage'));
const tok = V.makeToken({ id: 'p1', token_version: 3 });
assert.equal(V.readToken(tok).p, 'p1'); assert.equal(V.readToken(tok).v, 3);
assert.equal(V.readToken(tok.slice(0, -2) + 'zz'), null);
assert.equal(V.readToken('a.b'), null);
const [pl, sig] = tok.split('.'); const forged = Buffer.from(JSON.stringify({ p: 'p2', v: 3, exp: Date.now() + 1e9 })).toString('base64url');
assert.equal(V.readToken(`${forged}.${sig}`), null);

// ready check
assert.ok(V.questionIsReady({ options_status: 'approved', wrong_answers: ['a', 'b'], answer: 'c', question: 'q' }));
assert.ok(!V.questionIsReady({ options_status: 'draft', wrong_answers: ['a', 'b'], answer: 'c', question: 'q' }));
assert.ok(!V.questionIsReady({ options_status: 'approved', wrong_answers: ['a'], answer: 'c', question: 'q' }));

// spreadsheet parsing
const csv = '\uFEFFLevel;Topic;Question;Correct Answer;Wrong Answer 1;Wrong Answer 2\r\n1;Basics;"What is a ""foal"", exactly?";A baby horse;A calf;A cub\r\n\r\n3;;Plain q;Yes;No;Maybe\r\n';
const grid = P.parseCsv(csv); const rows = P.mapRows(grid);
assert.equal(rows.length, 2);
assert.deepEqual(rows[0], { row: 2, set: '', qnum: '', level: '1', topic: 'Basics', reference: '', question: 'What is a "foal", exactly?', answer: 'A baby horse', wrong1: 'A calf', wrong2: 'A cub', wrong3: '' });
assert.equal(rows[1].row, 4);
assert.throws(() => P.mapRows(P.parseCsv('Foo,Bar\n1,2')), /could not find these columns/);
const tpl = P.mapRows(P.parseCsv(P.TEMPLATE)); assert.equal(tpl.length, 2); assert.equal(tpl[0].answer, 'A foal'); assert.equal(tpl[0].level, '1'); assert.equal(tpl[1].answer, '120 seconds'); assert.equal(tpl[1].wrong3, '150 seconds');
const commaCsv = P.mapRows(P.parseCsv('Difficulty,Question,Correct,Wrong 1,Wrong 2\nLevel 2,Q?,A,B,C'));
assert.equal(commaCsv[0].level, '2'); assert.equal(commaCsv[0].wrong2, 'C');
console.log('all dq logic tests passed');
