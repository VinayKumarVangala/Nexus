// The shared operation: what a room of players does together. Answers stay on the server.
import { PILLARS } from './world.ts';
import type { Vec2 } from './world.ts';
export type TaskId = 'console' | 'wave' | 'load' | 'valves' | 'bits' | 'ledger' | 'signals' | 'pads' | 'cells' | 'storm';
export type TermId = Exclude<TaskId, 'pads' | 'cells' | 'storm'>;
/** r is the way the screen faces. after is how many main tasks must be finished first. */
export type Task = Vec2 & { id: TaskId; title: string; where: string; r: number; team: boolean; after: number; brief: string; steps: string[] };
export const TASKS: Task[] = [
  { id: 'console', title: 'Wake the Console', where: 'Cyber Towers', x: -300, z: 15, r: Math.PI / 2, team: false, after: 0, brief: 'A machine from 1987 still answers to a keyboard.', steps: ['Start what stopped first', 'Mend the setting', 'Shut out the stranger'] },
  { id: 'load', title: 'Share the Load', where: 'T-Hub', x: -348, z: 92, r: Math.PI, team: false, after: 0, brief: 'Too much equipment, too few power lines.', steps: ['Two lines', 'Three lines', 'Not a unit to spare'] },
  { id: 'signals', title: 'The Last Timetable', where: 'Metro Avenue', x: 13.5, z: 112, r: -Math.PI / 2, team: false, after: 0, brief: 'One platform. Every train wants it.', steps: ['Three trains', 'Four trains', 'Five trains'] },
  { id: 'bits', title: 'Lamps in the Arch', where: 'Charminar', x: 0, z: 333, r: Math.PI, team: false, after: 0, brief: 'Rows of small lamps, blinking the same message for decades.', steps: ['Lamps that count', 'Lamps that spell', 'Lamps behind a mask'] },
  { id: 'valves', title: 'Three Tanks', where: 'Hussain Sagar', x: 70, z: -183.5, r: 0, team: false, after: 1, brief: 'Each valve moves water in more than one tank.', steps: ['Two valves', 'Three valves', 'One that drains'] },
  { id: 'ledger', title: 'The Changed Receipt', where: 'Chowmahalla Palace', x: -142, z: 440, r: Math.PI, team: false, after: 1, brief: 'The Directorate kept very good records. Almost.', steps: ['Find the meter', 'Add up the debt', 'Spot the forgery'] },
  { id: 'wave', title: 'A Voice in the Static', where: 'Golconda Fort', x: 136, z: 403, r: Math.PI, team: false, after: 2, brief: 'Something is still transmitting. Match it, and it will hear you.', steps: ['A single tone', 'A late tone', 'Two tones at once'] },
  { id: 'pads', title: 'Many Hands', where: 'Cable Bridge', x: -225, z: 0, r: 0, team: true, after: 1, brief: 'Three plates on the bridge must be held at the same moment.', steps: ['Hold them together'] },
  { id: 'cells', title: 'Light for the Old City', where: 'Charminar', x: -16, z: 316, r: 0, team: true, after: 3, brief: 'Six power cells are scattered across the city. One person can carry one.', steps: ['Bring all six'] },
  { id: 'storm', title: 'Into the Storm', where: 'Clock Square', x: -28, z: -84, r: 0, team: true, after: 5, brief: 'The ring charges only while someone stands in it. Nobody can stand in it for long.', steps: ['Charge the ring'] },
];
export const task = (id: TaskId) => TASKS.find(t => t.id === id)!;
export const PADS = [{ x: -250, z: 4 }, { x: -225, z: -4 }, { x: -200, z: 4 }], PAD_R = 2.6, PAD_HOLD = 8;
export const CELLS = [{ x: -330, z: 86 }, { x: -183, z: 14 }, { x: -34, z: -184 }, { x: -58, z: 41 }, { x: 116, z: 402 }, { x: -104, z: 434 }];
export const STORM = { x: -28, z: -84, core: 8, r: 28, power: 5, need: 60 };
export const FINALE = { x: 0, z: -184, r: 22, face: 0 };
export const NEED = { main: 0.7, side: 0.6 }, SIDE_TOTAL = 24;
export const MAIN_NEED = Math.ceil(TASKS.length * NEED.main - 1e-9), SIDE_NEED = Math.ceil(SIDE_TOTAL * NEED.side - 1e-9);
// ---- What the host can choose for a match ----
export type Rules = { length: 'short' | 'normal' | 'long'; difficulty: 'easy' | 'normal' | 'hard'; crews: boolean };
export const RULES: Rules = { length: 'normal', difficulty: 'normal', crews: false };
export const LENGTHS: Record<Rules['length'], { main: number; side: number; name: string }> = { short: { main: 0.5, side: 0.3, name: 'Short' }, normal: { ...NEED, name: 'Normal' }, long: { main: 0.9, side: 0.8, name: 'Long' } };
/** levels: which of the three puzzle levels each part of a task uses. hint: share of a part's points that one hint costs. */
export const DIFFICULTY: Record<Rules['difficulty'], { name: string; levels: [number, number, number]; last: number; lock: number; drain: number; hint: number }> = {
  easy: { name: 'Easy', levels: [0, 0, 1], last: 0, lock: 3000, drain: 0.6, hint: 0 }, normal: { name: 'Normal', levels: [0, 1, 2], last: 1, lock: 5000, drain: 1, hint: 0.25 }, hard: { name: 'Hard', levels: [1, 2, 2], last: 2, lock: 10_000, drain: 1.4, hint: 0.4 },
};
export const HINTS = 2;
export const CREWS = [{ name: 'Charminar crew', colour: '#f4a62a' }, { name: 'Golconda crew', colour: '#2fd0bc' }];
export const needs = (r: Rules) => ({ main: Math.ceil(TASKS.length * LENGTHS[r.length].main - 1e-9), side: Math.ceil(SIDE_TOTAL * LENGTHS[r.length].side - 1e-9) });
export const cleanRules = (r: any): Rules => ({ length: Object.hasOwn(LENGTHS, String(r?.length)) ? r.length : 'normal', difficulty: Object.hasOwn(DIFFICULTY, String(r?.difficulty)) ? r.difficulty : 'normal', crews: r?.crews === true });
/** Contribution per member of each crew, so that an extra player is no advantage. */
export const crewScores = (shares: Pick<Share, 'crew' | 'total'>[]) => CREWS.map((_, c) => { const l = shares.filter(s => s.crew === c); return l.length ? Math.round(l.reduce((n, s) => n + s.total, 0) / l.length) : 0; });
export const POINTS = { step: [60, 90, 140], side: [40, 70, 120], first: 60, later: 25, pads: 80, cell: 50, storm: 2, part: 100 };

