// Minimal in-memory stand-in for the supabase-js query builder (only what lib/dailyquiz/routes.js uses).
import crypto from 'node:crypto';

export function makeDb() {
  const tables = {};
  const T = (n) => (tables[n] ||= []);
  const defaults = {
    dq_players: (r) => ({ id: crypto.randomUUID(), token_version: 1, blocked: false, email: null, phone: null, created_at: new Date().toISOString(), last_login_at: null, ...r, username_lower: String(r.username).toLowerCase(), username_key: String(r.username).toLowerCase().replace(/[._-]/g, '') }),
    dq_questions: (r) => ({ id: crypto.randomUUID(), topic: '', wrong_answers: [], options_status: 'missing', sort_order: 0, created_at: new Date().toISOString(), ...r }),
    dq_attempts: (r) => ({ id: crypto.randomUUID(), started_at: new Date().toISOString(), q_index: 0, q_started_at: new Date().toISOString(), answers: [], score: null, total_ms: null, finished_at: null, ...r }),
    dq_quizzes: (r) => ({ created_at: new Date().toISOString(), ...r }),
    dq_challenges: (r) => ({ winner_player_id: null, min_score: 7, min_quizzes: 3, ...r }),
    dq_events: (r) => ({ id: crypto.randomUUID(), visitor: null, player_id: null, week_start: null, channel: null, created_at: new Date().toISOString(), ...r }),
    dq_release_log: (r) => ({ notified_at: null, shared_at: null, ...r }),
  };
  const uniq = {
    dq_players: (a, b) => a.username_lower === b.username_lower || a.username_key === b.username_key, // mirrors the two unique indexes in migrations 029 and 032
    dq_attempts: (a, b) => a.player_id === b.player_id && a.week_start === b.week_start,
    dq_questions: (a, b) => a.level === b.level && a.question.toLowerCase() === b.question.toLowerCase(),
  };
  const pk = { dq_quizzes: 'week_start', dq_release_log: 'week_start', dq_challenges: 'month' };
  const clone = (x) => JSON.parse(JSON.stringify(x));

  function from(name) {
    const q = { op: 'select', filters: [], orders: [], lim: null, returning: false, count: null, head: false, payload: null, onConflict: null };
    const api = {
      select(_c, opts) { if (typeof _c === "string" && _c.trim() !== "*") q.cols = _c.split(",").map((x) => x.trim()).filter(Boolean); if (q.op !== 'select') q.returning = true; if (opts?.count) { q.count = opts.count; q.head = !!opts.head; } return api; },
      insert(p) { q.op = 'insert'; q.payload = Array.isArray(p) ? p : [p]; return api; },
      update(p) { q.op = 'update'; q.payload = p; return api; },
      upsert(p, o) { q.op = 'upsert'; q.payload = Array.isArray(p) ? p : [p]; q.onConflict = o?.onConflict; return api; },
      delete() { q.op = 'delete'; return api; },
      eq(c, v) { q.filters.push((r) => r[c] === v); return api; },
      gt(c, v) { q.filters.push((r) => r[c] > v); return api; },
      gte(c, v) { q.filters.push((r) => r[c] >= v); return api; },
      lt(c, v) { q.filters.push((r) => r[c] < v); return api; },
      in(c, vs) { q.filters.push((r) => vs.includes(r[c])); return api; },
      not(c, op, v) { if (op === 'is' && v === null) q.filters.push((r) => r[c] != null); return api; },
      order(c, o) { q.orders.push([c, o?.ascending === false ? -1 : 1]); return api; },
      limit(n) { q.lim = n; return api; },
      range(a, b) { q.off = a; q.lim = b - a + 1; return api; },
      maybeSingle() { q.single = 'maybe'; return api; },
      single() { q.single = 'one'; return api; },
      then(res, rej) { return Promise.resolve().then(run).then(res, rej); },
    };
    function run() {
      const rows = T(name);
      const match = () => rows.filter((r) => q.filters.every((f) => f(r)));
      let out = [], error = null;
      if (q.op === 'insert' || q.op === 'upsert') {
        for (const p of q.payload) {
          const row = (defaults[name] || ((x) => x))(clone(p));
          if (q.op === 'upsert') {
            const key = q.onConflict || pk[name];
            const ex = rows.find((r) => r[key] === row[key]);
            if (ex) { Object.assign(ex, clone(p)); out.push(ex); continue; }
          }
          const dup = rows.find((r) => uniq[name]?.(r, row)) || (pk[name] && rows.find((r) => r[pk[name]] === row[pk[name]]));
          if (dup) { error = { code: '23505', message: name === 'dq_players' && dup.username_lower !== row.username_lower ? 'duplicate key value violates unique constraint "dq_players_username_key_idx"' : 'duplicate key' }; break; }
          rows.push(row); out.push(row);
        }
      } else if (q.op === 'update') { out = match(); out.forEach((r) => Object.assign(r, clone(q.payload))); }
      else if (q.op === 'delete') {
        out = match();
        tables[name] = rows.filter((r) => !out.includes(r));
        if (name === 'dq_players') tables.dq_attempts = T('dq_attempts').filter((a) => !out.some((p) => p.id === a.player_id));
        if (name === 'dq_quizzes') tables.dq_attempts = T('dq_attempts').filter((a) => !out.some((z) => z.week_start === a.week_start));
      } else out = match();
      if (q.orders.length) out = [...out].sort((a, b) => { for (const [c, d] of q.orders) { if (a[c] < b[c]) return -d; if (a[c] > b[c]) return d; } return 0; });
      if (q.off) out = out.slice(q.off);
      if (q.lim != null) out = out.slice(0, q.lim);
      out = clone(out);
      if (q.cols && !q.head) out = out.map((r) => Object.fromEntries(q.cols.filter((c) => c in r).map((c) => [c, r[c]])));
      const readsRows = q.op === 'select' || q.returning;
      if (q.head) return { data: null, count: out.length, error };
      if (q.single) {
        if (error) return { data: null, error };
        if (out.length > 1 || (q.single === 'one' && out.length === 0)) return { data: null, error: { code: 'PGRST116', message: 'not single' } };
        return { data: out[0] || null, error: null };
      }
      return { data: readsRows || q.op === 'insert' ? out : null, error, count: q.count ? out.length : null };
    }
    return api;
  }
  return { from, tables };
}
