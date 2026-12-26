// First-person cockpits for the aircraft that used to fly from a bare nose camera.
//   fighter  single seat: HUD with live symbology, three multifunction displays, stick, throttle, canopy bows
//   glass    airliner flight deck: captain and first-officer screens (PFD, navigation, engines), centre
//            pedestal with thrust levers, overhead panel, yokes, windshield posts
//   classic  round-gauge panel for the warbird, classic airliner, biplane and ultralight
// Built around the pilot's eye at the group's origin (forward is -z). update(state, ac, dt) redraws the
// displays about ten times a second and moves the levers.
import * as THREE from 'three';
import { mesh, box, cyl, rod, roundedBox, canvasTexture } from '../util.js';
import { leatherMaterial, trimMaterial, gripMaterial, carpetMaterial, buildYoke, fabricMaterial } from './interior.js';

export const PIT_TYPE = {
  fighter: 'fighter', interceptor: 'fighter', 'interceptor-desert': 'fighter', peregrine: 'fighter', shrike: 'fighter', kestrel: 'fighter', mystery: 'fighter',
  airliner: 'glass', jumbo: 'glass', bizjet: 'glass', cargo: 'glass', stealth: 'glass',
  warbird: 'classic', classic: 'classic', biplane: 'open', ultralight: 'open',
};
/** Where the pilot sits relative to the fuselage centre line (two-seat decks put the captain on the left). */
export const PIT_EYE_X = { airliner: -0.52, jumbo: -0.55, cargo: -0.5, bizjet: -0.4, stealth: -0.5, classic: -0.42 };

const mats = () => mats.m ||= {
  shell: trimMaterial(0x2b3035), panel: trimMaterial(0x23272b), grey: trimMaterial(0x5d646b), leather: leatherMaterial(),
  metal: new THREE.MeshStandardMaterial({ color: 0x9aa1a7, metalness: 0.85, roughness: 0.32 }),
  black: new THREE.MeshStandardMaterial({ color: 0x0f1113, roughness: 0.45 }),
  frame: new THREE.MeshStandardMaterial({ color: 0x3a3f44, metalness: 0.4, roughness: 0.5 }),
  red: new THREE.MeshStandardMaterial({ color: 0xb3261e, roughness: 0.45 }),
  ivory: new THREE.MeshStandardMaterial({ color: 0xe6e1d3, roughness: 0.4 }),
  wood: new THREE.MeshStandardMaterial({ color: 0x5a3a22, roughness: 0.45, metalness: 0.05 }),
};

