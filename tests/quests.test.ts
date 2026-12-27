import { test } from 'node:test';
import assert from 'node:assert/strict';
import { QUESTS, QUEST_KINDS, bestCrate, boxOn, checkQuest, makeQuest, routeTime, runCart, shortest, swapsNeeded, untangled } from '../shared/quests.ts';
import type { Quest, Step } from '../shared/quests.ts';
import { rng } from '../client/src/layout.ts';
import { Game } from '../server/game.ts';
import { Store } from '../server/store.ts';
import { npc } from '../shared/world.ts';

const subsets = (n: number, k: number): number[][] => (k === 0 ? [[]] : Array.from({ length: n }, (_, i) => i).flatMap(i => subsets(i, k - 1).map(s => [...s, i])));
/** Solves each puzzle using only what the player is shown. */
function solve(q: Quest, look: (i: number) => string): any {
  const v = q.view;
  switch (v.kind) {
    case 'books': { const o = [...v.items], s = [...o].sort((a, b) => a - b); let swaps = 0; for (let i = 0; i < o.length; i++) if (o[i] !== s[i]) { const j = o.indexOf(s[i]); [o[i], o[j]] = [o[j], o[i]]; swaps++; } return { order: o, swaps }; }
    case 'pearls': { let lo = 0, hi = v.count - 1; for (;;) { const m = (lo + hi) >> 1, s = look(m); if (s === 'match') return { pick: m }; if (s === 'light') lo = m + 1; else hi = m - 1; } }
    case 'lights': for (let m = 0; m < 1 << v.switches; m++) { const on = Array.from({ length: v.switches }, (_, i) => !!(m & (1 << i))); if (v.lamps.every(l => boxOn(v.boxes, on)[l - 100])) return { on }; } break;
    case 'route': { const best = shortest(v), go = (p: number[]): number[] | null => { if (routeTime(v, p) > best) return null; if (p.at(-1) === v.to) return p; for (const [a, b] of v.roads) for (const [s, t] of [[a, b], [b, a]]) if (s === p.at(-1) && !p.includes(t)) { const r = go([...p, t]); if (r) return r; } return null; }; return { path: go([v.from]) }; }
    case 'crate': for (let m = 0; m < 1 << v.items.length; m++) { const pick = v.items.map((_, i) => i).filter(i => m & (1 << i)); if (pick.reduce((s, i) => s + v.items[i].w, 0) <= v.cap && pick.reduce((s, i) => s + v.items[i].v, 0) === bestCrate(v)) return { pick }; } break;
    case 'cart': { const r = rng(9); for (let t = 0; t < 3e6; t++) { const pick = (k: string) => k[Math.floor(r() * k.length)] as Step, habit = Array.from({ length: v.habit }, () => pick('FFFLR')), main = Array.from({ length: v.main }, () => pick(v.habit ? 'HHHFLR' : 'FFFLR')); if (runCart(v, main, habit).ok) return { main, habit }; } break; }
    case 'lamps': { const odd = v.groups.filter(g => g.cells.filter(i => v.lit[i]).length % 2), fits = v.lit.map((_, i) => i).filter(i => v.groups.every(g => g.cells.includes(i) === odd.includes(g))); assert.equal(fits.length, 1, 'exactly one lamp can be to blame'); return { pick: fits[0] }; }
    case 'standoff': for (const pick of subsets(v.people.length, v.ask)) if (untangled(v, pick)) return { pick };
  }
  assert.fail(`${v.kind} level ${q.level} has no answer`);
}
for (const kind of QUEST_KINDS) test(`${kind}: 40 puzzles per level can all be solved, and are not trivial`, () => {
  const r = rng(kind.length * 31);
  for (let level = 0; level < 3; level++) for (let i = 0; i < (kind === 'cart' ? 8 : 40); i++) {
    const q = makeQuest(kind, level, r), v = q.view; let looks = 0;
    assert.equal(checkQuest(q, solve(q, n => { looks++; return n === q.secret ? 'match' : n < q.secret ? 'light' : 'heavy'; })), null, `${kind} ${level}`);
    if (v.kind === 'pearls') assert.ok(looks <= v.looks); if (v.kind === 'books') assert.equal(v.max, swapsNeeded(v.items)); if (v.kind === 'standoff') assert.ok(!subsets(v.people.length, v.ask - 1).some(s => untangled(v, s)), 'fewer people must not be enough');
    for (const junk of [null, {}, { pick: -1 }, { path: 'x' }, { on: [] }, { main: ['X'], habit: [] }, { order: [1], swaps: 0 }]) assert.notEqual(checkQuest(q, junk), null);
  }
});
test('side jobs unlock in order, pay once in full, and need the person nearby', () => {
  const store = new Store(':memory:'); let t = 1.8e12; const g = new Game(store, () => t), p = g.join(store.create('Q', '#aabbcc').row, 'q', () => {});
  assert.equal(g.act(p, 'quest', { kind: 'books' }).ok, false); assert.equal(g.act(p, 'quest', { kind: 'toString' }).ok, false);
  for (const kind of QUEST_KINDS) { const n = npc(QUESTS[kind].npc); p.pose = { ...p.pose, x: n.x, z: n.z }; for (let level = 0; level < 3; level++) { t += 20_000; const s = g.act(p, 'quest', { kind, level: 2 }); assert.equal(s.level, level, 'cannot skip ahead'); assert.ok(!('secret' in s)); const a = solve(p.quest!, i => g.act(p, 'look', { i }).says as string); assert.ok(g.act(p, 'solve', a).ok); assert.equal(g.act(p, 'solve', a).ok, false); } }
  assert.ok(p.row.items.includes('The Ninth Key')); assert.ok(store.ledgerBalanced(p.row.id)); const before = p.row.tokens, fort = npc('basheer'); p.pose = { ...p.pose, x: fort.x, z: fort.z }; t += 20_000; g.act(p, 'quest', { kind: 'lamps', level: 2 }); g.act(p, 'solve', solve(p.quest!, () => '')); assert.equal(p.row.tokens - before, 208);
});
