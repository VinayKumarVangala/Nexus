// Makes release/nexus-VERSION-windows.zip: the launcher, the scripts, and the game as a ready-made Docker image.
import { execFileSync, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { copyFileSync, createReadStream, createWriteStream, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { createGzip } from 'node:zlib';

const root = join(import.meta.dirname, '..'), version = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).version as string, image = `nexus-game:${version}`, out = join(root, 'release'), name = `nexus-${version}-windows`, dir = join(out, name);
if (!readFileSync(join(root, 'compose.yaml'), 'utf8').includes(`image: ${image}`)) throw new Error(`compose.yaml must say "image: ${image}".`);
rmSync(dir, { recursive: true, force: true }); mkdirSync(join(dir, 'docs'), { recursive: true });
execFileSync('docker', ['compose', 'build', '--quiet'], { cwd: root, stdio: 'inherit' });

const save = spawn('docker', ['save', image], { stdio: ['ignore', 'pipe', 'inherit'] }), done = once(save, 'close'); await pipeline(save.stdout, createGzip({ level: 6 }), createWriteStream(join(dir, 'nexus-game.tar.gz'))); if ((await done)[0] !== 0) throw new Error('docker save failed.');
const code = join(out, 'launcher.cs'); writeFileSync(code, readFileSync(join(root, 'tools/launcher.cs'), 'utf8').replace('"0.0.0.0"', `"${version}.0"`));
execFileSync('C:/Windows/Microsoft.NET/Framework64/v4.0.30319/csc.exe', ['/nologo', '/optimize', '/target:exe', `/win32icon:${join(root, 'assets/nexus.ico')}`, `/out:${join(dir, 'NEXUS.exe')}`, code], { stdio: 'inherit' }); rmSync(code);
for (const f of ['start-nexus.bat', 'stop-nexus.bat', 'compose.yaml', 'README.md', 'CHANGELOG.md', 'docs/HOSTING.md']) copyFileSync(join(root, f), join(dir, f));

const zip = join(out, `${name}.zip`); rmSync(zip, { force: true }); execFileSync('C:/Windows/System32/tar.exe', ['-a', '-c', '-f', zip, '-C', out, name]);
const hash = createHash('sha256'); await pipeline(createReadStream(zip), hash); writeFileSync(`${zip}.sha256`, `${hash.digest('hex')}  ${name}.zip\n`);
console.log(`${zip}\n${(statSync(zip).size / 1e6).toFixed(1)} MB`);
