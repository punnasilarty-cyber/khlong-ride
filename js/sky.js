// ภาพที่อบครั้งเดียวตอนโหลด: ท้องฟ้า 360 องศา ลายสุ่ม และแผ่นใบไม้
import { THREE, U, NOISE, rng, mix } from './core.js';

export const QUAD_V = 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}';
const quadGeo = new THREE.PlaneGeometry(2, 2), flat = new THREE.Camera();
export const quad = (fragmentShader, uniforms = {}) => { const m = new THREE.Mesh(quadGeo, new THREE.ShaderMaterial({ vertexShader: QUAD_V, fragmentShader, uniforms, depthTest: false, depthWrite: false })); m.frustumCulled = false; return m; };
export const run = (R, mesh, target) => { R.setRenderTarget(target); R.render(mesh, flat); };

export function bakeNoise(R) {
  const t = new THREE.WebGLRenderTarget(512, 512, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping });
  run(R, quad(`precision highp float;varying vec2 vUv;float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
  float v(vec2 p,float n,float k){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(h(mod(i,n)+k),h(mod(i+vec2(1,0),n)+k),f.x),mix(h(mod(i+vec2(0,1),n)+k),h(mod(i+1.,n)+k),f.x),f.y);}
  float b(float k){float a=.5,r=0.,n=16.;for(int i=0;i<5;i++){r+=a*v(vUv*n,n,k+float(i)*7.3);n*=2.;a*=.5;}return r/.97;}
  void main(){gl_FragColor=vec4(b(1.7),b(41.3),v(vUv*16.,16.,5.1),v(vUv*16.,16.,23.9));}`), t);
  U.uN.value = t.texture;
  // เก็บสำเนาไว้ฝั่งเครื่องด้วย เกมจะได้รู้ว่าล้อเหยียบแอ่งน้ำที่วาดอยู่จริงหรือเปล่า
  const px = new Uint8Array(512 * 512 * 4); R.readRenderTargetPixels(t, 0, 0, 512, 512, px); R.setRenderTarget(null);
  return (x, y, c) => { x = x * 32 - .5; y = y * 32 - .5; const i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, q = (m, n) => px[((n & 511) * 512 + (m & 511)) * 4 + c] / 255; return mix(mix(q(i, j), q(i + 1, j), a), mix(q(i, j + 1), q(i + 1, j + 1), a), b); };
}

