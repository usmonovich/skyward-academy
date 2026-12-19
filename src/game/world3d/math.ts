// Pure maths for the realistic 3D view of the flight game. No three.js here, so it can be tested in Node.
//
// The 3D view is a "2.5D" picture of the same side-scrolling flight: the simulation, collisions and scoring never change.
// World units are the game's own pixels. X is the world x of the 2D game, Y is height above the base ground line
// (Y = GROUND - y2d) and Z points from the flight towards the camera: the aircraft, rings and hazards all fly in the plane
// Z = 0, the scenery behind them has Z < 0 and a narrow strip of foreground has Z > 0. The camera looks along -Z with an
// off-axis frustum chosen so that the plane Z = 0 lands on the screen exactly where the 2D game draws it.
import type { EnvId } from '../../types';

/** Distance from the camera to the flight plane, in world pixels. Sets how strong the perspective is. */
export const CAM_D = 900;
/** About 7.5 world pixels to the metre: the drawn aircraft are 60 px long for an 8 m trainer. */
export const PX_PER_M = 7.5;

export interface Frustum { cx: number; cy: number; left: number; right: number; top: number; bottom: number; near: number }

/**
 * The off-axis frustum for a 2D view: the screen shows world x from cam to cam + VW and 2D rows -oy to VH - oy.
 * `cy` is the camera height. The returned bounds are on the near plane, as Matrix4.makePerspective expects.
 */
export function frustumFor(cam: number, VW: number, VH: number, oy: number, ground: number, cy: number, near: number): Frustum {
  const cx = cam + VW / 2;
  const yTop = ground + oy; const yBot = ground - VH + oy;
  const k = near / CAM_D;
  return { cx, cy, left: (cam - cx) * k, right: (cam + VW - cx) * k, top: (yTop - cy) * k, bottom: (yBot - cy) * k, near };
}

/** Where a 3D point lands on the 2D view, in the 2D game's own coordinates (x on screen, y2d). Used by tests. */
export function projectTo2D(f: Frustum, ground: number, X: number, Y: number, Z: number): { sx: number; y2d: number } {
  const k = CAM_D / (CAM_D - Z);
  const Xp = f.cx + (X - f.cx) * k; const Yp = f.cy + (Y - f.cy) * k;
  const cam = f.cx + (f.left * CAM_D) / f.near;
  return { sx: Xp - cam, y2d: ground - Yp };
}

/** Camera height: low over the ground for take-off and landing, rising with the aircraft so the scenery shifts with altitude. */
export const cameraHeight = (planeY: number) => 70 + 0.5 * Math.max(0, planeY);

// ---------------------------------------------------------------------------------------------------------------------
// Deterministic noise

export function hash2(x: number, y: number): number {
  let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
export function noise2(x: number, y: number): number {
  const ix = Math.floor(x); const iy = Math.floor(y); let fx = x - ix; let fy = y - iy;
  fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy); const b = hash2(ix + 1, iy); const c = hash2(ix, iy + 1); const d = hash2(ix + 1, iy + 1);
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}
export function fbm(x: number, y: number, oct = 4): number {
  let s = 0; let a = 0.5; let n = 0;
  for (let i = 0; i < oct; i++) { s += a * noise2(x, y); n += a; x = x * 2.03 + 17.1; y = y * 2.03 - 9.4; a *= 0.5; }
  return s / n;
}
/** Ridged noise: sharp crests, for mountain ranges. */
export function ridged(x: number, y: number, oct = 5): number {
  let s = 0; let a = 0.5; let n = 0;
  for (let i = 0; i < oct; i++) { const v = 1 - Math.abs(noise2(x, y) * 2 - 1); s += a * v * v; n += a; x = x * 2.1 + 3.3; y = y * 2.1 - 7.7; a *= 0.5; }
  return s / n;
}
export const smooth = (a: number, b: number, v: number) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

// ---------------------------------------------------------------------------------------------------------------------
// Looks of the fifteen environments

export type SkyKey = 'day' | 'noon' | 'golden' | 'night';
export type Land = 'meadow' | 'farm' | 'alpine' | 'beach' | 'dunes' | 'snow' | 'high' | 'canyon' | 'city';
export type Relief = 'hills' | 'mountains' | 'sea' | 'dunes' | 'plain' | 'canyon';

export interface EnvLook {
  sky: SkyKey;
  /** Multiplies the photographed sky. */
  tint: [number, number, number];
  /** 0 keeps the sky's colour, 1 makes it grey. */
  desat: number;
  /** Sun direction: azimuth (0 straight ahead into the scene, positive to the right) and elevation, radians. */
  sunAz: number; sunEl: number;
  sunColor: [number, number, number]; sun: number;
  /** Strength of the light from the sky (image-based lighting). */
  ambient: number;
  /** Exponential-squared fog density per pixel. */
  fog: number;
  land: Land; relief: Relief;
  /** Tree cover 0..1. */
  trees: number;
  /** Cloud cover of the low overcast deck in the sky, 0 none. */
  deck: number;
  /** Separate cloud puffs in the sky. */
  clouds: number;
  night: boolean;
  exposure: number;
}

