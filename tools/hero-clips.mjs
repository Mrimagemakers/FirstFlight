// Renders the moving hero backgrounds for the home page from the real engine:
// each clip flies one aircraft through one world while a camera drifts around it.
// Usage (from the project folder, with Playwright installed):
//   node tools/hero-clips.mjs            all clips → frames in hero-frames/<name>/, then encode with ffmpeg
//   node tools/hero-clips.mjs still bay  one still per clip (for framing)
import { chromium } from 'playwright';
import fs from 'fs'; import path from 'path';
const root = process.cwd(), OUT = process.env.OUT || 'hero-frames';
const [mode = 'video', ...only] = process.argv.slice(2);
const W = +(process.env.W || 1280), H = +(process.env.H || 720), FPS = 24;

// Camera keyframes are in the aircraft's level frame: [right, up, forward] metres, eased from a to b.
// look: point to aim at in the same frame. bank in degrees (positive = right wing down), turn in deg/s.
export const CLIPS = [
  { name: 'bay', region: 'bay', ac: 'jumbo', x: 3350, y: 360, z: -7000, heading: 90, speed: 95, bank: -6, turn: -1.2, secs: 6, gearUp: true,
    cam: { a: [34, 12, -95], b: [52, 8, -70] }, look: [-14, -8, 110], fov: 40 },
  { name: 'himalaya', region: 'himalaya', ac: 'interceptor', x: 1800, y: 3300, z: -5200, heading: 80, speed: 170, bank: 18, turn: 3, secs: 6, gearUp: true,
    cam: { a: [-15, 4, 30], b: [-21, 2, 15] }, look: [0, 0, -80], fov: 44 },
  { name: 'canyon', region: 'canyon', ac: 'warbird', x: 0, y: 330, z: 2200, heading: 90, speed: 90, bank: -14, turn: -3, secs: 6, gearUp: true,
    cam: { a: [-12, 1.5, -20], b: [-16, 2.5, 4] }, look: [0, 1.5, -2], fov: 46 },
  { name: 'arctic', region: 'arctic', ac: 'stealth', x: 0, y: 1500, z: 1200, heading: 90, speed: 120, bank: 6, turn: 0.8, secs: 6, gearUp: true,
    cam: { a: [38, 3, -48], b: [48, 5, -12] }, look: [0, 6, 0], fov: 40 },
  { name: 'alpine', region: 'alpine', ac: 'trainer', x: 0, y: 520, z: 2000, heading: 90, speed: 55, bank: 10, turn: 2, secs: 6,
    cam: { a: [11, 1.2, -15], b: [14, 1.8, 4] }, look: [0, 1.2, -1], fov: 46 },
];

