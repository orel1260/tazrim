// The phone app around the approved dashboard (PLAN.md 8.7): pairing, loading, states, settings and demo mode.
// The screens themselves are render.js (start(D, HH)), shared with dashboard.html on the Mac.
// Rules (PLAN.md 5.3): no inline script or handler; every text from the data goes through textContent or render.js's esc();
// the key is kept only in this app's IndexedDB, and never goes into a URL, the console, an error message or a file.
// The only address outside this site is api.github.com (the CSP in index.html enforces it).
import { validateData, validateMeta, SCHEMA } from './contract/validate.mjs';

// deploy-site.mjs writes the real version here (and in sw.js) in the copy it uploads
export const VERSION = '2026.12.08-8514f2';
const DEV = VERSION.startsWith('__');
const LOCALHOST = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
const qs = new URLSearchParams(location.search);
const MODE = qs.has('demo') ? 'demo' : LOCALHOST && qs.has('local') ? 'local' : 'github';
const $ = (id) => document.getElementById(id);
const TZ = 'Asia/Jerusalem';
const STALE_DAYS = 13;
const API = 'https://api.github.com/';

// ---------- never inside a frame ----------
if (window.top !== window.self) {
  document.body.textContent = 'האפליקציה לא רצה בתוך מסגרת.';
  throw new Error('framed');
}

// ---------- dates ----------
const todayIL = () => new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date());
const dm = (ymd) => { const p = ymd.split('-'); return `${+p[2]}.${+p[1]}`; };
const dmy = (ymd) => { const p = ymd.split('-'); return `${+p[2]}.${+p[1]}.${p[0]}`; };
const ilParts = (iso) => {
  const d = new Date(iso);
  if (Number.isNaN(+d)) return null;
  const f = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: TZ, year: 'numeric', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(d).map((x) => [x.type, x.value]));
  return { ymd: `${f.year}-${String(f.month).padStart(2, '0')}-${String(f.day).padStart(2, '0')}`, hm: `${f.hour}:${f.minute}` };
};
const when = (iso) => { const p = iso && ilParts(iso); return p ? `${dm(p.ymd)} ${p.hm}` : '—'; };
const daysBetween = (a, b) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 864e5);
// numbers and dates inside Hebrew text always read left to right
const ltr = (s) => `⁦${s}⁩`;

