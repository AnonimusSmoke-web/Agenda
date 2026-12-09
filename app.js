'use strict';
const APP_VERSION = '1.7.1';
const KEY = 'finanzas.v1';
const CATS_DEF = ['Comida fuera', 'Salidas / ocio', 'Transporte extra', 'Compras', 'Regalos', 'Salud', 'Consumo personal', 'Otros'];
const WAIT = 30;
const PALS = { bulls: ['Bulls', 'Rojo y negro', ['#CE1141', '#16181D', '#E8702A'], '#16181D', '#0C0D10'], cancha: ['Cancha nocturna', 'Azul y naranja balón', ['#E8702A', '#16233B', '#F1ECE3'], '#16233B', '#0E1522'], dorado: ['Dorado y morado', 'Morado con dorado', ['#F5B833', '#3B2060', '#F3EEF9'], '#3B2060', '#1A1226'], bosque: ['Verde bosque', 'Verdes y beige', ['#5FD0A0', '#1F4D3A', '#EAF2ED'], '#1F4D3A', '#0F1B17'] };
const MES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
const KINDS = { pago: 'Pago / deuda', gasto: 'Gasto del presupuesto', ahorro: 'Ahorro', imprevistos: 'Imprevistos / personal' };
const ST = { pendiente: 'Pendiente', pagado: 'Pagado', atrasado: 'Atrasado', noaplica: 'No aplica' };

/* ---------- utilidades ---------- */
const $ = (s, e = document) => e.querySelector(s);
const n0 = x => Math.round(x || 0).toLocaleString('en-US');
const money = x => 'RD$ ' + n0(x);
const uid = () => Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-3);
const pad = n => String(n).padStart(2, '0');
const isoDate = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const todayISO = () => isoDate(new Date());
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = s => +(String(s == null ? '' : s).replace(/[^0-9.\-]/g, '')) || 0;
const monthName = k => MES[+k.split('-')[1] - 1] + ' ' + k.split('-')[0];
const monthShort = k => MES[+k.split('-')[1] - 1].slice(0, 3);
const nextKey = k => { let [y, m] = k.split('-').map(Number); m++; if (m > 12) { m = 1; y++; } return y + '-' + pad(m); };
const fdate = s => { if (!s) return ''; const [y, m, d] = s.split('-'); return +d + ' ' + MES[+m - 1].slice(0, 3).toLowerCase(); };
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
function weekStart(d = new Date()) { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; }

/* ---------- estado y guardado ---------- */
function blank() {
  return { v: 1, settings: { pinHash: null, pinSalt: null, payday: 30, rate: 58.8, weekly: 2500, lastBackup: null, meta: 'Febrero 2027 (aprox.)', theme: 'auto', gap: true }, debts: [], months: {}, expenses: [], checkins: [], wishes: [], sched: [], extras: [], smoves: [], sgoals: [], notes: [], mig: 0 };
}
function load() {
  try { const r = localStorage.getItem(KEY); if (r) { const s = JSON.parse(r); return Object.assign(blank(), s, { settings: Object.assign(blank().settings, s.settings || {}) }); } } catch (e) { }
  return blank();
}
let S = load();
let storageOk = true;
function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { storageOk = false; toast('No se pudo guardar en este teléfono'); } }

/* ---------- cálculos ---------- */
const rate = () => +S.settings.rate || 58.8;
const amt = it => it.usd ? Math.round(it.usd * rate()) : (+it.amount || 0);
const baseInc = m => m.incomeUsd ? Math.round(m.incomeUsd * rate()) : (+m.income || 0);
const inc = m => baseInc(m) + extraTotal(m.key);
const act = m => m.items.filter(i => i.status !== 'noaplica' && !i.fund);
const sumI = (arr) => arr.reduce((a, i) => a + amt(i), 0);
const planTotal = m => sumI(act(m));
const libre = m => inc(m) - planTotal(m);
const impr = m => sumI(act(m).filter(i => i.kind === 'imprevistos'));
const disponible = m => libre(m) + impr(m);
const expOf = k => S.expenses.filter(e => e.date.startsWith(k));
const isTrk = it => it.kind === 'gasto' && !it.notrack && it.status !== 'noaplica';
const trackItems = m => m ? m.items.filter(i => isTrk(i) && i.trackKey) : [];
const spentAll = k => expOf(k).reduce((a, e) => a + e.amount, 0);
const spentTrack = (k, key) => expOf(k).filter(e => e.track === key).reduce((a, e) => a + e.amount, 0);
const overTotal = k => trackItems(S.months[k]).reduce((a, i) => a + Math.max(0, spentTrack(k, i.trackKey) - amt(i)), 0);
const spentFree = k => { const keys = new Set(trackItems(S.months[k]).map(i => i.trackKey)); return expOf(k).filter(e => !keys.has(e.track)).reduce((a, e) => a + e.amount, 0) + overTotal(k); };
const trackName = key => { for (const m of Object.values(S.months)) { const i = m.items.find(x => x.trackKey === key); if (i) return i.concept; } return ''; };
const trackedKeys = () => new Set(Object.values(S.months).flatMap(m => trackItems(m).map(i => i.trackKey)));
const paidTotal = m => sumI(m.items.filter(i => i.status === 'pagado' && !i.fund));
const monthKeys = () => Object.keys(S.months).sort();
const debt = id => S.debts.find(d => d.id === id);
const debtTotal = () => S.debts.reduce((a, d) => a + d.saldo, 0);
const anyEst = () => S.debts.some(d => d.est);
function curKey() {
  const k = todayISO().slice(0, 7), ks = monthKeys();
  if (S.months[k]) return k;
  const open = ks.filter(x => !S.months[x].closed);
  if (open.length) return open[0];
  return ks.length ? ks[ks.length - 1] : null;
}
function dueDate(k, it) {
  if (!it.due) return null;
  const [y, m] = k.split('-').map(Number);
  return new Date(y, m - 1, Math.min(+it.due, new Date(y, m, 0).getDate()));
}
function daysTo(d) { const t = new Date(); t.setHours(0, 0, 0, 0); return Math.round((d - t) / 864e5); }
function weekSpent() {
  const a = isoDate(weekStart()), b = isoDate(addDays(weekStart(), 6));
  const tk = trackedKeys(); return S.expenses.filter(e => e.date >= a && e.date <= b && !tk.has(e.track)).reduce((s, e) => s + e.amount, 0);
}
function setStatus(it, st, date) {
  const was = it.status;
  if (was === 'pagado' && st !== 'pagado') {
    if (it.applied && it.debtId) { const d = debt(it.debtId); if (d) d.saldo += it.applied; }
    it.applied = 0; it.paidDate = null;
    S.smoves = (S.smoves || []).filter(x => x.itemId !== it.id);
  }
  if (st === 'pagado' && was !== 'pagado') {
    it.paidDate = date || todayISO();
    if (it.debtId) { const d = debt(it.debtId); if (d) { const a = Math.min(amt(it), d.saldo); d.saldo -= a; it.applied = a; } }
    if (it.fund) (S.smoves = S.smoves || []).push({ id: uid(), date: it.paidDate, amount: -amt(it), note: it.concept, goalId: it.fund, itemId: it.id });
    if (it.kind === 'ahorro') { const cg = (it.goalId && (S.sgoals || []).find(g => g.id === it.goalId)) || (S.sgoals || []).find(g => g.colchon); (S.smoves = S.smoves || []).push({ id: uid(), date: it.paidDate, amount: amt(it), note: it.concept, goalId: cg ? cg.id : null, itemId: it.id }); }
  }
  it.status = st;
}
function syncRecurring(fromKey, only) {
  const from = S.months[fromKey]; if (!from) return 0;
  const recs = from.items.filter(i => (!only || i === only) && i.recurring && !i.wishId && !i.fund && i.status !== 'noaplica');
  let added = 0;
  monthKeys().filter(k => k > fromKey && !S.months[k].closed).forEach(k => {
    const m = S.months[k];
    recs.forEach(i => {
      const nm = i.concept.trim().toLowerCase();
      if (m.items.some(x => x.concept.trim().toLowerCase() === nm || x.concept.replace(/\s*\(atraso\)$/, '').trim().toLowerCase() === nm)) return;
      m.items.push(Object.assign({}, i, { id: uid(), status: 'pendiente', paidDate: null, applied: 0 })); added++;
    });
  });
  return added;
}
function makeNext(fromKey, withCarry) {
  const from = S.months[fromKey], nk = nextKey(fromKey);
  if (S.months[nk]) return S.months[nk];
  const items = from.items.filter(i => i.recurring).map(i => Object.assign({}, i, { id: uid(), status: 'pendiente', paidDate: null, applied: 0 }));
  S.months[nk] = { key: nk, incomeUsd: from.incomeUsd, income: from.income || 0, cobrado: false, cobradoFecha: null, closed: false, items };
  return S.months[nk];
}
function snapshot(m) {
  const byCat = {}; expOf(m.key).forEach(e => byCat[e.cat] = (byCat[e.cat] || 0) + e.amount);
  return { income: inc(m), planned: planTotal(m), paid: paidTotal(m), libre: libre(m), spentFree: spentFree(m.key), spentAll: spentAll(m.key), track: trackItems(m).map(i => ({ concept: i.concept, budget: amt(i), spent: spentTrack(m.key, i.trackKey) })), byCat, available: disponible(m),
    saved: sumI(m.items.filter(i => i.kind === 'ahorro' && i.status === 'pagado')), debts: S.debts.map(d => ({ name: d.name, saldo: d.saldo })), closedAt: todayISO() };
}

/* ---------- categorías editables ---------- */
const cats = () => (Array.isArray(S.settings.cats) && S.settings.cats.length) ? S.settings.cats : CATS_DEF;
const catsFn = cats;

/* ---------- deseos (regla de los 30 días) ---------- */
const wishDays = w => Math.max(0, Math.floor((new Date(todayISO()) - new Date(w.added)) / 864e5));
const wishLeft = w => Math.max(0, WAIT - wishDays(w));
const wishReady = w => w.status === 'espera' && wishLeft(w) === 0;
const wishItem = w => { if (!w.itemId) return null; for (const m of Object.values(S.months)) { const i = m.items.find(x => x.id === w.itemId); if (i) return { m, i }; } return null; };
function syncWishes() {
  let ch = false;
  (S.wishes || []).forEach(w => {
    if (w.status !== 'planeado' && w.status !== 'comprado') return;
    const f = wishItem(w);
    if (!f || f.i.status === 'noaplica') { w.status = 'espera'; w.itemId = null; w.monthKey = null; ch = true; return; }
    if (f.i.status === 'pagado' && w.status !== 'comprado') { w.status = 'comprado'; w.boughtDate = f.i.paidDate || todayISO(); w.monthKey = f.m.key; ch = true; }
    else if (f.i.status !== 'pagado' && w.status === 'comprado') { w.status = 'planeado'; w.boughtDate = null; w.monthKey = f.m.key; ch = true; }
    else if (w.monthKey !== f.m.key) { w.monthKey = f.m.key; ch = true; }
  });
  if (ch) save();
}

/* ---------- interfaz base ---------- */
let view = { tab: 'hoy', sub: null, month: null, lmonth: null, hmonth: null, amonth: null };
function toast(t) { const e = $('#toast'); e.textContent = t; e.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => e.classList.remove('on'), 2200); }
function closeSheet() { const o = $('#sheet'); if (o) o.remove(); }
function sheet(title, body, handlers = {}) {
  closeSheet();
  const o = document.createElement('div'); o.id = 'sheet'; o.className = 'ov';
  o.innerHTML = `<div class="panel"><div class="ph"><b>${title}</b><button class="x" data-sa="close">✕</button></div><div class="pb">${body}</div></div>`;
  o.addEventListener('click', e => {
    if (e.target === o) return closeSheet();
    const b = e.target.closest('[data-sa]'); if (!b) return;
    const a = b.dataset.sa; if (a === 'close') return closeSheet();
    if (handlers[a]) handlers[a](b, o);
  });
  document.body.appendChild(o); return o;
}
const val = (o, n) => (o.querySelector('[name=' + n + ']') || {}).value;
const chkv = (o, n) => !!(o.querySelector('[name=' + n + ']') || {}).checked;
function ask(text, okLabel, fn, danger) {
  sheet('Confirmar', `<p style="line-height:1.45">${text}</p><button class="btn ${danger ? 'd' : ''}" data-sa="ok">${okLabel}</button><button class="btn s" data-sa="close">Cancelar</button>`, { ok: () => { closeSheet(); fn(); } });
}
function pillFor(m, it) {
  if (it.status === 'pagado') return '<span class="pill ok">Pagado</span>';
  if (it.status === 'noaplica') return '<span class="pill na">No aplica</span>';
  if (it.status === 'atrasado') return '<span class="pill late">Atrasado</span>';
  const d = dueDate(m.key, it);
  if (d && daysTo(d) < 0) return '<span class="pill late">Vencido</span>';
  return '<span class="pill pen">Pendiente</span>';
}
const dueTxt = (m, it) => dueTxt0(m, it) + (it.fund ? ' · del fondo Deseos' : '');
function dueTxt0(m, it) {
  if (!it.due) return it.status === 'atrasado' ? 'vencido' : 'sin fecha';
  const d = dueDate(m.key, it), n = daysTo(d);
  let t = 'día ' + it.due;
  if (it.status !== 'pagado' && it.status !== 'noaplica') t += n === 0 ? ' · hoy' : n === 1 ? ' · mañana' : n > 1 && n <= 10 ? ' · en ' + n + ' días' : n < 0 ? ' · hace ' + (-n) + ' d' : '';
  return t;
}
const chips = (keys, sel, act, fmt = monthShort) => `<div class="chips">${keys.map(k => `<button class="${k === sel ? 'on' : ''}" data-act="${act}" data-k="${k}">${fmt(k)}</button>`).join('')}</div>`;
function selMonth(prop = 'month') {
  const ks = monthKeys(); if (!ks.length) return null;
  if (view[prop] && S.months[view[prop]]) return view[prop];
  return curKey();
}

/* ---------- ahorro, extras, comentarios y piezas del tema ---------- */
const extraTotal = k => (S.extras || []).filter(e => e.date.startsWith(k)).reduce((a, e) => a + (e.usd ? Math.round(e.usd * rate()) : (+e.amount || 0)), 0);
const savedTotal = () => (S.smoves || []).reduce((a, x) => a + x.amount, 0);
const savedIn = k => (S.smoves || []).filter(x => x.date.startsWith(k) && x.amount > 0 && !x.transfer).reduce((a, x) => a + x.amount, 0);
const goalSaved = id => (S.smoves || []).filter(x => x.goalId === id).reduce((a, x) => a + x.amount, 0);
function migrate13() {
  if ((S.mig || 0) >= 13) return;
  ['extras', 'smoves', 'sgoals', 'notes'].forEach(k => { if (!Array.isArray(S[k])) S[k] = []; });
  const all = []; Object.values(S.months || {}).forEach(m => m.items.forEach(i => { if (i.kind === 'ahorro') all.push(i); }));
  if (all.length && !S.sgoals.some(g => g.colchon)) S.sgoals.push({ id: 'colchon', name: 'Colchón', target: all.filter(i => i.status !== 'noaplica').reduce((a, i) => a + amt(i), 0), colchon: true });
  all.forEach(i => { if (i.status === 'pagado' && !S.smoves.some(x => x.itemId === i.id)) S.smoves.push({ id: uid(), date: i.paidDate || todayISO(), amount: amt(i), note: i.concept, goalId: S.sgoals.some(g => g.id === 'colchon') ? 'colchon' : null, itemId: i.id }); });
  S.mig = 13; save();
}
function migrate() {
  migrate13();
  if (!Array.isArray(S.wishes)) S.wishes = [];
  if (!Array.isArray(S.sched)) S.sched = [];
  if ((S.mig || 0) >= 14) return migrate15();
  const keys = {};
  Object.values(S.months || {}).forEach(m => m.items.forEach(i => { if (i.kind === 'gasto' && !i.trackKey) { const n = i.concept.replace(/\s*\(.*\)\s*$/, '').trim().toLowerCase(); i.trackKey = keys[n] || (keys[n] = 'k' + uid()); } }));
  S.mig = 14; save();
  migrate15();
}
function migrate15() {
  if ((S.mig || 0) >= 15) return;
  if (!Array.isArray(S.sgoals)) S.sgoals = [];
  if (!S.sgoals.some(g => g.id === 'carro')) S.sgoals.push({ id: 'carro', name: 'Carro', target: 0 });
  if (!S.sgoals.some(g => g.id === 'deseos')) S.sgoals.push({ id: 'deseos', name: 'Deseos', target: 0 });
  S.mig = 15; save();
}
function budgetsCard(k) {
  const m = S.months[k], its = trackItems(m).filter(i => amt(i) > 0); if (!its.length) return '';
  return `<div class="card"><h3>Presupuestos de ${monthName(k).split(' ')[0].toLowerCase()} <small>toca + para anotar</small></h3>${its.map(i => { const sp = spentTrack(k, i.trackKey), b = amt(i), left = b - sp; return `<div class="row"><div class="mid"><div class="t">${esc(i.concept)}</div><small>Gastado ${money(sp)} de ${money(b)}</small><div class="bar thin"><i class="${sp > b ? 'w' : ''}" style="width:${Math.min(100, sp / b * 100)}%"></i></div></div><div class="r"><b class="${left < 0 ? 'rd' : 'g'}">${left < 0 ? 'Te pasaste ' + money(-left) : 'Queda ' + money(left)}</b><button class="btn s sm" data-act="expNew" data-track="${i.trackKey}" style="margin-top:5px">+ Anotar</button></div></div>`; }).join('')}</div>`;
}
function ball(size = 24, gray = false) {
  const f = gray ? 'var(--dg)' : '#E8702A', k = gray ? 'var(--dg2)' : '#3a1d0c';
  return `<svg class="ball" width="${size}" height="${size}" viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="28.5" fill="${f}" stroke="${k}" stroke-width="2.4"/><g fill="none" stroke="${k}" stroke-width="2.2" stroke-linecap="round"><path d="M32 3.5V60.5M3.5 32H60.5"/><path d="M11 10Q27 32 11 54M53 10Q37 32 53 54"/></g>${gray ? '' : '<path d="M17 21Q21 14 29 11" fill="none" stroke="#FFB680" stroke-width="2.6" stroke-linecap="round" opacity=".75"/>'}</svg>`;
}
function ballRow(done, total) {
  const n = Math.min(total, 20); let h = '';
  for (let i = 0; i < n; i++) h += ball(26, i >= Math.round(done / total * n));
  return `<div class="ballrow">${h}</div>`;
}
function fouls(sp, wk) {
  const n = wk > 0 ? Math.min(5, Math.floor(sp * 5 / wk)) : 0; let h = '';
  for (let i = 0; i < 5; i++) h += `<span class="foul ${i < n ? 'on' : ''}"></span>`;
  return `<div class="fouls"><span>Faltas</span>${h}<em>${n} de 5${n >= 5 ? ' · expulsado' : ''}</em></div>`;
}
function debtQuarters() {
  const ds = S.debts.filter(d => d.original > 0); if (!ds.length) return '';
  const orig = ds.reduce((a, d) => a + d.original, 0), paid = ds.reduce((a, d) => a + Math.max(0, d.original - d.saldo), 0), p = Math.max(0, Math.min(1, paid / orig));
  const q = [0, 1, 2, 3].map(i => Math.max(0, Math.min(1, p * 4 - i))), cur = p >= 1 ? 4 : Math.floor(p * 4) + 1;
  return `<div class="card"><h3>Marcador de deudas <small>${anyEst() ? 'aprox.' : ''}</small></h3><div style="display:flex;justify-content:space-between;align-items:baseline"><span>${p >= 1 ? '¡Campeonato ganado!' : 'Vas en el ' + cur + '.º cuarto'}</span><b class="big">${Math.round(p * 100)}%</b></div><div class="qtr">${q.map((f, i) => `<div><i style="width:${f * 100}%"></i><b>${i + 1}</b></div>`).join('')}</div><div class="note">Pagado ${money(paid)} de ${money(orig)} originales.</div></div>`;
}