const DAY: EnvLook = {
  sky: 'day', tint: [1, 1, 1], desat: 0, sunAz: Math.PI - 0.75, sunEl: 0.66, sunColor: [1, 0.96, 0.9], sun: 3.2, ambient: 1,
  fog: 2.6e-5, land: 'meadow', relief: 'hills', trees: 0.6, deck: 0, clouds: 0.5, night: false, exposure: 0.9,
};

export const ENV_LOOK: Record<EnvId, EnvLook> = {
  sky: { ...DAY, clouds: 1, trees: 0.45 },
  countryside: { ...DAY, land: 'farm', trees: 0.75 },
  airfield: { ...DAY, sky: 'noon', sunEl: 0.83, land: 'farm', relief: 'plain', trees: 0.4 },
  mountains: { ...DAY, sky: 'noon', sunEl: 0.83, land: 'alpine', relief: 'mountains', trees: 0.35, fog: 1.6e-5 },
  coast: { ...DAY, sky: 'noon', sunEl: 0.83, land: 'beach', relief: 'sea', trees: 0.3, fog: 2.2e-5 },
  desert: { ...DAY, sky: 'noon', sunEl: 0.83, tint: [1.12, 1.0, 0.84], land: 'dunes', relief: 'dunes', trees: 0.05, sunColor: [1, 0.93, 0.82], fog: 2.2e-5, clouds: 0.15 },
  sunset: { ...DAY, sky: 'golden', tint: [1.15, 0.78, 0.62], sunAz: -0.32, sunEl: 0.28, sunColor: [1, 0.62, 0.36], sun: 2.6, ambient: 0.75, fog: 3.2e-5, exposure: 1.0 },
  highalt: { ...DAY, sky: 'noon', sunEl: 0.83, tint: [0.78, 0.92, 1.2], land: 'high', relief: 'mountains', trees: 0, fog: 1.0e-5, clouds: 0.2 },
  overcast: { ...DAY, desat: 0.75, tint: [0.62, 0.65, 0.7], deck: 0.85, sun: 0.7, ambient: 1.25, fog: 6e-5, clouds: 0 },
  rain: { ...DAY, desat: 0.85, tint: [0.4, 0.43, 0.48], deck: 1, sun: 0.35, ambient: 1.2, fog: 1.0e-4, clouds: 0, exposure: 1.0 },
  night: { ...DAY, sky: 'night', tint: [0.05, 0.07, 0.13], sunAz: 0.55, sunEl: 0.55, sunColor: [0.62, 0.72, 1], sun: 0.32, ambient: 0.45, night: true, fog: 2.4e-5, clouds: 0.2, exposure: 1.1 },
  golden: { ...DAY, sky: 'golden', sunAz: 0.42, sunEl: 0.28, sunColor: [1, 0.78, 0.5], sun: 3, ambient: 0.85, land: 'farm', exposure: 0.95 },
  arctic: { ...DAY, desat: 0.15, land: 'snow', relief: 'mountains', trees: 0.2, fog: 2.2e-5, clouds: 0.3 },
  // A city at dusk: low warm sun, blue hour sky, lit windows and street lights.
  city: { ...DAY, sky: 'golden', tint: [0.62, 0.62, 0.8], desat: 0.2, sunAz: -0.5, sunEl: 0.2, sunColor: [1, 0.7, 0.48], sun: 1.6, ambient: 0.7, land: 'city', relief: 'plain', trees: 0.3, fog: 3.4e-5, clouds: 0.4, exposure: 0.95 },
  // Red-rock canyon country: mesas, buttes and dry washes under a hard sun.
  canyon: { ...DAY, sky: 'noon', sunEl: 0.83, tint: [1.08, 1, 0.92], land: 'canyon', relief: 'canyon', trees: 0.12, fog: 1.5e-5, clouds: 0.35 },
};

/** Sun (or moon) direction as a unit vector in the 3D world. */
export function sunDirection(look: EnvLook): [number, number, number] {
  const c = Math.cos(look.sunEl);
  return [Math.sin(look.sunAz) * c, Math.sin(look.sunEl), -Math.cos(look.sunAz) * c];
}

// ---------------------------------------------------------------------------------------------------------------------
// Terrain

export interface TerrainCtx {
  look: EnvLook;
  seed: number;
  /** The 2D game's terrain height at world x (pixels above the base ground line). */
  profile: (x: number) => number;
  /** Runways and airports: x ranges kept flat and clear of trees. */
  flats: [number, number][];
}

/** Distance in x from the nearest airport area, 0 inside one. */
export function flatDistance(tc: TerrainCtx, X: number): number {
  let d = Infinity;
  for (const [a, b] of tc.flats) d = Math.min(d, X < a ? a - X : X > b ? X - b : 0);
  return d;
}

