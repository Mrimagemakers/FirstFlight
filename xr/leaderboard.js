// Leaderboards. Three places a board can live, tried in this order:
//  1. A First Flight leaderboard server (the Worker in server/leaderboard-worker.js), when the page names one in
//     <meta name="ff-leaderboard" content="https://…">. Open to every player, on every site that hosts the game.
//  2. The Claude artifact's shared database, when the game is opened as a Claude artifact.
//  3. This device only: your own records against clearly marked AI rival pilots, so ranks still mean something offline.
import { pilot, rankOf, boardInfo, markSynced, RANKS, niceName } from './rank.js';

const clean = s => niceName(String(s ?? '').slice(0, 40));
const entryFrom = p => ({ callsign: clean(p.callsign), xp: p.xp | 0, rank: rankOf(p.xp).index, flights: p.flights | 0, bests: p.bests || {} });

// ------------------------------------------------------------------ 1. leaderboard server
function httpBoard(url) {
  const base = url.replace(/\/$/, '');
  let id; try { id = localStorage.getItem('ff-pilot-id'); if (!id) { id = crypto.randomUUID(); localStorage.setItem('ff-pilot-id', id); } } catch { id = 'anon'; }
  return {
    kind: 'global', label: 'Global leaderboard', canPost: true,
    async post(p) { const r = await fetch(base + '/pilot', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id, ...entryFrom(p) }) }); if (!r.ok) throw new Error('post ' + r.status); },
    async top(key, n = 50) { const r = await fetch(`${base}/top?board=${encodeURIComponent(key)}&n=${n}&me=${id}`); if (!r.ok) throw new Error('top ' + r.status); return (await r.json()).map(e => ({ ...e, callsign: clean(e.callsign) })); },
  };
}

// ------------------------------------------------------------------ 2. Claude artifact database
async function artifactBoard() {
  if (!window.claude?.use) return null;
  const [db, user] = await Promise.all([window.claude.use('db'), window.claude.use('user')]);
  if (!db || !user) return null;
  const me = await user.id();
  const canPost = !!me && (await user.can('data.write')) !== false;
  const all = async () => (await db.collection('pilots').get()).docs.map(d => ({ id: d.id, ...d.data() }));
  return {
    kind: 'artifact', label: 'Shared leaderboard', canPost,
    async post(p) { if (!canPost) return; await db.doc('pilots/' + me).set({ ...entryFrom(p), updated: Date.now() }); },
    async top(key, n = 50) { return rankList(await all(), key, n).map(e => ({ ...e, you: e.id === me })); },
  };
}

// ------------------------------------------------------------------ 3. this device, with AI rivals
const RIVALS = ['Ace Bot', 'Captain Bot', 'Wingman Bot', 'Rookie Bot', 'Glider Bot', 'Jet Bot', 'Barnstormer Bot', 'Night Owl Bot', 'Rotor Bot'];
function rivals(key) {
  // AI pilots with fixed, believable results for every board, spread from easy to hard to beat
  let h = 7; for (const c of key) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const R = () => ((h = (h * 1664525 + 1013904223) >>> 0) / 4294967296);
  const info = boardInfo(key);
  return RIVALS.map((name, i) => {
    const skill = i / (RIVALS.length - 1); // 0 best … 1 weakest
    let value;
    if (key === 'xp') value = Math.round(RANKS[Math.max(0, 9 - i)].xp * (1.05 + R() * 0.3));
    else if (info.mode === 'race') { // around the course's par time once you've flown it, otherwise a typical spread
      let par; try { par = JSON.parse(localStorage.getItem('ff-par') || '{}')[key]; } catch { /* ignore */ }
      value = +(par ? par * (0.98 + skill * 0.85 + R() * 0.05) : 60 + skill * 140 + R() * 20).toFixed(2);
    }
    else if (info.mode === 'stars') value = Math.round(2600 - skill * 1900 - R() * 150);
    else value = Math.round(96 - skill * 55 - R() * 6);
    return { id: 'bot' + i, callsign: name, bot: true, value, xp: key === 'xp' ? value : 0 };
  });
}
function localBoard() {
  return {
    kind: 'local', label: 'This device · vs AI rivals', canPost: true,
    async post() { /* nothing to send */ },
    async top(key, n = 50) {
      const p = pilot(), you = { id: 'you', you: true, ...entryFrom(p) };
      return rankList([you], key, n, rivals(key));
    },
  };
}

/** Turn pilot entries into a sorted board for one key ('xp' or a challenge key). */
function rankList(entries, key, n, extra = []) {
  const info = key === 'xp' ? { lower: false } : boardInfo(key);
  const rows = entries.map(e => ({ ...e, value: key === 'xp' ? e.xp : e.bests?.[key] })).filter(e => e.value != null && isFinite(e.value));
  return [...rows, ...extra].sort((a, b) => info.lower ? a.value - b.value : b.value - a.value).slice(0, n).map((e, i) => ({ ...e, place: i + 1 }));
}

let chosen;
/** The best board this page can reach. */
export function board() {
  return chosen ||= (async () => {
    const url = document.querySelector('meta[name="ff-leaderboard"]')?.content;
    if (url && /^https:\/\//.test(url)) return httpBoard(url);
    try { const a = await artifactBoard(); if (a) return a; } catch { /* fall through */ }
    return localBoard();
  })();
}

/** Send this pilot's record if it changed since last time. Quiet on failure: it will try again next visit. */
export async function sync() {
  const b = await board(), p = pilot();
  if (!b.canPost || b.kind === 'local' || (!p.dirty && p.synced)) return b;
  try { await b.post(p); markSynced(); const q = pilot(); q.synced = true; localStorage.setItem('ff-pilot', JSON.stringify(q)); } catch { /* offline or not allowed */ }
  return b;
}
