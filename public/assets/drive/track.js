// Watching what a visitor does with a share, for the person who shared it.
//
// A page cannot be asked afterwards what was read on it; it has to be told as it happens. So
// this module sits beside the preview and listens: a file opened and, when it closes, how long it
// was open; which page of a document is on screen, and for how long before the next one; how much
// of a film has actually played; what was downloaded; which folder was entered. It batches those
// into a short queue and sends the queue every few seconds, and once more on the way out --
// through sendBeacon, which is the one request a closing page is allowed to finish.
//
// Nothing here decides whether to watch. The server says so on the share, and the page that
// opens the share calls trackStart or does not; every function below is a no-op until it has.
//
// 替分享者看着访客在分享里做了什么。
//
// 一个页面没法在事后被问起上面读了什么;只能在发生的当下被告知。所以这个模块坐在预览旁边听着:
// 一个文件被打开,关上时它开了多久;一份文档的哪一页在屏幕上,换到下一页之前停了多久;
// 一部片子真正放了多少;下载了什么;进了哪个文件夹。它把这些攒进一个短队列,每隔几秒送一次,
// 临走再送一次 —— 走 sendBeacon,那是一个正在关闭的页面唯一被允许发完的请求。
//
// 这里不决定要不要看。分享上由服务端说了算,打开分享的那一页要么调 trackStart 要么不调;
// 下面每个函数在那之前都是空操作。

const HEARTBEAT_MS = 30 * 1000;
const FLUSH_MS = 4 * 1000;
const IDLE_MS = 30 * 60 * 1000;
const PAGE_MIN_MS = 400;
const MEDIA_REPORT_MS = 10 * 1000;
let cur = null;
const json = (o) => JSON.stringify(o);
const nodeRef = (n) => ({ node: n?.id || '', name: n?.name || '' });
const visible = () => document.visibilityState !== 'hidden';

/** Local clocks advance only while the page is visible. Heartbeats report a cumulative total,
 *  so a network retry cannot inflate it. Server-side resume also checks the verified identity.
 *  本地时钟只在页面可见时前进;心跳上报累计值,网络重试不会膨胀。续用还须过服务端身份校验。 */
function account(me = cur) {
  if (!me) return;
  const t = Date.now();
  const ms = me.clockAt === null ? 0 : Math.max(0, t - me.clockAt);
  me.activeMs += ms;
  if (me.node) me.nodeMs += ms;
  if (me.node && me.page) me.pageMs += ms;
  me.clockAt = visible() && !me.left ? t : null;
}

function remember(me) {
  try { sessionStorage.setItem('cf_visit:' + me.key, json({ vid: me.vid })); } catch {}
}

async function beginVisit(me, resume) {
  try {
    const r = await fetch(`${me.base}/visit`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: json({ hints: me.hints, resume }),
    });
    if (!r.ok) throw new Error('visit unavailable');
    const j = await r.json();
    if (!j.id) throw new Error('visit unavailable');
    me.vid = j.id;
    if (cur !== me) { if (me.left) flush(true, me); return null; }
    me.activeMs += Number(j.active_ms) || 0;
    me.lastContact = Date.now();
    remember(me);
    if (j.resumed) push({ kind: 'resume' });
    if (me.queue.length) schedule(me);
    return me;
  } catch {
    if (cur === me) { dispose(me); cur = null; }
    return null;
  }
}

