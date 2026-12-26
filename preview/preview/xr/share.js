// Sharing: a photo of the moment or a short video clip of your flying, sent to the phone's share sheet
// (Instagram, TikTok, Messages…), to X or Facebook, or saved to the device.
// Clips: two recorders run staggered, each restarting every 12 s, so a finished clip always holds the
// last 6–12 seconds of flight. Nothing is recorded or uploaded until you press Clip.
const GAME_URL = 'https://mrimagemakers.github.io/FirstFlight/';
const TAGS = '#FirstFlight #FlightSim #WebXR';

export function shareText(result) {
  return result ? `${result} ✈️ Can you beat it? Fly free in your browser or VR: ${GAME_URL} ${TAGS}` : `Flying in First Flight ✈️ Free in your browser and in VR: ${GAME_URL} ${TAGS}`;
}
export const xUrl = text => `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}`;
export const facebookUrl = () => `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(GAME_URL)}`;

/** A still of the current frame (renders once so post-processing is included). */
export async function snapshot(lab) {
  lab.renderOnce?.();
  const c = lab.renderer.domElement;
  return await new Promise(r => c.toBlob(b => r(b), 'image/jpeg', 0.92));
}

function download(blob, name) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

/** Share a file (or just text) through the system share sheet; falls back to saving the file. Returns how it went. */
export async function shareFile(blob, name, text) {
  const file = blob ? new File([blob], name, { type: blob.type }) : null;
  if (navigator.share) {
    try {
      if (file && navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], text, title: 'First Flight' }); return 'shared'; }
      await navigator.share({ text, url: GAME_URL, title: 'First Flight' });
      if (file) download(blob, name);
      return 'shared';
    } catch (e) { if (e?.name === 'AbortError') return 'cancelled'; }
  }
  if (file) download(blob, name);
  try { await navigator.clipboard?.writeText(text); } catch { /* clipboard blocked */ }
  return 'saved';
}

export class ClipRecorder {
  constructor(canvas) {
    this.canvas = canvas; this.slots = []; this.running = false;
    const types = ['video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm'];
    this.type = window.MediaRecorder ? types.find(t => MediaRecorder.isTypeSupported(t)) : null;
  }
  get supported() { return !!(this.type && this.canvas.captureStream); }
  start() {
    if (!this.supported || this.running) return false;
    this.stream = this.canvas.captureStream(30);
    this.running = true;
    this.slots = [this.newSlot(), null];
    this.timer = setTimeout(() => { if (this.running) this.slots[1] = this.newSlot(); }, 6000);
    this.cycle = setInterval(() => this.rotate(), 6000);
    return true;
  }
  newSlot() {
    const rec = new MediaRecorder(this.stream, { mimeType: this.type, videoBitsPerSecond: 6e6 });
    const slot = { rec, chunks: [], t0: performance.now() };
    rec.ondataavailable = e => e.data.size && slot.chunks.push(e.data);
    rec.start(500);
    return slot;
  }
  rotate() {
    // restart whichever recorder is older than 12 s
    for (let i = 0; i < 2; i++) {
      const s = this.slots[i];
      if (s && performance.now() - s.t0 > 11500) { try { s.rec.stop(); } catch { /* */ } this.slots[i] = this.newSlot(); }
    }
  }
  /** The longest recording in hand (6–12 s), as a Blob. */
  async clip() {
    const s = this.slots.filter(Boolean).sort((a, b) => a.t0 - b.t0)[0];
    if (!s) return null;
    const done = new Promise(r => (s.rec.onstop = r));
    try { s.rec.requestData(); s.rec.stop(); } catch { /* */ }
    await done;
    const i = this.slots.indexOf(s); if (this.running) this.slots[i] = this.newSlot();
    return new Blob(s.chunks, { type: this.type.split(';')[0] });
  }
  get ext() { return this.type?.includes('mp4') ? 'mp4' : 'webm'; }
  stop() {
    this.running = false; clearTimeout(this.timer); clearInterval(this.cycle);
    for (const s of this.slots) try { s?.rec.stop(); } catch { /* */ }
    this.slots = []; this.stream?.getTracks().forEach(t => t.stop());
  }
}
