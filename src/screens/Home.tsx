import { data, addExampleSessions } from '../data/store';
import { MODE_LABEL, type Session } from '../data/model';
import { lastSync, syncState } from '../data/sync';
import { Icon, TabBar, ago, go } from '../ui';

function lastDone(s: Session) {
  const ws = data.value.workouts;
  for (let i = ws.length - 1; i >= 0; i--) if (ws[i].sessionId === s.id) return ws[i];
  return null;
}

export function SyncLine() {
  const st = syncState.value;
  const text = st === 'off' ? 'Saved on this phone only. Turn on backup in Settings.'
    : st === 'syncing' ? 'Backing up to Gist…'
    : st === 'offline' ? 'Offline. Will back up when you reconnect.'
    : st === 'error' ? 'Backup failed. Open Settings for details.'
    : `Backed up to Gist · ${lastSync.value ? ago(lastSync.value) === 'today' ? new Date(lastSync.value).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' }) : ago(lastSync.value) : 'just now'}`;
  return <button type="button" class={`sync ${st}`} onClick={() => go({ name: 'settings' })}><Icon n="cloud" s={16} />{text}</button>;
}

export function Home() {
  const d = data.value;
  const sessions = d.sessions.map((s) => ({ s, last: lastDone(s) }));
  // next up = the session done longest ago (never-done first)
  const next = [...sessions].sort((a, b) => (a.last?.finishedAt ?? 0) - (b.last?.finishedAt ?? 0))[0];
  const today = new Date().toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });

  return (
    <>
      <main class="sc pad col">
        <div class="eyebrow">{today}</div>
        <h1 class="h1">Train</h1>

        {d.active && (
          <button type="button" class="next" onClick={() => go({ name: 'workout' })}>
            <span class="k">In progress</span>
            <span class="t">{d.active.sessionName}</span>
            <span class="m">{d.active.entries.reduce((n, e) => n + e.sets.filter((s) => s.done).length, 0)} sets logged · {MODE_LABEL[d.active.mode]}</span>
            <span class="go">Resume<Icon n="right" s={20} w={3} /></span>
          </button>
        )}

        {!d.active && next && (
          <button type="button" class="next" onClick={() => go({ name: 'start', sessionId: next.s.id })}>
            <span class="k">Next up</span>
            <span class="t">{next.s.name}</span>
            <span class="m">{next.s.slots.length} movements · last done {ago(next.last?.finishedAt)}{next.last ? ` · ${MODE_LABEL[next.last.mode]}` : ''}</span>
            <span class="go">Start<Icon n="right" s={20} w={3} /></span>
          </button>
        )}

        {sessions.length === 0 && (
          <div class="empty">
            <b>No sessions yet</b>
            <p>Create a session once, add the movements you train, and list the machines or weights you can use for each one.</p>
            <button type="button" class="btn pri" onClick={() => go({ name: 'editor' })}>Create a session</button>
            <button type="button" class="btn" onClick={addExampleSessions}>Add two example sessions</button>
          </div>
        )}

        <div class="list">
          {sessions.filter((x) => x !== next || d.active).map(({ s, last }) => (
            <div class="row" key={s.id}>
              <button type="button" class="row-main" onClick={() => go({ name: 'start', sessionId: s.id })} disabled={!!d.active}>
                <b>{s.name}</b>
                <small>{s.slots.length} movements · {ago(last?.finishedAt)}{last ? ` · ${MODE_LABEL[last.mode]}` : ''}</small>
              </button>
              <button type="button" class="row-edit" onClick={() => go({ name: 'editor', sessionId: s.id })} aria-label={`Edit ${s.name}`}><Icon n="edit" /></button>
            </div>
          ))}
          {next && !d.active && (
            <button type="button" class="link" onClick={() => go({ name: 'editor', sessionId: next.s.id })}><Icon n="edit" s={16} />Edit {next.s.name}</button>
          )}
        </div>

        {sessions.length > 0 && <button type="button" class="add" onClick={() => go({ name: 'editor' })}>+ New session</button>}
        <SyncLine />
      </main>
      <TabBar on="home" />
    </>
  );
}
