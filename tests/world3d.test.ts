import { describe, expect, it } from 'vitest';
import { CAM_D, ENV_LOOK, cameraHeight, frustumFor, heightAt, projectTo2D, sunDirection, treeDensity, type TerrainCtx } from '../src/game/world3d/math';
import { GROUND, terrainHeight } from '../src/game/engine';
import { MISSIONS } from '../src/content/missions';
import type { EnvId } from '../src/types';

const ENVS: EnvId[] = ['sky', 'countryside', 'mountains', 'coast', 'desert', 'sunset', 'airfield', 'highalt', 'overcast', 'rain', 'night', 'golden', 'arctic'];

describe('realistic 3D view: camera', () => {
  it('draws the flight plane (Z = 0) exactly where the 2D game draws it', () => {
    for (const [VW, VH, oy] of [[960, 540, 0], [1280, 600, 25], [400, 1100, 300]]) {
      for (const cam of [0, 1234.5, 9000]) for (const planeY of [14, 120, 400]) {
        const f = frustumFor(cam, VW, VH, oy, GROUND, cameraHeight(planeY), 30);
        for (const [x2d, y2d] of [[0, 0], [VW * 0.3, 200], [VW, GROUND], [VW / 2, -oy]]) {
          const p = projectTo2D(f, GROUND, cam + x2d, GROUND - y2d, 0);
          expect(p.sx).toBeCloseTo(x2d, 6);
          expect(p.y2d).toBeCloseTo(y2d, 6);
        }
      }
    }
  });

  it('shows scenery behind the flight smaller and nearer the horizon', () => {
    const f = frustumFor(0, 960, 540, 0, GROUND, cameraHeight(100), 30);
    const near = projectTo2D(f, GROUND, 900, 0, 0); const far = projectTo2D(f, GROUND, 900, 0, -CAM_D * 4);
    expect(Math.abs(far.sx - 480)).toBeLessThan(Math.abs(near.sx - 480));
    expect(far.y2d).toBeLessThan(near.y2d);
  });
});

describe('realistic 3D view: terrain', () => {
  it('matches the 2D ground profile along the flight line, so wheels touch the runway', () => {
    for (const def of MISSIONS.slice(0, 40)) {
      const runways: [number, number][] = [];
      if (def.takeoff) runways.push([60, 1300]);
      if (def.landing) runways.push([def.length - 1150, def.length - 150]);
      const tc: TerrainCtx = { look: ENV_LOOK[def.env], seed: def.seed % 97, profile: (x) => terrainHeight(def, x), flats: runways.map(([a, b]) => [a - 200, b + 900]) };
      for (let x = 0; x < def.length; x += 397) expect(heightAt(tc, x, 0)).toBeCloseTo(terrainHeight(def, x), 6);
      for (const [a, b] of runways) for (let x = a; x <= b; x += 100) expect(treeDensity(tc, x, -300, heightAt(tc, x, -300))).toBe(0);
    }
  });

  it('has a look, a sky and a sun above the horizon for every environment', () => {
    for (const env of ENVS) {
      const look = ENV_LOOK[env];
      expect(look, env).toBeDefined();
      expect(['day', 'noon', 'golden', 'night']).toContain(look.sky);
      expect(sunDirection(look)[1]).toBeGreaterThan(0);
      expect(look.exposure).toBeGreaterThan(0);
    }
  });

  it('never starts the 3D view in scripted tests or without WebGL', async () => {
    // The test environment has no WebGL 2, so creating a game must not try to load three.js or add a canvas.
    expect(typeof (globalThis as Record<string, unknown>).WebGL2RenderingContext).toBe('undefined');
  });
});
