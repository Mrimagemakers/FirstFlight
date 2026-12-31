// First Flight online server: a Cloudflare Worker with two Durable Objects.
//   SkyRoom  one per room code: players see each other live (WebSocket), race together, fly in formation
//            and follow shared tours. Nothing about a room is stored once everyone leaves.
//   Board    the global leaderboard (SQLite inside one Durable Object).
//
// HTTP API
//   GET  /room/<code>   WebSocket upgrade into room <code> (A–Z, 0–9, '-', 3–24 characters)
//   GET  /quick?region=<key>   a public room code for that location with space in it
//   POST /pilot  {id, callsign, xp, rank, flights, bests}
//   GET  /top?board=<key>&n=50&me=<id>
//   GET  /health
//
// Room messages (JSON). Client → server:
//   {t:'hello', name, ac, color, region}       first message after connecting
//   {t:'s', p:[x,y,z,heading,pitch,bank,speed,throttle]}   position, ~10 per second
//   {t:'ac', ac} {t:'region', region}          change aircraft / (host) change location for everyone
//   {t:'race', course, region}                 host starts a race for everyone, 6 s from now
//   {t:'ring', i}  {t:'fin', time}             race progress
//   {t:'tour', id, step}                       host starts or advances a shared tour
//   {t:'form', on}                             host turns formation scoring on or off
//   {t:'emote', e}                             a quick reaction
// Server → client: welcome, join, leave, s, ac, region, host, race, ring, fin, tour, form, emote, full

const ORIGINS = [/^https:\/\/mrimagemakers\.github\.io$/, /^https:\/\/(www\.)?pengamepublishing\.com$/, /^https:\/\/[a-z0-9-]+\.mrimagemakers-414\.workers\.dev$/,
  /^https:\/\/([a-z0-9-]+\.)*claude\.ai$/, /^https:\/\/([a-z0-9-]+\.)*claudeusercontent\.com$/, /^http:\/\/localhost(:\d+)?$/, /^https:\/\/local\.test$/];
const okOrigin = o => !o || ORIGINS.some(r => r.test(o));
const cors = o => ({ 'access-control-allow-origin': okOrigin(o) && o ? o : 'https://mrimagemakers.github.io', 'access-control-allow-methods': 'GET,POST,OPTIONS', 'access-control-allow-headers': 'content-type', vary: 'origin' });
const json = (data, o, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...cors(o) } });
const CODE = /^[A-Z0-9-]{3,24}$/;
const REGIONS = /^[a-z]{2,16}$/;
const AC = /^[a-z-]{2,24}$/;
const KEY = /^(xp|race:[a-z]+:[a-z-]+|stars:[a-z-]+|landing:[a-z-]+|online:[a-z]+|sim:[a-z-]+)$/;
const cleanName = s => String(s || '').replace(/[^\p{L}\p{N} _.\-]/gu, '').trim().slice(0, 18) || 'Pilot';
const MAX_PLAYERS = 12;

export default {
  async fetch(req, env) {
    const url = new URL(req.url), origin = req.headers.get('origin') || '';
    if (req.method === 'OPTIONS') return new Response(null, { headers: cors(origin) });
    if (url.pathname === '/health') return json({ ok: true, now: Date.now() }, origin);

    const m = url.pathname.match(/^\/room\/([A-Za-z0-9-]+)$/);
    if (m) {
      if (!okOrigin(origin)) return new Response('origin not allowed', { status: 403 });
      if (req.headers.get('upgrade') !== 'websocket') return new Response('expected websocket', { status: 426 });
      const code = m[1].toUpperCase();
      if (!CODE.test(code)) return new Response('bad room code', { status: 400 });
      return env.ROOMS.get(env.ROOMS.idFromName(code)).fetch(req);
    }
    if (url.pathname === '/quick') {
      // public rooms per location: PUB-<REGION>-1, -2 … the first with space
      const region = (url.searchParams.get('region') || 'alpine').toLowerCase();
      if (!REGIONS.test(region)) return json({ error: 'bad region' }, origin, 400);
      for (let n = 1; n <= 20; n++) {
        const code = `PUB-${region.toUpperCase()}-${n}`;
        const r = await env.ROOMS.get(env.ROOMS.idFromName(code)).fetch('https://room/count');
        const { count } = await r.json();
        if (count < MAX_PLAYERS) return json({ code, count }, origin);
      }
      return json({ error: 'all public rooms are full' }, origin, 503);
    }
    if (url.pathname === '/pilot' || url.pathname === '/top') {
      if (!okOrigin(origin)) return json({ error: 'origin not allowed' }, origin, 403);
      const r = await env.BOARD.get(env.BOARD.idFromName('global')).fetch(req);
      return new Response(r.body, { status: r.status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...cors(origin) } });
    }
    return json({ error: 'not found' }, origin, 404);
  },
};

