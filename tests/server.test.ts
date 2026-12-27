import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Game, ROOM_SIZE } from '../server/game.ts';
import { Store } from '../server/store.ts';
import { BOATS, DROPS, POIS, TICKETS, TRIAL_GATES, LEVERS } from '../shared/world.ts';
import { CATEGORIES, repeatPay, shiftWord, totalScore, GARAGE_PRICE, STYLES, nextStyle } from '../shared/rules.ts';

function setup() {
  let t = 1_800_000_000_000;
  const store = new Store(':memory:'), game = new Game(store, () => t);
  const add = (name: string) => { const sent: any[] = []; const p = game.join(store.create(name, '#aabbcc').row, 'test', m => sent.push(m)); return Object.assign(p, { sent }); };
  const put = (p: any, at: { x: number; z: number }) => { p.pose = { ...p.pose, x: at.x, z: at.z }; };
  return { store, game, add, put, tick: (ms: number) => { t += ms; } };
}

test('Case 007 can be finished using only what the player is shown', () => {
  for (let run = 0; run < 40; run++) {
    const { game, store, add, put, tick } = setup(), p = add('Asha');
    const view = () => game.profile(p).case;
    const go = (id: keyof typeof POIS, kind: string, a: object = {}) => { put(p, POIS[id]); tick(500); return game.act(p, kind, a); };
    assert.equal(view().scenes, undefined); assert.equal(view().pillar, undefined);
    for (const id of ['symbol', 'cable', 'poster', 'breakers'] as const) assert.ok(go(id, 'inspect', { id }).ok);
    const names = ['Exhaust Fan', 'Exchange Line', 'Booth Lights', 'Lamp House', 'Sound Rack'], rules = view().rules!;
    const order: string[] = [];
    while (order.length < 5) order.push(names.find(n => !order.includes(n) && rules.every(([a, needs]) => a !== n || order.includes(needs)))!);
    assert.equal(go('projector', 'reel').ok, false);
    assert.ok(go('breakers', 'power', { order: order.map(n => names.indexOf(n)) }).ok);
    assert.ok(go('projector', 'reel').ok);
    const v = view(), sorted = [...v.scenes!].sort((a, b) => a.cue - b.cue);
    const words = sorted.map((s, i) => shiftWord(s.cipher, -v.showTimes![i]));
    assert.ok(game.act(p, 'decode', { order: sorted.map(s => s.slot), words }).ok);
    const door = { splice: v.scenes!.map(s => s.cue).join(''), symbol: v.symbol, pillar: view().pillar };
    assert.equal(go('stepdoor', 'door', { ...door, pillar: door.pillar! + 1 }).ok, false);
    assert.ok(go('stepdoor', 'door', door).ok);
    put(p, LEVERS[0]); assert.equal(game.act(p, 'lever', { lever: 'A' }).state, 'armed');
    put(p, LEVERS[1]); tick(500); assert.equal(game.act(p, 'lever', { lever: 'B' }).state, 'early');
    assert.equal(go('vault', 'vault').ok, false);
    put(p, LEVERS[0]); game.act(p, 'lever', { lever: 'A' }); tick(5000);
    put(p, LEVERS[1]); assert.equal(game.act(p, 'lever', { lever: 'B' }).state, 'open');
    assert.ok(go('vault', 'vault').ok); assert.equal(go('vault', 'vault').ok, false);
    assert.equal(view().stage, 'done'); assert.ok(store.ledgerBalanced(p.row.id));
  }
});
test('rewards pay once and only up close', () => {
  const { game, add, put } = setup(), p = add('Ravi');
  assert.equal(game.act(p, 'ticket', { i: 0 }).ok, false);
  put(p, TICKETS[0]); assert.ok(game.act(p, 'ticket', { i: 0 }).ok);
  const t = p.row.tokens; assert.equal(game.act(p, 'ticket', { i: 0 }).ok, false); assert.equal(p.row.tokens, t);
  assert.equal(game.act(p, 'photo', { id: 'constructor' }).ok, false);
});
test('teleports are refused, normal driving is not', () => {
  const { game, add, tick } = setup(), p = add('Zoya'), pose = { ...p.pose };
  tick(66); assert.equal(game.move(p, { ...pose, x: 160, z: 160 }), false);
  assert.equal(game.move(p, { ...pose, x: NaN }), false);
  assert.equal(game.move(p, { ...pose, k: 'auto' }), false, 'does not own an auto');
  for (let i = 1; i <= 60; i++) { tick(66); assert.ok(game.move(p, { ...pose, x: pose.x + i * 2.4, k: 'car' })); }
});
test('garage sales pay the owner, and money always adds up', () => {
  const { game, store, add, put } = setup(), a = add('Owner'), b = add('Buyer');
  store.pay(a.row, GARAGE_PRICE, 'test'); store.pay(b.row, 5000, 'test');
  put(a, POIS.office); assert.ok(game.act(a, 'garage', { do: 'purchase' }).ok);
  put(b, POIS.office); assert.equal(game.act(b, 'garage', { do: 'purchase' }).ok, false);
  put(b, POIS.rafiq); assert.ok(game.act(b, 'buy', { what: 'vehicle', kind: 'auto' }).ok);
  assert.equal(game.act(b, 'buy', { what: 'vehicle', kind: 'auto' }).ok, false); assert.equal(game.act(b, 'buy', { what: 'vehicle', kind: 'bike' }).ok, false, 'everyone has a bike already');
  const before = a.row.tokens; assert.ok(game.act(a, 'garage', { do: 'collect' }).ok); assert.equal(a.row.tokens - before, 180);
  for (let i = 0; i < 3; i++) game.act(b, 'buy', { what: 'engine', kind: 'bike' });
  assert.equal(b.row.tokens, 5250 - 900 - 2500); assert.ok(game.act(b, 'buy', { what: 'grip', kind: 'bike' }).ok); assert.ok(game.act(b, 'buy', { what: 'grip', kind: 'bike' }).ok);
  assert.equal(game.act(b, 'buy', { what: 'grip', kind: 'bike' }).ok, false, 'cannot overspend');
  assert.ok(store.ledgerBalanced(a.row.id) && store.ledgerBalanced(b.row.id));
  assert.equal(a.row.raw.business, 5 + 3, 'one customer counts three times a day at most');
});
test('deliveries pay the driver and the passenger', () => {
  const { game, add, put, tick } = setup(), d = add('Driver'), r = add('Rider');
  put(d, POIS.depot); assert.ok(game.act(d, 'job', {}).ok);
  put(d, DROPS[d.job!.drop]); d.pose.k = 'car'; put(r, DROPS[d.job!.drop]); tick(100);
  assert.ok(game.move(r, { ...r.pose, on: d.row.id }));
  const had = r.row.tokens; assert.ok(game.act(d, 'deliver', {}).ok); assert.equal(r.row.tokens, had + 60); assert.equal(r.row.raw.collab, 1);
});
test('time trial needs every gate', () => {
  const { game, add, put, tick } = setup(), p = add('Racer'); p.pose.k = 'car';
  put(p, POIS.trial); assert.ok(game.act(p, 'trial', {}).ok);
  assert.equal(game.act(p, 'gate', {}).ok, false);
  let last: any; for (const g of TRIAL_GATES) { put(p, g); tick(5000); last = game.act(p, 'gate', {}); assert.ok(last.ok); }
  assert.equal(last.ms, 45_000); assert.match(last.msg, /Gold/); assert.equal(p.row.raw.competitive, 12);
});
test('rooms hold sixteen players, then overflow', () => {
  const { add } = setup(); const all = Array.from({ length: ROOM_SIZE + 1 }, (_, i) => add(`P${i}`));
  assert.equal(all[15].room, 'test'); assert.equal(all[16].room, 'test-2');
});
test('scoring: weights add to one, grinding one thing is limited', () => {
  assert.ok(Math.abs(Object.values(CATEGORIES).reduce((s, c) => s + c.weight, 0) - 1) < 1e-9);
  assert.ok(totalScore({ missions: 1e9 }) <= 20_000); assert.equal(repeatPay(0), 1); assert.equal(repeatPay(9), 0.1);
});

