// Builds a phone app: node scripts/phone.mjs android|ios, plus anything for "tauri build".
// Tauri doesn't find the version in Cargo.toml for phones, so it's passed along here.
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { version } from './pages.mjs';

const [system, ...rest] = process.argv.slice(2);
const root = fileURLToPath(new URL('..', import.meta.url));
const cli = fileURLToPath(new URL('../node_modules/@tauri-apps/cli/tauri.js', import.meta.url));
const args = [cli, system, 'build', '--config', JSON.stringify({ version }), ...rest];
process.exit(spawnSync(process.execPath, args, { cwd: root, stdio: 'inherit' }).status ?? 1);
