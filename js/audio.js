// เสียง: ลม น้ำ นก แมลง กระดิ่ง ล้อไถล น้ำกระเซ็น สัตว์ เป็นไฟล์อัดแบบ CC0  เสียงยางบนถนน เสียงเฟืองฟรี และดนตรีสังเคราะห์สด
let ac, all, out, tune, vol = { music: 1, sound: 1 }, fxs, muted = false, next = 0, beat = 0, tickT = 0, birdT = 3; const buf = {}, L = {};
const FILES = ['wind', 'canal', 'insects', 'skid', 'bell', 'splash1', 'splash2', 'splash3', 'bird1', 'bird2', 'bird3', 'bird4', 'dog', 'buffalo', 'crash', 'whoosh'], LOOPS = ['wind', 'canal', 'insects', 'skid'];
const gain = (v, to) => { const g = ac.createGain(); g.gain.value = v; g.connect(to); return g; };
const tone = (f, at, len, vol, type = 'sine', to = f, dest = out) => {
  const o = ac.createOscillator(), g = ac.createGain(); o.type = type;
  o.frequency.setValueAtTime(f, at); o.frequency.exponentialRampToValueAtTime(to, at + len);
  g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(vol, at + .006); g.gain.exponentialRampToValueAtTime(.001, at + len);
  o.connect(g).connect(dest); o.start(at); o.stop(at + len);
};
// ระนาด: เสียงหลักกับเสียงซ้อนสูงที่ดับเร็ว
const mallet = (f, at, vol, d = out) => { tone(f, at, .55, vol, 'sine', f, d); tone(f * 3.93, at, .09, vol * .45, 'sine', f * 3.93, d); tone(f * 2, at, .22, vol * .25, 'triangle', f * 2, d); };
// ต่อหัวต่อท้ายให้เนียน วนแล้วไม่มีรอยสะดุด
function seamless(b) { const n = Math.min(b.length * .2 | 0, ac.sampleRate * .8 | 0), o = ac.createBuffer(1, b.length - n, ac.sampleRate), s = b.getChannelData(0), d = o.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = s[i]; for (let i = 0; i < n; i++) { const t = i / n; d[i] = s[i] * Math.sqrt(t) + s[d.length + i] * Math.sqrt(1 - t); } return o; }
function loop(name, b) { const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = gain(0, out); f.type = 'lowpass'; f.frequency.value = 9000; s.buffer = b; s.loop = true; s.connect(f).connect(g); s.start(0, Math.random() * b.duration); L[name] = { s, f, g }; }
export function wake() {
  if (ac) return ac.resume();
  const A = window.AudioContext || window.webkitAudioContext; if (!A) return;
  ac = new A(); all = gain(muted ? 0 : .8, ac.destination); out = gain(vol.sound, all); tune = gain(vol.music, all);
  const noise = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate), d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  loop('tyre', noise); L.tyre.f.type = 'bandpass'; L.tyre.f.Q.value = .5;
  for (const n of FILES) fetch(new URL(`../snd/${n}.mp3`, import.meta.url)).then(r => { if (!r.ok) throw Error(n); return r.arrayBuffer(); }).then(b => ac.decodeAudioData(b)).then(b => { if (LOOPS.includes(n)) loop(n, seamless(b)); else buf[n] = b; }).catch(() => { });   // ไฟล์ไหนโหลดไม่ได้ก็แค่เงียบไป
}
export const ready = () => Object.keys(buf).length + Object.keys(L).length - 1;
const hit = (name, vol = 1, rate = 1, pan = 0) => { if (!buf[name]) return; const s = ac.createBufferSource(), g = gain(vol, out); s.buffer = buf[name]; s.playbackRate.value = rate; if (ac.createStereoPanner) { const p = ac.createStereoPanner(); p.pan.value = pan; s.connect(p).connect(g); } else s.connect(g); s.start(); };
export function mute() { muted = !muted; if (all) all.gain.value = muted ? 0 : .8; return muted; }
export function volume(k, v) { vol[k] = v; const g = k === 'music' ? tune : out; if (g) g.gain.value = v; }
export function ride(dt, { v = 0, on = false, wet = 0, air = false, drift = 0, coast = false, calm = false }) {
  if (!ac) return; const t = ac.currentTime, set = (n, g, f) => { if (!L[n]) return; L[n].g.gain.setTargetAtTime(g, t, .12); if (f) L[n].f.frequency.setTargetAtTime(f, t, .12); };
  const k = Math.min(1.2, v / 18), e = on ? 1 : calm ? .6 : 0;
  set('wind', e * (.05 + .62 * k * k), 700 + 5200 * k); set('canal', e * .16, 5000); set('insects', e * .10 * (1.2 - k)); set('skid', on && !air ? drift * .35 : 0);
  set('tyre', on && !air ? (.03 + .10 * k) * (1 + wet * 1.3) : 0, 500 + 900 * k + 2600 * wet);
  if (on && !air && coast && (tickT -= dt * v) < 0) { tickT = .32; tone(3400, t, .018, .025, 'square', 2200); }
  if (e && (birdT -= dt) < 0) { birdT = 2.5 + Math.random() * 6; hit('bird' + (1 + Math.random() * 4 | 0), .10 + Math.random() * .16, .92 + Math.random() * .16, Math.random() * 1.6 - .8); }
  if (next < t) next = t + .05;
  while (next < t + .25) {
    const S = [0, 2, 4, 7, 9, 12, 14, 16, 19], A = [4, -1, 5, 4, 2, -1, 1, 2, 4, 5, 7, 5, 4, 2, 1, -1], B = [5, 7, 8, 7, 5, -1, 4, 5, 2, 4, 5, 4, 2, 1, 0, -1], bar = beat >> 4, n = (bar % 4 < 2 ? A : B)[beat % 16];
    if (on && n >= 0) mallet(392 * 2 ** (S[n] / 12), next, .075, tune); if (on && bar % 4 === 3 && beat % 2 === 0 && n >= 0) mallet(196 * 2 ** (S[n] / 12), next, .04, tune);
    if (on && beat % 4 === 0) { const r = [98, 131, 110, 147][(beat >> 2) % 4]; tone(r, next, .9, .10, 'sine', r, tune); tone(r * 1.5, next + .24, .6, .035, 'triangle', r * 1.5, tune); }
    if (on && beat % 8 === 4) tone(2100, next, .05, .02, 'triangle', 1500, tune); beat++; next += .24;
  }
}
export function play(name, n = 0) {
  if (!ac) return; const t = ac.currentTime, r = .92 + Math.random() * .16;
  if (name === 'mango') tone(880 * 2 ** (Math.min(n, 12) / 12), t, .22, .11, 'triangle');
  if (name === 'jump') { hit('whoosh', .35, 1.1); tone(220, t, .2, .08, 'sine', 480); }
  if (name === 'land') tone(130, t, .16, .28, 'sine', 50);
  if (name === 'splash') hit('splash' + (1 + Math.random() * 3 | 0), Math.min(.8, .3 + n * .4), r);
  if (name === 'bell') hit('bell', .5);
  if (name === 'near') { hit('whoosh', .5, 1.35, n); tone(1175, t, .16, .06, 'triangle', 1568); }
  if (name === 'dog' || name === 'buffalo') hit(name, .55, r);
  if (name === 'hit') { hit('crash', .8, .9); tone(120, t, .3, .35, 'sine', 40); }
  if (name === 'boost') [0, 7, 12].forEach((s, i) => tone(660 * 2 ** (s / 12), t + i * .05, .25, .09, 'triangle'));
  if (name === 'gate') { hit('bell', .5); [0, 4, 7, 12].forEach((s, i) => mallet(523 * 2 ** (s / 12), t + i * .09, .14)); }
}
