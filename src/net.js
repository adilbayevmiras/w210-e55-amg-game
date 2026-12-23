// Multiplayer: rooms over WebRTC (PeerJS). The host's browser is the hub: every player sends its own car state,
// the host relays it to the others and decides the map, the mode and when a race starts. No game server needed —
// PeerJS's free signalling server only introduces the browsers to each other.
import { Peer } from 'peerjs';

const PREFIX = 'w210mp-';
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
    const o = this.opts, cfg = { debug: 0, config: { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:global.stun.twilio.com:3478' }] } };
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
    if (m.t === 'hello') {
      if (this.conns.size >= 7) { c.send({ t: 'full' }); setTimeout(() => c.close(), 300); return; }
      this.conns.set(c.peer, c); this.players.set(c.peer, { name: String(m.name || 'Игрок').slice(0, 16), car: m.car, paint: m.paint | 0, rim: String(m.rim || 'stock').slice(0, 10) });
      c.send({ t: 'welcome', id: c.peer, session: this.session || null });
      this._bcast({ t: 'roster', p: this.roster() }); this.emit('roster', this.roster());
    } else if (m.t === 'st') { this._bcast(m, c.peer); this.emit('state', c.peer, m); }
    else if (m.t === 'me') { const p = this.players.get(c.peer); if (p) { p.car = m.car; p.paint = m.paint | 0; p.rim = String(m.rim || 'stock').slice(0, 10); p.name = String(m.name || p.name).slice(0, 16); } this._bcast({ t: 'roster', p: this.roster() }); this.emit('roster', this.roster()); }
    else if (m.t === 'fin') { const r = { t: 'fin', id: c.peer, time: m.time }; this._bcast(r, c.peer); this.emit('finish', c.peer, m.time); }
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
    if (m.t === 'st') this.emit('state', m.i, m);
    else if (m.t === 'roster') { this.players = new Map(m.p.map(p => [p.id, p])); this.emit('roster', m.p); }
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
  _reset() { this.conns.clear(); this.players.clear(); this.code = null; this.hostConn = null; const p = this.peer; this.peer = null; this.isHost = false; if (p) setTimeout(() => p.destroy(), 50); }
  leave() { this._reset(); }
}
