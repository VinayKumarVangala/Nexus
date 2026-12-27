// Runs the shared operation in each room: progress, contributions, danger zones, the finale and the host's powers.
import { randomInt } from 'node:crypto';
import { DROPS, NPCS, SPAWN, dist, onLand, placeName } from '../shared/world.ts';
import type { Vec2 } from '../shared/world.ts';
import { CELLS, CREWS, DIFFICULTY, FINALE, FRAGMENTS, HINTS, PADS, PAD_HOLD, PAD_R, POINTS, RULES, STORM, TASKS, VOTES, cleanRules, crewScores, doneTasks, needs, riddlesOpen, task } from '../shared/operation.ts';
import type { EndingId, HostInfo, MatchInfo, OpView, Rules, TaskId, TermId, Vote, Zone } from '../shared/operation.ts';
import { openGround } from '../client/src/layout.ts';
import { checkPuzzle, hintFor, makePuzzle } from './terminals.ts';
import type { Puzzle } from './terminals.ts';
import { HOLD_MS } from './game.ts';
import type { Game, Player } from './game.ts';

type Tally = { name: string; coat: string; main: number; side: number; found: number; team: number; frags: number[]; crew?: number };
type Season = { rules: Rules; hints: Partial<Record<TermId, number>>; id: string; no: number; steps: Partial<Record<TaskId, number>>; puzzles: Partial<Record<TermId, Puzzle>>; side: string[]; frags: { i: number; by: string }[]; cells: (string | 'here' | 'in')[]; hold: number; charge: number; tally: Record<string, Tally>; phase: OpView['finale']['phase']; ready: string[]; votes: Record<string, Vote>; until: number; ending: EndingId | null; endingBy: string; awards: { title: string; name: string }[] };
type Room = { season: Season; zones: Zone[]; sky: { hour: number | null; rain: number | null } };
export type Host = { room: string; send: (m: object) => void };
type Reply = { ok: boolean; msg?: string;[k: string]: unknown };
const no = (msg: string): Reply => ({ ok: false, msg }), yes = (msg?: string, extra: object = {}): Reply => ({ ok: true, msg, ...extra });
const rnd = () => randomInt(2 ** 32) / 2 ** 32, IDLE = 90_000, VOTE_MS = 45_000;
const fin = (v: unknown, lo: number, hi: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : null);

export class Operation {
  private game: Game; private rooms = new Map<string, Room>(); hosts = new Set<Host>(); private dirty = new Set<string>(); private blocked = new Map<string, number>(); private zoneId = 1;
  constructor(game: Game) { this.game = game; try { this.rules = cleanRules(JSON.parse(game.store.meta('rules'))); } catch { /* never chosen */ } }
  /** What the host chose last. A running operation keeps the rules it started with. */
  rules: Rules = RULES;
  setRules(r: unknown) { this.rules = cleanRules(r); this.game.store.setMeta('rules', JSON.stringify(this.rules)); }
  private fresh(no: number, rules = this.rules): Season { return { rules, hints: {}, id: randomInt(2 ** 40).toString(36), no, steps: {}, puzzles: {}, side: [], frags: [], cells: CELLS.map(() => 'here'), hold: 0, charge: 0, tally: {}, phase: 'locked', ready: [], votes: {}, until: 0, ending: null, endingBy: '', awards: [] }; }
  room(name: string): Room {
    let r = this.rooms.get(name); if (r) return r;
    const old = this.game.store.loadRoom(name) as Room | null; r = old ?? { season: this.fresh(1), zones: [], sky: { hour: null, rain: null } };
    r.season.rules = cleanRules(r.season.rules); r.season.hints ??= {};
    r.season.cells = r.season.cells.map(c => (c === 'in' ? 'in' : 'here')); // nobody is carrying anything after a restart
    this.zoneId = Math.max(this.zoneId, ...r.zones.map(z => z.id + 1)); this.rooms.set(name, r); return r;
  }
  match: MatchInfo = { open: true, players: 0, at: 0 };
  /** Forgets what is in memory, after the stored progress was replaced. */
  forget() { this.rooms.clear(); this.blocked.clear(); this.dirty.clear(); }
  saveAll() { for (const name of this.rooms.keys()) this.save(name); }
  private save(name: string) { this.game.store.saveRoom(name, this.room(name)); this.dirty.add(name); }
  private active(name: string) { const now = this.game.now(); return this.game.inRoom(name).filter(p => !p.away && now - p.seenAt < IDLE); }
  changed(name: string) { this.dirty.add(name); }
  zones(name: string): Zone[] { const r = this.room(name), s = r.season; return [...r.zones, ...(this.open(s, 'storm') && !s.steps.storm ? [{ id: 0, x: STORM.x, z: STORM.z, r: STORM.r, power: STORM.power, storm: true }] : [])]; }
  private open(s: Season, id: TaskId) { return doneTasks(s) >= task(id).after && s.phase !== 'done'; }

