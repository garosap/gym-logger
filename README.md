# Gym Logger

A tiny iPhone gym log (PWA). Make a session once, log each working set in one or two taps, and the app sets next time's goal using double progression.

- **Two rep ranges per movement:** Intensity (e.g. 5–8) and Volume (e.g. 10–15). You pick one when you start, and you can switch any exercise mid-workout.
- **Options per movement:** "Horizontal push" can be barbell bench, DB bench or machine press. Each option keeps its own goals for each range. The workout opens on whichever option you used last.
- **Double progression:**
  - Hit the top of the range on every set → the weight goes up one step and reps reset to the bottom.
  - Otherwise → same weight, +1 rep.
- **Rest timer, progress charts, offline, kg.**
- **Data** lives on the phone (IndexedDB). It can also back up automatically to a secret GitHub Gist.

## Run locally

```bash
npm install
npm run dev      # http://localhost:5173
npm test         # progression + sync tests
npm run build    # production build in dist/
```

## Put it on your iPhone (free)

1. Create a GitHub repo and push this folder to its `main` branch.
2. In the repo, go to **Settings → Pages → Build and deployment → Source** and choose **GitHub Actions**. Each push to `main` builds and deploys. The app ends up at `https://<you>.github.io/<repo>/`.
3. Open that URL in **Safari** on the iPhone, then tap **Share → Add to Home Screen**.
   - It now runs full-screen and works offline.
   - iOS does not auto-clear data for home-screen apps. **Deleting the icon does delete the data on the phone**, which is why you should turn on backup.

## Turn on backup (GitHub Gist)

1. On GitHub, go to **Settings → Developer settings → Personal access tokens → Fine-grained tokens → Generate new token**.
2. Choose the longest expiration you're comfortable with. Under **Account permissions**, set **Gists → Read and write**. Leave everything else off.
3. In the app, go to **Settings → Backup to GitHub Gist**, paste the token and tap **Connect**.

What happens after that:

- The app creates a **secret** gist named `gym-logger-data.json`, or reuses it if it already exists.
- It syncs a few seconds after every change, when you leave the app, and when you come back online. The newest copy wins.
- The gist keeps every revision, so an accidental overwrite can be undone from gist history.

Notes:

- The token is stored only on the phone and is never put in the gist.
- A secret gist is unlisted, not encrypted: anyone who has its exact URL can read it.
- **New phone:** install the app, then paste the same token. Everything comes back.
- **Manual backup:** Settings → Export JSON / Import JSON.

## iPhone limits worth knowing

- iOS has no vibration for web apps, and web apps can't run timers in the background. The rest timer is based on timestamps, so it is correct when you come back to the app. It beeps when the screen is on, and the app keeps the screen awake during a workout.
- The service worker updates the app on its own. If an update doesn't show up, close the app fully and open it again.

## Code map

| Path | What |
|---|---|
| `src/data/model.ts` | Types for the single JSON document |
| `src/data/progression.ts` | Double-progression engine (tested) |
| `src/data/store.ts` | Signals, IndexedDB save, all actions |
| `src/data/gist.ts`, `sync.ts` | Gist client and sync loop (tested) |
| `src/screens/*` | Home, Start, Workout, Summary, Editor, Progress, Settings |
| `src/styles.css` | Dark athletic theme |
