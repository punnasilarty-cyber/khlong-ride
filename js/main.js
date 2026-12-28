// ประกอบเกม: ลูปหลัก ฟิสิกส์ กล้อง ภาพสะท้อน และเอฟเฟกต์ภาพ
import { THREE, U, HALF, place, bendAt, clamp, mix, sst, ease, rng } from './core.js';
import { bakeNoise, bakeSky, quad, run } from './sky.js';
import { World } from './world.js';
import { Rider, KINDS, makeThing, makeMango, makeGift, makeArch } from './actors.js';
import { Spray } from './fx.js';
import { bakeRelief } from './relief.js';
import { Air, Shafts } from './air.js';
import * as snd from './audio.js';
import * as sys from './systems.js';
import * as party from './party.js';

const $ = id => document.getElementById(id);
const coarse = matchMedia('(pointer:coarse)').matches, calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
const store = { get best() { try { return +localStorage.getItem('khlong-best') || 0; } catch { return 0; } }, set best(v) { try { localStorage.setItem('khlong-best', v); } catch { } }, get(k) { try { return localStorage.getItem('khlong-' + k); } catch { return null; } }, set(k, v) { try { localStorage.setItem('khlong-' + k, v); } catch { } } };
const rest = t => { if ($('load')) $('load').textContent = t; return new Promise(r => setTimeout(r, 30)); };

const R = new THREE.WebGLRenderer({ canvas: $('c'), antialias: false, powerPreference: 'high-performance' });
R.outputColorSpace = THREE.LinearSRGBColorSpace;
const scene = new THREE.Scene(), C = new THREE.PerspectiveCamera(62, 1, .1, 900), MC = new THREE.PerspectiveCamera();
scene.matrixWorldAutoUpdate = true; MC.matrixAutoUpdate = MC.matrixWorldAutoUpdate = false;
const mirrorTex = { value: null }, res = { value: new THREE.Vector2(1, 1) };
await rest('กำลังระบายสีท้องฟ้า…');
const noise = bakeNoise(R); bakeRelief(R); const sky = bakeSky(R, coarse); scene.add(sky);
await rest('กำลังปลูกต้นไม้…');
const world = new World(scene, mirrorTex, res, coarse);
await rest('กำลังสูบลมยาง…');
const tex = await new THREE.TextureLoader().loadAsync(new URL('../img/rider.webp', import.meta.url).href); tex.flipY = false; tex.colorSpace = THREE.NoColorSpace; tex.anisotropy = 8;
const rider = new Rider(tex); scene.add(rider.root); const arch = makeArch(); arch.visible = false; scene.add(arch);

// ---------- เงาแดดจริง: วาดโลกจากมุมของดวงอาทิตย์ก่อนหนึ่งรอบ
// ชั้นใกล้คมชัด วาดทุกเฟรม ชั้นไกลกว้าง วาดทุกสามเฟรมแล้วเลื่อนตามโลก
const makeShadow = (S, span, u) => { const t = new THREE.WebGLRenderTarget(S, S, { depthTexture: new THREE.DepthTexture(S, S, THREE.UnsignedIntType) }), d = t.depthTexture; d.compareFunction = THREE.LessEqualCompare; d.minFilter = d.magFilter = THREE.LinearFilter; U['uSh' + u].value = d; U['uShD' + u].value = 1 / S; const c = new THREE.OrthographicCamera(-span, span, span, -span, 1, 300); c.layers.set(1); return { t, S, span, c, m: U['uShM' + u].value, keep: new THREE.Matrix4(), at: { x: 0, y: 0, z: 0 } }; };
const near = makeShadow(coarse ? 1280 : 2048, 24, ''), wide = makeShadow(coarse ? 1024 : 2048, 100, '2'); let shot = 0;
function cast(o, mx, my, mz) {
  const sun = U.uSun.value, mid = new THREE.Vector3(mx, my, mz), px = 2 * o.span / o.S, c = o.c;
  c.position.copy(mid).addScaledVector(sun, 150); c.lookAt(mid); c.updateMatrixWorld();
  // เลื่อนทีละจุดภาพพอดี ขอบเงาจึงไม่ยุบยิบตอนโลกเคลื่อน
  const X = new THREE.Vector3().setFromMatrixColumn(c.matrixWorld, 0), Y = new THREE.Vector3().setFromMatrixColumn(c.matrixWorld, 1), w = new THREE.Vector3(now.x, now.y, now.z).add(c.position), f = v => { const d = w.dot(v); return Math.round(d / px) * px - d; };
  c.position.addScaledVector(X, f(X)).addScaledVector(Y, f(Y)); c.updateMatrixWorld();
  o.keep.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5 - .10 / 299 * (o.span > 50 ? 5 : 1.5), 0, 0, 0, 1).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse); Object.assign(o.at, { x: now.x, y: now.y, z: now.z }); o.m.copy(o.keep);
  R.setRenderTarget(o.t); R.setClearColor(0xffffff, 1); R.clear(); R.render(scene, c);
}
function castShadows() {
  const swap = []; scene.traverseVisible(o => { if (o.userData.cast) { swap.push(o, o.material); o.material = o.material.userData.cast; } });
  const f = now, k = Math.sin(f.a), l = -Math.cos(f.a); cast(near, k * 15 + 2, f.g * 15, l * 15);
  if (shot++ % 3 === 0) cast(wide, k * 70, f.g * 70, l * 70); else wide.m.copy(wide.keep).multiply(new THREE.Matrix4().makeTranslation(now.x - wide.at.x, now.y - wide.at.y, now.z - wide.at.z));
  for (let i = 0; i < swap.length; i += 2) swap[i].material = swap[i + 1];
}

