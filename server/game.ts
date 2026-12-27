// The referee. Clients ask; this file decides.
import { randomInt } from 'node:crypto';
import { ARCHIVE, ARCHIVE_ENTRY, BOATS, DROPS, GARAGE_ZONE, LANDMARKS, POIS, SPAWN, STEPWELL_DOOR, TICKETS, TRIAL_GATES, clampLand, dist, npc, onLand, onWater } from '../shared/world.ts';
import type { LandmarkId, PoiId, Vec2 } from '../shared/world.ts';
import { CASE_PAINT, CATEGORY_IDS, FOR_SALE, GARAGE_CUT, GARAGE_PRICE, MEDALS, PAINTS, REWARD, STYLES, TRADE_DAILY_PAIR_LIMIT, TUNE_PRICES, VEHICLES, categoryScore, levelOf, repeatPay, styleOf, totalScore } from '../shared/rules.ts';
import type { BoardRow, Category, Job, Peer, Pose, Profile, VehicleKind } from '../shared/rules.ts';
import { QUESTS, QUEST_KINDS, QUEST_REWARD, checkQuest, lookPearl, makeQuest } from '../shared/quests.ts';
import type { Quest, QuestKind } from '../shared/quests.ts';
import { EMOJIS, PHRASES } from '../shared/emotes.ts';
import { hintFor, tryDecode, tryDoor, tryLever, tryPower, viewCase } from './case007.ts';
import { Operation } from './operation.ts';
import type { Puzzle } from './terminals.ts';
import { Store } from './store.ts';
import type { Row } from './store.ts';

export const ROOM_SIZE = 16;
/** How long a player's place is kept after their connection drops. */
export const HOLD_MS = 45_000;
const TOP_SPEED = 75; // metres per second, above any vehicle, with room for lag
type Send = (msg: object) => void;
export type Player = {
  row: Row; room: string; send: Send; pose: Pose; movedAt: number; budget: number; job: Job | null; jobStart: number;
  trial: { gate: number; start: number } | null; chatAt: number; acts: number; actsAt: number; quest: Quest | null;
  signal: number; danger: boolean; carry: number; lockAt: number; seenAt: number; muted: boolean; sentTo: { x: number; z: number; again: number } | null; doing: string; part: Puzzle | null;
  session: string; away: number; pad: Send | null;
};
type Reply = { ok: boolean; msg?: string;[k: string]: unknown };
const no = (msg: string): Reply => ({ ok: false, msg });
const yes = (msg?: string, extra: object = {}): Reply => ({ ok: true, msg, ...extra });
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);

export class Game {
  players = new Map<string, Player>();
  store: Store;
  now: () => number;
  op: Operation;
  constructor(store: Store, now: () => number = Date.now) { this.store = store; this.now = now; this.op = new Operation(this); }

