// Shared by the check scripts: a Vite server in middleware mode used only for ssrLoadModule, plus the sql.js factory.
// Imports of src/platform/index.js (the browser platform layer) are redirected to scripts/lib/platformStub.mjs.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const stubFile = path.join(root, 'scripts', 'lib', 'platformStub.mjs');
const platformIndex = path.join(root, 'src', 'platform', 'index.js');

const platformStubPlugin = () => ({
    name: 'check-platform-stub',
    enforce: 'pre',
    async resolveId(source, importer, opts) {
        if (!importer || !/(^|\/)platform(\/index(\.js)?)?$/.test(source.replace(/\\/g, '/'))) return null;
        const r = await this.resolve(source, importer, { ...opts, skipSelf: true });
        if (r && path.normalize(r.id) === path.normalize(platformIndex)) return stubFile;
        return null;
    },
});

export async function startVite({ stubPlatform = true } = {}) {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'shuuchuu-check-'));
    const vite = await createServer({
        root, configFile: false, cacheDir: path.join(tmp, '.vite'), logLevel: 'silent', appType: 'custom',
        plugins: stubPlatform ? [platformStubPlugin()] : [],
        server: { middlewareMode: true, hmr: false, watch: null, fs: { strict: false } },
        optimizeDeps: { noDiscovery: true },
    });
    const close = async () => { await vite.close(); fs.rmSync(tmp, { recursive: true, force: true }); };
    return { vite, tmp, close, load: (p) => vite.ssrLoadModule(p) };
}

export async function loadSqlJs() {
    const require = createRequire(path.join(root, 'package.json'));
    return require('sql.js')();
}