test('a call brings a random style, never the same one twice running', () => {
  for (const k of ['car', 'bike'] as const) { assert.equal(STYLES[k].length, 3); let last: number | undefined; const seen = new Set<number>(); for (let i = 0; i < 200; i++) { const s = nextStyle(k, last); assert.ok(STYLES[k][s]); assert.notEqual(s, last); seen.add(s); last = s; } assert.equal(seen.size, 3); }
  assert.equal(nextStyle('auto', 0), 0);
});
test('other players see the style, bad styles are ignored, and a two-seater takes one passenger', () => {
  const { game, add, tick } = setup(), d = add('Driver'), a = add('One'), b = add('Two'), at = { ...d.pose }; tick(100);
  assert.ok(game.move(d, { ...at, k: 'car', s: 2 })); assert.equal(d.pose.s, 2); assert.ok(game.move(a, { ...at, on: d.row.id })); assert.ok(game.move(b, { ...at, on: d.row.id })); assert.equal(a.pose.on, d.row.id); assert.equal(b.pose.on, '', 'no third seat');
  for (const s of [3, -1, 0.5, 'length', null, undefined]) { assert.ok(game.move(d, { ...at, k: 'bike', s })); assert.equal(d.pose.s, 0); }
});
test('progress saved before everyone had a bike gains one, once', () => {
  const { store, add } = setup(), p = add('Old'); p.row.vehicles = [{ kind: 'car', paint: 'chilli', engine: 2, grip: 0 }]; store.save(p.row);
  const r = store.byCode(p.row.code)!; assert.deepEqual(r.vehicles.map(v => v.kind), ['car', 'bike']); assert.equal(r.vehicles[0].engine, 2); store.save(r); assert.equal(store.byCode(p.row.code)!.vehicles.length, 2);
});

