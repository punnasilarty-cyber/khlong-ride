// ระบบรอบเกม: กระเป๋ามะม่วง ภารกิจ ร้านค้า ยศ ตรา และการบันทึก (เก็บในเบราว์เซอร์เครื่องนี้)
const $ = id => document.getElementById(id), KEY = 'khlong-save';
const fmt = n => Math.floor(n).toLocaleString();
export const save = { v: 1, bag: 0, own: ['bike0', 'scarf0'], bike: 0, scarf: 0, up: { magnet: 0, boost: 0, heart: 0 }, done: {}, slots: [], total: { mango: 0, dist: 0, gate: 0, near: 0, hop: 0, drift: 0, fall: 0, runs: 0 }, best: { dist: 0, chain: 0 }, badge: [] };
try { const s = JSON.parse(localStorage.getItem(KEY)); if (s?.v === 1) for (const k in save) if (s[k] != null) save[k] = Array.isArray(save[k]) || typeof save[k] !== 'object' ? s[k] : { ...save[k], ...s[k] }; } catch { }
export const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch { } };

// ---------- ภารกิจ: ทำค้างไว้ 3 อย่างเสมอ เสร็จแล้วได้อย่างใหม่ที่ยากขึ้น  run = นับใหม่ทุกรอบ  best = เอาค่าสูงสุด
const GOALS = {
  mango: { run: 1, n: [30, 70, 130, 200], pay: [60, 110, 180, 280], t: n => `เก็บมะม่วง ${n} ลูกในรอบเดียว` },
  gate: { n: [2, 6, 12, 25], pay: [80, 160, 260, 450], t: n => `ส่งของให้ครบ ${n} บ้าน` },
  hop: { n: [5, 15, 35, 70], pay: [50, 100, 180, 300], t: n => `กระโดดข้ามสิ่งกีดขวาง ${n} ครั้ง` },
  drift: { n: [100, 300, 800, 1800], pay: [60, 120, 200, 340], t: n => `ไถลรวม ${n} เมตร` },
  near: { n: [4, 12, 30, 60], pay: [60, 120, 210, 340], t: n => `เฉียดฉิว ${n} ครั้ง` },
  dist: { run: 1, n: [600, 1500, 3000, 5000], pay: [70, 150, 280, 480], t: n => `ปั่นให้ถึง ${fmt(n)} ม. ในรอบเดียว` },
  chain: { best: 1, n: [2, 3, 4, 5], pay: [50, 90, 150, 260], t: n => `ทำท่าต่อเนื่อง ×${n}` },
  gift: { n: [2, 6, 14, 30], pay: [60, 110, 190, 320], t: n => `เก็บน้ำอ้อยหรือร่ม ${n} ครั้ง` },
};
const ORDER = Object.keys(GOALS), goal = k => { const d = save.done[k] || 0, G = GOALS[k], i = Math.min(d, 3), x = 1.4 ** Math.max(0, d - 3), n = G.best ? G.n[i] : Math.round(G.n[i] * x / 5) * 5 || G.n[i]; return { n: d < 4 ? G.n[i] : n, pay: Math.round(G.pay[i] * x / 10) * 10, run: G.run, best: G.best, text: G.t(d < 4 ? G.n[i] : n) }; };
const refill = () => { save.slots = save.slots.filter(s => GOALS[s.k]); for (const k of [...ORDER].sort((a, b) => (save.done[a] || 0) - (save.done[b] || 0))) { if (save.slots.length >= 3) break; if (!save.slots.some(s => s.k === k) && !(GOALS[k].best && (save.done[k] || 0) > 3)) save.slots.push({ k, p: 0 }); } };
refill();

