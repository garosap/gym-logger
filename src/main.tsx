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

load().then(() => {
  if (data.value.active) route.value = { name: 'workout' };
  startSync();
});

render(<App />, document.getElementById('app')!);
