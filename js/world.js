// โลก: ถนนถูกตัดเป็นท่อน ท่อนที่อยู่ข้างหลังถูกนำไปวางใหม่ข้างหน้า ระหว่างเล่นจึงไม่สร้างของใหม่เลย
import { THREE, U, COMMON, HALF, K, place, rng, clamp, sst, material, casts, solid, leafMat, bladeMat, bake, box, ball, cyl, cone, ring, pipe } from './core.js';
import { leafSheet } from './sky.js';

const LEN = 40, COUNT = 11, STEP = 2, ROWS = LEN / STEP + 1;

// ---------- พื้น: ถนนเปียก น้ำในคลอง นาข้าว และดินหญ้า
const GROUND_V = 'attribute vec2 aR;varying vec2 vR;varying vec3 vW;void main(){vR=aR;vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}';
const GROUND_F = `${COMMON}
varying vec2 vR;varying vec3 vW;uniform sampler2D uMir;uniform vec2 uRes;uniform vec4 uWake;uniform sampler2D uNR;
vec3 blurMir(vec2 q,float k){vec3 m=vec3(0.);for(int i=0;i<4;i++){float e=float(i)-1.2;m+=texture2D(uMir,clamp(q+vec2(sin(e*5.)*.003,e*k),.002,.998)).rgb;}return m*.25;}
void main(){
#ifdef CAST
 gl_FragColor=vec4(1.);
#else
 if(uClip.w>-1e3){if(under(vW))discard;vec3 q=normalize(cross(dFdx(vW),dFdy(vW)));q*=sign(q.y);if(dot(cameraPosition-vW,q)<0.)discard;}   // ภาพสะท้อนมองจากใต้พื้น อย่าให้พื้นบัง
 float u=vR.x,s=vR.y,au=abs(u);vec3 e=cameraPosition-vW;float dist=length(e);vec3 v=e/dist;vec2 g=vW.xz+uAt;
 float near=smoothstep(45.,6.,dist),S=sunAt(vW+vec3(0.,.02,0.));vec3 c;
 vec2 sc=gl_FragCoord.xy/uRes;float fr=pow(1.-clamp(v.y,0.,1.),4.);
#ifdef ROAD
 vec2 p=vec2(u,s);float edge=au+(fb(vec2(s*1.7,u))-.5)*.55;
 // เนื้อยางมะตอย: เม็ดหิน รอยปะ รอยล้อ รอยแตก
 float st=vb(p*26.),st2=vb2(p*47.),big=fb(p*.55);
 vec2 hd=vec2(vb(p*26.+vec2(.35,0.))-st,vb(p*26.+vec2(0.,.35))-st);
 vec4 nm=texture2D(uNR,p/1.5),nm2=texture2D(uNR,mat2(.8,.6,-.6,.8)*p/5.3);float nk=uNM*near;hd=mix(hd,-(nm.xy-.5)*.8,uNM);   // เม็ดหินจาก normal map แทนลายสุ่ม
 c=mix(vec3(.27,.27,.32),vec3(.45,.43,.44),big*.75+.12);c*=mix(1.,.70+.75*nm.b,nk);c*=mix(1.,.62+.62*st,near*.8);c=mix(c,vec3(.72,.70,.66),step(.86,st2)*near*.55);
 float patchy=smoothstep(.52,.53,vb(floor(vec2(s*.09,u*.27+3.))*3.7))*step(fract(s*.09),.7);c*=1.-.18*patchy;
 c*=1.-.13*smoothstep(.55,.0,abs(au-1.55))*(.6+.6*fb(vec2(u*3.,s*.3)));
 float cr=abs(fb(p*.62+4.)-.5)+.25*abs(fb2(p*2.3)-.5);c*=mix(1.,.45,smoothstep(.020,.006,cr)*near*step(.45,fb2(p*.13)));
 float worn=smoothstep(.30,.52,fb(p*2.1)+.25*st);
 float ln=smoothstep(.085,.070,abs(au-3.22));c=mix(c,vec3(.93,.92,.86),ln*worn*.92);
 float dash=smoothstep(.085,.070,au)*step(fract(s/6.),.5);c=mix(c,vec3(.98,.74,.20),dash*worn*.94);
 // ไหล่ทางดินแดงกับกรวด
 float dirt=smoothstep(3.42,3.60,edge);vec3 dc=mix(vec3(.50,.32,.21),vec3(.74,.55,.38),fb(p*1.4)*.8+.3*st);dc=mix(dc,vec3(.80,.74,.66),step(.80,st2)*near*.7);c=mix(c,dc,dirt);
 // ใบไม้ร่วง
 {vec2 q=mat2(.8,.6,-.6,.8)*p*2.6,i=floor(q),f=fract(q)-.5;float r=vb(i*3.1+.5),a=r*40.;f=mat2(cos(a),sin(a),-sin(a),cos(a))*f;float lf=step(.80,vb2(i*5.3+.5))*step(length(f*vec2(1.,2.3)),.20)*smoothstep(1.2,3.2,au);c=mix(c,mix(vec3(.86,.42,.16),vec3(.74,.70,.24),r),lf*near);}
 // น้ำขัง: ขอบชื้นเข้มก่อน แล้วจึงเป็นกระจก
 float pn=fb(vec2(u*.42,s*.15)+9.)*.72+fb2(p*.7)*.28+.05*smoothstep(1.,2.6,au);
 float damp=smoothstep(.30,.42,pn),pud=smoothstep(.468,.494,pn)*(1.-dirt*.75);
 c*=mix(1.,.52,damp*(1.-dirt*.4));
 vec3 n=normalize(vec3(hd.x*.55*near*(1.-pud),1.,hd.y*.55*near*(1.-pud)));
 if(nk>0.){vec3 a=vec3(0.,1.,0.);n=bump(a,vW,p/1.5,uNR,nk*(1.-pud)*1.1);n=normalize(n+(bump(a,vW,mat2(.8,.6,-.6,.8)*p/5.3,uNR,nk*(1.-pud)*.45)-a));}
 float dl=max(dot(n,uSun),0.)/uSun.y;c*=mix(vec3(.40,.47,.76),vec3(1.20,1.12,.98)*dl,S);
 // ระลอกจากล้อ
 vec2 rel=vec2(u-uWake.x,s-uWake.y);float rd=length(rel),rip=sin(rd*17.-uTime*15.)*exp(-rd*1.5)*uWake.z*step(rel.y,.8);
 vec2 wob=(vec2(fb(p*2.+uTime*.25),fb2(p*2.-uTime*.2))-.5)*.006+rip*.010;
 vec2 rough=hd*.055*(1.-pud);
 vec3 m=pud>.98?texture2D(uMir,clamp(sc+wob,.002,.998)).rgb:mix(blurMir(sc+rough,.018),texture2D(uMir,clamp(sc+wob+rough,.002,.998)).rgb,pud);
 float shine=mix(mix(.05,.34,damp)+.50*fr*mix(.4,1.,damp),.66+.33*fr,pud)*(1.-dirt*.55*(1.-pud));
 c=mix(c,m*vec3(.92,.96,1.),shine);c=mix(c,vec3(.93,.92,.86)*mix(.5,1.,S),ln*worn*pud*.34);c=mix(c,vec3(.98,.72,.22)*mix(.5,1.,S),dash*worn*pud*.42);c=mix(c,m*1.08+.05,smoothstep(.0,.4,pud)*smoothstep(1.,.5,pud)*near*.5);
 vec3 hv=normalize(v+uSun);float sp=pow(max(dot(mix(normalize(vec3(hd.x*1.5,1.,hd.y*1.5)),n,uNM),hv),0.),60.);c+=sp*S*damp*(1.-pud)*.5*near;
#elif defined(WATER)
 vec2 p=g;float cell=fract(s/POOL)*POOL,fall=step(normalize(cross(dFdx(vW),dFdy(vW))).y*sign(normalize(cross(dFdx(vW),dFdy(vW))).y),.6);
 float a=fb(p*vec2(.9,.55)+vec2(uTime*.10,uTime*.16)),b=fb2(p*vec2(1.7,1.1)-vec2(uTime*.12,uTime*.05)),f=fb(p*5.+uTime*.35);
 vec2 wob=(vec2(a,b)-.5)*vec2(.030,.075)*mix(.35,1.,near)+(f-.5)*.006;
 #ifdef PADDY
  wob*=.35;c=mix(vec3(.34,.27,.17),vec3(.42,.38,.20),fb(p*.8));c*=mix(vec3(.45,.52,.75),vec3(1.1,1.05,.9),S);float shine=.30+.45*fr;
  float far=smoothstep(35.,110.,dist);vec3 rice=mix(vec3(.38,.62,.17),vec3(.62,.80,.26),fb(p*.10)+.25*fb2(p*vec2(1.8,.6))-.1)*mix(vec3(.5,.6,.8),vec3(1.05),S);
 #else
  c=mix(vec3(.05,.27,.28),vec3(.16,.48,.42),a*.8+.2*b);c*=mix(.72,1.05,S);float shine=.40+.55*fr;
 #endif
 vec3 m=texture2D(uMir,clamp(sc+wob,.002,.998)).rgb;c=mix(c,m*vec3(.88,.96,.98),shine);
 float bank=smoothstep(.7,.0,min(abs(u+7.1),abs(u+11.9)));
 #ifdef PADDY
  c=mix(c,rice,far*.96);
 #else
  c=mix(c,vec3(.86,.94,.95),smoothstep(.58,.62,f*.5+b*.5+bank*.10)*bank*.5);
  // น้ำตกเล็กระหว่างขั้น กับฟองที่ตีนน้ำตก
  c=mix(c,vec3(.94,.98,1.),clamp(fall*.8+smoothstep(1.7,.0,cell-1.1*fb(vec2(u*2.2,uTime*1.4)))*smoothstep(.38,.55,fb(p*3.-vec2(0.,uTime*.9)))+smoothstep(POOL-.35,POOL,cell)*.6,0.,.92));
 #endif
 {vec3 nn=normalize(vec3((a-.5)*.9+(f-.5)*.5,1.,(b-.5)*.9));float sp=pow(max(dot(nn,normalize(v+uSun)),0.),240.);c+=vec3(1.,.96,.85)*smoothstep(.25,.6,sp)*S*.9;}
#else
 // ดินกับหญ้า สีโคนเดียวกับใบหญ้าที่ปักอยู่
 float a=fb(g*.14),b=fb2(g*.9),f=vb(g*7.);
 c=mix(vec3(.13,.27,.09),vec3(.38,.53,.15),a*.7+b*.4);c=mix(c,vec3(.64,.62,.26),smoothstep(.52,.78,fb2(g*.05+3.))*.6);c*=.72+.45*f*near+.16*(1.-near);
 vec3 gn=normalize(cross(dFdx(vW),dFdy(vW)));float mud=smoothstep(.62,.40,abs(gn.y))+smoothstep(.60,.72,b*.6+a*.4)*.7*step(-30.,u);c=mix(c,mix(vec3(.34,.24,.16),vec3(.55,.41,.28),b),clamp(mud,0.,1.));
 c*=mix(vec3(.40,.50,.72),vec3(1.14,1.08,.92),S);c=mix(c,c*vec3(.72,.82,1.),smoothstep(.5,.62,fb(g*.018+uTime*.01))*smoothstep(40.,90.,dist)*.7);
#endif
 gl_FragColor=vec4(haze(c,vW),1.);
#endif
}`;

