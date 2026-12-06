import type { ComponentChildren, ButtonHTMLAttributes } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { signal } from '@preact/signals';

export type Route =
  | { name: 'home' }
  | { name: 'start'; sessionId: string }
  | { name: 'workout' }
  | { name: 'summary' }
  | { name: 'editor'; sessionId?: string }
  | { name: 'progress' }
  | { name: 'settings' };

export const route = signal<Route>({ name: 'home' });
/** How the last navigation should animate. */
export const navDir = signal<'none' | 'push' | 'back' | 'fade'>('none');
const DEPTH: Record<Route['name'], number> = { home: 0, progress: 0, settings: 0, start: 1, editor: 1, workout: 2, summary: 3 };
export const go = (r: Route) => {
  const p = route.value;
  navDir.value = DEPTH[p.name] === 0 && DEPTH[r.name] === 0 ? 'fade' : DEPTH[r.name] >= DEPTH[p.name] ? 'push' : 'back';
  route.value = r;
};

/** Where a swipe from the left edge goes. Editor opts out while it has unsaved changes. */
export const backBlocked = signal(false);
export function backOf(r: Route): Route | null {
  if (r.name === 'start') return { name: 'home' };
  if (r.name === 'summary') return { name: 'workout' };
  if (r.name === 'editor' && !backBlocked.value) return { name: 'home' };
  return null;
}

/* ---------- haptics ----------
   iOS Safari has no vibration API, but toggling a native switch control (iOS 18+) plays the system tick. */
export function haptic() {
  try {
    if (navigator.vibrate) { navigator.vibrate(8); return; }
    const label = document.createElement('label');
    const input = document.createElement('input');
    input.type = 'checkbox'; input.setAttribute('switch', '');
    label.appendChild(input); label.style.display = 'none';
    document.head.appendChild(label); label.click(); label.remove();
  } catch { /* no haptics */ }
}

/** Button that fires once on tap and repeats while held, like a native stepper. */
export function RepeatButton({ onStep, children, ...rest }: { onStep: () => void; children: ComponentChildren } & Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'onClick'>) {
  const t = useRef<number | undefined>(undefined);
  const held = useRef(false);
  const fn = useRef(onStep); fn.current = onStep;
  const stop = () => { clearTimeout(t.current); clearInterval(t.current); };
  useEffect(() => stop, []);
  return (
    <button type="button" {...rest}
      onPointerDown={() => {
        held.current = false; stop();
        t.current = window.setTimeout(() => {
          held.current = true; fn.current(); haptic();
          t.current = window.setInterval(() => fn.current(), 90);
        }, 380);
      }}
      onPointerUp={stop} onPointerLeave={stop} onPointerCancel={stop}
      onClick={() => { if (held.current) { held.current = false; return; } fn.current(); haptic(); }}>
      {children}
    </button>
  );
}

const P: Record<string, string> = {
  swap: '<path d="M7 4 3 8l4 4"/><path d="M3 8h14"/><path d="m17 20 4-4-4-4"/><path d="M21 16H7"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  minus: '<path d="M5 12h14"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  left: '<path d="m15 18-6-6 6-6"/>',
  right: '<path d="m9 18 6-6-6-6"/>',
  up: '<path d="m18 15-6-6-6 6"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
  x: '<path d="M18 6 6 18M6 6l12 12"/>',
  cloud: '<path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z"/>',
  dumb: '<path d="M6.5 6.5v11M17.5 6.5v11M3.5 9.5v5M20.5 9.5v5M6.5 12h11"/>',
  chart: '<path d="M3 3v18h18"/><path d="m7 15 4-4 3 3 6-7"/>',
  sliders: '<path d="M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1"/><circle cx="15" cy="6" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="17" cy="18" r="2"/>',
  edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/>',
  trash: '<path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14"/>',
};

export function Icon({ n, s = 18, w = 2 }: { n: keyof typeof P | string; s?: number; w?: number }) {
  return (
    <svg class="ic" viewBox="0 0 24 24" width={s} height={s} fill="none" stroke="currentColor" stroke-width={w}
      stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" dangerouslySetInnerHTML={{ __html: P[n] }} />
  );
}

export function Sheet({ onClose, label, children }: { onClose: () => void; label: string; children: ComponentChildren }) {
  // drag down to dismiss, like a native sheet
  const el = useRef<HTMLDivElement>(null);
  const drag = useRef<{ y: number; t: number; dy: number } | null>(null);
  const [closing, setClosing] = useState(false);
  const close = () => { if (closing) return; setClosing(true); setTimeout(onClose, 200); };
  const setY = (y: number, anim: boolean) => { const s = el.current?.style; if (!s) return; s.transition = anim ? 'transform .2s ease-out' : 'none'; s.transform = y ? `translateY(${y}px)` : ''; };
  return (
    <>
      <div class={`ov ${closing ? 'out' : ''}`} onClick={close} />
      <div ref={el} class={`sheet ${closing ? 'out' : ''}`} role="dialog" aria-label={label}
        onTouchStart={(e) => { const sc = el.current!; drag.current = sc.scrollTop <= 0 ? { y: e.touches[0].clientY, t: Date.now(), dy: 0 } : null; }}
        onTouchMove={(e) => {
          const d = drag.current; if (!d) return;
          d.dy = e.touches[0].clientY - d.y;
          if (d.dy > 0) { e.preventDefault(); setY(d.dy, false); } else if (d.dy < -8) { drag.current = null; setY(0, true); }
        }}
        onTouchEnd={() => {
          const d = drag.current; drag.current = null; if (!d) return;
          const fast = d.dy > 40 && d.dy / Math.max(1, Date.now() - d.t) > 0.5;
          if (d.dy > 110 || fast) { setY(0, false); close(); } else setY(0, true);
        }}>
        <div class="sh-grab" />
        {children}
      </div>
    </>
  );
}

export function Stepper({ value, onDec, onInc, label }: { value: string | number; onDec: () => void; onInc: () => void; label: string }) {
  return (
    <span class="stp" role="group" aria-label={label}>
      <RepeatButton onStep={onDec} aria-label={`Decrease ${label}`}><Icon n="minus" /></RepeatButton>
      <b>{value}</b>
      <RepeatButton onStep={onInc} aria-label={`Increase ${label}`}><Icon n="plus" /></RepeatButton>
    </span>
  );
}

export function TabBar({ on }: { on: 'home' | 'progress' | 'settings' }) {
  const tabs: Array<[Route['name'], string, string]> = [['home', 'dumb', 'Train'], ['progress', 'chart', 'Progress'], ['settings', 'sliders', 'Settings']];
  return (
    <nav class="tab" aria-label="Sections">
      {tabs.map(([name, icon, label]) => (
        <button type="button" class={on === name ? 'on' : ''} aria-current={on === name ? 'page' : undefined}
          onClick={() => { if (on !== name) { haptic(); go({ name } as Route); } }}>
          <Icon n={icon} s={20} /><span>{label}</span>
        </button>
      ))}
    </nav>
  );
}

export function ago(ts: number | null | undefined): string {
  if (!ts) return 'never';
  const days = Math.floor((startOfDay(Date.now()) - startOfDay(ts)) / 86400000);
  if (days <= 0) return 'today';
  if (days === 1) return 'yesterday';
  if (days < 14) return `${days} days ago`;
  if (days < 60) return `${Math.round(days / 7)} weeks ago`;
  return `${Math.round(days / 30)} months ago`;
}
const startOfDay = (t: number) => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };

export const shortDate = (t: number) => new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