  view(name: string, me = ''): OpView {
    const r = this.room(name), s = r.season, online = new Set(this.game.inRoom(name).map(p => p.row.id)), act = this.active(name), near = act.filter(p => this.here(p));
    return {
      rules: s.rules, need: needs(s.rules), no: s.no, steps: s.steps, side: s.side, frags: s.frags, mine: s.tally[me]?.frags ?? [], zones: this.zones(name), cells: s.cells, sky: r.sky,
      shares: Object.entries(s.tally).map(([id, t]) => ({ id, name: t.name, coat: t.coat, main: t.main, side: t.side, found: t.found, team: t.team, total: t.main + t.side + t.found + t.team, online: online.has(id), crew: s.rules.crews ? t.crew ?? null : null })).sort((a, b) => b.total - a.total),
      pads: PADS.map(q => act.some(p => dist(p.pose, q) < PAD_R)), padsNeed: Math.max(1, Math.min(PADS.length, act.length)), hold: s.hold, charge: Math.round(s.charge),
      finale: { phase: s.phase, here: near.map(p => p.row.name), missing: act.filter(p => !this.here(p)).map(p => p.row.name), ready: act.filter(p => s.ready.includes(p.row.id)).map(p => p.row.name), left: s.phase === 'vote' ? Math.max(0, s.until - this.game.now()) : 0, voted: Object.keys(s.votes).length, tuned: s.ready.includes(me) },
      ending: s.ending, endingBy: s.endingBy, awards: s.awards,
    };
  }
  private here(p: Player) { return dist(p.pose, FINALE) < FINALE.r; }
  private tally(p: Player) { return (this.room(p.room).season.tally[p.row.id] = Object.assign({ main: 0, side: 0, found: 0, team: 0, frags: [] }, this.room(p.room).season.tally[p.row.id], { name: p.row.name, coat: p.row.coat })); }
  /** Puts a player in the smaller crew, if this operation has crews. */
  private enlist(p: Player) { const s = this.room(p.room).season; if (!s.rules.crews) return; const t = this.tally(p); if (t.crew !== undefined) return; const size = CREWS.map((_, c) => Object.values(s.tally).filter(q => q.crew === c).length); t.crew = size[1] < size[0] ? 1 : 0; p.send({ t: 'toast', msg: `You are in the ${CREWS[t.crew].name}.` }); }
  private bold(p: Player) { return this.room(p.room).zones.some(z => dist(z, p.pose) < z.r); }
  /** Adds to a player's contribution. Work done inside a danger zone counts half as much again. */
  private credit(p: Player, what: 'main' | 'side' | 'found' | 'team', pts: number) { const n = Math.round(pts * (this.bold(p) ? 1.5 : 1)); this.tally(p)[what] += n; if (what === 'team') this.game.store.score(p.row, 'collab', n / 40); else if (what === 'main') this.game.store.score(p.row, 'mystery', n / 12); return n; }
  log(name: string, msg: string, warn = false) { for (const h of this.hosts) if (h.room === name) h.send({ t: 'log', at: this.game.now(), msg, warn }); }
  private tell(name: string, msg: string, big = false) { for (const p of this.game.inRoom(name)) p.send({ t: big ? 'news' : 'toast', msg }); this.log(name, msg); }

