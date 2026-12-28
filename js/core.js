// ของกลาง: คณิตศาสตร์ เส้นถนน แสงเงา และวัสดุ
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.min.js';
export { THREE };
THREE.ColorManagement.enabled = false;

export const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x;
export const mix = (a, b, t) => a + (b - a) * t;
export const sst = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
// เข้าหาเป้าแบบไม่ขึ้นกับจำนวนเฟรม จอ 30 หรือ 144 Hz ได้ความรู้สึกเดียวกัน
export const ease = (x, to, rate, dt) => to + (x - to) * Math.exp(-rate * dt);
export const rng = seed => { let a = seed >>> 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };
export const unpack = (s, T) => new T(Uint8Array.from(atob(s), c => c.charCodeAt(0)).buffer);

// ---------- เส้นถนน: ทิศและความชันเป็นสูตร แล้วสะสมเป็นตำแหน่งจริงทีละเมตร (เก็บเป็นตาราง ต่อยาวเมื่อต้องใช้)
// หันได้ไม่เกินราว 45 องศาจากทิศตั้งต้น หุบเขาจึงอยู่ทางขวาเสมอ
const S0 = 120, path = { x: [0], y: [0], z: [0], t: [0], g: [0] };
export const turnAt = s => { const k = sst(10, 120, s); return k * (.50 * Math.sin(s / 54) * (.62 + .38 * Math.sin(s / 290 + 1)) + .20 * Math.sin(s / 24 + 1.3) * (.5 + .5 * Math.sin(s / 170))); };
export const gradeAt = s => -(.058 + .026 * Math.sin(s / 95) + .010 * Math.sin(s / 43 + 2));
export const bendAt = s => (turnAt(s + .5) - turnAt(s - .5));
const need = n => { for (let i = path.x.length; i <= n; i++) { const s = i - S0 - .5, a = turnAt(s); path.x.push(path.x[i - 1] + Math.sin(a)); path.z.push(path.z[i - 1] - Math.cos(a)); path.y.push(path.y[i - 1] + gradeAt(s)); path.t.push(turnAt(s + .5)); path.g.push(gradeAt(s + .5)); } };
path.t[0] = turnAt(-S0); path.g[0] = gradeAt(-S0);
export const WIDE = 14;
// จุดบนโลก: s ตามถนน u ไปทางขวา h สูงจากผิวถนน ใกล้ถนนตั้งฉากกับถนนจริง ไกลออกไปเลื่อนตรงๆ พื้นจึงไม่พับทับกันในโค้ง
export function place(s, u, h, o) {
  const f = Math.max(0, s + S0), i = Math.floor(f), k = f - i; need(i + 1);
  const L = a => a[i] + (a[i + 1] - a[i]) * k, a = L(path.t), w = clamp(u, -WIDE, WIDE);
  o.x = L(path.x) + Math.cos(a) * w + u - w; o.y = L(path.y) + h; o.z = L(path.z) + Math.sin(a) * w; o.a = a; o.g = L(path.g); return o;
}
export const HALF = 3.6;

export const U = {
  uTime: { value: 0 }, uSun: { value: new THREE.Vector3(.66, .62, .30).normalize() },
  uHaze: { value: new THREE.Color('#a5d3ea') }, uClip: { value: new THREE.Vector4(0, 1, 0, -1e4) },
  uNR: { value: null }, uNW: { value: null }, uNT: { value: null }, uNM: { value: 1 },   // ผิวนูน: ถนน ไม้ กระเบื้อง และสวิตช์
  uN: { value: null }, uSky: { value: null }, uSh: { value: null }, uShM: { value: new THREE.Matrix4() }, uShD: { value: 1 / 2048 }, uSh2: { value: null }, uShM2: { value: new THREE.Matrix4() }, uShD2: { value: 1 / 1024 },
  uAt: { value: new THREE.Vector2() },   // จุดของโลกที่คนอยู่ ลายที่ผูกกับพื้นจึงไม่ไหลตามคน
};

