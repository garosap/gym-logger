/** Minimal GitHub Gist client and the pure rules for deciding which copy wins. Kept free of app state so it can be tested. */
import type { Data } from './model';

export const FILE = 'gym-logger-data.json';
const API = 'https://api.github.com';

export type Fetch = typeof fetch;

export type Decision = 'pull' | 'push' | 'none';

/**
 * Newer copy wins. A local copy with unsynced changes is never overwritten by an older remote.
 * If both changed (rare: two phones), the newer `updatedAt` wins; Gist revision history keeps the other.
 */
export function decide(localUpdated: number, remoteUpdated: number | null, localDirty: boolean): Decision {
  if (remoteUpdated == null) return localUpdated > 0 ? 'push' : 'none';
  if (remoteUpdated > localUpdated) return 'pull';
  if (localUpdated > remoteUpdated || localDirty) return 'push';
  return 'none';
}

function headers(token: string): HeadersInit {
  return { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' };
}

async function check(res: Response, what: string): Promise<Response> {
  if (res.ok) return res;
  if (res.status === 401) throw new Error('GitHub rejected the token. Check that it is pasted in full and not expired.');
  if (res.status === 403 || res.status === 404) throw new Error(`GitHub refused to ${what}. Make sure the token has the "Gists: read and write" permission.`);
  throw new Error(`Could not ${what} (GitHub said ${res.status}).`);
}

/** Find the backup gist made by this app, or create a new secret one. */
export async function findOrCreate(token: string, initial: Data, f: Fetch = fetch): Promise<string> {
  for (let page = 1; page <= 5; page++) {
    const res = await check(await f(`${API}/gists?per_page=100&page=${page}`, { headers: headers(token) }), 'list your gists');
    const list = (await res.json()) as Array<{ id: string; files: Record<string, unknown> }>;
    const hit = list.find((g) => g.files && FILE in g.files);
    if (hit) return hit.id;
    if (list.length < 100) break;
  }
  const res = await check(await f(`${API}/gists`, {
    method: 'POST', headers: headers(token),
    body: JSON.stringify({ description: 'Gym Logger backup (written by the app)', public: false, files: { [FILE]: { content: JSON.stringify(initial) } } }),
  }), 'create the backup gist');
  return ((await res.json()) as { id: string }).id;
}

export async function pull(token: string, gistId: string, f: Fetch = fetch): Promise<Data | null> {
  const res = await check(await f(`${API}/gists/${gistId}`, { headers: headers(token), cache: 'no-store' }), 'read the backup');
  const g = (await res.json()) as { files: Record<string, { content?: string; truncated?: boolean; raw_url?: string }> };
  const file = g.files?.[FILE];
  if (!file) return null;
  let text = file.content ?? '';
  if (file.truncated && file.raw_url) text = await (await check(await f(file.raw_url, { cache: 'no-store' }), 'download the backup')).text();
  if (!text.trim()) return null;
  return JSON.parse(text) as Data;
}

export async function push(token: string, gistId: string, data: Data, f: Fetch = fetch): Promise<void> {
  await check(await f(`${API}/gists/${gistId}`, {
    method: 'PATCH', headers: headers(token),
    body: JSON.stringify({ files: { [FILE]: { content: JSON.stringify(data) } } }),
  }), 'save the backup');
}
