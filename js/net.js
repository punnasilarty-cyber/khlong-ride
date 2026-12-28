// ห้องเล่นกับเพื่อนแบบไม่มีเซิร์ฟเวอร์เกม: เบราว์เซอร์ต่อถึงกันตรงๆ (WebRTC)
// คนหนึ่งเป็นหัวห้อง รวมสถานะของทุกคนแล้วส่งภาพรวมให้ทุกคนซ้ำๆ ข้อความหายหรือสลับลำดับจึงไม่เป็นไร
//   ทางหลัก: PeerJS แนะนำให้สองเครื่องรู้จักกัน แล้วคุยกันตรง
//   ทางสำรอง: เน็ตที่ต่อตรงไม่ได้ ส่งผ่านเซิร์ฟเวอร์ MQTT สาธารณะ เข้ารหัสด้วยกุญแจที่ได้จากรหัสห้อง
// หัวห้องหายไป คนที่เหลือจองตำแหน่งหัวห้องแทนได้เอง
const LETTERS = 'abcdefghjkmnpqrstuvwxyz23456789', MAX = 6, QUIET = 10000, SLOW = 125;
const CFG = { peer: {}, ice: [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }], relays: ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt'], ...globalThis.__net };
const random = n => [...crypto.getRandomValues(new Uint32Array(n))].map(x => LETTERS[x % LETTERS.length]).join('');
export const newCode = () => random(12);
export const isCode = c => typeof c === 'string' && c.length === 12 && [...c].every(x => LETTERS.includes(x));
const utf = s => new TextEncoder().encode(s), text = b => new TextDecoder().decode(b), hash = async s => new Uint8Array(await crypto.subtle.digest('SHA-256', utf(s)));
const hex = b => [...b].map(x => x.toString(16).padStart(2, '0')).join('');
const small = d => { try { return d && typeof d === 'object' && !Array.isArray(d) && JSON.stringify(d).length < 1500 ? d : null; } catch { return null; } };

// ---------- MQTT 3.1.1 เท่าที่ใช้: ต่อ สมัครรับ ส่ง และตอบว่ายังอยู่
class Wire {
  constructor(url, topic, onmsg) {
    this.ready = false; const str = s => { const b = utf(s); return [b.length >> 8, b.length & 255, ...b]; }, ws = this.ws = new WebSocket(url, 'mqtt'); ws.binaryType = 'arraybuffer'; let left = new Uint8Array(0);
    this.str = str; ws.onopen = () => this.packet(0x10, [...str('MQTT'), 4, 2, 0, 45, ...str('kr' + random(16))]);
    ws.onmessage = ({ data }) => {
      const all = new Uint8Array(left.length + data.byteLength); all.set(left); all.set(new Uint8Array(data), left.length); let i = 0;
      for (;;) {
        let n = 0, k = 1, j = i + 1, b; if (all.length < i + 2) break;
        do { b = all[j++]; n += (b & 127) * k; k *= 128; } while (b & 128 && j < all.length && k < 3e6);
        if (b & 128 || all.length < j + n) break; const type = all[i] >> 4, body = all.subarray(j, j + n); i = j + n;
        if (type === 2 && body[1] === 0) this.packet(0x82, [0, 1, ...str(topic), 0]); else if (type === 9) { this.ready = true; this.onready?.(); } else if (type === 3) onmsg(body.slice(2 + (body[0] << 8 | body[1])));
      }
      left = all.slice(i); if (left.length > 65536) this.close();
    };
    this.ping = setInterval(() => { if (this.ready) this.packet(0xC0, []); }, 30000); ws.onclose = () => { this.ready = false; clearInterval(this.ping); };
  }
  packet(head, body) { if (this.ws.readyState !== 1) return; const len = []; let n = body.length; do { len.push(n % 128 | (n > 127 ? 128 : 0)); n = n / 128 | 0; } while (n); const b = new Uint8Array(1 + len.length + body.length); b[0] = head; b.set(len, 1); b.set(body, 1 + len.length); this.ws.send(b); }
  publish(topic, bytes) { if (this.ready && this.ws.bufferedAmount < 20000) { const t = this.str(topic), b = new Uint8Array(t.length + bytes.length); b.set(t); b.set(bytes, t.length); this.packet(0x30, b); } }
  close() { clearInterval(this.ping); this.ws.onclose = null; this.ready = false; this.ws.close(); }
}