test('one player per boat, taken from its mooring, kept on the lake, and left at the shore', () => {
  const { game, add, tick } = setup(), a = add('Skipper'), b = add('Mate'), at = (x: number, z: number, more = {}) => ({ x, y: 0, z, r: 0, v: 0, k: 'boat', s: 3, on: '', ...more }), m = BOATS[3];
  for (const p of [a, b]) { p.pose = { ...p.pose, x: m.x, z: -186 }; p.sentTo = null; } tick(2000);
  assert.ok(game.move(a, at(m.x, m.z))); assert.equal(a.pose.k, 'boat'); assert.equal(a.pose.p, m.paint);
  assert.equal(game.move(b, at(m.x, m.z)), false, 'already taken'); b.sentTo = null; b.pose = { ...b.pose, x: m.x, z: -186 }; assert.equal(game.move(b, at(BOATS[8].x, BOATS[8].z, { s: 8 })), false, 'too far from that boat'); b.sentTo = null; b.pose = { ...b.pose, x: m.x, z: -186 };
  assert.equal(game.move(b, at(m.x, m.z, { s: 99 })), false); assert.equal(game.move(b, at(m.x, -230, { k: '', s: 0 })), false, 'nobody walks on water');
  tick(500); assert.ok(game.move(b, at(m.x, m.z, { k: '', s: 0, on: a.row.id }))); for (let z = -200; z > -400; z -= 20) { tick(500); assert.ok(game.move(a, at(m.x, z))); assert.ok(game.move(b, at(m.x, z, { k: '', s: 0, on: a.row.id })), `passenger at ${z}`); }
  assert.equal(game.move(a, at(m.x, -170)), false, 'boats stay on the lake'); a.sentTo = null;
  tick(100); assert.ok(game.move(b, at(m.x, -186, { k: '', s: 0 })), 'a stranded passenger gets ashore'); tick(100); assert.ok(game.move(a, at(m.x, -186, { k: '', s: 0 }))); tick(100); assert.ok(game.move(b, at(m.x, m.z)), 'free again');
  b.pose = { ...b.pose, ...POIS.rafiq }; assert.equal(game.act(b, 'buy', { what: 'vehicle', kind: 'boat' }).ok, false, 'boats are not for sale');
});
