# Mobile app layer (web only)

Phones get a real mobile-app shell, tablets get a touch-first variant of the desktop layout, desktop is untouched.
Everything lives under `src/web/mobile/`. The ONLY desktop file with a switch is `src/layouts/Layout.jsx` (`// WEB-MOBILE:` markers).
Class prefix for everything here: `mx-`. Nothing in this folder is imported by the desktop bundle (MobileRoot and TabletOutlet are `React.lazy`).

The older flat files in this folder (`calendar.css`, `tasks.css`, ... imported from `src/main.jsx`) are the previous media-query layer.
They stay for tablets and for desktop pages that render inside a phone `Screen`. New phone UI goes in `screens/<area>/` with its own `mx-` CSS.

## 1. Device classes

`hooks/useDeviceClass.js`: `useDeviceClass()` -> `'phone' | 'tablet' | 'desktop'`, plus `useIsPhone()`, `useIsTablet()`, `getDeviceClass()`.

- phone: width < 600, or coarse pointer and width < 1024 (landscape phones stay phone)
- tablet: width 600-1023, or width >= 1024 with a coarse pointer
- desktop: everything else
- Override: `?device=phone|tablet|desktop` (also `#/?device=..`) or `localStorage.shuuchuu_device`; `?device=auto` clears it.
- `document.body.dataset.device` always holds the class (CSS: `body[data-device="phone"] ...`).
- Rotating or resizing swaps shells live; route, drafts (`useDraft`) and all context state survive (Layout hooks never unmount).

## 2. Shell architecture

`Layout.jsx` calls all of its hooks as before (Arrival, Onboarding, notifications, session-end, music, sync) and then, on phones, returns
`<MobileRoot layout={...}/>` instead of the sidebar layout. Focus music is played by `services/sound.js` (no `<audio>` element anywhere). On tablets the `<Outlet/>` is wrapped by `TabletOutlet`.

`MobileRoot` = providers (Layer manager, Sheet, ActionSheet, Palette, Shell) + `StackView` (route stack) + `TabBar` + `MiniFocusBar`
+ ModalHistoryBridge + the chrome that Layout owns (onboarding, arrival, toasts, celebration, session-end).

### Routes (`lib/routes.jsx`, phone route table)

Uses `useRoutes(ROUTES, frozenLocation)`, so each stack frame renders its own location. Screens are `lazy(() => import('../screens/<area>/index.jsx'))`.

| path | screen |
|---|---|
| `/` | Today (or More when `?more=1`) |
| `/tasks/*` `/focus` `/calendar/*` | tabs |
| `/goals`, `/goals/:id`, `/habits`, `/habits/:id` | list and detail are separate entries, so `useParams().id` works |
| `/notes/*` `/diary/*` `/wellness/*` `/settings/*` | splat, read `useLocation()` yourself |
| `/momentum`, `/momentum/room`, `/momentum/garden`, `/profile`, `/extensions` | More areas |

IMPORTANT, More URL: `App.jsx` has no `/more` route and an unmatched path unmounts Layout. More is therefore `/?more=1` (`MORE_URL`,
`isMoreSearch()` in `lib/routes.jsx`). Never navigate to `/more`. On non-phone devices `#/?more=1` redirects to `#/`.

### Adding a screen or route

1. Edit `screens/<area>/index.jsx` (default export `XScreen`). Render a `<Screen>` (below). Stubs currently render the desktop page through
   `components/DesktopPage.jsx` (`<DesktopPage title Page />`); replace the stub body with the real phone UI, keep the default export.
2. Need a new URL? Add a `lazy` import and a `{ path, element }` entry in `ROUTES` (param routes before the splat of the same area).
3. A new top-level area reachable from More: add it to the sections in `components/MoreScreen.jsx` (keep the `group-<id>` data-tour attributes).
4. Tablet override: in the same module `export function Tablet() { ... }`. `lib/tabletRoutes.js` maps first path segment -> module; add a key
   there for a new area. `TabletOutlet` renders `Tablet` if exported, otherwise the desktop Outlet. A `Tablet` component handles list and
   detail itself (`useLocation()`, it is not inside a `<Route>`).

### StackView transitions

