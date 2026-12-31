// App shell: title screen with an attract camera, station select, pause menu, settings, help and about.
import * as THREE from 'three';
import { settings, setSetting, resetSettings, QUALITY, VERSION } from './settings.js';
import { audio } from './audio.js';
import { controlsScreen } from './controllers.js';
// AR can't run inside a preview frame: there, open the live site instead
const AR_LINK = (() => {
  let framed = false; try { framed = window.self !== window.top && !window.top.location.href; } catch { framed = true; }
  const preview = framed || location.protocol !== 'https:' || /claude|localhost/.test(location.hostname);
  return preview ? 'href="https://mrimagemakers.github.io/FirstFlight/ar.html" target="_blank" rel="noopener"' : 'href="ar.html" target="_top"';
})();

const STATIONS = [
  { key: 'hangar', name: 'Systems lab', blurb: 'Reveal the engine, fuel and electrical systems. Find the missing tool.', img: 'lab-hangar', role: 'Maintenance' },
  { key: 'walkaround', name: 'Preflight walkaround', blurb: 'Eight learning stations around a training airplane.', img: 'lab-walkaround', role: 'Pilot' },
  { key: 'ramp', name: 'Ramp & cargo', blurb: 'Walk Stand 7, collect FOD, see danger zones, solve six scenarios.', img: 'ramp-agent', role: 'Ramp · Cargo' },
  { key: 'cabin', name: 'Cabin safety', blurb: 'Clear the cabin, locate safety equipment, handle cabin scenarios.', img: 'cabin-cleaner', role: 'Cabin · Flight attendant' },
  { key: 'flight', name: 'Fly & Sky Challenge', blurb: 'Training missions, ring races, star hunts and landing challenges in 19 aircraft over 13 locations, plus a 12-mission campaign.', img: 'lab-flight', role: 'Pilot · Game' },
];