// ---------- ร้านค้า
export const PAINT = [['แดงชาด', '#d8432f', 0], ['เขียวใบตอง', '#2f9e5b', 150], ['ฟ้าน้ำทะเล', '#2388d8', 150], ['เหลืองดอกคูน', '#f2b01e', 250], ['ม่วงอัญชัน', '#6a4bc4', 350], ['ทองวัด', '#d9a441', 700]];
export const SCARF = [['แดง', '#c8322c', 0], ['น้ำเงิน', '#2456a8', 120], ['เขียว', '#2c7a48', 120], ['บานเย็น', '#c42f7c', 200], ['ดำ', '#2c2a36', 300]];
export const UP = { magnet: ['ตะกร้าใหญ่', 'ดูดมะม่วงจากไกลขึ้น', [200, 500, 1000]], boost: ['โซ่ลื่น', 'แรงส่งหลังไถลอยู่นานขึ้น', [200, 500, 1000]], heart: ['ใจสู้', 'หัวใจสูงสุดเพิ่มขึ้น 1 ดวง', [400, 1200]] };
export const maxLives = () => 3 + save.up.heart;

// ---------- ยศและตรา
const RANK = [[0, 'เด็กฝึกส่งของ'], [5, 'คนส่งของประจำซอย'], [20, 'มือวางริมคลอง'], [50, 'เจ้าถิ่นสองฝั่งคลอง'], [120, 'ตำนานริมคลอง']];
export const rank = () => { const n = save.total.gate, i = RANK.findLastIndex(r => n >= r[0]); return { name: RANK[i][1], next: RANK[i + 1], n, from: RANK[i][0] }; };
const BADGE = [['ก้าวแรก', 'ส่งของหลังแรก', () => save.total.gate >= 1], ['สวนมะม่วง', 'เก็บมะม่วงรวม 1,000 ลูก', () => save.total.mango >= 1000], ['ขาไถล', 'ไถลรวม 1 กม.', () => save.total.drift >= 1000], ['เส้นยาแดง', 'เฉียดฉิว 50 ครั้ง', () => save.total.near >= 50], ['นักโดด', 'ข้ามพ้น 100 ครั้ง', () => save.total.hop >= 100], ['ท่าครบ', 'ทำท่าต่อเนื่อง ×5', () => save.best.chain >= 5], ['ทางไกล', 'ปั่น 3 กม. ในรอบเดียว', () => save.best.dist >= 3000], ['ล้มแล้วลุก', 'ล้มครบ 25 ครั้ง', () => save.total.fall >= 25]];

// ---------- เหตุการณ์จากเกม
let tell = () => { }, run = {}, finished = [];
export const onTell = f => { tell = f; };
export function begin() { run = {}; finished = []; save.total.runs++; for (const s of save.slots) if (GOALS[s.k].run) s.p = 0; }
export function ev(k, n = 1) {
  run[k] = (run[k] || 0) + n; if (k === 'mango') save.bag += n;
  if (k === 'chain') save.best.chain = Math.max(save.best.chain, n); else if (k in save.total) save.total[k] += n;
  if (k === 'dist') save.best.dist = Math.max(save.best.dist, run.dist);
  for (const s of save.slots) if (s.k === k) { const G = goal(k); s.p = G.best ? Math.max(s.p, n) : s.p + n; if (s.p >= G.n) { save.bag += G.pay; save.done[k] = (save.done[k] || 0) + 1; finished.push([G.text, G.pay]); s.k = null; tell(`ภารกิจสำเร็จ +${G.pay} มะม่วง`, 'win'); refill(); keep(); } }
  if (k !== 'dist') BADGE.forEach(([name,, ok], i) => { if (!save.badge.includes(i) && ok()) { save.badge.push(i); tell(`ได้ตรา "${name}"`, 'win'); } });
}
export const summary = () => ({ mango: run.mango || 0, finished });

