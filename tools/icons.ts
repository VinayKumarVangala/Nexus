// Makes the PNG and ICO files from client/public/icon.svg, using Edge or Chrome to draw them. Run after changing the icon.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = join(import.meta.dirname, '..'), svg = readFileSync(join(root, 'client/public/icon.svg'), 'utf8'), dir = mkdtempSync(join(tmpdir(), 'nexus-icon-'));
const browser = ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe'].find(existsSync); if (!browser) throw new Error('Edge or Chrome is needed.');
const sizes = [16, 24, 32, 48, 64, 128, 180, 256];
// One sheet with every size on it is quicker and more reliable than one tiny window per size.
const page = join(dir, 'sheet.html');
writeFileSync(page, `<body><pre id=o></pre><script>const s=new Blob([${JSON.stringify(svg)}],{type:'image/svg+xml'}),i=new Image();i.onload=()=>{o.textContent=${JSON.stringify(sizes)}.map(n=>{const c=document.createElement('canvas');c.width=c.height=n;const g=c.getContext('2d');g.imageSmoothingQuality='high';g.drawImage(i,0,0,n,n);return n+' '+c.toDataURL('image/png').split(',')[1]}).join('\\n')};i.src=URL.createObjectURL(s)</script>`);
const dom = execFileSync(browser, ['--headless=new', '--disable-gpu', '--no-first-run', `--user-data-dir=${join(dir, 'profile')}`, '--virtual-time-budget=4000', '--dump-dom', pathToFileURL(page).href], { encoding: 'utf8', maxBuffer: 1e8, timeout: 50_000 });
const png = new Map([...dom.matchAll(/^(?:.*>)?(\d+) ([A-Za-z0-9+/=]+)/gm)].map(m => [Number(m[1]), Buffer.from(m[2], 'base64')]));
for (const n of sizes) if (png.get(n)?.readUInt32BE(16) !== n) throw new Error(`Size ${n} was not drawn.`);
const list = sizes.filter(n => n !== 180), head = Buffer.alloc(6 + 16 * list.length); head.writeUInt16LE(1, 2); head.writeUInt16LE(list.length, 4); let at = head.length;
list.forEach((n, i) => { const b = png.get(n)!, o = 6 + 16 * i; head[o] = head[o + 1] = n % 256; head.writeUInt16LE(1, o + 4); head.writeUInt16LE(32, o + 6); head.writeUInt32LE(b.length, o + 8); head.writeUInt32LE(at, o + 12); at += b.length; });
writeFileSync(join(root, 'assets/nexus.ico'), Buffer.concat([head, ...list.map(n => png.get(n)!)])); writeFileSync(join(root, 'client/public/icon-180.png'), png.get(180)!); writeFileSync(join(root, 'assets/icon-256.png'), png.get(256)!);
try { rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }); } catch { /* Edge may hold its profile for a moment; the system clears temporary files */ }
console.log('Icons written:', list.join(', '));
