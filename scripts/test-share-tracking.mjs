import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { randomUUID } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { transformSync } from 'esbuild';

const clientCode = transformSync(fs.readFileSync('public/assets/drive/track.js', 'utf8'), { format: 'cjs' }).code;
const serverCode = transformSync(fs.readFileSync('src/track.ts', 'utf8'), { loader: 'ts', format: 'cjs' }).code;

function browser({ delayed = false, failOnce = false } = {}) {
  let time = 1_000_000, serial = 0, release;
  const sent = [], timers = new Map(), storage = new Map();
  const target = () => {
    const handlers = new Map();
    return {
      addEventListener(k, f) { const set = handlers.get(k) || new Set(); set.add(f); handlers.set(k, set); },
      removeEventListener(k, f) { handlers.get(k)?.delete(f); },
      fire(k, e = {}) { for (const f of [...(handlers.get(k) || [])]) f(e); },
    };
  };
  const doc = { ...target(), visibilityState: 'visible' }, win = target();
  const mod = { exports: {} };
  const context = {
    module: mod, exports: mod.exports, crypto: { randomUUID }, Intl, Blob,
    Date: class extends Date { static now() { return time; } },
    document: doc, window: win, location: { hash: '#/drive/folder/root' },
    navigator: { language: 'en', maxTouchPoints: 0, sendBeacon(url, body) { sent.push({ url, body }); return true; } },
    screen: { width: 1200, height: 800 },
    sessionStorage: { getItem: k => storage.get(k), setItem: (k, v) => storage.set(k, v) },
    setTimeout(f) { timers.set(++serial, { f, interval: false }); return serial; },
    setInterval(f) { timers.set(++serial, { f, interval: true }); return serial; },
    clearInterval(id) { timers.delete(id); }, clearTimeout(id) { timers.delete(id); },
    fetch: async (url, opts) => {
      if (url.endsWith('/visit')) {
        if (delayed) { delayed = false; await new Promise(r => { release = r; }); }
        return { ok: true, json: async () => ({ id: randomUUID(), active_ms: 0 }) };
      }
      if (failOnce) { failOnce = false; throw new Error('offline'); }
      sent.push({ url, body: opts.body });
      return { ok: true, status: 200 };
    },
  };
  vm.runInNewContext(clientCode, context);
  return {
    ...mod.exports, doc, win, context, sent, release: () => release(),
    advance(ms) { time += ms; },
    async tick(interval = false) {
      for (const [id, t] of [...timers]) if (t.interval === interval) { if (!interval) timers.delete(id); t.f(); }
      await new Promise(r => setImmediate(r));
    },
    async events() { return (await Promise.all(sent.map(async x => JSON.parse(typeof x.body === 'string' ? x.body : await x.body.text())))).flatMap(x => x.events); },
  };
}

test('opening before the visit request finishes still records file, page and exit', async () => {
  const b = browser({ delayed: true });
  const starting = b.trackStart({ base: '/share', key: 's:share' });
  const again = b.trackStart({ base: '/share', key: 's:share' });
  b.track.open({ id: 'doc', name: 'report.pdf' }); b.track.page({ id: 'doc' }, 2, 3);
  b.advance(2000); b.release(); await Promise.all([starting, again]); b.trackStop();
  const events = await b.events();
  assert.equal(events.filter(e => e.kind === 'open').length, 1);
  assert.equal(events.find(e => e.kind === 'page').detail.ms, 2000);
  assert.deepEqual(events.find(e => e.kind === 'leave').detail.where, { node: 'doc', name: 'report.pdf', page: 2, total: 3 });
});

test('hidden time is excluded from file, page and visit duration', async () => {
  const b = browser(); await b.trackStart({ base: '/share', key: 's:share' });
  b.track.open({ id: 'doc', name: 'report' }); b.track.page({ id: 'doc' }, 1, 2);
  b.advance(1000); b.doc.visibilityState = 'hidden'; b.doc.fire('visibilitychange');
  b.advance(600000); b.doc.visibilityState = 'visible'; b.doc.fire('visibilitychange');
  b.advance(1000); b.trackStop(); const events = await b.events();
  assert.equal(events.find(e => e.kind === 'close').detail.ms, 2000);
  assert.equal(events.filter(e => e.kind === 'page').reduce((n, e) => n + e.detail.ms, 0), 2000);
  assert.equal(events.find(e => e.kind === 'leave').detail.active_ms, 2000);
});

