// Packs the built interface as an update for iPhones, which can't install a new app by
// themselves. See apps/desktop/src/pages.rs. Usage: node scripts/pages.mjs <where to put it>
import { execFileSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
export const version = /^version = "(.+)"/m.exec(readFileSync(join(root, 'Cargo.toml'), 'utf8'))[1];
export const shell = +/SHELL: u32 = (\d+)/.exec(readFileSync(join(root, 'apps/desktop/src/pages.rs'), 'utf8'))[1];

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const folder = mkdtempSync(join(tmpdir(), 'openriff-pages-'));
  cpSync(join(root, 'apps/web/dist'), folder, { recursive: true });
  writeFileSync(join(folder, 'openriff.json'), JSON.stringify({ version, shell }));
  // Run from inside the folder, since some versions of tar take "C:" for another computer.
  const name = `OpenRiff_${version}_pages.tar.gz`;
  execFileSync('tar', ['-czf', '../' + name, '.'], { cwd: folder });
  cpSync(join(folder, '..', name), join(resolve(process.argv[2]), name));
  rmSync(join(folder, '..', name));
  rmSync(folder, { recursive: true });
}
