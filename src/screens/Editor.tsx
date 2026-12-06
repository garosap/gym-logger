import { useEffect, useRef, useState } from 'preact/hooks';
import { data, deleteSession, saveSession } from '../data/store';
import { DEFAULT_RANGES, MODE_LABEL, uid, type Mode, type Session, type Slot, type Variant } from '../data/model';
import { Icon, Stepper, backBlocked, go } from '../ui';

const INCS = [1, 1.25, 2, 2.5, 5, 10];
const guessInc = (name: string) => /dumbbell|\bdb\b/i.test(name) ? 2 : /machine|cable|pulldown|leg press|smith/i.test(name) ? 5 : 2.5;

export function Editor({ sessionId }: { sessionId?: string }) {
  const d = data.value;
  const orig = d.sessions.find((s) => s.id === sessionId);
  const [s, setS] = useState<Session>(() => orig ? structuredClone(orig)
    : { id: uid(), name: '', slots: [{ id: uid(), name: '', sets: 3, ranges: structuredClone(DEFAULT_RANGES), variantIds: [] }] });
  const [vars, setVars] = useState<Record<string, Variant>>(() => {
    const out: Record<string, Variant> = {};
    orig?.slots.forEach((sl) => sl.variantIds.forEach((id) => { if (d.variants[id]) out[id] = { ...d.variants[id] }; }));
    return out;
  });
  const [open, setOpen] = useState<string | null>(orig ? null : s.slots[0]?.id ?? null);
  const [newVar, setNewVar] = useState<Record<string, string>>({});
  const [confirmDel, setConfirmDel] = useState(false);
  const [err, setErr] = useState('');
  // swipe-back from the edge is only allowed while nothing has been changed
  const initial = useRef(JSON.stringify([s, vars]));
  const dirty = JSON.stringify([s, vars, newVar]) !== JSON.stringify([...JSON.parse(initial.current), {}]);
  useEffect(() => { backBlocked.value = dirty; }, [dirty]);
  useEffect(() => () => { backBlocked.value = false; }, []);
  const known = Object.values(d.variants).map((v) => v.name);

  const upd = (i: number, fn: (sl: Slot) => void) => setS((p) => { const n = structuredClone(p); fn(n.slots[i]); return n; });
  const addSlot = () => {
    const id = uid();
    setS((p) => ({ ...p, slots: [...p.slots, { id, name: '', sets: 3, ranges: structuredClone(DEFAULT_RANGES), variantIds: [] }] }));
    setOpen(id);
  };
  const move = (i: number, dir: number) => setS((p) => {
    const n = [...p.slots]; const j = i + dir; if (j < 0 || j >= n.length) return p;
    [n[i], n[j]] = [n[j], n[i]]; return { ...p, slots: n };
  });
  const addVar = (i: number, slotId: string) => {
    const name = (newVar[slotId] ?? '').trim(); if (!name) return;
    const existing = Object.values({ ...d.variants, ...vars }).find((v) => v.name.toLowerCase() === name.toLowerCase());
    const v = existing ? { ...existing } : { id: uid(), name, inc: guessInc(name) };
    setVars((p) => ({ ...p, [v.id]: p[v.id] ?? v }));
    upd(i, (sl) => { if (!sl.variantIds.includes(v.id)) sl.variantIds.push(v.id); });
    setNewVar((p) => ({ ...p, [slotId]: '' }));
  };
  const setRange = (i: number, m: Mode, k: 0 | 1, delta: number) => upd(i, (sl) => {
    const r = sl.ranges[m]; r[k] = Math.max(1, Math.min(50, r[k] + delta));
    if (r[0] > r[1]) { if (k === 0) r[1] = r[0]; else r[0] = r[1]; }
  });

  const save = () => {
    const name = s.name.trim();
    if (!name) { setErr('Give the session a name.'); return; }
    const allVars = { ...vars };
    const slots = s.slots.map((sl, i) => {
      const ids = [...sl.variantIds];
      const pending = (newVar[sl.id] ?? '').trim(); // typed but not added yet
      if (pending) {
        const ex = Object.values({ ...d.variants, ...allVars }).find((v) => v.name.toLowerCase() === pending.toLowerCase());
        const v = ex ? { ...ex } : { id: uid(), name: pending, inc: guessInc(pending) };
        allVars[v.id] = allVars[v.id] ?? v;
        if (!ids.includes(v.id)) ids.push(v.id);
      }
      return { ...sl, variantIds: ids, name: sl.name.trim() || `Movement ${i + 1}` };
    });
    const vars_ = allVars;
    const used: Record<string, Variant> = {};
    slots.forEach((sl) => sl.variantIds.forEach((id) => { if (vars_[id]) used[id] = { ...vars_[id], name: vars_[id].name.trim() || d.variants[id]?.name || 'Unnamed' }; }));
    saveSession({ ...s, name, slots }, used);
    go({ name: 'home' });
  };

  return (
    <>
      <header class="top">
        <button type="button" class="back" onClick={() => go({ name: 'home' })}><Icon n="left" w={2.5} />Cancel</button>
        <span class="eyebrow">{orig ? 'Edit session' : 'New session'}</span>
        <button type="button" class="finish" onClick={save}>Save</button>
      </header>
      <main class="sc pad col">
        <label class="lbl" for="sn">Session name</label>
        <input id="sn" class="inp big-inp" value={s.name} placeholder="e.g. Upper A" autocomplete="off" autocapitalize="words" autocorrect="off" spellcheck={false} enterkeyhint="done" 
          onInput={(e) => { setS({ ...s, name: e.currentTarget.value }); setErr(''); }} />
        {err && <p class="err">{err}</p>}

        <span class="lbl">Movements</span>
        <div class="eds">
          {s.slots.length === 0 && <p class="muted">Add the movements you train in this session, like “Horizontal push”. Then list the exercises you can use for each one.</p>}
          {s.slots.map((sl, i) => {
            const isOpen = open === sl.id;
            return (
              <div class={`ed ${isOpen ? 'open' : ''}`} key={sl.id}>
                <div class="ed-h">
                  <button type="button" class="ed-t" onClick={() => setOpen(isOpen ? null : sl.id)} aria-expanded={isOpen}>
                    <b>{sl.name || `Movement ${i + 1}`}</b>
                    <small>{sl.sets} sets · INT {sl.ranges.I[0]}–{sl.ranges.I[1]} · VOL {sl.ranges.V[0]}–{sl.ranges.V[1]} · {sl.variantIds.length} option{sl.variantIds.length === 1 ? '' : 's'}</small>
                  </button>
                  <span class="ed-mv">
                    <button type="button" onClick={() => move(i, -1)} disabled={i === 0} aria-label="Move up"><Icon n="up" /></button>
                    <button type="button" onClick={() => move(i, 1)} disabled={i === s.slots.length - 1} aria-label="Move down"><Icon n="down" /></button>
                  </span>
                </div>
                {isOpen && (
                  <div class="ed-b">
                    <label class="lbl" for={`mn-${sl.id}`}>Movement</label>
                    <input id={`mn-${sl.id}`} class="inp" value={sl.name} placeholder="e.g. Horizontal push" autocomplete="off" autocapitalize="words" autocorrect="off" spellcheck={false} enterkeyhint="done" 
                      onInput={(e) => { const v = e.currentTarget.value; upd(i, (x) => { x.name = v; }); }} />

                    <div class="ed-grid">
                      <span>Working sets</span>
                      <Stepper label="sets" value={sl.sets} onDec={() => upd(i, (x) => { x.sets = Math.max(1, x.sets - 1); })} onInc={() => upd(i, (x) => { x.sets = Math.min(6, x.sets + 1); })} />
                      {(['I', 'V'] as Mode[]).map((m) => (
                        <>
                          <span>{MODE_LABEL[m]} reps</span>
                          <span class="rng">
                            <Stepper label={`${MODE_LABEL[m]} low`} value={sl.ranges[m][0]} onDec={() => setRange(i, m, 0, -1)} onInc={() => setRange(i, m, 0, 1)} />
                            <i>to</i>
                            <Stepper label={`${MODE_LABEL[m]} high`} value={sl.ranges[m][1]} onDec={() => setRange(i, m, 1, -1)} onInc={() => setRange(i, m, 1, 1)} />
                          </span>
                        </>
                      ))}
                    </div>

                    <span class="lbl">Exercise options</span>
                    <div class="vl">
                      {sl.variantIds.map((id) => {
                        const v = vars[id]; if (!v) return null;
                        return (
                          <div class="vr" key={id}>
                            <input class="inp" value={v.name} aria-label="Exercise name" autocomplete="off" autocapitalize="words" autocorrect="off" spellcheck={false} enterkeyhint="done"  onInput={(e) => { const nm = e.currentTarget.value; setVars((p) => ({ ...p, [id]: { ...p[id], name: nm } })); }} />
                            <select class="inp sel" value={v.inc} aria-label="Weight step" onChange={(e) => { const inc = Number(e.currentTarget.value); setVars((p) => ({ ...p, [id]: { ...p[id], inc } })); }}>
                              {INCS.map((n) => <option value={n}>+{n} kg</option>)}
                            </select>
                            <button type="button" class="ic-btn" onClick={() => upd(i, (x) => { x.variantIds = x.variantIds.filter((y) => y !== id); })} aria-label={`Remove ${v.name}`}><Icon n="x" /></button>
                          </div>
                        );
                      })}
                      <form class="vr" onSubmit={(e) => { e.preventDefault(); addVar(i, sl.id); }}>
                        <input class="inp" list="known-vars" value={newVar[sl.id] ?? ''} placeholder="Add option, e.g. Dumbbell bench" autocomplete="off" autocapitalize="words" autocorrect="off" spellcheck={false} enterkeyhint="enter"
                          onInput={(e) => { const v = e.currentTarget.value; setNewVar((p) => ({ ...p, [sl.id]: v })); }} />
                        <button type="submit" class="btn sm">Add</button>
                      </form>
                    </div>
                    <p class="hint">Each option keeps its own goals. The weight step is how much gets added when you reach the top of the range.</p>
                    <button type="button" class="link danger" onClick={() => setS((p) => ({ ...p, slots: p.slots.filter((x) => x.id !== sl.id) }))}><Icon n="trash" s={16} />Remove movement</button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
        <datalist id="known-vars">{known.map((n) => <option value={n} />)}</datalist>
        <button type="button" class="add" onClick={addSlot}>+ Add movement</button>

        <button type="button" class="log" onClick={save}>Save session</button>
        {orig && d.active?.sessionId !== orig.id && (!confirmDel ? (
          <button type="button" class="link danger" onClick={() => setConfirmDel(true)}>Delete session</button>
        ) : (
          <div class="confirm">
            <span>Delete “{orig.name}”? Logged workouts stay in your history.</span>
            <button type="button" class="btn" onClick={() => setConfirmDel(false)}>Keep</button>
            <button type="button" class="btn danger" onClick={() => { deleteSession(orig.id); go({ name: 'home' }); }}>Delete</button>
          </div>
        ))}
      </main>
    </>
  );
}