// ------------------------------------------------------------------ display drawing
const GREEN = '#59ff8a', CYAN = '#4fd7ff', MAG = '#ff5ce1', AMBER = '#ffbf47', WHITE = '#f1f5f7';
function screen(parent, w, h, px, pos, rot, { emissive = 1, transparent = false } = {}) {
  const ct = canvasTexture(px, Math.round(px * h / w), null, { anisotropy: 8 });
  const mat = transparent
    ? new THREE.MeshBasicMaterial({ map: ct.texture, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })
    : new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xffffff, emissiveMap: ct.texture, emissiveIntensity: emissive * 1.4, roughness: 0.25 });
  const m = mesh(new THREE.PlaneGeometry(w, h), mat, parent, { cast: false }); m.position.set(...pos); if (rot) m.rotation.set(...rot);
  return { ...ct, mesh: m, w: ct.canvas.width, h: ct.canvas.height };
}
const rad = d => d * Math.PI / 180;
function pfd(g, W, H, s) {
  g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
  const cx = W / 2, cy = H * 0.48, ppd = H / 60; // pixels per degree of pitch
  g.save(); g.beginPath(); g.rect(W * 0.18, H * 0.12, W * 0.64, H * 0.7); g.clip();
  g.translate(cx, cy); g.rotate(rad(s.bank)); g.translate(0, s.pitch * ppd);
  g.fillStyle = '#2b7bd6'; g.fillRect(-W, -H * 2, W * 2, H * 2);
  g.fillStyle = '#8a5a2b'; g.fillRect(-W, 0, W * 2, H * 2);
  g.strokeStyle = WHITE; g.lineWidth = H * 0.006; g.beginPath(); g.moveTo(-W, 0); g.lineTo(W, 0); g.stroke();
  g.fillStyle = WHITE; g.font = `${H * 0.035}px system-ui`; g.textAlign = 'right';
  for (let p = -30; p <= 30; p += 5) { if (!p) continue; const y = -p * ppd, l = p % 10 ? W * 0.05 : W * 0.1; g.beginPath(); g.moveTo(-l, y); g.lineTo(l, y); g.stroke(); if (!(p % 10)) g.fillText(Math.abs(p), -l - 4, y + H * 0.012); }
  g.restore();
  // aircraft symbol
  g.strokeStyle = AMBER; g.lineWidth = H * 0.012; g.beginPath(); g.moveTo(cx - W * 0.16, cy); g.lineTo(cx - W * 0.05, cy); g.lineTo(cx - W * 0.03, cy + H * 0.03); g.moveTo(cx + W * 0.16, cy); g.lineTo(cx + W * 0.05, cy); g.lineTo(cx + W * 0.03, cy + H * 0.03); g.stroke();
  // speed and altitude tapes
  const tape = (x, val, step, label, left) => {
    g.fillStyle = '#1a1f24cc'; g.fillRect(x, H * 0.12, W * 0.14, H * 0.7);
    g.fillStyle = WHITE; g.font = `${H * 0.04}px ui-monospace,monospace`; g.textAlign = left ? 'right' : 'left';
    for (let k = -4; k <= 4; k++) { const v = Math.round(val / step) * step + k * step, y = cy - (v - val) / step * H * 0.075; if (y < H * 0.14 || y > H * 0.8 || v < 0) continue; g.fillText(v, left ? x + W * 0.12 : x + W * 0.02, y + H * 0.014); }
    g.fillStyle = '#000'; g.fillRect(x, cy - H * 0.035, W * 0.14, H * 0.07); g.strokeStyle = WHITE; g.lineWidth = 2; g.strokeRect(x, cy - H * 0.035, W * 0.14, H * 0.07);
    g.fillStyle = GREEN; g.font = `bold ${H * 0.05}px ui-monospace,monospace`; g.fillText(Math.round(val), left ? x + W * 0.125 : x + W * 0.015, cy + H * 0.018);
    g.fillStyle = CYAN; g.font = `${H * 0.035}px system-ui`; g.textAlign = 'center'; g.fillText(label, x + W * 0.07, H * 0.1);
  };
  tape(W * 0.02, s.speed, 10, 'KT', true); tape(W * 0.84, s.y / 0.3048, 100, 'FT', false);
  // heading
  g.fillStyle = '#1a1f24cc'; g.fillRect(W * 0.18, H * 0.86, W * 0.64, H * 0.11);
  g.fillStyle = WHITE; g.font = `${H * 0.04}px ui-monospace,monospace`; g.textAlign = 'center';
  for (let k = -4; k <= 4; k++) { const hd = (Math.round(s.heading / 10) * 10 + k * 10 + 360) % 360, x = cx + ((hd - s.heading + 540) % 360 - 180) * W * 0.016; if (x > W * 0.2 && x < W * 0.8) g.fillText(String(hd / 10).padStart(2, '0'), x, H * 0.93); }
  g.fillStyle = GREEN; g.fillText(String(Math.round(s.heading) % 360).padStart(3, '0') + '°', cx, H * 0.995);
}
function nd(g, W, H, s, t) {
  g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
  const cx = W / 2, cy = H * 0.72, R = H * 0.6;
  g.strokeStyle = WHITE; g.lineWidth = 2; g.beginPath(); g.arc(cx, cy, R, Math.PI * 1.1, Math.PI * 1.9); g.stroke();
  g.font = `${H * 0.045}px ui-monospace,monospace`; g.fillStyle = WHITE; g.textAlign = 'center';
  for (let d = 0; d < 360; d += 10) { const a = rad(d - s.heading) - Math.PI / 2; if (Math.cos(a + Math.PI / 2) < 0.3) continue; const x1 = cx + Math.cos(a) * R, y1 = cy + Math.sin(a) * R; g.beginPath(); g.moveTo(x1, y1); g.lineTo(cx + Math.cos(a) * (R - (d % 30 ? 8 : 16)), cy + Math.sin(a) * (R - (d % 30 ? 8 : 16))); g.stroke(); if (!(d % 30)) g.fillText(String(d / 10), cx + Math.cos(a) * (R - 34), cy + Math.sin(a) * (R - 34) + 6); }
  // route line and a few waypoints
  g.strokeStyle = MAG; g.lineWidth = 3; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.sin(rad(8 - s.heading % 20)) * R * 0.8, cy - R * 0.8); g.stroke();
  g.fillStyle = CYAN; for (const [dx, dy] of [[0.3, -0.5], [-0.4, -0.3], [0.1, -0.75]]) { g.beginPath(); g.arc(cx + dx * R, cy + dy * R, 5, 0, 7); g.fill(); }
  // terrain-ish range rings and a sweep
  g.strokeStyle = '#ffffff40'; g.beginPath(); g.arc(cx, cy, R / 2, Math.PI * 1.1, Math.PI * 1.9); g.stroke();
  const sw = (t * 0.8) % 1; g.strokeStyle = '#59ff8a55'; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(Math.PI * (1.1 + 0.8 * sw)) * R, cy + Math.sin(Math.PI * (1.1 + 0.8 * sw)) * R); g.stroke();
  g.fillStyle = WHITE; g.beginPath(); g.moveTo(cx, cy - 14); g.lineTo(cx - 9, cy + 10); g.lineTo(cx + 9, cy + 10); g.fill();
  g.fillStyle = GREEN; g.textAlign = 'left'; g.fillText(`GS ${Math.round(s.speed)}`, 12, 34); g.textAlign = 'right'; g.fillText(`HDG ${String(Math.round(s.heading) % 360).padStart(3, '0')}`, W - 12, 34);
}
function eicas(g, W, H, s, n) {
  g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
  const r = Math.min(W / (n * 2.4), H * 0.2), n1 = 25 + s.throttle * 72;
  for (let i = 0; i < n; i++) {
    const cx = W * (i + 0.5) / n, cy = H * 0.28;
    g.strokeStyle = WHITE; g.lineWidth = 3; g.beginPath(); g.arc(cx, cy, r, Math.PI * 0.75, Math.PI * 2.25); g.stroke();
    const a = Math.PI * 0.75 + Math.PI * 1.5 * (n1 + Math.sin(i * 1.7) * 0.6) / 110;
    g.fillStyle = '#ffffff22'; g.beginPath(); g.moveTo(cx, cy); g.arc(cx, cy, r, Math.PI * 0.75, a); g.fill();
    g.strokeStyle = WHITE; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); g.stroke();
    g.fillStyle = WHITE; g.font = `bold ${r * 0.42}px ui-monospace,monospace`; g.textAlign = 'center'; g.fillText((n1 + Math.sin(i * 1.7) * 0.6).toFixed(1), cx, cy + r * 0.9);
  }
  g.fillStyle = CYAN; g.font = `${H * 0.06}px system-ui`; g.textAlign = 'center'; g.fillText('N1', W / 2, H * 0.06);
  g.font = `${H * 0.05}px ui-monospace,monospace`; g.textAlign = 'left';
  const lines = [['FUEL', `${Math.round(18.4 - (performance.now() / 1e6) % 4)}.2 T`, GREEN], ['OIL', 'NORM', GREEN], ['GEAR', 'UP', GREEN], ['FLAPS', s.speed < 160 ? '15' : 'UP', WHITE]];
  lines.forEach(([k, v, c], i) => { g.fillStyle = CYAN; g.fillText(k, W * 0.08, H * (0.62 + i * 0.09)); g.fillStyle = c; g.fillText(v, W * 0.4, H * (0.62 + i * 0.09)); });
  if (s.stall) { g.fillStyle = '#ff4d4d'; g.fillText('STALL', W * 0.68, H * 0.62); }
}
function hud(g, W, H, s) {
  g.clearRect(0, 0, W, H);
  g.strokeStyle = GREEN; g.fillStyle = GREEN; g.lineWidth = W * 0.006; g.font = `${H * 0.07}px ui-monospace,monospace`; g.textAlign = 'center';
  const cx = W / 2, cy = H / 2, ppd = H / 34;
  g.save(); g.translate(cx, cy); g.rotate(rad(s.bank));
  for (let p = -20; p <= 20; p += 5) { const y = (s.pitch - p) * ppd; if (Math.abs(y) > H * 0.42) continue; const w = p ? W * 0.18 : W * 0.4; g.setLineDash(p < 0 ? [W * 0.02, W * 0.015] : []); g.beginPath(); g.moveTo(-w, y); g.lineTo(-W * 0.06, y); g.moveTo(W * 0.06, y); g.lineTo(w, y); g.stroke(); if (p) { g.fillText(Math.abs(p), -w - W * 0.05, y + H * 0.02); g.fillText(Math.abs(p), w + W * 0.05, y + H * 0.02); } }
  g.restore(); g.setLineDash([]);
  // flight-path marker
  g.beginPath(); g.arc(cx, cy, W * 0.025, 0, 7); g.moveTo(cx - W * 0.07, cy); g.lineTo(cx - W * 0.025, cy); g.moveTo(cx + W * 0.025, cy); g.lineTo(cx + W * 0.07, cy); g.moveTo(cx, cy - W * 0.025); g.lineTo(cx, cy - W * 0.05); g.stroke();
  g.font = `bold ${H * 0.08}px ui-monospace,monospace`;
  g.strokeRect(W * 0.04, cy - H * 0.05, W * 0.17, H * 0.1); g.fillText(Math.round(s.speed), W * 0.125, cy + H * 0.03);
  g.strokeRect(W * 0.79, cy - H * 0.05, W * 0.17, H * 0.1); g.fillText(Math.round(s.y / 0.3048), W * 0.875, cy + H * 0.03);
  g.font = `${H * 0.065}px ui-monospace,monospace`;
  g.fillText(String(Math.round(s.heading) % 360).padStart(3, '0'), cx, H * 0.09);
  g.fillText(`G ${(1 / Math.max(0.3, Math.cos(rad(s.bank)))).toFixed(1)}`, W * 0.125, H * 0.92);
  g.fillText(`${Math.round(s.throttle * 100)}%${s.throttle > 0.8 ? ' AB' : ''}`, W * 0.875, H * 0.92);
}
function gauges(g, W, H, s, list) {
  g.fillStyle = '#16181a'; g.fillRect(0, 0, W, H);
  const cols = Math.ceil(list.length / 2), r = Math.min(W / cols, H / 2) * 0.42;
  list.forEach((k, i) => {
    const cx = (i % cols + 0.5) * W / cols, cy = (Math.floor(i / cols) + 0.5) * H / 2;
    const grd = g.createRadialGradient(cx, cy - r * 0.3, r * 0.1, cx, cy, r); grd.addColorStop(0, '#2a2d30'); grd.addColorStop(1, '#0b0c0d');
    g.fillStyle = grd; g.beginPath(); g.arc(cx, cy, r, 0, 7); g.fill(); g.strokeStyle = '#8a8f94'; g.lineWidth = r * 0.06; g.stroke();
    g.fillStyle = '#e9e4d2'; g.strokeStyle = '#e9e4d2'; g.lineWidth = r * 0.025; g.font = `${r * 0.22}px system-ui`; g.textAlign = 'center';
    if (k === 'att') {
      g.save(); g.beginPath(); g.arc(cx, cy, r * 0.9, 0, 7); g.clip(); g.translate(cx, cy); g.rotate(rad(s.bank)); g.translate(0, s.pitch * r / 30);
      g.fillStyle = '#2f73b8'; g.fillRect(-r, -r * 2, r * 2, r * 2); g.fillStyle = '#7a4a24'; g.fillRect(-r, 0, r * 2, r * 2); g.fillStyle = '#fff'; g.fillRect(-r, -1, r * 2, 2); g.restore();
      g.strokeStyle = '#ffb52e'; g.lineWidth = r * 0.06; g.beginPath(); g.moveTo(cx - r * 0.5, cy); g.lineTo(cx - r * 0.15, cy); g.moveTo(cx + r * 0.15, cy); g.lineTo(cx + r * 0.5, cy); g.stroke();
      return;
    }
    const [val, max, label] = k === 'asi' ? [s.speed, 400, 'KNOTS'] : k === 'alt' ? [(s.y / 0.3048) % 1000, 1000, 'ALT'] : k === 'vsi' ? [s.vs + 2000, 4000, 'VS'] : k === 'rpm' ? [s.throttle * 30 + 5, 35, 'RPM ×100'] : k === 'hdg' ? [s.heading, 360, 'HDG'] : [70 + Math.sin(performance.now() / 4000) * 3, 100, k.toUpperCase()];
    for (let t = 0; t <= 10; t++) { const a = Math.PI * 0.75 + Math.PI * 1.5 * t / 10; g.beginPath(); g.moveTo(cx + Math.cos(a) * r * 0.82, cy + Math.sin(a) * r * 0.82); g.lineTo(cx + Math.cos(a) * r * 0.68, cy + Math.sin(a) * r * 0.68); g.stroke(); }
    g.fillText(label, cx, cy + r * 0.45);
    const a = Math.PI * 0.75 + Math.PI * 1.5 * Math.max(0, Math.min(1, val / max));
    g.strokeStyle = '#fff'; g.lineWidth = r * 0.06; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(a) * r * 0.75, cy + Math.sin(a) * r * 0.75); g.stroke();
    g.fillStyle = '#ccc'; g.beginPath(); g.arc(cx, cy, r * 0.07, 0, 7); g.fill();
  });
}