  /** Finds the asked-for room, or the next one with a free place. */
  roomFor(want: string): string {
    const base = want.toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 20) || 'city';
    for (let i = 1; ; i++) {
      const room = i === 1 ? base : `${base}-${i}`;
      if (this.inRoom(room).length < ROOM_SIZE) return room;
    }
  }
  inRoom(room: string) { return [...this.players.values()].filter(p => p.room === room); }

  join(row: Row, want: string, send: Send, session = ''): Player {
    const twin = this.players.get(row.id);
    if (twin && session && twin.session === session) { // the same browser window coming back
      if (twin.away) this.op.log(twin.room, `${row.name} is back`); twin.send = send; twin.away = 0; twin.seenAt = this.now(); this.op.changed(twin.room); return twin;
    }
    if (twin) { twin.send({ t: 'kicked' }); this.leave(twin); }
    const p: Player = {
      row, room: this.roomFor(want), send, movedAt: this.now(), budget: 40, job: null, jobStart: 0, trial: null, chatAt: 0, acts: 0, actsAt: 0, quest: null,
      signal: 100, danger: false, carry: -1, lockAt: 0, seenAt: this.now(), muted: twin?.muted ?? false, sentTo: null, doing: '', part: null, session, away: 0, pad: null,
      pose: { ...SPAWN, y: 0, r: 0, v: 0, k: '', s: 0, p: 'cream', on: '' },
    };
    this.players.set(row.id, p);
    const week = Math.floor(this.now() / (7 * 86_400_000));
    if (this.store.once(row.id, `week:${week}`)) { this.store.score(row, 'weekly', 1); this.store.save(row); }
    this.op.joined(p);
    return p;
  }
  /** The connection broke. Their place is kept for a while in case they come back. */
  drop(p: Player, send: Send) {
    if (this.players.get(p.row.id) !== p || p.send !== send) return; // already replaced by a newer connection
    p.away = this.now(); p.send = () => {}; p.pose = { ...p.pose, v: 0 }; this.op.log(p.room, `${p.row.name} lost the connection`, true); this.op.changed(p.room);
  }
  leave(p: Player) {
    p.pad?.({ t: 'padoff' }); p.pad = null; if (this.players.get(p.row.id) !== p) return; this.players.delete(p.row.id); this.op.left(p); }

  saveAll() { for (const p of this.players.values()) this.store.save(p.row); this.op.saveAll(); }

  profile(p: Player): Profile {
    const { row } = p, g = this.store.garage();
    return {
      id: row.id, code: row.code, name: row.name, coat: row.coat, tokens: row.tokens, xp: row.xp, vehicles: row.vehicles, paints: row.paints, items: row.items,
      tickets: row.tickets, photos: row.photos, raw: row.raw, case: viewCase(row.case), job: p.job, bestTrial: row.bestTrial, quests: row.quests ?? {},
      garage: { owner: g.name, mine: g.owner === row.id, till: g.owner === row.id ? g.till : 0 },
    };
  }
  sync(p: Player) { p.send({ t: 'profile', profile: this.profile(p) }); }
  peers(room: string): Peer[] { return this.inRoom(room).map(p => ({ id: p.row.id, name: p.row.name, coat: p.row.coat, pose: p.pose })); }

  /** Accepts a position if the player could really have got there. */
  move(p: Player, raw: any): boolean {
    const x = num(raw?.x), y = num(raw?.y), z = num(raw?.z), r = num(raw?.r), v = num(raw?.v);
    if (x === null || y === null || z === null || r === null || v === null) return false;
    const now = this.now(), k = raw.k as VehicleKind | '';
    const vehicle = k ? p.row.vehicles.find(q => q.kind === k) : null;
    const boat = k === 'boat';
    if (boat) { // free to take, one player each, from where it is tied up
      if (!STYLES.boat[raw.s] || !onWater(x, z, 3)) return false;
      const mine = p.pose.k === 'boat' && p.pose.s === raw.s;
      if (!mine && (dist(p.pose, BOATS[raw.s]) > 14 || this.inRoom(p.room).some(q => q !== p && q.pose.k === 'boat' && q.pose.s === raw.s))) { this.place(p, { x: BOATS[raw.s].x, z: -184 }); return false; }
    } else if (k && !vehicle) return false;
    // After the server moves someone, positions sent before they noticed are ignored.
    if (p.sentTo) {
      if (dist(p.sentTo, { x, z }) > 8) { if (now > p.sentTo.again) { p.sentTo.again = now + 1500; p.send({ t: 'place', x: p.sentTo.x, z: p.sentTo.z }); } return false; }
      p.sentTo = null;
    }
    let on = '';
    if (typeof raw.on === 'string' && raw.on) {
      const driver = this.players.get(raw.on);
      if (driver && driver.room === p.room && driver.pose.k && dist(driver.pose, { x, z }) < 14 && this.riders(driver, p).length < styleOf(driver.pose.k, driver.pose.s).seats - 1) on = raw.on;
    }
    const afloat = boat || (!!on && this.players.get(on)!.pose.k === 'boat' && onWater(x, z, 8));
    if (!afloat && onWater(p.pose.x, p.pose.z, 3)) clampLand(p.pose); // stepping ashore starts from the promenade
    // Distance is a budget that refills over time, so lag spikes pass and teleports do not.
    p.budget = Math.min(120, p.budget + ((now - p.movedAt) / 1000) * TOP_SPEED);
    p.movedAt = now;
    const step = Math.hypot(x - p.pose.x, z - p.pose.z);
    if (step > p.budget || !(afloat || onLand(x, z, 3))) { p.send({ t: 'place', x: p.pose.x, z: p.pose.z }); return false; }
    p.budget -= step;
    if (step > 0.02 || Math.abs(r - p.pose.r) > 0.01) p.seenAt = now;
    p.pose = { x, y, z, r, v, k: k || '', s: k && Number.isInteger(raw.s) && STYLES[k][raw.s] ? raw.s : 0, p: boat ? BOATS[raw.s].paint : vehicle?.paint ?? 'cream', on };
    return true;
  }
  riders(driver: Player, except?: Player) { return this.inRoom(driver.room).filter(q => q !== except && q.pose.on === driver.row.id); }
  place(p: Player, at: Vec2) {
    p.pose = { ...p.pose, x: at.x, z: at.z, k: '', on: '' }; p.budget = 40; p.sentTo = { x: at.x, z: at.z, again: this.now() + 1500 };
    p.send({ t: 'place', x: at.x, z: at.z });
  }

  near(p: Player, at: Vec2, r: number) { return dist(p.pose, at) <= r + 3; } // 3 m of grace for lag
  at(p: Player, id: PoiId) { return this.near(p, POIS[id], POIS[id].r); }

  private grant(p: Player, what: { t: number; xp: number }, reason: string, scale = 1) {
    const t = Math.round(what.t * scale), xp = Math.round(what.xp * scale);
    this.store.pay(p.row, t, reason);
    p.row.xp += xp;
    return `+${t} tokens, +${xp} XP`;
  }

  act(p: Player, kind: string, a: any = {}): Reply {
    const now = this.now();
    if (now - p.actsAt > 10_000) { p.acts = 0; p.actsAt = now; }
    if (++p.acts > 60) return no('Slow down a little.');
    p.seenAt = now;
    let reply: Reply;
    const before = structuredClone(p.row);
    try { reply = this.store.tx(() => { const r = this.run(p, kind, a ?? {}); this.store.save(p.row); return r; }); }
    catch (e) { p.row = before; console.error(kind, e); return no('That did not work. Try again.'); }
    this.sync(p);
    return reply;
  }

  private run(p: Player, kind: string, a: any): Reply {
    const { row, } = p, c = row.case, now = this.now();
    if (kind.startsWith('op:')) return this.op.act(p, kind.slice(3), a);
    switch (kind) {
      case 'inspect': {
        const id = a.id as PoiId;
        if (!['symbol', 'cable', 'poster', 'breakers'].includes(id) || !this.at(p, id)) return no('Too far away.');
        const fresh = !c.seen.includes(id);
        if (fresh) { c.seen.push(id); this.store.score(row, 'mystery', 4); row.xp += 40; }
        return yes(fresh ? 'Added to your case board' : undefined);
      }
      case 'power':
        if (!this.at(p, 'breakers')) return no('Too far away.');
        if (!tryPower(c, a.order)) return no('Everything trips. The panel goes dark again.');
        this.store.score(row, 'mystery', 15); row.xp += 200;
        return yes('The hall lights stutter on. A motor starts turning behind the wall.');
      case 'reel':
        if (!this.at(p, 'projector')) return no('Too far away.');
        if (c.stage === 'entry') return no('No power. The machine is cold.');
        if (c.stage !== 'reel') return no('You already have the reel.');
        c.stage = 'decode'; row.items.push('The Missing Reel'); this.store.score(row, 'mystery', 10); row.xp += 200;
        return yes('You have the missing reel');
      case 'decode':
        if (!tryDecode(c, a.order, a.words)) return no('The projector shows only noise. Something is out of order.');
        this.store.score(row, 'mystery', 25); row.xp += 300;
        return yes('The picture settles.');
      case 'door':
        if (!this.at(p, 'stepdoor')) return no('Too far away.');
        if (c.stage === 'archive' || c.stage === 'done') { this.place(p, ARCHIVE_ENTRY); return yes(); }
        if (!tryDoor(c, a.splice, a.symbol, a.pillar)) return no('The door does not move.');
        this.store.score(row, 'mystery', 25); row.xp += 300; this.place(p, ARCHIVE_ENTRY);
        return yes('Stone slides behind stone.');
      case 'exit':
        if (dist(p.pose, ARCHIVE) > 40) return no('Too far away.');
        this.place(p, { x: STEPWELL_DOOR.x, z: STEPWELL_DOOR.z + 4 });
        return yes();
      case 'lever': {
        const id = a.lever === 'A' ? 'leverA' : 'leverB';
        if (!this.at(p, id)) return no('Too far away.');
        if (c.stage !== 'archive' || c.seen.includes('vault')) return no('The lever is already locked down.');
        const r = tryLever(c, a.lever === 'A' ? 'A' : 'B', now);
        return { ok: r === 'armed' || r === 'open', state: r, msg: {
          armed: 'A light starts across the floor.', open: 'Both locks release. The vault is open.',
          early: 'Too soon. The two circuits collide and reset.', late: 'Too late. The charge has gone.', dead: 'Nothing. There is no current here yet.' }[r] };
      }
      case 'vault': {
        if (!this.at(p, 'vault')) return no('Too far away.');
        if (!c.seen.includes('vault')) return no('Sealed. Two lines of light run from it to the levers.');
        if (!this.store.once(row.id, 'case007')) return no('The vault is empty now.');
        c.stage = 'done';
        row.items.push('Resonance Shard', 'Photograph: Observatory, 1987'); row.paints.push(CASE_PAINT.id);
        this.store.score(row, 'mystery', Math.max(40, 100 - c.hints * 8));
        return yes(`Case 007 closed. ${this.grant(p, REWARD.case007, 'case007')}`, { closed: true });
      }
      case 'hint': {
        const level = Math.max(0, Math.min(2, num(a.level) ?? 0)), key = `hint:${c.stage}:${level}`;
        if (c.stage !== 'done' && !c.seen.includes(key)) { c.seen.push(key); c.hints++; }
        return yes(undefined, { hint: hintFor(c, level) });
      }
      case 'ticket': {
        const i = num(a.i) ?? -1, t = TICKETS[i];
        if (!t || !this.near(p, t, 2.5)) return no('Too far away.');
        if (!this.store.once(row.id, `ticket:${i}`)) return no('You already have this one.');
        row.tickets.push(i); this.store.score(row, 'discovery', 2);
        let msg = `${t.film}. ${this.grant(p, REWARD.ticket, 'ticket')}`;
        if (row.tickets.length === TICKETS.length) { row.items.push('Complete Ticket Album'); this.store.score(row, 'discovery', 10); this.store.pay(row, 1000, 'album'); msg += ' Album complete: +1000 tokens'; }
        return yes(msg);
      }
      case 'photo': {
        const l = LANDMARKS[a.id as LandmarkId];
        if (!Object.hasOwn(LANDMARKS, String(a.id)) || !this.near(p, l, l.max)) return no('Too far away.');
        if (!this.store.once(row.id, `photo:${a.id}`)) return yes(`${l.name}, again.`);
        row.photos.push(a.id); this.store.score(row, 'discovery', 3);
        return yes(`${l.name}. ${this.grant(p, REWARD.photo, 'photo')}`);
      }
      case 'job': {
        if (!this.at(p, 'depot')) return no('Too far away.');
        if (p.job && p.job.endsAt > now) return no('Finish the parcel you have first.');
        const far = DROPS.map((_, i) => i).filter(i => dist(DROPS[i], POIS.depot) > 60), drop = far[randomInt(far.length)];
        const d = dist(DROPS[drop], POIS.depot);
        p.job = { drop, pay: Math.round(REWARD.delivery.t + d * 0.6), endsAt: now + 30_000 + d * 260 }; p.jobStart = now;
        return yes(`Parcel for ${DROPS[drop].name}`);
      }
      case 'deliver': {
        const job = p.job;
        if (!job || !this.near(p, DROPS[job.drop], 6)) return no('This is not the address.');
        p.job = null;
        const late = now > job.endsAt, scale = repeatPay(Math.floor(this.store.countToday(row.id, 'delivery') / 3)) * (late ? 0.4 : 1);
        this.store.score(row, 'missions', 2 * scale);
        const riders = p.pose.k ? this.riders(p) : [];
        for (const q of riders) { // passengers who came along are paid as crew
          const share = repeatPay(Math.floor(this.store.countToday(q.row.id, 'crew') / 3));
          this.store.pay(q.row, 60 * share, 'crew', row.id); q.row.xp += Math.round(50 * share); this.store.score(q.row, 'collab', share); this.store.save(q.row);
          q.send({ t: 'toast', msg: `Delivered together with ${row.name}. +${Math.round(60 * share)} tokens` }); this.sync(q);
        }
        if (riders.length) this.store.score(row, 'collab', scale);
        return yes(`${late ? 'Delivered late' : 'Delivered'}. ${this.grant(p, { t: job.pay, xp: REWARD.delivery.xp }, 'delivery', scale)}`);
      }
      case 'quest': {
        const kind = a.kind as QuestKind;
        if (!Object.hasOwn(QUESTS, String(kind)) || !this.near(p, npc(QUESTS[kind].npc), 5)) return no('Too far away.');
        const done = row.quests?.[kind] ?? 0, level = Math.max(0, Math.min(num(a.level) ?? done, done, 2));
        p.quest = makeQuest(kind, Math.floor(level), () => randomInt(2 ** 32) / 2 ** 32);
        return yes(undefined, { level: p.quest.level, view: p.quest.view });
      }
      case 'look': {
        const says = p.quest && lookPearl(p.quest, a.i);
        return says ? yes(undefined, { says, view: p.quest!.view }) : no('No more weighing.');
      }
      case 'solve': {
        const q = p.quest;
        if (!q || !this.near(p, npc(QUESTS[q.view.kind].npc), 8)) return no('Too far away.');
        const wrong = checkQuest(q, a);
        if (wrong) { if (q.view.kind === 'pearls') p.quest = null; return no(wrong); }
        const kind = q.view.kind, first = (row.quests?.[kind] ?? 0) <= q.level, helped = this.op.side(p, kind, q.level), team = helped ? `. +${helped} contribution` : ''; p.quest = null;
        if (!first) return yes(`Well done, again. ${this.grant(p, QUEST_REWARD[q.level], 'quest', 0.4 * repeatPay(Math.floor(this.store.countToday(row.id, `quest:${kind}`) / 2)))}${team}`, { level: q.level });
        row.quests = { ...row.quests, [kind]: q.level + 1 }; this.store.score(row, 'missions', 1 + q.level * 2); this.store.score(row, 'mystery', q.level * 3);
        let msg = `${QUESTS[kind].title}: ${QUESTS[kind].levels[q.level]}. ${this.grant(p, QUEST_REWARD[q.level], `quest:${kind}`)}${team}`;
        if (q.level === 2) {
          row.items.push(`Directorate memo ${QUEST_KINDS.indexOf(kind) + 1}`);
          if (QUEST_KINDS.every(k => row.quests![k] === 3)) { row.items.push('The Ninth Key'); this.store.pay(row, 3000, 'quest:all'); this.store.score(row, 'mystery', 60); msg += ' All eight memos found: The Ninth Key, +3000 tokens'; }
        }
        return yes(msg, { level: q.level, first: true, memo: q.level === 2 ? QUESTS[kind].memo : undefined });
      }
      case 'dropjob': p.job = null; return yes('Parcel returned');
      case 'trial':
        if (!this.at(p, 'trial') || !p.pose.k) return no('Bring a vehicle to the start line.');
        p.trial = { gate: 0, start: now };
        return yes(undefined, { gate: 0 });
      case 'gate': {
        if (!p.trial || !p.pose.k) return no('No race running.');
        if (!this.near(p, TRIAL_GATES[p.trial.gate], 14)) return no('Missed the gate.');
        if (++p.trial.gate < TRIAL_GATES.length) return yes(undefined, { gate: p.trial.gate });
        const ms = now - p.trial.start; p.trial = null;
        const medal = ms <= MEDALS.gold ? 3 : ms <= MEDALS.silver ? 2 : ms <= MEDALS.bronze ? 1 : 0;
        const better = row.bestTrial === null || ms < row.bestTrial;
        if (better) row.bestTrial = ms;
        for (let m = 1; m <= medal; m++) if (this.store.once(row.id, `medal:${m}`)) this.store.score(row, 'competitive', 2 * m);
        const scale = (0.4 + medal * 0.2) * repeatPay(Math.floor(this.store.countToday(row.id, 'trial') / 2));
        return yes(`${['Finished', 'Bronze', 'Silver', 'Gold'][medal]}${better ? ', new best' : ''}. ${this.grant(p, REWARD.trial, 'trial', scale)}`, { ms, done: true });
      }
      case 'endtrial': p.trial = null; return yes();
      case 'buy': return this.buy(p, a);
      case 'garage': return this.garage(p, a);
    }
    return no('Unknown action.');
  }

  private inGarage(p: Player) { const g = GARAGE_ZONE, { x, z } = p.pose; return x > g.x0 - 3 && x < g.x1 + 3 && z > g.z0 - 3 && z < g.z1 + 3; }
  private buy(p: Player, a: any): Reply {
    const { row } = p;
    if (!this.inGarage(p)) return no('Come to the garage for that.');
    const v = row.vehicles.find(q => q.kind === a.kind);
    let price = 0, apply: () => void, label = '';
    if (a.what === 'vehicle') {
      if (!FOR_SALE.includes(a.kind) || v) return no('You already own that.');
      const kind = a.kind as VehicleKind;
      price = VEHICLES[kind].price; label = VEHICLES[kind].name;
      apply = () => row.vehicles.push({ kind, paint: kind === 'auto' ? 'marigold' : 'cream', engine: 0, grip: 0 });
      if (kind === 'auto') { const old = apply; apply = () => { old(); if (!row.paints.includes('marigold')) row.paints.push('marigold'); }; }
    } else if (a.what === 'paint') {
      const paint = PAINTS.find(q => q.id === a.paint), owned = row.paints.includes(a.paint);
      if (!v || (!paint && !owned)) return no('That is not for sale.');
      if (v.paint === a.paint) return no('It is already that colour.');
      price = owned ? 0 : paint!.price; label = 'New paint';
      apply = () => { v.paint = a.paint; if (!owned) row.paints.push(a.paint); };
    } else if (a.what === 'engine' || a.what === 'grip') {
      const part = a.what as 'engine' | 'grip';
      if (!v || v[part] >= TUNE_PRICES.length) return no('Nothing left to improve.');
      price = TUNE_PRICES[v[part]]; label = part === 'engine' ? 'Engine tuned' : 'Better tyres';
      apply = () => { v[part]++; };
    } else return no('That is not for sale.');
    const g = this.store.garage();
    if (price && !this.store.pay(row, -price, `garage:${a.what}`, g.owner)) return no(`You need ${price - row.tokens} more tokens.`);
    apply();
    if (price && g.owner && g.owner !== row.id) {
      this.store.db.prepare('UPDATE garage SET till = till + ?').run(Math.round(price * GARAGE_CUT));
      // Trading back and forth with one friend stops counting after a few times.
      if (this.store.countToday(g.owner, `customer:${row.id}`) < TRADE_DAILY_PAIR_LIMIT) {
        const owner = this.players.get(g.owner);
        if (owner) { this.store.score(owner.row, 'business', 1); this.store.save(owner.row); this.sync(owner); owner.send({ t: 'toast', msg: `${row.name} paid at your garage. +${Math.round(price * GARAGE_CUT)} in the till` }); }
        else { const o = this.store.all().find(q => q.id === g.owner); if (o) { this.store.score(o, 'business', 1); this.store.save(o); } }
      }
    }
    return yes(`${label}${price ? `, ${price} tokens` : ''}`);
  }
  private garage(p: Player, a: any): Reply {
    const g = this.store.garage(), { row } = p;
    if (!this.at(p, 'office')) return no('Too far away.');
    if (a.do === 'collect') {
      if (g.owner !== row.id || !g.till) return no('The till is empty.');
      this.store.db.prepare('UPDATE garage SET till = 0').run(); this.store.pay(row, g.till, 'garage:till');
      return yes(`Collected ${g.till} tokens`);
    }
    if (a.do === 'purchase') {
      if (g.owner) return no(g.owner === row.id ? 'It is already yours.' : `${g.name} owns this garage.`);
      if (!this.store.pay(row, -GARAGE_PRICE, 'garage:purchase')) return no(`You need ${GARAGE_PRICE - row.tokens} more tokens.`);
      this.store.db.prepare('UPDATE garage SET owner = ?').run(row.id); this.store.score(row, 'business', 5);
      return yes('The garage is yours', { bought: true });
    }
    return no('Unknown action.');
  }

  chat(p: Player, text: unknown) {
    const now = this.now(), msg = String(text ?? '').replace(/\s+/g, ' ').trim().slice(0, 140);
    if (!msg || now - p.chatAt < 700) return;
    p.seenAt = now;
    if (p.muted) return p.send({ t: 'toast', msg: 'The host has paused your chat.' });
    p.chatAt = now;
    for (const q of this.inRoom(p.room)) q.send({ t: 'chat', from: p.row.name, id: p.row.id, msg });
    this.op.log(p.room, `${p.row.name}: ${msg}`);
  }
  emote(p: Player, e: unknown) {
    const now = this.now();
    if (now - p.chatAt < 700 || !(EMOJIS.includes(String(e)) || PHRASES.includes(String(e))) || p.muted) return;
    p.seenAt = now;
    p.chatAt = now;
    for (const q of this.inRoom(p.room)) q.send({ t: 'emote', from: p.row.name, id: p.row.id, e });
  }
  board(p: Player, by: Category | 'total'): BoardRow[] {
    const cat = CATEGORY_IDS.includes(by as Category) ? (by as Category) : null;
    return this.store.all().map(r => {
      const parts = Object.fromEntries(CATEGORY_IDS.map(c => [c, categoryScore(c, r.raw[c] ?? 0)])) as Record<Category, number>;
      return { name: r.name, level: levelOf(r.xp), score: cat ? parts[cat] : totalScore(r.raw), you: r.id === p.row.id, parts };
    }).sort((x, y) => y.score - x.score).slice(0, 50);
  }
}
