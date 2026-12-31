// Sky Challenge: the flying game built on the flight station. More places to fly, more aircraft, and game
// modes that reuse the training flight paths (the valley tour, the airport circuit and the heading-change
// route): ring races against the clock with medals and best times, a star hunt, and a landing challenge.
// Everything works on screens, in VR headsets (haptics, a 3D guide arrow, results on the VR panel) and in
// phone VR.
import * as THREE from 'three';
import { noise2, rand } from '../util.js';
import { buildAirliner } from '../models/airliner.js';
import { buildCraft, CRAFT_SPECS } from '../models/craft.js';
import { record as recordFlight } from '../rank.js';
import { fighterSpec, fighterPhysics, FIGHTER_SEEDS, STEALTH_SPEC } from '../models/fighters.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { polishAircraft } from '../look.js';
import { buildCockpitFor, PIT_TYPE, PIT_EYE_X } from '../models/cockpits.js';
import { applyLivery, liveryFor } from './worlds.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

// ------------------------------------------------------------------ drop-in aircraft models
// Put a GLB in assets/aircraft/ and list it in assets/aircraft/aircraft.json to replace a built-in
// aircraft (see assets/aircraft/README.md). It is sized and seated on the gear automatically.
let manifest = null;
const loadManifest = () => (manifest ||= fetch('assets/aircraft/aircraft.json', { cache: 'no-cache' }).then(r => (r.ok ? r.json() : {})).catch(() => ({})));
/** Bounding box of a part of the aircraft in the aircraft's own frame (ignores where it is flying). */
function localBox(plane, obj) {
  const p = plane.position.clone(), q = plane.quaternion.clone(), sc = plane.scale.clone();
  plane.position.set(0, 0, 0); plane.quaternion.identity(); plane.scale.set(1, 1, 1); plane.updateMatrixWorld(true);
  const b = new THREE.Box3().setFromObject(obj);
  plane.position.copy(p); plane.quaternion.copy(q); plane.scale.copy(sc); plane.updateMatrixWorld(true);
  return b;
}
const NOSE = { '+z': Math.PI, '-z': 0, '+x': Math.PI / 2, '-x': -Math.PI / 2 };

const FT = 0.3048;

// ------------------------------------------------------------------ aircraft
// roll/pitch: control rates (deg/s per full input). base + thr: target airspeed (kt) at idle → full power.
// vmin/vmax/stall in knots. vsK: climb from extra power (ft/min). ring: course scale. eye: cockpit or nose camera.
export const AIRCRAFT = {
  trainer: { name: 'Trainer', blurb: 'Forgiving four-seat trainer. The airplane from the training missions.', model: 'trainer', livery: 'navy', roll: 28, pitch: 9, base: 58, thr: 68, vmin: 40, vmax: 160, stall: 50, vsK: 700, maxBank: 45, maxPitch: 18, ring: 1, chase: 14 },
  aerobat: { name: 'Aerobatic', blurb: 'Light, fast and very responsive, with a smoke system for display flying.', model: 'trainer', livery: 'display', roll: 72, pitch: 16, base: 72, thr: 112, vmin: 48, vmax: 230, stall: 52, vsK: 1500, maxBank: 88, maxPitch: 38, ring: 0.85, chase: 13, smoke: true },
  bush: { name: 'Bush plane', blurb: 'Slow and steady with a huge climb rate: ideal for valleys and short strips.', model: 'trainer', livery: 'bush', roll: 24, pitch: 11, base: 44, thr: 62, vmin: 34, vmax: 130, stall: 37, vsK: 1150, maxBank: 45, maxPitch: 22, ring: 1, chase: 14 },
  bizjet: { name: 'Business jet', blurb: 'A fast twin-engine jet. Plan your turns early: it covers ground quickly.', model: 'jet', scale: 0.42, accent: '#2a2f38', accent2: '#b88b4a', title: 'SKYLINE', roll: 30, pitch: 7, base: 150, thr: 320, vmin: 115, vmax: 470, stall: 110, vsK: 3000, maxBank: 50, maxPitch: 20, ring: 1.7, chase: 34, eye: [0, 1.2, -7.6], contrail: true },
  jumbo: { name: 'Jumbo 4-jet', blurb: 'The queen of long haul: four engines, an upper deck and a lot of momentum. Start turns early and fly gently.', model: 'craft', roll: 12, pitch: 4.5, base: 150, thr: 340, vmin: 130, vmax: 500, stall: 135, vsK: 2300, maxBank: 30, maxPitch: 15, ring: 2.5, chase: 105, eye: [0, 2.6, -30.6], contrail: true, trail: [20.5, -2.6, 9], heavy: true },
  cargo: { name: 'Cargo hauler', blurb: 'A four-turboprop military-style transport. Rugged, steady and happy down low.', model: 'craft', roll: 18, pitch: 6, base: 110, thr: 210, vmin: 95, vmax: 330, stall: 98, vsK: 1900, maxBank: 40, maxPitch: 18, ring: 1.6, chase: 46, eye: [0, 1.3, -12.6], heavy: true },
  fighter: { name: 'Strike fighter', blurb: 'Twin-engine carrier-style jet: huge roll rate, afterburners and blistering speed.', model: 'craft', roll: 160, pitch: 22, base: 200, thr: 450, vmin: 150, vmax: 650, stall: 140, vsK: 6000, maxBank: 88, maxPitch: 45, ring: 2.0, chase: 26, eye: [0, 0.95, -4.4], contrail: true, trail: [0.55, -0.05, 8.8], afterburner: true },
  classic: { name: 'Classic airliner', blurb: 'A 1930s-style twin-radial taildragger airliner. Slow, honest and charming.', model: 'craft', roll: 20, pitch: 7, base: 95, thr: 130, vmin: 70, vmax: 220, stall: 72, vsK: 1100, maxBank: 40, maxPitch: 18, ring: 1.3, chase: 32, eye: [0, 0.78, -8.5] },
  warbird: { name: 'Warbird', blurb: 'A 1940s single-engine fighter. Fast, agile and loud.', model: 'craft', roll: 85, pitch: 15, base: 140, thr: 240, vmin: 90, vmax: 360, stall: 92, vsK: 2800, maxBank: 85, maxPitch: 35, ring: 1.4, chase: 17, eye: [0, 0.88, -0.6], smoke: true, smokeAt: [0, -0.2, 5] },
  biplane: { name: 'Stunt biplane', blurb: 'A tiny aerobatic biplane that rolls almost instantly. Smoke on!', model: 'craft', roll: 150, pitch: 20, base: 70, thr: 110, vmin: 50, vmax: 180, stall: 52, vsK: 2200, maxBank: 88, maxPitch: 40, ring: 0.8, chase: 10, eye: [0, 0.65, 0.25], smoke: true, smokeAt: [0, -0.1, 3] },
  ultralight: { name: 'Ultralight', blurb: 'Low and slow with a pusher prop and a huge view. Perfect for sightseeing.', model: 'craft', roll: 30, pitch: 10, base: 30, thr: 32, vmin: 22, vmax: 65, stall: 24, vsK: 700, maxBank: 40, maxPitch: 20, ring: 0.8, chase: 9, eye: [0, 0.38, -0.75] },
  airliner: { name: 'Airliner', blurb: 'The First Flight twin-jet airliner. Smooth, heavy and stable: fly it like a pro.', model: 'jet', scale: 1, accent: '#0f3d5c', accent2: '#c9964f', title: 'FIRST FLIGHT', roll: 15, pitch: 5, base: 140, thr: 330, vmin: 125, vmax: 490, stall: 128, vsK: 2600, maxBank: 35, maxPitch: 16, ring: 2.1, chase: 70, eye: [0, 2.6, -17.6], contrail: true },
  interceptor: { name: 'Interceptor', blurb: 'A sleek single-seat jet fighter with a bubble canopy. Very fast, very sharp, afterburner on tap.', model: 'craft', roll: 175, pitch: 24, base: 210, thr: 470, vmin: 150, vmax: 680, stall: 140, vsK: 6500, maxBank: 88, maxPitch: 45, ring: 2.0, chase: 26, eye: [0, 1.05, -5.0], contrail: true, trail: [0, 0, 9.6], afterburner: true },
  'interceptor-desert': { name: 'Interceptor (desert)', blurb: 'The interceptor in a sand-and-brown desert scheme.', model: 'craft', roll: 175, pitch: 24, base: 210, thr: 470, vmin: 150, vmax: 680, stall: 140, vsK: 6500, maxBank: 88, maxPitch: 45, ring: 2.0, chase: 26, eye: [0, 1.05, -5.0], contrail: true, trail: [0, 0, 9.6], afterburner: true },
  stealth: { name: 'Stealth bomber', blurb: 'A huge flying wing. Smooth and stately, with long range and a slow roll: plan ahead.', model: 'craft', roll: 22, pitch: 6, base: 160, thr: 300, vmin: 135, vmax: 480, stall: 130, vsK: 2600, maxBank: 45, maxPitch: 20, ring: 2.3, chase: 70, eye: [0, 1.6, -9.5], contrail: true, trail: [3, 0.3, 6], heavy: true },
};

