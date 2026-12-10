import path from 'node:path';
import { fileURLToPath } from 'node:url';
// Imports the REAL "WMG Quiz Question Bank.xlsx" through the real parser + real import route, then plays a 4-option quiz.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
process.env.DAILYQUIZ_SECRET = 'test-secret-test-secret-test-secret';
const req = createRequire(ROOT + '/package.json');
const { NextRequest } = req('next/server');
const { handle } = await import(pathToFileURL(ROOT + '/lib/dailyquiz/routes.js').href);
const S = await import(pathToFileURL(ROOT + '/lib/dailyquiz/shared.js').href);
const { mapRows } = await import(pathToFileURL(ROOT + '/lib/dailyquiz/importParse.js').href);
const { db } = await import(new URL('./stubs.mjs', import.meta.url).href);
const { readSheet } = await import(pathToFileURL(ROOT + '/node_modules/read-excel-file/node/index.js').href);

function client(admin = false) {
  let cookie = '';
  const call = async (method, path, body) => {
    const r = new NextRequest(`http://localhost/api/websites/dq/${path}`, { method, headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}), ...(admin ? { 'x-admin-password': 'testpw' } : {}) }, body: body ? JSON.stringify(body) : undefined });
    const res = await handle(r, method, path.split('?')[0].split('/'));
    for (const sc of res.headers.getSetCookie?.() || []) cookie = /Max-Age=0/i.test(sc) ? '' : sc.split(';')[0];
    return { status: res.status, json: await res.json() };
  };
  return call;
}
const A = client(true);

const SHEET = process.env.WMG_SHEET;
if (!SHEET || !fs.existsSync(SHEET)) { console.log('skipped: set WMG_SHEET to the question bank .xlsx to run the real-spreadsheet import test'); process.exit(0); }
const grid = (await readSheet(SHEET)).map((r) => r.map((c) => (c == null ? '' : String(c))));
const rows = mapRows(grid);
assert.equal(rows.length, 110);
assert.equal(rows[0].level, '1'); assert.equal(rows[3].level, '3'); assert.equal(rows[7].level, '5');
assert.equal(rows[0].answer, 'South African Western Mounted Games Association');
assert.equal(rows[1].answer, '2011'); assert.equal(rows[0].wrong3, 'South Africa Western Mounted Games Alliance');
assert.equal(rows[0].reference, 'Rulebook, cover page');
assert.ok(rows.every((r) => !r.problem), JSON.stringify(rows.filter((r) => r.problem).slice(0, 3)));

let r = await A('POST', 'admin/questions/import', { rows, dryRun: true });
assert.equal(r.status, 200, JSON.stringify(r.json));
console.log('dry run:', JSON.stringify({ add: r.json.wouldAdd, skipped: r.json.skipped, errors: r.json.errors, notes: r.json.setNotes, sets: r.json.scheduled.length, first: r.json.scheduled[0]?.label, last: r.json.scheduled.at(-1)?.label }));
assert.equal(r.json.scheduled.length, 11);
assert.equal(r.json.scheduled[0].week, S.addDays(S.weekStartOf(), 7), 'starts on the next Monday');
assert.equal(db.tables.dq_questions?.length ?? 0, 0);

r = await A('POST', 'admin/questions/import', { rows, start: 'current' });
assert.equal(r.status, 200);
console.log('real import:', JSON.stringify({ added: r.json.added, errors: r.json.errors, notes: r.json.setNotes, scheduled: r.json.scheduled.length }));
assert.equal(r.json.scheduled[0].week, S.weekStartOf(), 'start=current uses this week');
assert.equal(db.tables.dq_quizzes.length, 11);
const weeks = db.tables.dq_quizzes.map((z) => z.week_start).sort();
for (let i = 1; i < weeks.length; i++) assert.equal(weeks[i], S.addDays(weeks[i - 1], 7));
const byId = new Map(db.tables.dq_questions.map((q) => [q.id, q]));
const set1 = byId.get(db.tables.dq_quizzes.find((z) => z.week_start === weeks[0]).question_ids[0]);
assert.equal(set1.question, 'What does SAWMGA stand for?');
const quiz1 = db.tables.dq_quizzes.find((z) => z.week_start === weeks[0]).question_ids.map((id) => byId.get(id));
assert.deepEqual(quiz1.map((q) => q.level), [1, 1, 1, 3, 3, 3, 3, 5, 5, 5], 'Easy x3, Medium x4, Hard x3 in Q# order');
assert.ok(quiz1.every((q) => q.options_status === 'approved' && q.wrong_answers.length === 3 && q.reference));

// importing the same file again must not create duplicate quizzes or questions
r = await A('POST', 'admin/questions/import', { rows, start: 'current' });
assert.equal(r.json.added, 0); assert.equal(r.json.skipped, 110);
assert.equal(db.tables.dq_quizzes.length, 11, 're-import must not schedule the same sets again'); assert.equal(r.json.scheduled.length, 0);

console.log('ok');
