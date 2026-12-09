// Who came through a share, and what they did there -- the server half.
//
// A visit begins when a tracked share is opened by someone it can name: a signed-in member of
// an internal share, or the verified address behind a public one. Everything after that arrives
// as events from the visitor's own page -- which file was opened and for how long, which pages
// of it were on screen, how much of a film was played, what was downloaded, and where they were
// when the page said goodbye. About the visitor themselves, only what the request already says:
// the user agent read for a system, device and browser; the address; and the city Cloudflare
// resolves it to on the way in.
//
// Nothing is summarised at write time. The assumption is a visitor a minute, not a thousand a
// second, and at that rate the honest thing is to keep every event as it came and answer the
// sharer's questions from the rows. A visit that has shown no sign of life for thirty minutes is
// treated as over whether or not its page ever said so -- a closed laptop sends nothing.
//
// 谁经过了一条分享,在里面做了什么 —— 服务端这一半。
//
// 一次到访从"一条开了追踪的分享被某个它叫得出名字的人打开"开始:内部分享的登录成员,
// 或公开分享门后那个验证过的地址。此后的一切都以事件的形式从访客自己的页面送来 ——
// 打开了哪个文件、开了多久,它的哪几页出现在屏幕上,一部片子放了多少,下载了什么,
// 以及页面道别时他们停在哪里。关于访客本身,只记请求自己已经说出来的:
// 从 user agent 读出的系统、设备、浏览器;地址;以及 Cloudflare 在入口处把它解析到的城市。
//
// 写入时不做任何汇总。这里假定的量级是一分钟一个访客,不是一秒一千个;
// 在这个量级上,诚实的做法是把每个事件照来时的样子留着,分享者的问题直接问这些行。
// 三十分钟没有任何活着迹象的到访视为已结束,不管它的页面有没有道过别 —— 合上的笔记本什么都不会发。
import type { Env } from './types';
import { HttpError } from './errors';
import { now, uid } from './util';

export type Who = { kind: 'email' | 'user'; id: string; name: string };

/** After this long without a heartbeat a visit is over. / 这么久没有心跳,到访就算结束了。 */
export const VISIT_IDLE_MS = 30 * 60 * 1000;
const KINDS = new Set(['enter', 'open', 'close', 'page', 'media', 'download', 'leave', 'resume', 'beat']);
export const TRACK_RETENTION_DAYS = 90;
const BATCH_MAX = 50;
const NAME_MAX = 300;
const DETAIL_MAX = 2000;

/**
 * System, device and browser, read off a user agent string with the few tests that still tell
 * them apart. Safari on an iPad calls itself a Mac; the page sends how many fingers the screen
 * takes, and a Mac that takes more than one is an iPad.
 * 从 user agent 字符串里用那几条仍然分得清的判断读出系统、设备和浏览器。
 * iPad 上的 Safari 自称是 Mac;页面会报告屏幕吃几根手指,吃一根以上的 Mac 就是 iPad。
 */