// ------------------------------------------------------------------ rooms
export class SkyRoom {
  constructor(state) {
    this.state = state;
    this.meta = null; // { host, region, race, tour, form }
  }
  async load() {
    if (!this.meta) this.meta = (await this.state.storage.get('meta')) || { host: null, region: null, race: null, tour: null, form: false };
    return this.meta;
  }
  save() { return this.state.storage.put('meta', this.meta); }
  players() { return this.state.getWebSockets().map(ws => ws.deserializeAttachment()).filter(p => p && p.id); }
  send(ws, msg) { try { ws.send(typeof msg === 'string' ? msg : JSON.stringify(msg)); } catch { /* closed */ } }
  broadcast(msg, except) { const s = JSON.stringify(msg); for (const ws of this.state.getWebSockets()) if (ws !== except && ws.deserializeAttachment()?.id) this.send(ws, s); }

  async fetch(req) {
    const url = new URL(req.url);
    if (url.pathname === '/count') return Response.json({ count: this.players().length });
    if (this.state.getWebSockets().length >= MAX_PLAYERS) {
      const [c, s] = Object.values(new WebSocketPair()); this.state.acceptWebSocket(s); this.send(s, { t: 'full' }); s.close(4000, 'room full'); return new Response(null, { status: 101, webSocket: c });
    }
    const [client, server] = Object.values(new WebSocketPair());
    this.state.acceptWebSocket(server);
    server.serializeAttachment({ id: null });
    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws, raw) {
    if (typeof raw !== 'string' || raw.length > 2000) return;
    let m; try { m = JSON.parse(raw); } catch { return; }
    const me = ws.deserializeAttachment() || {};
    const meta = await this.load();
    const now = Date.now();

    if (m.t === 'hello') {
      if (me.id) return;
      const p = { id: crypto.randomUUID().slice(0, 8), name: cleanName(m.name), ac: AC.test(m.ac) ? m.ac : 'trainer', color: /^#[0-9a-f]{6}$/i.test(m.color) ? m.color : '#f2c46b', joined: now };
      ws.serializeAttachment(p);
      const others = this.players().filter(x => x.id !== p.id);
      if (!meta.host || !others.some(x => x.id === meta.host)) { meta.host = p.id; if (!others.length) { meta.region = REGIONS.test(m.region) ? m.region : 'alpine'; meta.race = null; meta.tour = null; meta.form = false; } await this.save(); }
      this.send(ws, { t: 'welcome', you: p.id, now, host: meta.host, region: meta.region, race: meta.race, tour: meta.tour, form: meta.form, players: others });
      this.broadcast({ t: 'join', p }, ws);
      return;
    }
    if (!me.id) return;

    switch (m.t) {
      case 's': {
        if (!Array.isArray(m.p) || m.p.length !== 8 || !m.p.every(v => typeof v === 'number' && isFinite(v))) return;
        if (me.last && now - me.last < 60) return; // at most ~16 a second
        me.last = now; ws.serializeAttachment(me);
        const p = m.p.map(v => Math.round(v * 10) / 10);
        this.broadcast({ t: 's', id: me.id, p }, ws);
        return;
      }
      case 'ac':
        if (!AC.test(m.ac)) return;
        me.ac = m.ac; ws.serializeAttachment(me); this.broadcast({ t: 'ac', id: me.id, ac: m.ac }, ws); return;
      case 'emote':
        if (typeof m.e !== 'string' || [...m.e].length > 2) return;
        this.broadcast({ t: 'emote', id: me.id, e: m.e }); return;
      case 'ring':
        if (!meta.race || !Number.isInteger(m.i) || m.i < 0 || m.i > 60) return;
        this.broadcast({ t: 'ring', id: me.id, i: m.i }, ws); return;
      case 'fin': {
        if (!meta.race || typeof m.time !== 'number' || m.time < 10 || m.time > 3600) return;
        meta.race.results ||= [];
        if (meta.race.results.some(r => r.id === me.id)) return;
        meta.race.results.push({ id: me.id, name: me.name, ac: me.ac, time: +m.time.toFixed(2) });
        meta.race.results.sort((a, b) => a.time - b.time);
        await this.save();
        this.broadcast({ t: 'fin', id: me.id, name: me.name, time: +m.time.toFixed(2), results: meta.race.results });
        return;
      }
    }
    // host-only commands
    if (me.id !== meta.host) return;
    switch (m.t) {
      case 'region':
        if (!REGIONS.test(m.region)) return;
        meta.region = m.region; meta.race = null; meta.tour = null; await this.save();
        this.broadcast({ t: 'region', region: m.region }); return;
      case 'race':
        if (!/^[a-z]{2,16}$/.test(m.course) || !REGIONS.test(m.region)) return;
        meta.region = m.region; meta.tour = null;
        meta.race = { course: m.course, region: m.region, at: now + 6000, results: [] };
        await this.save();
        this.broadcast({ t: 'race', race: meta.race, now }); return;
      case 'tour':
        if (!/^[a-z-]{2,24}$/.test(m.id) || !Number.isInteger(m.step) || m.step < 0 || m.step > 40) return;
        meta.tour = { id: m.id, step: m.step }; meta.race = null; await this.save();
        this.broadcast({ t: 'tour', tour: meta.tour }); return;
      case 'tourEnd':
        meta.tour = null; await this.save(); this.broadcast({ t: 'tour', tour: null }); return;
      case 'form':
        meta.form = !!m.on; await this.save(); this.broadcast({ t: 'form', on: meta.form }); return;
    }
  }

  async webSocketClose(ws) { await this.left(ws); }
  async webSocketError(ws) { await this.left(ws); }
  async left(ws) {
    const me = ws.deserializeAttachment();
    try { ws.close(1000, 'bye'); } catch { /* already closed */ }
    if (!me?.id) return;
    const meta = await this.load();
    this.broadcast({ t: 'leave', id: me.id }, ws);
    const rest = this.players().filter(p => p.id !== me.id);
    if (meta.host === me.id) {
      meta.host = rest.sort((a, b) => a.joined - b.joined)[0]?.id || null;
      await this.save();
      if (meta.host) this.broadcast({ t: 'host', id: meta.host }, ws);
    }
    if (!rest.length) { this.meta = null; await this.state.storage.deleteAll(); }
  }
}

// ------------------------------------------------------------------ global leaderboard
export class Board {
  constructor(state) {
    this.sql = state.storage.sql;
    this.sql.exec('CREATE TABLE IF NOT EXISTS pilots (id TEXT PRIMARY KEY, callsign TEXT, xp INTEGER, rank INTEGER, flights INTEGER, bests TEXT, updated INTEGER)');
  }
  async fetch(req) {
    const url = new URL(req.url);
    if (req.method === 'POST' && url.pathname === '/pilot') {
      let b; try { b = await req.json(); } catch { return Response.json({ error: 'bad json' }, { status: 400 }); }
      const id = String(b.id || ''); if (!/^[0-9a-f-]{36}$/.test(id)) return Response.json({ error: 'bad id' }, { status: 400 });
      const callsign = cleanName(b.callsign);
      const xp = Math.max(0, Math.min(1e7, b.xp | 0)), flights = Math.max(0, Math.min(1e6, b.flights | 0)), rank = Math.max(0, Math.min(10, b.rank | 0));
      const bests = {};
      for (const [k, v] of Object.entries(b.bests || {}).slice(0, 500)) {
        if (!KEY.test(k) || typeof v !== 'number' || !isFinite(v)) continue;
        if ((k.startsWith('race:') || k.startsWith('online:')) && v < 10) continue; // faster than possible
        if (k.startsWith('landing:') && v > 100) continue;
        if ((k.startsWith('stars:') || k.startsWith('sim:')) && v > 5000) continue;
        bests[k] = +v.toFixed(2);
      }
      this.sql.exec('INSERT INTO pilots (id, callsign, xp, rank, flights, bests, updated) VALUES (?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET callsign=excluded.callsign, xp=MAX(xp,excluded.xp), rank=MAX(rank,excluded.rank), flights=MAX(flights,excluded.flights), bests=excluded.bests, updated=excluded.updated',
        id, callsign, xp, rank, flights, JSON.stringify(bests), Date.now());
      return Response.json({ ok: true });
    }
    if (req.method === 'GET' && url.pathname === '/top') {
      const board = url.searchParams.get('board') || 'xp', n = Math.max(1, Math.min(100, +url.searchParams.get('n') || 50));
      if (!KEY.test(board)) return Response.json({ error: 'bad board' }, { status: 400 });
      let rows;
      if (board === 'xp') rows = this.sql.exec('SELECT id, callsign, xp, rank, xp AS value FROM pilots ORDER BY xp DESC LIMIT ?', n).toArray();
      else {
        const dir = board.startsWith('race:') || board.startsWith('online:') ? 'ASC' : 'DESC', path = `$."${board}"`;
        rows = this.sql.exec(`SELECT id, callsign, xp, rank, json_extract(bests, ?) AS value FROM pilots WHERE json_extract(bests, ?) IS NOT NULL ORDER BY value ${dir} LIMIT ?`, path, path, n).toArray();
      }
      const me = url.searchParams.get('me');
      return Response.json(rows.map(({ id, ...r }, i) => ({ ...r, place: i + 1, you: !!me && id === me })));
    }
    return Response.json({ error: 'not found' }, { status: 404 });
  }
}