  // ---- Players ----
  allowed(id: string) { return (this.blocked.get(id) ?? 0) < this.game.now(); }
  joined(p: Player) { this.enlist(p); this.log(p.room, `${p.row.name} joined`); this.dirty.add(p.room); }
  left(p: Player) { this.returnCell(p); this.log(p.room, `${p.row.name} left`); this.dirty.add(p.room); }
  private returnCell(p: Player) { if (p.carry < 0) return; this.room(p.room).season.cells[p.carry] = 'here'; p.carry = -1; this.save(p.room); }
  private finish(p: Player, id: TaskId) {
    const s = this.room(p.room).season, n = doneTasks(s); this.tell(p.room, `${task(id).title}: complete. Main tasks ${n} of ${TASKS.length}`, true);
    for (const t of TASKS) if (t.after === n && t.after > 0) this.tell(p.room, `New at ${t.where}: ${t.title}`);
  }
  private check(name: string) { const s = this.room(name).season; if (s.phase === 'locked' && doneTasks(s) >= needs(s.rules).main && s.side.length >= needs(s.rules).side) { s.phase = 'gather'; this.tell(name, 'The lake is calling. Everyone, meet at the Hussain Sagar railing.', true); } this.save(name); }
  /** A side job done by anyone counts once for the whole room. */
  side(p: Player, kind: string, level: number) { const s = this.room(p.room).season, k = `${kind}:${level}`; if (s.side.includes(k) || s.phase === 'done') return 0; s.side.push(k); const n = this.credit(p, 'side', POINTS.side[level]); this.check(p.room); return n; }

