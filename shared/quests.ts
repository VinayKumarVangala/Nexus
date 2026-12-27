// Side jobs. Every puzzle is made fresh by the server, which also checks the answer.
import type { NpcId } from './world.ts';
export type QuestKind = 'books' | 'pearls' | 'lights' | 'route' | 'crate' | 'cart' | 'lamps' | 'standoff';
export const QUESTS: Record<QuestKind, { npc: NpcId; title: string; levels: [string, string, string]; memo: string }> = {
  books: { npc: 'venkat', title: 'The Untidy Shelf', levels: ['A short shelf', 'A longer shelf', 'The whole wall'], memo: 'Memo 1: "Put the city in order first. Only then can it be read."' },
  pearls: { npc: 'zubeida', title: 'The Matching Pearl', levels: ['One tray', 'Four trays', 'The full collection'], memo: 'Memo 2: "Never look everywhere. Ask one good question, then a better one."' },
  route: { npc: 'farhan', title: 'The Quickest Way', levels: ['A quiet evening', 'Rush hour', 'The whole city'], memo: 'Memo 3: "It learned the roads before it learned the people."' },
  crate: { npc: 'latha', title: 'One Crate', levels: ['A small loan', 'A travelling show', 'The royal collection'], memo: 'Memo 4: "We could not save every record. We chose."' },
  lights: { npc: 'yadgiri', title: 'Lights on the Lake', levels: ['One lamp', 'Two lamps', 'The whole necklace'], memo: 'Memo 5: "Nine switches. Only one way to say yes."' },
  cart: { npc: 'nikhil', title: 'The Obedient Cart', levels: ['Say every step', 'Teach it a habit', 'A longer walk'], memo: 'Memo 6: "It did exactly what we told it. That was the trouble."' },
  lamps: { npc: 'basheer', title: 'The Lying Lamp', levels: ['The gate', 'The wall', 'The rings of the fort'], memo: 'Memo 7: "One message was changed on the way. We found which. We never found who."' },
  standoff: { npc: 'ananya', title: 'Everybody Waits', levels: ['Five people', 'Seven people', 'The whole floor'], memo: 'Memo 8: "In the end each part of it was waiting for another. So it stopped."' },
};
export const QUEST_KINDS = Object.keys(QUESTS) as QuestKind[];
export const QUEST_REWARD = [{ t: 120, xp: 120 }, { t: 260, xp: 260 }, { t: 520, xp: 560 }];

export type QuestView =
  | { kind: 'books'; items: number[]; max: number }
  | { kind: 'pearls'; count: number; looks: number; seen: { i: number; says: string }[] }
  | { kind: 'lights'; switches: number; boxes: Box[]; lamps: number[] }
  | { kind: 'route'; nodes: { name: string; x: number; y: number }[]; roads: [number, number, number][]; from: number; to: number }
  | { kind: 'crate'; items: { name: string; w: number; v: number }[]; cap: number }
  | { kind: 'cart'; size: number; walls: number[]; start: number; dir: number; goal: number; main: number; habit: number }
  | { kind: 'lamps'; lit: boolean[]; groups: { name: string; cells: number[] }[]; cols: number }
  | { kind: 'standoff'; people: { name: string; has: string; needs: string }[]; ask: number };
/** Inputs below 100 are switches. From 100 upwards they are earlier boxes. */
export type Box = { rule: 'both' | 'either' | 'one' | 'not'; a: number; b: number };
export type Step = 'F' | 'L' | 'R' | 'H';
export type Quest = { level: number; view: QuestView; secret: number };

