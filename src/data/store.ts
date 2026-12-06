import { signal, effect } from '@preact/signals';
import { get, set } from 'idb-keyval';
import { emptyData, normalize, round1, uid, type Data, type Mode, type Session, type Slot, type Variant, type Workout } from './model';
import { makeEntry } from './progression';

const KEY = 'gym-logger-data';

export const data = signal<Data>(emptyData());
export const loaded = signal(false);
/** Called after every local change (the sync module hooks in here). */
export const changeListeners: Array<(d: Data) => void> = [];

export async function load() {
  try {
    const raw = await get(KEY);
    if (raw) data.value = normalize(raw);
  } catch (err) {
    console.error('Could not read saved data', err);
  }
  loaded.value = true;
  try { await navigator.storage?.persist?.(); } catch { /* not supported */ }
}

let saveTimer: number | undefined;
effect(() => {
  const d = data.value;
  if (!loaded.value) return;
  clearTimeout(saveTimer);
  saveTimer = window.setTimeout(() => { set(KEY, d).catch((err) => console.error('Save failed', err)); }, 150);
});

/** Apply a change to a copy of the data and save it. */
export function commit(fn: (d: Data) => void, { touch = true } = {}) {
  const d = structuredClone(data.value);
  fn(d);
  if (touch) d.updatedAt = Date.now();
  data.value = d;
  if (touch) changeListeners.forEach((l) => l(d));
}

/** Replace everything (restore from backup or pull from sync). */
export function replaceAll(next: Data) {
  data.value = normalize(next);
}

/* ---------- workout ---------- */

export function startWorkout(sessionId: string, mode: Mode) {
  commit((d) => {
    const s = d.sessions.find((x) => x.id === sessionId);
    if (!s) return;
    d.active = {
      id: uid(), sessionId, sessionName: s.name, mode, startedAt: Date.now(), cur: 0,
      entries: s.slots.filter((sl) => sl.variantIds.length).map((sl) => makeEntry(d, sl, sl.lastVariantId && sl.variantIds.includes(sl.lastVariantId) ? sl.lastVariantId : sl.variantIds[0], mode)),
    };
  });
}

function activeSlot(d: Data, slotId: string): Slot | undefined {
  return d.sessions.find((s) => s.id === d.active?.sessionId)?.slots.find((x) => x.id === slotId);
}

export function logSet(ei: number, si: number) {
  commit((d) => {
    const a = d.active; if (!a) return;
    const s = a.entries[ei]?.sets[si]; if (!s || s.done) return;
    s.done = true;
    const rest = d.settings.rest[a.entries[ei].mode];
    a.restEnd = Date.now() + rest * 1000; a.restTotal = rest * 1000;
  });
}

export function undoSet(ei: number, si: number) {
  commit((d) => { const s = d.active?.entries[ei]?.sets[si]; if (s) s.done = false; });
}

export function adjust(ei: number, si: number, field: 'w' | 'r', delta: number) {
  commit((d) => {
    const e = d.active?.entries[ei]; const s = e?.sets[si]; if (!e || !s) return;
    if (field === 'r') s.r = Math.max(0, s.r + delta);
    else {
      const inc = d.variants[e.variantId]?.inc ?? 2.5;
      s.w = Math.max(0, round1((s.w ?? 20) + delta * inc));
      // carry a weight change forward to sets not done yet
      e.sets.forEach((o, j) => { if (j > si && !o.done) o.w = s.w; });
    }
  });
}

export function addSet(ei: number) {
  commit((d) => {
    const e = d.active?.entries[ei]; if (!e || e.sets.length >= 8) return;
    const p = e.sets[e.sets.length - 1];
    e.sets.push({ gw: p?.gw ?? null, gr: p?.gr ?? 8, w: p?.w ?? null, r: p?.gr ?? 8, done: false });
  });
}

export function removeSet(ei: number) {
  commit((d) => {
    const e = d.active?.entries[ei]; if (!e || e.sets.length <= 1) return;
    const last = e.sets[e.sets.length - 1]; if (!last.done) e.sets.pop();
  });
}

export function swapVariant(ei: number, variantId: string) {
  commit((d) => {
    const a = d.active; const e = a?.entries[ei]; if (!a || !e) return;
    const sl = activeSlot(d, e.slotId); if (!sl) return;
    a.entries[ei] = makeEntry(d, sl, variantId, e.mode);
  });
}

export function toggleMode(ei: number) {
  commit((d) => {
    const a = d.active; const e = a?.entries[ei]; if (!a || !e) return;
    const sl = activeSlot(d, e.slotId); if (!sl) return;
    a.entries[ei] = makeEntry(d, sl, e.variantId, e.mode === 'I' ? 'V' : 'I');
  });
}