const el = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export class Shell {
  constructor(lab, support) {
    this.lab = lab;
    this.support = support;
    this.root = el('<div id="shell"></div>');
    document.body.append(this.root);
    this.menuBtn = el('<button id="menuBtn" aria-label="Open menu" title="Menu (Esc)">☰ Menu</button>');
    document.querySelector('#top .right').prepend(this.menuBtn);
    this.menuBtn.onclick = () => this.pause();
    addEventListener('keydown', e => {
      if (e.key !== 'Escape') return;
      if (this.view) this.close(); else if (!document.body.classList.contains('title')) this.pause();
    });
    document.addEventListener('click', e => { if (e.target.closest('#shell button, #shell [data-act]')) audio.click(); }, true);
  }

  // ---------------------------------------------------------------- title screen + attract camera
  async showTitle() {
    const lab = this.lab;
    document.body.classList.add('title');
    this.view = 'title';
    let last = null; try { last = localStorage.getItem('ff-last-station'); } catch { /* ignore */ }
    const lastSt = STATIONS.find(s => s.key === last);
    this.root.innerHTML = '';
    this.root.append(el(`<section class="title-screen" role="dialog" aria-label="First Flight">
      <div class="t-brand"><svg viewBox="0 0 64 64" aria-hidden="true"><path d="M8 44 L40 26 L37 18 L56 30 L40 42 L41 34 L10 50 Z" fill="currentColor"/><path d="M10 54 L42 40 L42 44 L11 57 Z" fill="currentColor" opacity=".55"/></svg><div><h1>FIRST FLIGHT</h1><p>Aviation careers &amp; flight training · 3D &amp; VR</p></div></div>
      <nav class="t-menu">
        <button class="t-primary" data-act="start">Start training</button>
        ${lastSt ? `<button data-act="continue">Continue · ${esc(lastSt.name)}</button>` : ''}
        ${this.support.vr ? '<button data-act="vr">Enter VR</button>' : ''}
        ${this.support.cardboard && !this.support.vr ? '<button data-act="cardboard">Play in phone VR <small>Google Cardboard</small></button><button data-act="watch">Watch in phone VR <small>guided tour</small></button>' : ''}
        ${!this.support.cardboard || this.support.glassesAR ? '<button data-act="glasses">Play on smart glasses <small>XREAL, VITURE, RayNeo, Spectacles…</small></button>' : ''}
        <button data-act="settings">Settings</button>
        <button data-act="help">How to play</button>
        <a ${AR_LINK} data-act="ar">AR aircraft explorer ↗</a>
        <a href="preview/index.html" target="_top" data-act="hub">Careers hub ↗</a>
        <button data-act="about">About</button>
      </nav>
      <footer class="t-foot"><span>v${VERSION}</span><span>${this.support.vr ? 'VR headset detected' : 'Works with mouse, touch, gamepads, flight sticks and yokes, and WebXR headsets'}</span><span>© PenGame Publishing</span></footer>
    </section>`));
    this.bind({ start: () => this.stations(), continue: () => this.launch(lastSt.key), vr: () => { this.launch(last || 'ramp').then(() => lab.startXR('immersive-vr').catch(e => lab.ui.toast('Could not start VR: ' + e.message, 'bad'))); }, settings: () => this.settings('title'), help: () => this.help('title'), about: () => this.about('title'), cardboard: () => this.phoneVR(false), watch: () => this.phoneVR(true), glasses: () => this.glasses('title') });
    // attract mode: slow cinematic orbit around the airliner at the gate
    if (lab.stationKey !== 'ramp') await lab.go('ramp');
    lab.hotspots.group.visible = false;
    lab.controls.enabled = false;
    const center = new THREE.Vector3(0, 3.2, -4);
    lab.cinematic = (dt, t) => {
      const a = -0.6 + t * 0.045;
      const p = new THREE.Vector3(Math.sin(a) * 44, 9 + Math.sin(t * 0.07) * 4, Math.cos(a) * 44 - 4);
      lab.controls.orbit.enabled = false;
      lab.camera.position.copy(p);
      lab.camera.lookAt(center);
    };
    audio.ambience('title');
  }

  bind(map) {
    this.root.querySelectorAll('[data-act]').forEach(b => { const f = map[b.dataset.act]; if (f) b.addEventListener('click', e => { if (b.tagName === 'A' && b.dataset.act !== 'hub') e.preventDefault(); audio.unlock(); f(); }); });
  }

  /** Phone VR (Cardboard): must start inside the tap so the phone allows motion sensors and full screen. */
  async phoneVR(watch) {
    const cb = this.lab.cardboard;
    if (!cb) return;
    let last = null; try { last = localStorage.getItem('ff-last-station'); } catch { /* ignore */ }
    const started = cb.start({ watch });
    this.close();
    const key = watch ? (['ramp', 'cabin', 'hangar', 'walkaround'].includes(this.lab.stationKey) && !document.body.classList.contains('title') ? this.lab.stationKey : 'ramp') : (last && last !== 'flight' ? last : 'ramp');
    if (document.body.classList.contains('title') || this.lab.stationKey !== key) await this.launch(key);
    await started;
    cb.recenter();
    if (watch) cb.startTour();
  }

  /** Choose how to play on smart glasses. */
  glasses(from) {
    const lab = this.lab, s = this.support;
    const back = () => (from === 'title' ? this.close() : this.pause());
    const body = el(`<div class="glasses">
      <p>Plug your glasses in (they work like a screen), or open this page in the glasses’ own browser. Then pick the mode that matches them.</p>
      <nav class="p-menu">
        ${s.glassesAR || s.vr ? `<button data-g="xr" class="t-primary">${s.vr ? 'Mixed-reality glasses / headset (WebXR)' : 'AR glasses (WebXR)'} <small>Spectacles, Android XR, Vision Pro, Quest: look around with your head, pinch to select</small></button>` : ''}
        <button data-g="full" ${s.glassesAR || s.vr ? '' : 'class="t-primary"'}>3D glasses: side-by-side <small>XREAL, VITURE, RayNeo, Rokid in 3D mode (3840 × 1080) · key G</small></button>
        <button data-g="half">3D glasses: half side-by-side <small>glasses that stay at 1920 × 1080 in 3D mode · Shift+G</small></button>
        <button data-g="2d">2D (no 3D) <small>just use the glasses as a big screen</small></button>
      </nav>
      <p class="small">In 3D modes, play with a mouse and keyboard or an Xbox / PlayStation controller. Click (or press A / ✕) selects what the centre dot is on. Esc, or Menu → Exit VR on the floating panel, returns to 2D.${s.wide3D ? ' <b>Your screen looks like 3D glasses in side-by-side mode.</b>' : ''}</p>
    </div>`);
    body.querySelectorAll('[data-g]').forEach(b => (b.onclick = async () => {
      const g = b.dataset.g;
      this.close();
      // start first: full screen and XR sessions must begin inside the click
      if (g === '2d') { if (lab.cardboard?.active) lab.cardboard.stop(); }
      else lab.startGlasses(g);
      if (document.body.classList.contains('title')) { let last = null; try { last = localStorage.getItem('ff-last-station'); } catch { /* ignore */ } await this.launch(last || 'flight'); }
    }));
    this.modal('Play on smart glasses', body, { back });
  }

  endTitle() {
    const lab = this.lab;
    lab.cinematic = null;
    lab.controls.enabled = true;
    lab.hotspots.group.visible = !document.body.classList.contains('photo');
    document.body.classList.remove('title');
  }

  async launch(key) {
    this.endTitle();
    this.close();
    try { localStorage.setItem('ff-last-station', key); } catch { /* ignore */ }
    await this.lab.go(key);
    if (settings.showHints && !this.helped) { this.helped = true; this.lab.ui.toast('Tip: press Esc or ☰ Menu for settings and stations'); }
  }

  // ---------------------------------------------------------------- overlays
  modal(title, body, { back, wide } = {}) {
    this.view = 'modal';
    this.root.querySelector('.modal')?.remove();
    const m = el(`<section class="modal ${wide ? 'wide' : ''}" role="dialog" aria-modal="true" aria-label="${esc(title)}"><div class="m-card"><header><h2>${esc(title)}</h2><button class="m-close" data-act="close" aria-label="Close">✕</button></header><div class="m-body"></div></div></section>`);
    m.querySelector('.m-body').append(typeof body === 'string' ? el(`<div>${body}</div>`) : body);
    this.root.append(m);
    m.querySelector('[data-act=close]').onclick = () => (back ? back() : this.close());
    m.addEventListener('click', e => { if (e.target === m) (back ? back() : this.close()); });
    return m;
  }

  close() {
    this.root.querySelector('.modal')?.remove();
    this.view = document.body.classList.contains('title') ? 'title' : null;
  }

  stations() {
    const p = this.lab.progress;
    const done = { hangar: p.tools.length, walkaround: p.walkaround.length, ramp: p.fod.length + p.scenarios.filter(s => s.startsWith('ramp')).length, cabin: p.cabin.length + p.scenarios.filter(s => s.startsWith('cab')).length, flight: p.missions.length };
    const total = { hangar: 1, walkaround: 8, ramp: 16, cabin: 19, flight: 4 };
    const body = el(`<div class="st-grid">${STATIONS.map((s, i) => `<button class="st-card" data-key="${s.key}"><img src="assets/renders/${s.img}.jpg" alt=""><span class="st-num">0${i + 1}</span><span class="st-body"><b>${s.name}</b><small>${s.role}</small><em>${s.blurb}</em><i class="st-bar"><i style="width:${Math.min(100, Math.round(done[s.key] / total[s.key] * 100))}%"></i></i></span></button>`).join('')}</div>`);
    body.querySelectorAll('.st-card').forEach(b => (b.onclick = () => { audio.unlock(); this.launch(b.dataset.key); }));
    this.modal('Choose a training station', body, { wide: true, back: document.body.classList.contains('title') ? () => this.close() : null });
  }

  pause() {
    if (document.body.classList.contains('title')) return;
    const body = el(`<nav class="p-menu">
      <button data-act="resume" class="t-primary">Resume</button>
      <button data-act="stations">Training stations</button>
      ${this.support.cardboard && !this.support.vr ? '<button data-act="cardboard">Phone VR (Cardboard)</button><button data-act="watch">Watch in phone VR</button>' : ''}
      <button data-act="glasses">Smart glasses</button>
      <button data-act="settings">Settings</button>
      <button data-act="controllers">Controllers &amp; flight sticks</button>
      <button data-act="help">How to play</button>
      <button data-act="about">About &amp; licenses</button>
      <a ${AR_LINK}>AR aircraft explorer ↗</a>
      <a href="preview/index.html" target="_top">Careers hub ↗</a>
      <button data-act="title">Exit to title</button>
    </nav>`);
    const m = this.modal('Paused', body);
    m.querySelectorAll('[data-act]').forEach(b => b.addEventListener('click', () => {
      const a = b.dataset.act;
      if (a === 'resume') this.close();
      if (a === 'stations') this.stations();
      if (a === 'settings') this.settings();
      if (a === 'controllers') this.controllers();
      if (a === 'help') this.help();
      if (a === 'about') this.about();
      if (a === 'title') { this.close(); this.showTitle(); }
      if (a === 'cardboard') this.phoneVR(false);
      if (a === 'glasses') this.glasses();
      if (a === 'watch') this.phoneVR(true);
    }));
  }

  settings(from) {
    const back = () => (from === 'title' ? this.close() : this.pause());
    const s = settings;
    const opt = (k, list) => list.map(([v, t]) => `<option value="${v}" ${String(s[k]) === String(v) ? 'selected' : ''}>${t}</option>`).join('');
    const body = el(`<form class="settings" onsubmit="return false">
      <fieldset><legend>Graphics</legend>
        <label>Quality<select id="set-quality">${opt('quality', Object.entries(QUALITY).map(([k, q]) => [k, q.label]))}</select></label>
        <label class="chk"><input type="checkbox" id="set-ao" ${s.ao ? 'checked' : ''}> Ambient occlusion</label>
        <label class="chk"><input type="checkbox" id="set-bloom" ${s.bloom ? 'checked' : ''}> Bloom &amp; light glow</label>
        <label class="chk"><input type="checkbox" id="set-flare" ${s.flare ? 'checked' : ''}> Sun lens flare</label>
        <small><b>Ultra</b> adds real-time water reflections, tree shadows, sharper rock and terrain detail, smoother edges and a sharper VR picture (needs a powerful graphics card). Glow and ambient-occlusion effects apply on screens; headsets skip them for a steady frame rate.</small>
      </fieldset>
      <fieldset><legend>Audio</legend>
        <label>Master volume<input type="range" id="set-volume" min="0" max="1" step="0.05" value="${s.volume}"></label>
        <label class="chk"><input type="checkbox" id="set-ambience" ${s.ambience ? 'checked' : ''}> Ambient sound</label>
        <label class="chk"><input type="checkbox" id="set-engine" ${s.engine ? 'checked' : ''}> Engine sound when flying</label>
      </fieldset>
      <fieldset><legend>VR comfort</legend>
        <label>Turning<select id="set-turnMode">${opt('turnMode', [['snap', 'Snap turn'], ['smooth', 'Smooth turn']])}</select></label>
        <label>Snap angle<select id="set-snapAngle">${opt('snapAngle', [[22.5, '22.5°'], [30, '30°'], [45, '45°'], [90, '90°']])}</select></label>
        <label>Moving<select id="set-locomotion">${opt('locomotion', [['both', 'Teleport + walk'], ['teleport', 'Teleport only']])}</select></label>
        <label>Menu panel in VR<select id="set-panelMode">${opt('panelMode', [['hand', 'On left hand'], ['float', 'Floating']])}</select></label>
        <label>Height adjustment<select id="set-seatedOffset">${opt('seatedOffset', [[-0.2, '−20 cm'], [-0.1, '−10 cm'], [0, 'Standing (none)'], [0.2, '+20 cm'], [0.3, '+30 cm'], [0.4, '+40 cm (seated)'], [0.5, '+50 cm'], [0.6, '+60 cm']])}</select></label>
        <label class="chk"><input type="checkbox" id="set-teleportFade" ${s.teleportFade ? 'checked' : ''}> Fade when teleporting</label>
      </fieldset>
      <fieldset><legend>Controls &amp; help</legend>
        <button type="button" data-act="controllers">Controllers, flight sticks, pedals &amp; tilt…</button>
        <label class="chk"><input type="checkbox" id="set-invertPitch" ${s.invertPitch ? 'checked' : ''}> Invert pitch when flying</label>
        <label class="chk"><input type="checkbox" id="set-showHints" ${s.showHints ? 'checked' : ''}> Show tips</label>
        <button type="button" data-act="reset" class="ghost">Reset all settings</button>
        <button type="button" data-act="progress" class="ghost danger">Reset training progress</button>
      </fieldset>
    </form>`);
    body.querySelectorAll('select, input').forEach(i => i.addEventListener('change', () => {
      const k = i.id.replace('set-', '');
      let v = i.type === 'checkbox' ? i.checked : i.type === 'range' ? +i.value : i.value;
      if (k === 'snapAngle' || k === 'seatedOffset') v = +v;
      setSetting(k, v);
      if (k === 'quality') this.lab.ui.toast('Quality: ' + QUALITY[v].label + '. Terrain density and VR resolution update the next time you load a station or enter VR.');
    }));
    body.querySelector('#set-volume').addEventListener('input', e => setSetting('volume', +e.target.value));
    body.querySelector('[data-act=reset]').onclick = () => { resetSettings(); this.settings(from); };
    body.querySelector('[data-act=controllers]').onclick = () => this.controllers(from, true);
    let armed = false;
    body.querySelector('[data-act=progress]').onclick = (e) => {
      if (!armed) { armed = true; e.target.textContent = 'Tap again to erase all progress'; return; }
      Object.keys(this.lab.progress).forEach(k => { if (Array.isArray(this.lab.progress[k])) this.lab.progress[k] = []; });
      this.lab.saveProgress();
      e.target.textContent = 'Progress erased';
    };
    this.modal('Settings', body, { back });
  }

  /** Gamepads, flight sticks / HOTAS, yokes, throttles, pedals and phone tilt: bindings and feel. */
  controllers(from, fromSettings) {
    const back = () => (fromSettings ? this.settings(from) : from === 'title' ? this.close() : this.pause());
    this.modal('Controllers', controlsScreen(this.lab.ui), { back, wide: true });
  }

  help(from) {
    const back = () => (from === 'title' ? this.close() : this.pause());
    this.modal('How to play', `<div class="help">
      <section><h3>Mouse &amp; keyboard</h3><ul><li><b>Drag</b> to look or orbit; <b>scroll</b>, the <b>+ / −</b> buttons or <b>[ ]</b> keys zoom in every view, including walking and the cockpit.</li><li><b>W A S D</b> or <b>arrow keys</b> walk on the ramp and in the cabin. Click the ground to walk there.</li><li><b>Click</b> glowing markers, FOD and litter.</li><li>Flying: <b>arrow keys</b> pitch and bank, <b>+ / −</b> power, <b>Space</b> start/pause, <b>C</b> switches between 1st person (from the pilot seat) and 3rd person (behind the aircraft). Both work in VR too: in 3rd person VR you ride behind the plane and the view only turns with its heading, for comfort.</li><li><b>Esc</b> opens this menu.</li></ul></section>
      <section><h3>Touch</h3><ul><li>Drag to look, <b>pinch</b> or tap <b>+ / −</b> to zoom, tap to select or walk.</li><li>Use the on-screen pad and power lever to fly.</li></ul></section>
      <section><h3>VR headset</h3><ul><li><b>Menu panel</b>: it rides on your left controller like a tablet. Point with the right controller and pull the <b>trigger</b> to press its buttons. Tabs: Lesson, Stations, Comfort, Exit VR.</li><li><b>X</b>: show or hide the menu. <b>Y</b>: jump straight to Stations.</li><li><b>Right stick</b>: push forward to aim a teleport, release to jump; push left or right to turn.</li><li><b>Left stick</b>: walk; click the stick to move faster.</li><li><b>Flying</b>: left stick flies, right stick sets power, <b>A</b> starts or stops the engine, <b>B</b> recenters your seat.</li><li>Prefer a floating menu, smooth turning, teleport-only or a seated height? Change it on the panel’s <b>Comfort</b> tab.</li></ul></section>
      <section><h3>Smart glasses</h3><ul><li><b>Video glasses</b> (XREAL, VITURE, RayNeo, Rokid): plug them in, switch them to 3D mode, then choose <b>Play on smart glasses → 3D side-by-side</b> or press <b>G</b> (<b>Shift+G</b> for half side-by-side).</li><li>Play with a mouse and keyboard or an Xbox / PlayStation controller; a click or A / ✕ selects what the centre dot is on. <b>Esc</b> returns to 2D.</li><li><b>AR and mixed-reality glasses</b> (Snap Spectacles, Android XR, Apple Vision Pro): open this page in the glasses’ browser and choose <b>Play on glasses</b>. Pinch to select. With no controllers, fly with your head: pinch to start, tilt to bank, look up or down to climb or descend.</li></ul></section>
      <section><h3>Phone VR (Google Cardboard)</h3><ul><li>On a phone, choose <b>Play in phone VR</b> or <b>Watch in phone VR</b>, turn the phone sideways and put it in your viewer.</li><li><b>Look</b> by turning your head. Hold the centre dot on a marker or menu button to select it, or press the viewer’s button.</li><li><b>Press and hold</b> to walk where you look; <b>tap the floor</b> to walk there; <b>double-tap</b> to recenter.</li><li><b>Flying</b>: tap to start, tilt your head to bank, look up or down to climb or descend.</li><li>Choose <b>Exit VR</b> on the floating menu, or tap ✕, to leave.</li></ul></section>
      <section><h3>Xbox &amp; PlayStation controllers</h3><ul><li>Connect by USB or Bluetooth and press any button.</li><li><b>Left stick</b> walks, <b>right stick</b> looks; click the left stick to run.</li><li><b>A / ✕</b> selects what the centre dot is on. <b>D-pad ← →</b> turns to the next marker.</li><li><b>LT / RT</b> (L2 / R2) zoom; click the right stick to reset.</li><li><b>LB / RB</b> (L1 / R1) previous / next station. <b>Y / △</b> jumps into the lesson panel’s buttons.</li><li><b>Menu / Options</b> pauses; in menus the <b>d-pad</b> moves, <b>A / ✕</b> chooses, <b>B / ○</b> goes back.</li><li><b>Flying</b>: left stick flies, RT / LT power, <b>d-pad ← →</b> rudder, A / ✕ start or pause, Y / △ cockpit or outside view, right stick looks around.</li></ul></section>
      <section><h3>Switch &amp; other gamepads</h3><ul><li>Nintendo Switch Pro and Joy-Con, 8BitDo, Stadia, Backbone, Razer Kishi, GameSir, Steam and SHIELD controllers work like the pads above.</li><li>On a Switch controller the <b>right button (A)</b> confirms and the <b>bottom button (B)</b> goes back. Change this under <b>Controllers → Button layout</b>.</li></ul></section>
      <section><h3>Flight sticks, yokes, throttles &amp; pedals</h3><ul><li>Plug in a joystick or HOTAS, a yoke, a throttle quadrant or rudder pedals, then press a button on each. You can use them all at once.</li><li>Open <b>Settings → Controllers</b> (or <b>Controllers</b> in the pause menu) to see each device. Choose <b>Set</b> next to an action and move the control or press the button to bind it. Tick <b>invert</b> if it works backwards.</li><li>Adjust the dead zone, sensitivity and response curve there too.</li><li>Keyboard rudder: <b>Q / E</b> (or <b>, / .</b>).</li></ul></section>
      <section><h3>Phone tilt steering</h3><ul><li>In the Fly station, tap <b>📱 Tilt to steer</b> (or turn it on under Controllers). On iPhone, allow motion access when asked.</li><li>Hold the phone how you like and start the flight: that becomes level. Turn it like a steering wheel to bank; tip the top away to dive and toward you to climb.</li></ul></section>
      <section><h3>Sky Challenge (Fly station)</h3><ul><li>Choose a <b>ring race</b> on one of four training routes, a <b>star hunt</b> or the <b>landing challenge</b> from the lesson panel.</li><li>Pick from 19 aircraft, from an ultralight and a stunt biplane to a warbird, a four-turboprop cargo plane, a jumbo jet, afterburning fighters (including generated jets and a <b>Mystery jet</b> that is new every time) and a stealth flying wing, over 13 locations including Roof of the World (an 8,800 m summit) and Golden Bay with its red suspension bridge.</li><li>Choose <b>Campaign</b> for 12 missions in a row. Earn up to 3 stars on each; a star unlocks the next mission.</li><li>On High or Ultra quality the trainer cockpit uses HD gauges.</li><li>The gold arrow and light beam point to your next target. Beat par for gold, silver or bronze; best times and scores are saved.</li><li>In VR the controllers rumble on every ring and star.</li></ul></section>
    </div>`, { back, wide: true });
  }

  about(from) {
    const back = () => (from === 'title' ? this.close() : this.pause());
    this.modal('About First Flight', `<div class="about">
      <p><b>First Flight</b> v${VERSION} · an aviation careers and training experience by PenGame Publishing, LLC.</p>
      <p>First Flight is an educational simulation. It does not provide flight-training credit, airport access, certification or employment qualification. Follow your employer, airline or instructor and the approved documentation for real procedures.</p>
      <h3>Credits &amp; licenses</h3>
      <ul>
        <li>3D engine: <a href="https://threejs.org" target="_blank" rel="noopener">three.js</a> r180 (MIT License).</li>
        <li>WebXR controller models: WebXR Input Profiles (MIT License).</li>
        <li>Sky lighting: HDR images from <a href="https://polyhaven.com" target="_blank" rel="noopener">Poly Haven</a> (CC0).</li>
        <li>Textures, aircraft, vehicles, scenery, sounds and interface: original work for First Flight.</li>
        <li>Photoreal people and 3D models: generated for First Flight with Higgsfield AI.</li>
        <li>All aircraft, airlines and liveries are fictional.</li>
      </ul>
      <p><a href="privacy.html" target="_blank" rel="noopener">Privacy policy</a> · <a href="terms.html" target="_blank" rel="noopener">Terms of use</a></p>
    </div>`, { back });
  }
}
