// Generic, original aircraft built from a handful of numbers: fuselage, wings, tail, engines, landing gear and
// a painted livery. Used for the extra Sky Challenge aircraft (jumbo jet, cargo turboprop, strike fighter,
// classic twin, warbird, stunt biplane, ultralight). All designs and liveries are fictional.
//
// Conventions match the other aircraft: nose toward -z, fuselage centre line on y = 0, metres.
import * as THREE from 'three';
import { body, loftWing, mesh, rod, lathe } from '../util.js';
import { Painter, FINISH, camo, emblem, text, streak, chips, grime, metalPanels, ribTapes, fanTexture, seedOf } from './finish.js';

// glossy paint with a clear coat, like a real airframe
const PAINT = (color, opts = {}) => new THREE.MeshPhysicalMaterial({ color, roughness: 0.42, metalness: 0.12, clearcoat: 0.55, clearcoatRoughness: 0.28, ...opts });
const canvasTex = (c, srgb) => { const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };

/** Riveted seam: a fine groove with a row of rivet heads beside it. */
function seam(x, x0, y0, x1, y1, { line = 'rgba(0,0,0,.09)', rivet = 'rgba(0,0,0,.08)', gap = 7, width = 1 } = {}) {
  x.strokeStyle = line; x.lineWidth = width; x.beginPath(); x.moveTo(x0, y0); x.lineTo(x1, y1); x.stroke();
  if (!rivet) return;
  const len = Math.hypot(x1 - x0, y1 - y0), n = Math.floor(len / gap), nx = -(y1 - y0) / len * 3, ny = (x1 - x0) / len * 3;
  x.fillStyle = rivet;
  for (let i = 0; i <= n; i++) { const t = i / Math.max(1, n); x.fillRect(x0 + (x1 - x0) * t + nx - 0.7, y0 + (y1 - y0) * t + ny - 0.7, 1.4, 1.4); }
}

/** Skin detail for fuselage (u around, v along) or wings (u around the aerofoil, v along the span):
 *  panel seams, rivet rows, access panels and doors. Returns a colour overlay pass and a bump map. */
