// Live online flying: a WebSocket connection to the First Flight sky server (server/sky-worker.js) and the
// other pilots' aircraft drawn in your world with name tags. Positions arrive ~10 times a second and are
// smoothed, so planes glide rather than jump.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { buildCraft, CRAFT_SPECS } from './models/craft.js';
import { pilot, niceName } from './rank.js';

export const SKY_SERVER = document.querySelector('meta[name="ff-sky"]')?.content || 'https://firstflight-sky.mrimagemakers-414.workers.dev';
const COLORS = ['#f2c46b', '#5cc8ff', '#ff6b6b', '#7ee081', '#c792ff', '#ffa94d', '#4dd4c6', '#ff8ad8'];
const FT = 0.3048;

/** A short room code people can read out: 4 letters, no look-alikes. */
export function newCode() { const A = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; let s = ''; for (let i = 0; i < 5; i++) s += A[Math.floor(Math.random() * A.length)]; return s; }

// ------------------------------------------------------------------ models for other pilots
let manifest;
const glbCache = {};
function loadGLB(file) {
  return (glbCache[file] ||= new Promise((res, rej) => { const l = new GLTFLoader(); l.setMeshoptDecoder(MeshoptDecoder); l.load(/^https?:/.test(file) ? file : 'assets/aircraft/' + file, g => res(g.scene), undefined, rej); }));
}
/** A model for another pilot's aircraft: the drop-in GLB when it fits without help, else the built-in design. */
async function remoteModel(ac) {
  const holder = new THREE.Group();
  manifest ||= fetch('assets/aircraft/aircraft.json').then(r => r.json()).catch(() => ({}));
  const e = (await manifest)[ac];
  if (e?.file && e.nativeTransform) {
    try {
      const src = await loadGLB(e.file), m = src.clone(true);
      const turn = new THREE.Group(); turn.rotation.y = { '+z': Math.PI, '-z': 0, '+x': Math.PI / 2, '-x': -Math.PI / 2 }[e.nose || '+z'] ?? Math.PI;
      turn.add(m); holder.add(turn);
      m.traverse(o => { if (o.isMesh) { o.castShadow = false; if (o.userData.propDisc || o.userData.exhaustGlow) o.visible = false; } });
      return holder;
    } catch { /* fall back to the built-in model */ }
  }
  if (CRAFT_SPECS[ac]) { holder.add(buildCraft(CRAFT_SPECS[ac])); return holder; }
  // jets and anything unknown: a simple swept-wing silhouette, sized like a business jet
  const mat = new THREE.MeshStandardMaterial({ color: 0xe8eaee, roughness: 0.35, metalness: 0.3 });
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(1.1, 14, 6, 12).rotateX(Math.PI / 2), mat); holder.add(body);
  const wing = new THREE.Mesh(new THREE.BoxGeometry(18, 0.3, 3.2), mat); wing.position.set(0, -0.4, 0.8); holder.add(wing);
  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.3, 3.2, 2.4), mat); tail.position.set(0, 1.8, 6.5); holder.add(tail);
  return holder;
}

function nameTag(text, color) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 128;
  const g = c.getContext('2d');
  g.font = '600 54px system-ui, sans-serif';
  const w = Math.min(500, g.measureText(text).width + 64);
  g.fillStyle = 'rgba(10,16,24,0.72)'; g.beginPath(); g.roundRect((512 - w) / 2, 20, w, 88, 44); g.fill();
  g.fillStyle = color; g.beginPath(); g.arc((512 - w) / 2 + 34, 64, 12, 0, 7); g.fill();
  g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 256 + 14, 66);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true, sizeAttenuation: false }));
  s.scale.set(0.16, 0.04, 1); s.renderOrder = 999;
  return s;
}