// Generated jets: each is a fixed seed from the random fighter generator (see models/fighters.js).
const GENERATED = {
  peregrine: ['Peregrine', 'A generated jet fighter: light, quick and eager in the turn.'],
  shrike: ['Shrike', 'A generated jet fighter with its own wing and tail layout.'],
  kestrel: ['Kestrel', 'A generated jet fighter: a third design from the same family.'],
};
for (const [k, [name, blurb]] of Object.entries(GENERATED)) {
  CRAFT_SPECS[k] = fighterSpec(FIGHTER_SEEDS[k], k);
  AIRCRAFT[k] = fighterPhysics(CRAFT_SPECS[k], name, blurb);
}
/** "Mystery jet": a new random design each time it is chosen. */
AIRCRAFT.mystery = { ...fighterPhysics(fighterSpec(1, 'mystery'), 'Mystery jet', 'Rolls a brand-new jet fighter design every time you pick it.'), mystery: true };
CRAFT_SPECS.interceptor = fighterSpec(101, 'interceptor');
CRAFT_SPECS['interceptor-desert'] = fighterSpec(101, 'interceptor-desert');
CRAFT_SPECS.stealth = STEALTH_SPEC;

// ------------------------------------------------------------------ new places to fly
export const EXTRA_REGIONS = {
  desert: { dry: 1, fields: 0, name: 'Golden Dunes', env: 'spruit_sunrise', az: 110, el: 30, turb: 4, ray: 1.1, exposure: 0.55, fog: ['#e2cfae', 0.000035], grass: [1.3, 1.05, 0.66], rock: [1.3, 0.85, 0.6], sand: [0.98, 0.78, 0.52], snow: 99999, height: 900, water: -9999, waterColor: 0x3c7c78, trees: 0.03, clouds: 0.1, cloudBase: 2800, sunColor: 0xffe6c2 },
  volcano: { fields: 0.2, name: 'Volcano Bay', env: 'pedestrian_overpass', az: 230, el: 48, turb: 2.6, ray: 1.5, exposure: 0.55, fog: ['#bfdbe4', 0.00003], grass: [0.72, 1.1, 0.6], rock: [0.62, 0.58, 0.58], sand: [0.92, 0.85, 0.66], snow: 99999, height: 600, water: 0, waterColor: 0x0f6d82, trees: 1.0, clouds: 0.45, cloudBase: 1500, sunColor: 0xfff4e2 },
  arctic: { fields: 0, name: 'Glacier Fjords', env: 'blouberg_sunrise', az: 160, el: 14, turb: 3, ray: 1.8, exposure: 0.62, fog: ['#c7d3dc', 0.00004], grass: [0.82, 0.92, 0.86], rock: [0.8, 0.84, 0.92], sand: [0.6, 0.6, 0.62], snow: 260, height: 2300, water: -18, waterColor: 0x23495a, trees: 0.18, clouds: 0.5, cloudBase: 1900, sunColor: 0xffead6 },
  metro: { fields: 0.1, name: 'Harbor City', env: 'venice_sunset', az: 245, el: 11, turb: 5, ray: 2.4, exposure: 0.6, fog: ['#b7a99c', 0.000045], grass: [0.85, 0.95, 0.72], rock: [0.9, 0.88, 0.86], sand: [0.78, 0.72, 0.6], snow: 99999, height: 380, water: 0, waterColor: 0x264f60, trees: 0.45, clouds: 0.3, cloudBase: 1800, sunColor: 0xffc88e, city: 1 },
  himalaya: { fields: 0, name: 'Roof of the World', env: 'quarry_01', az: 150, el: 34, turb: 1.6, ray: 0.9, exposure: 0.58, fog: ['#b9c8d8', 0.000018], grass: [0.78, 0.86, 0.62], rock: [0.66, 0.64, 0.66], sand: [0.7, 0.66, 0.6], snow: 3600, height: 5200, water: -9999, waterColor: 0x2f5866, trees: 0.12, clouds: 0.55, cloudBase: 4200, sunColor: 0xfff2e6, peak: true },
  bay: { fields: 0.15, name: 'Golden Bay', env: 'venice_sunset', az: 255, el: 18, turb: 3.5, ray: 1.6, exposure: 0.6, fog: ['#cdbfae', 0.000038], grass: [0.9, 0.98, 0.62], rock: [0.82, 0.74, 0.64], sand: [0.88, 0.8, 0.64], snow: 99999, height: 420, water: 0, waterColor: 0x1d4b5c, trees: 0.55, clouds: 0.35, cloudBase: 900, sunColor: 0xffd2a0, city: 1, cityBlocks: [[350, -9600, 650, 240], [-700, -7600, 450, 110], [600, -5200, 380, 80]], bridge: true },
  palm: { fields: 0.05, name: 'Palm Coast', env: 'venice_sunset', az: 262, el: 9, turb: 6, ray: 2.6, exposure: 0.74, fog: ['#d9a59a', 0.00004], grass: [0.9, 1.12, 0.62], rock: [0.96, 0.9, 0.86], sand: [1.4, 1.22, 0.96], snow: 99999, height: 120, beach: 1, water: 0, waterColor: 0x0f93a6, trees: 0, clouds: 0.3, cloudBase: 1400, sunColor: 0xff9f72, city: 1, cityBlocks: [[1500, -6500, 650, 270], [1250, -9800, 480, 190], [900, -3900, 320, 95]], palms: true, neon: true, sky: { horizon: 0xff9a7a, zenith: 0x34337f, glow: 0xff6fa6 } },
  atlanta: { real: 'atlanta', fields: 0, name: 'Atlanta (real city)', env: 'pedestrian_overpass', az: 215, el: 40, turb: 3, ray: 1.4, exposure: 0.58, fog: ['#c4d4e0', 0.000022], grass: [0.9, 1, 0.7], rock: [0.9, 0.9, 0.9], sand: [0.8, 0.75, 0.6], snow: 99999, height: 0, water: -9999, waterColor: 0x1f5d73, trees: 0, clouds: 0.3, cloudBase: 1900, sunColor: 0xfff2e2 },
  night: { fields: 0.1, name: 'City Lights (night)', env: 'moonless_golf', az: 30, el: -9, turb: 1, ray: 0.4, exposure: 1.15, fog: ['#141a26', 0.00005], grass: [0.6, 0.7, 0.6], rock: [0.7, 0.72, 0.78], sand: [0.6, 0.58, 0.55], snow: 99999, height: 380, water: 0, waterColor: 0x0a1626, trees: 0.45, clouds: 0.2, cloudBase: 1800, sunColor: 0x8fa4d6, city: 1, night: true, sunIntensity: 0.35, hemi: 0.22, envIntensity: 0.35 },
};