function skinDetail(kind, spec) {
  const W = 1024, H = 1024;
  const bump = document.createElement('canvas'); bump.width = W; bump.height = H;
  const b = bump.getContext('2d');
  b.fillStyle = '#808080'; b.fillRect(0, 0, W, H);
  const grooves = { line: '#5c5c5c', rivet: '#a6a6a6', width: 2 };
  const lines = [];
  if (kind === 'fuselage') {
    for (let v = 0.08; v < 0.97; v += 0.07) lines.push([0, H * v, W, H * v]);                 // frames
    for (const u of [0.08, 0.19, 0.42, 0.58, 0.81, 0.92]) lines.push([W * u, H * 0.04, W * u, H * 0.96]); // stringers
  } else if (kind === 'fabric') {
    for (let v = 0.11; v < 1; v += 0.111) lines.push([0, H * v, W, H * v]);                   // ribs under the fabric
  } else {
    for (const u of [0.12, 0.3, 0.7, 0.88]) lines.push([W * u, 0, W * u, H]);                 // spars
    for (let v = 0.12; v < 1; v += 0.125) lines.push([0, H * v, W, H * v]);                   // ribs
  }
  for (const l of lines) seam(b, ...l, kind === 'fabric' ? { line: '#9a9a9a', rivet: '#8c8c8c', width: 6, gap: 9 } : grooves);
  // access panels and doors
  const panel = (ctx, u, v, w, h, style) => { ctx.strokeStyle = style; ctx.lineWidth = 2; ctx.beginPath(); ctx.roundRect(W * u - w / 2, H * v - h / 2, w, h, 4); ctx.stroke(); };
  const panels = [];
  if (kind === 'fuselage') {
    if (spec.windows) { const [v0, v1] = spec.windows; for (const u of [0.31, 0.69]) { panels.push([u, v0 - 0.025, 20, 46], [u, v1 + 0.035, 20, 46]); } }
    for (const u of [0.04, 0.96]) panels.push([u, 0.22, 34, 24], [u, 0.55, 40, 30]);           // belly hatches
    panels.push([0.5, 0.3, 26, 26], [0.5, 0.7, 30, 22]);                                         // top access
  } else if (kind !== 'fabric') panels.push([0.2, 0.3, 30, 22], [0.2, 0.62, 30, 22], [0.8, 0.45, 30, 22]);
  for (const [u, v, w, h] of panels) panel(b, u, v, w, h, '#555');

  // colour overlay: the same seams, very faint, plus a little grime on the belly / trailing edges
  const over = (x) => {
    for (const l of lines) seam(x, ...l, kind === 'fabric' ? { line: 'rgba(0,0,0,.05)', rivet: 'rgba(0,0,0,.06)', gap: 9 } : undefined);
    for (const [u, v, w, h] of panels) panel(x, u, v, w, h, 'rgba(0,0,0,.22)');
    const g = x.createLinearGradient(0, 0, W, 0);
    if (kind === 'fuselage') { g.addColorStop(0, 'rgba(70,60,50,.16)'); g.addColorStop(0.12, 'rgba(70,60,50,0)'); g.addColorStop(0.88, 'rgba(70,60,50,0)'); g.addColorStop(1, 'rgba(70,60,50,.16)'); }
    else { g.addColorStop(0, 'rgba(60,60,60,.07)'); g.addColorStop(0.08, 'rgba(0,0,0,0)'); g.addColorStop(0.92, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(60,60,60,.07)'); }
    x.fillStyle = g; x.fillRect(0, 0, W, H);
  };
  return { bump: canvasTex(bump, false), over };
}

// ------------------------------------------------------------------ paint
/** Wing, tailplane or fin skin in full colour, with its roughness/metalness map.
 *  u runs round the aerofoil (0 = leading edge on top, 0.5 = trailing edge, 1 = leading edge underneath),
 *  v runs from root (canvas bottom) to tip (canvas top). */
function wingSkin(spec, part = 'wing') {
  const L = spec.livery || {}, W = 1024, H = 1024;
  const fin = part === 'tail';
  const finish = fin ? (L.tailFinish || L.finish || 'satin') : (L.wingFinish || L.finish || 'satin');
  const p = new Painter(W, H, finish);
  const top = fin ? (L.tail || L.stripe || '#20384c') : (L.wing || L.base || '#f2f2ee');
  const under = fin ? top : (L.wingBelly || L.belly || top);
  const seed = seedOf(spec.id + part);
  if (finish === 'metal' && !(fin && L.tail)) metalPanels(p, 8, 10, { seed });
  else { p.rect(0, 0, W / 2, H, top); p.rect(W / 2, 0, W / 2, H, under); }
  // camouflage on upper surfaces (both sides of a fin)
  if (L.camo && finish !== 'metal') {
    camo(p, [0, 0, W / 2, H], L.camo.colors, { ...L.camo, seed });
    if (fin) camo(p, [W / 2, 0, W / 2, H], L.camo.colors, { ...L.camo, seed: seed + 1 });
  }
  if (!fin) {
    if (L.boots) { p.rect(0, 0, W * 0.05, H, '#1b1d1f', 0.82, 0); p.rect(W * 0.95, 0, W * 0.05, H, '#1b1d1f', 0.82, 0); }   // de-icing boots
    if (L.sunburst) { // airshow sunburst rays on the upper wing, fanning out from the root
      for (let i = 0; i < 4; i++) {
        const a0 = -0.75 + i * 0.42;
        p.fill(c => { c.moveTo(W * 0.25, H * 1.05); c.lineTo(W * 0.25 + Math.sin(a0) * W * 0.5, H * 1.05 - Math.cos(a0) * H * 1.3); c.lineTo(W * 0.25 + Math.sin(a0 + 0.2) * W * 0.5, H * 1.05 - Math.cos(a0 + 0.2) * H * 1.3); c.closePath(); }, L.sunburst);
      }
    }
    if (L.bands) for (let i = 0; i < L.bands.n; i++) { // black-and-white recognition bands across the chord
      const bh = H * (L.bands.v1 - L.bands.v0) / L.bands.n;
      p.rect(0, H * (1 - L.bands.v1) + bh * i, W, bh + 1, i % 2 ? '#141414' : '#f1efe8', 0.7, 0.02);
    }
    if (L.walkway) { // walkway outline and NO STEP markings near the root
      p.fill(c => { c.rect(W * 0.06, H * 0.84, W * 0.36, H * 0.15); c.rect(W * 0.075, H * 0.848, W * 0.33, H * 0.134); }, 'rgba(20,20,20,.55)');
      text(p, 'NO STEP', W * 0.24, H * 0.8, 20, 'rgba(25,25,25,.7)');
    }
    if (L.insignia && L.insignia.wings !== false) {
      emblem(p, W * 0.22, H * 0.32, 70, { lowVis: L.insignia.lowVis, rot: Math.PI / 2 });
      emblem(p, W * 0.78, H * 0.32, 70, { lowVis: L.insignia.lowVis, rot: -Math.PI / 2 });
    }
    if (L.chips) { chips(p, [0, 0, W * 0.07, H], { seed: seed + 3, color: L.chipColor }); chips(p, [W * 0.93, 0, W * 0.07, H], { seed: seed + 4, color: L.chipColor }); chips(p, [W * 0.05, H * 0.8, W * 0.4, H * 0.2], { seed: seed + 5, count: 90, color: L.chipColor }); }
    if (finish === 'fabric') ribTapes(p, 9);
  } else {
    if (L.tailLogo) { emblem(p, W * 0.27, H * 0.45, 120, { lowVis: L.insignia?.lowVis }); emblem(p, W * 0.73, H * 0.45, 120, { lowVis: L.insignia?.lowVis }); }
    if (L.tailCode) for (const u of [0.27, 0.73]) text(p, L.tailCode, W * u, H * 0.22, 90, L.tailCodeColor || 'rgba(30,34,38,.75)', { weight: 800 });
    if (L.tailStripes) for (let i = 0; i < 3; i++) p.rect(0, H * (0.1 + i * 0.06), W, H * 0.03, L.tailStripes);
    if (L.chips) chips(p, [0, 0, W * 0.06, H], { seed: seed + 6, count: 60, color: L.chipColor });
  }
  grime(p, [0, 0, W, H], { seed: seed + 7, count: L.weather ?? 40 });
  const d = skinDetail(finish === 'fabric' ? 'fabric' : 'wing', spec);
  d.over(p.x);
  return { ...p.textures(), bump: d.bump, finish };
}

/** Fuselage paint (u around the body: 0 and 1 = belly, 0.5 = top; v from the nose at the canvas top to the tail). */
function liveryTexture(spec) {
  const W = 1024, H = 1024;
  const L = spec.livery || {};
  const finish = L.finish || 'satin';
  const p = new Painter(W, H, finish);
  const seed = seedOf(spec.id);
  if (finish === 'metal') metalPanels(p, 12, 14, { seed });
  else p.rect(0, 0, W, H, L.base || '#f2f2ee');
  if (L.camo && finish !== 'metal') camo(p, [W * 0.14, 0, W * 0.72, H], L.camo.colors, { ...L.camo, seed, count: (L.camo.count || 26) + 10 });
  if (L.belly) { p.rect(0, 0, W * 0.16, H, L.belly); p.rect(W * 0.84, 0, W * 0.16, H, L.belly); }
  if (L.top) p.rect(W * 0.36, 0, W * 0.28, H, L.top);
  // cheatline along both sides (u ≈ 0.25 and 0.75)
  if (L.stripe) for (const u of [0.25, 0.75]) {
    p.rect(W * (u - 0.035), H * 0.03, W * 0.07, H * 0.94, L.stripe);
    if (L.stripe2) p.rect(W * (u + (u < 0.5 ? 0.04 : -0.05)), H * 0.05, W * 0.012, H * 0.9, L.stripe2);
  }
  // anti-glare panel ahead of the windscreen
  if (L.antiGlare) p.rect(W * 0.42, H * 0.04, W * 0.16, H * L.antiGlare, '#1e2124', 0.85, 0);
  // passenger windows with a frame, cockpit windows and door outlines
  if (spec.windows) {
    const [v0, v1, n] = spec.windows;
    for (const u of [0.31, 0.69]) for (let i = 0; i < n; i++) {
      const v = v0 + (v1 - v0) * (i / (n - 1));
      p.fill(c => c.roundRect(W * u - 6.5, H * v - 8.5, 13, 17, 5), 'rgba(205,210,214,.9)', 0.3, 0.5);
      p.fill(c => c.roundRect(W * u - 5, H * v - 7, 10, 14, 4), '#18232d', 0.08, 0.1);
    }
    for (const u of [0.36, 0.64]) p.fill(c => c.roundRect(W * u - 14, H * (v0 - 0.06), 28, 18, 5), '#121a22', 0.06, 0.1);
    for (const u of [0.31, 0.69]) for (const v of [v0 - 0.025, v1 + 0.035]) p.fill(c => { c.roundRect(W * u - 11, H * v - 24, 22, 48, 5); c.roundRect(W * u - 9, H * v - 22, 18, 44, 4); }, 'rgba(30,34,38,.45)');
  }
  if (L.nose) p.rect(0, 0, W, H * 0.035, L.nose);
  if (L.radome) p.rect(0, 0, W, H * L.radome, L.radomeColor || '#2a2e32', 0.6, 0);
  if (L.title) for (const [u, rot] of [[0.33, Math.PI / 2], [0.67, -Math.PI / 2]]) text(p, L.title, W * u, H * (L.titleV || 0.42), L.titleSize || 34, L.titleColor || L.stripe || '#123', { rot, spacing: 1 });
  if (L.reg) for (const [u, rot] of [[0.31, Math.PI / 2], [0.69, -Math.PI / 2]]) text(p, L.reg, W * u, H * (L.regV || 0.8), L.regSize || 22, L.regColor || 'rgba(25,28,32,.85)', { rot, weight: 800 });
  if (L.insignia) for (const [u, rot] of [[0.26, Math.PI / 2], [0.74, -Math.PI / 2]]) emblem(p, W * u, H * (L.insignia.v || 0.62), L.insignia.size || 42, { lowVis: L.insignia.lowVis, rot });
  if (L.code) for (const [u, rot] of [[0.3, Math.PI / 2], [0.7, -Math.PI / 2]]) text(p, L.code, W * u, H * (L.codeV || 0.16), L.codeSize || 30, L.codeColor || 'rgba(30,34,38,.7)', { rot, weight: 800 });
  if (L.rescue) for (const [u, rot] of [[0.37, Math.PI / 2], [0.63, -Math.PI / 2]]) text(p, 'RESCUE ▶', W * u, H * 0.22, 12, '#c9381e', { rot, weight: 800 });
  // exhaust soot and oil streaks, worn paint, dirt on the belly
  for (const sd of L.soot || []) for (const u of [sd.u, 1 - sd.u]) streak(p, W * u, H * sd.v0, H * sd.v1, W * (sd.w || 0.05), sd.color || 'rgba(28,24,20,.55)');
  if (L.oil) for (const u of [0.03, 0.97]) streak(p, W * u, H * L.oil[0], H * L.oil[1], W * 0.04, 'rgba(45,35,25,.35)');
  if (L.chips) {
    chips(p, [W * 0.3, H * 0.02, W * 0.4, H * 0.18], { seed: seed + 1, color: L.chipColor });
    chips(p, [W * 0.18, H * 0.3, W * 0.14, H * 0.2], { seed: seed + 2, count: 60, color: L.chipColor });
    chips(p, [W * 0.68, H * 0.3, W * 0.14, H * 0.2], { seed: seed + 3, count: 60, color: L.chipColor });
  }
  grime(p, [0, 0, W * 0.2, H], { seed: seed + 4, count: L.weather ?? 50 });
  grime(p, [W * 0.8, 0, W * 0.2, H], { seed: seed + 5, count: L.weather ?? 50 });
  const d = skinDetail('fuselage', spec); d.over(p.x);
  return { ...p.textures(), bump: d.bump, finish };
}

/** Physical material for a painted, metal or fabric surface driven by a Painter's maps. */
function skinMaterial(tex, opts = {}) {
  const f = FINISH[tex.finish] || FINISH.satin;
  return new THREE.MeshPhysicalMaterial({
    color: 0xffffff, map: tex.map, roughnessMap: tex.orm, metalnessMap: tex.orm, roughness: 1, metalness: 1,
    bumpMap: tex.bump, bumpScale: tex.finish === 'fabric' ? 0.9 : 0.6, clearcoat: f.clearcoat, clearcoatRoughness: 0.25,
    envMapIntensity: tex.finish === 'metal' ? 1.25 : 1, ...opts,
  });
}

/** A tapered, swept, dihedral wing pair: { span (half), root, tip, sweep, dihedral, z (root LE), y, thick, x0 } */
function wingPair(group, w, mat, camber = 0.035) {
  const out = [];
  for (const dir of [-1, 1]) {
    const secs = [0, 0.5, 1].map(t => ({ x: dir * ((w.x0 || 0.4) + t * (w.span - (w.x0 || 0.4))), y: (w.y || 0) + t * (w.dihedral || 0), z: (w.z || 0) + t * (w.sweep || 0), chord: w.root + (w.tip - w.root) * t, thickness: (w.thick || 0.12) * (1 - t * 0.25), twist: -t * 0.02 }));
    out.push(mesh(loftWing(secs, { n: 28, camber }), mat, group));
  }
  return out;
}

/** A hinged control surface (aileron, elevator or rudder) behind a trailing edge. a and b are the hinge
 *  end points, ca and cb the surface chords there. Returns the hinge group: rotate it about x to deflect
 *  (positive = trailing edge down, or to the right for a rudder). */
function controlSurface(parent, a, b, ca, cb, mat) {
  const pivot = new THREE.Group();
  const d = new THREE.Vector3().subVectors(b, a), L = d.length();
  pivot.position.copy(a);
  pivot.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), d.normalize());
  parent.add(pivot);
  const hinge = new THREE.Group(); pivot.add(hinge);
  const ta = Math.max(0.012, ca * 0.09), tb = Math.max(0.01, cb * 0.09);
  // a thin wedge: thick at the hinge, sharp at the trailing edge
  const P = [[0, ta / 2, 0], [0, -ta / 2, 0], [0, 0, ca], [L, tb / 2, 0], [L, -tb / 2, 0], [L, 0, cb]];
  const F = [[0, 2, 5], [0, 5, 3], [1, 4, 5], [1, 5, 2], [0, 3, 4], [0, 4, 1], [0, 1, 2], [3, 5, 4]];
  const pos = [];
  for (const f of F) for (const i of f) pos.push(...P[i]);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
  mesh(g, mat, hinge);
  return hinge;
}

