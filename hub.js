// Aviation Careers & New-Hire Learning Hub + XR lab page + grouped navigation.
(function () {
  const $ = s => document.querySelector(s);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const L = k => HUB_LINKS[k];
  const ext = (k, label) => `<a href="${L(k)}" target="_blank" rel="noopener">${label} ↗</a>`;
  const img = (key, alt, cls = '') => `<img class="${cls}" src="${key === 'hub-wide' ? 'assets/showcase/terminal.webp' : 'assets/renders/' + key + '.jpg'}" alt="${esc(alt)}" loading="lazy" onerror="this.onerror=null;this.src='assets/renders/hub-hero.jpg'">`;

  // ---------------------------------------------------------------- local, rendered fallbacks for remote photos
  const TOPIC_RENDER = { training: 'cockpit', cockpit: 'cockpit', hangar: 'lab-hangar', terrain: 'region-alpine', navigation: 'region-highlands', cabin: 'flight-attendant', weather: 'region-highlands', canyon: 'region-canyon', maintenance: 'technician', ground: 'ramp-agent', coast: 'region-coast', islands: 'region-islands', highlands: 'region-highlands', twilight: 'region-twilight', engine: 'lab-engine', airframe: 'lab-walkaround', alpine: 'region-alpine' };
  const urlToKey = new Map(typeof mediaCards === 'object' ? Object.entries(mediaCards).map(([k, m]) => [m.url, k]) : []);
  document.addEventListener('error', e => {
    const t = e.target;
    if (t.tagName !== 'IMG' || t.dataset.fallback) return;
    const k = urlToKey.get(t.getAttribute('src'));
    if (!k) return;
    e.stopPropagation();
    t.dataset.fallback = '1';
    t.style.display = '';
    t.src = 'assets/renders/' + (TOPIC_RENDER[k] || 'hub-hero') + '.jpg';
    const fig = t.closest('figure');
    if (fig) { fig.classList.remove('image-unavailable'); const cap = fig.querySelector('figcaption'); if (cap) cap.textContent = 'Rendered in the First Flight 3D lab'; }
    const credit = t.parentElement?.querySelector('.hero-credit, .home-photo-credit'); if (credit) credit.textContent = 'Rendered in the First Flight 3D lab';
  }, true);

  // ---------------------------------------------------------------- state
  let hub;
  try { hub = JSON.parse(localStorage.getItem('ff-hub') || '{}'); } catch { hub = {}; }
  hub.stages ||= []; hub.videos ||= {}; hub.gap ||= {}; hub.tools ||= {}; hub.selector ||= {}; hub.agenda ||= [];
  const saveHub = () => { try { localStorage.setItem('ff-hub', JSON.stringify(hub)); } catch { /* storage blocked */ } };
  const xr = () => { try { return Object.assign({ fod: [], scenarios: [], cabin: [], walkaround: [], tools: [], missions: [] }, JSON.parse(localStorage.getItem('ff-xr-progress') || '{}')); } catch { return { fod: [], scenarios: [], cabin: [], walkaround: [], tools: [], missions: [] }; } };
  const saveXR = p => { try { localStorage.setItem('ff-xr-progress', JSON.stringify(p)); } catch { /* ignore */ } };
  window.addEventListener('message', e => { if (e.origin === location.origin && e.data?.type === 'ff-xr-progress' && page === 'sim') labProgress(); });

  // ---------------------------------------------------------------- navigation (grouped)
  const groups = [
    ['Start here', [['home', '◈', 'Welcome'], ['leaderboard', '♛', 'Leaderboard & ranks'], ['hub', '✦', 'Careers & new-hire hub']]],
    ['Careers & new hires', [['new', '→', 'I’m new to aviation'], ['experienced', '★', 'I have experience'], ['paths', '⇡', 'Career paths'], ['onboarding', '◷', 'First 90 days & Day 1'], ['tools', '▦', 'Practical tools'], ['scenarios', '?', 'Orientation scenarios'], ['learning', '▶', 'Videos & resources'], ['jobs', '⌕', 'Job search']]],
    ['XR training lab', [['sim', '◎', '3D & VR training lab'], ['ar', '⧉', 'AR aircraft explorer']]],
    ['Pilot academy', [['learn', '▤', 'Pilot handbook'], ['courses', '▤', 'Courses'], ['tutorials', '▷', 'Tutorials'], ['study', '◇', 'Study desk'], ['quiz', '◎', 'Knowledge check'], ['worlds', '◉', 'Flying environments'], ['hangars', '⌂', 'Hangar collection'], ['career', '◈', 'Pilot career prep'], ['encyclopedia', '▥', 'Encyclopedia'], ['resources', '▧', 'Resource library']]],
  ];
  const nav = $('nav');
  nav.innerHTML = groups.map(([label, items]) => `<p class="nav-label">${label}</p>` + items.map(([p, i, t]) => `<button data-page="${p}"><span class="ni">${i}</span>${t}</button>`).join('')).join('');
  nav.querySelectorAll('button').forEach(b => (b.onclick = () => { if (b.dataset.page === 'encyclopedia' && typeof encArticle !== 'undefined') encArticle = null; document.body.classList.remove('nav-open'); if (b.dataset.page === 'tools') return window.openTool(null); go(b.dataset.page); }));
  // First Flight logo mark: a gold jet climbing out of a navy badge with two contrails. Unique ids per copy so a
  // hidden copy (for example the old sidebar) never breaks the gradients of a visible one.
  let ffMarkN = 0;
  window.ffMark = (cls = 'ff-mark') => { const n = ++ffMarkN; return `<svg class="${cls}" viewBox="0 0 64 64" aria-hidden="true" focusable="false"><defs><linearGradient id="ffbg${n}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#1c3647"/><stop offset="1" stop-color="#0b1720"/></linearGradient><linearGradient id="ffau${n}" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#b3843c"/><stop offset=".55" stop-color="#e6c27f"/><stop offset="1" stop-color="#fff0c8"/></linearGradient><linearGradient id="fftr${n}" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#e6c27f" stop-opacity="0"/><stop offset="1" stop-color="#e6c27f" stop-opacity=".9"/></linearGradient></defs><rect x="2" y="2" width="60" height="60" rx="16" fill="url(#ffbg${n})"/><rect x="2.75" y="2.75" width="58.5" height="58.5" rx="15.3" fill="none" stroke="#e6c27f" stroke-opacity=".35" stroke-width="1.5"/><path d="M9 50 Q 26 44 37 30" fill="none" stroke="url(#fftr${n})" stroke-width="3" stroke-linecap="round"/><path d="M14 55 Q 30 50 41 37" fill="none" stroke="url(#fftr${n})" stroke-width="2" stroke-linecap="round" opacity=".6"/><g transform="translate(40 25) rotate(-40)"><path d="M17 0c0-1.3-1.2-2.1-3-2.1H5.6L-2.3-13.5h-3.6L-2-2.1h-7.8l-3.2-4.5h-2.7l1.9 6.6-1.9 6.6h2.7l3.2-4.5H-2L-5.9 13.5h3.6L5.6 2.1H14c1.8 0 3-.8 3-2.1z" fill="url(#ffau${n})"/></g></svg>`; };
  const brand = $('.brand'); if (brand) brand.innerHTML = ffMark() + '<span>FIRST FLIGHT<small>AVIATION CAREERS & TRAINING</small></span>';
  const label = $('.label'); if (label) label.remove();
  const bottom = $('.aside-bottom'); if (bottom) bottom.innerHTML = '<span class="badge">CAREERS · XR · ACADEMY</span><p>Explore aviation work.<br>Practice it safely in 3D and VR.</p><small>U.S.-focused learning framework</small>';
  const header = $('header');
  // One row of five destinations replaces the long sidebar. Careers and Academy pages get their own tab row.
  const SECTION = { careers: groups[1][1].map(x => x[0]).concat(['hub']), academy: groups[3][1].map(x => x[0]) };
  const sectionOf = p => SECTION.careers.includes(p) ? 'careers' : SECTION.academy.includes(p) ? 'academy' : p === 'leaderboard' ? 'leaderboard' : 'play';
  document.body.classList.add('ff-top');
  header.innerHTML = `<div class="tn-l"><button class="tn-brand" onclick="go('home')" aria-label="First Flight home">${ffMark()}<span class="tn-word"><b>FIRST FLIGHT</b><small>FLY · LEARN · EXPLORE</small></span></button>
<div class="tn" role="navigation" aria-label="Main"><button data-sec="play" onclick="go('home')">Play</button><button data-sec="online" onclick="ffOnline()">Fly online</button><button data-sec="leaderboard" onclick="go('leaderboard')">Leaderboard</button><button data-sec="careers" onclick="go('hub')">Careers</button><button data-sec="academy" onclick="go('learn')">Academy</button></div></div>
<div class="hdr-r"><span class="tn-rank" id="tnRank"></span><button class="btn hdr-fly" onclick="ffFly()">▶ Play free</button></div>
<div class="subnav" id="subnav" hidden></div>`;
  const pageTitles = Object.fromEntries(groups.flatMap(([, items]) => items.map(([p, , t]) => [p, t])));
  const setHeader = () => {
    const sec = sectionOf(page);
    header.querySelectorAll('.tn button').forEach(b => b.classList.toggle('on', b.dataset.sec === sec));
    const sub = $('#subnav'), list = sec === 'careers' ? [['hub', 'Overview'], ...groups[1][1].map(([p, , t]) => [p, t])] : sec === 'academy' ? groups[3][1].map(([p, , t]) => [p, t]) : null;
    sub.hidden = !list;
    if (list) { sub.innerHTML = list.map(([p, t]) => `<button class="${p === page ? 'on' : ''}" onclick="go('${p}')">${esc(t)}</button>`).join(''); sub.querySelector('.on')?.scrollIntoView?.({ block: 'nearest', inline: 'center' }); }
    try { const pp = JSON.parse(localStorage.getItem('ff-pilot') || 'null'); const r = $('#tnRank'); if (pp && r) r.textContent = `${pp.callsign} · ${(pp.xp | 0).toLocaleString()} XP`; } catch { /* ignore */ }
    document.title = page === 'home' ? 'First Flight | Fly free in your browser and VR' : `${pageTitles[page] || 'First Flight'} | First Flight`;
  };
  addEventListener('scroll', () => document.body.classList.toggle('scrolled', scrollY > 8), { passive: true });
  $('footer').innerHTML = `<div class="ft-top">
  <div class="ft-brand"><b class="ft-logo">${ffMark()}FIRST FLIGHT</b><p>Aviation careers, new-hire learning and a 3D & VR flight game, free in your browser.</p><button class="btn hdr-fly" onclick="ffFly()">▶ Fly now</button></div>
  <nav class="ft-col" aria-label="Play"><h4>Play</h4><button onclick="ffFly()">Free flight</button><button onclick="ffOnline()">Fly online</button><button onclick="ffCampaign()">Campaign</button><button onclick="go('leaderboard')">Leaderboard & ranks</button><button onclick="go('sim')">3D & VR lab</button><button onclick="go('ar')">AR aircraft explorer</button></nav>
  <nav class="ft-col" aria-label="Careers"><h4>Careers</h4><button onclick="go('new')">New to aviation</button><button onclick="go('paths')">Career paths</button><button onclick="go('onboarding')">First 90 days</button><button onclick="go('jobs')">Job search</button></nav>
  <nav class="ft-col" aria-label="Academy"><h4>Academy</h4><button onclick="go('learn')">Pilot handbook</button><button onclick="go('courses')">Courses</button><button onclick="go('quiz')">Knowledge check</button><button onclick="go('encyclopedia')">Encyclopedia</button></nav>
  <div class="ft-col"><h4>Follow</h4><div class="ft-social" id="ftSocial"></div></div>
  <div class="ft-col"><h4>Plays on</h4><ul class="ft-plat"><li>Desktop browsers</li><li>Phones & tablets</li><li>WebXR VR & AR headsets</li><li>Phone VR viewers</li><li>Smart glasses</li><li>Xbox, PlayStation & Switch pads</li><li>Flight sticks, yokes & pedals</li></ul></div>
</div>
<div class="ft-legal"><p>Educational exploration only. This hub does not issue certificates, airport access, employment qualifications or flight-training credit. Employer training, airport access requirements and task-specific authorization determine when someone can work independently. Simplified simulations; real aircraft fly very differently, so learn real procedures from your employer, airline or instructor and the approved documentation.</p><p class="ft-credit">© First Flight · 3D lab lighting uses CC0 HDR imagery from Poly Haven · Built with three.js and WebXR</p></div>`;

  {
    const S = typeof HUB_SOCIAL === 'object' ? HUB_SOCIAL : {}, names = { instagram: 'Instagram', tiktok: 'TikTok', youtube: 'YouTube', x: 'X', facebook: 'Facebook', linkedin: 'LinkedIn' };
    const links = Object.entries(S).filter(([, u]) => /^https:\/\//.test(u || '')).map(([k, u]) => `<a href="${esc(u)}" target="_blank" rel="noopener me">${names[k] || esc(k)}</a>`);
    const el = $('#ftSocial'); if (el) { if (links.length) el.innerHTML = links.join(''); else el.closest('.ft-col').remove(); }
  }

  // ---------------------------------------------------------------- shared bits
  const hubProgress = () => {
    const p = xr();
    const toolRecords = Object.values(hub.tools).reduce((s, r) => s + (r?.length || 0), 0);
    return {
      stages: hub.stages.length, videos: Object.values(hub.videos).filter(v => v.done).length,
      scenarios: HUB_SCENARIOS.filter(s => p.scenarios.includes(s.id)).length, toolRecords,
      xrTasks: p.fod.length + p.scenarios.length + p.cabin.length + p.walkaround.length + p.tools.length + p.missions.length,
    };
  };
  const crumbs = (items) => `<div class="crumbs">${items.map(([p, t]) => p ? `<button class="text-btn" onclick="go('${p}')">${t}</button>` : `<span>${t}</span>`).join(' <i>/</i> ')}</div>`;
  const xrButton = (key, label = 'Practice in 3D') => `<button class="btn xr-btn" onclick="openLab3D('${key}')">◎ ${label}</button>`;
  window.openLab3D = (key) => { try { localStorage.setItem('academy-launch', key); } catch { /* ignore */ } go('sim'); };

  // ---------------------------------------------------------------- SHOWCASE DATA (mirrors xr/stations/flightgame.js)
  const FLEET = [
    ['trainer', 'Trainer', 'Piston single', 160, 28, 'Forgiving four-seat trainer from the training missions.'],
    ['aerobat', 'Aerobatic', 'Piston single', 230, 72, 'Light, fast and responsive, with a display smoke system.'],
    ['bush', 'Bush plane', 'STOL single', 130, 24, 'Slow and steady with a huge climb rate for short strips.'],
    ['ultralight', 'Ultralight', 'Pusher', 65, 30, 'Low and slow with a huge view. Made for sightseeing.'],
    ['biplane', 'Stunt biplane', 'Aerobatic', 180, 150, 'Tiny, twitchy and rolls almost instantly. Smoke on!'],
    ['classic', 'Classic airliner', 'Twin radial', 220, 20, 'A 1930s-style taildragger airliner. Slow and charming.'],
    ['warbird', 'Warbird', 'Vintage fighter', 360, 85, 'A 1940s single-engine fighter. Fast, agile and loud.'],
    ['cargo', 'Cargo hauler', 'Four turboprops', 330, 18, 'Rugged military-style transport, happy down low.'],
    ['bizjet', 'Business jet', 'Twin jet', 470, 30, 'Quick twin jet. Plan your turns early.'],
    ['airliner', 'Airliner', 'Twin jet', 490, 15, 'The First Flight twin-jet airliner. Fly it like a pro.'],
    ['jumbo', 'Jumbo 4-jet', 'Wide-body', 500, 12, 'Four engines, an upper deck and a lot of momentum.'],
    ['fighter', 'Strike fighter', 'Supersonic jet', 650, 160, 'Huge roll rate, afterburners and blistering speed.'],
    ['interceptor', 'Interceptor', 'Twin-tail jet', 680, 175, 'Sleek single-seat fighter. The fastest thing in the hangar.'],
    ['interceptor-desert', 'Interceptor (desert)', 'Twin-tail jet', 680, 175, 'The interceptor in a sand-and-brown desert scheme.'],
    ['stealth', 'Stealth bomber', 'Flying wing', 480, 22, 'A huge flying wing: smooth, stately and slow to roll.'],
    ['peregrine', 'Peregrine', 'Generated jet', 681, 170, 'Built by the jet generator: swept wings, twin canted fins, forest camo.'],
    ['shrike', 'Shrike', 'Generated jet', 663, 140, 'A generated night-grey delta with canards and a single tall fin.'],
    ['kestrel', 'Kestrel', 'Generated jet', 659, 170, 'A generated forward-swept jet with canards, in sea blue.'],
    ['mystery', 'Mystery jet', 'New every flight', 600, 160, 'Rolls a brand-new jet fighter design every time you pick it.'],
  ];
  const WORLDS = [
    ['alpine', 'Alpine Lakes', 'Glacier lakes and a valley airfield'], ['coast', 'Pacific Coast', 'Cliffs, beaches and surf'],
    ['canyon', 'Red Rock Canyon', 'Layered mesas and a low-level dash'], ['islands', 'Emerald Islands', 'Island hopping over clear water'],
    ['highlands', 'Northern Highlands', 'Moorland ridges at golden hour'], ['twilight', 'Blue Hour Valley', 'Runway lights at dusk'],
    ['desert', 'Golden Dunes', 'Endless dunes at sunrise'], ['volcano', 'Volcano Bay', 'A cone island in a tropical bay'],
    ['arctic', 'Glacier Fjords', 'Ice walls and deep fjords'], ['metro', 'Harbor City', 'Skyscrapers at sunset'],
    ['night', 'City Lights', 'A city glowing after dark'], ['himalaya', 'Roof of the World', 'An 8,800 m summit above the clouds', 'NEW'],
    ['bay', 'Golden Bay', 'A red suspension bridge over the strait', 'NEW'],
  ];
  const CAMPAIGN_LIST = ['First solo circuit', 'Valley explorer', 'Island hopper', 'Canyon dash', 'Desert star hunt', 'Volcano loop', 'Fjord freighter', 'Golden Bay arrival', 'City lights', 'Roof of the World', 'Harbor express', 'Final check ride'];
  // Hero reel: real in-engine flight footage (tools/hero-clips.mjs), each with a still poster.
  const SLIDES = [
    ['bay', 'Golden Bay', 'Jumbo 4-jet · banking toward the red suspension bridge'],
    ['himalaya', 'Roof of the World', 'Interceptor · threading the peaks below an 8,800 m summit'],
    ['canyon', 'Red Rock Canyon', 'Warbird · the low-level canyon dash'],
    ['arctic', 'Glacier Fjords', 'Stealth bomber · high over the ice fields'],
    ['alpine', 'Alpine Lakes', 'Trainer · cruising the alpine valley'],
  ];
  const still = k => `assets/showcase/key-${k}.webp`;
  const readJSON = k => { try { return JSON.parse(localStorage.getItem(k) || '{}') || {}; } catch { return {}; } };
  const launch = mode => { location.href = `${window.FF_LAB || 'lab.html'}${mode ? '?mode=' + mode : ''}#flight`; };
  window.ffFly = (ac, world, mode) => {
    try { if (ac) localStorage.setItem('ff-sky-aircraft', ac); if (world) localStorage.setItem('flight-world', world); } catch { /* storage blocked */ }
    launch(mode || '');
  };
  window.ffOnline = () => launch('online');
  window.ffCampaign = () => launch('campaign');
  let slideTimer = 0;
  window.ffSlide = (i, user) => {
    const hero = document.querySelector('.sp-hero'); if (!hero) return clearInterval(slideTimer);
    const n = SLIDES.length; i = (i + n) % n; hero.dataset.slide = i;
    const reel = hero.querySelector('.ff-reel');
    reel.pause(); reel.hidden = true;
    hero.querySelector('.ff-watch').textContent = '▶ Watch gameplay';
    hero.querySelectorAll('.sp-slide').forEach((s,j) => s.classList.toggle('on', j === i));
    hero.querySelectorAll('.sp-thumb').forEach((s, j) => { s.classList.toggle('on', j === i); s.setAttribute('aria-pressed', j === i); });
    const strip = hero.querySelector('.sp-thumbs'), active = strip.querySelector('.on');
    if (strip.scrollWidth > strip.clientWidth) {
      strip.scrollLeft += active.getBoundingClientRect().left - strip.getBoundingClientRect().left - (strip.clientWidth - active.offsetWidth) / 2;
    }
    const cap = hero.querySelector('.sp-caption'); if (cap) cap.textContent = SLIDES[i][2];
    if (user) clearInterval(slideTimer);
  };
  const bar = (v, max) => `<i style="--v:${Math.round(Math.min(1, v / max) * 100)}%"></i>`;
  const ring = (v, max) => `<svg class="ring" viewBox="0 0 44 44" aria-hidden="true"><circle cx="22" cy="22" r="18"/><circle cx="22" cy="22" r="18" style="stroke-dasharray:${(Math.min(1, v / (max || 1)) * 113.1).toFixed(1)} 113.1"/></svg>`;

  // ---------------------------------------------------------------- WELCOME (home) · store-page layout
  const MODES = [
    ['full', '🛫', 'Full flights', 'Take off, cruise past landmarks, land. Pick the time of day and the weather.', 'key-alpine'],
    ['free', '✈', 'Free flight', 'No rings, no clock. Pick a plane and a world and just fly.', 'key-himalaya'],
    ['online', '🏁', 'Race online', 'Live ring races against other pilots. Quick match or a private room.', 'key-canyon'],
    ['online', '🤝', 'Fly together', 'Bring friends with a room code. Formation flying, shared tours, an AI wingman.', 'key-bay'],
    ['sims', '🎓', 'Flight sims', 'Engine failure, crosswind, night and low-visibility landings, mountain turbulence.', 'key-arctic'],
    ['tours', '🗺', 'Scenic tours', 'Guided flights past bridges, volcanoes and an 8,800 m summit.', 'key-himalaya'],
  ];
  home = function () {
    const camp = readJSON('ff-sky-campaign');
    const flown = Object.keys(camp).length;
    let lastAc = 'trainer'; try { lastAc = localStorage.getItem('ff-sky-aircraft') || 'trainer'; } catch { /* ignore */ }
    clearInterval(slideTimer);
    const motion = !matchMedia('(prefers-reduced-motion: reduce)').matches && !navigator.connection?.saveData;
    $('#view').innerHTML = `
<section class="sp-hero hx" data-slide="0" aria-label="First Flight">
  <div class="sp-slides">${SLIDES.map(([k, , alt], i) => `<img class="sp-slide${i ? '' : ' on'}" src="${still(k)}" alt="${esc(alt)}" ${i ? 'loading="lazy"' : 'fetchpriority="high"'}>`).join('')}
    <video class="ff-reel" ${motion ? 'autoplay' : ''} muted playsinline loop aria-hidden="true"></video></div>
  <div class="sp-clouds" aria-hidden="true"><i></i><i></i><i></i></div>
  <div class="sp-shade"></div>
  <div class="sp-grain" aria-hidden="true"></div>
  <div class="hx-copy">
    <span class="sp-kicker"><b>NEW</b> Full flights · weather &amp; time of day · mixed reality Sky Table</span>
    <h1>First Flight</h1>
    <p class="sp-tag">Fly 19 aircraft over 13 worlds. Race your friends, hold formation, or bring a jumbo down at Golden Bay. Free in your browser and in VR.</p>
    <div class="sp-cta"><button class="btn sp-play big" onclick="ffFly()">▶ Play free</button><button class="btn sp-ghost big" onclick="ffOnline()">🌐 Fly with friends</button></div>
  </div>
  <div class="hx-dots" role="tablist" aria-label="Gameplay scenes">${SLIDES.map(([, t], i) => `<button class="${i ? '' : 'on'}" aria-label="${esc(t)}" onclick="ffSlide(${i},1)"></button>`).join('')}<span class="sp-caption">${esc(SLIDES[0][2])}</span></div>
</section>

<section class="hx-modes" aria-label="Ways to fly">
  ${MODES.map(([m, i, t, d, im]) => `<button class="hx-mode" onclick="ffFly(null,null,'${m}')"><img src="${still(im.replace('key-', ''))}" alt="" loading="lazy"><span><em>${i}</em><b>${t}</b><small>${d}</small></span></button>`).join('')}
</section>

<section class="sp-shelf" aria-label="Hangar">
  <div class="sp-head"><h2 class="sp-h2">The hangar <span>19 aircraft</span></h2><span class="eyebrow">TAP ONE TO FLY IT</span></div>
  <div class="sp-row">${FLEET.map(([k, n, c, v, r, d]) => `<button class="ac-card${k === lastAc ? ' last' : ''}" onclick="ffFly('${k}')"><img width="640" height="360" loading="lazy" decoding="async" src="assets/fleet/${k}.webp" alt="${esc(n)} promotional artwork" onerror="this.onerror=null;this.src='assets/renders/ac-${k}.jpg'"><span class="ac-body"><em>${c}</em><b>${n}</b><span class="ac-stats"><label>Speed${bar(v, 680)}</label><label>Agility${bar(r, 175)}</label></span></span>${k === lastAc ? '<span class="ac-flag">Last flown</span>' : ''}</button>`).join('')}</div>
</section>

<section class="sp-shelf" aria-label="Locations">
  <div class="sp-head"><h2 class="sp-h2">Destinations <span>13 worlds</span></h2><span class="eyebrow">TAP ONE TO FLY THERE</span></div>
  <div class="sp-worlds hx-worlds">${WORLDS.map(([k, n, d, tag]) => `<button class="world" onclick="ffFly(null,'${k}')"><img loading="lazy" src="assets/showcase/${k === 'arctic' ? 'key-arctic' : k}.webp" alt="" onerror="this.onerror=null;this.src='assets/renders/region-${k}.jpg'"><span><b>${n}</b><small>${d}</small></span>${tag ? `<em>${tag}</em>` : ''}</button>`).join('')}</div>
</section>

<section class="hx-split">
  <div class="sp-campaign hx-camp"><div class="sp-camp-copy"><span class="eyebrow">CAMPAIGN</span><h2>Twelve missions. Thirty-six stars.</h2><p>From a first solo circuit to a jumbo arrival at Golden Bay. Each mission unlocks the next.</p><button class="btn sp-play" onclick="ffCampaign()">▶ ${flown ? 'Continue' : 'Start'} the campaign</button></div></div>
  <div class="hx-board"><div class="sp-head"><h2 class="sp-h2">Top pilots</h2><button class="text-btn" onclick="go('leaderboard')">Full leaderboard →</button></div><ol id="hxTop"><li class="lb-wait">Loading…</li></ol></div>
</section>

<section class="hx-more" aria-label="Beyond the cockpit">
  <button onclick="go('hub')">${img('ramp-agent', '')}<span><em>CAREERS</em><b>Plan an aviation career</b><small>Entry-level roles, experienced paths, a 90-day plan and job search.</small></span></button>
  <button onclick="go('sim')">${img('lab-hangar', '')}<span><em>3D & VR LAB</em><b>Practice the job</b><small>Walk the ramp, check the cabin, open an engine in the hangar.</small></span></button>
  <button onclick="go('learn')">${img('cockpit', '')}<span><em>ACADEMY</em><b>Ground school</b><small>Handbook, courses, flashcards and an aviation encyclopedia.</small></span></button>
</section>`;
    const hero = document.querySelector('.sp-hero');
    const reel = hero.querySelector('.ff-reel');
    const playReel = i => {
      if (!motion) return;
      const k = SLIDES[i][0];
      reel.innerHTML = ['webm', 'mp4'].map(ext => `<source src="assets/video/hero-${k}.${ext}" type="video/${ext}">`).join('');
      reel.load(); reel.hidden = false;
      reel.play().then(() => hero.classList.add('playing')).catch(() => { reel.hidden = true; });
    };
    window.ffSlide = (i, user) => {
      if (!hero.isConnected) return clearInterval(slideTimer);
      const n = SLIDES.length; i = (i + n) % n; hero.dataset.slide = i;
      hero.querySelectorAll('.sp-slide').forEach((s, j) => s.classList.toggle('on', j === i));
      hero.querySelectorAll('.hx-dots button').forEach((s, j) => s.classList.toggle('on', j === i));
      hero.querySelector('.sp-caption').textContent = SLIDES[i][2];
      hero.classList.remove('playing'); playReel(i);
      if (user) { clearInterval(slideTimer); slideTimer = setInterval(next, 9000); }
    };
    const next = () => { if (!hero.isConnected) return clearInterval(slideTimer); if (!document.hidden) ffSlide(+hero.dataset.slide + 1); };
    playReel(0);
    if (motion) slideTimer = setInterval(next, 9000);
    // top five global pilots
    Promise.all([import('./xr/leaderboard.js')]).then(async ([L]) => {
      const b = await L.sync(); const rows = await b.top('xp', 5);
      const el = document.getElementById('hxTop'); if (!el) return;
      el.innerHTML = rows.length ? rows.map(r => `<li class="${r.you ? 'you' : ''}"><b>${esc(r.callsign)}</b>${r.bot ? ' <em>AI</em>' : ''}<span>${(r.value | 0).toLocaleString()} XP</span></li>`).join('') : '<li class="lb-wait">Be the first on the board!</li>';
    }).catch(() => { const el = document.getElementById('hxTop'); if (el) el.innerHTML = '<li class="lb-wait">The board is offline right now.</li>'; });
  };

  // ---------------------------------------------------------------- HUB HOME
  function hubPage() {
    const p = hubProgress();
    $('#view').innerHTML = `
<section class="career-hero hub-hero">
  <div><span class="eyebrow">AVIATION CAREERS & NEW-HIRE LEARNING HUB</span><h1>Choose where you’re starting from.</h1><p>Two paths, one goal: reach your first authorized task safely, and keep growing after it. This is a U.S.-focused framework. Employer training, airport access requirements and task-specific authorization determine when someone can work independently.</p>
  <div class="row"><button class="btn gold" onclick="go('new')">I’m new to aviation →</button><button class="btn ghost" onclick="go('experienced')">I have aviation experience →</button></div></div>
  ${img('hub-wide', 'An airliner at the gate at sunrise')}
</section>
<div class="hub-grid">
  ${[
    ['paths', 'Career paths', `${HUB_ENTRY_ROLES.length} entry-level and ${HUB_SPECIALIST_ROLES.length} experienced roles with learning priorities and advancement.`, 'cargo'],
    ['onboarding', 'First 90 days & Day 1', `From application to day 90 · ${p.stages} of ${HUB_STAGES.length} stages done · full first-day agenda.`, 'gate-agent'],
    ['tools', 'Practical tools', `Career selector, application tracker, training passport and four more · ${p.toolRecords} records saved.`, 'technician'],
    ['scenarios', 'Orientation scenarios', `${p.scenarios} of ${HUB_SCENARIOS.length} complete · practice each one again inside the 3D lab.`, 'safety'],
    ['learning', 'Videos & resources', `${p.videos} of ${HUB_VIDEOS.length} activities done · FAA, IATA, OSHA and NATA resources.`, 'flight-attendant'],
    ['jobs', 'Job search', 'Employer career portals and a reminder of what to check before you apply.', 'station-manager'],
    ['mx', 'Aviation maintenance', 'Maintenance careers, the A&P pathway, shop-skill tutorials and technician calculators.', 'mx-walkaround'],
  ].map(([pg, t, d, im]) => `<button class="hub-tile" onclick="go('${pg}')">${img(im, t)}<span><b>${t}</b><small>${d}</small></span></button>`).join('')}
</div>
<div class="note"><strong>How authorization works</strong><p>Use four clear learning statuses: <b>Not started → Learning → Supervised practice → Authorized for the specified task.</b> Course completion and operational authorization are recorded separately. Videos support learning; they don’t replace employer-required instruction or practical qualification.</p></div>`;
  }

  // ---------------------------------------------------------------- NEW TO AVIATION
  function newPage() {
    const done = new Set(hub.stages);
    $('#view').innerHTML = `${crumbs([['hub', 'Hub'], [null, 'I’m new to aviation']])}
<section class="path-hero">${img('ramp-walk', 'Walking the ramp toward an airliner')}<div><span class="eyebrow">PATH 01 · NEW TO AVIATION</span><h1>Your first aviation job starts on the ground.</h1><p>Most airport and airline careers start with an entry-level role, a structured orientation and a period of supervised practice. Follow these five steps.</p></div></section>
<ol class="steps">
  <li><span>1</span><div><h3>Compare entry-level roles</h3><p>Ramp, cargo, cabin appearance, flight attendant, apprentice technician and ticket/gate roles. Look at schedules, physical demands and qualifications.</p><button class="btn" onclick="go('paths')">Explore career paths</button> <button class="btn secondary" onclick="openTool('selector')">Use the career selector</button></div></li>
  <li><span>2</span><div><h3>Prepare your applications</h3><p>Tailor your résumé and prepare examples of teamwork, reliability, customer service and following procedures.</p><button class="btn" onclick="openTool('tracker')">Open the application tracker</button> <button class="btn secondary" onclick="go('jobs')">Job-search links</button></div></li>
  <li><span>3</span><div><h3>Know what preboarding and Day 1 look like</h3><p>Documents and screening, arrival instructions, a mentor contact, then a full orientation day.</p><button class="btn" onclick="go('onboarding')">See the 90-day path & Day-1 agenda</button></div></li>
  <li><span>4</span><div><h3>Practice safety thinking</h3><p>Six orientation scenarios cover FOD, equipment limits, damaged cargo, unlabeled chemicals, unclear instructions and station transfers.</p><button class="btn" onclick="go('scenarios')">Try the scenarios</button> ${xrButton('ramp', 'Walk the ramp in 3D')}</div></li>
  <li><span>5</span><div><h3>Watch, then do an activity</h3><p>Pair each official video with a short activity and keep notes for your first conversations with a trainer.</p><button class="btn" onclick="go('learning')">Videos & resources</button></div></li>
</ol>
<div class="two-col">
  <div class="note"><strong>Flight attendants</strong><p>${esc(HUB_ENTRY_ROLES.find(r => r.id === 'fa').note)} ${ext('deltaFA', 'Delta flight attendant careers')}</p></div>
  <div class="note"><strong>Maintenance apprentices</strong><p>${esc(HUB_ENTRY_ROLES.find(r => r.id === 'apprentice').note)} ${ext('mechanicExp', 'FAA experience requirements')}</p></div>
</div>
<p class="muted small">Progress: ${done.size} of ${HUB_STAGES.length} new-hire stages marked complete.</p>`;
  }

  // ---------------------------------------------------------------- EXPERIENCED
  function experiencedPage() {
    const gapDone = HUB_GAP.filter(g => hub.gap[g.id]?.done).length;
    $('#view').innerHTML = `${crumbs([['hub', 'Hub'], [null, 'I have aviation experience']])}
<section class="path-hero dark">${img('ramp-supervisor', 'Overview of a stand during a turnaround')}<div><span class="eyebrow">PATH 02 · EXPERIENCED</span><h1>Bring your experience. Verify it locally.</h1><p>Prior experience can inform your training plan; it does not automatically transfer local permissions. Start with a focused gap assessment, then plan your next role.</p></div></section>
<div class="section-head"><h2>Experienced-hire gap assessment</h2><span class="eyebrow muted">${gapDone} OF ${HUB_GAP.length} REVIEWED</span></div>
<div class="gap-list">${HUB_GAP.map(g => `<div class="gap-item ${hub.gap[g.id]?.done ? 'done' : ''}"><label><input type="checkbox" ${hub.gap[g.id]?.done ? 'checked' : ''} onchange="hubGap('${g.id}',this.checked)"> ${esc(g.text)}</label><textarea placeholder="Notes: evidence, who verified it, what still needs assessment" oninput="hubGapNote('${g.id}',this.value)">${esc(hub.gap[g.id]?.notes || '')}</textarea></div>`).join('')}</div>
<div class="row"><button class="btn" onclick="printSection('.gap-list','Experienced-hire gap assessment')">Print assessment</button><button class="btn secondary" onclick="openTool('competency')">Open the competency checklist</button>${xrButton('ramp', 'Scenario: new station, new rules')}</div>
<div class="section-head"><h2>Experienced and specialist career paths</h2><span class="eyebrow muted">DEVELOPMENT ROUTES, NOT AUTOMATIC PROMOTIONS</span></div>
<div class="role-grid">${HUB_SPECIALIST_ROLES.map(r => `<article class="card role-card">${img(r.img, r.title)}<div><h3>${esc(r.title)}</h3><p>${esc(r.does)}</p><p class="focus"><b>Development focus:</b> ${esc(r.focus)}</p>${r.link ? `<p class="small">${ext(r.link, r.link === 'bls' ? 'BLS career guide' : r.link === 'dispatch' ? 'FAA dispatcher course directory (PDF)' : 'FAA Safety Management Systems')}</p>` : ''}</div></article>`).join('')}</div>
<div class="note"><strong>Technical and dispatch requirements</strong><p>For technical career requirements, use the ${ext('bls', 'BLS aircraft and avionics career guide')}. For dispatch, use the ${ext('dispatch', 'FAA dispatcher certification course directory')}.</p></div>`;
  }
  window.hubGap = (id, v) => { hub.gap[id] = Object.assign(hub.gap[id] || {}, { done: v }); saveHub(); experiencedPage(); };
  window.hubGapNote = (id, v) => { hub.gap[id] = Object.assign(hub.gap[id] || {}, { notes: v }); saveHub(); };

  // ---------------------------------------------------------------- CAREER PATHS
  let pathTab = 'entry', pathFilter = 'all';
  function pathsPage() {
    const roles = HUB_ENTRY_ROLES.filter(r => pathFilter === 'all' || r.prefs.includes(pathFilter));
    $('#view').innerHTML = `${crumbs([['hub', 'Hub'], [null, 'Career paths']])}
<h1>Aviation career paths</h1><p class="muted">What each role does, what you learn first, and where it can lead. Requirements vary by employer and posting.</p>
<div class="career-tabs"><button class="${pathTab === 'entry' ? 'active' : ''}" onclick="hubPathTab('entry')">Entry-level careers</button><button class="${pathTab === 'spec' ? 'active' : ''}" onclick="hubPathTab('spec')">Experienced & specialist paths</button></div>
${pathTab === 'entry' ? `
<div class="row filters"><span class="muted small">Preferred work:</span>${[['all', 'All'], ...HUB_SELECTOR.work].map(([k, t]) => `<button class="chip ${pathFilter === k ? 'on' : ''}" onclick="hubPathFilter('${k}')">${t}</button>`).join('')}</div>
<div class="role-grid entry">${roles.map(r => `<article class="card role-card big">${img(r.img, r.title)}<div><span class="num">ENTRY LEVEL</span><h3>${esc(r.title)}</h3><p>${esc(r.does)}</p><h4>Initial learning priorities</h4><ul class="tags">${r.learn.map(l => `<li>${esc(l)}</li>`).join('')}</ul><h4>Possible advancement</h4><div class="ladder">${r.ladder.map(s => `<span>${esc(s)}</span>`).join('<i>→</i>')}</div>${r.note ? `<p class="small note-inline">${esc(r.note)} ${ext(r.noteLink, 'Source')}</p>` : ''}<div class="row">${xrButton(r.xr, r.xr === 'ramp' ? 'Practice on the ramp' : r.xr === 'cabin' ? 'Practice in the cabin' : 'Practice in the hangar')}</div></div></article>`).join('')}</div>
<p class="small muted">Delta explicitly identifies ramp, cargo, cabin experience and ticket/gate positions as entry-level opportunities. Requirements vary by posting. ${ext('deltaACS', 'Delta Airport Customer Service & Cargo')}</p>` : `
<div class="role-grid">${HUB_SPECIALIST_ROLES.map(r => `<article class="card role-card">${img(r.img, r.title)}<div><h3>${esc(r.title)}</h3><p>${esc(r.does)}</p><p class="focus"><b>Development focus:</b> ${esc(r.focus)}</p></div></article>`).join('')}</div>
<div class="note"><p>These are potential development routes, not automatic promotions. For technical requirements use the ${ext('bls', 'BLS career guide')}; for dispatch, the ${ext('dispatch', 'FAA dispatcher course directory')}.</p></div>`}`;
  }
  window.hubPathTab = t => { pathTab = t; pathsPage(); };
  window.hubPathFilter = f => { pathFilter = f; pathsPage(); };

  // ---------------------------------------------------------------- ONBOARDING
  function onboardingPage() {
    const done = new Set(hub.stages);
    $('#view').innerHTML = `${crumbs([['hub', 'Hub'], [null, 'First 90 days & Day 1']])}
<h1>New-hire path: application through the first 90 days</h1>
<p class="muted">The timing below is a proposed onboarding structure. Flight attendant, maintenance and other regulated training programs follow their own required schedules.</p>
<div class="timeline">${HUB_STAGES.map((s, i) => `<div class="tl-item ${done.has(s.id) ? 'done' : ''}"><div class="tl-dot">${done.has(s.id) ? '✓' : i + 1}</div><div class="tl-body"><span class="eyebrow muted">${esc(s.when)}</span><h3>${esc(s.stage)}</h3><p>${esc(s.act)}</p><p class="evidence"><b>Completion evidence:</b> ${esc(s.evidence)}</p><div class="row"><button class="btn ${done.has(s.id) ? 'secondary' : ''}" onclick="hubStage('${s.id}')">${done.has(s.id) ? 'Completed ✓' : 'Mark complete'}</button>${s.tool ? `<button class="text-btn" onclick="openTool('${s.tool}')">Open ${esc((HUB_TOOLS[s.tool] || { title: 'Career selector' }).title)} →</button>` : ''}${s.link ? `<button class="text-btn" onclick="document.getElementById('day1').scrollIntoView({behavior:'smooth'})">See the Day-1 agenda ↓</button>` : ''}</div></div></div>`).join('')}</div>
<div class="section-head" id="day1"><h2>First-day orientation agenda</h2><span class="eyebrow muted">TICK SESSIONS AS YOU GO</span></div>
<table class="agenda"><thead><tr><th>Time</th><th>Session</th><th>Outcome</th><th></th></tr></thead><tbody>${HUB_AGENDA.map(([t, s, o], i) => `<tr class="${s === 'Break' ? 'brk' : ''} ${hub.agenda.includes(i) ? 'done' : ''}"><td>${t}</td><td><b>${s}</b></td><td>${o}</td><td>${s === 'Break' ? '' : `<input type="checkbox" aria-label="Session complete" ${hub.agenda.includes(i) ? 'checked' : ''} onchange="hubAgenda(${i},this.checked)">`}</td></tr>`).join('')}</tbody></table>
<div class="row"><button class="btn" onclick="printSection('.agenda','First-day orientation agenda')">Print agenda</button><button class="btn secondary" onclick="hubAgendaCopy()">Copy as text</button></div>
<div class="note"><strong>For employers</strong><p>Before using this agenda, insert your emergency contacts, local procedures, approved training materials and designated trainers.</p></div>`;
  }
  window.hubStage = id => { const i = hub.stages.indexOf(id); if (i < 0) hub.stages.push(id); else hub.stages.splice(i, 1); saveHub(); onboardingPage(); };
  window.hubAgenda = (i, v) => { hub.agenda = hub.agenda.filter(x => x !== i); if (v) hub.agenda.push(i); saveHub(); };
  window.hubAgendaCopy = () => { const t = HUB_AGENDA.map(a => a.join(' · ')).join('\n'); navigator.clipboard?.writeText('First-day orientation agenda\n' + t).then(() => flash('Agenda copied'), () => flash('Copy is not available here')); };

  // ---------------------------------------------------------------- LEARNING
  function learningPage() {
    $('#view').innerHTML = `${crumbs([['hub', 'Hub'], [null, 'Videos & resources']])}
<h1>Videos and learning resources</h1><p class="muted">Pair each resource with a short activity. Videos support learning; they do not replace employer-required instruction or practical qualification.</p>
<div class="video-list">${HUB_VIDEOS.map(v => { const s = hub.videos[v.id] || {}; return `<article class="card video-card ${s.done ? 'done' : ''}"><div class="vc-head"><span class="play">▶</span><div><h3>${esc(v.title)}</h3><p class="small muted">Best for: ${esc(v.audience)}</p></div></div><p><b>Activity:</b> ${esc(v.activity)}</p><textarea placeholder="Your notes for this activity" oninput="hubVideoNote('${v.id}',this.value)">${esc(s.notes || '')}</textarea><div class="row"><a class="btn secondary" href="${L(v.link)}" target="_blank" rel="noopener">Open resource ↗</a><label class="check"><input type="checkbox" ${s.done ? 'checked' : ''} onchange="hubVideo('${v.id}',this.checked)"> Activity done</label></div>${v.linkNote ? `<p class="small muted">${esc(v.linkNote)}.</p>` : ''}</article>`; }).join('')}</div>
<p class="small muted">These official collections cover career exploration, surface awareness, cabin battery-fire training, dangerous goods and maintenance fatigue.</p>
<div class="section-head"><h2>Reference tools</h2></div>
<div class="grid">${HUB_REFERENCES.map(r => `<a class="card resource" href="${L(r.link)}" target="_blank" rel="noopener"><span class="num">REFERENCE ↗</span><h3>${esc(r.title)}</h3><p>${esc(r.text)}</p></a>`).join('')}</div>
<div class="note"><strong>Cabin cleaning</strong><p>For cabin cleaning, assign an employer-produced demonstration covering the actual aircraft, approved products and cleaning procedures.</p></div>`;
  }
  window.hubVideo = (id, v) => { hub.videos[id] = Object.assign(hub.videos[id] || {}, { done: v }); saveHub(); learningPage(); };
  window.hubVideoNote = (id, v) => { hub.videos[id] = Object.assign(hub.videos[id] || {}, { notes: v }); saveHub(); };

  // ---------------------------------------------------------------- SCENARIOS
  function scenariosPage() {
    const p = xr();
    $('#view').innerHTML = `${crumbs([['hub', 'Hub'], [null, 'Orientation scenarios']])}
<h1>Orientation scenarios</h1><p class="muted">Choose the response you would give. Each scenario is also hidden in the 3D lab, so you can find it on the ramp or in the cabin.</p>
<div class="scen-list">${HUB_SCENARIOS.map((s, i) => `<article class="card scen ${p.scenarios.includes(s.id) ? 'done' : ''}" id="sc-${s.id}"><span class="num">SCENARIO ${i + 1}${p.scenarios.includes(s.id) ? ' · COMPLETE ✓' : ''}</span><h3>${esc(s.title)}</h3>${s.options.map((o, k) => `<button class="answer" onclick="hubAnswer('${s.id}',${k},this)">${'ABC'[k]} &nbsp; ${esc(o)}</button>`).join('')}<div class="feedback" aria-live="polite"></div><div class="row">${xrButton(s.xr, s.xr === 'ramp' ? 'Find it on the ramp' : 'Find it in the cabin')}</div></article>`).join('')}</div>`;
  }
  window.hubAnswer = (id, k, el) => {
    const s = HUB_SCENARIOS.find(x => x.id === id), card = document.getElementById('sc-' + id);
    card.querySelectorAll('.answer').forEach((b, i) => { b.classList.toggle('correct', i === s.correct && k === s.correct); b.classList.toggle('wrong', i === k && k !== s.correct); });
    card.querySelector('.feedback').innerHTML = k === s.correct ? `<p><b>Expected response.</b> ${esc(s.why)}</p>` : '<p><b>Not the safest choice.</b> Think about who could be hurt and who is qualified to act, then try again.</p>';
    if (k === s.correct) { const p = xr(); if (!p.scenarios.includes(id)) { p.scenarios.push(id); saveXR(p); } card.classList.add('done'); }
  };

  // ---------------------------------------------------------------- JOBS
  function jobsPage() {
    $('#view').innerHTML = `${crumbs([['hub', 'Hub'], [null, 'Job search']])}
<h1>Job-search links</h1><p class="muted">These are employer career portals, not a claim that a particular local vacancy is available.</p>
<div class="grid">${HUB_JOBS.map(j => `<a class="card resource" href="${L(j.link)}" target="_blank" rel="noopener"><span class="num">CAREER PORTAL ↗</span><h3>${esc(j.title)}</h3><p>${esc(j.text)}</p></a>`).join('')}</div>
<div class="note"><strong>Before you apply</strong><p>Check the posting’s minimum requirements, schedule, physical demands and location, then log it in your <button class="text-btn" onclick="openTool('tracker')">application tracker</button>.</p></div>`;
  }

  // ---------------------------------------------------------------- TOOLS
  let toolKey = null, editIndex = -1;
  window.openTool = (k) => { toolKey = k; editIndex = -1; go('tools'); };
  function toolsPage() {
    if (toolKey === 'selector') return selectorPage();
    if (toolKey && HUB_TOOLS[toolKey]) return toolPage(toolKey);
    $('#view').innerHTML = `${crumbs([['hub', 'Hub'], [null, 'Practical tools']])}
<h1>Practical tools</h1><p class="muted">Ready-to-use fields for job seekers, new hires, trainers and supervisors. Records are saved in this browser only. Export them as a spreadsheet file or print them.</p>
<div class="tool-grid"><button class="tool-tile" onclick="openTool('selector')"><span>⌖</span><b>Career selector</b><small>Preferred work, shifts, location, qualifications and interests → suggested roles.</small></button>
${Object.entries(HUB_TOOLS).map(([k, t]) => `<button class="tool-tile" onclick="openTool('${k}')"><span>${t.icon}</span><b>${t.title}</b><small>${t.blurb}</small><em>${(hub.tools[k] || []).length} saved</em></button>`).join('')}</div>
<div class="note"><strong>Four learning statuses</strong><p>${HUB_STATUSES.join(' → ')}. Record course completion and operational authorization separately.</p></div>`;
  }

  function selectorPage() {
    const s = hub.selector;
    s.work ||= []; s.shifts ||= []; s.quals ||= []; s.interests ||= [];
    const chips = (key, list) => list.map(x => { const [v, t] = Array.isArray(x) ? x : [x, x]; return `<button class="chip ${s[key].includes(v) ? 'on' : ''}" onclick="hubSel('${key}','${esc(v).replace(/'/g, '&#39;')}')">${esc(t)}</button>`; }).join('');
    // scoring
    const scores = HUB_ENTRY_ROLES.map(r => {
      let sc = 0;
      s.work.forEach(w => { if (r.prefs.includes(w)) sc += 3; });
      const int = s.interests;
      if (int.includes('Safety')) sc += 1;
      if (int.includes('Customer service') && ['fa', 'gate', 'cleaner'].includes(r.id)) sc += 2;
      if (int.includes('Logistics') && ['cargo', 'ramp'].includes(r.id)) sc += 2;
      if (int.includes('Maintenance') && ['apprentice', 'cleaner'].includes(r.id)) sc += 2;
      if (s.quals.includes('Warehouse / forklift experience') && r.id === 'cargo') sc += 2;
      if (s.quals.includes('Mechanical or technical training') && r.id === 'apprentice') sc += 2;
      if (s.quals.includes('Customer service experience') && ['gate', 'fa'].includes(r.id)) sc += 2;
      if (s.quals.includes('Valid driver’s license') && ['ramp', 'cargo'].includes(r.id)) sc += 1;
      if (s.quals.includes('A second language') && ['gate', 'fa'].includes(r.id)) sc += 1;
      return { r, sc };
    }).sort((a, b) => b.sc - a.sc);
    const max = Math.max(1, scores[0].sc);
    $('#view').innerHTML = `${crumbs([['hub', 'Hub'], ['tools', 'Practical tools'], [null, 'Career selector']])}
<h1>Career selector</h1><p class="muted">Choose what fits you. Suggestions update as you go. They’re a starting point for research, not a hiring assessment.</p>
<div class="selector"><div class="sel-form">
<h4>Preferred work</h4><div class="chips">${chips('work', HUB_SELECTOR.work)}</div>
<h4>Shift availability</h4><div class="chips">${chips('shifts', HUB_SELECTOR.shifts)}</div>
<h4>Location</h4><input class="txt" placeholder="City or airport, e.g. Atlanta (ATL)" value="${esc(s.location || '')}" oninput="hubSelText('location',this.value)">
<h4>Existing qualifications</h4><div class="chips">${chips('quals', HUB_SELECTOR.quals)}</div>
<h4>Training interests</h4><div class="chips">${chips('interests', HUB_SELECTOR.interests)}</div>
</div><div class="sel-results"><h3>Roles to research first</h3>${scores.map(({ r, sc }) => `<div class="match"><div class="mbar"><i style="width:${Math.round(sc / max * 100)}%"></i></div><b>${esc(r.title)}</b><small>${esc(r.does)}</small><div class="row"><button class="text-btn" onclick="go('paths')">Details →</button><button class="text-btn" onclick="hubTrack('${esc(r.title)}')">+ Add to tracker</button></div></div>`).join('')}
${s.interests.includes('Maintenance') || s.quals.includes('Mechanical or technical training') ? `<p class="note-inline small">Interested in maintenance? See all ${typeof MX_ROLES === 'object' ? MX_ROLES.length : ''} <button class="text-btn" onclick="go('mxcareers')">aviation maintenance careers →</button></p>` : ''}<p class="small muted">Your choices are saved in this browser.${s.location ? ' Search employer portals for roles near ' + esc(s.location) + '.' : ''}</p></div></div>`;
  }
  window.hubSel = (k, v) => { const a = hub.selector[k]; const i = a.indexOf(v); if (i < 0) a.push(v); else a.splice(i, 1); saveHub(); selectorPage(); };
  window.hubSelText = (k, v) => { hub.selector[k] = v; saveHub(); };
  window.hubTrack = (role) => { hub.tools.tracker ||= []; hub.tools.tracker.push({ role, status: 'Researching', location: hub.selector.location || '' }); saveHub(); flash('Added to your application tracker'); };

  function field(f, val) {
    const [key, lab, type = 'text', opts] = f;
    const v = esc(val ?? '');
    if (type === 'textarea') return `<label>${lab}<textarea name="${key}">${v}</textarea></label>`;
    if (type === 'select') return `<label>${lab}<select name="${key}">${opts.map(o => `<option ${o === val ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select></label>`;
    return `<label>${lab}<input name="${key}" type="${type}" value="${v}" ${type === 'number' ? 'step="0.25" min="0"' : ''}></label>`;
  }
  function toolPage(k) {
    const t = HUB_TOOLS[k], rows = hub.tools[k] || [];
    const editing = editIndex >= 0 ? rows[editIndex] : {};
    const cols = t.fields.slice(0, 5);
    const total = k === 'mxlog' ? rows.reduce((s, r) => s + (+r.hours || 0), 0) : null;
    $('#view').innerHTML = `${crumbs([['hub', 'Hub'], ['tools', 'Practical tools'], [null, t.title]])}
<h1>${t.title}</h1><p class="muted">${t.blurb}</p>
<form class="tool-form card" onsubmit="hubSave(event,'${k}')"><h3>${editIndex >= 0 ? 'Edit record' : 'New record'}</h3><div class="fields">${t.fields.map(f => field(f, editing[f[0]])).join('')}</div><div class="row"><button class="btn" type="submit">${editIndex >= 0 ? 'Save changes' : 'Add record'}</button>${editIndex >= 0 ? '<button class="btn secondary" type="button" onclick="hubCancel()">Cancel</button>' : ''}</div></form>
<div class="section-head"><h2>Saved records (${rows.length})</h2><div class="row"><button class="btn secondary" onclick="hubCSV('${k}')">Export CSV</button><button class="btn secondary" onclick="printSection('.records','${t.title}')">Print</button></div></div>
${total !== null ? `<p class="muted">Total practical time logged: <b>${total.toFixed(2)} hours</b>. Keep supervisor validation for every entry.</p>` : ''}
<div class="records">${rows.length ? `<table class="data"><thead><tr>${cols.map(c => `<th>${c[1]}</th>`).join('')}<th></th></tr></thead><tbody>${rows.map((r, i) => `<tr>${cols.map(c => `<td>${c[2] === 'url' && r[c[0]] ? `<a href="${esc(r[c[0]])}" target="_blank" rel="noopener">Link ↗</a>` : esc(r[c[0]] || '—')}</td>`).join('')}<td class="act"><button class="text-btn" onclick="hubEdit(${i})">Edit</button> <button class="text-btn danger" onclick="hubDel('${k}',${i})">Delete</button></td></tr>`).join('')}</tbody></table>` : '<p class="muted">No records yet. Add your first one above.</p>'}</div>
${k === 'competency' ? `<div class="note"><strong>Learning statuses</strong><p>${HUB_STATUSES.join(' → ')}. Course completion and operational authorization should be recorded separately.</p></div>` : ''}
${k === 'mxlog' ? `<div class="note"><strong>Why this log matters</strong><p>${esc(HUB_ENTRY_ROLES.find(r => r.id === 'apprentice').note)} ${ext('mechanicExp', 'FAA experience requirements')}</p></div>` : ''}`;
  }
  window.hubSave = (e, k) => {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.target).entries());
    hub.tools[k] ||= [];
    if (editIndex >= 0) hub.tools[k][editIndex] = data; else hub.tools[k].push(data);
    editIndex = -1; saveHub(); toolPage(k); flash('Saved');
  };
  window.hubEdit = i => { editIndex = i; toolPage(toolKey); window.scrollTo({ top: 0, behavior: 'smooth' }); };
  window.hubCancel = () => { editIndex = -1; toolPage(toolKey); };
  window.hubDel = (k, i) => { hub.tools[k].splice(i, 1); saveHub(); toolPage(k); flash('Record deleted'); };
  window.hubCSV = k => {
    const t = HUB_TOOLS[k], rows = hub.tools[k] || [];
    const q = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const csv = [t.fields.map(f => q(f[1])).join(','), ...rows.map(r => t.fields.map(f => q(r[f[0]])).join(','))].join('\r\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    a.download = t.title.toLowerCase().replace(/[^a-z0-9]+/g, '-') + '.csv';
    document.body.append(a); a.click(); a.remove();
  };
  window.printSection = (sel, title) => {
    const el = document.querySelector(sel); if (!el) return;
    const w = window.open('', '_blank', 'width=900,height=700');
    if (!w) { window.print(); return; }
    w.document.write(`<!doctype html><title>${esc(title)}</title><style>body{font:13px system-ui;padding:24px;color:#1b2b39}table{border-collapse:collapse;width:100%}td,th{border:1px solid #ccd;padding:6px 8px;text-align:left;vertical-align:top}textarea{width:100%;border:1px solid #ccd;min-height:50px}.gap-item{margin:10px 0}button,input[type=checkbox]{display:none}</style><h2>${esc(title)}</h2>${el.outerHTML}<p style="font-size:10px;color:#667">First Flight · Aviation Careers & New-Hire Learning Hub</p>`);
    w.document.close(); w.focus(); setTimeout(() => w.print(), 300);
  };
  function flash(msg) { let t = document.getElementById('hubToast'); if (!t) { t = document.createElement('div'); t.id = 'hubToast'; document.body.append(t); } t.textContent = msg; t.classList.add('show'); clearTimeout(flash.t); flash.t = setTimeout(() => t.classList.remove('show'), 2200); }

  // ---------------------------------------------------------------- XR LAB PAGE
  const STATIONS = [
    ['hangar', 'Systems lab', 'Reveal the engine, fuel and electrical systems; run a tool-control check.', 'lab-hangar'],
    ['walkaround', 'Preflight walkaround', 'Eight learning stations around a training airplane.', 'lab-walkaround'],
    ['ramp', 'Ramp & cargo safety', 'Walk Stand 7, pick up FOD, see danger zones and solve six scenarios.', 'ramp-agent'],
    ['cabin', 'Cabin safety & appearance', 'Clear the cabin, locate safety equipment and handle cabin scenarios.', 'cabin-cleaner'],
    ['flight', 'Fly & Sky Challenge', 'Training missions, ring races, star hunts and landing challenges in 19 aircraft over 13 locations, plus a 12-mission campaign.', 'lab-flight'],
  ];
  function labProgress() {
    const p = xr();
    const el = document.getElementById('labStats');
    if (el) el.innerHTML = `<span><b>${p.fod.length}/10</b> FOD found</span><span><b>${p.scenarios.length}/11</b> scenarios</span><span><b>${p.cabin.length}/14</b> cabin tasks</span><span><b>${p.walkaround.length}/8</b> walkaround</span><span><b>${p.missions.length}/4</b> missions</span>`;
  }
  sim = function () {
    let launch = 'hangar';
    try { const l = localStorage.getItem('academy-launch'); if (l) launch = ({ flight: 'flight', preflight: 'walkaround', engine: 'hangar:engine', fuel: 'hangar:fuel', electrical: 'hangar:electrical' })[l] || l; } catch { /* ignore */ }
    try { const w = localStorage.getItem('flight-world'); if (launch === 'flight' && w) launch = 'flight:' + w; localStorage.removeItem('academy-launch'); } catch { /* ignore */ }
    $('#view').innerHTML = `
<div class="lab-head"><div><span class="eyebrow muted">XR TRAINING LAB · THREE.JS + WEBXR</span><h1>Practice aviation work in 3D and VR.</h1><p class="muted">Five stations built with physically based materials, real-world HDR lighting and a realistic sky. Works with a mouse, touch screen or a WebXR headset such as Meta Quest.</p></div><a class="btn secondary" href="lab.html#${launch}" target="_blank" rel="noopener">Open full screen ↗</a></div>
<div class="lab-frame"><iframe id="flight3d" title="First Flight XR training lab" src="lab.html#${launch}" allow="xr-spatial-tracking; fullscreen; gamepad; autoplay" allowfullscreen></iframe></div>
<div class="lab-stats" id="labStats"></div>
<div class="station-grid">${STATIONS.map(([k, t, d, im], i) => `<button class="station" onclick="labGo('${k}')">${img(im, t)}<span><em>0${i + 1}</em><b>${t}</b><small>${d}</small></span></button>`).join('')}</div>
<div class="three-notes">
  <div class="card"><span class="num">DESKTOP & MOBILE</span><h3>Look, walk, select</h3><p>Drag to look or orbit. On the ramp and in the cabin use W A S D or the arrow keys, or click the ground to walk there. Select glowing markers, litter and FOD. When flying, use the arrow keys or on-screen pad; set power with + / − or the slider. Press C for the outside view.</p></div>
  <div class="card"><span class="num">VR HEADSET</span><h3>Enter VR</h3><p>Open this page in your headset’s browser and choose <b>Enter VR</b>. The menu panel rides on your left controller: point at it with the right controller and pull the trigger. X shows or hides it, Y opens Stations. The right stick teleports (push forward) and turns; the left stick walks. In flight the left stick flies, the right stick sets power, A starts the engine and B recenters your seat. Comfort options are on the panel.</p></div>
  <div class="card"><span class="num">AR (SUPPORTED DEVICES)</span><h3>View in your space</h3><p>On AR-capable devices, <b>View in your space</b> places a tabletop model of the training airplane in front of you. The lab is a simplified educational model, not a certified simulator or training device.</p></div>
</div>
<h2>Gallery</h2><p class="muted">Every scene below was rendered live in the First Flight engine.</p>
<div class="gallery">${[['region-alpine', 'Cockpit view over the Alpine Lakes'], ['hub-hero', 'Stand 7 at the terminal'], ['cabin-manager', 'Cabin from the rear galley'], ['lab-engine', 'Exploded engine in the systems lab'], ['region-canyon', 'Red Rock Canyon'], ['safety', 'Engine hazard areas on the ramp']].map(([k, t]) => `<figure>${img(k, t)}<figcaption>${t}</figcaption></figure>`).join('')}</div>`;
    labProgress();
  };
  window.labGo = (key) => {
    const f = document.getElementById('flight3d');
    f.contentWindow?.postMessage({ type: 'ff-go', key }, location.origin);
    f.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  // ---------------------------------------------------------------- AR AIRCRAFT EXPLORER
  const AR_MODELS = [['trainer', 'Training airplane'], ['piston', 'Piston engine & propeller'], ['wing', 'Wing structure'], ['tail', 'Tail (empennage)'], ['gear', 'Landing gear'], ['panel', 'Instrument panel'], ['airliner', 'Narrow-body airliner'], ['turbofan', 'Turbofan engine (cutaway)'], ['jetgear', 'Airliner main landing gear']];
  function arPage() {
    $('#view').innerHTML = `
<div class="lab-head"><div><span class="eyebrow muted">AUGMENTED REALITY · THREE.JS + WEBXR</span><h1>Put an airplane on your desk.</h1><p class="muted">Nine detailed 3D models of a training airplane, an airliner and their key parts. Explode them, tap the numbered labels to learn each part, then place them in your room with augmented reality, at tabletop size or full size.</p></div><a class="btn" href="${/claude|localhost|^$/.test(location.hostname) || location.protocol !== 'https:' ? 'https://mrimagemakers.github.io/FirstFlight/ar.html' : 'ar.html'}" target="_blank" rel="noopener">Open the AR explorer ↗</a></div>
<div class="lab-frame"><iframe id="arFrame" title="First Flight AR aircraft explorer" src="ar.html" allow="xr-spatial-tracking; fullscreen" allowfullscreen style="width:100%;height:min(76vh,760px);min-height:520px;border:0;display:block"></iframe></div>
<div class="station-grid" style="margin-top:16px">${AR_MODELS.map(([k, t]) => `<button class="station" onclick="arModel('${k}')"><img src="assets/renders/ar-${k}.jpg" alt="" loading="lazy" onerror="this.src='assets/renders/lab-engine.jpg'"><span><b>${t}</b></span></button>`).join('')}</div>
<div class="three-notes">
  <div class="card"><span class="num">ANDROID</span><h3>Chrome on ARCore phones</h3><p>Tap <b>View in AR</b>, move the phone to find a table or the floor, then tap to place. Buttons rotate, resize, show the real size, explode the model and switch labels.</p></div>
  <div class="card"><span class="num">IPHONE & IPAD</span><h3>Safari with AR Quick Look</h3><p>Tap <b>View in AR</b> and the model opens in Apple’s AR viewer. Pinch to resize, drag to move, and switch between tabletop and real size.</p></div>
  <div class="card"><span class="num">META QUEST</span><h3>Passthrough mixed reality</h3><p>Open the explorer in the Quest Browser and tap <b>View in AR</b>. Pull the trigger to place the model; the thumbstick rotates and resizes; A explodes; B shows labels.</p></div>
</div>`;
  }
  window.arModel = k => { const f = document.getElementById('arFrame'); try { f.contentWindow.ffAR.load(k); f.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch { f.src = 'ar.html?model=' + k; } };

  // ---------------------------------------------------------------- resources page: keep supplied references
  const baseResources = resources;
  resources = function () {
    baseResources();
    $('#view').insertAdjacentHTML('beforeend', `<div class="note"><strong>Careers & new-hire resources</strong><p>For FAA, IATA, OSHA and NATA resources for ramp, cargo, cabin and maintenance roles, see <button class="text-btn" onclick="go('learning')">Videos & resources</button> in the careers hub.</p></div>`);
  };

  // ---------------------------------------------------------------- leaderboard & ranks
  const COURSE_NAMES = { valley: 'Valley run', circuit: 'Airport circuit', turn: 'Heading 120 tour', canyon: 'Low-level dash' };
  const lb = { tab: 'xp', course: 'valley', ac: '', sim: 'engine-out' };
  const SIM_NAMES = [['engine-out', 'Engine failure'], ['crosswind', 'Crosswind landing'], ['night', 'Night approach'], ['lowvis', 'Low-visibility arrival'], ['heavy', 'Heavy jet arrival'], ['mountain', 'Mountain pass in turbulence']];
  const fmtTime = t => { const m = Math.floor(t / 60), s = (t % 60).toFixed(2).padStart(5, '0'); return m ? `${m}:${s}` : `${s} s`; };
  function leaderboardPage() {
    Promise.all([import('./xr/rank.js'), import('./xr/leaderboard.js')]).then(([R, L]) => drawLeaderboard(R, L)).catch(() => { $('#view').innerHTML = '<div class="note"><p>The leaderboard could not load here.</p></div>'; });
    $('#view').innerHTML = '<section class="lb"><p class="lb-wait">Loading your pilot record…</p></section>';
  }
  async function drawLeaderboard(R, L) {
    if (page !== 'leaderboard') return;
    const p = R.pilot(), rk = R.rankOf(p.xp);
    const acKeys = FLEET.map(f => f[0]).filter(k => k !== 'mystery');
    if (!lb.ac) lb.ac = Object.keys(p.bests).map(k => k.split(':').pop()).find(k => acKeys.includes(k)) || 'trainer';
    const acName = k => (FLEET.find(f => f[0] === k) || [k, k])[1];
    const key = lb.tab === 'xp' ? 'xp' : lb.tab === 'race' ? `race:${lb.course}:${lb.ac}` : lb.tab === 'online' ? `online:${lb.course}` : lb.tab === 'sim' ? `sim:${lb.sim}` : `${lb.tab}:${lb.ac}`;
    const tabs = [['xp', 'Pilot ranking'], ['online', 'Online races'], ['race', 'Ring races'], ['sim', 'Flight sims'], ['stars', 'Star hunts'], ['landing', 'Landings']];
    $('#view').innerHTML = `<section class="lb">
  <div class="lb-head"><div><p class="eyebrow">LEADERBOARD & RANKS</p><h1>Climb from Cadet to Sky Legend</h1><p>Every race, online race, flight sim, star hunt and landing earns XP. Better results earn more, and personal bests and new campaign stars add a bonus.</p></div><button class="btn gold" onclick="ffFly()">▶ Fly to earn XP</button></div>
  <div class="lb-grid">
    <article class="lb-card">
      <div class="lb-badge">${esc(rk.badge)}</div>
      <p class="lb-rank">${esc(rk.name)}</p>
      <label class="lb-call">Callsign <input id="lbCall" maxlength="18" value="${esc(p.callsign)}"><button class="btn" id="lbCallSave">Save</button></label>
      <div class="lb-xp"><span style="width:${Math.round(rk.progress * 100)}%"></span></div>
      <p class="lb-xpline"><b>${p.xp.toLocaleString()} XP</b>${rk.next ? ` · ${(rk.next.xp - p.xp).toLocaleString()} to ${esc(rk.next.name)}` : ' · top rank'}</p>
      <p class="lb-small">${p.flights} challenge${p.flights === 1 ? '' : 's'} flown · ${Object.keys(p.bests).length} personal best${Object.keys(p.bests).length === 1 ? '' : 's'}</p>
      <ol class="lb-ladder">${R.RANKS.map((r, i) => `<li class="${i === rk.index ? 'on' : i < rk.index ? 'done' : ''}"><i>${esc(r.badge)}</i>${esc(r.name)}<small>${r.xp.toLocaleString()} XP</small></li>`).join('')}</ol>
    </article>
    <article class="lb-board">
      <div class="lb-tabs" role="tablist">${tabs.map(([k, t]) => `<button role="tab" aria-selected="${lb.tab === k}" data-tab="${k}">${t}</button>`).join('')}</div>
      ${lb.tab === 'xp' ? '' : `<div class="lb-filters">${lb.tab === 'race' || lb.tab === 'online' ? `<select id="lbCourse" aria-label="Course">${Object.entries(COURSE_NAMES).map(([k, n]) => `<option value="${k}"${k === lb.course ? ' selected' : ''}>${n}</option>`).join('')}</select>` : ''}${lb.tab === 'sim' ? `<select id="lbSim" aria-label="Flight sim">${SIM_NAMES.map(([k, n]) => `<option value="${k}"${k === lb.sim ? ' selected' : ''}>${n}</option>`).join('')}</select>` : ''}${lb.tab === 'online' || lb.tab === 'sim' ? '' : `<select id="lbAc" aria-label="Aircraft">${acKeys.map(k => `<option value="${k}"${k === lb.ac ? ' selected' : ''}>${esc(acName(k))}</option>`).join('')}</select>`}</div>`}
      <div id="lbTable"><p class="lb-wait">Loading the board…</p></div>
      <p class="lb-src" id="lbSrc"></p>
    </article>
  </div></section>`;
    $('#lbCallSave').onclick = async () => { R.setCallsign($('#lbCall').value); const q = R.pilot(); q.dirty = true; try { localStorage.setItem('ff-pilot', JSON.stringify(q)); } catch { /* ignore */ } await L.sync(); flash('Callsign saved'); drawLeaderboard(R, L); };
    document.querySelectorAll('.lb-tabs button').forEach(b => (b.onclick = () => { lb.tab = b.dataset.tab; drawLeaderboard(R, L); }));
    const cs = $('#lbCourse'), as = $('#lbAc');
    if (cs) cs.onchange = () => { lb.course = cs.value; drawLeaderboard(R, L); };
    if (as) as.onchange = () => { lb.ac = as.value; drawLeaderboard(R, L); };
    const ss = $('#lbSim'); if (ss) ss.onchange = () => { lb.sim = ss.value; drawLeaderboard(R, L); };
    const b = await L.sync();
    let rows; try { rows = await b.top(key, 50); } catch { rows = null; }
    if (page !== 'leaderboard' || !$('#lbTable')) return;
    const info = key === 'xp' ? null : R.boardInfo(key);
    const val = v => key === 'xp' ? `${v.toLocaleString()} XP` : info.mode === 'race' ? fmtTime(v) : `${v.toLocaleString()} pts`;
    $('#lbTable').innerHTML = !rows ? '<p class="lb-wait">The board is offline right now. Your records are safe on this device.</p>'
      : !rows.length ? '<p class="lb-wait">No times on this board yet. Fly it and be the first!</p>'
      : `<table class="lb-table"><thead><tr><th>#</th><th>Pilot</th><th>Rank</th><th>${key === 'xp' ? 'XP' : info.mode === 'race' ? 'Best time' : 'Best score'}</th></tr></thead><tbody>${rows.map(r => {
          const rr = R.RANKS[r.rank ?? R.rankOf(r.xp || 0).index] || R.RANKS[0];
          return `<tr class="${r.you ? 'you' : ''}${r.bot ? ' bot' : ''}"><td>${r.place <= 3 ? ['🥇', '🥈', '🥉'][r.place - 1] : r.place}</td><td>${esc(r.callsign)}${r.you ? ' <em>you</em>' : ''}${r.bot ? ' <em class="ai">AI</em>' : ''}</td><td>${r.bot && key !== 'xp' ? '—' : `<i>${esc(rr.badge)}</i> ${esc(rr.name)}`}</td><td>${val(r.value)}</td></tr>`;
        }).join('')}</tbody></table>${rows.some(r => r.you) || key === 'xp' ? '' : '<p class="lb-small">You have no result on this board yet.</p>'}`;
    $('#lbSrc').textContent = b.kind === 'global' ? 'Global leaderboard: every player, on every device.'
      : b.kind === 'artifact' ? (b.canPost ? 'Shared leaderboard: everyone who opens this page.' : 'Shared leaderboard. You can see it, but posting needs Contributor access to this page; your records stay on this device.')
      : 'This device only, with AI rival pilots marked AI. Your records stay in this browser.';
  }

  // ---------------------------------------------------------------- router
  const PAGES = { leaderboard: leaderboardPage, ar: arPage, hub: hubPage, new: newPage, experienced: experiencedPage, paths: pathsPage, onboarding: onboardingPage, learning: learningPage, scenarios: scenariosPage, jobs: jobsPage, tools: toolsPage };
  const prev = render;
  render = function () {
    document.body.dataset.page = page;
    setHeader();
    if (page !== 'tools') toolKey = null;
    if (PAGES[page]) PAGES[page]();
    else prev();
  };
  // Older pages and links that still point to the 3D cockpit
  window.addEventListener('hashchange', () => { const p = location.hash.slice(1); if (PAGES[p] && p !== page) go(p); });
  const initial = window.__ffHash || location.hash.slice(1);
  if (PAGES[initial] || initial === 'sim' || initial === 'home' || !initial) go(initial || 'home'); else render();
})();
