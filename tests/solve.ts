import assert from 'node:assert/strict';
import { platform, wave } from '../shared/operation.ts';
import type { TermView } from '../shared/operation.ts';

/** Works out the answer from the screen alone. */
export function answer(v: TermView, step: number): any {
  switch (v.kind) {
    case 'console': {
      if (step === 0) return { text: `start ${v.files['events.log'].map(l => l.match(/ (\w+): stopped/)?.[1]).find(Boolean)}` };
      if (step === 1) { const m = v.files['calls.log'].map(l => l.match(/calling (\w+) on (\d+), refused/)).find(Boolean)!; return { text: `set ${m[1]} ${m[2]}` }; }
      const inside = new Set<string>(), twice: string[] = []; for (const l of v.files['gate.log']) { const [, b, d] = l.match(/(B-\d+) {2}(in|out)/)!; if (d === 'in') { if (inside.has(b)) twice.push(b); inside.add(b); } else inside.delete(b); } assert.equal(twice.length, 1, 'exactly one badge enters twice'); return { text: `block ${twice[0]}` };
    }
    case 'load': { const on: number[] = [], sum = Array(v.lines).fill(0), go = (i: number): boolean => { if (i === v.items.length) return true; for (let l = 0; l < v.lines; l++) if (sum[l] + v.items[i].kw <= v.cap) { sum[l] += v.items[i].kw; on[i] = l; if (go(i + 1)) return true; sum[l] -= v.items[i].kw; } return false; }; assert.ok(go(0)); return { on }; }
    case 'signals': { const s: number[] = [], go = (i: number): boolean => { if (i === v.trains.length) return true; for (let o = 0; o < v.trains[i].every; o++) { s[i] = o; if (platform({ ...v, trains: v.trains.slice(0, i + 1) }, s).every(m => m.length < 2) && go(i + 1)) return true; } return false; }; assert.ok(go(0)); return { start: s }; }
    case 'bits': { const n = (r: boolean[]) => r.reduce((a, b, i) => a * 2 + Number(v.mask ? b !== v.mask[i] : b), 0); return { text: v.rows.map(r => (v.letters ? String.fromCharCode(64 + n(r)) : n(r))).join(v.letters ? '' : ' ') }; }
    case 'valves': { const n = v.want.length; for (let c = 0; c < 10 ** n; c++) { const x = Array.from({ length: n }, (_, i) => Math.floor(c / 10 ** i) % 10); if (v.gain.every((r, i) => r.reduce((s, k, j) => s + k * x[j], 0) === v.want[i])) return { turns: x }; } break; }
    case 'ledger': {
      const ward = v.ask.match(/in (\w+)/)?.[1]; if (step === 0) return { text: v.rows.filter(r => r.ward === ward && r.year < 1987).sort((a, b) => b.units - a.units)[0].meter };
      if (step === 1) return { text: String(v.rows.filter(r => r.ward === ward && !r.paid).reduce((s, r) => s + r.units, 0)) }; const bad = v.rows.filter(r => r.receipt !== r.units * 3); assert.equal(bad.length, 1); return { text: bad[0].meter };
    }
    case 'wave': for (let f = 1; f < 10; f++) for (let a = 1; a < 7; a++) for (let p = 0; p < 8; p++) for (let f2 = v.knobs.includes('f2') ? 1 : 9; f2 < 10; f2++) for (let a2 = 0; a2 < (v.knobs.includes('f2') ? 5 : 1); a2++) { const tone = { f, a, p, f2, a2 }; if (wave(tone).every((q, i) => Math.abs(q - v.target[i]) < 0.02)) return { tone }; }
  }
  assert.fail(`${v.kind} ${step} has no answer`);
}
