// คนปั่น จักรยาน สัตว์ และของบนถนน
import { THREE, COMMON, K, sst, clamp, ease, unpack, material, casts, solid, bake, box, ball, cyl, cone, ring, pipe } from './core.js';
import DATA from '../data/rider.js';
import BEASTS from '../data/beasts.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), PI = Math.PI;
const near = solid(0), far = solid(1);   // ความโปร่งในภาพ = 0 บอกชั้นเอฟเฟกต์ว่าอย่าเบลอตรงนี้
const mesh = (geo, m = near) => casts(new THREE.Mesh(geo, m));

// ---------- ผิวตัวละคร: กระดูก 22 ชิ้น ลงแสงสองโทนนุ่มๆ แบบเซลอนิเมะ
const NAMES = Object.keys(DATA.bones), NB = NAMES.length, REST = NAMES.map(n => V(...DATA.bones[n]));
const BODY_V = `
attribute vec4 aJ,aW;attribute float aS;uniform mat4 uB[${NB}];uniform float uTime,uWind;varying vec2 vT;varying vec3 vN,vW,vP;varying float vS;
void main(){mat4 b=uB[int(aJ.x+.5)]*aW.x+uB[int(aJ.y+.5)]*aW.y+uB[int(aJ.z+.5)]*aW.z+uB[int(aJ.w+.5)]*aW.w;
 vec4 p=b*vec4(position,1.);vec3 n=mat3(b)*normal;
 float t=uTime*11.+position.y*22.+position.x*14.;p.xyz+=aS*uWind*vec3(sin(t)*.012,.010+.010*sin(t*1.3),.030+.012*sin(t*.8));
 vec4 w=modelMatrix*p;vT=uv;vS=aS;vP=position;vN=normalize(mat3(modelMatrix)*n);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`;
const BODY_F = `${COMMON}
varying vec2 vT;varying vec3 vN,vW,vP;varying float vS;uniform sampler2D uT;
void main(){vec4 t=texture2D(uT,vT);bool wear=vT.y>.5&&vT.x<.5;if(t.a<.5&&!wear)discard;
 // ผิวใต้กางเกงไม่ต้องวาด กันทะลุออกมา
 if(vT.x>.5&&vT.y<.5&&max(t.r,t.g)<.34)discard;
 // ผมที่อยู่ในงอบไม่ต้องวาด
 if(vP.y>1.862-.52*length(vP.xz-vec2(0.,.0)))discard;
#ifdef CAST
 gl_FragColor=vec4(1.);
#else
 if(under(vW))discard;vec3 n=normalize(vN);if(!gl_FrontFacing)n=-n;vec3 v=normalize(cameraPosition-vW);
 bool hair=vT.x>.75&&vT.y>.5&&vT.y<.75,skin=vT.x>.5&&!hair&&vT.y<.75;
 float d=dot(n,uSun),s=sunAt(vW+n*.05),l=smoothstep(-.10,.12,d)*mix(.0,1.,s);
 vec3 sh=skin?vec3(.80,.60,.66):vec3(.54,.58,.84);vec3 c=t.rgb*mix(sh*(.94+.16*n.y),vec3(1.12,1.07,.98),l);
 float fr=1.-max(dot(n,v),0.);c+=smoothstep(.62,.80,fr)*vec3(.30,.32,.34)*(.25+.75*max(dot(n,uSun)*.5+.5,0.))*(skin?.5:1.);
 if(hair){float h=pow(max(0.,1.-abs(dot(n,normalize(v+uSun*.7+vec3(0.,.35,0.)))-.93)*9.),2.);c+=vec3(.36,.28,.30)*h*(.3+.7*s);}
 gl_FragColor=vec4(haze(c,vW),0.);
#endif
}`;

