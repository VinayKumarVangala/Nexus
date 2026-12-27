// People and vehicles, built from simple shapes and animated in code.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { paintHex } from '../../shared/rules.ts';
import { SHAPES } from './vehicles.ts';
import type { VehicleKind } from '../../shared/rules.ts';
import { groundY } from '../../shared/world.ts';
import { BLOCKS, rng } from './layout.ts';
import { FONT } from './textures.ts';

const mat = (color: string, roughness = 0.8, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
const mesh = (g: THREE.BufferGeometry, m: THREE.Material, p: THREE.Object3D, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = true; o.receiveShadow = true; p.add(o); return o; };
const glow = (hex: string, k: number) => new THREE.MeshBasicMaterial({ color: new THREE.Color(hex).multiplyScalar(k) });
const SKIN = ['#8d5a3c', '#a86f4a', '#6f4530', '#c08a62'];

export type Gesture = 'talk' | 'wave' | 'cheer' | 'namaste';
export class Person {
  root = new THREE.Group(); private body = new THREE.Group(); private torso = new THREE.Group(); private legs: THREE.Group[] = []; private knees: THREE.Group[] = []; private arms: THREE.Group[] = []; private elbows: THREE.Group[] = []; private head = new THREE.Group(); private phase = 0; private pose = 0; private act: { k: Gesture; left: number } | null = null; private ease = 0;
  constructor(coat: string, seed = 1, apron = '') {
    const r = rng(seed * 77 + 3), skin = mat(SKIN[Math.floor(r() * 4)], 0.65), cloth = mat(coat, 0.75), dark = mat('#20242c', 0.85), hair = mat('#15110f', 0.6), shoe = mat('#e6dfd2', 0.6), trim = mat('#f0e2c4', 0.7);
    const cap = (a: number, l: number) => new THREE.CapsuleGeometry(a, l, 5, 12);
    this.root.add(this.body); this.body.position.y = 0.92; this.body.add(this.torso);
    mesh(cap(0.16, 0.12), dark, this.body, 0, 0, 0).scale.set(1.08, 0.9, 0.82);
    const t = mesh(new THREE.CylinderGeometry(0.215, 0.185, 0.5, 14), cloth, this.torso, 0, 0.3, 0); t.scale.z = 0.66; const s = mesh(cap(0.135, 0.2), cloth, this.torso, 0, 0.52, 0); s.rotation.z = Math.PI / 2; s.scale.set(0.8, 1, 0.85);
    mesh(new THREE.BoxGeometry(0.05, 0.5, 0.02), trim, this.torso, 0, 0.31, 0.137); mesh(new THREE.TorusGeometry(0.1, 0.035, 8, 16), trim, this.torso, 0, 0.62, 0.01).rotation.x = Math.PI / 2;
    if (apron) mesh(new THREE.BoxGeometry(0.34, 0.55, 0.02), mat(apron), this.torso, 0, 0.16, 0.15);
    mesh(new THREE.CylinderGeometry(0.055, 0.065, 0.12, 10), skin, this.torso, 0, 0.67, 0); this.torso.add(this.head); this.head.position.y = 0.82;
    mesh(new THREE.SphereGeometry(0.118, 18, 14), skin, this.head).scale.set(0.9, 1.14, 0.98); const h = mesh(new THREE.SphereGeometry(0.126, 18, 12, 0, 7, 0, 1.75), hair, this.head, 0, 0.022, -0.016); h.scale.set(0.95, 1.12, 1); h.rotation.x = -0.28;
    mesh(new THREE.BoxGeometry(0.03, 0.045, 0.04), skin, this.head, 0, -0.012, 0.115); for (const x of [-0.042, 0.042]) { mesh(new THREE.SphereGeometry(0.014, 8, 6), hair, this.head, x, 0.018, 0.104); mesh(new THREE.BoxGeometry(0.04, 0.009, 0.012), hair, this.head, x, 0.046, 0.108); mesh(new THREE.SphereGeometry(0.024, 8, 6), skin, this.head, x * 2.55, 0, 0); }
    for (const x of [-1, 1]) {
      const leg = new THREE.Group(), knee = new THREE.Group(); leg.position.set(x * 0.095, -0.04, 0); this.body.add(leg); mesh(cap(0.078, 0.3), dark, leg, 0, -0.21, 0); knee.position.y = -0.43; leg.add(knee); mesh(cap(0.06, 0.3), dark, knee, 0, -0.19, 0); mesh(new THREE.BoxGeometry(0.095, 0.075, 0.25), shoe, knee, 0, -0.41, 0.05); this.legs.push(leg); this.knees.push(knee);
      const arm = new THREE.Group(), el = new THREE.Group(); arm.position.set(x * 0.228, 0.53, 0); this.torso.add(arm); mesh(new THREE.SphereGeometry(0.072, 12, 10), cloth, arm); mesh(cap(0.058, 0.2), cloth, arm, 0, -0.14, 0); el.position.y = -0.29; arm.add(el); mesh(cap(0.047, 0.18), cloth, el, 0, -0.12, 0); mesh(new THREE.SphereGeometry(0.05, 10, 8), skin, el, 0, -0.27, 0); arm.rotation.z = x * 0.09; this.arms.push(arm); this.elbows.push(el);
    }
  }
  gesture(k: Gesture, sec: number) { this.act = { k, left: sec }; }
  /** seat: '' standing, otherwise the vehicle kind being sat in. */
  animate(dt: number, speed: number, seat: VehicleKind | '' | 'rider', t: number) {
    const w = seat ? 0 : Math.min(1, speed / 2.2), run = Math.min(1, Math.max(0, (speed - 3) / 3.5)); this.phase += dt * (4.4 + speed * 1.35) * (w > 0.02 ? 1 : 0); this.pose += (w - this.pose) * Math.min(1, dt * 12);
    const p = this.phase, k = this.pose; for (let i = 0; i < 2; i++) { const s = Math.sin(p + i * Math.PI), c = Math.cos(p + i * Math.PI); this.legs[i].rotation.x = -s * (0.5 + run * 0.42) * k; this.knees[i].rotation.x = Math.max(0, c) * (0.75 + run * 0.95) * k + 0.04; this.arms[i].rotation.x = s * (0.42 + run * 0.6) * k; this.elbows[i].rotation.x = -0.14 - (0.18 + run * 1.15) * k; }
    this.body.position.y = 0.92 + Math.abs(Math.cos(p)) * 0.045 * k; this.torso.rotation.set(0.04 * k + run * 0.17 * k, Math.sin(p) * 0.09 * k, 0); this.torso.scale.y = 1 + Math.sin(t * 1.7) * 0.007; this.head.rotation.set(-run * 0.1 * k, Math.sin(t * 0.5) * 0.12 * (1 - k), 0);
    if (seat) { const b = seat === 'bike'; this.body.position.y = 0.46; for (let i = 0; i < 2; i++) { this.legs[i].rotation.x = b ? -1.15 : -1.5; this.legs[i].rotation.z = (i ? 1 : -1) * (b ? 0.3 : 0.06); this.knees[i].rotation.x = b ? 1.45 : 1.3; this.arms[i].rotation.x = seat === 'rider' ? -0.5 : b ? -1.05 : -1.15; this.elbows[i].rotation.x = seat === 'rider' ? -0.7 : -0.35; } this.torso.rotation.x = b ? 0.24 : -0.06; } else for (const l of this.legs) l.rotation.z = 0;
    if (this.act && (this.act.left -= dt) <= 0) this.act = null;
    this.ease += ((this.act ? 1 : 0) - this.ease) * Math.min(1, dt * 9); const a = this.act?.k ?? this.last, e = this.ease; if (this.act) this.last = this.act.k; const to = (i: number, x: number, z: number, el: number) => { const A = this.arms[i], E = this.elbows[i], s = i ? 1 : -1; A.rotation.x += (x - A.rotation.x) * e; A.rotation.z = s * 0.09 + (s * z - s * 0.09) * e; E.rotation.x += (el - E.rotation.x) * e; };
    if (e < 0.01) { for (const i of [0, 1]) this.arms[i].rotation.z = (i ? 1 : -1) * 0.09; return; }
    if (a === 'wave') to(1, -2.7, 0.35 + Math.sin(t * 9) * 0.28, -0.35); else if (a === 'cheer') { to(0, -2.8, 0.3 + Math.sin(t * 11) * 0.12, -0.3); to(1, -2.8, 0.3 + Math.sin(t * 11) * 0.12, -0.3); } else if (a === 'namaste') { to(0, -0.75, -0.32, -1.75); to(1, -0.75, -0.32, -1.75); this.torso.rotation.x += 0.16 * e; } else { to(0, -0.45 + Math.sin(t * 3.1) * 0.22, 0.12, -1.05 + Math.sin(t * 4.3) * 0.3); to(1, -0.5 + Math.sin(t * 2.6 + 1) * 0.28, 0.16, -1.1 + Math.sin(t * 3.7 + 2) * 0.35); this.head.rotation.x += Math.sin(t * 5) * 0.05 * e; }
  }
  private last: Gesture = 'talk';
}

let foamMap: THREE.Texture | null = null;
/** Soft white water: two spreading waves and churned water between them. */
function foam() {
  if (foamMap) return foamMap; const c = document.createElement('canvas'); c.width = 128; c.height = 160; const x = c.getContext('2d')!, dot = (px: number, py: number, r: number, a: number) => { const g = x.createRadialGradient(px, py, 0, px, py, r); g.addColorStop(0, `rgba(255,255,255,${a})`); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(px - r, py - r, r * 2, r * 2); };
  for (let i = 0; i < 90; i++) { const k = i / 90, y = 152 - k * 140, fade = (1 - k) ** 1.4; for (const s of [-1, 1]) dot(64 + s * (9 + k * 42) + Math.sin(i * 2.4) * 2, y, 5 + k * 6, 0.5 * fade); if (k < 0.65) dot(64 + Math.sin(i * 5.1) * 8, y, 7 + Math.sin(i * 3.3) * 3, 0.3 * (1 - k / 0.65)); }
  return (foamMap = new THREE.CanvasTexture(c));
}
export class VehicleModel {
  root = new THREE.Group(); private tilt = new THREE.Group(); private wheels: { o: THREE.Group; front: boolean; r: number }[] = []; private paint = mat('#fff', 0.28, 0.35); private tail = glow('#ff2413', 1.4); kind: VehicleKind; style: number; seats: THREE.Vector3[]; private lean = 0; private pitch = 0; private wake: THREE.Mesh | null = null;
  /** Without a style it is one of the older vehicles that make up the traffic. */
  constructor(kind: VehicleKind, paint: string, style = -1) {
    this.kind = kind; this.style = style; this.root.add(this.tilt); const rubber = mat('#121214', 0.9), chrome = mat('#cfd4d8', 0.18, 0.95), glass = new THREE.MeshStandardMaterial({ color: '#0d1519', roughness: 0.06, metalness: 0.6, transparent: true, opacity: 0.62 }), dark = mat('#17181b', 0.7), front = glow('#fff0cf', 5), T = this.tilt;
    (this.paint as THREE.MeshStandardMaterial).envMapIntensity = 1.1; this.setPaint(paint);
    const wheel = (x: number, z: number, r: number, w: number, f: boolean) => { const g = new THREE.Group(), spin = new THREE.Group(); g.position.set(x, r, z); g.add(spin); this.root.add(g); const a = mesh(new THREE.TorusGeometry(r - w * 0.42, w * 0.44, 10, 24), rubber, spin); a.rotation.y = Math.PI / 2; const h = mesh(new THREE.CylinderGeometry(r * 0.62, r * 0.62, w * 0.5, 18), chrome, spin); h.rotation.z = Math.PI / 2; for (let i = 0; i < 3; i++) { const s = mesh(new THREE.BoxGeometry(w * 0.56, r * 1.12, 0.045), dark, spin); s.rotation.x = (i * Math.PI) / 3; } this.wheels.push({ o: g, front: f, r }); };
    const profile = (pts: number[][], w: number, m: THREE.Material, bevel = 0.07) => { const s = new THREE.Shape(); s.moveTo(pts[0][0], pts[0][1]); for (const p of pts.slice(1)) p.length === 4 ? s.quadraticCurveTo(p[0], p[1], p[2], p[3]) : s.lineTo(p[0], p[1]); const g = new THREE.ExtrudeGeometry(s, { depth: w - bevel * 2, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 4, curveSegments: 10 }); g.translate(0, 0, -w / 2 + bevel).rotateY(-Math.PI / 2); return mesh(g, m, T); };
    const shape = SHAPES[kind][style];
    if (shape) this.seats = shape({ T, paint: this.paint, tail: this.tail, front, chrome, dark, glass, mesh, mat, wheel, profile });
    else if (kind === 'car') { // rounded 1960s saloon
      profile([[-2.05, 0.38], [-2.18, 0.72, -1.98, 0.92], [-1.5, 1.02, -1.1, 1.0], [0.85, 1.0], [1.55, 0.98, 1.98, 0.82], [2.16, 0.68, 2.08, 0.38], [1.72, 0.36], [1.6, 0.76, 1.3, 0.77], [0.98, 0.76, 0.9, 0.36], [-0.95, 0.36], [-1.03, 0.76, -1.34, 0.77], [-1.65, 0.76, -1.75, 0.36]], 1.66, this.paint, 0.11);
      profile([[-1.35, 0.98], [-1.12, 1.44, -0.72, 1.5], [0.05, 1.52, 0.32, 1.44], [0.68, 1.22, 0.86, 0.98]], 1.38, glass, 0.09); profile([[-1.0, 1.44], [-0.8, 1.545, -0.45, 1.555], [0.02, 1.57, 0.32, 1.43], [0, 1.47], [-0.7, 1.47]], 1.36, this.paint, 0.05);
      for (const x of [-1, 1]) for (const z of [-0.28, 0.0]) mesh(new THREE.BoxGeometry(0.05, 0.5, 0.05), this.paint, T, x * 0.685, 1.22, z === 0 ? 0.42 : -0.42).rotation.x = z === 0 ? -0.35 : 0;
      for (const z of [2.2, -2.2]) { const b = mesh(new THREE.CapsuleGeometry(0.06, 1.55, 4, 10), chrome, T, 0, 0.47, z); b.rotation.z = Math.PI / 2; } mesh(new THREE.BoxGeometry(0.72, 0.2, 0.05), chrome, T, 0, 0.68, 2.19); for (let i = 0; i < 6; i++) mesh(new THREE.BoxGeometry(0.66, 0.012, 0.02), dark, T, 0, 0.605 + i * 0.03, 2.215);
      for (const x of [-0.6, 0.6]) { const l = mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.09, 18), chrome, T, x, 0.74, 2.17); l.rotation.x = Math.PI / 2; const f = mesh(new THREE.CircleGeometry(0.105, 18), front, T, x, 0.74, 2.225); f.castShadow = false; mesh(new THREE.BoxGeometry(0.17, 0.11, 0.05), this.tail, T, x * 1.1, 0.76, -2.19); mesh(new THREE.BoxGeometry(0.02, 0.025, 2.9), chrome, T, x * 1.392, 0.83, 0); mesh(new THREE.SphereGeometry(0.075, 10, 8), chrome, T, x * 1.5, 1.05, 0.62); }
      for (const [x, z, f] of [[-0.72, 1.3, 1], [0.72, 1.3, 1], [-0.72, -1.34, 0], [0.72, -1.34, 0]]) wheel(x, z, 0.33, 0.2, !!f); mesh(new THREE.BoxGeometry(1.3, 0.3, 0.5), mat('#6b2f24'), T, 0, 0.62, -0.75); mesh(new THREE.BoxGeometry(1.3, 0.25, 0.5), mat('#6b2f24'), T, 0, 0.58, 0.15); this.seats = [[0.36, 0.22, 0.02], [-0.36, 0.22, 0.02], [0.36, 0.22, -0.86], [-0.36, 0.22, -0.86]].map(a => new THREE.Vector3(...a as [number, number, number]));
    } else if (kind === 'auto') {
      profile([[-1.28, 0.36], [-1.34, 0.95], [-0.3, 0.95], [-0.24, 0.42], [0.42, 0.42], [0.62, 0.98, 0.78, 1.06], [1.2, 1.0, 1.36, 0.62], [1.36, 0.42, 1.2, 0.36]], 1.22, this.paint, 0.08); profile([[-1.34, 1.62], [-1.36, 1.8, -1.1, 1.86], [0.3, 1.92, 0.72, 1.74], [0.7, 1.68], [-1.2, 1.66]], 1.3, dark, 0.05); profile([[-1.36, 0.92], [-1.38, 1.7], [-1.28, 1.7], [-1.26, 0.92]], 1.26, dark, 0.03);
      for (const x of [-0.58, 0.58]) { const a = mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.78, 6), chrome, T, x, 1.36, 0.73); a.rotation.x = 0.03; mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.76, 6), chrome, T, x, 1.3, -0.35); mesh(new THREE.BoxGeometry(0.12, 0.1, 0.04), this.tail, T, x * 0.85, 0.8, -1.38); }
      mesh(new THREE.PlaneGeometry(1.08, 0.6), glass, T, 0, 1.36, 0.76); const f = mesh(new THREE.CircleGeometry(0.12, 18), front, T, 0, 0.84, 1.372); f.rotation.x = -0.1; mesh(new THREE.TorusGeometry(0.125, 0.02, 6, 20), chrome, T, 0, 0.84, 1.36); mesh(new THREE.BoxGeometry(1.0, 0.16, 0.45), mat('#7a1f1a'), T, 0, 0.76, -0.8); mesh(new THREE.BoxGeometry(0.4, 0.14, 0.3), mat('#7a1f1a'), T, 0, 0.7, 0.1); wheel(0, 1.02, 0.26, 0.15, true); wheel(-0.55, -0.88, 0.26, 0.15, false); wheel(0.55, -0.88, 0.26, 0.15, false); this.seats = [[0, 0.38, 0.1], [-0.28, 0.44, -0.84], [0.28, 0.44, -0.84]].map(a => new THREE.Vector3(...a as [number, number, number]));
    } else {
      const tank = mesh(new THREE.SphereGeometry(0.2, 18, 12), this.paint, T, 0, 0.86, 0.22); tank.scale.set(0.8, 0.78, 1.55); const seat = mesh(new THREE.CapsuleGeometry(0.115, 0.55, 5, 12), dark, T, 0, 0.8, -0.38); seat.rotation.x = Math.PI / 2; seat.scale.set(1.15, 1, 0.6);
      mesh(new THREE.BoxGeometry(0.24, 0.32, 0.36), chrome, T, 0, 0.46, 0.08); for (let i = 0; i < 5; i++) mesh(new THREE.BoxGeometry(0.3, 0.014, 0.4), dark, T, 0, 0.5 + i * 0.045, 0.08); for (const x of [-0.13, 0.13]) { const e = mesh(new THREE.CylinderGeometry(0.035, 0.05, 1, 10), chrome, T, x * 1.25, 0.34, -0.45); e.rotation.x = Math.PI / 2; const fk = mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.8, 8), chrome, T, x * 0.8, 0.68, 0.66); fk.rotation.x = -0.36; const sh = mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.5, 8), chrome, T, x * 1.1, 0.58, -0.62); sh.rotation.x = 0.4; }
      const fr = mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.1, 8), dark, T, 0, 0.68, -0.05); fr.rotation.x = Math.PI / 2 - 0.12; const hb = mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.74, 8), chrome, T, 0, 1.07, 0.46); hb.rotation.z = Math.PI / 2; const hl = mesh(new THREE.SphereGeometry(0.115, 14, 10), chrome, T, 0, 0.93, 0.62); hl.scale.z = 0.8; mesh(new THREE.CircleGeometry(0.09, 16), front, T, 0, 0.93, 0.72); for (const [z, a] of [[0.8, 0.3], [-0.72, -0.2]]) { const g = mesh(new THREE.TorusGeometry(0.37, 0.055, 6, 18, 2), this.paint, T, 0, 0.34, z); g.rotation.set(0, Math.PI / 2, 0); g.rotateZ(0.57 + a); }
      mesh(new THREE.BoxGeometry(0.13, 0.07, 0.04), this.tail, T, 0, 0.72, -1.06); wheel(0, 0.8, 0.33, 0.12, true); wheel(0, -0.72, 0.33, 0.13, false); this.seats = [[0, 0.42, -0.2], [0, 0.46, -0.62]].map(a => new THREE.Vector3(...a as [number, number, number]));
    }
    if (kind === 'boat') { // white water behind, stronger with speed
      const g = new THREE.PlaneGeometry(9, 11).rotateX(-Math.PI / 2).translate(0, 0, -7.2); this.wake = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: '#eefafc', map: foam(), transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide })); this.wake.position.y = 0.08; this.wake.rotation.order = 'ZXY'; this.wake.layers.set(1); this.root.add(this.wake);
    }
    T.traverse(o => { if (o instanceof THREE.Mesh && (o.material === glass || o.material instanceof THREE.MeshBasicMaterial)) o.castShadow = false; });
  }
  setPaint(id: string) { const c = this.paint.color.set(paintHex(id)), l = c.r * 0.21 + c.g * 0.72 + c.b * 0.07; if (l > 0.45) c.multiplyScalar(0.45 / l); /* pale paint would glare in full sun */ this.paint.metalness = id === 'silver-nitrate' ? 0.95 : 0.35; this.paint.roughness = id === 'silver-nitrate' ? 0.14 : 0.28; }
  animate(dt: number, speed: number, steer: number, brake: boolean) {
    for (const w of this.wheels) { (w.o.children[0] as THREE.Group).rotation.x += (speed / w.r) * dt; if (w.front) w.o.rotation.y = steer * 0.45; }
    const s = Math.min(1, Math.abs(speed) / 14); this.lean += ((this.kind === 'bike' ? -0.5 : this.kind === 'boat' ? -0.16 : 0.055) * steer * s - this.lean) * Math.min(1, dt * 7); this.pitch += ((brake ? 0.035 : 0) - this.pitch) * Math.min(1, dt * 6); this.tilt.rotation.set(this.pitch, 0, this.lean); if (this.kind === 'bike') for (const w of this.wheels) w.o.rotation.z = this.lean; this.tail.color.set('#ff2413').multiplyScalar(brake ? 5 : 1.5);
  }
  /** Puts the vehicle on the ground at an angle that follows the slope, or lets it bob on the water. */
  place(x: number, y: number, z: number, r: number, dt: number, t: number, speed: number) {
    const e = this.root.rotation, k = Math.min(1, dt * 9); let px = e.x, pz = e.z;
    if (this.kind === 'boat') { const s = Math.abs(speed); y = Math.sin(t * 0.9 + this.style) * 0.05 + 0.02; px = -Math.min(0.11, s * 0.007) + Math.sin(t * 0.8 + this.style * 2) * 0.014; pz = Math.sin(t * 0.7 + this.style * 2) * 0.03; if (this.wake) { (this.wake.material as THREE.MeshBasicMaterial).opacity = Math.min(0.75, s * 0.06); this.wake.visible = s > 0.6; this.wake.scale.z = 0.4 + Math.min(1, s / 14); } }
    else if (y - groundY(x, z) < 0.3) { const f = Math.sin(r), c = Math.cos(r), a = 1.3, b = 0.8; px = -Math.atan2(groundY(x + f * a, z + c * a) - groundY(x - f * a, z - c * a), a * 2); pz = this.kind === 'bike' ? 0 : Math.atan2(groundY(x + c * b, z - f * b) - groundY(x - c * b, z + f * b), b * 2); }
    this.root.position.set(x, y, z); e.set(e.x + (px - e.x) * k, r, e.z + (pz - e.z) * k, 'YXZ'); if (this.wake) this.wake.rotation.set(-e.x, 0, -e.z);
  }
  get leaning() { return this.tilt.rotation.z; }
}
/** A speech bubble that floats over someone's head. */
export function bubble(text: string) {
  const big = [...text].length <= 2, c = document.createElement('canvas'), x = c.getContext('2d')!, font = big ? '92px "Segoe UI Emoji", sans-serif' : `600 34px ${FONT}`, lines: string[] = []; x.font = font; let l = ''; for (const w of text.split(' ')) { if (l && x.measureText(`${l} ${w}`).width > 400) { lines.push(l); l = w; } else l = l ? `${l} ${w}` : w; } lines.push(l); const show = lines.slice(0, 4), lh = big ? 104 : 42, w = Math.min(460, Math.max(...show.map(s => x.measureText(s).width))) + 44, hh = show.length * lh + 26; c.width = w; c.height = hh + 20;
  x.fillStyle = '#fff8e8'; x.beginPath(); x.roundRect(2, 2, w - 4, hh - 4, 20); x.fill(); x.beginPath(); x.moveTo(w / 2 - 14, hh - 4); x.lineTo(w / 2, hh + 18); x.lineTo(w / 2 + 14, hh - 4); x.fill(); x.font = font; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#2b1a14'; show.forEach((s, i) => x.fillText(s, w / 2, 13 + lh * (i + 0.5) + (big ? 5 : 0), 440));
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthWrite: false, toneMapped: false })); s.center.set(0.5, 0); s.scale.set(w / 290, (hh + 20) / 290, 1); s.layers.set(1); s.renderOrder = 5; return s;
}
export function nameTag(text: string) {
  const c = document.createElement('canvas'); c.width = 384; c.height = 80; const x = c.getContext('2d')!; x.font = `600 40px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineWidth = 8; x.strokeStyle = 'rgba(8,10,16,.85)'; x.strokeText(text, 192, 42, 370); x.fillStyle = '#ffe2ae'; x.fillText(text, 192, 42, 370);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthWrite: false, toneMapped: false })); s.scale.set(1.7, 0.354, 1); s.layers.set(1); return s;
}

/** Walkers and traffic follow the shared clock, so every player sees the same street without any network traffic. */
export class Streets {
  group = new THREE.Group(); cars: { x: number; z: number; r: number; model: VehicleModel }[] = []; private parts: THREE.InstancedMesh[]; private umb: THREE.InstancedMesh; private walkers: { b: number; o: number; v: number; s: number; side: number }[] = []; private traffic: { b: number; o: number; v: number }[] = [];
  constructor() {
    const r = rng(404), kinds: VehicleKind[] = ['auto', 'car', 'auto', 'bike', 'car'], paints = ['marigold', 'cream', 'graphite', 'chilli', 'indigo', 'peacock']; let n = 0;
    BLOCKS.forEach((b, i) => { for (let k = 0; k < 2; k++, n++) { const kind = kinds[n % 5]; this.traffic.push({ b: i, o: k * 0.5 + r() * 0.3, v: 7 }); const m = new VehicleModel(kind, kind === 'auto' ? 'marigold' : paints[Math.floor(r() * 6)]), p = new Person(['#d8d2c4', '#3b5a78', '#8a3a30'][n % 3], n); p.animate(0, 0, kind, 0); p.root.position.copy(m.seats[0]); m.root.add(p.root); this.group.add(m.root); this.cars.push({ x: 0, z: 0, r: 0, model: m }); }
      for (let k = 0; k < (i === 5 || i === 6 || i === 25 ? 18 : b.zone === 'hitec' ? 6 : 9); k++) this.walkers.push({ b: i, o: r(), v: (0.9 + r() * 0.6) * (r() < 0.5 ? 1 : -1), s: 0.92 + r() * 0.14, side: 0.9 + r() * 1.1 }); });
    const cap = (a: number, l: number, x: number, y: number, z: number, sx = 1, sz = 1) => new THREE.CapsuleGeometry(a, l, 3, 8).scale(sx, 1, sz).translate(x, y, z), W = this.walkers.length, im = (g: THREE.BufferGeometry, m: THREE.Material) => { const o = new THREE.InstancedMesh(g, m, W); o.castShadow = true; o.frustumCulled = false; this.group.add(o); return o; };
    const cloth = im(mergeGeometries([cap(0.17, 0.42, 0, 1.18, 0, 1.15, 0.75), cap(0.055, 0.42, -0.25, 1.14, 0), cap(0.055, 0.42, 0.25, 1.14, 0)])!, mat('#fff')), skin = im(mergeGeometries([new THREE.SphereGeometry(0.115, 10, 8).scale(0.92, 1.12, 1).translate(0, 1.66, 0), new THREE.SphereGeometry(0.05, 6, 5).translate(-0.25, 0.86, 0), new THREE.SphereGeometry(0.05, 6, 5).translate(0.25, 0.86, 0)])!, mat('#fff', 0.65)), hair = im(new THREE.SphereGeometry(0.125, 10, 7, 0, 7, 0, 1.8).translate(0, 1.685, -0.015), mat('#17120f')), leg = () => im(cap(0.075, 0.72, 0, -0.43, 0), mat('#fff'));
    this.parts = [cloth, skin, hair, leg(), leg()]; this.umb = im(new THREE.SphereGeometry(0.62, 10, 4, 0, 7, 0, 1.05).scale(1, 0.62, 1).translate(0, 1.72, 0), new THREE.MeshStandardMaterial({ color: '#fff', side: THREE.DoubleSide, roughness: 0.5 }));
    const cols = ['#c9402f', '#e8dcc0', '#0a7f86', '#d98a16', '#5a3f8a', '#e7e2d8', '#2f5f8a', '#b8447a', '#6d7a4a'], lower = ['#2a2d35', '#e3ddd0', '#4a3a2e', '#33415a']; this.walkers.forEach((_, i) => { cloth.setColorAt(i, new THREE.Color(cols[i % 9])); skin.setColorAt(i, new THREE.Color(SKIN[i % 4])); const l = new THREE.Color(lower[(i * 7) % 4]); this.parts[3].setColorAt(i, l); this.parts[4].setColorAt(i, l); this.umb.setColorAt(i, new THREE.Color(['#17181c', '#17181c', '#b3202a', '#0a7f86', '#d98a16'][i % 5])); });
  }
  /** Where each walker is now, for overheard remarks. */
  feet: { x: number; z: number }[] = [];
  /** Position along a rounded loop, always with the block on the left side: traffic keeps left. */
  private loop(b: number, off: number, s: number, rad: number) {
    const B = BLOCKS[b], x0 = B.x0 - off, x1 = B.x1 + off, z0 = B.z0 - off, z1 = B.z1 + off, w = x1 - x0 - 2 * rad, d = z1 - z0 - 2 * rad, a = (Math.PI / 2) * rad, P = 2 * (w + d) + 4 * a; s = ((s % P) + P) % P;
    const segs: [number, number, number, number, number][] = [[x0 + rad, z1, 1, 0, w], [x1, z1 - rad, 0, -1, d], [x1 - rad, z0, -1, 0, w], [x0, z0 + rad, 0, 1, d]];
    for (const [x, z, dx, dz, len] of segs) { if (s < len) return { x: x + dx * s, z: z + dz * s, r: Math.atan2(dx, dz) }; s -= len; if (s < a) { const k = s / rad, ex = x + dx * len, ez = z + dz * len, lx = dz, lz = -dx, cx = ex + lx * rad, cz = ez + lz * rad, c = Math.cos(k), n = Math.sin(k); return { x: cx - lx * rad * c + dx * rad * n, z: cz - lz * rad * c + dz * rad * n, r: Math.atan2(dx * c + lx * n, dz * c + lz * n) }; } s -= a; }
    return { x: x0, z: z1, r: 0 };
  }
  per(b: number, off: number, rad: number) { const B = BLOCKS[b]; return 2 * (B.x1 - B.x0 + B.z1 - B.z0 + 4 * off - 4 * rad) + 2 * Math.PI * rad; }
  update(now: number, dt: number, eye: THREE.Vector3, rain: number) {
    const t = now / 1000; this.traffic.forEach((c, i) => { const P = this.per(c.b, 2.7, 5), p = this.loop(c.b, 2.7, t * c.v + c.o * P, 5), o = this.cars[i]; Object.assign(o, p); o.model.root.visible = Math.hypot(p.x - eye.x, p.z - eye.z) < 170; o.model.root.position.set(p.x, 0, p.z); o.model.root.rotation.y = p.r; o.model.animate(dt, c.v, 0, false); });
    const m = new THREE.Matrix4(), q = new THREE.Matrix4(), S = new THREE.Vector3();
    this.walkers.forEach((w, i) => { const P = this.per(w.b, -w.side, 0.6), p = this.loop(w.b, -w.side, t * w.v + w.o * P, 0.6), far = Math.hypot(p.x - eye.x, p.z - eye.z) > 120, k = far ? 0.0001 : w.s, ph = t * Math.abs(w.v) * 4.6 + i; this.feet[i] = p; m.makeRotationY(p.r + (w.v < 0 ? Math.PI : 0)).scale(S.set(k, k, k)).setPosition(p.x, 0.03 + Math.abs(Math.cos(ph)) * 0.03, p.z); for (let j = 0; j < 3; j++) this.parts[j].setMatrixAt(i, m); for (const s of [0, 1]) { q.makeRotationX(Math.sin(ph + s * Math.PI) * 0.48).setPosition(s ? 0.09 : -0.09, 0.9, 0); this.parts[3 + s].setMatrixAt(i, q.premultiply(m)); } if (rain < 0.15 || i % 5 === 0) m.scale(S.set(0.0001, 0.0001, 0.0001)); this.umb.setMatrixAt(i, m); });
    for (const p of [...this.parts, this.umb]) p.instanceMatrix.needsUpdate = true;
  }
}
export const standAt = (p: Person, x: number, z: number, r: number) => { p.root.position.set(x, groundY(x, z), z); p.root.rotation.y = r; };
