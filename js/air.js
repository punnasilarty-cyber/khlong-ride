// เงาตามซอก (ambient occlusion): คำนวณจากความลึกของภาพที่ครึ่งความละเอียด  และลำแดด: แผ่นแสงเอียงตามแดดที่วางไว้ในโลกจริง
// ผลลัพธ์  r = ความสว่างของซอก  b = ระยะจากกล้อง
import { THREE, U, place, rng } from './core.js';
import { quad, run } from './sky.js';

const T1 = () => ({ value: null });
const pass = quad(`precision highp float;precision highp sampler2D;varying vec2 vUv;
uniform sampler2D uZ;uniform vec4 uK;uniform vec2 uPx;
float lin(float z){return .1*900./(900.-z*899.9);}
vec3 pos(vec2 q){q=(floor(q/uPx)+.5)*uPx;float d=lin(texture2D(uZ,q).r);return vec3((q*2.-1.)*uK.xy*d,-d);}
void main(){vec2 o=(floor(gl_FragCoord.xy)*2.+.5)*uPx;vec3 P=pos(o);float d=-P.z,ao=1.;ivec2 c=ivec2(gl_FragCoord.xy)&3;
 int q=((c.x^c.y)&1)*8+(c.y&1)*4+(((c.x>>1)^(c.y>>1))&1)*2+((c.y>>1)&1);float j=(float(q)+.5)/16.;   // ลายสลับ 4x4 ที่ตัวเบลอลบได้หมดพอดี
 if(d<90.){
  vec3 l=pos(o-vec2(uPx.x,0.)),r=pos(o+vec2(uPx.x,0.)),b=pos(o-vec2(0.,uPx.y)),t=pos(o+vec2(0.,uPx.y));
  vec3 X=abs(l.z-P.z)<abs(r.z-P.z)?P-l:r-P,Y=abs(b.z-P.z)<abs(t.z-P.z)?P-b:t-P,n=normalize(cross(X,Y));
  float R=mix(.55,2.4,smoothstep(3.,40.,d)),s=0.,R2=R*R;vec2 k=min(R/d/uK.xy*.5,vec2(.16));
  for(int i=0;i<AOS;i++){float a=(float(i)+j)/float(AOS),w=(a*3.+j)*6.2832;vec3 v=pos(o+vec2(cos(w),sin(w))*a*k)-P;float vv=dot(v,v),f=max(0.,1.-vv/R2);s+=f*f*max(0.,dot(v,n)-.012-.004*d)/(sqrt(vv)*(.25*R+sqrt(vv))+1e-4)*R;}
  ao=mix(clamp(1.-s*3.4/float(AOS),0.,1.),1.,smoothstep(55.,90.,d));}
 gl_FragColor=vec4(ao,0.,d,1.);}`,
  { uZ: T1(), uK: { value: new THREE.Vector4() }, uPx: { value: new THREE.Vector2() } });
const soft = quad(`precision highp float;varying vec2 vUv;uniform sampler2D uT;uniform vec2 uP;void main(){vec4 c=texture2D(uT,vUv);vec2 s=vec2(0.);float k=0.;
 for(int y=0;y<4;y++)for(int x=0;x<4;x++){vec4 t=texture2D(uT,vUv+(vec2(x,y)-1.5)*uP);float w=1./(.03+abs(t.b-c.b)/c.b);s+=t.rg*w;k+=w;}gl_FragColor=vec4(s/k,c.b,1.);}`, { uT: T1(), uP: { value: new THREE.Vector2() } });
export class Air {
  constructor(lite) { this.lite = lite; pass.material.defines = { AOS: lite ? 7 : 10 }; this.t = []; }
  size(W, H) {
    this.t.forEach(t => t.dispose()); const w = Math.max(2, W >> 1), h = Math.max(2, H >> 1);
    this.t = [0, 1].map(() => new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter })); this.w = w; this.h = h;
    pass.material.uniforms.uPx.value.set(1 / W, 1 / H); soft.material.uniforms.uP.value.set(1 / w, 1 / h);
  }
  draw(R, C, depth) {
    const u = pass.material.uniforms, e = C.projectionMatrix.elements; u.uZ.value = depth;
    u.uK.value.set(1 / e[0], 1 / e[5], 0, 0);
    run(R, pass, this.t[0]); soft.material.uniforms.uT.value = this.t[0].texture; run(R, soft, this.t[1]); return this.t[1].texture;
  }
}

// ---------- ลำแดด: เป็นกลุ่มทุก 30 เมตร สลับสองข้างทาง ใกล้กล้องหรือไกลมากค่อยๆ จาง
const EVERY = 30, GROUPS = 6, PER = 6;
export class Shafts {
  constructor(scene) {
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    const at = n => new THREE.InstancedBufferAttribute(new Float32Array(GROUPS * PER * n), n).setUsage(THREE.DynamicDrawUsage); this.a = at(4); this.b = at(3); g.setAttribute('aAt', this.a); g.setAttribute('aSize', this.b); g.instanceCount = GROUPS * PER;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { uSun: U.uSun, uTime: U.uTime, uN: U.uN }, side: THREE.DoubleSide, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
      vertexShader: `attribute vec4 aAt;attribute vec3 aSize;uniform vec3 uSun;varying vec2 vP;varying float vA,vS;
      void main(){vec3 p=aAt.xyz+uSun*(position.y*aSize.y-1.),s=normalize(cross(uSun,cameraPosition-p));p+=s*position.x*aSize.x*(1.-.25*position.y);float d=length(p-cameraPosition);vA=smoothstep(3.,9.,d)*smoothstep(130.,60.,d)*aSize.z;vP=position.xy;vS=aAt.w;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`,
      fragmentShader: `precision highp float;varying vec2 vP;varying float vA,vS;uniform sampler2D uN;uniform float uTime;
      void main(){float e=1.-vP.x*vP.x,n=texture2D(uN,vec2(vP.x*.05+vS,vP.y*.006+uTime*.004)).r;float a=e*e*smoothstep(0.,.12,vP.y)*smoothstep(1.,.30,vP.y)*smoothstep(.22,.72,n)*vA*(.8+.2*sin(uTime*.6+vS*40.));gl_FragColor=vec4(vec3(1.,.87,.55)*a,0.);}` }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 20; scene.add(this.mesh);
  }
  update(s, now) {
    const first = Math.floor(s / EVERY), q = {}; if (first !== this.first) { this.first = first; this.list = []; for (let k = 0; k < GROUPS; k++) { const n = first + k, r = rng(n * 131 + 7), left = n % 3 !== 0; for (let i = 0; i < PER; i++) this.list.push({ s: n * EVERY + r() * 15, u: left ? -6 - r() * 16 : 5 + r() * 9, h: left ? .6 : -.4, w: .35 + r() * 1.1, l: 15 + r() * 13, a: .24 + r() * .28, k: r() }); } this.list.forEach((o, i) => this.b.setXYZ(i, o.w, o.l, o.a)); this.b.needsUpdate = true; }
    this.list.forEach((o, i) => { place(o.s, o.u, o.h, q); this.a.setXYZW(i, q.x - now.x, q.y - now.y, q.z - now.z, o.k); }); this.a.needsUpdate = true;
  }
}