if (process.argv[1]?.endsWith('hero-clips.mjs')) {
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await browser.newContext({ viewport: { width: W, height: H } });
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.json': 'application/json', '.glb': 'model/gltf-binary' };
  await ctx.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.hostname === 'local.test') { const p = path.join(root, decodeURIComponent(url.pathname)); if (fs.existsSync(p) && fs.statSync(p).isFile()) return route.fulfill({ body: fs.readFileSync(p), contentType: types[path.extname(p)] || 'application/octet-stream' }); return route.fulfill({ status: 404, body: '' }); }
    return route.abort();
  });
  await ctx.addInitScript(() => { try { localStorage.setItem('ff-settings', JSON.stringify({ quality: 'high', ao: false, bloom: true, flare: true })); } catch {} });
  const page = await ctx.newPage(); page.setDefaultTimeout(0);
  page.on('pageerror', e => console.log('[pageerror]', e.message));
  await page.goto('https://local.test/lab.html?photo=1#flight');
  await page.waitForFunction(() => window.ffLab && ffLab.stationKey === 'flight' && !ffLab.switching, null, { timeout: 300000 });
  await page.addStyleTag({ content: '#lab-ui,.lab-ui,header,.hud,.panel,.toast,.lab-top,.lab-bottom,.lab-dock{display:none!important}' });
  for (const c of CLIPS) {
    if (only.length && !only.includes(c.name)) continue;
    await page.evaluate(async c => {
      const L = ffLab, f = L.station.impl; L.manual = false;
      if (f.region !== c.region) { f.setRegion(c.region); await f.applyAtmosphere?.(); }
      f.game.setAircraft(c.ac); f.resetFlight(false); f.running = false; f.setView('chase');
      Object.assign(f.state, { x: c.x, y: c.y, z: c.z, heading: c.heading, bank: c.bank, pitch: 0, speed: c.speed });
    }, c);
    await page.waitForFunction(a => { const g = ffLab.station.impl.game; return !!g.custom?.[a]; }, c.ac, { timeout: 60000 }).catch(() => console.log('no drop-in model for', c.ac));
    await page.waitForTimeout(5000);
    await page.evaluate(c => {
      const L = ffLab, f = L.station.impl, T = L.camera.position.constructor;
      L.manual = true; L.hotspots.group.visible = false;
      document.querySelectorAll('body > *:not(canvas)').forEach(e => { if (!e.contains(L.renderer.domElement)) e.style.visibility = 'hidden'; });
      L.camera.fov = c.fov; L.camera.updateProjectionMatrix();
      if (c.gearUp) { // retractable gear: hide the wheels and legs hanging below the airframe
        const gh = f.game.gearHeight(c.ac), plane = f.plane, B = new (L.camera.position.constructor)();
        plane.updateMatrixWorld(true); const inv = plane.matrixWorld.clone().invert();
        plane.traverse(o => { if (!o.isMesh || !o.visible) return; const bb = o.geometry.boundingBox || (o.geometry.computeBoundingBox(), o.geometry.boundingBox);
          const box = bb.clone().applyMatrix4(o.matrixWorld).applyMatrix4(inv), cy = (box.min.y + box.max.y) / 2, sz = box.getSize(B);
          if (o.userData.gearPart || (cy < -gh * 0.4 && Math.max(sz.x, sz.y, sz.z) < gh * 1.2 && sz.z < sz.y * 1.6 && box.max.y < -gh * 0.15)) o.visible = false; });
      }
      const start = { ...f.state };
      window.heroAt = (t, n) => { // place aircraft and camera for time t (seconds), frame share n (0..1)
        const s = f.state;
        const h0 = start.heading * Math.PI / 180, w = c.turn * Math.PI / 180;
        // integrate a constant-rate turn analytically
        const hx = th => -Math.cos(th), hz = th => -Math.sin(th);
        let x = start.x, z = start.z;
        if (Math.abs(w) < 1e-6) { x += hx(h0) * c.speed * t; z += hz(h0) * c.speed * t; }
        else { x += c.speed * (-Math.sin(h0 + w * t) + Math.sin(h0)) / w; z += c.speed * (Math.cos(h0 + w * t) - Math.cos(h0)) / w; }
        const h = h0 + w * t;
        Object.assign(s, { x, z, heading: h * 180 / Math.PI, bank: c.bank, pitch: 1.5 + Math.sin(t * 0.7) * 0.6, y: start.y + Math.sin(t * 0.5) * 2 });
        const e = n * n * (3 - 2 * n);
        const off = c.cam.a.map((v, i) => v + (c.cam.b[i] - v) * e);
        const fw = new T(-Math.cos(h), 0, -Math.sin(h)), rt = new T(Math.sin(h), 0, -Math.cos(h)), up = new T(0, 1, 0);
        const P = new T(x, s.y, z);
        const at = (o) => P.clone().addScaledVector(rt, o[0]).addScaledVector(up, o[1]).addScaledVector(fw, o[2]);
        L.cinematic = () => { L.camera.position.copy(at(off)); L.camera.lookAt(at(c.look)); };
      };
    }, c);
    const n = mode === 'still' ? 1 : Math.round(c.secs * FPS);
    const dir = path.join(OUT, c.name); fs.mkdirSync(dir, { recursive: true });
    // warm up the frame so trails, shadows and clouds settle
    for (let i = 0; i < 8; i++) await page.evaluate(i => { heroAt(i / 24, 0); ffLab.tick(1 / 24); }, i);
    const t0 = Date.now();
    for (let i = 0; i < n; i++) {
      const share = mode === 'still' ? 0.5 : i / (n - 1);
      await page.evaluate(([i, s]) => { heroAt(8 / 24 + i / 24, s); ffLab.tick(1 / 24); }, [mode === 'still' ? 100 : i, share]);
      await page.screenshot({ path: `${dir}/f${String(i).padStart(4, '0')}.jpg`, type: 'jpeg', quality: 92 });
    }
    console.log(c.name, n, 'frames', ((Date.now() - t0) / 1000).toFixed(0) + 's');
  }
  await browser.close();
}
