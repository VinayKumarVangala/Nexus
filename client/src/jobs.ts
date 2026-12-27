// The side-job screens. Each is a hands-on puzzle checked by the server.
import { QUESTS, QUEST_REWARD, routeTime, runCart } from '../../shared/quests.ts';
import type { QuestKind, QuestView, Step } from '../../shared/quests.ts';
import { h } from './ui.ts';
import type { UI } from './ui.ts';

type V<K extends QuestKind> = Extract<QuestView, { kind: K }>;
type Tools = { ui: UI; solve: (a: object) => Promise<boolean>; note: (t: string) => void };
const btn = (label: string, go: () => void, alt = false) => h('button', { class: `btn${alt ? ' alt' : ''}`, onclick: go }, label);
const NS = 'http://www.w3.org/2000/svg';
const s = (tag: string, a: Record<string, string | number>, ...kids: (Node | string)[]) => { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(a)) e.setAttribute(k, String(v)); e.append(...kids); return e; };

const SCREENS: { [K in QuestKind]: (v: V<K>, t: Tools) => HTMLElement } = {
  books(v, t) {
    let order = [...v.items], swaps = 0, held = -1; const row = h('div', { class: 'spines' }), count = h('p', { 'aria-live': 'polite' }), el = h('div', {}, row, count, h('div', { class: 'row' }, btn('Show Venkat', () => void t.solve({ order, swaps })), btn('Put them back', () => { order = [...v.items]; swaps = 0; held = -1; draw(); }, true)));
    const draw = () => { row.replaceChildren(...order.map((y, i) => h('button', { class: 'spine', style: `height:${150 + (y % 5) * 14}px;background:hsl(${(y * 47) % 360} 42% 30%)`, 'aria-pressed': held === i, 'aria-label': `Book from ${y}`, onclick: () => { t.ui.sound.play('page'); if (held < 0) held = i; else { if (held !== i) { [order[held], order[i]] = [order[i], order[held]]; swaps++; } held = -1; } draw(); } }, String(y)))); count.textContent = `Lifts used: ${swaps} of ${v.max}`; count.className = swaps > v.max ? 'bad' : ''; }; draw(); return el;
  },
  pearls(v, t) {
    const grid = h('div', { class: `pearls${v.count > 100 ? ' tiny' : ''}` }), left = h('p', { 'aria-live': 'polite' }); let busy = false, found = false;
    const draw = () => { left.textContent = v.looks - v.seen.length > 0 ? `Weighings left: ${v.looks - v.seen.length}. Tap a pearl to weigh it.` : 'No weighings left. Tap the pearl you believe in.'; grid.replaceChildren(...Array.from({ length: v.count }, (_, i) => { const m = v.seen.find(q => q.i === i)?.says; return h('button', { class: `pearl ${m ?? ''}`, title: `Pearl ${i + 1}`, 'aria-label': `Pearl ${i + 1}${m === 'light' ? ', too light' : m === 'heavy' ? ', too heavy' : ''}`, onclick: async () => {
      if (busy || found) return; busy = true; if (v.seen.length >= v.looks) { await t.solve({ pick: i }); busy = false; return; }
      const r = await t.ui.net.act('look', { i }); busy = false; if (!r.ok) return t.note(r.msg ?? ''); v = r.view; t.ui.sound.play('scale'); t.note(r.says === 'match' ? `Pearl ${i + 1}: the scale sits perfectly level.` : `Pearl ${i + 1} is too ${r.says}.`); found = r.says === 'match'; draw(); if (found) await t.solve({ pick: i }); } }, m === 'light' ? '−' : m === 'heavy' ? '+' : ''); })); }; draw();
    return h('div', {}, h('div', { class: 'ends' }, h('span', {}, 'Lightest'), h('span', {}, 'Heaviest')), grid, left);
  },
  lights(v, t) {
    const on = Array<boolean>(v.switches).fill(false), depth: number[] = []; v.boxes.forEach((b, i) => { const d = (n: number) => (n >= 100 ? depth[n - 100] : 0); depth[i] = 1 + Math.max(d(b.a), b.rule === 'not' ? 0 : d(b.b)); });
    const layers = Math.max(...depth), W = 780, H = Math.max(270, v.switches * 62, ...Array.from({ length: layers }, (_, d) => depth.filter(x => x === d + 1).length * 72)), X = (d: number) => 92 + (d * (W - 230)) / layers, pos = new Map<number, [number, number]>(); for (let i = 0; i < v.switches; i++) pos.set(i, [92, ((i + 0.5) * H) / v.switches]);
    for (let d = 1; d <= layers; d++) { const l = depth.map((x, i) => (x === d ? i : -1)).filter(i => i >= 0); l.forEach((i, k) => pos.set(100 + i, [X(d), ((k + 0.5) * H) / l.length + (d % 2 ? 0 : 9)])); }
    const COL = ['#f4a62a', '#2fd0bc', '#ff7a9c', '#8fb8ff', '#c3e36a'], svg = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'wiring', role: 'img', 'aria-label': v.boxes.map((b, i) => `Box ${i + 1}: ${b.rule} of ${b.a >= 100 ? `box ${b.a - 99}` : `switch ${b.a + 1}`}${b.rule === 'not' ? '' : ` and ${b.b >= 100 ? `box ${b.b - 99}` : `switch ${b.b + 1}`}`}`).join('. ') });
    const wire = (from: number, x: number, y: number) => { const [a, b] = pos.get(from)!, sx = a + (from >= 100 ? 56 : 0); svg.append(s('path', { d: `M${sx} ${b} C${sx + 46} ${b} ${x - 52} ${y} ${x} ${y}`, fill: 'none', stroke: from >= 100 ? '#a99a88' : COL[from], 'stroke-width': 3 })); };
    v.boxes.forEach((b, i) => { const [x, y] = pos.get(100 + i)!; wire(b.a, x - 56, y - (b.rule === 'not' ? 0 : 11)); if (b.rule !== 'not') wire(b.b, x - 56, y + 11); }); const lamps = v.lamps.map(l => { const y = pos.get(l)![1]; wire(l, W - 48, y); const c = s('circle', { cx: W - 32, cy: y, r: 17, fill: '#2b2330', stroke: '#f4e6c8', 'stroke-width': 3 }); svg.append(c); return c; });
    v.boxes.forEach((b, i) => { const [x, y] = pos.get(100 + i)!; svg.append(s('rect', { x: x - 56, y: y - 23, width: 112, height: 46, rx: 4, fill: '#3a4148', stroke: '#8b959e' }), s('text', { x, y: y + 6, 'text-anchor': 'middle', fill: '#f4e6c8', 'font-size': 17 }, { both: 'needs both', either: 'needs any', one: 'only one', not: 'opposite' }[b.rule])); });
    const row = h('div', { class: 'row' }), draw = () => row.replaceChildren(...on.map((q, i) => h('button', { class: 'switch', style: `--c:${COL[i]}`, 'aria-pressed': q, onclick: () => { on[i] = !on[i]; t.ui.sound.play('switch'); lamps.forEach(l => l.setAttribute('fill', '#2b2330')); draw(); } }, `Switch ${i + 1}: ${q ? 'on' : 'off'}`)), btn('Pull the main', async () => { t.ui.sound.play('lever'); if (await t.solve({ on: [...on] })) lamps.forEach(l => l.setAttribute('fill', '#ffd56a')); })); draw();
    for (let i = 0; i < v.switches; i++) { const [x, y] = pos.get(i)!; svg.append(s('circle', { cx: x - 8, cy: y, r: 9, fill: COL[i] }), s('text', { x: x - 24, y: y + 6, 'text-anchor': 'end', fill: '#f4e6c8', 'font-size': 17 }, `Sw. ${i + 1}`)); }
    return h('div', {}, svg as unknown as HTMLElement, h('p', { class: 'dim' }, '"Needs any" also lights when both are on. "Only one" goes dark when both are on. "Opposite" lights when its wire is dead.'), row);
  },
  route(v, t) {
    let path = [v.from]; const W = 780, H = v.nodes.length > 6 ? 560 : 400, at = (i: number) => [60 + v.nodes[i].x * (W - 120), 34 + v.nodes[i].y * (H - 76)], box = h('div'), info = h('p', { 'aria-live': 'polite' });
    const go = (i: number) => { const last = path.at(-1)!; if (i === path.at(-2)) path.pop(); else if (path.length < 30 && v.roads.some(([a, b]) => (a === last && b === i) || (b === last && a === i))) path.push(i); else return; t.ui.sound.play('tick'); draw(); };
    const draw = () => { const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'wiring' }), last = path.at(-1)!; for (const [a, b, m] of v.roads) { const [x, y] = at(a), [q, w] = at(b), used = path.some((n, i) => i && ((n === a && path[i - 1] === b) || (n === b && path[i - 1] === a))); svg.append(s('line', { x1: x, y1: y, x2: q, y2: w, stroke: used ? '#f4a62a' : '#6d6070', 'stroke-width': used ? 9 : 5 }), s('circle', { cx: x + (q - x) * 0.53, cy: y + (w - y) * 0.53, r: 16, fill: '#15101a' }), s('text', { x: x + (q - x) * 0.53, y: y + (w - y) * 0.53 + 6, 'text-anchor': 'middle', fill: '#fff', 'font-size': 18 }, String(m))); }
      v.nodes.forEach((n, i) => { const [x, y] = at(i), g = s('g', { tabindex: 0, role: 'button', 'aria-label': n.name, class: 'node' }, s('circle', { cx: x, cy: y, r: 15, fill: i === v.to ? '#ff5a4a' : path.includes(i) ? '#f4a62a' : '#cbbfae', stroke: i === last ? '#fff' : '#15101a', 'stroke-width': 4 }), s('text', { x, y: y + 34, 'text-anchor': 'middle', fill: '#f4e6c8', 'font-size': 17, 'font-weight': 700 }, n.name)); g.addEventListener('click', () => go(i)); g.addEventListener('keydown', e => { if (['Enter', ' '].includes((e as KeyboardEvent).key)) { e.preventDefault(); go(i); } }); svg.append(g); });
      box.replaceChildren(svg); info.textContent = `${v.nodes[v.from].name} to ${v.nodes[v.to].name}. So far: ${routeTime(v, path)} minutes.`; }; draw();
    return h('div', {}, box, info, h('div', { class: 'row' }, btn('Send the rider', () => void t.solve({ path })), btn('Start over', () => { path = [v.from]; draw(); }, true)));
  },
  crate(v, t) {
    const pick = new Set<number>(), list = h('div', { class: 'goods' }), info = h('p', { 'aria-live': 'polite' }), draw = () => { const w = [...pick].reduce((a, i) => a + v.items[i].w, 0), val = [...pick].reduce((a, i) => a + v.items[i].v, 0); list.replaceChildren(...v.items.map((it, i) => h('button', { 'aria-pressed': pick.has(i), onclick: () => { pick.has(i) ? pick.delete(i) : pick.add(i); t.ui.sound.play('wood'); draw(); } }, h('b', {}, it.name), `${it.w} kg, draws ${it.v} visitors`))); info.textContent = `In the crate: ${w} of ${v.cap} kg, drawing ${val} visitors.`; info.className = w > v.cap ? 'bad' : ''; }; draw();
    return h('div', {}, list, info, h('div', { class: 'row' }, btn('Seal the crate', () => void t.solve({ pick: [...pick] }))));
  },
  cart(v, t) {
    let main: Step[] = [], habit: Step[] = [], into: 'main' | 'habit' = 'main', busy = false; const grid = h('div', { class: 'floor', style: `grid-template-columns:repeat(${v.size},1fr)` }), side = h('div'), NAME: Record<Step, string> = { F: 'Forward', L: 'Turn left', R: 'Turn right', H: 'Do the habit' };
    const place = (at: number, dir: number, bump = false) => grid.replaceChildren(...Array.from({ length: v.size * v.size }, (_, i) => h('div', { class: v.walls.includes(i) ? 'wall' : i === v.goal ? 'goal' : '' }, i === at ? h('span', { class: `cart${bump ? ' bump' : ''}`, style: `transform:rotate(${dir * 90}deg)` }, '▲') : i === v.goal ? '☕' : ''))); place(v.start, v.dir);
    const draw = () => { const list = (id: 'main' | 'habit', l: Step[], max: number) => h('div', { class: `orders${into === id && v.habit ? ' on' : ''}` }, h('button', { class: 'pickl', 'aria-pressed': into === id, onclick: () => { into = id; draw(); } }, `${id === 'main' ? 'Orders' : 'The habit'}, ${l.length} of ${max}`), h('div', { class: 'chips' }, ...l.map((c, i) => h('button', { title: 'Remove', onclick: () => { l.splice(i, 1); draw(); } }, NAME[c])))); const add = (c: Step) => { const l = into === 'main' ? main : habit; if (c === 'H' && into === 'habit') return t.note('A habit cannot contain itself.'); if (l.length >= v[into]) return t.note('It cannot remember more than that.'); l.push(c); t.ui.sound.play('tick'); draw(); };
      side.replaceChildren(h('div', { class: 'row' }, ...(['F', 'L', 'R', ...(v.habit ? ['H'] : [])] as Step[]).map(c => btn(NAME[c], () => add(c), true))), list('main', main, v.main), ...(v.habit ? [list('habit', habit, v.habit), h('p', { class: 'dim' }, 'Tap a list to add to it. Tap an order to remove it.')] : [h('p', { class: 'dim' }, 'Tap an order to remove it.')]), h('div', { class: 'row' }, btn('Go!', async () => { if (busy) return; busy = true; for (const p of runCart(v, main, habit).path) { if (!grid.isConnected) return; place(p.at, p.dir, p.bump); t.ui.sound.play(p.bump ? 'bump' : 'tick'); await new Promise(r => setTimeout(r, 230)); } busy = false; if (!(await t.solve({ main, habit }))) setTimeout(() => !busy && place(v.start, v.dir), 700); }), btn('Clear', () => { main = []; habit = []; place(v.start, v.dir); draw(); }, true))); }; draw();
    return h('div', { class: 'cartwrap' }, grid, side);
  },
  lamps(v, t) {
    let shown = -1; const grid = h('div', { class: 'signal', style: `grid-template-columns:repeat(${v.cols},58px)` }), tabs = h('div', { class: 'tabs' }), rings = v.cols === 5 && v.lit.length === 15, draw = () => { grid.replaceChildren(...v.lit.map((on, i) => h('button', { class: `lamp${on ? ' lit' : ''}${shown >= 0 && v.groups[shown].cells.includes(i) ? ' in' : ''}`, 'aria-label': `Lamp ${i + 1}, ${on ? 'lit' : 'dark'}`, onclick: () => void t.solve({ pick: i }) }))); tabs.replaceChildren(...v.groups.map((g, i) => h('button', { 'aria-pressed': shown === i, onclick: () => { shown = shown === i ? -1 : i; t.ui.sound.play('tick'); draw(); } }, g.name))); }; draw();
    return h('div', {}, grid, h('p', { class: 'dim' }, rings ? 'Tap a ring to see which lamps belong to it. Then tap the lamp that lies.' : 'Tap a row or column to mark it. Then tap the lamp that lies.'), tabs);
  },
  standoff(v, t) {
    const pick = new Set<number>(), list = h('div', { class: 'goods' }), info = h('p', { 'aria-live': 'polite' }), draw = () => { list.replaceChildren(...v.people.map((p, i) => h('button', { 'aria-pressed': pick.has(i), onclick: () => { pick.has(i) ? pick.delete(i) : pick.add(i); t.ui.sound.play('tick'); draw(); } }, h('b', {}, p.name), `Holds the ${p.has}. Waits for the ${p.needs}.`))); info.textContent = `Asked to step back: ${pick.size} of ${v.ask}. They put down what they hold and wait outside.`; info.className = pick.size > v.ask ? 'bad' : ''; }; draw();
    return h('div', {}, list, info, h('div', { class: 'row' }, btn('Ask them', () => void t.solve({ pick: [...pick] }))));
  },
};