function weekSpentRange(a, b) { const tk = trackedKeys(); return S.expenses.filter(e => e.date >= a && e.date <= b && !tk.has(e.track)).reduce((t, e) => t + e.amount, 0); }
function streakInfo() {
  const lim = +S.settings.weekly || 0; if (!lim) return null;
  const starts = [...S.expenses.map(e => e.date), ...monthKeys().map(k => k + '-01')].sort(); if (!starts.length) return null;
  const [y, m, d] = starts[0].split('-').map(Number), last = addDays(weekStart(), -7); let run = 0, best = 0, n = 0;
  for (let w = weekStart(new Date(y, m - 1, d)); w <= last; w = addDays(w, 7)) { n++; if (weekSpentRange(isoDate(w), isoDate(addDays(w, 6))) <= lim) { run++; best = Math.max(best, run); } else run = 0; }
  return n ? { cur: run, best, n } : null;
}
function streakLine() {
  const st = streakInfo(); if (!st) return '';
  return `<div class="note" style="margin-top:8px">🔥 Racha: <b>${st.cur}</b> semana${st.cur === 1 ? '' : 's'} seguida${st.cur === 1 ? '' : 's'} bajo el límite · mejor ${st.best}</div>${st.cur ? ballRow(Math.min(st.cur, 10), 10) : ''}`;
}

/* ---------- tema ---------- */
function applyTheme() {
  document.documentElement.style.setProperty('--gap', S.settings.gap === false ? '0px' : '56px');
  const t = S.settings.theme || 'auto', r = document.documentElement;
  if (t === 'auto') { if (r.dataset.mine) { r.removeAttribute('data-theme'); delete r.dataset.mine; } } else { r.dataset.theme = t; r.dataset.mine = '1'; }
  const dark = t === 'dark' || (t === 'auto' && window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches);
  const pl = PALS[S.settings.pal] ? S.settings.pal : 'bulls';
  if (pl === 'bulls') r.removeAttribute('data-pal'); else r.setAttribute('data-pal', pl);
  let m = document.querySelector('meta[name=theme-color]'); if (m) m.content = dark ? PALS[pl][4] : PALS[pl][3];
}
if (window.matchMedia) matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyTheme);

/* ---------- vista: HOY ---------- */
function vHoy() {
  const k = curKey(), m = k && S.months[k];
  if (!m) return { title: 'Hoy', body: `<div class="card"><h3>Bienvenido</h3><p style="line-height:1.5">La app está vacía. Importa tus datos iniciales (el archivo <b>datos-iniciales.json</b>) o empieza desde cero.</p><button class="btn" data-act="importPick">Importar datos iniciales</button><button class="btn s" data-act="startEmpty">Empezar vacío</button></div>` };
  let h = '';
  const confirmN = S.debts.filter(d => d.est).length;
  const bk = S.settings.lastBackup, bd = bk ? Math.floor((Date.now() - new Date(bk)) / 864e5) : 999;
  if (bd >= 7) h += `<div class="ban c-yl"><span>${bk ? 'Último respaldo hace ' + bd + ' días.' : 'Aún no has hecho un respaldo.'}</span><button data-act="backupNow">Respaldar</button></div>`;
  if (confirmN) h += `<div class="ban c-hd"><span>${confirmN} dato${confirmN > 1 ? 's' : ''} por confirmar (saldos de deudas).</span><button data-act="go" data-sub="deudas">Ver</button></div>`;
  const readyW = (S.wishes || []).filter(wishReady).length;
  if (readyW) h += `<div class="ban c-gr"><span>🎁 ${readyW} deseo${readyW > 1 ? 's' : ''} cumplió${readyW > 1 ? 'eron' : ''} los 30 días. Decide si lo planeas.</span><button data-act="go" data-sub="deseos">Ver</button></div>`;
  const ws = isoDate(weekStart());
  if (!S.checkins.some(c => c.week === ws)) h += `<div class="ban c-or"><span>Check-in de la semana: ¿cómo vas con el efectivo?</span><button data-act="checkin">Responder</button></div>`;
  // cobro
  h += `<div class="card"><h3>Cobro de ${monthName(k)} <small>día ${S.settings.payday}</small></h3>` +
    (m.cobrado ? `<div class="row"><div class="mid"><div class="t g">Cobrado el ${fdate(m.cobradoFecha)}</div><small>${money(inc(m))}</small></div><button class="btn s sm" data-act="cobro" data-k="${k}">Ver regla</button></div>`
      : `<div class="row"><div class="mid"><div class="t">Aún no has cobrado</div><small>Al cobrar, toca el botón y te digo qué apartar</small></div><button class="btn sm" data-act="cobro" data-k="${k}">Ya cobré</button></div>`) + `</div>`;
  // vencimientos
  const list = [];
  Object.keys(S.months).sort().forEach(mk => { const mm = S.months[mk]; if (mm.closed) return; mm.items.forEach(it => {
    if (it.status === 'pagado' || it.status === 'noaplica' || amt(it) <= 0) return;
    if (it.kind !== 'pago') return;
    const d = dueDate(mk, it); const n = d ? daysTo(d) : null;
    if (it.status === 'atrasado' || (n != null && n <= 10)) list.push({ mm, it, n: n == null ? -999 : n });
  }); });
  list.sort((a, b) => a.n - b.n);
  h += `<div class="card"><h3>Pagos próximos y atrasados <small>10 días</small></h3>` + (list.length ? list.map(({ mm, it, n }) => `
    <div class="row"><span class="chk" data-act="toggle" data-m="${mm.key}" data-i="${it.id}"></span>
    <div class="mid tap" data-act="itemEdit" data-m="${mm.key}" data-i="${it.id}"><div class="t">${esc(it.concept)}</div><small>${dueTxt(mm, it)}${mm.key !== k ? ' · ' + monthShort(mm.key) : ''}</small></div>
    <div class="r"><b>${money(amt(it))}</b>${pillFor(mm, it)}</div></div>`).join('') : `<div class="empty">Nada pendiente en los próximos 10 días.</div>`) + `</div>`;
  h += schedCard();
  // efectivo semanal
  const wk = +S.settings.weekly || 0, sp = weekSpent(), pc = wk ? Math.min(100, sp / wk * 100) : 0;
  h += `<div class="card"><h3>Efectivo de esta semana <small>lun – dom</small></h3>
    ${wk ? `<div style="display:flex;justify-content:space-between;font-size:13px"><span>Gastado ${money(sp)}</span><span>Límite ${money(wk)}</span></div><div class="bar"><i class="${sp > wk ? 'w' : ''}" style="width:${pc}%;${sp > wk ? 'background:#e57a4a' : ''}"></i></div>
    <div class="big ${sp > wk ? 'rd' : 'g'}" style="margin-top:8px">${sp > wk ? 'Expulsado: te pasaste ' + money(sp - wk) : 'Queda ' + money(wk - sp)}</div>${fouls(sp, wk)}${streakLine()}` : `<div class="empty">Define un límite semanal en Ajustes.</div>`}
    <div class="two"><button class="btn s" data-act="expNew">+ Anotar gasto</button><button class="btn s" data-act="extraNew">+ Ingreso extra</button></div></div>`;
  h += budgetsCard(k);
  // libre del mes
  const gs = spentFree(k), dsp = disponible(m);
  h += `<div class="card"><h3>Libres de ${monthName(k)}</h3><div style="display:flex;justify-content:space-between;font-size:13px"><span>Gastado ${money(gs)}</span><span>Disponible ${money(dsp)}</span></div>
    <div class="bar"><i class="${gs > dsp ? 'w' : ''}" style="width:${dsp > 0 ? Math.min(100, gs / dsp * 100) : 100}%"></i></div>
    <div class="big ${dsp - gs < 0 ? 'rd' : 'g'}" style="margin-top:8px">Queda ${money(dsp - gs)}</div>${overTotal(k) ? `<div class="note">Incluye ${money(overTotal(k))} que te pasaste en presupuestos.</div>` : ''}</div>`;
  h += notesCard();
  const d = new Date();
  return { title: 'Hoy', sub: (t => t.charAt(0).toUpperCase() + t.slice(1))(d.toLocaleDateString('es-DO', { weekday: 'long', day: 'numeric', month: 'long' })), body: h };
}

/* ---------- vista: RESUMEN ---------- */
function vRes() {
  const ks = monthKeys(), k = curKey(), m = k && S.months[k];
  if (!m) return { title: 'Resumen', body: '<div class="empty">Sin datos todavía.</div>' };
  const star = anyEst() ? '*' : '';
  const colPl = ks.reduce((a, x) => a + sumI(S.months[x].items.filter(i => i.kind === 'ahorro' && i.status !== 'noaplica')), 0);
  const colPd = ks.reduce((a, x) => a + sumI(S.months[x].items.filter(i => i.kind === 'ahorro' && i.status === 'pagado')), 0);
  let h = `<div class="kpis">
   <div class="k c-or"><small>Saldo pendiente</small><div>${money(debtTotal())}${star}</div>${star ? '<em>incluye estimados</em>' : ''}</div>
   <div class="k c-gr"><small>Libre en ${monthName(k).split(' ')[0].toLowerCase()}</small><div class="${libre(m) < 0 ? 'neg' : ''}">${money(libre(m))}</div></div>
   <div class="k c-gr tap" data-act="tab" data-t="aho"><small>Colchón ahorrado</small><div>${money(savedTotal())}</div><em>plan ${n0(colPl)}</em></div>
   <div class="k c-yl tap" data-act="incEdit" data-m="${k}"><small>Ingreso mensual ✎</small><div>${money(inc(m))}</div><em>${m.incomeUsd ? 'US$ ' + n0(m.incomeUsd) + ' a ' + S.settings.rate : 'fijo en pesos'}${extraTotal(k) ? ' · extras ' + n0(extraTotal(k)) : ''}</em></div></div>
   <div class="card"><h3>🏆 Campeonato <small>mi meta</small></h3><div class="big">${esc(S.settings.meta)}</div><div class="note">Depende del saldo real de Credifeci y del prestamista.</div></div>${debtQuarters()}${debtChartCard()}
   <div class="card"><h3>Deudas</h3>${S.debts.map(d => `<div class="row tap" data-act="debtEdit" data-id="${d.id}"><div class="mid"><div class="t">${esc(d.name)}</div><small>${d.est ? 'Por confirmar' : 'Confirmado'}</small></div><div class="r"><b>${money(d.saldo)}${d.est ? '*' : ''}</b></div></div>`).join('') || '<div class="empty">Sin deudas registradas.</div>'}</div>
   <div class="card"><h3>Mes a mes <small>libre del plan</small></h3>${ks.map(x => { const mm = S.months[x], l = libre(mm); return `<div class="row"><div class="mid"><div class="t">${monthName(x)}${mm.closed ? ' · cerrado' : ''}</div></div><div class="r"><b class="${l < 0 ? 'rd' : l < 20000 ? 'rd' : ''}">${money(l)}</b>${l < 20000 && l >= 0 ? '<span class="pill pen">ajustado</span>' : ''}</div></div>`; }).join('')}</div>`;
  return { title: 'Resumen', sub: monthName(k), body: h };
}

/* ---------- gráfico de deudas y fecha estimada ---------- */
function debtProjection(extra = 0) {
  const spread = () => { let e = extra; ds.filter(d => d.s > 0).sort((a, b) => a.s - b.s).forEach(d => { const t = Math.min(e, d.s); d.s -= t; e -= t; }); };
  const ds = S.debts.map(d => ({ id: d.id, name: d.name, s: Math.max(0, d.saldo) }));
  const ks = monthKeys().filter(k => !S.months[k].closed);
  const pts = []; const tot = () => ds.reduce((a, d) => a + d.s, 0);
  ks.forEach(k => {
    S.months[k].items.forEach(it => {
      if (it.kind !== 'pago' || !it.debtId || it.status === 'pagado' || it.status === 'noaplica') return;
      const d = ds.find(x => x.id === it.debtId); if (d) d.s -= Math.min(amt(it), d.s);
    });
    if (extra > 0) spread();
    pts.push({ k, v: tot(), plan: true });
  });
  const lastK = ks.length ? ks[ks.length - 1] : monthKeys().slice(-1)[0];
  const rec = {};
  if (lastK) S.months[lastK].items.forEach(it => { if (it.kind === 'pago' && it.debtId && it.recurring && it.status !== 'noaplica') rec[it.debtId] = (rec[it.debtId] || 0) + amt(it); });
  let k = lastK, n = 0;
  while (k && tot() > 0 && n < 48) {
    if (!(extra > 0) && !ds.some(d => d.s > 0 && rec[d.id] > 0)) break;
    k = nextKey(k); n++;
    ds.forEach(d => { if (rec[d.id] > 0) d.s -= Math.min(rec[d.id], d.s); });
    if (extra > 0) spread();
    pts.push({ k, v: tot(), plan: false });
  }
  const left = ds.filter(d => d.s > 0);
  const free = tot() === 0 ? (pts.find(p => p.v === 0) || null) : null;
  return { pts, free, stuck: left, lastPlan: ks.length ? ks[ks.length - 1] : null };
}
function simCard(pr) {
  if (debtTotal() <= 0) return '';
  const mDiff = (a, b) => (+b.slice(0, 4) - +a.slice(0, 4)) * 12 + (+b.slice(5, 7) - +a.slice(5, 7));
  const amts = [2000, 5000, 10000]; if (view.simx > 0 && !amts.includes(view.simx)) amts.push(view.simx); amts.sort((a, b) => a - b);
  const rows = amts.map(x => { const r = debtProjection(x); const f = r.free ? r.free.k : null; return `<div class="row"><div class="mid"><div class="t">+ ${money(x)} al mes</div><small>${f ? (pr.free ? (mDiff(f, pr.free.k) > 0 ? mDiff(f, pr.free.k) + ' mes' + (mDiff(f, pr.free.k) > 1 ? 'es' : '') + ' antes' : 'igual que tu plan') : 'ahora sí hay fecha') : 'aún no alcanza a saldarlas'}</small></div><div class="r"><b>${f ? monthName(f) : '—'}</b></div></div>`; }).join('');
  return `<div style="margin-top:12px;border-top:1px solid var(--row);padding-top:10px"><div class="t" style="font-weight:700;font-size:13px">¿Y si pagas extra cada mes?</div><div class="note" style="margin-top:2px">El extra va primero a la deuda más chica (bola de nieve).</div>${rows}
   <div class="two" style="grid-template-columns:1fr auto;margin-top:8px"><input id="simx" inputmode="numeric" placeholder="Otro monto extra al mes" value="${view.simx || ''}"><button class="btn sm" data-act="simRun">Simular</button></div></div>`;
}

function debtChartCard() {
  if (!S.debts.length) return '';
  const hist = monthKeys().filter(k => S.months[k].closed && S.months[k].snapshot && (S.months[k].snapshot.debts || []).length)
    .map(k => ({ k, v: S.months[k].snapshot.debts.reduce((a, d) => a + (+d.saldo || 0), 0), past: true }));
  const pr = debtProjection(), now = debtTotal();
  const pts = [...hist, { k: 'hoy', v: now, now: true }, ...pr.pts];
  const W = 320, H = 130, L = 8, R = 8, mx = Math.max(1, ...pts.map(p => p.v)), step = pts.length > 1 ? (W - L - R) / (pts.length - 1) : 0;
  const X = i => L + i * step, Y = v => 6 + (1 - v / mx) * (H - 12);
  const iNow = hist.length;
  const line = (a, b) => pts.slice(a, b + 1).map((p, i) => (i ? 'L' : 'M') + X(a + i).toFixed(1) + ' ' + Y(p.v).toFixed(1)).join('');
  const lab = (p, i) => p.now ? 'Hoy' : monthShort(p.k);
  const every = Math.ceil(pts.length / 7);
  let sv = `<svg viewBox="0 0 ${W} ${H + 22}" width="100%" role="img" aria-label="Gráfico de reducción de deudas">`;
  sv += `<line x1="${L}" y1="${H - 6}" x2="${W - R}" y2="${H - 6}" style="stroke:var(--ln)"/>`;
  if (pts.length > 1) {
    sv += `<path d="${line(iNow, pts.length - 1)} L${X(pts.length - 1)} ${H - 6} L${X(iNow)} ${H - 6}Z" style="fill:var(--bar);opacity:.12"/>`;
    if (hist.length) sv += `<path d="${line(0, iNow)}" fill="none" style="stroke:var(--mu)" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>`;
    sv += `<path d="${line(iNow, pts.length - 1)}" fill="none" style="stroke:var(--ac)" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" ${hist.length ? '' : ''}/>`;
  }
  pts.forEach((p, i) => {
    sv += `<circle cx="${X(i).toFixed(1)}" cy="${Y(p.v).toFixed(1)}" r="${p.now ? 4.5 : 3}" style="fill:${p.now ? 'var(--ac)' : 'var(--card)'};stroke:var(--ac)" stroke-width="2"/>`;
    if (i % every === 0 || i === pts.length - 1 || p.now) sv += `<text x="${X(i).toFixed(1)}" y="${H + 14}" font-size="10" text-anchor="${i === 0 ? 'start' : i === pts.length - 1 ? 'end' : 'middle'}">${lab(p, i)}</text>`;
  });
  sv += '</svg>';
  let msg;
  if (now <= 0) msg = '<b class="g">¡Sin deudas! Campeonato ganado.</b>';
  else if (pr.free) msg = `Con tus pagos planeados quedarías <b class="g">libre de deudas en ${monthName(pr.free.k)}</b>.`;
  else if (pr.pts.length) {
    const last = pr.pts[pr.pts.length - 1];
    msg = `Con lo planeado, al cerrar <b>${monthName(last.k)}</b> te quedarían <b class="rd">${money(last.v)}</b>${pr.stuck.length ? ' en ' + pr.stuck.map(d => esc(d.name)).join(', ') : ''}. Agrega pagos recurrentes o extras a esa deuda para calcular la fecha.`;
  } else msg = 'Planifica los pagos de los próximos meses para estimar la fecha.';
  const ext = pr.pts.filter(p => !p.plan).length;
  return `<div class="card"><h3>Camino a cero <small>${anyEst() ? 'aprox.' : 'saldo total'}</small></h3>${sv}
   <div class="note" style="margin-top:4px">${hist.length ? '<span style="color:var(--mu)">━</span> cerrado &nbsp; ' : ''}<span style="color:var(--ac)">━</span> proyección con tu plan${ext ? ' (los últimos ' + ext + ' mes' + (ext > 1 ? 'es repiten' : ' repite') + ' tus pagos recurrentes)' : ''}</div>
   <div style="margin-top:10px;line-height:1.45">${msg}</div>${anyEst() ? '<div class="note">Hay saldos por confirmar, así que la fecha puede cambiar.</div>' : ''}${simCard(pr)}</div>`;
}

