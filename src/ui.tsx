import type { ComponentChildren } from 'preact';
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
export const go = (r: Route) => { route.value = r; requestAnimationFrame(() => document.querySelector('.sc')?.scrollTo(0, 0)); };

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
  return (
    <>
      <div class="ov" onClick={onClose} />
      <div class="sheet" role="dialog" aria-label={label}>
        <div class="sh-grab" />
        {children}
      </div>
    </>
  );
}

export function Stepper({ value, onDec, onInc, label }: { value: string | number; onDec: () => void; onInc: () => void; label: string }) {
  return (
    <span class="stp" role="group" aria-label={label}>
      <button type="button" onClick={onDec} aria-label={`Decrease ${label}`}><Icon n="minus" /></button>
      <b>{value}</b>
      <button type="button" onClick={onInc} aria-label={`Increase ${label}`}><Icon n="plus" /></button>
    </span>
  );
}

export function TabBar({ on }: { on: 'home' | 'progress' | 'settings' }) {
  const tabs: Array<[Route['name'], string, string]> = [['home', 'dumb', 'Train'], ['progress', 'chart', 'Progress'], ['settings', 'sliders', 'Settings']];
  return (
    <nav class="tab" aria-label="Sections">
      {tabs.map(([name, icon, label]) => (
        <button type="button" class={on === name ? 'on' : ''} aria-current={on === name ? 'page' : undefined}
          onClick={() => go({ name } as Route)}>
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
