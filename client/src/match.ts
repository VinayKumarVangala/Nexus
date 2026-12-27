// Starting, loading, saving and ending a match. Only the host sees this.
import { DIFFICULTY, LENGTHS, RULES, needs } from '../../shared/operation.ts';
import type { MatchInfo, Rules } from '../../shared/operation.ts';
import { h } from './ui.ts';
import type { UI } from './ui.ts';

const btn = (t: string, go: () => void, alt = false) => h('button', { class: `btn${alt ? ' alt' : ''}`, type: 'button', onclick: go }, t);
const when = (t: number) => new Date(t).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
const people = (n: number) => `${n} ${n === 1 ? 'player' : 'players'}`;

/** Fetches everyone's progress as one file and hands it to the browser to save. */
export async function downloadSave(ui: UI): Promise<boolean> {
  try {
    const r = await fetch('/save', { headers: { 'x-nexus-host': ui.net.hostKey } }); if (!r.ok) throw new Error((await r.json()).msg);
    const d = new Date(), two = (n: number) => String(n).padStart(2, '0'), url = URL.createObjectURL(await r.blob()), a = h('a', { href: url, download: `nexus-${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}-${two(d.getHours())}${two(d.getMinutes())}.nexus` });
    a.click(); setTimeout(() => URL.revokeObjectURL(url), 10_000); return true;
  } catch (e) { ui.toast((e as Error).message || 'The file could not be saved.', true); return false; }
}

/** Lets the host choose how long, how hard, and whether two crews compete. */
export function openRules(ui: UI, title: string, note: string, now: Rules, go: (r: Rules) => void, back = () => ui.close()) {
  let r = { ...now }; const el = h('div', { class: 'panel narrow start' }), pick = <T,>(name: string, val: T, opts: [T, string][], set: (v: T) => void) => h('div', { class: 'pick' }, h('b', {}, name), h('div', { class: 'tabs', role: 'group', 'aria-label': name }, ...opts.map(([v, t]) => h('button', { 'aria-pressed': v === val, onclick: () => { set(v); draw(); } }, t))));
  const about = () => { const n = needs(r), d = DIFFICULTY[r.difficulty]; return [`The finale opens after ${n.main} of 10 main tasks and ${n.side} of 24 side jobs.`, d.hint ? `Each hint costs ${d.hint * 100}% of the points for that part.` : 'Hints are free.', r.crews ? 'Players are split into two even crews. They still finish the operation together, and the crew that contributed more wins.' : 'Everyone is ranked on their own.'].join(' '); };
  const draw = () => el.replaceChildren(h('h2', {}, title), h('p', {}, note), pick('Length', r.length, Object.entries(LENGTHS).map(([k, l]) => [k as Rules['length'], l.name]), v => { r = { ...r, length: v }; }), pick('Difficulty', r.difficulty, Object.entries(DIFFICULTY).map(([k, d]) => [k as Rules['difficulty'], d.name]), v => { r = { ...r, difficulty: v }; }), pick('Crews', r.crews, [[false, 'Everyone for themselves'], [true, 'Two crews']], v => { r = { ...r, crews: v }; }), h('p', { class: 'dim' }, about()), h('div', { class: 'row' }, btn('Start', () => go(r)), btn('Back', back, true)));
  draw(); ui.open(el);
}

export function openStart(ui: UI, m: MatchInfo) {
  const err = h('p', { role: 'alert' }), file = h('input', { type: 'file', accept: '.nexus', id: 'savefile', hidden: true }), el = h('div', { class: 'panel narrow start' });
  const start = async (a: object) => { const r = await ui.net.command(a); if (!r.ok) err.textContent = r.msg ?? ''; };
  const sureThen = (question: string, yes: string, go: () => void) => { el.replaceChildren(h('h2', {}, 'Are you sure?'), h('p', {}, question), h('div', { class: 'row' }, btn(yes, go), btn('Save a copy first', () => void downloadSave(ui), true), btn('Back', () => draw(m), true)), err); };
  const choose = () => openRules(ui, 'New game', 'Choose the kind of match.', RULES, rules => void start({ do: 'new', rules }), () => openStart(ui, m));
  const load = async (f: File) => {
    err.textContent = 'Loading…'; try { const r = await fetch('/save', { method: 'POST', headers: { 'x-nexus-host': ui.net.hostKey }, body: f }), a = await r.json(); if (!a.ok) throw new Error(a.msg); err.textContent = ''; m = { ...m, players: a.players, at: Date.now() }; draw(m, `${a.msg} from ${f.name}.`); }
    catch (e) { draw(m); err.textContent = (e as Error).message || 'That file could not be loaded.'; }
  };
  file.onchange = () => { const f = file.files?.[0]; file.value = ''; if (!f) return; if (m.players) sureThen(`Loading this file replaces the progress of ${people(m.players)} stored on this computer.`, 'Load the file', () => void load(f)); else void load(f); };
  const draw = (now: MatchInfo, note = '') => el.replaceChildren(h('h2', {}, 'Start a match'), h('p', {}, 'Players who open your link wait at the gate until you choose. To play yourself, start the match, then press "Play in a second window".'), note ? h('p', { class: 'call' }, note) : '',
    h('div', { class: 'choices' },
      now.players ? h('button', { onclick: () => void start({ do: 'continue' }) }, h('b', {}, note ? 'Start with the loaded game' : 'Continue'), `${people(now.players)}${!note && now.at ? `, last played ${when(now.at)}` : ''}`) : '',
      h('button', { onclick: () => (now.players ? sureThen(`A new game erases the progress of ${people(now.players)} stored on this computer.`, 'Erase and start new', () => choose()) : choose()) }, h('b', {}, 'New game'), 'Everyone starts from the beginning'),
      h('button', { onclick: () => file.click() }, h('b', {}, 'Load game'), 'Choose a .nexus file you saved earlier')), file, err);
  draw(m); ui.open(el);
}

export function openEnd(ui: UI) {
  const end = async (keep: boolean) => { const r = await ui.net.command({ do: 'end', keep }); ui.toast(r.msg, !r.ok); };
  const ask = () => el.replaceChildren(h('h2', {}, 'End the match'), h('p', {}, 'Do you want to save everyone\'s progress?'), h('div', { class: 'choices' },
    h('button', { onclick: async () => { if (await downloadSave(ui)) await end(true); } }, h('b', {}, 'Save, and download a file'), 'Continue later on this or any other computer'),
    h('button', { onclick: () => void end(true) }, h('b', {}, 'Save on this computer'), 'Choose Continue next time'),
    h('button', { onclick: () => el.replaceChildren(h('h2', {}, 'Throw the progress away?'), h('p', {}, 'Money, vehicles, cases and the operation of every player will be erased. This cannot be undone.'), h('div', { class: 'row' }, btn('Erase everything', () => void end(false)), btn('Back', ask, true))) }, h('b', {}, 'Do not save'), 'Erase everyone\'s progress')),
    h('div', { class: 'row' }, btn('Keep playing', () => ui.close(), true)));
  const el = h('div', { class: 'panel narrow start' }); ask(); ui.open(el);
}
