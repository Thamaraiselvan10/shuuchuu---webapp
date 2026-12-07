// check:mobile - keeps the web-only mobile layer mergeable with the desktop port.
//  1. src/layouts/Layout.jsx must still carry its `WEB-MOBILE:` markers (the phone shell switch and the tablet outlet).
//  2. Every `// MIRRORS src/pages/X.jsx @ <sha>` header under src/web/mobile must name a desktop file that has not changed since
//     that sha (so a desktop port that touched the mirrored logic fails here and the mirror gets re-synced).
//  3. src/web/mobile never imports from the desktop in a way that edits it: only these desktop files may carry WEB-MOBILE edits
//     (the existing ones listed in the README) - any other desktop file with a marker is reported.
// Usage: node scripts/check-mobile-markers.mjs
import fs from 'fs';
import path from 'path';
import { execSync } from 'child_process';
import { fileURLToPath } from 'url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const errors = [];
const notes = [];

const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const walk = (dir, out = []) => {
    for (const e of fs.readdirSync(path.join(root, dir), { withFileTypes: true })) {
        const rel = `${dir}/${e.name}`;
        if (e.isDirectory()) { if (e.name !== 'node_modules') walk(rel, out); } else out.push(rel);
    }
    return out;
};

// 1. Layout.jsx markers
const layout = read('src/layouts/Layout.jsx');
const markers = (layout.match(/WEB-MOBILE:/g) || []).length;
const need = [
    ["import { useDeviceClass } from '../web/mobile/hooks/useDeviceClass'", 'useDeviceClass import'],
    ["import('../web/mobile/MobileRoot')", 'lazy MobileRoot'],
    ["import('../web/mobile/TabletOutlet')", 'lazy TabletOutlet'],
    ['const deviceClass = useDeviceClass()', 'deviceClass hook call'],
    ["if (deviceClass === 'phone')", 'phone shell switch'],
    ["deviceClass === 'tablet'", 'tablet outlet switch'],
];
if (markers < 5) errors.push(`src/layouts/Layout.jsx: expected >= 5 "WEB-MOBILE:" markers, found ${markers}`);
for (const [needle, what] of need) if (!layout.includes(needle)) errors.push(`src/layouts/Layout.jsx: missing ${what}`);
notes.push(`Layout.jsx: ${markers} WEB-MOBILE markers`);

// 2. MIRRORS headers
const files = walk('src/web/mobile').filter((f) => /\.(jsx?|mjs)$/.test(f));
let mirrors = 0;
for (const f of files) {
    const src = read(f);
    for (const m of src.matchAll(/\/\/\s*MIRRORS\s+(\S+)\s*@\s*([0-9a-f]{6,40})/g)) {
        mirrors++;
        const [, desktop, sha] = m;
        if (!fs.existsSync(path.join(root, desktop))) { errors.push(`${f}: MIRRORS target ${desktop} does not exist`); continue; }
        try {
            const changed = execSync(`git log --format=%h ${sha}..HEAD -- "${desktop}"`, { cwd: root, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
            const dirty = execSync(`git status --porcelain -- "${desktop}"`, { cwd: root, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
            if (changed || dirty) errors.push(`${f}: ${desktop} changed since ${sha} (${changed.split('\n').filter(Boolean).join(', ') || 'uncommitted'}). Re-sync the mirror and update the sha (git log -1 --format=%h -- ${desktop}).`);
        } catch {
            errors.push(`${f}: cannot check ${desktop} against ${sha} (unknown sha?)`);
        }
    }
}
notes.push(`${mirrors} MIRRORS header(s) checked`);

// 3. WEB-MOBILE markers outside the allowed desktop files
const ALLOWED = new Set([
    'src/layouts/Layout.jsx', 'src/main.jsx', 'src/components/TaskWindow.jsx', 'src/components/calendar/TimeGrid.jsx',
    'src/pages/Calendar.jsx', 'src/pages/Notes.jsx',
]);
for (const f of walk('src').filter((x) => /\.(jsx?|css)$/.test(x) && !x.startsWith('src/web/'))) {
    if (!ALLOWED.has(f) && /WEB-MOBILE:/.test(read(f))) errors.push(`${f}: has a WEB-MOBILE marker but is not in the allowed list (scripts/check-mobile-markers.mjs, README "Mobile layer")`);
}
for (const f of ALLOWED) if (!/WEB-MOBILE:/.test(read(f))) errors.push(`${f}: WEB-MOBILE marker is gone (a desktop port overwrote it? re-apply, see README "Mobile layer")`);

notes.forEach((n) => console.log(`ok   ${n}`));
if (errors.length) {
    errors.forEach((e) => console.error(`FAIL ${e}`));
    process.exit(1);
}
console.log('check:mobile passed');
