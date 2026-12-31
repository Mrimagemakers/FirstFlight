// Flight worlds: time of day and weather for every location, paint schemes for every aircraft, and rain.
import * as THREE from 'three';

/** Time of day. Each overrides the location's sun; 'auto' keeps the location's own light. */
export const TIMES = {
  auto: { name: 'Location default' },
  dawn: { name: 'Dawn', el: 5, az: 95, sunColor: 0xffbf8a, exposure: 0.62, fogTint: 0xd8b7a0, sky: { horizon: 0xf6b98f, zenith: 0x24427e } },
  morning: { name: 'Morning', el: 28, az: 120, sunColor: 0xfff0dc, exposure: 0.56 },
  noon: { name: 'Midday', el: 64, az: 180, sunColor: 0xfffaf0, exposure: 0.52 },
  golden: { name: 'Golden hour', el: 10, az: 250, sunColor: 0xffc890, exposure: 0.6, fogTint: 0xe2c19a, sky: { horizon: 0xffcf9e, zenith: 0x2b4f9a } },
  dusk: { name: 'Dusk', el: 2.5, az: 262, sunColor: 0xff9a64, exposure: 0.64, fogTint: 0x8f7f99, sky: { horizon: 0xf39a78, zenith: 0x1f2c5e } },
  night: { name: 'Night', night: true, env: 'moonless_golf', az: 30, el: -9, exposure: 1.15, sunColor: 0x8fa4d6, sunIntensity: 0.35, hemi: 0.22, envIntensity: 0.35, fogTint: 0x141a26, fogMul: 1.1 },
};
/** Weather: cloud cover, haze, cloud height and rain. */
export const WEATHER = {
  fair: { name: 'Fair' },
  clear: { name: 'Clear skies', clouds: 0.1, fogMul: 0.65 },
  scattered: { name: 'Scattered clouds', clouds: 0.55, fogMul: 0.9 },
  cloudy: { name: 'Cloudy', clouds: 0.9, fogMul: 1.35, belly: [0.56, 0.6, 0.66], sunMul: 0.75 },
  overcast: { name: 'Overcast', clouds: 1, fogMul: 2.2, cloudBase: 650, belly: [0.5, 0.53, 0.58], sunMul: 0.45, grey: 0.55 },
  rain: { name: 'Rain showers', clouds: 1, fogMul: 3.2, cloudBase: 550, belly: [0.42, 0.45, 0.5], sunMul: 0.35, grey: 0.7, rain: true },
};

/** The location merged with the chosen time and weather. */
export function conditions(base, time = 'auto', weather = 'fair') {
  const t = TIMES[time] || TIMES.auto, w = WEATHER[weather] || WEATHER.fair;
  const c = { ...base };
  if (time !== 'auto') {
    for (const k of ['el', 'az', 'sunColor', 'exposure', 'night', 'env', 'sunIntensity', 'hemi', 'envIntensity']) if (t[k] !== undefined) c[k] = t[k];
    if (!t.night) { c.night = false; delete c.sunIntensity; delete c.hemi; delete c.envIntensity; if (base.night) c.env = 'quarry_01'; }
    if (t.sky) c.sky = { ...t.sky };
    if (t.fogTint) c.fog = [new THREE.Color(base.fog[0]).lerp(new THREE.Color(t.fogTint), t.night ? 0.9 : 0.5).getStyle(), base.fog[1] * (t.fogMul || 1)];
  }
  if (w.clouds !== undefined) c.clouds = w.clouds;
  if (w.cloudBase) c.cloudBase = Math.min(c.cloudBase, w.cloudBase + Math.max(0, base.height * 0.15));
  if (w.fogMul) c.fog = [c.fog[0], c.fog[1] * w.fogMul];
  if (w.grey && !c.night) {
    c.fog = [new THREE.Color(c.fog[0]).lerp(new THREE.Color(0x9aa3ab), w.grey).getStyle(), c.fog[1]];
    c.sky = { zenith: new THREE.Color(0x56606c).lerp(new THREE.Color(0x3a4f73), 1 - w.grey).getHex(), horizon: 0xaeb6bd, glow: 0x9aa0a6 };
  }
  c.cloudBelly = w.belly; c.sunMul = w.sunMul || 1; c.rain = !!w.rain;
  return c;
}

