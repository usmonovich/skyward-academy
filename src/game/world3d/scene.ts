// The realistic 3D view of the flight game, in the style of AFTERFALL: photographed HDRI skies, image-based lighting,
// photo-scanned ground textures, billboard forests, sun shadows, aerial fog and code-built aircraft. It only draws: the
// 2D engine still runs the flight and draws the HUD and labels on a transparent canvas above this one.
// Loaded on demand (three.js is a separate chunk) and only where WebGL 2 is available.
import * as THREE from 'three';
import type { GameAircraft, MissionDef } from '../../types';
import { buildCraft, disposeCraft, type Craft } from './craft';
import { CAM_D, ENV_LOOK, cameraHeight, fbm, flatDistance, frustumFor, hash2, heightAt, shoreZ, smooth, sunDirection, treeDensity, type EnvLook, type TerrainCtx } from './math';

export interface GateLike { x: number; y: number; r: number; kind: string; state: 'open' | 'hit' | 'missed' }
export interface ObstacleLike { x: number; y: number; r: number; type: string; phase: number; h: number }

export interface WorldSetup {
  def: MissionDef;
  ac: GameAircraft;
  livery: string;
  quality: 'auto' | 'high' | 'low';
  ground: number; ceil: number;
  profile: (x: number) => number;
  gates: GateLike[];
  obstacles: ObstacleLike[];
  runways: [number, number][];
  /** Landing runway (for the closed-runway vehicle and approach lights), if any. */
  landing: [number, number] | null;
  /** The runway the mission lands on (approach lights, slope lights, touchdown markings), if any. */
  approach?: [number, number] | null;
  /** Tornado beside the route: world x, sideways offset (track units) and danger radius. */
  tornado?: { x: number; lat: number; radius: number } | null;
  finishX: number | null;
  ringStyle: (kind: string) => { color: string; dash: number[] };
  lowLight: boolean;
  aim: number;
}

export interface WorldFrame {
  VW: number; VH: number; oy: number; cam: number; t: number; dt: number;
  plane: { x: number; y: number; pitch: number; gear: boolean; flying: boolean; hidden: boolean; thrust: number; flaps?: number; elev?: number; landingLight?: boolean };
  /** Approach-slope lights: white lights out of four (-1 when not guiding). */
  papi?: number;
  /** Per gate: current radius (the magnet widens golden rings), and the hit effect. */
  gateFx: { r: number; scale: number; alpha: number }[];
  obstacleY: (i: number) => number;
  stormFlash: (i: number) => boolean;
  flash: number;
  occupied: boolean;
  lite: boolean;
  fog: number;
  still: boolean;
}

export interface World3D {
  /** True once textures are loaded and shaders compiled: until then the 2D view keeps drawing everything. */
  ready(): boolean;
  /** True if WebGL failed or the context was lost: the 2D view takes over for good. */
  failed(): boolean;
  render(f: WorldFrame): void;
  resize(cssW: number, cssH: number, left: number, top: number, pixelRatio: number): void;
  dispose(): void;
}

const ART = `${import.meta.env.BASE_URL}flight3d/`;

/** three.js ACES filmic tone curve on the CPU, so the fog colour matches the sky exactly. */
function aces(c: [number, number, number], exposure: number): [number, number, number] {
  const k = exposure / 0.6; const [r, g, b] = [c[0] * k, c[1] * k, c[2] * k];
  const i = [0.59719 * r + 0.35458 * g + 0.04823 * b, 0.076 * r + 0.90834 * g + 0.01566 * b, 0.0284 * r + 0.13383 * g + 0.83777 * b];
  const f = i.map((v) => (v * (v + 0.0245786) - 0.000090537) / (v * (0.983729 * v + 0.432951) + 0.238081));
  const o = [1.60475 * f[0] - 0.53108 * f[1] - 0.07367 * f[2], -0.10208 * f[0] + 1.10813 * f[1] - 0.00605 * f[2], -0.00327 * f[0] - 0.07276 * f[1] + 1.07602 * f[2]];
  const srgb = (v: number) => { v = Math.max(0, Math.min(1, v)); return v < 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055; };
  return [srgb(o[0]), srgb(o[1]), srgb(o[2])];
}

const SKY_RANGE: Record<string, { range: number; az: number }> = {
  // From the AFTERFALL sky set (Poly Haven, CC0): brightness range and the azimuth of the sun in each photograph.
  golden: { range: 10.9128, az: 3.7851 }, day: { range: 10.929, az: 3.7682 }, noon: { range: 13.8559, az: 3.7391 }, night: { range: 3.3848, az: 3.7728 },
};

const loadImage = (src: string) => new Promise<HTMLImageElement>((ok, bad) => { const i = new Image(); i.decoding = 'async'; i.onload = () => ok(i); i.onerror = () => bad(new Error(src)); i.src = src; });

function canvasTex(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void, srgb = true): THREE.CanvasTexture {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h; draw(cv.getContext('2d')!);
  const t = new THREE.CanvasTexture(cv); if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t;
}

/** A soft cumulus puff, painted from many overlapping blobs: white tops, grey shaded bases. */
function cloudTexture(seed: number): THREE.CanvasTexture {
  return canvasTex(256, 256, (c) => {
    let s = seed * 9301 + 49297;
    const rnd = () => { s = (s * 9301 + 49297) % 233280; return s / 233280; };
    for (let i = 0; i < 70; i++) {
      const a = rnd() * Math.PI * 2; const d = Math.pow(rnd(), 0.7) * 70;
      const x = 128 + Math.cos(a) * d * 1.25; const y = 140 + Math.sin(a) * d * 0.55 - rnd() * 30; const r = 18 + rnd() * 34;
      const shade = Math.round(255 - Math.max(0, (y - 120)) * 1.1);
      const g = c.createRadialGradient(x, y - r * 0.3, 1, x, y, r);
      g.addColorStop(0, `rgba(${shade},${shade},${Math.min(255, shade + 6)},0.55)`); g.addColorStop(1, `rgba(${shade},${shade},${shade},0)`);
      c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, 6.283); c.fill();
    }
  });
}

/** Tileable normal map of small waves for the sea. */
function waveNormals(): THREE.DataTexture {
  const N = 256; const data = new Uint8Array(N * N * 4);
  const h = (x: number, y: number) => {
    let v = 0; let a = 1; let f = 1;
    for (let o = 0; o < 4; o++) { v += a * Math.sin((x * f * 2 + Math.sin(y * f * 0.07 * 6.283) * 0.6) * (6.283 / N) * (o + 1) * 2 + o * 1.7) * Math.cos((y * f + x * 0.3 * o) * (6.283 / N) * (o + 2)); a *= 0.55; f *= 1; }
    return v;
  };
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const dx = h(x + 1, y) - h(x - 1, y); const dy = h(x, y + 1) - h(x, y - 1);
    const n = new THREE.Vector3(-dx * 0.8, -dy * 0.8, 1).normalize(); const i = (y * N + x) * 4;
    data[i] = (n.x * 0.5 + 0.5) * 255; data[i + 1] = (n.y * 0.5 + 0.5) * 255; data[i + 2] = (n.z * 0.5 + 0.5) * 255; data[i + 3] = 255;
  }
  const t = new THREE.DataTexture(data, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.needsUpdate = true;
  return t;
}