// ---------- storage: IndexedDB "tazrim", areas "pairing" and "cache" ----------
const AREAS = ['pairing', 'cache'];
function idb() {
  return new Promise((res, rej) => {
    const r = indexedDB.open('tazrim', 1);
    r.onupgradeneeded = () => { for (const s of AREAS) if (!r.result.objectStoreNames.contains(s)) r.result.createObjectStore(s); };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
async function tx(area, mode, fn) {
  const d = await idb();
  return new Promise((res, rej) => {
    const t = d.transaction(area, mode);
    const q = fn(t.objectStore(area));
    t.oncomplete = () => { d.close(); res(q?.result); };
    t.onerror = t.onabort = () => { d.close(); rej(t.error); };
  });
}
const store = {
  get: (area) => tx(area, 'readonly', (s) => s.get('v')),
  put: (area, v) => tx(area, 'readwrite', (s) => s.put(v, 'v')),
  clear: (area) => tx(area, 'readwrite', (s) => s.clear()),
  wipe: async () => { for (const a of AREAS) await store.clear(a); },
};

// ---------- errors: a code and a Hebrew text, never a value from the key or the request ----------
class AppError extends Error { constructor(code, status) { super(code); this.code = code; this.status = status; } }
const MSG = {
  offline: () => `בלי אינטרנט. מוצגים נתוני ${ltr(dm(cache.data.stamp))}`,
  auth: () => 'המפתח בוטל או לא תקין. צריך לחבר מחדש',
  noaccess: () => 'למפתח אין גישה ל-tazrim-data',
  slow: () => 'GitHub ביקש להאט. ננסה שוב בעוד דקה',
  corrupt: () => 'התקבל קובץ פגום. מוצגת הגרסה הקודמת',
  schema: () => 'יש גרסה חדשה לאפליקציה. סגור ופתח',
  broad: () => 'המפתח פותח יותר מ-repo אחד. צור מפתח רק ל-tazrim-data',
  other: (e) => `GitHub החזיר שגיאה${e?.status ? ` (${e.status})` : ''}. ננסה שוב אחר כך`,
};
const LEVEL = { offline: 'grey', slow: 'grey', noaccess: 'red', corrupt: 'yellow', schema: 'blue', other: 'grey' };

// ---------- sources: the screens never know where the data came from ----------
async function fetchT(url, init = {}, ms = 6000) {
  const c = new AbortController();
  const t = setTimeout(() => c.abort(), ms);
  try { return await fetch(url, { ...init, signal: c.signal }); }
  catch { throw new AppError('offline'); }
  finally { clearTimeout(t); }
}
const statusError = (r) => {
  if (r.status === 401) return new AppError('auth', 401);
  if (r.status === 404) return new AppError('noaccess', 404);
  if (r.status === 403 || r.status === 429) return new AppError('slow', r.status);
  return new AppError('other', r.status);
};
async function gh(path, key, ms) {
  const r = await fetchT(API + path, {
    headers: { Authorization: `Bearer ${key}`, Accept: 'application/vnd.github.raw+json', 'X-GitHub-Api-Version': '2022-11-28' },
    cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer',
  }, ms);
  if (!r.ok) throw statusError(r);
  return new Uint8Array(await r.arrayBuffer());
}
const GitHubSource = ({ key, repo }) => ({
  kind: 'github',
  meta: () => gh(`repos/${repo}/contents/meta.json`, key),
  data: () => gh(`repos/${repo}/contents/data.json`, key, 30000),
});
async function local(path) {
  const r = await fetchT(path, { cache: 'no-store' }, 30000);
  if (!r.ok) throw statusError(r);
  return new Uint8Array(await r.arrayBuffer());
}
// development only: the dev server (tazrim/dev/serve.mjs) serves the Mac's files at /local/, and only on localhost
const LocalSource = () => ({ kind: 'local', meta: () => local('/local/meta.json'), data: () => local('/local/data.json') });
// ?demo: the fake data that ships with the site. ?demo&state=fail|stale|offline|slow|corrupt|schema shows each state
const DemoSource = () => {
  const state = qs.get('state');
  let bytes;
  // "stale": the same fake data, as if pulled 16 days ago
  const load = async () => {
    const b = await local('demo-data.json');
    if (state !== 'stale') return b;
    const d = JSON.parse(new TextDecoder().decode(b));
    d.stamp = shift(d.stamp, -16);
    return new TextEncoder().encode(JSON.stringify(d));
  };
  const get = async () => (bytes ??= await load());
  return {
    kind: 'demo',
    async meta() {
      if (state === 'offline') throw new AppError('offline');
      if (state === 'slow') throw new AppError('slow', 429);
      const b = await get();
      const d = JSON.parse(new TextDecoder().decode(b));
      const at = state === 'stale' ? `${shift(d.stamp, -16)}T08:04:00+02:00` : d.generatedAt;
      const meta = {
        schema: state === 'schema' ? SCHEMA + 1 : SCHEMA, publishedAt: d.generatedAt, dataSha256: await sha256(b), dataBytes: b.length, encryption: 'none',
        status: {
          lastRun: { at, ok: state !== 'fail', failed: state === 'fail' ? ['isracard'] : [], manual: false },
          sources: { isracard: { lastSuccess: at }, max: { lastSuccess: at } }, nextRun: null, gaps: [],
          unclassified: d.txns.filter((t) => t.cat === 'לא מסווג').length,
          newAlerts: d.insights.items.filter((i) => i.isNew && i.level === 'alert').length,
          health: [{ level: 'green', text: 'נתונים מדומים, לא של אף אחד' }],
        },
        summary: { nextCharge: null, checkCount: d.insights.items.filter((i) => i.level === 'alert').length },
      };
      if (state === 'corrupt') meta.dataSha256 = '0'.repeat(64);
      return new TextEncoder().encode(JSON.stringify(meta));
    },
    data: get,
  };
};
const shift = (ymd, n) => { const d = new Date(`${ymd}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };

async function sha256(bytes) {
  const h = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  return Array.from(h, (b) => b.toString(16).padStart(2, '0')).join('');
}
const parse = (bytes) => { try { return JSON.parse(new TextDecoder().decode(bytes)); } catch { throw new AppError('corrupt'); } };

// ---------- state ----------
let src = null;        // the current source
let pairing = null;    // { key, repo, device, pairedAt }
let cache = null;      // { meta, data, at }
let transient = null;  // the last refresh error, shown in the bar until the next good refresh
let checking = false, lastCheck = 0, slowRetry = 0, flashUntil = 0;
const persist = MODE === 'github';

// Step 4 of "what happens on open": meta.json, then data.json only if its hash is new. Both are checked twice:
// the hash against meta.json and the shape against the contract. Any failure keeps the previous copy.
async function refresh(source, { stage = false } = {}) {
  const meta = parse(await source.meta());
  if (meta?.schema !== SCHEMA) throw new AppError('schema');
  if (!validateMeta(meta).ok) throw new AppError('corrupt');
  if (cache && cache.meta.dataSha256 === meta.dataSha256 && !stage) {
    cache = { ...cache, meta, at: new Date().toISOString() };
    if (persist) await store.put('cache', cache);
    return { fresh: false };
  }
  const bytes = await source.data();
  if (bytes.length !== meta.dataBytes || (await sha256(bytes)) !== meta.dataSha256) throw new AppError('corrupt');
  const data = parse(bytes);
  if (data?.schema !== SCHEMA) throw new AppError('schema');
  if (!validateData(data).ok) throw new AppError('corrupt');
  return { fresh: true, next: { meta, data, at: new Date().toISOString() } };
}

async function check() {
  if (checking || !src) return;
  checking = true; lastCheck = Date.now();
  $('stRefresh').classList.add('spin');
  try {
    const r = await refresh(src);
    transient = null;
    if (r.fresh) {
      const had = !!cache;
      cache = r.next;
      if (persist) await store.put('cache', cache);
      if (had) flashUntil = Date.now() + 4000;
      draw();
    } else status();
  } catch (e) {
    await failed(e);
  } finally {
    checking = false;
    $('stRefresh').classList.remove('spin');
  }
}

async function failed(e) {
  const code = e instanceof AppError ? e.code : 'other';
  if (code === 'auth' && MODE === 'github') {
    // a revoked key works as a remote wipe: the key and the data leave the phone
    await store.wipe().catch(() => {});
    pairing = null; cache = null; src = null;
    return showPair(MSG.auth());
  }
  if (code === 'schema') navigator.serviceWorker?.getRegistration?.().then((r) => r?.update()).catch(() => {});
  if (code === 'slow' && Date.now() - slowRetry > 55000) { slowRetry = Date.now(); setTimeout(check, 60000); }
  transient = { code, e };
  if (!cache) return boot(code === 'offline' ? 'בלי אינטרנט, ואין עדיין נתונים שמורים בטלפון. ננסה שוב כשתחזור הרשת.'
    : code === 'corrupt' ? 'התקבל קובץ פגום. ננסה שוב אחר כך' : (MSG[code] ?? MSG.other)(e));
  status();
}

// ---------- screens ----------
function only(id) { for (const s of ['boot', 'pair', 'app']) $(s).hidden = s !== id; }
function boot(text) { $('boot').textContent = text; only('boot'); }

function draw() {
  only('app');
  const hh = { ...cache.data.household, today: todayIL() };
  globalThis.start(cache.data, hh);
  $('foot').textContent = MODE === 'demo' ? 'נתונים מדומים · מצב הדגמה' : `נתונים מ-${dmy(cache.data.stamp)} · מגיעים רק מ-GitHub, עם המפתח של הטלפון הזה`;
  status();
}

// "updated at" = the last successful pull from any source, else the build stamp
function updatedAt() {
  const s = cache.meta.status;
  const t = Object.values(s.sources ?? {}).map((x) => x?.lastSuccess).filter(Boolean).sort().pop() ?? (s.lastRun.ok ? s.lastRun.at : null);
  return t ? when(t) : dm(cache.data.stamp);
}

function status() {
  if (!cache) return;
  const s = cache.meta.status;
  const next = s.nextRun ? ilParts(s.nextRun) : null;
  $('stLine').textContent = Date.now() < flashUntil ? 'עודכן עכשיו'
    : `עודכן ב-${ltr(updatedAt())}${next ? ` · משיכה הבאה ${ltr(dm(next.ymd))}` : ''}`;
  if (Date.now() < flashUntil) setTimeout(status, flashUntil - Date.now() + 50);

  const lines = [];
  if (MODE === 'demo') lines.push(['blue', 'נתונים מדומים. מצב הדגמה, לא של אף אחד']);
  if (transient) lines.push([LEVEL[transient.code] ?? 'grey', (MSG[transient.code] ?? MSG.other)(transient.e)]);
  const age = daysBetween(cache.data.stamp, todayIL());
  if (age > STALE_DAYS) lines.push(['red', `הנתונים מלפני ${ltr(age)} ימים`]);
  if (!s.lastRun.ok && s.lastRun.at) lines.push(['yellow', `המשיכה ב-${ltr(dm(ilParts(s.lastRun.at)?.ymd ?? cache.data.stamp))} לא הצליחה. מוצגים נתוני ${ltr(dm(cache.data.stamp))}`]);
  const rank = { red: 4, yellow: 3, blue: 2, grey: 1 };
  const bar = $('stBar');
  bar.hidden = !lines.length;
  if (lines.length) {
    bar.className = `sbar ${lines.map((l) => l[0]).sort((a, b) => rank[b] - rank[a])[0]}`;
    bar.replaceChildren(...lines.flatMap(([, t], i) => (i ? [document.createElement('br'), t] : [t])));
  }
}

// ---------- pairing ----------
function defaultRepo() {
  const m = /^([a-z0-9-]+)\.github\.io$/i.exec(location.hostname);
  return m ? `${m[1]}/tazrim-data` : '';
}
const REPO_RE = /^[\w.-]+\/[\w.-]+$/;
function createLink() {
  const repo = $('pairRepo').value.trim();
  const device = $('pairDevice').value.trim() || 'טלפון';
  const owner = repo.split('/')[0];
  const p = new URLSearchParams({ name: `תזרים – ${device}`.slice(0, 40), description: 'קריאה בלבד, רק ל-tazrim-data', expires_in: 'none', contents: 'read' });
  if (owner && REPO_RE.test(repo)) p.set('target_name', owner);
  $('pairCreate').href = `https://github.com/settings/personal-access-tokens/new?${p}`;
  $('pairRepoName').textContent = repo.split('/')[1] || 'tazrim-data';
}
function showPair(why = '') {
  $('settings').hidden = true;
  $('pairWhy').textContent = why || 'פעם אחת לכל טלפון. המפתח נשמר רק בטלפון הזה, וקורא בלבד.';
  $('pairKey').value = '';
  if (!$('pairRepo').value) $('pairRepo').value = defaultRepo();
  if (!$('pairRepo').value) $('pairRepo').closest('details').open = true;
  pairMsg('');
  createLink();
  only('pair');
}
function pairMsg(text, ok = false) { const m = $('pairMsg'); m.textContent = text; m.hidden = !text; m.className = ok ? 'msg ok' : 'msg'; }

async function pairSubmit(ev) {
  ev.preventDefault();
  const key = $('pairKey').value.trim();
  const repo = $('pairRepo').value.trim();
  const device = $('pairDevice').value.trim() || 'טלפון';
  if (!REPO_RE.test(repo)) { $('pairRepo').closest('details').open = true; return pairMsg('ה-repo צריך להיות בצורה owner/tazrim-data'); }
  if (key.length < 20 || /\s/.test(key)) return pairMsg('המפתח נראה קצר או שבור. להעתיק אותו שוב מ-GitHub');
  $('pairGo').disabled = true;
  pairMsg('בודק…', true);
  try {
    const source = GitHubSource({ key, repo });
    // 1. meta.json and data.json download and pass every check
    const first = await refresh(source, { stage: true });
    // 2. the key sees one private repo only. A fine-grained key also sees public repos, so only private ones count.
    const list = parse(await gh('user/repos?per_page=100&visibility=private', key));
    const priv = Array.isArray(list) ? list.filter((r) => r?.private) : null;
    if (!priv || priv.length > 1 || (priv.length === 1 && String(priv[0].full_name).toLowerCase() !== repo.toLowerCase())) throw new AppError('broad');
    // 3. save, and ask the phone to keep the storage
    try { await navigator.storage?.persist?.(); } catch { /* not supported */ }
    pairing = { key, repo, device, pairedAt: new Date().toISOString() };
    await store.put('pairing', pairing);
    cache = first.next;
    await store.put('cache', cache);
    src = source; transient = null;
    $('pairKey').value = '';
    draw();
  } catch (e) {
    const code = e instanceof AppError ? e.code : 'other';
    if (code === 'broad' || code === 'auth') $('pairKey').value = '';
    pairMsg(code === 'offline' ? 'אין חיבור ל-GitHub. לנסות שוב כשיש רשת' : code === 'auth' ? 'GitHub לא מכיר את המפתח. להעתיק אותו שוב' : (MSG[code] ?? MSG.other)(e));
  } finally {
    $('pairGo').disabled = false;
  }
}

// ---------- settings ----------
const SRC_NAME = { isracard: 'ישראכרט', max: 'מקס' };
const kv = (k, v) => { const d = document.createElement('div'); d.className = 'kv'; const a = document.createElement('span'); a.textContent = k; const b = document.createElement('span'); b.textContent = v; d.append(a, b); return d; };
function openSettings() {
  const s = cache?.meta.status;
  const info = [];
  if (MODE === 'demo') info.push(kv('מצב', 'הדגמה, נתונים מדומים'));
  if (pairing) {
    info.push(kv('המכשיר', pairing.device));
    info.push(kv('מחובר מ-', dmy(ilParts(pairing.pairedAt)?.ymd ?? '')));
    info.push(kv('המפתח', 'שמור בטלפון, מוסתר'));
    info.push(kv('repo', pairing.repo));
  }
  if (s) {
    for (const [k, v] of Object.entries(s.sources ?? {})) info.push(kv(`נתונים מ${SRC_NAME[k] ?? k}`, when(v?.lastSuccess)));
    info.push(kv('המשיכה האחרונה', `${when(s.lastRun.at)}${s.lastRun.ok ? '' : ' · לא הצליחה'}`));
    info.push(kv('המשיכה הבאה', s.nextRun ? when(s.nextRun) : '—'));
    for (const g of s.gaps ?? []) info.push(kv('חסרים נתונים', `${dm(g.from)}–${dm(g.to)}`));
    info.push(kv('נבדק ב-GitHub', when(cache.at)));
  }
  $('setInfo').replaceChildren(...info);
  const icon = { green: '🟢', red: '🔴', white: '⚪' };
  const rows = (s?.health ?? []).map((h) => { const d = document.createElement('div'); d.className = 'hl'; const i = document.createElement('span'); i.textContent = icon[h.level] ?? '⚪'; const t = document.createElement('span'); t.textContent = h.text; d.append(i, t); return d; });
  const title = document.createElement('div'); title.className = 'sub'; title.textContent = 'בריאות המערכת במק';
  $('setHealth').replaceChildren(title, ...(rows.length ? rows : [kv('', 'אין שורות')]));
  $('setHealth').hidden = !s;
  $('setRekey').hidden = $('setWipe').hidden = MODE !== 'github';
  $('setVer').textContent = `גרסת האפליקציה: ${DEV ? 'פיתוח' : VERSION}`;
  $('settings').hidden = false;
}

async function rekey() {
  if (!confirm('להחליף מפתח? המפתח הנוכחי והנתונים יימחקו מהטלפון, ותצטרך להדביק מפתח חדש.')) return;
  await store.wipe(); pairing = null; cache = null; src = null; transient = null;
  showPair('מדביקים מפתח חדש. את הישן כדאי לבטל ב-GitHub.');
}
async function wipe() {
  if (!confirm('למחוק מהטלפון את המפתח ואת כל הנתונים?')) return;
  await store.wipe(); pairing = null; cache = null; src = null; transient = null;
  showPair('הנתונים והמפתח נמחקו מהטלפון.');
}

// ---------- start ----------
function wire() {
  $('stRefresh').addEventListener('click', () => check());
  $('stGear').addEventListener('click', openSettings);
  $('setClose').addEventListener('click', () => { $('settings').hidden = true; });
  $('setRekey').addEventListener('click', rekey);
  $('setWipe').addEventListener('click', wipe);
  $('pairForm').addEventListener('submit', pairSubmit);
  $('pairDevice').addEventListener('input', createLink);
  $('pairRepo').addEventListener('input', createLink);
  // home screen apps have no pull-to-refresh: check again on every return, at most once a minute
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && Date.now() - lastCheck > 60000) check(); });
}

async function main() {
  wire();
  if ('serviceWorker' in navigator && (!LOCALHOST || qs.has('sw'))) navigator.serviceWorker.register('sw.js', { scope: './' }).catch(() => {});
  if (MODE !== 'github') {
    src = MODE === 'demo' ? DemoSource() : LocalSource();
    boot('טוען…');
    return check();
  }
  pairing = await store.get('pairing').catch(() => null);
  if (!pairing?.key) return showPair();
  src = GitHubSource(pairing);
  cache = await store.get('cache').catch(() => null);
  if (cache?.data && cache?.meta) draw(); else { cache = null; boot('מוריד נתונים…'); }
  return check();
}

main().catch(() => boot('משהו השתבש בפתיחה. לסגור ולפתוח שוב.'));
