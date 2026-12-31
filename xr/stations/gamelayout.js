// Flying layout for every screen: while you fly, the menu folds into a small pill and the instruments shrink
// to a slim strip, so the view stays clear; pause and the menu opens again. On phones and tablets a thumb
// stick (left) and the power lever (right) replace the arrow buttons, with quick Pause, View and Menu keys.
let installed = false, wasFlying = null;

export function installGameLayout(st) {
  if (installed) return; installed = true;
  const touch = matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 1;
  document.body.classList.toggle('ff-touch', touch);
  const pad = document.getElementById('touch');
  if (!pad) return;
  // thumb stick: drag down to raise the nose (like pulling a yoke), sideways to bank
  const stick = document.createElement('div'); stick.className = 'ff-stick'; stick.innerHTML = '<i></i><span>drag to fly</span>';
  pad.prepend(stick);
  const knob = stick.querySelector('i'), R = 52;
  st.touchStick = { x: 0, y: 0, active: false };
  let id = null, cx = 0, cy = 0;
  const move = e => {
    if (e.pointerId !== id) return;
    let dx = e.clientX - cx, dy = e.clientY - cy; const d = Math.hypot(dx, dy); if (d > R) { dx *= R / d; dy *= R / d; }
    knob.style.transform = `translate(${dx}px, ${dy}px)`;
    const dead = v => Math.abs(v) < 0.08 ? 0 : v;
    st.touchStick.x = dead(dx / R); st.touchStick.y = dead(dy / R);
  };
  const end = e => { if (e.pointerId !== id) return; id = null; st.touchStick = { x: 0, y: 0, active: false }; knob.style.transform = ''; stick.classList.remove('on'); };
  stick.addEventListener('pointerdown', e => { e.preventDefault(); id = e.pointerId; stick.setPointerCapture(id); const r = stick.getBoundingClientRect(); cx = r.left + r.width / 2; cy = r.top + r.height / 2; st.touchStick.active = true; stick.classList.add('on'); move(e); });
  stick.addEventListener('pointermove', move); stick.addEventListener('pointerup', end); stick.addEventListener('pointercancel', end);
  // quick keys
  const keys = document.createElement('div'); keys.className = 'ff-keys';
  keys.innerHTML = '<button data-act="pause" aria-label="Pause or fly">⏸</button><button data-act="view" aria-label="Change view">🎥</button><button data-act="menu" aria-label="Open the menu">☰</button>';
  pad.append(keys);
  keys.addEventListener('click', e => {
    const a = e.target.closest('button')?.dataset.act; if (!a) return;
    if (a === 'pause') st.toggleRun();
    else if (a === 'view') st.toggleView();
    else { if (st.running) st.toggleRun(); document.body.classList.remove('panel-collapsed'); }
  });
  // tapping the folded menu opens it
  document.getElementById('panel')?.addEventListener('click', e => { if (document.body.classList.contains('panel-collapsed') && !e.target.closest('#panelToggle')) document.body.classList.remove('panel-collapsed'); });
  // a big, obvious Start button whenever the plane is parked or paused (keyboard players can still press Space)
  const go = document.createElement('button'); go.className = 'ff-go'; go.type = 'button';
  go.innerHTML = '<span>▶</span> Start flying';
  go.addEventListener('click', () => { if (!st.running) st.toggleRun(); go.blur(); });
  document.body.append(go);
  // a gentle nudge to turn phones sideways
  const turn = document.createElement('div'); turn.className = 'ff-turn'; turn.textContent = '↻ Turn your phone sideways for the best view';
  document.body.append(turn);
}

/** Called every frame: fold the menu away when flying starts, open it again on pause. */
export function layoutTick(st) {
  const flying = !!st.running;
  if (flying === wasFlying) return;
  wasFlying = flying;
  document.body.classList.toggle('ff-flying', flying);
  document.body.classList.toggle('panel-collapsed', flying);
  const b = document.querySelector('.ff-keys [data-act=pause]'); if (b) b.textContent = flying ? '⏸' : '▶';
}
export function layoutOff() { document.body.classList.remove('ff-flying', 'panel-collapsed'); wasFlying = null; }