// ---------- ชั้นเอฟเฟกต์ภาพ: แสงฟุ้งหลายขนาด เบลอตามการเคลื่อนที่จริง เส้นความเร็ว โทนสี
const v2 = () => ({ value: new THREE.Vector2() }), T1 = () => ({ value: null });
const bright = quad('precision highp float;varying vec2 vUv;uniform sampler2D uT;uniform vec2 uP;void main(){vec3 c=vec3(0.);for(int i=0;i<4;i++){vec2 o=vec2(i<2?-1.:1.,i%2==0?-1.:1.);c+=texture2D(uT,vUv+o*uP).rgb;}c*=.25;float l=max(c.r,max(c.g,c.b));gl_FragColor=vec4(c*smoothstep(.93,1.15,l),1.);}', { uT: T1(), uP: v2() });
const blur = quad('precision highp float;varying vec2 vUv;uniform sampler2D uT;uniform vec2 uP;void main(){vec3 c=texture2D(uT,vUv).rgb*4.;for(int i=0;i<8;i++){float a=float(i)*.7854;c+=texture2D(uT,vUv+vec2(cos(a),sin(a))*uP*1.7).rgb;}gl_FragColor=vec4(c/12.,1.);}', { uT: T1(), uP: v2() });
const film = quad(`precision highp float;precision highp sampler2D;varying vec2 vUv;uniform sampler2D uT,uZ,uG0,uG1,uG2,uAir;uniform vec2 uAs;uniform float uOn;uniform mat4 uBack;uniform vec2 uP;uniform float uShut,uRush,uFlash,uTime,uAsp,uHurt;
float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float air(vec2 uv,float d){vec2 p=uv*uAs-.5,f=fract(p),i=floor(p)+.5;float s=0.,k=0.;for(int y=0;y<2;y++)for(int x=0;x<2;x++){vec3 t=textureLod(uAir,(i+vec2(x,y))/uAs,0.).rgb;float w=(x==0?1.-f.x:f.x)*(y==0?1.-f.y:f.y)/(.02+abs(t.b-d)/d)+1e-5;s+=t.r*w;k+=w;}return s/k;}
void main(){vec2 q=vUv-.5;float r=length(q*vec2(uAsp,1.));vec4 t=texture2D(uT,vUv);vec3 c=t.rgb;float z=texture2D(uZ,vUv).r;
 {vec3 a=texture2D(uT,vUv+vec2(uP.x,0.)).rgb,b=texture2D(uT,vUv-vec2(uP.x,0.)).rgb,d=texture2D(uT,vUv+vec2(0.,uP.y)).rgb,e=texture2D(uT,vUv-vec2(0.,uP.y)).rgb;c=clamp(c+(c*4.-a-b-d-e)*.12,min(c,min(min(a,b),min(d,e))),max(c,max(max(a,b),max(d,e))));}
 // แต่ละจุดเบลอตามทางที่มันเพิ่งเคลื่อนมา ยกเว้นคนปั่น
 if(uShut>0.&&z<.99999){vec4 p=uBack*vec4(vec3(vUv,z)*2.-1.,1.);vec2 v=(vUv-(p.xy/p.w*.5+.5))*uShut*smoothstep(.12,.75,r)*t.a;float l=length(v*vec2(uAsp,1.));v*=min(1.,.050/max(l,1e-5));
  if(l>.0015){float j=h(gl_FragCoord.xy)-.5,k=1.;for(int i=-4;i<=4;i++){if(i==0)continue;vec4 s=texture2D(uT,clamp(vUv+v*(float(i)+j)*.125,.001,.999));c+=s.rgb*s.a;k+=s.a;}c/=k;}}
 if(uOn>0.)c*=mix(vec3(.26,.32,.54),vec3(1.),air(vUv,90./(900.-z*899.9)));
 c+=texture2D(uG0,vUv).rgb*.16+texture2D(uG1,vUv).rgb*.16+texture2D(uG2,vUv).rgb*.18;
 float an=atan(q.y,q.x*uAsp),fr=floor(uTime*14.),n=h(vec2(floor(an*44.),fr)),w=abs(fract(an*44.)-.5);c=mix(c,vec3(1.),step(.90,n)*smoothstep(.26,0.,w)*smoothstep(.62,1.05,r)*uRush*.35);
 float l=dot(c,vec3(.3,.59,.11));c=mix(vec3(l),c,1.07);c=mix(c,c*c*(3.-2.*c),.26*t.a*step(z,.99999)+.08);c*=mix(vec3(.95,.985,1.07),vec3(1.025,1.,.965),smoothstep(.10,.75,l));
 c*=1.-.20*smoothstep(.45,1.1,r);c=mix(c,vec3(.95,.2,.15),uHurt*smoothstep(.25,.9,r));c=mix(c,vec3(1.),uFlash);gl_FragColor=vec4(c+(h(gl_FragCoord.xy+fract(uTime)*61.)-.5)/255.,1.);}`,
  { uAir: T1(), uAs: v2(), uOn: { value: 0 }, uT: T1(), uZ: T1(), uG0: T1(), uG1: T1(), uG2: T1(), uBack: { value: new THREE.Matrix4() }, uP: v2(), uShut: { value: 0 }, uRush: { value: 0 }, uFlash: { value: 0 }, uHurt: { value: 0 }, uAsp: { value: 1 }, uTime: U.uTime });
const F = film.material.uniforms; let glow = [];
// สวิตช์เทียบก่อน-หลัง: เงาตามซอก ลำแดด ผิวนูน (จำค่าไว้ และพักเองเมื่อเครื่องช้ามาก)
const air = new Air(coarse), look = { ao: 1, beam: 1, relief: 1 };
for (const k in look) if (store.get('fx-' + k) === '0') look[k] = 0;

// ---------- ความละเอียด: ลดเองเมื่อเฟรมช้า
// หกระดับ: [ความละเอียด, ความหนาของหญ้า, เงาสะท้อนวาดทุกกี่เฟรม] จำระดับที่เครื่องนี้ไหวไว้ใช้รอบหน้า
const TIERS = [[1, 1, 1], [.88, .85, 1], [.77, .7, 2], [.67, .5, 2], [.58, .35, 2], [.5, .22, 3]];
let tier = clamp(+(store.get('tier') ?? (coarse ? 1 : 0)) | 0, 0, 5), scale = TIERS[tier][0], every = TIERS[tier][2], main, mir, times = [], drops_ = 0, good = 0, turn = 0;
function setTier(n) { tier = clamp(n, 0, 5); const re = scale !== TIERS[tier][0]; [scale, world.thick, every] = TIERS[tier]; store.set('tier', tier); if (re) size(); labels(); }
function size() {
  const w = innerWidth, h = innerHeight, d = Math.min(devicePixelRatio || 1, coarse ? 1.4 : 1.75) * scale;
  const W = Math.max(2, Math.round(w * d)), H = Math.max(2, Math.round(h * d));
  R.setPixelRatio(1); R.setSize(W, H, false);
  main?.depthTexture.dispose(); main?.dispose(); mir?.dispose(); glow.flat().forEach(t => t.dispose());
  main = new THREE.WebGLRenderTarget(W, H, { samples: coarse ? 2 : 4, depthTexture: new THREE.DepthTexture(W, H, THREE.UnsignedIntType) });
  mir = new THREE.WebGLRenderTarget(W * .6 | 0, H * .6 | 0); mirrorTex.value = mir.texture; res.value.set(W, H);
  glow = [4, 10, 26].map(k => [0, 1].map(() => new THREE.WebGLRenderTarget(Math.max(4, W / k | 0), Math.max(4, H / k | 0), { depthBuffer: false })));
  air.size(W, H); F.uAs.value.set(air.w, air.h);
  C.aspect = w / h; F.uAsp.value = w / h; F.uP.value.set(1 / W, 1 / H); C.updateProjectionMatrix();
}
const NAMES = { ao: 'เงาตามซอก', beam: 'ลำแดด', relief: 'ผิวนูน' };
function labels() { for (const b of document.querySelectorAll('[data-fx]')) { const k = b.dataset.fx; b.textContent = `${NAMES[k]}: ${!look[k] ? 'ปิด' : tier > 3 && k === 'ao' ? 'พัก' : 'เปิด'}`; b.setAttribute('aria-pressed', !!look[k]); } }
function setLook(k, v = !look[k]) { look[k] = v ? 1 : 0; store.set('fx-' + k, look[k]); U.uNM.value = look.relief; labels(); if (mode === 'ride' && !paused) toast(`${NAMES[k]}: ${v ? 'เปิด' : 'ปิด'}`); if (paused) draw(); }
U.uNM.value = look.relief; for (const b of document.querySelectorAll('[data-fx]')) b.onclick = () => setLook(b.dataset.fx); labels();
addEventListener('resize', () => { size(); if (paused) draw(); }); size(); world.thick = TIERS[tier][1];

