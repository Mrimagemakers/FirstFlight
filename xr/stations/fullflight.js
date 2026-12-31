// Full flights: line up on runway 09, take off from a standstill, climb, cruise a route past the world's
// landmarks, descend, fly the approach and land back on the runway. Tower calls guide each phase (spoken
// when engine sound is on), and the flight is scored on the route, the landing and the time.
import * as THREE from 'three';

const FT = 0.3048;
const RWY = { x: 0, start: -1060, end: -2560, tdz: [-1110, -1500] };
const PHASES = ['Ready', 'Takeoff roll', 'Climb', 'Cruise', 'Descent', 'Final approach', 'Rollout', 'Arrived'];

/** Route for a world: from its scenic tour when it has one, else down the valley and back. */
export function routeFor(region, tours) {
  const t = Object.values(tours).find(x => x.region === region);
  const pts = (t ? t.pts : [[0, 0, -5200, 'Valley waypoint ALPHA'], [-300, 0, -10800, 'Valley waypoint BRAVO'], [200, 0, -16000, 'Far end of the valley: turn back']]).map(([x, , z, cap], i) => ({ x, z, name: `WP${i + 1}`, cap }));
  return { name: t ? t.name : 'Valley circuit', pts };
}

export class FullFlight {
  constructor(st, modes) { this.st = st; this.modes = modes; this.active = false; }
  get g() { return this.st.game; }
  get ui() { return this.st.lab.ui; }

  start(route) {
    const st = this.st, s = st.state, A = this.g.ac;
    this.route = route; this.active = true; this.phase = 0; this.wp = 0; this.t = 0; this.score = null; this.landed = null;
    // cruise altitude: clear the highest ground on the route by 1,500 ft, rounded up to 500 ft
    let hi = 0; for (const p of route.pts) hi = Math.max(hi, st.height(p.x, p.z));
    this.alt = Math.max(A.model === 'jet' ? 8000 : 3500, Math.ceil((hi / FT + 1500) / 500) * 500);
    // standing on the threshold, engines at idle
    Object.assign(s, { x: RWY.x, z: RWY.start, heading: 90, pitch: 0, bank: 0, speed: 0, vs: 0, throttle: 0, onGround: true, takeoff: true, stall: false });
    s.y = st.height(s.x, s.z) + this.g.gearHeight();
    this.vr = Math.max(A.stall + 8, 45);
    // a brisk roll at full power: light aircraft lift off in ~450 m, jets in ~1,100 m (the runway is 1,500 m)
    this.acc = Math.pow((this.vr + 12) * 0.5144, 2) / (2 * (A.model === 'jet' ? 1100 : 450)) / 0.5144;
    st.running = true;
    this.say(`Tower: ${A.name}, runway zero nine, cleared for takeoff. Full power, rotate at ${Math.round(this.vr)} knots.`);
  }
  stop() { this.active = false; const s = this.st.state; s.takeoff = false; this.st.timeScale = 1; }

  /** Ground physics while rolling for takeoff or after touchdown; called from the flight model. */
  ground(s, inp, dt) {
    const v = s.speed * 0.5144, h = s.heading * Math.PI / 180;
    if (s.takeoff) {
      const a = s.throttle * this.acc - (s.throttle < 0.15 ? 4 : 0.4);
      s.speed = Math.max(0, s.speed + a * dt);
      s.heading = 90 + THREE.MathUtils.clamp((s.heading - 90) + ((inp.yaw || 0) + inp.roll * 0.5) * 6 * dt, -8, 8);
      s.pitch = THREE.MathUtils.lerp(s.pitch, s.speed > this.vr * 0.9 && inp.pitch > 0.1 ? 4 : 0, dt * 2);
      if (this.phase === 0 && s.speed > 3) this.next(1);
      if (s.speed >= this.vr && (inp.pitch > 0.15 || s.speed > this.vr + 10)) {
        s.onGround = false; s.takeoff = false; s.pitch = Math.max(s.pitch, 7); s.y += 0.6; s.vs = 600;
        this.say(`Departure: positive climb. Climb and maintain ${this.alt.toLocaleString()} feet.`); this.next(2);
      }
    } else {
      s.throttle = 0; s.speed = Math.max(0, s.speed - dt * (this.g.ac.stall > 90 ? 9 : 7));
    }
    s.x += -Math.cos(h) * v * dt; s.z += -Math.sin(h) * v * dt; s.vs = 0; s.agl = 0;
    s.y = this.st.height(s.x, s.z) + this.g.gearHeight();
    if (s.takeoff && s.z < RWY.end) this.fail('Ran off the end of the runway · use full power and rotate at ' + Math.round(this.vr) + ' kt');
  }