/** Terrain height for the new regions (metres), or null to use the standard valley shape. */
export function extraHeight(key, x, z, n, detail, c) {
  if (key === 'desert') {
    const dune = (Math.sin(x * 0.0042 + Math.sin(z * 0.0011) * 2.6) * 0.5 + 0.5) * (0.6 + 0.4 * Math.sin(z * 0.0023 + x * 0.0004));
    const valley = Math.max(0, (Math.abs(x) - 1100) / 4500);
    const mesa = Math.min(1, valley) * Math.max(0, noise2(x * 0.00045, z * 0.0004) - 0.05) * c.height;
    return dune * 38 + n * 60 + detail * 0.3 + Math.round(mesa / 90) * 90;
  }
  if (key === 'volcano') {
    let h = (Math.sin(x * 0.0007) * Math.cos(z * 0.00057) + n * 0.6 - 0.4) * c.height;
    const isle = Math.max(0, 1 - Math.hypot(x / 950, (z + 1800) / 1600));
    h = Math.max(h, isle * 60 - 8);
    const dv = Math.hypot(x - 3800, z + 9500);
    const cone = Math.max(0, 1 - dv / 3600);
    h = Math.max(h, Math.pow(cone, 1.6) * 1500 - Math.max(0, 1 - dv / 420) * 260 + detail * cone);
    return h;
  }
  if (key === 'himalaya') {
    // a deep glacier valley with the airfield on its floor, sharp ridges and an 8,800 m summit to the north
    const ridge = 1 - Math.abs(noise2(x * 0.00016, z * 0.00016) * 2 - 1);
    const side = Math.min(1, Math.max(0, (Math.abs(x) - 700) / 5200));
    let h = 40 + n * 260 + detail * 1.4 + c.height * side * side * (0.35 + 0.65 * ridge * ridge);
    const dp = Math.hypot((x - 5200) / 1.15, z + 16500);
    h += 8800 * Math.pow(Math.max(0, 1 - dp / 7800), 2.1) * (0.9 + 0.1 * ridge);
    return h;
  }
  if (key === 'bay') {
    // rolling coastal hills, a long bay to the east, a narrow strait (spanned by the bridge) and the open sea
    const dx = x - 3500;
    const halfW = z > -11000 ? 2400 : z > -13200 ? 800 : 12000;
    const shore = Math.min(1, Math.max(0, (Math.abs(dx) - halfW + 250) / 500));
    const land = 30 + n * 160 + detail * 0.45 + Math.max(0, (-x - 600) / 4000) * c.height * (0.5 + noise2(x * 0.0005, z * 0.0004)) + (dx > 0 ? Math.min(1, dx / 6000) * 380 : 0);
    return land * shore + (-38 + detail * 0.05) * (1 - shore);
  }
  if (key === 'palm') {
    // flat coastal land, a wide beach to the east, the warm sea beyond and a chain of low keys offshore
    let h = 12 + Math.max(n, -0.5) * 8 + detail * 0.06;
    if (x > 1700) { const b = x < 2150 ? 6.5 + detail * 0.012 - (x - 1850) * 0.006 : 4.7 - (x - 2150) * 0.05, k = Math.min(1, (x - 1700) / 150); h = h * (1 - k) + b * k; } // a wide sand beach
    for (const [ix, iz, r] of [[5200, -8000, 650], [6600, -12000, 500], [4300, -14600, 420], [7400, -5200, 380]]) {
      const k = Math.max(0, 1 - Math.hypot(x - ix, z - iz) / r);
      if (k > 0) h = Math.max(h, -6 + k * 14 + detail * 0.03);
    }
    return Math.max(h, -26);
  }
  if (key === 'metro' || key === 'night') {
    // a broad river valley: gentle hills inland, harbour water along the east side
    let h = n * 70 + detail * 0.5 + Math.max(0, (-x - 1500) / 3000) * 260 * (0.5 + noise2(x * 0.0004, z * 0.0005));
    if (x > 2600) h = -30 + (2600 - x) * 0.04 + detail * 0.15;
    return h;
  }
  return null;
}

/** Downtown blocks for the city regions: [x, z, radius, maxHeight]. */
export const CITY = [[1700, -6400, 900, 230], [-1300, -9800, 600, 120], [1500, 400, 500, 70], [-1100, -14500, 500, 90]];

// ------------------------------------------------------------------ courses from the training flight paths
const RINGS0 = [[60, 660, -2400], [-280, 700, -5200], [180, 740, -8000], [-120, 690, -10800], [90, 650, -13600]];
export const COURSES = {
  valley: { name: 'Valley run', brief: 'The valley-tour route, extended to the far end of the valley.', start: { x: 0, z: 2600, alt: 2000, heading: 90 },
    points: () => [...RINGS0.map(([x, y, z]) => [x, y, z]), [320, 700, -16000], [-200, 660, -18300], [0, 620, -20200]], clear: 170 },
  circuit: { name: 'Airport circuit', brief: 'Fly the traffic pattern around the airport, then low over the runway.', start: { x: 0, z: 2600, alt: 1200, heading: 90 },
    points: () => [[0, 300, -3200], [-450, 340, -4600], [-1500, 360, -4200], [-1650, 360, -2400], [-1650, 350, -400], [-1450, 330, 1400], [-450, 260, 2300], [0, 160, 1100], [0, 50, -1300]], clear: 45 },
  turn: { name: 'Heading 120 tour', brief: 'The turn-to-a-heading route: out on 090, then a long sweep onto 120 and back.', start: { x: 0, z: 2600, alt: 2000, heading: 90 },
    points: () => [[0, 640, -1600], [700, 680, -4200], [2200, 700, -6500], [3800, 720, -8400], [5200, 700, -10400], [4300, 680, -12800], [2000, 660, -14100], [-400, 640, -12600]], clear: 170 },
  canyon: { name: 'Low-level dash', brief: 'Race down the valley floor through low rings. Watch the terrain!', start: { x: 0, z: 2000, alt: 900, heading: 90 },
    points: () => [[0, 0, -2000], [150, 0, -3600], [-200, 0, -5200], [250, 0, -6800], [-150, 0, -8400], [200, 0, -10000], [-250, 0, -11600], [100, 0, -13200]], clear: 70, low: true },
};

// ------------------------------------------------------------------ campaign
// Twelve missions across the aircraft and locations. Earn up to three stars each; one star unlocks the next.
export const CAMPAIGN = [
  { title: 'First solo circuit', brief: 'Fly the airport traffic pattern in the trainer and finish low over the runway.', ac: 'trainer', region: 'alpine', mode: 'race', course: 'circuit' },
  { title: 'Valley explorer', brief: 'Take the bush plane down the whole alpine valley, ring by ring.', ac: 'bush', region: 'alpine', mode: 'race', course: 'valley' },
  { title: 'Island hopper', brief: 'Bring the classic twin-radial airliner in to land on the island runway.', ac: 'classic', region: 'islands', mode: 'landing' },
  { title: 'Canyon dash', brief: 'Race the warbird through the low-level rings in the red-rock canyon.', ac: 'warbird', region: 'canyon', mode: 'race', course: 'canyon' },
  { title: 'Desert star hunt', brief: 'Collect the stars over the dunes in the aerobatic plane. Smoke on!', ac: 'aerobat', region: 'desert', mode: 'stars' },
  { title: 'Volcano loop', brief: 'Fly the heading-120 route around the volcano in the stunt biplane.', ac: 'biplane', region: 'volcano', mode: 'race', course: 'turn' },
  { title: 'Fjord freighter', brief: 'Haul the four-turboprop cargo plane along the glacier fjords.', ac: 'cargo', region: 'arctic', mode: 'race', course: 'valley' },
  { title: 'Golden Bay arrival', brief: 'Land the jumbo jet at Golden Bay. Start slowing early: it has a lot of momentum.', ac: 'jumbo', region: 'bay', mode: 'landing' },
  { title: 'City lights', brief: 'Hunt stars over the city at night in the strike fighter.', ac: 'fighter', region: 'night', mode: 'stars' },
  { title: 'Roof of the World', brief: 'Race the warbird up the Himalaya valley beneath the 8,800 m summit.', ac: 'warbird', region: 'himalaya', mode: 'race', course: 'valley' },
  { title: 'Harbor express', brief: 'Fly the business jet around the long turn route over Harbor City.', ac: 'bizjet', region: 'metro', mode: 'race', course: 'turn' },
  { title: 'Final check ride', brief: 'Land the airliner at blue hour with a smooth touchdown on the centre line.', ac: 'airliner', region: 'twilight', mode: 'landing' },
];
const CAMP_KEY = 'ff-sky-campaign';
export function campaignStars() { try { return JSON.parse(localStorage.getItem(CAMP_KEY) || '{}'); } catch { return {}; } }
function saveCampaign(v) { try { localStorage.setItem(CAMP_KEY, JSON.stringify(v)); } catch { /* storage blocked */ } }

export const MODES = {
  race: 'Ring race', stars: 'Star hunt', landing: 'Landing challenge',
};