// ------------------------------------------------------------------ builders
function canopyBow(parent, z, halfW, rise, y0, mat, r = 0.022) {
  const pts = []; for (let i = 0; i <= 16; i++) { const a = Math.PI * i / 16; pts.push(new THREE.Vector3(Math.cos(a) * halfW, y0 + Math.sin(a) * rise, z)); }
  return mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, r, 8), mat, parent);
}

function buildFighter(g, M) {
  const s = {};
  // tub, side consoles and glareshield
  box(g, [0.75, 0.04, 1.4], [0, -0.78, -0.2], carpetMaterial());
  for (const x of [-1, 1]) {
    box(g, [0.18, 0.1, 0.8], [x * 0.31, -0.42, -0.1], M.panel);
    const sw = screen(g, 0.16, 0.7, 256, [x * 0.31, -0.369, -0.1], [-Math.PI / 2, 0, 0], { emissive: 0.5 });
    const c = sw.ctx; c.fillStyle = '#1b1f23'; c.fillRect(0, 0, sw.w, sw.h); for (let i = 0; i < 16; i++) { c.fillStyle = '#0a0c0e'; c.fillRect(30, 40 + i * 68, 70, 40); c.fillRect(140, 40 + i * 68, 70, 40); c.fillStyle = '#d9d2bd'; c.font = '16px system-ui'; c.fillText(['ECM', 'RDR', 'NAV', 'FUEL', 'GEN', 'APU', 'IFF', 'ADI'][i % 8], 32, 35 + i * 68); } sw.texture.needsUpdate = true;
    box(g, [0.04, 0.5, 1.2], [x * 0.41, -0.6, -0.1], M.shell);
  }
  mesh(roundedBox(0.7, 0.06, 0.24, 0.03, 3), M.leather, g).position.set(0, -0.16, -0.6);
  box(g, [0.8, 0.75, 0.04], [0, -0.55, -0.73], M.shell); // forward bulkhead: nothing outside shows through the panel
  // main instrument panel: three displays
  const pnl = new THREE.Group(); pnl.position.set(0, -0.32, -0.66); pnl.rotation.x = -0.25; g.add(pnl);
  box(pnl, [0.66, 0.28, 0.04], [0, 0, -0.02], M.panel);
  s.left = screen(pnl, 0.17, 0.17, 512, [-0.2, 0, 0.002]); s.mid = screen(pnl, 0.19, 0.19, 512, [0, -0.01, 0.002]); s.right = screen(pnl, 0.17, 0.17, 512, [0.2, 0, 0.002]);
  for (const x of [-0.2, 0, 0.2]) { const fr = mesh(new THREE.TorusGeometry(0.125, 0.008, 4, 4), M.black, pnl); fr.position.set(x, 0, 0.004); fr.rotation.z = Math.PI / 4; fr.scale.set(1, 1, 1); }
  // up-front controls and the HUD combiner
  box(g, [0.2, 0.08, 0.06], [0, -0.16, -0.54], M.panel);
  s.hud = screen(g, 0.2, 0.17, 512, [0, -0.02, -0.5], [-0.18, 0, 0], { transparent: true });
  const glass = mesh(new THREE.PlaneGeometry(0.22, 0.19), new THREE.MeshPhysicalMaterial({ color: 0x9fe8c0, transparent: true, opacity: 0.08, roughness: 0.05, clearcoat: 1, depthWrite: false }), g, { cast: false }); glass.position.set(0, -0.02, -0.502); glass.rotation.x = -0.18;
  for (const x of [-1, 1]) rod(g, [x * 0.11, -0.13, -0.52], [x * 0.11, 0.07, -0.49], 0.006, M.frame);
  // stick and throttle
  s.stick = new THREE.Group(); s.stick.position.set(0, -0.72, -0.3); g.add(s.stick);
  rod(s.stick, [0, 0, 0], [0, 0.26, 0], 0.014, M.black);
  const grip = mesh(new THREE.CapsuleGeometry(0.022, 0.08, 6, 12), gripMaterial(), s.stick); grip.position.set(0, 0.31, 0); grip.rotation.x = 0.25;
  mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.01, 10), M.red, s.stick).position.set(0, 0.37, -0.01);
  s.throttle = new THREE.Group(); s.throttle.position.set(-0.31, -0.37, -0.1); g.add(s.throttle);
  const th = mesh(roundedBox(0.05, 0.09, 0.06, 0.02, 3), gripMaterial(), s.throttle); th.position.y = 0.06;
  // canopy: front bow, rails and the rear bow
  canopyBow(g, -0.6, 0.36, 0.32, -0.18, M.frame, 0.025);
  canopyBow(g, 0.45, 0.4, 0.4, -0.22, M.frame, 0.03);
  for (const x of [-1, 1]) rod(g, [x * 0.38, -0.2, -0.6], [x * 0.41, -0.22, 0.45], 0.02, M.frame);
  // ejection-seat headbox just visible at the edge
  for (const x of [-1, 1]) box(g, [0.05, 0.5, 0.08], [x * 0.24, -0.25, 0.28], M.black);
  s.draw = (st, t) => { pfd(s.left.ctx, s.left.w, s.left.h, st); nd(s.mid.ctx, s.mid.w, s.mid.h, st, t); eicas(s.right.ctx, s.right.w, s.right.h, st, 2); hud(s.hud.ctx, s.hud.w, s.hud.h, st); for (const k of ['left', 'mid', 'right', 'hud']) s[k].texture.needsUpdate = true; };
  s.move = (inp, st) => { s.stick.rotation.set(-(inp?.pitch || 0) * 0.25, 0, -(inp?.roll || 0) * 0.3); s.throttle.position.z = -0.1 - st.throttle * 0.16; };
  return s;
}