  /** Touchdown on runway 09 during the final approach (scored like the landing challenge). */
  touchdown(s) {
    if (!this.active || this.phase < 4) return false;
    const onRunway = Math.abs(s.x) < 15 && s.z < RWY.start + 20 && s.z > RWY.end;
    if (!onRunway) return false;
    if (this.landed) return true;
    const vs = s.vs, bank = Math.abs(s.bank), cl = Math.abs(s.x);
    if (vs < -900 || bank > 12 || s.pitch < -6) return false;
    const tdz = s.z < RWY.tdz[0] && s.z > RWY.tdz[1] ? 1 : s.z <= RWY.tdz[1] && s.z > -1900 ? 0.6 : 0.2;
    const score = Math.round(Math.max(0, 100 - Math.max(0, -vs - 60) / 6) * 0.45 + Math.max(0, 100 - cl * 7) * 0.3 + tdz * 25 - bank * 2);
    this.landed = { score, vs: Math.round(vs) };
    s.y = this.st.height(s.x, s.z) + this.g.gearHeight(); s.pitch = 1; s.bank = 0; s.vs = 0; s.onGround = true; s.takeoff = false;
    this.say(`Tower: welcome back. Landing score ${score}. Exit the runway when able.`); this.next(6);
    return true;
  }

  next(p) { this.phase = p; this.st.panel(); }
  fail(msg) { this.active = false; this.st.state.takeoff = false; this.st.state.onGround = false; this.ui.toast(msg, 'bad'); this.result = msg; this.st.running = false; this.st.timeScale = 1; this.st.panel(); }
  say(text) {
    this.ui.toast(text, 'good'); this.lastCall = text;
    if (this.st.sound && window.speechSynthesis) { try { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(text.replace(/^[A-Za-z]+: /, '')); u.rate = 1.08; u.pitch = 0.9; speechSynthesis.speak(u); } catch { /* speech unavailable */ } }
  }

  update(dt) {
    if (!this.active) return;
    const st = this.st, s = st.state, g = this.g, alt = s.y / FT;
    if (st.running) this.t += dt;
    let target = null;
    if (this.phase <= 1) { target = new THREE.Vector3(0, st.height(0, RWY.end) + 60, RWY.end); st.status = `${PHASES[this.phase]} · ${Math.round(s.speed)} kt · rotate at ${Math.round(this.vr)} kt`; st.statusFrac = Math.min(1, s.speed / this.vr); }
    else if (this.phase === 2) {
      const p = this.route.pts[0]; target = new THREE.Vector3(p.x, this.alt * FT, p.z);
      st.status = `Climb to ${this.alt.toLocaleString()} ft · now ${Math.round(alt).toLocaleString()} ft`; st.statusFrac = Math.min(1, alt / this.alt);
      if (alt > this.alt - 250) { this.say(`Center: level ${this.alt.toLocaleString()}. Proceed direct ${this.route.pts[0].name}.`); this.next(3); }
    } else if (this.phase === 3) {
      const p = this.route.pts[this.wp]; target = new THREE.Vector3(p.x, Math.max(this.alt * FT, st.height(p.x, p.z) + 300), p.z);
      const d = Math.hypot(s.x - p.x, s.z - p.z);
      st.status = `Cruise · ${p.name} in ${(d / 1852).toFixed(1)} NM · ${this.wp + 1} of ${this.route.pts.length}${st.timeScale > 1 ? ` · ${st.timeScale}× time` : ''}`; st.statusFrac = this.wp / this.route.pts.length;
      if (d < 600) {
        this.ui.toast(p.cap || `${p.name} passed`, 'good');
        this.wp++;
        if (this.wp >= this.route.pts.length) { st.timeScale = 1; this.say('Approach: descend to two thousand feet, fly to the final approach fix, then follow the glidepath to runway zero nine.'); this.next(4); }
      }
    } else if (this.phase === 4) {
      const fz = 7000, fy = st.height(0, fz) + 2000 * FT; target = new THREE.Vector3(0, fy, fz);
      const d = Math.hypot(s.x, s.z - fz);
      st.status = `Descent · final approach fix in ${(d / 1852).toFixed(1)} NM · ${Math.round(alt).toLocaleString()} ft`;
      if (d < 900) { this.say('Tower: runway zero nine, cleared to land.'); this.next(5); }
    } else if (this.phase === 5) {
      target = new THREE.Vector3(0, st.height(0, -1200) + 6, -1200);
      const d = Math.hypot(s.x, s.z + 1200), gs = Math.atan((s.y - st.height(0, -1200) - 6) / Math.max(1, d)) * 180 / Math.PI;
      st.status = `Final · ${(d / 1852).toFixed(1)} NM · glidepath ${gs > 3.6 ? 'high' : gs < 2.4 ? 'low' : 'on'} · ${Math.round(s.vs)} ft/min`; st.statusFrac = 1 - Math.min(1, d / 9000);
    } else if (this.phase === 6) {
      st.status = `Rollout · ${Math.round(s.speed)} kt`;
      if (s.speed < 20) this.finish();
    }
    g.pointArrow(st.skyTable?.active ? null : target);
  }

  finish() {
    const L = this.landed?.score || 0, mins = this.t / 60;
    this.score = Math.max(0, Math.round(400 + L * 5 + this.route.pts.length * 40 - Math.max(0, mins - 8) * 10));
    this.result = `Full flight complete · ${this.route.name} · landing ${L} · ${Math.floor(mins)}:${String(Math.round(this.t % 60)).padStart(2, '0')} · ${this.score} points`;
    this.phase = 7; this.active = false; this.st.running = false; this.st.timeScale = 1;
    this.modes.onFullFlightDone(this.score);
    this.st.panel();
  }
  get phaseName() { return PHASES[this.phase]; }
}
