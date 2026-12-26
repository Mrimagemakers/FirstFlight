// Cockpit interior surfaces: leather, seat fabric, carpet, soft-touch plastic and perforated headliner,
// generated once as canvas textures (colour, bump-derived normal and roughness), plus a few detailed
// parts: sculpted seats with belts, ram's-horn yokes, door panels and an overhead console.
import * as THREE from 'three';
import { mesh, roundedBox } from '../util.js';

const cache = {};
function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

/** Height field → tangent-space normal map canvas. */
function normalFrom(h, N, strength) {
  const c = document.createElement('canvas'); c.width = c.height = N;
  const g = c.getContext('2d'), img = g.createImageData(N, N), d = img.data;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const l = h[y * N + ((x - 1 + N) % N)], r = h[y * N + ((x + 1) % N)], u = h[((y - 1 + N) % N) * N + x], b = h[((y + 1) % N) * N + x];
    let nx = (l - r) * strength, ny = (u - b) * strength, nz = 1; const L = Math.hypot(nx, ny, nz); nx /= L; ny /= L; nz /= L;
    const i = (y * N + x) * 4; d[i] = (nx * 0.5 + 0.5) * 255; d[i + 1] = (ny * 0.5 + 0.5) * 255; d[i + 2] = (nz * 0.5 + 0.5) * 255; d[i + 3] = 255;
  }
  g.putImageData(img, 0, 0); return c;
}
/** Tileable value noise, octaves summed. */
function noise(N, seed, scales) {
  const out = new Float32Array(N * N), r = rng(seed);
  for (const [cells, amp] of scales) {
    const grid = new Float32Array(cells * cells).map(() => r());
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const fx = x / N * cells, fy = y / N * cells, x0 = Math.floor(fx), y0 = Math.floor(fy), tx = fx - x0, ty = fy - y0;
      const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
      const a = grid[(y0 % cells) * cells + x0 % cells], b = grid[(y0 % cells) * cells + (x0 + 1) % cells], c = grid[((y0 + 1) % cells) * cells + x0 % cells], e = grid[((y0 + 1) % cells) * cells + (x0 + 1) % cells];
      out[y * N + x] += amp * ((a * (1 - sx) + b * sx) * (1 - sy) + (c * (1 - sx) + e * sx) * sy);
    }
  }
  return out;
}
function tex(canvas, { srgb = false, repeat = [1, 1], aniso = 8 } = {}) {
  const t = new THREE.CanvasTexture(canvas); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); t.anisotropy = aniso;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t;
}
function shade(N, h, base, vary) {
  const c = document.createElement('canvas'); c.width = c.height = N;
  const g = c.getContext('2d'), img = g.createImageData(N, N), d = img.data, col = new THREE.Color(base);
  for (let i = 0; i < N * N; i++) { const k = 1 + (h[i] - 0.5) * vary; d[i * 4] = Math.min(255, col.r * 255 * k); d[i * 4 + 1] = Math.min(255, col.g * 255 * k); d[i * 4 + 2] = Math.min(255, col.b * 255 * k); d[i * 4 + 3] = 255; }
  g.putImageData(img, 0, 0); return c;
}