function buildGlass(g, M, ac) {
  const s = {}, W = 2.1, fo = 1.04; // captain at x 0, first officer at +fo
  const cx = fo / 2;
  // floor, side walls below the windows, ceiling and the back wall
  box(g, [W, 0.04, 2.2], [cx, -1.12, -0.2], carpetMaterial());
  for (const x of [-0.62, fo + 0.62]) box(g, [0.05, 0.72, 2.2], [x, -0.76, -0.2], M.shell);
  box(g, [W, 0.05, 1.8], [cx, 0.52, 0.0], M.grey);
  box(g, [W, 1.7, 0.05], [cx, -0.3, 0.95], M.shell);
  // glareshield and main panel with six displays
  mesh(roundedBox(W - 0.1, 0.07, 0.3, 0.03, 3), M.leather, g).position.set(cx, -0.24, -0.82);
  box(g, [W, 0.9, 0.04], [cx, -0.75, -0.98], M.shell); // forward bulkhead
  const pnl = new THREE.Group(); pnl.position.set(cx, -0.47, -0.86); pnl.rotation.x = -0.18; g.add(pnl);
  box(pnl, [W - 0.1, 0.42, 0.05], [0, 0, -0.03], M.panel);
  const sw = 0.27, sh = 0.23, yS = -0.01;
  s.pfd1 = screen(pnl, sw, sh, 512, [-cx - 0.15, yS, 0.001]); s.nd1 = screen(pnl, sw, sh, 512, [-cx + 0.15, yS, 0.001]);
  s.eng = screen(pnl, sw, sh, 512, [0, yS, 0.001]);
  s.nd2 = screen(pnl, sw, sh, 512, [cx - 0.15, yS, 0.001]); s.pfd2 = screen(pnl, sw, sh, 512, [cx + 0.15, yS, 0.001]);
  for (const sc of [s.pfd1, s.nd1, s.eng, s.nd2, s.pfd2]) { const b = mesh(roundedBox(sw + 0.03, sh + 0.03, 0.02, 0.01, 2), M.black, pnl); b.position.set(sc.mesh.position.x, yS, -0.012); }
  // autopilot strip under the glareshield
  const ap = screen(g, 0.9, 0.06, 1024, [cx, -0.275, -0.7], [-0.6, 0, 0], { emissive: 0.6 });
  { const c = ap.ctx; c.fillStyle = '#1d2226'; c.fillRect(0, 0, ap.w, ap.h); c.font = 'bold 26px ui-monospace,monospace'; c.fillStyle = AMBER; ['SPD 250', 'HDG 090', 'ALT 10000', 'V/S +1500', 'LNAV', 'VNAV', 'A/P CMD'].forEach((t, i) => c.fillText(t, 20 + i * 145, 44)); ap.texture.needsUpdate = true; }
  // centre pedestal with thrust levers
  const ped = new THREE.Group(); ped.position.set(cx, -0.78, -0.52); g.add(ped);
  mesh(roundedBox(0.36, 0.5, 0.7, 0.03, 2), M.panel, ped).position.set(0, -0.08, 0);
  const n = ac === 'jumbo' || ac === 'cargo' ? 4 : 2; s.levers = [];
  for (let i = 0; i < n; i++) { const l = new THREE.Group(); l.position.set((i - (n - 1) / 2) * 0.06, 0.18, 0.05); ped.add(l); rod(l, [0, 0, 0], [0, 0.12, 0], 0.008, M.metal); mesh(roundedBox(0.045, 0.03, 0.04, 0.012, 2), M.black, l).position.y = 0.13; s.levers.push(l); }
  const fms = screen(ped, 0.14, 0.12, 256, [0, 0.175, 0.25], [-Math.PI / 2, 0, 0], { emissive: 0.7 });
  { const c = fms.ctx; c.fillStyle = '#000'; c.fillRect(0, 0, fms.w, fms.h); c.fillStyle = GREEN; c.font = '16px ui-monospace,monospace'; ['ROUTE 1/2', 'KFFL  →  KGLB', 'CRZ FL350', 'FUEL 18.4', 'ETA 14:52Z'].forEach((t, i) => c.fillText(t, 10, 26 + i * 40)); fms.texture.needsUpdate = true; }
  // overhead panel: a sloping board of lit switches
  const ovh = screen(g, 1.1, 0.5, 1024, [cx, 0.42, -0.45], [Math.PI / 2 + 0.35, 0, 0], { emissive: 0.45 });
  { const c = ovh.ctx; c.fillStyle = '#2c3237'; c.fillRect(0, 0, ovh.w, ovh.h); c.font = '13px system-ui'; for (let r = 0; r < 7; r++) for (let k = 0; k < 16; k++) { const x = 30 + k * 62, y = 30 + r * 64; c.fillStyle = '#121518'; c.fillRect(x, y, 40, 30); c.fillStyle = (r * 16 + k) % 7 === 0 ? '#ffb347' : (r * 16 + k) % 11 === 0 ? '#59ff8a' : '#3a4045'; c.fillRect(x + 4, y + 4, 32, 10); c.fillStyle = '#cfd6da'; c.fillText(['PACK', 'BLEED', 'FUEL', 'HYD', 'ELEC', 'ANTI-ICE', 'LIGHTS'][r], x - 2, y + 46); } ovh.texture.needsUpdate = true; }
  // yokes for both pilots
  s.yokes = [];
  for (const x of [0, fo]) {
    const col = new THREE.Group(); col.position.set(x, -0.52, -0.55); g.add(col);
    rod(col, [0, -0.45, -0.05], [0, 0, 0], 0.02, M.black);
    const hub = new THREE.Group(); hub.position.set(0, 0.02, 0.03); hub.scale.setScalar(1.35); col.add(hub); buildYoke(hub, M);
    s.yokes.push({ col, hub });
  }
  // windshield posts and window frames
  const wy0 = -0.2, wy1 = 0.38;
  for (const x of [-0.6, cx, fo + 0.6]) rod(g, [x, wy0, -0.95], [x * 0.92 + cx * 0.08, wy1, -0.72], 0.035, M.frame);
  rod(g, [-0.6, wy1, -0.72], [fo + 0.6, wy1, -0.72], 0.03, M.frame);
  rod(g, [-0.6, wy0, -0.95], [fo + 0.6, wy0, -0.95], 0.03, M.frame);
  for (const x of [-0.62, fo + 0.62]) { rod(g, [x, wy0, -1.0], [x, wy0, 0.2], 0.03, M.frame); rod(g, [x, wy1, -0.8], [x, wy1 + 0.05, 0.2], 0.03, M.frame); rod(g, [x, wy0, -0.2], [x, wy1 + 0.03, -0.2], 0.03, M.frame); }
  // seats (first officer's is visible)
  for (const x of [0, fo]) { const seat = mesh(roundedBox(0.5, 0.7, 0.14, 0.05, 3), fabricMaterial(0x30363d), g); seat.position.set(x, -0.55, 0.42); seat.rotation.x = -0.15; mesh(roundedBox(0.5, 0.12, 0.5, 0.04, 3), fabricMaterial(0x30363d), g).position.set(x, -0.9, 0.18); }
  s.draw = (st, t) => {
    pfd(s.pfd1.ctx, s.pfd1.w, s.pfd1.h, st); nd(s.nd1.ctx, s.nd1.w, s.nd1.h, st, t); eicas(s.eng.ctx, s.eng.w, s.eng.h, st, n);
    s.pfd2.ctx.drawImage(s.pfd1.canvas, 0, 0); s.nd2.ctx.drawImage(s.nd1.canvas, 0, 0);
    for (const k of ['pfd1', 'nd1', 'eng', 'nd2', 'pfd2']) s[k].texture.needsUpdate = true;
  };
  s.move = (inp, st) => { for (const y of s.yokes) { y.hub.rotation.z = -(inp?.roll || 0) * 0.5; y.col.position.z = -0.55 + (inp?.pitch || 0) * 0.05; } s.levers.forEach(l => (l.rotation.x = -0.6 + st.throttle * 1.0)); };
  return s;
}

