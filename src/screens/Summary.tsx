import { useState } from 'preact/hooks';
import { adjust, data, discardWorkout, finishWorkout } from '../data/store';
import { MODE_SHORT, fmtW } from '../data/model';
import { previewNext } from '../data/progression';
import { syncNow, isConnected } from '../data/sync';
import { Icon, RepeatButton, go, haptic } from '../ui';

export function Summary() {
  const d = data.value;
  const a = d.active;
  const [confirm, setConfirm] = useState(false);
  const [editing, setEditing] = useState<number | null>(null);
  if (!a) { go({ name: 'home' }); return null; }
  const session = d.sessions.find((s) => s.id === a.sessionId);
  const logged = a.entries.reduce((n, e) => n + e.sets.filter((s) => s.done).length, 0);
  const mins = Math.max(1, Math.round((Date.now() - a.startedAt) / 60000));
  const save = () => { haptic(); finishWorkout(); if (isConnected()) void syncNow(); go({ name: 'home' }); };

  return (
    <>
      <header class="top">
        <button type="button" class="back" onClick={() => go({ name: 'workout' })}><Icon n="left" w={2.5} />Workout</button>
        <span class="eyebrow">{mins} min · {logged} sets</span>
      </header>
      <main class="sc pad col">
        <h1 class="h1 sm">Nice work</h1>
        <p class="muted">Check the numbers, then save. Tap an exercise to fix a typo.</p>

        <div class="sum">
          {a.entries.map((e, ei) => {
            const done = e.sets.map((s, si) => ({ s, si })).filter((x) => x.s.done);
            const v = d.variants[e.variantId];
            const slot = session?.slots.find((x) => x.id === e.slotId);
            const next = previewNext(e, slot, v?.inc ?? 2.5);
            const open = editing === ei;
            return (
              <div class={`sum-e ${done.length ? '' : 'skip'}`} key={ei}>
                <button type="button" class="sum-h" onClick={() => setEditing(open ? null : ei)} disabled={!done.length}>
                  <span><small>{e.slotName} · {MODE_SHORT[e.mode]}</small><b>{v?.name}</b></span>
                  <span class="sum-s">{done.length ? done.map(({ s }) => `${fmtW(s.w)}×${s.r}`).join('  ') : 'Skipped'}</span>
                </button>
                {open && done.map(({ s, si }) => (
                  <div class="fix" key={si}>
                    <span class="lbl">Set {si + 1}</span>
                    <span class="fx">
                      <RepeatButton onStep={() => adjust(ei, si, 'w', -1)} aria-label="Less weight"><Icon n="minus" /></RepeatButton>
                      <b>{fmtW(s.w)}<small>kg</small></b>
                      <RepeatButton onStep={() => adjust(ei, si, 'w', 1)} aria-label="More weight"><Icon n="plus" /></RepeatButton>
                    </span>
                    <span class="fx">
                      <RepeatButton onStep={() => adjust(ei, si, 'r', -1)} aria-label="One rep fewer"><Icon n="minus" /></RepeatButton>
                      <b>{s.r}<small>reps</small></b>
                      <RepeatButton onStep={() => adjust(ei, si, 'r', 1)} aria-label="One rep more"><Icon n="plus" /></RepeatButton>
                    </span>
                  </div>
                ))}
                {next && (
                  <div class={`sum-n ${next.bump ? 'nb' : ''}`}>
                    {next.bump ? <><Icon n="up" s={14} w={3} />Next time {fmtW(next.sets[0].w)} kg × {next.sets[0].r}</>
                      : <>Next time {fmtW(next.sets[0].w)} kg × {next.sets.map((x) => x.r).join(' · ')}</>}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <button type="button" class="log" onClick={save} disabled={!logged}>{logged ? 'Save workout' : 'Nothing logged yet'}</button>
        {!confirm ? (
          <button type="button" class="link danger" onClick={() => setConfirm(true)}>Discard this workout</button>
        ) : (
          <div class="confirm">
            <span>Throw away {logged} logged sets?</span>
            <button type="button" class="btn" onClick={() => setConfirm(false)}>Keep</button>
            <button type="button" class="btn danger" onClick={() => { discardWorkout(); go({ name: 'home' }); }}>Discard</button>
          </div>
        )}
      </main>
    </>
  );
}
