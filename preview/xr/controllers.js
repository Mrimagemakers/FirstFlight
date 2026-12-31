// Extra controllers for First Flight: flight sticks and HOTAS, yokes, throttle quadrants, rudder pedals,
// Nintendo Switch and other gamepads, and phone tilt steering. Several devices work together (for example
// a yoke + throttle quadrant + pedals), and every flight action can be rebound on the Controls screen.
//
// The browser reports non-gamepad flight hardware with a "non-standard" layout, so axis numbers differ from
// one device to the next. The defaults below suit common devices; "Set" on the Controls screen learns any
// control by moving it.
const KEY = 'ff-controls';

export const ACTIONS = [
  // [key, label, type, prompt shown while learning]
  ['roll', 'Bank (roll)', 'axis', 'Move the stick or turn the yoke to the RIGHT'],
  ['pitch', 'Climb / dive (pitch)', 'axis', 'PULL the stick or yoke back toward you (nose up)'],
  ['yaw', 'Rudder (yaw)', 'axis', 'Push the RIGHT pedal or twist the stick right'],
  ['throttle', 'Throttle lever', 'axis', 'Push the throttle to FULL POWER'],
  ['throttleUp', 'Power up (button)', 'button', 'Press the button for more power'],
  ['throttleDown', 'Power down (button)', 'button', 'Press the button for less power'],
  ['yawLeft', 'Rudder left (button)', 'button', 'Press the button for left rudder'],
  ['yawRight', 'Rudder right (button)', 'button', 'Press the button for right rudder'],
  ['start', 'Start / pause flight', 'button', 'Press the button to start or pause'],
  ['view', 'Cockpit / outside view', 'button', 'Press the button to change the view'],
];
const AXES = ACTIONS.filter(a => a[2] === 'axis').map(a => a[0]);

// ------------------------------------------------------------------ device recognition
const FLIGHT = [
  ['pedals', /rudder|pedal|\btpr\b|tfrp|crosswind|\bmfg\b/i],
  ['throttle', /throttle|quadrant|bravo|\btq\b|twcs|tca q/i],
  ['yoke', /yoke|alpha flight|honeycomb alpha/i],
  ['stick', /joystick|hotas|t\.?\s?flight|t\.?16000|extreme 3d|x52|x56|warthog|vkb|virpil|winwing|gladiator|flight ?stick|fighterstick|cyborg|thrustmaster|saitek|sidewinder|\bhosas\b|\bjoy\b/i],
];
const PADS = [
  ['switch', 'Nintendo Switch controller', /057e|nintendo|pro controller|joy-?con/i],
  ['xbox', 'Xbox controller', /045e|xbox|xinput|microsoft/i],
  ['playstation', 'PlayStation controller', /054c|sony|playstation|dualsense|dualshock|^wireless controller/i],
  ['8bitdo', '8BitDo controller', /2dc8|8bitdo/i],
  ['stadia', 'Stadia controller', /stadia|18d1.*9400/i],
  ['backbone', 'Backbone controller', /backbone|358a/i],
  ['kishi', 'Razer Kishi', /kishi|razer|1532/i],
  ['gamesir', 'GameSir controller', /gamesir|3537/i],
  ['steam', 'Steam Controller', /28de|steam/i],
  ['luna', 'Luna controller', /\bluna\b|1949.*0419/i],
  ['shield', 'SHIELD controller', /0955|shield/i],
];
export const KIND_LABEL = { pad: 'Gamepad', stick: 'Flight stick / HOTAS', yoke: 'Flight yoke', throttle: 'Throttle quadrant', pedals: 'Rudder pedals' };