/** Another aircraft in your world: smoothed position, a name tag and a coloured smoke-free marker light. */
export class Ghost {
  constructor(parent, { name, ac, color }) {
    this.group = new THREE.Group(); parent.add(this.group);
    this.body = new THREE.Group(); this.group.add(this.body);
    this.tag = nameTag(name, color); this.tag.position.y = 6; this.group.add(this.tag);
    this.light = new THREE.Mesh(new THREE.SphereGeometry(0.5, 8, 6), new THREE.MeshBasicMaterial({ color })); this.light.position.y = 2; this.group.add(this.light);
    this.color = color; this.name = name;
    this.cur = null; this.prev = null; this.t = 0;
    this.setAircraft(ac);
  }
  async setAircraft(ac) {
    if (ac === this.ac) return;
    this.ac = ac;
    const m = await remoteModel(ac);
    if (this.ac !== ac) return;
    this.body.clear(); this.body.add(m);
  }
  /** p: [x, y, z, heading, pitch, bank, speed, throttle] */
  push(p) { this.prev = this.cur ? this.cur.slice() : p; this.cur = p; this.t = 0; this.group.visible = true; this.seen = performance.now(); }
  update(dt, cam) {
    if (!this.cur) { this.group.visible = false; return; }
    this.t += dt;
    // dead-reckon along the heading between updates, then ease towards it
    const p = this.cur, h = p[3] * Math.PI / 180, v = p[6] * 0.5144, lead = Math.min(this.t, 0.4);
    const x = p[0] - Math.cos(h) * v * lead, z = p[2] - Math.sin(h) * v * lead;
    const g = this.group, k = 1 - Math.exp(-dt * 10);
    if (!this.placed) { g.position.set(x, p[1], z); this.placed = true; }
    else g.position.lerp(new THREE.Vector3(x, p[1], z), k);
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(p[4] * Math.PI / 180, (90 - p[3]) * Math.PI / 180, -p[5] * Math.PI / 180, 'YXZ'));
    this.body.quaternion.slerp(q, k);
    const d = cam ? g.position.distanceTo(cam.position) : 100;
    this.tag.position.y = 4 + d * 0.012;
    this.tag.visible = d < 9000;
    if (performance.now() - (this.seen || 0) > 6000) g.visible = false; // gone quiet
  }
  get state() { return this.cur; }
  dispose() { this.group.parent?.remove(this.group); }
}

/** The connection to one room. Events: onWelcome, onJoin, onLeave, onRace, onRing, onFinish, onTour, onForm, onRegion, onHost, onEmote, onClose. */
export class SkyNet {
  constructor(scene) {
    this.scene = scene; this.ghosts = new Map(); this.players = new Map();
    this.root = new THREE.Group(); this.root.name = 'online'; scene.add(this.root);
    this.offset = 0; this.handlers = {};
  }
  on(ev, fn) { this.handlers[ev] = fn; return this; }
  emit(ev, ...a) { try { this.handlers[ev]?.(...a); } catch (e) { console.warn(e); } }
  get connected() { return this.ws?.readyState === 1 && !!this.you; }
  get isHost() { return this.you && this.host === this.you; }
  serverNow() { return Date.now() + this.offset; }

  async quick(region) {
    const r = await fetch(`${SKY_SERVER}/quick?region=${encodeURIComponent(region)}`);
    if (!r.ok) throw new Error('No public room free right now');
    return (await r.json()).code;
  }

  connect(code, { ac, region }) {
    this.close();
    this.code = code.toUpperCase();
    const p = pilot();
    this.color ||= COLORS[Math.floor(Math.random() * COLORS.length)];
    return new Promise((resolve, reject) => {
      const ws = this.ws = new WebSocket(SKY_SERVER.replace(/^http/, 'ws') + '/room/' + encodeURIComponent(this.code));
      const fail = setTimeout(() => { reject(new Error('The sky server did not answer')); try { ws.close(); } catch { /* */ } }, 8000);
      ws.onopen = () => ws.send(JSON.stringify({ t: 'hello', name: p.callsign, ac, color: this.color, region }));
      ws.onerror = () => { clearTimeout(fail); reject(new Error('Could not reach the sky server')); };
      ws.onclose = () => { clearTimeout(fail); if (this.ws === ws) { this.ws = null; this.you = null; this.clearGhosts(); this.emit('close'); } };
      ws.onmessage = e => {
        let m; try { m = JSON.parse(e.data); } catch { return; }
        if (m.t === 'full') { clearTimeout(fail); reject(new Error('That room is full (12 pilots)')); return; }
        if (m.t === 'welcome') { clearTimeout(fail); this.handle(m); resolve(m); return; }
        this.handle(m);
      };
    });
  }