Frames are keyed by id in one array (frames + leaving), so component instances persist.
- PUSH within a tab: slide-in, previous page parallaxes -22%, 280 ms, `cubic-bezier(.32,.72,0,1)` (`--mx-ease`).
- POP to a frame on the stack: slide-out. REPLACE: in-place update (same frame, no animation).
- Switching tabs or an unknown pop: 140 ms crossfade, stack resets.
- Edge-swipe-back from the left 20 px when depth > 1. Reduced motion: fades only.
- Convention: PUSH = a new page. REPLACE = state of the same page (`?day=`, `?view=`, filters). Use `nav.replace` for those.
- Same-URL pushes (history layers: sheets etc.) do not create a frame.

## 3. Navigation: `hooks/useMobileNav.js`

```js
const nav = useMobileNav();
nav.push('/goals/abc');   nav.replace('/tasks?filter=done');
nav.pop();                // back; falls back to parent when nothing to pop
nav.popToRoot();          // back to the tab root
nav.toTab('tasks');       // 'today'|'tasks'|'focus'|'calendar'|'more' (push from Today, replace from other tabs; resumes the tab's last URL)
nav.openPalette();        // full-screen command palette
nav.depth;                // frames in the current tab
```
`useTabStacks` remembers each tab's last URL in sessionStorage. Tapping the active tab pops to its root, tapping again scrolls to top.
Plain `useNavigate()` still works (the shell reacts to history), prefer `useMobileNav`.

## 4. Layers and the Back button (`hooks/useBackStack.jsx`)

Sheets, action sheets, the palette and legacy `Modal` dialogs each own a history entry (`state.mxLayer`). Hardware/browser Back closes the top
layer first, then pops pages. Programmatic close pops the entry after a `setTimeout(0)` reconcile, so a navigation that follows a close wins.
A layer that refuses to close (`dirty` confirm) is re-pushed after 260 ms. Entries left behind are auto-skipped with `navigate(-1)`.
You only use `useSheet` / `useActionSheet`; use `useLayer(open, onClose)` directly only for a custom overlay.

### Legacy desktop modals

`hooks/useModalHistoryBridge.jsx` watches `.modal-overlay`: it registers a layer, closes it with an Escape keydown on Back, and
`css/modal-as-sheet.css` restyles `.modal-overlay` / `.modal-content` as a bottom sheet (drag the header to dismiss) on phones.
Add `className="mx-full"` to a modal's `.modal-content` to make it a full-height page instead of a sheet. Existing desktop modals need no change.

## 5. Components (`components/`)

### `Screen` (default export of `Screen.jsx`)

```jsx
<Screen title="Tasks" subtitle large back actions leading trailing largeTrailing
        fab={{ icon, label, onClick, extended?, longPressActions? }}
        tabBar={true|false} onRefresh={async () => {}} search bottomBar={node}
        className padded appBar scrollRef>
  {children}
</Screen>
```
- `large`: 28 px title that scrolls with content and collapses into the bar. Default `true` when `back` is not passed.
- `back`: default `true` on any path that is not a tab root (areas under More return to More). Pass `back={false}` to suppress. A screen with `back` uses the compact bar.
- `search`: shows the Search action (opens the palette, carries `data-tour="search"`); default = same as `large`; pass `false` to hide.
- `tabBar={false}`: HIDES THE TAB BAR (and the mini focus bar) while this screen is on top. Use for editors, details, games, a running focus session.
  (Implemented through `lib/shellStore.js` `setFrameChrome`; the keyboard being open hides them too.)
- `bottomBar`: sticky buttons above keyboard and tab bar; the scroller gets matching padding. FAB moves above it.
- `onRefresh`: enables pull to refresh (64 px, haptic tick when armed). Only when scrollTop is 0.
- `padded` (default true): 16 px horizontal padding. `padded={false}` for edge-to-edge lists.
- `scrollRef`: attach to read/control the scroller. Tapping the active tab dispatches `shuuchuu:mx-scroll-top`.
- `appBar={false}`: no bar at all (full-bleed screens).

### AppBar actions

`actions=[{ id, icon, label, onClick, badge?, hidden?, 'data-tour'? }]`. The first 2 are inline icon buttons, the rest collapse into an overflow
(...) action sheet. `leading` / `trailing` are free nodes. `largeTrailing` sits next to the large title (e.g. `<CoinChip />`).
Notifications bell: `import { useBellAction } from '../hooks/useShell'` -> `actions={[bell, ...]}`; `useShell().openNotifications()` opens the sheet.
`AppBar.jsx` also exports `IconButton` and `LargeTitle`.

