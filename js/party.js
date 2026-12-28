// ปั่นกับเพื่อน: ทุกคนที่เปิดหน้านี้อยู่และกดเข้าร่วม แข่งบนถนนเส้นเดียวกัน
// ใช้ presence อย่างเดียว: ทุกเครื่องส่งสถานะเต็มของตัวเองซ้ำๆ ข้อความหายบ้างก็ไม่เพี้ยน  ข้อมูลจากคนอื่นเชื่อไม่ได้ ต้องผ่าน clean ก่อนเสมอ
import { THREE, clamp, ease, bendAt } from './core.js';
import { Rider } from './actors.js';
import { PAINT, SCARF, open as openPanel } from './systems.js';
import { NetRoom, newCode, isCode } from './net.js';

const $ = id => document.getElementById(id);
export const LEN = 1500, COUNT = 4000;
const LIMIT = 240000, SEATS = 5;
const NET = !window.claude?.use;   // นอก claude.ai: ต่อถึงกันตรงๆ ด้วยลิงก์ชวน
let code = '', why = '', G, room = null, state = NET ? 'on' : 'wait', joined = false, others = [], here = 1, myPeer = '', timer = 0, last = '';
const round = { n: 0, seed: 0, t0: 0, in: false, fin: 0, seen: new Map() };
export const elapsed = () => performance.now() - round.t0;
export const racing = () => round.in;
const tidy = t => [...String(t ?? '').replace(/[\p{C}]/gu, '').trim()].slice(0, 14).join('');
const num = (v, a, b) => typeof v === 'number' && isFinite(v) ? clamp(v, a, b) : a;
function clean(p) {
  const d = p.presence; if (d?.v !== 1 || p.kind !== 'viewer') return null;
  const q = Array.isArray(d.p) ? d.p : [], go = d.go && Number.isInteger(d.go.n) && d.go.n > 0 && d.go.n < 1e6 ? { n: d.go.n, seed: num(d.go.seed, 0, 65535) | 0, e: num(d.go.e, 0, 1e9) } : null;
  return { peer: p.peer, name: tidy(d.name) || 'เพื่อน', b: num(d.b, 0, PAINT.length - 1) | 0, f: num(d.f, 0, SCARF.length - 1) | 0, go, rd: num(d.rd, 0, 1e6) | 0, fin: num(d.fin, 0, 1e7), at: p.updatedAt, s: num(q[0], 0, LEN + 200), u: num(q[1], -3.4, 3.4), y: num(q[2], 0, 4), v: num(q[3], 0, 32), vu: num(q[4], -12, 12), yaw: num(q[5], -1, 1), fall: num(q[6], 0, 1) };
}

// ---------- ต่อห้อง
async function connect() {
  try { room = window.claude?.use ? await window.claude.use('room') : null; } catch { room = null; }
  if (!room) { state = 'off'; return paint(); }
  attach();
}
function attach() {
  const dead = e => { state = 'off'; if (NET) { room?.close(); room = null; state = 'on'; why = e?.full ? 'ห้องนี้เต็มแล้ว (เล่นได้ 6 คน)' : 'ต่อห้องไม่ได้ ลองใหม่อีกครั้ง'; } joined = false; others = []; clearInterval(timer); paint(); };
  const r = room; room.onPeers(({ peers }) => { if (r !== room) return; if (!NET) state = 'on'; here = peers.length; myPeer = peers.find(p => p.sameTab)?.peer || myPeer; others = peers.filter(p => !p.sameTab).map(clean).filter(Boolean); hear(); paint(); }, dead);
  room.onConnection(ok => { if (r === room && state !== 'off') { state = ok ? 'on' : 'wait'; paint(); } }, dead);
}
function send() {
  if (!room || !joined) return; const m = G.me(), r = (v, k = 100) => Math.round(v * k) / k;
  const d = { v: 1, name: $('pname').value ? tidy($('pname').value) : 'นักปั่น', b: m.b, f: m.f, go: round.n ? { n: round.n, seed: round.seed, e: Math.round(elapsed()) } : null, rd: round.in ? round.n : 0, fin: round.fin, p: round.in ? [r(m.s), r(m.u), r(m.y), r(m.v), r(m.vu), r(m.yaw), r(m.fall)] : null };
  room.presence(d).catch(() => { });
}
// ระหว่างแข่งส่ง 15 ครั้งต่อวินาที นอกนั้นวินาทีละครั้งพอ
let slow = 0; const beat = () => { if ((round.in && G.mode() === 'ride') || slow++ % 15 === 0) send(); if (slow % 8 === 0) paint(); };
function join() { if (state !== 'on' || joined) return; joined = true; why = ''; G.store.set('name', tidy($('pname').value)); if (NET) { const mine = !code; code ||= newCode(); G.store.set('host', mine ? code : G.store.get('host') || ''); history.replaceState(null, '', '#join=' + code); state = 'wait'; room = new NetRoom(code, G.store.get('host') === code); attach(); } clearInterval(timer); timer = setInterval(beat, 66); send(); hear(); paint(); }
function leave() { drop(); joined = false; clearInterval(timer); room?.presence({ v: null, name: null, b: null, f: null, go: null, rd: null, fin: null, p: null }).catch(() => { }); if (NET) { room?.close(); room = null; others = []; here = 1; code = ''; state = 'on'; why = ''; history.replaceState(null, '', location.pathname + location.search); } paint(); }