const p47 = PILLARS.find(p => p.no === 47)!;
export const FRAGMENTS: (Vec2 & { riddle: string; name: string })[] = [
  { x: -40, z: -86.5, name: 'Under the clock', riddle: 'Four faces, and none of them can see you. Stand at my feet, on the side where the day is warmest.' },
  { x: 3.4, z: p47.z, name: 'Pillar 47', riddle: 'I carry trains on my head. My brothers are numbered, and I am three short of fifty.' },
  { x: 170, z: 8, name: 'The start line', riddle: 'Leave me as fast as you can. If you do it well, you will be back within the minute.' },
  { x: -122, z: -18, name: 'Between four legs', riddle: 'I hold a lake in the air and have never spilt it. Stand between my four legs.' },
  { x: 15.5, z: 293.5, name: 'Nine white flowers', riddle: 'Somebody buys nine white flowers on the same day every year. Look behind the one who sells them.' },
  { x: -329.5, z: 0, name: 'The round pool', riddle: 'Four curved giants stand around a small round pool. Eleven thousand people pass it, and nobody looks down.' },
  { x: 108, z: 410, name: 'The clapping gate', riddle: 'Clap once here, and a king on the hill puts down his cup.' },
  { x: -170, z: -183.5, name: 'Where the railing ends', riddle: 'Follow the lake railing towards the setting sun until it has nothing more to say.' },
  { x: -119, z: 437.5, name: 'The palace fountain', riddle: 'Thirteen arches look at themselves in me. Come from the garden side, not the palace side.' },
];
/** Three riddles at the start, and one more for each finished task. */
export const riddlesOpen = (done: number, need: number) => Math.min(FRAGMENTS.length, 3 + done + Math.max(0, 6 - need));

