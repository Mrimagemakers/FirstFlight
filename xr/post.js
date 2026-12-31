// Desktop/mobile post-processing: ambient occlusion, bloom, filmic output and SMAA.
// WebXR sessions bypass this pipeline (headsets render directly for comfort and frame rate).
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

// Subtle cinematic grade: vignette, gentle contrast curve and film grain (applied after tone mapping).
const GradeShader = {
  uniforms: { tDiffuse: { value: null }, time: { value: 0 }, vignette: { value: 0.28 }, grain: { value: 0.025 }, warmth: { value: 0.0 }, saturation: { value: 1.0 }, contrast: { value: 0.18 }, split: { value: 0.0 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float time; uniform float vignette; uniform float grain; uniform float warmth; uniform float saturation; uniform float contrast; uniform float split; varying vec2 vUv;
    float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233)) + time) * 43758.5453); }
    void main(){
      vec4 c = texture2D(tDiffuse, vUv);
      vec3 col = c.rgb;
      col = mix(col, col * col * (3.0 - 2.0 * col), contrast);        // S-curve
      float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = max(vec3(0.0), mix(vec3(luma), col, saturation));          // saturation
      // split toning: teal in the shadows, amber in the highlights (the sun-drenched action-movie look)
      col += split * (mix(vec3(-0.02, 0.012, 0.035), vec3(0.045, 0.012, -0.04), smoothstep(0.15, 0.75, luma)));
      col += vec3(warmth, warmth * 0.4, -warmth * 0.6) * 0.06;         // grade
      float d = distance(vUv, vec2(0.5));
      col *= 1.0 - smoothstep(0.42, 0.95, d) * vignette;               // vignette
      col += (h(vUv * 1024.0) - 0.5) * grain;                          // grain
      gl_FragColor = vec4(col, c.a);
    }`,
};

export class Post {
  constructor(lab) {
    this.lab = lab;
    const r = lab.renderer;
    const size = r.getSize(new THREE.Vector2());
    const rt = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: 0 });
    this.composer = new EffectComposer(r, rt);
    this.renderPass = new RenderPass(lab.scene, lab.camera);
    this.gtao = new GTAOPass(lab.scene, lab.camera, size.x, size.y);
    this.gtao.output = GTAOPass.OUTPUT.Default;
    this.gtao.blendIntensity = 0.85;
    this.gtao.updateGtaoMaterial({ radius: 0.6, distanceExponent: 1.6, thickness: 1.2, scale: 1, samples: 16, distanceFallOff: 1 });
    this.gtao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 16 });
    this.bloom = new UnrealBloomPass(new THREE.Vector2(size.x, size.y), 0.22, 0.55, 0.9);
    // sun shafts: bright sky and the sun streak outward across the frame, blocked by mountains and the cockpit
    this.shafts = new ShaderPass({
      uniforms: { tDiffuse: { value: null }, sunPos: { value: new THREE.Vector2(0.5, 0.5) }, strength: { value: 0 }, aspect: { value: 1 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform sampler2D tDiffuse; uniform vec2 sunPos; uniform float strength; uniform float aspect; varying vec2 vUv;
        void main(){
          vec4 base = texture2D(tDiffuse, vUv);
          vec2 d = (sunPos - vUv) / 40.0 * 0.9; float jit = fract(sin(dot(vUv, vec2(12.9898, 78.233))) * 43758.5453); vec2 uv = vUv + d * jit; float decay = 1.0; vec3 acc = vec3(0.0);
          for (int i = 0; i < 40; i++) { uv += d; vec3 c = texture2D(tDiffuse, clamp(uv, 0.001, 0.999)).rgb; float l = max(0.0, dot(c, vec3(0.3, 0.59, 0.11)) - 3.0); float near = 1.0 - smoothstep(0.02, 0.22, length((uv - sunPos) * vec2(aspect, 1.0))); acc += c * min(l, 4.0) * decay * near; decay *= 0.96; }
          float fall = 1.0 - smoothstep(0.0, 1.1, length((vUv - sunPos) * vec2(aspect, 1.0)));
          gl_FragColor = vec4(base.rgb + acc / 40.0 * strength * fall * vec3(1.0, 0.92, 0.8), base.a);
        }`,
    });
    this.shafts.enabled = false;
    this.output = new OutputPass();
    this.grade = new ShaderPass(GradeShader);
    this.smaa = new SMAAPass(size.x, size.y);
    [this.renderPass, this.gtao, this.shafts, this.bloom, this.output, this.grade, this.smaa].forEach(p => this.composer.addPass(p));
    this.enabled = true;
    this.flags = { ao: true, bloom: true, smaa: true };
  }

  configure({ enabled, ao, bloom, smaa, msaa, aoSamples, aoRadius, bloomStrength, bloomThreshold, bloomRadius, warmth, vignette, saturation, contrast, split, shafts }) {
    this.shaftStrength = shafts || 0;
    if (msaa !== undefined) this.setSamples(msaa);
    if (aoSamples !== undefined && aoSamples !== this.aoSamples) { this.aoSamples = aoSamples; this.gtao.updateGtaoMaterial({ samples: aoSamples }); this.gtao.updatePdMaterial({ samples: Math.max(8, aoSamples) }); }
    if (enabled !== undefined) this.enabled = enabled;
    if (ao !== undefined) this.gtao.enabled = ao;
    if (bloom !== undefined) this.bloom.enabled = bloom;
    if (smaa !== undefined) this.smaa.enabled = smaa;
    if (aoRadius !== undefined) this.gtao.updateGtaoMaterial({ radius: aoRadius });
    if (bloomStrength !== undefined) this.bloom.strength = bloomStrength;
    if (warmth !== undefined) this.grade.uniforms.warmth.value = warmth;
    if (vignette !== undefined) this.grade.uniforms.vignette.value = vignette;
    const g = this.grade.uniforms;
    g.saturation.value = saturation ?? 1; g.contrast.value = contrast ?? 0.18; g.split.value = split ?? 0;
    this.bloom.threshold = bloomThreshold ?? 0.9; this.bloom.radius = bloomRadius ?? 0.55;
  }

  /** Multisampled (MSAA) post buffers for clean geometry edges on Ultra. */
  setSamples(n) {
    for (const rt of [this.composer.renderTarget1, this.composer.renderTarget2]) if (rt.samples !== n) { rt.samples = n; rt.dispose(); }
  }

  setSize(w, h) {
    const pr = this.lab.renderer.getPixelRatio();
    this.composer.setPixelRatio(pr);
    this.composer.setSize(w, h);
  }

  render(dt) {
    this.grade.uniforms.time.value = (this.grade.uniforms.time.value + dt) % 100;
    this.renderPass.camera = this.lab.camera;
    this.gtao.camera = this.lab.camera;
    // place the shafts at the sun's spot on screen (off when it's behind you or below the horizon)
    const cam = this.lab.camera, u = this.shafts.uniforms;
    if (this.shaftStrength && this.lab.sunDir && this.lab.sunDir.y > -0.02) {
      const p = cam.getWorldPosition(new THREE.Vector3()).addScaledVector(this.lab.sunDir, 1000).project(cam);
      const facing = cam.getWorldDirection(new THREE.Vector3()).dot(this.lab.sunDir);
      u.sunPos.value.set(p.x * 0.5 + 0.5, p.y * 0.5 + 0.5); u.aspect.value = cam.aspect || 1;
      u.strength.value = this.shaftStrength * THREE.MathUtils.smoothstep(facing, 0.1, 0.6);
      const on = p.x > -1.3 && p.x < 1.3 && p.y > -1.3 && p.y < 1.3;
      this.shafts.enabled = on && u.strength.value > 0.01;
    } else this.shafts.enabled = false;
    this.composer.render(dt);
  }
}