// ---------- ห้อง: หน้าตาการใช้งานเหมือนห้องของ claude.ai  party.js จึงใช้ร่วมกันได้
export class NetRoom {
  constructor(code, owner) {
    this.code = code; this.owner = owner; this.id = random(16); this.mine = {}; this.people = new Map(); this.links = new Map(); this.subs = []; this.conn = []; this.seq = 0; this.up = false; this.live = true; this.via = ''; this.run = 0;
    this.wake = () => { if (!document.hidden && this.live && this.peer?.disconnected && !this.peer.destroyed) try { this.peer.reconnect(); } catch { } }; document.addEventListener('visibilitychange', this.wake); addEventListener('online', this.wake);
    this.tick = setInterval(() => this.beat(), 250); this.prepare();
  }
  onPeers(f, dead) { this.subs.push(f); this.dead = dead; this.fire(); }
  onConnection(f) { this.conn.push(f); }
  async presence(patch) { for (const k in patch) if (patch[k] === null) delete this.mine[k]; else this.mine[k] = patch[k]; if (this.host) this.flush(); else this.link?.send({ t: 'me', id: this.id, n: ++this.seq, d: this.mine }); this.fire(); }
  fire() { const mk = (id, d, at) => ({ peer: id, sameTab: id === this.id, isMe: id === this.id, kind: 'viewer', by: null, guest: false, presence: d, updatedAt: at }), peers = [mk(this.id, this.mine, Date.now()), ...[...this.people].map(([id, p]) => mk(id, p.d, p.at))]; for (const f of this.subs) f({ peers }); }
  state(ok, via = this.via) { this.via = via; if (ok === this.up) return; this.up = ok; for (const f of this.conn) f(ok); }

  async prepare() {
    try {
      const a = hex(await hash('khlong-room:' + this.code)); this.hostId = 'khlong-' + a.slice(0, 32); this.box = 'khlongride/' + a.slice(32) + '/';
      this.key = await crypto.subtle.importKey('raw', await hash('khlong-key:' + this.code), 'AES-GCM', false, ['encrypt', 'decrypt']);
      if (!globalThis.Peer) await import('../vendor/peerjs.min.js'); this.Peer = globalThis.Peer || globalThis.peerjs.Peer;
    } catch (e) { return this.live && this.dead?.(e); }
    if (this.live) this.enter(this.owner);
  }
  // เข้าห้อง: ลองเป็นแขกก่อน ถ้ายืนยันได้ว่าไม่มีหัวห้องจึงจองเป็นหัวห้องเอง
  async enter(claim) {
    const run = ++this.run, ok = () => this.live && run === this.run; this.drop(); this.state(false);
    for (let wait = 500; ok(); wait = Math.min(6000, wait * 1.6)) {
      const r = claim ? await this.beHost(ok) : await this.beGuest(ok); if (!ok() || r === 'in') return; if (r === 'full') { this.close(); return this.dead?.({ full: true }); }
      claim = r === 'nobody'; if (!claim) await new Promise(f => setTimeout(f, wait * (.7 + Math.random() * .6)));
    }
  }
  drop() { this.host = false; this.link = null; this.links.forEach(l => l.close()); this.links.clear(); this.people.clear(); this.peer?.destroy(); this.peer = null; this.wires?.forEach(w => w.close()); this.wires = null; }
  make(id) { return new this.Peer(id, { ...CFG.peer, debug: 0, config: { iceServers: CFG.ice } }); }