function body() {
  const g = new THREE.BufferGeometry(), f = (T, k, n, d) => { const a = unpack(DATA[k], T); return new THREE.BufferAttribute(Float32Array.from(a, x => x / d), n); };
  g.setAttribute('position', f(Int16Array, 'pos', 3, 32767 / 2)); g.setAttribute('normal', f(Int8Array, 'nor', 3, 127)); g.setAttribute('uv', f(Uint16Array, 'uv', 2, 65535));
  g.setAttribute('aJ', f(Uint8Array, 'jo', 4, 1)); g.setAttribute('aW', f(Uint8Array, 'we', 4, 255)); g.setAttribute('aS', f(Uint8Array, 'sw', 1, 255)); g.setIndex(new THREE.BufferAttribute(unpack(DATA.ix, Uint16Array), 1));
  return g;
}
// กรอบแกนจากทิศของท่อนกระดูกกับทิศที่ข้อพับชี้ไป
const frame = (dir, pole) => { const y = dir.clone().normalize(), z = pole.clone().addScaledVector(y, -pole.dot(y)).normalize(), x = V(0, 0, 0).crossVectors(y, z); return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z)); };
function joint(a, b, l1, l2, pole) {
  const d = b.clone().sub(a), l = clamp(d.length(), .01, l1 + l2 - .002); d.normalize();
  const x = (l1 * l1 - l2 * l2 + l * l) / (2 * l), h = Math.sqrt(Math.max(0, l1 * l1 - x * x));
  return a.clone().addScaledVector(d, x).addScaledVector(pole.clone().addScaledVector(d, -pole.dot(d)).normalize(), h);
}

