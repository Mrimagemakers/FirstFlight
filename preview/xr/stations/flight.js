// Station 05: flight practice over six realistic regions, seen from a detailed trainer cockpit.
import { pilot, rankOf } from '../rank.js';
import * as THREE from 'three';
import { shadeCloud, polishAircraft, makeSky, makeCirrus } from '../look.js';
import { palmGeometry } from '../models/palms.js';
import { RealWorld } from './realworld.js';
import { loadRocks } from '../models/rocks.js';
// photo-scanned ground (Environmental Asset Pack), colour-matched to the original tints
const HD = new URL('../tex-hd/', import.meta.url).href;
import { mesh, box, cyl, rod, sphere, canvasTexture, noise2, rand, roundedBox, lathe } from '../util.js';
import { materials } from '../materials.js';
import { buildTrainer, TRAINER_GROUND } from '../models/trainer.js';
import { leatherMaterial, fabricMaterial, carpetMaterial, trimMaterial, headlinerMaterial, buildSeat, buildYoke } from '../models/interior.js';
import { quality, settings } from '../settings.js';
import { Water } from 'three/addons/objects/Water.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { flightInput, readTilt, tiltSupported, setTilt, calibrateTilt, config as controlsConfig } from '../controllers.js';
import { SkyModes, SIMS, TOURS } from './skymodes.js';
import { conditions, Rain } from './worlds.js';
import { SkyTable } from './skytable.js';
import { installGameLayout, layoutTick, layoutOff } from './gamelayout.js';
import { SkyGame, AIRCRAFT, EXTRA_REGIONS, extraHeight, CITY, COURSES, MODES, buildBridge, CAMPAIGN, campaignStars } from './flightgame.js';

const FT = 0.3048;
const $ = id => document.getElementById(id);

export const REGIONS = {
  alpine: { name: 'Alpine Lakes', env: 'quarry_01', az: 150, el: 42, turb: 2.4, ray: 1.3, exposure: 0.55, fog: ['#b9cbd8', 0.000045], grass: [0.82, 1.0, 0.78], rock: [0.95, 0.95, 0.98], sand: [0.62, 0.58, 0.5], snow: 1350, height: 2700, water: -18, waterColor: 0x2e5f6e, trees: 1.0, clouds: 0.55, cloudBase: 1700, sunColor: 0xfff2df },
  coast: { name: 'Pacific Coast', env: 'pedestrian_overpass', az: 200, el: 38, turb: 3, ray: 1.6, exposure: 0.55, fog: ['#c3d6e2', 0.00004], grass: [0.95, 1.0, 0.7], rock: [1.0, 0.96, 0.88], sand: [0.82, 0.76, 0.6], snow: 99999, height: 450, water: 0, waterColor: 0x1f5d73, trees: 0.7, clouds: 0.4, cloudBase: 1400, sunColor: 0xfff4e4 },
  canyon: { dry: 0.85, fields: 0.15, name: 'Red Rock Canyon', env: 'quarry_01', az: 120, el: 50, turb: 5, ray: 0.9, exposure: 0.52, fog: ['#d7cdbd', 0.00004], grass: [1.25, 1.0, 0.62], rock: [1.35, 0.72, 0.5], sand: [0.78, 0.55, 0.38], snow: 99999, height: 1300, water: -9999, waterColor: 0x3c7c78, trees: 0.12, clouds: 0.15, cloudBase: 2600, sunColor: 0xfff0d6 },
  islands: { fields: 0.35, name: 'Emerald Islands', env: 'pedestrian_overpass', az: 210, el: 55, turb: 2.2, ray: 1.4, exposure: 0.55, fog: ['#bcdbe6', 0.000035], grass: [0.78, 1.05, 0.62], rock: [0.95, 0.95, 0.9], sand: [0.9, 0.84, 0.66], snow: 99999, height: 700, water: 0, waterColor: 0x10707c, trees: 0.9, clouds: 0.5, cloudBase: 1300, sunColor: 0xfff6e8 },
  highlands: { dry: 0.32, fields: 0.25, name: 'Northern Highlands', env: 'blouberg_sunrise', az: 140, el: 22, turb: 6, ray: 2.2, exposure: 0.6, fog: ['#a9b6bf', 0.00008], grass: [0.95, 0.86, 0.62], rock: [0.86, 0.86, 0.88], sand: [0.52, 0.44, 0.34], snow: 99999, height: 1200, water: -12, waterColor: 0x34525e, trees: 0.3, clouds: 0.85, cloudBase: 1200, sunColor: 0xffe2c4 },
  twilight: { name: 'Blue Hour Valley', env: 'venice_sunset', az: 250, el: 3.5, turb: 8, ray: 3, exposure: 0.62, fog: ['#6f7f99', 0.00006], grass: [0.8, 0.88, 0.8], rock: [0.88, 0.9, 1.0], sand: [0.6, 0.55, 0.5], snow: 1750, height: 2000, water: -18, waterColor: 0x2b3d5c, trees: 0.9, clouds: 0.35, cloudBase: 2100, sunColor: 0xffb27a },
};

Object.assign(REGIONS, EXTRA_REGIONS);

const MISSIONS = [
  { id: 0, title: 'Straight & level', brief: 'Hold 2,000 ft ±100 ft, heading 090° ±10°, and wings level (bank within 5°) for 15 seconds.' },
  { id: 1, title: 'A gentle climb', brief: 'Add power, raise the nose gently and climb to 2,500 ft. Hold ±100 ft with wings level for 15 seconds.' },
  { id: 2, title: 'Turn to a heading', brief: 'Make a gentle right turn to heading 120°, then hold ±10° at 2,000 ft ±150 ft with wings level for 15 seconds.' },
  { id: 3, title: 'Valley tour', brief: 'Fly through the five gold rings down the valley. Use small, early corrections and watch the terrain.' },
  { id: 4, title: 'Free flight', brief: 'Explore the region. Watch the terrain, the horizon and your instruments, and practice small corrections.' },
];
const RINGS = [[60, 660, -2400], [-280, 700, -5200], [180, 740, -8000], [-120, 690, -10800], [90, 650, -13600]];

export class FlightStation {
  constructor() {
    this.title = 'Flight practice';
    this.xrLocomotion = 'none';
    this.keys = new Set();
    this.touch = {};
    this.view = (() => { try { return localStorage.getItem('ff-view') || 'cockpit'; } catch { return 'cockpit'; } })(); // 'cockpit' = 1st person, 'chase' = 3rd person
    this.mission = 0;
  }

  // ------------------------------------------------------------------ terrain height (metres)
  height(x, z, key = this.region) {
    const c = REGIONS[key];
    if (c.real) return this.real ? this.real.groundAt(x, z) : 6;
    const n = noise2(x * 0.0006, z * 0.0006), detail = noise2(x * 0.003, z * 0.003) * 55;
    let h;
    const ex = EXTRA_REGIONS[key] ? extraHeight(key, x, z, n, detail, c) : null;
    if (ex !== null) {
      h = ex;
    } else if (key === 'islands') {
      h = (Math.sin(x * 0.0007) * Math.cos(z * 0.00057) + n * 0.6 - 0.45) * c.height;
      const isle = Math.max(0, 1 - Math.hypot(x / 900, (z + 1800) / 1500)); // the airport island
      h = Math.max(h, isle * 60 - 8);
    } else {
      const valley = Math.max(0, (Math.abs(x) - 900) / 5000);
      const ridge = 1 - Math.abs(noise2(x * 0.00031, z * 0.00035));
      h = Math.pow(Math.min(valley, 1.7), 1.25) * c.height * (0.2 + ridge * 0.75) + n * 100 + detail;
      if (key === 'canyon') h = Math.round(h / 140) * 140 + detail * 0.3 + Math.max(0, n) * 30;
      if (key === 'coast' && x < -1800) h = -40 + (x + 1800) * 0.05 + detail * 0.2;
    }
    // flatten the airport strip
    const clear = THREE.MathUtils.clamp((Math.abs(x) - 250) / 650, 0, 1);
    const along = THREE.MathUtils.clamp((Math.max(z - 1500, -3200 - z, 0)) / 900, 0, 1);
    const flat = Math.max(clear, along);
    if (z > -4200 && z < 2400) h = 6 + (h - 6) * flat;
    return h;
  }

  async build(lab) {
    const M = materials(lab);
    const root = this.root = new THREE.Group();
    root.name = 'flight';
    this.region = REGIONS[localStorage.getItem('flight-world')] ? localStorage.getItem('flight-world') : 'alpine';

    // -------------------------------------------------------------- terrain mesh + custom splat material
    const SIZE = 40000, SEG = quality().terrainSeg;
    const geo = new THREE.PlaneGeometry(SIZE, SIZE, SEG, SEG).rotateX(-Math.PI / 2);
    geo.translate(0, 0, -7000);
    { const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * SIZE / 45, uv.getY(i) * SIZE / 45); }
    geo.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(geo.attributes.position.count * 3), 3));
    this.terrainUniforms = {
      tGrass: { value: lab.tex('ground_grass.jpg', { srgb: true, base: HD }) },
      tRock: { value: lab.tex('ground_rock.jpg', { srgb: true, base: HD }) },
      // Poly Haven CC0 aerial sand and snow, stored as neutral detail (mean 0.5) that the world tints colour
      tSand: { value: lab.tex('ground_sand.jpg', { base: HD }) },
      tSnow: { value: lab.tex('ground_snow.jpg', { base: HD }) },
      grassTint: { value: new THREE.Color() }, rockTint: { value: new THREE.Color() }, sandTint: { value: new THREE.Color() }, beachLift: { value: 0 },
      snowLine: { value: 1600 }, waterLevel: { value: -18 }, dryness: { value: 0 }, fieldAmount: { value: 0.9 },
    };
    const tmat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0, normalMap: lab.tex('ground_rock_n.jpg', { base: HD }), normalScale: new THREE.Vector2(0.55, 0.55) });
    tmat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, this.terrainUniforms);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWPos; varying vec3 vWNor;')
        .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWPos = (modelMatrix * vec4(transformed, 1.0)).xyz; vWNor = normalize(mat3(modelMatrix) * objectNormal);');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vWPos; varying vec3 vWNor;
uniform sampler2D tGrass; uniform sampler2D tRock; uniform sampler2D tSand; uniform sampler2D tSnow; uniform vec3 grassTint; uniform vec3 rockTint; uniform vec3 sandTint; uniform float beachLift; uniform float snowLine; uniform float waterLevel; uniform float dryness; uniform float fieldAmount;
float fHash(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }`)
        .replace('#include <map_fragment>', `
  vec2 wp = vWPos.xz;
  vec3 g1 = texture2D(tGrass, wp / 34.0).rgb;
  vec3 g2 = texture2D(tGrass, wp / 420.0 + 0.37).rgb;
  vec3 grassC = mix(g1, g2, 0.55) * grassTint;
  // patchwork of fields on the gentle valley floor
  vec2 fp = (wp + vec2(wp.y * 0.18, 0.0)) / 340.0;
  vec2 cell = floor(fp);
  float hsh = fHash(cell);
  vec3 field = hsh < 0.35 ? vec3(0.72, 0.95, 0.6) : hsh < 0.55 ? vec3(1.45, 1.25, 0.55) : hsh < 0.7 ? vec3(1.05, 0.78, 0.55) : hsh < 0.85 ? vec3(0.95, 1.1, 0.7) : vec3(1.2, 1.15, 0.75);
  vec2 edge = abs(fract(fp) - 0.5);
  // Fade crop rows and farm lanes before they shimmer at altitude.
  vec2 pixelSpan = fwidth(fp);
  float nearRows = 1.0 - smoothstep(0.005, 0.022, max(pixelSpan.x, pixelSpan.y));
  float row = sin((hsh > 0.5 ? fp.x : fp.y) * 150.796);
  field *= 1.0 + 0.11 * row * nearRows;
  float border = max(edge.x, edge.y);
  float parcel = 1.0 - smoothstep(0.012, 0.065, max(pixelSpan.x, pixelSpan.y));
  field *= 1.0 - 0.32 * parcel * smoothstep(0.46, 0.49, border);
  field = mix(field, vec3(1.34, 1.19, 0.88), parcel * smoothstep(0.488, 0.499, border));
  field = mix(vec3(1.0), field, 0.75);
  float slope = 1.0 - clamp(vWNor.y, 0.0, 1.0);
  float valleyFloor = (1.0 - smoothstep(60.0, 260.0, vWPos.y - waterLevel)) * (1.0 - smoothstep(0.04, 0.12, slope));
  grassC *= mix(vec3(1.0), field, valleyFloor * fieldAmount);
  float lum = dot(grassC, vec3(0.3, 0.55, 0.15));
  vec3 sandD = mix(texture2D(tSand, wp / 48.0).rgb, texture2D(tSand, wp / 390.0 + 0.2).rgb, 0.45) * 2.0;
  grassC = mix(grassC, sandTint * sandD * (0.7 + lum * 0.7), dryness);
#ifdef TERRAIN_HQ
  // tri-planar rock: no stretching on cliffs; two scales plus sedimentary banding
  vec3 an = pow(abs(vWNor), vec3(4.0)); an /= (an.x + an.y + an.z);
  vec3 rA = texture2D(tRock, vWPos.zy / 70.0).rgb * an.x + texture2D(tRock, wp / 70.0).rgb * an.y + texture2D(tRock, vWPos.xy / 70.0).rgb * an.z;
  vec3 rB = texture2D(tRock, vWPos.zy / 19.0).rgb * an.x + texture2D(tRock, wp / 19.0).rgb * an.y + texture2D(tRock, vWPos.xy / 19.0).rgb * an.z;
  vec3 rockC = mix(rA, rB, 0.38) * rockTint;
  float strata = sin(vWPos.y * 0.11 + texture2D(tRock, wp / 380.0).r * 7.0);
  rockC *= 0.9 + 0.16 * strata * smoothstep(0.25, 0.6, slope);
  // large-scale colour variation so meadows and forests don't look uniform
  float macro = texture2D(tGrass, wp / 3100.0).g;
  grassC *= 0.82 + 0.36 * macro;
  grassC = mix(vec3(dot(grassC, vec3(0.3, 0.59, 0.11))), grassC, 0.8);
  rockC *= 0.88 + 0.24 * texture2D(tRock, wp / 2700.0).b;
#else
  vec3 r1 = texture2D(tRock, wp / 70.0).rgb;
  vec3 r2 = texture2D(tRock, vec2(wp.x + wp.y, vWPos.y * 1.6) / 60.0).rgb;
  vec3 rockC = mix(r1, r2, 0.5) * rockTint;
#endif
  float rockMix = smoothstep(0.07, 0.2, slope);
#ifdef TERRAIN_HQ
  // big patches of dark forest, bright meadow and drier ground, like aerial photography
  float m2 = texture2D(tRock, wp / 5200.0 + 0.21).r * 0.6 + texture2D(tGrass, wp / 1500.0 + 0.6).g * 0.4;
  grassC *= mix(vec3(0.6, 0.72, 0.55), vec3(1.16, 1.1, 0.8), smoothstep(0.32, 0.68, m2));
  grassC = mix(grassC, grassC * vec3(1.22, 1.04, 0.7), smoothstep(0.6, 0.85, texture2D(tRock, wp / 3700.0 + 0.5).g) * 0.6);