// ---------- เมฆ: ก้อนกลมงอกก้อนกลมซ้อนกันหลายชั้น วาดเก็บทิศของผิวไว้ แล้วค่อยลงสีทีหลัง
function clouds() {
  const r = rng(20), out = [];
  let mid = [0, 0, 1, 1];   // กลางก้อนใหญ่ ใช้ให้แสงเงาไล่ทั้งก้อน ไม่ใช่ทีละเม็ด
  const grow = (x, y, R, z, level, base, top) => {
    if (y + R * .6 < base) return;
    out.push([x, y, z, R, base, (y - base) / top, (x - mid[0]) / mid[2], (y - mid[1]) / mid[3]]);
    if (!level) return;
    const n = level > 2 ? 10 : level > 1 ? 7 : 4;
    for (let i = 0; i < n; i++) {
      const a = -.35 + r() * 3.84, d = R * (.62 + r() * .40), k = R * (.34 + r() * .34);
      grow(x + Math.cos(a) * d, y + Math.sin(a) * d * .92, k, z + R * (r() * .75 - .05), level - 1, base, top);
    }
  };
  const tower = (x, w, h, base, z, level) => {
    mid = [x, base + h * .42, w * .62, h * .62];
    const n = 5 + (r() * 3 | 0);
    for (let i = 0; i < n; i++) { const t = i / (n - 1), R = w * mix(.34, .19, t) * (.85 + r() * .3); grow(x + (r() - .5) * w * mix(.8, .3, t), base + t * (h - R) + R * .3, R, z + r() * 2, level, base, h); }
    for (let i = 0; i < 5; i++) { const R = w * (.13 + r() * .1); grow(x + (r() - .5) * w * 1.7, base + R * .5, R, z + 3 + r() * 2, level - 1, base, h); }
  };
  // ด้านหน้าคือ 0 องศา: ก้อนใหญ่สองข้าง เปิดช่องฟ้าไว้ตรงกลาง
  for (const [x, w, h] of [[-34, 23, 27], [23, 15, 17], [52, 25, 31], [84, 22, 20], [122, 28, 30], [160, 22, 20], [198, 28, 32], [236, 24, 24], [276, 28, 30], [306, 18, 18]]) tower(x, w, h, 3, 20, 3);
  for (let x = 0; x < 360; x += 11) tower(x + r() * 6, 9 + r() * 8, 4 + r() * 6, 2.2, 0, 2);
  for (let i = 0; i < 16; i++) { const y = 26 + r() * 24; tower(r() * 360, 5 + r() * 7, 2.2 + r() * 2, y, 40, 2); }
  return out;
}
export function bakeSky(R, lite) {
  const w = Math.min(R.capabilities.maxTextureSize, lite ? 4096 : 8192), h = w / 4;
  const opt = { wrapS: THREE.RepeatWrapping };
  const form = new THREE.WebGLRenderTarget(w, h, { ...opt, depthBuffer: true, minFilter: THREE.LinearFilter });
  const list = clouds(), all = [];
  for (const c of list) for (const d of [-360, 0, 360]) if (c[0] + d > -c[3] && c[0] + d < 360 + c[3]) all.push([c[0] + d, ...c.slice(1)]);
  const g = new THREE.InstancedBufferGeometry(); g.index = quadGeo.index; g.setAttribute('position', quadGeo.attributes.position); g.instanceCount = all.length;
  g.setAttribute('aA', new THREE.InstancedBufferAttribute(new Float32Array(all.flatMap(c => c.slice(0, 4))), 4)); g.setAttribute('aB', new THREE.InstancedBufferAttribute(new Float32Array(all.flatMap(c => c.slice(4))), 4));
  const puffs = new THREE.Mesh(g, new THREE.ShaderMaterial({
    vertexShader: 'attribute vec4 aA;attribute vec4 aB;varying vec2 q;varying vec4 vA;varying vec4 vB;varying float vY;void main(){q=position.xy;vA=aA;vB=aB;vec2 p=aA.xy+q*aA.w;vY=p.y;gl_Position=vec4(p.x/180.-1.,(p.y+15.)/45.-1.,0.,1.);}',
    fragmentShader: `precision highp float;varying vec2 q;varying vec4 vA;varying vec4 vB;varying float vY;${NOISE}
    void main(){float a=atan(q.y,q.x),e=1.-.16*vn(vec2(a*3.+vA.x*7.,vA.y*3.))-.07*vn(vec2(a*9.+vA.y*5.,vA.x));float r=length(q)/e;if(r>1.||vY<vB.x+.35*vn(vec2(vA.x*3.+q.x*2.,1.)))discard;
     float z=sqrt(1.-r*r);gl_FragDepth=clamp(.5-(vA.z+z*vA.w)*.005,0.,1.);vec2 k=mix(q/e,clamp(vB.zw,-1.,1.)*.95,.42+.10*smoothstep(3.,.6,vA.w));gl_FragColor=vec4(k*.5+.5,clamp(vB.y+q.y*vA.w*.02,0.,1.),1.);}` }));
  puffs.frustumCulled = false; const sc = new THREE.Scene(); sc.add(puffs);
  R.setRenderTarget(form); R.setClearColor(0, 0); R.clear(); R.render(sc, flat);

  const out = new THREE.WebGLRenderTarget(w, h, { ...opt, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: 4 });
  run(R, quad(`precision highp float;varying vec2 vUv;uniform vec3 uSun;uniform sampler2D uF;uniform vec2 uD;${NOISE}
  void main(){float az=vUv.x*6.2831853,el=vUv.y*1.5708-.2618;vec3 d=vec3(sin(az)*cos(el),sin(el),-cos(az)*cos(el));vec2 o=vec2(cos(az),sin(az));
   vec3 c=mix(vec3(.80,.92,.95),vec3(.33,.70,.94),smoothstep(0.,.18,d.y));c=mix(c,vec3(.09,.43,.84),smoothstep(.14,.48,d.y));c=mix(c,vec3(.03,.25,.66),smoothstep(.5,.95,d.y));
   vec2 w=d.xz/(max(d.y,0.)+.16);
   {float f=fbm(w*vec2(3.2,1.6)+fbm(w*3.)*1.2),k=fbm(w*11.);c=mix(c,vec3(.88,.95,1.),smoothstep(.50,.82,f*.72+k*.3)*smoothstep(.16,.38,d.y)*.6);}
   // เมฆเกล็ดเล็กๆ เป็นฝูง ขอบคม
   {vec2 g=w*9.+fbm(w*4.)*2.;float sh=smoothstep(.46,.62,fbm(w*1.5+4.))*smoothstep(.20,.36,d.y),f=smoothstep(.575,.60,fbm(g)+.10*(sh-.5));c=mix(c,mix(vec3(.84,.82,.96),vec3(1.,.97,.93),smoothstep(.60,.63,fbm(g+vec2(.10,.16)))),f*sh*.95);}
   // รุ้งหลังฝน อยู่ตรงข้ามดวงอาทิตย์
   float ra=acos(clamp(dot(d,normalize(vec3(-.34,-.16,-1.))),-1.,1.)),b=(ra-.56)/.062;vec3 bow=vec3(0.);
   if(b>0.&&b<1.)bow=clamp(abs(fract(vec3((1.-b)*.78)+vec3(0.,.667,.333))*6.-3.)-1.,0.,1.)*smoothstep(0.,.12,d.y);
   if(b>0.&&b<1.){vec3 k=mix(vec3(1.),bow,.72);c=mix(c,k*mix(vec3(.95),c+.35,.35),.42*sin(b*3.14159)*smoothstep(.02,.16,d.y));}
   // เมฆ: ขอบบิดเล็กน้อยให้เหมือนปาดพู่กัน แล้วลงสีเป็นห้าโทน
   vec2 j=(vec2(fbm(vec2(az,el)*70.),fbm(vec2(az,el)*70.+9.))-.5)*vec2(.0030,.012);j*=smoothstep(0.,.02,min(vUv.x,1.-vUv.x));
   vec4 f=texture2D(uF,vUv+j);
   if(f.a>.02){vec2 q=(f.xy/f.a)*2.-1.;vec3 n=vec3(q,sqrt(max(0.,1.-dot(q,q))));
    // แสงมาจากขวาบน เทียบจากมุมมองของคนยืนดู
    float side=dot(uSun,vec3(cos(az),0.,sin(az))),front=-dot(uSun.xz,vec2(sin(az),-cos(az)));
    float l=dot(n,normalize(vec3(side*1.1,.75,front*.7+.35)));float hgt=f.z/f.a;
    // เงาของก้อนข้างบนที่ทับลงมา
    float oc=0.;for(int i=1;i<=5;i++){vec4 g=texture2D(uF,vUv+vec2(side*.0016,.0062)*float(i));oc+=g.a*step(hgt+.02,g.z/max(g.a,.01));}
    l+=hgt*.40-.17-oc*.040+(fbm(vec2(az,el)*34.)-.5)*.34;
    l=max(l,l*.55+.20)*1.10+.07;vec3 k=vec3(.55,.60,.86);k=mix(k,vec3(.68,.70,.93),smoothstep(.08,.14,l));k=mix(k,vec3(.86,.80,.94),smoothstep(.27,.33,l));k=mix(k,vec3(.985,.90,.90),smoothstep(.45,.51,l));k=mix(k,vec3(1.,.975,.93),smoothstep(.62,.68,l));k=mix(k,vec3(1.,1.,.975),smoothstep(.84,.90,l));
    k=mix(k,vec3(.80,.90,.96),smoothstep(.17,.0,el)*.55);k=mix(k,k*(.75+.5*bow),b>0.&&b<1.?.35*sin(b*3.14159):0.);c=mix(c,k,smoothstep(.35,.65,f.a));}
   // ภูเขาสี่ชั้น มีสันและเงา
   if(el>=-.004)for(int i=0;i<4;i++){float I=float(i),q=I/3.,m=mix(.150,.030,q)*(.30+1.25*pow(fbm(o*(2.6+1.8*I)+11.+7.*I),1.35)+.10*fbm(o*40.+I));
    if(el<m){float t=el/m,s=fbm(vec2(dot(o,vec2(31.,17.))*(1.4+I)+t*2.5,t*3.+I*9.))+.25*fbm(o*90.+t*6.);vec3 lo=mix(vec3(.48,.66,.88),vec3(.16,.42,.47),q),hi=mix(vec3(.62,.78,.93),vec3(.40,.64,.42),q);
     c=mix(lo,hi,smoothstep(.55,.62,s));c=mix(c,vec3(.78,.90,.94),smoothstep(.70,0.,t)*.75);}}
   // หุบเขาข้างล่าง: นาเป็นผืนๆ แม่น้ำ หมู่บ้าน เงาเมฆ วาดตามระยะจริงของพื้นราบที่อยู่ต่ำกว่าถนน
   if(el<0.){float r=min(.17/tan(max(-el,.0025)),60.);vec2 p=vec2(sin(az),-cos(az))*r,b0=vec2(.88*p.x+.47*p.y,.88*p.y-.47*p.x);
    float big=step(1.9,r),z=mix(.105,.34,big);vec2 f=b0/vec2(z,z*.52);f.x+=.35*sin(f.y*1.7)+.5*step(1.,mod(f.y,2.));f.y+=.18*sin(f.x*1.3);vec2 id=floor(f),fr=fract(f);float h=h21(id+big*31.);
    vec3 g=h<.30?vec3(.36,.60,.20):h<.52?vec3(.52,.72,.24):h<.70?vec3(.70,.76,.28):h<.82?vec3(.88,.76,.34):h<.92?vec3(.27,.50,.22):vec3(.66,.84,.92);
    g*=.92+.16*fbm(b0*mix(60.,22.,big));vec2 ed=min(fr,1.-fr);g=mix(vec3(.20,.38,.16),g,smoothstep(.0,.07,ed.x)*smoothstep(.0,.13,ed.y));
    // ดงไม้ มีด้านสว่างด้านเงา
    float w1=fbm(p*7.+3.),w2=fbm(p*7.+3.+vec2(.05,.02)),wood=smoothstep(.55,.60,w1+.16*(fbm(p*1.3)-.5));g=mix(g,mix(vec3(.10,.28,.16),vec3(.34,.56,.20),smoothstep(-.03,.05,w1-w2+.10*(vn(p*70.)-.5))),wood);
    // แม่น้ำกับทะเลสาบ
    float rc=1.35+.42*sin(p.y*1.25+.4)+.16*sin(p.y*3.3),rd=abs(p.x-rc)-(.10+.05*sin(p.y*2.1)),lk=length((p-vec2(.5,-4.4))*vec2(.55,1.))-.85-.25*(fbm(p*2.)-.5),wd=min(rd,lk);
    g=mix(g,vec3(.86,.80,.58),smoothstep(.05,.02,wd)*.8);g=mix(g,vec3(.12,.30,.17),smoothstep(.045,.03,wd)*step(.45,vn(p*40.)));
    float gl=vn(vec2(az*420.,el*2600.));vec3 rv=mix(vec3(.30,.62,.80),vec3(.78,.91,.97),smoothstep(.35,.75,fbm(vec2(az*30.,el*260.))));rv=mix(rv,vec3(1.,.99,.94),smoothstep(.78,.86,gl)*.8);g=mix(g,rv,smoothstep(.012,-.004,wd));
    // หลังคาบ้านกับยอดเจดีย์
    float vil=smoothstep(.60,.68,vn(p*1.9+8.))*step(.06,wd)*(1.-smoothstep(2.6,4.,r));vec2 hq=vec2(az*230.,el*mix(420.,900.,smoothstep(.6,2.5,r))),hi=floor(hq),hf=fract(hq);float hh=h21(hi+5.);
    if(vil>.1&&hh<vil*.55&&hf.x<.72&&hf.y<.70)g=hf.y>.30?(hh<.18?vec3(.86,.42,.28):hh<.36?vec3(.95,.93,.88):vec3(.58,.70,.80)):vec3(.96,.92,.84);
    float cs=smoothstep(.50,.60,fbm(p*.62+2.));g*=mix(vec3(1.06,1.03,.94),vec3(.56,.68,.86),cs*.85);
    g=mix(g,vec3(.56,.79,.92),1.-exp(-pow(r/8.5,1.2)));c=mix(g,vec3(.80,.91,.95),smoothstep(-.016,0.,el)*.5);}
   gl_FragColor=vec4(c,1.);}`, { uSun: U.uSun, uF: { value: form.texture }, uD: { value: new THREE.Vector2(1 / w, 1 / h) } }), out);
  R.setRenderTarget(null); form.dispose(); U.uSky.value = out.texture;
  const mesh = quad(`precision highp float;varying vec2 vUv;uniform sampler2D uSky;uniform mat4 uInv;
  void main(){vec4 p=uInv*vec4(vUv*2.-1.,1.,1.);vec3 d=normalize(p.xyz/p.w-cameraPosition);float el=asin(clamp(d.y,-1.,1.)),az=atan(d.x,-d.z);
   gl_FragColor=vec4(textureLod(uSky,vec2(fract(az/6.2831853),clamp(el/1.5708+.16667,.002,.998)),0.).rgb,1.);}`, { uSky: U.uSky, uInv: { value: new THREE.Matrix4() } });
  mesh.renderOrder = -10; return mesh;
}