/** Pebbled leather: fine cell grain. */
export function leatherMaterial(color = 0x2b2622, repeat = 18) {
  const key = 'leather' + color + repeat; if (cache[key]) return cache[key];
  const N = 512, h = noise(N, 11, [[64, 0.5], [128, 0.35], [16, 0.15]]);
  for (let i = 0; i < h.length; i++) h[i] = Math.pow(h[i], 1.6);
  return (cache[key] = new THREE.MeshPhysicalMaterial({ map: tex(shade(N, h, color, 0.35), { srgb: true, repeat: [repeat, repeat] }), normalMap: tex(normalFrom(h, N, 2.2), { repeat: [repeat, repeat] }), normalScale: new THREE.Vector2(0.35, 0.35), roughness: 0.58, sheen: 0.4, sheenRoughness: 0.5, sheenColor: new THREE.Color(0x6a5a4a), clearcoat: 0.15, clearcoatRoughness: 0.5 }));
}
/** Woven seat fabric with a fine twill. */
export function fabricMaterial(color = 0x39434d, repeat = 10) {
  const key = 'fabric' + color + repeat; if (cache[key]) return cache[key];
  const N = 256, h = new Float32Array(N * N), n = noise(N, 23, [[64, 0.6], [8, 0.4]]);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) h[y * N + x] = 0.5 + 0.28 * Math.sin((x + y) * Math.PI / 4) * Math.sin((x - y) * Math.PI / 8) + (n[y * N + x] - 0.5) * 0.3;
  return (cache[key] = new THREE.MeshStandardMaterial({ map: tex(shade(N, h, color, 0.45), { srgb: true, repeat: [repeat, repeat] }), normalMap: tex(normalFrom(h, N, 1.6), { repeat: [repeat, repeat] }), roughness: 0.95 }));
}
/** Charcoal loop-pile carpet. */
export function carpetMaterial() {
  if (cache.carpet) return cache.carpet;
  const N = 256, h = noise(N, 31, [[128, 0.7], [32, 0.3]]);
  return (cache.carpet = new THREE.MeshStandardMaterial({ map: tex(shade(N, h, 0x2a2d31, 0.6), { srgb: true, repeat: [8, 8] }), normalMap: tex(normalFrom(h, N, 3), { repeat: [8, 8] }), roughness: 1 }));
}
/** Soft-touch grained plastic for trim and door cards. */
export function trimMaterial(color = 0x3d4246) {
  const key = 'trim' + color; if (cache[key]) return cache[key];
  const N = 256, h = noise(N, 41, [[96, 0.6], [24, 0.4]]);
  return (cache[key] = new THREE.MeshStandardMaterial({ map: tex(shade(N, h, color, 0.18), { srgb: true, repeat: [5, 5] }), normalMap: tex(normalFrom(h, N, 1.2), { repeat: [5, 5] }), normalScale: new THREE.Vector2(0.5, 0.5), roughness: 0.72 }));
}
/** Perforated vinyl headliner. */
export function headlinerMaterial() {
  if (cache.liner) return cache.liner;
  const N = 256, h = new Float32Array(N * N).fill(0.6);
  for (let y = 0; y < N; y += 16) for (let x = (y / 16) % 2 ? 8 : 0; x < N; x += 16) for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) if (dx * dx + dy * dy <= 4) h[((y + dy + N) % N) * N + (x + dx + N) % N] = 0.1;
  return (cache.liner = new THREE.MeshStandardMaterial({ map: tex(shade(N, h, 0xcfc8b8, 0.5), { srgb: true, repeat: [10, 10] }), normalMap: tex(normalFrom(h, N, 1.5), { repeat: [10, 10] }), roughness: 0.85 }));
}
/** Dark rubber with a diamond grip pattern. */
export function gripMaterial() {
  if (cache.grip) return cache.grip;
  const N = 128, h = new Float32Array(N * N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) h[y * N + x] = (Math.abs(((x + y) % 16) - 8) + Math.abs(((x - y + 256) % 16) - 8)) / 16;
  return (cache.grip = new THREE.MeshStandardMaterial({ color: 0x1a1b1d, normalMap: tex(normalFrom(h, N, 3), { repeat: [3, 3] }), roughness: 0.75 }));
}