const BEST_KEY = 'ff-sky-best';
function loadBest() { try { return JSON.parse(localStorage.getItem(BEST_KEY) || '{}'); } catch { return {}; } }
function saveBest(b) { try { localStorage.setItem(BEST_KEY, JSON.stringify(b)); } catch { /* storage blocked */ } }
const fmt = s => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}`;

// ------------------------------------------------------------------ particle trails (smoke, contrails)
class Trails {
  constructor(parent, max = 900) {
    this.max = max; this.i = 0;
    const g = new THREE.BufferGeometry();
    this.pos = new Float32Array(max * 3); this.age = new Float32Array(max).fill(99); this.life = new Float32Array(max).fill(1); this.size = new Float32Array(max); this.col = new Float32Array(max * 3);
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    g.setAttribute('age', new THREE.BufferAttribute(this.age, 1));
    g.setAttribute('life', new THREE.BufferAttribute(this.life, 1));
    g.setAttribute('size', new THREE.BufferAttribute(this.size, 1));
    g.setAttribute('tint', new THREE.BufferAttribute(this.col, 3));
    const m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, fog: false,
      uniforms: { scale: { value: 600 } },
      vertexShader: `attribute float age; attribute float life; attribute float size; attribute vec3 tint; uniform float scale; varying float vA; varying vec3 vC;
        void main(){ float k = clamp(age / life, 0.0, 1.0); vA = (1.0 - k) * (1.0 - k) * step(age, life); vC = tint;
          vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = min(size * (1.0 + k * 4.0) * scale / max(1.0, -mv.z), 160.0); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `varying float vA; varying vec3 vC; void main(){ vec2 p = gl_PointCoord - 0.5; float d = dot(p, p); if (d > 0.25) discard; gl_FragColor = vec4(vC, vA * smoothstep(0.25, 0.0, d) * 0.75); }`,
    });
    this.points = new THREE.Points(g, m); this.points.frustumCulled = false; this.points.renderOrder = 5;
    parent.add(this.points);
  }
  emit(p, size, life, color) {
    const i = this.i = (this.i + 1) % this.max;
    this.pos[i * 3] = p.x; this.pos[i * 3 + 1] = p.y; this.pos[i * 3 + 2] = p.z;
    this.age[i] = 0; this.life[i] = life; this.size[i] = size;
    this.col[i * 3] = color.r; this.col[i * 3 + 1] = color.g; this.col[i * 3 + 2] = color.b;
  }
  update(dt, viewportH) {
    for (let i = 0; i < this.max; i++) if (this.age[i] < 90) this.age[i] += dt;
    const a = this.points.geometry.attributes;
    a.position.needsUpdate = a.age.needsUpdate = a.life.needsUpdate = a.size.needsUpdate = a.tint.needsUpdate = true;
    this.points.material.uniforms.scale.value = viewportH * 0.5;
  }
}

// ------------------------------------------------------------------ the game
export class SkyGame {
  constructor(station, lab, root) {
    this.st = station; this.lab = lab; this.root = root;
    this.mode = null; this.course = 'valley';
    this.best = loadBest();
    this.group = new THREE.Group(); root.add(this.group);
    this.trails = new Trails(root);
    this.smokeOn = false;
    this.models = {};
    this.buildRings();
    this.buildStars();
    this.buildArrow();
    this.buildNavLights();
  }

  // ---------------------------------------------------------------- scene pieces
  buildRings() {
    this.ringGeo = new THREE.TorusGeometry(1, 0.06, 12, 64);
    this.ringMats = {
      next: new THREE.MeshStandardMaterial({ color: 0xf2c46b, emissive: 0xffb43a, emissiveIntensity: 1.6, roughness: 0.35, metalness: 0.3 }),
      later: new THREE.MeshStandardMaterial({ color: 0xbfd6e2, emissive: 0x6aa6c8, emissiveIntensity: 0.45, roughness: 0.4, metalness: 0.3, transparent: true, opacity: 0.75 }),
      done: new THREE.MeshStandardMaterial({ color: 0x8fd6b0, emissive: 0x3c9a6a, emissiveIntensity: 0.3, roughness: 0.4, transparent: true, opacity: 0.35 }),
    };
    this.rings = [];
  }