  // หัวห้อง ----------
  beHost(ok) {
    return new Promise(end => {
      // ตอบผลแล้วต้องเลิกจับเวลา ไม่งั้นเครื่องที่กลับเข้ามาเป็นแขกแล้วจะตั้งตัวเป็นหัวห้องซ้ำ
      let over = false, late = 0; const done = x => { over = true; clearTimeout(late); end(x); };
      const p = this.peer = this.make(this.hostId); let set = false; const open = () => { if (set || over || !ok()) return; set = true; this.host = true; this.wires = this.dial('h'); this.state(true, 'host'); this.fire(); done('in'); };
      p.on('open', open); p.on('connection', c => { c.on('open', () => this.serve(c.peer, { fast: true, send: m => c.open && c.dataChannel?.bufferedAmount < 60000 && c.send(JSON.stringify(m)), close: () => c.close() }, c)); });
      p.on('disconnected', () => { setTimeout(() => this.wake(), 2000); });
      p.on('error', e => { if (e.type === 'unavailable-id') { if (ok() && !set) { p.destroy(); done('taken'); } else if (ok()) this.enter(false); } });
      // เซิร์ฟเวอร์แนะนำตัวล่ม คนสร้างห้องยังเปิดห้องผ่านทางสำรองได้
      late = setTimeout(() => this.owner ? open() : set || (ok() && (p.destroy(), done('retry'))), 8000);
    });
  }
  serve(key, link, c) { link.key = key; c.on('data', m => this.fromGuest(link, m)); c.on('close', () => { if (this.links.get(link.id) === link) { this.links.delete(link.id); this.people.delete(link.id); this.flush(true); this.fire(); } }); }
  fromGuest(link, raw) {
    let m = raw; if (typeof raw === 'string') { if (raw.length > 4000) return; try { m = JSON.parse(raw); } catch { return; } } if (!this.host || typeof m?.id !== 'string' || !/^[a-z0-9]{16}$/.test(m.id) || m.id === this.id || link.id && link.id !== m.id) return;
    if (m.t === 'bye') { this.links.delete(m.id); this.people.delete(m.id); this.flush(true); return this.fire(); }
    const old = this.links.get(m.id); if (!old && this.links.size >= MAX - 1) return link.send({ t: 'full' });
    if (old && old !== link && old.fast && !link.fast) return; link.id = m.id; link.heard = Date.now(); this.links.set(m.id, link);
    const was = this.people.get(m.id), n = Number.isFinite(m.n) ? m.n : 0, d = small(m.d); if (d && (!was || n > was.n)) { this.people.set(m.id, { d, n, at: Date.now() }); this.fire(); } this.flush(!was);
  }
  // ส่งต่อทันทีที่ได้รับ แต่ไม่ถี่เกิน 15 ครั้งต่อวินาที (ทางสำรอง 8 ครั้ง)
  flush(now) {
    if (!this.host) return; const t = performance.now(); let list;
    for (const [id, l] of this.links) { if (!now && t - (l.last || 0) < (l.fast ? 60 : SLOW)) continue; l.last = t; list ||= [[this.id, this.mine, 0], ...[...this.people].map(([k, p]) => [k, p.d, Date.now() - p.at])]; l.send({ t: 'all', n: ++this.seq, list: list.filter(x => x[0] !== id) }); }
  }

