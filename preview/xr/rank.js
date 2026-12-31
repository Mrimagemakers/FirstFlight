// Pilot ranks and records. Every finished challenge earns XP, XP sets your rank, and your best
// results are kept for the leaderboards. Everything here lives in this browser (localStorage);
// leaderboard.js can then share it with a global board when one is available.
const KEY = 'ff-pilot';

/** Eleven ranks, from first lesson to legend. */
export const RANKS = [
  { name: 'Cadet', xp: 0, badge: '▱' },
  { name: 'Student Pilot', xp: 150, badge: '▰' },
  { name: 'Solo Pilot', xp: 400, badge: '▰▰' },
  { name: 'Private Pilot', xp: 800, badge: '▰▰▰' },
  { name: 'Instrument Rated', xp: 1400, badge: '◆' },
  { name: 'Commercial Pilot', xp: 2200, badge: '◆◆' },
  { name: 'Flight Instructor', xp: 3300, badge: '◆◆◆' },
  { name: 'First Officer', xp: 4800, badge: '★' },
  { name: 'Captain', xp: 6800, badge: '★★' },
  { name: 'Ace', xp: 9500, badge: '★★★' },
  { name: 'Sky Legend', xp: 13000, badge: '✦' },
];

export function rankOf(xp) {
  let i = 0; while (i + 1 < RANKS.length && xp >= RANKS[i + 1].xp) i++;
  const r = RANKS[i], n = RANKS[i + 1];
  return { index: i, ...r, next: n || null, progress: n ? (xp - r.xp) / (n.xp - r.xp) : 1 };
}

const CALLS = ['Falcon', 'Comet', 'Maverick', 'Skylark', 'Nova', 'Raptor', 'Zephyr', 'Atlas', 'Blaze', 'Orbit', 'Talon', 'Aurora'];
function blank() {
  return { callsign: CALLS[Math.floor(Math.random() * CALLS.length)] + '-' + (100 + Math.floor(Math.random() * 900)), xp: 0, flights: 0, bests: {}, log: [], created: Date.now() };
}
export function pilot() {
  try { const p = JSON.parse(localStorage.getItem(KEY) || 'null'); if (p && typeof p.xp === 'number') return Object.assign(blank(), p); } catch { /* storage blocked */ }
  const p = blank(); save(p); return p;
}
function save(p) { try { localStorage.setItem(KEY, JSON.stringify(p)); } catch { /* storage blocked */ } }

// Callsign filter for a mixed-age audience: names containing these are shown as "Pilot".
const BLOCK = ['fuck', 'fuk', 'shit', 'bitch', 'cunt', 'dick', 'cock', 'pussy', 'whore', 'slut', 'bastard', 'asshole', 'nigg', 'fag', 'retard', 'rape', 'nazi', 'hitler', 'porn', 'sex', 'penis', 'vagina', 'boob', 'tits', 'kkk', 'kill', 'suicide', 'wank', 'twat', 'jizz', 'cum'];
const LEET = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't', 8: 'b', '@': 'a', $: 's' };
export function niceName(name) {
  const n = String(name || '');
  const flat = n.toLowerCase().replace(/[0-9@$]/g, c => LEET[c] || c).replace(/[^a-z]/g, '');
  return BLOCK.some(w => flat.includes(w)) ? 'Pilot' : n;
}

export function setCallsign(name) {
  const p = pilot(), clean = String(name || '').replace(/[^\p{L}\p{N} _.\-]/gu, '').trim().slice(0, 18);
  if (clean.length >= 2 && niceName(clean) === clean) { p.callsign = clean; save(p); }
  return p.callsign;
}

/** What a board is called, and whether lower is better. */
export function boardInfo(key) {
  const [mode, a, b] = key.split(':');
  if (mode === 'race') return { mode, lower: true, unit: 's', course: a, aircraft: b };
  if (mode === 'online') return { mode, lower: true, unit: 's', course: a };
  if (mode === 'sim') return { mode, lower: false, unit: 'pts', sim: a };
  if (mode === 'stars' || mode === 'landing') return { mode, lower: false, unit: 'pts', aircraft: a };
  return { mode, lower: false, unit: '' };
}

/** XP for one result: finishing always pays, better results pay more. */
export function xpFor({ mode, medal, score = 0, stars = 0, campaignStars = 0, personalBest = false }) {
  let xp = 0;
  if (mode === 'race') xp = 40 + ({ Gold: 120, Silver: 70, Bronze: 35 }[medal] || 0);
  else if (mode === 'stars') xp = 20 + Math.round(score / 20);
  else if (mode === 'landing') xp = 15 + Math.max(0, Math.round(score * 0.8));
  else if (mode === 'sim') xp = 30 + Math.max(0, Math.round(score));
  else if (mode === 'online') xp = 60;
  xp += campaignStars * 50;          // each new campaign star
  if (personalBest) xp += 25;
  return xp;
}

/**
 * Record a finished challenge. Returns { xp, total, rank, rankUp, best } so the game can say what happened.
 * result: { key, value, mode, medal?, score?, newCampaignStars?, aircraft, region }
 */
export function record(result) {
  const p = pilot(), info = boardInfo(result.key), before = rankOf(p.xp);
  const prev = p.bests[result.key];
  const better = prev == null || (info.lower ? result.value < prev : result.value > prev);
  if (better) p.bests[result.key] = result.value;
  const xp = xpFor({ mode: result.mode, medal: result.medal, score: result.score ?? result.value, campaignStars: result.newCampaignStars || 0, personalBest: better && prev != null });
  p.xp += xp; p.flights += 1;
  p.log.unshift({ t: Date.now(), key: result.key, value: result.value, xp });
  p.log = p.log.slice(0, 50);
  p.dirty = true; // not yet sent to the shared board
  save(p);
  const after = rankOf(p.xp);
  return { xp, total: p.xp, rank: after, rankUp: after.index > before.index, best: better };
}

export function markSynced() { const p = pilot(); p.dirty = false; save(p); }
