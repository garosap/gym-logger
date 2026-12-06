import { data, startWorkout } from '../data/store';
import { MODE_LABEL, type Mode } from '../data/model';
import { Icon, go } from '../ui';

export function Start({ sessionId }: { sessionId: string }) {
  const d = data.value;
  const s = d.sessions.find((x) => x.id === sessionId);
  if (!s) { go({ name: 'home' }); return null; }
  const last = [...d.workouts].reverse().find((w) => w.sessionId === s.id);
  const range = (m: Mode) => {
    const los = s.slots.map((x) => x.ranges[m][0]), his = s.slots.map((x) => x.ranges[m][1]);
    return los.length ? `${Math.min(...los)}–${Math.max(...his)} reps` : '';
  };
  const begin = (m: Mode) => { startWorkout(s.id, m); go({ name: 'workout' }); };
  const usable = s.slots.filter((x) => x.variantIds.length);

  return (
    <>
      <header class="top">
        <button type="button" class="back" onClick={() => go({ name: 'home' })}><Icon n="left" w={2.5} />Back</button>
        <span class="eyebrow">{s.name}</span>
      </header>
      <main class="sc pad col">
        <h1 class="h1 sm">Pick today’s mode</h1>
        <p class="muted">{last ? `Last time you did ${MODE_LABEL[last.mode]}.` : 'First time doing this session.'}</p>
        {usable.length === 0 ? (
          <div class="empty">
            <b>No exercises yet</b>
            <p>Add at least one movement with one option before starting.</p>
            <button type="button" class="btn pri" onClick={() => go({ name: 'editor', sessionId: s.id })}>Edit session</button>
          </div>
        ) : (
          <>
            <button type="button" class="mt" onClick={() => begin('I')}>
              <b>Intensity</b><span>Heavy · {range('I')} · {Math.round(d.settings.rest.I / 60 * 10) / 10} min rest</span><Icon n="right" s={24} w={3} />
            </button>
            <button type="button" class="mt alt" onClick={() => begin('V')}>
              <b>Volume</b><span>Lighter · {range('V')} · {d.settings.rest.V} s rest</span><Icon n="right" s={24} w={3} />
            </button>
          </>
        )}
        <div class="plan">
          <span class="lbl">Today’s exercises</span>
          {s.slots.map((sl) => {
            const v = sl.lastVariantId && sl.variantIds.includes(sl.lastVariantId) ? sl.lastVariantId : sl.variantIds[0];
            return <div class="pr" key={sl.id}><span>{sl.name}</span><b>{v ? d.variants[v]?.name : 'No options'}</b></div>;
          })}
        </div>
      </main>
    </>
  );
}
