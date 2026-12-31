// Palm trees for the tropical worlds: a curved, ringed trunk and a crown of drooping fronds, merged into one
// vertex-coloured geometry so thousands can be instanced cheaply.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

function colorize(g, c) { const col = new THREE.Color(c), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) col.toArray(a, i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; }

export function palmGeometry() {
  const parts = [];
  // trunk: a gentle S-curve, thicker at the base
  const H = 16, curve = new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.6, H * 0.35, 0), new THREE.Vector3(1.6, H * 0.7, 0), new THREE.Vector3(2.4, H, 0)]);
  const trunk = new THREE.TubeGeometry(curve, 12, 0.32, 7, false);
  const pos = trunk.attributes.position, tmp = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) { tmp.fromBufferAttribute(pos, i); const t = tmp.y / H, c = curve.getPoint(Math.min(1, Math.max(0, t))); const k = 1 - t * 0.35; pos.setXYZ(i, c.x + (tmp.x - c.x) * k, tmp.y, c.z + (tmp.z - c.z) * k); }
  trunk.computeVertexNormals();
  parts.push(colorize(trunk, 0x8a6f52));
  // crown: 9 fronds, each a bent strip of leaflets drooping outward
  const top = curve.getPoint(1);
  for (let f = 0; f < 9; f++) {
    const len = 6.5 + (f % 3) * 0.8, frond = new THREE.PlaneGeometry(len, 1.6, 10, 1);
    frond.translate(len / 2, 0, 0);
    const p = frond.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), u = x / len; p.setXYZ(i, x, -u * u * 3.2, y * (1 - u * 0.7)); }
    frond.rotateX(Math.PI / 2 + (f % 2 ? 0.25 : -0.25));
    frond.rotateZ(0.35);
    frond.rotateY(f / 9 * Math.PI * 2);
    frond.translate(top.x, top.y, top.z);
    frond.computeVertexNormals();
    parts.push(colorize(frond, f % 2 ? 0x3f7a2e : 0x4f8f36));
  }
  // coconuts
  const nut = new THREE.SphereGeometry(0.35, 6, 5); nut.translate(top.x, top.y - 0.5, top.z);
  parts.push(colorize(nut, 0x5a4326));
  return mergeGeometries(parts.map(g => g.toNonIndexed()));
}
