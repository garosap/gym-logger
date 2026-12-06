import { useState } from 'preact/hooks';
import { commit, data, replaceAll, saveRest } from '../data/store';
import { MODE_LABEL, normalize, type Mode } from '../data/model';
import { connect, disconnect, isConnected, lastSync, syncError, syncNow, syncState } from '../data/sync';
import { Stepper, TabBar } from '../ui';

const fmtRest = (s: number) => s >= 60 ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : `${s}s`;

export function Settings() {
  const d = data.value;
  const [token, setToken] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [confirmOff, setConfirmOff] = useState(false);
  const connected = isConnected();
  const st = syncState.value;
  const standalone = typeof matchMedia !== 'undefined' && (matchMedia('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone);

  const doConnect = async () => {
    setBusy(true); setMsg('');
    try { await connect(token); setToken(''); setMsg('Connected. Your data is backed up to a secret gist.'); }
    catch { /* shown via syncError */ }
    setBusy(false);
  };
  const exportJson = () => {
    const blob = new Blob([JSON.stringify(d, null, 1)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `gym-logger-${new Date().toISOString().slice(0, 10)}.json`;
    a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  };
  const importJson = async (f: File | undefined) => {
    if (!f) return;
    try {
      const parsed = normalize(JSON.parse(await f.text()));
      if (!Array.isArray(parsed.sessions)) throw new Error();
      replaceAll(parsed); commit(() => {});
      setMsg(`Restored ${parsed.sessions.length} sessions and ${parsed.workouts.length} workouts.`);
    } catch { setMsg('That file is not a Gym Logger backup.'); }
  };

  return (
    <>
      <main class="sc pad col">
        <div class="eyebrow">Settings</div>
        <h1 class="h1">Setup</h1>

        <span class="lbl">Rest timer</span>
        <div class="card">
          {(['I', 'V'] as Mode[]).map((m) => (
            <div class="srow"><span>{MODE_LABEL[m]}</span>
              <Stepper label={`${MODE_LABEL[m]} rest`} value={fmtRest(d.settings.rest[m])} onDec={() => saveRest(m, d.settings.rest[m] - 15)} onInc={() => saveRest(m, d.settings.rest[m] + 15)} />
            </div>
          ))}
        </div>

        <span class="lbl">Backup to GitHub Gist</span>
        <div class="card">
          {connected ? (
            <>
              <p class={`sstat ${st}`}>
                {st === 'syncing' ? 'Syncing…' : st === 'offline' ? 'Offline. Will sync when you reconnect.' : st === 'error' ? `Last sync failed: ${syncError.value}` : `Backed up${lastSync.value ? ` · ${new Date(lastSync.value).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}` : ''}`}
              </p>
              <div class="btns">
                <button type="button" class="btn" onClick={() => void syncNow()} disabled={st === 'syncing'}>Sync now</button>
                {!confirmOff ? <button type="button" class="btn" onClick={() => setConfirmOff(true)}>Disconnect</button>
                  : <button type="button" class="btn danger" onClick={() => { disconnect(); setConfirmOff(false); }}>Yes, stop backup</button>}
              </div>
              <p class="hint">Data stays on this phone too. On a new phone, paste the same token to restore everything.</p>
            </>
          ) : (
            <>
              <p class="hint">Free and private-ish: a <b>secret</b> gist in your GitHub account (anyone with its link could read it; nobody can find it). Every change is versioned.</p>
              <ol class="steps">
                <li>On GitHub: <b>Settings → Developer settings → Fine-grained tokens → Generate new token</b>.</li>
                <li>Set expiration as long as allowed. Under <b>Account permissions</b>, set <b>Gists</b> to <b>Read and write</b>. Nothing else.</li>
                <li>Paste the token here.</li>
              </ol>
              <label class="lbl" for="tok">Token</label>
              <input id="tok" class="inp" type="password" autocomplete="off" autocapitalize="off" spellcheck={false} value={token}
                placeholder="github_pat_…" onInput={(e) => setToken(e.currentTarget.value)} />
              <button type="button" class="btn pri" onClick={doConnect} disabled={busy || !token.trim()}>{busy ? 'Connecting…' : 'Connect'}</button>
              {st === 'error' && syncError.value && <p class="err">{syncError.value}</p>}
            </>
          )}
        </div>

        <span class="lbl">Manual backup</span>
        <div class="card">
          <div class="btns">
            <button type="button" class="btn" onClick={exportJson}>Export JSON</button>
            <label class="btn">Import JSON<input type="file" accept="application/json,.json" hidden onChange={(e) => void importJson(e.currentTarget.files?.[0])} /></label>
          </div>
          {msg && <p class="hint ok">{msg}</p>}
        </div>

        {!standalone && (
          <>
            <span class="lbl">Install on iPhone</span>
            <div class="card">
              <p class="hint">In Safari tap <b>Share → Add to Home Screen</b>. The app then opens full-screen, works offline, and iOS keeps its data. Removing the icon deletes the data on the phone, so turn on Gist backup.</p>
            </div>
          </>
        )}
        <p class="foot">{d.sessions.length} sessions · {d.workouts.length} workouts · {Object.keys(d.variants).length} exercises</p>
      </main>
      <TabBar on="settings" />
    </>
  );
}