  act(p: Player, kind: string, a: any): Reply {
    const s = this.room(p.room).season, now = this.game.now();
    switch (kind) {
      case 'open': {
        const t = TASKS.find(q => q.id === a.id && !q.team); if (!t || !this.game.near(p, t, 3)) return no('Too far away.'); const id = t.id as TermId, step = s.steps[id] ?? 0;
        if (step >= t.steps.length) return no('This one is finished.'); if (!this.open(s, id)) return no(`Still asleep. It wakes after ${t.after} main ${t.after === 1 ? 'task' : 'tasks'}.`);
        const D = DIFFICULTY[s.rules.difficulty], level = D.levels[step]; s.puzzles[id] ??= makePuzzle(id, level, rnd); p.doing = t.title; this.save(p.room); return yes(undefined, { step, level, cost: D.hint, hints: Array.from({ length: s.hints[id] ?? 0 }, (_, i) => hintFor(s.puzzles[id]!, level, i)), view: s.puzzles[id]!.view });
      }
      case 'hint': {
        const t = TASKS.find(q => q.id === a.id && !q.team), id = t?.id as TermId, puz = s.puzzles[id]; if (!t || !puz || !this.game.near(p, t, 4)) return no('Too far away.'); const n = s.hints[id] ?? 0; if (n >= HINTS) return no('There are no more hints for this part.');
        s.hints[id] = n + 1; const text = hintFor(puz, DIFFICULTY[s.rules.difficulty].levels[s.steps[id] ?? 0], n); for (const q of this.game.inRoom(p.room)) if (q !== p && q.doing === t.title) q.send({ t: 'toast', msg: `Hint: ${text}` }); this.log(p.room, `${p.row.name} took a hint at ${t.where}`); this.save(p.room); return yes(undefined, { text, left: HINTS - n - 1 });
      }
      case 'answer': {
        const t = TASKS.find(q => q.id === a.id && !q.team), id = t?.id as TermId; if (!t || !this.game.near(p, t, 4)) return no('Too far away.'); const step = s.steps[id] ?? 0, puz = s.puzzles[id];
        if (a.step !== step || !puz) return { ok: false, msg: 'Someone else finished this part first.', moved: true }; if (now < p.lockAt) return no(`The keys are locked for ${Math.ceil((p.lockAt - now) / 1000)} more seconds.`);
        const wrong = checkPuzzle(puz, a); if (wrong) { p.lockAt = now + DIFFICULTY[s.rules.difficulty].lock; return no(wrong); }
        s.steps[id] = step + 1; delete s.puzzles[id]; const D = DIFFICULTY[s.rules.difficulty], name = t.steps[D.levels[step]], pts = this.credit(p, 'main', POINTS.step[step] * (1 - D.hint * (s.hints[id] ?? 0))); delete s.hints[id]; this.game.store.pay(p.row, 80 * (step + 1), 'operation'); p.row.xp += 100 * (step + 1); this.log(p.room, `${p.row.name}: ${t.title}, ${name}`);
        const end = step + 1 === t.steps.length; if (end) { p.doing = ''; this.finish(p, id); } else for (const q of this.game.inRoom(p.room)) if (q !== p) q.send({ t: 'toast', msg: `${p.row.name} solved "${name}" at ${t.where}` }); this.check(p.room); return yes(`${name}. +${pts} contribution`, { end });
      }
      case 'leave': p.doing = ''; return yes();
      case 'search': {
        const i = FRAGMENTS.findIndex((f, k) => k < riddlesOpen(doneTasks(s), needs(s.rules).main) && this.game.near(p, f, 0)); if (i < 0) return no('Nothing here.'); const mine = this.tally(p); if (mine.frags.includes(i)) return no('You already have this fragment.');
        mine.frags.push(i); const first = !s.frags.some(f => f.i === i); if (first) { s.frags.push({ i, by: p.row.name }); this.tell(p.room, `${p.row.name} found fragment ${i + 1} of ${FRAGMENTS.length}`); } const n = this.credit(p, 'found', first ? POINTS.first : POINTS.later); this.game.store.score(p.row, 'discovery', 2); this.check(p.room); return yes(`Fragment ${i + 1}: ${FRAGMENTS[i].name}. +${n} contribution${first ? ', first to find it' : ''}`);
      }
      case 'lift': { const i = CELLS.findIndex((c, k) => s.cells[k] === 'here' && this.game.near(p, c, 1)); if (i < 0 || !this.open(s, 'cells')) return no('Nothing to lift here.'); if (p.carry >= 0) return no('One at a time. They are heavy.'); s.cells[i] = p.row.id; p.carry = i; this.save(p.room); return yes('Power cell lifted. Take it to Charminar.'); }
      case 'drop': {
        if (p.carry < 0 || !this.game.near(p, task('cells'), 4)) return no('Bring a power cell here.'); s.cells[p.carry] = 'in'; p.carry = -1; const n = this.credit(p, 'team', POINTS.cell), left = s.cells.filter(c => c !== 'in').length; if (!left) { s.steps.cells = 1; this.finish(p, 'cells'); } else this.tell(p.room, `${p.row.name} brought a power cell. ${left} to go`); this.check(p.room); return yes(`+${n} contribution`);
      }
      case 'part': { // everyone has one dial of their own in the finale
        if (s.phase !== 'parts' || !this.here(p)) return no('Not yet. Everyone has to be here.'); if (s.ready.includes(p.row.id)) return no('Your part is done. Help the others.'); p.part ??= makePuzzle('wave', DIFFICULTY[s.rules.difficulty].last, rnd); p.doing = 'The last signal'; return yes(undefined, { view: p.part.view });
      }
      case 'partdone': { if (s.phase !== 'parts' || !this.here(p) || !p.part || s.ready.includes(p.row.id)) return no('Not now.'); if (now < p.lockAt) return no('Wait a moment.'); const w = checkPuzzle(p.part, a); if (w) { p.lockAt = now + 3000; return no(w); } s.ready.push(p.row.id); p.part = null; p.doing = ''; this.credit(p, 'team', POINTS.part); this.tell(p.room, `${p.row.name} is in tune`); this.save(p.room); return yes('Your part is in tune. Wait for the others.'); }
      case 'vote': { if (s.phase !== 'vote' || !Object.hasOwn(VOTES, String(a.vote)) || !s.ready.includes(p.row.id)) return no('Not now.'); s.votes[p.row.id] = a.vote; this.save(p.room); return yes('Your choice is made. Nobody else can see it.'); }
      case 'again': { if (s.phase !== 'done') return no('This operation is not over.'); if ([...this.hosts].some(h => h.room === p.room)) return no('The host starts the next operation.'); this.restart(p.room, s.rules); return yes(); }
    }
    return no('Unknown action.');
  }
  private restart(name: string, rules = this.rules) { const r = this.room(name); r.season = this.fresh(r.season.no + 1, rules); for (const p of this.game.inRoom(name)) { this.enlist(p); p.carry = -1; p.part = null; p.doing = ''; } this.tell(name, `Operation ${r.season.no} begins`, true); this.save(name); }

