import { round1, type Data, type Entry, type Mode, type Range, type Slot, type Workout } from './model';

export interface Target { w: number | null; r: number }
export interface Targets { sets: Target[]; bump: boolean; first: boolean }
type Done = { w: number | null; r: number };

/**
 * Double progression.
 * - No history: weight blank (you pick it once), reps = bottom of range.
 * - Every working set reached the top of the range: add one weight step, reps reset to the bottom.
 * - Otherwise: same weight, one more rep per set (kept inside the range).
 */
export function nextTargets(last: Done[] | null, range: Range, setCount: number, inc: number): Targets {
  const [lo, hi] = range;
  if (!last || last.length === 0) {
    return { first: true, bump: false, sets: Array.from({ length: setCount }, () => ({ w: null, r: lo })) };
  }
  const bump = last.length >= setCount && last.every((s) => s.r >= hi);
  const sets = Array.from({ length: setCount }, (_, i) => {
    const s = last[Math.min(i, last.length - 1)];
    if (bump) return { w: s.w == null ? null : round1(s.w + inc), r: lo };
    return { w: s.w, r: Math.min(hi, Math.max(lo, s.r + 1)) };
  });
  return { first: false, bump, sets };
}

/** Logged sets from the most recent finished workout that used this variant in this mode. */
export function lastSets(workouts: Workout[], variantId: string, mode: Mode): Done[] | null {
  for (let i = workouts.length - 1; i >= 0; i--) {
    const w = workouts[i];
    if (!w.finishedAt) continue;
    for (const e of w.entries) {
      if (e.variantId !== variantId || e.mode !== mode) continue;
      const done = e.sets.filter((s) => s.done).map((s) => ({ w: s.w, r: s.r }));
      if (done.length) return done;
    }
  }
  return null;
}

export function lastDate(workouts: Workout[], variantId: string): number | null {
  for (let i = workouts.length - 1; i >= 0; i--) {
    const w = workouts[i];
    if (w.finishedAt && w.entries.some((e) => e.variantId === variantId && e.sets.some((s) => s.done))) return w.finishedAt;
  }
  return null;
}

export function targetsFor(data: Data, slot: Slot, variantId: string, mode: Mode): Targets {
  const inc = data.variants[variantId]?.inc ?? 2.5;
  return nextTargets(lastSets(data.workouts, variantId, mode), slot.ranges[mode], slot.sets, inc);
}

export function makeEntry(data: Data, slot: Slot, variantId: string, mode: Mode): Entry {
  const t = targetsFor(data, slot, variantId, mode);
  return {
    slotId: slot.id,
    slotName: slot.name,
    variantId,
    mode,
    bump: t.bump,
    sets: t.sets.map((s) => ({ gw: s.w, gr: s.r, w: s.w, r: s.r, done: false })),
  };
}

/** What next time's goal will be, given the sets logged in this entry. */
export function previewNext(entry: Entry, slot: Slot | undefined, inc: number): Targets | null {
  const done = entry.sets.filter((s) => s.done);
  if (!done.length) return null;
  const range = slot?.ranges[entry.mode] ?? [done[0].r, done[0].r];
  return nextTargets(done, range, slot?.sets ?? entry.sets.length, inc);
}

/** Estimated one-rep max (Epley). */
export const e1rm = (w: number, r: number) => (r <= 1 ? w : w * (1 + r / 30));
