// Makes the puzzle on each terminal, and checks answers. Players see only "view".
import { platform, wave } from '../shared/operation.ts';
import type { TermId, TermView, Tone } from '../shared/operation.ts';
export type Puzzle = { view: TermView; secret: any };
type Rnd = () => number;
type V<K extends TermId> = Extract<TermView, { kind: K }>;
const int = (r: Rnd, a: number, b: number) => a + Math.floor(r() * (b - a + 1)), pick = <T>(r: Rnd, l: T[]) => l[Math.floor(r() * l.length)];
const mix = <T>(r: Rnd, l: T[]) => { const a = [...l]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const UNITS = ['clock', 'feed', 'relay', 'pump', 'archive', 'lamps', 'signal', 'mirror'], WARDS = ['Abids', 'Koti', 'Madhapur', 'Begumpet', 'Mehdipatnam'], WORDS = ['CHAI', 'RAIN', 'LAMP', 'NIZAM', 'PEARL', 'METRO', 'FORT', 'LAKE', 'BRIDGE', 'NINE'];
const GEAR = ['Cooling fans', 'Lift motors', 'Water pump', 'Coffee machine', 'Server rack', 'Projector', 'Door locks', 'Lights', 'Radio mast', 'Workshop', 'Kitchen', 'Alarm'], TRAINS = ['Charminar Mail', 'Lake Local', 'Pearl Express', 'Night Owl', 'Fort Shuttle'];
const bits = (n: number, w: number) => Array.from({ length: w }, (_, i) => !!(n & (1 << (w - 1 - i))));

export function makePuzzle(id: TermId, step: number, r: Rnd): Puzzle {
  for (;;) switch (id) {
    case 'console': {
      const units = mix(r, UNITS), clockAt = () => `${String(int(r, 0, 23)).padStart(2, '0')}:${String(int(r, 0, 59)).padStart(2, '0')}`;
      if (step === 0) { const chain = units.slice(0, 4), rest = units.slice(4); return { secret: `start ${chain[3]}`, view: { kind: id, goal: 'Four units are down, but only one of them failed. Start that one.', verb: 'start <unit>', files: { 'readme.txt': ['Units wait for each other.', 'Starting a unit that is still waiting does nothing.', 'Look for the one that waits for nobody.'], 'status.txt': mix(r, [...chain.map(u => `${u.padEnd(10)} DOWN`), ...rest.map(u => `${u.padEnd(10)} running`)]), 'events.log': mix(r, [...chain.slice(0, 3).map((u, i) => `${clockAt()}  ${u}: waiting for ${chain[i + 1]}`), `${clockAt()}  ${chain[3]}: stopped, no reason given`, ...rest.map(u => `${clockAt()}  ${u}: all well`)]) } } }; }
      if (step === 1) { const [a, b, c] = units, port = int(r, 4100, 7900), wrong = Number([...String(port)].reverse().join('')); if (wrong === port || wrong < 1000) continue; const others = units.slice(3, 7).map(u => `${clockAt()}  ${u}: calling ${c} on ${int(r, 1000, 9999)}, answered`); return { secret: `set ${b} ${port}`, view: { kind: id, goal: `Nobody can reach ${b}. Find out which number the callers use, and make ${b} listen there.`, verb: 'set <unit> <number>', files: { 'readme.txt': ['Every unit listens on one number.', 'Callers must use the same number, or they are refused.'], 'listen.conf': mix(r, [`${b} = ${wrong}`, ...units.filter(u => u !== b).map(u => `${u} = ${int(r, 1000, 9999)}`)]), 'calls.log': mix(r, [`${clockAt()}  ${a}: calling ${b} on ${port}, refused`, `${clockAt()}  ${c}: calling ${b} on ${port}, refused`, ...others]) } } }; }
      const badges = mix(r, Array.from({ length: 9 }, (_, i) => `B-${int(r, 10, 99)}${i}`)), bad = badges[0], ev: { t: number; s: string }[] = []; badges.forEach((b, i) => { let t = int(r, 360, 520); const trips = int(r, 1, 2); for (let k = 0; k < trips; k++) { ev.push({ t, s: `${b}  in` }); t += int(r, 40, 160); if (!(i === 0 && k === 0)) ev.push({ t, s: `${b}  out` }); t += int(r, 10, 60); } if (i === 0 && trips === 1) { ev.push({ t, s: `${b}  in` }, { t: t + 50, s: `${b}  out` }); } }); return { secret: `block ${bad}`, view: { kind: id, goal: 'One badge was copied. Somebody walked in with it while the real owner was still inside. Block it.', verb: 'block <badge>', files: { 'readme.txt': ['Everyone taps in, and taps out again.', 'Nobody can enter twice without leaving.', 'Tip: "grep B-123 gate.log" shows only the lines with B-123.'], 'gate.log': ev.sort((a, b) => a.t - b.t).map(e => `${String(Math.floor(e.t / 60)).padStart(2, '0')}:${String(e.t % 60).padStart(2, '0')}  ${e.s}`), 'badges.txt': [...badges].sort() } } };
    }
    case 'load': {
      const lines = [2, 3, 3][step], cap = [20, 24, 30][step], per = [[3, 3], [3, 3, 2], [4, 3, 3]][step], kws: number[] = []; for (const n of per) { let left = cap - (step === 2 ? 0 : int(r, 0, 1)); for (let i = 0; i < n; i++) { const kw = i === n - 1 ? left : int(r, 2, left - 2 * (n - 1 - i)); kws.push(kw); left -= kw; } }
      if (kws.some(k => k < 2 || k > cap - 3) || new Set(kws).size < kws.length - 2) continue; const sum = Array(lines).fill(0); if ([...kws].sort((a, b) => b - a).every(k => { const i = sum.findIndex(s => s + k <= cap); if (i < 0) return false; sum[i] += k; return true; }) && step) continue; // the obvious way must not work
      const names = mix(r, GEAR); return { secret: null, view: { kind: id, lines, cap, items: mix(r, kws).map((kw, i) => ({ name: names[i], kw })) } };
    }
    case 'signals': {
      const n = [3, 4, 5][step], trains = Array.from({ length: n }, (_, i) => ({ name: TRAINS[i], every: pick(r, step ? [8, 12, 12, 24] : [6, 8, 12]), stay: int(r, 1, step ? 3 : 2) })), v: V<'signals'> = { kind: id, trains, span: 24 }, ok = (s: number[]) => platform(v, s).every(m => m.length < 2), any = () => trains.map(t => int(r, 0, t.every - 1)); if (trains.reduce((s, t) => s + (24 / t.every) * t.stay, 0) < [9, 13, 17][step]) continue; let good = 0; for (let i = 0; i < 3000; i++) if (ok(any())) good++; if (good < 3 || good > 420) continue; return { secret: null, view: v };
    }
    case 'bits': {
      if (step === 0) { const nums = [int(r, 5, 15), int(r, 17, 31), int(r, 33, 63)]; return { secret: nums.join(' '), view: { kind: id, letters: false, rows: nums.map(n => bits(n, 6)) } }; }
      const word = pick(r, WORDS), rows = [...word].map(c => bits(c.charCodeAt(0) - 64, 5)); if (step === 1) return { secret: word, view: { kind: id, letters: true, rows } }; const m = int(r, 5, 27), mask = bits(m, 5); return { secret: word, view: { kind: id, letters: true, mask, rows: rows.map(q => q.map((b, i) => b !== mask[i])) } };
    }
    case 'valves': {
      const n = step ? 3 : 2, gain = Array.from({ length: n }, () => Array.from({ length: n }, () => int(r, step === 2 ? -2 : 0, 3))), x = Array.from({ length: n }, () => int(r, 1, 9)), g = gain, det = n === 2 ? g[0][0] * g[1][1] - g[0][1] * g[1][0] : g[0][0] * (g[1][1] * g[2][2] - g[1][2] * g[2][1]) - g[0][1] * (g[1][0] * g[2][2] - g[1][2] * g[2][0]) + g[0][2] * (g[1][0] * g[2][1] - g[1][1] * g[2][0]), want = g.map(row => row.reduce((s, k, i) => s + k * x[i], 0));
      if (!det || want.some(w => w < 4 || w > 60) || g.some(row => row.filter(Boolean).length < 2) || (step === 2 && !g.flat().some(k => k < 0))) continue; return { secret: null, view: { kind: id, tanks: ['North', 'Middle', 'South'].slice(0, n), gain, want } };
    }
    case 'ledger': {
      const rows = Array.from({ length: [14, 18, 26][step] }, (_, i) => { const units = int(r, 41, 499); return { meter: `M-${100 + i * 7 + int(r, 0, 6)}`, ward: pick(r, WARDS), year: int(r, 1981, 1987), units, paid: r() < 0.55, receipt: units * 3 }; }), ward = pick(r, WARDS), sorted = mix(r, rows), v = (ask: string): TermView => ({ kind: id, ask, rows: sorted });
      if (step === 0) { const c = rows.filter(q => q.ward === ward && q.year < 1987).sort((a, b) => b.units - a.units), any = rows.filter(q => q.ward === ward).sort((a, b) => b.units - a.units); if (c.length < 2 || c[0].units === c[1].units || any[0] === c[0]) continue; return { secret: c[0].meter, view: v(`Which meter in ${ward} used the most units in any year before 1987?`) }; }
      if (step === 1) { const c = rows.filter(q => q.ward === ward && !q.paid); if (c.length < 3) continue; return { secret: String(c.reduce((s, q) => s + q.units, 0)), view: v(`How many units in ${ward} were never paid for, all together?`) }; }
      const bad = pick(r, rows); bad.receipt += pick(r, [-20, -10, -2, 1, 9, 10, 30]); return { secret: bad.meter, view: v('Every receipt is exactly three times the units used. One was changed. Which meter?') };
    }
    case 'wave': {
      const w: Tone = { f: int(r, 2, 6), a: int(r, 2, 5), p: step ? int(r, 1, 7) : 0, f2: 1, a2: 0 }; if (step === 2) { w.p = 0; w.f = int(r, 1, 3); w.f2 = int(r, 5, 8); w.a2 = int(r, 1, 3); } return { secret: w, view: { kind: id, target: wave(w).map(v => Math.round(v * 1000) / 1000), knobs: step === 0 ? ['f', 'a'] : step === 1 ? ['f', 'a', 'p'] : ['f', 'a', 'f2', 'a2'] } };
    }
  }
}
/** Two hints per puzzle: how to think about it, then one piece of the answer. */
export function hintFor(p: Puzzle, level: number, n: number): string {
  const v = p.view, s = p.secret;
  switch (v.kind) {
    case 'console': return [
      ['Read events.log. Every waiting unit names the unit it is waiting for.', `Follow the names from one unit to the next. The one you want begins with "${String(s).split(' ')[1]?.[0]}".`],
      ['Compare the refused lines in calls.log with the numbers in listen.conf.', `Only ${String(s).split(' ')[1]} turns callers away. The number they use begins with ${String(s).split(' ')[2]?.[0]}.`],
      ['Follow one badge at a time: in, out, in, out. Look for two "in" with no "out" between them.', `The copied badge begins with "${String(s).split(' ')[1]?.slice(0, 3)}".`]][level][n];
    case 'load': { if (!n) return 'Do not simply place the biggest first. Look for groups that fill a line exactly, or almost.'; const on = share(v)!, i = on.findIndex((l, k) => on.indexOf(l) !== k); return `It works with ${v.items[on.indexOf(on[i])].name} and ${v.items[i].name} on the same line.`; }
    case 'signals': { if (!n) return 'Set the train that stays longest first, then fit the others into the gaps it leaves.'; const at = starts(v)!, i = v.trains.reduce((b, t, k) => (t.stay * 24 / t.every > v.trains[b].stay * 24 / v.trains[b].every ? k : b), 0); return `It works with ${v.trains[i].name} at minute ${at[i]}.`; }
    case 'bits': return n ? `The first row says ${v.letters ? s[0] : s.split(' ')[0]}.` : ['The last lamp in a row counts one. Each lamp to its left counts twice as much as its neighbour.', 'Read each row as a number, then count that many letters into the alphabet.', 'Where the mask is lit, turn the lamp above it around. Then read the rows as before.'][level];
    case 'valves': return n ? `Turn the first valve ${turns(v)![0]} times.` : 'Write one line for each tank: how much each valve adds, times its turns. Start with the tank that has the smallest numbers.';
    case 'ledger': return n ? [`The meter number ends with ${String(s).at(-1)}.`, `The total ends with ${String(s).at(-1)}, and it is ${String(s).length} digits long.`, `The changed receipt is in ${v.rows.find(r => r.meter === s)?.ward}.`][level] : ['Choose the ward first, then sort by units. Skip the rows from 1987.', 'Choose the ward, then add up only the rows that were never paid.', 'Check only the last digit of each receipt first. It is much quicker than checking the whole number.'][level];
    case 'wave': return n && s ? `The speed dial belongs at ${s.f}.` : 'Count the hills first and match those. Then the height. Leave the other dials until both fit.';
  }
}
/** Small searches that find one working answer, so that a hint is always true. */
function share(v: V<'load'>): number[] | null { const on: number[] = [], sum = Array(v.lines).fill(0), go = (i: number): boolean => { if (i === v.items.length) return true; for (let l = 0; l < v.lines; l++) if (sum[l] + v.items[i].kw <= v.cap) { sum[l] += v.items[i].kw; on[i] = l; if (go(i + 1)) return true; sum[l] -= v.items[i].kw; } return false; }; return go(0) ? on : null; }
function starts(v: V<'signals'>): number[] | null { const s: number[] = [], go = (i: number): boolean => { if (i === v.trains.length) return true; for (let o = 0; o < v.trains[i].every; o++) { s[i] = o; if (platform({ ...v, trains: v.trains.slice(0, i + 1) }, s).every(m => m.length < 2) && go(i + 1)) return true; } return false; }; return go(0) ? s : null; }
function turns(v: V<'valves'>): number[] | null { const n = v.want.length; for (let c = 0; c < 10 ** n; c++) { const x = Array.from({ length: n }, (_, i) => Math.floor(c / 10 ** i) % 10); if (v.gain.every((r, i) => r.reduce((t, k, j) => t + k * x[j], 0) === v.want[i])) return x; } return null; }
const ints = (l: unknown, n: number, lo: number, hi: number): number[] | null => (Array.isArray(l) && l.length === n && l.every(v => Number.isInteger(v) && v >= lo && v <= hi) ? l : null);
/** Null when right, otherwise what the screen says. */
export function checkPuzzle(p: Puzzle, a: any): string | null {
  const v = p.view, text = String(a?.text ?? '').trim().replace(/\s+/g, ' ').slice(0, 80);
  switch (v.kind) {
    case 'console': return text.toLowerCase() === p.secret.toLowerCase() ? null : 'Done. Nothing changed, so that was not the cause.';
    case 'bits': return text.toUpperCase().replace(/,/g, ' ').replace(/\s+/g, ' ') === p.secret ? null : 'The lamps blink the same message again.';
    case 'ledger': return text.toUpperCase().replace(/^(\d{3})$/, p.secret.startsWith('M-') ? 'M-$1' : '$1') === p.secret ? null : 'No match in the records.';
    case 'load': { const on = ints(a?.on, v.items.length, 0, v.lines - 1); if (!on) return 'Something is not plugged in.'; const sum = Array(v.lines).fill(0); on.forEach((l, i) => { sum[l] += v.items[i].kw; }); return sum.every(s => s <= v.cap) ? null : 'A line trips. Everything goes dark for a second.'; }
    case 'signals': { const s = ints(a?.start, v.trains.length, 0, 23); if (!s || s.some((q, i) => q >= v.trains[i].every)) return 'Set every train first.'; const bad = platform(v, s).findIndex(m => m.length > 1); return bad < 0 ? null : `Two trains meet at minute ${bad}.`; }
    case 'valves': { const x = ints(a?.turns, v.want.length, 0, 20); return x && v.gain.every((row, i) => row.reduce((s, k, j) => s + k * x[j], 0) === v.want[i]) ? null : 'The levels settle in the wrong place.'; }
    case 'wave': { const w = a?.tone, ok = w && ['f', 'a', 'p', 'f2', 'a2'].every(k => Number.isInteger(w[k]) && w[k] >= 0 && w[k] <= 9); return ok && wave(w).every((q, i) => Math.abs(q - v.target[i]) < 0.02) ? null : 'Close, but the voice does not answer.'; }
  }
}