/** Leading-edge z of a wing at spanwise position x (for mounting engines). */
const leAt = (w, x) => (w.z || 0) + (w.sweep || 0) * Math.min(1, Math.abs(x) / w.span);
const yAt = (w, x) => (w.y || 0) + (w.dihedral || 0) * Math.min(1, Math.abs(x) / w.span);

export function buildCraft(spec) {
  const root = new THREE.Group();
  root.name = spec.id;
  const L = spec.livery || {};
  const fin = FINISH[L.finish] || FINISH.satin;
  const base = skinMaterial(wingSkin(spec, 'wing'), { side: THREE.DoubleSide });
  const accent = skinMaterial(wingSkin(spec, 'tail'), { side: THREE.DoubleSide });
  const plain = L.finish === 'metal'
    ? new THREE.MeshPhysicalMaterial({ color: 0xc4cacf, metalness: 0.92, roughness: 0.27, clearcoat: 0.1, side: THREE.DoubleSide })
    : PAINT(L.wing || L.base || '#f2f2ee', { roughness: fin.rough, metalness: fin.metal, clearcoat: fin.clearcoat, side: THREE.DoubleSide });
  const metal = new THREE.MeshStandardMaterial({ color: 0xa7aeb3, metalness: 0.95, roughness: 0.22 });   // oleo struts, rods
  const dark = new THREE.MeshStandardMaterial({ color: 0x24282c, metalness: 0.3, roughness: 0.55 });
  const tint = new THREE.Color(L.canopyTint || 0x1b2a36);
  const glass = new THREE.MeshPhysicalMaterial({ color: tint, metalness: 0.25, roughness: 0.02, transparent: true, opacity: L.canopyTint ? 0.78 : 0.7, clearcoat: 1, clearcoatRoughness: 0.01, envMapIntensity: 1.8, specularIntensity: 1, iridescence: L.canopyTint ? 0.6 : 0.15 });
  const rubber = new THREE.MeshStandardMaterial({ color: 0x141517, roughness: 0.92 });
  const blade = new THREE.MeshStandardMaterial({ color: 0x1a1b1d, roughness: 0.62, metalness: 0.2 });
  const tipPaint = new THREE.MeshStandardMaterial({ color: 0xf2c230, roughness: 0.5 });
  const props = [], glows = [];

  // ---------------------------------------------------------------- fuselage
  const f = spec.fuselage;
  const len = f.len, r = f.r;
  const nz = -len / 2;
  let profile;
  if (f.shape === 'fighter') {
    profile = [[nz, 0.02, 0.02, -0.05 * r], [nz + len * 0.08, r * 0.35, r * 0.35, -0.05 * r], [nz + len * 0.25, r * 0.7, r * 0.75, 0], [nz + len * 0.45, r * 1.25, r * 0.95, 0], [nz + len * 0.75, r * 1.35, r * 0.9, 0], [nz + len * 0.97, r * 1.0, r * 0.75, 0], [nz + len, r * 0.95, r * 0.7, 0]];
  } else if (f.shape === 'pod') {
    profile = [[nz, 0.05, 0.05, 0], [nz + len * 0.15, r * 0.75, r * 0.8, 0], [nz + len * 0.45, r, r, 0], [nz + len * 0.85, r * 0.6, r * 0.65, r * 0.15], [nz + len, 0.08, 0.1, r * 0.35]];
  } else if (f.shape === 'cargo') {
    profile = [[nz, 0.05, 0.05, -0.1 * r], [nz + len * 0.06, r * 0.7, r * 0.75, -0.05 * r], [nz + len * 0.16, r * 1.0, r * 1.0, 0], [nz + len * 0.62, r, r, 0], [nz + len * 0.82, r * 0.7, r * 0.75, r * 0.35], [nz + len, r * 0.18, r * 0.25, r * 0.75]];
  } else {
    // airliner / prop: round nose, constant section, tapered tail cone lifted toward the fin
    const hump = f.hump || 0;
    profile = [[nz, 0.04, 0.04, -0.15 * r], [nz + len * 0.04, r * 0.62, r * 0.62, -0.1 * r], [nz + len * 0.1, r * 0.92, r * 0.94 + hump * 0.5, hump * 0.5], [nz + len * 0.18, r, r + hump, hump], [nz + len * 0.3, r, r + hump * 0.2, hump * 0.2], [nz + len * 0.66, r, r, 0], [nz + len * 0.86, r * 0.62, r * 0.66, r * 0.25], [nz + len, r * 0.1, r * 0.16, r * 0.62]];
  }
  const lv = liveryTexture(spec);
  const fusMat = skinMaterial(lv);
  mesh(body(profile, { seg: 40, steps: 5 }), fusMat, root);

  // canopy / cockpit glass
  if (spec.canopy) {
    const c = spec.canopy;
    const g = new THREE.SphereGeometry(1, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2);
    const m = mesh(g, glass, root, { cast: false });
    m.scale.set(c.w, c.h, c.len / 2); m.position.set(0, c.y, c.z);
    m.renderOrder = 2;
    // canopy frame: a windscreen bow and a rear bow
    for (const t of [-0.62, 0.15]) {
      const a = Math.acos(Math.min(1, Math.abs(t)));
      const bow = mesh(new THREE.TorusGeometry(1, 0.035, 6, 24, Math.PI), dark, root, { cast: false });
      bow.scale.set(c.w * Math.sin(a) * 1.01, c.h * Math.sin(a) * 1.01, 1); bow.position.set(0, c.y, c.z + t * c.len / 2);
    }
  }
  if (spec.windscreen) {
    // airliner-style cockpit glazing on the nose
    const g = new THREE.SphereGeometry(1, 24, 10, -Math.PI * 0.42, Math.PI * 0.84, Math.PI * 0.18, Math.PI * 0.2);
    const m = mesh(g, glass, root, { cast: false });
    m.rotation.y = Math.PI; m.scale.set(r * 0.98, r * 0.98, r * 1.6); m.position.set(0, r * 0.02 + (f.hump || 0) * 0.3, nz + len * 0.085);
  }

  // ---------------------------------------------------------------- wings
  for (const w of [spec.wing, spec.wing2].filter(Boolean)) wingPair(root, w, base, w.camber ?? 0.035);
  const surfaces = [];
  // trailing-edge point of a wing at fraction t of its half-span
  const te = (w, dir, t) => { const x0 = w.x0 ?? 0.4, c = w.root + (w.tip - w.root) * t; return { p: new THREE.Vector3(dir * (x0 + t * (w.span - x0)), (w.y || 0) + t * (w.dihedral || 0), (w.z || 0) + t * (w.sweep || 0) + c), c }; };
  const wingSurfaces = (w, t0, t1, frac, axis, mat) => {
    for (const dir of [-1, 1]) {
      // hinge runs outboard on the right, so on the left take the points in the other order to keep +x outward-right
      const A = te(w, dir, dir > 0 ? t0 : t1), B = te(w, dir, dir > 0 ? t1 : t0);
      surfaces.push({ hinge: controlSurface(root, A.p, B.p, A.c * frac, B.c * frac, mat), axis, side: dir });
    }
  };
  if (spec.wing) wingSurfaces(spec.wing, 0.55, 0.93, 0.2, 'roll', base);
  if (spec.wing2 && spec.struts) {
    for (const dir of [-1, 1]) for (const dz of [0.05, 0.55]) rod(root, [dir * spec.wing.span * 0.7, yAt(spec.wing, spec.wing.span * 0.7) + 0.05, leAt(spec.wing, spec.wing.span * 0.7) + dz], [dir * spec.wing2.span * 0.7, yAt(spec.wing2, spec.wing2.span * 0.7) - 0.02, leAt(spec.wing2, spec.wing2.span * 0.7) + dz], 0.025, metal);
    for (const dir of [-1, 1]) rod(root, [dir * 0.35, r * 0.6, spec.wing2.z + 0.3], [dir * 0.4, spec.wing2.y, spec.wing2.z + 0.3], 0.025, metal);
  }
  if (spec.wingStruts) {
    const w = spec.wing;
    for (const dir of [-1, 1]) rod(root, [dir * r * 0.8, -r * 0.6, w.z + w.root * 0.4], [dir * w.span * 0.55, yAt(w, w.span * 0.55), leAt(w, w.span * 0.55) + w.root * 0.4], 0.03, metal);
  }

  // ---------------------------------------------------------------- tail
  const ht = spec.htail;
  if (ht) { wingPair(root, { ...ht, x0: ht.x0 ?? 0.1, thick: 0.09 }, base, 0); wingSurfaces({ ...ht, x0: ht.x0 ?? 0.1 }, 0.06, 0.95, 0.28, 'pitch', base); }
  const vt = spec.vtail;
  if (vt) {
    for (const xo of vt.twin ? [-vt.twin, vt.twin] : [0]) {
      const secs = [0, 1].map(t => ({ x: 0, y: (vt.y || 0) + t * vt.h, z: vt.z + t * (vt.sweep || 0), chord: vt.root + (vt.tip - vt.root) * t, thickness: 0.09 }));
      // loftWing lofts along the sections; rotate a horizontal loft upright
      const g = loftWing(secs.map(s => ({ ...s, x: s.y, y: 0 })), { n: 20, camber: 0 });
      const m = mesh(g, accent, root);
      m.rotation.z = Math.PI / 2 + (vt.cant ? Math.sign(xo) * vt.cant : 0);
      m.position.x = xo;
      // rudder on the fin's trailing edge
      const fin = t => { const c = vt.root + (vt.tip - vt.root) * t; return { p: new THREE.Vector3(xo - Math.sin(vt.cant ? Math.sign(xo) * vt.cant : 0) * t * vt.h, (vt.y || 0) + t * vt.h * Math.cos(vt.cant || 0), vt.z + t * (vt.sweep || 0) + c), c }; };
      const A = fin(0.06), B = fin(0.9);
      surfaces.push({ hinge: controlSurface(root, A.p, B.p, A.c * 0.3, B.c * 0.3, accent), axis: 'yaw', side: 1 });
    }
  }

  // ---------------------------------------------------------------- engines
  for (const e of spec.engines || []) {
    for (const sx of e.mirror === false ? [1] : [-1, 1]) {
      const ex = e.x * sx;
      if (e.type === 'jet') {
        const g = new THREE.Group(); g.position.set(ex, e.y, e.z); root.add(g);
        const nac = mesh(lathe([[e.r * 0.86, 0], [e.r, e.len * 0.08], [e.r * 0.95, e.len * 0.7], [e.r * 0.62, e.len]], 32), PAINT(L.engine || '#d9dcde', { metalness: 0.25, roughness: 0.32, clearcoat: 0.6 }), g);
        nac.rotation.x = Math.PI / 2;
        // polished inlet lip, fan face with blades, spinner
        const lip = mesh(new THREE.TorusGeometry(e.r * 0.9, e.r * 0.07, 10, 40), new THREE.MeshStandardMaterial({ color: 0xd8dde0, metalness: 1, roughness: 0.15 }), g, { cast: false });
        lip.position.z = 0.02;
        const fan = mesh(new THREE.CircleGeometry(e.r * 0.84, 40), new THREE.MeshStandardMaterial({ map: fanTexture(), metalness: 0.7, roughness: 0.35 }), g, { cast: false }); fan.position.z = e.r * 0.25; fan.rotation.y = Math.PI;
        const spin = mesh(new THREE.ConeGeometry(e.r * 0.2, e.r * 0.45, 20).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x23282c, metalness: 0.8, roughness: 0.3 }), g); spin.position.z = e.r * 0.05;
        if (e.pylon !== false) rod(root, [ex, e.y + e.r * 0.8, e.z + e.len * 0.45], [ex, e.y + e.r * 0.8 + (e.pylon || 0.8), e.z + e.len * 0.3], e.r * 0.18, plain);
        const noz = mesh(new THREE.CylinderGeometry(e.r * 0.45, e.r * 0.55, e.r * 0.5, 18, 1, true).rotateX(Math.PI / 2), dark, g); noz.position.z = e.len + e.r * 0.2;
      } else if (e.type === 'nozzle') {
        // fighter exhausts with afterburner glow
        const noz = mesh(new THREE.CylinderGeometry(e.r * 0.85, e.r, e.len, 20, 1, true).rotateX(Math.PI / 2), metal, root); noz.position.set(ex, e.y, e.z);
        const glow = mesh(new THREE.CircleGeometry(e.r * 0.8, 20), new THREE.MeshBasicMaterial({ color: 0xff8a3a, transparent: true, opacity: 0.0, toneMapped: false }), root, { cast: false });
        glow.position.set(ex, e.y, e.z + e.len / 2 + 0.02); glows.push(glow);
      } else {
        // propeller: radial (round cowl) or turboprop (long nacelle) or nose prop on the fuselage
        const g = new THREE.Group(); g.position.set(ex, e.y, e.z); root.add(g);
        if (e.type === 'radial') {
          const c = mesh(lathe([[e.r * 0.55, 0], [e.r * 0.62, e.r * 0.25], [e.r * 0.5, e.len]], 24), PAINT(L.cowl || L.base || '#c9ccc9', L.finish === 'metal' ? { metalness: 0.92, roughness: 0.24, clearcoat: 0.1 } : { metalness: 0.1, roughness: (FINISH[L.finish] || FINISH.satin).rough }), g); c.rotation.x = Math.PI / 2;
        } else if (e.type === 'turboprop') {
          const c = mesh(lathe([[e.r * 0.3, 0], [e.r * 0.45, e.r * 0.5], [e.r * 0.5, e.len * 0.6], [e.r * 0.25, e.len]], 20), plain, g); c.rotation.x = Math.PI / 2;
        }
        const hub = mesh(new THREE.ConeGeometry(e.hub || 0.18, (e.hub || 0.18) * 1.8, 16).rotateX(-Math.PI / 2), PAINT(L.spinner || '#c9ccc9', { metalness: 0.6 }), g);
        hub.position.z = -0.12;
        const prop = new THREE.Group(); prop.position.z = -0.18 * (e.pusher ? -1 : 1) + (e.pusher ? e.len : 0); g.add(prop);
        const blades = e.blades || 3;
        for (let i = 0; i < blades; i++) {
          // tapered, twisted-looking blade in matte black with a painted yellow tip, as on real propellers
          const arm = new THREE.Group(); arm.rotation.z = (i / blades) * Math.PI * 2; prop.add(arm);
          const bl = mesh(new THREE.CylinderGeometry(e.prop * 0.035, e.prop * 0.06, e.prop * 0.9, 8, 1).scale(1, 1, 0.3), blade, arm);
          bl.position.y = e.prop * 0.45; bl.rotation.y = 0.35;
          const tp = mesh(new THREE.CylinderGeometry(e.prop * 0.02, e.prop * 0.035, e.prop * 0.1, 8, 1).scale(1, 1, 0.3), tipPaint, arm);
          tp.position.y = e.prop * 0.95; tp.rotation.y = 0.35;
        }
        const disc = mesh(new THREE.CircleGeometry(e.prop, 32), new THREE.MeshBasicMaterial({ color: 0x222222, transparent: true, opacity: 0, depthWrite: false }), prop, { cast: false });
        props.push({ prop, disc });
      }
    }
  }

  // ---------------------------------------------------------------- landing gear
  const gh = spec.gear?.h || 1.5;
  const beforeGear = root.children.length;
  if (spec.gear) {
    const hubMat = new THREE.MeshStandardMaterial({ color: 0xb9bfc3, metalness: 0.9, roughness: 0.3 });
    const wheel = (x, y, z, rad, wdt = rad * 0.6) => {
      const t = mesh(new THREE.TorusGeometry(rad * 0.72, rad * 0.3, 10, 24).rotateY(Math.PI / 2), rubber, root); t.position.set(x, y, z); t.scale.set(wdt / (rad * 0.6), 1, 1);
      const h = mesh(new THREE.CylinderGeometry(rad * 0.5, rad * 0.5, wdt * 0.8, 16).rotateZ(Math.PI / 2), hubMat, root); h.position.set(x, y, z);
    };
    const wr = spec.gear.wheel || gh * 0.22;
    const main = spec.gear.main || [r * 1.2, spec.wing?.z + spec.wing?.root * 0.55 || 0];
    for (const sx of [-1, 1]) {
      rod(root, [sx * main[0] * 0.8, -r * 0.4, main[1]], [sx * main[0], -gh + wr, main[1]], wr * 0.25, metal);
      for (const k of spec.gear.bogie ? [-wr * 1.2, wr * 1.2] : [0]) wheel(sx * main[0], -gh + wr, main[1] + k, wr);
    }
    if (spec.gear.type === 'tail') {
      rod(root, [0, -r * 0.4, len * 0.42], [0, -gh * 0.35, len * 0.46], wr * 0.15, metal); wheel(0, -gh * 0.35 - wr * 0.4, len * 0.46, wr * 0.4);
    } else {
      const nzz = nz + len * 0.12;
      rod(root, [0, -r * 0.5, nzz], [0, -gh + wr * 0.8, nzz], wr * 0.22, metal); wheel(0, -gh + wr * 0.8, nzz, wr * 0.8);
    }
  }

  root.children.slice(beforeGear).forEach(o => (o.userData.gearPart = true)); // kept under drop-in models that have no wheels

  // ultralight: tail boom
  if (spec.boom) rod(root, [0, spec.boom.y, spec.boom.z0], [0, spec.boom.y, spec.boom.z1], spec.boom.r, metal);

  // ---------------------------------------------------------------- small details that sell it as a real aircraft
  const D = spec.details || {};
  const antennaMat = new THREE.MeshStandardMaterial({ color: L.antenna || 0x2b2f33, roughness: 0.6 });
  for (const [z, up] of D.antennas || [[nz + len * 0.45, 1], [nz + len * 0.35, -1]]) {
    const a = mesh(new THREE.BoxGeometry(0.03 + r * 0.01, r * 0.22, r * 0.16), antennaMat, root);
    a.position.set(0, up * (r * (f.shape === 'fighter' ? 0.9 : 1) + r * 0.08), z); a.rotation.x = -0.35 * up;
  }
  if (D.pitot) { const [x, y, z, l] = D.pitot; rod(root, [x, y, z], [x, y, z - l], 0.018 + r * 0.004, metal); }
  if (D.stacks) { // short exhaust stubs along the cowling
    const sm = new THREE.MeshStandardMaterial({ color: 0x5a3b2a, metalness: 0.6, roughness: 0.65 });
    for (const sx of [-1, 1]) for (let i = 0; i < D.stacks.n; i++) {
      const st = mesh(new THREE.CylinderGeometry(0.045, 0.055, 0.16, 8).rotateZ(Math.PI / 2), sm, root);
      st.position.set(sx * D.stacks.x, D.stacks.y, D.stacks.z + i * D.stacks.gap); st.rotation.y = sx * 0.4;
    }
  }
  if (D.pilot) { // a seated pilot: helmet, visor and shoulders, seen through the canopy
    const [py, pz, k = 1] = D.pilot;
    const suit = new THREE.MeshStandardMaterial({ color: D.suit || 0x4a5240, roughness: 0.85 });
    const helmet = new THREE.MeshPhysicalMaterial({ color: D.helmet || 0xe8e6df, roughness: 0.35, clearcoat: 0.6 });
    const sh = mesh(new THREE.SphereGeometry(0.22 * k, 14, 10), suit, root, { cast: false }); sh.scale.set(1.25, 0.8, 0.8); sh.position.set(0, py - 0.18 * k, pz + 0.05);
    const hd = mesh(new THREE.SphereGeometry(0.13 * k, 16, 12), helmet, root, { cast: false }); hd.position.set(0, py + 0.05 * k, pz);
    const vis = mesh(new THREE.SphereGeometry(0.135 * k, 14, 8, -0.9, 1.8, 1.1, 0.75), new THREE.MeshStandardMaterial({ color: 0x14181c, metalness: 0.6, roughness: 0.1 }), root, { cast: false });
    vis.position.set(0, py + 0.05 * k, pz); vis.rotation.y = Math.PI;
  }
  if (D.intakes) { // engine air intakes: boxy side ducts or a chin scoop, with dark mouths
    const ik = D.intakes, il = ik.len || len * 0.3;
    const duct = PAINT(L.base || '#8f979e', { roughness: (FINISH[L.finish] || FINISH.satin).rough });
    const mouth = new THREE.MeshStandardMaterial({ color: 0x0d0f11, roughness: 0.9 });
    const sides = ik.type === 'belly' ? [[0, -r * 0.82, r * 1.0, r * 0.55]] : [[-r * 0.92, -r * 0.18, r * 0.5, r * 0.75], [r * 0.92, -r * 0.18, r * 0.5, r * 0.75]];
    for (const [x, y, w, h] of sides) {
      const d = mesh(new THREE.BoxGeometry(w, h, il), duct, root); d.position.set(x, y, ik.z + il / 2);
      const m = mesh(new THREE.PlaneGeometry(w * 0.86, h * 0.8), mouth, root, { cast: false }); m.position.set(x, y, ik.z - 0.01); m.rotation.y = Math.PI;
    }
  }
  const tipOf = (w, side) => new THREE.Vector3(side * w.span, (w.y || 0) + (w.dihedral || 0), (w.z || 0) + (w.sweep || 0));
  if (D.tipMissiles && spec.wing) { // wingtip missiles: white body, dark nose, four small fins
    const body = new THREE.MeshStandardMaterial({ color: 0xe8e9e6, roughness: 0.45 }), nose = new THREE.MeshStandardMaterial({ color: 0x2b2f33, roughness: 0.4 });
    for (const side of [-1, 1]) {
      const t = tipOf(spec.wing, side), ml = Math.max(2.4, spec.wing.tip * 1.6);
      const m = mesh(new THREE.CylinderGeometry(0.07, 0.07, ml, 10).rotateX(Math.PI / 2), body, root); m.position.set(t.x + side * 0.08, t.y, t.z + spec.wing.tip * 0.4);
      const n = mesh(new THREE.ConeGeometry(0.07, 0.3, 10).rotateX(-Math.PI / 2), nose, root); n.position.set(t.x + side * 0.08, t.y, t.z + spec.wing.tip * 0.4 - ml / 2 - 0.15);
      for (const a of [0, Math.PI / 2]) { const f = mesh(new THREE.BoxGeometry(0.36, 0.015, 0.25).rotateZ(a), body, root); f.position.set(t.x + side * 0.08, t.y, t.z + spec.wing.tip * 0.4 + ml / 2 - 0.2); }
    }
  }
  if (D.tanks && spec.wing) { // under-wing drop tanks on pylons
    const tank = PAINT(L.belly || L.base || '#aab2b7', { roughness: 0.6 });
    for (const side of [-1, 1]) {
      const w = spec.wing, f = 0.45, x = side * ((w.x0 ?? 0.4) + f * (w.span - (w.x0 ?? 0.4))), z = (w.z || 0) + f * (w.sweep || 0) + (w.root + (w.tip - w.root) * f) * 0.4, y = (w.y || 0) + f * (w.dihedral || 0) - 0.55;
      const tk = mesh(lathe([[0, 0], [0.18, 0.5], [0.24, 1.2], [0.22, 2.4], [0.12, 3.0], [0, 3.2]], 16), tank, root); tk.rotation.x = Math.PI / 2; tk.position.set(x, y, z - 1.6);
      const py = mesh(new THREE.BoxGeometry(0.06, 0.35, 0.9), tank, root); py.position.set(x, y + 0.3, z);
    }
  }
  if (D.landingLight) for (const [x, y, z] of D.landingLight) {
    const ll = mesh(new THREE.CircleGeometry(0.07 + r * 0.02, 16), new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff4d6, emissiveIntensity: 0.6, roughness: 0.1 }), root, { cast: false });
    ll.position.set(x, y, z); ll.rotation.y = Math.PI;
  }

  root.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  root.userData.props = props;
  root.userData.surfaces = surfaces;
  root.userData.glows = glows;
  root.userData.gear = gh;
  return root;
}

