// Where everything solid stands. Pure numbers, so tests can check that every place can be reached.
import { FINALE, TASKS } from '../../shared/operation.ts';
import { ARCHIVE, CAFE, CLOCK, GARAGE, LAKES, LANDMARKS, PILLARS, SIDEWALK, STADIUM, STEPWELL, TANK, THEATRE, THEATRE_PARTITION, ZONES, SPAWN, UPPAL, inArchive, onLand, groundY, rough, trailDist } from '../../shared/world.ts';
import type { Rect } from '../../shared/world.ts';

export type Solid = Rect & { y0: number; y1: number };
export type Building = Solid & { style: number; tint: number; faces: boolean[]; seed: number; zone: string };
export type Slab = Solid & { mat: 'plaster' | 'dark' | 'stone' | 'metal' | 'wood' | 'seat' | 'none' };

export function rng(seed: number) {
  return () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const spans = (roads: { c: number; w: number }[]) => roads.slice(1).map((r, i) => [roads[i].c + roads[i].w / 2, r.c - r.w / 2]);
export type Block = Rect & { zone: string };
export const BLOCKS: Block[] = ZONES.flatMap(q => spans(q.rz).flatMap(([z0, z1]) => spans(q.rx).map(([x0, x1]) => ({ x0, x1, z0, z1, zone: q.id }))));

/** Boulders and trees of Uppal, kept clear of the road, the trail and the stadium. */
const scatter = (seed: number, n: number, gap: number, size: () => number, taken: { x: number; z: number; r: number }[]) => {
  const q = rng(seed), out: { x: number; z: number; r: number }[] = [];
  for (let i = 0; i < n * 6 && out.length < n; i++) { const p = { x: UPPAL.x0 + 22 + q() * (UPPAL.x1 - UPPAL.x0 - 30), z: UPPAL.z0 + 8 + q() * (UPPAL.z1 - UPPAL.z0 - 16), r: size() }; if (rough(p.x, p.z) === 2 && trailDist(p.x, p.z) > gap + p.r && Math.hypot(p.x - 336, p.z - 51) > 10 && [...taken, ...out].every(o => Math.hypot(o.x - p.x, o.z - p.z) > o.r + p.r + 2.6)) out.push(p); }
  return out;
};
const rs = rng(31); export const ROCKS = scatter(8, 70, 6, () => 0.8 + rs() ** 2 * 2.6, []), TREES = scatter(9, 90, 6, () => 0.3, ROCKS);

function build() {
  const r = rng(1987), buildings: Building[] = [], slabs: Slab[] = []; let zone = 'metro';
  const fill = (x0: number, x1: number, z0: number, z1: number, lo: number, hi: number) => {
    const nx = Math.max(1, Math.round((x1 - x0) / 17)), nz = Math.max(1, Math.round((z1 - z0) / 18)), dx = (x1 - x0) / nx, dz = (z1 - z0) / nz;
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
      const edge = i === 0 || j === 0 || i === nx - 1 || j === nz - 1;
      const h = Math.round((lo + (hi - lo) * r() ** 1.6 * (edge ? 1 : 1.25)) / 3.5) * 3.5 + 0.8, gap = () => (r() < 0.3 ? 0.7 : 0.05);
      buildings.push({ x0: x0 + i * dx + (i ? gap() : 0), x1: x0 + (i + 1) * dx - (i < nx - 1 ? gap() : 0), z0: z0 + j * dz + (j ? gap() : 0), z1: z0 + (j + 1) * dz - (j < nz - 1 ? gap() : 0),
        y0: 0, y1: Math.max(4.3, h), style: zone === 'hitec' ? (r() < 0.8 ? 3 : 2) : Math.floor(r() * (zone === 'old' ? 2 : 3)), tint: Math.floor(r() * 8), faces: [], seed: Math.floor(r() * 1e6), zone });
    }
  };
  const S = SIDEWALK;
  fill(-159, -94, -159, -145, 7, 14);           // north of the stepwell park
  fill(-76, -13, -159, -112, 7, 16);            // behind Clock Square
  fill(13, 76, -159, -69, 10, 42); fill(94, 159, -159, -69, 10, 36);
  fill(-159, -94, -51, -36, 4, 8); fill(-159, -94, 2, 51, 8, 26);
  fill(-76, -54, -51, 22, 8, 22); fill(-50, -13, -51, -29, 8, 20);
  fill(37, 76, -51, 6, 12, 34); fill(13, 34, -28, 5, 8, 18); fill(53, 76, 8, 51, 8, 24); fill(13, 50, 44, 51, 4, 8);
  fill(94, 159, -51, 51, 10, 40);
  for (const b of BLOCKS.slice(8, 12)) fill(b.x0 + S, b.x1 - S, b.z0 + S, b.z1 - S, 8, b.x0 > 0 ? 46 : 26);
  buildings.push({ ...CAFE, y0: 0, y1: 11.3, style: 1, tint: 3, faces: [], seed: 77, zone });

  const slab = (x0: number, x1: number, z0: number, z1: number, y0: number, y1: number, mat: Slab['mat']) => slabs.push({ x0, x1, z0, z1, y0, y1, mat });
  // Sri Vaikunta Talkies, a real hall you can walk through
  const T = THEATRE, P = THEATRE_PARTITION, H = 13;
  slab(T.x0, T.x0 + 0.5, T.z0, T.z1, 0, H, 'plaster'); slab(T.x1 - 0.5, T.x1, T.z0, T.z1, 0, H, 'plaster'); slab(T.x0, T.x1, T.z1 - 0.5, T.z1, 0, H, 'plaster');
  slab(T.x0, -20.4, T.z0, T.z0 + 0.5, 0, H, 'plaster'); slab(-17.6, T.x1, T.z0, T.z0 + 0.5, 0, H, 'plaster'); slab(-20.4, -17.6, T.z0, T.z0 + 0.5, 2.7, H, 'plaster');
  slab(P - 0.25, P + 0.25, T.z0, -3, 0, H, 'plaster'); slab(P - 0.25, P + 0.25, 3, T.z1, 0, H, 'plaster'); slab(P - 0.25, P + 0.25, -3, 3, 3.4, H, 'plaster');
  slab(T.x0, T.x1, T.z0, T.z1, H, H + 0.6, 'dark');
  for (let x = -45; x <= -33; x += 1.6) { slab(x, x + 0.7, -17, -2.2, 0, 0.95, 'seat'); slab(x, x + 0.7, 2.2, 17, 0, 0.95, 'seat'); }
  slab(-29, -28, 11.6, 13.2, 0, 1.5, 'metal'); slab(-16.6, -15.4, -9, -3, 0, 1.1, 'wood');
  // Rafiq's garage, open to the west
  const G = GARAGE;
  slab(G.x0, G.x1, G.z0, G.z0 + 0.5, 0, 6.5, 'plaster'); slab(G.x0, G.x1, G.z1 - 0.5, G.z1, 0, 6.5, 'plaster'); slab(G.x1 - 0.5, G.x1, G.z0, G.z1, 0, 6.5, 'plaster');
  slab(G.x0, G.x1, G.z0, G.z1, 6.5, 7, 'dark'); slab(G.x0, G.x0 + 0.6, 24.7, 25.3, 0, 6.5, 'metal'); slab(38, 47, G.z0 + 0.5, G.z0 + 1.6, 0, 1.1, 'metal'); slab(38, 46, 37.6, 39.4, 0, 1.1, 'wood');
  slab(23.2, 25, 39.2, 40, 0, 1.1, 'wood');
  slab(40.6, 41.4, 19.6, 20, 0, 3.4, 'none'); slab(40.6, 41.4, 24.9, 25.3, 0, 3.4, 'none'); slab(48.4, 49.5, 19.5, 22.9, 0, 1.2, 'none'); slab(T.x0 + 0.5, -45.6, -12, 12, 0, 0.7, 'none');
  // Landmarks
  slab(CLOCK.x - 3.5, CLOCK.x + 3.5, CLOCK.z - 3.5, CLOCK.z + 3.5, 0, CLOCK.h, 'none');
  for (const sx of [-5, 5]) for (const sz of [-5, 5]) slab(TANK.x + sx - 0.6, TANK.x + sx + 0.6, TANK.z + sz - 0.6, TANK.z + sz + 0.6, 0, 18, 'none');
  slab(STEPWELL.x - 2.6, STEPWELL.x + 2.6, STEPWELL.z - 6, STEPWELL.z - 4.6, -8, -3.6, 'none');
  for (const p of PILLARS) slab(p.x - 1.1, p.x + 1.1, p.z - 1.3, p.z + 1.3, 0, 9, 'none');
  // ---- HITEC City ----
  zone = 'hitec'; const [h00, h10, h20, , , h21, h02, h12, h22] = [2, 1, 0, 5, 4, 3, 8, 7, 6].map(i => BLOCKS[12 + i]);
  const full = (b: Rect, lo: number, hi: number) => fill(b.x0 + S, b.x1 - S, b.z0 + S, b.z1 - S, lo, hi);
  for (const b of [h00, h10, h20, h21, h02, h22]) full(b, 22, 78); void h12;
  for (const l of LAKES) slab(l.x0, l.x1, l.z0, l.z1, 0, 1.1, 'none');
  const strips = (cx: number, cz: number, y1: number, inside: (dx: number, dz: number) => boolean, R: number, s = 2) => { for (let z = -R; z < R; z += s) { let from: number | null = null; for (let x = -R; x <= R + s; x += s) { const on = x <= R && inside(x + s / 2, z + s / 2); if (on && from === null) from = x; if (!on && from !== null) { slab(cx + from, cx + x, cz + z, cz + z + s, 0, y1, 'none'); from = null; } } } };
  const cy = LANDMARKS.cyber; strips(cy.x, cy.z, 44, (x, z) => { const d = Math.hypot(x, z); return d > 14 && d < 28 && Math.abs(x) > 4.5 && Math.abs(z) > 4.5; }, 28); strips(cy.x, cy.z, 3, (x, z) => Math.hypot(x, z) < 5, 6);
  slab(-364, -310, 100, 130, 0, 28, 'none');
  // ---- Old City ----
  zone = 'old'; const o = BLOCKS.slice(21); for (const i of [0, 1, 2, 3, 5, 7]) full(o[i], 6, 17); fill(-61, -46, 279, 381, 6, 13); fill(46, 61, 279, 381, 6, 13);
  const cm = LANDMARKS.charminar; for (const a of [-1, 1]) for (const b of [-1, 1]) { const X = [cm.x + a * 4.3, cm.x + a * 11.6].sort((p, q) => p - q), Z = [cm.z + b * 4.3, cm.z + b * 11.6].sort((p, q) => p - q); slab(X[0], X[1], Z[0], Z[1], 0, 54, 'none'); } slab(cm.x - 10, cm.x + 10, cm.z - 10, cm.z + 10, 13, 28, 'none');
  for (const x of [-34, 34]) for (let z = 288; z < 378; z += 11) slab(x - 1.2, x + 1.2, z - 2, z + 2, 0, 1, 'wood');
  slab(82, 104, 408, 411, 0, 8, 'none'); slab(112, 158, 408, 411, 0, 8, 'none'); slab(82, 85, 408, 480, 0, 8, 'none'); slab(155, 158, 408, 480, 0, 8, 'none'); slab(82, 158, 477, 480, 0, 8, 'none'); slab(104, 112, 408, 411, 5.6, 11, 'none'); slab(100, 150, 432, 474, 0, 22, 'none');
  slab(-155, -83, 460, 476, 0, 11, 'none'); slab(-126, -112, 441, 454, 0, 0.6, 'none');
  for (const t of [...TASKS.filter(q => !q.team), { x: FINALE.x, z: FINALE.z }]) slab(t.x - 0.5, t.x + 0.5, t.z - 0.5, t.z + 0.5, 0, 2.1, 'none');
  slab(-17, -15, 315, 317, 0, 0.5, 'none');
  // ---- Uppal ----
  zone = 'uppal'; for (const q of ROCKS) slab(q.x - q.r * 0.85, q.x + q.r * 0.85, q.z - q.r * 0.85, q.z + q.r * 0.85, 0, groundY(q.x, q.z) + q.r * 0.9, 'none'); for (const t of TREES) slab(t.x - 0.25, t.x + 0.25, t.z - 0.25, t.z + 0.25, 0, groundY(t.x, t.z) + 3, 'none');
  strips(STADIUM.x, STADIUM.z, 11, (x, z) => { const d = Math.hypot(x, z); return d > STADIUM.inner && d < STADIUM.outer && Math.abs(x) > STADIUM.gate; }, 50, 1); for (const s of [-1, 1]) for (const x of [-6.4, 6.4]) slab(STADIUM.x + x - 0.45, STADIUM.x + x + 0.45, STADIUM.z + s * 49.6 - 0.45, STADIUM.z + s * 49.6 + 0.45, 0, 6.6, 'none'); for (const s of [-7, 7]) slab(332.8, 333.2, 60 + s - 0.2, 60 + s + 0.2, 0, 6, 'none');
  // Bazaar stalls
  for (let i = 0; i < 6; i++) for (const z of [31, 46]) slab(-70 + i * 9.2, -66 + i * 9.2, z - 1.2, z + 1.2, 0, 1, 'wood');
  // Cafe counter
  slab(16, 17, -44, -38, 0, 1.1, 'wood');
  // Archive under the city
  const A = ARCHIVE, hw = 16, hd = 18;
  slab(A.x - hw - 1, A.x - hw, A.z - hd, A.z + hd, 0, 8, 'stone'); slab(A.x + hw, A.x + hw + 1, A.z - hd, A.z + hd, 0, 8, 'stone');
  slab(A.x - hw, A.x + hw, A.z - hd - 1, A.z - hd, 0, 8, 'stone'); slab(A.x - hw, A.x + hw, A.z + hd, A.z + hd + 1, 0, 8, 'stone'); slab(A.x - hw, A.x + hw, A.z - hd, A.z + hd, 8, 8.5, 'dark');
  for (const x of [-7, 7]) for (const z of [-6, 1, 8]) slab(A.x + x - 0.8, A.x + x + 0.8, A.z + z - 0.8, A.z + z + 0.8, 0, 8, 'stone');
  for (const x of [-14.6, 13.4]) for (let z = -3; z < 16; z += 4) slab(A.x + x, A.x + x + 1.2, A.z + z, A.z + z + 3, 0, 3, 'metal');

  // A face matters only if there is open space in front of it
  const inside = (x: number, z: number) => buildings.some(b => x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1);
  for (const b of buildings) {
    const mx = (b.x0 + b.x1) / 2, mz = (b.z0 + b.z1) / 2;
    b.faces = [!inside(b.x1 + 2.2, mz), !inside(b.x0 - 2.2, mz), !inside(mx, b.z1 + 2.2), !inside(mx, b.z0 - 2.2)]; // +x -x +z -z
  }
  return { buildings, slabs };
}
export const { buildings, slabs } = build();
export const solids: Solid[] = [...buildings, ...slabs];