// ---------- รอบแข่ง: ใครกดเริ่มก็ได้ ทุกเครื่องบอกต่อว่ารอบนี้เริ่มมานานเท่าไร คนที่ยังทันนับถอยหลังเข้าแข่งได้
function hear() {
  if (!joined) return;
  for (const o of others) {
    const { go } = o; if (o.rd && o.rd === round.n) round.seen.set(o.peer, o); if (!go) continue;
    const e = go.e + Math.max(0, Date.now() - o.at), tie = go.n === round.n && go.seed < round.seed && e < COUNT && elapsed() < COUNT;
    if (go.n > round.n || tie) enter(go.n, go.seed, e);
  }
}
function enter(n, seed, e) {
  const busy = G.mode() === 'ride' && !(round.in && elapsed() < COUNT);
  Object.assign(round, { n, seed, t0: performance.now() - e, seen: new Map() });
  if (busy) { if (!round.in) G.toast('เพื่อนเริ่มแข่งแล้ว รอรอบหน้า'); drop_(); return; }
  round.fin = 0; round.in = e < COUNT - 400; if (!round.in) return;
  for (const o of others) if (o.rd === n) round.seen.set(o.peer, o);
  const line = [myPeer, ...others.map(o => o.peer)].sort(); G.begin(seed, [0, 1.3, -1.3, 2.6, -2.6][line.indexOf(myPeer) % 5]); send();
}
// กำลังแข่งรอบเก่าอยู่แล้วมีรอบใหม่เข้ามา: ปั่นต่อคนเดียวจนจบ
const drop_ = () => { if (round.in) { round.in = false; round.fin = 0; } };
export function drop() { drop_(); hide(); send(); paint(); }
const busyRace = () => round.n && elapsed() < LIMIT && others.some(o => o.rd === round.n && !o.fin);
const ready = () => joined && state === 'on' && others.length > 0 && !busyRace();
export function start() { if (!ready()) return false; enter(Math.max(round.n, ...others.map(o => o.go?.n || 0)) + 1, Math.random() * 65536 | 0, 0); return true; }
export function finish() { round.fin = Math.max(1, Math.round(elapsed())); send(); const r = table(), i = r.findIndex(x => x.me); return { place: i + 1, of: r.length, ms: round.fin }; }

// ---------- ตารางอันดับ
export function table() {
  const now = new Set(others.filter(o => o.rd === round.n).map(o => o.peer)), m = G.me();
  return [{ me: true, name: 'คุณ', s: m.s, fin: round.fin }, ...[...round.seen.values()].filter(o => o.fin || now.has(o.peer))].sort((a, b) => (a.fin || 1e9) - (b.fin || 1e9) || b.s - a.s);
}
// คนที่ตามหลังไกลได้ลมส่งเล็กน้อย จะได้ปั่นใกล้กัน
export const draft = s => { if (!round.in) return 0; let lead = s; for (const o of round.seen.values()) if (!o.fin) lead = Math.max(lead, o.s); return clamp((lead - s - 12) / 40) * 2; };
const clock = ms => `${Math.floor(ms / 60000)}:${(ms % 60000 / 1000).toFixed(1).padStart(4, '0')}`;
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
export function hud() { const t = table(), i = t.findIndex(x => x.me), s = t[i].s; return { place: i + 1, of: t.length, gaps: t.filter(x => !x.me).slice(0, SEATS).map(x => x.fin ? `${x.name} ถึงแล้ว` : `${x.name} ${x.s >= s ? '+' : '−'}${Math.round(Math.abs(x.s - s))} ม.`).join('\n') }; }