  // ---- Once a second ----
  tick() {
    const now = this.game.now(); for (const p of [...this.game.players.values()]) if (p.away && now - p.away > HOLD_MS) this.game.leave(p);
    const names = new Set([...this.game.players.values()].map(p => p.room));
    for (const name of names) {
      const r = this.room(name), s = r.season, all = this.game.inRoom(name), act = this.active(name), zones = this.zones(name);
      for (const p of all) {
        if (p.away) continue;
        const z = zones.filter(q => dist(q, p.pose) < q.r).sort((a, b) => b.power - a.power)[0], was = p.signal, inZ = !!z; p.signal = Math.max(0, Math.min(100, p.signal + (z ? -z.power * DIFFICULTY[s.rules.difficulty].drain : 9)));
        if (inZ !== p.danger) { p.danger = inZ; this.log(name, `${p.row.name} ${inZ ? 'entered' : 'left'} a danger zone`, inZ); }
        if (p.signal === 0) { this.returnCell(p); p.job = null; p.trial = null; p.signal = 45; this.game.place(p, this.safe(p.pose, zones)); p.send({ t: 'toast', msg: 'Your signal was lost. You wake up somewhere safe.' }); this.log(name, `${p.row.name} lost signal in a danger zone`, true); this.game.sync(p); }
        if (p.signal !== was || inZ) p.send({ t: 'signal', v: p.signal, danger: p.danger });
      }
      if (act.length && this.open(s, 'pads') && !s.steps.pads) {
        const used = new Set<Player>(); let held = 0; for (const q of PADS) { const p = act.find(o => !used.has(o) && dist(o.pose, q) < PAD_R); if (p) { used.add(p); held++; } } const old = s.hold; s.hold = held >= Math.min(PADS.length, act.length) ? s.hold + 1 : 0;
        if (s.hold >= PAD_HOLD) { s.steps.pads = 1; for (const p of used) { this.credit(p, 'team', POINTS.pads); this.game.store.save(p.row); } this.finish([...used][0], 'pads'); this.check(name); } if (old !== s.hold || held) this.dirty.add(name);
      }
      if (this.open(s, 'storm') && !s.steps.storm) { const inn = act.filter(p => dist(p.pose, STORM) < STORM.core && !p.pose.k); for (const p of inn) { s.charge++; this.credit(p, 'team', POINTS.storm); } if (inn.length) { this.dirty.add(name); if (s.charge >= STORM.need) { s.steps.storm = 1; this.finish(inn[0], 'storm'); this.check(name); } } }
      if (act.length) this.finale(name, s, act, now);
    }
    for (const name of this.dirty) for (const p of this.game.inRoom(name)) p.send({ t: 'op', op: this.view(name, p.row.id) }); this.dirty.clear();
    for (const h of this.hosts) h.send({ t: 'info', info: this.info(h) });
  }
  private safe(from: Vec2, zones: Zone[]): Vec2 { return [SPAWN, ...DROPS, ...NPCS.map(n => ({ x: n.x + Math.sin(n.r) * 2, z: n.z + Math.cos(n.r) * 2 }))].filter(q => zones.every(z => dist(z, q) > z.r + 2)).sort((a, b) => dist(a, from) - dist(b, from))[0] ?? SPAWN; }
  private finale(name: string, s: Season, act: Player[], now: number) {
    if (s.phase === 'gather') { this.dirty.add(name); if (act.every(p => this.here(p))) { s.phase = 'parts'; this.tell(name, 'Everyone is here. Each of you has one dial to tune.', true); this.save(name); } }
    else if (s.phase === 'parts') { this.dirty.add(name); const in_ = act.filter(p => this.here(p)); if (in_.length && act.every(p => s.ready.includes(p.row.id))) { s.phase = 'vote'; s.until = now + VOTE_MS; this.tell(name, 'It is listening. Decide what happens to it.', true); this.save(name); } }
    else if (s.phase === 'vote') { this.dirty.add(name); const can = act.filter(p => s.ready.includes(p.row.id)); if (now > s.until || (can.length && can.every(p => s.votes[p.row.id]))) this.end(name, s); }
  }
  private end(name: string, s: Season) {
    const list = Object.entries(s.tally).map(([id, t]) => ({ id, ...t, total: t.main + t.side + t.found + t.team })).filter(t => t.total > 0).sort((a, b) => b.total - a.total), sum = list.reduce((n, t) => n + t.total, 0), count = (v: Vote) => Object.values(s.votes).filter(q => q === v).length;
    const order = (['open', 'close', 'keep'] as Vote[]).sort((a, b) => count(b) - count(a)), tie = count(order[0]) === count(order[1]), lead = list.map(t => s.votes[t.id]).find(Boolean), vote = tie ? lead ?? 'open' : order[0], fair = list.every(t => t.total >= (0.4 * sum) / list.length);
    s.ending = vote === 'keep' ? 'chair' : vote === 'close' ? 'quiet' : fair && s.frags.length === FRAGMENTS.length ? 'table' : 'open'; s.endingBy = list[0]?.name ?? ''; s.phase = 'done';
    const best = (k: 'main' | 'side' | 'found' | 'team', title: string) => { const t = [...list].sort((a, b) => b[k] - a[k])[0]; if (t?.[k]) s.awards.push({ title, name: t.name }); }; best('main', 'Engineer'); best('side', 'Friend of the city'); best('found', 'Pathfinder'); best('team', 'Team player');
    if (s.rules.crews) { const [a, b] = crewScores(list.map(t => ({ crew: t.crew ?? null, total: t.total }))); s.awards.push({ title: 'Winning crew', name: a === b ? 'A draw' : CREWS[a > b ? 0 : 1].name }); }
    list.forEach((t, i) => { const p = this.game.players.get(t.id), row = p?.row ?? this.game.store.all().find(q => q.id === t.id); if (!row || !this.game.store.once(row.id, `op:${name}:${s.id}`)) return; this.game.store.pay(row, 800 + Math.round((4000 * t.total) / sum), 'operation:end'); row.xp += 1500; this.game.store.score(row, 'collab', 6); if (i === 0) { this.game.store.score(row, 'competitive', 6); row.items.push(`Operation ${s.no}: first place`); } this.game.store.save(row); if (p) this.game.sync(p); });
    this.log(name, `Operation ${s.no} ended: ${s.ending}`); this.save(name);
  }