// ------------------------------------------------------------------ the extra aircraft (fictional)
export const CRAFT_SPECS = {
  jumbo: {
    id: 'jumbo', fuselage: { len: 70, r: 3.2, hump: 1.3 }, windows: [0.12, 0.82, 64], windscreen: true,
    livery: { finish: 'gloss', base: '#f6f6f3', belly: '#cdd1d4', stripe: '#1b3f6b', stripe2: '#d5a64c', tail: '#1b3f6b', title: 'FIRST FLIGHT GLOBAL', titleSize: 30, titleColor: '#1b3f6b', titleV: 0.3, engine: '#eceeef', wing: '#c3c8cc', wingFinish: 'satin', walkway: true, tailLogo: true, reg: 'FF-GLBA', regV: 0.86, regSize: 20, oil: [0.35, 0.75], weather: 30 },
    details: { pitot: [1.6, 0.8, -32.5, 0.6] },
    wing: { span: 32, root: 14, tip: 3.8, sweep: 19, dihedral: 2.4, z: -6, y: -1.4, thick: 0.11 },
    htail: { span: 11, root: 7, tip: 2.4, sweep: 7, z: 26, y: 1.2, dihedral: 0.8 },
    vtail: { h: 11, root: 9.5, tip: 3.4, sweep: 8, z: 24.5, y: 2 },
    engines: [{ type: 'jet', x: 11, y: -3.8, z: -3.5, r: 1.35, len: 6 }, { type: 'jet', x: 20.5, y: -2.6, z: 3.3, r: 1.3, len: 5.6 }],
    gear: { h: 5.6, wheel: 0.62, bogie: true, main: [3.6, 2] },
  },
  cargo: {
    id: 'cargo', fuselage: { len: 30, r: 2.3, shape: 'cargo' }, windscreen: true,
    livery: { finish: 'matte', base: '#5f6858', camo: { colors: ['#4b5446', '#6c7261', '#3f473a'], count: 22, size: 0.2 }, belly: '#7f867a', wingBelly: '#7f867a', stripe: null, tail: '#5f6858', wing: '#5f6858', title: 'AIR LIFT', titleSize: 22, titleColor: 'rgba(28,32,26,.75)', titleV: 0.35, cowl: '#56604c', engine: '#56604c', insignia: { v: 0.56, size: 40, lowVis: true }, reg: 'FF-0417', regV: 0.74, regColor: 'rgba(25,28,24,.8)', tailCode: '0417', radome: 0.035, chips: true, chipColor: '#8f958a', oil: [0.3, 0.7], weather: 80 },
    details: { pitot: [1.3, 0.2, -14.6, 0.7] },
    wing: { span: 20, root: 4.3, tip: 2.5, sweep: 0.5, dihedral: 0, z: -3.2, y: 2.05, thick: 0.15 },
    htail: { span: 8, root: 3.6, tip: 1.8, sweep: 1.2, z: 11.2, y: 2.6 },
    vtail: { h: 7.2, root: 5.5, tip: 2.2, sweep: 2.8, z: 9.8, y: 2 },
    engines: [{ type: 'turboprop', x: 5.4, y: 1.7, z: -4.4, r: 0.75, len: 4, prop: 2.0, blades: 4, hub: 0.32 }, { type: 'turboprop', x: 10.4, y: 1.8, z: -4.0, r: 0.7, len: 3.6, prop: 2.0, blades: 4, hub: 0.3 }],
    gear: { h: 3.0, wheel: 0.55, main: [2.4, 0.5] },
  },
  fighter: {
    id: 'fighter', fuselage: { len: 17, r: 0.95, shape: 'fighter' }, canopy: { z: -3.9, len: 3.0, w: 0.55, h: 0.62, y: 0.55 },
    livery: { finish: 'matte', base: '#8f979e', camo: { colors: ['#7b848c', '#a1a9af'], splinter: true, count: 20, size: 0.25 }, belly: '#aab2b7', wingBelly: '#aab2b7', tail: '#8a9299', wing: '#8f979e', insignia: { v: 0.5, size: 30, lowVis: true }, code: '104', codeV: 0.17, codeSize: 34, codeColor: 'rgba(45,50,56,.75)', tailCode: 'FF', tailCodeColor: 'rgba(50,56,62,.7)', radome: 0.06, radomeColor: '#7d858c', rescue: true, intakeWarn: true, canopyTint: '#6b5a2a', oil: [0.62, 0.95], weather: 60 },
    details: { pitot: [0, -0.02, -8.45, 1.1], pilot: [0.62, -3.55, 1.0], helmet: 0x5c636a, suit: 0x4d5440, antennas: [[-1.5, 1], [2.4, -1]] },
    wing: { span: 6.2, root: 5.2, tip: 1.4, sweep: 3.4, dihedral: -0.1, z: -1.6, y: -0.15, thick: 0.06, x0: 0.9, camber: 0.01 },
    htail: { span: 3.4, root: 2.4, tip: 1.0, sweep: 1.3, z: 6.0, y: -0.05, x0: 0.9 },
    vtail: { h: 2.9, root: 2.8, tip: 1.0, sweep: 1.8, z: 4.6, y: 0.6, twin: 1.3, cant: 0.3 },
    engines: [{ type: 'nozzle', x: 0.55, y: -0.05, z: 8.2, r: 0.48, len: 0.9 }],
    gear: { h: 1.9, wheel: 0.33, main: [1.4, 1.6] },
  },
  classic: {
    id: 'classic', fuselage: { len: 19.6, r: 1.3 }, windows: [0.2, 0.72, 14], windscreen: true,
    livery: { finish: 'metal', stripe: '#a32b2b', stripe2: '#2a3d6b', tail: '#a32b2b', tailFinish: 'gloss', tailStripes: '#f2f2ee', title: 'SKYWAYS', titleSize: 30, titleColor: '#a32b2b', titleV: 0.33, cowl: '#c6ccd0', boots: true, walkway: true, reg: 'FF-1937', regV: 0.83, regSize: 20, weather: 30 },
    details: { pitot: [0.5, 0.3, -9.6, 0.5] },
    wing: { span: 14.5, root: 4.4, tip: 1.6, sweep: 1.4, dihedral: 1.0, z: -2.8, y: -0.75, thick: 0.15 },
    htail: { span: 4.4, root: 2.2, tip: 1.0, sweep: 0.8, z: 7.6, y: 0.5 },
    vtail: { h: 3.3, root: 3.0, tip: 1.1, sweep: 1.8, z: 6.8, y: 0.8 },
    engines: [{ type: 'radial', x: 2.9, y: -0.5, z: -4.6, r: 0.95, len: 2.4, prop: 1.75, blades: 3, hub: 0.28 }],
    gear: { h: 2.3, wheel: 0.62, type: 'tail', main: [2.9, -2.8] },
  },
  warbird: {
    id: 'warbird', fuselage: { len: 9.7, r: 0.72, shape: 'prop' }, canopy: { z: -0.4, len: 2.0, w: 0.45, h: 0.55, y: 0.45 },
    livery: { finish: 'matte', base: '#5b6244', belly: '#9fa6a8', wingBelly: '#9fa6a8', stripe: null, tail: '#5b6244', wing: '#5b6244', title: '27', titleSize: 34, titleColor: '#efe8d5', titleV: 0.55, spinner: '#e9e4d4', nose: '#d9c25a', antiGlare: 0.24, insignia: { v: 0.66, size: 40 }, bands: { v0: 0.12, v1: 0.4, n: 5 }, soot: [{ u: 0.25, v0: 0.08, v1: 0.5, w: 0.07 }], chips: true, chipColor: '#bcc1c4', oil: [0.12, 0.6], weather: 85, reg: 'FF-27W', regV: 0.86, regSize: 16, regColor: 'rgba(230,225,210,.8)' },
    details: { stacks: { x: 0.66, y: 0.2, z: -4.15, n: 6, gap: 0.17 }, pilot: [0.6, -0.25, 1.0], helmet: 0x5a4632, suit: 0x5a4a34 },
    wing: { span: 5.7, root: 2.5, tip: 1.1, sweep: 0.5, dihedral: 0.45, z: -1.4, y: -0.45, thick: 0.13 },
    htail: { span: 2.1, root: 1.2, tip: 0.6, sweep: 0.4, z: 3.9, y: 0.15 },
    vtail: { h: 1.6, root: 1.4, tip: 0.6, sweep: 0.8, z: 3.5, y: 0.3 },
    engines: [{ type: 'nose', x: 0, y: 0, z: -4.85, r: 0.6, len: 0.4, prop: 1.65, blades: 3, hub: 0.26, mirror: false }],
    gear: { h: 1.75, wheel: 0.36, type: 'tail', main: [1.6, -1.3] },
  },
  biplane: {
    id: 'biplane', fuselage: { len: 5.8, r: 0.5, shape: 'prop' }, canopy: { z: 0.1, len: 0.9, w: 0.32, h: 0.25, y: 0.42 },
    livery: { finish: 'gloss', wingFinish: 'fabric', tailFinish: 'fabric', base: '#c8262b', belly: '#f2f2ee', stripe: '#f2f2ee', tail: '#f2f2ee', tailStripes: '#c8262b', title: 'STUNT', titleSize: 26, titleColor: '#f2f2ee', titleV: 0.55, spinner: '#f2f2ee', wing: '#c8262b', wingBelly: '#c8262b', sunburst: '#f2f2ee', reg: 'FF-215S', regV: 0.82, regSize: 18, regColor: '#f2f2ee', weather: 20 },
    details: { pilot: [0.6, 0.2, 0.85], helmet: 0x5a3b26, suit: 0x3a3f46, antennas: [] },
    wing: { span: 2.7, root: 1.05, tip: 0.95, sweep: 0.1, dihedral: 0.12, z: -1.0, y: -0.3, thick: 0.12 },
    wing2: { span: 2.8, root: 1.05, tip: 0.95, sweep: 0.1, dihedral: 0.05, z: -1.35, y: 0.95, thick: 0.12 },
    struts: true,
    htail: { span: 1.2, root: 0.7, tip: 0.45, sweep: 0.2, z: 2.25, y: 0.05 },
    vtail: { h: 0.95, root: 0.8, tip: 0.4, sweep: 0.35, z: 2.0, y: 0.25 },
    engines: [{ type: 'nose', x: 0, y: 0, z: -2.9, r: 0.45, len: 0.3, prop: 0.95, blades: 2, hub: 0.16, mirror: false }],
    gear: { h: 1.25, wheel: 0.24, type: 'tail', main: [0.6, -1.4] },
  },
  ultralight: {
    id: 'ultralight', fuselage: { len: 3.1, r: 0.5, shape: 'pod' }, canopy: { z: -0.6, len: 1.6, w: 0.45, h: 0.5, y: 0.1 },
    livery: { finish: 'gloss', wingFinish: 'fabric', tailFinish: 'fabric', base: '#f3c02f', belly: '#2e3338', stripe: '#2e3338', tail: '#f3c02f', title: 'SKYFLY', titleSize: 26, titleColor: '#2e3338', titleV: 0.45, wing: '#f6f3ea', reg: 'FF-UL07', regV: 0.72, regSize: 16, weather: 20 },
    details: { pilot: [0.25, -0.45, 0.9], helmet: 0xf2f2f2, suit: 0x2e3a4a, antennas: [] },
    wing: { span: 5.0, root: 1.5, tip: 1.2, sweep: 0, dihedral: 0.2, z: -0.65, y: 1.25, thick: 0.13, x0: 0.05 },
    wingStruts: true,
    boom: { y: 0.65, z0: 0.6, z1: 4.6, r: 0.06 },
    htail: { span: 1.4, root: 0.65, tip: 0.5, sweep: 0.1, z: 4.2, y: 0.65, x0: 0.02 },
    vtail: { h: 0.95, root: 0.7, tip: 0.45, sweep: 0.25, z: 4.1, y: 0.65 },
    engines: [{ type: 'nose', x: 0, y: 0.75, z: 0.6, r: 0.25, len: 0.2, prop: 0.8, blades: 2, hub: 0.12, mirror: false, pusher: true }],
    gear: { h: 1.0, wheel: 0.2, main: [0.75, 0.15] },
  },
};
