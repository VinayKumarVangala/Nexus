import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ARCHIVE, ARCHIVE_ENTRY, DROPS, LANDMARKS, NPCS, POIS, SPAWN, TICKETS, TRIAL_GATES, BOATS, ROCK, STADIUM, TRAIL, UPPAL, WATER, clampLand, groundY, inArchive, onLand, onWater } from '../shared/world.ts';
import { openGround, resolve, walkable } from '../client/src/layout.ts';
import { CELLS, FINALE, FRAGMENTS, PADS, STORM, TASKS } from '../shared/operation.ts';
import { route } from '../client/src/roads.ts';

const city = walkable(SPAWN, (x, z) => !inArchive(x) && onLand(x, z)), archive = walkable(ARCHIVE_ENTRY, (x, z) => Math.abs(x - ARCHIVE.x) < 20 && Math.abs(z) < 22);
const at = (p: { x: number; z: number }) => (inArchive(p.x) ? archive : city);

test('every place of interest can be walked to', () => { for (const [id, p] of Object.entries(POIS)) assert.ok(at(p)(p, p.r * 0.8), id); });
test('every ticket, address and race gate can be reached', () => {
  TICKETS.forEach(t => assert.ok(at(t)(t, 1.2), t.film)); DROPS.forEach(d => assert.ok(city(d, 1), d.name)); TRIAL_GATES.forEach((g, i) => assert.ok(city(g, 1), `gate ${i}`));
});
test('every character can be reached and is not standing inside something', () => { for (const n of NPCS) { assert.ok(city(n, 2), n.name); assert.equal(resolve({ x: n.x, z: n.z }, 0, 0.25), null, `${n.name} is stuck`); } });
test('every landmark can be photographed from open ground', () => { for (const l of Object.values(LANDMARKS)) assert.ok(city(l, l.max * 0.8), l.name); });
test('there is a road route between any two characters', () => { for (const a of NPCS) for (const b of NPCS) if (a !== b) { const p = route(a, b), l = p.slice(1).reduce((s, q, i) => s + Math.hypot(q.x - p[i].x, q.z - p[i].z), 0), straight = Math.hypot(a.x - b.x, a.z - b.z); assert.ok(p.length >= 4 && l < straight * 1.45 + 260, `${a.name} to ${b.name}: ${l} against ${straight}`); } });
test('every terminal, fragment, plate and power cell can be reached on foot', () => {
  for (const t of TASKS) assert.ok(city({ x: t.x + Math.sin(t.r) * 1.6, z: t.z + Math.cos(t.r) * 1.6 }, 1.2), t.title);
  for (const [n, l] of Object.entries({ fragment: FRAGMENTS, plate: PADS, cell: CELLS, end: [STORM, FINALE] })) l.forEach((q, i) => assert.ok(city(q, 1.6), `${n} ${i + 1}`));
});
test('wherever the host puts someone down, they can walk away from it', () => {
  for (let x = -480; x <= 540; x += 17) for (let z = -190; z <= 500; z += 17) if (onLand(x, z)) { const p = openGround(x, z); assert.ok(city(p, 0.5), `${x}, ${z} became ${p.x}, ${p.z}`); }
});
test('the whole Uppal trail and the stadium field can be reached, and nothing solid stands on the trail', () => {
  for (const p of TRAIL) { assert.ok(city(p, 0.6), `${p.x}, ${p.z}`); if (p.x > 181) assert.equal(resolve({ ...p }, groundY(p.x, p.z), 1.6, 1.4), null, `blocked at ${p.x}, ${p.z}`); }
  assert.ok(city(STADIUM, 1)); for (const s of [-1, 1]) for (let z = STADIUM.inner - 2; z < STADIUM.outer + 2; z++) assert.equal(resolve({ x: STADIUM.x, z: STADIUM.z + s * z }, 0, 1.6, 1.4), null, 'a car fits through the gate');
});
test('the hills are smooth enough to drive, and the city stays flat', () => {
  let top = 0; for (let x = UPPAL.x0 + 1; x < UPPAL.x1; x += 2) for (let z = UPPAL.z0 + 1; z < UPPAL.z1; z += 2) { const y = groundY(x, z); top = Math.max(top, y); assert.ok(y >= 0 && Math.hypot(groundY(x + 0.5, z) - y, groundY(x, z + 0.5) - y) < 0.5 * 0.85, `${x}, ${z}`); } assert.ok(top > 8, `highest ${top}`);
  for (let x = -510; x < 179; x += 7) for (let z = -178; z < 490; z += 7) assert.ok(groundY(x, z) <= 0); assert.equal(groundY(ARCHIVE.x, 0), 0);
});
test('every boat is tied up on open water, within reach of the promenade', () => { for (const b of BOATS) { assert.ok(onWater(b.x, b.z, 2) && Math.hypot(b.x - ROCK.x, b.z - ROCK.z) > ROCK.r + 5); const p = { x: b.x, z: b.z }; clampLand(p); assert.ok(Math.hypot(p.x - b.x, p.z - b.z) < 5 && city({ x: b.x, z: -186 }, 1)); } assert.ok(!onLand(0, WATER.z0)); });