/** A sculpted seat: cushion and back with fabric inserts, leather bolsters, headrest, belt and rails. */
export function buildSeat(parent, x, M) {
  const L = leatherMaterial(), F = fabricMaterial(), seat = new THREE.Group(); seat.position.set(x, 0, 0); parent.add(seat);
  const part = (geo, mat, p, r) => { const m = mesh(geo, mat, seat); m.position.set(...p); if (r) m.rotation.set(...r); return m; };
  // cushion: fabric centre between leather bolsters, slightly raised at the front
  part(roundedBox(0.3, 0.09, 0.42, 0.035, 3), F, [0, -0.25, -0.12], [0.06, 0, 0]);
  for (const s of [-1, 1]) part(roundedBox(0.075, 0.13, 0.44, 0.035, 3), L, [s * 0.19, -0.235, -0.12], [0.06, 0, s * -0.12]);
  part(roundedBox(0.44, 0.05, 0.46, 0.02, 2), L, [0, -0.31, -0.12]);
  // back (reclined), with side bolsters and a stitched insert
  const back = new THREE.Group(); back.position.set(0, -0.2, 0.17); back.rotation.x = -0.2; seat.add(back);
  const bp = (geo, mat, p, r) => { const m = mesh(geo, mat, back); m.position.set(...p); if (r) m.rotation.set(...r); return m; };
  bp(roundedBox(0.3, 0.58, 0.07, 0.03, 3), F, [0, 0.31, -0.01]);
  for (const s of [-1, 1]) bp(roundedBox(0.075, 0.6, 0.12, 0.035, 3), L, [s * 0.19, 0.31, 0], [0, s * 0.25, 0]);
  bp(roundedBox(0.44, 0.62, 0.05, 0.02, 2), L, [0, 0.31, 0.05]);
  for (let i = 1; i < 4; i++) bp(new THREE.BoxGeometry(0.29, 0.004, 0.004), L, [0, 0.12 + i * 0.12, -0.046]); // stitch lines
  bp(roundedBox(0.24, 0.16, 0.08, 0.04, 3), L, [0, 0.7, 0.01]);                                                // headrest
  for (const s of [-1, 1]) bp(new THREE.CylinderGeometry(0.006, 0.006, 0.08, 8), M.steel, [s * 0.07, 0.6, 0.02]);
  // shoulder belt (from behind the outboard shoulder across to the inboard hip) and a buckle
  const out = Math.sign(x) || 1;
  const belt = new THREE.MeshStandardMaterial({ color: 0x31363c, roughness: 0.8 });
  const a = new THREE.Vector3(out * 0.17, 0.42, 0.13), b = new THREE.Vector3(-out * 0.14, -0.17, -0.08);
  const strap = part(new THREE.BoxGeometry(0.045, a.distanceTo(b), 0.006), belt, a.clone().add(b).multiplyScalar(0.5).toArray());
  strap.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), a.clone().sub(b).normalize());
  part(roundedBox(0.05, 0.035, 0.015, 0.006, 2), M.steel, [-out * 0.14, -0.18, -0.08], [0, 0, 0.6]);
  part(new THREE.BoxGeometry(0.4, 0.045, 0.006), belt, [0, -0.19, -0.1], [Math.PI / 2 - 0.15, 0, 0]);    // lap belt
  // seat rails
  for (const s of [-1, 1]) part(new THREE.BoxGeometry(0.03, 0.02, 0.6), M.steel, [s * 0.15, -0.345, -0.12]);
  return seat;
}

/** A ram's-horn control yoke on the hub group (grips, centre badge, push-to-talk). */
export function buildYoke(hub, M) {
  const G = gripMaterial(), dark = new THREE.MeshPhysicalMaterial({ color: 0x15181b, roughness: 0.35, clearcoat: 0.6, clearcoatRoughness: 0.25 });
  const centre = mesh(roundedBox(0.11, 0.06, 0.045, 0.02, 3), dark, hub); centre.position.set(0, 0, 0);
  const badge = mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.004, 24).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xc9a96a, metalness: 0.9, roughness: 0.25 }), hub); badge.position.set(0, 0.005, 0.024);
  for (const s of [-1, 1]) {
    // swept arm from the hub out and up to the grip
    const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(s * 0.045, 0, 0), new THREE.Vector3(s * 0.09, -0.012, 0.004), new THREE.Vector3(s * 0.125, 0.012, 0.006), new THREE.Vector3(s * 0.135, 0.07, 0)]);
    mesh(new THREE.TubeGeometry(curve, 24, 0.013, 10), dark, hub);
    const grip = mesh(new THREE.CapsuleGeometry(0.017, 0.07, 6, 12), G, hub); grip.position.set(s * 0.135, 0.085, 0);
    const ptt = mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.006, 12), s < 0 ? M.red : dark, hub); ptt.position.set(s * 0.135, 0.13, 0.008);
  }
}
