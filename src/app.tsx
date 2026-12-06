import { useRef } from 'preact/hooks';
import { loaded } from './data/store';
import { backOf, go, navDir, route } from './ui';
import { Home } from './screens/Home';
import { Start } from './screens/Start';
import { WorkoutScreen } from './screens/Workout';
import { Summary } from './screens/Summary';
import { Editor } from './screens/Editor';
import { Progress } from './screens/Progress';
import { Settings } from './screens/Settings';

/** Swipe in from the left edge to go back, like iOS navigation. */
function useEdgeBack() {
  const el = useRef<HTMLDivElement>(null);
  const d = useRef<{ x: number; y: number; dx: number; on: boolean } | null>(null);
  const set = (x: number, anim: boolean) => {
    const s = el.current?.style; if (!s) return;
    s.transition = anim ? 'transform .2s ease-out, opacity .2s' : 'none';
    s.transform = x ? `translateX(${x}px)` : ''; s.opacity = x ? String(1 - Math.min(0.4, x / 800)) : '';
  };
  return {
    ref: el,
    onTouchStart: (e: TouchEvent) => {
      const t = e.touches[0];
      d.current = t.clientX < 28 && backOf(route.value) ? { x: t.clientX, y: t.clientY, dx: 0, on: false } : null;
    },
    onTouchMove: (e: TouchEvent) => {
      const g = d.current; if (!g) return;
      const t = e.touches[0], dx = t.clientX - g.x, dy = t.clientY - g.y;
      if (!g.on) { if (Math.abs(dy) > 12 && Math.abs(dy) > dx) { d.current = null; return; } if (dx > 10) g.on = true; else return; }
      e.preventDefault(); g.dx = Math.max(0, dx); set(g.dx, false);
    },
    onTouchEnd: () => {
      const g = d.current; d.current = null; if (!g?.on) return;
      const back = backOf(route.value);
      if (back && g.dx > Math.min(120, innerWidth * 0.3)) { set(0, false); go(back); }
      else set(0, true);
    },
  };
}

export function App() {
  const edge = useEdgeBack();
  if (!loaded.value) return <div class="screen" />;
  const r = route.value;
  return (
    <div class={`screen nav-${navDir.value}`} key={r.name} {...edge}>
      {r.name === 'home' && <Home />}
      {r.name === 'start' && <Start sessionId={r.sessionId} />}
      {r.name === 'workout' && <WorkoutScreen />}
      {r.name === 'summary' && <Summary />}
      {r.name === 'editor' && <Editor key={r.sessionId ?? 'new'} sessionId={r.sessionId} />}
      {r.name === 'progress' && <Progress />}
      {r.name === 'settings' && <Settings />}
    </div>
  );
}
