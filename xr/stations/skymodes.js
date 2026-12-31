// The flight menu and the newer ways to fly: free flight, online rooms (races, flying together, shared
// tours, formation), flight-sim experiences, scenic tours with a guide, an AI wingman, and sharing.
// The menu is kept short: one screen of six choices, each opening a small page with a Back button.
import * as THREE from 'three';
import { AIRCRAFT, COURSES, CAMPAIGN, campaignStars } from './flightgame.js';
import { SkyNet, Wingman, newCode } from '../online.js';
import { pilot, rankOf, setCallsign, record as recordResult } from '../rank.js';
import { sync as syncBoard } from '../leaderboard.js';
import { snapshot, shareFile, shareText, xUrl, facebookUrl, ClipRecorder } from '../share.js';
import { tiltSupported, setTilt, config as controlsConfig } from '../controllers.js';
import { FullFlight, routeFor } from './fullflight.js';
import { TIMES, WEATHER, LIVERIES, liveryFor, setLivery } from './worlds.js';

const FT = 0.3048;
const fmt = s => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}`;
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// ------------------------------------------------------------------ flight-sim experiences
// Each sets up a real-world situation on top of the landing or race challenges and scores it.
export const SIMS = [
  { id: 'engine-out', title: 'Engine failure', icon: '🔥', ac: 'trainer', region: 'alpine', base: 'landing',
    brief: 'Your engine has quit at 2,000 ft. Hold best-glide speed (about 65 kt), plan your turn and glide onto runway 09. No power: every foot of height counts.',
    setup: s => Object.assign(s, { x: -350, z: 5200, y: 640, heading: 92, pitch: -1, speed: 68, throttle: 0 }), engineOut: true },
  { id: 'crosswind', title: 'Crosswind landing', icon: '🌬', ac: 'bush', region: 'coast', base: 'landing',
    brief: 'A steady 15-knot wind blows from your right across runway 09. Point the nose a little into the wind (crab) to track the centre line, then straighten up just before touchdown.',
    wind: { x: 7.7, z: 0 } },
  { id: 'night', title: 'Night approach', icon: '🌙', ac: 'airliner', region: 'night', base: 'landing',
    brief: 'Bring the airliner in over the city lights. Use the runway lights and your instruments: 3° glidepath, gentle corrections, under 300 ft/min at touchdown.' },
  { id: 'lowvis', title: 'Low-visibility arrival', icon: '🌫', ac: 'bizjet', region: 'highlands', base: 'landing', fogScale: 6,
    brief: 'Thick haze over the highlands: you will see the runway late. Fly the guide arrow and your instruments, keep the descent steady and be ready to touch down.' },
  { id: 'heavy', title: 'Heavy jet arrival', icon: '🛬', ac: 'jumbo', region: 'bay', base: 'landing',
    brief: 'The jumbo has enormous momentum. Slow down early, keep it stable on the glidepath and plant it in the touchdown zone.' },
  { id: 'mountain', title: 'Mountain pass in turbulence', icon: '⛰', ac: 'cargo', region: 'himalaya', base: 'race', course: 'valley', turb: 1,
    brief: 'Haul the cargo plane up the Himalaya valley through rough air. Gusts will knock you around: make small, steady corrections and keep clear of the walls.' },
];

// ------------------------------------------------------------------ scenic tours
// Waypoints: [x, height above ground (m), z, caption]. Shared tours use the same ids.
const valleyTour = [[0, 450, -2400, 'The valley opens up ahead: forests on the slopes, the river on the floor.'], [-280, 420, -5200, 'Small villages sit where the valley is flat enough to farm.'], [180, 420, -8000, 'Look up at the ridgelines: the rock shows where glaciers once carved this valley.'], [-120, 420, -10800, 'Lakes fill the deepest hollows the ice left behind.'], [90, 420, -13600, 'The valley narrows here. Plenty of terrain clearance, please.'], [300, 500, -17000, 'The far end of the valley. Turn back whenever you like: tour complete!']];
export const TOURS = {
  'bay-landmarks': { name: 'Golden Bay landmarks', region: 'bay', ac: 'bizjet', pts: [[0, 350, -3600, 'Departing Golden Bay airport. Follow the arrow towards downtown.'], [350, 420, -8200, 'Downtown towers on the hills above the bay.'], [2600, 260, -11200, 'The great red suspension bridge spans the strait: 2 km long, towers 227 m tall.'], [3500, 330, -12100, 'Right over the bridge! Ships pass beneath into the open sea.'], [5200, 400, -15000, 'Out over the ocean. The bay curves away behind you.'], [3800, 500, -7000, 'Back along the bay shore with the city on your left. Tour complete!']] },
  'volcano-circuit': { name: 'Volcano circuit', region: 'volcano', ac: 'ultralight', pts: [[0, 200, -2400, 'Lift off over the island and head for the volcano.'], [1800, 500, -6800, 'Lush slopes climb towards the cone. Watch the terrain rise.'], [3800, 1750, -6400, 'The crater rim: about 1,500 m high. Keep your distance from the vent.'], [6600, 1300, -9500, 'Round the far side: old lava flows streak the slopes.'], [3800, 1750, -12600, 'Another look into the crater from the north.'], [400, 300, -4000, 'Back to the island. Tour complete!']] },
  'roof-of-world': { name: 'Roof of the World', region: 'himalaya', ac: 'interceptor', pts: [[0, 1200, -3200, 'Climb steadily up the glacier valley.'], [1400, 1600, -8000, 'Ice falls tumble from the side valleys.'], [3600, 2600, -12500, 'Thin air up here: jets climb better than propellers.'], [5200, 1000, -15600, 'The 8,800 m summit towers above you. Keep climbing for a closer look.'], [2600, 2200, -9000, 'Turn back down the valley. Tour complete!']] },
  'city-lights': { name: 'Harbor City skyline', region: 'metro', ac: 'bizjet', pts: [[0, 350, -3600, 'Heading for the harbor skyline.'], [1100, 300, -5600, 'Downtown towers: stay above them.'], [3200, 200, -7600, 'The harbor: ferries and cargo ships below.'], [-900, 350, -9200, 'Across the river to the hills.'], [0, 400, -1200, 'Back to the airport. Tour complete!']] },
  'atlanta-skyline': { name: 'Atlanta skyline (real city)', region: 'atlanta', ac: 'bizjet', pts: [[0, 420, -5200, 'Climbing out of Hartsfield-Jackson Atlanta International.'], [5200, 520, -2600, 'Turning north toward the skyline.'], [12080, 560, 150, 'Mercedes-Benz Stadium and the Georgia World Congress Center.'], [11890, 600, 1020, 'Downtown Atlanta, Five Points and Centennial Olympic Park.'], [15310, 640, 1760, 'Midtown: the tall towers along Peachtree Street.'], [6000, 520, 600, 'Back south toward the airport.'], [0, 420, -1500, 'Line up for Hartsfield-Jackson. Tour complete!']] },
  'palm-coast': { name: 'Palm Coast sunset', region: 'palm', ac: 'bizjet', pts: [[1200, 300, -3900, 'Ocean Drive: pastel hotels and neon along the beach.'], [2300, 260, -6500, 'The skyline rises straight off the sand.'], [5200, 360, -8000, 'Out over the keys: turquoise shallows and sandbars.'], [6600, 320, -12000, 'The outer keys. Look back at the city in the sunset.'], [1500, 480, -10000, 'Back over the downtown towers.'], [0, 420, -1500, 'Line up for Palm Coast airport. Tour complete!']] },
  'alpine-valley': { name: 'Alpine valley', region: 'alpine', ac: 'trainer', pts: valleyTour },
};
const tourFor = region => Object.entries(TOURS).find(([, t]) => t.region === region)?.[0] || 'alpine-valley';

export class SkyModes {
  constructor(st) {
    this.st = st;
    this.page = 'home';
    this.net = null; this.wing = null; this.sim = null; this.tour = null;
    this.raceIdx = 0; this.lastNext = 0;
    this.results = null; this.formOn = false; this.formTime = 0;
    st.mission = 4; // parked in free-flight mode until a lesson is picked
    this.full = new FullFlight(st, this);
    st.lab?.xrSupport?.().then(x => { this.canAR = x.ar && x.vr; }).catch(() => {});
    // an invitation link (?room=CODE) opens straight into that room
    const q = new URLSearchParams(location.search).get('room');
    if (q && /^[A-Za-z0-9-]{3,24}$/.test(q)) this.pendingRoom = q.toUpperCase();
    // ?mode=free|online|sims|tours|challenges|campaign opens the game where the home page sent you
    this.pendingMode = new URLSearchParams(location.search).get('mode');
  }
  get lab() { return this.st.lab; }
  get g() { return this.st.game; }

  enter() {
    if (this.pendingRoom) { const c = this.pendingRoom; this.pendingRoom = null; setTimeout(() => this.join(c), 400); }
    const m = this.pendingMode; this.pendingMode = null;
    if (m === 'free') setTimeout(() => this.startFree(), 300);
    else if (m === 'campaign') { this.st.campaignOpen = true; }
    else if (['online', 'sims', 'tours', 'challenges', 'full', 'setup'].includes(m)) this.page = m;
  }
  exit() { this.endSim(); this.endTour(); this.setWingman(false); this.clip?.stop(); this.clip = null; }

  // ---------------------------------------------------------------- menu
  /** The side panel (and the VR panel, which mirrors it). Returns true when this module drew it. */
  panel() {
    const st = this.st, g = this.g, ui = this.lab.ui;
    if (g.mode || this.free || this.tour || this.full.active || this.full.result) return this.flyingPanel();
    const r = REG(st), p = pilot(), rk = rankOf(p.xp);
    const status = `${rk.badge} ${rk.name} · ${p.xp.toLocaleString()} XP · ${esc(p.callsign)}`;
    const back = { label: '← Back', onClick: () => this.go('home') };
    const pages = {
      home: () => ({
        tag: `${r.name} · ${g.ac.name}`, title: 'Where to?',
        html: `<p class="ff-sub">${status}</p><p>Pick a way to fly. Change your aircraft, paint, world, time of day and weather under <b>Plane, world &amp; sky</b>.</p>`,
        vrText: 'Pick a way to fly: free flight, challenges, online, flight sims or a scenic tour.',
        buttons: [
          { label: '✈  Free flight', primary: true, onClick: () => this.startFree() },
          { label: '🛫  Full flights', onClick: () => this.go('full') },
          { label: '🏁  Challenges', onClick: () => this.go('challenges') },
          { label: `🌐  Fly online${this.net?.connected ? ' ●' : ''}`, onClick: () => this.go('online') },
          { label: '🎓  Flight sims', onClick: () => this.go('sims') },
          { label: '🗺  Scenic tours', onClick: () => this.go('tours') },
          { label: '⚙  Plane, world & sky', onClick: () => this.go('setup') },
          ...(this.canAR ? [{ label: '🥽  Sky Table · mixed reality', onClick: () => this.startTable() }] : []),
        ],
        progress: { value: rk.progress * 100, max: 100, label: rk.next ? `${rk.next.xp - p.xp} XP to ${rk.next.name}` : 'Top rank reached' },
        foot: 'A game built on simplified flight physics. Real aircraft fly very differently.',
      }),
      challenges: () => {
        const stars = campaignStars(), tot = Object.values(stars).reduce((a, b) => a + b, 0);
        return {
          tag: `Challenges · ${g.ac.name}`, title: 'Challenges',
          html: `<p>Race through rings, hunt stars against the clock, or grease a landing. Results earn XP and go on the leaderboard.</p><p class="src"><b>Your best:</b> ${g.bestLine()}</p>`,
          buttons: [
            { label: `🎖  Campaign · ${tot}/${CAMPAIGN.length * 3}★`, primary: true, onClick: () => { st.campaignOpen = true; st.panel(); } },
            ...Object.entries(COURSES).map(([k, c]) => ({ label: `🏁  ${c.name}`, onClick: () => { this.free = false; g.start('race', k); } })),
            { label: '⭐  Star hunt', onClick: () => { this.free = false; g.start('stars'); } },
            { label: '🛬  Landing', onClick: () => { this.free = false; g.start('landing'); } },
            back,
          ],
        };
      },
      sims: () => ({
        tag: 'Flight sims', title: 'Flight-sim experiences',
        html: '<p>Real situations pilots train for, each with its own aircraft, place and score. Plus the four flight lessons from the training lab.</p>',
        buttons: [
          ...SIMS.map(s => ({ label: `${s.icon}  ${s.title}${p.bests['sim:' + s.id] ? ' · ' + p.bests['sim:' + s.id] : ''}`, onClick: () => this.startSim(s.id) })),
          { label: '📘  Flight lessons', onClick: () => this.go('lessons') },
          back,
        ],
      }),
      lessons: () => ({
        tag: 'Flight lessons', title: 'Flight lessons',
        html: '<p>The basics, one at a time: hold a level attitude, climb, turn to a heading and follow the valley.</p>',
        buttons: [
          ...[0, 1, 2, 3].map(i => ({ label: `${i + 1}. ${['Straight & level', 'A gentle climb', 'Turn to a heading', 'Valley tour'][i]}${this.lab.progress.missions.includes(i) ? ' ✓' : ''}`, onClick: () => { st.mission = i; this.free = true; this.lesson = true; st.resetFlight(); st.toggleRun(); } })),
          { label: '← Back', onClick: () => this.go('sims') },
        ],
      }),
      tours: () => ({
        tag: 'Scenic tours', title: 'Scenic tours',
        html: '<p>Follow the arrow from landmark to landmark and read a little about each place. Want company? Start one from <b>Fly online</b> and your friends follow along.</p>',
        buttons: [...Object.entries(TOURS).map(([k, t]) => ({ label: `🗺  ${t.name}`, onClick: () => this.startTour(k) })), back],
      }),
      setup: () => ({
        tag: 'Plane, world & sky', title: 'Plane, world & sky',
        html: `<p><b>${g.ac.name}</b>: ${esc(g.ac.blurb)}</p>`,
        buttons: [
          { label: `✈  ${g.ac.name} ▸`, primary: true, onClick: () => this.nextAircraft() },
          { label: `🎨  Paint: ${LIVERIES[liveryFor(st.aircraft)].name} ▸`, onClick: () => { const k = Object.keys(LIVERIES); setLivery(st.aircraft, k[(k.indexOf(liveryFor(st.aircraft)) + 1) % k.length]); g.repaint(); st.panel(); } },
          ...this.skyButtons(),
          { label: `🎥  View: ${st.view === 'cockpit' ? '1st person' : '3rd person'}`, onClick: () => st.toggleView() },
          { label: `🤝  AI wingman: ${this.wing ? 'on' : 'off'}`, on: !!this.wing, onClick: () => { this.setWingman(!this.wing); st.panel(); } },
          ...(g.ac.smoke ? [{ label: `💨  Smoke: ${g.smokeOn ? 'on' : 'off'}`, on: g.smokeOn, onClick: () => { g.smokeOn = !g.smokeOn; st.panel(); } }] : []),
          { label: `🔊  Engine sound: ${st.sound ? 'on' : 'off'}`, onClick: () => { st.sound = !st.sound; if (st.sound) st.startAudio(); st.panel(); } },
          ...(tiltSupported() && !this.lab.cardboard?.active ? [{ label: `📱  Tilt steering: ${controlsConfig.tilt ? 'on' : 'off'}`, onClick: async () => { await setTilt(!controlsConfig.tilt); st.panel(); } }] : []),
          { label: `🏷  Callsign: ${p.callsign}`, onClick: () => { const n = prompt('Your callsign (2–18 letters or numbers):', p.callsign); if (n) { setCallsign(n); st.panel(); } } },
          back,
        ],
      }),
      online: () => this.onlinePage(back),
      full: () => {
        const R = routeFor(st.region, TOURS);
        return {
          tag: `Full flights · ${r.name}`, title: 'Full flights',
          html: `<p>A complete flight: line up on runway 09, take off from a standstill, climb, cruise <b>${esc(R.name)}</b> (${R.pts.length} waypoints), then descend, fly the approach and land. The tower talks you through each phase.</p><p class="src">${esc(g.ac.name)} · ${esc(TIMES[st.time]?.name)} · ${esc(WEATHER[st.weather]?.name)}${p.bests['sim:full-' + st.region] ? ` · best ${p.bests['sim:full-' + st.region]} pts` : ''}</p>`,
          buttons: [
            { label: `🛫  Start: ${R.name}`, primary: true, onClick: () => this.startFull() },
            ...this.skyButtons(),
            { label: `✈  ${g.ac.name} ▸`, onClick: () => this.nextAircraft() },
            back,
          ],
        };
      },
    };
    const content = (pages[this.page] || pages.home)();
    ui.setPanel(content);
    return true;
  }
  go(page) { this.page = page; this.st.panel(); }
  /** World, time-of-day and weather pickers, shared by several pages. */
  skyButtons() {
    const st = this.st, cyc = (o, cur) => { const k = Object.keys(o); return k[(k.indexOf(cur) + 1) % k.length]; };
    return [
      { label: `🌍  World: ${REG(st).name} ▸`, onClick: () => { const k = Object.keys(REGIONS(st)); st.setRegion(k[(k.indexOf(st.region) + 1) % k.length]); } },
      { label: `🕒  ${TIMES[st.time]?.name || 'Time'} ▸`, onClick: async () => { await st.setSky(cyc(TIMES, st.time)); st.panel(); } },
      { label: `🌦  ${WEATHER[st.weather]?.name || 'Weather'} ▸`, onClick: async () => { await st.setSky(null, cyc(WEATHER, st.weather)); st.panel(); } },
    ];
  }
  nextAircraft() { const st = this.st, g = this.g, k = Object.keys(AIRCRAFT); g.setAircraft(k[(k.indexOf(st.aircraft) + 1) % k.length]); if (!this.full.active) st.resetFlight(false); this.net?.send({ t: 'ac', ac: st.aircraft }); st.panel(); }
  startFull() {
    const st = this.st;
    this.g.stop(); this.endSim(); this.endTour(); this.free = false; this.full.result = null;
    st.mission = 4; st.resetFlight(false);
    this.full.start(routeFor(st.region, TOURS));
    st.startAudio?.();
    st.panel();
  }
  onFullFlightDone(score) {
    const r = recordResult({ key: 'sim:full-' + this.st.region, value: score, mode: 'sim', score: Math.min(100, score / 10) });
    if (r.best) this.lab.ui.toast('Personal best for this world!', 'good');
    syncBoard();
  }
  async startTable() {
    const lab = this.lab;
    try { await lab.startXR('immersive-ar'); } catch (e) { lab.ui.toast('Could not start mixed reality: ' + e.message, 'bad'); }
  }

  /** While flying: a short panel (pause, restart, view, share, menu). */
  flyingPanel() {
    const st = this.st, g = this.g, ui = this.lab.ui;
    const sim = this.sim, tour = this.tour;
    const full = this.full;
    const title = full.result ? (full.score ? 'Full flight complete' : 'Full flight ended') : full.active ? `Full flight · ${full.phaseName}` : g.done ? (g.result || 'Finished') : sim ? sim.title : tour ? TOURS[tour.id].name : g.mode ? (g.campaign != null ? CAMPAIGN[g.campaign].title : g.mode === 'race' ? COURSES[g.course].name : g.mode === 'stars' ? 'Star hunt' : 'Landing challenge') : this.lesson ? st.constructor.MISSIONS[st.mission].title : 'Free flight';
    const fullBrief = full.result || (full.active ? (full.lastCall || '') + ` Route: ${full.route.name}. Cruise at ${full.alt.toLocaleString()} ft.` : '');
    const brief = full.active || full.result ? fullBrief : sim ? sim.brief : tour ? (this.tourCaption || 'Follow the gold arrow to the first landmark.') : this.net?.race && g.mode === 'race' ? 'Online race: fly through every ring in order. Everyone starts together.' : g.mode ? '' : this.lesson ? st.constructor.MISSIONS[st.mission].brief : 'Fly anywhere. No rings, no clock. The world is yours.';
    const roster = this.net?.connected ? this.rosterHtml() : '';
    const results = this.results ? this.resultsHtml() : '';
    ui.setPanel({
      tag: `${this.net?.connected ? 'Online · ' + this.net.code + ' · ' : ''}${REG(st).name} · ${g.ac.name}`,
      title,
      html: `${brief ? `<p>${esc(brief)}</p>` : ''}${results}${roster}${g.mode && !sim ? `<p class="src"><b>Your best:</b> ${g.bestLine()}</p>` : ''}`,
      vrText: (g.done ? g.result + '. ' : '') + (brief || '') + ' Left stick banks and pitches, right stick sets power, A pauses.',
      buttons: [
        (g.done || full.result) ? { label: '↻  Again', primary: true, onClick: () => this.again() } : { label: st.running ? '⏸  Pause' : '▶  Fly', primary: true, onClick: () => st.toggleRun() },
        ...(full.active && full.phase === 3 ? [{ label: `⏩  Time ${st.timeScale}×`, onClick: () => { st.timeScale = st.timeScale >= 4 ? 1 : st.timeScale * 2; st.panel(); } }] : []),
        ...(g.campaign != null && g.done && (campaignStars()[g.campaign] || 0) > 0 && CAMPAIGN[g.campaign + 1] ? [{ label: `Next: ${CAMPAIGN[g.campaign + 1].title} ▸`, primary: true, onClick: () => g.startCampaign(g.campaign + 1) }] : []),
        { label: `🎥  ${st.view === 'cockpit' ? '3rd person' : '1st person'}`, onClick: () => st.toggleView() },
        { label: '📸  Share', onClick: () => this.go2share() },
        ...(this.net?.connected ? [{ label: '👋', onClick: () => this.net.send({ t: 'emote', e: '👋' }) }] : []),
        { label: '☰  Menu', onClick: () => this.toMenu() },
      ],
      progress: g.mode && !g.done ? undefined : undefined,
      foot: g.done && g.result ? 'Share your result from 📸 Share.' : '',
    });
    return true;
  }

  toMenu() {
    const st = this.st, g = this.g;
    const keepOnline = this.net?.connected;
    g.stop(); this.free = false; this.lesson = false; this.endSim(); this.endTour(); this.results = null;
    this.full.stop(); this.full.result = null; st.state.onGround = false; st.pointArrowOff = true; g.pointArrow(null);
    st.running = false; st.mission = 4; st.resetFlight(false);
    this.page = keepOnline ? 'online' : 'home';
    st.panel();
  }
  again() {
    const g = this.g;
    if (this.full.result) return this.startFull();
    if (this.sim) return this.startSim(this.sim.id);
    if (this.net?.race && g.mode === 'race') { this.results = null; return this.go('online'); }
    this.results = null;
    g.start(g.mode, g.course);
  }

  // ---------------------------------------------------------------- free flight & wingman
  startFree() {
    const st = this.st;
    this.g.stop(); this.endSim(); this.endTour();
    this.free = true; this.lesson = false; st.mission = 4;
    st.resetFlight(false); st.toggleRun();
    this.lab.ui.toast('Free flight: fly anywhere', 'good');
  }
  setWingman(on) {
    if (on && !this.wing) { this.wing = new Wingman(this.st.root, this.st.aircraft, 1); }
    if (!on && this.wing) { this.wing.dispose(); this.wing = null; }
  }

  // ---------------------------------------------------------------- flight sims
  async startSim(id) {
    const s = SIMS.find(x => x.id === id); if (!s) return;
    const st = this.st, g = this.g;
    this.free = false; this.endTour();
    this.sim = s; st.sim = s;
    g.setAircraft(s.ac);
    if (st.region !== s.region) st.setRegion(s.region);
    await st.applyAtmosphere();                       // applies the sim's haze (fogScale)
    g.start(s.base, s.course);
    if (s.setup) s.setup(st.state);
    st.panel();
  }
  endSim() { if (!this.sim) return; this.sim = null; this.st.sim = null; this.st.applyAtmosphere?.(); }
  /** Called when a challenge finishes, to score the sim on top of it. */
  simScore() {
    const s = this.sim, g = this.g; if (!s || !g.done) return;
    let score = 0;
    if (s.base === 'landing' && g.landed) score = g.landed.score;
    if (s.base === 'race' && g.next >= g.rings.length) score = Math.max(1, Math.round(3000 - g.time * 8));
    if (!score) return;
    const r = recordResult({ key: 'sim:' + s.id, value: score, mode: 'sim', score: Math.min(100, score / (s.base === 'race' ? 30 : 1)) });
    this.lab.ui.toast(`${s.title}: ${score} points${r.best ? ' · personal best!' : ''}`, 'good');
    syncBoard();
  }

  // ---------------------------------------------------------------- scenic & shared tours
  async startTour(id, shared = false) {
    const t = TOURS[id]; if (!t) return;
    const st = this.st, g = this.g;
    g.stop(); this.endSim(); this.free = false;
    if (!shared) g.setAircraft(t.ac);
    if (st.region !== t.region) st.setRegion(t.region);
    st.resetFlight(false);
    this.tour = { id, i: 0, shared };
    this.tourCaption = t.pts[0][3];
    st.toggleRun();
    st.panel();
  }
  endTour() { this.tour = null; this.tourCaption = ''; }
  updateTour() {
    const t = this.tour; if (!t) return;
    const T = TOURS[t.id], st = this.st, s = st.state, wp = T.pts[t.i];
    if (!wp) return;
    const target = new THREE.Vector3(wp[0], st.height(wp[0], wp[2]) + wp[1], wp[2]);
    if (Math.hypot(s.x - wp[0], s.z - wp[2]) < 420) {
      t.i++;
      this.tourCaption = T.pts[Math.min(t.i, T.pts.length - 1)][3];
      if (t.i < T.pts.length) this.lab.ui.toast(this.tourCaption, 'good');
      else { this.lab.ui.toast('Tour complete!', 'good'); this.g.pointArrow(null); this.tour = { ...t, done: true }; }
      st.panel();
      return;
    }
    if (!t.done) this.g.pointArrow(target);
    st.status = `${T.name} · stop ${Math.min(t.i + 1, T.pts.length)} of ${T.pts.length}`;
    st.statusFrac = t.i / T.pts.length;
  }

  // ---------------------------------------------------------------- online
  onlinePage(back) {
    const n = this.net, p = pilot(), st = this.st;
    if (!n?.connected) {
      return {
        tag: 'Fly online', title: 'Fly online',
        html: `<p>Race other pilots live, fly together, follow a shared tour or hold formation. Up to 12 pilots per room. You fly as <b>${esc(p.callsign)}</b>.</p>${this.netError ? `<p class="warn">${esc(this.netError)}</p>` : ''}`,
        buttons: [
          { label: `⚡  Quick match · ${REG(st).name}`, primary: true, onClick: () => this.quick() },
          { label: '➕  New private room', onClick: () => this.join(newCode()) },
          { label: '🔑  Join with a code', onClick: () => { const c = prompt('Room code from your friend:'); if (c) this.join(c.trim().toUpperCase()); } },
          { label: `🏷  Callsign: ${p.callsign}`, onClick: () => { const c = prompt('Your callsign (2–18 letters or numbers):', p.callsign); if (c) { setCallsign(c); st.panel(); } } },
          back,
        ],
      };
    }
    const host = n.isHost, course = Object.keys(COURSES)[this.raceIdx % Object.keys(COURSES).length];
    const tourId = tourFor(st.region);
    return {
      tag: `Online · room ${n.code}`, title: `Room ${n.code}`,
      html: `${this.rosterHtml()}${this.results ? this.resultsHtml() : ''}<p class="src">${host ? 'You are the host: you pick the race and the tour.' : 'The host picks races and tours. You can fly freely meanwhile.'} Invite friends with the code <b>${n.code}</b>.</p>`,
      buttons: [
        { label: '✈  Fly together', primary: !host, onClick: () => { this.free = true; this.st.mission = 4; this.st.resetFlight(false); this.spawnOffset(); this.st.toggleRun(); } },
        ...(host ? [
          { label: `🏁  Race: ${COURSES[course].name}`, primary: true, onClick: () => n.send({ t: 'race', course, region: st.region }) },
          { label: '🔄  Other course', onClick: () => { this.raceIdx++; st.panel(); } },
          { label: `🗺  Shared tour: ${TOURS[tourId].name}`, onClick: () => { if (TOURS[tourId].region !== st.region) n.send({ t: 'region', region: TOURS[tourId].region }); n.send({ t: 'tour', id: tourId, step: 0 }); } },
          { label: `🛩  Formation: ${this.formOn ? 'on' : 'off'}`, on: this.formOn, onClick: () => n.send({ t: 'form', on: !this.formOn }) },
          { label: `📍  ${REG(st).name} ▸`, onClick: () => { const k = Object.keys(REGIONS(st)); n.send({ t: 'region', region: k[(k.indexOf(st.region) + 1) % k.length] }); } },
        ] : []),
        { label: '🔗  Invite', onClick: () => this.invite() },
        { label: '🚪  Leave room', onClick: () => { n.close(); this.net = null; this.results = null; this.formOn = false; this.go('online'); } },
        back,
      ],
    };
  }
  rosterHtml() {
    const n = this.net; if (!n) return '';
    const p = pilot();
    const rows = [{ id: n.you, name: p.callsign, ac: this.st.aircraft, color: n.color, you: true }, ...n.players.values()].map(x =>
      `<li><i style="background:${esc(x.color)}"></i><b>${esc(x.name)}</b>${x.you ? ' (you)' : ''}${x.id === n.host ? ' <em>host</em>' : ''} · ${esc(AIRCRAFT[x.ac]?.name || x.ac)}${x.ring && this.g.mode === 'race' ? ` · ring ${x.ring}` : ''}</li>`).join('');
    return `<ul class="ff-roster">${rows}</ul>`;
  }
  resultsHtml() {
    const R = this.results || [];
    return `<ol class="ff-results">${R.map(r => `<li><b>${esc(r.name)}</b>${r.id === this.net?.you ? ' (you)' : ''} · ${fmt(r.time)} · ${esc(AIRCRAFT[r.ac]?.name || r.ac)}</li>`).join('')}</ol>`;
  }

  async quick() {
    this.netError = '';
    try { this.lab.ui.toast('Finding a room…'); const code = await (this.net ||= this.makeNet()).quick(this.st.region); await this.join(code); }
    catch (e) { this.netError = e.message; this.st.panel(); }
  }
  makeNet() {
    const n = new SkyNet(this.st.root);
    const ui = () => this.lab.ui;
    n.on('join', p => { ui().toast(`${p.name} joined`, 'good'); this.st.panel(); })
      .on('leave', p => { if (p) ui().toast(`${p.name} left`); this.st.panel(); })
      .on('host', () => this.st.panel())
      .on('region', r => { if (r && r !== this.st.region) this.st.setRegion(r); this.spawnOffset(); })
      .on('race', race => this.onRace(race))
      .on('ring', () => { if (this.g.mode === 'race') this.st.panel(); })
      .on('finish', m => { this.results = m.results; ui().toast(`${m.name} finished · ${fmt(m.time)}`, 'good'); this.st.panel(); })
      .on('tour', t => { if (t) this.startTour(t.id, true); })
      .on('form', on => { this.formOn = on; this.formTime = 0; this.ensureSlot(); ui().toast(on ? 'Formation on: fly the green box off the host\u2019s wing' : 'Formation off'); this.st.panel(); })
      .on('emote', (p, e) => ui().toast(`${p?.name || 'Someone'}: ${e}`))
      .on('close', () => { ui().toast('Disconnected from the room', 'bad'); this.race = null; this.st.panel(); });
    return n;
  }
  async join(code) {
    this.netError = '';
    const n = this.net ||= this.makeNet();
    try {
      const w = await n.connect(code, { ac: this.st.aircraft, region: this.st.region });
      this.page = 'online';
      if (w.region && w.region !== this.st.region) this.st.setRegion(w.region);
      this.formOn = !!w.form; this.ensureSlot();
      if (w.race && w.race.at > n.serverNow()) this.onRace(w.race);
      else if (w.tour) this.startTour(w.tour.id, true);
      this.lab.ui.toast(`Joined room ${n.code} · ${n.players.size + 1} pilot${n.players.size ? 's' : ''}`, 'good');
      try { const u = new URL(location.href); u.searchParams.set('room', n.code); history.replaceState(null, '', u); } catch { /* */ }
    } catch (e) { this.netError = e.message; }
    this.st.panel();
  }
  invite() {
    const u = new URL(location.href); u.searchParams.set('room', this.net.code); u.hash = 'flight';
    const text = `Fly with me in First Flight! Room ${this.net.code}: ${u}`;
    if (navigator.share) navigator.share({ title: 'First Flight', text, url: u.toString() }).catch(() => {});
    else { navigator.clipboard?.writeText(u.toString()).then(() => this.lab.ui.toast('Invite link copied: paste it to your friends', 'good'), () => prompt('Copy this invite link:', u.toString())); }
  }
  /** Spread pilots out so nobody starts inside someone else. */
  spawnOffset() {
    const n = this.net; if (!n?.connected) return;
    const ids = [n.you, ...n.players.keys()].sort(), i = ids.indexOf(n.you);
    const s = this.st.state, h = s.heading * Math.PI / 180, side = (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 60;
    s.x += Math.sin(h) * side; s.z += -Math.cos(h) * side; s.y += (i % 3) * 25;
  }
  onRace(race) {
    const st = this.st, g = this.g;
    this.endSim(); this.endTour(); this.free = false; this.results = null;
    if (race.region !== st.region) st.setRegion(race.region);
    this.race = race; this.net.race = race;
    g.start('race', race.course);
    this.spawnOffset();
    st.running = false; this.lastNext = 0; this.countdownShown = null;
    this.page = 'online';
    st.panel();
  }
  updateRace() {
    const n = this.net, g = this.g, st = this.st, race = this.race;
    if (!race || g.mode !== 'race') return;
    const left = (race.at - n.serverNow()) / 1000;
    if (left > 0) {
      st.running = false; g.time = 0;
      const sec = Math.ceil(left);
      if (sec !== this.countdownShown && sec <= 5) { this.countdownShown = sec; this.lab.ui.toast(`Race starts in ${sec}…`, 'good'); }
      st.status = `Online race · starts in ${left.toFixed(1)} s`;
      return;
    }
    if (this.countdownShown !== 0 && !g.done) { this.countdownShown = 0; st.running = true; st.startAudio?.(); this.lab.ui.toast('GO!', 'good'); st.panel(); }
    if (g.next !== this.lastNext) { this.lastNext = g.next; n.send({ t: 'ring', i: g.next - 1 }); }
    if (g.done && !this.finSent) {
      this.finSent = true;
      if (g.next >= g.rings.length) {
        n.send({ t: 'fin', time: +g.time.toFixed(2) });
        recordResult({ key: 'online:' + race.course, value: +g.time.toFixed(2), mode: 'online' });
        syncBoard();
      }
    }
    if (!g.done) this.finSent = false;
  }

  // formation: a green box off the host's right wing
  ensureSlot() {
    if (!this.slot) {
      const m = new THREE.Mesh(new THREE.TorusGeometry(9, 0.5, 6, 4), new THREE.MeshBasicMaterial({ color: 0x7ee081, transparent: true, opacity: 0.7, depthWrite: false }));
      m.rotation.z = Math.PI / 4; this.slot = new THREE.Group(); this.slot.add(m); this.st.root.add(this.slot);
    }
    this.slot.visible = false;
  }
  updateFormation(dt) {
    const n = this.net;
    if (!this.formOn || !n?.connected || n.isHost || !this.slot) { if (this.slot) this.slot.visible = false; return; }
    const lead = n.ghosts.get(n.host)?.state; if (!lead) return;
    const h = lead[3] * Math.PI / 180, me = [...n.players.keys(), n.you].sort().indexOf(n.you) + 1;
    const side = me % 2 ? 1 : -1, row = Math.ceil(me / 2);
    const fx = -Math.cos(h), fz = -Math.sin(h), rx = Math.sin(h), rz = -Math.cos(h);
    const pos = new THREE.Vector3(lead[0] - fx * 22 * row + rx * 22 * row * side, lead[1] - 3 * row, lead[2] - fz * 22 * row + rz * 22 * row * side);
    this.slot.visible = true; this.slot.position.copy(pos); this.slot.rotation.set(0, (90 - lead[3]) * Math.PI / 180, 0);
    const s = this.st.state, d = pos.distanceTo(new THREE.Vector3(s.x, s.y, s.z));
    const inSlot = d < 14 && this.st.running;
    this.slot.children[0].material.color.set(inSlot ? 0x7ee081 : 0xf2c46b);
    if (inSlot) this.formTime += dt;
    this.st.status = `Formation · ${inSlot ? 'in position' : Math.round(d) + ' m from your slot'} · ${this.formTime.toFixed(1)} s held`;
    this.st.statusFrac = Math.min(1, this.formTime / 60);
  }

  // ---------------------------------------------------------------- sharing
  async go2share() {
    const st = this.st, g = this.g, ui = this.lab.ui;
    const text = shareText(g.done && g.result ? `${g.result} in the ${g.ac.name}` : this.sim ? `Flying "${this.sim.title}"` : null);
    this.clip ||= new ClipRecorder(this.lab.renderer.domElement);
    if (this.clip.supported && !this.clip.running) this.clip.start();
    ui.setPanel({
      tag: 'Share', title: 'Share your flight',
      html: `<p>Post a photo or the last few seconds of flying. On phones the share sheet opens Instagram, TikTok, Messages and more.</p>${this.clip.supported ? '<p class="src">Clips: recording has started. Fly a few seconds, then press Clip.</p>' : ''}`,
      buttons: [
        { label: '📸  Photo', primary: true, onClick: async () => { const b = await new Promise(r => { this.lab.afterRender = async () => r(await snapshot(this.lab)); }); const how = await shareFile(b, 'first-flight.jpg', text); ui.toast(how === 'saved' ? 'Photo saved · caption copied' : how === 'shared' ? 'Shared!' : 'Cancelled'); } },
        ...(this.clip.supported ? [{ label: '🎬  Clip', onClick: async () => { ui.toast('Saving clip…'); const b = await this.clip.clip(); if (!b) return ui.toast('Fly a little first'); const how = await shareFile(b, 'first-flight.' + this.clip.ext, text); ui.toast(how === 'saved' ? 'Clip saved · caption copied' : how === 'shared' ? 'Shared!' : 'Cancelled'); } }] : []),
        { label: '𝕏  Post on X', onClick: () => window.open(xUrl(text), '_blank', 'noopener') },
        { label: 'f  Facebook', onClick: () => window.open(facebookUrl(), '_blank', 'noopener') },
        { label: '← Back', onClick: () => st.panel() },
      ],
    });
  }

  // ---------------------------------------------------------------- per frame
  update(dt) {
    const st = this.st, cam = this.lab.camera;
    this.net?.tick(dt, st.state, cam);
    if (this.wing) this.wing.update(dt, st.state, cam, Math.max(14, (this.g.ac.chase || 14) * 1.2));
    if (this.race) this.updateRace();
    this.full.update(dt);
    if (this.tour) this.updateTour();
    this.updateFormation(dt);
    // sims: score once when the challenge underneath finishes
    if (this.sim && this.g.done && !this.simScored) { this.simScored = true; this.simScore(); }
    if (!this.g.done) this.simScored = false;
  }
}

const REGIONS = st => st.constructor.REGIONS;
const REG = st => REGIONS(st)[st.region];