export function createWorld3D(overlay: HTMLCanvasElement, setup: WorldSetup): World3D {
  const { def, ground } = setup;
  let look: EnvLook = ENV_LOOK[def.env];
  // High-altitude flights cruise over a sea of cloud, unless the mission takes off or lands, which needs a high plateau.
  const cloudSea = def.env === 'highalt' && !def.takeoff && !def.landing;
  if (def.env === 'highalt' && !cloudSea) look = { ...look, land: 'snow' };
  const WXD = def.weather;
  if (WXD?.snow && look.land !== 'dunes' && look.land !== 'beach') look = { ...look, land: look.land === 'alpine' ? 'alpine' : 'snow', deck: Math.max(look.deck, 0.85), desat: 0.6, tint: [0.74, 0.78, 0.86], sun: 0.7, trees: Math.max(look.trees, 0.35), fog: Math.max(look.fog, 6e-5) };
  if (WXD?.hurricane) look = { ...look, deck: 1, desat: 0.9, tint: [0.28, 0.31, 0.36], sun: 0.2, fog: Math.max(look.fog, 1.5e-4) };
  else if (WXD?.storm) look = { ...look, deck: 1, desat: 0.85, tint: [0.33, 0.36, 0.42], sun: 0.3, fog: Math.max(look.fog, 1.1e-4) };
  else if (def.weather?.rain && look.deck < 0.6) look = { ...look, deck: 0.8, desat: 0.7, tint: [0.55, 0.58, 0.64], sun: 0.6, fog: Math.max(look.fog, 7e-5) };
  // How hard the wind blows in the scenery (trees, clouds, sea, windsock), and whether surfaces are wet.
  const windK = WXD?.hurricane ? 1 : WXD?.storm ? 0.5 : WXD?.rain === 'heavy' ? 0.35 : WXD?.turbulence ? 0.3 : 0.1;
  const wet = !!(WXD?.rain || WXD?.storm || WXD?.hurricane) || def.env === 'rain';
  const tc: TerrainCtx = { look, seed: def.seed % 97, profile: setup.profile, flats: setup.runways.map(([a, b]) => [a - 200, b + 900]) };

  let isFailed = false; let isReady = false; let disposed = false;
  const glCanvas = document.createElement('canvas');
  glCanvas.setAttribute('aria-hidden', 'true');
  Object.assign(glCanvas.style, { position: 'absolute', left: '0px', top: '0px', width: '100%', height: '100%', pointerEvents: 'none', zIndex: '0', display: 'block' });
  const parent = overlay.parentElement!;
  parent.insertBefore(glCanvas, overlay);
  const prevPos = overlay.style.position; const prevZ = overlay.style.zIndex; const prevBg = overlay.style.background;
  if (getComputedStyle(overlay).position === 'static') overlay.style.position = 'relative';
  overlay.style.zIndex = '1';

  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas: glCanvas, antialias: setup.quality !== 'low', powerPreference: 'high-performance', logarithmicDepthBuffer: true, alpha: false });
  } catch {
    glCanvas.remove(); overlay.style.position = prevPos; overlay.style.zIndex = prevZ;
    return { ready: () => false, failed: () => true, render() { /* no WebGL */ }, resize() { /* no WebGL */ }, dispose() { /* nothing to free */ } };
  }
  glCanvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); isFailed = true; });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = look.exposure;
  const shadows = setup.quality !== 'low';
  renderer.shadowMap.enabled = shadows; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(36, 16 / 9, 30, 160000);
  const sun = sunDirection(look);
  const sunV = new THREE.Vector3(...sun);
  const disposables: { dispose(): void }[] = [];
  const keep = <T extends { dispose(): void }>(x: T) => { disposables.push(x); return x; };

  // ------------------------------------------------------------------------------------------------ sky
  const skyInfo = SKY_RANGE[look.sky];
  const rot = skyInfo.az / (2 * Math.PI) - Math.atan2(sun[0], -sun[2]) / (2 * Math.PI);
  const skyU = {
    skyTex: { value: null as THREE.Texture | null }, rot: { value: rot }, range: { value: skyInfo.range }, tint: { value: new THREE.Vector3(...look.tint) },
    desat: { value: look.desat }, sunDir: { value: sunV.clone() }, sunCol: { value: new THREE.Vector3(...look.sunColor) },
    sunDisc: { value: look.night ? 0 : look.deck > 0.5 ? 0 : 40 }, deck: { value: look.deck }, night: { value: look.night ? 1 : 0 },
    time: { value: 0 }, fogLin: { value: new THREE.Vector3(0.6, 0.7, 0.8) }, flash: { value: 0 },
    // The game's sky photographs are linear radiance compressed by gamma 2.2 and a per-image range; brightness puts a day at a sensible exposure.
    bright: { value: look.night ? 0.06 : 0.33 },
  };
  const skyMat = keep(new THREE.ShaderMaterial({
    uniforms: skyU, side: THREE.BackSide, depthWrite: false, depthTest: false,
    vertexShader: 'varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0); gl_Position.z = gl_Position.w * 0.99999; }',
    fragmentShader: `
      uniform sampler2D skyTex; uniform float rot, range, desat, sunDisc, deck, night, time, flash, bright; uniform vec3 tint, sunDir, sunCol, fogLin;
      varying vec3 vDir;
      float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float vn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y); }
      vec3 hdri(vec3 d){ float el = asin(clamp(d.y, 0., 1.)); vec2 uv = vec2(fract(atan(d.x, -d.z) * .159155 + rot), min(1. - el * .63662, .996)); return pow(texture2D(skyTex, uv).rgb, vec3(2.2)) * range * bright; }
      void main(){
        vec3 d = normalize(vDir);
        vec3 c = hdri(d) * tint;
        float l = dot(c, vec3(.2126, .7152, .0722)); c = mix(c, vec3(l) * vec3(.96, .98, 1.03), desat);
        float s = max(dot(d, sunDir), 0.);
        c += sunCol * (pow(s, 6.) * .05 + pow(s, 60.) * .3 + pow(s, 1500.) * sunDisc) * (1. - night) * (1. - deck);
        if (deck > 0.) {
          vec2 q = d.xz / (max(d.y, 0.) + .08) * 1.3 + vec2(time * .02, 0.);
          float n = vn(q) * .5 + vn(q * 2.1 + 3.1) * .3 + vn(q * 4.7 - 1.7) * .2;
          vec3 base = fogLin * mix(.72, 1.08, smoothstep(.05, .5, d.y));
          c = mix(c, base * (.78 + .45 * n), deck * .96);
          c += flash * vec3(.8, .85, 1.1) * (.2 + .9 * n * n);
        }
        if (night > 0.) {
          float st = step(.9986, h2(floor(d.xz / max(.04, d.y) * 260.))) * smoothstep(.06, .4, d.y);
          float mc = max(dot(d, sunDir), 0.);
          c += st * .55 * (.7 + .3 * sin(time * 3. + h2(floor(d.xz * 400.)) * 40.)) + pow(mc, 2600.) * vec3(5.) + pow(mc, 30.) * vec3(.004, .007, .014);
        }
        c = mix(c, fogLin, 1. - smoothstep(-.01, .085, d.y));
        gl_FragColor = vec4(c, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  const skyGeo = keep(new THREE.SphereGeometry(1000, 48, 24));
  const sky = new THREE.Mesh(skyGeo, skyMat); sky.frustumCulled = false; sky.renderOrder = -10;
  scene.add(sky);

  // ------------------------------------------------------------------------------------------------ light
  const sunLight = new THREE.DirectionalLight(new THREE.Color(...look.sunColor), look.sun);
  sunLight.castShadow = shadows;
  if (shadows) {
    const hi = setup.quality === 'high';
    sunLight.shadow.mapSize.set(hi ? 2048 : 1024, hi ? 2048 : 1024);
    const sc = sunLight.shadow.camera; sc.left = -520; sc.right = 520; sc.top = 420; sc.bottom = -420; sc.near = 100; sc.far = 9000;
    sunLight.shadow.bias = -0.0006; sunLight.shadow.normalBias = 1.2; sunLight.shadow.radius = 3;
  }
  scene.add(sunLight); scene.add(sunLight.target);
  const flashLight = new THREE.AmbientLight('#dfe8ff', 0); scene.add(flashLight);
  // Moonlit nights: a faint blue fill so the aircraft and the land still read.
  if (look.night) scene.add(new THREE.HemisphereLight('#7088c4', '#1a2030', 2.4));
  const fog = new THREE.FogExp2(0xffffff, look.fog);
  scene.fog = fog;

  // ------------------------------------------------------------------------------------------------ textures
  const loader = new THREE.TextureLoader();
  const texLoads: Promise<void>[] = [];
  const tex = (name: string, srgb = true) => {
    let done: () => void = () => undefined; texLoads.push(new Promise<void>((ok) => { done = ok; setTimeout(ok, 15000); }));
    const t = keep(loader.load(`${ART}${name}.webp`, () => done(), undefined, () => done()));
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = Math.min(4, aniso); if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };
  const land = look.land;
  const grassName = land === 'dunes' || land === 'beach' ? 'coast_sand_01' : 'meadow';
  const T = {
    grass: tex(grassName), forest: tex('forest_ground_04'), rock: tex('mossy_rock'), sand: tex('coast_sand_01'),
    asphalt: tex('asphalt_02'), concrete: tex('concrete_floor_02'), metal: tex('metal_plate_02'), roof: tex('grey_roof_01'), wood: tex('rough_wood'),
  };

  // ------------------------------------------------------------------------------------------------ terrain
  const snowAmount = land === 'snow' || land === 'high' ? 1 : land === 'alpine' ? 1 : 0;
  const snowLine = land === 'alpine' ? 1500 : -2000;
  const terrainMat = keep(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.96, metalness: 0 }));
  const tU = {
    tGrass: { value: T.grass }, tForest: { value: T.forest }, tRock: { value: T.rock }, tSand: { value: T.sand },
    uSnow: { value: snowAmount }, uSnowLine: { value: snowLine }, uSnowPatch: { value: land === 'snow' ? 1 : 0 }, uFarm: { value: land === 'farm' ? 1 : land === 'meadow' ? 0.45 : 0 },
    uDry: { value: land === 'dunes' ? 1 : land === 'canyon' ? 0.6 : def.env === 'golden' || def.env === 'sunset' ? 0.25 : 0 },
    uRed: { value: land === 'canyon' ? 1 : 0 }, uCity: { value: land === 'city' ? 1 : 0 }, uWet: { value: wet ? 1 : 0 },
  };
  if (wet) terrainMat.roughness = 0.78;
  const terrainDefs = [
    snowAmount > 0 ? '#define SNOW\n#define SNOW_ON true' : '#define SNOW_ON false',
    land === 'canyon' ? '#define RED\n#define RED_ON true' : '#define RED_ON false',
    land === 'city' ? '#define CITY' : '', wet ? '#define WET' : '', tU.uFarm.value > 0 ? '#define FARM' : '',
  ].join('\n');
  terrainMat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, tU);
    sh.fragmentShader = terrainDefs + '\n' + sh.fragmentShader;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aMix; varying vec4 vMix; varying vec3 vWPos; varying vec3 vWNorm;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvMix = aMix; vWPos = position; vWNorm = normal;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform sampler2D tGrass, tForest, tRock, tSand; uniform float uSnow, uSnowLine, uSnowPatch, uFarm, uDry, uRed, uCity, uWet;
        varying vec4 vMix; varying vec3 vWPos; varying vec3 vWNorm;
        float th(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
        float tn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(th(i),th(i+vec2(1,0)),f.x),mix(th(i+vec2(0,1)),th(i+vec2(1,1)),f.x),f.y); }
        vec3 two(sampler2D t, vec2 p, float k){ vec3 a = texture2D(t, p / k).rgb; vec3 b = texture2D(t, p / (k * 6.7) + .31).rgb; return a * mix(vec3(1.), b * 2.2, .4); }`)
      .replace('#include <map_fragment>', `
        vec2 wp = vec2(vWPos.x, vWPos.z);
        // Only the features this landscape uses are compiled in, and a texture is read only where it shows.
        vec4 m = vMix / max(.001, vMix.x + vMix.y + vMix.z + vMix.w);
        vec3 g = two(tGrass, wp, 190.);
        vec3 f = m.y > .004 ? two(tForest, wp, 160.) * vec3(.55, .62, .45) : vec3(0.);
        float slope0 = 1. - normalize(vWNorm).y;
        vec2 rp = mix(wp, vec2(wp.x + wp.y * .6, vWPos.y * 1.4), smoothstep(.3, .65, slope0));
        vec3 r = m.z > .004 || SNOW_ON ? two(tRock, rp, 260.) : vec3(.5);
        vec3 s = m.w > .004 || RED_ON ? two(tSand, wp, 210.) : vec3(0.);
        #ifdef FARM
        // Fields and meadows: patches of crops in different colours, seen from the air.
        vec2 cell = floor(vec2(wp.x / 900. + tn(wp / 2600.) * 1.7, wp.y / 520.));
        float hc = th(cell);
        vec3 crop = hc < .3 ? vec3(1.18, 1.08, .62) : hc < .55 ? vec3(.78, .95, .62) : hc < .7 ? vec3(.92, .78, .58) : vec3(1.);
        float farm = uFarm * smoothstep(-260., -700., vWPos.z);
        g *= mix(vec3(1.), crop, farm);
        #endif
        g *= mix(vec3(.86, 1.06, .74), vec3(1.15, 1.02, .7), uDry);
        float macro = tn(wp / 3100.) * .5 + tn(wp / 900.) * .5;
        g *= .78 + .44 * macro;
        #ifdef RED
        // Red-rock country: iron-red rock in layered bands, pale pink sand in the washes.
        r *= vec3(1.32, .74, .5) * (.86 + .14 * sin(vWPos.y / 14. + tn(wp / 400.) * 3.));
        s *= vec3(1.18, .84, .66);
        g = mix(g, s * vec3(1.05, .9, .75), .7);
        #endif
        vec3 col = g * m.x + f * m.y + r * m.z + s * m.w;
        #ifdef CITY
        // City: blocks of grey roofs and car parks between streets, with green parks, beyond the airport.
        float city = smoothstep(-500., -1100., vWPos.z);
        if (city > 0.) {
          vec2 blk = vec2(wp.x / 420., wp.y / 300.);
          float street = max(step(fract(blk.x), .07), step(fract(blk.y), .09));
          float park = step(.78, th(floor(blk)));
          vec3 lot = mix(vec3(.46, .46, .47), vec3(.58, .56, .53), th(floor(blk) + 7.)) * (.85 + .3 * tn(wp / 40.));
          vec3 urban = mix(mix(lot, g, park), vec3(.2, .21, .23), street);
          col = mix(col, urban, city * (1. - m.z));
        }
        #endif
        #ifdef WET
        col *= .78;
        #endif
        #ifdef SNOW
        float slope = 1. - normalize(vWNorm).y;
        float snow = uSnow * smoothstep(uSnowLine, uSnowLine + 500., vWPos.y + tn(wp / 700.) * 400.) * (1. - smoothstep(mix(.45, .2, uSnowPatch), mix(.7, .42, uSnowPatch), slope));
        // Wind-scoured patches on open snowfields, so the land keeps some shape.
        if (uSnowPatch > 0.) snow *= 1. - .55 * smoothstep(.55, .8, tn(wp / 900. + 3.1) * .65 + tn(wp / 230.) * .35);
        vec3 snowCol = vec3(.9, .93, .98) * (.82 + .25 * dot(r, vec3(.33)));
        col = mix(col, snowCol, snow);
        #endif
        diffuseColor.rgb *= col;`);
  };

  interface Band { mesh: THREE.Mesh; geo: THREE.BufferGeometry; rows: number; cols: number; pos: Float32Array; mix: Float32Array }
  const bands: Band[] = [];
  function makeBand(rows: number, cols: number): Band {
    const geo = keep(new THREE.BufferGeometry());
    const pos = new Float32Array(rows * cols * 3); const mix = new Float32Array(rows * cols * 4);
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(rows * cols * 3), 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aMix', new THREE.BufferAttribute(mix, 4).setUsage(THREE.DynamicDrawUsage));
    const idx: number[] = [];
    for (let r = 0; r < rows - 1; r++) for (let c = 0; c < cols - 1; c++) { const a = r * cols + c; const b = a + 1; const d = a + cols; const e = d + 1; idx.push(a, b, d, b, e, d); } // counter-clockwise seen from above, so the ground faces up
    geo.setIndex(idx);
    const mesh = new THREE.Mesh(geo, terrainMat); mesh.frustumCulled = false; mesh.receiveShadow = shadows;
    scene.add(mesh);
    return { mesh, geo, rows, cols, pos, mix };
  }
  const NEAR_BACK = [-12, -35, -70, -120, -190, -280, -400, -560, -760, -1000];
  const FG_ROWS = 12;
  const FAR_ROWS = 44; const FAR_COLS = 200;
  let nearBand: Band | null = null; const farBand = makeBand(FAR_ROWS, FAR_COLS);
  const farZ: number[] = []; for (let i = 0; i < FAR_ROWS; i++) farZ.push(-1000 * Math.pow(150, i / (FAR_ROWS - 1)));

  /** Fills a band's vertices for the given rows: each row spans the visible width at its depth, snapped to its own step. */
  function fillBand(b: Band, zs: number[], cx: number, halfW: number, snapFirst: number | null) {
    const { pos, mix, cols } = b;
    for (let r = 0; r < zs.length; r++) {
      const Z = zs[r]; const k = (CAM_D - Z) / CAM_D; const w = halfW * k;
      // Columns sit on a fixed world grid for each row, so the ground never slides when the band is rebuilt further on.
      // Each row keeps the same column width from one rebuild to the next (it depends only on the view width), so the
      // columns stay on a fixed world grid. Neighbouring rows differ smoothly, which keeps the triangles well shaped.
      const dx = snapFirst !== null && Z <= 0 ? snapFirst * k : (2 * w) / (cols - 2);
      const x0 = Math.floor((cx - w) / dx) * dx;
      const step = dx;
      for (let c = 0; c < cols; c++) {
        const X = x0 + c * step; const i = r * cols + c;
        const h = heightAt(tc, X, Z);
        pos[i * 3] = X; pos[i * 3 + 1] = h; pos[i * 3 + 2] = Z;
      }
    }
    b.geo.attributes.position.needsUpdate = true;
    b.geo.computeVertexNormals();
    const nrm = b.geo.attributes.normal.array as Float32Array;
    for (let i = 0; i < zs.length * cols; i++) {
      const X = pos[i * 3]; const h = pos[i * 3 + 1]; const Z = pos[i * 3 + 2]; const ny = nrm[i * 3 + 1];
      let grass = 1; let forest = 0; let rock = 0; let sand = 0;
      const steep = smooth(0.9, 0.7, ny);
      if (land === 'dunes') { sand = 1; grass = 0; rock = smooth(700, 1100, h) + steep * 0.6; }
      else if (land === 'beach') {
        const sh = shoreZ(tc, X);
        sand = Z > sh - 30 && Z > -620 ? 1 - smooth(-300, -620, Z) * (1 - smooth(sh + 260, sh + 40, Z)) : smooth(-100, -400, h);
        grass = 1 - sand; rock = steep * 0.8 + smooth(300, 800, h);
      } else {
        forest = treeDensity(tc, X, Z, h) * 0.9;
        rock = Math.max(steep, land === 'alpine' || land === 'snow' || land === 'high' ? smooth(1200, 2400, h) : smooth(900, 1600, h) * 0.6);
        if (land === 'snow' || land === 'high') rock = Math.max(rock, 0.25);
      }
      mix[i * 4] = grass * (1 - rock); mix[i * 4 + 1] = forest * (1 - rock); mix[i * 4 + 2] = rock; mix[i * 4 + 3] = sand * (1 - rock * 0.6);
    }
    b.geo.attributes.aMix.needsUpdate = true;
  }

  // ------------------------------------------------------------------------------------------------ water / cloud sea
  let water: THREE.Mesh | null = null; let waveTex: THREE.DataTexture | null = null;
  if (look.relief === 'sea') {
    waveTex = keep(waveNormals());
    const wm = keep(new THREE.MeshStandardMaterial({ color: '#0d3b4f', roughness: 0.07, metalness: 0, normalMap: waveTex, normalScale: new THREE.Vector2(0.35 + windK * 0.9, 0.35 + windK * 0.9) }));
    if (windK > 0.6) { wm.color.set('#1f4a55'); wm.roughness = 0.3; }
    water = new THREE.Mesh(keep(new THREE.PlaneGeometry(1, 1, 48, 48)), wm); water.rotation.x = -Math.PI / 2; water.frustumCulled = false; water.receiveShadow = shadows;
    scene.add(water);
  }
  let cloudSeaMesh: THREE.Mesh | null = null;
  if (cloudSea) {
    const ct = keep(canvasTex(512, 512, (c) => {
      c.fillStyle = '#aebbcb'; c.fillRect(0, 0, 512, 512);
      // Each billow: a soft blue-grey shadow on its far side, then its sunlit top.
      for (let i = 0; i < 700; i++) {
        const x = hash2(i, 1) * 512; const y = hash2(i, 2) * 512; const r = 12 + hash2(i, 3) * 44;
        for (const [dx, dy, rr, a, rgb] of [[r * 0.15, -r * 0.3, 1.1, 0.35, '96,112,138'], [0, 0, 1, 0.75, '255,255,255']] as const) {
          const g = c.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, r * rr); g.addColorStop(0, `rgba(${rgb},${a})`); g.addColorStop(1, `rgba(${rgb},0)`); c.fillStyle = g;
          // Draw the wrapped copies through a translation, so the gradient moves with each copy and the tile stays seamless.
          for (const ox of [-512, 0, 512]) for (const oy of [-512, 0, 512]) { c.save(); c.translate(ox, oy); c.beginPath(); c.arc(x + dx, y + dy, r * rr, 0, 6.3); c.fill(); c.restore(); }
        }
      }
    }));
    ct.wrapS = ct.wrapT = THREE.RepeatWrapping; ct.repeat.set(70, 70); ct.anisotropy = aniso;
    // Subdivided: one huge quad loses float precision far from the camera and shows a seam down its diagonal.
    cloudSeaMesh = new THREE.Mesh(keep(new THREE.PlaneGeometry(1, 1, 48, 48)), keep(new THREE.MeshStandardMaterial({ map: ct, roughness: 1, color: '#ffffff' })));
    cloudSeaMesh.rotation.x = -Math.PI / 2; cloudSeaMesh.frustumCulled = false; scene.add(cloudSeaMesh);
  }

  // ------------------------------------------------------------------------------------------------ vegetation
  const atlasCanvas = document.createElement('canvas'); atlasCanvas.width = 1280; atlasCanvas.height = 512;
  const atlas = keep(new THREE.CanvasTexture(atlasCanvas)); atlas.colorSpace = THREE.SRGBColorSpace; atlas.anisotropy = aniso;
  const grassTex = keep(loader.load(`${ART}grass.webp`)); grassTex.colorSpace = THREE.SRGBColorSpace;
  const atlasLoad = Promise.all(['pine0', 'pine1', 'pine2', 'shrub0', 'shrub1'].map((n) => loadImage(`${ART}${n}.webp`))).then((imgs) => {
    const c = atlasCanvas.getContext('2d')!;
    imgs.forEach((im, i) => c.drawImage(im, i * 256, 512 - im.height));
    atlas.needsUpdate = true;
  }).catch(() => undefined);
  const cardGeo = keep(new THREE.PlaneGeometry(1, 1)); cardGeo.translate(0, 0.5, 0);
  { const n = cardGeo.attributes.normal.array as Float32Array; for (let i = 0; i < n.length; i += 3) { n[i] = 0; n[i + 1] = 0.55; n[i + 2] = 0.83; } }
  const slotAttr = (count: number) => new THREE.InstancedBufferAttribute(new Float32Array(count), 1).setUsage(THREE.DynamicDrawUsage);
  const swayU = { uTime: { value: 0 }, uWind: { value: windK } };
  const treeMat = keep(new THREE.MeshStandardMaterial({ map: atlas, alphaTest: 0.42, side: THREE.DoubleSide, roughness: 0.92, metalness: 0 }));
  treeMat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = swayU.uTime; sh.uniforms.uWind = swayU.uWind;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aSlot; uniform float uTime, uWind;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv = vec2((uv.x + aSlot) / 5., uv.y);')
      // Wind: the crown sways (and leans downwind in strong wind); the trunk stays put.
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        float ph = instanceMatrix[3].x * .013 + instanceMatrix[3].z * .007;
        float bend = position.y * position.y * uWind * (sin(uTime * (1.3 + uWind * 1.8) + ph) * .05 + sin(uTime * 3.7 + ph * 2.) * .02 + uWind * .1);
        transformed.x += bend * sign(instanceMatrix[0].x);`);
    // Cards lit from behind would go black: keep some of their own colour, as light passing through the needles.
    sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', `outgoingLight = max(outgoingLight, diffuseColor.rgb * ${look.night ? '0.04' : '0.3'});\n#include <opaque_fragment>`);
  };
  const MAX_TREES = setup.quality === 'low' ? 2000 : 4600;
  const trees = new THREE.InstancedMesh(cardGeo, treeMat, MAX_TREES); trees.frustumCulled = false; trees.count = 0;
  const treeSlot = slotAttr(MAX_TREES); trees.geometry = cardGeo.clone(); trees.geometry.setAttribute('aSlot', treeSlot); keep(trees.geometry);
  trees.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAX_TREES * 3), 3);
  scene.add(trees);
  const grassMat = keep(new THREE.MeshStandardMaterial({ map: grassTex, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.95 }));
  const MAX_GRASS = 1200;
  // Grass cards are seen from both sides; keep some colour on the shaded side so blades never go black.
  grassMat.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', `outgoingLight = max(outgoingLight, diffuseColor.rgb * ${look.night ? '0.04' : '0.4'});\n#include <opaque_fragment>`); };
  const grass = new THREE.InstancedMesh(cardGeo, grassMat, MAX_GRASS); grass.frustumCulled = false; grass.count = 0;
  grass.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAX_GRASS * 3), 3);
  // Off for now: at the card sizes the 2.5D camera allows, the blades shrink to a few dark pixels at the bottom edge.
  // The ground texture already carries the grass detail. Set back to the land check to try them again.
  const grassOn: boolean = false;
  if (grassOn) scene.add(grass);
  // Town lights at night: tiny warm points scattered over the land in clusters.
  const lampMat = keep(new THREE.MeshBasicMaterial({ color: '#ffcf86', toneMapped: false, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  const MAX_LAMPS = 1500;
  const lamps = new THREE.InstancedMesh(keep(new THREE.PlaneGeometry(1, 1)), lampMat, MAX_LAMPS); lamps.frustumCulled = false; lamps.count = 0;
  const lampsOn = look.night || land === 'city';
  if (lampsOn) scene.add(lamps);

  // ------------------------------------------------------------------------------------------------ clouds
  const cloudTex = [0, 1, 2].map((i) => keep(cloudTexture(i + def.seed)));
  const cloudMats = cloudTex.map((t) => keep(new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, fog: true, color: look.night ? '#3a4660' : look.deck ? '#b7bec8' : def.env === 'sunset' ? '#ffc9a6' : def.env === 'golden' ? '#ffe2b8' : '#ffffff' })));
  const MAX_CLOUDS = 70;
  const cloudGroup = new THREE.Group(); scene.add(cloudGroup); // moved up and down with the camera; the puffs are placed once per rebuild
  const clouds = cloudMats.map((m) => { const im = new THREE.InstancedMesh(keep(new THREE.PlaneGeometry(1, 1)), m, MAX_CLOUDS); im.frustumCulled = false; im.count = 0; im.renderOrder = 1; cloudGroup.add(im); return im; });

  // ------------------------------------------------------------------------------------------------ runways and airports
  const lowLight = setup.lowLight;
  const RW = 112; // half width of a runway in z
  const asphaltM = keep(new THREE.MeshStandardMaterial({ map: T.asphalt, roughness: wet ? 0.22 : 0.9, color: wet ? '#9aa0a6' : '#ffffff', envMapIntensity: wet ? 1.6 : 1, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  T.asphalt.repeat.set(1, 1);
  const concreteM = keep(new THREE.MeshStandardMaterial({ map: T.concrete, roughness: 0.92, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }));
  const paintM = keep(new THREE.MeshStandardMaterial({ color: '#f2f2ee', roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
  const worldUv = (g: THREE.BufferGeometry, k: number) => { const p = g.attributes.position; const uv = new Float32Array(p.count * 2); for (let i = 0; i < p.count; i++) { uv[i * 2] = p.getX(i) / k; uv[i * 2 + 1] = p.getZ(i) / k; } g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); return g; };
  const flatRect = (x0: number, x1: number, z0: number, z1: number, y: number, uvk: number) => { const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0); g.rotateX(-Math.PI / 2); g.translate((x0 + x1) / 2, y, (z0 + z1) / 2); return keep(worldUv(g, uvk)); };
  const marks: THREE.BufferGeometry[] = [];
  const mark = (x0: number, x1: number, z0: number, z1: number) => { const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0); g.rotateX(-Math.PI / 2); g.translate((x0 + x1) / 2, 0.9, (z0 + z1) / 2); marks.push(g); };
  const statics = new THREE.Group(); scene.add(statics);
  const box = (w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z: number) => { const o = new THREE.Mesh(keep(new THREE.BoxGeometry(w, h, d)), m); o.position.set(x, y + h / 2, z); o.castShadow = shadows; o.receiveShadow = shadows; statics.add(o); return o; };
  const lightPts: { x: number; z: number; c: string }[] = [];
  const hangarM = keep(new THREE.MeshStandardMaterial({ map: T.metal, roughness: 0.5, metalness: 0.15, color: '#ffffff' }));
  const roofM = keep(new THREE.MeshStandardMaterial({ map: T.roof, roughness: 0.7, color: '#e3e7ec' }));
  const wallM = keep(new THREE.MeshStandardMaterial({ map: T.concrete, roughness: 0.85, color: '#e8e6e0' }));
  const glassM = keep(new THREE.MeshPhysicalMaterial({ color: '#203243', roughness: 0.05, metalness: 0.3, emissive: lowLight ? '#ffcc7a' : '#000000', emissiveIntensity: lowLight ? 0.9 : 0 }));
  const windowTex = keep(canvasTex(256, 64, (c) => { c.fillStyle = '#d9d7d1'; c.fillRect(0, 0, 256, 64); for (let i = 0; i < 16; i++) { c.fillStyle = lowLight ? (i % 3 ? '#ffd58c' : '#5a6470') : '#3b5266'; c.fillRect(4 + i * 16, 18, 10, 26); } }));
  windowTex.wrapS = THREE.RepeatWrapping;
  const terminalM = keep(new THREE.MeshStandardMaterial({ map: windowTex, roughness: 0.6, emissive: lowLight ? '#ffffff' : '#000000', emissiveMap: lowLight ? windowTex : null, emissiveIntensity: lowLight ? 0.35 : 0 }));
  T.metal.repeat.set(1, 1); T.roof.repeat.set(1, 1);
  for (const [a, b] of setup.runways) {
    const rw = new THREE.Mesh(flatRect(a, b, -RW, RW, 0.5, 240), asphaltM); rw.receiveShadow = shadows; statics.add(rw);
    // Centre line, threshold bars, aiming-point blocks and side stripes.
    for (let x = a + 260; x < b - 260; x += 230) mark(x, x + 120, -2.5, 2.5);
    for (const end of [a, b]) {
      const dir = end === a ? 1 : -1; const x0 = end + dir * 24; const x1 = end + dir * 110;
      for (let i = 0; i < 6; i++) { const z = 14 + i * 15; mark(Math.min(x0, x1), Math.max(x0, x1), z, z + 9); mark(Math.min(x0, x1), Math.max(x0, x1), -z - 9, -z); }
      const ax = end + dir * setup.aim; mark(Math.min(ax, ax + dir * 160), Math.max(ax, ax + dir * 160), 30, 48); mark(Math.min(ax, ax + dir * 160), Math.max(ax, ax + dir * 160), -48, -30);
    }
    mark(a + 10, b - 10, RW - 8, RW - 5); mark(a + 10, b - 10, -RW + 5, -RW + 8);
    // Touchdown zone on the landing runway: three pairs of bars past the aiming point.
    if (setup.approach && setup.approach[0] === a) for (let k2 = 1; k2 <= 3; k2++) { const x = a + setup.aim + 160 + k2 * 140; if (x + 70 < b - 300) for (const sg of [1, -1]) { mark(x, x + 70, sg * 20, sg * 26); mark(x, x + 70, sg * 32, sg * 38); } }
    for (let x = a + 8; x <= b - 8; x += 64) { lightPts.push({ x, z: RW + 4, c: '#fff1c9' }, { x, z: -RW - 4, c: '#fff1c9' }); }
    for (let z = -RW; z <= RW; z += 18) { lightPts.push({ x: a - 6, z, c: '#4dff7a' }, { x: b + 6, z, c: '#ff4a3d' }); }
    // Apron, terminal, control tower and windsock behind the runway near its start.
    const ax0 = a + 80; const apron = new THREE.Mesh(flatRect(ax0, ax0 + 900, -560, -RW - 30, 0.35, 300), concreteM); apron.receiveShadow = shadows; statics.add(apron);
    const twy = new THREE.Mesh(flatRect(ax0 + 860, ax0 + 940, -RW - 30, -RW + 4, 0.4, 240), asphaltM); twy.receiveShadow = shadows; statics.add(twy);
    const term = box(340, 80, 110, terminalM, ax0 + 520, 0, -470); T.concrete.repeat.set(1, 1);
    windowTex.repeat.set(3, 1); void term;
    box(360, 8, 124, roofM, ax0 + 520, 80, -470);
    const tx = ax0 + 760;
    box(26, 190, 26, wallM, tx, 0, -420);
    const cab = new THREE.Mesh(keep(new THREE.CylinderGeometry(34, 26, 34, 8)), glassM); cab.position.set(tx, 207, -420); cab.castShadow = shadows; statics.add(cab);
    box(78, 8, 78, roofM, tx, 224, -420);
    const pole = new THREE.Mesh(keep(new THREE.CylinderGeometry(1.3, 1.6, 70, 8)), hangarM); pole.position.set(a + 40, 35, -RW - 60); statics.add(pole);
    const sock = new THREE.Mesh(keep(new THREE.CylinderGeometry(7, 3.5, 34, 12, 1, true)), keep(new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.8, map: canvasTex(64, 16, (c) => { for (let i = 0; i < 5; i++) { c.fillStyle = i % 2 ? '#ffffff' : '#f05a28'; c.fillRect(i * 13, 0, 13, 16); } }) })));
    sock.rotation.z = (def.lateral && def.lateral.wind < 0 ? 1 : -1) * Math.PI / 2 * 0.86; sock.position.set(a + 40 + (def.lateral && def.lateral.wind < 0 ? -17 : 17), 66, -RW - 60); sock.userData.sock = true; statics.add(sock);
  }
  if (marks.length) {
    const merged = new THREE.BufferGeometry();
    const pos: number[] = []; const nrm: number[] = []; const idx: number[] = []; let off = 0;
    for (const g of marks) { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { pos.push(p.getX(i), p.getY(i), p.getZ(i)); nrm.push(0, 1, 0); } const ix = g.index!; for (let i = 0; i < ix.count; i++) idx.push(ix.getX(i) + off); off += p.count; g.dispose(); }
    merged.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); merged.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3)); merged.setIndex(idx);
    const mm = new THREE.Mesh(keep(merged), paintM); mm.receiveShadow = shadows; statics.add(mm);
  }
  // Runway edge and threshold lights: bright points in low light, small fittings by day.
  const lightGeo = keep(new THREE.SphereGeometry(lowLight ? 3.2 : 1.6, 8, 6));
  for (const c of ['#fff1c9', '#4dff7a', '#ff4a3d']) {
    const pts = lightPts.filter((p) => p.c === c); if (!pts.length) continue;
    const im = new THREE.InstancedMesh(lightGeo, keep(new THREE.MeshBasicMaterial({ color: lowLight ? c : '#e8e8e8', toneMapped: !lowLight })), pts.length);
    const m4 = new THREE.Matrix4(); pts.forEach((p, i) => { m4.makeTranslation(p.x, 3, p.z); im.setMatrixAt(i, m4); }); statics.add(im);
  }
  // A fire truck that blocks the landing runway in go-around missions.
  const truck = new THREE.Group();
  if (setup.landing) {
    const red = keep(new THREE.MeshStandardMaterial({ color: '#c8231b', roughness: 0.45, metalness: 0.2 }));
    const tb = new THREE.Mesh(keep(new THREE.BoxGeometry(70, 26, 26)), red); tb.position.set(0, 21, 0); tb.castShadow = shadows; truck.add(tb);
    const cabM = new THREE.Mesh(keep(new THREE.BoxGeometry(22, 20, 25)), red); cabM.position.set(42, 18, 0); truck.add(cabM);
    const ws = new THREE.Mesh(keep(new THREE.BoxGeometry(2, 9, 22)), glassM); ws.position.set(53.5, 23, 0); truck.add(ws);
    const wheelG = keep(new THREE.CylinderGeometry(6, 6, 30, 14)); wheelG.rotateX(Math.PI / 2);
    for (const x of [-22, 14, 40]) { const w = new THREE.Mesh(wheelG, keep(new THREE.MeshStandardMaterial({ color: '#111' }))); w.position.set(x, 6, 0); truck.add(w); }
    const bar = new THREE.Mesh(keep(new THREE.BoxGeometry(10, 3, 18)), keep(new THREE.MeshBasicMaterial({ color: '#4aa3ff', toneMapped: false }))); bar.position.set(40, 30, 0); bar.userData.flash = true; truck.add(bar);
    truck.position.set((setup.landing[0] + setup.landing[1]) / 2, 0.5, 30); truck.visible = false; scene.add(truck);
  }

  // Finish gate: two race pylons with chequered bands.
  if (setup.finishX !== null) {
    const chk = keep(canvasTex(64, 512, (c) => { for (let i = 0; i < 16; i++) for (let j = 0; j < 2; j++) { c.fillStyle = (i + j) % 2 ? '#0b2545' : '#ffffff'; c.fillRect(j * 32, i * 32, 32, 32); } }));
    const pm = keep(new THREE.MeshStandardMaterial({ map: chk, roughness: 0.5 }));
    const h = ground - setup.ceil + 120;
    for (const z of [-150, 150]) {
      const gy = heightAt(tc, setup.finishX, z);
      const p = new THREE.Mesh(keep(new THREE.CylinderGeometry(9, 12, h, 20)), pm); p.position.set(setup.finishX, gy + h / 2, z); p.castShadow = shadows; statics.add(p);
      const cap = new THREE.Mesh(keep(new THREE.ConeGeometry(12, 24, 20)), keep(new THREE.MeshStandardMaterial({ color: '#f58220', roughness: 0.4 }))); cap.position.set(setup.finishX, gy + h + 12, z); statics.add(cap);
    }
  }

  // ------------------------------------------------------------------------------------------------ rings
  interface Ring { g: THREE.Group; mats: THREE.MeshStandardMaterial[]; halo: THREE.MeshBasicMaterial; r0: number; color: THREE.Color; missed: boolean; dashTex: THREE.Texture | null }
  const dashTexFor = (dash: number[], missed: boolean) => {
    const pat = missed ? [4, 4] : dash; const total = pat.reduce((a, b) => a + b, 0);
    return canvasTex(256, 4, (c) => { let x = 0; pat.forEach((v, i) => { c.fillStyle = i % 2 ? '#000' : '#fff'; c.fillRect((x / total) * 256, 0, (v / total) * 256, 4); x += v; }); }, false);
  };
  const rings: Ring[] = setup.gates.map((g) => {
    const st = setup.ringStyle(g.kind); const color = new THREE.Color(st.color);
    const grp = new THREE.Group(); grp.position.set(g.x, ground - g.y, 0);
    const rr = g.r; const rx = Math.max(19, rr * 0.5);
    grp.rotation.y = Math.acos(Math.min(1, rx / rr));
    const tube = Math.max(3, rr * 0.07);
    let dashTex: THREE.Texture | null = null;
    if (st.dash.length) { dashTex = keep(dashTexFor(st.dash, false)); dashTex.wrapS = THREE.RepeatWrapping; dashTex.repeat.set(Math.max(4, Math.round((2 * Math.PI * rr) / (st.dash.reduce((a, b) => a + b, 0) * 1.6))), 1); }
    const main = keep(new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.55, roughness: 0.3, metalness: 0.35, transparent: true, alphaMap: dashTex, alphaTest: dashTex ? 0.5 : 0 }));
    const inner = keep(new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#ffffff', emissiveIntensity: 0.35, roughness: 0.3, transparent: true }));
    const halo = keep(new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.2, depthWrite: false }));
    const t1 = new THREE.Mesh(keep(new THREE.TorusGeometry(rr, tube, 12, 96)), main); t1.castShadow = shadows;
    const t2 = new THREE.Mesh(keep(new THREE.TorusGeometry(rr - tube * 1.5, tube * 0.32, 8, 96)), inner);
    const t3 = new THREE.Mesh(keep(new THREE.TorusGeometry(rr, tube * 2.6, 10, 96)), halo);
    grp.add(t1, t2, t3); scene.add(grp);
    return { g: grp, mats: [main, inner], halo, r0: rr, color, missed: false, dashTex };
  });

  // ------------------------------------------------------------------------------------------------ hazards
  interface Hazard { o: ObstacleLike; g: THREE.Group; birds?: { l: THREE.Object3D; r: THREE.Object3D }[]; flash?: THREE.Material[]; beacon?: THREE.Mesh }
  const birdMat = keep(new THREE.MeshStandardMaterial({ color: '#25282c', roughness: 0.8, side: THREE.DoubleSide }));
  const stormMats = cloudTex.map((t) => keep(new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, color: '#4d535c', fog: true })));
  const hazards: Hazard[] = setup.obstacles.map((o, oi) => {
    const g = new THREE.Group(); scene.add(g);
    const h: Hazard = { o, g };
    if (o.type === 'balloon') {
      const rx = o.r - 2; const ry = o.r + 2; const pts: THREE.Vector2[] = [];
      for (let i = 0; i <= 24; i++) { const a = (i / 24) * Math.PI; const y = -Math.cos(a) * ry; const w = Math.sin(a) * rx * (y < 0 ? 0.55 + 0.45 * Math.pow(Math.sin(a), 0.6) : 1); pts.push(new THREE.Vector2(Math.max(rx * 0.22, w), y)); }
      const stripes = keep(canvasTex(256, 8, (c) => { const cols = ['#d6453d', '#f4f1ea', '#f2b705', '#d6453d', '#2f6fb5', '#f4f1ea', '#f2b705', '#2f6fb5']; cols.forEach((col, i) => { c.fillStyle = col; c.fillRect(i * 32, 0, 32, 8); }); }));
      stripes.repeat.set(2, 1); stripes.wrapS = THREE.RepeatWrapping;
      const env = new THREE.Mesh(keep(new THREE.LatheGeometry(pts, 32)), keep(new THREE.MeshStandardMaterial({ map: stripes, roughness: 0.65, side: THREE.DoubleSide })));
      env.position.y = 4; env.castShadow = shadows; g.add(env);
      const basket = new THREE.Mesh(keep(new THREE.BoxGeometry(12, 9, 12)), keep(new THREE.MeshStandardMaterial({ map: T.wood, color: '#a8784a', roughness: 0.9 }))); basket.position.y = -(o.r + 12.5); g.add(basket);
      const lg = new THREE.BufferGeometry().setFromPoints([[-8, -8], [-5, 5], [8, -8], [5, 5]].flatMap(([x, z]) => [new THREE.Vector3(x, -ry * 0.75 + 4, z), new THREE.Vector3(x * 0.6, -(o.r + 8), z * 0.6)]));
      g.add(new THREE.LineSegments(keep(lg), keep(new THREE.LineBasicMaterial({ color: '#4a3b2c' }))));
    } else if (o.type === 'birds') {
      h.birds = [];
      for (const [bx, by] of [[0, 0], [-16, 10], [14, 12]] as const) {
        const b = new THREE.Group(); b.position.set(bx, -by, (bx * 0.7) % 9); g.add(b);
        const body = new THREE.Mesh(keep(new THREE.SphereGeometry(1, 10, 6)), birdMat); body.scale.set(5, 1.6, 1.6); b.add(body);
        const wingG = keep(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(2, 0, 0), new THREE.Vector3(-2.5, 0, 0), new THREE.Vector3(-1, 0, 10)])); wingG.computeVertexNormals();
        const l = new THREE.Group(); const r = new THREE.Group(); l.add(new THREE.Mesh(wingG, birdMat)); const rm = new THREE.Mesh(wingG, birdMat); rm.scale.z = -1; r.add(rm); b.add(l, r);
        h.birds.push({ l, r });
      }
    } else if (o.type === 'storm') {
      h.flash = [];
      for (let i = 0; i < 9; i++) {
        const m = stormMats[i % 3].clone(); keep(m); h.flash.push(m);
        const p = new THREE.Mesh(keep(new THREE.PlaneGeometry(1, 1)), m); const s = (o.r * 2.4 + 40) * (0.7 + hash2(oi, i) * 0.6);
        p.scale.set(s * 1.4, s, 1); p.position.set((hash2(i, oi) - 0.5) * o.r * 2.2, (hash2(oi + 7, i) - 0.4) * o.r * 1.2, (i - 4) * 14 - 40); p.renderOrder = 2; g.add(p);
      }
    } else {
      const band = keep(canvasTex(32, 256, (c) => { for (let i = 0; i < 8; i++) { c.fillStyle = i % 2 ? '#f4f4f0' : '#d6453d'; c.fillRect(0, i * 32, 32, 32); } c.globalCompositeOperation = 'destination-out'; c.lineWidth = 3; for (let y = -32; y < 288; y += 16) { c.beginPath(); c.moveTo(5, y); c.lineTo(27, y + 16); c.moveTo(27, y); c.lineTo(5, y + 16); c.stroke(); } c.globalCompositeOperation = 'destination-out'; c.fillRect(8, 0, 16, 256); }));
      band.wrapT = THREE.RepeatWrapping; band.repeat.set(1, Math.max(1, o.h / 112));
      const mast = new THREE.Mesh(keep(new THREE.BoxGeometry(12, o.h, 12)), keep(new THREE.MeshStandardMaterial({ map: band, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.6, metalness: 0.4 })));
      mast.position.y = -o.h / 2; mast.castShadow = shadows; g.add(mast);
      const beacon = new THREE.Mesh(keep(new THREE.SphereGeometry(4, 10, 8)), keep(new THREE.MeshBasicMaterial({ color: '#ff3b30', toneMapped: false }))); beacon.position.y = 4; g.add(beacon); h.beacon = beacon;
      const wires = new THREE.BufferGeometry().setFromPoints([[-1, -1], [1, -1], [0, 1]].flatMap(([sx, sz]) => [new THREE.Vector3(0, -o.h * 0.2, 0), new THREE.Vector3(sx * o.h * 0.45, -o.h, sz * o.h * 0.35)]));
      g.add(new THREE.LineSegments(keep(wires), keep(new THREE.LineBasicMaterial({ color: '#59616b', transparent: true, opacity: 0.6 }))));
    }
    return h;
  });

  // ------------------------------------------------------------------------------------------------ landing aids
  // On the runway the mission lands on: approach lights leading in, touchdown-zone bars, runway numbers and the four
  // approach-slope lights beside the aiming point, which show white over red when the aircraft is on the glide path.
  const papiLamps: THREE.MeshBasicMaterial[] = [];
  let rabbit: THREE.Mesh | null = null; let alsStart = 0;
  if (setup.approach) {
    const [a, b] = setup.approach;
    // Lamps and poles are collected and drawn as a few instanced meshes (one draw call each).
    const lampPts: { x: number; y: number; z: number; r: number; red: boolean }[] = []; const polePts: { x: number; y: number; h: number }[] = [];
    const lamp = (x: number, z: number, r: number, mat: THREE.Material, y = 4) => { lampPts.push({ x, y, z, r, red: mat === red }); };
    const alsGeo = keep(new THREE.SphereGeometry(1, 10, 8));
    const white = keep(new THREE.MeshBasicMaterial({ color: lowLight ? '#fff6dc' : '#f4f1e6', toneMapped: !lowLight }));
    const red = keep(new THREE.MeshBasicMaterial({ color: lowLight ? '#ff4030' : '#c9b3ad', toneMapped: !lowLight }));
    const poleM = keep(new THREE.MeshStandardMaterial({ color: '#d7d9dc', roughness: 0.6 }));
    const poleG = keep(new THREE.CylinderGeometry(0.8, 0.8, 1, 6)); poleG.translate(0, 0.5, 0);
    alsStart = a - 60;
    for (let x = a - 60, i = 0; x > a - 900; x -= 60, i++) {
      const gy = Math.max(0, heightAt(tc, x, 0)); const yy = gy + 4 + i * 0.6;
      polePts.push({ x, y: gy, h: yy - gy });
      for (let z = -12; z <= 12; z += 6) lamp(x, z, lowLight ? 2.8 : 1.6, white, yy);
      if (i === 4) for (let z = -66; z <= 66; z += 8) if (Math.abs(z) > 14) lamp(x, z, lowLight ? 2.6 : 1.5, white, yy);
      if (i < 3) for (const z of [-24, 24]) lamp(x, z, lowLight ? 2.4 : 1.4, red, yy);
    }
    const m4a = new THREE.Matrix4(); const qa = new THREE.Quaternion(); const va = new THREE.Vector3(); const sa = new THREE.Vector3();
    for (const isRed of [false, true]) {
      const pts = lampPts.filter((p) => p.red === isRed);
      const im = new THREE.InstancedMesh(alsGeo, isRed ? red : white, pts.length);
      pts.forEach((p, i) => { m4a.compose(va.set(p.x, p.y, p.z), qa, sa.setScalar(p.r)); im.setMatrixAt(i, m4a); });
      statics.add(im);
    }
    const poles = new THREE.InstancedMesh(poleG, poleM, polePts.length);
    polePts.forEach((p, i) => { m4a.compose(va.set(p.x, p.y, 0), qa, sa.set(1, Math.max(0.1, p.h), 1)); poles.setMatrixAt(i, m4a); });
    statics.add(poles);
    // The running "rabbit" flash that races towards the threshold.
    rabbit = new THREE.Mesh(alsGeo, keep(new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false, transparent: true, opacity: 0.95 }))); rabbit.scale.setScalar(5); statics.add(rabbit);
    // Runway numbers, read from the approach end and from the far end.
    const num = (txt: string, x: number, flip: boolean) => {
      const tx = keep(canvasTex(128, 256, (c) => { c.clearRect(0, 0, 128, 256); c.fillStyle = '#ffffff'; c.font = 'bold 150px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.save(); c.translate(64, 128); c.rotate(Math.PI / 2); c.fillText(txt, 0, 0); c.restore(); }));
      const m = new THREE.Mesh(keep(new THREE.PlaneGeometry(90, 70)), keep(new THREE.MeshStandardMaterial({ map: tx, transparent: true, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, depthWrite: false })));
      m.rotation.x = -Math.PI / 2; if (flip) m.rotation.z = Math.PI; m.position.set(x, 1, 0); statics.add(m);
    };
    const rwNo = 9 + (def.seed % 9);
    num(String(rwNo).padStart(2, '0'), a + 170, false);
    num(String(rwNo + 18).padStart(2, '0'), b - 170, true);
    // Approach-slope lights: four lamp boxes on the far side of the runway, beside the aiming point.
    const boxM = keep(new THREE.MeshStandardMaterial({ color: '#2b2f35', roughness: 0.7 }));
    for (let i = 0; i < 4; i++) {
      const z = -RW - 40 - i * 18; const x = a + setup.aim - 10;
      const housing = new THREE.Mesh(keep(new THREE.BoxGeometry(10, 8, 12)), boxM); housing.position.set(x, 5, z); statics.add(housing);
      const lm = keep(new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false }));
      const face = new THREE.Mesh(keep(new THREE.CircleGeometry(4.2, 16)), lm); face.rotation.y = -Math.PI / 2; face.position.set(x - 5.2, 5.5, z); statics.add(face);
      const glow = new THREE.Mesh(keep(new THREE.SphereGeometry(5, 10, 8)), keep(new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false, transparent: true, opacity: 0.35, depthWrite: false }))); glow.position.copy(face.position); statics.add(glow);
      papiLamps.push(lm, glow.material as THREE.MeshBasicMaterial);
    }
  }

  // ------------------------------------------------------------------------------------------------ city
  // Buildings for the city at dusk: low blocks near the airport, towers downtown, windows lit as the light fades.
  const cityOn = land === 'city';
  const bTypes = cityOn ? [
    { w: [110, 170], h: [40, 110], rx: 3, ry: 2, glass: false },
    { w: [80, 120], h: [140, 300], rx: 2, ry: 5, glass: false },
    { w: [70, 100], h: [320, 700], rx: 2, ry: 10, glass: true },
  ] : [];
  const MAX_B = 700;
  const bMeshes = bTypes.map((bt, ti) => {
    const facade = (lit: boolean) => keep(canvasTex(128, 128, (c) => {
      // Walls are near white (each building gets its own tint); windows are dark glass, a few lit at dusk.
      c.fillStyle = lit ? '#000000' : bt.glass ? '#4a5d72' : '#e4e2dd'; c.fillRect(0, 0, 128, 128);
      if (bt.glass && !lit) { for (let yy = 0; yy < 8; yy++) { c.fillStyle = '#c9d2da'; c.fillRect(0, yy * 16, 128, 2); } }
      for (let yy = 0; yy < 8; yy++) for (let xx = 0; xx < 6; xx++) {
        const on = hash2(xx + ti * 17, yy) > 0.7;
        c.fillStyle = lit ? (on ? (hash2(xx, yy + 9) > 0.5 ? '#ffcf86' : '#ffe2b0') : '#000000') : bt.glass ? (hash2(xx, yy) > 0.5 ? '#2a3a4c' : '#33475c') : '#56606b';
        if (bt.glass) c.fillRect(xx * 21 + 1, 3 + yy * 16, 20, 12); else c.fillRect(7 + xx * 20, 5 + yy * 16, 10, 8);
      }
      c.fillStyle = lit ? '#000000' : '#6b6e72'; c.fillRect(0, 0, 4, 4); // roof patch, read by the top faces
    }));
    const map = facade(false); const em = facade(true);
    for (const t2 of [map, em]) { t2.wrapS = t2.wrapT = THREE.RepeatWrapping; t2.repeat.set(bt.rx, bt.ry); t2.anisotropy = aniso; }
    const g = keep(new THREE.BoxGeometry(1, 1, 1)); g.translate(0, 0.5, 0);
    // Top and bottom faces sample the plain roof patch instead of windows.
    const uv = g.attributes.uv as THREE.BufferAttribute;
    for (let i = 8; i < 16; i++) uv.setXY(i, 0.01 / bt.rx, 0.995 / bt.ry);
    const m = keep(new THREE.MeshStandardMaterial({ map, emissiveMap: em, emissive: '#ffffff', emissiveIntensity: lowLight ? 0.55 : 0, roughness: bt.glass ? 0.18 : 0.75, metalness: bt.glass ? 0.5 : 0.05 }));
    const im = new THREE.InstancedMesh(g, m, MAX_B); im.frustumCulled = false; im.count = 0; im.castShadow = shadows; im.receiveShadow = shadows;
    im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAX_B * 3), 3);
    scene.add(im); return im;
  });
  function scatterCity(cx: number, halfW: number) {
    if (!cityOn) return;
    const counts = bTypes.map(() => 0);
    for (let li = 0; li < 14; li++) {
      const Z = -700 * Math.pow(14, li / 13);
      const kd = (CAM_D - Z) / CAM_D; const sp = 150 * Math.pow(kd, 0.75); const w = halfW * kd * 1.08;
      const i0 = Math.floor((cx - w) / sp); const i1 = Math.ceil((cx + w) / sp);
      for (let i = i0; i <= i1; i++) {
        const X = (i + hash2(i, li + 500) * 0.5) * sp; const Zj = Z - hash2(li, i + 501) * 260 * Math.sqrt(kd);
        if (flatDistance(tc, X) < 700 && Zj > -1600) continue;
        const down = smooth(0.45, 0.75, fbm(X / 7000 + tc.seed, Zj / 5000, 3));
        if (hash2(i + 502, li) > 0.55 + down * 0.4) continue;
        const r = hash2(i + 503, li);
        let ti = r < 0.25 + down * 0.55 ? (down > 0.45 && hash2(i, li + 504) > 0.35 ? 2 : 1) : 0;
        // Low blocks near the airport, mid-rise further out, towers only downtown in the distance.
        if (Zj > -1500) ti = 0; else if (Zj > -2600 && ti === 2) ti = 1;
        if (counts[ti] >= MAX_B) continue;
        const bt = bTypes[ti];
        const bw = bt.w[0] + hash2(i, li + 505) * (bt.w[1] - bt.w[0]);
        const nearCut = 0.35 + 0.65 * smooth(800, 3500, -Zj);
        const bh = (bt.h[0] + hash2(i, li + 506) * (bt.h[1] - bt.h[0])) * (ti === 2 ? 0.6 + down * 0.6 : 1) * nearCut;
        const gy = heightAt(tc, X, Zj);
        m4.compose(v3.set(X, gy - 2, Zj), q.identity(), s3.set(bw, bh, bw * (0.8 + hash2(i, li + 507) * 0.5)));
        const im = bMeshes[ti]; im.setMatrixAt(counts[ti], m4);
        // Wall colours: pale concrete, sand, brick red, grey; glass towers stay close to their own colour.
        const pal = [[0.95, 0.93, 0.88], [0.86, 0.78, 0.66], [0.72, 0.46, 0.38], [0.7, 0.72, 0.74], [0.9, 0.86, 0.8]][Math.floor(hash2(i, li + 508) * 5)];
        const tone = 0.85 + hash2(i, li + 509) * 0.2;
        if (ti === 2) im.setColorAt(counts[ti]++, col.setRGB(tone, tone, tone));
        else im.setColorAt(counts[ti]++, col.setRGB(pal[0] * tone, pal[1] * tone, pal[2] * tone));
      }
    }
    bMeshes.forEach((im, ti) => { im.count = counts[ti]; im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; });
  }

  // ------------------------------------------------------------------------------------------------ tornado
  // An arcade funnel beside the route: a spinning, tapering column of cloud with dust churning at its foot.
  let funnel: THREE.Group | null = null; const funnelTex: THREE.Texture[] = [];
  if (setup.tornado) {
    funnel = new THREE.Group();
    const H = 1700;
    const prof: THREE.Vector2[] = []; for (let i = 0; i <= 24; i++) { const f2 = i / 24; prof.push(new THREE.Vector2(24 + 330 * Math.pow(f2, 2.4) + 10 * Math.sin(f2 * 9), f2 * H)); }
    for (let layer = 0; layer < 2; layer++) {
      const tx = keep(canvasTex(256, 256, (c) => {
        // A dark, dense column (darker than the storm sky behind it) with lighter and darker swirling bands.
        c.fillStyle = layer ? 'rgba(70,66,62,0.45)' : 'rgba(34,36,40,0.88)'; c.fillRect(0, 0, 256, 256);
        for (let i = 0; i < 140; i++) {
          const x = hash2(i, 61 + layer) * 256; const y = hash2(i, 62 + layer) * 256; const wdt = 20 + hash2(i, 63) * 70;
          const light = hash2(i, 66) > 0.5;
          c.strokeStyle = light ? `rgba(128,124,120,${0.35 + hash2(i, 64) * 0.4})` : `rgba(18,19,22,${0.4 + hash2(i, 64) * 0.4})`; c.lineWidth = 3 + hash2(i, 65) * 9;
          for (const ox of [-256, 0, 256]) { c.beginPath(); c.moveTo(x + ox, y); c.bezierCurveTo(x + ox + wdt * 0.3, y - 12, x + ox + wdt * 0.7, y + 12, x + ox + wdt, y - 4); c.stroke(); }
        }
      }));
      tx.wrapS = tx.wrapT = THREE.RepeatWrapping; tx.repeat.set(3, 4); funnelTex.push(tx);
      const fm = new THREE.Mesh(keep(new THREE.LatheGeometry(prof, 40)), keep(new THREE.MeshStandardMaterial({ map: tx, transparent: true, depthWrite: false, side: THREE.DoubleSide, color: '#ffffff', roughness: 1 })));
      fm.scale.setScalar(layer ? 1.08 : 1); fm.renderOrder = 2; funnel.add(fm);
    }
    const dust = new THREE.Mesh(keep(new THREE.SphereGeometry(1, 20, 10)), keep(new THREE.MeshStandardMaterial({ color: '#7a6a58', transparent: true, opacity: 0.55, depthWrite: false, roughness: 1 })));
    dust.scale.set(150, 60, 150); funnel.add(dust);
    const wall = new THREE.Mesh(keep(new THREE.SphereGeometry(1, 24, 10)), keep(new THREE.MeshStandardMaterial({ color: '#3d4148', roughness: 1 })));
    wall.scale.set(900, 160, 700); wall.position.y = H + 60; funnel.add(wall);
    const tz = -380 - Math.abs(setup.tornado.lat) * 4;
    funnel.position.set(setup.tornado.x, heightAt(tc, setup.tornado.x, tz), tz);
    // PREVIEW ONLY: a plain red test column next to the funnel.
    const test = new THREE.Mesh(new THREE.CylinderGeometry(60, 60, 1500, 16), new THREE.MeshBasicMaterial({ color: '#ff0000' })); test.position.set(setup.tornado.x + 300, 750, -300); scene.add(test);
    const test2 = new THREE.Mesh(new THREE.LatheGeometry(funnel.children[0] instanceof THREE.Mesh ? [new THREE.Vector2(50, 0), new THREE.Vector2(300, 1500)] : [], 24), new THREE.MeshBasicMaterial({ color: '#00ff00', side: THREE.DoubleSide })); test2.position.set(setup.tornado.x - 400, 0, -560); scene.add(test2);
    scene.add(funnel);
    console.warn('PREVIEW tornado at', setup.tornado.x, tz, funnel.position.y, 'len', def.length); // PREVIEW ONLY
  }

  // ------------------------------------------------------------------------------------------------ aircraft
  const craft: Craft = buildCraft(setup.ac, setup.livery);
  const long = setup.ac.kind === 'airliner' ? 1.5 : setup.ac.kind === 'turboprop' ? 1.3 : setup.ac.kind === 'jet' ? 1.15 : 1;
  const k = (60 * setup.ac.size * long) / craft.length;
  const plane = new THREE.Group(); plane.rotation.order = 'YZX'; scene.add(plane);
  craft.group.scale.setScalar(k);
  // Wheels 14 px below the centre, where the 2D game puts them.
  const box3 = new THREE.Box3().setFromObject(craft.group);
  craft.group.position.y = -14 - box3.min.y;
  plane.add(craft.group);
  craft.group.traverse((o) => { if ((o as THREE.Mesh).isMesh) o.castShadow = shadows; });
  // Landing light: a beam ahead and down from the nose when the gear is down in poor light, and a glow at the lamp.
  const landSpot = new THREE.SpotLight('#fff4dc', 0, 1600, 0.32, 0.5, 1.2);
  const landGlow = new THREE.Mesh(keep(new THREE.SphereGeometry(4, 10, 8)), keep(new THREE.MeshBasicMaterial({ color: '#fff6e0', toneMapped: false, transparent: true, opacity: 0.9, depthWrite: false })));
  if (lowLight) {
    landSpot.position.set(30 * setup.ac.size, -4, 0); landSpot.target.position.set(600, -260, 0);
    plane.add(landSpot); plane.add(landSpot.target);
    landGlow.position.set(32 * setup.ac.size, -5, 8); plane.add(landGlow);
  }

  // ------------------------------------------------------------------------------------------------ environment light
  let envRT: THREE.WebGLRenderTarget | null = null;
  const pmrem = new THREE.PMREMGenerator(renderer);
  const skyScene = new THREE.Scene(); const skyClone = new THREE.Mesh(skyGeo, skyMat); skyScene.add(skyClone);

  /** Horizon colour, sampled from the photographed sky the way the shader reads it, so the fog melts into the sky. */
  function fogFromSky(img: HTMLImageElement) {
    const cv = document.createElement('canvas'); cv.width = 512; cv.height = 128; const c = cv.getContext('2d', { willReadFrequently: true })!;
    c.drawImage(img, 0, 0, 512, 128);
    const data = c.getImageData(0, 112, 512, 14).data;
    const u0 = ((rot % 1) + 1) % 1; let r = 0; let g = 0; let b = 0; let n = 0;
    for (let y = 0; y < 14; y++) for (let du = -0.12; du <= 0.12; du += 0.01) {
      const x = Math.floor((((u0 + du) % 1) + 1) % 1 * 512); const i = (y * 512 + x) * 4;
      r += Math.pow(data[i] / 255, 2.2); g += Math.pow(data[i + 1] / 255, 2.2); b += Math.pow(data[i + 2] / 255, 2.2); n++;
    }
    const bright = skyU.bright.value * skyU.range.value;
    let lin: [number, number, number] = [(r / n) * bright * look.tint[0], (g / n) * bright * look.tint[1], (b / n) * bright * look.tint[2]];
    const l = 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
    lin = lin.map((v, i) => v + (l * [0.96, 0.98, 1.03][i] - v) * look.desat) as [number, number, number];
    // A little brighter and paler than the sky just above the horizon: haze.
    lin = lin.map((v) => v * 1.06 + l * 0.08) as [number, number, number];
    if (look.night) lin = lin.map((v, i) => Math.max(v, [0.012, 0.016, 0.03][i])) as [number, number, number];
    skyU.fogLin.value.set(...lin);
    const out = aces(lin, look.exposure);
    fog.color.setRGB(out[0], out[1], out[2], THREE.LinearSRGBColorSpace);
    renderer.setClearColor(fog.color);
  }

  const skyLoad = loadImage(`${ART}sky/${look.sky}.webp`).then((img) => {
    const t = keep(new THREE.Texture(img)); t.flipY = false; t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.ClampToEdgeWrapping; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
    skyU.skyTex.value = t;
    fogFromSky(img);
  });

  Promise.all([skyLoad, atlasLoad, ...texLoads]).then(async () => {
    if (disposed || isFailed) return;
    envRT = pmrem.fromScene(skyScene, 0, 1, 2000);
    scene.environment = envRT.texture;
    scene.environmentIntensity = look.ambient * (look.night ? 0.6 : 1.05);
    try { await renderer.compileAsync(scene, camera); } catch { /* compiles on first frame instead */ }
    if (!disposed) isReady = true;
  }).catch(() => { isFailed = true; });

  // ------------------------------------------------------------------------------------------------ per-frame placement
  const m4 = new THREE.Matrix4(); const q = new THREE.Quaternion(); const v3 = new THREE.Vector3(); const s3 = new THREE.Vector3(); const col = new THREE.Color();
  let lastCx = NaN; let lastHalf = NaN;
  let smCy = NaN;

  function scatterTrees(cx: number, halfW: number, lite: boolean) {
    let n = 0; let g = 0; let l = 0;
    const layers = lite ? 18 : 30;
    if (look.trees > 0 || lampsOn) for (let li = 0; li < layers; li++) {
      const f = li / (layers - 1); const Z = -420 * Math.pow(18, f) - (li % 2) * 40;
      const kd = (CAM_D - Z) / CAM_D; const sp = (lite ? 70 : 50) * kd; const w = halfW * kd * 1.08;
      const i0 = Math.floor((cx - w) / sp); const i1 = Math.ceil((cx + w) / sp);
      for (let i = i0; i <= i1; i++) {
        const hsh = hash2(i, li * 131 + 7);
        const X = (i + hsh) * sp; const Zj = Z - hash2(li, i) * 160 * kd;
        const h = heightAt(tc, X, Zj);
        if (lampsOn && n < MAX_TREES && l < MAX_LAMPS) {
          const town = land === 'city' ? (Zj < -900 ? 0.75 + 0.2 * fbm(X / 900, Zj / 700, 2) : 0) : fbm(X / 3000 + 9, Zj / 2500, 2);
          if (town > 0.6 && hash2(i * 3, li) < (town - 0.6) * 4 && Zj < -400 && (look.relief !== 'sea' || Zj > shoreZ(tc, X))) {
            const s = 4.2 * kd; m4.compose(v3.set(X, h + 2 * kd, Zj), q.identity(), s3.set(s, s, 1)); lamps.setMatrixAt(l++, m4);
          }
        }
        if (!look.trees || n >= MAX_TREES) continue;
        const d = treeDensity(tc, X, Zj, h);
        if (d <= 0 || hash2(i + 91, li) > d) continue;
        const kind = hash2(i, li + 3);
        const shrub = land === 'dunes' || land === 'beach' || land === 'canyon' || kind > 0.82;
        const slot = shrub ? 3 + (kind > 0.91 ? 1 : 0) : Math.floor(kind * 3.6) % 3;
        const height = shrub ? 22 + hash2(i, li + 5) * 16 : 80 + hash2(i, li + 9) * 60;
        const width = shrub ? height : height * 0.5;
        m4.compose(v3.set(X, h - 3, Zj), q.identity(), s3.set(width * (hash2(i, li) > 0.5 ? 1 : -1), height, 1));
        trees.setMatrixAt(n, m4); treeSlot.setX(n, slot);
        const shade = 1.05 + hash2(i + 5, li) * 0.4; const snowy = land === 'snow' ? 1.25 : 1;
        trees.setColorAt(n, col.setRGB(shade * snowy * (look.night ? 0.5 : 1), shade * (look.night ? 0.5 : 1) * (land === 'snow' ? 1.2 : 1), shade * snowy * (look.night ? 0.6 : 1)));
        n++;
      }
    }
    trees.count = n; trees.instanceMatrix.needsUpdate = true; treeSlot.needsUpdate = true; if (trees.instanceColor) trees.instanceColor.needsUpdate = true;
    lamps.count = l; lamps.instanceMatrix.needsUpdate = true;
    if (grassOn) {
      // Grass in front of the flight line, short enough that it never covers the aircraft or the ground line.
      for (let li = 0; li < 7 && g < MAX_GRASS; li++) {
        const Z = 70 + li * 55; const kd = (CAM_D - Z) / CAM_D; const sp = 30 * kd; const w = halfW * kd * 1.1;
        const i0 = Math.floor((cx - w) / sp); const i1 = Math.ceil((cx + w) / sp);
        const cyMin = 70;
        const hMax = cyMin * (Z / CAM_D) * 0.75;
        for (let i = i0; i <= i1 && g < MAX_GRASS; i++) {
          const X = (i + hash2(i, li + 40)) * sp;
          if (tc.flats.some(([a, b]) => X > a + 150 && X < b - 850) || hash2(i, li + 77) > 0.7) continue;
          const Zj = Z + hash2(li, i) * 40;
          const hh = Math.min(hMax, 10 + hash2(i, li) * 14); const ww = hh * 2.2;
          m4.compose(v3.set(X, heightAt(tc, X, Zj) - 1, Zj), q.identity(), s3.set(ww, hh, 1)); grass.setMatrixAt(g, m4);
          const sh = 0.7 + hash2(i + 3, li) * 0.4; grass.setColorAt(g, col.setRGB(sh, sh, sh * 0.9)); g++;
        }
      }
      grass.count = g; grass.instanceMatrix.needsUpdate = true; if (grass.instanceColor) grass.instanceColor.needsUpdate = true;
    }
  }

  function scatterClouds(cx: number, halfW: number) {
    const counts = [0, 0, 0];
    const cover = look.clouds;
    if (cover > 0) for (let li = 0; li < 9; li++) {
      const Z = -2500 * Math.pow(12, li / 8); const kd = (CAM_D - Z) / CAM_D; const sp = 900 * kd; const w = halfW * kd * 1.2;
      const i0 = Math.floor((cx - w) / sp); const i1 = Math.ceil((cx + w) / sp);
      for (let i = i0; i <= i1; i++) {
        if (hash2(i, li + 300) > cover * 0.55) continue;
        const v = Math.floor(hash2(i, li + 301) * 3); if (counts[v] >= MAX_CLOUDS) continue;
        const X = (i + hash2(i, li + 302)) * sp; const Y = (500 + hash2(i, li + 303) * 1900) * kd * 0.55 + (def.env === 'sky' ? 0 : 300 * kd);
        const sz = (700 + hash2(i, li + 304) * 900) * kd * 0.9;
        m4.compose(v3.set(X, Y, Z), q.identity(), s3.set(sz * 1.6, sz, 1)); clouds[v].setMatrixAt(counts[v]++, m4);
      }
    }
    clouds.forEach((c, i) => { c.count = counts[i]; c.instanceMatrix.needsUpdate = true; });
  }

  let lastZfg = NaN; let pending = 0; let pendCx = 0;
  function render(f: WorldFrame) {
    if (!isReady || isFailed || disposed) return;
    const { VW, VH, oy, cam } = f;
    const planeY = ground - f.plane.y;
    const wantCy = cameraHeight(planeY);
    smCy = Number.isNaN(smCy) || f.still ? wantCy : smCy + (wantCy - smCy) * Math.min(1, f.dt * 1.6);
    const fr = frustumFor(cam, VW, VH, oy, ground, smCy, camera.near);
    camera.position.set(fr.cx, fr.cy, CAM_D);
    camera.projectionMatrix.makePerspective(fr.left, fr.right, fr.top, fr.bottom, camera.near, camera.far);
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    sky.position.copy(camera.position);
    skyU.time.value = f.t; skyU.flash.value = f.flash;
    flashLight.intensity = f.flash * 2.2;
    fog.density = look.fog + f.fog * 2.2e-4;

    // Terrain, trees and clouds are built for a stretch wider than the view and rebuilt only when the camera nears its
    // edge, one part per frame, so no frame does all the work. Columns are on a fixed world grid, so nothing jumps.
    const halfW = VW * 0.65;
    const halfB = halfW * 1.2;
    const ybot = ground - VH + oy;
    const kBot = (smCy - ybot) / Math.max(20, smCy);
    // How close to the camera the ground must reach to fill the bottom of the view, in steps so it changes rarely.
    const zFg = Math.min(CAM_D - 60, Math.ceil((CAM_D * (1 - 1 / Math.max(1.01, kBot)) + 80) / 60) * 60 + 60);
    const fg: number[] = [];
    for (let i = 0; i < FG_ROWS; i++) { const w = 1 / CAM_D + (1 / (CAM_D - zFg) - 1 / CAM_D) * (1 - i / (FG_ROWS - 1)); fg.push(CAM_D - 1 / w); }
    fg[FG_ROWS - 1] = 0;
    const nearZ = [...fg, ...NEAR_BACK];
    const cols = Math.ceil((2 * halfB) / 10) + 3;
    if (!nearBand || nearBand.cols !== cols) { if (nearBand) { scene.remove(nearBand.mesh); nearBand.geo.dispose(); } nearBand = makeBand(nearZ.length, cols); nearBand.mesh.visible = !cloudSea; }
    farBand.mesh.visible = !cloudSea;
    const cx = cam + VW / 2;
    if (Number.isNaN(lastCx) || halfW !== lastHalf) {
      // First frame or a resize: everything at once.
      fillBand(nearBand, nearZ, cx, halfB, 10); fillBand(farBand, farZ, cx, halfB, null);
      scatterTrees(cx, halfB, f.lite); scatterCity(cx, halfB); scatterClouds(cx - cloudGroup.position.x, halfB);
      lastCx = cx; lastHalf = halfW; lastZfg = zFg; pending = 0;
    } else if (pending > 0) {
      const part = pending--;
      if (part === 4) fillBand(nearBand, nearZ, pendCx, halfB, 10);
      else if (part === 3) fillBand(farBand, farZ, pendCx, halfB, null);
      else if (part === 2) { scatterTrees(pendCx, halfB, f.lite); scatterCity(pendCx, halfB); }
      else { scatterClouds(pendCx - cloudGroup.position.x, halfB); lastCx = pendCx; }
    } else if (Math.abs(cx - lastCx) > halfW * 0.14) { pendCx = cx; pending = 4; }
    else if (zFg !== lastZfg) { fillBand(nearBand, nearZ, lastCx, halfB, 10); lastZfg = zFg; }
    cloudGroup.position.y = smCy;
    if (water) { water.position.set(cx, -8, -40000 - 150); water.scale.set(halfW * 260, 80000, 1); const wt = water.material as THREE.MeshStandardMaterial; if (wt.normalMap && !f.still) { wt.normalMap.offset.set(f.t * 0.004 * (1 + windK * 4), f.t * 0.006 * (1 + windK * 3)); wt.normalMap.repeat.set(220, 70); } }
    if (cloudSeaMesh) { cloudSeaMesh.position.set(cx, -30, -39000); cloudSeaMesh.scale.set(halfW * 260, 80000, 1); }

    // Sun and its shadow box follow the aircraft.
    sunLight.target.position.set(f.plane.x + 200, 0, -100);
    sunLight.position.copy(sunLight.target.position).addScaledVector(sunV, 5000);
    sunLight.castShadow = shadows && !f.lite;

    // Aircraft.
    plane.position.set(f.plane.x, planeY, 0);
    plane.rotation.set(0.16, 0.3, -f.plane.pitch);
    plane.visible = !f.plane.hidden;
    for (const gObj of craft.gear) gObj.visible = f.plane.gear;
    const spin = f.still ? 0 : (12 + 50 * f.plane.thrust) * f.dt;
    // A spinning propeller reads as a translucent disc; the blades show when it turns slowly.
    const blur = !f.still && (f.plane.flying || f.plane.thrust > 0.25);
    for (const p of craft.props) { p.blades.rotation.x += spin; p.disc.visible = blur; p.blades.visible = !blur; if (blur) p.disc.rotation.x += spin * 0.07; }
    for (const L of craft.lights) {
      const nav = L.kind === 'red' || L.kind === 'green' || L.kind === 'white';
      const on = L.kind === 'strobe' ? (f.t * 1.1) % 1 < 0.06 : L.kind === 'beacon' ? (f.t * 1.4) % 1 < 0.15 : true;
      L.mesh.visible = on && (lowLight || !nav) && !f.still;
      if (f.still && (lowLight && nav)) L.mesh.visible = true;
    }

    // Landing light, flaps and control surfaces.
    const ll = lowLight && !!f.plane.landingLight && !f.plane.hidden;
    landSpot.intensity = ll ? 9e4 : 0; landGlow.visible = ll;
    craft.pose?.(f.plane.flaps ?? 0, f.plane.elev ?? 0, f.still ? 0 : f.t);

    // Wind in the scenery, and the landing aids.
    swayU.uTime.value = f.still ? 0 : f.t;
    if (!f.still) cloudGroup.position.x = f.t * 18 * windK;
    if (papiLamps.length) {
      const n = f.papi ?? -1;
      for (let i = 0; i < 4; i++) {
        const c = n < 0 ? (lowLight ? '#ffe9c0' : '#d8d2c4') : i < n ? '#ffffff' : '#ff2a1a';
        papiLamps[i * 2].color.set(c); papiLamps[i * 2 + 1].color.set(c); papiLamps[i * 2 + 1].opacity = n < 0 ? 0.15 : 0.4;
      }
    }
    if (rabbit) { const ph = f.still ? 0.5 : (f.t * 2) % 1; rabbit.position.set(alsStart - 840 * (1 - ph), 8, 0); rabbit.visible = lowLight || !f.still; }
    if (funnel) {
      if (!f.still) { funnel.children[0].rotation.y = f.t * 2.2; funnel.children[1].rotation.y = -f.t * 1.4; funnelTex.forEach((tx, i) => { tx.offset.set(f.t * (0.3 + i * 0.2), -f.t * 0.25); }); }
      funnel.position.x = (setup.tornado?.x ?? 0) + (f.still ? 0 : Math.sin(f.t * 0.35) * 40);
    }

    // Rings.
    rings.forEach((r, i) => {
      const g = setup.gates[i]; const fx = f.gateFx[i];
      if (g.state === 'hit' && fx.alpha <= 0) { r.g.visible = false; return; }
      r.g.visible = true;
      r.g.scale.setScalar((fx.r / r.r0) * fx.scale);
      if (g.state === 'missed' && !r.missed) {
        r.missed = true; const grey = new THREE.Color('#8a96a5');
        r.mats[0].color.copy(grey); r.mats[0].emissive.copy(grey); r.mats[0].emissiveIntensity = 0.15; r.halo.color.copy(grey);
        const dt = keep(dashTexFor([4, 4], true)); dt.wrapS = THREE.RepeatWrapping; dt.repeat.set(Math.round((2 * Math.PI * r.r0) / 13), 1); r.mats[0].alphaMap = dt; r.mats[0].alphaTest = 0.5; r.mats[0].needsUpdate = true;
      }
      const a = g.state === 'missed' ? 0.5 : g.state === 'hit' ? fx.alpha : 1;
      r.mats.forEach((m) => { m.opacity = a; }); r.halo.opacity = 0.2 * a;
      if (g.state === 'open') r.mats[0].emissiveIntensity = 0.45 + (f.still ? 0 : 0.15 * Math.sin(f.t * 3 + i));
    });

    // Hazards.
    hazards.forEach((h, i) => {
      const yy = f.obstacleY(i);
      h.g.position.set(h.o.x, ground - yy, 0);
      if (h.birds) h.birds.forEach((b, j) => { const fl = f.still ? 0.3 : Math.sin(f.t * 9 + j * 1.7 + h.o.phase) * 0.7; b.l.rotation.x = fl; b.r.rotation.x = -fl; });
      if (h.flash) { const on = f.stormFlash(i); h.flash.forEach((m) => (m as THREE.MeshBasicMaterial).color.set(on ? '#c9cfe0' : '#4d535c')); }
      if (h.beacon) h.beacon.visible = f.still || Math.sin(f.t * 6) > 0;
    });
    if (setup.landing) truck.visible = f.occupied;
    truck.traverse((o) => { if (o.userData.flash) o.visible = f.still || Math.floor(f.t * 4) % 2 === 0; });
    statics.children.forEach((o) => { if (o.userData.sock && !f.still) o.rotation.x = Math.sin(f.t * (5 + windK * 10)) * (0.08 + windK * 0.1); });

    if (funnel && Math.floor(f.t * 2) !== Math.floor((f.t - f.dt) * 2)) console.warn('PREVIEW cam', f.cam, 'plane', f.plane.x, 'funnelx', funnel.position.x, 'vis', funnel.visible); // PREVIEW ONLY
    // PREVIEW ONLY: switch parts off to find what costs the most.
    const off = (typeof localStorage !== 'undefined' && localStorage.getItem('pvOff')) || '';
    if (off) {
      if (off.includes('trees')) trees.visible = false;
      if (off.includes('clouds')) cloudGroup.visible = false;
      if (off.includes('craft')) plane.visible = false;
      if (off.includes('terrain')) { farBand.mesh.visible = false; if (nearBand) nearBand.mesh.visible = false; }
      if (off.includes('shadow')) { sunLight.castShadow = false; }
      if (off.includes('statics')) statics.visible = false;
      if (off.includes('sky')) sky.visible = false;
    }
    renderer.render(scene, camera);
  }

  return {
    ready: () => isReady && !isFailed,
    failed: () => isFailed,
    render(f) { try { render(f); } catch { isFailed = true; } },
    resize(cssW, cssH, left, top, pr) {
      if (disposed) return;
      Object.assign(glCanvas.style, { left: `${left}px`, top: `${top}px`, width: `${cssW}px`, height: `${cssH}px` });
      renderer.setPixelRatio(pr); renderer.setSize(Math.max(1, cssW), Math.max(1, cssH), false);
      lastCx = NaN;
    },
    dispose() {
      disposed = true;
      scene.traverse((o) => { const m = o as THREE.Mesh; if (m.geometry) m.geometry.dispose(); });
      disposables.forEach((d) => { try { d.dispose(); } catch { /* already gone */ } });
      disposeCraft(craft);
      if (nearBand) nearBand.geo.dispose();
      envRT?.dispose(); pmrem.dispose();
      trees.dispose(); grass.dispose(); lamps.dispose(); clouds.forEach((c) => c.dispose());
      renderer.dispose(); renderer.forceContextLoss();
      glCanvas.remove();
      overlay.style.position = prevPos; overlay.style.zIndex = prevZ; overlay.style.background = prevBg;
    },
  };
}
