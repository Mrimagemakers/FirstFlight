// Real places from Google Photorealistic 3D Tiles, streamed with 3DTilesRendererJS.
// The tiles are placed so the chosen runway lines up with the game's own runway (centre z = -1800, heading
// north along -z, surface at y = 6), so take-off, landing and full flights work unchanged.
import * as THREE from 'three';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { TilesRenderer, GoogleCloudAuthPlugin, GLTFExtensionsPlugin, TilesFadePlugin, ReorientationPlugin } from '../../vendor/tiles/tiles.module.js';

// Browser key for the Map Tiles API. It is restricted on Google Cloud to this game's websites and to the
// Map Tiles API only, so it is safe in public code.
export const GOOGLE_TILES_KEY = 'AIzaSyC-FLJ7GXnYYPblmfoPhH05yo_bW5ImV4A';

const D2R = Math.PI / 180;
// Places: runway centre (lat, lon in degrees) and the runway's true heading for the take-off direction.
export const REAL_PLACES = {
  // Hartsfield-Jackson runway 8R/26L (FAA: 26L end 33-38-48.46N 84-24-19.83W, 8R end 33-38-48.43N 84-26-18.10W),
  // departing west (true 270). Downtown Atlanta is about 16 km north.
  atlanta: { lat: 33.646787, lon: -84.421935, heading: 270, name: 'Atlanta (real city)' }
};

const RUNWAY_Z = -1800, RUNWAY_Y = 6;

export class RealWorld {
  constructor(lab, root) {
    this.lab = lab; this.root = root;
    this.holder = new THREE.Group(); this.holder.name = 'real-world'; this.holder.visible = false;
    root.add(this.holder);
    this.place = null; this.tiles = null;
    this.ray = new THREE.Raycaster(); this.ray.firstHitOnly = true;
    this.cache = new Map(); this.cacheAt = 0;
    this.levelled = 0; this.ready = false;
    this.credit = null;
  }

  get active() { return !!this.tiles && this.holder.visible; }

  /** Start streaming a place (key of REAL_PLACES). */
  enable(key) {
    const p = REAL_PLACES[key]; if (!p) return;
    if (this.place === key && this.tiles) { this.holder.visible = true; this.showCredit(true); return; }
    this.disable(true);
    this.place = key; this.levelled = 0; this.ready = false; this.cache.clear();
    const tiles = new TilesRenderer();
    tiles.registerPlugin(new GoogleCloudAuthPlugin({ apiToken: GOOGLE_TILES_KEY, autoRefreshToken: true }));
    const draco = new DRACOLoader().setDecoderPath(new URL('../../vendor/three/examples/jsm/libs/draco/gltf/', import.meta.url).href);
    tiles.registerPlugin(new GLTFExtensionsPlugin({ dracoLoader: draco }));
    tiles.registerPlugin(new TilesFadePlugin());
    tiles.registerPlugin(new ReorientationPlugin({ lat: p.lat * D2R, lon: p.lon * D2R, height: 0, recenter: true }));
    // headsets: coarser detail and a smaller cache keep the frame rate up
    const xr = /OculusBrowser|Quest/i.test(navigator.userAgent);
    tiles.errorTarget = xr ? 24 : 12;
    tiles.lruCache.minSize = xr ? 600 : 900; tiles.lruCache.maxSize = xr ? 1200 : 2200;
    tiles.setCamera(this.lab.camera);
    tiles.setResolutionFromRenderer(this.lab.camera, this.lab.renderer);
    tiles.addEventListener('load-model', ({ scene }) => scene.traverse(o => {
      // keep the photo colours true: no fog-darkening of near tiles, but fade far tiles into the haze
      if (o.material) { o.material.fog = true; o.castShadow = false; o.receiveShadow = false; }
    }));
    tiles.addEventListener('load-error', e => console.warn('[real world] tile error', e?.error?.message || e));
    this.spin = new THREE.Group(); this.spin.add(tiles.group);
    this.holder.add(this.spin);
    this.tiles = tiles; this.oriented = false; this.startedAt = performance.now(); this.failed = false;
    this.holder.visible = true;
    this.showCredit(true);
  }