### `useSheet` (`Sheet.jsx`, provider is in MobileRoot)

```js
const sheet = useSheet();
const id = sheet.open({
  title, detents: ['auto'|'medium'|'large'|'full'] /* first is initial, drag to switch */, dismissible: true,
  dirty: false | () => boolean,   // true -> "Discard changes?" confirm on back/drag/backdrop
  content: ({ close }) => <Form onDone={close} />, footer: ({ close }) => node /* sticky above keyboard */, onClose,
});
sheet.close(id?); sheet.closeAll();
```
History-backed (Back closes it). Backdrop clicks are ignored for the first 450 ms (release click of a long-press). `SheetFrame` / `Sheet` are the controlled variants.

### `useActionSheet` (`ActionSheet.jsx`)

```js
const choose = useActionSheet().choose;
const picked = await choose({ title, message, cancelLabel: 'Cancel',
  actions: [{ label, icon, danger, disabled, hidden, onSelect }] });
```
Use for long-press menus, overflow menus and destructive confirms (`danger: true`).

### Lists and rows

- `ListSection` / `ListRow` (`ListRow.jsx`): `<ListRow icon iconTint leading title subtitle meta trailing chevron onClick selected minHeight dense danger disabled as />`. 56 px min height (44 dense). Without `onClick` it is a plain div.
- `SwipeRow`: `<SwipeRow leading={[a]} trailing={[a, b]} fullSwipeCommits="leading|trailing|both|none" onTap onLongPress disabled>`, action = `{ id, label, icon, color, onCommit, remove? }`. Index 0 is the outermost button and the one a full swipe (> 55%) commits. 72 px buttons. `remove: true` collapses the row (200 ms) before `onCommit`. One row open at a time. Keyboard / AT get a hidden "Actions" button that opens an action sheet. Always provide the same actions elsewhere (nothing is swipe-only).
- `ReorderList`: `<ReorderList items getId onReorder renderItem={(item, { handle, dragging }) => ...} handle="grip"|"row" />` (dnd-kit, 200 ms touch hold).
- `useLongPress(fn, { ms: 450, haptic: true })` -> spread on an element (also right-click).

### Controls

- `Segmented`: `<Segmented value options={[{ value, label, count? }]} onChange sticky aria-label />` (44 px).
- `ChipRow` / `Chip`: `<ChipRow chips={[{ id, label, count?, icon? }]} value onChange multi />` horizontal snap scroller.
- `FAB`: normally via `Screen fab`. `fab.extended` shows the label, `fab.longPressActions` (action-sheet actions) on long press. Hides with the keyboard.
- `EmptyHero`: `<EmptyHero art|icon title body action={{label,onClick,icon?}} secondaryAction />`.
- `BottomActionBar`: prefer `Screen bottomBar`.
- `Field` / `DateTimeField`: 48 px, 16 px text (no iOS zoom). `<Field label hint error as="input|textarea|select" .../>`.
- `CoinChip`: coins + level, links to `/momentum`, renders nothing when rewards are off.
- Buttons: `.mx-btn`, `.mx-btn-primary`, `.mx-btn-ghost`, `.mx-btn-danger`.
- `MiniFocusBar`: automatic (running timer pill or "Session done" chip above the tab bar). Do not render it yourself.
- `PaletteScreen`: the existing `CommandPalette` restyled full-screen by CSS (`body[data-device="phone"]`) plus a Cancel button. `usePaletteControl()`.
- `ScreenBoundary` / `ScreenSkeleton` (`StackView.jsx`): per-screen error boundary and the Suspense fallback.

## 6. Hooks and libs

- `useDraft(key, initial)` -> `[value, set, clear]`, sessionStorage under `mx_draft:<key>`; survives rotate/reload. Clear on successful submit. Never for synced data.
- `haptic(kind)` from `lib/haptics.js` (`tick|commit|start|success|warn`) / `useHaptics()`. Respects `settings.soundEnabled` and reduced motion. Use sparingly; none on navigation or scroll.
- `useKeyboardInset()` sets `--mx-kb`; tab bar, FAB and mini bar hide when keyboard > 80 px.
- `useFrameChrome`, `setFrameChrome` (`lib/shellStore.js`): what `Screen tabBar={false}` uses.
- `lib/format.js`: `dayLabel`, `relative`, `minutesLabel`, `greeting`.