/* ---------- vista: PAGOS (presupuesto del mes) ---------- */
function trkLine(k, it) {
  if (!isTrk(it) || !it.trackKey || amt(it) <= 0) return '';
  const sp = spentTrack(k, it.trackKey), b = amt(it), left = b - sp;
  return `<small class="${left < 0 ? 'rd' : ''}">Gastado ${money(sp)} · ${left < 0 ? 'te pasaste ' + money(-left) : 'queda ' + money(left)}</small><div class="bar thin"><i class="${sp > b ? 'w' : ''}" style="width:${Math.min(100, sp / b * 100)}%"></i></div>`;
}
function vPag() {
  const ks = monthKeys(); if (!ks.length) return { title: 'Pagos', body: '<div class="empty">Sin meses todavía.</div>' };
  const k = selMonth('month'), m = S.months[k];
  const items = m.items.slice();
  const withDue = items.filter(i => i.due || i.status === 'atrasado').sort((a, b) => (a.due || 0) - (b.due || 0));
  const rest = items.filter(i => !(i.due || i.status === 'atrasado'));
  const row = it => `<div class="row">
    <span class="chk ${it.status === 'pagado' ? 'd' : ''}" data-act="toggle" data-m="${k}" data-i="${it.id}">${it.status === 'pagado' ? ball(19) : ''}</span>
    <div class="mid tap" data-act="itemEdit" data-m="${k}" data-i="${it.id}"><div class="t" style="${it.status === 'noaplica' ? 'opacity:.5' : ''}">${esc(it.concept)}</div><small>${dueTxt(m, it)}${it.usd ? ' · US$ ' + it.usd : ''}</small>${trkLine(k, it)}</div>
    <div class="r tap" data-act="itemEdit" data-m="${k}" data-i="${it.id}"><b>${money(amt(it))}</b>${pillFor(m, it)}</div></div>`;
  const paid = paidTotal(m), tot = planTotal(m);
  let h = chips(ks, k, 'setMonth') + `<div class="card"><div class="two"><div class="tap" data-act="incEdit" data-m="${k}"><small class="mu">Ingreso ✎</small><div class="big">${money(inc(m))}</div></div><div><small class="mu">Libre del plan</small><div class="big ${libre(m) < 0 ? 'rd' : 'g'}">${money(libre(m))}</div></div></div>
   <div style="display:flex;justify-content:space-between;font-size:13px;margin-top:10px"><span>Pagado ${money(paid)}</span><span>Plan ${money(tot)}</span></div><div class="bar"><i style="width:${tot ? Math.min(100, paid / tot * 100) : 0}%"></i></div>
   ${m.closed ? '<div class="note">Mes cerrado. Puedes ver el detalle en Más → Historial.</div>' : ''}</div>`;
  h += extraCard(k);
  h += `<div class="card"><h3>Con fecha de pago</h3>${withDue.map(row).join('') || '<div class="empty">Ninguno</div>'}</div>`;
  h += `<div class="card"><h3>Presupuesto sin fecha</h3>${rest.map(row).join('') || '<div class="empty">Ninguno</div>'}</div>`;
  h += `<button class="btn s" data-act="itemNew" data-m="${k}">+ Agregar concepto</button>`;
  if (!m.closed) h += `<button class="btn" data-act="closeMonth" data-m="${k}">Final del cuarto: cerrar ${monthName(k).split(' ')[0].toLowerCase()}</button>`;
  h += `<button class="btn s" data-act="planMonth">+ Planificar mes siguiente</button>`;
  if (m.items.some(i => i.recurring)) h += `<button class="btn s" data-act="syncRec" data-m="${k}">Copiar conceptos repetidos a los meses siguientes</button><div class="note">Agrega a los meses que ya existen los conceptos marcados "Repetir cada mes" que les falten. No cambia los que ya tienen.</div>`;
  return { title: 'Pagos', sub: 'Toca el cuadro para marcar pagado', body: h };
}

