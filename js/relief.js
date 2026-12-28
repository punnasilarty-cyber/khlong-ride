// ผิวนูน (normal map): อบความสูงของผิวเป็นภาพทิศผิวครั้งเดียวตอนโหลด  rg = ทิศผิว  b = ความสูง
import { THREE, U } from './core.js';
import { quad, run } from './sky.js';

const HEAD = `precision highp float;varying vec2 vUv;
float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float v(vec2 uv,vec2 n,float k){vec2 p=uv*n,i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(mod(i,n)+k),h(mod(i+vec2(1,0),n)+k),f.x),mix(h(mod(i+vec2(0,1),n)+k),h(mod(i+1.,n)+k),f.x),f.y);}
// เม็ดหิน: ระยะถึงหินก้อนใกล้สุด หัวหินมน สูงไม่เท่ากัน
float stone(vec2 uv,float n,float k){vec2 p=uv*n,i=floor(p),f=p-i;float a=9.,q=0.;for(int y=-1;y<2;y++)for(int x=-1;x<2;x++){vec2 o=vec2(x,y),c=mod(i+o,n)+k;vec2 d=o+vec2(h(c),h(c+7.7))-f;float l=dot(d,d);if(l<a){a=l;q=h(c+3.1);}}return sqrt(max(0.,1.-a*1.5))*(.35+.65*q);}
`;
const KINDS = {
  uNR: [1024, 1.5, 'return .60*stone(p,72.,1.3)+.28*stone(p,150.,5.7)+.35*v(p,vec2(9.),2.1);'],
  uNW: [512, 1.3, 'float y=p.y*8.,f=fract(y),id=mod(floor(y),8.);float g=v(p+vec2(id*.37,0.),vec2(7.,128.),3.3)*.55+v(p,vec2(21.,256.),8.1)*.3;float kn=length((fract(vec2(p.x*2.+h(vec2(id,4.)),y))-.5)*vec2(2.4,1.));g+=.25*sin(kn*34.)*smoothstep(.34,.08,kn)*step(.45,h(vec2(id,9.)));return g*.55+h(vec2(id,2.))*.35+1.5*smoothstep(0.,.07,min(f,1.-f));'],
  uNT: [512, 1.4, 'float r=floor(p.y*8.);vec2 t=vec2(p.x*8.+mod(r,2.)*.5,p.y*8.),f=fract(t);float k=h(mod(floor(t),8.));float x=f.x*2.-1.;return (f.y*1.5+k*.35)+1.3*sqrt(max(0.,1.-x*x*.96))+.10*v(p,vec2(64.),4.4);'],
};
export function bakeRelief(R) {
  for (const [name, [S, amp, body]] of Object.entries(KINDS)) {
    const t = new THREE.WebGLRenderTarget(S, S, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: Math.min(8, R.capabilities.getMaxAnisotropy()) });
    run(R, quad(`${HEAD}float H(vec2 p){p=fract(p);${body}}
    void main(){float e=${(1 / S).toFixed(7)},a=H(vUv);vec2 d=vec2(H(vUv+vec2(e,0.))-H(vUv-vec2(e,0.)),H(vUv+vec2(0.,e))-H(vUv-vec2(0.,e)))*${amp.toFixed(2)};vec3 n=normalize(vec3(-d,1.));gl_FragColor=vec4(n.xy*.5+.5,clamp(a*.4,0.,1.),1.);}`), t);
    U[name].value = t.texture;
  }
  R.setRenderTarget(null);
}