export const NOISE = `
float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+1.),f.x),f.y);}
float fbm(vec2 p){float a=.5,r=0.;for(int i=0;i<5;i++){r+=a*vn(p);p=p*2.03+vec2(17.3,9.1);a*=.5;}return r/.97;}
`;
// ลายสุ่มที่อบเป็นภาพไว้แล้ว อ่านถูกกว่าคำนวณสดหลายเท่า: r,g ละเอียดหลายชั้น b,a ชั้นเดียว
export const COMMON = `precision highp float;precision highp sampler2DShadow;
uniform vec3 uSun,uHaze;uniform vec4 uClip;uniform float uTime,uShD,uShD2;uniform sampler2D uN,uSky;uniform vec2 uAt;uniform float uNM;
bool under(vec3 w){return dot(w,uClip.xyz)<uClip.w-.010*length(w.xz);}
#ifndef CAST
uniform sampler2DShadow uSh,uSh2;uniform mat4 uShM,uShM2;
#endif
float fb(vec2 p){return texture2D(uN,p*.0625).r;}float fb2(vec2 p){return texture2D(uN,p*.0625).g;}float vb(vec2 p){return texture2D(uN,p*.0625).b;}float vb2(vec2 p){return texture2D(uN,p*.0625).a;}
vec3 haze(vec3 c,vec3 w){float d=length(w-cameraPosition);return mix(c,uHaze,(1.-exp(-pow(d/290.,1.55)))*.96);}
vec3 skyAt(vec3 d,float lod){float el=asin(clamp(abs(d.y),0.,1.)),az=atan(d.x,-d.z);return textureLod(uSky,vec2(fract(az/6.2831853),min(el/1.5708+.16667,.998)),lod).rgb;}
#ifndef CAST
// เอียงทิศผิวตาม normal map หาแกนของลายจากอัตราเปลี่ยนบนจอ ใช้ได้กับทุกทรงโดยไม่ต้องเก็บแกนไว้ที่จุดยอด
vec3 bump(vec3 n,vec3 w,vec2 q,sampler2D t,float k){vec2 x=(texture2D(t,q).rg*2.-1.)*k;vec3 a=cross(dFdy(w),n),b=cross(n,dFdx(w));vec2 d=dFdx(q),e=dFdy(q);vec3 T=a*d.x+b*e.x,B=a*d.y+b*e.y;float m=inversesqrt(max(max(dot(T,T),dot(B,B)),1e-20));return normalize(n+(T*x.x+B*x.y)*m);}
// 1 = แดดส่องถึง 0 = อยู่ในเงา
float sunFar(vec3 w){vec3 p=(uShM2*vec4(w,1.)).xyz;vec2 e=abs(p.xy-.5);float m=max(e.x,e.y);if(m>.495||p.z>1.)return 1.;
 float r=uShD2*.9,s=.25*(texture(uSh2,p+vec3(r,.4*r,0.))+texture(uSh2,p+vec3(-r,-.4*r,0.))+texture(uSh2,p+vec3(-.4*r,r,0.))+texture(uSh2,p+vec3(.4*r,-r,0.)));return mix(s,1.,smoothstep(.42,.495,m));}
float sunAt(vec3 w){vec3 p=(uShM*vec4(w,1.)).xyz;vec2 e=abs(p.xy-.5);float m=max(e.x,e.y);if(m>.495||p.z>1.)return sunFar(w);
 float r=uShD*1.3,s=texture(uSh,p)*.2;
 s+=(texture(uSh,p+vec3(r,.4*r,0.))+texture(uSh,p+vec3(-r,-.4*r,0.))+texture(uSh,p+vec3(-.4*r,r,0.))+texture(uSh,p+vec3(.4*r,-r,0.)))*.2;
 return m>.43?mix(s,sunFar(w),smoothstep(.43,.495,m)):s;}
#endif
const vec3 SUNLIT=vec3(1.20,1.07,.86),SHADE=vec3(.40,.47,.80);
`;