export async function trackStart({ base, key, hints = {}, notice = '' }) {
  if (cur?.key === key) return cur.ready;
  trackStop();
  const h = { ...hints, platform: navigator.userAgentData?.platform || navigator.platform || '',
    mobile: !!navigator.userAgentData?.mobile, touch: navigator.maxTouchPoints || 0,
    screen: [screen.width, screen.height], lang: navigator.language, tz: Intl.DateTimeFormat().resolvedOptions().timeZone };
  const me = { base, key, hints: h, vid: null, queue: [], timer: 0, beat: 0, node: null,
    nodeMs: 0, page: 0, pageMs: 0, total: 0, screen: false, activeMs: 0,
    clockAt: visible() ? Date.now() : null, lastContact: Date.now(), left: false,
    media: new Map(), undo: [], watchers: [], pending: null, sending: null, ready: null };
  cur = me;
  let saved;
  try { saved = JSON.parse(sessionStorage.getItem('cf_visit:' + key) || 'null'); } catch {}
  me.ready = beginVisit(me, saved?.vid || '');
  if (notice) {
    const el = document.createElement('div');
    el.className = 'drv-track-notice'; el.setAttribute('role', 'status'); el.textContent = notice;
    document.body.appendChild(el); me.undo.push(() => el.remove());
  }
  const onVisibility = () => {
    account();
    if (!visible()) { flushPage(); flushMedia(); pulse(); flush(true); }
    else if (Date.now() - me.lastContact >= IDLE_MS) restart(me);
  };
  const onGone = (e) => leave(!!e.persisted);
  const onBack = (e) => {
    if (!e.persisted || cur !== me) return;
    me.left = false;
    me.clockAt = visible() ? Date.now() : null;
    restart(me);
  };
  const onRoute = () => {
    const hash = location.hash;
    const inside = key.startsWith('p:') ? hash.startsWith('#/p/' + encodeURIComponent(key.slice(2)))
      : /^#\/(drive|view|watch)(?:\/|$)/.test(hash);
    if (!inside) trackStop();
  };
  for (const [target, event, cb] of [[document, 'visibilitychange', onVisibility], [window, 'pagehide', onGone],
    [window, 'pageshow', onBack], [window, 'hashchange', onRoute]]) {
    target.addEventListener(event, cb);
    me.undo.push(() => target.removeEventListener(event, cb));
  }
  me.beat = setInterval(() => { if (visible() && !me.left) { flushPage(); flushMedia(); pulse(); flush(); } }, HEARTBEAT_MS);
  return me.ready;
}

// Keep the displayed file and its watchers across an idle break; the new visit gets its own
// opening event and counters. A background tab's dormant time never enters either visit.
// 空闲分段保留屏幕上的文件及观察器;新到访有自己的打开事件与计数,后台休眠不计入两边。
function restart(me) {
  if (cur !== me || !me.vid) return;
  const snapshot = me.node || me.backNode;
  me.vid = null;
  me.activeMs = me.nodeMs = me.pageMs = 0;
  me.queue = [];
  me.pending = null;
  me.clockAt = visible() ? Date.now() : null;
  me.ready = beginVisit(me, '');
  if (snapshot) {
    me.node = snapshot;
    push({ kind: 'open', ...nodeRef(snapshot) });
    for (const m of me.media.values()) m.reset();
  } else if (me.folder) push({ kind: 'enter', ...nodeRef(me.folder) });
}

