// The road network as points and links, for the map's route line and for calling a vehicle.
import { BRIDGE, UPPAL_ROAD, ZONES } from '../../shared/world.ts';
import type { Vec2 } from '../../shared/world.ts';
export type Road = { x0: number; z0: number; x1: number; z1: number; w: number };
export const ROADS: Road[] = [];
for (const Z of ZONES) {
  const xs = Z.rx.map(r => r.c), zs = Z.rz.map(r => r.c), a = Math.min(...xs), b = Math.max(...xs), c = Math.min(...zs), d = Math.max(...zs);
  for (const r of Z.rx) if (!(Z.id === 'hitec' && r.c === -170)) ROADS.push({ x0: r.c, x1: r.c, z0: c, z1: d, w: r.w });
  for (const r of Z.rz) if (!(Z.id === 'old' && r.c === 170)) ROADS.push({ x0: a, x1: b, z0: r.c, z1: r.c, w: r.w });
}
ROADS.push({ x0: -280, x1: -170, z0: 0, z1: 0, w: BRIDGE.half * 2 }, { x0: UPPAL_ROAD.x0, x1: UPPAL_ROAD.x1, z0: UPPAL_ROAD.z, z1: UPPAL_ROAD.z, w: UPPAL_ROAD.w });

const key = (p: Vec2) => `${p.x},${p.z}`, nodes = new Map<string, Vec2>(), links = new Map<string, Set<string>>();
const on = (r: Road, p: Vec2) => p.x >= r.x0 && p.x <= r.x1 && p.z >= r.z0 && p.z <= r.z1;
for (const r of ROADS) {
  const pts: Vec2[] = [{ x: r.x0, z: r.z0 }, { x: r.x1, z: r.z1 }];
  for (const q of ROADS) if ((r.x0 === r.x1) !== (q.x0 === q.x1)) { const p = r.x0 === r.x1 ? { x: r.x0, z: q.z0 } : { x: q.x0, z: r.z0 }; if (on(r, p) && on(q, p)) pts.push(p); }
  pts.sort((a, b) => a.x - b.x || a.z - b.z);
  pts.forEach((p, i) => { nodes.set(key(p), p); if (!links.has(key(p))) links.set(key(p), new Set()); if (i && key(pts[i - 1]) !== key(p)) { links.get(key(p))!.add(key(pts[i - 1])); links.get(key(pts[i - 1]))!.add(key(p)); } });
}
/** Closest point on any road. */
export function nearestRoad(p: Vec2) {
  let best = { d: 1e9, x: 0, z: 0, road: ROADS[0] };
  for (const r of ROADS) { const x = Math.max(r.x0, Math.min(r.x1, p.x)), z = Math.max(r.z0, Math.min(r.z1, p.z)), d = Math.hypot(x - p.x, z - p.z); if (d < best.d) best = { d, x, z, road: r }; }
  return best;
}
/** Shortest way by road between two places. */
export function route(from: Vec2, to: Vec2): Vec2[] {
  const a = nearestRoad(from), b = nearestRoad(to), len = (p: Vec2, q: Vec2) => Math.hypot(p.x - q.x, p.z - q.z);
  if (a.road === b.road) return [from, { x: a.x, z: a.z }, { x: b.x, z: b.z }, to];
  const dist = new Map<string, number>(), prev = new Map<string, string>(), open = new Set<string>();
  for (const [k, n] of nodes) if (on(a.road, n)) { dist.set(k, len(a, n)); open.add(k); }
  let end = '', best = 1e9;
  while (open.size) {
    let k = '', d = 1e9; for (const o of open) if (dist.get(o)! < d) { d = dist.get(o)!; k = o; } open.delete(k); if (d >= best) break;
    const n = nodes.get(k)!; if (on(b.road, n) && d + len(n, b) < best) { best = d + len(n, b); end = k; }
    for (const m of links.get(k)!) { const nd = d + len(n, nodes.get(m)!); if (nd < (dist.get(m) ?? 1e9)) { dist.set(m, nd); prev.set(m, k); open.add(m); } }
  }
  const path: Vec2[] = []; for (let k: string | undefined = end; k; k = prev.get(k)) path.unshift(nodes.get(k)!);
  return [from, { x: a.x, z: a.z }, ...path, { x: b.x, z: b.z }, to];
}
