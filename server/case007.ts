// Case 007, "The Missing Reel". Every player gets a different set of answers.
import { randomInt } from 'node:crypto';
import { PILLARS, SYMBOLS } from '../shared/world.ts';
import { CIRCUITS, shiftWord } from '../shared/rules.ts';
import type { CaseView, Stage } from '../shared/rules.ts';


const WORDS = [['SEEK', 'FIND', 'TRUST', 'FOLLOW'], ['SILENT', 'BURIED', 'PATIENT', 'HIDDEN'], ['WATER'], ['BENEATH', 'BELOW', 'UNDER']];
const IMAGES = ['A constable looks up at a clock with no hands.', 'Children fill brass pots under a giant tank.',
  'A man in a white coat paints a mark on a pillar.', 'A door closes. Steps, wet, going down.'];

export type Secret = { power: number[]; cues: number[]; times: number[]; phrase: string[]; symbol: number; pillar: number };
export type CaseState = { secret: Secret; stage: Stage; hints: number; seen: string[]; leverAt: number };

function shuffled<T>(list: T[]): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) { const j = randomInt(i + 1); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

export function newCase(): CaseState {
  let cues = shuffled([1, 2, 3, 4]);
  while (cues.join() === '1,2,3,4') cues = shuffled(cues);
  return {
    stage: 'entry', hints: 0, seen: [], leverAt: 0,
    secret: {
      power: shuffled([0, 1, 2, 3, 4]), cues,
      times: shuffled([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]).slice(0, 4).sort((a, b) => a - b),
      phrase: WORDS.map(w => w[randomInt(w.length)]),
      symbol: randomInt(SYMBOLS.length), pillar: PILLARS[randomInt(PILLARS.length)].no,
    },
  };
}

const after = (s: CaseState, stage: Stage) => STAGES.indexOf(s.stage) >= STAGES.indexOf(stage);
export const STAGES: Stage[] = ['entry', 'reel', 'decode', 'locate', 'archive', 'done'];

/** Turns the secret into only what this player has already found. */
export function viewCase(s: CaseState): CaseView {
  const { secret } = s, view: CaseView = { stage: s.stage, hints: s.hints };
  if (s.seen.includes('symbol')) view.symbol = secret.symbol;
  if (s.seen.includes('cable')) view.cable = true;
  if (s.seen.includes('poster')) view.showTimes = secret.times;
  if (s.seen.includes('breakers')) {
    // Four "needs" notes that together allow exactly one order, listed out of sequence.
    const notes = secret.power.slice(1).map((c, i) => [CIRCUITS[c], CIRCUITS[secret.power[i]]] as [string, string]);
    view.rules = notes.sort((a, b) => a[0].localeCompare(b[0]));
  }
  if (after(s, 'decode')) {
    view.scenes = secret.cues.map((cue, slot) => ({
      slot, cue, cipher: shiftWord(secret.phrase[cue - 1], secret.times[cue - 1]), image: IMAGES[cue - 1],
    }));
  }
  if (after(s, 'locate')) { view.phrase = secret.phrase; view.pillar = secret.pillar; }
  if (s.leverAt) view.leverAt = s.leverAt;
  return view;
}

export const LEVER_OPEN = 3500, LEVER_SHUT = 7500;

export function tryPower(s: CaseState, order: unknown): boolean {
  if (s.stage !== 'entry' || !Array.isArray(order) || order.join() !== s.secret.power.join()) return false;
  s.stage = 'reel';
  return true;
}
export function tryDecode(s: CaseState, order: unknown, words: unknown): boolean {
  if (s.stage !== 'decode' || !Array.isArray(order) || !Array.isArray(words)) return false;
  const right = [1, 2, 3, 4].map(c => s.secret.cues.indexOf(c));
  if (order.join() !== right.join() || words.join(' ').toUpperCase() !== s.secret.phrase.join(' ')) return false;
  s.stage = 'locate';
  return true;
}
export function tryDoor(s: CaseState, splice: unknown, symbol: unknown, pillar: unknown): boolean {
  if (s.stage !== 'locate') return false;
  if (String(splice) !== s.secret.cues.join('') || symbol !== s.secret.symbol || Number(pillar) !== s.secret.pillar) return false;
  s.stage = 'archive';
  return true;
}
/** The current needs time to cross the room, so pulling both levers together always jams them. */
export function tryLever(s: CaseState, lever: 'A' | 'B', now: number): 'armed' | 'open' | 'early' | 'late' | 'dead' {
  if (lever === 'A') { s.leverAt = now; return 'armed'; }
  if (!s.leverAt) return 'dead';
  const waited = now - s.leverAt;
  s.leverAt = 0;
  if (waited < LEVER_OPEN) return 'early';
  if (waited > LEVER_SHUT) return 'late';
  if (!s.seen.includes('vault')) s.seen.push('vault');
  return 'open';
}

const HINTS: Record<Stage, [string, string, string]> = {
  entry: ['The Talkies has been shut for years, but listen near the alley. Something still hums.',
    'Power is reaching that building through the alley on its south side. Follow the cable. There is a small door.',
    'Inside the lobby there is a breaker panel. One circuit needs nothing before it: start there, then follow what each one needs.'],
  reel: ['With the power on, the old machine will want company.', 'The projector stands at the back of the hall, behind the lobby.',
    'Go through the lobby into the hall and turn north. Take the reel out of the projector.'],
  decode: ['Reels get cut and joined. The dots in the corner tell you what order they were filmed in.',
    'Put the scenes in order of their cue dots. Then remember: every show has its time.',
    'First scene goes with the first show time on the lobby board, second with the second, and so on. Turn each dial to that number.'],
  locate: ['Old water, steps going down. My grandmother drew water there.',
    'The stepwell is in the north-west. Its door asks for things you have already seen, and one pillar on the metro line carries the mark.',
    'The door wants three things: the cue dots in the order you found them on the reel, the symbol from the theatre shutter, and the number of the marked pillar.'],
  archive: ['Two levers, one wire. Electricity also needs time to walk.', 'Pull the west one, then watch the light run across the floor.',
    'Pull the west lever, go east, and pull the second one only when the light reaches it. Not before, and not long after.'],
  done: ['You found it. Now I cannot sleep.', 'Look at the photograph again. That is not Hyderabad.', 'The next door is somewhere above the city. Not today.'],
};
export const hintFor = (s: CaseState, level: number) => HINTS[s.stage][Math.min(2, Math.max(0, level))];