export function trackStop() {
  if (!cur) return;
  const me = cur;
  leave();
  dispose(me);
  cur = null;
}
function dispose(me) {
  clearInterval(me.beat); clearTimeout(me.timer);
  for (const u of [...me.undo, ...me.watchers]) { try { u(); } catch {} }
}
function where() {
  if (!cur) return {};
  if (!cur.node) return cur.folder ? { ...nodeRef(cur.folder), folder: true } : {};
  return { ...nodeRef(cur.node), ...(cur.page ? { page: cur.page, total: cur.total, ...(cur.screen ? { screen: true } : {}) } : {}) };
}
function pulse(kind = 'beat', atWhere = where()) {
  account();
  push({ kind, detail: { active_ms: Math.round(cur?.activeMs || 0), where: atWhere } });
}
function leave(keepWatchers = false) {
  if (!cur || cur.left) return;
  const place = where();
  cur.backNode = cur.node;
  if (keepWatchers) { account(); flushPage(); flushMedia(); if (cur.node) push({ kind: 'close', ...nodeRef(cur.node), detail: { ms: Math.round(cur.nodeMs) } }); } else closeCurrent();
  pulse('leave', place);
  cur.left = true;
  cur.clockAt = null;
  flush(true);
}
function schedule(me) {
  if (!me.timer && !me.left) me.timer = setTimeout(() => { me.timer = 0; flush(); }, FLUSH_MS);
}
function push(ev, immediately = false) {
  if (!cur) return;
  cur.queue.push({ ...ev, id: crypto.randomUUID(), at: Date.now() });
  if (immediately) flush(); else schedule(cur);
}
function batchOf(me) {
  const events = [];
  while (me.queue.length && events.length < 50) {
    const ev = me.queue[0];
    if (events.length && new Blob([json({ events: [...events, ev] })]).size > 45000) break;
    events.push(me.queue.shift());
  }
  return events;
}
function flush(beacon = false, me = cur) {
  if (!me) return;
  clearTimeout(me.timer); me.timer = 0;
  // The preview can open before the visit request returns. Its events are queued, not lost.
  // 预览可能先于到访请求打开,这期间的动作排队,不丢弃。
  if (!me.vid) { if (me.ready) me.ready.then(() => { if (cur === me) flush(beacon); }); return; }
  const url = `${me.base}/visit/${encodeURIComponent(me.vid)}/events`;
  if (beacon) {
    const send = (events) => {
      if (!events?.length) return;
      const body = json({ events });
      if (navigator.sendBeacon?.(url, new Blob([body], { type: 'application/json' }))) return;
      fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body, keepalive: true }).catch(() => {});
    };
    send(me.pending);
    while (me.queue.length) send(batchOf(me));
    return;
  }
  if (me.sending || !me.queue.length) return;
  const events = batchOf(me);
  me.pending = events;
  me.sending = fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: json({ events }), keepalive: true })
    .then((r) => {
      if (r.status === 409) { if (cur === me) restart(me); return; }
      if (!r.ok) {
        if (r.status === 401 || r.status === 403 || r.status === 404) { if (cur === me) { dispose(me); cur = null; } return; }
        throw new Error('retry');
      }
      me.lastContact = Date.now();
    }).catch(() => { if (cur === me && !me.left) me.queue.unshift(...events); })
    .finally(() => { me.pending = null; me.sending = null; if (cur === me && me.queue.length) schedule(me); });
}
function flushPage() {
  if (!cur?.node || !cur.page) return;
  account();
  if (cur.pageMs >= PAGE_MIN_MS) {
    push({ kind: 'page', ...nodeRef(cur.node), detail: { page: cur.page, total: cur.total, ms: Math.round(cur.pageMs), ...(cur.screen ? { screen: true } : {}) } });
    cur.pageMs = 0;
  }
}
function flushMedia() { if (cur) for (const m of cur.media.values()) m.report(); }
function dropWatchers() {
  if (!cur) return;
  for (const u of cur.watchers.splice(0)) { try { u(); } catch {} }
  cur.media.clear();
}
function closeCurrent() {
  if (!cur?.node) return;
  account(); flushPage(); flushMedia();
  push({ kind: 'close', ...nodeRef(cur.node), detail: { ms: Math.round(cur.nodeMs) } });
  dropWatchers();
  cur.node = null; cur.page = 0; cur.total = 0; cur.screen = false; cur.nodeMs = cur.pageMs = 0;
}

