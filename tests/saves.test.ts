import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gunzipSync, gzipSync } from 'node:zlib';
import { WebSocket } from 'ws';
import { exportSave, importSave, wipe } from '../server/saves.ts';
import { Game } from '../server/game.ts';
import { Store } from '../server/store.ts';

test('a save file brings back every player, and damaged files change nothing', () => {
  const a = new Store(':memory:'), { token, row } = a.create('Asha', '#aabbcc'); a.tx(() => { a.pay(row, 700, 'test'); row.xp = 900; row.tickets.push(3); a.save(row); a.once(row.id, 'x'); }); const g = new Game(a); g.op.room('city').season.side.push('books:0'); g.op.saveAll();
  const file = exportSave(a), b = new Store(':memory:'); b.create('Old', '#aabbcc'); assert.equal(importSave(b, file).players, 1); const back = b.byToken(token)!; assert.deepEqual(back, row); assert.equal(back.code.length, 5); assert.deepEqual(b.byCode(row.code.toLowerCase()), row); assert.ok(b.ledgerBalanced(row.id)); assert.equal(b.once(row.id, 'x'), false, 'rewards stay claimed'); assert.deepEqual(new Game(b).op.room('city').season.side, ['books:0']);
  const outer = JSON.parse(gunzipSync(file).toString()), again = (edit: (s: any) => void) => { const s = JSON.parse(outer.body); edit(s); const body = JSON.stringify(s); return gzipSync(JSON.stringify({ sum: createSum(body), body })); };
  const cases: [string, Buffer][] = [['text', Buffer.from('hello')], ['cut', file.subarray(0, 100)], ['edited', gzipSync(JSON.stringify({ ...outer, body: outer.body.replace('950', '999950') }))], ['more money than earned', again(s => { s.tables.players[0][4] = 1e6; })], ['no tables', again(s => { delete s.tables.rooms; })], ['short row', again(s => { s.tables.players[0].pop(); })], ['odd data', again(s => { s.tables.players[0][5] = '{}'; })], ['object in a cell', again(s => { s.tables.players[0][3] = { a: 1 }; })]];
  for (const [name, f] of cases) { assert.throws(() => importSave(b, f), /not a NEXUS save/, name); assert.deepEqual(b.byToken(token), row, name); } assert.throws(() => importSave(b, again(s => { s.version = 2; })), /newer version/);
  wipe(b); assert.equal(b.all().length, 0); const fresh = b.create('New', '#aabbcc').row; assert.equal(fresh.tokens, 250); assert.equal(b.newToken(fresh.id).length, 48);
});
import { createHash } from 'node:crypto';
const createSum = (s: string) => createHash('sha256').update(s).digest('hex');

test('the whole match: wait at the gate, start, save, end without saving, load, and carry on with a player code', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'nexus-')), port = 5100 + Math.floor(Math.random() * 90), base = `http://127.0.0.1:${port}`;
  const srv = spawn(process.execPath, ['server/index.ts', '--lan', '--host-key'], { env: { ...process.env, PORT: String(port), NEXUS_DATA: dir }, stdio: ['ignore', 'pipe', 'inherit'] });
  const open = async (first: object) => { const got: any[] = [], ws = new WebSocket(`ws://127.0.0.1:${port}/ws`); ws.on('message', d => got.push(JSON.parse(String(d)))); await new Promise(r => ws.on('open', r)); ws.send(JSON.stringify(first)); const until = async (t: string) => { for (let i = 0; i < 100; i++) { const m = got.find(q => q.t === t); if (m) { got.splice(got.indexOf(m), 1); return m; } await new Promise(r => setTimeout(r, 30)); } assert.fail(`no ${t}: ${got.map(q => q.t)}`); }; let n = 0; return { ws, until, got, cmd: async (a: object) => { ws.send(JSON.stringify({ t: 'host', n: ++n, a })); return (await until('reply')).reply; } }; };
  try {
    await new Promise<void>(r => srv.stdout.on('data', d => String(d).includes('running') && r())); const key = readFileSync(join(dir, 'host-key.txt'), 'utf8'), hd = { 'x-nexus-host': key }, host = await open({ t: 'control', key, room: 'city' }); assert.equal((await host.until('hosting')).info.match.open, false);
    const p = await open({ t: 'hello', name: 'Asha', coat: '#aabbcc', room: 'city' }); await p.until('waiting'); assert.ok((await host.cmd({ do: 'new' })).ok); const w = await p.until('welcome'); assert.equal(w.profile.name, 'Asha'); assert.equal((await host.cmd({ do: 'new' })).ok, false, 'not in the middle of a match');
    assert.equal((await fetch(`${base}/save`)).status, 403); assert.equal((await fetch(`${base}/save`, { headers: { 'x-nexus-host': 'x' } })).status, 403); const file = Buffer.from(await (await fetch(`${base}/save`, { headers: hd })).arrayBuffer()); assert.equal((await fetch(`${base}/save`, { method: 'POST', headers: hd, body: file })).status, 409);
    assert.ok((await host.cmd({ do: 'end', keep: false })).ok); assert.match((await p.until('kicked')).why, /without saving/); const early = await open({ t: 'hello', token: w.token, name: 'Asha', coat: '#aabbcc', room: 'city', resume: true }); await early.until('waiting'); early.ws.close();
    assert.equal((await fetch(`${base}/save`, { method: 'POST', headers: hd, body: 'junk' })).status, 400); assert.equal((await (await fetch(`${base}/save`, { method: 'POST', headers: hd, body: file })).json()).players, 1); assert.ok((await host.cmd({ do: 'continue' })).ok);
    const same = await open({ t: 'hello', code: w.profile.code, name: 'Asha', coat: '#aabbcc', room: 'city' }), s = await same.until('welcome'); assert.equal(s.id, w.id); assert.notEqual(s.token, w.token); assert.match((await (await open({ t: 'hello', code: w.profile.code, name: 'Thief' })).until('denied')).msg, /in the city/); assert.match((await (await open({ t: 'hello', code: 'ZZZZZ', name: 'Thief' })).until('denied')).msg, /No player/);
    const pad = await open({ t: 'pad', code: w.profile.code.toLowerCase() }); assert.equal((await pad.until('padok')).name, 'Asha'); await same.until('padon'); const t0 = performance.now(); pad.ws.send(JSON.stringify({ t: 'p', d: { k: 'stick', x: 1, y: 0 } })); assert.deepEqual((await same.until('pad')).d, { k: 'stick', x: 1, y: 0 }); assert.ok(performance.now() - t0 < 200); same.ws.send(JSON.stringify({ t: 'padout', d: { k: 'buzz', ms: 5 } })); assert.equal((await pad.until('padout')).d.ms, 5);
    const pad2 = await open({ t: 'pad', code: w.profile.code }); await pad2.until('padok'); await pad.until('padno'); await (await open({ t: 'pad', code: 'ZZZZZ' })).until('padno'); assert.equal(same.got.filter(q => q.t === 'padoff').length, 0, 'the second phone took over cleanly'); pad.ws.close();
    assert.ok((await host.cmd({ do: 'remove', id: s.id, ban: true })).ok); await same.until('kicked'); await pad2.until('padoff'); pad2.ws.send(JSON.stringify({ t: 'pad', code: w.profile.code })); await pad2.until('padwait'); assert.equal((await (await open({ t: 'hello', token: s.token, name: 'Asha' })).until('denied')).t, 'denied'); host.ws.close();
  } finally { srv.kill(); await new Promise(r => srv.on('exit', r)); rmSync(dir, { recursive: true, force: true }); }
});
