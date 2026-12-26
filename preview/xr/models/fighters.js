// Random fighter jets: a seeded generator that mixes wing plans (swept, delta, forward-swept, cropped),
// tail layouts (twin canted, single fin, V-tail, tailless delta), canards, intakes, drop tanks, wingtip
// missiles and camouflage, then hands the result to buildCraft(). Every seed gives the same jet, so the
// named jets in the hangar never change, and "Mystery jet" can roll a new one each flight.
//
// The designs and markings are original to First Flight.
import { rng } from './finish.js';

const SCHEMES = [
  { name: 'grey splinter', base: '#8f979e', camo: ['#7b848c', '#a1a9af'], splinter: true, belly: '#aab2b7' },
  { name: 'sea blue', base: '#55708a', camo: ['#3f5a73', '#6b87a1'], belly: '#9fb0bf' },
  { name: 'desert', base: '#c2a878', camo: ['#9c7f52', '#d8c49a', '#7d6646'], belly: '#d9cfb8' },
  { name: 'forest', base: '#59654c', camo: ['#3f4a37', '#717a5c', '#2f3529'], belly: '#9aa392' },
  { name: 'arctic', base: '#e3e6e8', camo: ['#9aa3aa', '#c9ced2'], splinter: true, belly: '#eef0f1' },
  { name: 'night', base: '#3a3f46', camo: ['#2b2f35', '#4a5058'], belly: '#50565e' },
  { name: 'aggressor', base: '#c8b38a', camo: ['#6f7f5a', '#a98c5a', '#47523c'], belly: '#d8cdb5' },
];

/** A craft spec for a randomly generated (but repeatable) fighter. */
export function fighterSpec(seed, id = 'fighter-' + seed) {
  const R = rng(seed * 7919 + 13), pick = a => a[Math.floor(R() * a.length)], between = (a, b) => a + R() * (b - a);
  for (let i = 0; i < 6; i++) R(); // stir: the first few draws follow the seed too closely
  const len = between(14.5, 19.5), r = between(0.8, 1.05);
  const nz = -len / 2;
  const wingPlan = pick(['swept', 'swept', 'delta', 'delta', 'cropped', 'forward']);
  const tailPlan = wingPlan === 'delta' ? pick(['single', 'single', 'twin']) : pick(['twin', 'twin', 'single', 'vee']);
  const canards = wingPlan === 'delta' ? R() < 0.7 : wingPlan === 'forward' ? true : R() < 0.15;
  const twinEngine = R() < 0.6;
  const scheme = pick(SCHEMES);
  const code = String(100 + Math.floor(R() * 800));

  // ---------------------------------------------------------------- wing
  let wing;
  const wz = between(-2.2, -0.8);
  if (wingPlan === 'delta') wing = { span: between(5, 6.2), root: between(7, 9), tip: between(0.4, 1.0), sweep: between(5.2, 6.8), z: wz - 1.5, x0: 0.8 };
  else if (wingPlan === 'forward') wing = { span: between(6, 7.2), root: between(3.8, 4.8), tip: between(1.2, 1.8), sweep: -between(1.6, 2.6), z: wz + 1.6, x0: 0.85 };
  else if (wingPlan === 'cropped') wing = { span: between(5.4, 6.4), root: between(5.2, 6.4), tip: between(1.8, 2.6), sweep: between(3.6, 4.6), z: wz - 0.4, x0: 0.85 };
  else wing = { span: between(5.8, 7), root: between(4.4, 5.6), tip: between(1.1, 1.7), sweep: between(3, 4), z: wz, x0: 0.85 };
  Object.assign(wing, { dihedral: between(-0.25, 0.05), y: between(-0.25, 0.05), thick: 0.06, camber: 0.01 });

  // ---------------------------------------------------------------- tail
  const tz = len / 2 - 3.2;
  let htail = null, vtail;
  if (tailPlan === 'twin') {
    htail = { span: between(3, 3.8), root: between(2.2, 2.8), tip: 1.0, sweep: between(1.1, 1.6), z: tz + 1.2, y: -0.05, x0: 0.9 };
    vtail = { h: between(2.4, 3.1), root: between(2.4, 3), tip: between(0.9, 1.2), sweep: between(1.4, 2), z: tz - 0.2, y: 0.6, twin: between(1.0, 1.5), cant: between(0.15, 0.4) };
  } else if (tailPlan === 'vee') {
    vtail = { h: between(2.8, 3.4), root: between(2.6, 3.1), tip: 1.0, sweep: between(1.6, 2.1), z: tz, y: 0.4, twin: between(0.7, 1.0), cant: between(0.55, 0.7) };
  } else {
    if (wingPlan !== 'delta') htail = { span: between(3, 3.6), root: between(2.2, 2.6), tip: 0.9, sweep: between(1.1, 1.5), z: tz + 1.2, y: -0.05, x0: 0.8 };
    vtail = { h: between(3.1, 3.8), root: between(3.4, 4.2), tip: between(0.9, 1.3), sweep: between(2.2, 2.9), z: tz - 0.6, y: 0.7 };
  }

  // ---------------------------------------------------------------- canards
  const wing2 = canards ? { span: between(2.2, 2.8), root: between(1.6, 2.1), tip: 0.5, sweep: between(1.1, 1.5), z: nz + len * 0.24, y: between(0.05, 0.35), x0: 0.8, thick: 0.05, camber: 0, dihedral: 0.1 } : null;

  const engines = twinEngine
    ? [{ type: 'nozzle', x: 0.52, y: -0.05, z: len / 2 - 0.3, r: 0.46, len: 0.9, mirror: true }]
    : [{ type: 'nozzle', x: 0, y: -0.02, z: len / 2 - 0.3, r: 0.6, len: 1.0, mirror: false }];

  const spec = {
    id, fuselage: { len, r, shape: 'fighter' },
    canopy: { z: nz + len * 0.27, len: between(2.6, 3.3), w: 0.55, h: between(0.55, 0.68), y: r * 0.55 },
    livery: {
      finish: 'matte', base: scheme.base, camo: { colors: scheme.camo, splinter: !!scheme.splinter, count: 20, size: 0.25 }, belly: scheme.belly, wingBelly: scheme.belly,
      tail: scheme.base, wing: scheme.base, insignia: { v: 0.5, size: 30, lowVis: true }, code, codeV: 0.17, codeSize: 34, codeColor: 'rgba(40,44,50,.75)',
      tailCode: 'FF', tailCodeColor: 'rgba(45,50,56,.7)', radome: 0.06, radomeColor: '#6f777e', rescue: true, intakeWarn: true,
      canopyTint: R() < 0.6 ? '#6b5a2a' : null, oil: [0.62, 0.95], weather: 40 + Math.floor(R() * 40),
    },
    details: {
      pitot: [0, -0.02, nz + 0.05, between(0.8, 1.2)], pilot: [r * 0.6 + 0.05, nz + len * 0.29, 1.0], helmet: 0x5c636a, suit: 0x4d5440, antennas: [[0, 1], [len * 0.15, -1]],
      intakes: { type: twinEngine && R() < 0.75 ? 'side' : R() < 0.5 ? 'belly' : 'side', z: nz + len * 0.34, len: len * 0.32 },
      tipMissiles: wingPlan !== 'delta' || R() < 0.5, tanks: R() < 0.55,
    },
    wing, wing2, htail, vtail, engines,
    gear: { h: 1.9, wheel: 0.33, main: [between(1.3, 1.8), wing.z + wing.root * 0.6] },
  };
  return spec;
}