const HUB = V(0, .36, .56), FRONT = V(0, .36, -.62), CRANK = V(0, .33, .06), HIP = V(0, 1.075, .22);
function bicycle() {
  const red = '#d8432f', cream = '#f5ead0', steel = '#c9d0da', p = [], T = (a, b, r, c = red, k = K.metal) => p.push([pipe([a, a.map((v, i) => (v + b[i]) / 2), b], r, 4, 10), c, , , , k]);
  const seat = [0, .80, .235], head = [0, .86, -.44], low = [0, .74, -.475];
  T([0, .33, .06], seat, .017); T([0, .33, .06], low, .020); T([0, .78, .22], head, .016);
  for (const k of [-1, 1]) { T([k * .05, .36, .56], [k * .02, .33, .08], .010); T([k * .05, .36, .56], [k * .02, .76, .23], .009); p.push([pipe([[k * .035, .72, -.485], [k * .05, .52, -.54], [k * .05, .36, -.62]], .012, 8, 8), red, , , , K.metal]); }
  T([0, .70, -.485], [0, .99, -.40], .015, steel);
  p.push([pipe([[-.27, 1.115, -.20], [-.255, 1.12, -.32], [-.12, 1.03, -.41], [0, 1.0, -.41], [.12, 1.03, -.41], [.255, 1.12, -.32], [.27, 1.115, -.20]], .012, 30, 8), steel, , , , K.metal]);
  for (const k of [-1, 1]) p.push([cyl(.019, .019, .13, 12), '#6b4630', [k * .263, 1.118, -.255], , [PI / 2 + .03, 0, 0], K.rubber], [pipe([[k * .25, 1.10, -.33], [k * .28, 1.085, -.26]], .006, 4, 6), steel, , , , K.metal]);
  p.push([ball(.032, 14, 10), '#f3d36a', [.13, 1.06, -.40], [1, .7, 1], , K.metal]);
  // อาน บังโคลน ตะแกรงท้าย ไฟหน้า
  p.push([ball(.13, 18, 12), '#5a3826', [0, .985, .27], [.82, .30, 1.05]], [ball(.07, 14, 10), '#5a3826', [0, .98, .13], [.55, .38, 1.5]], [cyl(.014, .014, .2, 8), steel, [0, .87, .245], , , K.metal]);
  const guard = (z, a, b) => p.push([new THREE.TorusGeometry(.385, .030, 6, 26, b), cream, [0, .36, z], [1, 1, .9], [a, PI / 2, 0], K.metal]);
  p.push([new THREE.TorusGeometry(.392, .026, 6, 30, 2.5), cream, [0, .36, .56], , [0, PI / 2, 0], K.metal], [new THREE.TorusGeometry(.392, .026, 6, 24, 1.7), cream, [0, .36, -.62], , [0, PI / 2, 0], K.metal]);
  for (const k of [-1, 1]) T([k * .11, .79, .33], [k * .11, .79, .82], .007, steel), T([k * .11, .79, .72], [k * .05, .37, .56], .006, steel); for (let i = 0; i < 5; i++) T([-.11, .79, .36 + i * .1], [.11, .79, .36 + i * .1], .005, steel);
  p.push([ball(.05, 16, 12), steel, [0, .90, -.545], [1, 1, .9], , K.metal], [cyl(.044, .044, .02, 16), '#fff6cf', [0, .90, -.588], , [PI / 2, 0, 0], K.glass], [ball(.024, 10, 8), '#ff3b2e', [0, .74, .955], , , K.glass]);
  // ตะกร้าหวายสานจริงทีละเส้น
  const by = .80, bz = -.72; for (let i = 0; i < 26; i++) { const a = i / 26 * 2 * PI, ex = Math.sign(Math.cos(a)) * Math.pow(Math.abs(Math.cos(a)), .55), ez = Math.sign(Math.sin(a)) * Math.pow(Math.abs(Math.sin(a)), .55); p.push([pipe([[ex * .155, by, bz + ez * .105], [ex * .185, by + .14, bz + ez * .13], [ex * .205, by + .25, bz + ez * .145]], .0055, 5, 5), '#c08a4c']); }
  for (let j = 0; j < 8; j++) { const t = j / 7, w = .157 + .05 * t, d = .107 + .040 * t, pts = []; for (let i = 0; i < 24; i++) { const a = i / 24 * 2 * PI; pts.push(V(Math.sign(Math.cos(a)) * Math.pow(Math.abs(Math.cos(a)), .55) * w, by + .25 * t + (i % 2 ? .004 : -.004), bz + Math.sign(Math.sin(a)) * Math.pow(Math.abs(Math.sin(a)), .55) * d)); } p.push([new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 48, j === 7 ? .011 : .007, 5, true), j % 2 ? '#d9a862' : '#b57f42']); }
  p.push([box(.30, .02, .20), '#8c5f30', [0, by, bz], , , K.woven]);
  for (const [x, y, z, c, r] of [[-.08, .97, -.70, '#ffc21f', .6], [.07, .99, -.74, '#ffae1a', -.5], [.02, 1.03, -.67, '#f7d23c', 1.2], [-.03, .98, -.80, '#a8c83a', .2], [.11, .96, -.65, '#ffc93a', 2]]) p.push([ball(.066, 16, 12), c, [x, y, z], [.9, .85, 1.3], [0, r, .2]]);
  p.push([bakeLeaf(), '#5fa53a', [-.12, 1.03, -.76], , [0, 1, .2], K.banana]);
  // พัสดุกระดาษมัดเชือก
  p.push([box(.32, .20, .34), '#cf9d63', [0, .905, .60], , , K.paper], [box(.345, .225, .045), '#e8d8b0', [0, .905, .60], , , K.paper], [cyl(.005, .005, .375, 5), '#a33327', [0, 1.02, .60], , [PI / 2, 0, 0]], ...[-1, 1].map(k => [box(.008, .226, .37), '#a33327', [k * .1, .905, .60]]), [box(.09, .055, .002), '#fbf7ea', [-.08, .94, .782]], ...[-1, 1].map(k => [ring(.022, .005, 6, 14), '#a33327', [k * .024, 1.03, .60], , [PI / 2.4, k * .5, 0]]));
  return bake(p);
}
const bakeLeaf = () => { const g = new THREE.PlaneGeometry(.22, .09, 4, 2); const t = g.attributes.uv; for (let i = 0; i < t.count; i++) t.setY(i, t.getY(i) * 2 - 1); return g; };
const wheelGeo = () => bake([[ring(.325, .030, 12, 56), '#2b2c36', , , [0, PI / 2, 0], K.rubber], [ring(.296, .013, 8, 56), '#dfe5ec', , , [0, PI / 2, 0], K.metal], [cyl(.022, .022, .09, 12), '#b9c1cc', , , [0, 0, PI / 2], K.metal],
  ...Array.from({ length: 28 }, (_, i) => { const a = i / 28 * 2 * PI, k = i % 2 ? 1 : -1, b = a + k * .32; return [pipe([[k * .03, Math.cos(a) * .02, Math.sin(a) * .02], [k * .015, Math.cos((a + b) / 2) * .15, Math.sin((a + b) / 2) * .15], [0, Math.cos(b) * .292, Math.sin(b) * .292]], .0022, 2, 4), '#e8edf3', , , , K.metal]; })]);
