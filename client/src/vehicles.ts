// The shapes of the three cars and three bikes a call can bring. Lengths are metres, +z is forward.
import * as THREE from 'three';

type Mat = THREE.Material; type V = [number, number, number];
export type Kit = {
  T: THREE.Group; paint: Mat; tail: Mat; front: Mat; chrome: Mat; dark: Mat; glass: Mat;
  mesh: (g: THREE.BufferGeometry, m: Mat, p: THREE.Object3D, x?: number, y?: number, z?: number) => THREE.Mesh;
  mat: (c: string, rough?: number, metal?: number) => Mat;
  wheel: (x: number, z: number, r: number, w: number, front: boolean) => void;
  /** A side outline of [z, y] points, or [z, y, z, y] curves, pulled out to a width. */
  profile: (pts: number[][], w: number, m: Mat, bevel?: number) => THREE.Mesh;
};
const tools = (k: Kit) => ({
  box: (w: number, h: number, d: number, m: Mat, x: number, y: number, z: number, rx = 0) => { const b = k.mesh(new THREE.BoxGeometry(w, h, d), m, k.T, x, y, z); b.rotation.x = rx; return b; },
  /** A round bar between two points. */
  rod: (a: V, b: V, r: number, m: Mat) => { const p = new THREE.Vector3(...a), q = new THREE.Vector3(...b), d = q.clone().sub(p), c = k.mesh(new THREE.CylinderGeometry(r, r, d.length(), 8), m, k.T); c.position.copy(p).addScaledVector(d, 0.5); c.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); return c; },
  lamp: (r: number, x: number, y: number, z: number) => { k.mesh(new THREE.CylinderGeometry(r * 1.25, r * 1.25, 0.08, 18), k.chrome, k.T, x, y, z - 0.045).rotation.x = Math.PI / 2; k.mesh(new THREE.CircleGeometry(r, 18), k.front, k.T, x, y, z); },
});
const seats = (...s: V[]) => s.map(a => new THREE.Vector3(...a));
/** The underside of a car, cut away around its wheels. */
const arches = (wheels: number[], a: number, top: number, low: number) => wheels.flatMap(z => [[z + a, low], [z + a, top, z, top], [z - a, top, z - a, low]]);