export const material = (vertexShader, fragmentShader, { uniforms = {}, defines = {}, side = THREE.DoubleSide, a2c = false } = {}) => {
  const o = { vertexShader, fragmentShader, side, uniforms: { ...U, ...uniforms } };
  const m = new THREE.ShaderMaterial({ ...o, defines, alphaToCoverage: a2c });
  m.userData.cast = new THREE.ShaderMaterial({ ...o, defines: { ...defines, CAST: 1 } });
  return m;
};
export const casts = m => { m.layers.enable(1); m.userData.cast = true; return m; };

// ---------- ของแข็งทุกชนิด: ชนิดพื้นผิว (kind) เลือกลายไม้ กระเบื้อง ปูน เปลือกไม้ โลหะ ฯลฯ
export const K = { plain: 0, wood: 1, tile: 2, plaster: 3, bark: 4, woven: 5, metal: 6, check: 7, zinc: 8, glass: 9, frond: 10, banana: 11, rubber: 12, fur: 13, paper: 14, fruit: 15 };
const SOLID_V = `
attribute vec3 color;attribute float aK;varying vec3 vC,vW,vN,vL,vM;varying vec2 vT;varying float vK;uniform float uTime;
void main(){vec3 p=position;mat4 m=modelMatrix;
#ifdef USE_INSTANCING
 m=modelMatrix*instanceMatrix;
#endif
 vec4 w=m*vec4(p,1.);
 if(aK>9.5&&aK<11.5){float q=uTime*1.6+m[3].x*.7+m[3].z*.4;w.xyz+=vec3(sin(q+uv.x*3.),sin(q*1.3+uv.x*4.+p.x)*.8,cos(q*.8+p.z))*.10*uv.x*uv.x;}
 vL=p;vM=normal;vT=uv;vK=aK;vC=color;vW=w.xyz;vN=normalize(mat3(m)*normal);gl_Position=projectionMatrix*viewMatrix*w;}`;
