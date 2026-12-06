import { useState } from 'preact/hooks';
import { data } from '../data/store';
import { MODE_LABEL, fmtW, round1, type Mode } from '../data/model';
import { e1rm } from '../data/progression';
import { TabBar, shortDate } from '../ui';

interface Pt { t: number; top: number; est: number; sets: { w: number | null; r: number }[] }

function Chart({ pts }: { pts: Pt[] }) {
  const W = 340, H = 170, L = 34, R = 8, T = 12, B = 22;
  const vals = pts.flatMap((p) => [p.top, p.est]);
  let lo = Math.min(...vals), hi = Math.max(...vals);
  if (hi - lo < 5) { lo -= 2.5; hi += 2.5; }
  const pad = (hi - lo) * 0.1; lo = Math.max(0, lo - pad); hi += pad;
  const x = (i: number) => pts.length === 1 ? (L + W - R) / 2 : L + (i / (pts.length - 1)) * (W - L - R);
  const y = (v: number) => T + (1 - (v - lo) / (hi - lo)) * (H - T - B);
  const line = (k: 'top' | 'est') => pts.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p[k]).toFixed(1)}`).join('');
  const ticks = [lo, (lo + hi) / 2, hi];
  return (
    <svg class="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Weight over time">
      {ticks.map((t) => <g><line x1={L} x2={W - R} y1={y(t)} y2={y(t)} class="grid" /><text x={L - 6} y={y(t) + 4} text-anchor="end">{Math.round(t)}</text></g>)}
      <path d={line('est')} class="l-est" />
      <path d={line('top')} class="l-top" />
      {pts.map((p, i) => <circle cx={x(i)} cy={y(p.top)} r={i === pts.length - 1 ? 5 : 3} class="d-top" />)}
      <text x={L} y={H - 4}>{shortDate(pts[0].t)}</text>
      {pts.length > 1 && <text x={W - R} y={H - 4} text-anchor="end">{shortDate(pts[pts.length - 1].t)}</text>}
    </svg>
  );
}

export function Progress() {
  const d = data.value;
  // variants with any history, most recently trained first
  const seen = new Map<string, number>();
  d.workouts.forEach((w) => w.entries.forEach((e) => seen.set(e.variantId, w.finishedAt ?? w.startedAt)));
  const vids = [...seen.entries()].sort((a, b) => b[1] - a[1]).map(([id]) => id).filter((id) => d.variants[id]);
  const [vid, setVid] = useState<string | null>(null);
  const cur = vid && vids.includes(vid) ? vid : vids[0];
  const hasMode = (m: Mode) => d.workouts.some((w) => w.entries.some((e) => e.variantId === cur && e.mode === m));
  const [modeSel, setMode] = useState<Mode>('I');
  const mode: Mode = hasMode(modeSel) ? modeSel : modeSel === 'I' ? 'V' : 'I';

  const pts: Pt[] = [];
  if (cur) d.workouts.forEach((w) => w.entries.forEach((e) => {
    if (e.variantId !== cur || e.mode !== mode) return;
    const ws = e.sets.filter((s) => s.w != null);
    if (!ws.length) return;
    pts.push({ t: w.finishedAt ?? w.startedAt, top: Math.max(...ws.map((s) => s.w!)), est: round1(Math.max(...ws.map((s) => e1rm(s.w!, s.r)))), sets: e.sets });
  }));
  const first = pts[0], last = pts[pts.length - 1];
  const best = pts.length ? Math.max(...pts.map((p) => p.est)) : 0;

  return (
    <>
      <main class="sc pad col">
        <div class="eyebrow">Progress</div>
        <h1 class="h1">Lifts</h1>
        {!cur ? (
          <div class="empty"><b>No history yet</b><p>Finish a workout and your lifts show up here.</p></div>
        ) : (
          <>
            <label class="lbl" for="pv">Exercise</label>
            <select id="pv" class="inp sel" value={cur} onChange={(e) => setVid(e.currentTarget.value)}>
              {vids.map((id) => <option value={id}>{d.variants[id].name}</option>)}
            </select>
            <div class="seg" role="group" aria-label="Rep range">
              {(['I', 'V'] as Mode[]).map((m) => (
                <button type="button" class={mode === m ? 'on' : ''} disabled={!hasMode(m)} onClick={() => setMode(m)}>{MODE_LABEL[m]}</button>
              ))}
            </div>
            {pts.length > 0 && (
              <>
                <div class="stats">
                  <div><small>Top set</small><b>{fmtW(last.top)}<i>kg</i></b></div>
                  <div><small>Est. 1RM</small><b>{fmtW(last.est)}<i>kg</i></b></div>
                  <div><small>Since start</small><b class={last.est - first.est >= 0 ? 'up' : ''}>{last.est - first.est >= 0 ? '+' : ''}{fmtW(round1(last.est - first.est))}<i>kg</i></b></div>
                </div>
                <div class="chart-box">
                  <Chart pts={pts} />
                  <div class="legend"><span class="k-top">Top set weight</span><span class="k-est">Estimated 1RM{best ? ` · best ${fmtW(best)}` : ''}</span></div>
                </div>
                <span class="lbl">Recent</span>
                <div class="hist">
                  {[...pts].reverse().slice(0, 12).map((p) => (
                    <div class="hr"><span>{shortDate(p.t)}</span><b>{p.sets.map((s) => `${fmtW(s.w)}×${s.r}`).join('  ')}</b></div>
                  ))}
                </div>
              </>
            )}
          </>
        )}
      </main>
      <TabBar on="progress" />
    </>
  );
}