  buildStars() {
    const s = new THREE.Shape();
    for (let i = 0; i < 10; i++) { const r = i % 2 ? 0.42 : 1, a = Math.PI / 2 + i * Math.PI / 5; i ? s.lineTo(Math.cos(a) * r, Math.sin(a) * r) : s.moveTo(Math.cos(a) * r, Math.sin(a) * r); }
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.3, bevelEnabled: true, bevelSize: 0.08, bevelThickness: 0.08, bevelSegments: 2 }); g.center();
    this.starGeo = g;
    this.starMat = new THREE.MeshStandardMaterial({ color: 0xffd76a, emissive: 0xffb020, emissiveIntensity: 1.3, metalness: 0.6, roughness: 0.3 });
    this.stars = [];
  }

  /**
   * A flat 3D chevron just below the pilot's eye line that points at the next target, plus a tall light
   * beam on the next ring so it can be seen from kilometres away (useful in VR, where there is no map).
   */
  buildArrow() {
    const sh = new THREE.Shape();
    sh.moveTo(0, -0.16); sh.lineTo(0.11, 0.02); sh.lineTo(0.045, 0.02); sh.lineTo(0.045, 0.12); sh.lineTo(-0.045, 0.12); sh.lineTo(-0.045, 0.02); sh.lineTo(-0.11, 0.02); sh.closePath();
    const geo = new THREE.ExtrudeGeometry(sh, { depth: 0.018, bevelEnabled: false }).rotateX(Math.PI / 2); // lies flat, tip toward -z (forward)
    geo.translate(0, 0, 0);
    const m = new THREE.MeshBasicMaterial({ color: 0xffc85a, transparent: true, opacity: 0.9, depthTest: false, toneMapped: false });
    const edge = new THREE.LineSegments(new THREE.EdgesGeometry(geo), new THREE.LineBasicMaterial({ color: 0x5a3a08, depthTest: false, transparent: true, opacity: 0.8 }));
    const g = new THREE.Group(); const body = new THREE.Mesh(geo, m); g.add(body, edge);
    g.traverse(o => (o.renderOrder = 998));
    g.visible = false;
    this.arrow = g;
    this.root.add(g);
    const beamMat = new THREE.MeshBasicMaterial({ color: 0xffc66a, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, fog: false });
    this.beam = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 20, 1, true).translate(0, 0.5, 0), beamMat);
    this.beam.visible = false;
    this.root.add(this.beam);
  }

  /** Red / green wingtip lights, a white tail light and a flashing strobe on every aircraft. */
  buildNavLights() {
    const mk = c => new THREE.Mesh(new THREE.SphereGeometry(1, 10, 8), new THREE.MeshBasicMaterial({ color: c, toneMapped: false }));
    this.nav = { red: mk(0xff3030), green: mk(0x30ff60), white: mk(0xffffff), strobe: mk(0xffffff) };
    Object.values(this.nav).forEach(m => this.st.plane.add(m));
    this.placeNav();
  }

  // Cache exterior measurements per airframe, including each new mystery design.
  finishExterior(root) {
    this.exteriorCache ||= new WeakMap();
    if (this.exteriorCache.has(root)) return this.exteriorCache.get(root);
    const plane = this.st.plane;
    plane.updateWorldMatrix(true, true);
    const inverse = plane.matrixWorld.clone().invert();
    const transform = new THREE.Matrix4(), p = new THREE.Vector3();
    const left = new THREE.Vector3(Infinity,0,0), right = new THREE.Vector3(-Infinity,0,0);
    const tail = new THREE.Vector3(0,0,-Infinity);
    const belly = new THREE.Vector3();
    let nearest = Infinity;
    const visit = o => {
      if (o === this.st.cockpit || o.userData.propDisc || o.userData.exhaustGlow) return;
      const pos = o.geometry?.attributes.position;
      if (o.isMesh && pos && !o.isInstancedMesh) {
        for (const mat of [].concat(o.material)) {
          if (!mat?.isMeshStandardMaterial) continue;
          const glass = /glass|canopy|glazing/i.test(mat.name);
          const metal = mat.metalness >= 0.55;
          const paint = /paint|enamel|livery/i.test(mat.name) ||
            (!mat.transparent && mat.roughness >= 0.2 && mat.roughness <= 0.44 && !metal);
          if (glass || metal || paint) {
            mat.envMapIntensity = glass ? 1.48 : metal ? 1.23 : 1.14;
            if (glass) mat.roughness = Math.min(mat.roughness, 0.095);
            else if (metal) mat.roughness = Math.min(mat.roughness, 0.32);
            else if (mat.isMeshPhysicalMaterial && mat.clearcoat > 0) {
              mat.clearcoat = Math.max(mat.clearcoat, 0.55);
              mat.clearcoatRoughness = 0.16;
            }
          }
          if (mat.map && mat.map.anisotropy < 4) {
            mat.map.anisotropy = Math.min(4, this.lab.renderer.capabilities.getMaxAnisotropy());
            mat.map.needsUpdate = true;
          }
        }
        transform.multiplyMatrices(inverse, o.matrixWorld);
        for (let i = 0; i < pos.count; i++) {
          p.fromBufferAttribute(pos,i).applyMatrix4(transform);
          if (p.x < left.x) left.copy(p);
          if (p.x > right.x) right.copy(p);
          if (p.z > tail.z) tail.copy(p);
          if (p.y < 0 && !o.userData.gearPart) {
            const score = p.x*p.x + p.z*p.z - p.y*p.y*0.04;
            if (score < nearest) { belly.copy(p); nearest = score; }
          }
        }
      }
      o.children.forEach(visit);
    };
    visit(root);
    const result = right.x > left.x ? {left,right,tail,belly} : null;
    this.exteriorCache.set(root, result);
    return result;
  }

  placeNav() {
    const root = this.custom?.[this.st.aircraft] || this.builtIn();
    const tips = root && this.finishExterior(root);
    if (tips) {
      this.nav.red.position.copy(tips.left);
      this.nav.green.position.copy(tips.right);
      this.nav.white.position.copy(tips.tail);
      const span = tips.right.x - tips.left.x;
      this.nav.strobe.position.copy(tips.belly);
      Object.values(this.nav).forEach(light => light.scale.setScalar(Math.max(0.035, span * 0.004)));
      return;
    }
    const a = this.ac || AIRCRAFT.trainer;
    const m = this.models[this.st.aircraft];
    if (a.model === 'craft' && m) {
      const b = localBox(this.st.plane, m), sz = b.getSize(new THREE.Vector3());
      const r = Math.max(0.06, sz.x * 0.006);
      this.nav.red.position.set(b.min.x + r, 0, -sz.z * 0.05); this.nav.green.position.set(b.max.x - r, 0, -sz.z * 0.05);
      this.nav.white.position.set(0, b.max.y * 0.6, b.max.z - r); this.nav.strobe.position.set(0, b.min.y * 0.35, 0);
      Object.values(this.nav).forEach(n => n.scale.setScalar(r));
      return;
    }
    const span = a.model === 'jet' ? 17.2 * a.scale : 5.5, y = a.model === 'jet' ? (0.6 - 4 + 4) * a.scale : 0.92, z = a.model === 'jet' ? 2 * a.scale : -0.4;
    const r = a.model === 'jet' ? 0.22 * a.scale + 0.08 : 0.07;
    this.nav.red.position.set(-span, y, z); this.nav.green.position.set(span, y, z);
    this.nav.white.position.set(0, a.model === 'jet' ? 9 * a.scale : 1.2, a.model === 'jet' ? 20 * a.scale : 3.7);
    this.nav.strobe.position.set(0, a.model === 'jet' ? -2.3 * a.scale : -0.65, a.model === 'jet' ? 0 : 0.2);
    Object.values(this.nav).forEach(m => m.scale.setScalar(r));
  }

  // ---------------------------------------------------------------- aircraft
  get ac() { return AIRCRAFT[this.st.aircraft] || AIRCRAFT.trainer; }

  setAircraft(id) {
    this.pitShow?.();
    const st = this.st, a = AIRCRAFT[id] || AIRCRAFT.trainer;
    st.aircraft = AIRCRAFT[id] ? id : 'trainer';
    try { localStorage.setItem('ff-sky-aircraft', st.aircraft); } catch { /* ignore */ }
    const jet = a.model === 'jet', craft = a.model === 'craft';
    st.trainer.root.visible = !jet && !craft;
    if (!jet && !craft) st.trainer.setLivery?.(a.livery);
    for (const [k, m] of Object.entries(this.models)) m.visible = k === st.aircraft;
    if (a.mystery) { // a fresh design every pick
      if (this.models.mystery) { st.plane.remove(this.models.mystery); delete this.models.mystery; }
      const seed = 1000 + Math.floor(Math.random() * 1e6);
      CRAFT_SPECS.mystery = fighterSpec(seed, 'mystery');
      Object.assign(a, fighterPhysics(CRAFT_SPECS.mystery, 'Mystery jet', a.blurb), { mystery: true });
      this.lab?.ui?.toast?.(`Mystery jet #${seed}`, 'good');
    }
    if (craft && !this.models[st.aircraft]) {
      const m = polishAircraft(buildCraft(CRAFT_SPECS[st.aircraft]));
      st.plane.add(m);
      this.models[st.aircraft] = m;
    }
    if (jet && !this.models[st.aircraft]) {
      const ap = buildAirliner(this.lab, { quality: a.scale < 0.6 ? 'standard' : 'high', cargoOpen: false, accent: a.accent, accent2: a.accent2, name: a.title });
      const holder = new THREE.Group();
      ap.root.position.y = -4.0;                 // fuselage centre line on the aircraft origin
      holder.add(ap.root); holder.scale.setScalar(a.scale);
      holder.traverse(o => { if (o.isMesh) { o.castShadow = true; } });
      polishAircraft(holder);
      st.plane.add(holder);
      this.models[st.aircraft] = holder;
    }
    this.custom ||= {};
    for (const [k, m] of Object.entries(this.custom)) m.visible = k === st.aircraft;
    if (this.custom[st.aircraft]) this.hideBuiltIn(true);
    else { this.hideBuiltIn(false); this.loadCustom(st.aircraft); }
    this.placeNav();
    // cockpit interior only for the light aircraft; jets use a nose camera
    if ((jet || craft) && st.view === 'cockpit') st.cockpit.visible = false;
    st.eye = jet || craft ? new THREE.Vector3(...a.eye) : new THREE.Vector3(-0.27, 0.64, -0.16);
    // a full cockpit around the pilot's eye for the aircraft that used to fly from a bare nose camera
    this.pits ||= {};
    for (const p of Object.values(this.pits)) p.visible = false;
    if (PIT_TYPE[st.aircraft] && (jet || craft)) {
      const k = st.aircraft;
      if (k === 'mystery' && this.pits.mystery) { st.plane.remove(this.pits.mystery); delete this.pits.mystery; }
      if (PIT_EYE_X[k] !== undefined) st.eye.x = PIT_EYE_X[k] * (a.scale && a.model === 'jet' ? Math.max(0.75, a.scale * 1.6) : 1);
      if (PIT_TYPE[k] === 'open') st.eye.add(new THREE.Vector3(0, 0.16, -0.3)); // sit up in the open cockpit, clear of the turtle deck
      if (!this.pits[k]) { const p = buildCockpitFor(k); if (p) { st.plane.add(p); this.pits[k] = p; } }
      this.pits[k]?.position.copy(st.eye);
    }
    this.pitHidden = null; // recompute which outside parts block the cockpit view
    this.repaint();
    if (st.lab) st.setView(st.view);
    this.smokeOn = !!a.smoke;
  }

  /** Apply the chosen paint scheme to the current aircraft's models. */
  repaint() { const k = this.st.aircraft, lv = liveryFor(k); applyLivery(this.builtIn?.(), lv); applyLivery(this.custom?.[k], lv); }

  /** The cockpit for the current aircraft, if it has one of the new ones. */
  pit() { return this.pits?.[this.st.aircraft] || null; }
  /** In first person, hide small outside parts around the pilot (canopy frames, pilot figures, seats) that would sit inside the new cockpit. */
  pitView(on) {
    const pit = this.pit();
    const key = this.st.aircraft + (this.custom?.[this.st.aircraft] ? '+c' : '');
    if (on && pit && this.pitHiddenKey !== key) {
      this.pitShow();
      const type = pit.userData.type, R = { fighter: 0.9, glass: 3.2, classic: 0.8, open: 1.0 }[type], maxDim = { fighter: 1e9, glass: 7, classic: 1e9, open: 1.6 }[type];
      const plane = this.st.plane; plane.updateMatrixWorld(true);
      const eye = this.st.eye.clone().applyMatrix4(plane.matrixWorld), box = new THREE.Box3(), sz = new THREE.Vector3();
      this.pitHidden = [];
      const roots = [this.builtIn(), this.custom?.[this.st.aircraft]].filter(Boolean);
      for (const r of roots) r.traverse(o => {
        if (!o.isMesh || !o.visible || pit === o || pit.getObjectById(o.id)) return;
        box.setFromObject(o); box.getSize(sz);
        if (box.distanceToPoint(eye) < R && Math.max(sz.x, sz.y, sz.z) < maxDim) { o.visible = false; this.pitHidden.push(o); }
      });
      this.pitHiddenKey = key;
    }
    if (!on) this.pitShow();
    if (pit) pit.visible = on;
  }
  pitShow() { for (const o of this.pitHidden || []) o.visible = true; this.pitHidden = null; this.pitHiddenKey = null; }

  /** The built-in model for the current aircraft (the shared trainer for the light aircraft). */
  builtIn(key = this.st.aircraft) { return this.models[key] || this.st.trainer.root; }
  hideBuiltIn(hide, keepGear = this.custom?.[this.st.aircraft]?.userData.keepGear) {
    const setExteriorVisibility = o => {
      if (o === this.st.cockpit) return;
      if (hide && keepGear && o.userData.gearPart) return; // the drop-in model has no wheels: keep ours
      if (o.isMesh) {
        if (hide && o.userData.prevVis === undefined) { o.userData.prevVis = o.visible; o.visible = false; }
        else if (!hide && o.userData.prevVis !== undefined) { o.visible = o.userData.prevVis; delete o.userData.prevVis; }
      }
      o.children.forEach(setExteriorVisibility);
    };
    setExteriorVisibility(this.builtIn());
  }

  /** Swap in a drop-in GLB for this aircraft, if assets/aircraft/aircraft.json lists one. */
  async loadCustom(key) {
    const m = await loadManifest();
    const e = m[key];
    if (!e || !e.file || this.customLoading?.[key]) return;
    (this.customLoading ||= {})[key] = true;
    try {
      const loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder);
      const g = await loader.loadAsync(/^https?:/.test(e.file) ? e.file : 'assets/aircraft/' + e.file);
      const model = g.scene;
      const holder = new THREE.Group(); holder.name = 'custom-' + key;
      const turn = new THREE.Group(); turn.rotation.y = NOSE[e.nose || '+z'] ?? Math.PI; turn.add(model); holder.add(turn);
      if (!e.nativeTransform) {
        // Fit third-party models to the selected aircraft's size and landing gear.
        const ref = localBox(this.st.plane, this.builtIn(key)), rs = ref.getSize(new THREE.Vector3());
        let box = new THREE.Box3().setFromObject(holder);
        const sz = box.getSize(new THREE.Vector3());
        holder.scale.setScalar((e.length || rs.z) / Math.max(1e-3, sz.z) * (e.scale || 1));
        box = new THREE.Box3().setFromObject(holder);
        const c = box.getCenter(new THREE.Vector3());
        holder.position.set(-c.x, -this.gearHeight(key) - box.min.y + (e.y || 0), -c.z + (e.z ?? ref.getCenter(new THREE.Vector3()).z));
      }
      const props = [], propDiscs = [], surfaces = [], glows = [];
      holder.traverse(o => {
        const { propDisc, controlAxis, controlSide, exhaustGlow } = o.userData;
        if (o.isMesh) {
          o.castShadow = !propDisc && !exhaustGlow;
          o.receiveShadow = !propDisc && !exhaustGlow;
          for (const m of [].concat(o.material)) {
            if (!e.nativeTransform) m.side = THREE.DoubleSide;
            if (propDisc || exhaustGlow) m.depthWrite = false;
          }
        }
        if (propDisc) propDiscs.push(o);
        if (controlAxis) surfaces.push({ hinge: o, axis: controlAxis, side: controlSide });
        if (exhaustGlow) glows.push(o);
        if (/prop|rotor|fan|blade/i.test(o.name) && !o.isMesh && o.children.length) props.push(o);
      });
      Object.assign(holder.userData, { props, propDiscs, surfaces, glows, spinAxis: e.spinAxis || 'z', keepGear: !!e.keepGear });
      polishAircraft(holder);
      this.st.plane.add(holder);
      if (key === this.st.aircraft) setTimeout(() => this.repaint(), 0);
      this.custom[key] = holder;
      holder.visible = this.st.aircraft === key;
      if (holder.visible) { this.hideBuiltIn(true); this.placeNav(); }
      console.info('[aircraft] using', e.file, 'for', key, e.credit ? '· ' + e.credit : '');
    } catch (err) { console.warn('[aircraft] could not load', e.file, err); }
  }

  /** Height of the aircraft origin above the ground when its wheels touch. */
  gearHeight(key = this.st.aircraft) {
    const a = AIRCRAFT[key] || AIRCRAFT.trainer;
    if (a.model === 'craft') return this.models[key]?.userData.gear || 1.5;
    return a.model === 'jet' ? 4.2 * a.scale : 1.45;
  }

  // ---------------------------------------------------------------- game flow
  start(mode, course) {
    const st = this.st;
    this.mode = mode; if (course) this.course = course;
    this.clearTargets();
    this.time = 0; this.score = 0; this.done = false; this.result = null; this.countdown = 3;
    st.resetFlight(false);
    const s = st.state;
    if (mode === 'race') {
      const c = COURSES[this.course];
      Object.assign(s, { x: c.start.x, z: c.start.z, y: Math.max(c.start.alt * FT, st.height(c.start.x, c.start.z) + 250), heading: c.start.heading });
      this.makeRings(c);
    } else if (mode === 'stars') {
      Object.assign(s, { x: 0, z: 2600, y: 2000 * FT, heading: 90 });
      this.makeStars();
      this.limit = 180;
    } else if (mode === 'landing') {
      // three nautical miles out on a stable approach to runway 09
      const jet = this.ac.model === 'jet' || this.ac.heavy || this.ac.stall > 90;
      const dist = jet ? 9000 : 5200;
      Object.assign(s, { x: (Math.random() - 0.5) * 60, z: -1050 + dist, y: 6 + dist * Math.tan(3 * Math.PI / 180), heading: 90, pitch: -2.5, throttle: jet ? 0.32 : 0.42, speed: jet ? 150 : 70 });
      this.landed = null;
    }
    s.speed = Math.max(s.speed, this.ac.stall + 25);
    if (mode !== 'landing') s.throttle = 0.65;
    st.running = true; st.startAudio?.(); if (st.audio) st.audio.gain.gain.setTargetAtTime(st.sound ? 0.06 : 0, st.audio.ctx.currentTime, 0.2);
    this.lab.ui.toast(`${MODES[mode]}${mode === 'race' ? ' · ' + COURSES[this.course].name : ''} · Go!`, 'good');
    st.panel();
  }

  /** Start campaign mission i: its aircraft, location and challenge. */
  async startCampaign(i) {
    const m = CAMPAIGN[i];
    if (!m) return;
    this.campaign = i;
    this.setAircraft(m.ac);
    if (this.st.region !== m.region) { this.st.setRegion(m.region); await this.st.applyAtmosphere?.(); }
    this.start(m.mode, m.course);
    this.lab.ui.toast(`Mission ${i + 1}: ${m.title}`, 'good');
  }

  stop() { this.mode = null; this.campaign = null; this.clearTargets(); this.arrow.visible = false; this.beam.visible = false; this.st.panel(); }

  clearTargets() {
    this.rings.forEach(r => this.group.remove(r)); this.rings = [];
    this.stars.forEach(r => this.group.remove(r)); this.stars = [];
    this.next = 0;
  }

  makeRings(c) {
    const st = this.st, k = this.ac.ring, R = 55 * k;
    this.ringPath = c.points().map(([x, y, z]) => new THREE.Vector3(x, c.low ? st.height(x, z) + 110 * Math.max(1, k * 0.8) : Math.max(y, st.height(x, z) + c.clear * Math.max(1, k * 0.8)), z));
    this.rings = this.ringPath.map((p, i) => {
      const r = new THREE.Mesh(this.ringGeo, this.ringMats.later);
      r.scale.setScalar(R); r.position.copy(p);
      const n = this.ringPath[i + 1] || p.clone().add(p.clone().sub(this.ringPath[i - 1] || p).setLength(10));
      r.lookAt(n.x, p.y, n.z);
      this.group.add(r);
      return r;
    });
    this.ringR = R;
    this.paintRings();
    // par time from the path length at a brisk cruise
    let L = new THREE.Vector3(c.start.x, 0, c.start.z).distanceTo(new THREE.Vector3(this.ringPath[0].x, 0, this.ringPath[0].z));
    for (let i = 1; i < this.ringPath.length; i++) L += this.ringPath[i].distanceTo(this.ringPath[i - 1]);
    const cruise = (this.ac.base + this.ac.thr * 0.8) * 0.5144;
    this.par = L / cruise;
    try { const P = JSON.parse(localStorage.getItem('ff-par') || '{}'); P[`race:${this.course}:${this.st.aircraft}`] = +this.par.toFixed(1); localStorage.setItem('ff-par', JSON.stringify(P)); } catch { /* storage blocked */ } // lets offline AI rivals fly realistic times
  }

  paintRings() { this.rings.forEach((r, i) => (r.material = i < this.next ? this.ringMats.done : i === this.next ? this.ringMats.next : this.ringMats.later)); }

  makeStars() {
    const st = this.st, r = rand(Math.floor(Math.random() * 1e6)), k = Math.max(1, this.ac.ring * 0.8);
    for (let i = 0; i < 24; i++) {
      const z = -1000 - r() * 15000, x = (r() - 0.5) * 3600 * (0.4 + Math.abs(z) / 16000);
      const y = st.height(x, z) + 160 + r() * 420;
      const m = new THREE.Mesh(this.starGeo, this.starMat);
      m.position.set(x, Math.max(y, 120), z); m.scale.setScalar(16 * k);
      m.userData.spin = r() * 6;
      this.group.add(m); this.stars.push(m);
    }
  }

  buzz(strength = 0.6, ms = 90) {
    const xr = this.lab.xr;
    if (this.lab.renderer.xr.isPresenting) xr?.controllers?.forEach(c => xr.buzz(c, strength, ms));
    this.lab.gamepad?.rumble?.(strength, ms);
  }

  chime(kind = 'good') { try { this.lab.audio?.click?.(kind); } catch { /* audio unavailable */ } }

  finish(text, record, res) {
    let newStars = 0;
    if (this.campaign != null) {
      const n = this.outcome?.stars || 0, all = campaignStars(), prev = all[this.campaign] || 0;
      if (n > prev) { all[this.campaign] = n; saveCampaign(all); newStars = n - prev; }
      text += ` · Campaign: ${'★'.repeat(n)}${'☆'.repeat(3 - n)}${n ? '' : ' (not passed)'}`;
    }
    this.outcome = null;
    this.done = true; this.result = text; this.arrow.visible = false; this.beam.visible = false;
    this.st.running = false;
    if (this.st.audio) this.st.audio.gain.gain.setTargetAtTime(0, this.st.audio.ctx.currentTime, 0.3);
    if (record) { this.best[record.key] = record.value; saveBest(this.best); }
    if (res) { // pilot XP and rank (see rank.js); the hub's leaderboard shares them
      const r = recordFlight({ ...res, newCampaignStars: newStars });
      text += ` · +${r.xp} XP`;
      if (r.rankUp) setTimeout(() => this.lab.ui.toast(`Promoted! You are now ${r.rank.name} ${r.rank.badge}`, 'good'), 2600);
      this.result = text;
    }
    this.lab.ui.toast(text, 'good');
    this.buzz(0.9, 220);
    this.st.panel();
  }

  /** Called when the aircraft reaches the ground. Return true when the game handled it (a landing). */
  groundContact(s) {
    if (this.mode !== 'landing' || this.done) return false;
    const onRunway = Math.abs(s.x) < 15 && s.z < -1040 && s.z > -2560;
    if (!onRunway) return false;
    if (this.landed) return true;
    const vs = s.vs, bank = Math.abs(s.bank), cl = Math.abs(s.x);
    const tdz = s.z < -1110 && s.z > -1500 ? 1 : s.z <= -1500 && s.z > -1900 ? 0.6 : 0.2;
    if (vs < -900 || bank > 12 || s.pitch < -6) return false; // too hard: a crash, not a landing
    const smooth = Math.max(0, 100 - Math.max(0, -vs - 60) / 6);
    const center = Math.max(0, 100 - cl * 7);
    const score = Math.round(smooth * 0.45 + center * 0.3 + tdz * 100 * 0.25 - bank * 2);
    this.landed = { score, vs: Math.round(vs), cl: cl.toFixed(1), zone: tdz === 1 ? 'in the touchdown zone' : tdz > 0.5 ? 'a little long' : 'well past the touchdown zone' };
    s.y = this.st.height(s.x, s.z) + this.gearHeight(); s.pitch = 1; s.bank = 0; s.vs = 0; s.onGround = true;
    return true;
  }

  // ---------------------------------------------------------------- per-frame
  update(dt) {
    const st = this.st, s = st.state, lab = this.lab;
    // trails: smoke from the aerobatic tail, contrails from jet engines up high
    const a = this.ac, pq = st.plane.quaternion;
    if (st.running) {
      const sm = a.smokeAt || [0, -0.1, 4.2];
      if (this.smokeOn && a.smoke) for (let k = 0; k < 2; k++) this.trails.emit(new THREE.Vector3(sm[0], sm[1], sm[2] + k * 0.6).applyQuaternion(pq).add(st.plane.position), 1.1, 8, new THREE.Color(0xf4f4f4));
      const tr = a.trail || [5.8 * (a.scale || 1), -1.2 * (a.scale || 1), 3 * (a.scale || 1)], ts = a.trail ? Math.max(1.5, tr[0] * 0.15) : 3 * (a.scale || 1) + 1.5;
      if (a.contrail && s.y / FT > 4500) for (const sx of [-1, 1]) this.trails.emit(new THREE.Vector3(sx * tr[0], tr[1], tr[2]).applyQuaternion(pq).add(st.plane.position), ts, 9, new THREE.Color(0xffffff));
    }
    this.trails.update(dt, lab.renderer.domElement.clientHeight || 800);
    // propellers and afterburners on the extra aircraft
    const mdl = this.models[st.aircraft];
    if (mdl?.userData.props) for (const p of mdl.userData.props) { if (st.running) p.prop.rotation.z += dt * 50; p.disc.material.opacity = st.running ? 0.16 : 0; }
    const cm = this.custom?.[st.aircraft];
    // Ailerons, elevators and rudder follow the controls on either exterior.
    const surfaces = cm?.visible ? cm.userData.surfaces : mdl?.userData.surfaces;
    if (surfaces?.length) {
      const inp = st.running && st.inp ? st.inp : { roll: 0, pitch: 0, yaw: 0 }, max = 0.42, k = 1 - Math.exp(-12 * dt);
      for (const c of surfaces) {
        const want = c.axis === 'roll' ? -inp.roll * c.side * max : c.axis === 'pitch' ? -inp.pitch * max * 0.8 : (inp.yaw || 0) * max;
        c.hinge.rotation.x += (want - c.hinge.rotation.x) * k;
      }
    }
    if (cm?.visible) {
      if (st.running) for (const p of cm.userData.props) p.rotation[cm.userData.spinAxis] += dt * 50;
      for (const disc of cm.userData.propDiscs) disc.material.opacity = st.running ? 0.16 : 0;
    }
    const glows = cm?.visible ? cm.userData.glows : mdl?.userData.glows;
    if (glows) for (const g of glows) g.material.opacity = st.running && a.afterburner ? Math.max(0, (s.throttle - 0.8) * 4.5) * (0.85 + Math.random() * 0.15) : 0;
    // nav lights: strobe flashes, and they glow at night
    const tt = performance.now() / 1000;
    this.nav.strobe.visible = (tt % 1.2) < 0.07 || ((tt + 0.18) % 1.2) < 0.06;
    // spin the stars
    this.stars.forEach(m => { m.rotation.y = (m.userData.spin += dt * 1.6); });

    if (!this.mode) { this.arrow.visible = false; this.beam.visible = false; return; }
    if (this.done) { st.status = this.result; st.statusFrac = 1; this.arrow.visible = false; this.beam.visible = false; return; }
    if (!st.running) { st.status = 'Paused'; return; }
    this.time += dt;
    const P = new THREE.Vector3(s.x, s.y, s.z);
    let target = null;

    if (this.mode === 'race') {
      const ring = this.rings[this.next];
      if (ring) {
        target = ring.position;
        const local = ring.worldToLocal(P.clone());
        if (Math.abs(local.z) < 0.6 && Math.hypot(local.x, local.y) < 1.05) {
          this.next++; this.paintRings(); this.chime('good'); this.buzz(0.5, 70);
          if (this.next >= this.rings.length) {
            const key = `race:${this.course}:${st.aircraft}`, t = this.time, prev = this.best[key];
            const medal = t <= this.par * 1.08 ? 'Gold' : t <= this.par * 1.3 ? 'Silver' : t <= this.par * 1.6 ? 'Bronze' : null;
            const rec = !prev || t < prev;
            this.outcome = { stars: medal === 'Gold' ? 3 : medal === 'Silver' ? 2 : 1 };
            this.finish(`Finished in ${fmt(t)}${medal ? ' · ' + medal + ' medal' : ''}${rec ? ' · New best!' : ' · Best ' + fmt(prev)}`, rec ? { key, value: +t.toFixed(2) } : null, { key, value: +t.toFixed(2), mode: 'race', medal });
            return;
          } else lab.ui.toast(`Ring ${this.next} of ${this.rings.length}`, 'good');
        }
        st.status = `${COURSES[this.course].name} · ring ${this.next + 1}/${this.rings.length} · ${fmt(this.time)}`;
        st.statusFrac = this.next / this.rings.length;
      }
    } else if (this.mode === 'stars') {
      const R = 34 * Math.max(1, a.ring * 0.8);
      let nearest = null, nd = Infinity;
      for (let i = this.stars.length - 1; i >= 0; i--) {
        const m = this.stars[i], d = m.position.distanceTo(P);
        if (d < R) { this.group.remove(m); this.stars.splice(i, 1); this.score += 100; this.chime('good'); this.buzz(0.5, 60); continue; }
        if (d < nd) { nd = d; nearest = m; }
      }
      target = nearest?.position;
      const left = Math.max(0, this.limit - this.time);
      st.status = `Star hunt · ${24 - this.stars.length}/24 stars · ${fmt(left)} left`;
      st.statusFrac = (24 - this.stars.length) / 24;
      if (!this.stars.length || left <= 0) {
        const bonus = this.stars.length ? 0 : Math.round(left * 10), total = this.score + bonus, key = `stars:${st.aircraft}`, prev = this.best[key];
        const rec = !prev || total > prev;
        const got = 24 - this.stars.length;
        this.outcome = { stars: got >= 24 ? 3 : got >= 16 ? 2 : got >= 8 ? 1 : 0 };
        this.finish(`${24 - this.stars.length} stars · ${total} points${rec ? ' · New best!' : ' · Best ' + prev}`, rec ? { key, value: total } : null, { key, value: total, mode: 'stars' });
        return;
      }
    } else if (this.mode === 'landing') {
      target = new THREE.Vector3(0, 6, -1200);
      if (this.landed) {
        // roll out and brake
        s.throttle = 0; s.speed = Math.max(0, s.speed - dt * (a.stall > 90 ? 9 : 7));
        if (s.speed < 25) {
          const key = `landing:${st.aircraft}`, prev = this.best[key], L = this.landed;
          const rec = !prev || L.score > prev;
          this.outcome = { stars: L.score >= 85 ? 3 : L.score >= 70 ? 2 : L.score >= 45 ? 1 : 0 };
          this.finish(`Landed ${L.zone} · ${L.vs} ft/min · ${L.cl} m off centre · ${L.score} points${rec ? ' · New best!' : ''}`, rec ? { key, value: L.score } : null, { key, value: L.score, mode: 'landing' });
          s.speed = 0;
          return;
        }
        st.status = `Rolling out · ${Math.round(s.speed)} kt`;
      } else {
        const d = Math.hypot(s.x, s.z + 1200);
        const glide = (s.y - 6) / Math.max(1, d), gs = Math.atan(glide) * 180 / Math.PI;
        st.status = `Approach · ${(d / 1852).toFixed(1)} NM · glidepath ${gs > 3.6 ? 'high' : gs < 2.4 ? 'low' : 'on'} · ${Math.round(s.vs)} ft/min`;
        st.statusFrac = 1 - Math.min(1, d / 9000);
      }
    }
    this.pointArrow(target);
  }

  pointArrow(target) {
    const lab = this.lab, cam = lab.renderer.xr.isPresenting ? lab.renderer.xr.getCamera() : lab.camera;
    if (!target) { this.arrow.visible = false; this.beam.visible = false; return; }
    const cq = cam.getWorldQuaternion(new THREE.Quaternion());
    const eye = cam.getWorldPosition(new THREE.Vector3());
    const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(cq), up = new THREE.Vector3(0, 1, 0).applyQuaternion(cq);
    const pos = eye.clone().addScaledVector(fwd, 0.95).addScaledVector(up, this.st.view === 'cockpit' ? -0.04 : -0.2);
    this.arrow.position.copy(pos);
    // point along the direction to the target, keeping the chevron flat to the horizon (tilted for climbs)
    const dir = target.clone().sub(pos);
    const yaw = Math.atan2(-dir.x, -dir.z), pitch = Math.atan2(dir.y, Math.hypot(dir.x, dir.z));
    this.arrow.rotation.set(THREE.MathUtils.clamp(pitch, -0.6, 0.6), yaw, 0, 'YXZ');
    const d = eye.distanceTo(target);
    this.arrow.scale.setScalar(d < 400 ? 0.8 : 1);
    this.arrow.visible = true;
    // a light beam from the ground up through the target
    const ground = this.st.height(target.x, target.z);
    this.beam.position.set(target.x, ground, target.z);
    const R = this.mode === 'race' ? this.ringR * 0.18 : 10;
    this.beam.scale.set(R, Math.max(10, target.y - ground + (this.mode === 'race' ? this.ringR : 60)), R);
    this.beam.material.opacity = THREE.MathUtils.clamp(d / 3000, 0.08, 0.3);
    this.beam.visible = this.mode !== 'landing';
  }

  // ---------------------------------------------------------------- panel content
  bestLine() {
    const b = this.best, ac = this.st.aircraft, out = [];
    for (const [k, c] of Object.entries(COURSES)) if (b[`race:${k}:${ac}`]) out.push(`${c.name} ${fmt(b[`race:${k}:${ac}`])}`);
    if (b[`stars:${ac}`]) out.push(`Star hunt ${b[`stars:${ac}`]} pts`);
    if (b[`landing:${ac}`]) out.push(`Landing ${b[`landing:${ac}`]} pts`);
    return out.length ? out.join(' · ') : 'No records yet in this aircraft.';
  }
}