const SOLID_F = `${COMMON}
varying vec3 vC,vW,vN,vL,vM;varying vec2 vT;varying float vK;uniform float uMask;uniform sampler2D uNR,uNW,uNT;
void main(){float k=floor(vK+.5);
 if(k==10.){float a=abs(vT.y);if(a>.07&&fract(vT.x*24.-a*3.5)>.70-.25*a)discard;}
 if(k==11.&&abs(vT.y)>.35&&fract(vT.x*9.+sin(vT.x*31.)*.3)>.94)discard;
#ifdef CAST
 gl_FragColor=vec4(1.);
#else
 if(under(vW))discard;
 vec3 n=normalize(vN);if(!gl_FrontFacing)n=-n;vec3 b=vC,an=abs(vM),v=normalize(cameraPosition-vW);float gloss=0.,thru=0.;
 vec2 q=an.x>max(an.y,an.z)?vL.zy:an.y>an.z?vL.xz:vL.xy;
 if(k==1.){float r=q.y*7.,id=floor(r);b*=.78+.34*vb(vec2(id*3.7,floor(q.x*.7+id*.37)*5.1));b*=.86+.28*fb(vec2(q.x*2.2+id*9.,r*2.6));b*=1.-.5*smoothstep(.40,.49,abs(fract(r)-.5));}
 else if(k==2.){vec2 t=vec2(vL.z*4.2,length(vL.xy-vec2(0.,vL.y>3.?0.:0.))*4.6+abs(vL.x)*2.);t.x+=step(1.,mod(t.y,2.))*.5;vec2 f=fract(t);b*=.72+.5*h1;}
 else if(k==3.){b*=.88+.2*fb(q*1.6);b=mix(b,vec3(.42,.46,.36),smoothstep(.55,.85,fb2(q*1.1+7.)+.5*smoothstep(1.,0.,vL.y))*.5);}
 else if(k==4.){b*=.62+.75*fb(vec2(atan(vL.x,vL.z)*5.,vL.y*1.2));b*=.85+.25*step(.25,fract(vL.y*2.6+vb(vL.xz*8.)*.4));}
 else if(k==5.){vec2 t=vT*vec2(64.,26.);float r=floor(t.y),w=sin((t.x+r)*3.1416)*.5+.5;b*=.66+.44*w*sqrt(max(0.,1.-pow(fract(t.y)*2.-1.,2.)));b*=.88+.24*vb(vec2(floor(t.x*.5),r)*3.1);}
 else if(k==6.){gloss=1.;}
 else if(k==7.){vec2 t=vT*vec2(26.,7.);float a=step(.5,fract(t.x)),c=step(.5,fract(t.y));b=mix(vec3(.96,.93,.86),vC,(a+c)*.5);b*=.92+.12*sin(vT.x*180.)*sin(vT.y*60.);}
 else if(k==8.){float s=sin(vL.z*34.);b*=.82+.20*s;b=mix(b,vec3(.50,.26,.15),smoothstep(.50,.72,fb(vec2(vL.z*1.3,length(vL.xy)*.7)))*.75);gloss=.12;}
 else if(k==9.){gloss=.8;}
 else if(k==10.){b*=.70+.55*vT.x;b*=1.+.35*smoothstep(.08,.0,abs(vT.y));thru=.55;}
 else if(k==11.){b*=.86+.2*sin(vT.x*70.+abs(vT.y)*9.);b=mix(b,vec3(.80,.86,.45),smoothstep(.07,.02,abs(vT.y)));thru=.7;}
 else if(k==12.){gloss=.10;b*=.8+.3*step(.4,fract(atan(vL.y,vL.z)*24.));}
 else if(k==13.){b*=.84+.32*fb(vL.xy*9.+vL.z*4.);}
 else if(k==14.){b*=.90+.16*fb(q*5.);}
 if(k==15.)gloss=.12;
 vec3 n0=n;float nf=uNM*smoothstep(60.,12.,length(cameraPosition-vW));
 if(nf>0.){if(k==1.)n=bump(n,vW,vec2(q.x*.30,q.y*.875),uNW,nf);else if(k==2.)n=bump(n,vW,vec2(vL.z*4.2,length(vL.xy)*4.6+abs(vL.x)*2.)/8.,uNT,nf);else if(k==3.)n=bump(n,vW,q*.55,uNR,nf*.75);else if(k==4.)n=bump(n,vW,vec2(vL.y*.35,atan(vL.x,vL.z)*.9549),uNW,nf*.9);else if(k==5.)n=bump(n,vW,vT*vec2(8.,3.),uNW,nf*.35);}
 float d=dot(n,uSun),s=sunAt(vW+n*.035);
 float l=smoothstep(-.04,.16,d+(fb(vW.xz*1.3+vW.y)-.5)*.12)*s;
 vec3 amb=SHADE*(.86+.30*n.y)+vec3(.10,.13,.05)*max(-n.y,0.);
 vec3 c=b*mix(amb,SUNLIT*(.80+.26*max(d,0.)),l);
 if(nf>0.){float e=d-dot(n0,uSun),y=dot(n-n0,normalize(v+vec3(0.,.8,0.)));c*=1.+clamp(e*1.15*l+y*.75*(1.-l),-.55,.45);}
 if(k==15.)c=mix(c,b*vec3(1.05,.98,.80),.55);
 c+=b*vec3(.55,.62,.10)*thru*max(-d,0.)*s;
 float fr=pow(1.-abs(dot(n,v)),3.);
 if(gloss>0.){vec3 r=reflect(-v,n);c=mix(c,skyAt(r,2.5)*(r.y<0.?vec3(.45,.55,.45):vec3(1.)),gloss*(.22+.6*fr));c+=pow(max(dot(r,uSun),0.),70.)*gloss*s*1.1;}
 c+=fr*.10*uHaze*(.4+.6*l);
 gl_FragColor=vec4(haze(c,vW),uMask);
#endif
}`.replace("b*=.72+.5*h1;", "b*=.74+.42*vb(floor(t)*3.3);b*=1.-.55*smoothstep(.72,1.,f.y);b*=1.-.35*smoothstep(.40,.5,abs(f.x-.5));");
export const solid = (mask = 1) => material(SOLID_V, SOLID_F, { uniforms: { uMask: { value: mask } } });

