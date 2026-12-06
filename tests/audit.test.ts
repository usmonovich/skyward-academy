// Skyward Academy 2.0, Batch 0 and Batch 2: whole-curriculum audit. These checks run on every published lesson,
// mission and calculator, so a broken link or an impossible answer fails the build instead of reaching a learner.
import { describe, expect, it } from 'vitest';
import { EN_EXERCISES, FORMULAS, MISSIONS, SOURCES, findLesson, formulaById, getTracks, isUnlocked, liveLessons } from '../src/content';
import { freshProgress } from '../src/store/progress';
import { inventory } from '../scripts/inventory';

const lessons = liveLessons();
const byId = new Map(lessons.map((l) => [l.id, l]));

describe('content inventory (generated from the source, never hand-kept)', () => {
  it('agrees with the counts asserted elsewhere and explains the two totals', () => {
    const inv = inventory();
    expect(inv.uniqueLessons).toBe(lessons.length);
    expect(inv.pathwayEntries - inv.sharedLessons.length).toBe(inv.uniqueLessons);
    expect(inv.missions.total).toBe(MISSIONS.length);
    expect(inv.missions.lessonLinked + inv.missions.challenges + inv.missions.weatherChallenges + inv.missions.englishRewardFlights + inv.missions.free).toBe(inv.missions.total);
    expect(inv.calculators).toBe(FORMULAS.length);
  });
});

describe('identifiers and links', () => {
  it('has no duplicate lesson, mission, formula or question ids (the four shared PPL lessons are the same object)', () => {
    const entries = getTracks().flatMap((t) => t.modules.flatMap((m) => m.lessons));
    const seen = new Map<string, unknown>();
    for (const l of entries) { if (seen.has(l.id)) expect(seen.get(l.id), l.id).toBe(l); seen.set(l.id, l); }
    expect(new Set(MISSIONS.map((m) => m.id)).size).toBe(MISSIONS.length);
    expect(new Set(FORMULAS.map((f) => f.id)).size).toBe(FORMULAS.length);
    const q = lessons.flatMap((l) => [...l.practice, ...l.assessment].map((x) => x.id));
    expect(new Set(q).size).toBe(q.length);
  });

  it('every prerequisite exists, and there are no prerequisite cycles', () => {
    for (const l of lessons) for (const p of l.prereqs ?? []) expect(byId.has(p), `${l.id} → ${p}`).toBe(true);
    const state = new Map<string, 'visiting' | 'done'>();
    const visit = (id: string, path: string[]): void => {
      if (state.get(id) === 'done') return;
      expect(state.get(id), `cycle: ${[...path, id].join(' → ')}`).not.toBe('visiting');
      state.set(id, 'visiting');
      for (const p of byId.get(id)?.prereqs ?? []) visit(p, [...path, id]);
      state.set(id, 'done');
    };
    for (const l of lessons) visit(l.id, []);
  });

  it('every lesson is reachable: passing the lessons in course order unlocks every one of them', () => {
    const p = freshProgress('audit', 'Audit', true);
    for (const t of getTracks()) for (const m of t.modules) for (const l of m.lessons) {
      if (l.planned) continue;
      expect(isUnlocked(l.id, p), `${t.id}/${m.id}/${l.id}`).toBe(true);
      p.lessons[l.id] = { passed: true, best: 1, attempts: 1 } as never;
    }
  });

  it('every lesson links to an existing mission that links back, and every mission gate exists', () => {
    const missionIds = new Set(MISSIONS.map((m) => m.id));
    for (const l of lessons) {
      expect(missionIds.has(l.missionId), `${l.id} → ${l.missionId}`).toBe(true);
      expect(MISSIONS.find((m) => m.id === l.missionId)!.lessonId, l.missionId).toBe(l.id);
    }
    const exercises = new Set(EN_EXERCISES.map((e) => e.id));
    for (const m of MISSIONS) {
      if (m.lessonId) expect(findLesson(m.lessonId), m.id).toBeTruthy();
      for (const r of m.requires ?? []) expect(findLesson(r), `${m.id} requires ${r}`).toBeTruthy();
      for (const r of m.requiresEnglish ?? []) expect(exercises.has(r), `${m.id} requires ${r}`).toBe(true);
    }
  });

  it('every lesson cites at least one known source, and every formula and lab reference resolves', () => {
    const sources = new Set(SOURCES.map((s) => s.id));
    for (const l of lessons) {
      expect(l.sources.length, l.id).toBeGreaterThan(0);
      for (const s of l.sources) expect(sources.has(s), `${l.id} → ${s}`).toBe(true);
      for (const s of l.sections) {
        if (s.formula) expect(formulaById(s.formula), `${l.id} formula ${s.formula}`).toBeDefined();
        if (s.lab?.startsWith('formula:')) expect(formulaById(s.lab.slice(8)), `${l.id} lab ${s.lab}`).toBeDefined();
      }
    }
  });
});

