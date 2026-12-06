export type Mode = 'I' | 'V'; // Intensity | Volume
export type Range = [lo: number, hi: number];

export const MODE_LABEL: Record<Mode, string> = { I: 'Intensity', V: 'Volume' };
export const MODE_SHORT: Record<Mode, string> = { I: 'INT', V: 'VOL' };

/** One way to train a movement, e.g. "Barbell bench". Global, so progress is shared across sessions. */
export interface Variant {
  id: string;
  name: string;
  /** Weight step in kg when progressing or pressing +/- */
  inc: number;
}

/** A movement slot in a session, e.g. "Horizontal push", filled by one of several variants. */
export interface Slot {
  id: string;
  name: string;
  sets: number;
  ranges: Record<Mode, Range>;
  variantIds: string[];
  lastVariantId?: string;
}

export interface Session {
  id: string;
  name: string;
  slots: Slot[];
}

export interface SetLog {
  /** goal weight (null = first time, user picks) */
  gw: number | null;
  /** goal reps */
  gr: number;
  w: number | null;
  r: number;
  done: boolean;
}

export interface Entry {
  slotId: string;
  slotName: string;
  variantId: string;
  mode: Mode;
  /** true when the goal includes a weight increase earned last time */
  bump: boolean;
  sets: SetLog[];
}

export interface Workout {
  id: string;
  sessionId: string;
  sessionName: string;
  mode: Mode;
  startedAt: number;
  finishedAt?: number;
  entries: Entry[];
  /** index of the exercise on screen (active workout only) */
  cur?: number;
  /** rest timer (active workout only) */
  restEnd?: number;
  restTotal?: number;
}

export interface Settings {
  rest: Record<Mode, number>; // seconds
}

export interface Data {
  schemaVersion: 1;
  updatedAt: number;
  settings: Settings;
  variants: Record<string, Variant>;
  sessions: Session[];
  workouts: Workout[];
  active: Workout | null;
}

export const DEFAULT_RANGES: Record<Mode, Range> = { I: [5, 8], V: [10, 15] };

export function emptyData(): Data {
  return {
    schemaVersion: 1,
    updatedAt: 0,
    settings: { rest: { I: 180, V: 90 } },
    variants: {},
    sessions: [],
    workouts: [],
    active: null,
  };
}

export function uid(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

/** Fill in anything missing from older or hand-edited data. */
export function normalize(raw: unknown): Data {
  const d = emptyData();
  if (!raw || typeof raw !== 'object') return d;
  const r = raw as Partial<Data>;
  return {
    ...d,
    ...r,
    schemaVersion: 1,
    updatedAt: typeof r.updatedAt === 'number' ? r.updatedAt : 0,
    settings: { ...d.settings, ...(r.settings ?? {}), rest: { ...d.settings.rest, ...(r.settings?.rest ?? {}) } },
    variants: r.variants ?? {},
    sessions: Array.isArray(r.sessions) ? r.sessions : [],
    workouts: Array.isArray(r.workouts) ? r.workouts : [],
    active: r.active ?? null,
  };
}

export const round1 = (n: number) => Math.round(n * 10) / 10;
export const fmtW = (w: number | null | undefined) => (w == null ? '—' : String(round1(w)));