export const boxOn = (boxes: Box[], sw: boolean[]) => {
  const out: boolean[] = [], get = (i: number) => (i >= 100 ? out[i - 100] : sw[i]);
  for (const b of boxes) { const x = get(b.a), y = get(b.b); out.push(b.rule === 'both' ? x && y : b.rule === 'either' ? x || y : b.rule === 'one' ? x !== y : !x); }
  return out;
};
/** Walks the cart. Returns every stop, so the client can animate exactly what the server checked. */
export function runCart(v: Extract<QuestView, { kind: 'cart' }>, main: Step[], habit: Step[]) {
  const steps = main.flatMap(s => (s === 'H' ? habit.filter(h => h !== 'H') : [s])); let at = v.start, dir = v.dir, ok = false; const path = [{ at, dir, bump: false }];
  for (const s of steps) {
    let bump = false;
    if (s === 'L') dir = (dir + 3) % 4; else if (s === 'R') dir = (dir + 1) % 4; else {
      const x = (at % v.size) + [0, 1, 0, -1][dir], y = Math.floor(at / v.size) + [-1, 0, 1, 0][dir], n = y * v.size + x;
      if (x < 0 || y < 0 || x >= v.size || y >= v.size || v.walls.includes(n)) bump = true; else at = n;
    }
    path.push({ at, dir, bump }); if (at === v.goal) { ok = true; break; }
  }
  return { ok, path };
}
export function shortest(v: Extract<QuestView, { kind: 'route' }>) {
  const d = v.nodes.map(() => Infinity); d[v.from] = 0;
  for (let i = 0; i < d.length; i++) for (const [a, b, m] of v.roads) { d[b] = Math.min(d[b], d[a] + m); d[a] = Math.min(d[a], d[b] + m); }
  return d[v.to];
}
export const routeTime = (v: Extract<QuestView, { kind: 'route' }>, path: number[]) => path.slice(1).reduce((s, n, i) => s + (v.roads.find(([a, b]) => (a === n && b === path[i]) || (b === n && a === path[i]))?.[2] ?? Infinity), 0);
export function bestCrate(v: Extract<QuestView, { kind: 'crate' }>) {
  let best = 0; for (let m = 0; m < 1 << v.items.length; m++) { let w = 0, val = 0; v.items.forEach((it, i) => { if (m & (1 << i)) { w += it.w; val += it.v; } }); if (w <= v.cap) best = Math.max(best, val); } return best;
}
/** True if everyone can finish once the asked people have put their things down. */
export function untangled(v: Extract<QuestView, { kind: 'standoff' }>, asked: number[]) {
  const free = new Set(asked.map(i => v.people[i].has)), left = new Set(v.people.map((_, i) => i).filter(i => !asked.includes(i)));
  for (let moved = true; moved;) { moved = false; for (const i of left) if (free.has(v.people[i].needs)) { free.add(v.people[i].has); left.delete(i); moved = true; } }
  return left.size === 0;
}

