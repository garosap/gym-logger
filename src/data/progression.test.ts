import { describe, expect, it } from 'vitest';
import { emptyData, type Data, type Slot, type Workout } from './model';
import { lastSets, makeEntry, nextTargets, previewNext } from './progression';

const slot: Slot = { id: 'hp', name: 'Horizontal push', sets: 3, ranges: { I: [5, 8], V: [10, 15] }, variantIds: ['bb', 'db'] };

function workout(variantId: string, mode: 'I' | 'V', sets: [number, number][], at: number, finished = true): Workout {
  return {
    id: 'w' + at, sessionId: 's', sessionName: 'Upper A', mode, startedAt: at, finishedAt: finished ? at : undefined,
    entries: [{ slotId: 'hp', slotName: 'Horizontal push', variantId, mode, bump: false,
      sets: sets.map(([w, r]) => ({ gw: w, gr: r, w, r, done: true })) }],
  };
}

function data(workouts: Workout[]): Data {
  return { ...emptyData(), variants: { bb: { id: 'bb', name: 'Barbell bench', inc: 2.5 }, db: { id: 'db', name: 'DB bench', inc: 2 } }, workouts };
}

describe('nextTargets', () => {
  it('first time: no weight, bottom of range', () => {
    const t = nextTargets(null, [5, 8], 3, 2.5);
    expect(t.first).toBe(true);
    expect(t.sets).toEqual([{ w: null, r: 5 }, { w: null, r: 5 }, { w: null, r: 5 }]);
  });

  it('adds one rep per set at the same weight', () => {
    const t = nextTargets([{ w: 80, r: 7 }, { w: 80, r: 6 }, { w: 80, r: 6 }], [5, 8], 3, 2.5);
    expect(t.bump).toBe(false);
    expect(t.sets).toEqual([{ w: 80, r: 8 }, { w: 80, r: 7 }, { w: 80, r: 7 }]);
  });

  it('keeps goals inside the range', () => {
    const t = nextTargets([{ w: 80, r: 8 }, { w: 80, r: 3 }, { w: 80, r: 7 }], [5, 8], 3, 2.5);
    expect(t.sets.map((s) => s.r)).toEqual([8, 5, 8]);
  });

  it('all sets at the top: weight up, reps back to the bottom', () => {
    const t = nextTargets([{ w: 80, r: 8 }, { w: 80, r: 9 }, { w: 80, r: 8 }], [5, 8], 3, 2.5);
    expect(t.bump).toBe(true);
    expect(t.sets).toEqual([{ w: 82.5, r: 5 }, { w: 82.5, r: 5 }, { w: 82.5, r: 5 }]);
  });

  it('does not bump when fewer sets than planned were done', () => {
    const t = nextTargets([{ w: 80, r: 8 }, { w: 80, r: 8 }], [5, 8], 3, 2.5);
    expect(t.bump).toBe(false);
    expect(t.sets[2]).toEqual({ w: 80, r: 8 });
  });
});

describe('history lookup', () => {
  it('keeps variants and modes separate', () => {
    const d = data([workout('bb', 'I', [[80, 8], [80, 8], [80, 8]], 1), workout('db', 'I', [[30, 6], [30, 6], [30, 5]], 2), workout('bb', 'V', [[60, 12], [60, 11], [60, 10]], 3)]);
    expect(makeEntry(d, slot, 'bb', 'I').sets.map((s) => [s.gw, s.gr])).toEqual([[82.5, 5], [82.5, 5], [82.5, 5]]);
    expect(makeEntry(d, slot, 'bb', 'I').bump).toBe(true);
    expect(makeEntry(d, slot, 'db', 'I').sets.map((s) => [s.gw, s.gr])).toEqual([[30, 7], [30, 7], [30, 6]]);
    expect(makeEntry(d, slot, 'bb', 'V').sets.map((s) => s.gr)).toEqual([13, 12, 11]);
    expect(makeEntry(d, slot, 'db', 'V').sets[0].gw).toBeNull();
  });

  it('uses the most recent finished workout and ignores unfinished ones', () => {
    const ws = [workout('bb', 'I', [[75, 8], [75, 8], [75, 8]], 1), workout('bb', 'I', [[77.5, 6], [77.5, 6], [77.5, 5]], 2), workout('bb', 'I', [[99, 1]], 3, false)];
    expect(lastSets(ws, 'bb', 'I')).toEqual([{ w: 77.5, r: 6 }, { w: 77.5, r: 6 }, { w: 77.5, r: 5 }]);
  });

  it('previews next goal from logged sets', () => {
    const e = makeEntry(data([]), slot, 'bb', 'I');
    e.sets.forEach((s) => { s.w = 60; s.r = 8; s.done = true; });
    const p = previewNext(e, slot, 2.5)!;
    expect(p.bump).toBe(true);
    expect(p.sets[0]).toEqual({ w: 62.5, r: 5 });
  });
});