export const track = {
  /** Is anybody being watched right now. / 此刻有没有在看着谁。 */
  active: () => !!cur?.vid,

  enter(folder) {
    if (cur) cur.folder = { id: folder?.id || '', name: folder?.name || '' };
    push({ kind: 'enter', ...nodeRef(folder) });
  },

  /** A file came on screen. The same file again -- a version switch, a redraw -- is not a new opening.
   *  一个文件上了屏幕。同一个文件再来一次 —— 换版本、重画 —— 不算又打开了一次。 */
  open(node) {
    if (!cur || !node) return;
    if (cur.node && cur.node.id === node.id) return;
    closeCurrent();
    account();
    cur.node = { id: node.id, name: node.name };
    cur.nodeMs = 0;
    push({ kind: 'open', ...nodeRef(node), detail: { mime: node.mime || '', size: node.size || 0, kind: node.kind || 'file' } });
  },

  close() {
    closeCurrent();
  },

  /** Page p of total is the one on screen now. Called by whoever knows: an observer over page
   *  elements, a scroller read in screenfuls, a workbook's tabs.
   *  第 p 页(共 total 页)此刻在屏幕上。由知道这件事的人来调:页元素上的观察器、按屏读的滚动条、工作簿的标签。 */
  page(node, p, total, screen = false) {
    if (!cur?.node || cur.node.id !== node.id) return;
    // The count of pages is learned as the document lays itself out, so the latest figure is the
    // one the page being closed is reported against -- not the figure known when it was opened.
    // 页数是文档排版的过程中逐步得知的,所以正要结束的那一页按最新的数来报,
    // 而不是按它刚打开时所知道的那个数。
    cur.total = total;
    if (p === cur.page) return;
    flushPage();
    cur.page = p;
    cur.screen = screen;
    cur.pageMs = 0;
  },

  /** Pages that are elements -- PDF pages, slides, diagram pages -- watched for which one fills
   *  the screen most. / 本身是元素的页 —— PDF 页、幻灯片、图表页 —— 看哪一张占屏最多。 */
  pages(node, root, selector) {
    if (!cur?.node || cur.node.id !== node.id || !root) return;
    const els = [...root.querySelectorAll(selector)];
    if (!els.length) return;
    // Two ways of asking the same question. The observer is the cheap one and answers between
    // frames; but a tab in the background draws no frames and the observer falls silent, so the
    // scroll itself is also read, by measuring, and whichever speaks first is believed -- the
    // same page twice is nothing.
    // 问同一个问题的两条路。观察器省力,在帧与帧之间作答;可后台的标签页不画帧,观察器就哑了,
    // 所以滚动本身也读,靠量 —— 谁先开口信谁,同一页说两遍等于没说。
    const ratio = new Map();
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) ratio.set(e.target, e.intersectionRatio);
      let best = null;
      let most = 0.25;
      for (const [el, r] of ratio) if (r > most) { most = r; best = el; }
      if (best) track.page(node, els.indexOf(best) + 1, els.length);
    }, { threshold: [0, 0.25, 0.5, 0.75, 1] });
    els.forEach((el) => io.observe(el));
    cur.watchers.push(() => io.disconnect());
    let scroller = els[0].parentElement;
    while (scroller && scroller !== document.body && scroller.scrollHeight <= scroller.clientHeight + 1) scroller = scroller.parentElement;
    const frame = scroller && scroller !== document.body ? scroller : null;
    let timer = 0;
    const measure = () => {
      const top = frame ? frame.getBoundingClientRect().top : 0;
      const bottom = frame ? frame.getBoundingClientRect().bottom : innerHeight;
      let best = -1;
      let most = 0;
      els.forEach((el, i) => {
        const r = el.getBoundingClientRect();
        const seen = Math.max(0, Math.min(r.bottom, bottom) - Math.max(r.top, top));
        if (seen > most) { most = seen; best = i; }
      });
      if (best >= 0 && most > 0) track.page(node, best + 1, els.length);
    };
    const onScroll = () => { if (!timer) timer = setTimeout(() => { timer = 0; measure(); }, 200); };
    (frame || window).addEventListener('scroll', onScroll, { passive: true });
    cur.watchers.push(() => { (frame || window).removeEventListener('scroll', onScroll); clearTimeout(timer); });
    measure();
  },

  /** Prose and code are one long scroll; what was read is counted in screenfuls.
   *  散文和代码是一条长卷;读了多少按"屏"来数。 */
  scrollPages(node, scroller) {
    if (!cur?.node || cur.node.id !== node.id || !scroller) return;
    let timer = 0;
    const read = () => {
      const page = document.body.classList.contains('fv-solo');
      const view = page ? document.scrollingElement : scroller;
      const h = (page ? innerHeight : scroller.clientHeight) || 1;
      const total = Math.max(1, Math.ceil((view.scrollHeight || h) / h));
      const p = Math.min(total, Math.floor((view.scrollTop || 0) / h) + 1);
      track.page(node, p, total, true);
    };
    const onScroll = () => { if (!timer) timer = setTimeout(() => { timer = 0; read(); }, 250); };
    const target = document.body.classList.contains('fv-solo') ? window : scroller;
    target.addEventListener('scroll', onScroll, { passive: true });
    cur.watchers.push(() => { target.removeEventListener('scroll', onScroll); clearTimeout(timer); });
    read();
  },

  /** A workbook's sheets are its pages; the lit tab says which is open.
   *  工作簿的工作表就是它的页;亮着的标签说明开着哪一张。 */
  tabs(node, root, selector, onSelector) {
    if (!cur?.node || cur.node.id !== node.id || !root) return;
    const tabs = [...root.querySelectorAll(selector)];
    if (!tabs.length) { track.page(node, 1, 1); return; }
    const read = () => {
      const i = tabs.findIndex((t) => t.matches(onSelector));
      track.page(node, (i < 0 ? 0 : i) + 1, tabs.length);
    };
    const mo = new MutationObserver(read);
    tabs.forEach((t) => mo.observe(t, { attributes: true, attributeFilter: ['class'] }));
    cur.watchers.push(() => mo.disconnect());
    read();
  },

  /** A film or a song: how much of it actually played, counted while it was not paused, and
   *  whether it reached the end. Reported as a running total, so the last report is the truth.
   *  一部片子或一首歌:真正放了多少 —— 只在没暂停的时候计 —— 以及有没有放到头。
   *  报的是累计值,所以最后一次报告就是事实。 */
  media(node, el) {
    if (!cur?.node || cur.node.id !== node.id || !el || el.__tracked) return;
    el.__tracked = true;
    const st = { last: 0, played: 0, ended: false, sent: 0, reported: 0 };
    const report = () => {
      st.sent = Date.now();
      if (st.played < 0.5 && !st.ended) return;
      if (Math.round(st.played) === st.reported && !st.ended) return;
      st.reported = Math.round(st.played);
      push({ kind: 'media', ...nodeRef(node), detail: {
        pos: Math.round(el.currentTime || 0), dur: Math.round(el.duration || 0), played: Math.round(st.played), ended: st.ended,
      } });
    };
    const reset = () => { st.last = el.currentTime || 0; };
    const tick = () => {
      const t = el.currentTime || 0;
      if (!el.paused && !el.seeking && st.last && t > st.last) st.played += Math.min(1.5, t - st.last);
      st.last = t;
      if (Date.now() - st.sent > MEDIA_REPORT_MS) report();
    };
    const onEnd = () => { st.ended = true; report(); };
    el.addEventListener('timeupdate', tick);
    el.addEventListener('pause', report);
    el.addEventListener('seeking', reset);
    el.addEventListener('seeked', reset);
    el.addEventListener('play', reset);
    el.addEventListener('ended', onEnd);
    cur.media.set(el, { report, reset() { st.played = st.reported = 0; st.ended = false; reset(); } });
    cur.watchers.push(() => { el.removeEventListener('timeupdate', tick); el.removeEventListener('pause', report); el.removeEventListener('ended', onEnd); el.removeEventListener('seeking', reset); el.removeEventListener('seeked', reset); el.removeEventListener('play', reset); el.__tracked = false; });
  },

  download(node) {
    if (!cur || !node) return;
    push({ kind: 'download', ...nodeRef(node), detail: { mime: node.mime || '', size: node.size || 0, kind: node.kind || 'file' } }, true);
  },
};