export function paint() {
  const sig = JSON.stringify([state, joined, code, why, room?.via, here, busyRace(), others.map(o => [o.peer, o.name, o.b, o.rd, o.fin]), round.in, G.mode(), round.fin, G.mode() === 'over' && round.in && table().map(x => x.fin || x.s | 0)]); if (sig === last) return; last = sig;
  const n = joined ? others.length + 1 : others.length;
  $('pcount').textContent = state === 'on' && n ? ` (${n})` : '';
  $('pnote').textContent = why ? why : NET && !joined ? code ? 'เพื่อนชวนคุณมาแข่ง ใส่ชื่อแล้วกดเข้าร่วม' : 'ใส่ชื่อ สร้างห้อง แล้วส่งลิงก์ให้เพื่อน' : NET && state === 'wait' ? 'กำลังหาเพื่อนในห้อง… อาจใช้เวลาสักครู่' : NET && !others.length ? 'ห้องพร้อมแล้ว ส่งลิงก์นี้ให้เพื่อน แล้วเปิดหน้านี้ค้างไว้' : state === 'wait' ? 'กำลังต่อกับเพื่อน…' : state === 'off' ? 'ตรงนี้ต่อกับเพื่อนไม่ได้ ต้องเปิดเกมจากลิงก์ claude.ai และเข้าสู่ระบบ Claude ก่อน' : joined ? others.length ? busyRace() ? 'กำลังแข่งกันอยู่ รอจบรอบนี้ก่อน' : 'พร้อมแล้ว ใครกดเริ่มก็ได้' : here > 1 ? 'มีคนเปิดหน้านี้อยู่ รอเขากดเข้าร่วม' : 'รอเพื่อนเปิดลิงก์เดียวกันแล้วกดเข้าร่วม' : others.length ? `มีเพื่อนรออยู่ ${others.length} คน` : 'ใส่ชื่อแล้วกดเข้าร่วม';
  $('pjoin').textContent = joined ? 'ออกจากห้อง' : NET && !code ? 'สร้างห้อง' : 'เข้าร่วม'; $('pinvite').hidden = !(NET && joined); $('plink').value = code ? location.origin + location.pathname + '#join=' + code : ''; $('pip').hidden = !NET; $('pway').textContent = NET && room?.via === 'relay' ? 'เน็ตนี้ต่อตรงไม่ได้ กำลังส่งผ่านทางสำรอง ภาพเพื่อนอาจช้ากว่าปกติ' : ''; $('pjoin').disabled = state !== 'on' && !joined; $('pname').disabled = joined; $('pstart').disabled = !ready();
  $('plist').replaceChildren(...(joined ? [{ name: tidy($('pname').value) || 'นักปั่น', me: 1, b: G.me().b }] : []).concat(others).map(o => { const r = el('div', 'mate'), i = el('i'); i.style.background = PAINT[o.b][1]; r.append(i, el('span', '', o.name), el('small', '', o.me ? 'คุณ' : o.rd && o.rd === round.n && !o.fin ? 'กำลังแข่ง' : 'พร้อม')); return r; }));
  if (round.in && G.mode() === 'over') { $('board').replaceChildren(...table().map((x, i) => [x, i]).filter(([x, i]) => x.me || i < 6).slice(-7).map(([x, i]) => { const r = el('div', 'mate' + (x.me ? ' me' : '')); r.append(el('b', '', i + 1), el('span', '', x.name), el('small', '', x.fin ? clock(x.fin) : `กำลังปั่น ${Math.floor(x.s)} ม.`)); return r; })); $('again').disabled = !ready(); }
}