// ---------- ของบนถนน (เตรียมไว้เป็นกอง แล้วหมุนเวียนใช้)
const pool = {}, live = [];
const take = kind => (pool[kind] ||= []).pop() || (kind === 'mango' ? makeMango() : KINDS[kind] ? makeThing(kind) : makeGift(kind));
const drop = it => { scene.remove(it.o); pool[it.gift || it.kind].push(it.o); };
const put = (kind, s, u, y = 0, gift) => { const o = take(gift || kind); scene.add(o); live.push({ kind, s, u, y, o, gift, done: false }); };   // gift = ของช่วย เก็บแบบมะม่วง
let rand = rng(1), laid = 0, giftAt = 0;
// ช่วงหลังส่งของแต่ละบ้าน ถนนโล่ง ให้ชมวิวกับมุมกล้องพิเศษ
const scenic = s => s > 480 && ((s % 500) > 490 || (s % 500) < 85);
function lay(upTo) {
  while (laid < upTo) {
    const hard = clamp((laid - 190) / 3000), lane = () => (rand() * 3 | 0) * 2.2 - 2.2, u = lane();
    if (scenic(laid)) { for (let i = 0; i < 6; i++) put('mango', laid + i * 2.2, Math.sin((laid + i * 2.2) / 9) * 2, .75); laid += 22; continue; }
    const roll = rand(), kind = roll < .3 ? 'baskets' : roll < .52 ? 'dog' : roll < .74 ? 'fence' : 'buffalo';
    put(kind, laid, u);
    if (rand() < hard * .5) put('baskets', laid + 1, u > 0 ? -2.2 : 2.2);
    // แถวมะม่วง: บางทีลอยเป็นโค้งเหนือสิ่งกีดขวาง ชวนให้กระโดด
    if (kind !== 'buffalo' && rand() < .6) for (let i = -2; i <= 2; i++) put('mango', laid + i * 2, u, 1.95 - i * i * .22);
    else { const v = u > 0 ? u - 2.2 : u + 2.2; for (let i = 0; i < 5; i++) put('mango', laid - 4 + i * 2, v, .75); }
    if (laid > giftAt) { giftAt = laid + 240 + rand() * 160; put('mango', laid + 13, lane(), .85, rand() < .6 ? 'juice' : 'umbrella'); }
    laid += mix(34, 27, hard) + rand() * 11;
  }
}

// ---------- น้ำบนถนน: สูตรเดียวกับที่วาด ถามได้ว่าตรงนี้แห้ง ชื้น หรือเป็นแอ่ง
const wetAt = (u, s) => noise(u * .42 + 9, s * .15 + 9, 0) * .72 + noise(u * .7, s * .7, 1) * .28 + .05 * sst(1, 2.6, Math.abs(u));
const fx = new Spray(scene), shafts = new Shafts(scene), q0 = {}, q1 = {}, now = place(0, 0, 0, {}), prev = { ...now };
const at = (s, u, h, o = q0) => { place(s, u, h, o); o.x -= now.x; o.y -= now.y; o.z -= now.z; return o; };
const rnd = (a = 1) => (Math.random() - .5) * 2 * a;
function wash(s, u, power, side = 0) {
  const p = at(s, u, .05), f = { x: Math.sin(p.a), z: -Math.cos(p.a) }, r = { x: Math.cos(p.a), z: Math.sin(p.a) }, fl = p.y;
  for (const k of side ? [side] : [-1, 1]) { const v = 1.5 + power * 1.6; fx.add(1, p.x + r.x * k * .06, p.y - .02, p.z + r.z * k * .06, r.x * k * v + f.x * g.v * .45, .5 + power * .8, r.z * k * v + f.z * g.v * .45, .16 + power * .26, .26 + power * .14, { g: 3, grow: 1.1, a: .85, floor: fl - .3 }); }
  for (let i = 0; i < 8 + power * 26; i++) { const k = side || Math.sign(rnd()), v = (.6 + Math.random() * 2.2) * (1 + power); fx.add(0, p.x + rnd(.08), p.y, p.z + rnd(.08), r.x * k * v * .7 + f.x * g.v * .35, Math.random() * (1.2 + power * 2.2), r.z * k * v * .7 + f.z * g.v * .35, .004 + Math.random() ** 2 * .017, .35 + Math.random() * .35, { floor: fl - .05 }); }
  if (power > .5) for (let i = 0; i < 2; i++) fx.add(3, p.x + rnd(.3), p.y + .25, p.z + rnd(.3), f.x * g.v * .3 + rnd(.5), .5, f.z * g.v * .3, .35, .55, { g: .6, grow: 1.6, a: .16 });
}
const ringAt = (s, u, size) => { const p = at(s, u, .045); fx.add(2, p.x, p.y, p.z, 0, 0, 0, size, .8, { g: 0, drag: 0, grow: 3.2, a: .55, nx: -Math.sin(p.a) * -p.g, nz: p.g * -Math.cos(p.a) }); };
const PETAL = ['#ff8a4a', '#ffd23f', '#f7a8c8', '#e2571f'].map(c => new THREE.Color(c));