const crankGeo = () => bake([[ring(.088, .010, 6, 32), '#c9d0da', [.045, 0, 0], , [0, PI / 2, 0], K.metal], ...[0, 1, 2, 3, 4].map(i => [box(.006, .17, .014), '#c9d0da', [.045, 0, 0], , [i * PI / 5, 0, 0], K.metal]), [box(.016, .19, .022), '#c9d0da', [.075, .08, 0], , , K.metal], [box(.016, .19, .022), '#c9d0da', [-.075, -.08, 0], , , K.metal]]);
const pedalGeo = () => bake([[box(.09, .024, .075), '#2b2c36', , , , K.rubber], [cyl(.008, .008, .11, 8), '#c9d0da', , , [0, 0, PI / 2], K.metal]]);
const hatGeo = () => { const pts = [[.0, .205], [.03, .196], [.12, .148], [.22, .088], [.305, .030], [.312, .020], [.30, .022], [.21, .072], [.12, .126], [0, .18]].map(q => new THREE.Vector2(...q)); return bake([[new THREE.LatheGeometry(pts, 48), '#e2bd74', , , , K.woven], ...[.10, .20, .306].map(r => [ring(r, .0045, 5, 48), '#9a6a34', [0, .208 - r * .60, 0], , [PI / 2, 0, 0]])]); };