function buildClassic(g, M, ac) {
  const s = {}, twin = ac === 'classic';
  const W = twin ? 1.5 : 0.62, cx = twin ? 0.42 : 0;
  // wooden or painted panel with round gauges
  const pnl = new THREE.Group(); pnl.position.set(cx, -0.3, -0.62); g.add(pnl);
  box(pnl, [W, 0.32, 0.04], [0, 0, -0.025], twin ? M.wood : M.panel);
  box(g, [W + 0.2, 0.6, 0.04], [cx, -0.6, -0.66], M.shell);
  s.g1 = screen(pnl, twin ? 0.62 : 0.52, 0.26, 1024, [twin ? -0.4 : 0, 0, 0.001], null, { emissive: 0.55 });
  if (twin) s.g2 = screen(pnl, 0.62, 0.26, 1024, [0.4, 0, 0.001], null, { emissive: 0.55 });
  mesh(roundedBox(W + 0.04, 0.05, 0.2, 0.02, 3), M.leather, g).position.set(cx, -0.12, -0.6);
  // stick (single seat) or yokes (classic airliner) and a throttle
  s.yokes = [];
  if (twin) for (const x of [0, 0.84]) { const col = new THREE.Group(); col.position.set(x, -0.5, -0.5); g.add(col); rod(col, [0, -0.3, -0.05], [0, 0, 0], 0.018, M.black); const hub = new THREE.Group(); hub.position.z = 0.03; hub.scale.setScalar(1.2); col.add(hub); buildYoke(hub, M); s.yokes.push({ col, hub }); }
  else { s.stick = new THREE.Group(); s.stick.position.set(0, -0.75, -0.25); g.add(s.stick); rod(s.stick, [0, 0, 0], [0, 0.3, 0], 0.013, M.black); const gr = mesh(new THREE.CapsuleGeometry(0.02, 0.07, 6, 12), gripMaterial(), s.stick); gr.position.y = 0.34; }
  s.throttle = new THREE.Group(); s.throttle.position.set(twin ? cx : -0.27, twin ? -0.5 : -0.42, -0.3); g.add(s.throttle);
  rod(s.throttle, [0, 0, 0], [0, 0.1, 0], 0.007, M.metal); mesh(new THREE.SphereGeometry(0.022, 12, 10), M.black, s.throttle).position.y = 0.11;
  // cockpit sides
  for (const x of [cx - W / 2 - 0.08, cx + W / 2 + 0.08]) box(g, [0.04, 0.45, 1.3], [x, -0.42, -0.1], M.shell);
  box(g, [W + 0.2, 0.04, 1.3], [cx, -0.82, -0.1], carpetMaterial());
  if (ac === 'warbird') {
    canopyBow(g, -0.52, 0.32, 0.3, -0.12, M.frame, 0.025); canopyBow(g, 0.3, 0.34, 0.36, -0.16, M.frame, 0.028);
    for (const x of [-1, 1]) rod(g, [x * 0.32, -0.12, -0.52], [x * 0.34, -0.16, 0.3], 0.018, M.frame);
    // reflector gunsight
    box(g, [0.06, 0.06, 0.08], [0, -0.07, -0.5], M.black);
    const gl = mesh(new THREE.PlaneGeometry(0.09, 0.08), new THREE.MeshPhysicalMaterial({ color: 0xbfe8ff, transparent: true, opacity: 0.12, roughness: 0.05, depthWrite: false }), g, { cast: false }); gl.position.set(0, 0.0, -0.49); gl.rotation.x = -0.6;
    const ret = screen(g, 0.06, 0.06, 128, [0, 0.0, -0.488], [-0.6, 0, 0], { transparent: true });
    const c = ret.ctx; c.strokeStyle = '#ff9a3c'; c.lineWidth = 3; c.beginPath(); c.arc(64, 64, 44, 0, 7); c.moveTo(64, 50); c.lineTo(64, 78); c.moveTo(50, 64); c.lineTo(78, 64); c.stroke(); ret.texture.needsUpdate = true;
  } else {
    // windshield frame of the 1930s airliner: several small panes
    for (const x of [-0.55, -0.1, cx, 0.94, 1.39]) rod(g, [x, -0.12, -0.62], [x, 0.32, -0.5], 0.025, M.frame);
    rod(g, [-0.55, 0.32, -0.5], [1.39, 0.32, -0.5], 0.025, M.frame);
    box(g, [W + 0.2, 0.04, 1.2], [cx, 0.38, -0.05], M.grey);
  }
  const list = ['asi', 'att', 'alt', 'vsi', 'hdg', 'rpm'];
  s.draw = (st) => { gauges(s.g1.ctx, s.g1.w, s.g1.h, st, list); s.g1.texture.needsUpdate = true; if (s.g2) { gauges(s.g2.ctx, s.g2.w, s.g2.h, st, ['rpm', 'oil', 'fuel', 'rpm', 'temp', 'oil']); s.g2.texture.needsUpdate = true; } };
  s.move = (inp, st) => { if (s.stick) s.stick.rotation.set(-(inp?.pitch || 0) * 0.25, 0, -(inp?.roll || 0) * 0.3); for (const y of s.yokes) { y.hub.rotation.z = -(inp?.roll || 0) * 0.5; y.col.position.z = -0.5 + (inp?.pitch || 0) * 0.04; } s.throttle.position.z = -0.3 - st.throttle * 0.08; };
  return s;
}

