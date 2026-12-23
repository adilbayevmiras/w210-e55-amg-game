// Anonymous play counter: only numbers go out (no names, no device ids). Abacus is a free public counter; without a network the game simply plays on.
const API = 'https://abacus.jasoncameron.dev', NS = 'adilbayevmiras-w210-game';
const live = () => /github\.io$/.test(location.hostname);   // local tests and copies on other hosts are not counted
const req = (op, key) => { const c = new AbortController(), t = setTimeout(() => c.abort(), 6000); return fetch(`${API}/${op}/${NS}/${key}`, { signal: c.signal }).then(r => r.ok ? r.json() : { value: 0 }).then(j => j.value | 0).finally(() => clearTimeout(t)); };
const mine = { get(k) { try { return +localStorage.getItem('st_' + k) || 0; } catch (e) { return 0; } }, add(k, n = 1) { try { localStorage.setItem('st_' + k, this.get(k) + n); } catch (e) {} } };
const day = () => new Date(Date.now() + 5 * 3600e3).toISOString().slice(0, 10);
export const stats = {
  visit() { const first = !mine.get('visits'); mine.add('visits'); if (!live()) return Promise.resolve(null); req('hit', 'day-' + day()).catch(() => {}); if (first) req('hit', 'devices').catch(() => {}); return req('hit', 'visits').catch(() => null); },
  play(car) { mine.add('plays'); mine.add('car-' + car); if (!live()) return; req('hit', 'plays').catch(() => {}); req('hit', 'car-' + car).catch(() => {}); },
  minute() { mine.add('minutes'); if (live()) req('hit', 'minutes').catch(() => {}); },
  get: key => req('get', key).catch(() => null), day, mine: k => mine.get(k),
};
