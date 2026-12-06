import { loaded } from './data/store';
import { route } from './ui';
import { Home } from './screens/Home';
import { Start } from './screens/Start';
import { WorkoutScreen } from './screens/Workout';
import { Summary } from './screens/Summary';
import { Editor } from './screens/Editor';
import { Progress } from './screens/Progress';
import { Settings } from './screens/Settings';

export function App() {
  if (!loaded.value) return <div class="screen" />;
  const r = route.value;
  return (
    <div class="screen">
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
