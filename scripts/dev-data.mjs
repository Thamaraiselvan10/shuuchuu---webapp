/*
 * Development with SEPARATE mock data (never your installed app's data).
 *   npm run electron:dev:mock   start Vite + Electron on .dev-data/ (seeds it the first time)
 *   npm run dev:data:reset      throw .dev-data/ away and seed fresh mock data
 * .dev-data/ is in .gitignore. Your real data lives in %APPDATA%/focus-bro and is never touched.
 * Profile, theme and other personal settings live in this folder too, so set them once and they stay.
 */
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA = path.join(ROOT, '.dev-data');
const mode = process.argv[2] || 'run';

const seed = () => {
    fs.rmSync(DATA, { recursive: true, force: true });
    fs.mkdirSync(DATA, { recursive: true });
    // The electron package exports the path of the exe. No shell, so spaces in the project path are safe.
    const electron = createRequire(import.meta.url)('electron');
    const r = spawnSync(electron, [path.join(ROOT, 'scripts', 'seed-dev-data.cjs'), DATA], { cwd: ROOT, stdio: 'inherit' });
    if (r.status !== 0) { console.error('Seeding failed.'); process.exit(r.status || 1); }
};

if (mode === 'reset') {
    seed();
    process.exit(0);
}

if (!fs.existsSync(path.join(DATA, 'productivity.db'))) seed();
console.log(`\nRunning on mock data: ${DATA}\n`);
const child = spawn('npx concurrently -k "cross-env BROWSER=none npm run dev" "npm run electron"', {
    cwd: ROOT, stdio: 'inherit', shell: true, env: { ...process.env, SHUUCHUU_USER_DATA: DATA },
});
child.on('exit', (code) => process.exit(code ?? 0));
