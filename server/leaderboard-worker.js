// First Flight global leaderboard: a Cloudflare Worker with a D1 database.
// Deploy (one time):
//   npx wrangler d1 create first-flight-leaderboard          # copy the database_id into wrangler.toml
//   npx wrangler d1 execute first-flight-leaderboard --remote --command "CREATE TABLE IF NOT EXISTS pilots (id TEXT PRIMARY KEY, callsign TEXT, xp INTEGER, rank INTEGER, flights INTEGER, bests TEXT, updated INTEGER)"
//   npx wrangler deploy
// Then add <meta name="ff-leaderboard" content="https://<your-worker>.workers.dev"> to index.html.
//
// API: POST /pilot {id, callsign, xp, rank, flights, bests}   GET /top?board=xp|race:<course>:<aircraft>|stars:<aircraft>|landing:<aircraft>&n=50&me=<your id>
const ALLOWED = ['https://mrimagemakers.github.io', 'https://pengamepublishing.com', 'https://www.pengamepublishing.com', 'https://claude.ai'];
const cors = origin => ({
  'access-control-allow-origin': ALLOWED.includes(origin) || /\.claudeusercontent\.com$|\.claude\.ai$/.test(new URL(origin || 'https://x').hostname) ? origin : ALLOWED[0],
  'access-control-allow-methods': 'GET,POST,OPTIONS', 'access-control-allow-headers': 'content-type', vary: 'origin',
});
const json = (data, origin, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json', ...cors(origin) } });
const KEY = /^(xp|race:[a-z]+:[a-z-]+|stars:[a-z-]+|landing:[a-z-]+)$/;

export default {
  async fetch(req, env) {
    const url = new URL(req.url), origin = req.headers.get('origin') || '';
    if (req.method === 'OPTIONS') return new Response(null, { headers: cors(origin) });
    if (req.method === 'POST' && url.pathname === '/pilot') {
      let b; try { b = await req.json(); } catch { return json({ error: 'bad json' }, origin, 400); }
      const id = String(b.id || ''); if (!/^[0-9a-f-]{36}$/.test(id)) return json({ error: 'bad id' }, origin, 400);
      const callsign = String(b.callsign || 'Pilot').replace(/[^\p{L}\p{N} _.\-]/gu, '').trim().slice(0, 18) || 'Pilot';
      const xp = Math.max(0, Math.min(1e7, b.xp | 0)), flights = Math.max(0, Math.min(1e6, b.flights | 0)), rank = Math.max(0, Math.min(10, b.rank | 0));
      const bests = {};
      for (const [k, v] of Object.entries(b.bests || {}).slice(0, 400)) {
        if (!KEY.test(k) || typeof v !== 'number' || !isFinite(v)) continue;
        if (k.startsWith('race:') && v < 10) continue;          // faster than physically possible
        if (k.startsWith('landing:') && v > 100) continue;      // landing scores top out at 100
        if (k.startsWith('stars:') && v > 5000) continue;
        bests[k] = +v.toFixed(2);
      }
      await env.DB.prepare('INSERT INTO pilots (id, callsign, xp, rank, flights, bests, updated) VALUES (?1,?2,?3,?4,?5,?6,?7) ON CONFLICT(id) DO UPDATE SET callsign=?2, xp=MAX(xp,?3), rank=MAX(rank,?4), flights=MAX(flights,?5), bests=?6, updated=?7')
        .bind(id, callsign, xp, rank, flights, JSON.stringify(bests), Date.now()).run();
      return json({ ok: true }, origin);
    }
    if (req.method === 'GET' && url.pathname === '/top') {
      const board = url.searchParams.get('board') || 'xp', n = Math.max(1, Math.min(100, +url.searchParams.get('n') || 50));
      if (!KEY.test(board)) return json({ error: 'bad board' }, origin, 400);
      let rows;
      if (board === 'xp') rows = (await env.DB.prepare('SELECT id, callsign, xp, rank, xp AS value FROM pilots ORDER BY xp DESC LIMIT ?1').bind(n).all()).results;
      else {
        const dir = board.startsWith('race:') ? 'ASC' : 'DESC', path = `$."${board}"`;
        rows = (await env.DB.prepare(`SELECT id, callsign, xp, rank, json_extract(bests, ?1) AS value FROM pilots WHERE json_extract(bests, ?1) IS NOT NULL ORDER BY value ${dir} LIMIT ?2`).bind(path, n).all()).results;
      }
      const me = url.searchParams.get('me'); // ids stay private: the board only says which row is yours
      return json(rows.map(({ id, ...r }, i) => ({ ...r, place: i + 1, you: !!me && id === me })), origin);
    }
    return json({ error: 'not found' }, origin, 404);
  },
};
