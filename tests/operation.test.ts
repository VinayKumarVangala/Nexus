import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { networkInterfaces, tmpdir } from 'node:os';
import { join } from 'node:path';
import { WebSocket } from 'ws';
import { CELLS, CREWS, FINALE, FRAGMENTS, MAIN_NEED, PADS, RULES, SIDE_NEED, STORM, TASKS, crewScores, needs, task } from '../shared/operation.ts';
import type { TermId, TermView } from '../shared/operation.ts';
import { checkPuzzle, hintFor, makePuzzle } from '../server/terminals.ts';
import { Game } from '../server/game.ts';
import { Store } from '../server/store.ts';
import { answer } from './solve.ts';
import { rng } from '../client/src/layout.ts';

for (const t of TASKS.filter(q => !q.team)) test(`${t.id}: every step can be solved from the screen alone`, () => {
  const r = rng(t.title.length * 7); for (let step = 0; step < 3; step++) for (let i = 0; i < (t.id === 'wave' ? 6 : 25); i++) { const p = makePuzzle(t.id as TermId, step, r); assert.equal(checkPuzzle(p, answer(p.view, step)), null, `${t.id} ${step}`); for (const junk of [null, {}, { text: '' }, { on: [9] }, { start: [-1] }, { turns: ['1'] }, { tone: { f: NaN } }]) assert.notEqual(checkPuzzle(p, junk), null); }
});