/** { kind: pad|stick|yoke|throttle|pedals, brand, name } for a Gamepad object. */
export function classify(gp) {
  const id = gp.id || '';
  const saved = config.devices[devKey(gp)]?.kind;
  for (const [kind, re] of FLIGHT) if (re.test(id)) return { kind: saved || kind, brand: kind, name: KIND_LABEL[kind] };
  for (const [brand, name, re] of PADS) if (re.test(id)) return { kind: saved || 'pad', brand, name };
  if (gp.mapping === 'standard' || (gp.buttons.length >= 12 && gp.axes.length >= 4)) return { kind: saved || 'pad', brand: 'generic', name: 'Controller' };
  return { kind: saved || 'stick', brand: 'stick', name: 'Flight controller' };
}
export const isFlightDevice = gp => classify(gp).kind !== 'pad';
const devKey = gp => (gp.id || 'device').replace(/\s+/g, ' ').trim().slice(0, 90);
const shortName = gp => (gp.id || 'Controller').replace(/\(.*?(vendor|STANDARD GAMEPAD).*?\)/gi, '').replace(/\s+/g, ' ').trim().slice(0, 48) || 'Controller';

function defaults(gp, kind) {
  const n = gp.axes.length, ax = (i, invert = false, extra = {}) => (i < n ? { axis: i, invert, ...extra } : null);
  if (kind === 'pad') { const sw = nintendoLayout(gp); return { roll: ax(0), pitch: ax(1), yaw: null, throttle: null, throttleUp: 7, throttleDown: 6, yawLeft: 14, yawRight: 15, start: sw ? 1 : 0, view: 3 }; }
  if (kind === 'stick') return { roll: ax(0), pitch: ax(1), yaw: n > 5 ? ax(5) : n > 3 ? ax(3) : null, throttle: ax(2, true), throttleUp: null, throttleDown: null, yawLeft: null, yawRight: null, start: 0, view: 1 };
  if (kind === 'yoke') return { roll: ax(0), pitch: ax(1), yaw: null, throttle: ax(2, true), throttleUp: null, throttleDown: null, yawLeft: null, yawRight: null, start: 0, view: 1 };
  if (kind === 'throttle') return { roll: null, pitch: null, yaw: null, throttle: ax(0, true), throttleUp: null, throttleDown: null, yawLeft: null, yawRight: null, start: null, view: null };
  return { roll: null, pitch: null, yaw: n > 2 ? ax(2) : ax(0), throttle: null, throttleUp: null, throttleDown: null, yawLeft: null, yawRight: null, start: null, view: null }; // pedals
}

