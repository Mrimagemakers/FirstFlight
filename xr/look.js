// The cinematic look: height fog with sun glow, glossy clear-coated paint on the aircraft, lit clouds.
// Imported once by core.js; patches three.js shader chunks before any material compiles.
import * as THREE from 'three';

// ------------------------------------------------------------------ height fog
// A THREE.Fog whose `near` is below 0.01 is read as height fog: near = density per metre at sea level,
// far = sun direction packed as azimuth° × 100 + elevation° (so the haze glows warm towards the sun).
// Ordinary Fog (near ≥ 0.01) and FogExp2 keep their usual behaviour, so the other stations are unchanged.
const H = THREE.ShaderChunk;
H.fog_pars_vertex = '#ifdef USE_FOG\n\tvarying float vFogDepth;\n\tvarying vec3 vFogWorld;\n#endif';
H.fog_vertex = '#ifdef USE_FOG\n\tvFogDepth = - mvPosition.z;\n\tvFogWorld = (inverse(viewMatrix) * vec4(mvPosition.xyz, 1.0)).xyz;\n#endif';
H.fog_pars_fragment = `#ifdef USE_FOG
	uniform vec3 fogColor;
	varying float vFogDepth;
	varying vec3 vFogWorld;
	#ifdef FOG_EXP2
		uniform float fogDensity;
	#else
		uniform float fogNear;
		uniform float fogFar;
	#endif
#endif`;
H.fog_fragment = `#ifdef USE_FOG
	#ifdef FOG_EXP2
		float fogFactor = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth );
		gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );
	#else
		if ( fogNear < 0.01 ) {
			vec3 fRay = vFogWorld - cameraPosition;
			float fDist = max( length( fRay ), 1e-3 );
			vec3 fDir = fRay / fDist;
			const float fScale = 1700.0;                    // the haze halves every ~1,200 m of height
			float fK = fDir.y * fDist / fScale;
			float fBase = exp( - clamp( cameraPosition.y, -200.0, 9000.0 ) / fScale );
			float fAvg = fBase * ( abs( fK ) > 1e-3 ? ( 1.0 - exp( - fK ) ) / fK : 1.0 );
			float fogFactor = 1.0 - exp( - fogNear * fDist * fAvg );
			float fAz = floor( fogFar / 100.0 ) * 0.0174533, fEl = ( mod( fogFar, 100.0 ) - 10.0 ) * 0.0174533;
			vec3 fSun = vec3( sin( fAz ) * cos( fEl ), sin( fEl ), cos( fAz ) * cos( fEl ) );
			float fGlow = pow( max( dot( fDir, fSun ), 0.0 ), 6.0 );
			vec3 fCol = mix( fogColor * vec3( 0.9, 0.96, 1.06 ), fogColor * vec3( 1.32, 1.08, 0.82 ) + vec3( 0.06, 0.03, 0.0 ), fGlow );
			gl_FragColor.rgb = mix( gl_FragColor.rgb, fCol, clamp( fogFactor, 0.0, 1.0 ) );
		} else {
			float fogFactor = smoothstep( fogNear, fogFar, vFogDepth );
			gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );
		}
	#endif
#endif`;

/** A height fog for the flight worlds (see above). density: per metre near sea level. */
export function heightFog(color, density, azimuthDeg, elevationDeg) {
  const az = Math.round(((azimuthDeg % 360) + 360) % 360), el = Math.round(Math.max(-10, Math.min(89, elevationDeg)) + 10);
  return new THREE.Fog(color, Math.min(0.0099, density), az * 100 + el);
}

// ------------------------------------------------------------------ aircraft paint
/**
 * Clear-coated paint, polished metal and real glass: turns standard materials on an aircraft into physical
 * ones. Safe to call more than once on the same model.
 */