/** z of the shoreline on the coast (sea beyond it). Pushed back behind airports so their buildings stand on land. */
export function shoreZ(tc: TerrainCtx, X: number): number {
  const base = -190 - 90 * fbm(X / 1400 + tc.seed, 3.1, 3);
  const airport = 1 - smooth(300, 1400, flatDistance(tc, X));
  return base + (-950 - base) * airport;
}

/** Height of the scenery behind the flight (Z well below 0), before it is blended into the flight profile. */
function backdrop(tc: TerrainCtx, X: number, Z: number): number {
  const s = tc.seed * 0.37; const d = -Z;
  switch (tc.look.relief) {
    case 'mountains': {
      const hills = 90 * fbm(X / 1500 + s, Z / 1500, 4);
      const range = smooth(4000, 16000, d) * 3600 * Math.pow(ridged(X / 11000 + s, Z / 9000 + 4.2, 5), 1.6);
      const foot = smooth(1200, 5000, d) * 380 * ridged(X / 3800 + s, Z / 3000 + 1.3, 4);
      return hills + foot + range;
    }
    case 'dunes': {
      const w = X / 900 + 0.35 * Math.sin(Z / 700 + s) + fbm(X / 2600, Z / 2600 + s, 2) * 1.6;
      const dune = Math.pow(0.5 + 0.5 * Math.sin(w * 3.1), 2.2) * (60 + 150 * fbm(X / 3000 + s, Z / 2400, 3));
      const mesa = smooth(6000, 14000, d) * 1500 * smooth(0.55, 0.62, fbm(X / 9000 + s, Z / 7000, 3));
      return dune * smooth(150, 900, d) + mesa;
    }
    case 'sea': {
      const sh = shoreZ(tc, X);
      if (Z < sh - 20) {
        // Distant headlands rise out of the sea far away.
        const head = smooth(9000, 20000, d) * 1400 * Math.max(0, fbm(X / 7000 + s, Z / 6000, 4) - 0.48) * 3;
        return -60 + head;
      }
      return 30 * fbm(X / 600 + s, Z / 600, 3) * smooth(sh, sh + 60, Z) - 60 * (1 - smooth(sh - 20, sh + 40, Z));
    }
    case 'canyon': {
      // Mesas and buttes: noise cut into flat-topped steps with steep sides, rising to big cliffs in the distance.
      const v = fbm(X / 2600 + s, Z / 2200, 4) + 0.25 * smooth(2500, 12000, d);
      const step1 = smooth(0.5, 0.53, v) * 180; const step2 = smooth(0.61, 0.635, v) * 260; const step3 = smooth(0.7, 0.72, v) * 420;
      const wash = 20 * fbm(X / 500 + s, Z / 500, 2);
      return (step1 + step2 + step3) * smooth(300, 1400, d) + wash;
    }
    case 'plain':
      return 40 * fbm(X / 1800 + s, Z / 1800, 3) + smooth(3000, 14000, d) * 650 * fbm(X / 6000 + s, Z / 5000 + 2, 4);
    default: {
      const near = 120 * fbm(X / 1700 + s, Z / 1700, 4);
      const far = smooth(2500, 14000, d) * 1500 * Math.pow(fbm(X / 7000 + s, Z / 6000 + 2, 5), 1.4);
      return near + far;
    }
  }
}

/**
 * Terrain height at (X, Z). At Z = 0 it is exactly the 2D game's terrain profile, so the aircraft touches the ground
 * where the simulation says it does. In front (Z > 0) it falls away towards the camera, so it never hides the flight.
 * Behind, it blends over a few hundred pixels into the environment's own landscape.
 */
export function heightAt(tc: TerrainCtx, X: number, Z: number): number {
  const p = tc.profile(X);
  if (Z >= 0) {
    const f = Math.max(0, 1 - Z / 220);
    const dip = tc.look.relief === 'sea' ? 0 : -6 * smooth(0, 220, Z);
    return p * f * f + dip;
  }
  const w = smooth(0, 520, -Z);
  // Flat ground around runways and the airport buildings.
  const flat = 1 - smooth(250, 900, flatDistance(tc, X));
  let b = backdrop(tc, X, Z);
  if (flat > 0) {
    const keep = tc.look.relief === 'sea' ? Math.min(b, 2) : 0;
    b += (keep - b) * flat * (1 - smooth(600, 1500, -Z));
  }
  return p * (1 - w) + b * w;
}

/** Whether a tree may stand at (X, Z), and the forest density there (0..1). */
export function treeDensity(tc: TerrainCtx, X: number, Z: number, h: number): number {
  const look = tc.look; if (!look.trees) return 0;
  if (Z > -260) return 0;
  if (flatDistance(tc, X) < 450 && Z > -1100) return 0;
  if (look.relief === 'sea' && Z < shoreZ(tc, X) + 120) return 0;
  if (look.relief === 'mountains' && h > 1500) return 0;
  const n = fbm(X / 2400 + tc.seed, Z / 1800 - tc.seed, 3);
  return smooth(1 - look.trees * 0.8, 1.1 - look.trees * 0.75, n + 0.2);
}
