// Skyward Academy 2.0, Batches 4, 6 and 10: a new learner's whole journey through the real store (with a reload),
// pause and restart behaviour, weather never sitting on a mandatory ring, the debrief objectives, and calculator warnings.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MISSIONS, formulaById, getTrack } from '../src/content';
import { buildLevel } from '../src/game/engine';
import { objectives } from '../src/game/analysis';
import { fly, headless } from './helpers/autopilot';

class FakeStorage {
  private m = new Map<string, string>();
  getItem(k: string) { return this.m.has(k) ? this.m.get(k)! : null; }
  setItem(k: string, v: string) { this.m.set(k, String(v)); }
  removeItem(k: string) { this.m.delete(k); }
  clear() { this.m.clear(); }
  key(i: number) { return [...this.m.keys()][i] ?? null; }
  get length() { return this.m.size; }
}
async function boot() { vi.resetModules(); return { store: await import('../src/store/progress'), content: await import('../src/content'), browse: await import('../src/game/browse') }; }

describe('a new learner, start to finish (store integration with a reload)', () => {
  beforeEach(() => { vi.stubGlobal('localStorage', new FakeStorage()); });

  it('passes a lesson, unlocks and flies its mission, earns XP and stars, unlocks the next lesson, and keeps it all after a reload', async () => {
    let { store, content, browse } = await boot();
    const first = getTrack('math')!.modules[0].lessons[0];
    const second = getTrack('math')!.modules[0].lessons[1];
    const mission = content.getMission((first as { missionId: string }).missionId)!;
    expect(content.isUnlocked(second.id, store.getProgress())).toBe(false);
    expect(browse.isOpen(mission, store.getProgress())).toBe(false);

    const gained = store.actions.assessment(first.id, 0.9, true);
    expect(gained).toBeGreaterThan(0);
    expect(browse.isOpen(mission, store.getProgress())).toBe(true);
    expect(content.isUnlocked(second.id, store.getProgress())).toBe(true);

    const flight = fly(mission).result!;
    expect(flight.success).toBe(true);
    const xpBefore = store.getProgress().xp;
    const paid = store.actions.mission(mission, flight);
    expect(paid).toBeGreaterThan(0);
    expect(store.getProgress().xp).toBeGreaterThanOrEqual(xpBefore + paid); // plus the one-off daily challenge bonus on some days
    expect(store.getProgress().missions[mission.id].stars).toBe(flight.stars);
    expect(objectives(mission, flight).find((o) => o.label === 'Collect the rings')!.met).toBe(true);

    ({ store, content, browse } = await boot()); // reload: a fresh module reads the saved data
    const p = store.getProgress();
    expect(p.lessons[first.id].passed).toBe(true);
    expect(p.missions[mission.id].stars).toBe(flight.stars);
    expect(content.isUnlocked(second.id, p)).toBe(true);
  });
});

describe('pause, restart and interruption', () => {
  const def = MISSIONS.find((m) => m.id === 'm-math-units')!;
  it('a paused flight does not move, and resumes where it stopped', () => {
    const { g } = headless(def);
    for (let i = 0; i < 60; i++) g.step(1 / 60);
    g.pause();
    const x = g.snapshot().worldX;
    for (let i = 0; i < 120; i++) g.step(1 / 60);
    expect(g.snapshot().worldX).toBe(x);
    expect(g.snapshot().state).toBe('paused');
    g.resume();
    g.step(1 / 60);
    expect(g.snapshot().worldX).toBeGreaterThan(x);
    g.destroy();
  });
  it('a restarted flight starts clean: no rings, contacts or bonus carried over', () => {
    const a = headless(def);
    for (let i = 0; i < 60 * 30; i++) { a.g.setInput({ y: 1 }); a.g.step(1 / 60); }
    a.g.destroy();
    const b = headless(def);
    expect(b.g.snapshot()).toMatchObject({ worldX: 0, hits: 0, gates: 0, bonus: 0, strikes: 0 });
    b.g.destroy();
  });
  it('input held when the flight is paused does not carry on after a restart', () => {
    const a = headless(def); a.g.setInput({ y: -1, x: 1 }); a.g.pause(); a.g.destroy();
    const b = headless(def); const y0 = b.g.snapshot().y;
    for (let i = 0; i < 30; i++) b.g.step(1 / 60);
    expect(Math.abs(b.g.snapshot().y - y0)).toBeLessThan(2);
    b.g.destroy();
  });
});

describe('hazards never sit on mandatory rings', () => {
  it('no storm cell, balloon or flock overlaps the flyable opening of a ring, on any mission', () => {
    for (const m of MISSIONS) {
      const L = buildLevel(m);
      for (const o of L.obstacles) for (const g of L.gates) {
        const overlap = Math.abs(o.x - g.x) < o.r + 30 && Math.abs(o.y - g.y) < o.r + g.r;
        expect(overlap, `${m.id}: ${o.type} at ${Math.round(o.x)} on the ring at ${Math.round(g.x)}`).toBe(false);
      }
    }
  });
});

describe('debrief objectives use recorded data only', () => {
  it('a flight that did nothing misses its ring objective and says so with the real numbers', () => {
    const m = MISSIONS.find((x) => x.landing && !x.goAround && !x.lateral)!;
    const { g, result } = headless(m);
    for (let i = 0; i < 700 * 60 && !result(); i++) g.step(1 / 60);
    g.destroy();
    const o = objectives(m, result()!);
    const rings = o.find((x) => x.label === 'Collect the rings')!;
    expect(rings.met).toBe(false);
    expect(rings.detail).toMatch(new RegExp(`^${result()!.checkpoints} of ${result()!.total}`));
    expect(o.some((x) => x.label.startsWith('Hold '))).toBe(!!m.speedBand); // a speed line only when the mission has a speed band
  });
});

describe('calculator warnings', () => {
  it('flags a meaningless result instead of showing it as an answer', () => {
    const f = formulaById('max-payload')!;
    const vals = { M: 1000, E: 800, F: 300 };
    expect(f.compute(vals)).toBe(-100);
    expect(f.warn!(vals, f.compute(vals))).toMatch(/over the maximum take-off mass/);
    expect(f.warn!({ M: 1100, E: 700, F: 150 }, 250)).toBeNull();
  });
});