export function polishAircraft(root, { coat = 0.85 } = {}) {
  const swap = new Map();
  root.traverse(o => {
    if (!o.isMesh || o.userData.propDisc || o.userData.exhaustGlow) return;
    const mats = [].concat(o.material);
    const out = mats.map(m => {
      if (!m || m.isMeshPhysicalMaterial || !m.isMeshStandardMaterial || m.userData.polished) return m;
      if (swap.has(m)) return swap.get(m);
      const glass = m.transparent && m.opacity < 0.9;
      const p = new THREE.MeshPhysicalMaterial();
      THREE.MeshStandardMaterial.prototype.copy.call(p, m);
      p.userData = { ...m.userData, polished: true };
      if (glass) {
        Object.assign(p, { roughness: 0.04, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 1.6 });
      } else if (m.metalness > 0.6) {
        Object.assign(p, { clearcoat: 0.3, clearcoatRoughness: 0.2, envMapIntensity: 1.25 });
      } else if (m.roughness < 0.85) {
        // paint: a hard glossy top coat over the base colour, with a little sheen at grazing angles
        Object.assign(p, { clearcoat: coat, clearcoatRoughness: 0.07, roughness: Math.min(m.roughness, 0.5), envMapIntensity: 1.15, specularIntensity: 0.6 });
        p.userData.paint = true; // repaintable (worlds.js liveries)
      } else return m; // rubber, fabric and matte parts stay as they are
      swap.set(m, p);
      return p;
    });
    o.material = Array.isArray(o.material) ? out : out[0];
  });
  return root;
}

// ------------------------------------------------------------------ clouds
/** Shade cloud sprites: brighter tops, cooler grey bellies, a warm rim when the sun is low. */
export function shadeCloud(mat, { belly = [0.66, 0.7, 0.78], rim = 0 } = {}) {
  mat.userData.cloud = { belly: new THREE.Color(...belly), rim: { value: rim } };
  mat.onBeforeCompile = sh => {
    sh.uniforms.cloudBelly = { value: mat.userData.cloud.belly };
    sh.uniforms.cloudRim = mat.userData.cloud.rim;
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 cloudBelly; uniform float cloudRim;')
      .replace('#include <alphatest_fragment>', `#include <alphatest_fragment>
  float cTop = smoothstep( 0.12, 0.78, vMapUv.y );
  diffuseColor.rgb *= mix( cloudBelly, vec3( 1.06 ), cTop );
  float cEdge = 1.0 - smoothstep( 0.15, 0.55, diffuseColor.a );
  diffuseColor.rgb += vec3( 1.0, 0.72, 0.45 ) * cloudRim * cEdge * cTop;`);
  };
  mat.needsUpdate = true;
  return mat;
}

// ------------------------------------------------------------------ sky
/**
 * A rich painted sky for the flight worlds: deep blue overhead, a pale luminous horizon band, a warm glow
 * and a hot sun disc towards the sun, and a darker cast below the horizon. Cheaper and far more saturated
 * than the physical Sky; set(...) chooses colours from the sun height.
 */
