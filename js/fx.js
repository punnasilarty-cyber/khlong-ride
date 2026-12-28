// น้ำกระเซ็น: หยดน้ำ แผ่นน้ำ วงคลื่น ละออง และกลีบดอกปลิว วาดรวมในครั้งเดียว
import { THREE, COMMON, material } from './core.js';
const MAX = 900, V = `
uniform float uTime;attribute vec4 aA,aB,aC,aD;varying vec2 q;varying vec4 vC;varying vec3 vK,vW;varying float vT;
void main(){float k=aB.w;q=position.xy*2.;vC=aC;vK=aD.rgb;vT=k;vec3 p=aA.xyz;vec4 c;
 if(k>1.5&&k<2.5){vec4 w=vec4(p+vec3(q.x,aB.x*q.x+aB.z*q.y,q.y)*aA.w,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;return;}
 c=viewMatrix*vec4(p,1.);vW=p;vec2 d=(mat3(viewMatrix)*aB.xyz).xy;float l=length(d);vec2 x=l>1e-3?d/l:vec2(0.,1.),y=vec2(-x.y,x.x);
 if(k<.5)c.xy+=x*q.y*(aA.w+l*.022)+y*q.x*aA.w;
 else if(k<1.5){x=normalize(x+vec2(0.,.55));y=vec2(-x.y,x.x);c.xy+=x*(q.y+.8)*aA.w+y*q.x*aA.w*.85;}
 else if(k<3.5)c.xy+=q*aA.w;
 else{float a=uTime*4.+aC.y*40.;c.xy+=mat2(cos(a),sin(a),-sin(a),cos(a))*vec2(q.x,q.y*(.3+.7*abs(sin(a*.7))))*aA.w;}
 gl_Position=projectionMatrix*c;if(-c.z<.55)gl_Position=vec4(2.,2.,2.,1.);}`, F = `${COMMON}
varying vec2 q;varying vec4 vC;varying vec3 vK,vW;varying float vT;
void main(){if(under(vW))discard;float age=vC.x,sd=vC.y,al=vC.z,r=length(q);vec3 c;float a;
 if(vT<.5){a=1.-smoothstep(.6,1.,r);c=mix(vec3(.62,.80,.94),vec3(1.),smoothstep(.7,.1,length(q-vec2(.2,.4))));a*=mix(.55,1.,c.r);}
 else if(vT<1.5){ // แผ่นน้ำ: พัดจากล้อ ยิ่งเก่ายิ่งขาดเป็นริ้ว
  vec2 p=vec2(q.x,q.y*.5+.5);float fan=abs(p.x+.30*(fb(vec2(p.y*2.6+sd*13.,sd*7.))-.5))/(.22+.55*p.y),n=fb(vec2(p.x/(.35+p.y)*3.2+sd*31.,p.y*2.1-age*1.1+sd*17.))*.65+fb2(vec2(p.x*9.+sd*9.,p.y*5.-age*2.))*.35;
  float edge=(1.-smoothstep(.25,1.,fan))*smoothstep(0.,.10,p.y)*(1.-smoothstep(.60,.98,p.y+.25*(n-.5)*2.)),cut=.40+.30*age,h=(n+.22*(1.-p.y)-cut)*edge;
  a=smoothstep(.0,.035,h);float rim=1.-smoothstep(.02,.10,h);c=mix(vec3(.66,.83,.95),vec3(1.),clamp(rim*.85+smoothstep(.22,.32,h),0.,1.));a*=mix(.16,.70,rim);}
 else if(vT<2.5){float w=.13+.10*age,e=abs(r-(.95-w))/w;if(e>1.)discard;a=(1.-e*e)*.75;c=mix(vec3(.45,.66,.86),vec3(1.),step(0.,q.y*(r-(.95-w))*-1.));}
 else if(vT<3.5){a=(1.-smoothstep(.1,1.,r))*(.4+.8*fb(q*1.6+sd*20.));c=vec3(.93,.97,1.);}
 else{r=length(vec2(q.x,q.y*(1.25+.5*q.x)));a=1.-step(1.,r);c=vK*(q.y>0.?1.:.84);}
 a*=al;if(a<.01)discard;gl_FragColor=vec4(haze(c,vW),a);}`;
export class Spray {
  constructor(scene) {
    const q = new THREE.PlaneGeometry(1, 1), g = this.g = new THREE.InstancedBufferGeometry(); g.index = q.index; g.setAttribute('position', q.attributes.position);
    this.a = ['aA', 'aB', 'aC', 'aD'].map(n => { const b = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4); b.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, b); return b; });
    this.mesh = new THREE.Mesh(g, material(V, F)); const m = this.mesh.material; m.transparent = true; m.depthWrite = false; m.blending = THREE.CustomBlending; m.blendSrc = THREE.SrcAlphaFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor; m.blendSrcAlpha = THREE.ZeroFactor; m.blendDstAlpha = THREE.OneFactor;
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 40; scene.add(this.mesh); this.list = []; g.instanceCount = 0;
  }
  add(k, x, y, z, vx, vy, vz, size, life, o = {}) { if (this.list.length < MAX) this.list.push({ k, x, y, z, vx, vy, vz, size, life, t: 0, g: 9, drag: .8, grow: 0, a: 1, sd: Math.random(), floor: -1e9, ...o }); }
  // โลกเลื่อนไปใต้คนปั่น ของที่ลอยอยู่จึงต้องเลื่อนตาม
  step(dt, dx, dy, dz) {
    const L = this.list, [A, B, C, D] = this.a.map(b => b.array); let n = 0;
    for (const p of L) {
      p.t += dt; const e = Math.exp(-p.drag * dt); p.vx *= e; p.vy = p.vy * e - p.g * dt; p.vz *= e; p.x += p.vx * dt - dx; p.y += p.vy * dt - dy; p.z += p.vz * dt - dz; p.floor -= dy;
      if (p.t > p.life || p.y < p.floor) continue; const f = p.t / p.life, i = n * 4; L[n++] = p;
      A.set([p.x, p.y, p.z, p.size * (1 + p.grow * Math.sqrt(f))], i); B.set([p.k === 2 ? p.nx : p.vx, p.vy, p.k === 2 ? p.nz : p.vz, p.k], i);
      C.set([f, p.sd, p.a * (p.k === 0 || p.k === 4 ? Math.min(1, (1 - f) * 4) : p.k === 3 ? (1 - f) * Math.min(1, f * 6) : 1 - f * f), 0], i); if (p.c) D.set([p.c.r, p.c.g, p.c.b, 0], i);
    }
    L.length = n; this.g.instanceCount = n; for (const b of this.a) b.needsUpdate = true;
  }
}