describe('questions', () => {
  const all = lessons.flatMap((l) => [...l.practice, ...l.assessment].map((q) => ({ l: l.id, q })));
  it('every question has an explanation; choices are distinct; numeric answers are finite with a sensible tolerance', () => {
    for (const { l, q } of all) {
      expect(q.explain?.length ?? 0, `${l} ${q.id}`).toBeGreaterThan(5);
      if (q.type === 'mcq') {
        expect(q.options!.length, `${l} ${q.id}`).toBeGreaterThanOrEqual(2);
        expect(new Set(q.options).size, `${l} ${q.id} duplicate options`).toBe(q.options!.length);
      }
      if (q.type === 'num') {
        expect(Number.isFinite(q.answer as number), `${l} ${q.id}`).toBe(true);
        expect(q.tol!, `${l} ${q.id}`).toBeGreaterThanOrEqual(0);
        // The tolerance may never be so wide that a clearly wrong answer passes: at most 10 percent (or 1 for answers near zero).
        expect(q.tol!, `${l} ${q.id} tolerance`).toBeLessThanOrEqual(Math.max(1, Math.abs(q.answer as number) * 0.1));
      }
    }
  });
});

describe('calculators', () => {
  it('every calculator gives a finite result across its whole input range (every corner and 300 samples)', () => {
    let seed = 7; const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
    for (const f of FORMULAS) {
      const n = f.vars.length;
      const cases: Record<string, number>[] = [];
      if (n <= 8) for (let m = 0; m < 1 << n; m++) cases.push(Object.fromEntries(f.vars.map((v, i) => [v.sym, m & (1 << i) ? v.max : v.min])));
      for (let k = 0; k < 300; k++) cases.push(Object.fromEntries(f.vars.map((v) => [v.sym, v.min + rnd() * (v.max - v.min)])));
      for (const c of cases) expect(Number.isFinite(f.compute(c)), `${f.id} ${JSON.stringify(c)}`).toBe(true);
      for (const v of f.vars) { expect(v.min, `${f.id}.${v.sym}`).toBeLessThan(v.max); expect(v.def, `${f.id}.${v.sym}`).toBeGreaterThanOrEqual(v.min); expect(v.def, `${f.id}.${v.sym}`).toBeLessThanOrEqual(v.max); }
      expect(f.plain.length, f.id).toBeGreaterThan(20);
      expect(f.valid.length, f.id).toBeGreaterThan(10);
    }
  });

  // Independent recomputation of the newest lessons' printed numbers (Batch 2: mathematical and physics accuracy).
  const calc = (id: string, vals: Record<string, number>) => formulaById(id)!.compute(vals);
  it.each([
    ['chart-scale', { d: 15, s: 500000 }, 75],
    ['decibels', { r: 1000 }, 30],
    ['glide-height', { d: 4, t: 3 }, 4 * 6076 * Math.tan((3 * Math.PI) / 180)],
    ['weighted-mean', { w1: 800, x1: 2, w2: 200, x2: 3 }, 2.2],
    ['arith-seq', { a: 150, d: -24, n: 5 }, 54],
    ['out-back-wind', { o: 150, b: 190 }, 20],
    ['max-payload', { M: 2300, E: 1450, F: 380 }, 470],
    ['pendulum', { L: 1 }, 2 * Math.PI * Math.sqrt(1 / 9.81)],
    ['hooke', { k: 2000, x: 0.05 }, 100],
    ['closing-time', { D: 10, v1: 150, v2: 120 }, (10 / 270) * 60],
    ['terminal-velocity', { m: 80, cda: 0.5, rho: 1.225 }, Math.sqrt((2 * 80 * 9.81) / (1.225 * 0.5))],
    ['battery-endurance', { C: 17, I: 12 }, 85],
    ['angular-momentum', { I: 0.002, w: 2000 }, 4],
    ['refraction-speed', { n: 1.5 }, 2],
  ] as const)('%s reproduces an independent calculation', (id, vals, want) => {
    expect(calc(id, vals as Record<string, number>)).toBeCloseTo(want as number, 6);
  });
});