function world(names: string[]) {
  let t = 1.8e12; const store = new Store(':memory:'), game = new Game(store, () => t); const ps = names.map(n => { const sent: any[] = []; return Object.assign(game.join(store.create(n, '#aabbcc').row, 'x', m => sent.push(m)), { sent }); });
  const put = (p: any, at: { x: number; z: number }) => { p.pose = { ...p.pose, x: at.x, z: at.z }; p.seenAt = t; }, sec = (n = 1) => { for (let i = 0; i < n; i++) { t += 1000; for (const p of ps) p.seenAt = t; game.op.tick(); } }, S = () => game.op.room('x').season;
  const terminal = (p: any, id: TermId) => { for (let step = S().steps[id] ?? 0; step < 3; step++) { put(p, task(id)); t += 11_000; const o = game.act(p, 'op:open', { id }); assert.ok(o.ok, `${id}: ${o.msg}`); assert.ok(!('secret' in o)); const a = game.act(p, 'op:answer', { id, step, ...answer(o.view as TermView, step) }); assert.ok(a.ok, a.msg); } };
  const sides = (who: any[]) => { let i = 0; for (const k of ['books', 'pearls', 'route', 'crate', 'lights']) for (let l = 0; l < 3; l++) game.op.side(who[i++ % who.length], k, l); };
  const finale = (votes: string[]) => { ps.forEach(p => put(p, FINALE)); sec(); assert.equal(S().phase, 'parts'); ps.forEach((p, i) => { t += 11_000; ps.forEach(q => (q.seenAt = t)); const o = game.act(p, 'op:part'); assert.ok(o.ok, o.msg); assert.ok(game.act(p, 'op:partdone', answer(o.view as TermView, 1)).ok); if (i < ps.length - 1) { sec(); assert.equal(S().phase, 'parts', 'waits for everyone'); } }); sec(); assert.equal(S().phase, 'vote'); ps.forEach((p, i) => assert.ok(game.act(p, 'op:vote', { vote: votes[i] }).ok)); sec(); assert.equal(S().phase, 'done'); };
  return { store, game, ps, put, sec, S, terminal, sides, finale, ms: (n: number) => { t += n; } };
}
const TERMS: TermId[] = ['console', 'load', 'signals', 'bits', 'valves', 'ledger', 'wave'];
test('the finale needs 70% of main tasks, 60% of side jobs and everyone present; all four endings can happen', () => {
  assert.equal(MAIN_NEED, 7); assert.equal(SIDE_NEED, 15);
  for (const [votes, want, all] of [[['open', 'open', 'close'], 'table', true], [['open', 'open', 'keep'], 'open', false], [['close', 'close', 'open'], 'quiet', true], [['keep', 'keep', 'open'], 'chair', false]] as const) {
    const w = world(['A', 'B', 'C']); TERMS.forEach((id, i) => { if (i === 6) { w.sec(); assert.equal(w.S().phase, 'locked'); } w.terminal(w.ps[i % 3], id); }); w.sec(); assert.equal(w.S().phase, 'locked', 'side jobs are still missing'); w.sides(w.ps); assert.equal(w.S().phase, 'gather');
    if (all) FRAGMENTS.forEach((f, i) => { const p = w.ps[i % 3]; w.put(p, f); w.ms(11_000); assert.ok(w.game.act(p, 'op:search').ok); assert.equal(w.game.act(p, 'op:search').ok, false); });
    w.put(w.ps[0], FINALE); w.sec(); assert.equal(w.S().phase, 'gather', 'one person is not enough'); w.finale([...votes]); assert.equal(w.S().ending, want);
    for (const p of w.ps) { assert.ok(w.store.ledgerBalanced(p.row.id)); assert.ok(p.row.tokens > 1000); } const sh = w.game.op.view('x').shares; assert.ok(sh.every((s, i) => !i || sh[i - 1].total >= s.total)); assert.ok(w.game.act(w.ps[0], 'op:again').ok); assert.equal(w.S().no, 2); assert.equal(w.S().phase, 'locked');
  }
});
test('one very busy player does not give the group the shared ending', () => { const w = world(['Busy', 'Idle']); TERMS.forEach(id => w.terminal(w.ps[0], id)); w.sides([w.ps[0]]); FRAGMENTS.forEach(f => { w.put(w.ps[0], f); w.ms(11_000); w.game.act(w.ps[0], 'op:search'); }); w.finale(['open', 'open']); assert.equal(w.S().ending, 'open'); });
test('team missions need the team, and also work alone', () => {
  for (const names of [['A', 'B', 'C'], ['Solo']]) {
    const w = world(names); w.terminal(w.ps[0], 'console'); w.put(w.ps[0], PADS[0]); w.sec(9); assert.equal(!!w.S().steps.pads, names.length === 1); w.ps.forEach((p, i) => w.put(p, PADS[i])); w.sec(9); assert.equal(w.S().steps.pads, 1);
    w.terminal(w.ps[0], 'load'); CELLS.forEach((c, i) => { const p = w.ps[i % w.ps.length]; w.put(p, c); w.ms(11_000); assert.ok(w.game.act(p, 'op:lift').ok); assert.equal(w.game.act(p, 'op:lift').ok, false); w.put(p, task('cells')); assert.ok(w.game.act(p, 'op:drop').ok); }); assert.equal(w.S().steps.cells, 1);
    w.terminal(w.ps[0], 'signals'); let trips = 0; while (!w.S().steps.storm && trips++ < 20) { w.ps.forEach(p => w.put(p, STORM)); w.sec(18); assert.ok(w.ps.every(p => p.signal > 0)); if (!w.S().steps.storm) { w.ps.forEach(p => w.put(p, { x: 12, z: -26 })); w.sec(12); } } assert.equal(w.S().steps.storm, 1); if (names.length === 1) assert.ok(trips > 2, 'cannot be done in one go');
  }
});
test('a carried power cell comes back if its carrier leaves', () => { const w = world(['A', 'B']); for (const id of TERMS.slice(0, 3)) w.terminal(w.ps[0], id); w.put(w.ps[1], CELLS[0]); assert.ok(w.game.act(w.ps[1], 'op:lift').ok); assert.notEqual(w.S().cells[0], 'here'); w.game.leave(w.ps[1]); assert.equal(w.S().cells[0], 'here'); });
test('a position sent before the player noticed being moved does not pull them back', () => {
  const w = world(['A']), [a] = w.ps, at = (x: number, z: number) => ({ ...a.pose, x, z }); a.pose = at(12, -26); w.game.place(a, { x: 12, z: 0 }); w.ms(60); assert.equal(w.game.move(a, at(12, -26)), false); assert.equal(a.pose.z, 0); w.ms(60); assert.ok(w.game.move(a, at(12, 0.3))); w.ms(60); assert.ok(w.game.move(a, at(12, 0.6)));
});
test('host tools: danger zones, moving, muting, removing', () => {
  const w = world(['A', 'B']), log: any[] = [], h = { room: 'x', send: (m: object) => log.push(m) }, [a, b] = w.ps; w.game.op.hosts.add(h); const cmd = (c: object) => w.game.op.command(h, c);
  assert.ok(cmd({ do: 'zone', x: 100, z: 0, r: 20, power: 20 }).ok); assert.equal(cmd({ do: 'zone', x: 9999, z: NaN, r: 20, power: 20 }).ok, false); w.put(a, { x: 100, z: 5 }); w.put(b, { x: 12, z: -26 }); w.sec(2); assert.equal(a.signal, 60); assert.equal(b.signal, 100); assert.ok(log.some(m => m.t === 'log' && m.warn && /entered/.test(m.msg))); w.sec(3); assert.ok(Math.hypot(a.pose.x - 100, a.pose.z) > 20, 'moved to safety'); assert.ok(a.sent.some((m: any) => m.t === 'place'));
  assert.ok(cmd({ do: 'mute', id: b.row.id }).ok); w.ms(2000); const n = a.sent.filter((m: any) => m.t === 'chat').length; w.game.chat(b, 'hello'); assert.equal(a.sent.filter((m: any) => m.t === 'chat').length, n); assert.ok(cmd({ do: 'gather' }).ok); assert.ok(w.ps.every(p => Math.hypot(p.pose.x, p.pose.z - FINALE.z) < FINALE.r));
  assert.ok(cmd({ do: 'remove', id: b.row.id }).ok); assert.equal(w.game.inRoom('x').length, 1); assert.equal(w.game.op.allowed(b.row.id), false); w.ms(6 * 60_000); assert.ok(w.game.op.allowed(b.row.id)); assert.ok(!w.game.peers('x').some(p => /host/i.test(p.name)), 'the host is never listed');
  const again = new Game(w.store); assert.equal(again.op.room('x').zones.length, 1, 'zones survive a restart');
});
test('only this computer can host; network players can join but not take control', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'nexus-')), port = 4300 + Math.floor(Math.random() * 500), srv = spawn(process.execPath, ['server/index.ts', '--lan'], { env: { ...process.env, PORT: String(port), NEXUS_DATA: dir }, stdio: ['ignore', 'pipe', 'inherit'] });
  try {
    await new Promise<void>(r => srv.stdout.on('data', d => String(d).includes('running') && r())); const talk = (host: string, first: object, headers = {}) => new Promise<any>((ok, bad) => { const ws = new WebSocket(`ws://${host}:${port}/ws`, { headers }); ws.on('error', bad); ws.on('open', () => ws.send(JSON.stringify(first))); ws.on('message', d => { const m = JSON.parse(String(d)); if (['hosting', 'denied', 'welcome'].includes(m.t)) { ws.close(); ok(m); } }); });
    const start = new WebSocket(`ws://localhost:${port}/ws`); await new Promise(r => start.on('open', r)); start.send(JSON.stringify({ t: 'control' })); start.send(JSON.stringify({ t: 'host', n: 1, a: { do: 'continue' } })); await new Promise<void>(r => start.on('message', d => JSON.parse(String(d)).t === 'reply' && r())); start.close();
    const mine = await talk('localhost', { t: 'control', room: 'x' }); assert.equal(mine.t, 'hosting'); assert.equal((await talk('127.0.0.1', { t: 'control' }, { host: 'evil.example' })).t, 'denied');
    const lan = Object.values(networkInterfaces()).flatMap(l => l ?? []).find(n => n.family === 'IPv4' && !n.internal)?.address; if (lan) { assert.ok(mine.links.some((l: string) => l.includes(lan))); assert.equal((await talk(lan, { t: 'control' })).t, 'denied'); assert.equal((await talk(lan, { t: 'control' }, { host: 'localhost' })).t, 'denied'); assert.equal((await talk(lan, { t: 'hello', name: 'Friend', coat: '#aabbcc', room: 'x' })).t, 'welcome'); console.log('checked over the network address'); } else console.log('no network address to check');
  } finally { srv.kill(); await new Promise(r => srv.on('exit', r)); rmSync(dir, { recursive: true, force: true }); }
});
test('with a host key, only the key opens the control room, and it stays the same after a restart', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'nexus-')), port = 4900 + Math.floor(Math.random() * 90), keys: string[] = [];
  try {
    for (let i = 0; i < 2; i++) {
      const srv = spawn(process.execPath, ['server/index.ts', '--host-key'], { env: { ...process.env, PORT: String(port), NEXUS_DATA: dir, NEXUS_LINKS: 'http://192.168.1.50:4173, javascript:alert(1)' }, stdio: ['ignore', 'pipe', 'inherit'] });
      try {
        let said = ''; await new Promise<void>(r => srv.stdout.on('data', d => { said += d; if (said.includes('running')) r(); })); const key = readFileSync(join(dir, 'host-key.txt'), 'utf8'); keys.push(key); assert.ok(!said.includes(key), 'the key is not printed');
        const ask = (k?: unknown) => new Promise<any>((ok, bad) => { const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`); ws.on('error', bad); ws.on('open', () => ws.send(JSON.stringify({ t: 'control', key: k }))); ws.on('message', d => { ws.close(); ok(JSON.parse(String(d))); }); });
        for (const bad of [undefined, '', 'x'.repeat(key.length), null, {}]) assert.equal((await ask(bad)).t, 'denied'); const ok = await ask(key); assert.equal(ok.t, 'hosting'); assert.deepEqual(ok.links, ['http://192.168.1.50:4173']);
      } finally { srv.kill(); await new Promise(r => srv.on('exit', r)); }
    }
    assert.equal(keys[0], keys[1]);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
test('a player who drops out keeps their place, but only for a while and only for the same window', () => {
  const w = world(['A', 'B']), [a, b] = w.ps; for (const id of TERMS.slice(0, 3)) w.terminal(b, id); const send = (m: object) => { a.sent.push(m); }, p = w.game.join(a.row, 'x', send, 'window-1'); w.put(p, CELLS[0]); w.ms(11_000); assert.ok(w.game.act(p, 'op:lift').ok);
  w.game.drop(p, send); assert.equal(w.game.players.get(a.row.id), p); w.ms(20_000); w.game.op.tick(); assert.equal(w.S().cells[0], a.row.id, 'still carrying'); const again = w.game.join(a.row, 'x', () => {}, 'window-1'); assert.equal(again, p); assert.equal(p.away, 0); w.game.drop(p, send); assert.equal(p.away, 0, 'the old connection closing late changes nothing');
  w.game.drop(p, p.send); w.ms(46_000); w.game.op.tick(); assert.equal(w.game.players.has(a.row.id), false); assert.equal(w.S().cells[0], 'here'); const other = w.game.join(a.row, 'x', () => {}, 'window-2'); assert.notEqual(other, p); assert.equal(other.carry, -1);
});
test('hints are always true, for every puzzle and level', () => {
  const r = rng(99); for (const id of TERMS) for (let level = 0; level < 3; level++) for (let i = 0; i < 12; i++) {
    const p = makePuzzle(id, level, r), v = p.view, a = id === 'wave' ? null : answer(v, level), [one, two] = [hintFor(p, level, 0), hintFor(p, level, 1)]; for (const t of [one, two]) assert.ok(t.length > 20 && !/undefined|null|NaN/.test(t), `${id} ${level}: ${t}`); assert.notEqual(one, two);
    if (v.kind === 'valves') assert.match(two, new RegExp(` ${a.turns[0]} times`)); if (v.kind === 'bits') assert.match(two, new RegExp(`says ${v.letters ? a.text[0] : a.text.split(' ')[0]}\\.`)); if (v.kind === 'console' && level === 0) assert.match(two, new RegExp(`"${a.text.split(' ')[1][0]}"`)); if (v.kind === 'console' && level === 1) { const [, u, n] = a.text.split(' '); assert.ok(two.includes(`Only ${u}`) && two.includes(`with ${n[0]}.`)); } if (v.kind === 'console' && level === 2) assert.ok(two.includes(`"${a.text.split(' ')[1].slice(0, 3)}"`));
    if (v.kind === 'signals') { const m = two.match(/with (.+) at minute (\d+)/)!, k = v.trains.findIndex(t => t.name === m[1]); let ok = false; const s: number[] = []; const go = (j: number): boolean => { if (j === v.trains.length) return true; for (let o = 0; o < v.trains[j].every; o++) { if (j === k && o !== Number(m[2])) continue; s[j] = o; if (!checkPuzzle({ view: { ...v, trains: v.trains.slice(0, j + 1) }, secret: null }, { start: s.slice(0, j + 1) }) && go(j + 1)) return true; } return false; }; ok = go(0); assert.ok(ok, two); }
  }
});
test('match rules change the goal, the puzzles, the price of hints and the danger', () => {
  assert.deepEqual(needs(RULES), { main: MAIN_NEED, side: SIDE_NEED }); assert.deepEqual(needs({ ...RULES, length: 'short' }), { main: 5, side: 8 }); assert.deepEqual(needs({ ...RULES, length: 'long' }), { main: 9, side: 20 });
  const w = world(['A', 'B', 'C']), [a, b] = w.ps, cmd = (c: object) => w.game.op.command({ room: 'x', send: () => {} }, c), solve = (id: TermId, hints: number) => { w.put(a, task(id)); w.ms(11_000); const o = w.game.act(a, 'op:open', { id }); for (let i = 0; i < hints; i++) assert.ok(w.game.act(a, 'op:hint', { id }).ok); const before = w.game.op.view('x').shares.find(s => s.id === a.row.id)?.main ?? 0; assert.ok(w.game.act(a, 'op:answer', { id, step: o.step, ...answer(o.view as TermView, o.level as number) }).ok); return { o, got: w.game.op.view('x').shares.find(s => s.id === a.row.id)!.main - before }; };
  assert.equal(solve('console', 0).got, 60); assert.equal(solve('load', 2).got, 30); w.put(a, task('load')); w.ms(11_000); w.game.act(a, 'op:open', { id: 'load' }); w.game.act(a, 'op:hint', { id: 'load' }); w.game.act(a, 'op:hint', { id: 'load' }); assert.equal(w.game.act(a, 'op:hint', { id: 'load' }).ok, false, 'two hints at most'); assert.equal((w.game.act(a, 'op:open', { id: 'load' }).hints as string[]).length, 2);
  assert.ok(cmd({ do: 'restart', rules: { length: 'short', difficulty: 'easy', crews: true } }).ok); const v = w.game.op.view('x'); assert.deepEqual(v.need, { main: 5, side: 8 }); assert.deepEqual(v.shares.map(s => s.crew).sort(), [0, 0, 1]); const e = solve('console', 2); assert.equal(e.o.level, 0); assert.equal(e.got, 60, 'free hints'); assert.equal(solve('console', 0).o.level, 0); const was = w.game.op.view('x').shares.find(s => s.id === b.row.id)!.crew; cmd({ do: 'crew', id: b.row.id }); assert.notEqual(w.game.op.view('x').shares.find(s => s.id === b.row.id)!.crew, was);
  w.sides(w.ps); for (const id of TERMS.slice(0, 5)) for (let st = w.S().steps[id] ?? 0; st < 3; st++) solve(id, 0); assert.equal(w.S().phase, 'gather'); w.finale(['open', 'open', 'open']); assert.ok(w.S().awards.some(q => q.title === 'Winning crew')); assert.deepEqual(crewScores([{ crew: 0, total: 10 }, { crew: 0, total: 20 }, { crew: 1, total: 18 }]), [15, 18]); assert.equal(CREWS.length, 2);
  cmd({ do: 'restart', rules: { length: 'x', difficulty: 'hard' } }); assert.deepEqual(w.S().rules, { length: 'normal', difficulty: 'hard', crews: false }); const hard = solve('console', 1); assert.equal(hard.o.level, 1); assert.equal(hard.got, 36); cmd({ do: 'zone', x: 100, z: 0, r: 20, power: 10 }); w.put(b, { x: 100, z: 5 }); b.signal = 100; w.sec(1); assert.equal(b.signal, 86); assert.deepEqual(new Game(w.store).op.rules.difficulty, 'hard');
});