type Rnd = () => number;
const int = (r: Rnd, a: number, b: number) => a + Math.floor(r() * (b - a + 1));
const mix = <T>(r: Rnd, l: T[]) => { const a = [...l]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
export const swapsNeeded = (a: number[]) => { const s = [...a].sort((x, y) => x - y), to = a.map(v => s.indexOf(v)), seen = new Set<number>(); let c = 0; for (let i = 0; i < a.length; i++) if (!seen.has(i)) { c++; for (let j = i; !seen.has(j); j = to[j]) seen.add(j); } return a.length - c; };
const PLACES = ['Charminar', 'Abids', 'Koti', 'Ameerpet', 'Begumpet', 'Secunderabad', 'Gachibowli', 'Madhapur', 'Jubilee Hills', 'Mehdipatnam'];
const TREASURE = ['Jade dagger', 'Court robe', 'Silver hookah', 'Star map', 'Ivory chess set', 'Clock with a bird', 'Rose-water jug', 'Glass lamp', 'Letter chest'];
const FOLK = ['Arjun', 'Divya', 'Faisal', 'Gita', 'Harsha', 'Irfan', 'Jyothi', 'Kiran', 'Leela'], THINGS = ['ladder', 'master key', 'torch', 'lift pass', 'trolley', 'tool bag', 'radio', 'logbook', 'spare fuse'];

export function makeQuest(kind: QuestKind, level: number, r: Rnd): Quest {
  const L = Math.max(0, Math.min(2, level));
  for (;;) {
    if (kind === 'books') { const n = [5, 7, 9][L], years = mix(r, Array.from({ length: 60 }, (_, i) => 1931 + i)).slice(0, n), max = swapsNeeded(years); if (max < n - 2) continue; return { level: L, secret: 0, view: { kind, items: years, max } }; }
    if (kind === 'pearls') { const count = [15, 63, 255][L]; return { level: L, secret: int(r, 0, count - 1), view: { kind, count, looks: [4, 6, 8][L], seen: [] } }; }
    if (kind === 'lights') {
      const n = [3, 4, 5][L], lampN = L + 1, boxes: Box[] = [], rules = ['both', 'either', 'one', 'not'] as const;
      for (let i = 0; i < [3, 5, 8][L]; i++) { const pool = [...Array(n).keys(), ...boxes.map((_, k) => 100 + k)], [a, b] = mix(r, pool); boxes.push({ rule: rules[int(r, 0, 3)], a, b }); }
      const lamps = boxes.map((_, i) => 100 + i).slice(-lampN); let good = 0; const used = new Set(boxes.flatMap(b => (b.rule === 'not' ? [b.a] : [b.a, b.b])));
      for (let m = 0; m < 1 << n; m++) { const on = boxOn(boxes, Array.from({ length: n }, (_, i) => !!(m & (1 << i)))); if (lamps.every(l => on[l - 100])) good++; }
      if (good < 1 || good > [2, 2, 2][L] || [...Array(n).keys()].some(i => !used.has(i)) || boxes.some((_, i) => !used.has(100 + i) && !lamps.includes(100 + i))) continue;
      return { level: L, secret: 0, view: { kind, switches: n, boxes, lamps } };
    }
    if (kind === 'route') {
      const n = [5, 7, 10][L], names = mix(r, PLACES).slice(0, n), cols = [3, 3, 4][L], nodes = names.map((name, i) => ({ name, x: ((i % cols) + 0.5 + (r() - 0.5) * 0.4) / cols, y: (Math.floor(i / cols) + 0.5 + (r() - 0.5) * 0.24) / Math.ceil(n / cols) }));
      const roads: [number, number, number][] = []; for (let i = 0; i < n; i++) for (const j of [i + 1, i + cols, i + cols + 1]) if (j < n && !(j === i + 1 && j % cols === 0) && !(j === i + cols + 1 && (i % cols === cols - 1 || r() < 0.6))) roads.push([i, j, int(r, 3, 24)]);
      const v = { kind, nodes, roads, from: 0, to: n - 1 } as Extract<QuestView, { kind: 'route' }>, hop = [0], q = new Map([[0, -1]]); while (hop.length) { const a = hop.shift()!; for (const [x, y] of roads) for (const [s, t] of [[x, y], [y, x]]) if (s === a && !q.has(t)) { q.set(t, a); hop.push(t); } } if (!q.has(v.to)) continue;
      const few = [v.to]; while (few[0] !== 0) few.unshift(q.get(few[0])!); if (routeTime(v, few) <= shortest(v)) continue; return { level: L, secret: 0, view: v };
    }
    if (kind === 'crate') { const n = [5, 7, 9][L], items = mix(r, TREASURE).slice(0, n).map(name => ({ name, w: int(r, 2, 14), v: int(r, 10, 60) })), cap = Math.round(items.reduce((s, i) => s + i.w, 0) * 0.5), v = { kind, items, cap } as Extract<QuestView, { kind: 'crate' }>; let w = 0, g = 0; for (const i of [...items].sort((a, b) => b.v - a.v)) if (w + i.w <= cap) { w += i.w; g += i.v; } if (g >= bestCrate(v)) continue; return { level: L, secret: 0, view: v }; }
    if (kind === 'cart') {
      const size = [5, 6, 7][L], mainN = [9, 5, 6][L], habitN = [0, 4, 5][L], pick = (k: string) => k[Math.floor(r() * k.length)] as Step, habit = Array.from({ length: habitN }, () => pick('FFFLR')), main = Array.from({ length: mainN }, () => pick(L ? 'HHHFLR' : 'FFFLR'));
      const v = { kind, size, walls: [] as number[], start: int(r, 0, size * size - 1), dir: int(r, 0, 3), goal: -1, main: mainN, habit: habitN } as Extract<QuestView, { kind: 'cart' }>, run = runCart(v, main, habit).path; if (run.some(p => p.bump)) continue;
      const cells = new Set(run.map(p => p.at)), end = run.at(-1)!.at, far = Math.abs((end % size) - (v.start % size)) + Math.abs(Math.floor(end / size) - Math.floor(v.start / size)); if (far < [3, 5, 6][L] || cells.size < [5, 7, 10][L] || run.findIndex(p => p.at === end) !== run.findLastIndex(p => p.at === end) && L === 0) continue;
      v.goal = end; v.walls = Array.from({ length: size * size }, (_, i) => i).filter(i => !cells.has(i) && r() < 0.62); return { level: L, secret: 0, view: v };
    }
    if (kind === 'lamps') {
      if (L < 2) { const n = [4, 6][L], lit = Array.from({ length: n * n }, () => r() < 0.5); for (let y = 0; y < n - 1; y++) lit[y * n + n - 1] = lit.slice(y * n, y * n + n - 1).filter(Boolean).length % 2 === 1; for (let x = 0; x < n; x++) lit[(n - 1) * n + x] = Array.from({ length: n - 1 }, (_, y) => lit[y * n + x]).filter(Boolean).length % 2 === 1; const bad = int(r, 0, n * n - 1); lit[bad] = !lit[bad]; return { level: L, secret: bad, view: { kind, lit, cols: n, groups: [...Array.from({ length: n }, (_, y) => ({ name: `Row ${y + 1}`, cells: Array.from({ length: n }, (_, x) => y * n + x) })), ...Array.from({ length: n }, (_, x) => ({ name: `Column ${x + 1}`, cells: Array.from({ length: n }, (_, y) => y * n + x) }))] } }; }
      const lit = Array.from({ length: 15 }, () => r() < 0.5), rings = ['North', 'East', 'South', 'West'].map((name, b) => ({ name: `${name} ring`, cells: Array.from({ length: 15 }, (_, i) => i).filter(i => (i + 1) & (1 << b)) })); rings.forEach((g, b) => { if (g.cells.filter(i => lit[i]).length % 2) lit[(1 << b) - 1] = !lit[(1 << b) - 1]; }); const bad = int(r, 0, 14); lit[bad] = !lit[bad]; return { level: 2, secret: bad, view: { kind, lit, cols: 5, groups: rings } };
    }
    // standoff: closed circles of waiting, with others queueing behind them
    const sizes = [[3], [2, 3], [3, 2, 2]][L], n = [5, 7, 9][L], names = mix(r, FOLK).slice(0, n), has = mix(r, THINGS).slice(0, n), needs = Array<string>(n); let k = 0; for (const s of sizes) { for (let i = 0; i < s; i++) needs[k + i] = has[k + ((i + 1) % s)]; k += s; } for (; k < n; k++) needs[k] = has[int(r, 0, k - 1)];
    return { level: L, secret: 0, view: { kind: 'standoff', ask: sizes.length, people: mix(r, names.map((name, i) => ({ name, has: has[i], needs: needs[i] }))) } };
  }
}

const list = (a: unknown, max: number): number[] | null => (Array.isArray(a) && a.length <= max && a.every(n => Number.isInteger(n) && n >= 0 && n < 3000) ? (a as number[]) : null);
/** Returns null when right, otherwise what the character says. */
export function checkQuest(q: Quest, a: any): string | null {
  const v = q.view;
  switch (v.kind) {
    case 'books': { const o = list(a?.order, v.items.length), used = Number(a?.swaps); if (!o || [...o].sort((x, y) => x - y).join() !== [...v.items].sort((x, y) => x - y).join()) return 'Some books have gone missing.'; if (o.some((y, i) => i && y < o[i - 1])) return 'Not oldest to newest yet.'; return used <= v.max && used >= swapsNeeded(v.items) ? null : 'In order, yes. But my back felt every one of those lifts. Fewer.'; }
    case 'pearls': return a?.pick === q.secret ? null : 'Close, but this is not her sister.';
    case 'lights': { const s = Array.isArray(a?.on) && a.on.length === v.switches ? a.on.map(Boolean) : null; if (!s) return 'Set the switches first.'; const on = boxOn(v.boxes, s), dark = v.lamps.filter(l => !on[l - 100]).length; return dark ? `${dark === 1 ? 'One lamp stays' : `${dark} lamps stay`} dark.` : null; }
    case 'route': { const p = list(a?.path, 30); if (!p || p[0] !== v.from || p.at(-1) !== v.to) return 'That does not reach the address.'; const t = routeTime(v, p); return t === shortest(v) ? null : Number.isFinite(t) ? `${t} minutes. The chai will be cold. There is a quicker way.` : 'There is no road there.'; }
    case 'crate': { const p = list(a?.pick, v.items.length); if (!p || new Set(p).size !== p.length || p.some(i => i >= v.items.length)) return 'Choose some pieces.'; if (p.reduce((s, i) => s + v.items[i].w, 0) > v.cap) return 'The crate will break.'; return p.reduce((s, i) => s + v.items[i].v, 0) === bestCrate(v) ? null : 'It fits, but the crate can carry a better show than this.'; }
    case 'cart': { const ok = (l: any, n: number, set: string) => Array.isArray(l) && l.length <= n && l.every(s => typeof s === 'string' && s.length === 1 && set.includes(s)); if (!ok(a?.main, v.main, 'FLRH') || !ok(a?.habit, v.habit, 'FLR')) return 'It does not understand that.'; return runCart(v, a.main, a.habit).ok ? null : 'It did exactly what you said. It just was not what you meant.'; }
    case 'lamps': return a?.pick === q.secret ? null : 'That lamp is honest. Count again.';
    case 'standoff': { const p = list(a?.pick, 9); if (!p || new Set(p).size !== p.length || p.some(i => i >= v.people.length)) return 'Whom should I ask?'; if (p.length > v.ask) return `I can only ask ${v.ask === 1 ? 'one person' : `${v.ask} people`} to step back.`; return untangled(v, p) ? null : 'They are still waiting on each other.'; }
  }
}
/** Zubeida compares one pearl with the one she needs. */
export function lookPearl(q: Quest, i: unknown): string | null {
  const v = q.view; if (v.kind !== 'pearls' || !Number.isInteger(i) || (i as number) < 0 || (i as number) >= v.count || v.seen.length >= v.looks) return null;
  const says = i === q.secret ? 'match' : (i as number) < q.secret ? 'light' : 'heavy'; v.seen.push({ i: i as number, says }); return says;
}