export function describeUA(ua: string, hints: any = {}): { os: string; device: string; browser: string } {
  const u = String(ua || '');
  const touch = Number(hints?.touch || 0);
  let os = '';
  if (/Windows NT/.test(u)) os = 'Windows';
  else if (/iPhone|iPod/.test(u)) os = 'iOS';
  else if (/iPad/.test(u)) os = 'iPadOS';
  else if (/Mac OS X/.test(u)) os = touch > 1 ? 'iPadOS' : 'macOS';
  else if (/Android/.test(u)) os = 'Android';
  else if (/CrOS/.test(u)) os = 'ChromeOS';
  else if (/Linux/.test(u)) os = 'Linux';
  let device = 'desktop';
  if (os === 'iPadOS' || /Tablet|iPad/.test(u) || (/Android/.test(u) && !/Mobile/.test(u))) device = 'tablet';
  else if (os === 'iOS' || /Mobile/.test(u) || hints?.mobile) device = 'phone';
  let browser = '';
  if (/Edg\//.test(u)) browser = 'Edge';
  else if (/OPR\//.test(u)) browser = 'Opera';
  else if (/Firefox\/|FxiOS\//.test(u)) browser = 'Firefox';
  else if (/Chrome\/|CriOS\//.test(u)) browser = 'Chrome';
  else if (/Safari\//.test(u)) browser = 'Safari';
  return { os, device, browser };
}

/** Where the request came from, as Cloudflare saw it arrive. / 请求从哪里来,照 Cloudflare 看见它到达时的样子。 */
export function placeOf(req: Request): { ip: string; country: string; region: string; city: string; tz: string } {
  const cf: any = (req as any).cf || {};
  const ip = String(req.headers.get('CF-Connecting-IP') || (req.headers.get('X-Forwarded-For') || '').split(',')[0] || '').trim();
  return {
    ip: ip.slice(0, 64),
    country: String(cf.country || '').slice(0, 8),
    region: String(cf.region || '').slice(0, 100),
    city: String(cf.city || '').slice(0, 100),
    tz: String(cf.timezone || '').slice(0, 64),
  };
}

export async function startVisit(env: Env, req: Request, shareId: string, who: Who, hints: any, resume?: string): Promise<{ id: string; started_at: number; active_ms: number; resumed: boolean }> {
  const t = now();
  // Only the same verified person can resume, and only within the idle window.
  // 只有同一位已验证的访问者可续用,并且必须仍在空闲窗口内。
  if (resume) {
    const v = await env.DB.prepare(
      `UPDATE drive_share_visits SET last_at=?1, ended_at=NULL
       WHERE id=?2 AND share_id=?3 AND viewer_kind=?4 AND viewer=?5 AND last_at>?6
       RETURNING id, started_at, active_ms`
    ).bind(t, resume, shareId, who.kind, who.id, t - VISIT_IDLE_MS).first<any>();
    if (v) return { ...v, resumed: true };
  }
  const id = uid();
  const ua = String(req.headers.get('User-Agent') || '').slice(0, 500);
  const d = describeUA(ua, hints || {});
  const p = placeOf(req);
  const tz = String(hints?.tz || p.tz || '').slice(0, 64);
  await env.DB.prepare(
    `INSERT INTO drive_share_visits (id, share_id, viewer_kind, viewer, viewer_name, started_at, last_at,
       ua, os, device, browser, ip, country, region, city, tz)
     VALUES (?1,?2,?3,?4,?5,?6,?6,?7,?8,?9,?10,?11,?12,?13,?14,?15)`
  ).bind(id, shareId, who.kind, who.id.slice(0, 254), who.name.slice(0, NAME_MAX), t,
    ua, d.os, d.device, d.browser, p.ip, p.country, p.region, p.city, tz).run();
  return { id, started_at: t, active_ms: 0, resumed: false };
}

/**
 * Events for one visit, each checked for shape and trimmed to size. A 'beat' carries nothing and
 * only says the page is still open; a 'leave' closes the visit and keeps what was on screen; a
 * 'resume' after a leave reopens it -- a tab brought back from the background was never gone.
 * 一次到访的事件,逐条验形状、裁大小。'beat' 不带任何东西,只说页面还开着;
 * 'leave' 结束到访并留下当时屏幕上的东西;leave 之后的 'resume' 把它重新打开 ——
 * 从后台拉回来的标签页从来没有走过。
 */
export async function appendEvents(env: Env, shareId: string, visitId: string, who: Who, events: unknown): Promise<{ ok: true; n: number }> {
  const t = now();
  const v = await env.DB.prepare(
    'SELECT id, started_at, last_at FROM drive_share_visits WHERE id=?1 AND share_id=?2 AND viewer_kind=?3 AND viewer=?4'
  ).bind(visitId, shareId, who.kind, who.id).first<any>();
  if (!v) throw new HttpError(404, 'e_drive_share_not_found');
  if (v.last_at <= t - VISIT_IDLE_MS) throw new HttpError(409, 'e_drive_visit_expired');
  const list: any[] = Array.isArray(events) ? events.slice(0, BATCH_MAX) : [];
  const stmts: D1PreparedStatement[] = [];
  let left = false;
  let active = 0;
  let exitWhere = '';
  let exitAt = 0;
  for (const raw of list) {
    const kind = String(raw?.kind || '');
    if (!KINDS.has(kind)) continue;
    const at = Math.max(v.started_at, Math.min(t, Number(raw?.at) || t));
    const node = String(raw?.node || '').slice(0, 64);
    const name = String(raw?.name || '').slice(0, NAME_MAX);
    const detail = raw?.detail && typeof raw.detail === 'object' ? JSON.stringify(raw.detail) : '';
    // Truncating JSON mid-string made unreadable rows. Oversized events are ignored instead.
    // 从字符串中间裁 JSON 会产生读不回来的行;超长事件整条忽略。
    if (detail.length > DETAIL_MAX) continue;
    const n = Number(raw?.detail?.active_ms);
    if (Number.isFinite(n)) active = Math.max(active, Math.floor(Math.max(0, Math.min(n, t - v.started_at + 1000))));
    if (raw?.detail?.where && at >= exitAt) { exitWhere = JSON.stringify({ where: raw.detail.where }); exitAt = at; }
    if (kind === 'leave') left = true;
    if (kind === 'beat') continue;
    // Stable event ids make a retried request and a last-second beacon idempotent.
    // 事件 id 不变,重试与临走补发的 beacon 不会计两遍。
    const id = /^[a-zA-Z0-9_-]{1,64}$/.test(String(raw?.id || '')) ? raw.id : uid();
    stmts.push(env.DB.prepare(
      'INSERT OR IGNORE INTO drive_share_events (id, visit_id, share_id, at, kind, node_id, name, detail) VALUES (?1,?2,?3,?4,?5,?6,?7,?8)'
    ).bind(id, visitId, shareId, at, kind, node, name, detail));
  }
  const n = stmts.length;
  stmts.push(env.DB.prepare(
    `UPDATE drive_share_visits SET last_at=MAX(last_at,?1), active_ms=MAX(active_ms,?2),
       ended_at=CASE WHEN ?3=1 THEN MAX(COALESCE(ended_at,0),?1) ELSE ended_at END,
       exit_where=CASE WHEN ?4<>'' AND ?6>=position_at THEN ?4 ELSE exit_where END,
       position_at=MAX(position_at,?6) WHERE id=?5`
  ).bind(t, active, left ? 1 : 0, exitWhere, visitId, exitAt));
  await env.DB.batch(stmts);
  return { ok: true, n };
}

/** Bounded hourly cleanup, including shares/users removed before cascading cleanup existed.
 *  每小时有上限地清扫,也照顾加入级联清理之前已删除的分享或用户。 */
export async function purgeVisits(env: Env): Promise<void> {
  await env.DB.prepare(
    `DELETE FROM drive_share_visits WHERE id IN (
       SELECT v.id FROM drive_share_visits v WHERE v.last_at<?1
       OR NOT EXISTS (SELECT 1 FROM drive_shares s JOIN users u ON u.id=s.owner_id WHERE s.id=v.share_id)
       LIMIT 500)`
  ).bind(now() - TRACK_RETENTION_DAYS * 86400000).run();
}

function parseJson(s: unknown): any {
  try { return s ? JSON.parse(String(s)) : null; } catch { return null; }
}

function visitJson(v: any): any {
  const t = now();
  return {
    id: v.id, viewer_kind: v.viewer_kind, viewer: v.viewer, viewer_name: v.viewer_name || '',
    started_at: v.started_at, last_at: v.last_at, ended_at: v.ended_at || null, active_ms: v.active_ms || 0,
    // Alive: no goodbye yet, and a heartbeat recently enough to believe the page is still open.
    // 活着:还没道别,而且心跳近得足以相信页面还开着。
    live: !v.ended_at && v.last_at > t - VISIT_IDLE_MS,
    os: v.os, device: v.device, browser: v.browser,
    ip: v.ip, country: v.country, region: v.region, city: v.city, tz: v.tz,
    exit_where: parseJson(v.exit_where),
    opens: v.opens || 0, downloads: v.downloads || 0, events: v.events || 0,
  };
}

/** The sharer's list: every visit to one share, newest first, with a few counts to read at a glance.
 *  分享者的列表:一条分享的每一次到访,最新在前,带几个一眼能读的计数。 */
export async function listVisits(env: Env, shareId: string, before = ''): Promise<{ visits: any[]; next: string | null }> {
  let cursor: { at: number; id: string } | null = null;
  if (before) {
    try { cursor = JSON.parse(before); } catch { throw new HttpError(400, 'e_bad_request'); }
    if (!cursor || !Number.isFinite(cursor.at) || typeof cursor.id !== 'string') throw new HttpError(400, 'e_bad_request');
  }
  const rows = await env.DB.prepare(
    `SELECT v.*,
       (SELECT COUNT(*) FROM drive_share_events e WHERE e.visit_id=v.id AND e.kind='open') AS opens,
       (SELECT COUNT(*) FROM drive_share_events e WHERE e.visit_id=v.id AND e.kind='download') AS downloads,
       (SELECT COUNT(*) FROM drive_share_events e WHERE e.visit_id=v.id) AS events
     FROM drive_share_visits v WHERE v.share_id=?1
       AND (?2 IS NULL OR v.started_at<?2 OR (v.started_at=?2 AND v.id<?3))
     ORDER BY v.started_at DESC, v.id DESC LIMIT 101`
  ).bind(shareId, cursor?.at ?? null, cursor?.id ?? '').all();
  const found = (rows.results || []) as any[];
  const page = found.slice(0, 100);
  const last = page[page.length - 1];
  return { visits: page.map(visitJson), next: found.length > 100 ? JSON.stringify({ at: last.started_at, id: last.id }) : null };
}

/** One visit with everything that happened in it, in the order it happened.
 *  一次到访,连同其中发生的一切,按发生的顺序。 */
export async function visitEvents(env: Env, shareId: string, visitId: string, after = 0): Promise<{ visit: any; events: any[]; next: number | null }> {
  const v: any = await env.DB.prepare('SELECT * FROM drive_share_visits WHERE id=?1 AND share_id=?2').bind(visitId, shareId).first();
  if (!v) throw new HttpError(404, 'e_drive_share_not_found');
  const rows = await env.DB.prepare(
    'SELECT rowid AS cursor, id, at, kind, node_id, name, detail FROM drive_share_events WHERE visit_id=?1 AND rowid>?2 ORDER BY rowid LIMIT 1001'
  ).bind(visitId, after).all();
  const found = (rows.results || []) as any[];
  const page = found.slice(0, 1000);
  return {
    visit: visitJson(v),
    next: found.length > 1000 ? page[page.length - 1].cursor : null,
    events: page.map((e) => ({ id: e.id, at: e.at, kind: e.kind, node: e.node_id, name: e.name, detail: parseJson(e.detail) })),
  };
}