/** The named jets in the hangar. */
export const FIGHTER_SEEDS = { peregrine: 29, shrike: 32, kestrel: 19 };

/** Physics for a generated jet, from its size and wing plan. */
export function fighterPhysics(spec, name, blurb) {
  const len = spec.fuselage.len, delta = spec.wing.sweep > 5;
  return {
    name, blurb, model: 'craft', roll: delta ? 140 : 170, pitch: 22, base: 200, thr: 460, vmin: delta ? 160 : 145, vmax: Math.round(560 + (19.5 - len) * 25),
    stall: delta ? 150 : 135, vsK: 6200, maxBank: 88, maxPitch: 45, ring: 2.0, chase: 22 + len * 0.2,
    eye: [0, spec.canopy.y + 0.4, spec.canopy.z - 0.5], contrail: true, trail: [spec.engines[0].x || 0, -0.05, len / 2 + 0.4], afterburner: true,
  };
}

/** Fallback shape for the stealth bomber (a flying wing) when its drop-in model is not available. */
export const STEALTH_SPEC = {
  id: 'stealth', fuselage: { len: 15, r: 1.2, shape: 'fighter' }, canopy: { z: -5.2, len: 2.6, w: 0.7, h: 0.45, y: 0.75 },
  livery: { finish: 'matte', base: '#3b3f45', belly: '#33373c', wingBelly: '#33373c', wing: '#3b3f45', tail: '#3b3f45', code: '021', codeColor: 'rgba(20,22,25,.6)', weather: 30 },
  details: { pitot: [0, -0.1, -7.4, 0.6] },
  wing: { span: 26, root: 14, tip: 1.2, sweep: 13, dihedral: 0.2, z: -6.5, y: 0, thick: 0.05, x0: 0.8, camber: 0.01 },
  engines: [{ type: 'nozzle', x: 2.4, y: 0.3, z: 4.6, r: 0.5, len: 0.4 }],
  gear: { h: 2.6, wheel: 0.5, main: [3.2, 0.5] },
};
