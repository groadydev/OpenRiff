// Writes latest.json, which tells OpenRiff about a release, and the release's notes.
// Usage: node scripts/release.mjs <folder with the downloads and their .sig files>
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { version } from './pages.mjs';

const REPO = 'https://github.com/groadydev/OpenRiff';
const folder = process.argv[2];
// What's new, from the part of the changelog with this version as its heading.
const changes = readFileSync(new URL('../CHANGELOG.md', import.meta.url), 'utf8').split(/^## /m);
const notes = changes.find((part) => part.split('\n')[0].trim() === version)?.split('\n').slice(1).join('\n').trim() ?? '';
const files = readdirSync(folder);
const problems = notes ? [] : [`CHANGELOG.md says nothing about ${version}`];

function find(pattern) {
  const name = files.find((f) => pattern.test(f));
  if (!name) problems.push(`No file like ${pattern}`);
  return name;
}

const address = (name) => `${REPO}/releases/download/v${version}/${name}`;

function download(pattern) {
  const name = find(pattern);
  if (!name) return undefined;
  const sig = join(folder, `${name}.sig`);
  if (!existsSync(sig)) {
    problems.push(`${name} isn't signed`);
    return undefined;
  }
  const signature = readFileSync(sig, 'utf8').trim();
  if (!Buffer.from(signature, 'base64').toString().includes(`version:${version}`)) problems.push(`${name} isn't signed as version ${version}`);
  return { url: address(name), signature };
}

const mac = download(/\.app\.tar\.gz$/);
const platforms = {
  'windows-x86_64': download(/-setup\.exe$/),
  'darwin-aarch64': mac,
  'darwin-x86_64': mac,
  'linux-x86_64': download(/\.AppImage$/),
  'linux-x86_64-deb': download(/\.deb$/),
  android: download(/\.apk$/),
};
const latest = { version, notes, pub_date: new Date().toISOString(), platforms };

if (problems.length) {
  console.error(problems.join('\n'));
  process.exit(1);
}

writeFileSync(join(folder, '../notes.md'), notes);
writeFileSync(join(folder, 'latest.json'), JSON.stringify(latest, null, 2));
console.log(`OpenRiff ${version}: ${files.length} files`);