// ---------- พุ่มใบไม้: แผ่นภาพเล็กๆ หันหากล้อง แต่รับแสงเหมือนเป็นพุ่มกลม
const LEAF_V = `
attribute vec3 color;attribute vec4 aCard;varying vec3 vC,vW,vN;varying vec2 vT;varying float vR;uniform float uTime;
void main(){mat4 m=modelMatrix;
#ifdef USE_INSTANCING
 m=modelMatrix*instanceMatrix;
#endif
 vec4 w=m*vec4(position,1.);float z=length(m[0].xyz),g=sin(uTime*1.1+w.x*.15+w.z*.12),a=aCard.w+(.10+.06*g)*sin(uTime*2.3+aCard.w*7.+w.x);
 w.xz+=vec2(.03,.02)*g*position.y*z*.35;
 vec2 o=mat2(cos(a),sin(a),-sin(a),cos(a))*aCard.xy*aCard.z*z;
 vec3 X=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]),Y=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]);
 w.xyz+=X*o.x+Y*o.y;vR=fract(aCard.w*3.7);vT=uv;vC=color;vW=w.xyz;vN=normalize(mat3(m)*normal);gl_Position=projectionMatrix*viewMatrix*w;}`;
const LEAF_F = `${COMMON}
varying vec3 vC,vW,vN;varying vec2 vT;varying float vR;uniform sampler2D uLeaf;
void main(){vec4 t=texture2D(uLeaf,vT);
#ifdef CAST
 if(t.a<.45)discard;gl_FragColor=vec4(1.);
#else
 if(under(vW))discard;float a=clamp((t.a-.42)/max(fwidth(t.a),.0001)+.5,0.,1.)*smoothstep(1.6,4.2,length(vW-cameraPosition));if(a<.05)discard;
 vec3 n=normalize(vN);float d=dot(n,uSun),s=sunAt(vW+n*.35+uSun*.25);
 float l=d*.5+.5+(t.r/max(t.a,.3)-.62)*.55+(vR-.5)*.20+n.y*.08;l*=mix(.62,1.,s);
 // สี่โทนแบบลงพู่กัน: เงาลึก เงา สีจริง และปลายใบที่รับแดด
 vec3 c=vC*mix(vec3(.15,.26,.42),vec3(.66,.50,.60),smoothstep(.0,.3,vC.r-vC.g*.8));c=mix(c,vC*mix(vec3(.50,.66,.66),vec3(.80,.70,.70),smoothstep(.0,.3,vC.r-vC.g*.8)),smoothstep(.36,.44,l));c=mix(c,vC*vec3(1.,1.02,.86),smoothstep(.55,.63,l));c=mix(c,min(vC*vec3(1.22,1.13,.92)+vec3(.05,.05,.01),1.),smoothstep(.84,.92,l));
 gl_FragColor=vec4(haze(c,vW),a);
#endif
}`;
export const leafMat = tex => material(LEAF_V, LEAF_F, { uniforms: { uLeaf: { value: tex } }, a2c: true });