// ------------------------------------------------------------------ paint schemes
export const LIVERIES = {
  factory: { name: 'Factory paint' },
  arctic: { name: 'Arctic white', color: 0xf2f4f6 },
  midnight: { name: 'Midnight blue', color: 0x24345a },
  racing: { name: 'Racing red', color: 0xc23a2c },
  sky: { name: 'Sky blue', color: 0x5aa5e0 },
  gold: { name: 'PenGame gold', color: 0xc9a466 },
  graphite: { name: 'Graphite', color: 0x50575f },
  emerald: { name: 'Emerald', color: 0x2f8a64 },
  coastTeal: { name: 'Coast teal pearl', color: 0x1fc6c4, pearl: true },
  sunsetPink: { name: 'Sunset pink pearl', color: 0xff5f9e, pearl: true },
  neonViolet: { name: 'Neon violet pearl', color: 0x7d4dff, pearl: true },
  pearlWhite: { name: 'Pearl white', color: 0xf5f3ef, pearl: true },
};
const store = () => { try { return JSON.parse(localStorage.getItem('ff-livery') || '{}'); } catch { return {}; } };
export const liveryFor = ac => store()[ac] || 'factory';
export function setLivery(ac, key) { const s = store(); s[ac] = key; try { localStorage.setItem('ff-livery', JSON.stringify(s)); } catch { /* storage blocked */ } }
/**
 * Repaint an aircraft: every clear-coated paint surface (see look.js) takes the scheme's colour; textured
 * paint is tinted. Glass, metal, rubber and markings are left alone. 'factory' restores the original.
 */
export function applyLivery(root, key) {
  const L = LIVERIES[key] || LIVERIES.factory;
  root?.traverse(o => {
    if (!o.isMesh) return;
    for (const m of [].concat(o.material)) {
      if (!m?.isMeshPhysicalMaterial || !m.userData.paint) continue;
      m.userData.baseColor ||= m.color.clone();
      // pearl schemes: a colour-shifting top coat with fine metallic flake
      m.iridescence = L.pearl ? 0.65 : 0; m.iridescenceIOR = 1.6; m.iridescenceThicknessRange = [200, 520];
      m.userData.baseMetal ??= m.metalness;
      m.metalness = L.pearl ? 0.35 : m.userData.baseMetal;
      m.needsUpdate = true;
      if (!L.color) m.color.copy(m.userData.baseColor);
      else {
        const c = new THREE.Color(L.color);
        // keep very dark trim dark, and let textured paint keep its markings by tinting rather than replacing
        const lum = m.userData.baseColor.r * 0.3 + m.userData.baseColor.g * 0.59 + m.userData.baseColor.b * 0.11;
        if (lum < 0.08) continue;
        m.color.copy(m.map ? c.lerp(new THREE.Color(1, 1, 1), 0.25) : c);
      }
    }
  });
}

// ------------------------------------------------------------------ rain
/** Rain streaks that fall around the camera (cheap: one LineSegments, recycled). */
export class Rain {
  constructor(parent, n = 2600) {
    this.n = n;
    const pos = new Float32Array(n * 6);
    this.geo = new THREE.BufferGeometry(); this.geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.lines = new THREE.LineSegments(this.geo, new THREE.LineBasicMaterial({ color: 0xbcc8d4, transparent: true, opacity: 0.45, depthWrite: false, fog: false }));
    this.lines.frustumCulled = false; this.lines.visible = false; parent.add(this.lines);
    this.seed = Array.from({ length: n }, () => [Math.random(), Math.random(), Math.random()]);
  }
  set visible(v) { this.lines.visible = v; }
  get visible() { return this.lines.visible; }
  update(dt, cam, vel) {
    if (!this.lines.visible) return;
    this.t = (this.t || 0) + dt;
    const p = this.geo.attributes.position.array, R = 60, fall = 14, c = cam.getWorldPosition(this.c ||= new THREE.Vector3());
    const vx = (vel?.x || 0) * 0.04, vz = (vel?.z || 0) * 0.04;
    for (let i = 0; i < this.n; i++) {
      const [a, b, d] = this.seed[i];
      const x = c.x + (a - 0.5) * R * 2, z = c.z + (b - 0.5) * R * 2;
      const y = c.y + R - ((d * R * 2 + this.t * fall * (0.8 + d * 0.4)) % (R * 2));
      p[i * 6] = x; p[i * 6 + 1] = y; p[i * 6 + 2] = z;
      p[i * 6 + 3] = x - vx; p[i * 6 + 4] = y - 1.4; p[i * 6 + 5] = z - vz;
    }
    this.geo.attributes.position.needsUpdate = true;
  }
}