function buildOpen(g, M, ac) {
  // biplane and ultralight: a small panel and coaming, sky all around
  const s = {}, ul = ac === 'ultralight';
  const pnl = new THREE.Group(); pnl.position.set(0, ul ? -0.4 : -0.17, ul ? -0.55 : -0.36); pnl.rotation.x = ul ? -0.5 : -0.25; g.add(pnl);
  mesh(roundedBox(ul ? 0.3 : 0.48, ul ? 0.14 : 0.22, 0.04, 0.02, 3), M.panel, pnl).position.z = -0.022;
  s.g1 = screen(pnl, ul ? 0.26 : 0.42, ul ? 0.11 : 0.18, 512, [0, 0, 0.001], null, { emissive: 0.55 });
  if (!ul) {
    const rim = mesh(new THREE.TorusGeometry(0.34, 0.016, 8, 40), M.leather, g); rim.position.set(0, -0.16, -0.06); rim.rotation.x = Math.PI / 2; rim.scale.set(1, 1.5, 1);
    const ws = mesh(new THREE.PlaneGeometry(0.34, 0.16), new THREE.MeshPhysicalMaterial({ color: 0xcfe9ff, transparent: true, opacity: 0.12, roughness: 0.05, depthWrite: false, side: THREE.DoubleSide }), g, { cast: false }); ws.position.set(0, -0.02, -0.46); ws.rotation.x = -0.45;
    rod(g, [-0.17, -0.09, -0.46], [-0.17, 0.05, -0.5], 0.006, M.metal); rod(g, [0.17, -0.09, -0.46], [0.17, 0.05, -0.5], 0.006, M.metal);
  }
  s.stick = new THREE.Group(); s.stick.position.set(0, -0.72, -0.25); g.add(s.stick); rod(s.stick, [0, 0, 0], [0, 0.3, 0], 0.012, M.black); mesh(new THREE.CapsuleGeometry(0.018, 0.06, 6, 12), gripMaterial(), s.stick).position.y = 0.33;
  s.draw = (st) => { gauges(s.g1.ctx, s.g1.w, s.g1.h, st, ul ? ['asi', 'alt', 'rpm', 'asi', 'alt', 'rpm'].slice(0, 6) : ['asi', 'alt', 'rpm', 'oil', 'vsi', 'hdg']); s.g1.texture.needsUpdate = true; };
  s.move = (inp) => s.stick.rotation.set(-(inp?.pitch || 0) * 0.25, 0, -(inp?.roll || 0) * 0.3);
  return s;
}

/** Build the cockpit for an aircraft key, or null when it has none of these (the light aircraft use the trainer's). */
export function buildCockpitFor(ac) {
  const type = PIT_TYPE[ac]; if (!type) return null;
  const g = new THREE.Group(); g.name = 'pit-' + ac;
  const M = mats();
  const s = type === 'fighter' ? buildFighter(g, M) : type === 'glass' ? buildGlass(g, M, ac) : type === 'classic' ? buildClassic(g, M, ac) : buildOpen(g, M, ac);
  g.traverse(o => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = true; } });
  let acc = 0, t = 0;
  g.userData.update = (st, inp, dt) => { s.move(inp, st); t += dt; acc -= dt; if (acc <= 0) { acc = 0.1; s.draw(st, t); } };
  g.userData.type = type;
  return g;
}