// ---------- หน้าต่าง
let paintNow = () => { }, beep = () => { };
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const bar = (p, n) => { const b = el('div', 'bar'), i = el('i'); i.style.width = Math.min(100, p / n * 100) + '%'; b.append(i); return b; };
export function goals(box) { box.replaceChildren(...save.slots.map(s => { const G = goal(s.k), r = el('div', 'goal'), t = el('div', 'line'); t.append(el('span', '', G.text), el('b', '', `+${G.pay}`)); r.append(t, bar(s.p, G.n), el('small', '', `${fmt(Math.min(s.p, G.n))} / ${fmt(G.n)}`)); return r; })); }
const buy = (cost, ok) => { if (save.bag < cost) { beep(0); return false; } save.bag -= cost; ok(); keep(); beep(1); paintNow(); draw.shop(); return true; };
const draw = {
  goals() { goals($('goals')); },
  shop() {
    const paints = (key, list, box) => box.replaceChildren(...list.map(([name, c, cost], i) => {
      const id = key + i, own = save.own.includes(id), on = save[key] === i, b = el('button', 'swatch' + (on ? ' on' : '') + (!own && save.bag < cost ? ' dear' : '')), dot = el('i'); dot.style.background = c; b.type = 'button'; b.setAttribute('aria-pressed', on);
      b.append(dot, el('span', '', name), el('small', '', on ? 'ใช้อยู่' : own ? 'เปลี่ยน' : `${cost} มะม่วง`)); b.onclick = () => { if (own) { save[key] = i; keep(); paintNow(); beep(1); draw.shop(); } else buy(cost, () => { save.own.push(id); save[key] = i; }); }; return b;
    }));
    paints('bike', PAINT, $('paints')); paints('scarf', SCARF, $('scarves'));
    $('ups').replaceChildren(...Object.entries(UP).map(([k, [name, text, cost]]) => { const l = save.up[k], r = el('div', 'up'), a = el('div'), t = el('strong', '', name); t.append(el('span', 'pips', '●'.repeat(l) + '○'.repeat(cost.length - l))); a.append(t, el('small', '', text)); const b = el('button', 'buy', l < cost.length ? `${cost[l]} มะม่วง` : 'เต็มแล้ว'); b.type = 'button'; b.disabled = l >= cost.length || save.bag < cost[l]; b.onclick = () => buy(cost[l], () => save.up[k]++); r.append(a, b); return r; }));
    for (const e of document.querySelectorAll('[data-bag]')) e.textContent = fmt(save.bag);
  },
  book() {
    const r = rank(), T = save.total; $('rank').textContent = r.name; $('rankbar').replaceChildren(bar(r.next ? r.n - r.from : 1, r.next ? r.next[0] - r.from : 1), el('small', '', r.next ? `ส่งอีก ${r.next[0] - r.n} บ้าน เลื่อนเป็น "${r.next[1]}"` : 'ยศสูงสุดแล้ว'));
    $('stats').replaceChildren(...[['ส่งของแล้ว', fmt(T.gate) + ' บ้าน'], ['ปั่นรวม', (T.dist / 1000).toFixed(1) + ' กม.'], ['ไกลสุดในรอบเดียว', fmt(save.best.dist) + ' ม.'], ['มะม่วงรวม', fmt(T.mango) + ' ลูก'], ['เฉียดฉิว', fmt(T.near) + ' ครั้ง'], ['ไถลรวม', fmt(T.drift) + ' ม.']].flatMap(([a, b]) => { const d = el('div'); d.append(el('small', '', a), el('b', '', b)); return d; }));
    $('badges').replaceChildren(...BADGE.map(([n, t], i) => { const d = el('div', 'badge' + (save.badge.includes(i) ? ' got' : '')); d.append(el('strong', '', n), el('small', '', t)); return d; }));
  },
  set() { },
};
let back = null;
export function open(id) { back ||= document.activeElement; for (const p of document.querySelectorAll('.panel')) p.hidden = p.id !== 'p-' + id; $('sheet').hidden = false; draw.shop(); draw[id]?.(); $('sheet').querySelector('.panel:not([hidden]) .x').focus(); }
export function shut() { if ($('sheet').hidden) return false; $('sheet').hidden = true; back?.focus?.(); back = null; refresh(); return true; }
export function refresh() { for (const e of document.querySelectorAll('[data-bag]')) e.textContent = fmt(save.bag); $('myrank').textContent = rank().name; }
export function setup(o) {
  paintNow = o.paint; beep = o.beep; paintNow(); refresh(); keep();
  for (const b of document.querySelectorAll('[data-open]')) b.onclick = () => open(b.dataset.open);
  for (const b of document.querySelectorAll('.x')) b.onclick = shut; $('sheet').onclick = e => { if (e.target === $('sheet')) shut(); };
}