// ---------- ชิ้นส่วนต้นแบบ
const uvBox = (n) => [[0, 0], [.5, 0], [0, .5], [.5, .5]][n];
// พุ่มใบ: รายการก้อน [x,y,z,รัศมี] -> แผ่นใบกระจายบนผิวก้อน
function crown(blobs, n, size, colors, sprite, rand, flat = 1) {
  const P = [], N = [], C = [], T = [], A = [], I = [], cy = blobs.reduce((a, b) => a + b[1], 0) / blobs.length, top = Math.max(...blobs.map(b => b[1] + b[3])), low = Math.min(...blobs.map(b => b[1] - b[3]));
  const total = blobs.reduce((a, b) => a + b[3] ** 2, 0), [ou, ov] = uvBox(sprite), col = new THREE.Color();
  for (const [bx, by, bz, R] of blobs) for (let i = 0, m = Math.max(3, Math.round(n * R * R / total)); i < m; i++) {
    const z = rand() * 2 - 1, a = rand() * 6.283, q = Math.sqrt(1 - z * z), d = [q * Math.cos(a), z, q * Math.sin(a)], k = R * (.55 + .5 * Math.sqrt(rand()));
    const x = bx + d[0] * k, y = by + d[1] * k * flat, w = bz + d[2] * k, h = (y - low) / (top - low), s = size * (.75 + rand() * .5), turn = rand() * 6.283;
    const nn = new THREE.Vector3(d[0] + x * .25 / R, d[1] + (y - cy) * .25 / R + .25, d[2] + w * .25 / R).normalize();
    col.set(colors[Math.min(colors.length - 1, (h * .7 + rand() * .45) * colors.length | 0)]).multiplyScalar(.72 + .36 * h);
    const b = P.length / 3;
    for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { P.push(x, y, w); N.push(nn.x, nn.y, nn.z); C.push(col.r, col.g, col.b); T.push(ou + (u * .5 + .5) * .5, .5 - ov + (v * .5 + .5) * .5); A.push(u, v, s, sprite === 3 ? (rand() - .5) * .4 : turn); }
    I.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  const g = new THREE.BufferGeometry(), f = (a, k) => new THREE.Float32BufferAttribute(a, k);
  g.setAttribute('position', f(P, 3)); g.setAttribute('normal', f(N, 3)); g.setAttribute('color', f(C, 3)); g.setAttribute('uv', f(T, 2)); g.setAttribute('aCard', f(A, 4)); g.setIndex(I); return g;
}
const join = list => {
  const g = new THREE.BufferGeometry(), I = []; let base = 0;
  for (const q of list) { for (const i of q.index.array) I.push(i + base); base += q.attributes.position.count; }
  for (const k of Object.keys(list[0].attributes)) { const n = list[0].attributes[k].itemSize; g.setAttribute(k, new THREE.Float32BufferAttribute(list.flatMap(q => Array.from(q.attributes[k].array)), n)); }
  g.setIndex(I); return g;
};
// ทางมะพร้าวและใบกล้วย: ริบบิ้นโค้งพับเป็นรูปตัว V
function blade(len, width, rise, droop, fold, seg = 9) {
  const P = [], T = [], I = [];
  for (let i = 0; i <= seg; i++) { const t = i / seg, w = width * Math.pow(Math.sin(Math.PI * Math.min(1, .10 + t * .90)), .6) * (i === seg ? .05 : 1), x = len * (t - .18 * t * t * droop), y = rise * t - droop * t * t * len * .62; for (const k of [-1, 0, 1]) { P.push(x, y - Math.abs(k) * w * fold, k * w); T.push(t, k); } }
  for (let i = 0; i < seg; i++) for (const k of [0, 1]) { const a = i * 3 + k; I.push(a, a + 1, a + 3, a + 1, a + 4, a + 3); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); g.setIndex(I); g.computeVertexNormals(); return g;
}
function tuft(n, spread, h, w, colors, rand) {
  const P = [], T = [], C = [], I = [], col = new THREE.Color();
  for (let i = 0; i < n; i++) {
    const a = rand() * 6.283, d = Math.sqrt(rand()) * spread, x = Math.cos(a) * d, z = Math.sin(a) * d, H = h * (.55 + rand() * .6), b = rand() * 6.283, bend = H * (.15 + rand() * .45), f = rand() * 3.14, wx = Math.cos(f) * w, wz = Math.sin(f) * w, k = P.length / 3;
    col.set(colors[rand() * colors.length | 0]);
    for (const [t, q] of [[0, 1], [.4, .85], [.75, .5]]) for (const e of [-1, 1]) { P.push(x + Math.cos(b) * bend * t * t + wx * q * e, H * t, z + Math.sin(b) * bend * t * t + wz * q * e); T.push(H, t); C.push(col.r, col.g, col.b); }
    P.push(x + Math.cos(b) * bend, H * .97, z + Math.sin(b) * bend); T.push(H, 1); C.push(col.r, col.g, col.b);
    I.push(k, k + 1, k + 2, k + 1, k + 3, k + 2, k + 2, k + 3, k + 4, k + 3, k + 5, k + 4, k + 4, k + 5, k + 6);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); return g;
}

function models(lite) {
  const r = rng(11), G = {}, Q = lite ? .6 : 1, PI = Math.PI;
  const trunk = (h, r0, forks) => [[pipe([[0, -.3, 0], [.1, h * .35, .05], [-.08, h * .7, -.05], [0, h, 0]], r0, 10, 9), '#7a6250', , , , K.bark], [cone(r0 * 2.1, .9, 9), '#6b5546', [0, .2, 0], , , K.bark], ...forks.map(([x, y, z, w]) => [pipe([[0, h * .62, 0], [x * .45, h * .62 + (y - h * .62) * .6, z * .45], [x, y, z]], w, 8, 7), '#75604f', , , , K.bark])];
  const T1 = [[0, 5.9, 0, 1.6], [1.6, 5.1, .4, 1.35], [-1.5, 5.2, -.3, 1.4], [.3, 5.0, -1.6, 1.3], [-.3, 5.0, 1.5, 1.35], [1, 6.4, -.8, 1.05], [-.9, 6.5, .7, 1.1], [2.3, 4.2, -.7, .8], [-2.3, 4.4, .8, .85]];
  G.tree = bake(trunk(4.3, .24, [[1.6, 5, .4, .10], [-1.5, 5, -.3, .11], [.3, 4.9, -1.5, .09], [-.3, 4.9, 1.4, .09]]));
  G.treeL = crown(T1, 460 * Q, .62 / Math.sqrt(Q), ['#2c6b2c', '#3f8430', '#529433', '#72a838'], 0, r, .85);
  // หางนกยูง: ทรงร่มแบน ดอกแดงส้มคลุมยอด
  const T2 = [[0, 4.5, 0, 1.3], [1.9, 4.2, .5, 1.2], [-1.9, 4.3, -.4, 1.25], [.5, 4.2, -1.9, 1.15], [-.5, 4.2, 1.9, 1.2], [3, 3.8, -.5, .8], [-3, 3.9, .6, .85], [1.5, 4.0, 2.2, .8], [-1.5, 4.1, -2.1, .8]], over = T2.map(([x, y, z, q]) => [x, y + q * .30, z, q * .92]);
  G.flame = bake(trunk(3.3, .23, [[1.9, 4.1, .5, .10], [-1.9, 4.2, -.4, .10], [.5, 4.1, -1.8, .09], [-.5, 4.1, 1.8, .09]]));
  G.flameL = join([crown(T2, 200 * Q, .55 / Math.sqrt(Q), ['#3d8330', '#5fa53a'], 1, r, .5), crown(over, 330 * Q, .46 / Math.sqrt(Q), ['#e2371f', '#f4511e', '#ff7a2a', '#ff9a3c'], 2, r, .5)]);
  // ราชพฤกษ์: ช่อเหลืองห้อย
  const T3 = [[0, 4.7, 0, 1.2], [1.1, 4.2, .4, 1], [-1.1, 4.3, -.3, 1.05], [.2, 4.1, -1.1, .95], [-.2, 4.2, 1.1, 1]];
  G.gold = bake(trunk(3.4, .17, [[1.1, 4.1, .4, .08], [-1.1, 4.2, -.3, .08]]));
  G.goldL = join([crown(T3, 130 * Q, .55 / Math.sqrt(Q), ['#4f9434', '#78b23c'], 0, r), crown(T3.map(([x, y, z, q]) => [x, y - .4, z, q * 1.05]), 190 * Q, .60 / Math.sqrt(Q), ['#f2b21c', '#ffd02e', '#ffe45c'], 3, r)]);
  G.bushL = crown([[0, .45, 0, .62], [.6, .35, .2, .48], [-.6, .38, -.1, .5], [.1, .35, .55, .45]], 64 * Q, .36 / Math.sqrt(Q), ['#2f6f2c', '#4a9032', '#5f9e34', '#7fae3e'], 1, r);
  G.pinkL = join([crown([[0, .5, 0, .65], [.6, .4, .2, .5], [-.6, .45, -.1, .5]], 40 * Q, .36 / Math.sqrt(Q), ['#3a7d30', '#5fa53a'], 1, r), crown([[0, .65, 0, .68], [.6, .5, .2, .5], [-.6, .55, -.1, .52]], 46 * Q, .26 / Math.sqrt(Q), ['#d81b78', '#f0439a', '#ff7dbb'], 2, r)]);
  G.bloomL = crown([[0, .36, 0, .34]], 13, .075, ['#ffd23f', '#fff4e0', '#ff9ac4', '#ffb52e'], 2, r, .5);
  const fronds = (n, y, len, w, rise, droop, color, tilt = 0) => Array.from({ length: n }, (_, i) => [blade(len * (.9 + r() * .2), w, rise, droop, .45), color, [0, y, 0], , [0, i / n * 6.283 + r() * .3 + tilt, 0], K.frond]);
  G.palm = bake([[pipe([[0, -.3, 0], [.25, 2.2, 0], [.55, 4.6, .1], [.6, 6.9, .1]], .15, 16, 9), '#9a8168', , , , K.bark], [cone(.34, .8, 10), '#8a725a', [0, .15, 0], , , K.bark],
    ...[...fronds(9, 6.9, 3.3, .52, 1.1, .95, '#4d8f2f'), ...fronds(8, 7.0, 2.8, .46, 2.1, .85, '#74b038', .3), ...fronds(4, 7.0, 2.1, .36, 2.6, .4, '#a3cc4c', .1)].map(q => { q[2] = [.6, q[2][1], .1]; return q; }),
    ...[0, 1.3, 2.6, 3.9, 5.1].map(a => [ball(.15, 10, 8), a > 3 ? '#8aa838' : '#c58a34', [.6 + Math.cos(a) * .26, 6.68, .1 + Math.sin(a) * .26]])]);
  G.banana = bake([[cyl(.10, .16, 1.7, 9), '#a5b45c', [0, .75, 0], , , K.bark], ...Array.from({ length: 8 }, (_, i) => [blade(1.7 + r() * .5, .30, 1.7 - i * .13, .75 + i * .05, .25), ['#4f9a30', '#6db43a', '#8dc94a'][i % 3], [0, 1.45, 0], , [0, i * 2.4, 0], K.banana])]);
  G.pole = bake([[cyl(.10, .16, 8.4, 10), '#b9b5ab', [0, 4, 0], , , K.plaster], [box(1.7, .12, .12), '#7a6a5c', [0, 7.6, 0], , , K.wood], [box(1.3, .10, .10), '#7a6a5c', [0, 6.95, 0], , , K.wood], ...[-.75, 0, .75].map(x => [cyl(.05, .07, .20, 8), '#f1ece0', [x, 7.77, 0]]), ...[-.55, .55].map(x => [cyl(.05, .07, .16, 8), '#f1ece0', [x, 7.07, 0]]), [cyl(.17, .17, .55, 12), '#8f979c', [.28, 6.3, 0], , , K.metal]]);
  G.post = bake([[box(.15, .85, .15), '#f6f3ea', [0, .38, 0], , , K.plaster], [box(.16, .16, .16), '#1f2430', [0, .66, 0]], [box(.17, .07, .17), '#e8452e', [0, .79, 0]]]);
  // บ้านไม้ใต้ถุนสูงริมคลอง หันหน้า +z
  const house = (wall, roof, kind, trim) => {
    const w = 5.2, d = 4.2, y = 1.9, p = [];
    for (const x of [-2.4, 0, 2.4]) for (const z of [-1.9, 0, 1.9, 3.3]) p.push([cyl(.11, .13, y + 2.6), '#6a5140', [x, y / 2 - 1.3, z], , , K.wood]);
    p.push([box(w + .2, .16, d + 2.2), '#8c6a4c', [0, y, .8], , , K.wood], [box(w, 2.5, .12), wall, [0, y + 1.3, -2.05], , , K.wood], [box(w, 2.5, .12), wall, [0, y + 1.3, 2.05], , , K.wood], [box(.12, 2.5, d), wall, [-2.55, y + 1.3, 0], , , K.wood], [box(.12, 2.5, d), wall, [2.55, y + 1.3, 0], , , K.wood]);
    for (const z of [-2.02, 2.02]) { const s = new THREE.Shape([new THREE.Vector2(-2.6, 0), new THREE.Vector2(2.6, 0), new THREE.Vector2(0, 1.75)]); p.push([new THREE.ExtrudeGeometry(s, { depth: .08, bevelEnabled: false }), wall, [0, y + 2.5, z - .04], , , K.wood]); }
    const L = Math.hypot(3.2, 2.05), a = Math.atan2(2.05, 3.2);
    for (const k of [-1, 1]) p.push([box(L, .12, d + 1.5), roof, [k * 1.6, y + 3.35, .1], , [0, 0, -k * a], kind], [box(L + .1, .22, .10), trim, [k * 1.62, y + 3.40, d / 2 + .86], , [0, 0, -k * a]]);
    p.push([box(.34, .16, d + 1.6), trim, [0, y + 4.42, .1]]);
    p.push([box(3.6, .09, 2), roof, [.4, y + 2.35, 3.05], , [.24, 0, 0], K.zinc]); for (const x of [-1.2, 2.0]) p.push([cyl(.05, .05, 2.2), '#6a5140', [x, y + 1.15, 3.8], , , K.wood]);
    p.push([box(1, 1.95, .1), '#54382a', [-.2, y + 1.05, 2.1], , , K.wood], [box(1.14, .1, .16), trim, [-.2, y + 2.07, 2.12]]);
    const win = (x, z, ry) => { const c = Math.cos(ry), s = Math.sin(ry), at = (u, v, o) => [x + u * c + o * s, y + v, z - u * s + o * c]; p.push([box(.95, 1.05, .06), '#20344a', at(0, 1.45, .05), , [0, ry, 0], K.glass], [box(1.1, .09, .16), trim, at(0, 2.0, .06), , [0, ry, 0]], [box(1.1, .09, .2), trim, at(0, .9, .08), , [0, ry, 0]], [box(.05, 1.05, .1), trim, at(0, 1.45, .07), , [0, ry, 0]]); for (const k of [-1, 1]) p.push([box(.52, 1.08, .05), trim, at(k * .74, 1.45, .16), , [0, ry + k * -.35, 0], K.wood]); };
    win(1.55, 2.08, 0); win(-1.75, 2.08, 0); for (const z of [-1, 1]) { win(2.6, z, PI / 2); win(-2.6, z, -PI / 2); }
    for (let x = -2.5; x <= 2.51; x += .5) if (Math.abs(x + .2) > .5) p.push([box(.06, .8, .06), '#7a5a42', [x, y + .45, 3.78], , , K.wood]); p.push([box(5.2, .07, .09), '#8c6a4c', [0, y + .88, 3.78], , , K.wood]);
    for (let i = 0; i < 7; i++) p.push([box(1.1, .07, .28), '#8c6a4c', [-.2, y - .25 - i * .27, 4.05 + i * .24], , , K.wood]);
    // โอ่งน้ำ กระถาง ราวตากผ้า
    for (const [x, s] of [[-2, 1], [-1.3, .85]]) p.push([new THREE.LatheGeometry([[0, 0], [.26, 0], [.44, .3], [.42, .62], [.24, .8], [.29, .86]].map(q => new THREE.Vector2(...q)), 18), '#8c4a2c', [x * 1.05 - .9, .0, 4.4], [s, s, s], , K.plaster]);
    p.push([cyl(.02, .02, 3, 5), '#e9e4d8', [1.5, y + 1.75, 3.6], , [0, 0, PI / 2]], ...[['#e9f1f5', .5], ['#e2574c', 1.2], ['#f3c33f', 1.8], ['#4d8fc7', 2.4]].map(([c, x], i) => [box(.44, .62 + i % 2 * .16, .02), c, [x, y + 1.42, 3.6], , [.05, 0, 0], K.paper]));
    return bake(p);
  };
  G.house = house('#a9744a', '#a94a34', K.tile, '#f1e7d0'); G.house2 = house('#7fb0a4', '#8d9aa0', K.zinc, '#fbf6e8'); G.house3 = house('#d9b27c', '#3f6f86', K.tile, '#7a3f2c');
  // วัด: หลังคาซ้อนสามชั้น ช่อฟ้าทอง
  const wat = [[box(13, .7, 9), '#efe8d8', [0, .35, 0], , , K.plaster], [box(11.6, .5, 7.8), '#f7f2e4', [0, .95, 0], , , K.plaster], [box(8, 4, 5), '#fdfaf0', [0, 3.2, 0], , , K.plaster]];
  for (const z of [-3.2, 3.2]) for (let x = -4.8; x <= 4.81; x += 1.92) wat.push([cyl(.2, .24, 4, 12), '#fdf7e6', [x, 3.2, z], , , K.plaster], [cyl(.32, .22, .3, 12), '#f3bd2e', [x, 5.1, z], , , K.metal]);
  for (let i = 0; i < 3; i++) {
    const W = 4.6 - i * .95, y = 5.0 + i * 1.35, h = 2.1 - i * .1, D = 11.6 - i * 2.2, a = Math.atan2(h, W), L = Math.hypot(W, h);
    for (const k of [-1, 1]) { wat.push([box(D, .14, L), i === 1 ? '#2f7d4e' : '#d9502e', [0, y + h / 2, k * W / 2], , [k * a, 0, 0], K.plaster], [box(D + .1, .16, .22), '#f3bd2e', [0, y + .06, k * W], , , K.metal]); for (const e of [-1, 1]) wat.push([box(.16, .24, L + .1), '#f3bd2e', [e * D / 2, y + h / 2 + .05, k * W / 2], , [k * a, 0, 0], K.metal]); }
    for (const e of [-1, 1]) { const s = new THREE.Shape([new THREE.Vector2(-W, 0), new THREE.Vector2(W, 0), new THREE.Vector2(0, h)]); wat.push([new THREE.ExtrudeGeometry(s, { depth: .1, bevelEnabled: false }), i === 0 ? '#a5231f' : '#f3bd2e', [e * (D / 2 - .2), y, 0], , [0, PI / 2, 0]], [pipe([[e * D / 2, y + h - .1, 0], [e * (D / 2 + .35), y + h + .5, 0], [e * (D / 2 + .15), y + h + 1.2, 0]], .09, 10, 7), '#f3bd2e', , , , K.metal]); }
  }
  G.temple = bake(wat);
  // เจดีย์ทอง
  G.chedi = bake([[box(5, .8, 5), '#f7f2e4', [0, .4, 0], , , K.plaster], [new THREE.LatheGeometry([[2.1, 0], [2.1, .5], [1.8, .6], [1.8, 1.1], [1.5, 1.2], [1.55, 2], [1.35, 3], [.8, 3.9], [.55, 4.1], [.6, 4.4], [.42, 4.6], [.36, 5.4], [.2, 6.4], [.06, 8.4], [0, 8.6]].map(q => new THREE.Vector2(...q)), 28), '#f0b62c', [0, .8, 0], , , K.metal]]);
  // เรือพายจอดริมคลอง
  const hull = new THREE.SphereGeometry(1, 24, 12, 0, 6.2832, PI / 2, PI / 2);
  G.boat = bake([[hull, '#7d5236', [0, .34, 0], [.55, .42, 2.5], , K.wood], [hull, '#a87850', [0, .37, 0], [.48, .34, 2.38], , K.wood], ...[-1, 0, 1].map(z => [box(.95, .05, .28), '#b98a5c', [0, .28, z], , , K.wood]), [cyl(.022, .022, 2.6, 6), '#c79a68', [.2, .42, .2], , [1.45, 0, .1]], [cyl(.26, .20, .26, 16), '#c4904e', [0, .42, -.5], , , K.woven], ...[0, 1, 2, 3, 4].map(i => [ball(.09, 10, 8), ['#ffb11f', '#e8452e', '#8fc93c'][i % 3], [Math.cos(i * 1.26) * .11, .57, -.5 + Math.sin(i * 1.26) * .11]])]);
  G.rock = bake([[new THREE.DodecahedronGeometry(.7, 1), '#8d8b88', [0, .1, 0], [1.3, .8, 1], [.3, .5, .2], K.plaster], [new THREE.DodecahedronGeometry(.4, 1), '#7c7d80', [.9, 0, .4], [1.2, .8, 1], [.8, .2, .1], K.plaster]]);
  G.pier = bake([[box(1.5, .1, 3.4), '#93705a', [0, .45, 0], , , K.wood], ...[-.65, .65].flatMap(x => [-1.5, 0, 1.5].map(z => [cyl(.07, .08, 1.8), '#6a5140', [x, 0, z], , , K.wood]))]);
  // ใบบัวกับดอกบัว
  const pad = (x, z, s, c) => [new THREE.CircleGeometry(s, 18, .25, 5.8), c, [x, .015, z], , [-PI / 2, 0, r() * 6]];
  const lotus = (x, z, y, c) => [[cyl(.012, .012, y, 5), '#6a9a3a', [x, y / 2, z]], ...[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map(i => { const b = i % 2 ? .95 : .45; return [ball(.10, 6, 4), i % 2 ? c : '#ffd0e4', [x + Math.cos(i * .628) * .07 * (1 + b * .5), y + .06, z + Math.sin(i * .628) * .07 * (1 + b * .5)], [.42, 1.15, .22], [0, -i * .628, 0]]; }), [ball(.03, 5, 4), '#ffd23f', [x, y + .07, z]]];
  G.lotus = bake([pad(0, 0, .42, '#4d9a4a'), pad(.75, .25, .34, '#66ad4d'), pad(-.6, .5, .38, '#3f8a48'), pad(.2, -.8, .30, '#7dbb52'), pad(-.5, -.55, .26, '#5aa34c'), ...lotus(.35, .45, .32, '#f58ab8'), ...lotus(-.25, -.2, .20, '#ff9fc6')]);
  G.grass = tuft(lite ? 9 : 13, .30, .55, .016, ['#4a8620', '#62a02a', '#86b434', '#aebd48', '#c8b860'], r);
  G.reed = tuft(9, .16, 1.35, .020, ['#4a8a2c', '#6ea236', '#9ab24a'], r);
  G.rice = tuft(lite ? 7 : 10, .13, .62, .014, ['#6aa92a', '#86c034', '#a8d044'], r);
  // แบบไกล: ใบน้อยลงแต่ใหญ่ขึ้น มองจากระยะนั้นแทบไม่ต่าง
  for (const k of Object.keys(G)) if (k.endsWith('L')) {
    const g = G[k].clone(), ix = G[k].index.array, a = G[k].attributes.aCard.clone(), I = []; for (let i = 0; i < a.count; i++) a.setZ(i, a.getZ(i) * 1.65);
    for (let q = 0; q < ix.length; q += 6) if ((q / 6) % 3 === 0) I.push(...ix.slice(q, q + 6)); g.setAttribute('aCard', a); g.setIndex(I); G[k.slice(0, -1) + 'S'] = g;
  }
  return G;
}

export class World {
  constructor(scene, mirror, res, lite) {
    this.group = new THREE.Group(); scene.add(this.group); this.lite = lite; this.water = []; this.thick = 1;
    const wake = this.wake = { value: new THREE.Vector4() };
    const mat = defines => material(GROUND_V, GROUND_F, { defines, uniforms: { uMir: mirror, uRes: res, uWake: wake } });
    this.G = models(lite); this.solid = solid(); this.leaf = leafMat(leafSheet()); this.blade = bladeMat();
    const land = mat({}), Y = (...p) => u => { for (let i = 1; i < p.length; i++) if (u <= p[i][0]) { const [a, b] = p[i - 1], [c, d] = p[i]; return b + (d - b) * (u - a) / (c - a); } return p[p.length - 1][1]; };
    // หน้าตัดของแผ่นดิน: ซ้ายเป็นเนินสูง ขวาเป็นนาขั้นบันไดแล้วลาดลงหุบเขา
    const L = [[-170, 34], [-125, 39], [-90, 30], [-60, 18], [-40, 8.5], [-28, 3.2], [-18, .75], [-13, .3], [-12.2, .05], [-11.8, -.5], [-11.6, -2.6], [-7.4, -2.6], [-7.1, -.5], [-6.5, -.04], [-5.2, .04], [-3.6, .02]],
      A = [[3.6, .02], [5.4, .05], [7.4, .0], [8.5, -.8], [9.3, -3.4]], B = [[17, -3.4], [17.5, -1.1], [18.7, -1.1], [20, -3], [20.4, -5.4]], D = [[28.4, -5.4], [28.9, -2.95], [30.2, -2.95], [31.6, -5], [32, -7.6]], E = [[44, -7.6], [44.6, -4.95], [46.5, -5.1], [58, -10], [80, -22], [130, -48], [170, -62]];
    const flatY = Y(...L, ...A, ...B, ...D, ...E); this.landY = (u, s = 0) => flatY(u) * (u < -18 ? 1 + sst(-18, -45, u) * .34 * (Math.sin(s / 37 + u * .02) * .6 + Math.sin(s / 83 + 2 + u * .03)) : 1);
    const pool = (u, base, len, m) => ({ u, base, len, mat: m, water: true });
    this.canal = { base: -.35, len: 10 }; this.fields = [[8.7, 17.3, -1.15], [19.6, 28.7, -3.05], [31.2, 44.3, -5.05]];
    this.strips = [
      { u: [-3.75, -1.8, 0, 1.8, 3.75], y: () => .025, mat: mat({ ROAD: 1 }), water: true },
      pool([-11.9, -9.5, -7.0], -.35, 10, mat({ WATER: 1, POOL: '10.' })), ...this.fields.map(([a, b, h]) => pool([a, (a + b) / 2, b], h, 20, mat({ WATER: 1, PADDY: 1, POOL: '20.' }))),
      ...[L, A, B, D, E].map(q => ({ u: q.map(k => k[0]), y: this.landY, mat: land })),
    ];
    this.chunks = Array.from({ length: COUNT }, () => this.make());
    this.reset();
  }
  make() {
    const group = new THREE.Group(), lite = this.lite, strips = this.strips.map(def => {
      const cols = def.u.length, rows = def.len ? LEN / def.len * 3 + 1 : ROWS, n = cols * rows, g = new THREE.BufferGeometry(), I = [];
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('aR', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
      for (let r = 0; r < rows - 1; r++) for (let c = 0; c < cols - 1; c++) { const k = r * cols + c; I.push(k, k + 1, k + cols, k + 1, k + cols + 1, k + cols); }
      g.setIndex(I); const m = new THREE.Mesh(g, def.mat); m.renderOrder = 5; if (def.water) this.water.push(m); group.add(m); return m;
    });
    const caps = { tree: 16, wood: lite ? 40 : 66, flame: 5, gold: 5, bush: lite ? 40 : 60, pink: 8, bloom: 44, palm: 9, banana: 14, pole: 2, post: 8, rock: 8, house: 2, house2: 2, house3: 2, temple: 1, chedi: 1, boat: 2, pier: 2, lotus: 9, grass: lite ? 460 : 1250, reed: lite ? 40 : 90, rice: lite ? 330 : 950 };
    const props = {}, add = (geo, m, cap, cast) => { const q = new THREE.InstancedMesh(geo, m, cap); q.count = 0; group.add(q); if (cast) casts(q); return q; };
    for (const [name, cap] of Object.entries(caps)) {
      const list = props[name] = [], tiny = ['grass', 'reed', 'rice'].includes(name);
      if (this.G[name]) list.push(add(this.G[name], tiny ? this.blade : this.solid, cap, !tiny || name === 'reed'));
      if (name === 'wood') list.push(add(this.G.treeS, this.leaf, cap, true)); else if (this.G[name + 'L']) { const m = add(this.G[name + 'L'], this.leaf, cap, name !== 'bloom'); m.userData.lod = [this.G[name + 'L'], this.G[name + 'S']]; list.push(m); }
      list.cap = cap; list.n = 0; list.tiny = tiny;
    }
    const wire = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(5 * 2 * 12 * 2 * 3), 3)), new THREE.LineBasicMaterial({ color: '#27304a' }));
    group.add(wire); this.group.add(group);
    return { group, strips, props, wire, s0: 0 };
  }
  fill(ch, s0) {
    const O = place(s0, 0, 0, ch.o ||= {}), q = {}, w = {}, n = Math.round(s0 / LEN), rand = rng(n * 7919 + 13); ch.s0 = s0;
    // น้ำขังเป็นขั้น: ระดับเท่ากันทั้งบ่อ ไม่ไหลเอียงไปตามถนน
    const level = (s, base, len) => place((Math.floor(s / len + 1e-6) + 1) * len, 0, base, w).y;
    ch.strips.forEach((mesh, k) => {
      const def = this.strips[k], P = mesh.geometry.attributes.position, R = mesh.geometry.attributes.aR, rows = P.count / def.u.length; let i = 0;
      for (let r = 0; r < rows; r++) {
        const s = s0 + (def.len ? Math.floor(r / 3) * def.len + (r % 3) * def.len / 2 : r * STEP), y = def.len ? level(s0 + Math.floor(r / 3) * def.len, def.base, def.len) : 0;
        for (const u of def.u) { place(s, u, def.len ? 0 : def.y(u, s), q); P.setXYZ(i, q.x - O.x, (def.len ? y : q.y) - O.y, q.z - O.z); R.setXY(i++, u, s); }
      }
      P.needsUpdate = R.needsUpdate = true; mesh.geometry.computeBoundingSphere();
    });
    const M = new THREE.Matrix4(), e = M.elements;
    for (const l of Object.values(ch.props)) l.n = 0;
    const put = (name, s, u, size, turn = rand() * 6.283, y = this.landY(u, s), tall = size, abs = false) => {
      const l = ch.props[name]; if (l.n >= l.cap) return; const c = Math.cos(turn), k = Math.sin(turn); place(s, u, abs ? 0 : y, q);
      e[0] = c * size; e[2] = -k * size; e[5] = tall; e[8] = k * size; e[10] = c * size; e[12] = q.x - O.x; e[13] = (abs ? y : q.y) - O.y; e[14] = q.z - O.z; for (const m of l) m.setMatrixAt(l.n, M); l.n++;
    };
    const along = s => -place(s, 0, 0, q).a, wet = s => level(s, this.canal.base, this.canal.len);
    const many = (name, k, u0, u1, a, b) => { for (let i = Math.floor(k) + (rand() < k % 1 ? 1 : 0); i > 0; i--) put(name, s0 + rand() * LEN, u0 + rand() * (u1 - u0), a + rand() * (b - a)); };
    // บ้านริมคลองก่อน ต้นไม้หลบบ้าน
    const homes = []; for (const d of [9, 29]) if (rand() < .62) { const s = s0 + d + rand() * 4, u = -19.5 - rand() * 2, a = along(s); homes.push(s); put(['house', 'house2', 'house3'][rand() * 3 | 0], s, u, 1, a + 1.35 + rand() * .35, this.landY(u, s) + .1); put('pier', s - 1, -11.6, 1, a + 1.57, wet(s - 1) + .1, 1, true); if (rand() < .8) { const b = Math.floor(s / 10) * 10 + 5; put('boat', b, -10.4, .9, along(b) + (rand() - .5) * .2, wet(b) - .06, .9, true); } }
    const free = s => homes.every(h => Math.abs(h - s) > 5.5), side = (name, k, u0, u1, a, b) => { for (let i = 0; i < k; i++) { const s = s0 + rand() * LEN, u = u0 + rand() * (u1 - u0); if (u > -26 && u < 0 && !free(s)) continue; put(name, s, u, a + rand() * (b - a)); } };
    // ต้นไม้ริมทางฝั่งแดด เงาจึงทอดพาดถนน เว้นช่องกว้างไว้ให้เห็นหุบเขา
    for (let d = 6; d < LEN; d += 13 + rand() * 13) { const z = rand(), name = z < .30 ? 'flame' : z < .50 ? 'gold' : z < .78 ? 'palm' : z < .88 ? 'tree' : null; if (name) put(name, s0 + d, 6.6 + rand() * .6, name === 'palm' ? .85 + rand() * .2 : .80 + rand() * .22); }
    side('tree', 8, -44, -25, .9, 1.4); side('tree', 1, -18, -15, .8, 1); side('tree', 3, 47, 66, .8, 1.1); many('wood', ch.props.wood.cap * .86, -128, -38, 1.0, 1.9); many('wood', ch.props.wood.cap * .14, 60, 100, 1, 1.4);
    side('flame', 1.6, -36, -15, .9, 1.2); side('gold', 1.6, -32, -14.5, .9, 1.2);
    side('palm', 3, -30, -14, .8, 1.2); side('palm', 1.4, 17.8, 18.4, .7, .9); side('palm', 1, 29.2, 30, .8, 1);
    side('banana', 8, -19, -13.4, .8, 1.25); many('banana', 1.6, 17.8, 18.5, .7, .9); many('banana', 2, 45, 47, .9, 1.2);
    side('bush', ch.props.bush.cap * .3, -19, -12.8, .8, 1.5); many('bush', ch.props.bush.cap * .4, -40, -22, 1.4, 2.8); many('bush', 3, 17.7, 18.6, .6, 1); many('bush', 4, 45, 52, 1.1, 2); many('bush', 3, 6, 7.4, .5, .8); many('bush', 3, -6.4, -5.6, .45, .7);
    side('pink', 4, -17, -12.8, .8, 1.3); many('pink', 1.6, 5.6, 7.2, .6, .9); many('rock', 4, -24, -13, .6, 1.4); many('rock', 1.2, 6.8, 8, .5, .8);
    many('bloom', 20, 4.4, 7.4, .7, 1.1); many('bloom', 20, -6.3, -4.4, .7, 1.1);
    for (let i = 0; i < 8; i++) { const s = s0 + rand() * LEN, c = ((s % 10) + 10) % 10; if (c > 2.4 && c < 8.6) put('lotus', s, -11 + rand() * 3.2, .7 + rand() * .5, undefined, wet(s) + .01, undefined, true); }
    const rc = ch.props.reed.cap; many('reed', rc * .45, -7.0, -6.5, .7, 1.1); many('reed', rc * .35, -12.4, -11.9, .8, 1.2); many('reed', rc * .2, 7.8, 8.4, .6, .9);
    const gc = ch.props.grass.cap; for (let i = 0; i < gc; i++) { const z = rand(), u = z < .44 ? 3.68 + Math.pow(rand(), .85) * 4.4 : z < .76 ? -3.68 - Math.pow(rand(), .85) * 2.9 : z < .82 ? 17.4 + rand() * 1.4 : -12.3 - Math.pow(rand(), 1.4) * 16; put('grass', s0 + rand() * LEN, u, .75 + rand() * .5, undefined, undefined, (.55 + rand() * .8) * (Math.abs(u) < 4.3 ? .62 : 1)); }
    // ข้าวปักเป็นแถว สองขั้นแรกที่อยู่ใกล้ ขั้นล่างใช้สีของพื้นแทน
    const pc = ch.props.rice.cap; for (let i = 0; i < pc; i++) { const f = this.fields[rand() < .66 ? 0 : 1], s = s0 + rand() * LEN, u = f[0] + .5 + Math.floor(rand() * 13) * .62; put('rice', s, u + (rand() - .5) * .16, .9 + rand() * .3, undefined, level(s, f[2], 20) - .03, undefined, true); }
    for (let d = 5; d < LEN; d += 10) put('post', s0 + d, 4.15, 1, along(s0 + d), .02);
    if (((n % 8) + 8) % 8 === 3) { put('temple', s0 + 20, -34, 1.1, 1.0, this.landY(-28, s0 + 20)); put('chedi', s0 + 36, -27, 1.2, 0, this.landY(-25, s0 + 36)); }
    const W = ch.wire.geometry.attributes.position, a = {}, b = {}; let k = 0;
    for (const d of [0, 20]) {
      put('pole', s0 + d, 5.35, 1, along(s0 + d), 0);
      for (const [off, h] of [[-.75, 7.86], [0, 7.86], [.75, 7.86], [-.55, 7.14], [.55, 7.14]]) { place(s0 + d, 5.35 + off, h, a); place(s0 + d + 20, 5.35 + off, h, b); for (let j = 0; j < 12; j++) for (const t of [j / 12, (j + 1) / 12]) W.setXYZ(k++, a.x + (b.x - a.x) * t - O.x, a.y + (b.y - a.y) * t - O.y - 2.0 * t * (1 - t), a.z + (b.z - a.z) * t - O.z); }
    }
    W.needsUpdate = true; ch.wire.geometry.computeBoundingSphere();
    for (const l of Object.values(ch.props)) for (const m of l) { m.count = l.n; m.instanceMatrix.needsUpdate = true; if (l.n) m.computeBoundingSphere(); m.visible = l.n > 0; }
  }
  reset() { this.chunks.forEach((c, i) => this.fill(c, (i - 1) * LEN)); this.next = (COUNT - 1) * LEN; }
  update(s, at) {
    // เติมใหม่ทีละท่อนต่อเฟรม ไม่ให้กระตุก
    for (const c of this.chunks) if (c.s0 + LEN < s - 14) { this.fill(c, this.next); this.next += LEN; break; }
    for (const c of this.chunks) {
      c.group.position.set(c.o.x - at.x, c.o.y - at.y, c.o.z - at.z);
      // ใกล้ปักหญ้าเต็ม ไกลออกไปบางลง สุดสายตาใช้สีพื้นแทน
      const d = Math.max(0, c.s0 - s), k = d < 45 ? 1 : d < 90 ? .55 : d < 150 ? .22 : 0;
      for (const m of [...c.props.lotus, ...c.props.bloom]) m.visible = m.count > 0 && d < 110;   // ชิ้นเล็กที่ไกลเกินมองเห็น
      for (const l of Object.values(c.props)) if (!l.tiny) { for (const m of l) if (m.userData.lod) m.geometry = m.userData.lod[d > 62 ? 1 : 0]; } else for (const m of l) { m.count = Math.floor(l.n * k * this.thick); m.visible = m.count > 0; }
    }
  }
  mirror(on) { for (const m of this.water) m.visible = !on; for (const c of this.chunks) for (const k of ['bloom', 'lotus', 'rock', 'pier']) for (const m of c.props[k]) m.visible = !on && m.count > 0 && c.group.position.z > -110; for (const c of this.chunks) for (const m of [...c.props.grass, ...c.props.rice]) if (on) { m.userData.v = m.visible; m.visible = m.visible && c.group.position.z > -30; } else m.visible = m.userData.v; }
}
