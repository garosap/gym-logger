import { useEffect, useRef, useState } from 'preact/hooks';
import {
  adjust, addSet, addVariantToActive, data, logSet, removeSet, restAdd, restStop, setCur, swapVariant, toggleMode, undoSet,
} from '../data/store';
import { MODE_LABEL, fmtW, type Data, type Entry, type Slot } from '../data/model';
import { lastDate, lastSets, targetsFor } from '../data/progression';
import { Icon, RepeatButton, Sheet, ago, go, haptic } from '../ui';

/* ---------- sound + screen wake lock ---------- */
let audio: AudioContext | null = null;
function unlockAudio() {
  try {
    if (!audio) { const C = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext; if (C) audio = new C(); }
    else if (audio.state === 'suspended') void audio.resume();
  } catch { /* no audio */ }
}
function beep() {
  if (!audio) return;
  try {
    [0, 0.25, 0.5].forEach((t) => {
      const o = audio!.createOscillator(), g = audio!.createGain(), t0 = audio!.currentTime + t;
      o.frequency.value = 880; o.connect(g); g.connect(audio!.destination);
      g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.3, t0 + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.2);
      o.start(t0); o.stop(t0 + 0.2);
    });
  } catch { /* ignore */ }
  try { navigator.vibrate?.([200, 100, 200]); } catch { /* iOS has no vibration */ }
}
function useWakeLock() {
  useEffect(() => {
    let lock: WakeLockSentinel | null = null;
    const req = async () => { try { if (document.visibilityState === 'visible') lock = await navigator.wakeLock?.request('screen'); } catch { /* refused */ } };
    void req();
    const onVis = () => { if (document.visibilityState === 'visible') void req(); };
    document.addEventListener('visibilitychange', onVis);
    return () => { document.removeEventListener('visibilitychange', onVis); void lock?.release().catch(() => {}); };
  }, []);
}

/* ---------- rest timer ---------- */
function RestTimer({ end, total }: { end: number; total: number }) {
  const [now, setNow] = useState(Date.now());
  const beeped = useRef(false);
  useEffect(() => { beeped.current = end <= Date.now(); }, [end]);
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 250); return () => clearInterval(t); }, []);
  const left = Math.max(0, end - now);
  const over = left === 0;
  useEffect(() => { if (over && !beeped.current) { beeped.current = true; beep(); } }, [over]);
  const s = Math.ceil(left / 1000);
  const p = total ? Math.min(1, 1 - left / total) : 1;
  return (
    <div class={`rest ${over ? 'over' : ''}`} role="timer" aria-live="off">
      <span class="rbar" style={{ width: `${p * 100}%` }} />
      <span class="k">{over ? 'Rest over' : 'Rest'}</span>
      <b>{Math.floor(s / 60)}:{String(s % 60).padStart(2, '0')}</b>
      <button type="button" onClick={() => restAdd(30)}>+30s</button>
      <button type="button" onClick={restStop}>{over ? 'OK' : 'Skip'}</button>
    </div>
  );
}

/* ---------- swap sheet ---------- */
function SwapSheet({ d, ei, entry, slot, onClose }: { d: Data; ei: number; entry: Entry; slot: Slot; onClose: () => void }) {
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');
  const [inc, setInc] = useState(2.5);
  const [lo, hi] = slot.ranges[entry.mode];
  return (
    <Sheet onClose={onClose} label={`Swap ${slot.name}`}>
      <div class="sh-t">Swap {slot.name}</div>
      <div class="sh-s">{MODE_LABEL[entry.mode]} · {lo}–{hi} reps. Each option keeps its own goals.</div>
      {entry.sets.some((x) => x.done) && <div class="sh-w">Swapping clears the {entry.sets.filter((x) => x.done).length} set(s) already logged here.</div>}
      <div class="sh-list">
        {slot.variantIds.map((vid) => {
          const v = d.variants[vid]; if (!v) return null;
          const t = targetsFor(d, slot, vid, entry.mode);
          const cur = vid === entry.variantId;
          return (
            <button type="button" key={vid} class={`sh-row ${cur ? 'cur' : ''}`} onClick={() => { if (!cur) { swapVariant(ei, vid); haptic(); } onClose(); }}>
              <span class="sh-n">{v.name}</span>
              <span class="sh-g">{t.first ? 'First time: pick a weight' : `${fmtW(t.sets[0].w)} kg × ${t.sets.map((s) => s.r).join(' · ')}`}{t.bump && <em> ↑ +{fmtW(v.inc)} kg</em>}</span>
              <span class="sh-u">{cur ? 'Now' : ago(lastDate(d.workouts, vid))}</span>
            </button>
          );
        })}
        {!adding ? (
          <button type="button" class="sh-row sh-add" onClick={() => setAdding(true)}>+ Add another option</button>
        ) : (
          <form class="addv" onSubmit={(e) => { e.preventDefault(); if (name.trim()) { addVariantToActive(ei, name, inc); onClose(); } }}>
            <label for="nv">Name</label>
            <input id="nv" value={name} onInput={(e) => setName(e.currentTarget.value)} placeholder="e.g. Smith machine bench" autoFocus autocomplete="off" autocapitalize="words" autocorrect="off" spellcheck={false} enterkeyhint="done" />
            <label for="ni">Weight step</label>
            <select id="ni" value={inc} onChange={(e) => setInc(Number(e.currentTarget.value))}>
              {[1, 1.25, 2, 2.5, 5, 10].map((n) => <option value={n}>{n} kg</option>)}
            </select>
            <button type="submit" class="btn pri">Add and use</button>
          </form>
        )}
      </div>
    </Sheet>
  );
}