test('a background interval over thirty minutes starts another visit', async () => {
  const b = browser(); await b.trackStart({ base: '/share', key: 's:share' });
  b.track.open({ id: 'doc', name: 'report' }); b.advance(1000);
  b.doc.visibilityState = 'hidden'; b.doc.fire('visibilitychange');
  b.advance(31 * 60000); b.doc.visibilityState = 'visible'; b.doc.fire('visibilitychange');
  await new Promise(r => setImmediate(r)); b.advance(1000); b.trackStop();
  const urls = new Set(b.sent.map(x => x.url)); assert.equal(urls.size, 2);
  const events = await b.events(); assert.equal(events.filter(e => e.kind === 'open').length, 2);
  assert.equal(events.find(e => e.kind === 'leave').detail.active_ms, 1000);
});

test('failed sends are retried and retain the original event id', async () => {
  const b = browser({ failOnce: true }); await b.trackStart({ base: '/share', key: 's:share' });
  b.track.open({ id: 'doc' }); await b.tick(); assert.equal(b.sent.length, 0);
  await b.tick(); assert.equal(b.sent.length, 1);
  const events = await b.events(); assert.equal(events[0].kind, 'open'); assert.ok(events[0].id);
  b.trackStop();
});

test('navigation outside Drive ends the visit and removes heartbeat listeners', async () => {
  const b = browser(); await b.trackStart({ base: '/share', key: 's:share' });
  b.context.location.hash = '#/forms'; b.win.fire('hashchange');
  assert.equal(b.track.active(), false); assert.equal((await b.events()).at(-1).kind, 'leave');
  const n = b.sent.length; await b.tick(true); assert.equal(b.sent.length, n);
});

test('a fast exit while the visit is starting still sends its queued events', async () => {
  const b = browser({ delayed: true }); const start = b.trackStart({ base: '/share', key: 's:share' });
  b.track.open({ id: 'doc' }); b.advance(1000); b.trackStop(); b.release(); await start;
  const events = await b.events(); assert.equal(events[0].kind, 'open'); assert.equal(events.at(-1).kind, 'leave');
});

test('back-forward cache resumes the file without counting the dormant time', async () => {
  const b = browser(); await b.trackStart({ base: '/share', key: 's:share' });
  b.track.open({ id: 'doc' }); b.track.page({ id: 'doc' }, 2, 3); b.advance(1000);
  b.win.fire('pagehide', { persisted: true }); b.advance(600000);
  b.win.fire('pageshow', { persisted: true }); await new Promise(r => setImmediate(r));
  b.advance(1000); b.trackStop();
  const events = await b.events();
  assert.deepEqual(events.filter(e => e.kind === 'close').map(e => e.detail.ms), [1000, 1000]);
  assert.equal(events.at(-1).detail.where.page, 2);
});

function server() {
  const sql = new DatabaseSync(':memory:'); let time = 10_000_000;
  sql.exec("CREATE TABLE users (id TEXT PRIMARY KEY); INSERT INTO users VALUES ('owner'); CREATE TABLE drive_shares (id TEXT PRIMARY KEY, owner_id TEXT); INSERT INTO drive_shares VALUES ('share','owner');");
  for (const file of ['0042_share_tracking.sql', '0043_share_tracking_lifecycle.sql']) sql.exec(fs.readFileSync('migrations/' + file, 'utf8'));
  const bind = args => Object.fromEntries(args.map((v, i) => [String(i + 1), v]));
  const DB = {
    prepare(query) { return { bind(...args) { return {
      query, args,
      async run() { return sql.prepare(query).run(bind(args)); },
      async first() { return sql.prepare(query).get(bind(args)) || null; },
      async all() { return { results: sql.prepare(query).all(bind(args)) }; },
    }; } }; },
    async batch(statements) {
      sql.exec('BEGIN');
      try { const r = statements.map(s => sql.prepare(s.query).run(bind(s.args))); sql.exec('COMMIT'); return r; }
      catch (e) { sql.exec('ROLLBACK'); throw e; }
    },
  };
  const mod = { exports: {} };
  class HttpError extends Error { constructor(status, code) { super(code); this.status = status; } }
  vm.runInNewContext(serverCode, { module: mod, exports: mod.exports, Date, JSON, Set, Math,
    require: name => name === './errors' ? { HttpError } : { now: () => time, uid: randomUUID } });
  return { ...mod.exports, env: { DB }, sql, advance(ms) { time += ms; }, req: new Request('https://test/') };
}
const alice = { kind: 'user', id: 'alice', name: 'Alice' }, bob = { kind: 'user', id: 'bob', name: 'Bob' };