/**
 * A red-orange suspension bridge across the strait in Golden Bay (generic design): two towers, a deck,
 * catenary main cables and vertical suspenders. Spans along x, centred at (3500, 0, -12100).
 */
export function buildBridge() {
  const g = new THREE.Group();
  const paint = new THREE.MeshStandardMaterial({ color: 0xc23a26, roughness: 0.55, metalness: 0.2 });
  const deckMat = new THREE.MeshStandardMaterial({ color: 0x3a3b3d, roughness: 0.85 });
  const L = 2000, half = L / 2, towerX = 640, deckY = 67, topY = 227;
  const deck = new THREE.Mesh(new THREE.BoxGeometry(L, 4, 28), paint); deck.position.y = deckY; g.add(deck);
  const road = new THREE.Mesh(new THREE.BoxGeometry(L, 0.3, 22), deckMat); road.position.y = deckY + 2.15; g.add(road);
  // towers: two legs with cross portals
  for (const tx of [-towerX, towerX]) {
    for (const tz of [-12, 12]) { const leg = new THREE.Mesh(new THREE.BoxGeometry(9, topY, 9), paint); leg.position.set(tx, topY / 2, tz); g.add(leg); }
    for (const py of [deckY + 30, 140, 185, topY - 6]) { const b = new THREE.Mesh(new THREE.BoxGeometry(7, 9, 24), paint); b.position.set(tx, py, 0); g.add(b); }
    const base = new THREE.Mesh(new THREE.BoxGeometry(30, 40, 50), new THREE.MeshStandardMaterial({ color: 0x8f8a80, roughness: 0.9 })); base.position.set(tx, -10, 0); g.add(base);
  }
  // main cables (catenary between the towers, falling to the anchorages at the ends)
  const cable = (z) => {
    const pts = [];
    for (let i = 0; i <= 80; i++) {
      const x = -half + (L * i) / 80;
      let y;
      if (Math.abs(x) <= towerX) { const t = x / towerX; y = deckY + 6 + (topY - deckY - 6) * t * t; }
      else { const t = (Math.abs(x) - towerX) / (half - towerX); y = topY - (topY - deckY + 4) * t; }
      pts.push(new THREE.Vector3(x, y, z));
    }
    const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 160, 1.1, 6), paint); g.add(m);
    return pts;
  };
  const susp = new THREE.InstancedMesh(new THREE.BoxGeometry(0.4, 1, 0.4), paint, 2 * 130);
  const d = new THREE.Object3D(); let n = 0;
  for (const z of [-12, 12]) {
    cable(z);
    for (let x = -half + 8; x < half && n < susp.count; x += 15.5) {
      let y;
      if (Math.abs(x) <= towerX) { const t = x / towerX; y = deckY + 6 + (topY - deckY - 6) * t * t; }
      else { const t = (Math.abs(x) - towerX) / (half - towerX); y = topY - (topY - deckY + 4) * t; }
      const hgt = y - deckY - 2; if (hgt < 2) continue;
      d.position.set(x, deckY + 2 + hgt / 2, z); d.scale.set(1, hgt, 1); d.updateMatrix(); susp.setMatrixAt(n++, d.matrix);
    }
  }
  susp.count = n; g.add(susp);
  // deck lights for dusk and night
  const lamps = new THREE.InstancedMesh(new THREE.SphereGeometry(0.9, 6, 4), new THREE.MeshBasicMaterial({ color: 0xffd9a0, toneMapped: false }), 80);
  for (let i = 0; i < 80; i++) { d.position.set(-half + (i + 0.5) * (L / 80), deckY + 7, (i % 2 ? 12 : -12)); d.scale.setScalar(1); d.updateMatrix(); lamps.setMatrixAt(i, d.matrix); }
  g.add(lamps);
  g.traverse(o => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = true; } });
  g.position.set(3500, 0, -12100);
  return g;
}