// ---------- สถานะเกม
let g, mode = 'title', paused = false;
const keys = {}, tilt = { on: false, v: 0, zero: null };
function reset(seed = Date.now() & 0xffff) {
  live.splice(0).forEach(drop); fx.list.length = 0;
  g = { s: 0, u: 0, vu: 0, v: 9, y: 0, vy: 0, air: false, airT: 0, buffer: 0, coyote: 0, lives: sys.maxLives(), juice: 0, shield: false, safe: 0, mango: 0, combo: 0, comboT: 0, score: 0, gate: 500, slow: 1, shake: 0, land: 0, flash: 0, hurt: 0, over: 0, tilt: 0, fall: 0, drift: 0, driftS: 0, driftT: 0, side: 1, boost: 0, yaw: 0, wet: 0, chain: 0, chainT: 0, race: false, hold: false, beep: 0 };
  rand = rng(seed); laid = 45; giftAt = 130; world.reset(); place(0, 0, 0, now); Object.assign(prev, now); setShot('chase', true);
}
// ---------- ผู้กำกับกล้อง: b ถอยหลัง h สูง x เยื้องข้าง l จ้องไปข้างหน้ากี่เมตร lh จ้องสูงเท่าไร
const SHOTS = {
  title: { b: 3.0, h: .95, x: -1.45, l: 9, lh: 1.5, fov: 58, roll: .5 }, chase: { b: 3.35, h: 1.55, x: .35, l: 12, lh: 1.05, fov: 62, roll: 1 },
  low: { b: 2.75, h: .62, x: .85, l: 12, lh: 1.30, fov: 68, roll: 1.35 }, crane: { b: 5.4, h: 3.3, x: -.5, l: 17, lh: .2, fov: 60, roll: .8 },
  valley: { b: 2.7, h: 1.25, x: -1.5, l: 12, lh: 1.05, fov: 66, roll: 1.2 }, hill: { b: 2.7, h: 1.0, x: 1.55, l: 13, lh: 1.25, fov: 66, roll: 1.2 },
  wheel: { b: .95, h: .34, x: 1.0, l: 6, lh: .85, fov: 76, roll: 1 }, front: { b: -4.3, h: .85, x: 1.25, l: -4, lh: 1.25, fov: 50, roll: .6 },
};
const cam = { ...SHOTS.chase, tilt: 0, u: 0, y: 0, name: 'chase', nextAt: 90, cut: 0 };
function setShot(n, snap) { cam.name = n; if (snap) { Object.assign(cam, SHOTS[n]); cam.cut = 2; } }
function direct() {
  if (mode === 'title') { if (cam.name !== 'title') setShot('title', true); return; }
  if (mode === 'over' || g.fall) return;
  if (cam.name === 'title') setShot('chase', true);
  if (g.race) return cam.name !== 'chase' && setShot('chase');   // แข่งกัน ต้องเห็นทางตลอด
  const m = g.s % 500, special = cam.name === 'wheel' || cam.name === 'front', blocked = live.some(t => t.kind !== 'mango' && t.s > g.s && t.s < g.s + g.v * 1.7);
  // มุมที่มองไม่เห็นทางข้างหน้า ใช้เฉพาะช่วงถนนโล่งเท่านั้น
  if (special && (m > 52 || m < 1 || blocked)) { setShot('chase', true); cam.nextAt = g.s + 70; }
  else if (!special && !calm && g.s > 495 && m > 5 && m < 12 && !blocked) setShot((g.s / 500 | 0) % 2 ? 'front' : 'wheel', true);
  else if (!special && g.s > cam.nextAt) { const L = ['low', 'chase', 'valley', 'crane', 'hill', 'chase']; setShot(L[(g.s / 105 | 0) % L.length]); cam.nextAt = g.s + 105; }
}
let toastT = 0;
const toast = text => { const e = $('toast'); e.textContent = text; e.classList.add('on'); toastT = 1.4; };
// แต้มท่าต่อเนื่อง: ทำติดกันภายใน 4 วินาที คูณเพิ่มถึง 5 เท่า
function trick(name, pts) { g.chain = Math.min(5, g.chain + 1); sys.ev('chain', g.chain); g.chainT = 4; g.score += pts * g.chain; toast(`${name} +${pts}${g.chain > 1 ? ` ×${g.chain}` : ''}`); }

