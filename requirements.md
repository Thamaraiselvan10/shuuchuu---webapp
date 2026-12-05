# Project Dependencies & Requirements

The dependencies of the Shuuchuu web app, grouped by what they do. `package.json` is the source of truth.

Requires **Node.js 18 or newer**. In a clone of this repository, run `npm install` once.

## Runtime dependencies (`dependencies`)

### User interface
- **`react`, `react-dom`**: UI framework.
- **`react-router-dom`**: client-side routing (HashRouter) between all pages.
- **`lucide-react`**: icons.
- **`@dnd-kit/core`, `@dnd-kit/sortable`, `@dnd-kit/utilities`**: drag and drop (tasks, goal steps, calendar planning).
- **`@tiptap/*`** (`core`, `react`, `starter-kit`, `extensions`, `extension-list`, `extension-highlight`, `pm`): the rich-text editor in Notes.
- **`@react-three/fiber`, `three`**: the Cozy Room and Cozy Garden 3D scenes in Momentum.
- **`@fontsource-variable/plus-jakarta-sans`, `@fontsource-variable/space-grotesk`, `@fontsource/jetbrains-mono`**: bundled fonts (no network fonts).

### Data
- **`sql.js`**: SQLite compiled to WebAssembly. The local database runs in the browser and is saved to IndexedDB.
- **`@supabase/supabase-js`**: optional accounts and cloud sync.
- **`date-fns`**: date handling (calendar, streaks, deadlines).
- **`uuid`**: unique ids for stored rows.

## Development dependencies (`devDependencies`)
- **`vite`, `@vitejs/plugin-react`**: dev server and production build.
- **`eslint`** and React plugins: linting.
- **`@types/react`, `@types/react-dom`**: editor type hints.

## Manual install (from scratch)

```bash
npm install @dnd-kit/core @dnd-kit/sortable @dnd-kit/utilities @fontsource-variable/plus-jakarta-sans @fontsource-variable/space-grotesk @fontsource/jetbrains-mono @react-three/fiber three @supabase/supabase-js @tiptap/core @tiptap/extension-highlight @tiptap/extension-list @tiptap/extensions @tiptap/pm @tiptap/react @tiptap/starter-kit date-fns lucide-react react react-dom react-router-dom sql.js uuid
npm install -D @types/react @types/react-dom @vitejs/plugin-react eslint eslint-plugin-react eslint-plugin-react-hooks eslint-plugin-react-refresh vite
```
