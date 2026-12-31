// Photo-scanned boulders (Joshua Pearson "Environmental Asset Pack", Unity Asset Store licence): three low-poly
// rocks with baked normal maps, instanced across the slopes and meadows of every made-up world.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const BASE = new URL('../tex-hd/rocks/', import.meta.url).href;

export async function loadRocks(anisotropy = 4) {
  const gl = new GLTFLoader(), tl = new THREE.TextureLoader();
  const tex = (n, srgb) => { const t = tl.load(BASE + n); t.anisotropy = anisotropy; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; return t; };
  const out = [], keys = ['rock1', 'rock2', 'rock3'];
  const loaded = await Promise.all(keys.map(k => gl.loadAsync(BASE + k + '.glb')));
  for (const [i, k] of keys.entries()) {
    const g = loaded[i];
    let geo = null; g.scene.traverse(o => { if (o.isMesh && !geo) { o.updateWorldMatrix(true, false); geo = o.geometry.clone().applyMatrix4(o.matrixWorld); } });
    if (!geo) continue;
    // sit the rock on its base, centred, about 1 m across, so instances scale in metres
    geo.computeBoundingBox(); const b = geo.boundingBox, s = 1 / Math.max(b.max.x - b.min.x, b.max.z - b.min.z);
    geo.translate(-(b.min.x + b.max.x) / 2, -b.min.y - (b.max.y - b.min.y) * 0.12, -(b.min.z + b.max.z) / 2).scale(s, s, s);
    geo.computeVertexNormals();
    const mat = new THREE.MeshStandardMaterial({ map: tex(k + '_c.jpg', true), normalMap: tex(k + '_n.jpg'), roughness: 0.92, metalness: 0 });
    out.push({ geo, mat });
  }
  return out;
}