/* ---------- screen ---------- */
export function WorkoutScreen() {
  const d = data.value;
  const a = d.active;
  const [swapOpen, setSwapOpen] = useState(false);
  const touch = useRef<[number, number] | null>(null);
  const prevIdx = useRef<number | null>(null);
  useWakeLock();
  useEffect(() => { if (!a) go({ name: 'home' }); }, [a]);
  if (!a) return null;

  const idx = Math.min(a.cur ?? 0, a.entries.length - 1);
  const e = a.entries[idx];
  const session = d.sessions.find((s) => s.id === a.sessionId);
  const slot = session?.slots.find((x) => x.id === e.slotId);
  const v = d.variants[e.variantId];
  const range = slot?.ranges[e.mode] ?? [0, 0];
  const ci = e.sets.findIndex((s) => !s.done);
  const s = ci >= 0 ? e.sets[ci] : null;
  const last = lastSets(d.workouts, e.variantId, e.mode);
  const allDone = (x: Entry) => x.sets.every((y) => y.done);
  const dev = s ? (s.r > s.gr ? 'up' : s.r < s.gr ? 'down' : '') : '';

  const slide = prevIdx.current == null || prevIdx.current === idx ? '' : idx > prevIdx.current ? 'slide-next' : 'slide-prev';
  prevIdx.current = idx;
  const onPointerDown = (ev: PointerEvent) => { unlockAudio(); touch.current = [ev.clientX, ev.clientY]; };
  const onPointerUp = (ev: PointerEvent) => {
    const t = touch.current; touch.current = null; if (!t) return;
    const dx = ev.clientX - t[0], dy = ev.clientY - t[1];
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) {
      const n = idx + (dx < 0 ? 1 : -1);
      if (n >= 0 && n < a.entries.length) { haptic(); setCur(n); }
    }
  };

  return (
    <>
      <header class="top">
        <span class="eyebrow">{a.sessionName} · {MODE_LABEL[a.mode]}</span>
        <span class="prog" aria-label={`Exercise ${idx + 1} of ${a.entries.length}`}>
          {a.entries.map((x, i) => <i class={i === idx ? 'on' : allDone(x) ? 'done' : ''} />)}
        </span>
        <button type="button" class="finish" onClick={() => go({ name: 'summary' })}>Finish</button>
      </header>

      <main key={idx} class={`sc wk ${slide}`} onPointerDown={onPointerDown} onPointerUp={onPointerUp}>
        <div class="mvrow">
          <span class="mv">{idx + 1} / {a.entries.length} · {e.slotName}</span>
          {slot && <button type="button" class="swap" onClick={() => setSwapOpen(true)}><Icon n="swap" s={16} />Swap</button>}
        </div>
        <h2 class="var">{v?.name ?? 'Unknown'}</h2>
        <div class="meta">
          <button type="button" class="mode" onClick={() => { haptic(); toggleMode(idx); }} aria-label={`Rep range: ${MODE_LABEL[e.mode]}. Tap to switch.`}>
            <span class={e.mode === 'I' ? 'on' : ''}>INT</span><span class={e.mode === 'V' ? 'on' : ''}>VOL</span>
          </button>
          <span>{range[0]}–{range[1]} reps</span>
          {e.bump && <span class="bump">↑ +{fmtW(v?.inc)} kg</span>}
        </div>

        <div class="sets" style={{ gridTemplateColumns: `repeat(${Math.min(e.sets.length + 1, 4)}, minmax(0, 1fr))` }}>
          {e.sets.map((x, i) => (
            <button type="button" class={`set ${x.done ? 'done' : ''} ${i === ci ? 'cur' : ''}`} disabled={!x.done}
              onClick={() => { haptic(); undoSet(idx, i); }} aria-label={x.done ? `Set ${i + 1}: ${fmtW(x.w)} kg × ${x.r}. Tap to undo.` : `Set ${i + 1}`}>
              <small>Set {i + 1}</small>
              <b>{x.done ? `${fmtW(x.w)}×${x.r}` : i === ci ? 'Now' : `${fmtW(x.w)}×${x.gr}`}</b>
            </button>
          ))}
          <span class="setctl">
            <button type="button" onClick={() => addSet(idx)} aria-label="Add a set"><Icon n="plus" s={16} w={2.5} /></button>
            {e.sets.length > 1 && !e.sets[e.sets.length - 1].done && <button type="button" onClick={() => removeSet(idx)} aria-label="Remove last set"><Icon n="minus" s={16} w={2.5} /></button>}
          </span>
        </div>

        {s ? (
          <>
            <div class="big">
              <div class="num">
                <span class="lbl">kg</span>
                <span class={`val ${s.w !== s.gw ? 'chg' : ''}`}>{fmtW(s.w)}</span>
                <span class="pm">
                  <RepeatButton onStep={() => adjust(idx, ci, 'w', -1)} aria-label="Less weight"><Icon n="minus" s={22} w={2.5} /></RepeatButton>
                  <RepeatButton onStep={() => adjust(idx, ci, 'w', 1)} aria-label="More weight"><Icon n="plus" s={22} w={2.5} /></RepeatButton>
                </span>
              </div>
              <span class="x">×</span>
              <div class="num">
                <span class="lbl">reps</span>
                <span class={`val ${dev}`}>{s.r}</span>
                <span class="pm">
                  <RepeatButton onStep={() => adjust(idx, ci, 'r', -1)} aria-label="One rep fewer"><Icon n="minus" s={22} w={2.5} /></RepeatButton>
                  <RepeatButton onStep={() => adjust(idx, ci, 'r', 1)} aria-label="One rep more"><Icon n="plus" s={22} w={2.5} /></RepeatButton>
                </span>
              </div>
            </div>
            <p class="goal">
              {s.gw == null ? 'First time on this one. Set the weight with − and +.'
                : `Goal ${fmtW(s.gw ?? s.w)} × ${s.gr}${last ? ` · last time ${fmtW(last[0].w)} × ${last.map((x) => x.r).join(' · ')}` : ''}`}
            </p>
            <button type="button" class="log" onClick={() => { unlockAudio(); haptic(); logSet(idx, ci); }}>Log set {ci + 1}</button>
          </>
        ) : (
          <>
            <div class="done-box">
              <Icon n="check" s={40} w={3} />
              <b>{v?.name} done</b>
              <span>{e.sets.map((x) => `${fmtW(x.w)}×${x.r}`).join('   ')}</span>
            </div>
            {idx < a.entries.length - 1
              ? <button type="button" class="log" onClick={() => setCur(idx + 1)}>Next exercise</button>
              : <button type="button" class="log" onClick={() => go({ name: 'summary' })}>Finish workout</button>}
          </>
        )}

        {a.restEnd && <RestTimer key={a.restEnd} end={a.restEnd} total={a.restTotal ?? 0} />}
      </main>

      <nav class="wnav">
        <button type="button" onClick={() => setCur(idx - 1)} disabled={idx === 0}><Icon n="left" w={2.5} />Prev</button>
        <span class="dots">{a.entries.map((_, i) => <button type="button" class={i === idx ? 'on' : ''} onClick={() => setCur(i)} aria-label={`Exercise ${i + 1}`} />)}</span>
        <button type="button" onClick={() => setCur(idx + 1)} disabled={idx === a.entries.length - 1}>Next<Icon n="right" w={2.5} /></button>
      </nav>

      {swapOpen && slot && <SwapSheet d={d} ei={idx} entry={e} slot={slot} onClose={() => setSwapOpen(false)} />}
    </>
  );
}
