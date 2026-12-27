import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ARCHIVE, ARCHIVE_ENTRY, DROPS, LANDMARKS, NPCS, POIS, SPAWN, TICKETS, TRIAL_GATES, onLand } from '../shared/world.ts';
import { openGround, resolve, walkable } from '../client/src/layout.ts';
import { CELLS, FINALE, FRAGMENTS, PADS, STORM, TASKS } from '../shared/operation.ts';
import { route } from '../client/src/roads.ts';

const city = walkable(SPAWN, (x, z) => x < 400 && onLand(x, z)), archive = walkable(ARCHIVE_ENTRY, (x, z) => Math.abs(x - ARCHIVE.x) < 20 && Math.abs(z) < 22);
const at = (p: { x: number; z: number }) => (p.x > 400 ? archive : city);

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
  for (let x = -480; x <= 190; x += 17) for (let z = -190; z <= 500; z += 17) if (onLand(x, z)) { const p = openGround(x, z); assert.ok(city(p, 0.5), `${x}, ${z} became ${p.x}, ${p.z}`); }
});