// ---------- แผ่นใบไม้สี่แบบ วาดด้วย canvas: ใบกว้าง ใบเล็ก ดอกเป็นช่อ ดอกห้อย
export function leafSheet() {
  const S = 512, c = document.createElement('canvas'); c.width = c.height = S * 2; const x = c.getContext('2d'), r = rng(5);
  const leaf = (px, py, l, w, a, t) => { x.save(); x.translate(px, py); x.rotate(a); x.fillStyle = `rgb(${t},${t},${t})`; x.beginPath(); x.moveTo(-l / 2, 0); x.quadraticCurveTo(0, -w, l / 2, 0); x.quadraticCurveTo(0, w, -l / 2, 0); x.fill(); x.strokeStyle = `rgba(255,255,255,.35)`; x.lineWidth = 1.5; x.beginPath(); x.moveTo(-l / 2, 0); x.lineTo(l / 2, 0); x.stroke(); x.restore(); };
  const spread = (n, ox, oy, R, f) => { for (let i = 0; i < n; i++) { const a = r() * 6.283, d = Math.sqrt(r()) * R; f(ox + Math.cos(a) * d, oy + Math.sin(a) * d, a, i / n); } };
  spread(150, 256, 256, 185, (px, py, a, t) => leaf(px, py, 74 + r() * 34, 21 + r() * 9, a + (r() - .5) * 1.5, 70 + t * 130 + r() * 50));
  spread(420, 768, 256, 205, (px, py, a, t) => leaf(px, py, 34 + r() * 18, 11 + r() * 5, a + (r() - .5) * 2, 70 + t * 130 + r() * 50));
  spread(90, 256, 768, 190, (px, py, a, t) => { const v = 120 + t * 100 + r() * 35; for (let k = 0; k < 5; k++) { const b = a + k * 1.2566; x.fillStyle = `rgb(${v},${v},${v})`; x.beginPath(); x.ellipse(px + Math.cos(b) * 15, py + Math.sin(b) * 15, 17, 11, b, 0, 7); x.fill(); } x.fillStyle = '#fff'; x.beginPath(); x.arc(px, py, 5, 0, 7); x.fill(); });
  for (let s = 0; s < 9; s++) { const px = 768 + (s - 4) * 42 + (r() - .5) * 20, L = 260 + r() * 150; for (let i = 0; i < 26; i++) { const t = i / 26, v = 130 + r() * 120; x.fillStyle = `rgb(${v},${v},${v})`; x.beginPath(); x.ellipse(px + (r() - .5) * 42 * (1 - t * .7), 550 + t * L, 13 * (1.15 - t * .6), 10 * (1.15 - t * .6), r() * 3, 0, 7); x.fill(); } }
  const t = new THREE.CanvasTexture(c); t.premultiplyAlpha = false; t.anisotropy = 4; t.colorSpace = THREE.NoColorSpace; return t;
}
