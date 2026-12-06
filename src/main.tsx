import { render } from 'preact';
import { registerSW } from 'virtual:pwa-register';
import '@fontsource/barlow/400.css';
import '@fontsource/barlow/500.css';
import '@fontsource/barlow/600.css';
import '@fontsource/barlow-condensed/600.css';
import '@fontsource/barlow-condensed/700.css';
import '@fontsource/barlow-condensed/800.css';
import './styles.css';
import { App } from './app';
import { data, load } from './data/store';
import { startSync } from './data/sync';
import { route } from './ui';

registerSW({ immediate: true });

// iOS home-screen apps size 100% / 100vh short of the real screen (the status bar area is left out),
// leaving a gap under the tab bar. In standalone mode the app owns the whole screen, so use that.
function fitHeight() {
  const standalone = matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone;
  const portrait = innerHeight >= innerWidth;
  const full = portrait ? Math.max(screen.height, screen.width) : Math.min(screen.height, screen.width);
  const h = standalone ? Math.max(innerHeight, full) : innerHeight;
  document.documentElement.style.setProperty('--app-h', `${h}px`);
}
fitHeight();
addEventListener('resize', fitHeight);
addEventListener('orientationchange', () => setTimeout(fitHeight, 300));

// Native feel on iOS:
// - pinch zoom: iOS ignores user-scalable=no, so cancel the gesture events and multi-finger moves
for (const t of ['gesturestart', 'gesturechange', 'gestureend']) document.addEventListener(t, (e) => e.preventDefault(), { passive: false });
document.addEventListener('touchmove', (e) => { if (e.touches.length > 1) e.preventDefault(); }, { passive: false });
// - :active press styles only fire on iOS when a touch listener exists
document.addEventListener('touchstart', () => {}, { passive: true });
// - after the keyboard closes iOS can leave the fixed layout shifted up
document.addEventListener('focusout', () => setTimeout(() => {
  const a = document.activeElement;
  if (!a || a === document.body || !a.matches('input, select, textarea')) window.scrollTo(0, 0);
}, 60));
// - no long-press menus on buttons
document.addEventListener('contextmenu', (e) => { if (!(e.target as Element).closest('input, textarea')) e.preventDefault(); });

load().then(() => {
  if (data.value.active) route.value = { name: 'workout' };
  startSync();
});

render(<App />, document.getElementById('app')!);