export function setCur(i: number) {
  commit((d) => { if (d.active) d.active.cur = Math.max(0, Math.min(d.active.entries.length - 1, i)); }, { touch: false });
}

export function restAdd(sec: number) {
  commit((d) => { const a = d.active; if (a?.restEnd) { a.restEnd += sec * 1000; a.restTotal = (a.restTotal ?? 0) + sec * 1000; } }, { touch: false });
}
export function restStop() {
  commit((d) => { if (d.active) { d.active.restEnd = undefined; d.active.restTotal = undefined; } }, { touch: false });
}

export function finishWorkout() {
  commit((d) => {
    const a = d.active; if (!a) return;
    const w: Workout = { ...a, finishedAt: Date.now(), entries: a.entries.filter((e) => e.sets.some((s) => s.done)).map((e) => ({ ...e, sets: e.sets.filter((s) => s.done) })) };
    delete w.cur; delete w.restEnd; delete w.restTotal;
    if (w.entries.length) d.workouts.push(w);
    const sess = d.sessions.find((s) => s.id === a.sessionId);
    w.entries.forEach((e) => { const sl = sess?.slots.find((x) => x.id === e.slotId); if (sl) sl.lastVariantId = e.variantId; });
    d.active = null;
  });
}

export function discardWorkout() {
  commit((d) => { d.active = null; });
}

/** Add a new option to a movement from inside a workout and switch to it. */
export function addVariantToActive(ei: number, name: string, inc: number) {
  const trimmed = name.trim(); if (!trimmed) return;
  commit((d) => {
    const a = d.active; const e = a?.entries[ei]; if (!a || !e) return;
    const sl = activeSlot(d, e.slotId); if (!sl) return;
    const v = findOrCreateVariant(d, trimmed, inc);
    if (!sl.variantIds.includes(v.id)) sl.variantIds.push(v.id);
    a.entries[ei] = makeEntry(d, sl, v.id, e.mode);
  });
}

/* ---------- sessions ---------- */

export function findOrCreateVariant(d: Data, name: string, inc: number): Variant {
  const found = Object.values(d.variants).find((v) => v.name.toLowerCase() === name.toLowerCase());
  if (found) return found;
  const v = { id: uid(), name, inc };
  d.variants[v.id] = v;
  return v;
}

export function saveSession(s: Session, variants: Record<string, Variant>) {
  commit((d) => {
    Object.assign(d.variants, variants);
    const i = d.sessions.findIndex((x) => x.id === s.id);
    if (i >= 0) d.sessions[i] = s; else d.sessions.push(s);
  });
}

export function deleteSession(id: string) {
  commit((d) => { d.sessions = d.sessions.filter((s) => s.id !== id); });
}

export function saveRest(mode: Mode, sec: number) {
  commit((d) => { d.settings.rest[mode] = Math.max(15, Math.min(600, sec)); });
}

/** Two starter sessions so the app is useful on first open. */
export function addExampleSessions() {
  commit((d) => {
    const V = (name: string, inc: number) => findOrCreateVariant(d, name, inc).id;
    const slot = (name: string, sets: number, vs: string[], I: [number, number] = [5, 8], Vr: [number, number] = [10, 15]): Slot =>
      ({ id: uid(), name, sets, ranges: { I, V: Vr }, variantIds: vs });
    d.sessions.push(
      { id: uid(), name: 'Upper A', slots: [
        slot('Horizontal push', 3, [V('Barbell bench', 2.5), V('Dumbbell bench', 2), V('Machine chest press', 5)]),
        slot('Vertical pull', 3, [V('Lat pulldown', 5), V('Weighted pull-up', 2.5)]),
        slot('Vertical push', 2, [V('Seated DB press', 2), V('Machine shoulder press', 5)], [6, 8], [10, 14]),
        slot('Horizontal pull', 3, [V('Chest-supported row', 2.5), V('Seated cable row', 5)], [6, 9]),
        slot('Biceps', 2, [V('Incline DB curl', 2), V('EZ-bar curl', 2.5)], [6, 10], [12, 15]),
      ] },
      { id: uid(), name: 'Lower A', slots: [
        slot('Squat', 3, [V('Back squat', 2.5), V('Hack squat', 5), V('Leg press', 10)]),
        slot('Hinge', 3, [V('Romanian deadlift', 2.5), V('Trap-bar deadlift', 5)]),
        slot('Single leg', 2, [V('Bulgarian split squat', 2), V('Walking lunge', 2)], [6, 10], [12, 15]),
        slot('Hamstring curl', 2, [V('Seated leg curl', 5), V('Lying leg curl', 5)], [6, 10], [12, 15]),
        slot('Calves', 3, [V('Standing calf raise', 5), V('Leg-press calf raise', 10)], [6, 10], [12, 20]),
      ] },
    );
  });
}