/* ---------- vista: LIBRES ---------- */
function vLib() {
  const ks = monthKeys(); if (!ks.length) return { title: 'Gastos libres', body: '<div class="empty">Sin meses todavía.</div>' };
  const k = selMonth('lmonth'), m = S.months[k], dsp = disponible(m), gs = spentFree(k), gsAll = spentAll(k);
  const ex = expOf(k).sort((a, b) => b.date.localeCompare(a.date));
  const byCat = {}; ex.forEach(e => byCat[e.cat] = (byCat[e.cat] || 0) + e.amount);
  const wk = +S.settings.weekly || 0, sp = weekSpent();
  let h = chips(ks, k, 'setLMonth') + `<div class="card"><h3>Disponible en el mes</h3>
   <div style="display:flex;justify-content:space-between;font-size:13px"><span>Gastado ${money(gs)}</span><span>de ${money(dsp)}</span></div>
   <div class="bar"><i style="width:${dsp > 0 ? Math.min(100, gs / dsp * 100) : 100}%;${gs > dsp ? 'background:#e57a4a' : ''}"></i></div>
   <div class="big ${dsp - gs < 0 ? 'rd' : 'g'}" style="margin-top:8px">Queda ${money(dsp - gs)}</div>
   <div class="note">Libre del plan ${money(libre(m))} + imprevistos ${money(impr(m))}${overTotal(k) ? '. Incluye ' + money(overTotal(k)) + ' que te pasaste en presupuestos' : ''}</div></div>`;
  h += budgetsCard(k);
  if (wk) h += `<div class="card"><h3>Esta semana <small>límite ${money(wk)}</small></h3><div class="bar"><i style="width:${Math.min(100, sp / wk * 100)}%;${sp > wk ? 'background:#e57a4a' : ''}"></i></div><div class="${sp > wk ? 'rd' : 'g'}" style="margin-top:6px;font-weight:700">${sp > wk ? 'Te pasaste ' + money(sp - wk) : 'Quedan ' + money(wk - sp)}</div>${fouls(sp, wk)}</div>`;
  const cats = Object.keys(byCat).sort((a, b) => byCat[b] - byCat[a]);
  if (cats.length) h += `<div class="card"><h3>Por categoría</h3>${cats.map(c => `<div class="row"><div class="mid"><div class="t">${esc(c)}</div><div class="bar" style="margin-top:4px"><i style="width:${gsAll ? byCat[c] / gsAll * 100 : 0}%"></i></div></div><div class="r"><b>${money(byCat[c])}</b></div></div>`).join('')}</div>`;
  const L = libList(k), fc = Array.from(new Set([...catsFn(), ...ex.map(e => e.cat)]));
  h += `<div class="card"><h3>Movimientos <small id="lcount">${L.n}</small></h3><input id="lq" placeholder="Buscar por descripción o comentario" value="${esc(view.lq || '')}"><div class="two" style="grid-template-columns:1.4fr 1fr 1fr;margin-top:8px"><select id="lcat"><option value="">Todas</option>${fc.map(c => `<option ${view.lcat === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select><input id="lmin" inputmode="numeric" placeholder="Mín" value="${esc(view.lmin || '')}"><input id="lmax" inputmode="numeric" placeholder="Máx" value="${esc(view.lmax || '')}"></div><div id="lmov" style="margin-top:6px">${L.html}</div></div>`;
  h += `<button class="fab" data-act="expNew" aria-label="Anotar gasto">+</button>`;
  return { title: 'Gastos libres', sub: monthName(k), body: h };
}

function libList(k) {
  const q = (view.lq || '').trim().toLowerCase(), mn = num(view.lmin), mx = num(view.lmax);
  const ex = expOf(k).sort((a, b) => b.date.localeCompare(a.date)).filter(e => (!q || ((e.desc || '') + ' ' + (e.note || '') + ' ' + e.cat).toLowerCase().includes(q)) && (!view.lcat || e.cat === view.lcat) && (!mn || e.amount >= mn) && (!mx || e.amount <= mx));
  const filt = q || view.lcat || mn || mx;
  return { n: ex.length, html: ex.map(e => `<div class="row tap" data-act="expEdit" data-id="${e.id}"><div class="mid"><div class="t">${esc(e.desc || e.cat)}</div><small>${fdate(e.date)} · ${esc(e.cat)}${e.track && trackName(e.track) ? ' · de ' + esc(trackName(e.track)) : ''}</small>${e.note ? '<small style="white-space:pre-wrap">💬 ' + esc(e.note) + '</small>' : ''}</div><div class="r"><b>${money(e.amount)}</b></div></div>`).join('') || `<div class="empty">${filt ? 'Nada coincide con tu búsqueda.' : 'Aún no hay gastos anotados este mes.'}</div>` };
}
function libRefresh() { const k = selMonth('lmonth'), L = libList(k); const m = $('#lmov'); if (m) m.innerHTML = L.html; const c = $('#lcount'); if (c) c.textContent = L.n; }
document.addEventListener('input', e => { const t = e.target; if (t && t.id && ['lq', 'lmin', 'lmax'].includes(t.id)) { view[t.id] = t.value; libRefresh(); } });
document.addEventListener('change', e => { if (e.target && e.target.id === 'lcat') { view.lcat = e.target.value; libRefresh(); } });

/* ---------- vista: AHORRO ---------- */
function vAho() {
  const k = curKey(), m = k && S.months[k], tot = savedTotal(), plan = m ? sumI(act(m).filter(i => i.kind === 'ahorro')) : 0, did = m ? savedIn(k) : 0;
  const goals = S.sgoals || [], inGoals = goals.reduce((a, g) => a + goalSaved(g.id), 0);
  let h = `<div class="card c-yl" style="text-align:center"><div class="bigball">${ball(70)}</div><small style="color:var(--ylt)">Llevas ahorrado</small><div class="big" style="font-size:30px">${money(tot)}</div>${(S.smoves || []).length ? '' : '<div class="note">Si ya tenías ahorro, anótalo como primer aporte con la nota "Saldo inicial".</div>'}</div>`;
  if (m) h += `<div class="card"><h3>Ahorro de ${monthName(k).split(' ')[0].toLowerCase()} <small>plan ${money(plan)}</small></h3><div style="display:flex;justify-content:space-between;font-size:13px"><span>Ahorrado ${money(did)}</span><span>${plan ? Math.min(100, Math.round(did / plan * 100)) + '%' : ''}</span></div><div class="bar"><i style="width:${plan ? Math.min(100, did / plan * 100) : 0}%"></i></div><div class="note">Los conceptos de tipo Ahorro que marcas como pagados en Pagos se suman aquí solos.${plan && did >= plan ? ' ¡Tiro libre! Cumpliste el plan del mes.' : ''}</div></div>`;
  h += `<div class="two"><button class="btn" data-act="saveIn" style="margin-top:0">+ Guardar ahorro</button><button class="btn s" data-act="saveOut" style="margin-top:0">− Sacar</button></div><button class="btn s" data-act="transfer" style="margin-top:8px">⇄ Mover entre metas</button>`;
  h += `<div class="card" style="margin-top:12px"><h3>Mis metas</h3>${goals.map(g => { const sv = goalSaved(g.id), p = g.target ? Math.max(0, Math.min(1, sv / g.target)) : 0; return `<div class="tap" data-act="goalEdit" data-id="${g.id}" style="padding:9px 0;border-bottom:1px solid var(--row)"><div style="display:flex;justify-content:space-between;gap:8px"><b>${esc(g.name)}${g.colchon ? ' <span class="pill conf">colchón</span>' : ''}</b><span class="mu">${money(sv)} / ${money(g.target)}</span></div>${ballRow(Math.round(p * 10), 10)}<div class="note" style="margin-top:4px">${!g.target ? 'Toca para poner cuánto necesitas' : Math.round(p * 100) + '%' + (g.target > sv ? ' · faltan ' + money(g.target - sv) : ' · ¡meta cumplida!')}</div>${goalHint(g, sv)}</div>`; }).join('') || '<div class="empty">Crea una meta (el colchón, un viaje, un fondo de emergencia…) y mira cómo se llenan tus balones.</div>'}${goals.length ? `<div class="note">Sin meta específica: ${money(tot - inGoals)}</div>` : ''}<button class="btn s" data-act="goalNew">+ Nueva meta</button></div>`;
  const mv = (S.smoves || []).slice().sort((a, b) => (b.date + b.id).localeCompare(a.date + a.id)).slice(0, 20);
  h += `<div class="card"><h3>Movimientos <small>${(S.smoves || []).length}</small></h3>${mv.map(x => { const g = goals.find(y => y.id === x.goalId); return `<div class="row tap" data-act="moveEdit" data-id="${x.id}"><div class="mid"><div class="t">${esc(x.note || (x.amount < 0 ? 'Retiro' : 'Ahorro'))}</div><small>${fdate(x.date)}${g ? ' · ' + esc(g.name) : ''}${x.itemId ? ' · desde Pagos' : ''}</small></div><div class="r"><b class="${x.amount < 0 ? 'rd' : 'g'}">${x.amount < 0 ? '−' : '+'}${money(Math.abs(x.amount))}</b></div></div>`; }).join('') || '<div class="empty">Aún no hay ahorros anotados.</div>'}</div>`;
  return { title: 'Ahorro', sub: 'Colchón y metas', body: h };
}

/* ---------- vista: DESEOS ---------- */
function vDes() {
  const W = (S.wishes || []).slice();
  const ready = W.filter(wishReady), wait = W.filter(w => w.status === 'espera' && !wishReady(w)).sort((a, b) => wishLeft(a) - wishLeft(b));
  const plan = W.filter(w => w.status === 'planeado'), done = W.filter(w => w.status === 'comprado').sort((a, b) => (b.boughtDate || '').localeCompare(a.boughtDate || '')).slice(0, 8);
  const totW = sumW(W.filter(w => w.status === 'espera' || w.status === 'planeado'));
  const card = (w, body) => `<div class="row tap" data-act="wishEdit" data-id="${w.id}"><div class="mid"><div class="t">${esc(w.name)}</div>${body}</div><div class="r"><b>${money(w.price)}</b></div></div>`;
  let h = `<div class="card c-yl" style="text-align:center"><small style="color:var(--ylt)">Pendiente por comprar</small><div class="big" style="font-size:26px">${money(totW)}</div><div class="note">Regla: cada deseo espera ${WAIT} días. Si después de eso lo sigues queriendo, lo planeas en un mes.</div></div>`;
  h += `<button class="btn" data-act="wishNew" style="margin:0 0 12px">+ Agregar deseo</button>`;
  if (ready.length) h += `<div class="card"><h3>Listos para decidir <small>${ready.length}</small></h3>${ready.map(w => `<div class="row"><div class="mid tap" data-act="wishEdit" data-id="${w.id}"><div class="t">${esc(w.name)}</div><small>Esperó ${wishDays(w)} días · ${money(w.price)}</small></div><button class="btn sm" data-act="wishPlan" data-id="${w.id}" style="margin:0;width:auto;padding:9px 12px">Planear</button></div>`).join('')}</div>`;
  if (wait.length) h += `<div class="card"><h3>En espera <small>${wait.length}</small></h3>${wait.map(w => card(w, `<small>Faltan ${wishLeft(w)} día${wishLeft(w) === 1 ? '' : 's'} para decidir</small><div class="bar thin"><i style="width:${wishDays(w) / WAIT * 100}%"></i></div><button class="btn s sm" data-act="wishPlan" data-id="${w.id}" style="margin-top:8px">Planear igual</button>`)).join('')}</div>`;
  if (plan.length) h += `<div class="card"><h3>Planeados <small>${plan.length}</small></h3>${plan.map(w => card(w, `<small>🎯 En ${w.monthKey ? monthName(w.monthKey) : 'un mes'} · se marca al pagar en Pagos</small>`)).join('')}</div>`;
  if (done.length) h += `<div class="card"><h3>Comprados</h3>${done.map(w => card(w, `<small>✓ ${fdate(w.boughtDate)}</small>`)).join('')}</div>`;
  if (!W.length) h += `<div class="empty">Anota aquí lo que se te antoje. En 30 días decides si de verdad lo quieres.</div>`;
  return { title: 'Deseos', back: 1, sub: 'Espera 30 días antes de comprar', body: h };
}
const sumW = a => a.reduce((s, w) => s + (+w.price || 0), 0);
function wishSheet(id) {
  const w = id ? S.wishes.find(x => x.id === id) : { id: uid(), name: '', price: 0, note: '', added: todayISO(), status: 'espera', _new: true };
  if (!w) return;
  const locked = w.status === 'planeado' || w.status === 'comprado';
  sheet(w._new ? 'Nuevo deseo' : 'Editar deseo', `<label>¿Qué quieres comprar?</label><input name="name" value="${esc(w.name)}" placeholder="Ej: zapatillas, audífonos">
   <label>Precio aproximado (RD$)</label><input name="price" inputmode="decimal" value="${w.price || ''}" ${locked ? 'readonly' : ''}>
   <label>Nota (opcional)</label><input name="note" value="${esc(w.note || '')}" placeholder="Tienda, enlace, modelo…">
   ${w.status === 'espera' && !w._new ? `<div class="note">${wishReady(w) ? 'Ya cumplió los ' + WAIT + ' días.' : 'Faltan ' + wishLeft(w) + ' días para poder planearlo.'}</div>` : ''}
   ${locked ? '<div class="note">El precio de un deseo planeado se cambia en su concepto de Pagos.</div>' : ''}
   <button class="btn" data-sa="save">Guardar</button>${w.status === 'espera' && !w._new ? `<button class="btn s" data-sa="plan">${wishReady(w) ? 'Planear' : 'Planear igual'}</button>` : ''}${w._new ? '' : '<button class="btn d" data-sa="del">Eliminar deseo</button>'}`, {
    plan: () => { closeSheet(); wishPlanSheet(w.id); },
    save: (b, o) => {
      const n = val(o, 'name').trim(); if (!n) return toast('Escribe qué quieres');
      const pr = num(val(o, 'price')); if (!locked && pr <= 0) return toast('Pon un precio aproximado');
      w.name = n; w.note = val(o, 'note').trim(); if (!locked) w.price = pr;
      if (w._new) { delete w._new; S.wishes.push(w); }
      save(); closeSheet(); render(); toast(w.status === 'espera' ? 'Guardado. Decides en ' + wishLeft(w) + ' días' : 'Guardado');
    },
    del: () => ask('¿Eliminar este deseo?' + (w.itemId ? ' También se quitará su concepto del mes si aún no está pagado.' : ''), 'Eliminar', () => {
      const f = wishItem(w); if (f && f.i.status !== 'pagado') f.m.items = f.m.items.filter(i => i !== f.i);
      S.wishes = S.wishes.filter(x => x !== w); save(); render();
    }, true)
  });
}
function wishPlanSheet(id) {
  const w = S.wishes.find(x => x.id === id); if (!w || w.status !== 'espera') return;
  const ready = wishReady(w);
  const ks = monthKeys().filter(k => !S.months[k].closed), last = monthKeys().slice(-1)[0], nk = last ? nextKey(last) : null;
  const opts = ks.map(k => ({ k, l: libre(S.months[k]) }));
  if (nk && !S.months[nk]) opts.push({ k: nk, l: libre(S.months[last]), nuevo: true });
  if (!opts.length) return toast('Primero crea un mes en Pagos');
  const cur = curKey();
  const sel = opts.find(o => o.k !== cur && !o.nuevo) || opts[0];
  const fg = (S.sgoals || []).find(g => g.id === 'deseos'), fb = fg ? goalSaved(fg.id) : 0;
  sheet('Planear: ' + esc(w.name), `<p style="line-height:1.45">${ready ? 'Pasaron ' + wishDays(w) + ' días y lo sigues queriendo. Elige de qué mes sale el dinero.' : 'Aún no cumple los ' + WAIT + ' días (faltan ' + wishLeft(w) + '). Puedes planearlo igual si ya lo decidiste.'}</p>
   <label>Mes</label><select name="mk" onchange="var o=this.selectedOptions[0],l=+o.dataset.l-${Math.round(w.price)};var e=document.getElementById('wpv');e.textContent='Libre del plan en ese mes: RD$ '+Math.round(+o.dataset.l).toLocaleString('en-US')+' → quedaría RD$ '+Math.round(l).toLocaleString('en-US');e.className='note '+(l<0?'rd':'g')">${opts.map(o => `<option value="${o.k}" data-l="${o.l}" ${o.k === sel.k ? 'selected' : ''}>${monthName(o.k)}${o.nuevo ? ' (se crea)' : ''}</option>`).join('')}</select>
   <div id="wpv" class="note ${sel.l - w.price < 0 ? 'rd' : 'g'}">Libre del plan en ese mes: ${money(sel.l)} → quedaría ${money(sel.l - w.price)}</div>
   <div id="wpf" class="note g" hidden>Sale del fondo Deseos: no resta de tus libres del mes.</div>
   <label>Monto a apartar RD$</label><input name="amount" inputmode="decimal" value="${Math.round(w.price)}">
   ${fg ? `<label class="sw"><input name="fund" type="checkbox" ${fb > 0 ? '' : 'disabled'} onchange="document.getElementById('wpv').hidden=this.checked;document.getElementById('wpf').hidden=!this.checked"> Pagar con el fondo Deseos (tienes ${money(fb)})</label>` : ''}
   <button class="btn" data-sa="ok">Planear en ese mes</button><button class="btn s" data-sa="close">Todavía no</button>`, {
    ok: (b, o) => {
      const a = num(val(o, 'amount')); if (a <= 0) return toast('Pon el monto');
      const useF = chkv(o, 'fund'); if (useF && a > fb) return toast('El fondo Deseos solo tiene ' + money(fb));
      let k = val(o, 'mk'); if (!S.months[k]) { const m0 = makeNext(last); k = m0.key; }
      const it = { id: uid(), concept: '🎁 ' + w.name, kind: 'gasto', amount: a, usd: null, due: null, debtId: null, recurring: false, status: 'pendiente', paidDate: null, applied: 0, notrack: true, wishId: w.id };
      if (useF) it.fund = 'deseos';
      S.months[k].items.push(it);
      w.price = a; w.status = 'planeado'; w.itemId = it.id; w.monthKey = k;
      view.month = k; save(); closeSheet(); render(); toast('Planeado en ' + monthName(k) + (useF ? ' con el fondo Deseos' : '') + '. Aparece en Pagos');
    }
  });
}

/* ---------- traspasos y metas con fecha ---------- */
function goalPlanMonthly(g) {
  const k = curKey(), m = k && S.months[k]; if (!m) return 0;
  const col = (S.sgoals || []).find(x => x.colchon);
  return sumI(act(m).filter(i => i.kind === 'ahorro' && ((i.goalId && i.goalId === g.id) || (!i.goalId && col && col.id === g.id))));
}
function goalHint(g, sv) {
  if (!g.target || !g.date || sv >= g.target) return '';
  const now = new Date(), d = new Date(g.date + 'T00:00:00');
  if (d < now) return '<div class="note rd">La fecha de esta meta ya pasó. Edítala para ponerle una nueva.</div>';
  const months = Math.max(1, Math.ceil((d - now) / (30.44 * 864e5))), need = Math.ceil((g.target - sv) / months), plan = goalPlanMonthly(g);
  return `<div class="note">🎯 Para ${monthName(g.date.slice(0, 7))}: aparta <b>${money(need)}</b> al mes. ${plan >= need ? '<span class="g">Tu plan lo cubre (' + money(plan) + ').</span>' : '<span class="rd">Tu plan aporta ' + money(plan) + ': faltan ' + money(need - plan) + ' al mes.</span>'}</div>`;
}
function transferSheet(fromId) {
  const gs = S.sgoals || []; if (gs.length < 2) return toast('Necesitas al menos dos metas');
  const from = gs.find(g => g.id === fromId) || gs[0], to0 = gs.find(g => g.id !== from.id);
  const opt = (g, sel) => `<option value="${g.id}" ${sel ? 'selected' : ''}>${esc(g.name)} (${money(goalSaved(g.id))})</option>`;
  sheet('Mover entre metas', `<label>Sacar de</label><select name="from">${gs.map(g => opt(g, g.id === from.id)).join('')}</select>
   <label>Pasar a</label><select name="to">${gs.map(g => opt(g, g.id === to0.id)).join('')}</select>
   <label>Monto RD$</label><input name="amount" inputmode="decimal" placeholder="0">
   <label>Fecha</label><input name="date" type="date" value="${todayISO()}">
   <div class="note">No cambia lo que llevas ahorrado en total: solo lo reparte distinto.</div>
   <button class="btn" data-sa="ok">Mover</button>`, {
    ok: (b, o) => {
      const f = gs.find(g => g.id === val(o, 'from')), t = gs.find(g => g.id === val(o, 'to')), a = num(val(o, 'amount'));
      if (!f || !t || f === t) return toast('Elige dos metas distintas');
      if (a <= 0) return toast('Pon el monto');
      if (a > goalSaved(f.id)) return toast(f.name + ' solo tiene ' + money(goalSaved(f.id)));
      const tid = uid(), d = val(o, 'date') || todayISO();
      (S.smoves = S.smoves || []).push({ id: uid(), date: d, amount: -a, note: 'Traspaso a ' + t.name, goalId: f.id, transfer: tid }, { id: uid(), date: d, amount: a, note: 'Traspaso desde ' + f.name, goalId: t.id, transfer: tid });
      save(); closeSheet(); render(); toast(money(a) + ' de ' + f.name + ' a ' + t.name);
    }
  });
}
function transferView(x) {
  const pair = S.smoves.filter(y => y.transfer === x.transfer);
  sheet('Traspaso', `<div class="row"><div class="mid"><div class="t">${esc(x.note)}</div><small>${fdate(x.date)}</small></div><div class="r"><b>${money(Math.abs(x.amount))}</b></div></div><div class="note">Al deshacerlo, el dinero vuelve a la meta de donde salió.</div><button class="btn d" data-sa="del">Deshacer traspaso</button>`, {
    del: () => { S.smoves = S.smoves.filter(y => y.transfer !== x.transfer); save(); closeSheet(); render(); toast('Traspaso deshecho'); }
  });
}

/* ---------- vista: MÁS ---------- */
function vMas() {
  const mi = (ic, bg, t, s, sub) => `<div class="row tap" data-act="go" data-sub="${sub}"><span class="ico" style="background:${bg}">${ic}</span><div class="mid"><div class="t">${t}</div><small>${s}</small></div><span class="mu">›</span></div>`;
  return { title: 'Más', body: `<div class="card menu">
   ${mi('💳', 'var(--or)', 'Deudas y notas', 'Saldos, confirmar datos, bitácora', 'deudas')}
   ${mi('🥧', 'var(--yl)', 'Gastos', '¿En qué se va tu dinero?', 'gastos')}
   ${mi('📅', 'var(--hd)', 'Historial', 'Meses cerrados y gráficos', 'hist')}
   ${mi('📝', 'var(--yl)', 'Check-ins semanales', S.checkins.length + ' registrados', 'checkins')}
   ${mi('💾', 'var(--gr)', 'Respaldo y datos', 'Exportar, importar, compartir', 'respaldo')}
   ${mi('⚙️', 'var(--gy)', 'Ajustes', 'Tasa, cobro, límite semanal, PIN', 'ajustes')}</div>
   <div class="note" style="text-align:center">Versión ${APP_VERSION}</div>` };
}
function vDeudas() {
  return { title: 'Deudas', back: 1, body: S.debts.map(d => `<div class="card tap" data-act="debtEdit" data-id="${d.id}"><div style="display:flex;justify-content:space-between;align-items:center"><b>${esc(d.name)}</b>${d.est ? '<span class="pill conf">Por confirmar</span>' : '<span class="pill ok">Confirmado</span>'}</div>
    <div class="big" style="margin:6px 0">${money(d.saldo)}${d.est ? '*' : ''}</div><div class="note">${esc(d.nota || '')}</div><div class="note">${d.notes.length} nota${d.notes.length === 1 ? '' : 's'} en la bitácora</div></div>`).join('') + `<button class="btn s" data-act="debtNew">+ Agregar deuda</button>` };
}
function barChart(rows) {
  if (!rows.length) return '<div class="empty">Aún no hay datos.</div>';
  const W = 320, H = 150, mx = Math.max(1, ...rows.flatMap(r => [r.a, r.b])), gw = (W - 20) / rows.length;
  let s = `<svg viewBox="0 0 ${W} ${H + 24}" width="100%">`;
  rows.forEach((r, i) => {
    const x = 10 + i * gw, bw = Math.min(26, gw / 2 - 4), ha = Math.max(1, r.a / mx * H), hb = Math.max(1, r.b / mx * H);
    s += `<rect x="${x + gw / 2 - bw - 1}" y="${H - ha}" width="${bw}" height="${ha}" rx="4" style="fill:var(--b1)"/><rect x="${x + gw / 2 + 1}" y="${H - hb}" width="${bw}" height="${hb}" rx="4" style="fill:var(--b2)"/>
    <text x="${x + gw / 2}" y="${H + 16}" font-size="11" text-anchor="middle">${r.l}</text>`;
  });
  return s + '</svg><div class="note"><span style="color:var(--b1)">■</span> Libre del plan &nbsp; <span style="color:var(--b2)">■</span> Gastado en libres</div>';
}
function vHist() {
  const ks = monthKeys(), closed = ks.filter(k => S.months[k].closed);
  let h = `<div class="card"><h3>Libre del plan vs. gastado</h3>${barChart(ks.map(k => ({ l: monthShort(k), a: Math.max(0, libre(S.months[k])), b: spentFree(k) })))}</div>`;
  h += `<button class="btn s" data-act="go" data-sub="gastos" style="margin:0 0 12px">🥧 Ver en qué gastas (gráfico circular)</button>`;
  h += `<div class="card"><h3>Meses cerrados</h3>${closed.map(k => { const s = S.months[k].snapshot || {}; return `<div class="row tap" data-act="histDetail" data-k="${k}"><div class="mid"><div class="t">${monthName(k)}</div><small>Pagado ${money(s.paid)} · Libres ${money(s.spentFree)}</small></div><div class="r"><b>${money((s.income || 0) - (s.paid || 0) - (s.spentFree || 0))}</b><small>sobrante real</small></div></div>`; }).join('') || '<div class="empty">Cuando cierres un mes aparecerá aquí.</div>'}</div>`;
  return { title: 'Historial', back: 1, body: h };
}
/* ---------- vista: GASTOS (circulares) ---------- */
const PAL = ['#CE1141', '#F2A900', '#2E86AB', '#5FA36A', '#8E5BD0', '#E8702A', '#7F8CA3', '#1B998B', '#B5838D'];
function donut(rows, label) {
  rows = rows.filter(r => r.v > 0).sort((a, b) => b.v - a.v);
  const total = rows.reduce((a, r) => a + r.v, 0);
  if (!rows.length) return '<div class="empty">Sin datos en este periodo.</div>';
  if (rows.length > 9) rows = [...rows.slice(0, 8), { l: 'Otras', v: rows.slice(8).reduce((a, r) => a + r.v, 0) }];
  const R = 52, C = 2 * Math.PI * R; let off = 0;
  const arcs = rows.map((r, i) => { const len = r.v / total * C, d = rows.length > 1 ? Math.max(0.5, len - 1.5) : len; const c = `<circle cx="70" cy="70" r="${R}" fill="none" stroke="${PAL[i % PAL.length]}" stroke-width="22" stroke-dasharray="${d.toFixed(2)} ${(C - d).toFixed(2)}" stroke-dashoffset="${(-off).toFixed(2)}" transform="rotate(-90 70 70)"/>`; off += len; return c; }).join('');
  return `<svg viewBox="0 0 140 140" width="170" height="170" style="display:block;margin:0 auto" role="img" aria-label="Gráfico circular: ${esc(label)}">${arcs}<text x="70" y="69" text-anchor="middle" font-size="15" font-weight="700" style="fill:var(--tx)">${n0(total)}</text><text x="70" y="85" text-anchor="middle" font-size="9.5">${esc(label)}</text></svg>
   <div style="margin-top:8px">${rows.map((r, i) => `<div class="row" style="padding:7px 0"><i style="flex:none;width:12px;height:12px;border-radius:4px;background:${PAL[i % PAL.length]}"></i><div class="mid"><div class="t" style="font-weight:600">${esc(r.l)}</div></div><div class="r"><b>${money(r.v)}</b><small>${Math.round(r.v / total * 100)}%</small></div></div>`).join('')}</div>`;
}
function vGastos() {
  const ks = monthKeys(), all = view.amonth === 'all', k = all ? 'all' : (ks.length ? selMonth('amonth') : null);
  const ex = all ? S.expenses.slice() : (k ? expOf(k) : []);
  const byCat = {}; ex.forEach(e => byCat[e.cat || 'Sin categoría'] = (byCat[e.cat || 'Sin categoría'] || 0) + e.amount);
  const byKind = {}; (all ? ks : (k ? [k] : [])).forEach(x => act(S.months[x]).forEach(i => byKind[i.kind] = (byKind[i.kind] || 0) + amt(i)));
  const top = ex.slice().sort((a, b) => b.amount - a.amount).slice(0, 5);
  let h = ks.length ? chips(['all', ...ks], k, 'setAMonth', x => x === 'all' ? 'Todo' : monthShort(x)) : '';
  h += `<div class="card"><h3>¿En qué gastas? <small>${all ? 'todos los meses' : k ? monthName(k) : ''}</small></h3>${donut(Object.keys(byCat).map(c => ({ l: c, v: byCat[c] })), 'RD$ anotados')}<div class="note">Incluye todo lo que anotas en Libres, también lo que descuentas de un presupuesto.</div></div>`;
  const prev = !all && k ? ks[ks.indexOf(k) - 1] : null;
  if (prev) {
    const pb = {}; expOf(prev).forEach(e => pb[e.cat || 'Sin categoría'] = (pb[e.cat || 'Sin categoría'] || 0) + e.amount);
    const tc = Object.values(byCat).reduce((a, v) => a + v, 0), tp = Object.values(pb).reduce((a, v) => a + v, 0);
    if (tp > 0 || tc > 0) {
      const pct = (a, b) => b > 0 ? Math.round((a - b) / b * 100) : null, fmtD = (a, b) => { const d = a - b, p = pct(a, b); return `<b class="${d > 0 ? 'rd' : 'g'}">${d > 0 ? '▲ +' : d < 0 ? '▼ −' : ''}${money(Math.abs(d)).replace('RD$ ', '')}${p != null ? ' (' + (p > 0 ? '+' : '') + p + '%)' : ''}</b>`; };
      const names = Array.from(new Set([...Object.keys(byCat), ...Object.keys(pb)])).sort((a, b) => Math.abs((byCat[b] || 0) - (pb[b] || 0)) - Math.abs((byCat[a] || 0) - (pb[a] || 0))).slice(0, 6);
      h += `<div class="card"><h3>Contra ${monthName(prev).split(' ')[0].toLowerCase()} <small>mes anterior</small></h3><div class="row"><div class="mid"><div class="t">Total anotado</div><small>${money(tc)} ahora · ${money(tp)} antes</small></div><div class="r">${fmtD(tc, tp)}</div></div>${names.map(c => `<div class="row"><div class="mid"><div class="t" style="font-weight:500">${esc(c)}</div><small>${money(byCat[c] || 0)} ahora · ${money(pb[c] || 0)} antes</small></div><div class="r">${fmtD(byCat[c] || 0, pb[c] || 0)}</div></div>`).join('')}</div>`;
    }
  }
  h += `<div class="card"><h3>¿A dónde va tu plan? <small>${all ? 'todos los meses' : k ? monthName(k) : ''}</small></h3>${donut(Object.keys(byKind).map(x => ({ l: KINDS[x] || x, v: byKind[x] })), 'RD$ planeados')}</div>`;
  if (top.length) h += `<div class="card"><h3>Los 5 gastos más grandes</h3>${top.map(e => `<div class="row tap" data-act="expEdit" data-id="${e.id}"><div class="mid"><div class="t">${esc(e.desc || e.cat)}</div><small>${fdate(e.date)} · ${esc(e.cat)}</small></div><div class="r"><b>${money(e.amount)}</b></div></div>`).join('')}</div>`;
  return { title: 'Gastos', back: 1, sub: all ? 'Todos los meses' : k ? monthName(k) : '', body: h };
}

function vCheckins() {
  return { title: 'Check-ins', back: 1, body: `<button class="btn" data-act="checkin" style="margin:0 0 12px">Hacer el check-in de esta semana</button>` + `<div class="card">${S.checkins.slice().sort((a, b) => b.week.localeCompare(a.week)).map(c => `<div class="row"><span class="pill ${c.mood === 'bien' ? 'ok' : c.mood === 'regular' ? 'pen' : 'late'}">${c.mood}</span><div class="mid"><div class="t">Semana del ${fdate(c.week)}</div><small>Gastado ${money(c.spent)} de ${money(c.limit)}${c.note ? ' · ' + esc(c.note) : ''}</small></div></div>`).join('') || '<div class="empty">Aún no hay check-ins.</div>'}</div>` };
}
function vRespaldo() {
  const bk = S.settings.lastBackup;
  return { title: 'Respaldo y datos', back: 1, body: `<div class="card"><h3>Estado</h3><div class="note" style="margin:0">Último respaldo: <b>${bk ? new Date(bk).toLocaleDateString('es-DO') : 'nunca'}</b>.<br>Tus datos viven solo en este teléfono. Si borras los datos del navegador o desinstalas la app, se pierden. Respalda seguido.</div></div>
   <button class="btn" data-act="backupNow">Guardar respaldo (.json)</button>
   ${navigator.canShare ? '<button class="btn s" data-act="shareBackup">Compartir respaldo (WhatsApp, Drive…)</button>' : ''}
   <button class="btn s" data-act="csv">Exportar para Excel (.csv)</button>
   <button class="btn s" data-act="importPick">Importar respaldo</button>
   <button class="btn d" data-act="wipe">Borrar todos los datos</button>` };
}
function vAjustes() {
  const s = S.settings;
  return { title: 'Ajustes', back: 1, body: `<div class="card"><label>Tasa de cambio (RD$ por US$)</label><input id="s_rate" inputmode="decimal" value="${s.rate}">
   <label>Día de cobro</label><input id="s_pay" inputmode="numeric" value="${s.payday}">
   <label>Límite de efectivo por semana (RD$)</label><input id="s_wk" inputmode="numeric" value="${s.weekly}">
   <label>Meta (texto)</label><input id="s_meta" value="${esc(s.meta)}">
   <button class="btn" data-act="saveSettings">Guardar ajustes</button></div>
   <div class="card"><h3>Apariencia</h3><div class="seg" style="margin-top:0">${[['auto', 'Automático'], ['light', 'Claro'], ['dark', 'Oscuro']].map(x => `<button data-act="setTheme" data-t="${x[0]}" class="${(s.theme || 'auto') === x[0] ? 'on' : ''}">${x[1]}</button>`).join('')}</div><div class="note">Automático sigue el modo claro u oscuro de tu teléfono.</div></div>
   <div class="card"><h3>Paleta de colores</h3><div class="pals">${Object.keys(PALS).map(k => `<button data-act="setPal" data-p="${k}" class="${(PALS[s.pal] ? s.pal : 'bulls') === k ? 'on' : ''}">${PALS[k][2].map(c => `<i style="background:${c}"></i>`).join('')}<br>${PALS[k][0]}<small>${PALS[k][1]}</small></button>`).join('')}</div><div class="note">Cada paleta funciona en modo claro y oscuro. Para un look más suave de noche prueba Cancha nocturna.</div></div>
   <div class="card"><h3>Espacio bajo la barra</h3><div class="seg" style="margin-top:0">${[[true, 'Con espacio'], [false, 'Sin espacio']].map(x => `<button data-act="setGap" data-v="${x[0]}" class="${(s.gap !== false) === x[0] ? 'on' : ''}">${x[1]}</button>`).join('')}</div><div class="note">Deja libre la franja de abajo para que la etiqueta "Powered by Netlify" no tape los botones.</div></div>
   <div class="card"><h3>Categorías de gasto <small>${cats().length}</small></h3><div style="display:flex;flex-wrap:wrap;gap:6px">${cats().map(c => `<span class="pill na" style="margin:0">${esc(c)}</span>`).join('')}</div><button class="btn s" data-act="catsEdit">Editar categorías</button></div>
   <div class="card"><h3>Seguridad</h3><div class="note" style="margin:0 0 8px">El PIN evita que alguien abra la app en tu teléfono. No cifra los datos.</div>
   <button class="btn s" data-act="pinSet">${s.pinHash ? 'Cambiar PIN' : 'Crear PIN'}</button>${s.pinHash ? '<button class="btn d" data-act="pinOff">Quitar PIN</button>' : ''}</div>` };
}

/* ---------- render ---------- */
const TABS = [['hoy', ball(21), 'Hoy'], ['res', '▦', 'Resumen'], ['pag', '✓', 'Pagos'], ['lib', '＄', 'Libres'], ['aho', '🏆', 'Ahorro'], ['cal', '📆', 'Calendario']];
const MENU = [['🎁', 'Deseos', 'deseos'], ['💳', 'Deudas y notas', 'deudas'], ['🥧', 'Gastos', 'gastos'], ['📅', 'Historial', 'hist'], ['📝', 'Check-ins semanales', 'checkins'], ['💾', 'Respaldo y datos', 'respaldo'], ['⚙️', 'Ajustes', 'ajustes']];
function closeDrawer() { const d = $('#drawer'); if (!d) return; d.classList.remove('on'); setTimeout(() => d.remove(), 230); }
function openDrawer() {
  if ($('#drawer')) return closeDrawer();
  const d = document.createElement('div'); d.id = 'drawer';
  d.innerHTML = `<div class="dpanel" role="dialog" aria-label="Menú"><div class="dh">${ball(26)}<b>Finanzas</b><button class="x" data-act="menuClose" aria-label="Cerrar menú">✕</button></div><div class="dl">${MENU.map(m => `<button class="di ${view.tab === 'mas' && view.sub === m[2] ? 'on' : ''}" data-act="go" data-sub="${m[2]}"><span>${m[0]}</span>${m[1]}</button>`).join('')}</div><div class="dv">Versión ${APP_VERSION}</div></div>`;
  d.addEventListener('click', e => { if (e.target === d) closeDrawer(); });
  document.body.appendChild(d); requestAnimationFrame(() => requestAnimationFrame(() => d.classList.add('on')));
}
function render() {
  syncWishes();
  let v;
  if (view.tab === 'mas' && view.sub) v = { deudas: vDeudas, hist: vHist, deseos: vDes, gastos: vGastos, checkins: vCheckins, respaldo: vRespaldo, ajustes: vAjustes }[view.sub]();
  else v = { hoy: vHoy, res: vRes, pag: vPag, lib: vLib, aho: vAho, cal: vCal, mas: vMas }[view.tab]();
  $('#top').innerHTML = `${v.back ? '<button data-act="back">‹ Atrás</button>' : '<button class="mb" data-act="menu" aria-label="Abrir menú"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M4 7h16M4 12h16M4 17h16"/></svg></button>'}<div class="tt"><h1>${v.title}</h1>${v.sub ? `<p>${esc(v.sub)}</p>` : ''}</div><span class="topball">${ball(34)}</span>`;
  const keep = $('#app').scrollTop;
  $('#app').innerHTML = v.body;
  $('#app').scrollTop = keep;
  $('#nav').innerHTML = TABS.map(t => `<button class="${view.tab === t[0] ? 'on' : ''}" data-act="tab" data-t="${t[0]}"><b>${t[1]}</b>${t[2]}</button>`).join('');
}

/* ---------- hojas (formularios) ---------- */
function itemSheet(mk, id) {
  const m = S.months[mk], it = id ? m.items.find(i => i.id === id) : { id: uid(), concept: '', kind: 'gasto', amount: 0, usd: null, due: null, debtId: null, recurring: false, status: 'pendiente', paidDate: null, applied: 0, _new: true };
  const body = `<label>Concepto</label><input name="concept" value="${esc(it.concept)}">
   <div class="two"><div><label>Monto RD$</label><input name="amount" inputmode="decimal" value="${it.usd ? '' : it.amount || ''}" placeholder="0"></div><div><label>o Monto US$</label><input name="usd" inputmode="decimal" value="${it.usd || ''}" placeholder="opcional"></div></div>
   <div class="two"><div><label>Día de vencimiento</label><input name="due" inputmode="numeric" value="${it.due || ''}" placeholder="1–31"></div><div><label>Estado</label><select name="status">${Object.keys(ST).map(s => `<option value="${s}" ${it.status === s ? 'selected' : ''}>${ST[s]}</option>`).join('')}</select></div></div>
   <label>Tipo</label><select name="kind" onchange="document.getElementById('trkrow').hidden=this.value!=='gasto';document.getElementById('golrow').hidden=this.value!=='ahorro'">${Object.keys(KINDS).map(s => `<option value="${s}" ${it.kind === s ? 'selected' : ''}>${KINDS[s]}</option>`).join('')}</select>
   <label>Descuenta del saldo de la deuda</label><select name="debtId"><option value="">— ninguna —</option>${S.debts.map(d => `<option value="${d.id}" ${it.debtId === d.id ? 'selected' : ''}>${esc(d.name)}</option>`).join('')}</select>
   <label>Fecha de pago</label><input name="paidDate" type="date" value="${it.paidDate || ''}">
   <div id="trkrow" ${it.kind === 'gasto' ? '' : 'hidden'}><label class="sw"><input name="track" type="checkbox" ${it.notrack ? '' : 'checked'}> Llevar seguimiento: los gastos que anotes se descuentan de este monto</label></div>
   <div id="golrow" ${it.kind === 'ahorro' ? '' : 'hidden'}><label>¿A qué meta de ahorro va?</label><select name="goal"><option value="">Meta general (colchón)</option>${(S.sgoals || []).filter(g => !g.colchon).map(g => `<option value="${g.id}" ${it.goalId === g.id ? 'selected' : ''}>${esc(g.name)}</option>`).join('')}</select></div>
   <label class="sw"><input name="recurring" type="checkbox" ${it.recurring ? 'checked' : ''}> Repetir cada mes (se copia al cerrar)</label>
   <button class="btn" data-sa="save">Guardar</button>${it._new ? '' : '<button class="btn d" data-sa="del">Eliminar concepto</button>'}`;
  sheet(it._new ? 'Nuevo concepto' : 'Editar concepto', body, {
    save: (b, o) => {
      const c = val(o, 'concept').trim(); if (!c) return toast('Escribe el concepto');
      if (!it._new) setStatus(it, 'pendiente'); // revierte efecto en deuda antes de editar
      it.concept = c; it.usd = num(val(o, 'usd')) || null; it.amount = it.usd ? 0 : num(val(o, 'amount'));
      it.due = num(val(o, 'due')) || null; it.kind = val(o, 'kind'); it.debtId = val(o, 'debtId') || null; it.recurring = chkv(o, 'recurring');
      it.goalId = it.kind === 'ahorro' ? (val(o, 'goal') || null) : null;
      it.notrack = it.kind === 'gasto' ? !chkv(o, 'track') : false; if (it.kind === 'gasto' && !it.notrack && !it.trackKey) it.trackKey = 'k' + uid();
      const st = val(o, 'status'), pd = val(o, 'paidDate') || null;
      delete it._new; if (!m.items.includes(it)) m.items.push(it);
      it.status = 'pendiente'; setStatus(it, st, pd);
      const cp = it.recurring ? syncRecurring(mk, it) : 0;
      save(); closeSheet(); render(); if (cp) toast('Se copió a los meses siguientes (' + cp + ')');
    },
    del: () => ask('¿Eliminar este concepto del mes?' + (it.applied ? ' Se revertirá el pago aplicado a la deuda.' : ''), 'Eliminar', () => { setStatus(it, 'pendiente'); m.items = m.items.filter(i => i !== it); save(); render(); }, true)
  });
}
function expSheet(id, pre) {
  const e = id ? S.expenses.find(x => x.id === id) : { id: uid(), date: todayISO(), desc: '', cat: cats()[0], amount: 0, _new: true };
  if (pre && e._new) e.track = pre;
  const mk0 = S.months[e.date.slice(0, 7)] ? e.date.slice(0, 7) : curKey(), tk = trackItems(S.months[mk0]);
  sheet(e._new ? 'Anotar gasto' : 'Editar gasto', `<label>Monto RD$</label><input name="amount" inputmode="decimal" value="${e.amount || ''}" autofocus>
   <label>Descripción</label><input name="desc" value="${esc(e.desc)}" placeholder="¿En qué fue?">
   <label>Categoría</label><select name="cat">${(cats().includes(e.cat) || !e.cat ? cats() : [...cats(), e.cat]).map(c => `<option ${e.cat === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select>
   ${tk.length ? `<label>Se descuenta de</label><select name="track"><option value="">Efectivo libre (imprevistos)</option>${tk.map(i => { const l = amt(i) - spentTrack(mk0, i.trackKey); return `<option value="${i.trackKey}" ${e.track === i.trackKey ? 'selected' : ''}>${esc(i.concept)} (${l >= 0 ? 'queda ' + n0(l) : 'pasado ' + n0(-l)})</option>`; }).join('')}</select>` : ''}
   <label>Comentario (opcional)</label><textarea name="note" rows="2" placeholder="Ej: salimos con el equipo, me pasé un poco…">${esc(e.note || '')}</textarea>
   <label>Fecha</label><input name="date" type="date" value="${e.date}">
   <button class="btn" data-sa="save">Guardar</button>${e._new ? '' : '<button class="btn d" data-sa="del">Eliminar</button>'}`, {
    save: (b, o) => {
      const a = num(val(o, 'amount')); if (a <= 0) return toast('Pon el monto');
      e.amount = a; e.desc = val(o, 'desc').trim(); e.cat = val(o, 'cat'); e.date = val(o, 'date') || todayISO(); e.note = val(o, 'note').trim();
      const ts = o.querySelector('[name=track]'); if (ts) { if (ts.value) e.track = ts.value; else delete e.track; }
      if (e._new) { delete e._new; S.expenses.push(e); }
      const k = e.date.slice(0, 7); if (!S.months[k]) toast('Ese mes no está en tu plan; el gasto cuenta solo en la semana.');
      else if (e.track) { const it = trackItems(S.months[k]).find(i => i.trackKey === e.track); if (it) { const l = amt(it) - spentTrack(k, e.track); toast(l >= 0 ? 'Anotado en ' + it.concept + ': queda ' + money(l) : 'Te pasaste ' + money(-l) + ' en ' + it.concept + '; se resta de tus libres'); } }
      save(); closeSheet(); render();
    },
    del: () => { S.expenses = S.expenses.filter(x => x !== e); save(); closeSheet(); render(); }
  });
}
function catsSheet() {
  const row = (c, i) => `<div class="row crow" data-old="${esc(c)}" style="gap:8px"><input name="c${i}" value="${esc(c)}" style="flex:1"><button class="x" data-sa="cdel" aria-label="Quitar">✕</button></div>`;
  const used = {}; S.expenses.forEach(e => used[e.cat] = (used[e.cat] || 0) + 1);
  sheet('Categorías de gasto', `<div class="note" style="margin-top:0">Cambia un nombre y los gastos que ya tenías con ese nombre se actualizan. Si quitas una categoría, los gastos viejos la conservan.</div>
   <div id="crows">${cats().map(row).join('')}</div>
   <div class="two" style="grid-template-columns:1fr auto;margin-top:8px"><input name="newcat" placeholder="Nueva categoría"><button class="btn sm" data-sa="cadd" style="margin:0">Agregar</button></div>
   <button class="btn" data-sa="save">Guardar categorías</button><button class="btn s" data-sa="reset">Volver a las de fábrica</button>`, {
    cdel: (b, o) => { b.closest('.crow').remove(); },
    cadd: (b, o) => { const inp = o.querySelector('[name=newcat]'), v = inp.value.trim(); if (!v) return; const d = document.createElement('div'); d.innerHTML = row(v, 'n' + Date.now()).replace('data-old="' + esc(v) + '"', 'data-old=""'); o.querySelector('#crows').appendChild(d.firstElementChild); inp.value = ''; },
    reset: () => { S.settings.cats = null; save(); closeSheet(); render(); toast('Categorías restauradas'); },
    save: (b, o) => {
      const rows = [...o.querySelectorAll('.crow')].map(r => ({ old: r.dataset.old, nw: r.querySelector('input').value.trim() })).filter(r => r.nw);
      const seen = new Set(), out = []; rows.forEach(r => { if (!seen.has(r.nw.toLowerCase())) { seen.add(r.nw.toLowerCase()); out.push(r); } });
      const pend = o.querySelector('[name=newcat]').value.trim(); if (pend && !seen.has(pend.toLowerCase())) out.push({ old: '', nw: pend });
      if (!out.length) return toast('Deja al menos una categoría');
      out.forEach(r => { if (r.old && r.old !== r.nw) S.expenses.forEach(e => { if (e.cat === r.old) e.cat = r.nw; }); });
      S.settings.cats = out.map(r => r.nw); save(); closeSheet(); render(); toast('Categorías guardadas');
    }
  });
}

function debtSheet(id) {
  const d = id ? debt(id) : { id: uid(), name: '', original: 0, saldo: 0, est: false, nota: '', notes: [], _new: true };
  const logs = () => d.notes.slice().reverse().map(n => `<div class="row"><div class="mid"><div class="t" style="font-weight:500">${esc(n.t)}</div><small>${fdate(n.d)}</small></div></div>`).join('') || '<div class="empty" style="padding:8px">Sin notas.</div>';
  const o = sheet(d._new ? 'Nueva deuda' : esc(d.name), `<label>Nombre</label><input name="name" value="${esc(d.name)}">
   <div class="two"><div><label>Monto original</label><input name="original" inputmode="decimal" value="${d.original || ''}"></div><div><label>Saldo actual</label><input name="saldo" inputmode="decimal" value="${d.saldo || ''}"></div></div>
   <label class="sw"><input name="est" type="checkbox" ${d.est ? 'checked' : ''}> Saldo por confirmar (estimado)</label>
   <label>Detalles</label><textarea name="nota">${esc(d.nota)}</textarea>
   <button class="btn" data-sa="save">Guardar</button>
   ${d._new ? '' : `<label style="margin-top:16px">Bitácora (llamadas, acuerdos, referencias)</label><div class="two" style="grid-template-columns:1fr auto"><input name="newnote" placeholder="Escribe una nota"><button class="btn sm" data-sa="addnote">Agregar</button></div><div id="logs">${logs()}</div><button class="btn d" data-sa="del">Eliminar deuda</button>`}`, {
    save: (b, o) => {
      const nm = val(o, 'name').trim(); if (!nm) return toast('Pon un nombre');
      d.name = nm; d.original = num(val(o, 'original')); d.saldo = num(val(o, 'saldo')); d.est = chkv(o, 'est'); d.nota = val(o, 'nota');
      if (d._new) { delete d._new; S.debts.push(d); } save(); closeSheet(); render();
    },
    addnote: (b, o) => { const t = val(o, 'newnote').trim(); if (!t) return; d.notes.push({ d: todayISO(), t }); save(); o.querySelector('#logs').innerHTML = logs(); o.querySelector('[name=newnote]').value = ''; render(); },
    del: () => ask('¿Eliminar esta deuda? Los pagos vinculados dejarán de descontar.', 'Eliminar', () => { S.debts = S.debts.filter(x => x !== d); S.months && Object.values(S.months).forEach(m => m.items.forEach(i => { if (i.debtId === d.id) i.debtId = null; })); save(); render(); }, true)
  });
}
function cobroSheet(k) {
  const m = S.months[k]; if (!m) return;
  const pend = x => m.items.filter(i => i.kind === x && !i.fund && (i.status === 'pendiente' || i.status === 'atrasado'));
  const pagos = pend('pago'), gastos = pend('gasto'), aho = pend('ahorro');
  const wk = Math.floor(impr(m) / 4 / 50) * 50, sob = libre(m);
  const sel = S.debts.slice().sort((a, b) => (b.id === 'prestamista') - (a.id === 'prestamista'));
  const body = `<div class="card c-gr" style="margin:6px 0 12px"><small class="mu">Ingreso de ${monthName(k)}</small><div class="big">${money(inc(m))}</div></div>
   <div class="row"><div class="mid"><div class="t">1. Aparta para pagos</div><small>${pagos.length} pago${pagos.length === 1 ? '' : 's'} pendiente${pagos.length === 1 ? '' : 's'}: ${pagos.map(i => esc(i.concept) + (i.due ? ' (' + i.due + ')' : '')).join(', ') || '—'}</small></div><div class="r"><b>${money(sumI(pagos))}</b></div></div>
   <div class="row"><div class="mid"><div class="t">2. Presupuesto fijo</div><small>${gastos.length} concepto${gastos.length === 1 ? '' : 's'} (gasolina, vape, super…)</small></div><div class="r"><b>${money(sumI(gastos))}</b></div></div>
   <div class="row"><div class="mid"><div class="t">3. Ahorro</div><small>Colchón, carro, deseos: muévelo hoy a donde no lo toques</small></div><div class="r"><b>${money(sumI(aho))}</b></div></div>
   <div class="row"><div class="mid"><div class="t">4. Efectivo para gastar</div><small>${money(wk)} por semana (imprevistos ÷ 4)</small></div><div class="r"><b>${money(impr(m))}</b></div></div>
   <div class="row"><div class="mid"><div class="t">5. Sobrante</div><small>${sob > 0 ? 'Asígnalo HOY a una deuda; si lo dejas libre se gasta' : 'No hay sobrante este mes'}</small></div><div class="r"><b class="${sob < 0 ? 'rd' : 'g'}">${money(sob)}</b></div></div>
   ${sob > 0 ? `<div class="card" style="background:var(--soft);margin:10px 0 0"><label style="margin-top:0">Crear pago extra a</label><select name="xd">${sel.map(d => `<option value="${d.id}">${esc(d.name)}</option>`).join('')}</select><label>Monto</label><input name="xa" inputmode="decimal" value="${sob}"><button class="btn sm" style="margin-top:10px" data-sa="extra">Crear pago extra</button></div>` : ''}
   <button class="btn s" data-sa="wk">Usar ${money(wk)} como límite semanal</button>
   ${m.cobrado ? '' : '<button class="btn" data-sa="done">Confirmar que ya cobré</button>'}`;
  sheet('Regla de cobro', body, {
    done: () => { m.cobrado = true; m.cobradoFecha = todayISO(); save(); closeSheet(); render(); toast('Cobro registrado'); },
    wk: () => { S.settings.weekly = wk; save(); closeSheet(); render(); toast('Límite semanal: ' + money(wk)); },
    extra: (b, o) => { const a = num(val(o, 'xa')); if (a <= 0) return; const d = debt(val(o, 'xd')); m.items.push({ id: uid(), concept: 'Pago extra · ' + (d ? d.name : ''), kind: 'pago', amount: a, usd: null, due: null, debtId: d ? d.id : null, recurring: false, status: 'pendiente', paidDate: null, applied: 0 }); save(); closeSheet(); toast('Pago extra creado en Pagos'); render(); }
  });
}
function checkinSheet() {
  const ws = isoDate(weekStart()), sp = weekSpent(), lim = +S.settings.weekly || 0; let mood = sp <= lim ? 'bien' : 'mal';
  const o = sheet('Check-in semanal', `<p style="line-height:1.4">Esta semana gastaste <b>${money(sp)}</b> de un límite de <b>${money(lim)}</b>. ¿Cómo te fue?</p>
   <div class="seg"><button data-sa="m_bien" class="g1 ${mood === 'bien' ? 'on' : ''}">Bien</button><button data-sa="m_regular" class="g2">Regular</button><button data-sa="m_mal" class="g3 ${mood === 'mal' ? 'on' : ''}">Mal</button></div>
   <label>¿Qué pasó? (opcional)</label><textarea name="note"></textarea><button class="btn" data-sa="save">Guardar check-in</button>`, (() => {
    const setM = v => (b, o) => { mood = v; o.querySelectorAll('.seg button').forEach(x => x.classList.remove('on')); b.classList.add('on'); };
    return { m_bien: setM('bien'), m_regular: setM('regular'), m_mal: setM('mal'), save: (b, o) => { S.checkins = S.checkins.filter(c => c.week !== ws); S.checkins.push({ week: ws, mood, spent: sp, limit: lim, note: val(o, 'note').trim() }); save(); closeSheet(); render(); toast('Check-in guardado'); } };
  })());
}
function closeSheetMonth(k) {
  const m = S.months[k], carry = m.items.filter(i => i.kind === 'pago' && (i.status === 'pendiente' || i.status === 'atrasado') && amt(i) > 0);
  const nk = nextKey(k);
  sheet('Cerrar ' + monthName(k), `<p style="line-height:1.45">Se guarda una foto del mes en el Historial: plan, pagado y gastos libres por categoría. Se crea <b>${monthName(nk)}</b> con tus conceptos repetidos.</p>
   <div class="row"><div class="mid"><div class="t">Pagado</div></div><div class="r"><b>${money(paidTotal(m))}</b></div></div>
   <div class="row"><div class="mid"><div class="t">Gastos libres</div></div><div class="r"><b>${money(spentFree(k))}</b></div></div>
   <div class="row"><div class="mid"><div class="t">Pagos sin hacer que pasan al mes siguiente</div><small>${carry.map(i => esc(i.concept)).join(', ') || 'ninguno'}</small></div><div class="r"><b>${money(sumI(carry))}</b></div></div>
   <button class="btn" data-sa="ok">Cerrar mes</button>`, {
    ok: () => {
      m.snapshot = snapshot(m); m.closed = true;
      const n = S.months[nk] || makeNext(k);
      carry.forEach(i => n.items.push({ id: uid(), concept: i.concept + ' (atraso)', kind: 'pago', amount: amt(i), usd: null, due: null, debtId: i.debtId, recurring: false, status: 'atrasado', paidDate: null, applied: 0 }));
      view.month = nk; save(); closeSheet(); render(); toast('Final del cuarto: mes cerrado');
    }
  });
}

function extraSheet(id) {
  const e = id ? S.extras.find(x => x.id === id) : { id: uid(), date: todayISO(), desc: '', amount: 0, usd: null, _new: true };
  sheet(e._new ? 'Ingreso extra' : 'Editar ingreso extra', `<label>Monto RD$</label><input name="amount" inputmode="decimal" value="${e.usd ? '' : e.amount || ''}"><label>o monto en US$ (opcional)</label><input name="usd" inputmode="decimal" value="${e.usd || ''}"><label>¿De dónde vino?</label><input name="desc" value="${esc(e.desc)}" placeholder="Trabajo extra, venta, regalo…"><label>Fecha</label><input name="date" type="date" value="${e.date}"><button class="btn" data-sa="save">Guardar</button>${e._new ? '' : '<button class="btn d" data-sa="del">Eliminar</button>'}`, {
    save: (b, o) => {
      const u = num(val(o, 'usd')), a = u ? 0 : num(val(o, 'amount')); if (!u && a <= 0) return toast('Pon el monto');
      e.usd = u || null; e.amount = a; e.desc = val(o, 'desc').trim(); e.date = val(o, 'date') || todayISO();
      if (e._new) { delete e._new; S.extras.push(e); }
      save(); closeSheet(); render(); toast(S.months[e.date.slice(0, 7)] ? '¡Rebote ganado! Ingreso sumado' : 'Guardado, pero ese mes no está en tu plan todavía');
    },
    del: () => { S.extras = S.extras.filter(x => x !== e); save(); closeSheet(); render(); }
  });
}
function extraCard(k) {
  const ex = (S.extras || []).filter(e => e.date.startsWith(k)).sort((a, b) => b.date.localeCompare(a.date)), rd = e => e.usd ? Math.round(e.usd * rate()) : e.amount;
  return `<div class="card"><h3>Ingresos extra <small>${ex.length ? '+' + money(extraTotal(k)) : ''}</small></h3>${ex.map(e => `<div class="row tap" data-act="extraEdit" data-id="${e.id}"><div class="mid"><div class="t">${esc(e.desc || 'Ingreso extra')}</div><small>${fdate(e.date)}${e.usd ? ' · US$ ' + e.usd : ''}</small></div><div class="r"><b class="g">+${money(rd(e))}</b></div></div>`).join('') || '<div class="note" style="margin:0 0 4px">Lo que te entre aparte del sueldo se suma al ingreso del mes.</div>'}<button class="btn s" data-act="extraNew">+ Agregar ingreso extra</button></div>`;
}
function notesCard() {
  const all = S.notes || [], ns = all.slice().sort((a, b) => (b.date + b.id).localeCompare(a.date + a.id)).slice(0, 4);
  return `<div class="card"><h3>Comentarios <small>${all.length ? all.length + ' en total' : ''}</small></h3>
   <textarea id="hnote" rows="2" placeholder="¿Algo que anotar de hoy? Cómo te fue con el efectivo, una idea, un pendiente…"></textarea>
   <button class="btn s" data-act="noteAdd">Guardar comentario</button>
   ${ns.map(n => `<div class="row tap" data-act="noteEdit" data-id="${n.id}"><div class="mid"><div class="t" style="font-weight:500;white-space:pre-wrap">${esc(n.text)}</div><small>${fdate(n.date)}</small></div></div>`).join('')}
   ${all.length > 4 ? '<button class="btn s sm" data-act="notesAll" style="margin-top:8px">Ver todos</button>' : ''}</div>`;
}
function noteSheet(id) {
  const n = S.notes.find(x => x.id === id); if (!n) return;
  sheet('Comentario', `<label>Comentario</label><textarea name="text" rows="4">${esc(n.text)}</textarea><label>Fecha</label><input name="date" type="date" value="${n.date}"><button class="btn" data-sa="save">Guardar</button><button class="btn d" data-sa="del">Eliminar</button>`, {
    save: (b, o) => { const t = val(o, 'text').trim(); if (!t) return toast('Escribe algo'); n.text = t; n.date = val(o, 'date') || n.date; save(); closeSheet(); render(); },
    del: () => { S.notes = S.notes.filter(x => x !== n); save(); closeSheet(); render(); }
  });
}
function moveSheet(id, out) {
  const x = id ? S.smoves.find(y => y.id === id) : { id: uid(), date: todayISO(), amount: 0, note: '', goalId: null, _new: true };
  if (!x) return; if (x.transfer) return transferView(x); if (id) out = x.amount < 0;
  const auto = !!x.itemId;
  sheet(x._new ? (out ? 'Sacar del ahorro' : 'Guardar ahorro') : 'Editar movimiento', `<label>Monto RD$</label><input name="amount" inputmode="decimal" value="${x._new ? '' : Math.abs(x.amount)}" ${auto ? 'readonly' : ''}>
   ${auto ? '<div class="note">Este aporte viene de un pago marcado en Pagos. Para quitarlo, desmarca ese pago.</div>' : ''}
   <label>Para qué meta</label><select name="goal"><option value="">Sin meta específica</option>${(S.sgoals || []).map(g => `<option value="${g.id}" ${x.goalId === g.id ? 'selected' : ''}>${esc(g.name)}</option>`).join('')}</select>
   <label>Nota (opcional)</label><input name="note" value="${esc(x.note)}" placeholder="${out ? 'Ej: emergencia' : 'Ej: extra de la semana'}">
   <label>Fecha</label><input name="date" type="date" value="${x.date}">
   <button class="btn" data-sa="save">Guardar</button>${x._new || auto ? '' : '<button class="btn d" data-sa="del">Eliminar</button>'}`, {
    save: (b, o) => { if (!auto) { const a = num(val(o, 'amount')); if (a <= 0) return toast('Pon el monto'); x.amount = out ? -a : a; } x.goalId = val(o, 'goal') || null; x.note = val(o, 'note').trim(); x.date = val(o, 'date') || todayISO(); if (x._new) { delete x._new; S.smoves.push(x); } save(); closeSheet(); render(); toast(out ? 'Retiro anotado' : '¡Tiro libre! Ahorro guardado'); },
    del: () => { S.smoves = S.smoves.filter(y => y !== x); save(); closeSheet(); render(); }
  });
}
function goalSheet(id) {
  const g = id ? S.sgoals.find(y => y.id === id) : { id: uid(), name: '', target: 0, colchon: false, _new: true };
  sheet(g._new ? 'Nueva meta' : 'Editar meta', `<label>¿Qué quieres lograr?</label><input name="name" value="${esc(g.name)}" placeholder="Ej: colchón, viaje, fondo de emergencia"><label>¿Cuánto necesitas? (RD$)</label><input name="target" inputmode="decimal" value="${g.target || ''}"><label>¿Para cuándo? (opcional)</label><input name="date" type="date" value="${g.date || ''}"><label class="sw"><input name="colchon" type="checkbox" ${g.colchon ? 'checked' : ''}> Es mi meta general (los pagos de Ahorro sin meta entran aquí)</label><button class="btn" data-sa="save">Guardar</button>${g._new ? '' : '<button class="btn s" data-sa="mv">⇄ Mover dinero de esta meta</button>'}${g._new ? '' : '<button class="btn d" data-sa="del">Eliminar meta</button><div class="note">Lo que ya ahorraste para esta meta no se pierde: pasa a "sin meta específica".</div>'}`, {
    mv: () => { closeSheet(); transferSheet(g.id); },
    save: (b, o) => { const n = val(o, 'name').trim(); if (!n) return toast('Ponle nombre'); g.name = n; g.target = num(val(o, 'target')); g.date = val(o, 'date') || null; g.colchon = chkv(o, 'colchon'); if (g._new) { delete g._new; S.sgoals.push(g); } if (g.colchon) S.sgoals.forEach(y => { if (y !== g) y.colchon = false; }); save(); closeSheet(); render(); },
    del: () => { S.sgoals = S.sgoals.filter(y => y !== g); S.smoves.forEach(y => { if (y.goalId === g.id) y.goalId = null; }); Object.values(S.months).forEach(m => m.items.forEach(i => { if (i.fund === g.id) delete i.fund; if (i.goalId === g.id) i.goalId = null; })); save(); closeSheet(); render(); }
  });
}

/* ---------- calendario y programados ---------- */
const EVI = { pago: '💳', gasto: '💸', ingreso: '💰', ahorro: '🐷', deseo: '🎁', recordatorio: '🔔', real: '•' };
const EVN = { pago: 'Pago', gasto: 'Gasto', ingreso: 'Ingreso', ahorro: 'Ahorro', deseo: 'Deseo', recordatorio: 'Recordatorio' };
const parseD = iso => { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d); };
function calEvents(y, m) {
  const out = {}, pre = y + '-' + pad(m + 1) + '-', add = (iso, e) => { if (iso.startsWith(pre)) (out[+iso.slice(8)] = out[+iso.slice(8)] || []).push(e); };
  Object.keys(S.months).forEach(k => {
    const mm = S.months[k];
    mm.items.forEach(it => {
      if (!it.due || it.status === 'noaplica' || amt(it) <= 0) return;
      add(isoDate(dueDate(k, it)), { t: it.kind === 'ahorro' ? 'ahorro' : it.kind === 'gasto' || it.kind === 'imprevistos' ? 'gasto' : 'pago', title: it.concept, amt: amt(it), done: it.status === 'pagado', act: 'itemEdit', d: { m: k, i: it.id } });
    });
    const pd = Math.min(+S.settings.payday || 30, new Date(+k.slice(0, 4), +k.slice(5, 7), 0).getDate());
    add(k + '-' + pad(pd), { t: 'ingreso', title: 'Día de cobro', amt: baseInc(mm), done: !!mm.cobrado, act: 'cobro', d: { k } });
  });
  (S.wishes || []).filter(w => w.status === 'espera').forEach(w => add(isoDate(addDays(parseD(w.added), WAIT)), { t: 'deseo', title: 'Deseo listo: ' + w.name, amt: w.price, act: 'wishEdit', d: { id: w.id } }));
  (S.sched || []).forEach(x => add(x.date, { t: x.type, title: x.title, amt: x.amount || 0, sched: true, late: x.date < todayISO(), act: 'schedEdit', d: { id: x.id } }));
  S.expenses.forEach(e => add(e.date, { t: 'real', sub: 'gasto', title: e.desc || e.cat, amt: e.amount, real: true, act: 'expEdit', d: { id: e.id } }));
  (S.extras || []).forEach(e => add(e.date, { t: 'real', sub: 'ingreso', title: e.desc || 'Ingreso extra', amt: e.usd ? Math.round(e.usd * rate()) : e.amount, real: true, act: 'extraEdit', d: { id: e.id } }));
  (S.smoves || []).filter(x => x.amount > 0 && !x.transfer && !x.itemId).forEach(x => add(x.date, { t: 'real', sub: 'ahorro', title: x.note || 'Ahorro', amt: x.amount, real: true, act: 'moveEdit', d: { id: x.id } }));
  return out;
}
function evRow(e) {
  const at = Object.entries(e.d).map(([k, v]) => `data-${k}="${esc(v)}"`).join(' ');
  const ic = e.real ? EVI[e.sub] : EVI[e.t], lbl = e.real ? 'Anotado · ' + EVN[e.sub].toLowerCase() : e.sched ? (e.late ? 'Programado · vencido' : 'Programado · ' + EVN[e.t].toLowerCase()) : EVN[e.t] + (e.t === 'deseo' ? ' · ya cumplió 30 días' : '');
  const right = e.sched ? `<button class="btn sm" data-act="schedDone" data-id="${e.d.id}">Hecho</button>` : e.real ? '' : e.t === 'deseo' ? '<span class="pill ok">Listo</span>' : e.done ? '<span class="pill ok">Hecho</span>' : '<span class="pill pen">Pendiente</span>';
  return `<div class="row tap" data-act="${e.act}" ${at}><span style="font-size:20px;width:26px;text-align:center;flex:none">${ic}</span><div class="mid"><div class="t">${esc(e.title)}</div><small>${lbl}</small></div><div class="r">${e.amt ? '<b>' + money(e.amt) + '</b>' : ''}${right}</div></div>`;
}
function vCal() {
  const t = new Date(), c = view.cal || (view.cal = { y: t.getFullYear(), m: t.getMonth(), sel: todayISO() });
  const ev = calEvents(c.y, c.m), lead = (new Date(c.y, c.m, 1).getDay() + 6) % 7, days = new Date(c.y, c.m + 1, 0).getDate(), td = todayISO();
  let cells = ''; for (let i = 0; i < lead; i++) cells += '<span class="cd e"></span>';
  for (let d = 1; d <= days; d++) {
    const iso = c.y + '-' + pad(c.m + 1) + '-' + pad(d), ts = [...new Set((ev[d] || []).map(e => e.t))].slice(0, 4);
    cells += `<button class="cd ${iso === td ? 'today' : ''} ${iso === c.sel ? 'sel' : ''}" data-act="calSel" data-d="${iso}"><b>${d}</b><span class="dots">${ts.map(x => `<i class="dt dt-${x}"></i>`).join('')}</span></button>`;
  }
  const selOk = c.sel && c.sel.startsWith(c.y + '-' + pad(c.m + 1) + '-'), dn = selOk ? +c.sel.slice(8) : null, list = dn ? (ev[dn] || []) : [];
  const order = { sched: 0, pago: 1, gasto: 1, ahorro: 1, ingreso: 1, deseo: 1 }, sorted = list.slice().sort((a, b) => (a.real ? 2 : order[a.sched ? 'sched' : a.t] || 1) - (b.real ? 2 : order[b.sched ? 'sched' : b.t] || 1));
  const title = selOk ? parseD(c.sel).toLocaleDateString('es-DO', { weekday: 'long', day: 'numeric', month: 'long' }) : '';
  let h = `<div class="card"><div class="calh"><button class="btn s sm" data-act="calNav" data-n="-1" aria-label="Mes anterior">‹</button><b>${MES[c.m]} ${c.y}</b><button class="btn s sm" data-act="calNav" data-n="1" aria-label="Mes siguiente">›</button></div>
   <div class="cg"><span>L</span><span>M</span><span>M</span><span>J</span><span>V</span><span>S</span><span>D</span>${cells}</div>
   <div class="legend"><span><i class="dt dt-pago"></i>Pago</span><span><i class="dt dt-ingreso"></i>Ingreso</span><span><i class="dt dt-gasto"></i>Gasto</span><span><i class="dt dt-ahorro"></i>Ahorro</span><span><i class="dt dt-deseo"></i>Deseo</span><span><i class="dt dt-recordatorio"></i>Aviso</span><span><i class="dt dt-real"></i>Anotado</span></div>
   <button class="btn s sm" data-act="calToday" style="margin-top:10px">Ir a hoy</button></div>`;
  if (selOk) h += `<div class="card"><h3>${title.charAt(0).toUpperCase() + title.slice(1)}</h3>${sorted.map(evRow).join('') || '<div class="empty" style="padding:14px">Nada este día.</div>'}<button class="btn" data-act="schedNew" data-d="${c.sel}">+ Agregar en este día</button><div class="note">Si la fecha es futura, queda programado y no toca tus números hasta que toques “Hecho”.</div></div>`;
  h += `<button class="btn s" data-act="calIcs">📲 Exportar fechas al calendario del teléfono (.ics)</button><div class="note">Incluye tus pagos pendientes, el día de cobro y lo programado, con aviso un día antes.</div>`;
  return { title: 'Calendario', sub: 'Pagos, cobros y lo que viene', body: h };
}
function schedT(sel) {
  const o = sel.closest('.pb'), t = sel.value;
  o.querySelector('#sr_cat').hidden = t !== 'gasto'; o.querySelector('#sr_goal').hidden = t !== 'ahorro'; o.querySelector('#sr_amt').hidden = t === 'recordatorio';
  o.querySelector('#sr_hint').textContent = { gasto: 'Gasto futuro: queda programado hasta que lo confirmes.', ingreso: 'Ingreso futuro (un pago que esperas): suma a tu mes cuando lo confirmes.', ahorro: 'Aporte de ahorro: entra a la meta que elijas cuando lo confirmes.', deseo: 'Se crea como deseo y empieza su espera de 30 días hoy. Saldrá en el calendario el día que cumpla.', recordatorio: 'Un aviso en el calendario, sin monto.' }[t];
}
function schedSheet(dateISO, id) {
  const x = id ? S.sched.find(y => y.id === id) : { id: uid(), date: dateISO || todayISO(), type: 'gasto', title: '', amount: 0, cat: cats()[0], goalId: null, _new: true };
  if (!x) return;
  const col = (S.sgoals || []).find(g => g.colchon);
  sheet(x._new ? 'Agregar al calendario' : 'Editar programado', `<label>¿Qué es?</label><select name="type" onchange="schedT(this)">${['gasto', 'ingreso', 'ahorro', 'deseo', 'recordatorio'].map(t => `<option value="${t}" ${x.type === t ? 'selected' : ''}>${EVI[t]} ${EVN[t]}</option>`).join('')}</select>
   <label>Descripción</label><input name="title" value="${esc(x.title)}" placeholder="Ej: cena de cumpleaños, pago de cliente">
   <div id="sr_amt" ${x.type === 'recordatorio' ? 'hidden' : ''}><label>Monto RD$</label><input name="amount" inputmode="decimal" value="${x.amount || ''}"></div>
   <div id="sr_cat" ${x.type === 'gasto' ? '' : 'hidden'}><label>Categoría</label><select name="cat">${(cats().includes(x.cat) || !x.cat ? cats() : [...cats(), x.cat]).map(c => `<option ${x.cat === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select></div>
   <div id="sr_goal" ${x.type === 'ahorro' ? '' : 'hidden'}><label>Para qué meta</label><select name="goal">${(S.sgoals || []).map(g => `<option value="${g.id}" ${(x.goalId || (col && col.id)) === g.id ? 'selected' : ''}>${esc(g.name)}</option>`).join('')}</select></div>
   <label>Fecha</label><input name="date" type="date" value="${x.date}">
   <div id="sr_hint" class="note"></div>
   <button class="btn" data-sa="save">Guardar</button>${x._new ? '' : '<button class="btn s" data-sa="done">Hecho</button><button class="btn d" data-sa="del">Eliminar</button>'}`, {
    save: (b, o) => {
      const t = val(o, 'type'), title = val(o, 'title').trim(), a = num(val(o, 'amount')), d = val(o, 'date') || todayISO();
      if (!title) return toast('Ponle una descripción');
      if (t !== 'recordatorio' && a <= 0) return toast('Pon el monto');
      if (t === 'deseo') { S.wishes.push({ id: uid(), name: title, price: a, note: '', added: todayISO(), status: 'espera' }); if (!x._new) S.sched = S.sched.filter(y => y !== x); save(); closeSheet(); render(); return toast('Deseo agregado. Listo el ' + fdate(isoDate(addDays(new Date(), WAIT)))); }
      if (x._new && t !== 'recordatorio' && d <= todayISO()) { realize({ type: t, title, amount: a, cat: val(o, 'cat'), goalId: val(o, 'goal') || null, date: d }); save(); closeSheet(); render(); return toast('Anotado'); }
      Object.assign(x, { type: t, title, amount: t === 'recordatorio' ? 0 : a, cat: val(o, 'cat'), goalId: val(o, 'goal') || null, date: d });
      if (x._new) { delete x._new; S.sched.push(x); }
      save(); closeSheet(); render(); toast('Programado para el ' + fdate(d));
    },
    done: () => { closeSheet(); doneSched(x.id); },
    del: () => { S.sched = S.sched.filter(y => y !== x); save(); closeSheet(); render(); }
  });
  schedT($('#sheet [name=type]'));
}
function realize(x) {
  if (x.type === 'gasto') S.expenses.push({ id: uid(), date: x.date, desc: x.title, cat: x.cat || cats()[0], amount: x.amount, note: '' });
  else if (x.type === 'ingreso') (S.extras = S.extras || []).push({ id: uid(), date: x.date, desc: x.title, amount: x.amount, usd: null });
  else if (x.type === 'ahorro') { const g = (S.sgoals || []).find(y => y.id === x.goalId) || (S.sgoals || []).find(y => y.colchon); (S.smoves = S.smoves || []).push({ id: uid(), date: x.date, amount: x.amount, note: x.title, goalId: g ? g.id : null }); }
}
function doneSched(id) {
  const x = S.sched.find(y => y.id === id); if (!x) return;
  if (x.type !== 'recordatorio') realize(Object.assign({}, x, { date: x.date < todayISO() ? x.date : todayISO() }));
  S.sched = S.sched.filter(y => y !== x); save(); render(); toast(x.type === 'recordatorio' ? 'Listo' : 'Anotado: ' + money(x.amount));
}
function schedCard() {
  const lim = isoDate(addDays(new Date(), 7)), list = (S.sched || []).filter(x => x.date <= lim).sort((a, b) => a.date.localeCompare(b.date));
  if (!list.length) return '';
  return `<div class="card"><h3>Programado <small>próximos 7 días</small></h3>${list.map(x => { const n = daysTo(parseD(x.date)); return `<div class="row"><span style="font-size:20px;width:26px;text-align:center;flex:none">${EVI[x.type]}</span><div class="mid tap" data-act="schedEdit" data-id="${x.id}"><div class="t">${esc(x.title)}</div><small>${n < 0 ? 'vencido hace ' + (-n) + ' d' : n === 0 ? 'hoy' : n === 1 ? 'mañana' : fdate(x.date)} · ${EVN[x.type].toLowerCase()}</small></div><div class="r">${x.amount ? '<b>' + money(x.amount) + '</b>' : ''}<button class="btn sm" data-act="schedDone" data-id="${x.id}" style="margin-top:3px">Hecho</button></div></div>`; }).join('')}</div>`;
}
function icsExport() {
  const td = todayISO(), ev = [], ymd = iso => iso.replace(/-/g, ''), clean = t => String(t).replace(/[,;\n]/g, ' ');
  Object.keys(S.months).forEach(k => {
    const mm = S.months[k]; if (mm.closed) return;
    mm.items.forEach(it => { if (!it.due || it.status === 'pagado' || it.status === 'noaplica' || amt(it) <= 0) return; const d = isoDate(dueDate(k, it)); if (d >= td) ev.push([d, (it.kind === 'ahorro' ? 'Ahorro: ' : it.kind === 'pago' ? 'Pago: ' : 'Gasto: ') + it.concept + ' (' + money(amt(it)) + ')']); });
    if (!mm.cobrado) { const d = k + '-' + pad(Math.min(+S.settings.payday || 30, new Date(+k.slice(0, 4), +k.slice(5, 7), 0).getDate())); if (d >= td) ev.push([d, 'Día de cobro']); }
  });
  (S.sched || []).forEach(x => { if (x.date >= td) ev.push([x.date, EVN[x.type] + ': ' + x.title + (x.amount ? ' (' + money(x.amount) + ')' : '')]); });
  if (!ev.length) return toast('No hay fechas por delante');
  const st = new Date().toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z';
  const L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Finanzas//ES', 'CALSCALE:GREGORIAN'];
  ev.forEach((e, i) => L.push('BEGIN:VEVENT', 'UID:fin' + i + '-' + ymd(e[0]) + '@finanzas', 'DTSTAMP:' + st, 'DTSTART;VALUE=DATE:' + ymd(e[0]), 'SUMMARY:' + clean(e[1]), 'BEGIN:VALARM', 'TRIGGER:-P1D', 'ACTION:DISPLAY', 'DESCRIPTION:' + clean(e[1]), 'END:VALARM', 'END:VEVENT'));
  L.push('END:VCALENDAR'); download('finanzas-fechas.ics', L.join('\r\n'), 'text/calendar'); toast(ev.length + ' fechas exportadas');
}

/* ---------- informe del mes ---------- */
function reportData(k) {
  const m = S.months[k], s = m.snapshot || snapshot(m), by = s.byCat || {};
  return { name: monthName(k), income: s.income || 0, planned: s.planned || 0, paid: s.paid || 0, free: s.spentFree || 0, saved: s.saved || 0, debts: (s.debts || []).reduce((a, d) => a + (+d.saldo || 0), 0), top: Object.keys(by).sort((a, b) => by[b] - by[a]).slice(0, 3).map(c => [c, by[c]]) };
}
function reportText(k) {
  const r = reportData(k);
  return `Informe de ${r.name}\nIngreso: ${money(r.income)}\nPlan: ${money(r.planned)}\nPagado: ${money(r.paid)}\nGastos libres: ${money(r.free)}\nAhorrado: ${money(r.saved)}\nDeudas: ${money(r.debts)}` + (r.top.length ? '\nEn qué más gasté: ' + r.top.map(t => t[0] + ' ' + money(t[1])).join(', ') : '');
}
async function shareReport(k) {
  const r = reportData(k), cs = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim() || '#000', cv = document.createElement('canvas'); cv.width = 1080; cv.height = 1350;
  const g = cv.getContext('2d'), F = 'system-ui,-apple-system,Segoe UI,Roboto,Arial,sans-serif';
  g.fillStyle = cs('--bg'); g.fillRect(0, 0, 1080, 1350);
  g.fillStyle = cs('--hd'); g.fillRect(0, 0, 1080, 230); g.fillStyle = cs('--ac'); g.fillRect(0, 222, 1080, 8);
  g.fillStyle = cs('--hdt'); g.font = '700 74px ' + F; g.fillText('Informe del mes', 70, 110); g.font = '500 46px ' + F; g.globalAlpha = .8; g.fillText(r.name, 70, 180); g.globalAlpha = 1;
  const rows = [['Ingreso', r.income], ['Plan del mes', r.planned], ['Pagado', r.paid], ['Gastos libres', r.free], ['Ahorrado', r.saved], ['Deudas pendientes', r.debts]];
  let y = 330; rows.forEach((x, i) => { g.fillStyle = cs('--card'); g.beginPath(); g.roundRect(60, y - 62, 960, 100, 22); g.fill(); g.fillStyle = cs('--mu'); g.font = '500 38px ' + F; g.fillText(x[0], 95, y + 2); g.fillStyle = cs('--tx'); g.font = '700 46px ' + F; g.textAlign = 'right'; g.fillText(money(x[1]), 985, y + 4); g.textAlign = 'left'; y += 122; });
  if (r.top.length) { g.fillStyle = cs('--h3'); g.font = '700 38px ' + F; g.fillText('En qué más gasté', 70, y + 40); g.font = '500 40px ' + F; r.top.forEach((t, i) => { g.fillStyle = cs('--tx'); g.fillText(t[0], 70, y + 105 + i * 66); g.fillStyle = cs('--ac'); g.textAlign = 'right'; g.fillText(money(t[1]), 1010, y + 105 + i * 66); g.textAlign = 'left'; }); }
  g.fillStyle = cs('--mu'); g.font = '500 32px ' + F; g.fillText('Finanzas ' + APP_VERSION, 70, 1300);
  const blob = await new Promise(res => cv.toBlob(res, 'image/png')), name = 'informe-' + k + '.png';
  try { const f = new File([blob], name, { type: 'image/png' }); if (navigator.canShare && navigator.canShare({ files: [f] })) { await navigator.share({ files: [f], title: 'Informe de ' + r.name }); return; } } catch (e) { if (e && e.name === 'AbortError') return; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500); toast('Imagen guardada en Descargas');
}
function copyText(t) { try { navigator.clipboard.writeText(t).then(() => toast('Copiado'), () => toast('No se pudo copiar')); } catch (e) { toast('No se pudo copiar'); } }

/* ---------- respaldo / importar ---------- */
function exportData() { const c = JSON.parse(JSON.stringify(S)); c.settings.pinHash = null; c.settings.pinSalt = null; return JSON.stringify({ app: 'finanzas', version: APP_VERSION, exported: new Date().toISOString(), data: c }, null, 1); }
function fileName() { return 'finanzas-respaldo-' + todayISO() + '.json'; }
function download(name, text, type) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500); }
function backupNow() { download(fileName(), exportData(), 'application/json'); S.settings.lastBackup = new Date().toISOString(); save(); toast('Respaldo guardado en Descargas'); render(); }
async function shareBackup() {
  try { const f = new File([exportData()], fileName(), { type: 'application/json' }); if (navigator.canShare && navigator.canShare({ files: [f] })) { await navigator.share({ files: [f], title: 'Respaldo Finanzas' }); S.settings.lastBackup = new Date().toISOString(); save(); render(); } else toast('Tu navegador no puede compartir archivos'); } catch (e) { }
}
function csv() {
  const q = v => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"'; const L = [];
  L.push(['PAGOS'].map(q).join(',')); L.push(['Mes', 'Concepto', 'Tipo', 'Monto RD$', 'Estado', 'Vence (día)', 'Fecha pagado'].map(q).join(','));
  monthKeys().forEach(k => S.months[k].items.forEach(i => L.push([monthName(k), i.concept, KINDS[i.kind], amt(i), ST[i.status], i.due || '', i.paidDate || ''].map(q).join(','))));
  L.push(''); L.push(['GASTOS LIBRES'].map(q).join(',')); L.push(['Fecha', 'Descripción', 'Categoría', 'Monto RD$', 'Descontado de', 'Comentario'].map(q).join(','));
  S.expenses.slice().sort((a, b) => a.date.localeCompare(b.date)).forEach(e => L.push([e.date, e.desc, e.cat, e.amount, e.track ? trackName(e.track) : '', e.note || ''].map(q).join(',')));
  L.push(''); L.push(['DEUDAS'].map(q).join(',')); L.push(['Deuda', 'Saldo RD$', 'Estimado'].map(q).join(','));
  S.debts.forEach(d => L.push([d.name, d.saldo, d.est ? 'sí' : 'no'].map(q).join(',')));
  L.push(''); L.push(['INGRESOS EXTRA'].map(q).join(',')); L.push(['Fecha', 'Descripción', 'Monto RD$'].map(q).join(','));
  (S.extras || []).slice().sort((a, b) => a.date.localeCompare(b.date)).forEach(e => L.push([e.date, e.desc, e.usd ? Math.round(e.usd * rate()) : e.amount].map(q).join(',')));
  L.push(''); L.push(['AHORRO'].map(q).join(',')); L.push(['Fecha', 'Nota', 'Meta', 'Monto RD$'].map(q).join(','));
  (S.smoves || []).slice().sort((a, b) => a.date.localeCompare(b.date)).forEach(x => { const g = (S.sgoals || []).find(y => y.id === x.goalId); L.push([x.date, x.note, g ? g.name : '', x.amount].map(q).join(',')); });
  L.push(''); L.push(['DESEOS'].map(q).join(',')); L.push(['Deseo', 'Precio RD$', 'Estado', 'Agregado', 'Mes planeado'].map(q).join(','));
  (S.wishes || []).forEach(w => L.push([w.name, w.price, { espera: 'En espera', planeado: 'Planeado', comprado: 'Comprado' }[w.status] || w.status, w.added, w.monthKey ? monthName(w.monthKey) : ''].map(q).join(',')));
  L.push(''); L.push(['PROGRAMADOS'].map(q).join(',')); L.push(['Fecha', 'Tipo', 'Descripción', 'Monto RD$'].map(q).join(','));
  (S.sched || []).slice().sort((a, b) => a.date.localeCompare(b.date)).forEach(x => L.push([x.date, EVN[x.type] || x.type, x.title, x.amount || ''].map(q).join(',')));
  L.push(''); L.push(['COMENTARIOS'].map(q).join(',')); L.push(['Fecha', 'Comentario'].map(q).join(','));
  (S.notes || []).slice().sort((a, b) => a.date.localeCompare(b.date)).forEach(n => L.push([n.date, n.text].map(q).join(',')));
  download('finanzas-' + todayISO() + '.csv', '﻿' + L.join('\n'), 'text/csv;charset=utf-8'); toast('CSV listo (ábrelo con Excel)');
}
function importText(t) {
  try {
    const j = JSON.parse(t), d = j.data || j; if (!d || !d.months || !d.debts) throw 0;
    ask(`Se reemplazarán los datos de esta app con el archivo (${Object.keys(d.months).length} meses, ${d.debts.length} deudas, ${(d.expenses || []).length} gastos). ¿Continuar?`, 'Importar', () => {
      const pin = { pinHash: S.settings.pinHash, pinSalt: S.settings.pinSalt };
      S = Object.assign(blank(), d, { settings: Object.assign(blank().settings, d.settings || {}, pin) }); S.settings.lastBackup = new Date().toISOString();
      view = { tab: 'hoy', sub: null, month: null, lmonth: null, hmonth: null }; S.mig = +d.mig || 0; migrate(); save(); render(); toast('Datos importados');
    });
  } catch (e) { toast('Ese archivo no es un respaldo válido'); }
}

/* ---------- PIN ---------- */
async function sha(s) { const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)); return Array.from(new Uint8Array(b)).map(x => x.toString(16).padStart(2, '0')).join(''); }
let hiddenAt = 0;
function showLock() {
  if (!S.settings.pinHash) return;
  const l = $('#lock'); l.hidden = false;
  l.innerHTML = `<div class="bigball">${ball(64)}</div><h2>Finanzas</h2><div>Ingresa tu PIN</div><input id="pin" type="password" inputmode="numeric" maxlength="8" autocomplete="off"><div class="err" id="perr"></div><button class="btn" id="pgo">Entrar</button>`;
  const go = async () => { const v = $('#pin').value; if (await sha(S.settings.pinSalt + v) === S.settings.pinHash) { l.hidden = true; l.innerHTML = ''; } else { $('#perr').textContent = 'PIN incorrecto'; $('#pin').value = ''; } };
  $('#pgo').onclick = go; $('#pin').addEventListener('keydown', e => { if (e.key === 'Enter') go(); }); setTimeout(() => $('#pin') && $('#pin').focus(), 50);
}
function pinSheet() {
  sheet(S.settings.pinHash ? 'Cambiar PIN' : 'Crear PIN', `<label>Nuevo PIN (4 a 8 números)</label><input name="p1" type="password" inputmode="numeric" maxlength="8"><label>Repítelo</label><input name="p2" type="password" inputmode="numeric" maxlength="8"><div class="note">Si lo olvidas, la única salida es borrar los datos y restaurar un respaldo. Haz uno antes.</div><button class="btn" data-sa="ok">Guardar PIN</button>`, {
    ok: async (b, o) => { const a = val(o, 'p1'), c = val(o, 'p2'); if (!/^\d{4,8}$/.test(a)) return toast('Usa de 4 a 8 números'); if (a !== c) return toast('No coinciden'); const salt = uid() + uid(); S.settings.pinSalt = salt; S.settings.pinHash = await sha(salt + a); save(); closeSheet(); render(); toast('PIN activado'); }
  });
}
function pinOff() {
  sheet('Quitar PIN', `<label>PIN actual</label><input name="p" type="password" inputmode="numeric" maxlength="8"><button class="btn d" data-sa="ok">Quitar PIN</button>`, {
    ok: async (b, o) => { if (await sha(S.settings.pinSalt + val(o, 'p')) !== S.settings.pinHash) return toast('PIN incorrecto'); S.settings.pinHash = null; S.settings.pinSalt = null; save(); closeSheet(); render(); toast('PIN quitado'); }
  });
}

/* ---------- acciones ---------- */
const A = {
  tab: d => { closeDrawer(); view.tab = d.t; view.sub = null; render(); $('#app').scrollTop = 0; },
  go: d => { if (view.tab !== 'mas') view.from = view.tab; view.tab = 'mas'; view.sub = d.sub; closeDrawer(); render(); $('#app').scrollTop = 0; },
  transfer: () => transferSheet(),
  simRun: () => { view.simx = num($('#simx').value); render(); },
  calSel: d => { view.cal.sel = d.d; render(); },
  calNav: d => { const c = view.cal, n = new Date(c.y, c.m + +d.n, 1), t = new Date(); c.y = n.getFullYear(); c.m = n.getMonth(); c.sel = (c.y === t.getFullYear() && c.m === t.getMonth()) ? todayISO() : c.y + '-' + pad(c.m + 1) + '-01'; render(); },
  calToday: () => { const t = new Date(); view.cal = { y: t.getFullYear(), m: t.getMonth(), sel: todayISO() }; render(); },
  schedNew: d => schedSheet(d.d), schedEdit: d => schedSheet(null, d.id), schedDone: d => doneSched(d.id), calIcs: icsExport,
  syncRec: d => { const n = syncRecurring(d.m); save(); render(); toast(n ? 'Se agregaron ' + n + ' concepto' + (n > 1 ? 's' : '') + ' a los meses siguientes' : 'Los meses siguientes ya tienen todo'); },
  menu: openDrawer, menuClose: closeDrawer,
  back: () => { view.tab = view.from && view.from !== 'mas' ? view.from : 'hoy'; view.sub = null; render(); $('#app').scrollTop = 0; },
  setMonth: d => { view.month = d.k; render(); }, setLMonth: d => { view.lmonth = d.k; render(); }, setHMonth: d => { view.hmonth = d.k; render(); }, setAMonth: d => { view.amonth = d.k; render(); },
  toggle: d => { const it = S.months[d.m].items.find(i => i.id === d.i); setStatus(it, it.status === 'pagado' ? 'pendiente' : 'pagado'); save(); render(); const dd = it.debtId && debt(it.debtId); toast(it.status !== 'pagado' ? 'Pago deshecho' : dd && dd.saldo <= 0 ? '¡Triple! ' + dd.name + ' saldada' : it.kind === 'ahorro' ? '¡Tiro libre! Ahorro guardado' : '¡Canasta!'); },
  itemEdit: d => itemSheet(d.m, d.i), itemNew: d => itemSheet(d.m),
  expNew: d => expSheet(null, d.track), expEdit: d => expSheet(d.id),
  debtEdit: d => debtSheet(d.id), debtNew: () => debtSheet(),
  cobro: d => cobroSheet(d.k), checkin: () => checkinSheet(),
  closeMonth: d => closeSheetMonth(d.m),
  planMonth: () => { const ks = monthKeys(); if (!ks.length) return; const last = ks[ks.length - 1]; const n = makeNext(last); view.month = n.key; save(); render(); toast(monthName(n.key) + ' creado'); },
  histDetail: d => { const m = S.months[d.k], s = m.snapshot || {}; sheet(monthName(d.k), `<div class="row"><div class="mid"><div class="t">Ingreso</div></div><div class="r"><b>${money(s.income)}</b></div></div><div class="row"><div class="mid"><div class="t">Plan</div></div><div class="r"><b>${money(s.planned)}</b></div></div><div class="row"><div class="mid"><div class="t">Pagado</div></div><div class="r"><b>${money(s.paid)}</b></div></div><div class="row"><div class="mid"><div class="t">Gastos libres</div></div><div class="r"><b>${money(s.spentFree)}</b></div></div><div class="row"><div class="mid"><div class="t">Ahorrado en colchón</div></div><div class="r"><b>${money(s.saved)}</b></div></div>
    <h3 style="margin:14px 0 4px;font-size:13px">Conceptos</h3>${m.items.map(i => `<div class="row"><div class="mid"><div class="t" style="font-weight:500">${esc(i.concept)}</div></div><div class="r"><b>${money(amt(i))}</b>${pillFor(m, i)}</div></div>`).join('')}
    ${(s.track || []).length ? `<h3 style="margin:14px 0 4px;font-size:13px">Presupuestos por concepto</h3>${s.track.map(t => `<div class="row"><div class="mid"><div class="t" style="font-weight:500">${esc(t.concept)}</div><small>Presupuesto ${money(t.budget)}</small></div><div class="r"><b class="${t.spent > t.budget ? 'rd' : ''}">${money(t.spent)}</b></div></div>`).join('')}` : ''}
    <h3 style="margin:14px 0 4px;font-size:13px">Libres por categoría</h3>${Object.keys(s.byCat || {}).map(c => `<div class="row"><div class="mid">${esc(c)}</div><div class="r"><b>${money(s.byCat[c])}</b></div></div>`).join('') || '<div class="empty">Sin gastos.</div>'}
    <button class="btn" data-sa="rep">Compartir informe (imagen)</button><button class="btn s" data-sa="reptxt">Copiar resumen (texto)</button><button class="btn s" data-sa="reopen">Reabrir mes</button>`, { rep: () => shareReport(d.k), reptxt: () => copyText(reportText(d.k)), reopen: () => { m.closed = false; save(); closeSheet(); render(); } }); },
  saveSettings: () => { const r = num($('#s_rate').value); if (r <= 0) return toast('Tasa inválida'); S.settings.rate = r; S.settings.payday = Math.min(31, Math.max(1, num($('#s_pay').value) || 30)); S.settings.weekly = num($('#s_wk').value); S.settings.meta = $('#s_meta').value.trim() || S.settings.meta; save(); toast('Ajustes guardados'); render(); },
  setGap: d => { S.settings.gap = d.v === 'true'; save(); applyTheme(); render(); },
  setPal: d => { S.settings.pal = d.p; save(); applyTheme(); render(); },
  setTheme: d => { S.settings.theme = d.t; save(); applyTheme(); render(); },
  backupNow, shareBackup, csv,
  importPick: () => $('#file').click(),
  startEmpty: () => sheet('Primer mes', `<label>Mes</label><input name="k" type="month" value="${todayISO().slice(0, 7)}"><label>Ingreso mensual US$</label><input name="u" inputmode="decimal" value="2000"><button class="btn" data-sa="ok">Crear</button>`, { ok: (b, o) => { const k = val(o, 'k'); if (!k) return; S.months[k] = { key: k, incomeUsd: num(val(o, 'u')), income: 0, cobrado: false, cobradoFecha: null, closed: false, items: [] }; save(); closeSheet(); render(); } }),
  wipe: () => ask('Se borrarán TODOS los datos de este teléfono (deudas, meses, gastos). Esto no se puede deshacer. ¿Hiciste un respaldo?', 'Borrar todo', () => { const pin = { pinHash: S.settings.pinHash, pinSalt: S.settings.pinSalt }; S = blank(); Object.assign(S.settings, pin); save(); view = { tab: 'hoy', sub: null }; render(); }, true),
  extraNew: () => extraSheet(), extraEdit: d => extraSheet(d.id),
  noteAdd: () => { const t = ($('#hnote').value || '').trim(); if (!t) return toast('Escribe un comentario'); S.notes.push({ id: uid(), date: todayISO(), text: t }); save(); render(); toast('Comentario guardado'); },
  noteEdit: d => noteSheet(d.id),
  notesAll: () => { const all = S.notes.slice().sort((a, b) => (b.date + b.id).localeCompare(a.date + a.id)); sheet('Todos los comentarios', all.map(n => `<div class="row tap" data-sa="ed" data-id="${n.id}"><div class="mid"><div class="t" style="font-weight:500;white-space:pre-wrap">${esc(n.text)}</div><small>${fdate(n.date)}</small></div></div>`).join(''), { ed: b => noteSheet(b.dataset.id) }); },
  saveIn: () => moveSheet(null, false), saveOut: () => moveSheet(null, true), moveEdit: d => moveSheet(d.id),
  goalNew: () => goalSheet(), goalEdit: d => goalSheet(d.id),
  incEdit: d => { const m = S.months[d.m]; if (!m) return; sheet('Ingreso de ' + monthName(d.m), `<label>Ingreso del mes en dólares (US$)</label><input name="u" inputmode="decimal" value="${m.incomeUsd || ''}"><label>o ingreso fijo en pesos (RD$)</label><input name="i" inputmode="decimal" value="${m.incomeUsd ? '' : m.income || ''}"><div class="note">Si pones dólares se convierten con la tasa de Ajustes (${S.settings.rate}). Los ingresos extra se suman aparte.</div><label class="sw"><input name="fut" type="checkbox"> Aplicar también a los meses siguientes sin cerrar</label><button class="btn" data-sa="ok">Guardar</button>`, { ok: (b, o) => { const u = num(val(o, 'u')), i = num(val(o, 'i')); if (u <= 0 && i <= 0) return toast('Pon un monto'); const fut = chkv(o, 'fut'); monthKeys().forEach(k => { if (k === d.m || (fut && k > d.m && !S.months[k].closed)) { S.months[k].incomeUsd = u || null; S.months[k].income = u ? 0 : i; } }); save(); closeSheet(); render(); toast('Ingreso actualizado'); } }); },
  wishNew: () => wishSheet(), wishEdit: d => wishSheet(d.id), wishPlan: d => wishPlanSheet(d.id),
  catsEdit: catsSheet,
  pinSet: pinSheet, pinOff
};
document.addEventListener('click', e => { const t = e.target.closest('[data-act]'); if (!t || t.closest('#sheet')) return; const f = A[t.dataset.act]; if (f) f(t.dataset); });
$('#file').addEventListener('change', e => { const f = e.target.files[0]; if (!f) return; const r = new FileReader(); r.onload = () => importText(r.result); r.readAsText(f); e.target.value = ''; });
document.addEventListener('visibilitychange', () => { if (document.hidden) hiddenAt = Date.now(); else { if (S.settings.pinHash && hiddenAt && Date.now() - hiddenAt > 60000) showLock(); if (swReg) swReg.update().catch(() => { }); render(); } });

/* ---------- inicio, almacenamiento persistente y actualizaciones ---------- */
let swReg = null;
function showUpdate(w) {
  const u = $('#upd'); u.hidden = false; u.innerHTML = '<span>Hay una versión nueva</span><button id="updgo">Actualizar</button>';
  $('#updgo').onclick = () => { w.postMessage('SKIP_WAITING'); };
}
if ('serviceWorker' in navigator) {
  let reloading = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (reloading) return; reloading = true; location.reload(); });
  navigator.serviceWorker.register('sw.js').then(reg => {
    swReg = reg;
    if (reg.waiting && navigator.serviceWorker.controller) showUpdate(reg.waiting);
    reg.addEventListener('updatefound', () => { const w = reg.installing; w && w.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) showUpdate(w); }); });
  }).catch(() => { });
}
try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (e) { }
migrate();
applyTheme();
render();
try {
  const q = new URLSearchParams(location.search), a = q.get('add'), t = q.get('tab'), gg = q.get('go');
  if (a || t || gg) { history.replaceState(null, '', location.pathname); if (t === 'des') A.go({ sub: 'deseos' }); else if (t && TABS.some(x => x[0] === t)) { view.tab = t; render(); } if (gg === 'calendario') { view.tab = 'cal'; render(); } else if (gg && MENU.some(x => x[2] === gg)) A.go({ sub: gg }); if (a === 'gasto') setTimeout(() => expSheet(), 250); }
} catch (e) { }
showLock();
