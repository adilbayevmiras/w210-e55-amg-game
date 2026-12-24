// Multiplayer: rooms over WebRTC (PeerJS). The host's browser is the hub: every player sends its own car state,
// the host relays it to the others and decides the map, the mode and when a race starts. No game server needed —
// PeerJS's free signalling server only introduces the browsers to each other.
import { Peer } from 'peerjs';

const PREFIX = 'w210mp-';
const PUB = 'pub', PUB_ROOMS = 25, MAXP = 8;
// what strangers send is checked before it is used
const okPlayer = p => ({ name: String((p && p.name) || 'Игрок').replace(/[\u0000-\u001f\u200b-\u200f\u202a-\u202e]/g, '').slice(0, 16) || 'Игрок', car: String((p && p.car) || 'w210').slice(0, 12), paint: (p && p.paint) | 0, rim: String((p && p.rim) || 'stock').slice(0, 10) });
const okState = m => Array.isArray(m.d) && m.d.length === 11 && m.d.slice(0, 10).every(Number.isFinite) && Math.abs(m.d[0]) < 2e4 && Math.abs(m.d[1]) < 2e4 && typeof m.d[10] === 'string';
export const SEND_HZ = 15;

export class Net {
  constructor(opts = {}) {
    this.opts = opts;            // { host, port, path, secure } for a self-hosted signalling server (tests)
    this.peer = null; this.conns = new Map(); this.isHost = false; this.code = null; this.id = null;
    this.players = new Map();    // id -> { name, car, paint }
    this.on = {};                // handlers: state, roster, session, race, finish, status, closed
  }
  emit(ev, ...a) { this.on[ev] && this.on[ev](...a); }
  get active() { return !!this.peer && !!this.code; }
  _peer(id) {
    const o = this.opts, cfg = { debug: 0, config: { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:global.stun.twilio.com:3478' }, { urls: ['turn:eu-0.turn.peerjs.com:3478', 'turn:us-0.turn.peerjs.com:3478'], username: 'peerjs', credential: 'peerjsp' }] } };
    if (o.host) Object.assign(cfg, { host: o.host, port: o.port, path: o.path || '/', secure: !!o.secure });
    return id ? new Peer(id, cfg) : new Peer(cfg);
  }
  host(me) {
    return new Promise((res, rej) => {
      setTimeout(() => { if (!this.peer) rej(new Error('сервер комнат не отвечает')); }, 15000);
      const tryCode = (left) => {
        const code = String(1000 + Math.floor(Math.random() * 9000)), p = this._peer(PREFIX + code);
        p.on('open', id => { this.peer = p; this.isHost = true; this.code = code; this.id = id; this.players.set(id, me); this._wireHost(); this.emit('roster', this.roster()); res(code); });
        p.on('error', e => { if (e.type === 'unavailable-id' && left > 0) { p.destroy(); tryCode(left - 1); } else if (!this.peer) { p.destroy(); rej(e); } else this.emit('status', 'ошибка сети: ' + e.type); });
      };
      tryCode(5);
    });
  }
  // ---------- random players ----------
  // Open rooms have known names, pub1, pub2 and so on. A newcomer walks along them: a room with a free place takes him in, the first name nobody holds becomes his own room.
  async quick(me) {
    const run = this.run = (this.run || 0) + 1, gone = () => { if (run !== this.run) throw new Error('отменено'); }, wait = ms => new Promise(r => setTimeout(r, ms)); let p = null;
    const open = id => new Promise((res, rej) => { const q = this._peer(id), t = setTimeout(() => { q.destroy(); rej(new Error('сервер игроков не отвечает')); }, 12000); q.once('open', () => { clearTimeout(t); res(q); }); q.on('error', e => { if (!q.open || e.type === 'unavailable-id') { clearTimeout(t); q.destroy(); rej(e); } }); });
    try {
      for (let n = 1, again = 0; n <= PUB_ROOMS; n++) {
        if (!p || p.destroyed || p.disconnected) p = await open(); gone(); const r = await this._try(p, PUB + n, me); gone();
        if (r.c) { this._enter(p, r.c, PUB + n, true); p = null; return { host: false }; }
        if (r.why !== 'none') continue;   // full, or it does not answer
        try { const h = await open(PREFIX + PUB + n); if (run !== this.run) { h.destroy(); gone(); } this.peer = h; this.isHost = true; this.pub = true; this.code = PUB + n; this.n = n; this.id = h.id; this.players.set(h.id, me); this._wireHost(); this._beat(); this.emit('roster', this.roster()); return { host: true }; }
        catch (e) { if (e.type !== 'unavailable-id' || ++again > 6) throw e; await wait(300 + Math.random() * 900); gone(); n--; }   // somebody was a moment faster: join him
      }
      throw new Error('все комнаты заняты');
    } finally { if (p) p.destroy(); }
  }
  _try(p, code, me) {
    return new Promise(res => {
      const c = p.connect(PREFIX + code, { reliable: false, serialization: 'json' }); let done = false; const end = (why, ok) => { if (done) return; done = true; clearTimeout(t); p.off('error', bad); c.off('data', got); if (ok) res({ c }); else { try { c.close(); } catch (e) { /* closed */ } res({ why }); } };
      const t = setTimeout(() => end('silent'), 7000), bad = e => end(e.type === 'peer-unavailable' ? 'none' : 'silent'), got = m => { if (m && m.t === 'full') end('full'); else if (m && m.t === 'welcome') end('', true); };
      p.on('error', bad); c.on('open', () => c.send({ t: 'hello', ...me })); c.on('data', got); c.on('close', () => end('silent'));
    });
  }
  _enter(p, c, code, pub) {
    this.peer = p; this.isHost = false; this.pub = pub; this.code = code; this.n = +code.slice(PUB.length) || 0; this.id = p.id; this.hostConn = c; this.heard = performance.now();
    c.on('data', m => { this.heard = performance.now(); if (m && typeof m === 'object') this._clientMsg(m); }); const lost = () => { if (this.hostConn !== c) return; this._reset(); this.emit('closed', 'связь с комнатой пропала', true); };
    c.on('close', lost); p.on('error', () => {}); this._beat(lost);
  }
  // a sign of life every two seconds: a phone that went to sleep does not say goodbye
  _beat(lost) {
    clearInterval(this.hb); this.seen = new Map(); this.alone = performance.now();
    this.hb = setInterval(() => {
      if (!this.pub || !this.peer) return clearInterval(this.hb); const now = performance.now();
      if (!this.isHost) { this.send({ t: 'hb' }); if (now - this.heard > 12000) lost(); return; }
      this._bcast({ t: 'hb' }); for (const [id, c] of this.conns) if (now - (this.seen.get(id) || now) > 12000) { try { c.close(); } catch (e) { /* closed */ } this._drop(id); }
      if (this.conns.size) this.alone = now; else if (this.n > 1 && now - this.alone > 25000) { this.alone = now; this._reset(); this.emit('closed', '', true); }   // alone in a far room: look for people in the first ones again
    }, 2000);
  }
  _wireHost() {
    this.peer.on('connection', c => {
      c.on('data', m => this._hostMsg(c, m));
      c.on('close', () => this._drop(c.peer));
      c.on('error', () => this._drop(c.peer));
    });
    this.peer.on('disconnected', () => { try { this.peer.reconnect(); } catch (e) { /* closed */ } });
  }
  _drop(id) {
    if (!this.conns.has(id)) return;
    this.conns.delete(id); this.players.delete(id);
    this.emit('left', id); this._bcast({ t: 'left', id }); this._bcast({ t: 'roster', p: this.roster() }); this.emit('roster', this.roster());
  }
  _hostMsg(c, m) {
    if (!m || typeof m !== 'object') return; this.seen?.set(c.peer, performance.now()); if (m.t === 'hb') return; if (m.t !== 'hello' && !this.conns.has(c.peer)) return; if (m.t === 'st') { if (!okState(m)) return; m = { t: 'st', i: c.peer, d: m.d, p: +m.p || 0, f: Number.isFinite(m.f) ? m.f : null }; }
    if (m.t === 'hello') {
      if (this.conns.size >= MAXP - 1) { c.send({ t: 'full' }); setTimeout(() => c.close(), 300); return; }
      this.conns.set(c.peer, c); this.players.set(c.peer, okPlayer(m));
      c.send({ t: 'welcome', id: c.peer, session: this.session || null });
      this._bcast({ t: 'roster', p: this.roster() }); this.emit('roster', this.roster());
    } else if (m.t === 'st') { this._bcast(m, c.peer); this.emit('state', c.peer, m); }
    else if (m.t === 'me') { const p = this.players.get(c.peer); if (p) { Object.assign(p, okPlayer(m)); } this._bcast({ t: 'roster', p: this.roster() }); this.emit('roster', this.roster()); }
    else if (m.t === 'fin') { if (this.pub || !Number.isFinite(m.time)) return; const r = { t: 'fin', id: c.peer, time: m.time }; this._bcast(r, c.peer); this.emit('finish', c.peer, m.time); }
  }
  join(code, me) {
    return new Promise((res, rej) => {
      const p = this._peer(); let done = false;
      const fail = (msg) => { if (done) return; done = true; p.destroy(); rej(new Error(msg)); };
      setTimeout(() => fail('комната не отвечает'), 15000);
      p.on('error', e => { if (e.type === 'peer-unavailable') fail('комнаты ' + code + ' нет'); else if (!done) fail('ошибка сети: ' + e.type); else this.emit('status', 'ошибка сети: ' + e.type); });
      p.on('open', id => {
        const c = p.connect(PREFIX + code, { reliable: false, serialization: 'json' });
        c.on('open', () => c.send({ t: 'hello', ...me }));
        c.on('data', m => {
          if (m.t === 'full') return fail('комната заполнена (8 игроков)');
          if (m.t === 'welcome' && !done) { done = true; this.peer = p; this.isHost = false; this.code = code; this.id = id; this.hostConn = c; res(m.session); return; }
          this._clientMsg(m);
        });
        c.on('close', () => { if (done) this.emit('closed', 'хост вышел из комнаты'); this._reset(); });
      });
    });
  }
  _clientMsg(m) {
    if (this.pub && (m.t === 'session' || m.t === 'fin')) return;   // in an open room nobody decides for the others
    if (m.t === 'st') { if (okState(m)) this.emit('state', m.i, m); }
    else if (m.t === 'roster') { if (!Array.isArray(m.p)) return; this.players = new Map(m.p.slice(0, MAXP).map(p => [String(p.id), okPlayer(p)])); this.emit('roster', this.roster()); }
    else if (m.t === 'left') this.emit('left', m.id);
    else if (m.t === 'session') this.emit('session', m.s);
    else if (m.t === 'fin') this.emit('finish', m.id, m.time);
  }
  roster() { return [...this.players].map(([id, p]) => ({ id, ...p, host: id === (this.isHost ? this.id : PREFIX + this.code) })); }
  _bcast(m, except) { for (const [id, c] of this.conns) if (id !== except && c.open) { try { c.send(m); } catch (e) { /* dropped */ } } }
  send(m) {
    if (!this.peer) return;
    if (this.isHost) { if (m.t === 'st') m.i = this.id; this._bcast(m); }
    else if (this.hostConn && this.hostConn.open) { try { this.hostConn.send(m); } catch (e) { /* dropped */ } }
  }
  setSession(s) { if (!this.isHost) return; this.session = s; this._bcast({ t: 'session', s }); }
  updateMe(me) { if (this.isHost) { this.players.set(this.id, me); this._bcast({ t: 'roster', p: this.roster() }); this.emit('roster', this.roster()); } else this.send({ t: 'me', ...me }); }
  _reset() { clearInterval(this.hb); this.pub = false; this.n = 0; this.conns.clear(); this.players.clear(); this.code = null; this.hostConn = null; const p = this.peer; this.peer = null; this.isHost = false; if (p) setTimeout(() => p.destroy(), 50); }
  leave() { this.run = (this.run || 0) + 1; this._reset(); }
}