export class Rider {
  constructor(tex) {
    this.root = new THREE.Group(); this.lean = new THREE.Group(); this.root.add(this.lean);
    this.bike = new THREE.Group(); this.man = new THREE.Group(); this.lean.add(this.bike, this.man); this.fall = 0; const add = m => { this.bike.add(m); return m; }, body_ = m => { this.man.add(m); return m; };
    this.frame = add(mesh(bicycle())); const wg = wheelGeo(), pg = pedalGeo();
    this.back = add(mesh(wg)); this.back.position.copy(HUB); this.front = add(mesh(wg)); this.front.position.copy(FRONT);
    this.crank = add(mesh(crankGeo())); this.crank.position.copy(CRANK); this.pedals = [add(mesh(pg)), add(mesh(pg))];
    this.uB = { value: NAMES.map(() => new THREE.Matrix4()) }; this.uWind = { value: 0 };
    this.skin = body_(casts(new THREE.Mesh(body(), material(BODY_V, BODY_F, { uniforms: { uT: { value: tex }, uB: this.uB, uWind: this.uWind } })))); this.skin.frustumCulled = false;
    this.hat = body_(mesh(hatGeo())); this.hat.matrixAutoUpdate = false;
    // ผ้าขาวม้าพันคอ ปลายสองข้างปลิวตามลม
    this.knot = body_(mesh(bake([[new THREE.TorusGeometry(.082, .036, 10, 30), '#c8322c', , [1, 1.15, .8], [PI / 2 - .25, 0, 0], K.check], [ball(.045, 12, 10), '#c8322c', [0, .0, .095], [1.2, 1, .8], , K.check]]))); this.knot.matrixAutoUpdate = false;
    this.tails = [-1, 1].map(k => { const g = new THREE.PlaneGeometry(1, 1, 4, 16), n = g.attributes.position.count; g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).map((_, i) => [.78, .17, .16][i % 3]), 3)); g.setAttribute('aK', new THREE.BufferAttribute(new Float32Array(n).fill(K.check), 1)); const t = g.attributes.uv; for (let i = 0; i < n; i++) t.setXY(i, t.getY(i) * .7, t.getX(i)); const m = body_(mesh(g)); m.frustumCulled = false; m.userData.k = k; return m; });
    this.phase = 0; this.roll = 0; this.bend = 0; this.pose(1 / 60, 0, 0, 0, 0, 0);
  }
  // เปลี่ยนสีรถและผ้าขาวม้า: แก้สีที่จุดยอดของชิ้นนั้นโดยตรง
  dress(bike, scarf) {
    const c = new THREE.Color(), a = this.frame.geometry.attributes.color; if (!this.isPaint) { c.set('#d8432f'); this.isPaint = Array.from({ length: a.count }, (_, i) => Math.abs(a.getX(i) - c.r) + Math.abs(a.getY(i) - c.g) + Math.abs(a.getZ(i) - c.b) < .01); }
    c.set(bike); this.isPaint.forEach((y, i) => { if (y) a.setXYZ(i, c.r, c.g, c.b); }); a.needsUpdate = true;
    c.set(scarf); for (const m of [this.knot, ...this.tails]) { const k = m.geometry.attributes.color; for (let i = 0; i < k.count; i++) k.setXYZ(i, c.r, c.g, c.b); k.needsUpdate = true; }
  }
  // ล้ม: คนพุ่งม้วนหน้าไปกับพื้น จักรยานไถลตะแคง แล้วลุกกลับขึ้นคร่อม  f = 0..1
  tumble(f) {
    const s = (a, b) => sst(a, b, f), up = s(.70, .97); this.fall = f > 0 && f < 1 ? s(0, .07) * (1 - s(.80, .98)) : 0;
    const e = 1 - (1 - clamp(f / .48)) ** 2, a = -(Math.PI * 2 * e + 1.42 * s(.40, .52)) * 1 + (Math.PI * 2 + 1.42) * 0, turn = f >= .70 ? -Math.PI * 2 - 1.42 * (1 - up) : a;
    const y = 1.0 + .55 * Math.sin(Math.PI * clamp(f / .42)) * (1 - s(.30, .48)) - .74 * s(.16, .46) * (1 - up), z = -2.3 * e * (1 - up), px = 1.0, c = Math.cos(turn), k = Math.sin(turn);
    if (f <= 0 || f >= 1) { this.man.position.set(0, 0, 0); this.man.rotation.set(0, 0, 0); this.bike.position.set(0, 0, 0); this.bike.rotation.set(0, 0, 0); return; }
    this.man.rotation.set(turn, 0, .25 * Math.sin(Math.PI * clamp(f / .5))); this.man.position.set(.25 * e * (1 - up), y - px * c, z - px * k);
    const d = s(0, .20) * (1 - s(.72, .95)); this.bike.rotation.set(0, d * 1.1, d * 1.38); this.bike.position.set(-.35 * d, .12 * d, -.9 * d);
  }
  pose(dt, speed, sprint, air, t, steer) {
    const lo = this.fall;
    this.phase += dt * speed / .36 * (air ? .12 : .36); this.roll += dt * speed / .36; this.back.rotation.x = this.front.rotation.x = -this.roll; this.crank.rotation.x = -this.phase;
    this.bend = ease(this.bend, sprint, 5, dt); this.uWind.value = clamp(speed / 14, .1, 1.3) + (air ? .5 : 0);
    const M = this.uB.value, R = {}, pos = {}, B = DATA.bones, rest = n => V(...B[n]), E = (x, y, z) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z, 'YXZ'));
    const ph = this.phase, sway = Math.sin(ph) * .035, hip = HIP.clone().add(V(Math.sin(ph) * .006, Math.abs(Math.sin(ph)) * .008 + air * .10 + this.bend * .03, -this.bend * .05));
    const set = (n, p, q) => { pos[n] = p; R[n] = q; const i = NAMES.indexOf(n); M[i].compose(p, q, V(1, 1, 1)).multiply(new THREE.Matrix4().makeTranslation(-REST[i].x, -REST[i].y, -REST[i].z)); };
    const kid = (n, par, q) => set(n, rest(n).sub(rest(par)).applyQuaternion(R[par]).add(pos[par]), q);
    const b = this.bend * .20, hc = rest('leftUpperLeg').add(rest('rightUpperLeg')).multiplyScalar(.5), q0 = E(-.30 - b, sway, sway * .5);
    set('hips', rest('hips').sub(hc).applyQuaternion(q0).add(hip), q0); kid('spine', 'hips', E(-.42 - b, sway * .5, 0)); kid('chest', 'spine', E(-.54 - b * 1.3, 0, -sway * .5)); kid('upperChest', 'chest', E(-.60 - b * 1.5, -sway, -sway)); kid('neck', 'upperChest', E(-.42 - b, 0, 0)); kid('head', 'neck', E(-.10 + this.bend * .06, -steer * .16, -steer * .07));
    for (const [k, S] of [[-1, 'left'], [1, 'right']]) {
      kid(S + 'Shoulder', 'upperChest', R.upperChest.clone().multiply(E(0, k * .12, 0)));
      const sh = rest(S + 'UpperArm').sub(rest(S + 'Shoulder')).applyQuaternion(R[S + 'Shoulder']).add(pos[S + 'Shoulder']), out = V(k, 0, 0), hand = V(k * .270, 1.155, -.165 + 0).lerp(sh.clone().add(V(k * .30, -.12, -.40)), lo);
      const pole = V(k * .75, -.55, .35), l1 = rest(S + 'LowerArm').distanceTo(rest(S + 'UpperArm')), l2 = rest(S + 'Hand').distanceTo(rest(S + 'LowerArm')), el = joint(sh, hand, l1, l2, pole), f0 = frame(out, V(0, 0, 1)).invert();
      set(S + 'UpperArm', sh, frame(el.clone().sub(sh), pole).multiply(f0)); const wr = hand.clone(); const reach = wr.distanceTo(el); if (reach > l2) wr.sub(el).setLength(l2).add(el);
      set(S + 'LowerArm', el, frame(wr.clone().sub(el), pole.clone().lerp(V(k, -.1, 0), .5)).multiply(f0)); set(S + 'Hand', wr, frame(V(-k * .10, -.18, -1), V(k, .10, 0)).multiply(f0));
      // ขา: เท้าติดบันไดจริง เข่าคำนวณตาม
      const a = ph + (k > 0 ? 0 : PI), ped = CRANK.clone().add(V(k * .125, Math.cos(a) * .165, -Math.sin(a) * .165)), pitch = -.10 + Math.sin(a + .6) * .16; this.pedals[k > 0 ? 1 : 0].position.copy(ped); this.pedals[k > 0 ? 1 : 0].rotation.x = pitch; if (lo) ped.lerp(hip.clone().add(V(k * .15, -.70, .22 - .30 * (k + 1) * .5)), lo);
      const F = E(pitch, -k * .06, 0), foot = rest(S + 'Foot'), toe = rest(S + 'Toes'), ball_ = V(toe.x, 0, toe.z + .01), an = foot.clone().sub(ball_).applyQuaternion(F).add(ped).add(V(0, .014, 0));
      const hj = rest(S + 'UpperLeg').sub(rest('hips')).applyQuaternion(R.hips).add(pos.hips), lp = V(k * .10, .1, -1), a1 = foot.distanceTo(rest(S + 'LowerLeg')), a0 = rest(S + 'LowerLeg').distanceTo(rest(S + 'UpperLeg')), kn = joint(hj, an, a0, a1, lp);
      const leg = (n, m, p, q) => set(S + n, p, frame(q.clone().sub(p), lp).multiply(frame(rest(S + m).sub(rest(S + n)), V(0, 0, -1)).invert())); leg('UpperLeg', 'LowerLeg', hj, kn); leg('LowerLeg', 'Foot', kn, an); set(S + 'Foot', an, F); kid(S + 'Toes', S + 'Foot', F);
    }
    const at = (o, n, p, q = E(0, 0, 0)) => { o.matrix.compose(p.clone().sub(rest(n)).applyQuaternion(R[n]).add(pos[n]), R[n].clone().multiply(q), V(1, 1, 1)); o.matrixWorldNeedsUpdate = true; };
    at(this.hat, 'head', V(0, 1.665 + .055, .012), E(.06, 0, 0)); at(this.knot, 'upperChest', V(0, 1.585, .004));
    const root = V(0, 1.575, .115).sub(rest('upperChest')).applyQuaternion(R.upperChest).add(pos.upperChest), blow = clamp(speed / 13, .12, 1);
    for (const m of this.tails) {
      const k = m.userData.k, P = m.geometry.attributes.position, L = k > 0 ? .62 : .50;
      for (let i = 0; i <= 16; i++) { const u = i / 16, w = t * (7 + 5 * blow) - u * 6 + k, x = root.x + k * (.02 + .10 * u) + Math.sin(w) * .075 * u * blow, y = root.y - u * L * (1 - blow * .72) + Math.sin(w * 1.17 + 1) * .065 * u * blow - u * u * .05, z = root.z + u * L * (.12 + blow * .85), wd = .055 + .05 * u, tw = Math.sin(w * .8 + 2) * .7 * u + k * .3; for (let c = 0; c < 5; c++) { const q = (c / 4 - .5) * 2 * wd; P.setXYZ(i * 5 + c, x + q * Math.cos(tw), y + q * Math.sin(tw) + Math.cos(c * 1.57) * .008, z); } }
      P.needsUpdate = true; m.geometry.computeVertexNormals();
    }
  }
}

