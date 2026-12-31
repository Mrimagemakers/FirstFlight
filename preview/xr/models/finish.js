// Realistic paint for the procedural aircraft: every surface is drawn twice, once in colour and once into a
// roughness/metalness map (three.js reads roughness from green and metalness from blue), so paint, bare metal,
// soot, grime, rubber and fabric each catch the light the way the real material does.
//
// All markings are fictional: the First Flight emblem, made-up registrations and codes. No real airline,
// air force or manufacturer branding is used.
import * as THREE from 'three';

export const FINISH = {
  gloss: { rough: 0.32, metal: 0.04, clearcoat: 0.65 },   // airline paint
  satin: { rough: 0.5, metal: 0.05, clearcoat: 0.25 },    // light aircraft
  matte: { rough: 0.74, metal: 0.04, clearcoat: 0 },      // military
  metal: { rough: 0.26, metal: 0.92, clearcoat: 0.12 },   // polished natural aluminium
  fabric: { rough: 0.86, metal: 0, clearcoat: 0 },        // doped fabric on wooden ribs
};

/** Small seeded random number generator so every aircraft looks the same each time it is built. */
export function rng(seed = 1) {
  let s = seed >>> 0 || 1;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}
export const seedOf = str => [...String(str)].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);

/** A colour canvas and a matching roughness/metalness canvas, painted together. */
export class Painter {
  constructor(w, h, finish = 'satin') {
    this.W = w; this.H = h;
    this.c = Object.assign(document.createElement('canvas'), { width: w, height: h });
    this.o = Object.assign(document.createElement('canvas'), { width: w, height: h });
    this.x = this.c.getContext('2d'); this.y = this.o.getContext('2d');
    this.finish = FINISH[finish] || FINISH.satin;
    this.y.fillStyle = orm(this.finish.rough, this.finish.metal); this.y.fillRect(0, 0, w, h);
  }
  /** Run a path-drawing function on both canvases: colour gets `color`, the map gets the material. */
  fill(path, color, rough = this.finish.rough, metal = this.finish.metal, alpha = 1) {
    for (const [ctx, style] of [[this.x, color], [this.y, rough === null ? null : orm(rough, metal)]]) {
      if (style == null) continue;
      ctx.save(); ctx.globalAlpha = alpha; ctx.fillStyle = style; ctx.beginPath(); path(ctx); ctx.fill(); ctx.restore();
    }
  }
  rect(x, y, w, h, color, rough, metal, alpha) { this.fill(c => c.rect(x, y, w, h), color, rough, metal, alpha); }
  textures() {
    const map = new THREE.CanvasTexture(this.c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
    const rm = new THREE.CanvasTexture(this.o); rm.anisotropy = 8;
    return { map, orm: rm };
  }
}
const orm = (r, m) => `rgb(0,${Math.round(r * 255)},${Math.round(m * 255)})`;

/** Irregular camouflage blotches inside a box. */
export function camo(p, box, colors, { seed = 3, count = 26, size = 0.22, splinter = false } = {}) {
  const R = rng(seed), [x0, y0, w, h] = box;
  for (let i = 0; i < count; i++) {
    const col = colors[i % colors.length];
    const cx = x0 + R() * w, cy = y0 + R() * h, rx = w * size * (0.5 + R()), ry = h * size * (0.4 + R() * 0.9);
    p.fill(ctx => {
      const n = splinter ? 5 : 9;
      for (let k = 0; k <= n; k++) {
        const a = (k / n) * Math.PI * 2, j = splinter ? 0.55 + R() * 0.6 : 0.75 + R() * 0.4;
        const px = cx + Math.cos(a) * rx * j, py = cy + Math.sin(a) * ry * j;
        if (k === 0) ctx.moveTo(px, py); else if (splinter) ctx.lineTo(px, py); else ctx.quadraticCurveTo(cx + Math.cos(a - 0.3) * rx * 1.1, cy + Math.sin(a - 0.3) * ry * 1.1, px, py);
      }
      ctx.closePath();
    }, col);
  }
}

/** The First Flight emblem: a ringed disc with a swept-wing chevron. lowVis draws it in two greys. */
export function emblem(p, cx, cy, s, { ring = '#d6a75f', disc = '#16365a', mark = '#ffffff', lowVis = false, rot = 0 } = {}) {
  if (lowVis) { ring = 'rgba(40,46,52,.55)'; disc = null; mark = 'rgba(40,46,52,.55)'; }
  const at = (fn) => ctx => { ctx.translate(cx, cy); ctx.rotate(rot); fn(ctx); ctx.setTransform(1, 0, 0, 1, 0, 0); };
  if (!lowVis) p.fill(at(c => c.arc(0, 0, s, 0, Math.PI * 2)), ring);
  else p.fill(at(c => { c.arc(0, 0, s, 0, Math.PI * 2); c.arc(0, 0, s * 0.84, 0, Math.PI * 2, true); }), ring);
  if (disc) p.fill(at(c => c.arc(0, 0, s * 0.82, 0, Math.PI * 2)), disc);
  p.fill(at(c => { // swept wings and a fuselage stroke
    c.moveTo(-s * 0.62, s * 0.18); c.lineTo(0, -s * 0.42); c.lineTo(s * 0.62, s * 0.18); c.lineTo(s * 0.44, s * 0.3);
    c.lineTo(0, -s * 0.06); c.lineTo(-s * 0.44, s * 0.3); c.closePath();
    c.rect(-s * 0.07, -s * 0.55, s * 0.14, s * 0.9);
  }), mark);
}

export function text(p, str, cx, cy, size, color, { rot = 0, weight = 700, font = 'system-ui, sans-serif', align = 'center', spacing = 0 } = {}) {
  for (const ctx of [p.x]) {
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(rot);
    ctx.fillStyle = color; ctx.font = `${weight} ${size}px ${font}`; ctx.textAlign = align; ctx.textBaseline = 'middle';
    if ('letterSpacing' in ctx) ctx.letterSpacing = spacing + 'px';
    ctx.fillText(str, 0, 0); ctx.restore();
  }
}

/** Soot or oil streak running "downstream" (towards larger v → larger canvas y here). */
export function streak(p, x, y0, y1, w, color = 'rgba(30,26,22,.5)', rough = 0.85) {
  for (const [ctx, col] of [[p.x, color], [p.y, orm(rough, 0)]]) {
    const g = ctx.createLinearGradient(0, y0, 0, y1);
    g.addColorStop(0, col); g.addColorStop(1, col.replace(/[\d.]+\)$/, '0)'));
    ctx.save(); ctx.fillStyle = g; ctx.beginPath();
    ctx.moveTo(x - w * 0.3, y0); ctx.lineTo(x + w * 0.3, y0); ctx.lineTo(x + w * 0.7, y1); ctx.lineTo(x - w * 0.7, y1); ctx.closePath();
    ctx.globalAlpha = 0.9; ctx.fill(); ctx.restore();
  }
}