const CELL = 16, grid = new Map<string, Solid[]>();
for (const s of solids) for (let i = Math.floor(s.x0 / CELL); i <= Math.floor(s.x1 / CELL); i++) for (let j = Math.floor(s.z0 / CELL); j <= Math.floor(s.z1 / CELL); j++) {
  const k = `${i},${j}`; (grid.get(k) ?? grid.set(k, []).get(k)!).push(s);
}
const near = (x: number, z: number) => grid.get(`${Math.floor(x / CELL)},${Math.floor(z / CELL)}`) ?? [];

/** Pushes a circle out of anything solid. Returns the push direction, or null if nothing was touched. */
export function resolve(p: { x: number; z: number }, y: number, radius: number, height = 1.7): { nx: number; nz: number } | null {
  let hit: { nx: number; nz: number } | null = null;
  const seen = new Set<Solid>();
  for (const ox of [-radius, radius]) for (const oz of [-radius, radius]) for (const s of near(p.x + ox, p.z + oz)) seen.add(s);
  for (const s of seen) {
    if (y + height < s.y0 || y + 0.2 > s.y1) continue;
    const cx = Math.max(s.x0, Math.min(p.x, s.x1)), cz = Math.max(s.z0, Math.min(p.z, s.z1));
    let dx = p.x - cx, dz = p.z - cz, d = Math.hypot(dx, dz);
    if (d >= radius) continue;
    if (d > 1e-6) { dx /= d; dz /= d; p.x = cx + dx * radius; p.z = cz + dz * radius; }
    else { // centre is inside: leave through the closest side
      const o = [p.x - s.x0, s.x1 - p.x, p.z - s.z0, s.z1 - p.z], m = o.indexOf(Math.min(...o));
      dx = m === 0 ? -1 : m === 1 ? 1 : 0; dz = m === 2 ? -1 : m === 3 ? 1 : 0;
      if (dx) p.x = (dx < 0 ? s.x0 : s.x1) + dx * radius; else p.z = (dz < 0 ? s.z0 : s.z1) + dz * radius;
    }
    hit = { nx: dx, nz: dz };
  }
  return hit;
}
/** How far a ray travels before something solid stops it. Used to keep the camera out of walls. */
export function rayDistance(o: { x: number; y: number; z: number }, d: { x: number; y: number; z: number }, max: number): number {
  let best = max;
  const seen = new Set<Solid>();
  for (let t = 0; t <= max + 4; t += 4) for (const s of near(o.x + d.x * Math.min(t, max), o.z + d.z * Math.min(t, max))) seen.add(s);
  for (const s of seen) {
    let t0 = 0, t1 = best;
    for (const [a, b, lo, hi] of [[o.x, d.x, s.x0, s.x1], [o.y, d.y, s.y0, s.y1], [o.z, d.z, s.z0, s.z1]]) {
      if (Math.abs(b) < 1e-6) { if (a < lo || a > hi) { t0 = 1; t1 = 0; break; } continue; }
      const p = (lo - a) / b, q = (hi - a) / b;
      t0 = Math.max(t0, Math.min(p, q)); t1 = Math.min(t1, Math.max(p, q));
    }
    if (t0 <= t1 && t0 < best) best = t0;
  }
  return best;
}
/** Walks outward from a start point in half-metre steps, exactly as a player's body would fit. */
export function walkable(start: { x: number; z: number }, limit: (x: number, z: number) => boolean) {
  const S = 0.5, key = (i: number, j: number) => i * 10_000 + j, seen = new Set<number>(), i0 = Math.round(start.x / S), j0 = Math.round(start.z / S), q = [[i0, j0]];
  const free = (x: number, z: number) => { const p = { x, z }; return !resolve(p, groundY(x, z), 0.35); };
  seen.add(key(i0, j0));
  while (q.length) { const [i, j] = q.pop()!; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const m = i + a, n = j + b, x = m * S, z = n * S; if (seen.has(key(m, n)) || !limit(x, z) || !free(x, z)) continue; seen.add(key(m, n)); q.push([m, n]); } }
  return (p: { x: number; z: number }, r: number) => { for (let i = Math.floor((p.x - r) / S); i <= Math.ceil((p.x + r) / S); i++) for (let j = Math.floor((p.z - r) / S); j <= Math.ceil((p.z + r) / S); j++) if (seen.has(key(i, j)) && Math.hypot(i * S - p.x, j * S - p.z) <= r) return true; return false; };
}
let city: ReturnType<typeof walkable> | null = null;
/** The nearest spot a person can walk away from, used when the host puts someone down. */
export function openGround(x: number, z: number): { x: number; z: number } {
  city ??= walkable(SPAWN, (a, b) => !inArchive(a) && onLand(a, b));
  for (let r = 0; r < 90; r++) for (let i = 0, n = Math.max(1, r * 6); i < n; i++) { const p = { x: x + Math.cos((i / n) * 6.2832) * r, z: z + Math.sin((i / n) * 6.2832) * r }; if (city(p, 0.4)) return p; }
  return { x: SPAWN.x, z: SPAWN.z };
}