// ---------- ฟิสิกส์ก้าวละไม่เกิน 1/120 วินาที
function step(dt) {
  const playing = mode === 'ride' && !g.fall && !g.hold;
  let steer = clamp((keys.right ? 1 : 0) - (keys.left ? 1 : 0) + (tilt.on ? tilt.v : 0), -1, 1);
  if (mode === 'title') { const ahead = live.find(t => t.kind !== 'mango' && t.s > g.s && t.s - g.s < 22); const to = ahead ? (ahead.u > 0 ? ahead.u - 3 : ahead.u + 3) : 0; steer = clamp((to - g.u) * .8 - g.vu * .3 + bendAt(g.s) * 12, -1, 1); }
  if (g.hold) steer = 0;
  // ล้มแล้วลุก
  if (g.fall) { g.fall += dt / 2.1; if (mode === 'over') g.fall = Math.min(g.fall, .66); else if (g.fall >= 1) { g.fall = 0; g.safe = 1.8; g.v = 7; } }
  const bend = bendAt(g.s), top = keys.slow ? 6 : keys.fast ? 21 : Math.min(17, 12 + g.s / 600);
  const target = mode === 'over' || g.fall || g.hold ? 0 : mode === 'title' ? 8 : top + (g.boost > 0 ? 3.5 : 0) + (g.juice > 0 ? 4.5 : 0) + (g.race ? party.draft(g.s) : 0); g.boost -= dt; g.juice -= dt;
  g.v = ease(g.v, target, g.fall || mode === 'over' ? 3 : .8, dt);
  // ไถล: กดค้างพร้อมเลี้ยว ท้ายปัดออก เลี้ยวแคบขึ้นและไม่ถูกโค้งเหวี่ยง ปล่อยแล้วได้แรงส่ง
  const slide = playing && !g.air && keys.drift && steer !== 0 && g.v > 8;
  if (slide && !g.driftT) g.side = Math.sign(steer);
  g.drift = ease(g.drift, slide ? 1 : 0, 9, dt);
  if (slide) { g.driftT += dt; g.driftS += g.v * dt; g.v -= 1.1 * dt; g.score += g.v * dt; }
  else if (g.driftT && !(keys.drift && steer !== 0)) { if (g.driftT > .55 && playing) { g.boost = Math.min(1.6, .5 + g.driftT * .5) * (1 + (g.race ? 0 : .4 * sys.save.up.boost)); sys.ev('drift', Math.round(g.driftS)); snd.play('boost'); trick('ไถลสวย', Math.round(g.driftS / 5) * 5 + 10); } g.driftT = g.driftS = 0; }
  // โค้งเหวี่ยงออกข้าง ยิ่งเร็วยิ่งแรง
  const pull = clamp(-bend * g.v * g.v * .34, -2.8, 2.8) * (1 - g.drift);
  g.vu = ease(g.vu, mode === 'over' || g.fall ? 0 : steer * (5.8 + 2.6 * g.drift) + pull, g.air ? 3 : 9 - 4 * g.drift, dt);
  g.s += g.v * dt; g.u += g.vu * dt; g.yaw = ease(g.yaw, g.drift * g.side * .62, 8, dt);
  const edge = HALF - .35; if (Math.abs(g.u) > edge) { g.u = Math.sign(g.u) * edge; g.vu = 0; }
  // กระโดด: จำปุ่มไว้ครู่หนึ่ง และยังกระโดดได้หลังพ้นพื้นนิดเดียว
  g.buffer -= dt; g.coyote = g.air ? g.coyote - dt : .08;
  if (g.buffer > 0 && g.coyote > 0 && playing) { g.vy = 6.3; g.air = true; g.airT = 0; g.buffer = g.coyote = 0; snd.play('jump'); if (g.wet > .5) { wash(g.s, g.u, .6); snd.play('splash', .5); } }
  if (g.air) {
    g.airT += dt; g.vy -= (g.vy < 0 ? 16 : 13) * dt; g.y += g.vy * dt;
    if (g.y <= 0) { g.y = 0; g.air = false; g.land = 1; g.shake = Math.max(g.shake, .4); snd.play('land'); if (g.wet > .15) { wash(g.s + .5, g.u, .5 + g.wet); wash(g.s - .5, g.u, .5 + g.wet); ringAt(g.s, g.u, .5); snd.play('splash', 1); } }
  }
  g.safe -= dt; g.comboT -= dt; if (g.comboT <= 0) g.combo = 0; g.chainT -= dt; if (g.chainT <= 0) g.chain = 0;
  const reach = g.juice > 0 ? 4 : .7 + (g.race ? 0 : .6 * sys.save.up.magnet);
  for (const it of live) {
    const ds = it.s - g.s, du = Math.abs(it.u - g.u);
    if (it.done || ds > 26 || ds < -1.5 || !playing) continue;
    if (it.kind === 'mango') {
      if (it.gift) { if (ds < 1 && du < .95) { it.done = true; it.o.visible = false; sys.ev('gift'); snd.play('gate'); if (it.gift === 'juice') { g.juice = 6; toast('น้ำอ้อย! มะม่วงนับสองเท่า'); } else { g.shield = true; toast('ได้ร่ม กันล้มได้หนึ่งครั้ง'); } } continue; }
      if (reach > .7 && ds < 7 && du < reach && du > .1) { it.u = ease(it.u, g.u, 7, dt); it.y = ease(it.y, g.y + .9, 5, dt); }
      if (ds < 1 && du < .7 && Math.abs(g.y + .9 - it.y) < .95) { const n = g.juice > 0 ? 2 : 1; sys.ev('mango', n); g.mango += n - 1; it.done = true; it.o.visible = false; g.mango++; g.combo++; g.comboT = 2; g.score += 10 * Math.min(5, 1 + (g.combo / 5 | 0)); snd.play('mango', g.combo); }
      continue;
    }
    if (!it.heard && ds < 24 && (it.kind === 'dog' || it.kind === 'buffalo')) { it.heard = true; if (Math.random() < .5) snd.play(it.kind); }
    const k = KINDS[it.kind], w = k.w + .2;
    if (Math.abs(ds) < .75 && du < w) {
      if (g.y > k.h * .8) { it.done = true; trick('ข้ามพ้น', 50); sys.ev('hop'); }
      else if (g.safe <= 0 && g.shield) { it.done = true; g.shield = false; g.safe = 1.6; g.shake = .7; snd.play('land'); toast('ร่มช่วยไว้'); }
      else if (g.safe <= 0) { it.done = true; if (!g.race) g.lives--; sys.ev('fall'); g.fall = .001; g.combo = g.chain = 0; g.drift = g.driftT = g.driftS = 0; g.y = 0; g.air = false; g.shake = 1.4; g.hurt = .7; snd.play('hit'); if (g.wet > .15) { wash(g.s, g.u, 1.4); snd.play('splash', 1); } setShot('hill'); if (!g.lives) finish(); else toast('ล้มแล้วลุก ไปต่อ'); }
    } else if (ds < -.8 && !it.done) { it.done = true; if (du < w + .55 && g.safe <= 0 && g.v > 9) { trick('เฉียดฉิว', 30); sys.ev('near'); snd.play('near', it.u > g.u ? .7 : -.7); } }
  }
  if (playing && g.race && g.s >= party.LEN) return raceEnd();
  if (playing && mode === 'ride') {
    g.score += g.v * dt; sys.ev('dist', g.v * dt);
    if (g.s > g.gate) { g.score += 200; g.lives = Math.min(sys.maxLives(), g.lives + 1); g.flash = .4; snd.play('gate'); toast(`ส่งของถึงบ้านหลังที่ ${g.gate / 500} แล้ว +200`); g.gate += 500; sys.ev('gate'); sys.keep(); }
  }
}
let emit = 0, ringT = 0, petal = 0;
const eul = new THREE.Euler(0, 0, 0, 'YXZ');
function tick(real) {
  // เวลาช้าลงตรงจุดสูงสุดของการกระโดด และเสี้ยววินาทีแรกที่ล้ม
  g.slow = ease(g.slow, calm ? 1 : g.fall > 0 && g.fall < .16 ? .4 : g.air && Math.abs(g.vy) < 2.4 ? .58 : 1, 10, real);
  if (g.race) g.slow = 1;
  if (g.race && mode === 'ride') { const left = Math.ceil((party.COUNT - party.elapsed()) / 1000); g.hold = left > 0; if (left !== g.beep) { if (left > 0 && left < 4) { toast(left); snd.play('land'); } else if (left === 0) { toast('ไป!'); snd.play('bell'); } g.beep = left; } }
  const dt = real * g.slow; U.uTime.value += dt; const s0 = g.s;
  for (let left = dt; left > 1e-5; left -= 1 / 120) step(Math.min(left, 1 / 120));
  lay(g.s + 190); place(g.s, 0, 0, now);
  for (let i = live.length - 1; i >= 0; i--) { const t = live[i]; if (t.s < g.s - 8) { drop(t); live.splice(i, 1); t.o.visible = true; } }
  arch.visible = g.race && party.LEN - g.s < 230; if (arch.visible) { const p = at(party.LEN, 0, 0); arch.position.set(p.x, p.y, p.z); arch.rotation.set(0, -p.a, 0); }
  world.update(g.s, now); shafts.update(g.s, now);
  for (const t of live) {
    const p = at(t.s, t.u, t.y); t.o.position.set(p.x, p.y, p.z);
    if (t.kind === 'mango') { t.o.rotation.y = U.uTime.value * 2.6 + t.s; t.o.position.y += Math.sin(U.uTime.value * 3 + t.s) * .05; t.o.visible = !t.done && t.o.position.distanceToSquared(C.position) > 4; }
    else { t.o.rotation.order = 'YXZ'; t.o.rotation.set(Math.atan(p.g), -p.a, 0); }
  }
  // ตัวคน: เอียงเข้าโค้ง ท้ายปัดตอนไถล ยวบตอนลงพื้น กะพริบตอนเพิ่งลุก
  const bend = bendAt(g.s), p = at(g.s, g.u, g.y), T = U.uTime.value;
  g.tilt = ease(g.tilt, clamp(-g.vu * .050 - bend * g.v * g.v * .055 - g.drift * g.side * .30, -.62, .62), 8, dt);
  g.land = ease(g.land, 0, 8, dt);
  rider.root.position.set(p.x, p.y, p.z); rider.root.rotation.set(Math.atan(p.g), -p.a - g.vu / Math.max(8, g.v) * .8 - g.yaw, 0, 'YXZ');
  rider.lean.rotation.set(g.air ? clamp(g.vy * .045, -.2, .28) : 0, 0, g.fall ? 0 : g.tilt);
  rider.lean.scale.set(1 + g.land * .06, 1 - g.land * .12, 1);
  rider.tumble(g.fall); rider.pose(dt, g.v, keys.fast ? 1 : 0, g.air ? 1 : 0, T, g.vu / 5.6);
  U.uAt.value.set(now.x, now.z); world.wake.value.set(g.u, g.s, g.air ? 0 : clamp(g.v / 12), 0); world.blade.uniforms.uPress.value.set(p.x, p.z, .25, 0);
  rider.root.visible = g.safe <= 0 || mode === 'over' || Math.sin(g.safe * 30) > -.3;
  // น้ำจากล้อ เกิดเฉพาะตรงที่ถนนมีน้ำจริง
  g.wet = sst(.36, .47, wetAt(g.u, g.s)); fx.step(dt, now.x - prev.x, now.y - prev.y, now.z - prev.z); Object.assign(prev, now);
  if (!g.air && !g.fall) {
    emit += (g.s - s0) * g.wet * (.55 + g.drift * 1.6); while (emit > 1) { emit--; wash(g.s - .55, g.u, clamp(g.v / 30 + g.drift * .7, .15, 1.2), g.drift > .5 ? -g.side : 0); if (Math.random() < .10 + g.drift * .15) snd.play('splash', .1); }
    ringT += (g.s - s0) * g.wet; if (ringT > 1.5) { ringT = 0; ringAt(g.s - .5, g.u, .16); }
  }
  petal += dt * 3; while (petal > 1) { petal--; const o = at(g.s + 4 + Math.random() * 18, rnd(7), .8 + Math.random() * 3.4); fx.add(4, o.x, o.y, o.z, -.8 + rnd(.6), -.25, 1 + rnd(.6), .022 + Math.random() * .02, 3.2, { g: .12, drag: 0, c: PETAL[Math.random() * 4 | 0], a: .95 }); }

  // กล้อง: เข้าหามุมที่ผู้กำกับเลือกอย่างนุ่มๆ
  direct(); const S = SHOTS[cam.name], fast = sst(11, 21, g.v), tall = C.aspect < 1, r = cam.name === 'title' ? 9 : 1.6;
  for (const k of ['b', 'h', 'x', 'l', 'lh', 'fov', 'roll']) cam[k] = ease(cam[k], S[k], r, real);
  cam.u = ease(cam.u, g.u * .88, 7, real); cam.y = ease(cam.y, g.y, 6, real);
  const back = cam.b * (tall && cam.b > 0 ? 1.22 : 1) * (1 - fast * .12), sh = calm ? 0 : g.shake * .05, wob = calm ? 0 : fast * .012;
  const e = at(g.s - back, clamp(cam.u + cam.x * (tall ? .55 : 1), -3.7, 3.7), cam.h + (tall ? .35 : 0) + cam.y * .45, q0);
  C.position.set(e.x + Math.sin(T * 47) * sh, e.y + Math.sin(T * 1.3) * .02 + Math.sin(T * 39) * sh + Math.sin(T * 23) * wob, e.z);
  const l = at(g.s + cam.l, cam.u * .75 + (tall ? 0 : cam.x * -.10), cam.lh + cam.y * .3 + (g.fall ? -.4 : 0), q1); C.lookAt(l.x, l.y, l.z);
  cam.tilt = ease(cam.tilt, calm ? 0 : clamp(-bend * g.v * g.v * .030 - g.vu * .010 - g.drift * g.side * .07, -.20, .20), 3.2, real); C.rotateZ(cam.tilt * cam.roll * (cam.b < 0 ? -1 : 1));
  g.shake = ease(g.shake, 0, 6, real); party.update(real, at, C, T);
  const fov = cam.fov + (tall ? 11 : 0) + (calm ? 0 : fast * 12 + (g.boost > 0 ? 3 : 0)); if (Math.abs(C.fov - fov) > .01) { C.fov = fov; C.updateProjectionMatrix(); }

  g.flash = Math.max(0, g.flash - real * 1.4); g.hurt = Math.max(0, g.hurt - real * 1.3);
  const u = F; u.uRush.value = ease(u.uRush.value, calm || mode !== 'ride' ? 0 : sst(14, 22, g.v), 4, real); u.uFlash.value = g.flash; u.uHurt.value = g.hurt;
  if (toastT > 0 && (toastT -= real) <= 0) $('toast').classList.remove('on');
  hud(); snd.ride(real, { v: g.v, on: mode === 'ride' && !paused, calm: mode !== 'ride', wet: g.wet, air: g.air || g.fall > 0, drift: g.drift, coast: !keys.fast });
}
const VP = new THREE.Matrix4(), was = new THREE.Matrix4(), old = { x: 0, y: 0, z: 0, s: 0, t: -1 }, flip = new THREE.Matrix4();
function draw() {
  C.updateMatrixWorld(); const inv = sky.material.uniforms.uInv.value;
  sky.onBeforeRender = (r, s, c) => { inv.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse).invert(); sky.material.uniformsNeedUpdate = true; };
  castShadows(); R.setClearColor(0, 1);
  // โลกในกระจก: พลิกผ่านระนาบที่เอียงตามความชันของถนนข้างหน้า
  if (turn++ % every === 0) {
    const p = at(g.s + 22, 0, 0), n = new THREE.Vector3(0, 0, 0).crossVectors(new THREE.Vector3(Math.cos(now.a), 0, Math.sin(now.a)), new THREE.Vector3(p.x, p.y, p.z)).normalize(), { x, y, z } = n;
    flip.set(1 - 2 * x * x, -2 * x * y, -2 * x * z, 0, -2 * x * y, 1 - 2 * y * y, -2 * y * z, 0, -2 * x * z, -2 * y * z, 1 - 2 * z * z, 0, 0, 0, 0, 1);
    MC.projectionMatrix.copy(C.projectionMatrix); MC.projectionMatrixInverse.copy(C.projectionMatrixInverse);
    MC.matrixWorldInverse.multiplyMatrices(C.matrixWorldInverse, flip); MC.matrixWorld.copy(MC.matrixWorldInverse).invert();
    world.mirror(true); fx.mesh.visible = shafts.mesh.visible = false; U.uClip.value.set(x, y, z, -.02); R.setRenderTarget(mir); R.render(scene, MC); world.mirror(false);
  }
  fx.mesh.visible = true; shafts.mesh.visible = !!look.beam; U.uClip.value.set(0, 1, 0, -1e4); R.setRenderTarget(main); R.render(scene, C);
  let src = main.texture, i = 0; for (const [a, b] of glow) { const m = i++ ? blur : bright, u = m.material.uniforms; u.uT.value = src; u.uP.value.set(.5 / a.width, .5 / a.height); run(R, m, a); for (const [p, q] of [[a, b], [b, a]]) { const w = blur.material.uniforms; w.uT.value = p.texture; w.uP.value.set(1 / a.width, 1 / a.height); run(R, blur, q); } src = a.texture; }
  F.uOn.value = tier < 4 ? look.ao : 0; if (F.uOn.value) F.uAir.value = air.draw(R, C, main.depthTexture);
  // ตำแหน่งเดิมของทุกจุดในเฟรมก่อน ใช้คำนวณทางที่เบลอ
  VP.multiplyMatrices(C.projectionMatrix, C.matrixWorldInverse); const dt = U.uTime.value - old.t, ds = g.s - old.s;
  F.uBack.value.copy(was).multiply(new THREE.Matrix4().makeTranslation(now.x - old.x, now.y - old.y, now.z - old.z)).multiply(VP.clone().invert());
  F.uShut.value = !calm && cam.cut <= 0 && dt > 0 && dt < .2 && ds >= 0 && ds < 3 ? Math.min(1.2, .015 / dt) : 0; cam.cut--; was.copy(VP); Object.assign(old, { x: now.x, y: now.y, z: now.z, s: g.s, t: U.uTime.value });
  F.uT.value = main.texture; F.uZ.value = main.depthTexture; F.uG0.value = glow[0][0].texture; F.uG1.value = glow[1][0].texture; F.uG2.value = glow[2][0].texture; run(R, film, null);
}
let shownScore = -1;
function hud() {
  const s = Math.floor(g.score); if (s !== shownScore) $('score').textContent = (shownScore = s).toLocaleString();
  $('kmh').textContent = Math.round(g.v * 3.6); $('mango').textContent = g.mango;
  const pk = g.race ? party.hud() : null, gaps = pk ? pk.gaps : ''; if ($('gaps').textContent !== gaps) $('gaps').textContent = gaps;
  $('hearts').textContent = pk ? `ที่ ${pk.place}/${pk.of}` : '♥'.repeat(g.lives) + '♡'.repeat(Math.max(0, sys.maxLives() - g.lives));
  const have = [g.shield && 'ร่มกันล้ม', g.juice > 0 && `น้ำอ้อย ${Math.ceil(g.juice)} วิ`].filter(Boolean).join(' · '); if ($('have').textContent !== have) $('have').textContent = have;
  $('next').textContent = g.race ? `เส้นชัย ${Math.max(0, Math.ceil(party.LEN - g.s))} ม.` : `บ้านถัดไป ${Math.max(0, Math.ceil(g.gate - g.s))} ม.`;
  $('chain').textContent = g.chain > 1 ? `ต่อเนื่อง ×${g.chain}` : ''; $('chain').style.opacity = clamp(g.chainT);
}
function show(m) { mode = m; document.body.dataset.mode = m; document.body.classList.toggle('race', !!g.race); $('otitle').textContent = 'วันนี้พอแค่นี้'; $('again').textContent = g.race ? 'แข่งอีกรอบ' : 'ปั่นอีกรอบ'; $('again').disabled = false; }
const again = () => g.race ? party.start() : start();
function startRace(seed, u) { snd.wake(); sys.shut(); setPause(false); reset(seed); Object.assign(g, { race: true, hold: true, v: 0, u, beep: 9 }); cam.u = u; sys.begin(); show('ride'); toast('เตรียมตัว'); }
function raceEnd() {
  const r = party.finish(), pay = r.of > 1 ? r.place === 1 ? 80 : 30 : 0; sys.save.bag += pay; finish(); $('otitle').textContent = `เข้าเส้นชัยที่ ${r.place}`; $('fbest').textContent = pay ? `ได้รางวัล ${pay} มะม่วง` : ''; party.paint(); snd.play('gate');
}
function start() { party.drop(); snd.wake(); snd.play('bell'); tilt.zero = null; sys.shut(); reset(); sys.begin(); setPause(false); show('ride'); }
function finish() {
  const score = Math.floor(g.score), best = store.best; if (score > best) store.best = score;
  $('fscore').textContent = score.toLocaleString(); $('fdist').textContent = `${Math.floor(g.s)} ม.`; $('fmango').textContent = g.mango;
  $('fbest').textContent = score > best ? 'สถิติใหม่!' : `สถิติสูงสุด ${best.toLocaleString()}`;
  const sum = sys.summary(); $('done').replaceChildren(...sum.finished.map(([t, p]) => { const d = document.createElement('div'); d.textContent = `สำเร็จ: ${t}  +${p}`; return d; })); sys.goals($('left')); sys.keep(); sys.refresh();
  show('over'); g.over = performance.now();
}
function setPause(p) { paused = p && mode === 'ride'; document.body.classList.toggle('paused', paused); if (paused) { snd.ride(0, {}); sys.goals($('pgoals')); sys.keep(); } else sys.shut(); }
const jump = () => { if (mode === 'ride' && !paused) g.buffer = .16; };