#endif
  vec3 col = mix(grassC, rockC, rockMix);
  col *= 0.72 + 0.28 * clamp(vWNor.y, 0.0, 1.0);          // slopes facing away fall into shade
  float sNoise = texture2D(tRock, wp / 900.0).r * 0.6 + texture2D(tRock, wp / 140.0).g * 0.4;
  float sn = smoothstep(snowLine - 260.0, snowLine + 60.0, vWPos.y + (sNoise - 0.5) * 520.0) * (1.0 - smoothstep(0.42, 0.78, slope + (sNoise - 0.5) * 0.25));
  vec3 snowD = mix(texture2D(tSnow, wp / 64.0).rgb, texture2D(tSnow, wp / 430.0 + 0.3).rgb, 0.5) * 2.0;
  col = mix(col, vec3(0.83, 0.88, 0.97) * snowD, sn);
  float bn = (texture2D(tRock, wp / 160.0).r - 0.5) * 7.0;
  float beach = 1.0 - smoothstep(waterLevel + 1.0 + bn + beachLift, waterLevel + 4.5 + bn + beachLift, vWPos.y);
  col = mix(col, sandTint * sandD, beach * step(-9000.0, waterLevel));
  // Broad cool shade breaks up tiling. Dark wet sand follows the irregular shore.
  float shade = smoothstep(0.14, 0.5, sNoise);
  col *= mix(vec3(0.74, 0.81, 0.89), vec3(1.08, 1.06, 1.03), shade);
  // Shallow bands of exposed sandstone on dry slopes.
  float layers = sin(vWPos.y * 0.17 + 5.0 * sNoise);
  col *= 1.0 + dryness * rockMix * (1.0 - sn) * layers * vec3(0.07, 0.13, 0.16)
       * (1.0 - smoothstep(4.0, 16.0, fwidth(vWPos.y)));
  float wet = beach * (1.0 - smoothstep(-0.5, 1.9, vWPos.y - waterLevel - bn * 0.32));
  diffuseColor.rgb *= col * (1.0 - 0.36 * wet);