// ---------- หญ้าและต้นข้าว
const BLADE_V = `
attribute vec3 color;varying vec3 vC,vW;varying float vH;uniform float uTime;uniform vec2 uAt;uniform sampler2D uN;uniform vec4 uPress;
void main(){mat4 m=modelMatrix*instanceMatrix;vec4 w=m*vec4(position,1.);float h=uv.y;vec2 g=w.xz+uAt;
 float k=texture2D(uN,g*.012+vec2(uTime*.030,uTime*.012)).r;
 w.xz+=vec2(.55,.22)*(k-.35)*h*h*uv.x*1.3+vec2(sin(uTime*3.+g.x*2.+g.y),0.)*.018*h;
 vec2 e=w.xz-uPress.xy;w.xz+=normalize(e+1e-4)*uPress.z*h*exp(-dot(e,e)*.6);
 vH=h;vC=color*(.82+.36*texture2D(uN,g*.021).g)*(1.+.25*smoothstep(.5,.7,k)*h);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`;
const BLADE_F = `${COMMON}
varying vec3 vC,vW;varying float vH;
void main(){
#ifdef CAST
 gl_FragColor=vec4(1.);
#else
 if(under(vW))discard;float s=sunAt(vW+uSun*.12);
 vec3 c=vC*mix(vec3(.17,.27,.28),vec3(1.10,1.08,.80),smoothstep(-.05,.80,vH));c*=mix(vec3(.40,.54,.80),vec3(1.10,1.06,.90),s);
 c+=vec3(.24,.19,.02)*pow(vH,3.)*s;
 gl_FragColor=vec4(haze(c,vW),1.);
#endif
}`;
export const bladeMat = () => material(BLADE_V, BLADE_F, { uniforms: { uPress: { value: new THREE.Vector4(0, 0, .25, 0) } } });

// รวมรูปทรงหลายชิ้นเป็น mesh เดียว เพื่อให้สั่งวาดน้อยครั้ง: [รูปทรง, สี, ตำแหน่ง, ขนาด, หมุน, ชนิดพื้นผิว]
export function bake(parts) {
  const P = [], N = [], C = [], T = [], Kd = [], v = new THREE.Vector3(), q = new THREE.Quaternion(), e = new THREE.Euler();
  for (const [geo, color, pos = [0, 0, 0], scale = [1, 1, 1], rot = [0, 0, 0], kind = 0] of parts) {
    const g = geo.index ? geo.toNonIndexed() : geo, col = new THREE.Color(color);
    const m = new THREE.Matrix4().compose(new THREE.Vector3(...pos), q.setFromEuler(e.set(...rot)), new THREE.Vector3(...scale));
    const nm = new THREE.Matrix3().getNormalMatrix(m), p = g.attributes.position, n = g.attributes.normal, t = g.attributes.uv;
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(m); P.push(v.x, v.y, v.z);
      v.fromBufferAttribute(n, i).applyMatrix3(nm).normalize(); N.push(v.x, v.y, v.z);
      C.push(col.r, col.g, col.b); T.push(t ? t.getX(i) : 0, t ? t.getY(i) : 0); Kd.push(kind);
    }
  }
  const out = new THREE.BufferGeometry(), f = (a, n) => new THREE.Float32BufferAttribute(a, n);
  out.setAttribute('position', f(P, 3)); out.setAttribute('normal', f(N, 3)); out.setAttribute('color', f(C, 3)); out.setAttribute('uv', f(T, 2)); out.setAttribute('aK', f(Kd, 1));
  return out;
}
export const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
export const ball = (r, a = 20, b = 14) => new THREE.SphereGeometry(r, a, b);
export const cyl = (a, b, h, s = 14) => new THREE.CylinderGeometry(a, b, h, s);
export const cone = (r, h, s = 14) => new THREE.ConeGeometry(r, h, s);
export const ring = (r, t, a = 8, b = 40) => new THREE.TorusGeometry(r, t, a, b);
// ท่อโค้งผ่านหลายจุด
export const pipe = (pts, r, seg = 24, sides = 8) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p))), seg, r, sides);