function offroadCar(k: Kit) {
  const { box, rod, lamp } = tools(k), { paint, dark, chrome, glass, tail, T } = k, W = [1.25, -1.25];
  k.profile([[-1.85, 0.55], [-1.87, 1.12], [0.72, 1.16], [1.74, 1.13, 1.86, 1.0], [1.88, 0.55], ...arches(W, 0.5, 0.92, 0.55)], 1.6, paint, 0.05);
  k.profile([[-1.72, 1.12], [-1.7, 1.86], [0.35, 1.86], [0.62, 1.12]], 1.46, glass, 0.03); k.profile([[-1.84, 1.84], [-1.84, 1.95], [0.4, 1.95], [0.48, 1.84]], 1.6, paint, 0.04);
  for (const x of [-0.75, 0.75]) { for (const z of [-1.75, -0.62]) box(0.07, 0.78, 0.13, paint, x, 1.48, z); box(0.07, 0.82, 0.09, paint, x, 1.48, 0.49, -0.35); for (const z of W) { const f = k.mesh(new THREE.TorusGeometry(0.5, 0.07, 6, 14, Math.PI), dark, T, x * 1.09, 0.5, z); f.rotation.y = Math.PI / 2; } box(0.14, 0.06, 1.45, dark, x * 1.12, 0.5, 0); rod([x, 2.03, -1.6], [x, 2.03, 0.2], 0.022, dark); lamp(0.12, x * 0.78, 0.92, 1.93); box(0.12, 0.2, 0.05, tail, x * 0.97, 0.95, -1.9); box(0.08, 0.16, 0.12, dark, x * 1.22, 1.28, 0.62); }
  for (const z of [-1.5, -0.7, 0.1]) rod([-0.75, 2.03, z], [0.75, 2.03, z], 0.018, dark); box(1.6, 0.18, 0.18, dark, 0, 0.6, 1.96); box(1.6, 0.16, 0.14, dark, 0, 0.6, -1.93); for (const x of [-0.32, 0.32]) rod([x, 0.62, 2.06], [x, 1.02, 2.04], 0.03, chrome); rod([-0.32, 1.02, 2.04], [0.32, 1.02, 2.04], 0.03, chrome);
  for (let i = 0; i < 6; i++) box(0.05, 0.24, 0.03, dark, -0.25 + i * 0.1, 0.92, 1.93); for (const x of [-0.42, -0.14, 0.14, 0.42]) lamp(0.07, x, 2.05, 0.42);
  k.mesh(new THREE.TorusGeometry(0.29, 0.12, 10, 22), k.mat('#121214', 0.9), T, 0, 1.12, -2.03); k.mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.14, 16), chrome, T, 0, 1.12, -2.03).rotation.x = Math.PI / 2;
  for (const z of [-0.85, 0.05]) box(1.25, 0.22, 0.48, k.mat('#3a3630'), 0, 0.88, z); for (const x of [-0.78, 0.78]) for (const z of W) k.wheel(x, z, 0.43, 0.28, z > 0);
  return seats([0.36, 0.48, -0.1], [-0.36, 0.48, -0.1], [0.36, 0.48, -0.98], [-0.36, 0.48, -0.98]);
}
function suv(k: Kit) {
  const { box, rod } = tools(k), { paint, dark, chrome, glass, tail, front } = k, W = [1.4, -1.38];
  k.profile([[-2.18, 0.42], [-2.3, 0.95, -2.2, 1.1], [0.95, 1.13], [1.9, 1.11, 2.14, 0.94], [2.28, 0.7, 2.2, 0.42], ...arches(W, 0.46, 0.86, 0.42)], 1.78, paint, 0.1);
  k.profile([[-2.08, 1.1], [-1.98, 1.6, -1.78, 1.7], [0.1, 1.73], [0.5, 1.6, 1.0, 1.1]], 1.5, glass, 0.08); k.profile([[-2.04, 1.66], [-1.98, 1.79, -1.7, 1.8], [0.02, 1.82], [0.24, 1.78, 0.36, 1.66]], 1.5, paint, 0.06);
  for (const x of [-0.72, 0.72]) { box(0.06, 0.62, 0.3, paint, x, 1.4, -1.82, 0.28); box(0.06, 0.6, 0.09, dark, x, 1.4, -0.52); box(0.06, 0.78, 0.07, paint, x, 1.38, 0.68, -0.83); rod([x * 0.95, 1.87, -1.6], [x * 0.95, 1.87, -0.05], 0.024, chrome); box(0.02, 0.03, 3.0, chrome, x * 1.245, 1.02, -0.4); box(0.42, 0.07, 0.05, front, x * 0.86, 0.97, 2.21); box(0.15, 0.36, 0.05, tail, x * 1.05, 0.92, -2.33); box(0.16, 0.13, 0.1, paint, x * 1.3, 1.2, 0.72); box(0.1, 0.05, 1.7, chrome, x * 1.2, 0.4, 0); }
  box(0.72, 0.34, 0.05, dark, 0, 0.76, 2.3); for (let i = 0; i < 4; i++) box(0.72, 0.025, 0.03, chrome, 0, 0.64 + i * 0.08, 2.33); box(1.55, 0.12, 0.1, dark, 0, 0.46, 2.3); box(1.55, 0.14, 0.1, dark, 0, 0.48, -2.29); box(1.1, 0.04, 0.04, tail, 0, 1.04, -2.33); box(1.3, 0.04, 0.2, dark, 0, 1.79, -2.04);
  for (const z of [-0.85, 0.05]) box(1.35, 0.26, 0.5, k.mat('#8a6a4a'), 0, 0.76, z); for (const x of [-0.78, 0.78]) for (const z of W) k.wheel(x, z, 0.39, 0.26, z > 0);
  return seats([0.37, 0.36, -0.05], [-0.37, 0.36, -0.05], [0.37, 0.36, -0.95], [-0.37, 0.36, -0.95]);
}
function sportsCar(k: Kit) {
  const { box, rod } = tools(k), { paint, dark, chrome, glass, tail, front } = k, W = [1.32, -1.28];
  k.profile([[-2.0, 0.28], [-2.12, 0.8, -1.96, 0.9], [-1.2, 0.92], [0.6, 0.86], [1.75, 0.9, 2.08, 0.5], [2.14, 0.36, 2.06, 0.24], ...arches(W, 0.41, 0.73, 0.24)], 1.76, paint, 0.1);
  k.profile([[-1.5, 0.86], [-0.95, 1.3, -0.4, 1.34], [0.12, 1.33, 0.95, 0.84]], 1.32, glass, 0.1); k.profile([[-1.3, 1.02], [-0.85, 1.37, -0.4, 1.39], [-0.1, 1.4, 0.16, 1.26], [-0.08, 1.33], [-0.4, 1.33], [-0.82, 1.3, -1.22, 1.0]], 1.24, paint, 0.03);
  for (const x of [-0.6, 0.6]) { box(0.36, 0.05, 0.12, front, x, 0.74, 1.99, 0.75); box(0.42, 0.06, 0.04, tail, x * 0.95, 0.74, -2.16); box(0.05, 0.22, 0.42, dark, x * 1.45, 0.58, -0.62); box(0.06, 0.24, 0.05, dark, x * 0.9, 1.0, -1.88); rod([x * 0.55, 0.36, -2.24], [x * 0.55, 0.36, -1.98], 0.055, chrome); box(0.15, 0.09, 0.1, paint, x * 1.45, 0.98, 0.52); box(0.05, 0.1, 1.7, dark, x * 1.46, 0.26, 0); }
  box(1.6, 0.035, 0.34, dark, 0, 1.13, -1.92, 0.12); box(1.62, 0.04, 0.24, dark, 0, 0.18, 2.13); box(0.95, 0.16, 0.05, dark, 0, 0.42, 2.2); box(1.2, 0.18, 0.06, dark, 0, 0.36, -2.13); for (const x of [-0.13, 0.13]) k.profile([[0.65, 0.962], [1.82, 1.01, 2.19, 0.6], [2.16, 0.56], [1.8, 0.96, 0.65, 0.92]], 0.13, k.mat('#c9c3b4', 0.5), 0.012).position.x = x;
  box(1.15, 0.2, 0.5, k.mat('#6b1d1d'), 0, 0.42, -0.25); for (const x of [-0.78, 0.78]) for (const z of W) k.wheel(x, z, 0.34, 0.27, z > 0);
  return seats([0.33, -0.04, -0.28], [-0.33, -0.04, -0.28]);
}