// ---------- ของบนถนน w: ครึ่งความกว้าง h: ต้องกระโดดสูงกว่านี้ถึงจะข้าม
function beast(name, turn) {
  const d = BEASTS[name], g = new THREE.BufferGeometry(), f = (T, k, n, q) => new THREE.BufferAttribute(Float32Array.from(unpack(d[k], T), x => x / q), n);
  g.setAttribute('position', f(Int16Array, 'pos', 3, 32767 / 2)); g.setAttribute('normal', f(Int8Array, 'nor', 3, 127)); g.setAttribute('color', f(Uint8Array, 'col', 3, 255)); g.setIndex(new THREE.BufferAttribute(unpack(d.ix, Uint16Array), 1));
  const n = g.attributes.position.count; g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2)); g.setAttribute('aK', new THREE.BufferAttribute(new Float32Array(n).fill(K.fur), 1)); g.rotateY(turn); return g;
}
const heap = (x, z, s, colors) => [[new THREE.LatheGeometry([[0, .03], [.22, 0], [.30, .16], [.33, .30], [.35, .30], [.32, .15], [.24, -.01]].map(q => new THREE.Vector2(...q)), 26), '#c08c50', [x, 0, z], [s, s, s], , K.woven], [ring(.34, .018, 6, 30), '#9a6a34', [x, .30 * s, z], [s, s, s], [PI / 2, 0, 0]], ...Array.from({ length: 13 }, (_, i) => { const a = i * 2.4, d = Math.sqrt(i / 13) * .24 * s; return [ball(.085 * s, 14, 10), colors[i % colors.length], [x + Math.cos(a) * d, (.40 - d * .5) * s, z + Math.sin(a) * d], [1, .95, 1]]; })];
export const KINDS = {
  baskets: { w: .75, h: .5, geo: () => bake([...heap(-.36, .02, 1, ['#8fc93c', '#a8d44c', '#76b434']), ...heap(.36, .1, 1, ['#f0452e', '#ff7a2a', '#e2371f']), ...heap(.02, -.42, .95, ['#ffc420', '#ffb11f', '#f7d23c'])]) },
  dog: { w: .6, h: .55, geo: () => beast('dog', -.45) },
  fence: { w: 1.25, h: .7, geo: () => bake([...[-1.05, 1.05].flatMap(x => [[box(.09, .9, .07), '#8f6a4a', [x, .40, .16], , [.36, 0, 0], K.wood], [box(.09, .9, .07), '#8f6a4a', [x, .40, -.16], , [-.36, 0, 0], K.wood]]), ...[.66, .36].flatMap(y => Array.from({ length: 8 }, (_, i) => [box(.315, .17, .05), i % 2 ? '#f7f2e6' : '#e2452f', [-1.1 + i * .315, y, .10 + (.66 - y) * .36], , , K.plaster])), ...[-1.05, 1.05].map(x => [ball(.07, 14, 10), '#ffb52e', [x, .90, 0], , , K.glass])]) },
  buffalo: { w: 1.05, h: 9, geo: () => beast('buffalo', -.35) },
};
const made = {};
export const makeThing = kind => mesh(made[kind] ||= KINDS[kind].geo(), far);
export const makeMango = () => mesh(made.mango ||= bake([[ball(.19, 22, 16), '#ffbe1c', , [.86, 1.12, .78], [0, 0, .5], K.fruit], [ball(.10, 14, 10), '#ff8a2a', [.075, .10, .04], [1, 1, .9], , K.fruit], [cyl(.012, .016, .1, 6), '#6b5030', [-.10, .23, 0], , [0, 0, .4]], [bakeLeaf(), '#5fa53a', [-.02, .27, 0], , [.2, .3, .3], K.banana]]), far);