`).replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n  roughnessFactor = mix(roughnessFactor, 0.29, wet);');
    };
    this.terrainMat = tmat;
    if (quality().terrainHQ) tmat.defines = { TERRAIN_HQ: '' };
    this.terrain = mesh(geo, tmat, root, { cast: false, receive: true });
    this.terrain.name = 'terrain';

    // -------------------------------------------------------------- water
    const wn = lab.tex('water_normal.jpg', { repeat: [220, 220] });
    this.waterMat = new THREE.MeshPhysicalMaterial({ color: 0x2e5f6e, roughness: 0.07, metalness: 0, normalMap: wn, normalScale: new THREE.Vector2(0.45, 0.45), clearcoat: 0.6, clearcoatRoughness: 0.15, envMapIntensity: 1.1 });
    this.water = mesh(new THREE.PlaneGeometry(SIZE * 1.6, SIZE * 1.6).rotateX(-Math.PI / 2), this.waterMat, root, { cast: false });
    this.water.position.set(0, -18, -7000);
    this.waterNormal = wn;
    // Ultra: real-time reflections of terrain, sky and the airplane (screens only; headsets use the standard water)
    this.waterR = null;
    if (quality().water === 'reflect') this.makeReflectiveWater(SIZE);

    // -------------------------------------------------------------- vegetation & villages (instanced)
    const { conGeo, decGeo } = this.treeGeometry(quality().trees > 1.2);
    const treeMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, flatShading: !(quality().trees > 1.2) });
    const nTrees = Math.round(8000 * quality().trees);
    this.conifers = new THREE.InstancedMesh(conGeo, treeMat, nTrees);
    this.broadleaf = new THREE.InstancedMesh(decGeo, treeMat, Math.round(nTrees * 0.6));
    this.conifers.castShadow = this.broadleaf.castShadow = !!quality().treeShadows;
    root.add(this.conifers, this.broadleaf);
    const houseGeo = new THREE.BoxGeometry(1, 1, 1); houseGeo.translate(0, 0.5, 0);
    const roofGeo = new THREE.CylinderGeometry(0, 0.78, 0.6, 4, 1); roofGeo.rotateY(Math.PI / 4); roofGeo.scale(1, 1, 1.4); roofGeo.translate(0, 1.3, 0);
    this.houses = new THREE.InstancedMesh(houseGeo, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85 }), 900);
    this.roofs = new THREE.InstancedMesh(roofGeo, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.75 }), 900);
    root.add(this.houses, this.roofs);
    this.bridge = buildBridge(); this.bridge.visible = false; root.add(this.bridge);
    // city towers (Harbor City / City Lights): glass and concrete with a window grid that lights up at night
    const towerGeo = new THREE.BoxGeometry(1, 1, 1); towerGeo.translate(0, 0.5, 0);
    const towerMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.32, metalness: 0.55 });
    this.towerU = { night: { value: 0 } };
    towerMat.onBeforeCompile = (sh) => {
      sh.uniforms.night = this.towerU.night;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vLot; varying vec3 vTW; varying vec3 vTN;')
        .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvLot = transformed; vTW = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz; vTN = normalize(mat3(modelMatrix * instanceMatrix) * objectNormal);');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vLot; varying vec3 vTW; varying vec3 vTN; uniform float night;\nfloat tHash(vec3 p){ return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }')
        .replace('#include <map_fragment>', `#include <map_fragment>
  float side = 1.0 - step(0.9, abs(vTN.y));
  vec2 wc = vec2((abs(vTN.x) > 0.5 ? vTW.z : vTW.x) / 3.2, vTW.y / 3.6);
  vec2 wf = fract(wc);
  float footprint = max(fwidth(wc.x), fwidth(wc.y));
  float detail = 1.0 - smoothstep(0.32, 1.25, footprint);
  float win = step(0.18, wf.x) * step(wf.x, 0.82) * step(0.22, wf.y) * step(wf.y, 0.8) * side * step(4.0, vTW.y);
  win = mix(0.37 * side, win, detail);
  // Parapet, inset membrane, twin air-handling units and a narrow cornice.
  vec2 roofUV = abs(vLot.xz);
  float edgeDist = max(roofUV.x, roofUV.y);
  float inset = 1.0 - smoothstep(0.438, 0.46, edgeDist);
  float plant = (1.0 - smoothstep(0.085, 0.102, abs(roofUV.x - 0.16))) *
                (1.0 - smoothstep(0.21, 0.23, roofUV.y));
  float cap = smoothstep(0.95, 0.965, vLot.y);
  diffuseColor.rgb *= mix(vec3(0.56 + 0.48 * plant + 0.54 * (1.0 - inset)),
                          vec3(0.72 + 0.28 * smoothstep(0.0, 0.22, vLot.y) + 0.22 * cap), side);
  diffuseColor.rgb *= mix(vec3(1.0), vec3(0.32, 0.42, 0.5), win * 0.8);
  float suite = tHash(floor(vec3(wc, vTW.x * 0.01 + vTW.z * 0.013)));
  float lit = mix(0.42, step(0.52, suite), detail) * win;
  vec3 lamp = mix(vec3(1.0, 0.69, 0.38), vec3(0.6, 0.82, 1.0), mix(0.25, step(0.87, suite), detail));`)
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance += lamp * lit * night * 2.2;')
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n  roughnessFactor = mix(mix(0.86, 0.49, side), 0.12, win);')
        .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n  metalnessFactor *= mix(0.12, 0.78, side);');
    };
    this.towers = new THREE.InstancedMesh(towerGeo, towerMat, 420);
    this.towers.castShadow = false; this.towers.receiveShadow = true;
    root.add(this.towers);

    // -------------------------------------------------------------- airport: runway, taxiway, apron, hangars, windsock
    const ap = new THREE.Group(); ap.position.y = 4; root.add(ap); this.airport = ap;
    const rw = new THREE.PlaneGeometry(30, 1500).rotateX(-Math.PI / 2);
    const ruv = rw.attributes.uv; for (let i = 0; i < ruv.count; i++) ruv.setXY(i, ruv.getX(i) * 30 / 10, ruv.getY(i) * 1500 / 10);
    mesh(rw, M.asphalt, ap, { cast: false }).position.set(0, 2.05, -1800);
    const marks = canvasTexture(256, 4096, (c) => {
      c.clearRect(0, 0, 256, 4096);
      // Bake rubber streaks into the existing decal, keeping markings readable.
      const wear = rand(1729);
      for (const end of [1, -1]) for (let j = 0; j < 380; j++) {
        const x = 128 + (wear() < 0.5 ? -1 : 1) * (12 + wear() * 28);
        const y = (end > 0 ? 0 : 4096) + end * (420 + wear() * 650);
        c.fillStyle = 'rgba(16,19,24,' + (0.03 + wear() * 0.11) + ')';
        c.fillRect(x, y, 0.7 + wear() * 2, end * (35 + wear() * 280));
      }
      c.fillStyle = '#eceee8';
      c.fillRect(6, 0, 5, 4096); c.fillRect(245, 0, 5, 4096);
      for (let y = 330; y < 3760; y += 136) c.fillRect(124, y, 8, 68);
      for (const top of [true, false]) for (let i = 0; i < 8; i++) c.fillRect(22 + i * 27 + (i > 3 ? 12 : 0), top ? 24 : 4096 - 24 - 150, 14, 150);
      c.font = '700 120px system-ui'; c.textAlign = 'center';
      c.save(); c.translate(128, 4096 - 210); c.fillText('09', 0, 0); c.restore();
      c.save(); c.translate(128, 210); c.rotate(Math.PI); c.fillText('27', 0, 0); c.restore();
      for (const y of [700, 3396]) { c.fillRect(40, y, 40, 160); c.fillRect(176, y, 40, 160); }
    }, { srgb: true, anisotropy: 16 }).texture;
    const rm = mesh(new THREE.PlaneGeometry(30, 1500).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: marks, transparent: true, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -2 }), ap, { cast: false });
    rm.position.set(0, 2.07, -1800);
    const tw = new THREE.PlaneGeometry(14, 1300).rotateX(-Math.PI / 2);
    const tuv = tw.attributes.uv; for (let i = 0; i < tuv.count; i++) tuv.setXY(i, tuv.getX(i) * 1.4, tuv.getY(i) * 130);
    mesh(tw, M.asphalt, ap, { cast: false }).position.set(70, 2.04, -1800);
    mesh(new THREE.PlaneGeometry(0.3, 1290).rotateX(-Math.PI / 2), M.paintYellow, ap, { cast: false }).position.set(70, 2.08, -1800);
    const apron = new THREE.PlaneGeometry(130, 240).rotateX(-Math.PI / 2);
    const auv = apron.attributes.uv; for (let i = 0; i < auv.count; i++) auv.setXY(i, auv.getX(i) * 130 / 7.5, auv.getY(i) * 240 / 7.5);
    mesh(apron, M.concrete, ap, { cast: false }).position.set(150, 2.03, -1700);
    for (let i = 0; i < 4; i++) {
      const h = new THREE.Group(); h.position.set(190, 2, -1800 + i * 55); ap.add(h);
      box(h, [32, 11, 40], [0, 5.5, 0], new THREE.MeshStandardMaterial({ color: [0xb9c0c3, 0x8fa3ae, 0xc5c2b8, 0xa8b2b6][i], metalness: 0.5, roughness: 0.45 }));
      const roof = mesh(new THREE.CylinderGeometry(20, 20, 40, 24, 1, false, -0.55, 1.1), new THREE.MeshStandardMaterial({ color: 0x8b969b, metalness: 0.6, roughness: 0.4 }), h);
      roof.rotation.x = Math.PI / 2; roof.position.y = 11 - 20 * Math.cos(0.55) + 0.1;
      box(h, [26, 9, 0.3], [-16.1, 4.5, 0], new THREE.MeshStandardMaterial({ color: 0x2b4458, metalness: 0.5, roughness: 0.45 })).rotation.y = Math.PI / 2;
    }
    // runway edge lights (bright at night, small by day)
    {
      const lg = new THREE.SphereGeometry(0.35, 8, 6), n = 2 * 26;
      this.rwyLights = new THREE.InstancedMesh(lg, new THREE.MeshBasicMaterial({ color: 0xfff1c8, toneMapped: false }), n + 8);
      const d = new THREE.Object3D(); let i = 0;
      for (const sx of [-16, 16]) for (let k = 0; k < 26; k++) { d.position.set(sx, 2.4, -2550 + k * 60); d.updateMatrix(); this.rwyLights.setMatrixAt(i++, d.matrix); }
      for (let k = 0; k < 8; k++) { d.position.set(-14 + k * 4, 2.4, -1048); d.updateMatrix(); this.rwyLights.setMatrixAt(i++, d.matrix); this.rwyLights.setColorAt?.(i - 1, new THREE.Color(0x40ff70)); }
      for (let k = 0; k < n; k++) this.rwyLights.setColorAt(k, new THREE.Color(0xfff1c8));
      ap.add(this.rwyLights);
    }
    // parked light aircraft on the apron
    for (let i = 0; i < 3; i++) { const t = buildTrainer(lab, { interior: false }); t.root.scale.setScalar(1); t.root.position.set(130, 2.03, -1760 + i * 18); t.root.rotation.y = Math.PI / 2; ap.add(t.root); }
    // windsock
    const sock = new THREE.Group(); sock.position.set(-40, 2, -1150); ap.add(sock);
    rod(sock, [0, 0, 0], [0, 7, 0], 0.08, M.paintWhite);
    const cone = mesh(new THREE.CylinderGeometry(0.15, 0.45, 3, 16, 1, true), new THREE.MeshStandardMaterial({ color: 0xff6a1a, roughness: 0.7, side: THREE.DoubleSide }), sock);
    cone.rotation.z = Math.PI / 2; cone.position.set(1.6, 6.8, 0);
    this.sock = cone;

    // -------------------------------------------------------------- clouds (camera-facing sprites)
    const cloudMats = [0, 1, 2, 3, 4, 5].map(k => shadeCloud(new THREE.SpriteMaterial({ map: lab.tex(`skycloud${k}.png`, { srgb: true }), transparent: true, depthWrite: false, fog: true })));
    this.cloudMats = cloudMats;
    this.clouds = new THREE.Group(); root.add(this.clouds);
    this.cirrus = makeCirrus(); root.add(this.cirrus);
    // palm trees for the tropical worlds (placed per region in applyRegion)
    this.palms = new THREE.InstancedMesh(palmGeometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide }), 2600);
    this.palms.castShadow = true; this.palms.receiveShadow = true; this.palms.count = 0; root.add(this.palms);
    // real places streamed from Google Photorealistic 3D Tiles (see realworld.js)
    this.real = new RealWorld(lab, root);
    // photo-scanned boulders, instanced; placed per world once the models arrive
    this.rocks = [];
    loadRocks(quality().anisotropy).then(list => {
      const n = Math.round(700 * Math.max(0.5, quality().trees));
      this.rocks = list.map(({ geo, mat }) => { const m = new THREE.InstancedMesh(geo, mat, n); m.castShadow = true; m.receiveShadow = true; m.count = 0; root.add(m); return m; });
      this.placeRocks(this.region);
    }).catch(e => console.warn('[rocks]', e));
    this.real.onFail = () => { this.lab.ui.toast('Couldn\'t load the real city right now (check your connection). Switching to Harbor City.', 'bad'); this.setRegion('metro'); };
    const cr = rand(77);
    for (let c = 0; c < Math.round(70 * (quality().clouds || 1)); c++) {
      const cx = (cr() - 0.5) * 28000, cz = -7000 + (cr() - 0.5) * 32000;
      const big = 0.6 + cr() * 0.9;
      const n = 4 + Math.floor(cr() * 6);
      for (let k = 0; k < n; k++) {
        const s = new THREE.Sprite(cloudMats[Math.floor(cr() * 6)]);
        const sc = (520 + cr() * 700) * big;
        s.scale.set(sc * 1.25, sc, 1);
        s.userData.base = new THREE.Vector3(cx + (cr() - 0.5) * 1100 * big, (cr() - 0.25) * 160 * big + k * 25, cz + (cr() - 0.5) * 1100 * big);
        s.userData.k = cr();
        this.clouds.add(s);
      }
    }

    // -------------------------------------------------------------- rings for the valley tour
    this.rings = RINGS.map(([x, y, z]) => {
      const r = mesh(new THREE.TorusGeometry(55, 3.2, 12, 64), new THREE.MeshStandardMaterial({ color: 0xf2c46b, emissive: 0xc98a2a, emissiveIntensity: 0.6, roughness: 0.4, metalness: 0.4 }), root, { cast: false });
      r.position.set(x, y, z);
      return r;
    });

    // -------------------------------------------------------------- the airplane + a detailed cockpit
    this.plane = new THREE.Group(); root.add(this.plane);
    this.trainer = buildTrainer(lab, { interior: false });
    this.trainer.root.children.forEach(o => { if (o.material?.map?.isTexture && o.geometry?.type === 'PlaneGeometry') o.visible = false; }); // drop the ground contact shadow
    this.trainer.model.position.y = 0; // model space origin at the fuselage centre line
    this.plane.add(this.trainer.root);
    this.trainer.setSystems([]);
    this.trainer.animate = false;
    this.trainer.spinning = true;
    this.buildCockpit(lab);
    // clearer glazing for flying (the hangar model uses a darker tint)
    const flightGlass = M.cockpitGlass.clone(); flightGlass.opacity = 0.1; flightGlass.color.set(0x9fb8c4);
    this.trainer.skin.traverse(o => { if (o.isMesh && o.material === M.cockpitGlass) o.material = flightGlass; });
    this.eye = new THREE.Vector3(-0.27, 0.64, -0.16);

    // -------------------------------------------------------------- Sky Challenge game (aircraft, courses, trails)
    this.game = new SkyGame(this, lab, root);
    // flight worlds: time of day, weather and rain (worlds.js); Sky Table mixed reality (skytable.js)
    try { this.time = localStorage.getItem('ff-time') || 'auto'; this.weather = localStorage.getItem('ff-weather') || 'fair'; } catch { this.time = 'auto'; this.weather = 'fair'; }
    this.rain = new Rain(root);
    this.skyTable = new SkyTable(this);
    this.timeScale = 1;
    this.modes = new SkyModes(this);
    let ac = 'trainer'; try { ac = localStorage.getItem('ff-sky-aircraft') || 'trainer'; } catch { /* ignore */ }
    this.aircraft = AIRCRAFT[ac] ? ac : 'trainer';
    try { if (localStorage.getItem('ff-sky-open') === 'campaign') { this.campaignOpen = true; localStorage.removeItem('ff-sky-open'); } } catch { /* ignore */ }

    // engine audio (created on first user gesture)
    this.audio = null;
    this.sound = lab.settings?.engine !== false;
    this.post = { ao: false, bloomStrength: 0.3, bloomThreshold: 0.82, bloomRadius: 0.6, vignette: 0.3, saturation: 1.14, contrast: 0.26, split: 0.65, shafts: 0.55 };
    this.ambience = 'flight';
    this.state = this.initialState();
    this.running = false;
    this.applyRegion(this.region);

    // input listeners (keyboard + on-screen pad + throttle)
    addEventListener('keydown', e => {
      if (this.lab?.stationKey !== 'flight' || ['INPUT', 'SELECT'].includes(document.activeElement?.tagName)) return;
      if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();
      this.keys.add(e.code);
      if (e.code === 'Space') this.toggleRun();
      if (e.code === 'KeyC') this.toggleView();
    });
    addEventListener('keyup', e => this.keys.delete(e.code));
    document.querySelectorAll('#touch [data-key]').forEach(b => {
      b.addEventListener('pointerdown', e => { e.preventDefault(); b.setPointerCapture(e.pointerId); this.touch[b.dataset.key] = true; });
      const up = () => (this.touch[b.dataset.key] = false);
      b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up);
    });
    $('throttle').addEventListener('input', e => { this.state.throttle = +e.target.value / 100; $('throttleVal').textContent = e.target.value + '%'; });
    $('region').innerHTML = Object.entries(REGIONS).map(([k, r]) => `<option value="${k}">${r.name}</option>`).join('');
    $('region').addEventListener('change', e => this.setRegion(e.target.value));
    this.game.setAircraft(this.aircraft);
  }

  initialState() {
    return { x: 0, y: 2000 * FT, z: 2600, heading: 90, pitch: 0, bank: 0, speed: 95, vs: 0, throttle: 0.62, hold: 0, ringIndex: 0, stall: false };
  }

  // ------------------------------------------------------------------ cockpit interior
  buildCockpit(lab) {
    const M = materials(lab);
    const cp = this.cockpit = new THREE.Group();
    this.trainer.model.add(cp);
    // textured interior: soft-touch trim, pebbled leather, woven seat fabric, carpet, perforated headliner
    const trim = trimMaterial(), liner = headlinerMaterial(), leather = leatherMaterial();
    const chrome = new THREE.MeshStandardMaterial({ color: 0xd6d9dc, metalness: 1, roughness: 0.18 });
    for (const dir of [-1, 1]) {
      // door card: lower trim, a leather upper with armrest, map pocket, speaker and a chrome pull
      box(cp, [0.03, 0.56, 1.5], [dir * 0.56, -0.09, -0.45], trim);
      mesh(roundedBox(0.035, 0.26, 1.33, 0.012, 2), leather, cp).position.set(dir * 0.556, 0.29, -0.45);
      mesh(roundedBox(0.09, 0.055, 0.82, 0.02, 3), leather, cp).position.set(dir * 0.525, 0.33, -0.42);
      mesh(roundedBox(0.03, 0.13, 0.42, 0.01, 2), trim, cp).position.set(dir * 0.538, -0.16, -0.62);
      const spk = mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.012, 28).rotateZ(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x1b1d20, roughness: 0.55, metalness: 0.3 }), cp); spk.position.set(dir * 0.542, 0.02, -0.95);
      mesh(new THREE.TorusGeometry(0.056, 0.004, 6, 28).rotateY(Math.PI / 2), chrome, cp).position.set(dir * 0.538, 0.02, -0.95);
      const pull = mesh(new THREE.TorusGeometry(0.035, 0.006, 8, 18, Math.PI), chrome, cp); pull.position.set(dir * 0.52, 0.2, -0.3); pull.rotation.set(0, Math.PI / 2, Math.PI / 2);
      // pillars with trim covers
      rod(cp, [dir * 0.5, 0.48, -1.12], [dir * 0.44, 0.99, -0.72], 0.032, trim);       // A-pillar
      rod(cp, [dir * 0.57, 0.44, 0.16], [dir * 0.49, 0.99, 0.16], 0.036, trim);        // door post
      buildSeat(cp, dir * 0.27, M);
      // rudder pedals with grip pads and toe brakes
      for (const s of [-1, 1]) {
        const ped = new THREE.Group(); ped.position.set(dir * 0.27 + s * 0.1, -0.33, -0.98); ped.rotation.x = 0.4; cp.add(ped);
        mesh(roundedBox(0.085, 0.13, 0.025, 0.01, 2), M.steel, ped);
        for (let k = 0; k < 4; k++) box(ped, [0.07, 0.008, 0.006], [0, -0.045 + k * 0.03, 0.014], new THREE.MeshStandardMaterial({ color: 0x151617, roughness: 0.9 }));
        rod(ped, [0, -0.06, -0.01], [0, -0.06, -0.12], 0.008, M.steel);
      }
    }
    box(cp, [1.1, 0.04, 1.4], [0, 0.99, -0.3], liner);   // headliner
    box(cp, [1.1, 0.03, 1.5], [0, -0.36, -0.45], carpetMaterial()); // carpet
    // overhead console: dome light and two switches
    const ovh = mesh(roundedBox(0.2, 0.04, 0.16, 0.015, 2), trim, cp); ovh.position.set(0, 0.96, -0.62);
    mesh(new THREE.SphereGeometry(0.03, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI), new THREE.MeshStandardMaterial({ color: 0xf3efe2, emissive: 0xfff1d0, emissiveIntensity: 0.15, roughness: 0.3 }), cp).position.set(0, 0.94, -0.64);
    for (const sx of [-0.06, 0.06]) box(cp, [0.02, 0.012, 0.03], [sx, 0.937, -0.6], new THREE.MeshStandardMaterial({ color: 0xe1ddd1, roughness: 0.4 }));
    box(cp, [1.06, 0.3, 0.04], [0, -0.2, -1.05], trim); // lower panel
    // instrument panel face with live gauges
    // HD instruments: drawn at twice the resolution on High and Ultra quality
    this.panelScale = settings.quality === 'low' ? 1 : 2;
    this.panelCanvas = canvasTexture(1536 * this.panelScale, 512 * this.panelScale, null, { anisotropy: 16 });
    const face = mesh(new THREE.PlaneGeometry(1.04, 0.347), new THREE.MeshStandardMaterial({ map: this.panelCanvas.texture, roughness: 0.55, metalness: 0.1, emissive: 0xffffff, emissiveMap: this.panelCanvas.texture, emissiveIntensity: 0.12 }), cp, { cast: false });
    face.position.set(0, 0.24, -1.035);
    box(cp, [1.08, 0.37, 0.06], [0, 0.24, -1.07], trim);
    const glare = mesh(roundedBox(1.1, 0.045, 0.16, 0.02, 3), leather, cp); glare.position.set(0, 0.435, -1.03);
    box(cp, [1.06, 0.003, 0.003], [0, 0.43, -0.951], new THREE.MeshStandardMaterial({ color: 0x8c7a62, roughness: 0.8 })); // stitched seam
    // glass over the instruments: catches the sky and the sun
    const glass = mesh(new THREE.PlaneGeometry(1.03, 0.34), new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.04, metalness: 0, transparent: true, opacity: 0.07, clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 2.2, depthWrite: false }), cp, { cast: false });
    glass.position.set(0, 0.24, -1.029);
    // panel screws at the corners of the instrument cluster
    for (const [sx, sy] of [[-0.5, 0.4], [0.5, 0.4], [-0.5, 0.08], [0.5, 0.08]]) cyl(cp, 0.006, 0.006, 0.004, [sx, sy, -1.033], chrome, [Math.PI / 2, 0, 0], 10);
    // One instanced draw for the seven raised metal instrument rims.
    const rims = new THREE.InstancedMesh(new THREE.TorusGeometry(0.068, 0.003, 8, 56),
      new THREE.MeshStandardMaterial({ color: 0x59646c, roughness: 0.31, metalness: 0.79 }), 7);
    const anchors = [[150,128],[390,128],[630,128],[150,382],[390,382],[630,382],[1260,140]];
    anchors.forEach(([px, py], i) => rims.setMatrixAt(i, new THREE.Matrix4().makeTranslation(
      (px / 1536 - 0.5) * 1.04, 0.24 + (0.5 - py / 512) * 0.347, -1.032)));
    cp.add(rims);
    // magnetic compass on the glareshield
    sphere(cp, [0.03, 0.026, 0.03], [0, 0.47, -1.0], new THREE.MeshPhysicalMaterial({ color: 0x223, roughness: 0.1, transmission: 0, clearcoat: 1 }), 14);
    // yokes
    this.yokes = [];
    for (const dir of [-1, 1]) {
      const y = new THREE.Group(); y.position.set(dir * 0.27, 0.1, -0.98); cp.add(y);
      rod(y, [0, 0, 0], [0, 0, 0.2], 0.014, M.steel);
      const hub = new THREE.Group(); hub.position.z = 0.2; y.add(hub);
      buildYoke(hub, M);
      this.yokes.push(y);
    }
    // throttle and mixture
    this.throttleKnob = new THREE.Group(); this.throttleKnob.position.set(0.0, 0.1, -1.0); cp.add(this.throttleKnob);
    rod(this.throttleKnob, [0, 0, 0], [0, 0, 0.1], 0.006, M.steel);
    sphere(this.throttleKnob, [0.022, 0.022, 0.018], [0, 0, 0.11], new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.4 }), 12);
    rod(cp, [0.06, 0.1, -1.0], [0.06, 0.1, -0.93], 0.006, M.steel);
    sphere(cp, [0.02, 0.02, 0.016], [0.06, 0.1, -0.92], new THREE.MeshStandardMaterial({ color: 0xb01c1c, roughness: 0.4 }), 12);
    // a reference string on the windscreen? keep the view clean. Add a small placard instead.
    const plac = canvasTexture(256, 64, c => { c.fillStyle = '#1b1f22'; c.fillRect(0, 0, 256, 64); c.fillStyle = '#e8e2cf'; c.font = '600 20px system-ui'; c.fillText('TEACHING SIMULATOR · NOT FOR', 8, 26); c.fillText('REAL-WORLD FLIGHT PROCEDURES', 8, 52); }).texture;
    mesh(new THREE.PlaneGeometry(0.16, 0.04), new THREE.MeshBasicMaterial({ map: plac }), cp, { cast: false }).position.set(0.32, 0.075, -1.03);
    // ---- interior tub so the outside is only seen through the glazing
    const tub = new THREE.MeshStandardMaterial({ color: 0x3a3f42, roughness: 0.9 });
    box(cp, [1.1, 0.8, 0.04], [0, -0.02, -1.12], tub);
    box(cp, [1.1, 0.12, 0.08], [0, 0.03, -1.07], tub);
    box(cp, [1.12, 1.4, 0.04], [0, 0.3, 1.02], tub);
    for (const dir of [-1, 1]) box(cp, [0.03, 0.6, 0.85], [dir * 0.55, 0.1, 0.62], tub);
    // ---- extra cockpit detail: switch row, breakers, vents, visors, trim wheel, fuel selector, headset
    const swPlate = box(cp, [0.62, 0.05, 0.015], [-0.18, 0.045, -1.03], new THREE.MeshStandardMaterial({ color: 0x1c2024, roughness: 0.6 }));
    swPlate.castShadow = false;
    const legend = canvasTexture(1536, 128, c => {
      c.fillStyle = '#192128'; c.fillRect(0, 0, 1536, 128);
      c.font = 'bold 24px system-ui'; c.textAlign = 'center';
      ['BAT','ALT','AVIONICS','PUMP','BEACON','LAND','TAXI','NAV','STROBE'].forEach((name,i) => {
        const x = (0.04 + i * 0.065) * 1536 / 0.62;
        c.fillStyle = '#f5efdc'; c.fillText(name,x,27);
        c.fillStyle = '#080d10'; c.fillRect(x-38,33,76,89);
        c.fillStyle = '#657078'; c.fillRect(x-38,120,76,3);
      });
    }, { srgb: true, anisotropy: 8 }).texture;
    const plate = mesh(new THREE.PlaneGeometry(0.62,0.05),
      new THREE.MeshStandardMaterial({ map: legend, emissiveMap: legend, emissive: 0xffffff, emissiveIntensity: 0.34 }), cp, { cast: false });
    plate.position.set(-0.18,0.045,-1.021);
    const rocker = roundedBox(0.022,0.027,0.018,0.003,2);
    const ivory = new THREE.MeshStandardMaterial({ color: 0xe1ddd1, roughness: 0.42 });
    for (let i = 0; i < 9; i++) {
      const sw = mesh(rocker, i < 2 ? M.red : ivory, cp, { cast: false });
      sw.position.set(-0.45 + i * 0.065,0.04,-1.016);
      sw.rotation.x = i === 3 || i === 5 || i === 6 ? -0.35 : 0.35;
    }
    const cb = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.008, 0.008, 0.012, 10).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x2a2d30, metalness: 0.5, roughness: 0.4 }), 24);
    const cbd = new THREE.Object3D();
    for (let i = 0; i < 24; i++) { cbd.position.set(0.3 + (i % 8) * 0.026, 0.03 + Math.floor(i / 8) * 0.026, -1.022); cbd.updateMatrix(); cb.setMatrixAt(i, cbd.matrix); }
    cp.add(cb);
    for (const dir of [-1, 1]) {
      const visor = new THREE.Group(); visor.position.set(dir * 0.27, 0.95, -0.78); visor.rotation.x = 0.35; cp.add(visor);
      box(visor, [0.36, 0.14, 0.01], [0, -0.07, 0], new THREE.MeshStandardMaterial({ color: 0x1d2a33, roughness: 0.3, transparent: true, opacity: 0.85 }));
      sphere(cp, [0.025, 0.025, 0.025], [dir * 0.45, 0.93, -0.55], M.steel, 12); // eyeball vents
      box(cp, [0.03, 0.02, 0.1], [dir * 0.55, 0.12, -0.2], M.steel); // door handle
    }
    cyl(cp, 0.06, 0.06, 0.02, [0, -0.05, -0.62], new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.7 }), [0, 0, Math.PI / 2], 24); // trim wheel
    const fuelSel = new THREE.Group(); fuelSel.position.set(0, -0.32, -0.5); cp.add(fuelSel);
    cyl(fuelSel, 0.06, 0.06, 0.01, [0, 0, 0], new THREE.MeshStandardMaterial({ color: 0xc9c3b0, roughness: 0.6 }), null, 24);
    box(fuelSel, [0.02, 0.025, 0.1], [0, 0.015, 0], M.red);
    const hs = new THREE.Group(); hs.position.set(0.53, 0.55, 0.05); cp.add(hs); // spare headset on the door post
    mesh(new THREE.TorusGeometry(0.08, 0.01, 8, 24, Math.PI), M.plastic, hs).rotation.y = Math.PI / 2;
    for (const z of [-0.08, 0.08]) sphere(hs, [0.02, 0.045, 0.04], [0, -0.01, z], new THREE.MeshStandardMaterial({ color: 0x25292c, roughness: 0.6 }), 12);
    // gloved hands on the pilot's yoke (hidden in VR, where you see your own controllers)
    const glove = new THREE.MeshStandardMaterial({ color: 0x8a5a2e, roughness: 0.62, metalness: 0.02 });
    const sleeve = new THREE.MeshStandardMaterial({ color: 0x2b3640, roughness: 0.85 });
    this.hands = [];
    const hub = this.yokes[0].children[1];
    for (const s of [-1, 1]) {
      const h = new THREE.Group(); h.position.set(s * 0.135, 0.085, 0); hub.add(h); this.hands.push(h);
      mesh(roundedBox(0.03, 0.085, 0.05, 0.014, 2), glove, h).position.set(s * 0.028, 0, 0.012); // palm/back
      for (let f = 0; f < 4; f++) { const fg = mesh(new THREE.CapsuleGeometry(0.0095, 0.03, 3, 8), glove, h); fg.rotation.z = Math.PI / 2; fg.position.set(-s * 0.002, 0.03 - f * 0.02, -0.026); }
      const th = mesh(new THREE.CapsuleGeometry(0.01, 0.035, 3, 8), glove, h); th.position.set(-s * 0.012, 0.05, 0.012); th.rotation.set(0.5, 0, s * 0.9);
      const cuff = mesh(new THREE.CylinderGeometry(0.03, 0.028, 0.05, 14), glove, h); cuff.position.set(s * 0.035, -0.045, 0.04); cuff.rotation.x = 0.9;
    }
    this.cockpit.visible = false;
  }

  drawPanel() {
    const c = this.panelCanvas.ctx, s = this.state;
    const W = 1536, H = 512, k = this.panelScale || 1;
    c.setTransform(k, 0, 0, k, 0, 0);
    // crinkle-finish panel paint, prepared once
    if (!this.panelBg) {
      const bg = document.createElement('canvas'); bg.width = W * k; bg.height = H * k;
      const b = bg.getContext('2d'); b.scale(k, k);
      const g = b.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#2c3134'); g.addColorStop(1, '#1f2326');
      b.fillStyle = g; b.fillRect(0, 0, W, H);
      for (let i = 0; i < 9000; i++) { const v = Math.random(); b.fillStyle = v > 0.5 ? `rgba(255,255,255,${0.018 + v * 0.02})` : `rgba(0,0,0,${0.05 + v * 0.06})`; b.fillRect(Math.random() * W, Math.random() * H, 1 + Math.random() * 2, 1 + Math.random() * 2); }
      const vg = b.createRadialGradient(W / 2, H / 2, H * 0.2, W / 2, H / 2, W * 0.6); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,.35)');
      b.fillStyle = vg; b.fillRect(0, 0, W, H);
      this.panelBg = bg;
    }
    c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(this.panelBg, 0, 0); c.restore();
    const R = 92;
    const bezel = (x, y) => {
      // machined bezel with a metallic sheen, a recessed dial and four mounting screws
      const g = c.createLinearGradient(x - R, y - R, x + R, y + R); g.addColorStop(0, '#4a5156'); g.addColorStop(0.5, '#15191c'); g.addColorStop(1, '#3a4045');
      c.fillStyle = g; c.beginPath(); c.arc(x, y, R + 12, 0, 7); c.fill();
      c.fillStyle = '#0b0d0f'; c.beginPath(); c.arc(x, y, R + 3, 0, 7); c.fill();
      const d = c.createRadialGradient(x, y - R * 0.3, R * 0.1, x, y, R); d.addColorStop(0, '#1a1f23'); d.addColorStop(1, '#0e1114');
      c.fillStyle = d; c.beginPath(); c.arc(x, y, R, 0, 7); c.fill();
      for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        const sx = x + dx * (R + 4), sy = y + dy * (R + 4);
        const sg = c.createRadialGradient(sx - 1.5, sy - 1.5, 0.5, sx, sy, 5.5); sg.addColorStop(0, '#9aa2a8'); sg.addColorStop(1, '#2c3135');
        c.fillStyle = sg; c.beginPath(); c.arc(sx, sy, 5.5, 0, 7); c.fill();
        c.strokeStyle = '#1a1d20'; c.lineWidth = 1.2; c.beginPath(); c.moveTo(sx - 3.5, sy); c.lineTo(sx + 3.5, sy); c.stroke();
      }
    };
    const glassAt = [];
    const ticks = (x, y, a0, a1, n, major, labels, r0 = R - 4) => {
      for (let i = 0; i <= n; i++) {
        const a = a0 + (a1 - a0) * i / n, maj = i % major === 0;
        c.strokeStyle = '#e9e8de'; c.lineWidth = maj ? 3 : 1.5;
        c.beginPath(); c.moveTo(x + Math.sin(a) * r0, y - Math.cos(a) * r0); c.lineTo(x + Math.sin(a) * (r0 - (maj ? 14 : 8)), y - Math.cos(a) * (r0 - (maj ? 14 : 8))); c.stroke();
        if (maj && labels) { c.fillStyle = '#e9e8de'; c.font = '600 17px system-ui'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(labels(i / n), x + Math.sin(a) * (r0 - 32), y - Math.cos(a) * (r0 - 32)); }
      }
    };
    const needle = (x, y, a, len, w = 5, col = '#f1efe6') => { c.save(); c.translate(x, y); c.rotate(a); c.fillStyle = col; c.beginPath(); c.moveTo(-w, 10); c.lineTo(0, -len); c.lineTo(w, 10); c.closePath(); c.fill(); c.restore(); c.fillStyle = '#2b2f33'; c.beginPath(); c.arc(x, y, 8, 0, 7); c.fill(); };
    const label = (x, y, t) => { c.fillStyle = '#c9c9bd'; c.font = '600 13px system-ui'; c.textAlign = 'center'; c.textBaseline = 'alphabetic'; c.fillText(t, x, y); };
    const cols = [150, 390, 630], rows = [128, 382];
    // 1 airspeed
    let [x, y] = [cols[0], rows[0]];
    bezel(x, y); glassAt.push([x, y]);
    const asA = v => -2.6 + THREE.MathUtils.clamp(v, 0, 180) / 180 * 5.2;
    c.lineWidth = 9;
    for (const [v0, v1, col] of [[48, 85, '#2f9b4d'], [85, 128, '#2f9b4d'], [128, 160, '#e3c13a']]) { c.strokeStyle = col; c.beginPath(); c.arc(x, y, R - 8, asA(v0) - Math.PI / 2, asA(v1) - Math.PI / 2); c.stroke(); }
    c.strokeStyle = '#d23a2a'; c.lineWidth = 5; c.beginPath(); c.moveTo(x + Math.sin(asA(160)) * (R - 2), y - Math.cos(asA(160)) * (R - 2)); c.lineTo(x + Math.sin(asA(160)) * (R - 20), y - Math.cos(asA(160)) * (R - 20)); c.stroke();
    ticks(x, y, asA(0), asA(180), 36, 4, t => Math.round(t * 180 / 20) * 20 || '');
    label(x, y + 23, 'AIRSPEED'); label(x, y + 38, 'KT');
    needle(x, y, asA(s.speed), 74);
    // 2 attitude
    [x, y] = [cols[1], rows[0]];
    bezel(x, y); glassAt.push([x, y]);
    c.save(); c.beginPath(); c.arc(x, y, R - 2, 0, 7); c.clip();
    c.translate(x, y); c.rotate(-s.bank * Math.PI / 180);
    const py = s.pitch * 3.2;
    c.fillStyle = '#3f86c4'; c.fillRect(-200, -260 + py, 400, 260);
    c.fillStyle = '#8a5a2b'; c.fillRect(-200, py, 400, 260);
    c.strokeStyle = '#fff'; c.lineWidth = 2.5; c.beginPath(); c.moveTo(-200, py); c.lineTo(200, py); c.stroke();
    for (let p = -20; p <= 20; p += 5) { if (!p) continue; const yy = py - p * 3.2; c.lineWidth = 1.6; c.beginPath(); c.moveTo(p % 10 ? -12 : -26, yy); c.lineTo(p % 10 ? 12 : 26, yy); c.stroke(); }
    c.restore();
    // bank scale + pointer
    for (const b of [-60, -30, -20, -10, 0, 10, 20, 30, 60]) { const a = b * Math.PI / 180; c.strokeStyle = '#fff'; c.lineWidth = b % 30 ? 2 : 3; c.beginPath(); c.moveTo(x + Math.sin(a) * (R - 4), y - Math.cos(a) * (R - 4)); c.lineTo(x + Math.sin(a) * (R - (b % 30 ? 12 : 18)), y - Math.cos(a) * (R - (b % 30 ? 12 : 18))); c.stroke(); }
    c.save(); c.translate(x, y); c.rotate(-s.bank * Math.PI / 180); c.fillStyle = '#f0a020'; c.beginPath(); c.moveTo(0, -R + 6); c.lineTo(-7, -R + 18); c.lineTo(7, -R + 18); c.fill(); c.restore();
    c.strokeStyle = '#f0a020'; c.lineWidth = 5; c.beginPath(); c.moveTo(x - 52, y); c.lineTo(x - 18, y); c.lineTo(x, y + 10); c.lineTo(x + 18, y); c.lineTo(x + 52, y); c.stroke();
    c.fillStyle = '#f0a020'; c.beginPath(); c.arc(x, y, 4, 0, 7); c.fill();
    // 3 altimeter
    [x, y] = [cols[2], rows[0]];
    bezel(x, y); glassAt.push([x, y]);
    ticks(x, y, 0, Math.PI * 2 - 0.0001, 50, 5, t => (Math.round(t * 10) % 10));
    c.fillStyle = '#0a0c0d'; c.fillRect(x + 22, y - 9, 46, 18); c.fillStyle = '#e9e8de'; c.font = '600 13px ui-monospace,monospace'; c.textAlign = 'center'; c.fillText('29.92', x + 45, y + 5);
    label(x, y + 31, 'ALT FT');
    const altFt = s.y / FT;
    needle(x, y, (altFt % 10000) / 10000 * Math.PI * 2, 46, 7, '#d8d7cc');
    needle(x, y, (altFt % 1000) / 1000 * Math.PI * 2, 78, 4);
    // 4 turn coordinator
    [x, y] = [cols[0], rows[1]];
    bezel(x, y); glassAt.push([x, y]);
    label(x, y - 46, 'TURN COORDINATOR'); label(x, y + 70, '2 MIN · GAME');
    for (const a of [-0.32, 0.32]) { c.strokeStyle = '#fff'; c.lineWidth = 4; c.beginPath(); c.moveTo(x + Math.cos(a) * 70 * Math.sign(a), y + Math.abs(Math.sin(a)) * 70); c.lineTo(x + Math.cos(a) * 86 * Math.sign(a), y + Math.abs(Math.sin(a)) * 86); c.stroke(); }
    const rate = s.turnRate || 0;
    c.save(); c.translate(x, y); c.rotate(THREE.MathUtils.clamp(rate / 3, -1.4, 1.4) * 0.32); c.strokeStyle = '#fff'; c.lineWidth = 6; c.beginPath(); c.moveTo(-62, 0); c.lineTo(62, 0); c.stroke(); c.beginPath(); c.arc(0, 0, 9, 0, 7); c.fillStyle = '#fff'; c.fill(); c.lineWidth = 4; c.beginPath(); c.moveTo(0, -4); c.lineTo(0, -22); c.stroke(); c.restore();
    c.fillStyle = '#0b0d0e'; c.beginPath(); c.roundRect(x - 40, y + 26, 80, 22, 11); c.fill();
    c.fillStyle = '#111'; c.strokeStyle = '#ddd'; c.lineWidth = 1.5; c.beginPath(); c.arc(x, y + 37, 9, 0, 7); c.fill(); c.stroke();
    // 5 heading indicator
    [x, y] = [cols[1], rows[1]];
    bezel(x, y); glassAt.push([x, y]);
    c.save(); c.translate(x, y); c.rotate(-s.heading * Math.PI / 180);
    for (let h = 0; h < 360; h += 5) { c.save(); c.rotate(h * Math.PI / 180); c.strokeStyle = '#eee'; c.lineWidth = h % 10 ? 1.5 : 2.5; c.beginPath(); c.moveTo(0, -R + 6); c.lineTo(0, -R + (h % 10 ? 14 : 20)); c.stroke(); if (h % 30 === 0) { c.fillStyle = '#eee'; c.font = '700 19px system-ui'; c.textAlign = 'center'; c.fillText({ 0: 'N', 90: 'E', 180: 'S', 270: 'W' }[h] || String(h / 10), 0, -R + 40); } c.restore(); }
    c.restore();
    c.strokeStyle = '#f0a020'; c.lineWidth = 3; c.beginPath(); c.moveTo(x, y - 30); c.lineTo(x, y + 26); c.moveTo(x - 24, y - 6); c.lineTo(x + 24, y - 6); c.moveTo(x - 10, y + 22); c.lineTo(x + 10, y + 22); c.stroke();
    c.fillStyle = '#f0a020'; c.beginPath(); c.moveTo(x, y - R + 2); c.lineTo(x - 7, y - R - 10); c.lineTo(x + 7, y - R - 10); c.fill();
    // 6 VSI
    [x, y] = [cols[2], rows[1]];
    bezel(x, y); glassAt.push([x, y]);
    const vsA = v => -Math.PI / 2 + THREE.MathUtils.clamp(v / 2000, -1, 1) * 2.6;
    ticks(x, y, vsA(-2000), vsA(2000), 40, 5, t => Math.abs(Math.round((t - 0.5) * 40)));
    label(x + 23, y + 5, 'VSI'); label(x, y + 23, '×100 FPM');
    c.fillStyle = '#e9e8de'; c.font = '600 12px system-ui'; c.fillText('UP', x - 40, y - 26); c.fillText('DN', x - 40, y + 34);
    needle(x, y, vsA(s.vs) + Math.PI / 2 - Math.PI / 2, 76);
    // right side: radio stack + engine gauges
    c.fillStyle = '#0d1012'; c.fillRect(820, 40, 330, 430);
    const radio = ['COM1   118.000', 'NAV1    110.50', 'XPDR  1200 ALT', 'PWR ' + Math.round(s.throttle * 100) + '%  RUD ' + Math.round((this.inp?.yaw || 0) * 100)];
    radio.forEach((line,i) => {
      const y = 52 + i * 104;
      c.fillStyle = '#323b43'; c.fillRect(832,y,306,92);
      c.fillStyle = '#061616'; c.fillRect(840,y+9,232,52);
      c.fillStyle = i === 3 ? '#ffd484' : '#84f6cd'; c.font = 'bold 23px monospace'; c.textAlign = 'left';
      c.fillText(line,848,y+43,216);
      for (let j=0;j<6;j++) {
        c.fillStyle = '#12171c'; c.fillRect(842+j*39,y+66,33,21);
        c.fillStyle = '#dae3e7'; c.font = 'bold 13px monospace';
        c.fillText(['SEL','ACT','STB','SET','VOL','ID'][j],846+j*39,y+81);
      }
      const knob = c.createRadialGradient(1100,y+34,3,1104,y+41,30);
      knob.addColorStop(0,'#677681'); knob.addColorStop(0.68,'#1a2026'); knob.addColorStop(0.82,'#89959a'); knob.addColorStop(1,'#090e11');
      c.fillStyle = knob; c.beginPath(); c.arc(1104,y+41,30,0,7); c.fill();
      c.fillStyle = '#fff2c4'; c.fillRect(1102,y+23,4,12);
    });
    // tach + fuel
    const tx = 1260, ty = 140;
    bezel(tx, ty); glassAt.push([tx, ty]);
    const rpm = 900 + s.throttle * 1800 + s.speed * 3;
    ticks(tx, ty, -2.3, 2.3, 35, 5, t => Math.round(t * 35));
    label(tx, ty + 40, 'RPM ×100'); needle(tx, ty, -2.3 + THREE.MathUtils.clamp(rpm / 3500, 0, 1) * 4.6, 74);
    c.fillStyle = '#121619'; c.fillRect(1180, 270, 300, 200);
    for (let i = 0; i < 4; i++) { const v = [0.72, 0.7, 0.55, 0.62][i]; c.fillStyle = '#e9e8de'; c.font = '600 14px system-ui'; c.textAlign = 'left'; c.fillText(['FUEL L', 'FUEL R', 'OIL T', 'OIL P'][i], 1192, 300 + i * 46); c.fillStyle = '#2b3135'; c.fillRect(1270, 288 + i * 46, 190, 14); c.fillStyle = '#4fbf6e'; c.fillRect(1270, 288 + i * 46, 190 * v, 14); }
    c.fillStyle = '#7f8a8f'; c.font = '600 13px system-ui'; c.textAlign = 'center';
    c.fillText('FIRST FLIGHT · CONCEPTUAL TEACHING PANEL · GAME VALUES, NOT AIRCRAFT DATA', W / 2, H - 12);
    if (s.stall) { c.fillStyle = '#d23a2a'; c.fillRect(840, 8, 280, 26); c.fillStyle = '#fff'; c.font = '700 18px system-ui'; c.fillText('STALL WARNING', 980, 27); }
    // instrument glass: a soft reflection across each dial
    for (const [gx, gy] of glassAt) {
      c.save(); c.beginPath(); c.arc(gx, gy, R, 0, 7); c.clip();
      const gl = c.createLinearGradient(gx - R, gy - R, gx + R * 0.2, gy + R * 0.4);
      gl.addColorStop(0, 'rgba(255,255,255,.16)'); gl.addColorStop(0.45, 'rgba(255,255,255,.04)'); gl.addColorStop(0.46, 'rgba(255,255,255,0)');
      c.fillStyle = gl; c.fillRect(gx - R, gy - R, R * 2, R * 2);
      c.restore();
    }
    c.setTransform(1, 0, 0, 1, 0, 0);
    this.panelCanvas.texture.needsUpdate = true;
  }

  // ------------------------------------------------------------------ region switching
  setRegion(key) {
    if (!REGIONS[key]) return;
    this.region = key;
    try { localStorage.setItem('flight-world', key); } catch { /* ignore */ }
    this.applyRegion(key);
    this.lab && this.applyAtmosphere();
    this.resetFlight(false);
  }

  /** Scatter the boulders: outcrops on slopes, a few in meadows, none on beaches, water, runways or real cities. */
  placeRocks(key) {
    if (!this.rocks?.length) return;
    const c = REGIONS[key], r = rand(777), o = new THREE.Object3D(), tint = new THREE.Color().setRGB(...c.rock).multiplyScalar(0.85);
    const counts = this.rocks.map(() => 0), max = this.rocks[0].instanceMatrix.count;
    if (!c.real) for (let tries = 0; tries < max * 12 && counts.some(v => v < max); tries++) {
      const x = -11000 + r() * 22000, z = -20000 + r() * 26000;
      if (Math.abs(x) < 450 && z > -4300 && z < 2500) continue;
      const h = this.height(x, z, key); if (h < c.water + 4 + (c.beach ? 6 : 0) || h > c.snow - 40) continue;
      const slope = Math.abs(this.height(x + 20, z, key) - h) + Math.abs(this.height(x, z + 20, key) - h);
      if (slope < 3 && r() > 0.12) continue; // mostly on slopes and hillsides
      const k = Math.floor(r() * this.rocks.length); if (counts[k] >= max) continue;
      const big = slope > 10 ? 16 + r() * 34 : 6 + r() * 12;
      // outcrops: a few rocks huddled together
      const ox = x + (r() - 0.5) * big * 1.6, oz = z + (r() - 0.5) * big * 1.6;
      o.position.set(ox, this.height(ox, oz, key) - big * 0.1, oz); o.rotation.set((r() - 0.5) * 0.3, r() * 6.28, (r() - 0.5) * 0.3); o.scale.set(big, big * (0.55 + r() * 0.5), big * (0.8 + r() * 0.4)); o.updateMatrix();
      const m = this.rocks[k]; m.setMatrixAt(counts[k], o.matrix); m.setColorAt(counts[k], tint.clone().multiplyScalar(0.85 + r() * 0.3)); counts[k]++;
    }
    this.rocks.forEach((m, i) => { m.count = counts[i]; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; m.computeBoundingSphere(); m.visible = counts[i] > 0; });
  }

  applyRegion(key) {
    const c = REGIONS[key];
    if (this.bridge) this.bridge.visible = !!c.bridge;
    const pos = this.terrain.geometry.attributes.position, col = this.terrain.geometry.attributes.color;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i), h = c.real ? -400 : this.height(x, z, key);
      pos.setY(i, h);
      const v = 0.86 + noise2(x * 0.0021, z * 0.0021) * 0.14;
      col.setXYZ(i, v, v, v);
    }
    pos.needsUpdate = col.needsUpdate = true;
    this.terrain.geometry.computeVertexNormals();
    this.terrain.geometry.computeBoundingSphere();
    const U = this.terrainUniforms;
    U.grassTint.value.setRGB(...c.grass); U.rockTint.value.setRGB(...c.rock); U.sandTint.value.setRGB(...c.sand);
    U.beachLift.value = c.beach ? 5 : 0; U.snowLine.value = c.snow; U.waterLevel.value = c.water; U.dryness.value = c.dry || 0; U.fieldAmount.value = c.fields ?? 0.9;
    this.water.visible = c.water > -9000;
    this.water.position.y = c.water;
    this.waterMat.color.set(c.waterColor);
    if (this.waterR) { this.waterR.position.y = c.water; this.waterR.material.uniforms.waterColor.value.set(c.waterColor).multiplyScalar(1.05); }
    // trees
    const r = rand(1234), d = new THREE.Object3D();
    const place = (inst, count, broad) => {
      let n = 0, tries = 0;
      while (n < count && tries < count * 8) {
        tries++;
        const x = (r() - 0.5) * 26000, z = -7000 + (r() - 0.5) * 30000;
        if (Math.abs(x) < 320 && z > -4300 && z < 2500) continue;
        const h = this.height(x, z, key);
        if (h < c.water + 4 || h > Math.min(Math.max(c.snow - 250, 380), key === 'canyon' ? 900 : 1500)) continue;
        const sl = Math.abs(this.height(x + 30, z, key) - h) + Math.abs(this.height(x, z + 30, key) - h);
        if (sl > 22) continue;
        if (r() > c.trees * (broad ? 0.6 : 1)) continue;
        // clump: place several trees around this point
        const clump = quality().trees > 1.2 ? 11 : 6, spread = quality().trees > 1.2 ? 190 : 140;
        for (let k = 0; k < clump && n < count; k++) {
          const tx = x + (r() - 0.5) * spread, tz = z + (r() - 0.5) * spread, th = this.height(tx, tz, key);
          if (th < c.water + 3) continue;
          const s = (broad ? 9 : 11) + r() * 10;
          d.position.set(tx, th - 0.5, tz); d.rotation.set(0, r() * 6.28, 0); d.scale.set(s * (0.8 + r() * 0.3), s * (broad ? 1 : 1.6 + r() * 0.6), s * (0.8 + r() * 0.3));
          d.updateMatrix(); inst.setMatrixAt(n, d.matrix);
          inst.setColorAt(n, new THREE.Color().setHSL(0.24 + r() * 0.1, 0.3 + r() * 0.18, (broad ? 0.36 : 0.3) + r() * 0.16));
          n++;
        }
      }
      for (let i = n; i < count; i++) { d.position.set(0, -9999, 0); d.scale.setScalar(0.001); d.updateMatrix(); inst.setMatrixAt(i, d.matrix); }
      inst.instanceMatrix.needsUpdate = true; if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
      inst.computeBoundingSphere();
    };
    place(this.conifers, this.conifers.count, false);
    place(this.broadleaf, this.broadleaf.count, true);
    // villages near the valley floor
    const vr = rand(99);
    let hn = 0;
    const towns = c.city ? (c.cityBlocks || CITY).map(([x, z]) => [x * 0.9 - 600, z + 900]) : key === 'islands' || key === 'volcano' ? [[400, -400], [-2600, -6800], [2900, -9500]] : [[1500, -5200], [-1400, -9000], [700, 900], [-900, -13500]];
    // downtown towers for the city regions
    {
      const occupied = new Set(), tr = rand(4242); let tn = 0;
      if (c.city) for (const [cx, cz, rad, top] of (c.cityBlocks || CITY)) {
        for (let k = 0; k < 180 && tn < this.towers.count; k++) {
          const a = tr() * 6.28, rr = Math.sqrt(tr()) * rad;
          const x = Math.round((cx + Math.cos(a) * rr) / 38) * 38, z = Math.round((cz + Math.sin(a) * rr) / 38) * 38, h0 = this.height(x, z, key);
          if (h0 < c.water + 2 || (Math.abs(x) < 320 && z > -4300 && z < 2500)) continue;
          const lot = x + ',' + z;
          if (occupied.has(lot)) continue;
          occupied.add(lot);
          const core = 1 - rr / rad, hh = 18 + Math.pow(tr(), 2.2) * top * (0.35 + core * 0.9);
          const w = 16 + tr() * 14;
          d.position.set(x, h0 - 1, z); d.rotation.set(0, 0, 0); d.scale.set(w, hh, w * (0.7 + tr() * 0.5)); d.updateMatrix();
          this.towers.setMatrixAt(tn, d.matrix);
          this.towers.setColorAt(tn, c.neon ? new THREE.Color().setHSL([0.95, 0.5, 0.13, 0.78, 0.0][Math.floor(tr() * 5)], 0.35 + tr() * 0.25, 0.62 + tr() * 0.2) : new THREE.Color().setHSL(0.55 + tr() * 0.08, 0.08 + tr() * 0.1, 0.42 + tr() * 0.3));
          tn++;
        }
      }
      for (let i = tn; i < this.towers.count; i++) { d.position.set(0, -9999, 0); d.scale.setScalar(0.001); d.updateMatrix(); this.towers.setMatrixAt(i, d.matrix); }
      this.towers.instanceMatrix.needsUpdate = true; if (this.towers.instanceColor) this.towers.instanceColor.needsUpdate = true;
      this.towers.computeBoundingSphere();
    }
    const wallCols = [0xe9e2d3, 0xd8cbb4, 0xf2efe8, 0xc9b9a0], roofCols = key === 'canyon' || key === 'desert' ? [0xa0573a, 0xb8754e] : key === 'arctic' ? [0x8a2e2a, 0x2e4a6a, 0x3d3d3d] : [0x7a3b2e, 0x4b4f55, 0x8a4a2f, 0x5b3a2a];
    for (const [tx, tz] of towns) {
      for (let k = 0; k < 200 && hn < this.houses.count; k++) {
        const a = vr() * 6.28, rr = Math.sqrt(vr()) * 450;
        const x = tx + Math.cos(a) * rr, z = tz + Math.sin(a) * rr, h = this.height(x, z, key);
        if (h < c.water + 3 || Math.abs(this.height(x + 15, z, key) - h) > 6 || (Math.abs(x) < 300 && z > -4300 && z < 2500)) continue;
        const w = 8 + vr() * 8, dd = 10 + vr() * 10, hh = 5 + vr() * 4;
        d.position.set(x, h - 0.3, z); d.rotation.set(0, Math.round(vr() * 4) * Math.PI / 2 + (vr() - 0.5) * 0.2, 0); d.scale.set(w, hh, dd); d.updateMatrix();
        this.houses.setMatrixAt(hn, d.matrix); this.houses.setColorAt(hn, new THREE.Color(wallCols[Math.floor(vr() * 4)]));
        d.scale.set(w * 1.05, hh * 0.9, dd * 0.75); d.updateMatrix();
        this.roofs.setMatrixAt(hn, d.matrix); this.roofs.setColorAt(hn, new THREE.Color(roofCols[Math.floor(vr() * roofCols.length)]));
        hn++;
      }
    }
    for (let i = hn; i < this.houses.count; i++) { d.position.set(0, -9999, 0); d.scale.setScalar(0.001); d.updateMatrix(); this.houses.setMatrixAt(i, d.matrix); this.roofs.setMatrixAt(i, d.matrix); }
    for (const m of [this.houses, this.roofs]) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; m.computeBoundingSphere(); }
    // palms: along the beach, down the boulevards and on the keys
    {
      const pr = rand(4242), o = new THREE.Object3D(); let pn = 0;
      const plant = (x, z) => { if (pn >= 2600) return; const h = this.height(x, z, key); if (h < 0.5 || (Math.abs(x) < 120 && z > -3000 && z < 1500)) return; o.position.set(x, h - 0.3, z); o.rotation.set(0, pr() * 6.28, (pr() - 0.5) * 0.12); o.scale.setScalar(1.1 + pr() * 0.7); o.updateMatrix(); this.palms.setMatrixAt(pn++, o.matrix); };
      if (c.palms) {
        for (let z = -17000; z < 3000; z += 38 + pr() * 30) { plant(2050 + pr() * 120, z); if (pr() < 0.5) plant(1880 + pr() * 90, z + 10); }
        for (const [cx, cz, rad] of c.cityBlocks || []) for (let k = 0; k < 220; k++) { const a = pr() * 6.28, rr = Math.sqrt(pr()) * rad * 1.2; plant(cx + Math.cos(a) * rr, cz + Math.sin(a) * rr); }
        for (const [ix, iz, r] of [[5200, -8000, 650], [6600, -12000, 500], [4300, -14600, 420], [7400, -5200, 380]]) for (let k = 0; k < 120; k++) { const a = pr() * 6.28, rr = Math.sqrt(pr()) * r * 0.8; plant(ix + Math.cos(a) * rr, iz + Math.sin(a) * rr); }
        for (let k = 0; k < 500; k++) plant(-6000 + pr() * 7600, -16000 + pr() * 18500);
      }
      this.palms.count = pn; this.palms.instanceMatrix.needsUpdate = true; this.palms.computeBoundingSphere(); this.palms.visible = pn > 0;
    }
    this.placeRocks(key);
    // real places: the photo city replaces the made-up ground, trees, towns and airport
    for (const o of [this.terrain, this.conifers, this.broadleaf, this.houses, this.roofs, this.towers, this.palms, this.airport]) if (o) o.visible = !c.real && (o !== this.palms || this.palms.count > 0);
    if (this.real) { if (c.real) this.real.enable(c.real); else this.real.disable(); }
    // clouds
    this.clouds.children.forEach(s => {
      const b = s.userData.base;
      s.visible = s.userData.k < c.clouds;
      s.position.set(b.x, c.cloudBase + b.y, b.z);
    });
    const lowSun = c.el < 20 && !c.night;
    this.cloudMats.forEach(m => { const u = m.userData.cloud; if (!u) return; u.rim.value = lowSun ? 0.55 : 0.12; u.belly.setRGB(...(c.night ? [0.5, 0.55, 0.66] : lowSun ? [0.6, 0.56, 0.62] : [0.68, 0.72, 0.8])); });
    this.cloudMats.forEach(m => m.color.set(key === 'twilight' || key === 'metro' ? 0xd9a898 : key === 'highlands' || key === 'arctic' ? 0xc9cfd3 : key === 'night' ? 0x3a4256 : 0xffffff).multiplyScalar(key === 'twilight' || key === 'night' ? 1.0 : 1.18));
    // rings sit above the local terrain
    this.rings.forEach((ring, i) => { const [x, y, z] = RINGS[i]; ring.position.set(x, Math.max(y, this.height(x, z, key) + 180), z); });
    if ($('region')) $('region').value = key;
  }

  /** The location with the chosen time of day and weather. */
  cond() { return conditions(REGIONS[this.region], this.time, this.weather); }
  setSky(time, weather) {
    if (time) this.time = time; if (weather) this.weather = weather;
    try { localStorage.setItem('ff-time', this.time); localStorage.setItem('ff-weather', this.weather); } catch { /* storage blocked */ }
    return this.applyAtmosphere();
  }

  async applyAtmosphere() {
    const c = this.cond();
    if (c.night) {
      // night: moonlight from high up, a dark sky, and the city, runway and aircraft lights doing the rest
      await this.lab.setAtmosphere({ env: c.env, azimuth: c.az, elevation: 38, exposure: c.exposure, envIntensity: c.envIntensity, sunIntensity: c.sunIntensity, sunColor: c.sunColor, hemi: c.hemi, fog: c.fog, showSky: false, background: '#0a1220' });
    } else {
      await this.lab.setAtmosphere({ env: c.env, azimuth: c.az, elevation: c.el, turbidity: c.turb * 0.8, rayleigh: c.ray * 1.15, exposure: c.exposure * 1.06, envIntensity: 1.0, fogScale: (this.sim?.fogScale || 1) * 0.85, sunIntensity: (c.el < 8 ? 1.6 : 3.2) * (c.sunMul || 1), sunColor: c.sunColor, hemi: (c.el < 8 ? 0.35 : 0.25) * (c.sunMul < 1 ? 1.4 : 1), fog: c.fog });
    }
    // the painted sky replaces the physical one here (lab.sky stays "visible" so the sun flare still shows)
    if (!this.paintedSky) { this.paintedSky = makeSky(); this.root.add(this.paintedSky); }
    this.lab.sky.material.visible = false;
    this.paintedSky.set({ el: c.night ? -10 : c.el, dir: this.lab.sunDir, sunColor: c.sunColor, night: !!c.night, tint: c.sky || {} });
    // haze takes its colour half from the location and half from the sky's horizon, so the two meet cleanly
    if (this.lab.scene.fog) this.lab.scene.fog.color.lerp(this.paintedSky.horizon().clone().multiplyScalar(c.night ? 1 : 1.05), c.night ? 0.2 : 0.55);
    // clouds and rain follow the weather
    this.clouds.children.forEach(sp => { const b = sp.userData.base; sp.visible = sp.userData.k < c.clouds; sp.position.set(b.x, c.cloudBase + b.y, b.z); });
    if (c.cloudBelly) this.cloudMats.forEach(m => m.userData.cloud?.belly.setRGB(...c.cloudBelly));
    if (c.sunMul < 1) this.cloudMats.forEach(m => m.color.setScalar(0.78 + c.sunMul * 0.3));
    this.rain.visible = !!c.rain && !this.skyTable?.active;
    // high cirrus: brightest at sunrise and sunset, hidden under overcast and in the Sky Table
    this.cirrus.visible = !c.rain && c.clouds < 0.99 && !this.skyTable?.active;
    this.cirrus.material.opacity = c.night ? 0.12 : c.el < 15 ? 0.7 : 0.45;
    this.cirrus.material.color.set(c.night ? 0x4a5670 : c.el < 15 ? new THREE.Color(c.sunColor).lerp(new THREE.Color(0xffffff), 0.35) : 0xffffff);
    if (this.paintedSky && this.skyTable?.active) this.paintedSky.visible = false;
    this.towerU.night.value = c.night ? 1 : c.neon && c.el < 20 ? 0.85 : c.el < 14 ? 0.35 : 0;
    this.rwyLights.material.color.setScalar(c.night ? 3 : 1);
  }

  // ------------------------------------------------------------------ station lifecycle
  async enter(lab, opts = {}) {
    this.lab = lab;
    if (opts.sub && REGIONS[opts.sub]) this.setRegion(opts.sub);
    await this.applyAtmosphere();
    lab.camera.near = 0.08; lab.camera.far = 60000; lab.camera.updateProjectionMatrix();
    lab.sun.shadow.camera.left = -6; lab.sun.shadow.camera.right = 6; lab.sun.shadow.camera.top = 6; lab.sun.shadow.camera.bottom = -6; lab.sun.shadow.camera.near = 1; lab.sun.shadow.camera.far = 60; lab.sun.shadow.camera.updateProjectionMatrix();
    lab.shadowFollow = () => this.plane.position;
    lab.floors = [];
    $('region').hidden = false; $('hud').hidden = false; $('touch').hidden = false;
    $('region').value = this.region;
    this.game.setAircraft(this.aircraft);
    this.setView(this.view);
    document.body.dataset.station = 'flight';
    installGameLayout(this);
    this.modes?.enter();
    this.panel();
    lab.ui.setHint('Arrow keys: pitch & bank · +/− or Page Up/Down: power · Space: start/pause · C: change view · Gamepad supported');
    this.drawPanel();
  }

  /** Passthrough mixed reality: the Sky Table. */
  enterAR(lab) { this.skyTable.enter(lab); this.rain.visible = false; }
  exitAR(lab) { this.skyTable.exit(lab); this.applyAtmosphere(); }

  exit(lab) {
    this.running = false;
    if (this.skyTable?.active) this.skyTable.exit(lab);
    this.game?.stop();
    this.trainer.setLivery?.('navy'); // the livery colours are shared with the hangar's airplane
    lab.sky.material.visible = true;
    this.modes?.exit();
    delete document.body.dataset.station;
    layoutOff();
    $('region').hidden = true; $('hud').hidden = true; $('touch').hidden = true;
    lab.camera.near = 0.05; lab.camera.updateProjectionMatrix();
    lab.shadowFollow = null;
    lab.rig.position.set(0, 0, 0); lab.rig.quaternion.identity();
    if (this.audio) this.audio.gain.gain.setTargetAtTime(0, this.audio.ctx.currentTime, 0.1);
    lab.ui.setHint('');
  }

  setView(v) {
    this.view = v; this.vrChase = null;
    try { localStorage.setItem('ff-view', v); } catch { /* storage blocked */ }
    const lab = this.lab;
    if (v === 'cockpit') { lab.controls.setCockpit({ fov: 68, limits: [2.2, 1.0] }); this.cockpit.visible = !this.game || this.game.ac.model === 'trainer'; }
    else { lab.controls.setCockpit({ fov: 55, limits: [3.1, 0.7] }); this.cockpit.visible = false; this.chasePos = null; }
  }

  toggleView() { this.setView(this.view === 'cockpit' ? 'chase' : 'cockpit'); this.panel(); }

  toggleRun() {
    this.running = !this.running;
    if (this.running) { this.startAudio(); if (controlsConfig.tilt) calibrateTilt(); }
    if (this.audio) this.audio.gain.gain.setTargetAtTime(this.running && this.sound ? 0.06 : 0, this.audio.ctx.currentTime, 0.2);
    this.panel();
  }

  resetFlight(keepRunning = false) {
    this.state = this.initialState(); this.inp = null;
    const A = this.game?.ac;
    if (A && (A.model === 'jet' || A.stall > 90)) { this.state.speed = A.stall + 60; this.state.y = 5000 * FT; this.state.throttle = 0.55; }
    else if (A) this.state.speed = Math.max(this.state.speed, A.stall + 30);
    if (this.mission === 3) { this.state.heading = 92; }
    $('throttle').value = Math.round(this.state.throttle * 100); $('throttleVal').textContent = $('throttle').value + '%';
    this.running = keepRunning && this.running;
    this.rings?.forEach((r, i) => (r.material.emissiveIntensity = i === 0 ? 1.4 : 0.3));
    if (this.lab) this.panel();
  }

  startAudio() {
    if (this.audio || !this.sound) return;
    const A = this.lab.audio;
    A.unlock();
    if (!A.ctx) return;
    try {
      const ctx = A.ctx;
      const osc = ctx.createOscillator(); osc.type = 'sawtooth'; osc.frequency.value = 70;
      const osc2 = ctx.createOscillator(); osc2.type = 'square'; osc2.frequency.value = 35;
      const filter = ctx.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = 380;
      const wash = ctx.createBufferSource(); wash.buffer = A.noise; wash.loop = true;
      const wf = ctx.createBiquadFilter(); wf.type = 'bandpass'; wf.frequency.value = 180; wf.Q.value = 0.8;
      const wg = ctx.createGain(); wg.gain.value = 0.9;
      const gain = ctx.createGain(); gain.gain.value = 0;
      osc.connect(filter); osc2.connect(filter); wash.connect(wf).connect(wg).connect(filter);
      filter.connect(gain).connect(A.master);
      osc.start(); osc2.start(); wash.start();
      this.audio = { ctx, osc, osc2, gain, filter };
    } catch { /* audio unavailable */ }
  }

  panel() {
    if (!this.lab) return;
    if (this.modes && !(this.campaignOpen && !this.game.mode)) { this.modes.panel(); return; }
    const lab = this.lab, g = this.game;
    const done = lab.progress.missions;
    const xr = lab.renderer.xr.isPresenting;
    const regionKeys = Object.keys(REGIONS), acKeys = Object.keys(AIRCRAFT);
    const nextRegion = () => this.setRegion(regionKeys[(regionKeys.indexOf(this.region) + 1) % regionKeys.length]);
    const nextAc = () => { g.stop(); g.setAircraft(acKeys[(acKeys.indexOf(this.aircraft) + 1) % acKeys.length]); this.resetFlight(false); };
    const common = [
      { label: `Aircraft: ${g.ac.name} ▸`, onClick: nextAc },
      { label: `Location: ${REGIONS[this.region].name} ▸`, onClick: nextRegion },
      { label: '👁 1st person', on: this.view === 'cockpit', onClick: () => { this.setView('cockpit'); this.panel(); } },
      { label: '🎥 3rd person', on: this.view === 'chase', onClick: () => { this.setView('chase'); this.panel(); } },
      { label: xr ? 'Exit VR' : '🥽 VR', on: xr, onClick: () => { const v = document.getElementById('vrBtn'); if (!v || v.disabled) lab.ui.toast(v?.title || 'Open this page in a VR headset browser to fly in VR.'); else v.click(); } },
      ...(g.ac.smoke ? [{ label: g.smokeOn ? 'Smoke off' : 'Smoke on', on: g.smokeOn, onClick: () => { g.smokeOn = !g.smokeOn; this.panel(); } }] : []),
      { label: this.sound ? 'Engine sound off' : 'Engine sound on', onClick: () => { this.sound = !this.sound; if (this.sound) { this.startAudio(); } if (this.audio) this.audio.gain.gain.setTargetAtTime(this.sound && this.running ? 0.05 : 0, this.audio.ctx.currentTime, 0.2); this.panel(); } },
      ...(xr ? [{ label: 'Recenter seat', onClick: () => (this.recenter = true) }] : []),
      ...(!xr && tiltSupported() && !this.lab.cardboard?.active ? [{ label: controlsConfig.tilt ? '📱 Tilt steering off' : '📱 Tilt to steer', on: controlsConfig.tilt, onClick: async () => { const want = !controlsConfig.tilt, on = await setTilt(want); lab.ui.toast(!want ? 'Tilt steering off' : on ? 'Tilt steering on. Hold the phone how you like, then start: that becomes level flight. Turn it like a wheel to bank.' : 'Motion access was not allowed. On iPhone, allow Motion & Orientation Access for this site.'); this.panel(); } }] : []),
    ];
    if (this.campaignOpen && !g.mode) {
      const stars = campaignStars(), total = Object.values(stars).reduce((a, b) => a + b, 0);
      const open = i => i === 0 || (stars[i - 1] || 0) > 0;
      lab.ui.setPanel({
        tag: `Sky Challenge · Campaign · ${total} of ${CAMPAIGN.length * 3} stars`,
        title: 'Campaign',
        html: `<p>Twelve missions across every location and aircraft type. Earn up to three stars on each: medals in races, stars collected in star hunts, and touchdown scores in landings. One star unlocks the next mission.</p>`,
        vrText: 'Twelve missions across every location and aircraft. One star unlocks the next.',
        buttons: [
          ...CAMPAIGN.map((m, i) => ({ label: `${open(i) ? '' : '🔒 '}${i + 1}. ${m.title} ${'★'.repeat(stars[i] || 0)}${'☆'.repeat(3 - (stars[i] || 0))}`, primary: open(i) && !(stars[i] > 0) && (i === 0 || stars[i - 1] > 0), onClick: () => { if (!open(i)) { lab.ui.toast('Earn a star on the previous mission to unlock this one'); return; } this.campaignOpen = false; g.startCampaign(i); } })),
          { label: '← Back', onClick: () => { this.campaignOpen = false; if (this.modes) this.modes.page = 'challenges'; this.panel(); } },
        ],
        progress: { value: total, max: CAMPAIGN.length * 3, label: `${total} of ${CAMPAIGN.length * 3} campaign stars` },
        foot: 'Fictional aircraft and places. A game built on simplified flight physics.',
      });
      return;
    }
    if (g.mode) {
      const mode = MODES[g.mode], course = g.mode === 'race' ? COURSES[g.course] : null;
      const cm = g.campaign != null ? CAMPAIGN[g.campaign] : null, cStars = cm ? campaignStars() : null;
      const brief = g.mode === 'race' ? course.brief + ' Fly through each glowing ring in order; the gold arrow points to the next one.'
        : g.mode === 'stars' ? 'Collect as many of the 24 gold stars as you can in three minutes. The arrow points to the nearest star.'
        : 'Land on runway 09: aim for the touchdown-zone markers, wings level, and a gentle descent (under 300 ft/min at touchdown scores best). Reduce power over the threshold.';
      lab.ui.setPanel({
        tag: `${cm ? `Campaign mission ${g.campaign + 1}` : 'Sky Challenge'} · ${REGIONS[this.region].name} · ${g.ac.name}`,
        title: g.done ? (g.result || mode) : cm ? cm.title : course ? `${mode}: ${course.name}` : mode,
        html: `${cm ? `<p><b>${cm.brief}</b></p>` : ''}<p>${brief}</p><p class="src"><b>Your best (${g.ac.name}):</b> ${g.bestLine()}</p>`,
        vrText: (g.done ? g.result + '. ' : '') + brief + ' Left stick banks and pitches. Right stick up/down sets power and left/right steers the rudder, A pauses.',
        buttons: [
          { label: g.done ? 'Retry' : (this.running ? 'Pause' : 'Resume'), primary: true, onClick: () => (g.done ? g.start(g.mode, g.course) : this.toggleRun()) },
          { label: 'Restart', onClick: () => g.start(g.mode, g.course) },
          ...(cm && g.done && (cStars[g.campaign] || 0) > 0 && CAMPAIGN[g.campaign + 1] ? [{ label: `Next mission: ${CAMPAIGN[g.campaign + 1].title} ▸`, primary: true, onClick: () => g.startCampaign(g.campaign + 1) }] : []),
          { label: cm ? 'Campaign missions' : 'Back to challenges', onClick: () => { const c = !!cm; g.stop(); this.running = false; this.resetFlight(false); if (c) { this.campaignOpen = true; this.panel(); } } },
          ...common,
        ],
        progress: { value: g.mode === 'race' ? g.next || 0 : g.mode === 'stars' ? 24 - g.stars.length : g.landed ? 1 : 0, max: g.mode === 'race' ? g.rings.length || 1 : g.mode === 'stars' ? 24 : 1, label: g.mode === 'race' ? `${g.next || 0} of ${g.rings.length} rings` : g.mode === 'stars' ? `${24 - g.stars.length} of 24 stars` : g.landed ? 'Touched down' : 'On approach' },
        foot: 'A game built on the training flight paths. Simplified flight model: real aircraft fly very differently.',
      });
      return;
    }
    const m = MISSIONS[this.mission];
    lab.ui.setPanel({
      tag: `05 · Flight practice · ${REGIONS[this.region].name}`,
      title: m.title,
      html: `<p>${m.brief}</p><p class="src">Small, patient corrections work best. Pitch and power work together; bank turns the airplane. This simplified model omits wind, rudder, trim forces, real stall behaviour and aircraft-specific performance.</p><p><b>Sky Challenge:</b> race through rings on the training routes, hunt stars or try the landing challenge, in ${Object.keys(AIRCRAFT).length} aircraft over ${regionKeys.length} locations.</p>`,
      vrText: m.brief + ' Left stick banks and pitches. Right stick up/down sets power and left/right steers the rudder, A starts or pauses the flight and B recenters your seat. Sky Challenge games are further down this list.',
      buttons: [
        { label: this.running ? 'Pause flight' : 'Start flight', primary: true, onClick: () => this.toggleRun() },
        { label: 'Reset', onClick: () => this.resetFlight() },
        ...MISSIONS.map((x, i) => ({ label: `${i + 1}. ${x.title}${done.includes(i) ? ' ✓' : ''}`, on: i === this.mission, onClick: () => { this.mission = i; this.resetFlight(); } })),
        { label: `🎖 Campaign (${Object.values(campaignStars()).reduce((a, b) => a + b, 0)}/${CAMPAIGN.length * 3}★)`, primary: true, onClick: () => { this.campaignOpen = true; this.panel(); } },
        ...Object.entries(COURSES).map(([k, c]) => ({ label: `🏁 Race: ${c.name}`, onClick: () => g.start('race', k) })),
        { label: '⭐ Star hunt', onClick: () => g.start('stars') },
        { label: '🛬 Landing challenge', onClick: () => g.start('landing') },
        ...common,
      ],
      progress: { value: done.filter(i => i < 4).length, max: 4, label: `${done.filter(i => i < 4).length} of 4 flight missions earned` + (() => { const p = pilot(), r = rankOf(p.xp); return ` · ${r.badge} ${r.name}, ${p.xp.toLocaleString()} XP`; })() },
      foot: 'Educational exploration only. No flight-training credit. Learn real procedures with a qualified instructor and your aircraft’s approved handbook.',
    });
  }

  /** Planar-reflection water (three.js Water) used on Ultra. */
  makeReflectiveWater(SIZE) {
    const normals = this.waterNormal.clone(); normals.repeat.set(1, 1); normals.wrapS = normals.wrapT = THREE.RepeatWrapping; normals.needsUpdate = true;
    const w = new Water(new THREE.PlaneGeometry(SIZE * 1.6, SIZE * 1.6), {
      textureWidth: 1024, textureHeight: 1024, waterNormals: normals,
      sunDirection: new THREE.Vector3(0.3, 0.6, -0.4), sunColor: 0xfff1df, waterColor: 0x0f3440,
      distortionScale: 2.6, alpha: 1.0, fog: true, size: 0.35,
    });
    // keep the lake colour: tint and soften the mirrored sky so water doesn't read as white at grazing angles
    w.material.fragmentShader = w.material.fragmentShader
      .replace('( vec3( 0.1 ) + reflectionSample * 0.9 + reflectionSample * specularLight )', '( waterColor * 1.15 + reflectionSample * waterColor * 2.2 * vec3( 0.75, 0.95, 1.15 ) + reflectionSample * specularLight )')
      .replace(/float reflectance = ([^;]+);/, 'float reflectance = ( $1 ) * 0.6;');
    w.rotation.x = -Math.PI / 2;
    w.position.set(0, -18, -7000);
    w.receiveShadow = false;
    w.visible = false;
    this.root.add(w);
    this.waterR = w;
  }

  /** Quality changed in the settings while flying. */
  applyQuality(q) {
    if (!this.terrainMat) return;
    const want = !!q.terrainHQ, has = 'TERRAIN_HQ' in (this.terrainMat.defines || {});
    if (want !== has) { this.terrainMat.defines = want ? { TERRAIN_HQ: '' } : {}; this.terrainMat.needsUpdate = true; }
    this.conifers.castShadow = this.broadleaf.castShadow = !!q.treeShadows;
    if (q.water === 'reflect' && !this.waterR) this.makeReflectiveWater(40000);
  }

  /** Conifers with layered boughs and broadleaf trees with a trunk and lumpy crown; vertex colours fake ambient occlusion. */
  treeGeometry(detailed) {
    const seg = detailed ? 11 : 8;
    const tint = (g, fn) => { const p = g.attributes.position, col = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) col.set(fn(p.getX(i), p.getY(i), p.getZ(i)), i * 3); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); return g; };
    // conifer: trunk + 4 drooping tiers
    const parts = [tint(new THREE.CylinderGeometry(0.035, 0.06, 0.3, 6).translate(0, 0.15, 0), () => [0.3, 0.2, 0.13])];
    const tiers = detailed ? 5 : 4;
    for (let k = 0; k < tiers; k++) {
      const f = k / (tiers - 1), r = 0.72 - f * 0.48, y0 = 0.16 + f * 0.62, h = 0.42 - f * 0.12;
      const g = new THREE.ConeGeometry(r, h, seg, 2, true).translate(0, y0 + h / 2, 0);
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) { const y = p.getY(i); if (y < y0 + 0.02) p.setY(i, y - 0.05 * Math.sin(i * 1.7) ** 2); const j = 1 + 0.08 * Math.sin(i * 12.9898); p.setX(i, p.getX(i) * j); p.setZ(i, p.getZ(i) * j); }
      g.computeVertexNormals();
      parts.push(tint(g, (x, y) => { const t = (y - y0) / h; const ao = 0.62 + t * 0.38 + f * 0.1; return [0.12 * ao, 0.27 * ao, 0.16 * ao]; }));
    }
    const conGeo = mergeGeometries(parts.map(g => g.toNonIndexed()));
    // broadleaf: trunk + 3 overlapping lumpy blobs
    const bparts = [tint(new THREE.CylinderGeometry(0.04, 0.07, 0.45, 6).translate(0, 0.22, 0), () => [0.32, 0.23, 0.15])];
    const blobs = detailed ? [[0, 0.78, 0, 0.42], [0.2, 0.62, 0.1, 0.32], [-0.18, 0.66, -0.12, 0.33], [0.05, 0.95, 0.08, 0.28]] : [[0, 0.75, 0, 0.45], [0.18, 0.62, 0.08, 0.33], [-0.16, 0.64, -0.1, 0.34]];
    blobs.forEach(([bx, by, bz, br], bi) => {
      const g = new THREE.IcosahedronGeometry(br, detailed ? 2 : 1);
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) { const v = new THREE.Vector3(p.getX(i), p.getY(i), p.getZ(i)); const n = 1 + 0.16 * Math.sin(v.x * 23 + bi) * Math.cos(v.y * 19 - v.z * 17); v.multiplyScalar(n); p.setXYZ(i, v.x, v.y * 0.85, v.z); }
      g.translate(bx, by, bz); g.computeVertexNormals();
      bparts.push(tint(g, (x, y) => { const ao = 0.55 + Math.min(1, (y - 0.35) / 0.7) * 0.45; return [0.2 * ao, 0.34 * ao, 0.14 * ao]; }));
    });
    const decGeo = mergeGeometries(bparts.map(g => g.toNonIndexed()));
    return { conGeo, decGeo };
  }

  xrSpawn() { return { position: this.plane.position.clone(), yaw: 0 }; }
  /** A starts or stops the engine; B recenters the seat. The trigger stays free for the menu. */
  xrButton(name) { if (name === 'a') this.toggleRun(); if (name === 'b') { this.headPitch0 = null; this.recenter = true; this.lab.ui.toast('Seat recentered'); } }

  // ------------------------------------------------------------------ simulation
  menuOpen() { if (this.lab.renderer.xr.isPresenting) return false; return !!document.querySelector('#shell .modal') || document.body.classList.contains('title') || !!this.lab.gamepad?.panelFocus; }

  readInput(dt) {
    const k = this.keys, t = this.touch;
    let roll = (k.has('ArrowRight') || t.ArrowRight ? 1 : 0) - (k.has('ArrowLeft') || t.ArrowLeft ? 1 : 0);
    let pitch = (k.has('ArrowDown') || t.ArrowDown ? 1 : 0) - (k.has('ArrowUp') || t.ArrowUp ? 1 : 0);
    // phone and tablet thumb stick (gamelayout.js): drag down raises the nose
    const ts = this.touchStick; if (ts?.active) { if (ts.x) roll = ts.x; if (ts.y) pitch = ts.y; }
    let thr = (k.has('Equal') || k.has('NumpadAdd') || k.has('PageUp') ? 1 : 0) - (k.has('Minus') || k.has('NumpadSubtract') || k.has('PageDown') ? 1 : 0);
    // phone VR: tilt your head to bank, look up/down to climb or descend
    const cb = this.lab.cardboard?.active && this.running ? this.lab.cardboard.flightInput() : null;
    if (cb) {
      if (!roll && cb.roll) roll = cb.roll;
      if (!pitch && cb.pitch) pitch = cb.pitch;  // look up = nose up
      if (this.state.throttle < cb.throttle) thr = Math.max(thr, 1);
    }
    // gamepads, flight sticks / HOTAS, yokes, throttle quadrants and rudder pedals, all at once (xr/controllers.js)
    let yaw = (k.has('KeyE') || k.has('Period') ? 1 : 0) - (k.has('KeyQ') || k.has('Comma') ? 1 : 0);
    const menuOpen = this.menuOpen();
    const ci = flightInput(menuOpen);
    if (!menuOpen) {
      if (ci.roll) roll = ci.roll;
      if (ci.pitch) pitch = ci.pitch;
      if (ci.yaw) yaw = ci.yaw;
      thr += ci.thrRate;
      if (ci.thrAbs != null && Math.abs(ci.thrAbs - (this.thrAbsPrev ?? -1)) > 0.004) {
        this.thrAbsPrev = ci.thrAbs;
        this.state.throttle = ci.thrAbs;
        const v = Math.round(ci.thrAbs * 100); $('throttle').value = v; $('throttleVal').textContent = v + '%';
      }
      if (ci.start) this.toggleRun();
      if (ci.view) this.toggleView();
    }
    // phone tilt steering (Settings → Controllers), when no stick or key is in use
    const tl = !cb && this.running ? readTilt() : null;
    if (tl) { if (!roll) roll = tl.roll; if (!pitch) pitch = tl.pitch; }
    // XR controllers
    const lab = this.lab;
    if (lab.renderer.xr.isPresenting) {
      const a = lab.xr.axes;
      // A lone right controller steers when no other stick or gamepad is present.
      const solo = lab.xr.rightStick && !lab.xr.leftStick && !ci.devices;
      const stick = solo ? a.right : a.left;
      if (stick.x) roll = stick.x;
      if (stick.y) pitch = stick.y;
      if (!solo && a.right.y) thr = -a.right.y;
      if (!solo && a.right.x) yaw = a.right.x;
      // no thumbsticks (hand tracking, smart glasses, Vision Pro): fly with your head. Tilt to bank, look up
      // or down to climb or descend; power holds at a cruise setting. Pinch or tap starts and pauses.
      if (!lab.xr.hasSticks && !ci.devices && this.running) {
        const e = new THREE.Euler().setFromQuaternion(lab.renderer.xr.getCamera().quaternion, 'YXZ');
        if (this.headPitch0 == null) this.headPitch0 = e.x;
        const dzn = (v, lo, hi) => (Math.abs(v) < lo ? 0 : Math.sign(v) * Math.min(1, (Math.abs(v) - lo) / (hi - lo)));
        if (!roll) roll = dzn(-e.z, 0.1, 0.45);
        if (!pitch) pitch = dzn(e.x - this.headPitch0, 0.2, 0.55);
        if (this.state.throttle < 0.72) thr = Math.max(thr, 1);
      }
    }
    if (thr) {
      this.state.throttle = THREE.MathUtils.clamp(this.state.throttle + thr * dt * (lab.renderer.xr.isPresenting ? 0.52 : 0.35), 0, 1);
      const v = Math.round(this.state.throttle * 100); $('throttle').value = v; $('throttleVal').textContent = v + '%';
    }
    if (this.lab.settings?.invertPitch) pitch = -pitch;
    return { roll: THREE.MathUtils.clamp(roll, -1, 1), pitch: THREE.MathUtils.clamp(pitch, -1, 1), yaw: THREE.MathUtils.clamp(yaw, -1, 1) };
  }

  step(dt) {
    const s = this.state, inp = this.readInput(dt), A = this.game?.ac || AIRCRAFT.trainer;
    this.inp = inp; // the Sky Challenge models move their control surfaces with it
    if (s.onGround && this.modes?.full?.active) { this.modes.full.ground(s, inp, dt); return; }
    if (s.onGround) {
      // rolling out after a landing: stay on the runway centre line
      const v = s.speed * 0.5144, h = s.heading * Math.PI / 180;
      s.x += -Math.cos(h) * v * dt; s.z += -Math.sin(h) * v * dt; s.vs = 0; s.agl = 0;
      return;
    }
    const sticks = this.lab.renderer.xr.isPresenting && this.lab.xr.hasSticks;
    s.bank += inp.roll * A.roll * dt * (sticks ? 1.24 : 1);
    if (!inp.roll) s.bank *= Math.exp(-(sticks ? 1.05 : 0.55) * dt);
    s.bank = THREE.MathUtils.clamp(s.bank, -A.maxBank, A.maxBank);
    s.pitch += inp.pitch * A.pitch * dt * (sticks ? 1.18 : 1);
    if (!inp.pitch) s.pitch *= Math.exp(-(sticks ? 0.45 : 0.18) * dt);
    // stall: nose drops when too slow
    s.stall = s.speed < A.stall;
    if (s.stall) s.pitch -= 6 * dt;
    s.pitch = THREE.MathUtils.clamp(s.pitch, -15, A.maxPitch);
    // flight-sim situations (see skymodes.js): a dead engine, gusty air, a steady wind
    const sim = this.sim;
    if (sim?.engineOut) s.throttle = 0;
    if (sim?.turb) {
      this.gust = (this.gust || 0) + dt;
      s.bank += (Math.sin(this.gust * 1.7) * 0.6 + Math.sin(this.gust * 4.3 + 1) * 0.4) * 9 * sim.turb * dt;
      s.pitch += (Math.sin(this.gust * 2.3 + 2) * 0.5 + Math.sin(this.gust * 5.1) * 0.5) * 3 * sim.turb * dt;
    }
    const spdK = A.thr / 68;
    const target = A.base + s.throttle * A.thr - s.pitch * 2.2 * spdK + Math.abs(s.bank) * -0.12 * spdK;
    s.speed += (target - s.speed) * dt * 0.22;
    s.speed = THREE.MathUtils.clamp(s.speed, A.vmin, A.vmax);
    s.vs = s.speed * 101.27 * Math.sin(s.pitch * Math.PI / 180) * 0.85 + (s.throttle - 0.62) * A.vsK - (s.stall ? 600 : 0) - Math.abs(s.bank) * 4;
    s.turnRate = 1091 * Math.tan(s.bank * Math.PI / 180) / Math.max(40, s.speed); // deg/s
    // rudder: a gentle flat turn (more authority when slow), with a little roll from the yaw
    if (inp.yaw) { s.turnRate += inp.yaw * THREE.MathUtils.clamp(900 / Math.max(60, s.speed), 2, 8); s.bank += inp.yaw * A.roll * 0.08 * dt; }
    s.heading = (s.heading + s.turnRate * dt + 360) % 360;
    const v = s.speed * 0.5144;
    const h = s.heading * Math.PI / 180;
    s.x += -Math.cos(h) * v * dt;
    s.z += -Math.sin(h) * v * dt;
    s.y += s.vs * FT / 60 * dt;
    if (sim?.wind) { s.x += sim.wind.x * dt; s.z += sim.wind.z * dt; }
    if (sim?.engineOut) s.vs = Math.min(s.vs, -450 + s.pitch * 40);
    // terrain awareness
    const gear = this.game ? this.game.gearHeight() : 1.45;
    const ground = this.height(s.x, s.z) + gear;
    s.agl = s.y - Math.max(ground, REGIONS[this.region].water + gear);
    if (s.agl < 0) {
      if (this.game?.groundContact(s) || this.modes?.full?.touchdown(s)) { s.y = this.height(s.x, s.z) + gear; s.agl = 0; return; }
      if (this.modes?.full?.active) { this.modes.full.fail('Crashed · choose Again to fly the full flight from the start'); this.resetFlight(false); return; }
      if (this.game?.mode && !this.game.done) { this.game.finish('Crashed · choose Retry to fly it again'); this.resetFlight(false); return; }
      this.lab.ui.toast('Terrain contact: flight reset. Plan altitude and terrain clearance.', 'bad');
      this.resetFlight(true);
      return;
    }
    // city towers are solid too
    if (REGIONS[this.region].city && s.y < 260 && this.towerHit(s)) {
      if (this.game?.mode && !this.game.done) { this.game.finish('Hit a building · choose Retry to fly it again'); this.resetFlight(false); return; }
      this.lab.ui.toast('Building strike: flight reset. Keep clear of the towers.', 'bad');
      this.resetFlight(true); return;
    }
    // keep within the world
    const big = REGIONS[this.region].real;
    if (big ? (Math.abs(s.x) > 30000 || Math.abs(s.z) > 30000) : (Math.abs(s.x) > 12500 || s.z < -21000 || s.z > 7500)) {
      this.lab.ui.toast('Edge of the practice area: turning you back.', '');
      s.heading = (s.heading + 180) % 360;
      s.x = big ? THREE.MathUtils.clamp(s.x, -29900, 29900) : THREE.MathUtils.clamp(s.x, -12400, 12400); s.z = big ? THREE.MathUtils.clamp(s.z, -29900, 29900) : THREE.MathUtils.clamp(s.z, -20900, 7400);
    }
    this.missionCheck(dt);
  }

  /** Is the aircraft inside one of the city towers? */
  towerHit(s) {
    const m = new THREE.Matrix4(), p = new THREE.Vector3(), q = new THREE.Quaternion(), sc = new THREE.Vector3();
    for (let i = 0; i < this.towers.count; i++) {
      this.towers.getMatrixAt(i, m); m.decompose(p, q, sc);
      if (p.y < -9000) break;
      if (Math.abs(s.x - p.x) < sc.x / 2 + 3 && Math.abs(s.z - p.z) < sc.z / 2 + 3 && s.y < p.y + sc.y) return true;
    }
    return false;
  }

  missionCheck(dt) {
    const s = this.state, lab = this.lab;
    if (this.game?.mode) return; // the Sky Challenge game sets the status line itself
    const alt = s.y / FT;
    const hd = tgt => Math.abs(((s.heading - tgt + 540) % 360) - 180);
    let good = false;
    if (this.mission === 0) good = Math.abs(alt - 2000) <= 100 && hd(90) <= 10 && Math.abs(s.bank) < 5;
    if (this.mission === 1) good = Math.abs(alt - 2500) <= 100 && Math.abs(s.bank) < 5;
    if (this.mission === 2) good = Math.abs(alt - 2000) <= 150 && hd(120) <= 10 && Math.abs(s.bank) < 5;
    if (this.mission <= 2) {
      s.hold = good ? Math.min(15, s.hold + dt) : 0;
      if (s.hold >= 15 && !this.earned) this.earn(this.mission);
      this.earned = s.hold >= 15;
      this.status = s.hold >= 15 ? '✓ Mission earned!' : good ? `On target · ${s.hold.toFixed(1)} / 15 s` : 'Adjust gently toward the targets';
      this.statusFrac = s.hold / 15;
    } else if (this.mission === 3) {
      const ring = this.rings[s.ringIndex];
      if (ring) {
        const d = ring.position.distanceTo(new THREE.Vector3(s.x, s.y, s.z));
        if (d < 62) {
          lab.ui.toast(`Ring ${s.ringIndex + 1} of ${RINGS.length}`, 'good');
          ring.material.emissiveIntensity = 0.15; ring.material.color.set(0x8fd6b0);
          s.ringIndex++;
          if (this.rings[s.ringIndex]) this.rings[s.ringIndex].material.emissiveIntensity = 1.4;
          if (s.ringIndex >= RINGS.length) this.earn(3);
        }
        this.status = s.ringIndex >= RINGS.length ? '✓ Valley tour complete!' : `Next ring ${s.ringIndex + 1} · ${(d / 1852).toFixed(1)} NM`;
        this.statusFrac = s.ringIndex / RINGS.length;
      }
    } else { this.status = 'Free flight'; this.statusFrac = 0; }
  }

  earn(i) {
    const lab = this.lab;
    const first = lab.mark('missions', i);
    lab.ui.toast(first ? 'Mission earned!' : 'Mission complete again', 'good');
    // keep the main site's progress (3 classic missions) in sync
    try {
      const p = JSON.parse(localStorage.getItem('firstflight') || '{}');
      p.missions ||= [];
      if (i <= 2 && !p.missions.includes(i)) { p.missions.push(i); localStorage.setItem('firstflight', JSON.stringify(p)); }
    } catch { /* ignore */ }
    this.panel();
  }

  /** Pinch / tap / trigger on nothing: start or pause when the headset has no buttons to do it. */
  xrSelect() {
    if (this.lab.xr.hasSticks) return;
    this.headPitch0 = null; // recalibrate "level" to where you are looking now
    if (this.game?.done) this.game.start(this.game.mode, this.game.course); else this.toggleRun();
  }

  update(dt, t, lab) {
    const s = this.state;
    layoutTick(this);
    if (this.running) { const n = this.timeScale > 1 ? this.timeScale : 1; for (let i = 0; i < n; i++) this.step(dt); }
    else { const ci = flightInput(this.menuOpen()); if (ci.start) this.toggleRun(); if (ci.view) this.toggleView(); } // controller buttons while parked
    this.rings.forEach(r => (r.visible = !this.game?.mode && this.mission === 3));
    // place the airplane
    this.plane.position.set(s.x, s.y, s.z);
    this.plane.rotation.set(s.pitch * Math.PI / 180, (90 - s.heading) * Math.PI / 180, -s.bank * Math.PI / 180, 'YXZ');
    this.trainer.spinning = this.running;
    this.trainer.update(dt, t);
    // control animations
    const inp = { r: this.inp?.roll || 0, p: this.inp?.pitch || 0 };
    this.yokes.forEach(y => { y.children[1].rotation.z = THREE.MathUtils.lerp(y.children[1].rotation.z, -inp.r * 0.6, 0.15); y.position.z = THREE.MathUtils.lerp(y.position.z, -0.98 + inp.p * 0.06, 0.15); });
    this.trainer.ailerons.forEach((a, i) => (a.rotation.x = inp.r * 0.3 * (i ? -1 : 1)));
    this.trainer.elevator.rotation.x = -inp.p * 0.3;
    this.throttleKnob.position.z = -0.93 - s.throttle * 0.07;
    // camera
    const q = this.plane.quaternion;
    const eyeWorld = this.eye.clone().applyQuaternion(q).add(this.plane.position);
    if (this.skyTable.active) {
      this.skyTable.update(); this.cockpit.visible = false;
    } else if (lab.renderer.xr.isPresenting && this.view === 'chase') {
      // 3rd person in VR: ride behind the aircraft. The view follows its heading only (no roll or pitch), which is far kinder to the stomach.
      const yawQ = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), (90 - s.heading) * Math.PI / 180);
      const D = this.game?.ac.chase || 14, target = this.plane.position.clone().add(new THREE.Vector3(0, D * 0.18 - 1.4, D * 0.9).applyQuaternion(yawQ));
      if (!this.vrChase) this.vrChase = target.clone();
      this.vrChase.lerp(target, 1 - Math.exp(-dt * 3));
      lab.rig.position.copy(this.vrChase); lab.rig.quaternion.copy(yawQ);
      this.recenter = false; this.cockpit.visible = false;
    } else if (lab.renderer.xr.isPresenting) {
      // seated: put the floor of the play space under the pilot's eyes
      lab.rig.position.copy(eyeWorld).add(new THREE.Vector3(0, -1.15, 0).applyQuaternion(q));
      lab.rig.quaternion.copy(q);
      if (this.recenter) {
        this.recenter = false;
        const head = lab.renderer.xr.getCamera().position; // local to the rig
        this.seatOffset = new THREE.Vector3(head.x, head.y - 1.15, head.z);
      }
      if (this.seatOffset) lab.rig.position.sub(this.seatOffset.clone().applyQuaternion(q));
      this.cockpit.visible = true;
      this.yokes[0].children[1].children.forEach(c => { if (c.isGroup) c.visible = false; });
    } else if (this.view === 'cockpit') {
      this.yokes[0].children[1].children.forEach(c => { if (c.isGroup) c.visible = true; });
      lab.rig.position.set(0, 0, 0); lab.rig.quaternion.identity();
      lab.camera.position.copy(eyeWorld);
      const look = new THREE.Quaternion().setFromEuler(new THREE.Euler(lab.controls.cockpit.pitch, lab.controls.cockpit.yaw, 0, 'YXZ'));
      lab.camera.quaternion.copy(q).multiply(look);
    } else {
      lab.rig.position.set(0, 0, 0); lab.rig.quaternion.identity();
      // chase camera behind and above, with drag-to-orbit
      const yawOff = lab.controls.cockpit.yaw * 1.5, D = this.game?.ac.chase || 14;
      const back = new THREE.Vector3(Math.sin(yawOff) * D, D * 0.25 + lab.controls.cockpit.pitch * 6 * D / 14, Math.cos(yawOff) * D);
      const yawQ = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), (90 - s.heading) * Math.PI / 180);
      const target = this.plane.position.clone().add(back.applyQuaternion(yawQ));
      if (!this.chasePos) this.chasePos = target.clone();
      this.chasePos.lerp(target, 1 - Math.exp(-dt * 4));
      lab.camera.position.copy(this.chasePos);
      lab.camera.lookAt(this.plane.position.x, this.plane.position.y + 1, this.plane.position.z);
    }
    if (this.game && this.game.ac.model !== 'trainer') this.cockpit.visible = false; // other aircraft fly from a pilot-eye camera
    // their own cockpits (fighter, airliner flight deck, classic and open cockpits): see models/cockpits.js
    const pit = this.game?.pit();
    const pitOn = !!pit && this.view === 'cockpit' && !this.skyTable.active && !(lab.renderer.xr.isPresenting && this.view === 'chase');
    this.game?.pitView(pitOn);
    if (pitOn) pit.userData.update(s, this.running ? this.inp : null, dt);
    this.game?.update(dt);
    this.modes?.update(dt);
    this.real?.update(lab.renderer.xr.isPresenting ? lab.renderer.xr.getCamera() : lab.camera);
    this.rain.update(dt, lab.renderer.xr.isPresenting ? lab.renderer.xr.getCamera() : lab.camera, null);
    // water + windsock + clouds
    this.waterNormal.offset.set(t * 0.004, t * 0.0025);
    if (this.waterR) {
      const show = REGIONS[this.region].water > -9000, reflect = quality().water === 'reflect' && !lab.renderer.xr.isPresenting;
      this.waterR.visible = show && reflect; this.water.visible = show && !reflect;
      const u = this.waterR.material.uniforms;
      u.time.value = t * 0.6; u.sunDirection.value.copy(lab.sunDir); u.sunColor.value.copy(lab.sun.color);
    }
    this.sock.rotation.y = Math.sin(t * 0.6) * 0.15;
    // audio pitch follows power
    if (this.audio && this.sound) { this.audio.osc.frequency.setTargetAtTime(55 + s.throttle * 55, this.audio.ctx.currentTime, 0.1); this.audio.osc2.frequency.setTargetAtTime(27 + s.throttle * 28, this.audio.ctx.currentTime, 0.1); }
    // instruments + HUD (10 Hz)
    this.hudTimer = (this.hudTimer || 0) - dt;
    if (this.hudTimer <= 0) {
      this.hudTimer = 0.1;
      this.drawPanel();
      const alt = Math.round(s.y / FT), warn = s.stall ? '<div class="warn">STALL WARNING · lower the nose, add power</div>' : (s.agl !== undefined && s.agl < 150 && this.running ? '<div class="warn">TERRAIN · climb or turn away</div>' : '');
      $('hud').innerHTML = `<div class="row"><div class="g"><small>AIRSPEED</small><b>${Math.round(s.speed)}</b> kt</div><div class="g"><small>ALTITUDE</small><b>${alt.toLocaleString()}</b> ft</div><div class="g"><small>HEADING</small><b>${String(Math.round(s.heading) % 360).padStart(3, '0')}°</b></div><div class="g"><small>VERT SPEED</small><b>${Math.round(s.vs / 10) * 10}</b></div></div>
<div class="m"><b>${this.modes?.full?.active ? 'Full flight · ' + this.modes.full.phaseName : this.modes?.sim ? this.modes.sim.title : this.modes?.tour ? TOURS[this.modes.tour.id].name : this.game?.mode ? MODES[this.game.mode] : MISSIONS[this.mission].title}</b> · ${this.running ? (this.status || '') : 'Paused: press Start or Space'}<div class="bar"><i style="width:${Math.round((this.statusFrac || 0) * 100)}%"></i></div><span class="pw"> · Power ${Math.round(s.throttle * 100)}% · Bank ${Math.round(s.bank)}° · ${this.game?.ac.name || ''}</span></div>${warn}`;
    }
  }
}
FlightStation.REGIONS = REGIONS;
FlightStation.MISSIONS = MISSIONS;