/** Worn paint: small bare-metal chips scattered in a box (leading edges, walkways, cowl edges). */
export function chips(p, box, { seed = 9, count = 140, size = 4, color = '#b9bec2' } = {}) {
  const R = rng(seed), [x0, y0, w, h] = box;
  for (let i = 0; i < count; i++) {
    const x = x0 + R() * w, y = y0 + R() * h, s = size * (0.3 + R());
    p.fill(c => c.ellipse(x, y, s, s * (0.4 + R() * 0.6), R() * 3, 0, Math.PI * 2), color, 0.3, 0.9, 0.85);
  }
}

/** Gentle dirt/fade over a box, rougher where dirty. */
export function grime(p, box, { seed = 5, count = 60, color = 'rgba(60,52,44,.07)', size = 40 } = {}) {
  const R = rng(seed), [x0, y0, w, h] = box;
  for (let i = 0; i < count; i++) {
    const x = x0 + R() * w, y = y0 + R() * h, s = size * (0.5 + R());
    p.fill(c => c.ellipse(x, y, s * 1.6, s * 0.6, 0, 0, Math.PI * 2), color, null, null, 1);
    // a little rougher where dirty, faded softly into the surrounding finish
    p.y.save(); p.y.globalAlpha = 0.18; p.y.fillStyle = orm(Math.min(1, p.finish.rough + 0.15), p.finish.metal); p.y.beginPath(); p.y.ellipse(x, y, s * 1.6, s * 0.6, 0, 0, Math.PI * 2); p.y.fill(); p.y.restore();
  }
}

/** Natural metal: each panel a slightly different shade of aluminium, as on a polished airframe. */
export function metalPanels(p, cols, rows, { seed = 11, base = [196, 202, 207] } = {}) {
  const R = rng(seed), cw = p.W / cols, rh = p.H / rows;
  for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
    const k = (R() - 0.5) * 22, r = 0.2 + R() * 0.14;
    p.rect(i * cw, j * rh, cw + 1, rh + 1, `rgb(${base[0] + k},${base[1] + k},${base[2] + k})`, r, 0.92);
  }
}

/** Fabric wing: rib tapes with stitching, slightly lighter than the panels between them. */
export function ribTapes(p, n, { horizontal = true, color = 'rgba(255,255,255,.14)' } = {}) {
  for (let i = 1; i < n; i++) {
    const t = i / n;
    if (horizontal) p.rect(0, p.H * t - 5, p.W, 10, color, 0.8, 0);
    else p.rect(p.W * t - 5, 0, 10, p.H, color, 0.8, 0);
  }
}

/** Fan face for jet intakes: dark blades around a spinner, as a texture. */
export function fanTexture() {
  const s = 256, c = Object.assign(document.createElement('canvas'), { width: s, height: s }), x = c.getContext('2d');
  x.fillStyle = '#16191c'; x.fillRect(0, 0, s, s);
  x.translate(s / 2, s / 2);
  for (let i = 0; i < 24; i++) {
    x.rotate(Math.PI * 2 / 24);
    const g = x.createLinearGradient(0, 0, s / 2, 0); g.addColorStop(0, '#5d656b'); g.addColorStop(1, '#8d969c');
    x.fillStyle = g; x.beginPath(); x.moveTo(s * 0.1, -2); x.quadraticCurveTo(s * 0.3, -14, s * 0.5, -12); x.lineTo(s * 0.5, 4); x.quadraticCurveTo(s * 0.3, 2, s * 0.1, 4); x.fill();
  }
  x.fillStyle = '#2a2f33'; x.beginPath(); x.arc(0, 0, s * 0.11, 0, Math.PI * 2); x.fill();
  x.strokeStyle = '#f2f2f2'; x.lineWidth = 3; x.beginPath(); x.arc(0, 0, s * 0.06, 0.3, 4.2); x.stroke();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