export async function openJob(ui: UI, kind: QuestKind, pitch: [string, string, string], level?: number): Promise<void> {
  const r = await ui.net.act('quest', { kind, level }); if (!r.ok) return void ui.say(r); const Q = QUESTS[kind], view = r.view as QuestView, L = r.level as number, note = h('p', { class: 'said', 'aria-live': 'polite' }); let over = false;
  const done = ui.net.profile.quests[kind] ?? 0, panel = h('div', { class: 'panel' });
  const tabs = h('div', { class: 'tabs' }, ...Q.levels.map((n, i) => h('button', { 'aria-pressed': i === L, disabled: i > done, onclick: () => void openJob(ui, kind, pitch, i) }, i < done ? `${n}, done` : n)));
  const solve = async (a: object) => {
    if (over) return true; const s = await ui.net.act('solve', a); if (!panel.isConnected) return s.ok;
    if (!s.ok) { note.textContent = `"${s.msg}"`; ui.sound.play('bad'); if (kind === 'pearls') { over = true; end.replaceChildren(btn('Try with new pearls', () => void openJob(ui, kind, pitch, L)), leave()); } return false; }
    over = true; ui.sound.play('win'); note.textContent = s.msg ?? ''; if (s.memo) note.after(h('div', { class: 'memo' }, h('b', {}, 'Tucked inside, an old typed slip'), s.memo));
    end.replaceChildren(...(L < 2 ? [btn(`Next: ${Q.levels[L + 1]}`, () => void openJob(ui, kind, pitch, L + 1))] : []), btn('Another like this', () => void openJob(ui, kind, pitch, L), true), leave()); end.scrollIntoView({ block: 'nearest' }); return true;
  };
  const leave = () => btn('Goodbye', () => ui.close(), true), end = h('div', { class: 'row' }, btn('A fresh one', () => void openJob(ui, kind, pitch, L), true), leave()), body = (SCREENS[kind] as (v: QuestView, t: Tools) => HTMLElement)(view, { ui, solve, note: t => { note.textContent = t; } });
  panel.append(h('h2', {}, Q.title), tabs, h('p', {}, `"${pitch[L]}"`), body, note, h('p', { class: 'dim' }, L < done ? 'You have been paid in full for this one. Repeats pay a little.' : `Pays ${QUEST_REWARD[L].t} tokens.`), end); ui.open(panel);
}
