/** Wires the Gist client to the app: pulls on open, pushes a few seconds after changes and when the app is hidden. */
import { signal } from '@preact/signals';
import { changeListeners, data, replaceAll } from './store';
import { decide, findOrCreate, pull, push } from './gist';

const LS = { token: 'gl-gist-token', id: 'gl-gist-id', dirty: 'gl-dirty', last: 'gl-last-sync' };
const ls = {
  get: (k: string) => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k: string, v: string | null) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch { /* ignore */ } },
};

export type SyncState = 'off' | 'syncing' | 'ok' | 'offline' | 'error';
export const syncState = signal<SyncState>(ls.get(LS.token) ? 'ok' : 'off');
export const syncError = signal('');
export const lastSync = signal<number | null>(Number(ls.get(LS.last)) || null);

const token = () => ls.get(LS.token);
const gistId = () => ls.get(LS.id);
export const isConnected = () => !!(token() && gistId());

let timer: number | undefined;
let running: Promise<void> | null = null;

changeListeners.push(() => {
  ls.set(LS.dirty, '1');
  if (!isConnected()) return;
  clearTimeout(timer);
  timer = window.setTimeout(() => void syncNow(), 3000);
});

function ok() {
  const now = Date.now();
  lastSync.value = now; ls.set(LS.last, String(now));
  syncState.value = 'ok'; syncError.value = '';
}

/** Compare with the gist and move data whichever way is needed. */
export function syncNow(): Promise<void> {
  if (running) return running;
  running = (async () => {
    const t = token(), id = gistId();
    if (!t || !id) return;
    if (!navigator.onLine) { syncState.value = 'offline'; return; }
    syncState.value = 'syncing';
    try {
      const remote = await pull(t, id);
      const local = data.value;
      const dirty = ls.get(LS.dirty) === '1';
      const action = decide(local.updatedAt, remote?.updatedAt ?? null, dirty);
      if (action === 'pull' && remote) replaceAll(remote);
      if (action === 'push') await push(t, id, data.value);
      ls.set(LS.dirty, null);
      ok();
    } catch (err) {
      syncState.value = navigator.onLine ? 'error' : 'offline';
      syncError.value = err instanceof Error ? err.message : String(err);
    }
  })().finally(() => { running = null; });
  return running;
}

export async function connect(newToken: string) {
  const t = newToken.trim();
  if (!t) throw new Error('Paste a token first.');
  syncState.value = 'syncing';
  try {
    const id = await findOrCreate(t, data.value);
    ls.set(LS.token, t); ls.set(LS.id, id);
    await syncNow();
  } catch (err) {
    syncState.value = 'error';
    syncError.value = err instanceof Error ? err.message : String(err);
    throw err;
  }
}

export function disconnect() {
  ls.set(LS.token, null); ls.set(LS.id, null);
  syncState.value = 'off'; syncError.value = '';
}

export function startSync() {
  if (isConnected()) void syncNow();
  window.addEventListener('online', () => { if (isConnected()) void syncNow(); });
  document.addEventListener('visibilitychange', () => {
    if (!isConnected()) return;
    if (document.visibilityState === 'hidden' && ls.get(LS.dirty) === '1') { clearTimeout(timer); void syncNow(); }
    if (document.visibilityState === 'visible') void syncNow();
  });
}