// ------------------------------------------------------------------ settings
export const config = (() => {
  let c = {};
  try { c = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch { /* storage blocked */ }
  return Object.assign({ dead: 0.1, sens: 1, expo: 0.25, tilt: false, tiltSens: 1, nintendo: 'auto', devices: {} }, c);
})();
export function saveConfig() { try { localStorage.setItem(KEY, JSON.stringify(config)); } catch { /* storage blocked */ } }

/** The bindings for one device (saved ones, else the defaults for its kind). */
export function mapFor(gp) {
  const kind = classify(gp).kind;
  const d = config.devices[devKey(gp)];
  if (d && d.map && d.kind === kind) return d.map;
  return defaults(gp, kind);
}
export function setBinding(gp, action, value) {
  const kind = classify(gp).kind, k = devKey(gp);
  const map = { ...mapFor(gp), [action]: value };
  config.devices[k] = { kind, map };
  saveConfig();
}
export function setKind(gp, kind) {
  config.devices[devKey(gp)] = { kind, map: defaults(gp, kind) };
  saveConfig();
}
export function resetDevice(gp) { delete config.devices[devKey(gp)]; saveConfig(); }

/** Nintendo layout: the right face button confirms, the bottom one goes back (as on a Switch). */
export function nintendoLayout(gp) {
  if (config.nintendo === 'on') return true;
  if (config.nintendo === 'off' || !gp) return false;
  return classify(gp).brand === 'switch';
}

export function connectedPads() { return [...(navigator.getGamepads?.() || [])].filter(g => g && g.connected); }

// ------------------------------------------------------------------ shaping
function shape(v) {
  const d = config.dead, a = Math.abs(v);
  if (a < d) return 0;
  let y = (a - d) / (1 - d);
  y = Math.pow(y, 1 + config.expo * 1.6) * config.sens;
  return Math.sign(v) * Math.min(1, y);
}

// ------------------------------------------------------------------ phone tilt steering
const tilt = { q: null, q0: null, on: false, listening: false };
const quat = (alpha, beta, gamma, orient) => {
  // device orientation → quaternion in the phone's own frame (x right, y up the screen, z out of the screen)
  const d = Math.PI / 180, [x, y, z] = [beta * d, alpha * d, -gamma * d];
  const c1 = Math.cos(x / 2), c2 = Math.cos(y / 2), c3 = Math.cos(z / 2), s1 = Math.sin(x / 2), s2 = Math.sin(y / 2), s3 = Math.sin(z / 2);
  let q = [s1 * c2 * c3 + c1 * s2 * s3, c1 * s2 * c3 - s1 * c2 * s3, c1 * c2 * s3 - s1 * s2 * c3, c1 * c2 * c3 + s1 * s2 * s3]; // YXZ
  const o = -orient * d / 2;
  return qmul(q, [0, 0, Math.sin(o), Math.cos(o)]);
};
function qmul(a, b) {
  const [ax, ay, az, aw] = a, [bx, by, bz, bw] = b;
  return [ax * bw + aw * bx + ay * bz - az * by, ay * bw + aw * by + az * bx - ax * bz, az * bw + aw * bz + ax * by - ay * bx, aw * bw - ax * bx - ay * by - az * bz];
}
const qinv = q => [-q[0], -q[1], -q[2], q[3]];
function onOrient(e) {
  if (e.alpha == null && e.beta == null) return;
  const orient = (screen.orientation?.angle ?? window.orientation ?? 0) || 0;
  tilt.q = quat(e.alpha || 0, e.beta || 0, e.gamma || 0, orient);
  if (!tilt.q0) tilt.q0 = tilt.q;
}
export const tiltSupported = () => typeof window !== 'undefined' && 'DeviceOrientationEvent' in window && (matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0);
/** Turn tilt steering on or off. Call from a tap: iPhone and iPad ask for motion permission. */
export async function setTilt(on) {
  if (on) {
    const DOE = window.DeviceOrientationEvent;
    if (DOE && typeof DOE.requestPermission === 'function') {
      const r = await DOE.requestPermission().catch(() => 'denied');
      if (r !== 'granted') { config.tilt = false; saveConfig(); return false; }
    }
    if (!tilt.listening) { addEventListener('deviceorientation', onOrient); tilt.listening = true; }
    tilt.q0 = null;
  }
  config.tilt = !!on; saveConfig();
  return config.tilt;
}
/** Hold the phone how you like to fly and call this: that becomes level flight. */
export function calibrateTilt() { tilt.q0 = tilt.q; }
export function readTilt() {
  if (!config.tilt) return null;
  if (!tilt.listening) { addEventListener('deviceorientation', onOrient); tilt.listening = true; }
  if (!tilt.q || !tilt.q0) return null;
  const [x, y, z, w] = qmul(qinv(tilt.q0), tilt.q);
  // YXZ Euler of the relative rotation: x = tilt the top edge toward/away, z = turn like a steering wheel
  const m21 = 2 * (y * z - w * x);
  const ex = Math.asin(Math.max(-1, Math.min(1, -m21)));
  const ez = Math.atan2(2 * (x * y + w * z), 1 - 2 * (x * x + z * z));
  const k = config.tiltSens;
  const f = (v, lo, hi) => (Math.abs(v) < lo ? 0 : Math.sign(v) * Math.min(1, (Math.abs(v) - lo) / (hi - lo)));
  return { roll: f(-ez * k, 0.06, 0.5), pitch: f(ex * k, 0.06, 0.45) };
}

// ------------------------------------------------------------------ flight input from every device
const prevButtons = new Map(); // device index → pressed[]
const restAxis = new Map();    // `${index}:${axis}` → value when first seen (absolute throttles wait until moved)
/** Combined flight input from all controllers. `menuOpen` stops buttons and sticks steering behind menus. */
export function flightInput(menuOpen = false) {
  const out = { roll: 0, pitch: 0, yaw: 0, thrRate: 0, thrAbs: null, start: false, view: false, devices: 0 };
  for (const gp of connectedPads()) {
    const map = mapFor(gp);
    const prev = prevButtons.get(gp.index) || [];
    const down = gp.buttons.map(b => b.pressed);
    prevButtons.set(gp.index, down);
    if (menuOpen) continue;
    out.devices++;
    const pick = (cur, v) => (Math.abs(v) > Math.abs(cur) ? v : cur);
    for (const a of ['roll', 'pitch', 'yaw']) {
      const b = map[a];
      if (!b || gp.axes[b.axis] == null) continue;
      out[a] = pick(out[a], shape(gp.axes[b.axis] * (b.invert ? -1 : 1)));
    }
    const t = map.throttle;
    if (t && gp.axes[t.axis] != null) {
      const raw = gp.axes[t.axis], k = gp.index + ':' + t.axis;
      if (!restAxis.has(k)) restAxis.set(k, raw);
      if (restAxis.get(k) !== true && Math.abs(raw - restAxis.get(k)) > 0.06) restAxis.set(k, true);
      if (restAxis.get(k) === true) out.thrAbs = Math.max(0, Math.min(1, ((t.invert ? -raw : raw) + 1) / 2));
    }
    const val = i => (i == null ? 0 : gp.buttons[i]?.value || (gp.buttons[i]?.pressed ? 1 : 0));
    out.thrRate += val(map.throttleUp) - val(map.throttleDown);
    const yb = val(map.yawRight) - val(map.yawLeft);
    if (yb) out.yaw = pick(out.yaw, yb);
    const hit = i => i != null && down[i] && !prev[i];
    if (hit(map.start)) out.start = true;
    if (hit(map.view)) out.view = true;
  }
  return out;
}

// ------------------------------------------------------------------ Controls screen
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const describe = (b, type) => (b == null ? '—' : type === 'axis' ? `Axis ${b.axis}${b.invert ? ' (inverted)' : ''}` : `Button ${b}`);

/** Builds the Controls screen (a DOM element for Shell.modal). */
export function controlsScreen(ui) {
  const root = document.createElement('div');
  root.className = 'controls-screen';
  let learning = null; // { index, action, type, base:{axes,buttons}, t }
  let sel = null;      // selected device index
  const toast = (m) => ui?.toast?.(m);

  const render = () => {
    document.body.toggleAttribute('data-learning', !!learning); // the gamepad menu navigation pauses while learning
    const pads = connectedPads();
    if (sel == null || !pads.some(p => p.index === sel)) sel = pads[0]?.index ?? null;
    const gp = pads.find(p => p.index === sel);
    const info = gp ? classify(gp) : null;
    const map = gp ? mapFor(gp) : null;
    root.innerHTML = `
      <p class="cs-lead">Plug in or pair a controller and press any button on it. Use as many as you like at once: a stick or yoke for banking and climbing, a throttle quadrant for power and pedals for the rudder.</p>
      ${pads.length ? `<div class="cs-devices" role="tablist">${pads.map(p => { const c = classify(p); return `<button type="button" role="tab" data-dev="${p.index}" class="${p.index === sel ? 'on' : ''}" aria-selected="${p.index === sel}"><b>${esc(c.name)}</b><small>${esc(shortName(p))}</small></button>`; }).join('')}</div>` : '<div class="cs-empty"><b>No controller found yet.</b><span>Connect one by USB or Bluetooth, then press a button on it. Supported: Xbox, PlayStation, Nintendo Switch Pro and Joy-Con, 8BitDo, Stadia, Backbone, Razer Kishi, GameSir and most other gamepads, plus flight sticks and HOTAS, yokes, throttle quadrants and rudder pedals.</span></div>'}
      ${gp ? `<div class="cs-dev">
        <label>This device is a<select data-kind>${Object.entries(KIND_LABEL).map(([k, l]) => `<option value="${k}" ${info.kind === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
        <table class="cs-map"><thead><tr><th>Action</th><th>Bound to</th><th>Live</th><th></th></tr></thead><tbody>
        ${ACTIONS.map(([k, label, type]) => `<tr data-row="${k}"><td>${label}</td><td>${describe(map[k], type)}${type === 'axis' && map[k] ? ` <label class="cs-inv"><input type="checkbox" data-inv="${k}" ${map[k].invert ? 'checked' : ''}> invert</label>` : ''}</td><td><i class="cs-live" data-live="${k}"><i></i></i></td><td class="cs-btns"><button type="button" data-learn="${k}" class="ghost">${learning?.action === k ? 'Listening…' : 'Set'}</button><button type="button" data-clear="${k}" class="ghost" aria-label="Clear ${label}">✕</button></td></tr>`).join('')}
        </tbody></table>
        <div class="cs-prompt" ${learning ? '' : 'hidden'}>${learning ? esc(ACTIONS.find(a => a[0] === learning.action)[3]) + ' · Esc or ✕ to cancel' : ''}</div>
        <button type="button" data-reset class="ghost">Reset this device to its defaults</button>
      </div>` : ''}
      <fieldset class="cs-tune"><legend>Feel</legend>
        <label>Dead zone<input type="range" min="0" max="0.3" step="0.01" value="${config.dead}" data-cfg="dead"><output>${Math.round(config.dead * 100)}%</output></label>
        <label>Sensitivity<input type="range" min="0.5" max="1.6" step="0.05" value="${config.sens}" data-cfg="sens"><output>${Math.round(config.sens * 100)}%</output></label>
        <label>Response curve<input type="range" min="0" max="1" step="0.05" value="${config.expo}" data-cfg="expo"><output>${config.expo < 0.1 ? 'Linear' : config.expo < 0.5 ? 'Gentle' : 'Soft centre'}</output></label>
        <label>Button layout<select data-cfg="nintendo">${[['auto', 'Automatic'], ['on', 'Nintendo (right button confirms)'], ['off', 'Xbox / PlayStation (bottom button confirms)']].map(([v, t]) => `<option value="${v}" ${config.nintendo === v ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
      </fieldset>
      ${tiltSupported() ? `<fieldset class="cs-tune"><legend>Phone tilt steering</legend>
        <label class="chk"><input type="checkbox" data-tilt ${config.tilt ? 'checked' : ''}> Tilt the phone to fly (turn it like a steering wheel to bank, tip it toward or away from you to climb or dive)</label>
        <label>Tilt sensitivity<input type="range" min="0.5" max="2" step="0.1" value="${config.tiltSens}" data-cfg="tiltSens"><output>${Math.round(config.tiltSens * 100)}%</output></label>
        <button type="button" data-calibrate class="ghost">Set level: hold the phone how you like and tap</button>
      </fieldset>` : ''}`;
    wire();
  };

  const wire = () => {
    root.querySelectorAll('[data-dev]').forEach(b => (b.onclick = () => { sel = +b.dataset.dev; learning = null; render(); }));
    const gp = () => connectedPads().find(p => p.index === sel);
    root.querySelector('[data-kind]')?.addEventListener('change', e => { setKind(gp(), e.target.value); render(); });
    root.querySelectorAll('[data-learn]').forEach(b => (b.onclick = () => {
      const g = gp(); if (!g) return;
      const a = ACTIONS.find(x => x[0] === b.dataset.learn);
      learning = { index: g.index, action: a[0], type: a[2], base: { axes: [...g.axes], buttons: g.buttons.map(x => x.pressed) }, t: performance.now() };
      render();
    }));
    root.querySelectorAll('[data-clear]').forEach(b => (b.onclick = () => { setBinding(gp(), b.dataset.clear, null); learning = null; render(); }));
    root.querySelectorAll('[data-inv]').forEach(c => (c.onchange = () => { const g = gp(), k = c.dataset.inv; setBinding(g, k, { ...mapFor(g)[k], invert: c.checked }); render(); }));
    root.querySelector('[data-reset]')?.addEventListener('click', () => { resetDevice(gp()); render(); toast('Device reset to its default controls'); });
    root.querySelectorAll('[data-cfg]').forEach(i => i.addEventListener(i.tagName === 'SELECT' ? 'change' : 'input', () => {
      config[i.dataset.cfg] = i.tagName === 'SELECT' ? i.value : +i.value; saveConfig();
      const o = i.nextElementSibling; if (o?.tagName === 'OUTPUT') o.textContent = i.dataset.cfg === 'expo' ? (config.expo < 0.1 ? 'Linear' : config.expo < 0.5 ? 'Gentle' : 'Soft centre') : Math.round(+i.value * 100) + '%';
    }));
    root.querySelector('[data-tilt]')?.addEventListener('change', async e => {
      const ok = await setTilt(e.target.checked);
      if (e.target.checked && !ok) { e.target.checked = false; toast('Motion access was not allowed. On iPhone, allow Motion & Orientation Access for this site.'); }
      else toast(ok ? 'Tilt steering on. Start a flight and turn the phone like a steering wheel.' : 'Tilt steering off');
    });
    root.querySelector('[data-calibrate]')?.addEventListener('click', () => { calibrateTilt(); toast('Level set'); });
  };

  // live meters + learning, while the screen is open
  let last = '';
  const tick = () => {
    if (!root.isConnected) { removeEventListener('keydown', onKey, true); document.body.removeAttribute('data-learning'); return; }
    const pads = connectedPads();
    const sig = pads.map(p => p.index + p.id).join('|');
    if (sig !== last) { last = sig; if (!learning) render(); }
    const gp = pads.find(p => p.index === sel);
    if (gp) {
      const map = mapFor(gp);
      for (const [k, , type] of ACTIONS) {
        const m = root.querySelector(`[data-live="${k}"] i`); if (!m) continue;
        const b = map[k]; let v = 0;
        if (b != null && type === 'axis') { const raw = gp.axes[b.axis] ?? 0; v = k === 'throttle' ? ((b.invert ? -raw : raw) + 1) / 2 : shape(raw * (b.invert ? -1 : 1)); }
        else if (b != null) v = gp.buttons[b]?.value || (gp.buttons[b]?.pressed ? 1 : 0);
        const centre = type === 'axis' && k !== 'throttle';
        m.parentElement.classList.toggle('centre', centre);
        if (centre) { m.style.left = (50 + Math.min(0, v) * 50) + '%'; m.style.width = Math.abs(v) * 50 + '%'; }
        else { m.style.left = '0'; m.style.width = Math.max(0, Math.min(1, v)) * 100 + '%'; }
      }
      if (learning && learning.index === gp.index && performance.now() - learning.t > 250) {
        const { base, action, type } = learning;
        if (type === 'axis') {
          let best = -1, delta = 0;
          gp.axes.forEach((v, i) => { const d = v - (base.axes[i] ?? 0); if (Math.abs(d) > 0.5 && Math.abs(d) > Math.abs(delta)) { best = i; delta = d; } });
          if (best >= 0) { setBinding(gp, action, { axis: best, invert: delta < 0 }); learning = null; render(); toast('Set to axis ' + best); }
        } else {
          const i = gp.buttons.findIndex((b, j) => b.pressed && !base.buttons[j]);
          if (i >= 0) { setBinding(gp, action, i); learning = null; render(); toast('Set to button ' + i); }
        }
      }
    }
    requestAnimationFrame(tick);
  };
  const onKey = e => { if (learning && e.key === 'Escape') { e.stopPropagation(); learning = null; render(); } };
  addEventListener('keydown', onKey, true);
  render();
  requestAnimationFrame(tick);
  return root;
}
