// Generic, original aircraft built from a handful of numbers: fuselage, wings, tail, engines, landing gear and
// a painted livery. Used for the extra Sky Challenge aircraft (jumbo jet, cargo turboprop, strike fighter,
// classic twin, warbird, stunt biplane, ultralight). All designs and liveries are fictional.
//
// Conventions match the other aircraft: nose toward -z, fuselage centre line on y = 0, metres.
import * as THREE from 'three';
import { body, loftWing, mesh, rod, lathe } from '../util.js';

const PAINT = (color, opts = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.38, metalness: 0.12, ...opts });

/** Fuselage paint: base colour, belly, cheatline, windows and a registration-style title. */
function liveryTexture(spec) {
  const W = 1024, H = 1024, c = document.createElement('canvas');
  c.width = W; c.height = H;
  const x = c.getContext('2d');
  const L = spec.livery || {};
  x.fillStyle = L.base || '#f2f2ee'; x.fillRect(0, 0, W, H);
  // belly (u near 0 and 1 is the bottom)
  if (L.belly) { x.fillStyle = L.belly; x.fillRect(0, 0, W * 0.16, H); x.fillRect(W * 0.84, 0, W * 0.16, H); }
  // top colour (u near 0.5)
  if (L.top) { x.fillStyle = L.top; x.fillRect(W * 0.36, 0, W * 0.28, H); }
  // cheatline along both sides (u ≈ 0.25 and 0.75)
  if (L.stripe) {
    for (const u of [0.25, 0.75]) {
      x.fillStyle = L.stripe; x.fillRect(W * (u - 0.035), H * 0.03, W * 0.07, H * 0.94);
      if (L.stripe2) { x.fillStyle = L.stripe2; x.fillRect(W * (u + (u < 0.5 ? 0.04 : -0.05)), H * 0.05, W * 0.012, H * 0.9); }
    }
  }
  // passenger windows
  if (spec.windows) {
    const [v0, v1, n] = spec.windows;
    x.fillStyle = '#1d2a35';
    for (const u of [0.31, 0.69]) for (let i = 0; i < n; i++) {
      const v = v0 + (v1 - v0) * (i / (n - 1));
      x.beginPath(); x.roundRect(W * u - 5, H * v - 7, 10, 14, 4); x.fill();
    }
    // cockpit windows
    x.fillStyle = '#16202a';
    for (const u of [0.36, 0.64]) { x.beginPath(); x.roundRect(W * u - 14, H * (v0 - 0.06), 28, 18, 5); x.fill(); }
  }
  // nose cone colour
  if (L.nose) { x.fillStyle = L.nose; x.fillRect(0, 0, W, H * 0.035); }
  // title on both sides
  if (L.title) {
    x.fillStyle = L.titleColor || L.stripe || '#123'; x.font = `700 ${L.titleSize || 34}px system-ui, sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle';
    for (const [u, rot] of [[0.33, Math.PI / 2], [0.67, -Math.PI / 2]]) {
      x.save(); x.translate(W * u, H * (L.titleV || 0.42)); x.rotate(rot); x.fillText(L.title, 0, 0); x.restore();
    }
  }
  // panel lines
  x.strokeStyle = 'rgba(0,0,0,.08)'; x.lineWidth = 1;
  for (let v = 0.08; v < 1; v += 0.07) { x.beginPath(); x.moveTo(0, H * v); x.lineTo(W, H * v); x.stroke(); }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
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

/** Leading-edge z of a wing at spanwise position x (for mounting engines). */
const leAt = (w, x) => (w.z || 0) + (w.sweep || 0) * Math.min(1, Math.abs(x) / w.span);
const yAt = (w, x) => (w.y || 0) + (w.dihedral || 0) * Math.min(1, Math.abs(x) / w.span);

export function buildCraft(spec) {
  const root = new THREE.Group();
  root.name = spec.id;
  const L = spec.livery || {};
  const base = PAINT(L.wing || L.base || '#f2f2ee', { roughness: 0.42, side: THREE.DoubleSide });
  const accent = PAINT(L.tail || L.stripe || '#20384c', { side: THREE.DoubleSide });
  const metal = new THREE.MeshStandardMaterial({ color: 0x9aa3a8, metalness: 0.85, roughness: 0.3 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x24282c, metalness: 0.3, roughness: 0.55 });
  const glass = new THREE.MeshPhysicalMaterial({ color: 0x1b2a36, metalness: 0.1, roughness: 0.05, transmission: 0, transparent: true, opacity: 0.78, clearcoat: 1 });
  const rubber = new THREE.MeshStandardMaterial({ color: 0x15171a, roughness: 0.9 });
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
  const fusMat = PAINT(0xffffff, { map: liveryTexture(spec) });
  mesh(body(profile, { seg: 40, steps: 5 }), fusMat, root);

  // canopy / cockpit glass
  if (spec.canopy) {
    const c = spec.canopy;
    const g = new THREE.SphereGeometry(1, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2);
    const m = mesh(g, glass, root, { cast: false });
    m.scale.set(c.w, c.h, c.len / 2); m.position.set(0, c.y, c.z);
    m.renderOrder = 2;
  }
  if (spec.windscreen) {
    // airliner-style cockpit glazing on the nose
    const g = new THREE.SphereGeometry(1, 24, 10, -Math.PI * 0.42, Math.PI * 0.84, Math.PI * 0.18, Math.PI * 0.2);
    const m = mesh(g, glass, root, { cast: false });
    m.rotation.y = Math.PI; m.scale.set(r * 0.98, r * 0.98, r * 1.6); m.position.set(0, r * 0.02 + (f.hump || 0) * 0.3, nz + len * 0.085);
  }

  // ---------------------------------------------------------------- wings
  for (const w of [spec.wing, spec.wing2].filter(Boolean)) wingPair(root, w, base, w.camber ?? 0.035);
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
  if (ht) wingPair(root, { ...ht, x0: ht.x0 ?? 0.1, thick: 0.09 }, base, 0);
  const vt = spec.vtail;
  if (vt) {
    for (const xo of vt.twin ? [-vt.twin, vt.twin] : [0]) {
      const secs = [0, 1].map(t => ({ x: 0, y: (vt.y || 0) + t * vt.h, z: vt.z + t * (vt.sweep || 0), chord: vt.root + (vt.tip - vt.root) * t, thickness: 0.09 }));
      // loftWing lofts along the sections; rotate a horizontal loft upright
      const g = loftWing(secs.map(s => ({ ...s, x: s.y, y: 0 })), { n: 20, camber: 0 });
      const m = mesh(g, accent, root);
      m.rotation.z = Math.PI / 2 + (vt.cant ? Math.sign(xo) * vt.cant : 0);
      m.position.x = xo;
    }
  }

  // ---------------------------------------------------------------- engines
  for (const e of spec.engines || []) {
    for (const sx of e.mirror === false ? [1] : [-1, 1]) {
      const ex = e.x * sx;
      if (e.type === 'jet') {
        const g = new THREE.Group(); g.position.set(ex, e.y, e.z); root.add(g);
        const nac = mesh(lathe([[e.r * 0.86, 0], [e.r, e.len * 0.08], [e.r * 0.95, e.len * 0.7], [e.r * 0.62, e.len]], 28), PAINT(L.engine || '#d9dcde', { metalness: 0.4 }), g);
        nac.rotation.x = Math.PI / 2;
        const fan = mesh(new THREE.CircleGeometry(e.r * 0.82, 24), dark, g, { cast: false }); fan.position.z = 0.02; fan.rotation.y = Math.PI;
        const spin = mesh(new THREE.ConeGeometry(e.r * 0.22, e.r * 0.5, 16).rotateX(-Math.PI / 2), metal, g); spin.position.z = 0.1;
        if (e.pylon !== false) rod(root, [ex, e.y + e.r * 0.8, e.z + e.len * 0.45], [ex, e.y + e.r * 0.8 + (e.pylon || 0.8), e.z + e.len * 0.3], e.r * 0.18, base);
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
          const c = mesh(lathe([[e.r * 0.55, 0], [e.r * 0.62, e.r * 0.25], [e.r * 0.5, e.len]], 24), PAINT(L.cowl || L.base || '#c9ccc9', { metalness: 0.35 }), g); c.rotation.x = Math.PI / 2;
        } else if (e.type === 'turboprop') {
          const c = mesh(lathe([[e.r * 0.3, 0], [e.r * 0.45, e.r * 0.5], [e.r * 0.5, e.len * 0.6], [e.r * 0.25, e.len]], 20), base, g); c.rotation.x = Math.PI / 2;
        }
        const hub = mesh(new THREE.ConeGeometry(e.hub || 0.18, (e.hub || 0.18) * 1.8, 16).rotateX(-Math.PI / 2), PAINT(L.spinner || '#c9ccc9', { metalness: 0.6 }), g);
        hub.position.z = -0.12;
        const prop = new THREE.Group(); prop.position.z = -0.18 * (e.pusher ? -1 : 1) + (e.pusher ? e.len : 0); g.add(prop);
        const blades = e.blades || 3;
        for (let i = 0; i < blades; i++) {
          const b = mesh(new THREE.BoxGeometry(e.prop * 0.11, e.prop, 0.03), dark, prop);
          b.geometry.translate(0, e.prop / 2, 0); b.rotation.z = (i / blades) * Math.PI * 2; b.rotation.y = 0.3;
        }
        const disc = mesh(new THREE.CircleGeometry(e.prop, 32), new THREE.MeshBasicMaterial({ color: 0x222222, transparent: true, opacity: 0, depthWrite: false }), prop, { cast: false });
        props.push({ prop, disc });
      }
    }
  }

  // ---------------------------------------------------------------- landing gear
  const gh = spec.gear?.h || 1.5;
  if (spec.gear) {
    const wheel = (x, y, z, rad, wdt = rad * 0.6) => {
      const t = mesh(new THREE.CylinderGeometry(rad, rad, wdt, 18).rotateZ(Math.PI / 2), rubber, root); t.position.set(x, y, z);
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

  // ultralight: tail boom
  if (spec.boom) rod(root, [0, spec.boom.y, spec.boom.z0], [0, spec.boom.y, spec.boom.z1], spec.boom.r, metal);

  root.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  root.userData.props = props;
  root.userData.glows = glows;
  root.userData.gear = gh;
  return root;
}

// ------------------------------------------------------------------ the extra aircraft (fictional)
export const CRAFT_SPECS = {
  jumbo: {
    id: 'jumbo', fuselage: { len: 70, r: 3.2, hump: 1.3 }, windows: [0.12, 0.82, 64], windscreen: true,
    livery: { base: '#f4f4f1', belly: '#c8ccd0', stripe: '#1b3f6b', stripe2: '#d5a64c', tail: '#1b3f6b', title: 'FIRST FLIGHT GLOBAL', titleSize: 30, titleColor: '#1b3f6b', titleV: 0.3, engine: '#e2e4e6' },
    wing: { span: 32, root: 14, tip: 3.8, sweep: 19, dihedral: 2.4, z: -6, y: -1.4, thick: 0.11 },
    htail: { span: 11, root: 7, tip: 2.4, sweep: 7, z: 26, y: 1.2, dihedral: 0.8 },
    vtail: { h: 11, root: 9.5, tip: 3.4, sweep: 8, z: 24.5, y: 2 },
    engines: [{ type: 'jet', x: 11, y: -3.8, z: -3.5, r: 1.35, len: 6 }, { type: 'jet', x: 20.5, y: -2.6, z: 3.3, r: 1.3, len: 5.6 }],
    gear: { h: 5.6, wheel: 0.62, bogie: true, main: [3.6, 2] },
  },
  cargo: {
    id: 'cargo', fuselage: { len: 30, r: 2.3, shape: 'cargo' }, windscreen: true,
    livery: { base: '#7a8471', belly: '#6c7464', stripe: '#59604f', tail: '#6f7867', title: 'AIR LIFT', titleSize: 26, titleColor: '#2b3027', titleV: 0.35, cowl: '#737b6a', wing: '#76806d' },
    wing: { span: 20, root: 4.3, tip: 2.5, sweep: 0.5, dihedral: 0, z: -3.2, y: 2.05, thick: 0.15 },
    htail: { span: 8, root: 3.6, tip: 1.8, sweep: 1.2, z: 11.2, y: 2.6 },
    vtail: { h: 7.2, root: 5.5, tip: 2.2, sweep: 2.8, z: 9.8, y: 2 },
    engines: [{ type: 'turboprop', x: 5.4, y: 1.7, z: -4.4, r: 0.75, len: 4, prop: 2.0, blades: 4, hub: 0.32 }, { type: 'turboprop', x: 10.4, y: 1.8, z: -4.0, r: 0.7, len: 3.6, prop: 2.0, blades: 4, hub: 0.3 }],
    gear: { h: 3.0, wheel: 0.55, main: [2.4, 0.5] },
  },
  fighter: {
    id: 'fighter', fuselage: { len: 17, r: 0.95, shape: 'fighter' }, canopy: { z: -3.9, len: 3.0, w: 0.55, h: 0.62, y: 0.55 },
    livery: { base: '#8d969d', belly: '#a7afb5', top: '#7f888f', stripe: '#6d767d', tail: '#7d868d', title: 'NAVY 104', titleSize: 22, titleColor: '#2c3238', titleV: 0.3, wing: '#89929a' },
    wing: { span: 6.2, root: 5.2, tip: 1.4, sweep: 3.4, dihedral: -0.1, z: -1.6, y: -0.15, thick: 0.06, x0: 0.9, camber: 0.01 },
    htail: { span: 3.4, root: 2.4, tip: 1.0, sweep: 1.3, z: 6.0, y: -0.05, x0: 0.9 },
    vtail: { h: 2.9, root: 2.8, tip: 1.0, sweep: 1.8, z: 4.6, y: 0.6, twin: 1.3, cant: 0.3 },
    engines: [{ type: 'nozzle', x: 0.55, y: -0.05, z: 8.2, r: 0.48, len: 0.9 }],
    gear: { h: 1.9, wheel: 0.33, main: [1.4, 1.6] },
  },
  classic: {
    id: 'classic', fuselage: { len: 19.6, r: 1.3 }, windows: [0.2, 0.72, 14], windscreen: true,
    livery: { base: '#c9ced2', belly: '#b9bfc4', stripe: '#a32b2b', stripe2: '#2a3d6b', tail: '#a32b2b', title: 'SKYWAYS', titleSize: 30, titleColor: '#a32b2b', titleV: 0.33, cowl: '#bfc5ca' },
    wing: { span: 14.5, root: 4.4, tip: 1.6, sweep: 1.4, dihedral: 1.0, z: -2.8, y: -0.75, thick: 0.15 },
    htail: { span: 4.4, root: 2.2, tip: 1.0, sweep: 0.8, z: 7.6, y: 0.5 },
    vtail: { h: 3.3, root: 3.0, tip: 1.1, sweep: 1.8, z: 6.8, y: 0.8 },
    engines: [{ type: 'radial', x: 2.9, y: -0.5, z: -4.6, r: 0.95, len: 2.4, prop: 1.75, blades: 3, hub: 0.28 }],
    gear: { h: 2.3, wheel: 0.62, type: 'tail', main: [2.9, -2.8] },
  },
  warbird: {
    id: 'warbird', fuselage: { len: 9.7, r: 0.72, shape: 'prop' }, canopy: { z: -0.4, len: 2.0, w: 0.45, h: 0.55, y: 0.45 },
    livery: { base: '#5d6447', belly: '#a9b0b3', stripe: '#d8d2c0', tail: '#5d6447', title: '27', titleSize: 34, titleColor: '#efe8d5', titleV: 0.55, spinner: '#e9e4d4', nose: '#d9d0b8', wing: '#5f6649' },
    wing: { span: 5.7, root: 2.5, tip: 1.1, sweep: 0.5, dihedral: 0.45, z: -1.4, y: -0.45, thick: 0.13 },
    htail: { span: 2.1, root: 1.2, tip: 0.6, sweep: 0.4, z: 3.9, y: 0.15 },
    vtail: { h: 1.6, root: 1.4, tip: 0.6, sweep: 0.8, z: 3.5, y: 0.3 },
    engines: [{ type: 'nose', x: 0, y: 0, z: -4.85, r: 0.6, len: 0.4, prop: 1.65, blades: 3, hub: 0.26, mirror: false }],
    gear: { h: 1.75, wheel: 0.36, type: 'tail', main: [1.6, -1.3] },
  },
  biplane: {
    id: 'biplane', fuselage: { len: 5.8, r: 0.5, shape: 'prop' }, canopy: { z: 0.1, len: 0.9, w: 0.32, h: 0.25, y: 0.42 },
    livery: { base: '#d62b2b', belly: '#f2f2ee', stripe: '#f2f2ee', tail: '#f2f2ee', title: 'STUNT', titleSize: 30, titleColor: '#f2f2ee', titleV: 0.55, spinner: '#f2f2ee', wing: '#d62b2b' },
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
    livery: { base: '#f3c02f', belly: '#2e3338', stripe: '#2e3338', tail: '#f3c02f', title: 'SKYFLY', titleSize: 26, titleColor: '#2e3338', titleV: 0.45, wing: '#f6f3ea' },
    wing: { span: 5.0, root: 1.5, tip: 1.2, sweep: 0, dihedral: 0.2, z: -0.65, y: 1.25, thick: 0.13, x0: 0.05 },
    wingStruts: true,
    boom: { y: 0.65, z0: 0.6, z1: 4.6, r: 0.06 },
    htail: { span: 1.4, root: 0.65, tip: 0.5, sweep: 0.1, z: 4.2, y: 0.65, x0: 0.02 },
    vtail: { h: 0.95, root: 0.7, tip: 0.45, sweep: 0.25, z: 4.1, y: 0.65 },
    engines: [{ type: 'nose', x: 0, y: 0.75, z: 0.6, r: 0.25, len: 0.2, prop: 0.8, blades: 2, hub: 0.12, mirror: false, pusher: true }],
    gear: { h: 1.0, wheel: 0.2, main: [0.75, 0.15] },
  },
};