  // แขก ----------
  beGuest(ok) {
    return new Promise(done => {
      let end = false, none = false; this.lastN = 0; const fin = r => { if (!end) { end = true; clearTimeout(late); clearTimeout(quit); done(r); } };
      const hello = l => l.send({ t: 'me', id: this.id, n: ++this.seq, d: this.mine });
      const got = (link, raw) => {
        let m = raw; if (typeof raw === 'string') { if (raw.length > 16000) return; try { m = JSON.parse(raw); } catch { return; } } if (!ok()) return; if (m?.t === 'full' && !this.link) return fin('full'); if (m?.t !== 'all' || !Array.isArray(m.list)) return;
        if (!this.link || link.fast && !this.link.fast) { this.link = link; this.lastN = 0; this.state(true, link.fast ? 'direct' : 'relay'); fin('in'); } if (link !== this.link || !(m.n > this.lastN)) return; this.lastN = m.n; this.heard = Date.now();
        const next = new Map(); for (const x of m.list.slice(0, MAX)) { const d = Array.isArray(x) && typeof x[0] === 'string' && x[0].length === 16 && x[0] !== this.id ? small(x[1]) : null; if (d) next.set(x[0], { d, at: Date.now() - Math.min(1e6, Math.max(0, +x[2] || 0)) }); } this.people = next; this.fire();
      };
      const p = this.peer = this.make(); p.on('open', () => { if (!ok()) return; const c = p.connect(this.hostId, { reliable: false, serialization: 'raw' }), l = { fast: true, send: m => c.open && c.dataChannel?.bufferedAmount < 60000 && c.send(JSON.stringify(m)), close: () => c.close() };
        c.on('open', () => hello(l)); c.on('data', m => got(l, m)); c.on('close', () => { if (ok() && this.link === l) this.enter(false); }); this.links.set('host', l); });
      p.on('error', e => { if (e.type === 'peer-unavailable') { none = true; if (!this.wires) relay(); clearTimeout(quit); if (!end) quit = setTimeout(() => fin('nobody'), 3500); } });
      // ต่อตรงไม่ติดภายใน 5 วินาที เคาะทางสำรองไปด้วย
      const relay = () => { if (end || !ok() || this.wires) return; this.wires = this.dial('g/' + this.id, got, w => { const l = { fast: false, send: m => { const t = performance.now(); if (t - (l.last || 0) < SLOW && m.t !== 'bye') return; l.last = t; this.post(w, 'h', m); }, close() { } }; w.link = l; hello(l); return l; }); };
      const late = setTimeout(relay, 5000); let quit = setTimeout(() => fin(none ? 'nobody' : 'retry'), 14000);
    });
  }

  // ทางสำรอง ----------
  dial(mine, got, open) {
    return CFG.relays.map(url => { let w; try {
      w = new Wire(url, this.box + mine, async bytes => { let m; try { m = JSON.parse(text(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes.subarray(0, 12) }, this.key, bytes.subarray(12)))); } catch { return; } if (!this.live) return;
        if (got) { if (w.link) got(w.link, m); } else if (typeof m?.id === 'string' && /^[a-z0-9]{16}$/.test(m.id)) { const g = (w.guests ||= new Map()); if (!g.has(m.id) && g.size > 20) g.clear(); if (!g.has(m.id)) g.set(m.id, { fast: false, send: x => this.post(w, 'g/' + m.id, x), close() { } }); this.fromGuest(g.get(m.id), m); } });
      w.onready = () => open?.(w); } catch { w = { close() { }, publish() { } }; } return w; });
  }
  async post(w, to, m) { const iv = crypto.getRandomValues(new Uint8Array(12)), c = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, this.key, utf(JSON.stringify(m)))), b = new Uint8Array(12 + c.length); b.set(iv); b.set(c, 12); w.publish(this.box + to, b); }

  beat() {
    const t = Date.now(); if (this.host) { let gone = false; for (const [id, l] of this.links) if (t - l.heard > QUIET) { l.close(); this.links.delete(id); this.people.delete(id); gone = true; } if (gone) this.fire(); if ((this.nth = (this.nth || 0) + 1) % 4 === 0) this.flush(true); }
    else if (this.link && t - this.heard > QUIET) this.enter(false);
  }
  close() { if (!this.live) return; if (!this.host) this.link?.send({ t: 'bye', id: this.id }); this.live = false; clearInterval(this.tick); document.removeEventListener('visibilitychange', this.wake); removeEventListener('online', this.wake); this.subs = []; this.conn = []; setTimeout(() => this.drop(), 150); }
}