// ของช่วยบนถนน: ขวดน้ำอ้อย (เร่ง ดูดมะม่วง นับสองเท่า) และร่ม (กันล้มได้หนึ่งครั้ง)
const GIFT = {
  juice: () => bake([[cyl(.13, .13, .34, 20), '#c9d94a', [0, -.05, 0], , , K.fruit], [cyl(.05, .13, .12, 20), '#c9d94a', [0, .18, 0], , , K.fruit], [cyl(.05, .05, .08, 16), '#c9d94a', [0, .27, 0], , , K.fruit], [cyl(.062, .062, .06, 16), '#e0452f', [0, .33, 0], , , K.metal], [cyl(.134, .134, .15, 20), '#fff4d6', [0, -.05, 0], , , K.paper], [cyl(.137, .137, .03, 20), '#2f9e5b', [0, .02, 0]], [cyl(.137, .137, .03, 20), '#2f9e5b', [0, -.12, 0]]]),
  umbrella: () => bake([...Array.from({ length: 8 }, (_, i) => [new THREE.SphereGeometry(.36, 6, 8, i * PI / 4, PI / 4, 0, PI * .42), i % 2 ? '#fff0c9' : '#e0452f', [0, -.02, 0], [1, .8, 1], , K.fruit]), [cyl(.012, .012, .62, 8), '#8c5f30', [0, .0, 0], , , K.wood], [ball(.028, 10, 8), '#f3bd2e', [0, .29, 0], , , K.metal], [new THREE.TorusGeometry(.05, .012, 6, 14, PI), '#8c5f30', [.05, -.31, 0], , [PI, 0, 0], K.wood]]),
};
// ซุ้มเส้นชัยลายตาหมากรุก คร่อมถนน
export const makeArch = () => mesh(bake([...[-4.3, 4.3].flatMap(x => [[cyl(.09, .11, 5.2, 14), '#fff4d6', [x, 2.6, 0], , , K.plaster], [ball(.17, 16, 12), '#ffc93c', [x, 5.3, 0], , , K.metal]]), [box(8.7, .10, .10), '#d8432f', [0, 5.02, 0], , , K.wood], [box(8.7, .10, .10), '#d8432f', [0, 3.98, 0], , , K.wood], ...Array.from({ length: 34 }, (_, i) => [box(.5, .48, .06), i % 2 ? '#fffaf0' : '#d8432f', [-4 + (i % 17) * .5, i < 17 ? 4.26 : 4.74, 0], , , K.plaster])]), far);
export const makeGift = k => mesh(made[k] ||= GIFT[k](), far);