  /** Stop showing the real place. Pass true to also free its memory. */
  disable(free = false) {
    this.holder.visible = false; this.showCredit(false);
    if (free && this.tiles) { this.tiles.dispose(); this.spin.removeFromParent(); this.tiles = null; this.place = null; }
  }

  /** Turn the tiles so the runway's take-off direction points along the game's -z, once the root has loaded. */
  orient() {
    const t = this.tiles, p = REAL_PLACES[this.place];
    if (!t.root) return false;
    t.group.updateMatrix();
    const m = t.group.matrix, e = t.ellipsoid, a = new THREE.Vector3(), b = new THREE.Vector3();
    e.getCartographicToPosition(p.lat * D2R, p.lon * D2R, 0, a).applyMatrix4(m);
    // a point 1 km along the take-off heading
    const h = p.heading * D2R, dLat = Math.cos(h) * 1000 / 6371000, dLon = Math.sin(h) * 1000 / (6371000 * Math.cos(p.lat * D2R));
    e.getCartographicToPosition(p.lat * D2R + dLat, p.lon * D2R + dLon, 0, b).applyMatrix4(m);
    const dir = b.sub(a); const phi = Math.atan2(dir.x, dir.z);
    this.spin.rotation.y = Math.PI - phi;
    this.holder.position.set(0, RUNWAY_Y, RUNWAY_Z);
    return true;
  }

  /** Raise or lower the tiles so the runway surface sits at the game's runway height. */
  level() {
    const y = this.castDown(0, RUNWAY_Z, true);
    if (y === null) return;
    this.holder.position.y += RUNWAY_Y - y;
    this.cache.clear();
    if (++this.levelled > 6) this.ready = true;
  }

  /** Height of the real surface (ground or roof) below x, z in game metres, or null if nothing has loaded there. */
  castDown(x, z, raw = false) {
    if (!this.tiles) return null;
    this.ray.set(new THREE.Vector3(x, 4000, z), new THREE.Vector3(0, -1, 0));
    this.ray.far = 9000;
    const hit = this.ray.intersectObject(this.tiles.group, true)[0];
    return hit ? hit.point.y : null;
  }

  /** Cached ground height for the flight physics (20 m cells, refreshed every 4 s as sharper tiles arrive). */
  groundAt(x, z) {
    if (!this.tiles || !this.ready) return RUNWAY_Y;
    const now = performance.now();
    if (now - this.cacheAt > 4000) { this.cache.clear(); this.cacheAt = now; }
    const k = Math.round(x / 20) + ',' + Math.round(z / 20);
    let h = this.cache.get(k);
    if (h === undefined) { h = this.castDown(x, z); if (h === null) return RUNWAY_Y - 40; this.cache.set(k, h); }
    return h;
  }

  update(camera) {
    if (!this.active) return;
    const t = this.tiles;
    // nothing arrived (offline, or the key was refused): hand back to the game so the player isn't over a void
    if (!t.root && !this.failed && performance.now() - this.startedAt > 12000) { this.failed = true; this.onFail?.(); return; }
    if (!this.oriented) this.oriented = this.orient();
    this.holder.updateMatrixWorld(true);
    t.setCamera(camera);
    t.setResolutionFromRenderer(camera, this.lab.renderer);
    camera.updateMatrixWorld();
    t.update();
    // level against the runway a few times while sharper tiles stream in
    const now = performance.now();
    if (this.oriented && !this.ready && now - (this.lastLevel || 0) > 700) { this.lastLevel = now; this.level(); }
    if (now - (this.lastCredit || 0) > 1500) { this.lastCredit = now; this.refreshCredit(); }
  }

  // Google requires its name and the imagery credits on screen whenever the tiles are shown.
  showCredit(on) {
    if (!this.credit) {
      const d = document.createElement('div'); d.className = 'ff-google-credit';
      d.innerHTML = '<b>Google</b><span></span>';
      document.body.appendChild(d); this.credit = d;
    }
    this.credit.style.display = on ? '' : 'none';
  }

  refreshCredit() {
    if (!this.credit || !this.tiles) return;
    const txt = this.tiles.getAttributions().filter(a => a.type === 'string').map(a => a.value).join('; ');
    this.credit.querySelector('span').textContent = txt ? ' · ' + txt : ' · Map data ©Google';
  }
}