// ---------- ปุ่ม
const MAP = { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowUp: 'fast', KeyW: 'fast', ArrowDown: 'slow', KeyS: 'slow', ShiftLeft: 'drift', ShiftRight: 'drift' };
addEventListener('keydown', e => {
  if (e.target.type === 'text' && e.code !== 'Escape') return;
  if (MAP[e.code]) { keys[MAP[e.code]] = true; e.preventDefault(); }
  if (!$('sheet').hidden) { if (e.code === 'Escape') sys.shut(); return; }
  if (e.code === 'Space' && e.target.tagName !== 'BUTTON') { e.preventDefault(); if (!e.repeat) jump(); }
  if (!e.repeat && { Digit1: 1, Digit2: 1, Digit3: 1 }[e.code]) setLook(['ao', 'beam', 'relief'][e.code.slice(-1) - 1]);
  if (e.code === 'Escape' || e.code === 'KeyP') setPause(!paused);
  if (e.code === 'Enter' && mode !== 'ride' && !e.repeat && e.target.tagName !== 'BUTTON') mode === 'over' ? again() : start();
});
addEventListener('keyup', e => { if (MAP[e.code]) keys[MAP[e.code]] = false; });
const loose = () => { for (const k in keys) keys[k] = false; };
addEventListener('blur', loose);
document.addEventListener('visibilitychange', () => { if (document.hidden) { loose(); setPause(true); } });
for (const b of document.querySelectorAll('[data-k]')) {
  const set = v => { const k = b.dataset.k; if (k === 'jump') { if (v) jump(); } else keys[k] = v; };
  b.addEventListener('pointerdown', e => { e.preventDefault(); b.setPointerCapture(e.pointerId); set(true); });
  for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(n, () => set(false));
  b.addEventListener('contextmenu', e => e.preventDefault());
}
$('go').onclick = start; $('again').onclick = again; $('resume').onclick = () => setPause(false);
const home = () => { party.drop(); setPause(false); sys.keep(); reset(); sys.refresh(); show('title'); }; $('home').onclick = home; $('quit').onclick = home;
sys.onTell(t => { setTimeout(() => { toast(t); snd.play('gate'); }, 700); });
sys.setup({ paint: () => { rider.dress(sys.PAINT[sys.save.bike][1], sys.SCARF[sys.save.scarf][1]); if (paused) draw(); }, beep: ok => { snd.wake(); snd.play(ok ? 'mango' : 'land', 7); } });
party.setup({ scene, tex, store, toast, mode: () => mode, begin: startRace, me: () => ({ s: g.s, u: g.u, y: g.y, v: paused || g.hold ? 0 : g.v, vu: paused ? 0 : g.vu, yaw: g.yaw, fall: g.fall, b: sys.save.bike, f: sys.save.scarf }) });
for (const [id, k] of [['vm', 'music'], ['vs', 'sound']]) { const e = $(id); e.value = store.get('vol-' + k) ?? 80; const f = () => { snd.volume(k, e.value / 80); store.set('vol-' + k, e.value); }; e.oninput = f; f(); }
$('pause').onclick = () => setPause(true);
$('snd').onclick = () => { snd.wake(); $('snd').textContent = snd.mute() ? 'เสียง: ปิด' : 'เสียง: เปิด'; };

