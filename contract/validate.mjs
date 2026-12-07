// One validity check for data.json and meta.json, used on the Mac (before publishing) and on the phone (after download).
// Contract v1: tazrim/contract/README.md. Plain ES module, no Node imports, so the browser can load it as is.
// validateData(d) / validateMeta(m) -> { ok, errors: [hebrew text] }. Messages never quote values from the data.

export const SCHEMA = 1;
export const TXN_FIELDS = ['id', 'charge', 'card', 'company', 'date', 'desc', 'amount', 'orig', 'cur', 'inst', 'status', 'cat', 'imm'];
// raw scraper / private fields that must never appear anywhere in the published files
export const FORBIDDEN_KEYS = ['accountNumber', 'identifier', 'account', 'cardNumber', 'balance', 'cardFrame', 'memo', 'password', 'id_number'];

const YMD = /^\d{4}-\d{2}-\d{2}$/;
const ISO_TZ = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?([+-]\d{2}:\d{2}|Z)$/;
const ID = /^[tp][0-9a-f]{15}$/;
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isNum = (v) => typeof v === 'number' && Number.isFinite(v);

function forbiddenKeys(v, path, errors) {
  if (Array.isArray(v)) v.forEach((x, i) => forbiddenKeys(x, `${path}[${i}]`, errors));
  else if (isObj(v)) for (const [k, x] of Object.entries(v)) {
    if (FORBIDDEN_KEYS.includes(k)) errors.push(`שדה אסור ${k} ב-${path}`);
    forbiddenKeys(x, `${path}.${k}`, errors);
  }
}

export function validateData(d) {
  const e = [];
  if (!isObj(d)) return { ok: false, errors: ['הקובץ אינו אובייקט'] };
  if (d.schema !== SCHEMA) e.push(`גרסת חוזה ${d.schema} לא מוכרת (מצופה ${SCHEMA})`);
  if (typeof d.generatedAt !== 'string' || !ISO_TZ.test(d.generatedAt)) e.push('generatedAt חסר או בלי אזור זמן');
  if (!isObj(d.household) || typeof d.household.bankName !== 'string' || !isObj(d.household.cards)) e.push('household חסר או לא תקין');
  for (const k of ['asOf', 'stamp']) if (typeof d[k] !== 'string' || !YMD.test(d[k])) e.push(`${k} אינו תאריך YYYY-MM-DD`);
  for (const [k, sub] of [['window', ['from', 'to']], ['open', ['start', 'end', 'charge']], ['range', ['from', 'to']]]) {
    if (!isObj(d[k]) || sub.some((s) => !YMD.test(d[k]?.[s] ?? ''))) e.push(`${k} חסר או לא תקין`);
  }
  if (!isObj(d.insights) || !Array.isArray(d.insights.items) || !Array.isArray(d.insights.subs)) e.push('insights חסר או לא תקין');
  else d.insights.items.forEach((it, i) => { if (!isNum(it.amount) || typeof it.title !== 'string' || !['alert', 'info'].includes(it.level)) e.push(`insights.items[${i}] לא תקין`); });
  if (!Array.isArray(d.upcoming)) e.push('upcoming חסר');
  else d.upcoming.forEach((u, i) => { if (!YMD.test(u.date ?? '') || !isNum(u.amount) || typeof u.name !== 'string') e.push(`upcoming[${i}] לא תקין`); });
  if (d.months !== undefined && (!Array.isArray(d.months) || d.months.some((m) => !/^\d{4}-\d{2}$/.test(m?.ym ?? '') || !isNum(m.amount)))) e.push('months לא תקין');
  if (!Array.isArray(d.fixed)) e.push('fixed חסר');
  if (!Array.isArray(d.charges)) e.push('charges חסר');
  if (!isObj(d.catOrder)) e.push('catOrder חסר');
  if (!Array.isArray(d.txns)) e.push('txns חסר');
  else {
    const ids = new Set();
    d.txns.forEach((t, i) => {
      const bad = Object.keys(t).filter((k) => !TXN_FIELDS.includes(k));
      if (bad.length) e.push(`txns[${i}]: שדות שלא ברשימה הלבנה: ${bad.join(', ')}`);
      if (!ID.test(t.id ?? '')) e.push(`txns[${i}]: מזהה לא תקין`);
      else if (ids.has(t.id)) e.push(`txns[${i}]: מזהה כפול`);
      ids.add(t.id);
      if (!YMD.test(t.date ?? '') || !YMD.test(t.charge ?? '')) e.push(`txns[${i}]: תאריך לא תקין`);
      if (!isNum(t.amount)) e.push(`txns[${i}]: סכום לא תקין`);
      if (typeof t.desc !== 'string' || typeof t.card !== 'string') e.push(`txns[${i}]: תיאור או כרטיס חסרים`);
    });
  }
  forbiddenKeys(d, 'data', e);
  return { ok: e.length === 0, errors: e.slice(0, 20) };
}

export function validateMeta(m) {
  const e = [];
  if (!isObj(m)) return { ok: false, errors: ['הקובץ אינו אובייקט'] };
  if (m.schema !== SCHEMA) e.push(`גרסת חוזה ${m.schema} לא מוכרת`);
  if (!ISO_TZ.test(m.publishedAt ?? '')) e.push('publishedAt חסר');
  if (!/^[0-9a-f]{64}$/.test(m.dataSha256 ?? '')) e.push('dataSha256 חסר');
  if (!Number.isInteger(m.dataBytes)) e.push('dataBytes חסר');
  if (m.encryption !== 'none') e.push('encryption לא מוכר');
  const s = m.status;
  if (!isObj(s)) e.push('status חסר');
  else {
    if (!isObj(s.lastRun) || typeof s.lastRun.ok !== 'boolean' || !Array.isArray(s.lastRun.failed)) e.push('status.lastRun לא תקין');
    if (!isObj(s.sources)) e.push('status.sources חסר');
    if (!Array.isArray(s.gaps) || !Array.isArray(s.health)) e.push('status.gaps או status.health חסרים');
    if (!Number.isInteger(s.unclassified) || !Number.isInteger(s.newAlerts)) e.push('status.unclassified או newAlerts חסרים');
  }
  if (!isObj(m.summary) || !Number.isInteger(m.summary.checkCount)) e.push('summary חסר');
  forbiddenKeys(m, 'meta', e);
  return { ok: e.length === 0, errors: e.slice(0, 20) };
}