test('resume is identity-bound and expires after thirty minutes', async () => {
  const s = server(); const a = await s.startVisit(s.env, s.req, 'share', alice, {});
  const same = await s.startVisit(s.env, s.req, 'share', alice, {}, a.id); assert.equal(same.id, a.id);
  const other = await s.startVisit(s.env, s.req, 'share', bob, {}, a.id); assert.notEqual(other.id, a.id);
  await assert.rejects(s.appendEvents(s.env, 'share', a.id, bob, [{ kind: 'open' }]), { status: 404 });
  s.advance(31 * 60000);
  await assert.rejects(s.appendEvents(s.env, 'share', a.id, alice, [{ kind: 'resume' }]), { status: 409 });
  const later = await s.startVisit(s.env, s.req, 'share', alice, {}, a.id); assert.notEqual(later.id, a.id);
});

test('duplicate events and cumulative heartbeats cannot count twice', async () => {
  const s = server(); const v = await s.startVisit(s.env, s.req, 'share', alice, {}); s.advance(5000);
  const events = [{ id: randomUUID(), kind: 'open', node: 'file' }, { kind: 'beat', detail: { active_ms: 4000 } }];
  await s.appendEvents(s.env, 'share', v.id, alice, events); await s.appendEvents(s.env, 'share', v.id, alice, events);
  const page = await s.listVisits(s.env, 'share'); assert.equal(page.visits[0].opens, 1); assert.equal(page.visits[0].active_ms, 4000);
  await s.appendEvents(s.env, 'share', v.id, alice, [{ kind: 'beat', detail: { active_ms: 1000 } }]);
  assert.equal((await s.listVisits(s.env, 'share')).visits[0].active_ms, 4000);
});

test('deleting history/share cascades; hourly cleanup expires old visits', async () => {
  const s = server(); const a = await s.startVisit(s.env, s.req, 'share', alice, {});
  await s.appendEvents(s.env, 'share', a.id, alice, [{ kind: 'open' }]);
  s.advance(91 * 86400000); await s.purgeVisits(s.env);
  assert.equal(s.sql.prepare('SELECT COUNT(*) AS n FROM drive_share_events').get().n, 0);
  assert.equal(s.sql.prepare('SELECT COUNT(*) AS n FROM drive_share_visits').get().n, 0);
  const b = await s.startVisit(s.env, s.req, 'share', bob, {}); await s.appendEvents(s.env, 'share', b.id, bob, [{ kind: 'download' }]);
  s.sql.exec("DELETE FROM drive_shares WHERE id='share'");
  assert.equal(s.sql.prepare('SELECT COUNT(*) AS n FROM drive_share_events').get().n, 0);
  assert.equal(s.sql.prepare('SELECT COUNT(*) AS n FROM drive_share_visits').get().n, 0);
});

test('visit pages do not skip rows with the same timestamp', async () => {
  const s = server();
  for (let n = 0; n < 103; n++) await s.startVisit(s.env, s.req, 'share', alice, {});
  const a = await s.listVisits(s.env, 'share'); const b = await s.listVisits(s.env, 'share', a.next);
  assert.equal(a.visits.length, 100); assert.equal(b.visits.length, 3); assert.equal(b.next, null);
  assert.equal(new Set([...a.visits, ...b.visits].map(v => v.id)).size, 103);
});

test('event pages contain the complete history beyond the old 2000-event limit', async () => {
  const s = server(); const v = await s.startVisit(s.env, s.req, 'share', alice, {});
  for (let n = 0; n < 41; n++) await s.appendEvents(s.env, 'share', v.id, alice,
    Array.from({ length: 50 }, () => ({ id: randomUUID(), kind: 'download', node: 'file' })));
  let after = 0, ids = [];
  do { const page = await s.visitEvents(s.env, 'share', v.id, after); ids.push(...page.events.map(e => e.id)); after = page.next; } while (after);
  assert.equal(new Set(ids).size, 2050);
});