## 7. CSS

`css/index.css` is imported by `MobileProviders` (so it loads only on phone/tablet). Files: `tokens`, `base`, `phone-shell`, `components`, `overlays`, `modal-as-sheet`, `tablet`.
- Scope phone-only rules with `body[data-device="phone"]`, tablet with `body[data-device="tablet"]`. Never edit desktop CSS.
- Per-area CSS: create `screens/<area>/<area>.css` with an `mx-<area>-` prefix, import it from the screen module (it code-splits with the screen).
- Tokens (`css/tokens.css`): `--mx-tab-h` 56, `--mx-appbar-h` 52, `--mx-row-h` 56, `--mx-pad` 16, `--mx-gap` 12, `--mx-sheet-radius` 20, `--mx-ease`, `--mx-hair`, `--mx-surface`, `--mx-press`, `--mx-success`. Use the app's theme variables (`--bg-color`, `--text-color`, `--card-bg`, `--border-color`, `--accent-*`) so light, dark and every theme work.
- Spacing helpers: `--mx-bottom` (tab bar + mini bar + safe area), `--mx-kb`, `--mx-toast-h`, `--mx-bottom-ui`. Put fixed bottom UI at `bottom: var(--mx-bottom)`.
- Minimum 44 px touch targets, 16 px inputs, honour `env(safe-area-inset-*)`, respect `prefers-reduced-motion`.
- Toasts sit above the tab bar; celebration, arrival and onboarding have phone CSS in `overlays.css`.
- Tablet (`tablet.css`): rail sidebar forced, 44 px targets, sheets become centred cards.

## 8. Tour (onboarding) targets

`.mx-tabbar` carries `data-tour="sidebar"`; tabs carry `nav-today|nav-tasks|nav-focus|nav-calendar|nav-more`; the More tab icon also acts as
`group-grow` and its label as `nav-momentum`; More sections have `group-<id>`; Screen's search action has `data-tour="search"`.
Do not remove these. Targets inside More sections that are not on screen are skipped by the tour.

## 9. Testing

- Dev server: `npx vite --port 5181 --strictPort`. Open `http://localhost:5181/?device=phone`.
- `scripts/mobile-flows/_helpers.mjs` (Playwright, `playwright-core`; env `MX_BASE` base URL, `PLAYWRIGHT_CORE` module path): `launch, newContext, openApp, seed, openSeeded, freeze, measure, assertClean, shotBoth, shot, goBack, swipe, longPress, centre, tap, fakeKeyboard, realErrors, DEVICES, PHONE_WIDTHS`.
  Fake keyboard: `window.dispatchEvent(new CustomEvent('shuuchuu:fake-keyboard', { detail: 300 }))`.
- `scripts/mobile-flows/shell.mjs` is the shell acceptance flow (tabs, More, back closes layers, no overflow at 320-412, rotate).
- `npm run check:mobile` verifies the Layout.jsx markers and `// MIRRORS src/pages/X.jsx @ <sha>` headers (below).

## 10. Mirrors and desktop merges

If a phone screen copies desktop logic instead of importing it, put `// MIRRORS src/pages/Tasks.jsx @ <sha>` at the top (`git log -1 --format=%h -- src/pages/Tasks.jsx`).
`npm run check:mobile` fails when that desktop file changed since, so the mirror is re-synced. Prefer importing desktop hooks/utils/context over mirroring.
Desktop files with `// WEB-MOBILE:` markers (re-apply after a port): `src/layouts/Layout.jsx` (phone switch + tablet outlet) plus the files listed in the root README "Mobile layer".

## 11. Notes for area work packages

- Reuse contexts and utils (`useTasks`, `useTimerContext`, `useRewards`, `utils/navSignals`, ...). Phone screens are views, not forks of data logic. No feature may be removed: anything the desktop can do must be reachable (swipe actions need a non-gesture equivalent).
- Stub screens render the desktop page; replace them area by area. Keep the default export.
- Desktop pages rendered inside a stub may show small touch targets; that is fixed by replacing the stub.
- Modals launched by desktop components work as bottom sheets automatically and are Back-closable.
- Use `Screen tabBar={false}` for any editor/detail/fullscreen flow, and `dirty` on sheets with forms.
- Test at 320, 360, 390, 412 wide, light and dark, and with `?device=tablet` / `?device=desktop` to confirm nothing leaked.