export type EndingId = 'table' | 'open' | 'quiet' | 'chair';
export type Vote = 'open' | 'close' | 'keep';
export const VOTES: Record<Vote, [string, string]> = { open: ['Open it', 'Let the whole city read what the machine knows.'], close: ['Shut it down', 'Some questions should stay unanswered. End it.'], keep: ['Keep it', 'Tell nobody. Somebody has to sit in the ninth chair.'] };
export const ENDINGS: Record<EndingId, { title: string; text: string[] }> = {
  table: { title: 'Nine Chairs, One Table', text: ['Nine fragments, laid side by side, make a face. It is the one scratched out of the photograph.', 'It was never hiding. It was waiting for a group in which everyone had done their share.', 'The machine says one thing, in every language of the city: "At last. Sit down. We have so much to tell you."'] },
  open: { title: 'The Open City', text: ['Every screen from Cyber Towers to Charminar lights up with the same pages.', 'People read about the roads that were never built, the lights that were never repaired, and who decided.', 'By morning there is a queue outside the closed cinema. Salma is selling chai to all of them.'] },
  quiet: { title: 'The Quiet City', text: ['The lake goes dark, one lamp at a time. The hum under the avenue stops. You had not noticed it until now.', 'Nobody will ever know what it was about to say.', 'The next day the traffic is terrible, nothing is predicted, and people seem oddly happy.'] },
  chair: { title: 'The Ninth Chair', text: ['The door closes behind you. Nine chairs. Eight have dust on them.', 'The screen writes a single name, and the last chair turns to face it.', 'Outside, the signals change a second before anyone reaches them. Somebody is looking after the city now.'] },
};

// ---- What a terminal shows ----
export type TermView =
  | { kind: 'console'; files: Record<string, string[]>; goal: string; verb: string }
  | { kind: 'load'; items: { name: string; kw: number }[]; lines: number; cap: number }
  | { kind: 'signals'; trains: { name: string; every: number; stay: number }[]; span: number }
  | { kind: 'bits'; rows: boolean[][]; mask?: boolean[]; letters: boolean }
  | { kind: 'valves'; tanks: string[]; gain: number[][]; want: number[] }
  | { kind: 'ledger'; rows: { meter: string; ward: string; year: number; units: number; paid: boolean; receipt: number }[]; ask: string }
  | { kind: 'wave'; target: number[]; knobs: ('f' | 'a' | 'p' | 'f2' | 'a2')[] };
export type Tone = { f: number; a: number; p: number; f2: number; a2: number };
export const SAMPLES = 160;
export const wave = (w: Tone) => Array.from({ length: SAMPLES }, (_, i) => { const t = (i / (SAMPLES - 1)) * Math.PI * 2; return w.a * Math.sin(w.f * t + (w.p * Math.PI) / 4) + w.a2 * Math.sin(w.f2 * t); });
/** Which minutes each train holds the platform, and where two of them clash. */
export function platform(v: Extract<TermView, { kind: 'signals' }>, start: number[]) {
  const use = Array.from({ length: v.span }, () => [] as number[]); v.trains.forEach((t, i) => { for (let m = start[i]; m < v.span + t.every; m += t.every) for (let k = 0; k < t.stay; k++) if (m + k < v.span) use[m + k].push(i); }); return use;
}

// ---- What travels ----
export type Zone = Vec2 & { id: number; r: number; power: number; storm?: boolean };
export type Share = { id: string; name: string; coat: string; main: number; side: number; found: number; team: number; total: number; online: boolean; crew: number | null };
export type OpView = {
  rules: Rules; need: { main: number; side: number }; no: number; steps: Partial<Record<TaskId, number>>; side: string[]; frags: { i: number; by: string }[]; mine: number[]; shares: Share[]; zones: Zone[];
  cells: (string | 'here' | 'in')[]; pads: boolean[]; padsNeed: number; hold: number; charge: number;
  finale: { phase: 'locked' | 'gather' | 'parts' | 'vote' | 'done'; here: string[]; missing: string[]; ready: string[]; left: number; voted: number; tuned: boolean };
  ending: EndingId | null; endingBy: string; awards: { title: string; name: string }[]; sky: { hour: number | null; rain: number | null };
};
export const doneTasks = (o: Pick<OpView, 'steps'>) => TASKS.filter(t => (o.steps[t.id] ?? 0) >= t.steps.length).length;
export type HostRow = { id: string; name: string; coat: string; place: string; doing: string; signal: number; idle: number; total: number; muted: boolean; carry: boolean; danger: boolean };
/** Whether a match is running, and what progress is stored. */
export type MatchInfo = { open: boolean; players: number; at: number };
export type HostInfo = { match: MatchInfo; room: string; rooms: { name: string; n: number }[]; rows: HostRow[]; op: OpView };