  handle(m) {
    switch (m.t) {
      case 'welcome':
        this.you = m.you; this.host = m.host; this.offset = m.now - Date.now();
        this.players.clear(); for (const p of m.players) this.addPlayer(p);
        this.emit('welcome', m); break;
      case 'join': this.addPlayer(m.p); this.emit('join', m.p); break;
      case 'leave': { const p = this.players.get(m.id); this.players.delete(m.id); this.ghosts.get(m.id)?.dispose(); this.ghosts.delete(m.id); this.emit('leave', p); break; }
      case 's': this.ghosts.get(m.id)?.push(m.p); break;
      case 'ac': { const p = this.players.get(m.id); if (p) p.ac = m.ac; this.ghosts.get(m.id)?.setAircraft(m.ac); break; }
      case 'host': this.host = m.id; this.emit('host', m.id); break;
      case 'region': this.emit('region', m.region); break;
      case 'race': this.offset = m.now - Date.now(); this.emit('race', m.race); break;
      case 'ring': { const p = this.players.get(m.id); if (p) p.ring = m.i + 1; this.emit('ring', p, m.i); break; }
      case 'fin': this.emit('finish', m); break;
      case 'tour': this.emit('tour', m.tour); break;
      case 'form': this.emit('form', m.on); break;
      case 'emote': this.emit('emote', this.players.get(m.id) || (m.id === this.you ? { name: 'You' } : null), m.e); break;
    }
  }
  addPlayer(p) { p.name = niceName(p.name); this.players.set(p.id, p); if (!this.ghosts.has(p.id)) this.ghosts.set(p.id, new Ghost(this.root, p)); }
  clearGhosts() { for (const g of this.ghosts.values()) g.dispose(); this.ghosts.clear(); this.players.clear(); }

  send(m) { if (this.ws?.readyState === 1) this.ws.send(JSON.stringify(m)); }
  /** Share your aircraft's state; call every frame, it sends about 10 a second. */
  tick(dt, s, cam) {
    for (const g of this.ghosts.values()) g.update(dt, cam);
    if (!this.connected || !s) return;
    this.sendT = (this.sendT || 0) - dt;
    if (this.sendT > 0) return;
    this.sendT = 0.1;
    this.send({ t: 's', p: [s.x, s.y, s.z, s.heading, s.pitch, s.bank, s.speed, s.throttle] });
  }
  close() { if (this.ws) { const w = this.ws; this.ws = null; try { w.close(); } catch { /* */ } } this.you = null; this.clearGhosts(); }
  /** Everyone in the room, you first. */
  roster(you) { return [{ id: this.you, name: you, you: true, color: this.color }, ...[...this.players.values()]]; }
}

/** An AI wingman that holds formation off your wing, with a little lag and wobble so it feels flown. */
export class Wingman {
  constructor(parent, ac, side = 1) {
    this.ghost = new Ghost(parent, { name: 'Wingman', ac, color: '#7ee081' });
    this.side = side; this.t = 0; this.state = null;
  }
  setAircraft(ac) { this.ghost.setAircraft(ac); }
  update(dt, s, cam, spacing = 18) {
    this.t += dt;
    const h = s.heading * Math.PI / 180;
    // slot: behind and to the right (or left) of the leader, stepped down a little
    const back = spacing * 0.9, out = spacing * this.side, down = -spacing * 0.08;
    const fx = -Math.cos(h), fz = -Math.sin(h), rx = Math.sin(h), rz = -Math.cos(h);
    const wob = Math.sin(this.t * 0.7) * 1.2;
    const want = [s.x - fx * back + rx * (out + wob), s.y + down + Math.sin(this.t * 0.9) * 0.8, s.z - fz * back + rz * (out + wob)];
    this.state ||= [...want, s.heading, s.pitch, s.bank, s.speed, s.throttle];
    const k = 1 - Math.exp(-dt * 1.8);
    for (let i = 0; i < 3; i++) this.state[i] += (want[i] - this.state[i]) * k;
    this.state[3] = s.heading; this.state[4] = s.pitch; this.state[5] += (s.bank - this.state[5]) * (1 - Math.exp(-dt * 3)); this.state[6] = s.speed;
    this.ghost.cur = this.state; this.ghost.t = 0; this.ghost.seen = performance.now(); this.ghost.group.visible = true;
    this.ghost.update(dt, cam);
  }
  dispose() { this.ghost.dispose(); }
}

export { FT };