function offroadBike(k: Kit) {
  const { box, rod } = tools(k), { paint, dark, chrome, tail, front } = k, gold = k.mat('#c9962e', 0.3, 0.8);
  k.wheel(0, 0.86, 0.38, 0.12, true); k.wheel(0, -0.72, 0.36, 0.16, false);
  for (const x of [-0.1, 0.1]) { rod([x, 0.38, 0.86], [x, 1.16, 0.5], 0.028, gold); rod([x, 0.36, -0.72], [x, 0.56, -0.05], 0.025, dark); rod([x * 0.9, 0.98, 0.5], [x, 0.45, 0.2], 0.022, dark); rod([x * 0.9, 0.86, -0.05], [x * 0.7, 0.98, -0.85], 0.018, dark); }
  k.profile([[0.55, 0.62], [0.08, 0.72], [0.0, 0.92], [0.2, 1.1, 0.42, 1.08], [0.62, 0.95]], 0.26, paint, 0.06); k.profile([[0.18, 1.0], [-0.95, 1.0], [-0.98, 0.93], [0.1, 0.88]], 0.2, dark, 0.05); k.profile([[-0.55, 0.92], [-1.2, 1.06], [-1.24, 1.02], [-0.55, 0.84]], 0.18, paint, 0.03); k.profile([[0.42, 0.9], [1.0, 0.98, 1.4, 0.84], [1.38, 0.81], [0.95, 0.92, 0.42, 0.86]], 0.15, paint, 0.02);
  box(0.26, 0.34, 0.34, chrome, 0, 0.52, 0.12); rod([0.17, 0.72, 0.0], [0.17, 0.92, -0.75], 0.045, chrome); rod([-0.4, 1.24, 0.42], [0.4, 1.24, 0.42], 0.016, dark); for (const x of [-0.36, 0.36]) box(0.16, 0.1, 0.04, paint, x, 1.23, 0.5);
  k.profile([[0.62, 0.98], [0.66, 1.26], [0.72, 1.22], [0.74, 0.98]], 0.24, paint, 0.03); box(0.14, 0.11, 0.03, front, 0, 1.08, 0.77); box(0.1, 0.05, 0.03, tail, 0, 1.01, -1.21);
  return seats([0, 0.55, -0.22], [0, 0.57, -0.66]);
}
function sportsBike(k: Kit) {
  const { box, rod } = tools(k), { paint, dark, chrome, glass, tail, front } = k;
  k.wheel(0, 0.76, 0.33, 0.15, true); k.wheel(0, -0.7, 0.34, 0.22, false);
  for (const x of [-0.1, 0.1]) { rod([x, 0.33, 0.76], [x, 0.98, 0.46], 0.027, chrome); rod([x * 1.15, 0.34, -0.7], [x * 1.15, 0.5, -0.05], 0.03, dark); box(0.13, 0.035, 0.03, front, x * 0.9, 0.86, 0.92, -0.3); box(0.06, 0.05, 0.1, dark, x * 2.9, 1.06, 0.5); }
  k.profile([[0.02, 0.26], [-0.12, 0.62], [0.12, 0.74], [0.3, 0.98], [0.52, 1.02], [0.8, 0.94, 0.86, 0.78], [0.62, 0.68, 0.5, 0.5], [0.42, 0.26]], 0.36, paint, 0.08); k.profile([[0.5, 0.98], [0.42, 1.18], [0.5, 1.16, 0.76, 0.93]], 0.26, glass, 0.04);
  k.profile([[0.34, 0.8], [0.32, 0.98, 0.14, 1.0], [-0.1, 0.98, -0.16, 0.8]], 0.3, paint, 0.07); k.profile([[-0.1, 0.82], [-0.5, 0.86], [-0.52, 0.78], [-0.1, 0.74]], 0.26, dark, 0.04); k.profile([[-0.42, 0.78], [-1.02, 1.0], [-1.06, 1.05], [-0.5, 0.96]], 0.2, paint, 0.04); k.profile([[0.42, 0.7], [0.76, 0.76, 1.06, 0.58], [1.04, 0.55], [0.76, 0.7, 0.44, 0.62]], 0.18, paint, 0.02);
  rod([0.2, 0.34, -0.1], [0.23, 0.56, -0.72], 0.06, chrome); rod([-0.3, 1.02, 0.42], [0.3, 1.02, 0.42], 0.015, dark); box(0.12, 0.035, 0.03, tail, 0, 1.03, -1.09); box(0.385, 0.05, 0.36, k.mat('#c9c3b4', 0.5), 0, 0.56, 0.2, -0.35);
  return seats([0, 0.43, -0.28], [0, 0.55, -0.68]);
}
function cityBike(k: Kit) {
  const { box, rod, lamp } = tools(k), { paint, dark, chrome, tail, T } = k;
  k.wheel(0, 0.72, 0.31, 0.1, true); k.wheel(0, -0.66, 0.31, 0.11, false);
  for (const x of [-0.09, 0.09]) { rod([x, 0.31, 0.72], [x, 0.95, 0.46], 0.023, chrome); rod([x * 1.1, 0.31, -0.66], [x * 1.1, 0.74, -0.5], 0.022, chrome); rod([x * 2.6, 0.32, 0.36], [x * 2.6, 0.72, 0.42], 0.014, chrome); rod([x * 1.4, 0.86, -0.7], [x * 1.4, 0.86, -1.08], 0.012, chrome); rod([x * 3.6, 1.05, 0.38], [x * 4.6, 1.27, 0.44], 0.008, chrome); box(0.12, 0.08, 0.02, chrome, x * 4.6, 1.3, 0.44); box(0.03, 0.2, 0.42, paint, x * 1.35, 0.62, -0.3); }
  for (const y of [0.32, 0.72]) rod([-0.234, y, y > 0.5 ? 0.42 : 0.36], [0.234, y, y > 0.5 ? 0.42 : 0.36], 0.014, chrome); for (const z of [-0.8, -0.94, -1.08]) rod([-0.126, 0.86, z], [0.126, 0.86, z], 0.01, chrome);
  k.profile([[0.46, 0.72], [0.44, 0.94, 0.24, 0.95], [0.0, 0.94, -0.08, 0.76]], 0.26, paint, 0.07); k.profile([[-0.04, 0.88], [-0.84, 0.86], [-0.86, 0.77], [-0.04, 0.77]], 0.24, dark, 0.05); box(0.22, 0.28, 0.3, chrome, 0, 0.45, 0.1); rod([0, 0.7, 0.4], [0, 0.36, 0.2], 0.025, dark); rod([0, 0.74, 0.44], [0, 0.72, -0.6], 0.025, dark); rod([0.15, 0.32, 0.05], [0.15, 0.34, -0.85], 0.04, chrome);
  rod([-0.36, 1.05, 0.38], [0.36, 1.05, 0.38], 0.015, chrome); box(0.22, 0.2, 0.12, paint, 0, 0.92, 0.55); lamp(0.08, 0, 0.92, 0.625); box(0.14, 0.07, 0.04, tail, 0, 0.72, -0.98); for (const z of [0.72, -0.66]) { const g = k.mesh(new THREE.TorusGeometry(0.35, 0.045, 6, 18, 2), paint, T, 0, 0.31, z); g.rotation.set(0, Math.PI / 2, 0); g.rotateZ(z > 0 ? 0.87 : 0.37); }
  return seats([0, 0.42, -0.2], [0, 0.42, -0.6]);
}
/** In the same order as STYLES in the shared rules. */
export const SHAPES = { car: [offroadCar, suv, sportsCar], bike: [offroadBike, sportsBike, cityBike], auto: [] as ((k: Kit) => THREE.Vector3[])[] };