// ปัดขึ้นตรงไหนก็ได้ = กระโดด
let swipe = null; const cv = $('c');
cv.addEventListener('pointerdown', e => { swipe = { y: e.clientY, x: e.clientX }; });
cv.addEventListener('pointermove', e => { if (swipe && swipe.y - e.clientY > 38 && swipe.y - e.clientY > Math.abs(e.clientX - swipe.x)) { swipe = null; jump(); } });
for (const n of ['pointerup', 'pointercancel']) cv.addEventListener(n, () => { swipe = null; });
// เลี้ยวด้วยการเอียงเครื่อง: ท่าที่ถืออยู่ตอนเริ่มคือกลาง แล้วค่อยๆ ปรับกลางตามมือ
const tiltText = t => { $('tilt').textContent = t; };
let heard = false;
function onTilt(e) {
  if (e.gamma == null || e.beta == null) return; heard = true;
  const o = (screen.orientation?.angle ?? window.orientation ?? 0) % 360, a = o === 90 ? e.beta : o === 270 || o === -90 ? -e.beta : o === 180 ? -e.gamma : e.gamma;
  if (tilt.zero == null) tilt.zero = a; tilt.zero += clamp(a - tilt.zero, -20, 20) * .002; const d = a - tilt.zero; tilt.v = clamp(Math.sign(d) * Math.max(0, Math.abs(d) - 2.5) / 17, -1, 1);
}
function tiltOff(msg) { tilt.on = false; tilt.v = 0; removeEventListener('deviceorientation', onTilt); store.set('tilt', 0); tiltText(msg || 'เลี้ยวด้วยการเอียง: ปิด'); document.body.classList.remove('tilting'); }
async function tiltOn() {
  try {
    // หน้า artifact ต้องขออนุญาตก่อนหนึ่งครั้ง (อนุญาตแล้วหน้าจะโหลดใหม่ จึงจำค่าไว้)
    if (window.claude?.use) { const p = await Promise.race([window.claude.use('permissions'), new Promise(r => setTimeout(r, 4000, null))]); if (p) { store.set('tilt', 1); await p.request(['motion']); } }
    if (window.DeviceOrientationEvent?.requestPermission && await window.DeviceOrientationEvent.requestPermission() !== 'granted') return tiltOff('เครื่องนี้ไม่อนุญาตให้ใช้การเอียง');
    heard = false; tilt.zero = null; addEventListener('deviceorientation', onTilt); await new Promise(r => setTimeout(r, 1000));
    if (!heard) return tiltOff('ที่นี่ใช้การเอียงไม่ได้ ใช้ปุ่มแทน');
    tilt.on = true; store.set('tilt', 1); tiltText('เลี้ยวด้วยการเอียง: เปิด'); document.body.classList.add('tilting');
  } catch { tiltOff('ที่นี่ใช้การเอียงไม่ได้ ใช้ปุ่มแทน'); }
}
$('tilt').onclick = () => tilt.on ? tiltOff() : (tiltText('กำลังเปิด…'), tiltOn());
if (store.get('tilt') === '1') tiltText('แตะเพื่อเปิดการเอียง');

