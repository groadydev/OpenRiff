// Compiles the Rust engine for the browser and puts it where Vite serves it.
import { execFileSync } from 'node:child_process';
import { copyFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const target = 'wasm32-unknown-unknown';
execFileSync('cargo', ['build', '-p', 'openriff-engine-wasm', '--release', '--target', target], {
  cwd: root,
  stdio: 'inherit',
});
copyFileSync(
  `${root}/target/${target}/release/openriff_engine_wasm.wasm`,
  `${root}/apps/web/public/engine.wasm`,
);