export function makeSky() {
  const u = {
    zenith: { value: new THREE.Color() }, horizon: { value: new THREE.Color() }, glow: { value: new THREE.Color() },
    sunDir: { value: new THREE.Vector3(0, 1, 0) }, sunCol: { value: new THREE.Color() }, haze: { value: 0.5 }, night: { value: 0 },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms: u, side: THREE.BackSide, depthWrite: false, fog: false,
    vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = p.xyww; gl_Position.z = p.w * 0.99995; }',
    fragmentShader: `uniform vec3 zenith; uniform vec3 horizon; uniform vec3 glow; uniform vec3 sunDir; uniform vec3 sunCol; uniform float haze; uniform float night; varying vec3 vDir;
      float hash(vec3 p){ return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
      void main(){
        vec3 d = normalize(vDir);
        float h = d.y;
        float up = pow(clamp(h, 0.0, 1.0), 0.42);
        vec3 col = mix(horizon, zenith, up);
        // bright, thin horizon band and a darker sky floor below it
        col = mix(col, horizon * 1.12, exp(-abs(h) * 22.0) * haze);
        col = mix(col, horizon * 0.62, smoothstep(0.0, -0.25, h));
        float s = max(dot(d, normalize(sunDir)), 0.0);
        col += glow * (pow(s, 5.0) * 0.55 + pow(s, 48.0) * 0.6) * (1.0 - 0.5 * up);
        col += sunCol * smoothstep(0.99955, 0.99985, s) * 18.0;   // the sun disc (bloom does the rest)
        if (night > 0.5) col += vec3(0.85, 0.9, 1.0) * step(0.9975, hash(floor(d * 900.0))) * smoothstep(0.02, 0.3, h) * 0.9;
        gl_FragColor = vec4(col * 2.1, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), mat);
  sky.scale.setScalar(50000); sky.frustumCulled = false; sky.renderOrder = -99; sky.name = 'painted-sky';
  sky.onBeforeRender = (r, sc, cam) => sky.position.copy(cam.getWorldPosition(sky.userData.p ||= new THREE.Vector3()));
  /** el: sun elevation in degrees; dir: sun direction; tint: optional {zenith, horizon, glow} hex overrides. */
  sky.set = ({ el, dir, sunColor, night = false, tint = {} }) => {
    const k = THREE.MathUtils.clamp(el / 40, 0, 1); // 0 sunrise/sunset … 1 high sun
    u.zenith.value.set(tint.zenith ?? (night ? 0x050a18 : 0x0d4fc4)).lerp(new THREE.Color(night ? 0x050a18 : 0x1d47a6), night ? 0 : 1 - k);
    u.horizon.value.set(tint.horizon ?? (night ? 0x1a2236 : 0x9fcbee)).lerp(new THREE.Color(night ? 0x1a2236 : 0xffc49a), night ? 0 : Math.pow(Math.max(0, 1 - k * 1.6), 1.5));
    u.glow.value.set(tint.glow ?? (night ? 0x203048 : 0xffc98a)).multiplyScalar(night ? 0.3 : 0.6 + (1 - k) * 0.9);
    u.sunCol.value.set(sunColor ?? 0xfff2df).multiplyScalar(night ? 0 : 1);
    u.sunDir.value.copy(dir); u.haze.value = 0.45 + (1 - k) * 0.4; u.night.value = night ? 1 : 0;
  };
  sky.horizon = () => u.horizon.value;
  return sky;
}

// ------------------------------------------------------------------ high cirrus
/** Wispy ice-cloud streaks high above the cumulus: a big soft sheet that follows the camera. */
export function makeCirrus() {
  const N = 512, c = document.createElement('canvas'); c.width = c.height = N;
  const g = c.getContext('2d'), img = g.createImageData(N, N), d = img.data;
  // stretched fractal noise: long brush strokes along x
  const grid = (cells, seed) => { let s = seed; const r = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); return Array.from({ length: cells * cells }, r); };
  const oct = [[4, 16, 0.5, 11], [8, 40, 0.3, 23], [16, 80, 0.2, 37]].map(([cy, cx, a, sd]) => ({ cy, cx, a, g: grid(Math.max(cy, cx), sd), n: Math.max(cy, cx) }));
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    let v = 0;
    for (const o of oct) {
      const fx = x / N * o.cx, fy = y / N * o.cy, x0 = Math.floor(fx), y0 = Math.floor(fy), tx = fx - x0, ty = fy - y0, n = o.n;
      const at = (i, j) => o.g[((j % o.cy) * n + (i % o.cx)) % o.g.length];
      const a = at(x0, y0), b = at(x0 + 1, y0), cc = at(x0, y0 + 1), e = at(x0 + 1, y0 + 1), sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
      v += o.a * ((a * (1 - sx) + b * sx) * (1 - sy) + (cc * (1 - sx) + e * sx) * sy);
    }
    const edge = Math.min(1, Math.min(x, N - x, y, N - y) / 60);
    const al = Math.max(0, (v - 0.52) * 2.6) * edge;
    const i = (y * N + x) * 4; d[i] = d[i + 1] = d[i + 2] = 255; d[i + 3] = Math.min(255, al * 255);
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, fog: false, opacity: 0.55 });
  // fade towards the horizon so the sheet never shows as a wall of haze
  mat.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vCW;').replace('#include <project_vertex>', '#include <project_vertex>\nvCW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vCW;').replace('#include <opaque_fragment>', 'vec3 cd = vCW - cameraPosition; diffuseColor.a *= smoothstep(0.08, 0.35, cd.y / length(cd));\n#include <opaque_fragment>');
  };
  const m = new THREE.Mesh(new THREE.PlaneGeometry(50000, 50000, 8, 8).rotateX(Math.PI / 2), mat);
  m.position.y = 9500; m.renderOrder = -50; m.frustumCulled = false; m.name = 'cirrus';
  m.onBeforeRender = (r, sc, cam) => { const p = cam.getWorldPosition(m.userData.p ||= new THREE.Vector3()); m.position.x = p.x * 0.85; m.position.z = p.z * 0.85; };
  return m;
}