// ---------- ลูปหลัก
let last = performance.now(), step_ = 1 / 60;
function loop(t) {
  requestAnimationFrame(loop);
  const ms = t - last; if (ms < 11.5) return;   // จอ 120 Hz วาดแค่ 60 เครื่องไม่ร้อน
  last = t; if (paused) return;
  // เกลี่ยเวลาเฟรมที่แกว่งเล็กน้อย ภาพจึงเลื่อนสม่ำเสมอ
  const dt = clamp(ms / 1000, 0, .05); step_ = Math.abs(dt - step_) < .006 ? mix(step_, dt, .12) : dt;
  tick(step_); draw();
  // ตัดสินจาก 60 เฟรม ไม่นับ 6 เฟรมที่แย่ที่สุด
  if (ms < 250 && times.push(ms) >= 60) { const k = times.sort((a, b) => a - b).slice(0, 54), f = k.reduce((a, b) => a + b, 0) / 54; times = []; if (f > 21) { good = 0; if (tier < 5) { drops_++; setTier(tier + (f > 32 ? 2 : 1)); } } else if (f < 17.6 && tier > 0 && ++good > 9 && drops_ < 3) { good = 0; setTier(tier - 1); } }
}
cv.addEventListener('webglcontextlost', e => { e.preventDefault(); setPause(true); }); cv.addEventListener('webglcontextrestored', () => location.reload());
reset(); for (const k in KINDS) makeThing(k); for (const k of ['juice', 'umbrella']) { const o = makeGift(k); o.position.y = -50; scene.add(o); (pool[k] ||= []).push(o); setTimeout(() => o.parent && scene.remove(o)); }
// วาดหลังม่านก่อน ให้การ์ดจอเตรียมทุกอย่างเสร็จ เกมจะได้ไม่สะดุดตอนเริ่ม
show('title'); wash(0, 0, 1); ringAt(0, 0, 1); tick(1 / 60); draw(); $('load').remove(); last = performance.now(); requestAnimationFrame(loop);
window.game = { get state() { return g; }, get mode() { return mode; }, keys, live, tick, draw, jump, world, setPause, rider, C, U, R, cam, setShot, fx, setTier, get tier() { return tier; }, wetAt, tilt, snd, look, setLook, film, sys, put, party };
