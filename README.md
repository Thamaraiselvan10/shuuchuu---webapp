# Shuuchuu (Concentration) 🎯

![Version](https://img.shields.io/badge/version-0.9.0--beta.1-blue.svg) ![License](https://img.shields.io/badge/license-MIT-green.svg) ![React](https://img.shields.io/badge/React-18-blue.svg) ![Vite](https://img.shields.io/badge/Vite-4-purple.svg)

**Shuuchuu** is an all-in-one productivity app for focus, tasks, goals, habits, notes and journaling. This repository is the **web version** of the Shuuchuu desktop app: the same features, running in the browser.

- **Offline first.** All data lives in this browser (SQLite via `sql.js`, saved to IndexedDB). No account is needed.
- **Optional account and cloud sync** (Supabase). The diary only syncs encrypted, with its own passphrase.

## Features

- **Today**: dashboard with the day at a glance and a "Close your day" ritual.
- **Tasks**: today's focus, categories, estimates, rescheduling.
- **Goals & Projects**: goal wizard, milestones, journey timeline.
- **Habits**: habit builder, streaks, heatmap, habit ideas.
- **Focus Time**: focus dial timer, task picker, session end card, focus lines.
- **Calendar**: day / week / month / agenda views, drag to plan, week planner.
- **Notes**: rich-text editor (TipTap), sketches, inbox sorting, labels.
- **Diary**: mood, stickers, PIN lock (WebCrypto), Markdown / HTML export.
- **Wellness**: breathing and well-being tools.
- **Momentum**: levels, coins, quests, badges, plus the Cozy Room and Cozy Garden 3D games.
- **Settings & Profile**: themes and accents, notifications with quiet hours, backup and restore (JSON file), command palette (Ctrl+K).

### Not available on the web
These desktop-only features are hidden in the browser: the floating mini timer, the global quick-capture hotkey, launch at login, and "Open data folder".

## Tech stack

React 18, Vite, React Router (HashRouter), `sql.js`, `@supabase/supabase-js`, TipTap, React Three Fiber / three.js, dnd-kit, date-fns, lucide-react.

## Project structure

```
src/
  platform/index.js     The web platform layer: every browser/OS-specific call goes through here
  platform/web/         Browser database (database.js, idbStore.js), accounts (auth.js), cloud sync (sync/)
  pages/ components/ context/ services/ utils/ data/ hooks/ layouts/
config/cloud.json       Supabase URL + publishable key (public by design; Row Level Security protects data)
scripts/                Check scripts (npm run check:*)
public/                 Static assets (avatars, music, favicon)
```

## Getting started

Requires Node.js 18 or newer.

```bash
npm install
npm run dev        # http://localhost:5173
```

### Checks

```bash
npm run check:onboarding   # onboarding rules
npm run check:crypto       # diary encryption matches the desktop app
npm run check:sync         # sync engine (two simulated devices)
npm run check:tracking     # sync change tracking and backup/restore
```

### Production build

```bash
npm run build      # output in dist/
npm run preview    # serve the build locally
```

Deploy `dist/` to any static host served over **HTTPS** (needed for the diary encryption). `firebase.json` is set up for Firebase Hosting (`firebase deploy`).

### Notes

- Keep the app open in one tab at a time; a second tab shows "Shuuchuu is open in another tab."
- Browser data can be cleared by the user or the browser. Use Settings → Back up, or sign in to sync.

## Mobile layer (web only)

Phone app shell and tablet variant: `src/web/mobile/` (API and conventions in `src/web/mobile/README.md`). The only desktop switch is the `// WEB-MOBILE:` block in `src/layouts/Layout.jsx`; `npm run check:mobile` verifies it.

All phone/tablet-specific styling lives in `src/web/mobile/*.css`, imported once from `src/main.jsx`
(after `./index.css`). Files are per feature area and use the same class prefixes as desktop
(tk-, cl-, nt-, db-, gl-, hb-, mo-, ...). Every rule is inside an @media query (<=719 phone shell,
<=639 phone content, (hover:none)/(pointer:coarse) touch). Desktop CSS is never edited.
Desktop-ported JS files carrying `// WEB-MOBILE:` markers (re-apply after a desktop port):

```
src/components/TaskWindow.jsx          touch sensor (long-press drag)
src/components/calendar/TimeGrid.jsx   touch gestures / pointercancel
src/pages/Calendar.jsx                 default Day view on phones
src/pages/Notes.jsx                    back button for single-pane notes
(+ any added later: grep -rn "WEB-MOBILE" src)
```

When porting a desktop change: merge as usual, then `grep -rn WEB-MOBILE src` to confirm markers survived,
and run the mobile audit (`node scripts/mobile-audit.mjs`, with the dev server running; needs `playwright-core`,
set `PLAYWRIGHT_CORE=<path>` if it is not at the default location; output goes to the OS temp folder or `--out`;
`--desktop` runs a 1440x900 non-mobile context for regression screenshots; `scripts/mobile-extra.mjs` captures
interaction states). If a desktop class is renamed, update the matching selector in `src/web/mobile/`.

## License

This project is licensed under the MIT License.