// ---------- วาดเพื่อนในโลก: เดินหน้าตามความเร็วล่าสุดแล้วค่อยๆ เข้าหาตำแหน่งจริง จึงไม่กระตุก
const seats = new Map(), spare = [], v = new THREE.Vector3();
const free = (k, x) => { x.r.root.visible = false; x.tag.hidden = true; seats.delete(k); spare.push(x); };
const hide = () => { for (const [k, x] of [...seats]) free(k, x); };
export function update(dt, at, C, T) {
  if (!round.in) { if (seats.size) hide(); return; }
  const list = others.filter(o => o.rd === round.n).slice(0, SEATS);
  for (const [k, x] of [...seats]) if (!list.some(o => o.peer === k)) free(k, x);
  C.updateMatrixWorld();
  for (const o of list) {
    let x = seats.get(o.peer);
    if (!x) { x = spare.pop(); if (!x) { x = { r: new Rider(G.tex), tag: el('div', 'tag') }; G.scene.add(x.r.root); $('tags').append(x.tag); } x.r.dress(PAINT[o.b][1], SCARF[o.f][1]); x.tag.textContent = o.name; Object.assign(x, { s: o.s, u: o.u, y: o.y, tilt: 0 }); seats.set(o.peer, x); }
    const age = clamp((Date.now() - o.at) / 1000, 0, .4), ts = o.s + o.v * age, tu = clamp(o.u + o.vu * age, -3.3, 3.3), r = x.r;
    x.s = Math.abs(ts - x.s) > 12 ? ts : ease(x.s + o.v * dt, ts, 6, dt); x.u = ease(x.u, tu, 9, dt); x.y = ease(x.y, o.y, 16, dt);
    x.tilt = ease(x.tilt, clamp(-o.vu * .05 - bendAt(x.s) * o.v * o.v * .055 - o.yaw * .48, -.62, .62), 8, dt);
    const p = at(x.s, x.u, x.y); r.root.position.set(p.x, p.y, p.z); r.root.rotation.set(Math.atan(p.g), -p.a - o.vu / Math.max(8, o.v) * .8 - o.yaw, 0, 'YXZ'); r.lean.rotation.z = o.fall ? 0 : x.tilt;
    const d = r.root.position.distanceTo(C.position); r.root.visible = d > 2.3 && d < 260;
    if (r.root.visible && d < 70) { r.tumble(o.fall); r.pose(dt, o.v, o.v > 17 ? 1 : 0, x.y > .05 ? 1 : 0, T, o.vu / 5.6); }
    v.set(p.x, p.y + 2.2, p.z).project(C); const on = r.root.visible && d < 120 && v.z < 1 && Math.abs(v.x) < 1; x.tag.hidden = !on; if (on) x.tag.style.transform = `translate(${((v.x + 1) * innerWidth / 2).toFixed(1)}px,${((1 - v.y) * innerHeight / 2).toFixed(1)}px) translate(-50%,-100%)`;
  }
}
export function setup(api) {
  G = api; $('pname').value = G.store.get('name') || `นักปั่น ${10 + Math.random() * 90 | 0}`;
  $('pjoin').onclick = () => joined ? leave() : join(); $('pstart').onclick = start; $('pname').onkeydown = e => { if (e.key === 'Enter') join(); }; 
  $('pcopy').onclick = async () => { const e = $('plink'); try { await navigator.clipboard.writeText(e.value); } catch { e.select(); document.execCommand('copy'); } $('pcopy').textContent = 'คัดลอกแล้ว'; setTimeout(() => { $('pcopy').textContent = 'คัดลอกลิงก์'; }, 1600); };
  $('pshare').hidden = !navigator.share; $('pshare').onclick = () => navigator.share({ title: 'ปั่นริมคลอง', text: 'มาปั่นแข่งกัน', url: $('plink').value }).catch(() => { });
  if (NET) { invited(); addEventListener('hashchange', invited); } else connect(); paint();
}
// เปิดจากลิงก์ชวน: เด้งหน้าต่างให้ใส่ชื่อ ยังไม่ต่อกับใครจนกว่าจะกดเข้าร่วม
function invited() { const c = location.hash.startsWith('#join=') ? location.hash.slice(6) : ''; if (!isCode(c) || c === code) return; if (joined) leave(); code = c; history.replaceState(null, '', '#join=' + c); paint(); if (G.mode() !== 'ride') setTimeout(() => openPanel('party')); }
export const peek = () => ({ room, state, joined, others, round, seats });