  // ---- The host ----
  info(h: Host): HostInfo {
    const now = this.game.now(), names = new Map<string, number>([[h.room, 0]]); for (const p of this.game.players.values()) names.set(p.room, (names.get(p.room) ?? 0) + 1); const op = this.view(h.room);
    return { match: this.match, room: h.room, rooms: [...names].map(([name, n]) => ({ name, n })), op, rows: this.game.inRoom(h.room).map(p => ({ id: p.row.id, name: p.row.name, coat: p.row.coat, place: placeName(p.pose.x, p.pose.z), signal: p.signal, idle: Math.floor((now - p.seenAt) / 1000), total: op.shares.find(s => s.id === p.row.id)?.total ?? 0, muted: p.muted, carry: p.carry >= 0, danger: p.danger, doing: p.away ? 'Reconnecting' : p.doing || (p.carry >= 0 ? 'Carrying a power cell' : p.trial ? 'Racing' : p.job ? 'Delivering a parcel' : p.pose.k ? 'Driving' : p.pose.on ? 'Riding along' : p.pose.v > 0.3 ? 'Walking' : 'Standing') })) };
  }
  command(h: Host, a: any): Reply {
    const r = this.room(h.room), p = this.game.players.get(String(a?.id)), mine = p?.room === h.room ? p : null;
    switch (a?.do) {
      case 'watch': { const n = String(a.room ?? '').toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 24); if (!n) return no('Which room?'); h.room = n; return yes(); }
      case 'zone': { const x = fin(a.x, -600, 545), z = fin(a.z, -200, 520), rad = fin(a.r, 5, 80), pow = fin(a.power, 2, 25); if (x === null || z === null || rad === null || pow === null || !onLand(x, z, 20)) return no('Pick a spot inside the city.'); if (r.zones.length >= 8) return no('Eight zones at most. Remove one first.'); r.zones.push({ id: this.zoneId++, x, z, r: rad, power: pow }); this.tell(h.room, `Danger near ${placeName(x, z)}. Your signal will not last there.`); this.save(h.room); return yes(); }
      case 'unzone': r.zones = r.zones.filter(z => z.id !== a.zone); this.save(h.room); return yes('Zone removed');
      case 'say': { const m = String(a.msg ?? '').replace(/\s+/g, ' ').trim().slice(0, 160); if (!m) return no('Write a message first.'); this.tell(h.room, m, true); return yes('Sent to everyone'); }
      case 'sky': r.sky = { hour: a.hour === null ? null : fin(a.hour, 0, 24), rain: a.rain === null ? null : fin(a.rain, 0, 1) }; this.save(h.room); return yes();
      case 'gather': { const at = a.x === undefined ? FINALE : { x: fin(a.x, -600, 545) ?? 0, z: fin(a.z, -200, 520) ?? 0 }; if (!onLand(at.x, at.z)) return no('Pick a spot inside the city.'); this.game.inRoom(h.room).forEach((q, i) => this.game.place(q, openGround(at.x + (i % 6) * 1.6 - 4, at.z + 4 + Math.floor(i / 6) * 1.6))); return yes('Everyone is on the way'); }
      case 'move': if (!mine) return no('That player has left.'); this.game.place(mine, onLand(Number(a.x), Number(a.z)) ? openGround(Number(a.x), Number(a.z)) : SPAWN); return yes(`${mine.row.name} moved`);
      case 'mute': if (!mine) return no('That player has left.'); mine.muted = !mine.muted; mine.send({ t: 'toast', msg: mine.muted ? 'The host has paused your chat.' : 'You can chat again.' }); return yes(`${mine.row.name}: chat ${mine.muted ? 'paused' : 'on'}`);
      case 'remove': if (!mine) return no('That player has left.'); this.blocked.set(mine.row.id, a.ban ? Infinity : this.game.now() + 5 * 60_000); mine.send({ t: 'kicked', why: a.ban ? 'The host removed you from this match.' : 'The host removed you from the match. You can come back in five minutes.' }); this.game.leave(mine); return yes(`${mine.row.name} ${a.ban ? 'is out for this match' : 'kicked for five minutes'}`);
      case 'crew': { if (!mine) return no('That player has left.'); if (!r.season.rules.crews) return no('This operation has no crews.'); const t = this.tally(mine); t.crew = t.crew ? 0 : 1; mine.send({ t: 'toast', msg: `You are now in the ${CREWS[t.crew].name}.` }); this.save(h.room); return yes(`${mine.row.name} is now in the ${CREWS[t.crew].name}`); }
      case 'restart': if (a.rules) this.setRules(a.rules); this.restart(h.room); return yes('New operation started');
    }
    return no('Unknown command.');
  }
}
