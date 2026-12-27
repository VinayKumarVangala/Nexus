// Turns the layout into a lit, rainy district.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ARCHIVE, BRIDGE, CLOCK, HUSSAIN_SAGAR, LEVERS, PILLARS, POIS, STEPWELL, SYMBOLS, TANK, TICKETS, UPPAL, ZONES, groundY, onLand } from '../../shared/world.ts';
import { buildUppal } from './uppal.ts';
import { BLOCKS, buildings, rng, slabs } from './layout.ts';
import * as tx from './textures.ts';
import { buildLandmarks } from './landmarks.ts';

export type Lamp = { x: number; y: number; z: number; color: string; power: number; on?: () => boolean };
export const uniforms = { tRef: { value: null as THREE.Texture | null }, uRefM: { value: new THREE.Matrix4() }, uWet: { value: 0 }, uTime: { value: 0 }, uRefOn: { value: 1 } };

/** Adds puddles and mirrored city lights to an ordinary ground material. */
function wet<T extends THREE.MeshStandardMaterial>(m: T, amount = 1): T {
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, uniforms, { uAmt: { value: amount } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform mat4 uRefM; varying vec4 vRef; varying vec3 vWP;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvec4 wpN = modelMatrix * vec4(transformed, 1.0); vRef = uRefM * wpN; vWP = wpN.xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      uniform sampler2D tRef; uniform float uWet, uTime, uAmt, uRefOn; varying vec4 vRef; varying vec3 vWP;
      float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h21(i), h21(i+vec2(1,0)), f.x), mix(h21(i+vec2(0,1)), h21(i+vec2(1,1)), f.x), f.y); }
      vec2 drops(vec2 p){ vec2 i = floor(p), f = fract(p) - .5; float t = fract(uTime * 1.1 + h21(i) * 7.); vec2 o = f - (vec2(h21(i + 3.), h21(i + 9.)) - .5) * .5; float d = length(o); return normalize(o + 1e-4) * sin((d - t * .5) * 40.) * smoothstep(.12, 0., abs(d - t * .5)) * (1. - t); }`)
      .replace('#include <opaque_fragment>', `
      { float pud = smoothstep(.42, .66, vn(vWP.xz * .17) * .65 + vn(vWP.xz * .61) * .35);
        bool dry = (vWP.x > -50. && vWP.x < -14. && abs(vWP.z) < 22.) || (vWP.x > 27. && vWP.x < 50. && vWP.z > 10. && vWP.z < 40.);
        float w = uAmt * clamp(uWet, 0., 1.) * (dry ? .22 : 1.); if (dry) pud = .35; float wetness = w * mix(.42, 1., pud); bool sea = uAmt > 1.5; if (sea) { pud = 1.; wetness = 1.; }
        vec3 V = normalize(cameraPosition - vWP); float fr = mix(.1, .92, pow(1. - clamp(V.y, 0., 1.), 3.2));
        vec2 n = (vec2(vn(vWP.xz * 9.), vn(vWP.xz * 9. + 40.)) - .5) * mix(.05, .006, pud) + (drops(vWP.xz * 2.3) + drops(vWP.xz * 3.7 + 5.)) * .012 * pud * smoothstep(.45, 1., uWet);
        if (sea) { fr = mix(.28, .95, pow(1. - clamp(V.y, 0., 1.), 2.)); n = vec2(vn(vWP.xz * .55 + uTime * .45) - vn(vWP.xz * .8 - uTime * .5), vn(vWP.xz * .4 - uTime * .35) - .5) * .035 + (vn(vWP.xz * 3. + uTime) - .5) * .012; } vec2 uv = vRef.xy / vRef.w + n; float sp = sea ? .008 : mix(.022, .0025, pud); vec3 rf = vec3(0.);
        for (int i = 0; i < 6; i++) { float k = float(i) - 2.5; rf += texture2D(tRef, uv + vec2(sin(k * 2.1) * sp * .3, k * sp)).rgb; }
        rf = min(rf / 6., vec3(6.));
        outgoingLight = outgoingLight * (1. - .5 * wetness) + rf * wetness * fr * uRefOn; }
      #include <opaque_fragment>`);
  };
  return m;
}

export type City = {
  group: THREE.Group; lamps: Lamp[]; setNight(n: number): void; setSymbol(i: number): void; setPillar(no: number | null): void; setPower(on: boolean): void;
  setTickets(have: number[]): void; setLever(started: number, now: number, open: boolean): void; tick(t: number, now: number, eye?: THREE.Vector3): void; train: { z: number; v: number }; ticketMeshes: THREE.Object3D[];
};

export function buildCity(): City {
  const group = new THREE.Group(), lamps: Lamp[] = [], r = rng(2026);
  const add = (geo: THREE.BufferGeometry, mat: THREE.Material, layer = 0, shadow = true, parent: THREE.Object3D = group) => { const m = new THREE.Mesh(geo, mat); m.layers.set(layer); m.castShadow = shadow; m.receiveShadow = true; parent.add(m); return m; };
  const box = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) => new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  const quad = (w: number, h: number, x: number, y: number, z: number, ry: number, uv?: [number, number, number, number]) => {
    const g = new THREE.PlaneGeometry(w, h);
    if (uv) { const a = g.attributes.uv as THREE.BufferAttribute; for (let i = 0; i < 4; i++) a.setXY(i, uv[0] + a.getX(i) * uv[2], uv[1] + a.getY(i) * uv[3]); }
    return g.rotateY(ry).translate(x, y, z);
  };
  const flat = (x0: number, x1: number, z0: number, z1: number, y: number) => new THREE.PlaneGeometry(x1 - x0, z1 - z0).rotateX(-Math.PI / 2).translate((x0 + x1) / 2, y, (z0 + z1) / 2);
  const tinted = (g: THREE.BufferGeometry, c: THREE.Color) => { const n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) c.toArray(a, i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
  const std = (color: string, roughness = 0.85, metalness = 0, extra: object = {}) => new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });
  const nightMats: { m: THREE.MeshStandardMaterial | THREE.MeshBasicMaterial; k: number; day: number }[] = [];
  const glowMat = (map: THREE.Texture, k: number, day = 0.55) => { const m = new THREE.MeshBasicMaterial({ map }); nightMats.push({ m, k, day }); return m; };

  // ---- Buildings ----
  function inst(geo: THREE.BufferGeometry, mat: THREE.Material, ms: THREE.Matrix4[], layer = 1, parent: THREE.Object3D = group) { const m = new THREE.InstancedMesh(geo, mat, ms.length); ms.forEach((x, i) => m.setMatrixAt(i, x)); m.layers.set(layer); m.castShadow = m.receiveShadow = true; parent.add(m); return m; }
  const tints = ['#ffffff', '#ffd9b0', '#b7d8d2', '#f3b9a4', '#d8d2f0', '#ffe9a8', '#a9c2d8', '#e8c3c9'].map(c => new THREE.Color(c));
  const posterG: THREE.BufferGeometry[] = [], zoneG: Record<string, THREE.Group> = {}, sh = tx.shops(), shopM = new THREE.MeshStandardMaterial({ map: sh.map, emissiveMap: sh.glow, emissive: '#fff', roughness: 0.7 }); nightMats.push({ m: shopM, k: 1.25, day: 0.25 });
  const wallM = [0, 1, 2, 3].map(q => { const t = tx.facade(q), m = new THREE.MeshStandardMaterial({ map: t.map, emissiveMap: t.glow, emissive: '#fff', vertexColors: true, roughness: q === 3 ? 0.22 : q === 2 ? 0.45 : 0.9, metalness: q === 3 ? 0.55 : q === 2 ? 0.25 : 0 }); nightMats.push({ m, k: q === 3 ? 1.1 : 1.5, day: 0.04 }); return m; });
  const wideM = glowMat(tx.signsWide(), 1.35), tallM = glowMat(tx.signsTall(), 1.6), awnM = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.8 }), roofM = std('#5b554c'), trimM = std('#8a8073'), tankM = std('#17181a', 0.55), acM = std('#c9cbc8', 0.6);
  for (const Z of ZONES) {
  const zg = (zoneG[Z.id] = new THREE.Group()), hi = Z.id === 'hitec'; group.add(zg);
  const walls: THREE.BufferGeometry[][] = [[], [], [], []], shopG: THREE.BufferGeometry[] = [], roofG: THREE.BufferGeometry[] = [], trim: THREE.BufferGeometry[] = [], wide: THREE.BufferGeometry[] = [], tall: THREE.BufferGeometry[] = [], awn: THREE.BufferGeometry[] = [];
  const tanks: THREE.Matrix4[] = [], acs: THREE.Matrix4[] = [];
  for (const b of buildings) {
    if (b.zone !== Z.id) continue;
    const q = rng(b.seed), w = b.x1 - b.x0, d = b.z1 - b.z0, cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2, G = 4, offU = Math.floor(q() * 8) / 8, offV = Math.floor(q() * 8) / 8;
    const sides: [number, number, number, number, number][] = [[b.x1, cz, d, Math.PI / 2, 0], [b.x0, cz, d, -Math.PI / 2, 1], [cx, b.z1, w, 0, 2], [cx, b.z0, w, Math.PI, 3]];
    for (const [x, z, len, ry, f] of sides) {
      const bays = Math.max(1, Math.round(len / 4)), h = b.y1 - G, nx = Math.sin(ry), nz = Math.cos(ry), sx = Math.cos(ry), sz = -Math.sin(ry);
      if (h > 0) walls[b.style].push(tinted(quad(len, h, x, G + h / 2, z, ry, [offU, offV, bays / 8, h / 28]), tints[b.tint]));
      shopG.push(quad(len, G, x, G / 2, z, ry, [Math.floor(q() * 8) / 8, 0, bays / 8, 1]));
      if (!b.faces[f]) continue;
      trim.push(box(x - (nx ? 0.35 : len / 2), x + (nx ? 0.35 : len / 2), G - 0.1, G + 0.25, z - (nz > 0.5 || nz < -0.5 ? 0.35 : len / 2), z + (nz > 0.5 || nz < -0.5 ? 0.35 : len / 2)));
      for (let i = 0; i < Math.floor(len / 5.6); i++) {
        const o = -len / 2 + (i + 0.5) * (len / Math.floor(len / 5.6)), px = x + sx * o, pz = z + sz * o, s = Math.floor(q() * 16);
        if (q() < (hi ? 0.16 : 0.78)) { wide.push(quad(4.4, 1.5, px + nx * 0.42, G + 1.05, pz + nz * 0.42, ry, [(s % 4) / 4, 1 - (Math.floor(s / 4) + 1) / 4, 0.25, 0.25])); if (q() < 0.3) lamps.push({ x: px + nx * 2, y: 4.4, z: pz + nz * 2, color: ['#ff5a8c', '#ffb545', '#45e6d2', '#6db9ff'][s % 4], power: 46 }); }
        if (q() < (hi ? 0 : 0.35)) { const g = new THREE.PlaneGeometry(4.6, 1.9).rotateX(-Math.PI / 2 + 0.42).translate(0, 3.35, 0.9).rotateY(ry).translate(px, 0, pz); awn.push(tinted(g, new THREE.Color(['#b3202a', '#0a7f86', '#d98a16', '#3b3f8a'][Math.floor(q() * 4)]))); }
        if (h > 7 && !hi && q() < 0.3) acs.push(new THREE.Matrix4().makeRotationY(ry).setPosition(px + nx * 0.35, G + 2.2 + Math.floor(q() * (h / 3.5 - 1)) * 3.5, pz + nz * 0.35));
      }
      if (h > 9 && q() < (hi ? 0.08 : 0.55)) {
        const s = Math.floor(q() * 8), sh = Math.min(8, h - 2), e = (q() < 0.5 ? -1 : 1) * (len / 2 - 0.8), px = x + sx * e + nx * 0.95, pz = z + sz * e + nz * 0.95;
        for (const back of [0, Math.PI]) tall.push(quad(1.1, sh, px + sx * (back ? -0.04 : 0.04), G + 2 + sh / 2, pz + sz * (back ? -0.04 : 0.04), ry + Math.PI / 2 + back, [s / 8, 0, 1 / 8, 1]));
      }
      if (q() < 0.25) { const s = Math.floor(q() * 8); posterG.push(quad(1.5, 2.2, x + sx * (len / 2 - 1.1) + nx * 0.03, 1.7, z + sz * (len / 2 - 1.1) + nz * 0.03, ry, [(s % 4) / 4, s < 4 ? 0.5 : 0, 0.25, 0.5])); }
    }
    roofG.push(flat(b.x0, b.x1, b.z0, b.z1, b.y1));
    const pr = 0.22, y0 = b.y1 - 0.1, y1 = b.y1 + 0.9;
    trim.push(box(b.x0, b.x1, y0, y1, b.z0, b.z0 + pr), box(b.x0, b.x1, y0, y1, b.z1 - pr, b.z1), box(b.x0, b.x0 + pr, y0, y1, b.z0, b.z1), box(b.x1 - pr, b.x1, y0, y1, b.z0, b.z1));
    if (q() < 0.7) tanks.push(new THREE.Matrix4().setPosition(b.x0 + 2.5 + q() * (w - 5), b.y1 + 1.4, b.z0 + 2.5 + q() * (d - 5)));
    if (q() < 0.5) trim.push(box(cx - 1.6, cx + 1.6, b.y1, b.y1 + 2.6, cz - 2, cz + 2));
  }
  walls.forEach((g, i) => { if (g.length) add(mergeGeometries(g)!, wallM[i], 0, true, zg); }); add(mergeGeometries(shopG)!, shopM, 0, true, zg); add(mergeGeometries(roofG)!, roofM, 1, true, zg); add(mergeGeometries(trim)!, trimM, 0, true, zg);
  if (wide.length) add(mergeGeometries(wide)!, wideM, 0, false, zg); if (tall.length) add(mergeGeometries(tall)!, tallM, 0, false, zg); if (awn.length) add(mergeGeometries(awn)!, awnM, 0, true, zg);
  inst(new THREE.CylinderGeometry(1, 1.05, 1.9, 14), tankM, tanks, 1, zg); if (acs.length) inst(new THREE.BoxGeometry(1, 0.7, 0.55), acM, acs, 1, zg);
  }

  // ---- Ground, pavement, markings ----
  const S = STEPWELL, hole = new THREE.Path([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => new THREE.Vector2(S.x + a * S.outer, -S.z + b * S.outer)));
  const holed = (x0: number, x1: number, z0: number, z1: number, y: number) => { const s = new THREE.Shape([new THREE.Vector2(x0, -z1), new THREE.Vector2(x1, -z1), new THREE.Vector2(x1, -z0), new THREE.Vector2(x0, -z0)]); s.holes.push(hole); return new THREE.ShapeGeometry(s).rotateX(-Math.PI / 2).translate(0, y, 0); };
  const scaleUv = (g: THREE.BufferGeometry, k: number) => { const p = g.attributes.position, a = new Float32Array(p.count * 2); for (let i = 0; i < p.count; i++) { a[i * 2] = p.getX(i) / k; a[i * 2 + 1] = p.getZ(i) / k; } g.setAttribute('uv', new THREE.BufferAttribute(a, 2)); return g; };
  add(scaleUv(holed(-760, 460, -700, 760, 0), 13), wet(std('#8d9096', 0.8, 0, { map: tx.asphalt() })), 1, false);
  const pave = BLOCKS.map((b, i) => scaleUv(i ? (b.x0 === BRIDGE.x0 && b.z0 === -54 ? mergeGeometries([flat(b.x0, b.x1, b.z0, -BRIDGE.half, 0.03), flat(b.x0, b.x1, BRIDGE.half, b.z1, 0.03)])! : flat(b.x0, b.x1, b.z0, b.z1, 0.03)).toNonIndexed() : holed(b.x0, b.x1, b.z0, b.z1, 0.03).toNonIndexed(), 5));
  for (const g of pave) for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
  add(mergeGeometries(pave)!, wet(std('#a39a8d', 0.85, 0, { map: tx.paving() }), 0.75), 1, false);
  const curbA: THREE.BufferGeometry[] = [], curbB: THREE.BufferGeometry[] = [];
  for (const b of BLOCKS) for (let i = 0, n = 0; ; i += 3, n++) {
    const list = n % 2 ? curbA : curbB, W = b.x1 - b.x0, D = b.z1 - b.z0; if (i >= Math.max(W, D)) break; const gap = b.x0 === BRIDGE.x0 && b.z0 === -54 && i > 45 && i < 63;
    if (i < W) { const e = Math.min(i + 3, W); list.push(box(b.x0 + i, b.x0 + e, 0, 0.16, b.z0, b.z0 + 0.25), box(b.x0 + i, b.x0 + e, 0, 0.16, b.z1 - 0.25, b.z1)); }
    if (i < D && !gap) { const e = Math.min(i + 3, D); list.push(box(b.x0, b.x0 + 0.25, 0, 0.16, b.z0 + i, b.z0 + e), box(b.x1 - 0.25, b.x1, 0, 0.16, b.z0 + i, b.z0 + e)); }
  }
  add(mergeGeometries(curbA)!, std('#d9a21a', 0.7), 1, false); add(mergeGeometries(curbB)!, std('#1b1b1d', 0.7), 1, false);
  const marks: THREE.BufferGeometry[] = [], crossing = (v: number, list: { c: number; w: number }[]) => list.some(o => Math.abs(v - o.c) < o.w / 2 + 3);
  for (const Z of ZONES) {
    for (const rd of Z.rx) if (rd.c && !(Z.id !== 'metro' && Math.abs(rd.c) === 170 && Z.id === 'hitec')) for (let z = Z.z0 + 10; z < Z.z1 - 8; z += 7) if (!crossing(z, Z.rz)) marks.push(flat(rd.c - 0.1, rd.c + 0.1, z, z + 3, 0.02));
    for (const rd of Z.rz) if (!(Z.id === 'old' && rd.c === 170)) for (let x = Z.x0 + 10; x < Z.x1 - 8; x += 7) if (!crossing(x, Z.rx)) marks.push(flat(x, x + 3, rd.c - 0.1, rd.c + 0.1, 0.02));
    for (const a of Z.rx) for (const c of Z.rz.slice(1, 3)) if (!(Z.id === 'hitec' && a.c === -170)) for (const s of [-1, 1]) for (let i = -a.w / 2 + 1; i < a.w / 2 - 0.5; i += 1.1) marks.push(flat(a.c + i, a.c + i + 0.55, c.c + s * (c.w / 2 + 1.6) - 1.2, c.c + s * (c.w / 2 + 1.6) + 1.2, 0.02));
  }
  for (let x = BRIDGE.x0 + 4; x < BRIDGE.x1 - 4; x += 7) marks.push(flat(x, x + 3, -0.1, 0.1, 0.02));
  for (let i = 0; i < 16; i++) for (let j = 0; j < 2; j++) if ((i + j) % 2) marks.push(flat(162 + i, 163 + i, -1 + j, j, 0.022));
  add(mergeGeometries(marks)!, wet(std('#cfcabd', 0.75), 0.8), 1, false);

  // ---- Street lamps, wires, light pools ----
  const poles: THREE.BufferGeometry[] = [], heads: THREE.BufferGeometry[] = [], pools: THREE.Matrix4[] = [], wires: number[] = [];
  const pole = (x: number, z: number, nx: number, nz: number) => {
    poles.push(new THREE.CylinderGeometry(0.07, 0.11, 7, 6).translate(x, 3.5, z), box(Math.min(x, x + nx * 2) - 0.05, Math.max(x, x + nx * 2) + 0.05, 6.9, 7, Math.min(z, z + nz * 2) - 0.05, Math.max(z, z + nz * 2) + 0.05));
    heads.push(box(x + nx * 2 - 0.35, x + nx * 2 + 0.35, 6.78, 6.9, z + nz * 2 - 0.35, z + nz * 2 + 0.35));
    pools.push(new THREE.Matrix4().makeRotationX(-Math.PI / 2).setPosition(x + nx * 2, 0.045, z + nz * 2)); lamps.push({ x: x + nx * 2, y: 6.4, z: z + nz * 2, color: '#ffb765', power: 130 });
  };
  const wire = (a: number[], b: number[]) => { for (let i = 0; i < 8; i++) for (const k of [i, i + 1]) { const t = k / 8; wires.push(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - Math.sin(t * Math.PI) * 0.9, a[2] + (b[2] - a[2]) * t); } };
  for (const b of BLOCKS) {
    if (b.x0 === BRIDGE.x0 && b.z0 === -54) continue; // the bridge has its own lights
    let last: number[] | null = null;
    for (let z = b.z0 + 9; z < b.z1 - 4; z += 26) { pole(b.x0 + 0.8, z, -1, 0); pole(b.x1 - 0.8, z + 8 < b.z1 - 3 ? z + 8 : z, 1, 0); const p = [b.x0 + 0.8, 7, z]; if (last) for (let k = 0; k < 3; k++) wire([last[0], last[1] - k * 0.35, last[2]], [p[0], p[1] - k * 0.35, p[2]]); last = p; }
    for (let x = b.x0 + 16; x < b.x1 - 8; x += 27) { pole(x, b.z0 + 0.8, 0, -1); pole(x + 6, b.z1 - 0.8, 0, 1); }
  }
  add(mergeGeometries(poles.map(g => g.index ? g : g))!, std('#3c4246', 0.6, 0.4));
  const lampM = new THREE.MeshBasicMaterial({ color: '#ffc27a' }); nightMats.push({ m: lampM, k: 6, day: 0.5 }); add(mergeGeometries(heads)!, lampM, 0, false);
  const poolM = new THREE.MeshBasicMaterial({ map: tx.glowDot(), color: '#ff9c45', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }); const poolI = inst(new THREE.PlaneGeometry(17, 17), poolM, pools); poolI.castShadow = false; poolI.receiveShadow = false;
  const wg = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(wires, 3)), wl = new THREE.LineSegments(wg, new THREE.LineBasicMaterial({ color: '#0c0d10' })); wl.layers.set(1); group.add(wl);

  // ---- Metro line ----
  const conc = std('#8e8c86', 0.9), metro: THREE.BufferGeometry[] = [box(-4.6, 4.6, 9, 10.2, -176, 176), box(-4.6, -4.3, 10.2, 11.3, -176, 176), box(4.3, 4.6, 10.2, 11.3, -176, 176)];
  for (const p of PILLARS) metro.push(box(-1.1, 1.1, 0, 7.4, p.z - 1.3, p.z + 1.3), box(-3.6, 3.6, 7.4, 9, p.z - 1.3, p.z + 1.3));
  add(mergeGeometries(metro)!, conc);
  for (const p of PILLARS) for (const s of [-1, 1]) add(quad(1.5, 0.95, s * 1.12, 2.7, p.z, s * Math.PI / 2), glowMat(tx.board([String(p.no)], '#f0c419', '#14110a', 256, 160), 1.1, 0.9), 1, false);
  const strip = new THREE.MeshBasicMaterial({ color: '#36e2d0' }); nightMats.push({ m: strip, k: 2.4, day: 0.35 }); add(mergeGeometries([box(-4.68, -4.6, 9.2, 9.32, -176, 176), box(4.6, 4.68, 9.2, 9.32, -176, 176)])!, strip, 0, false);
  const trainState = { z: 0, v: 0 }, train = new THREE.Group(); group.add(train);
  for (let i = 0; i < 4; i++) { add(box(-1.5, 1.5, 10.5, 13.6, i * 17 - 34, i * 17 - 17.6), std('#d7dbdf', 0.35, 0.5), 0, true, train); const w = new THREE.MeshBasicMaterial({ color: '#ffe9c2' }); nightMats.push({ m: w, k: 2, day: 0.6 }); add(box(-1.53, 1.53, 11.7, 12.8, i * 17 - 33, i * 17 - 18.6), w, 0, false, train); }

  // ---- Theatre, garage, stalls ----
  const mats: Record<string, THREE.Material> = { plaster: std('#8f4a3a'), dark: std('#2c2a29'), stone: std('#a08d74', 0.9, 0, { map: tx.stone() }), metal: std('#59636b', 0.45, 0.6), wood: std('#6a4526', 0.8), seat: std('#6e1020', 0.9) };
  for (const k of Object.keys(mats)) { const gs = slabs.filter(s => s.mat === k).map(s => { const g = box(s.x0, s.x1, s.y0, s.y1, s.z0, s.z1); return k === 'stone' ? scaleBox(g) : g; }); if (gs.length) add(mergeGeometries(gs)!, mats[k]); }
  function scaleBox(g: THREE.BufferGeometry) { const p = g.attributes.position, n = g.attributes.normal, a = g.attributes.uv as THREE.BufferAttribute; for (let i = 0; i < p.count; i++) a.setXY(i, (Math.abs(n.getX(i)) > 0.5 ? p.getZ(i) : p.getX(i)) / 4, (Math.abs(n.getY(i)) > 0.5 ? p.getZ(i) : p.getY(i)) / 4); return g; }
  const X = Math.PI / 2;
  add(quad(26, 6.5, -13.4, 9.6, 0, X), glowMat(tx.marquee(), 1.25, 0.8), 0, false); add(box(-14, -13.45, 6.2, 13, -13.2, 13.2), std('#2a1210'), 0);
  add(box(-14, -10.6, 5.4, 5.9, -14, 14), std('#5a1d18')); const bulbs = new THREE.MeshBasicMaterial({ color: '#ffd890' }); nightMats.push({ m: bulbs, k: 3.4, day: 0.6 });
  inst(new THREE.SphereGeometry(0.11, 6, 5), bulbs, Array.from({ length: 34 }, (_, i) => new THREE.Matrix4().setPosition(-10.55, 5.65, -13.6 + i * 0.825)), 0).castShadow = false;
  for (const z of [-8, 0, 8]) lamps.push({ x: -10.5, y: 5, z, color: '#ff8a4a', power: 90 });
  const ps = tx.posters(), posterM = new THREE.MeshStandardMaterial({ map: ps, emissiveMap: ps, emissive: '#fff', roughness: 0.8 }); nightMats.push({ m: posterM, k: 0.55, day: 0.05 });
  for (let i = 0; i < 6; i++) posterG.push(quad(3, 4.4, -13.94, 2.7, [-19.5, -15.6, -11.7, 11.7, 15.6, 19.5][i], X, [(i % 4) / 4, i < 4 ? 0.5 : 0, 0.25, 0.5]));
  for (let i = 0; i < 4; i++) posterG.push(quad(2, 3, -23.7, 2.2, -19 + i * 4, X, [i / 4, 0, 0.25, 0.5]));
  add(mergeGeometries(posterG)!, posterM, 0, false);
  add(quad(16, 4.8, -13.93, 2.4, 0, X), std('#59636b', 0.5, 0.5, { map: tx.canvas(512, 256, c => { c.fillStyle = '#8b949a'; c.fillRect(0, 0, 512, 256); c.fillStyle = 'rgba(0,0,0,.35)'; for (let y = 0; y < 256; y += 10) c.fillRect(0, y, 512, 3); }) }));
  const sym = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, color: new THREE.Color(1.6, 1.6, 1.6) }), symMesh = add(quad(2, 2, -13.88, 2, 0, X), sym, 0, false), symTex = SYMBOLS.map(s => tx.symbolTex(s)); sym.map = symTex[0]; symMesh.receiveShadow = false;
  add(quad(5, 2.4, -18, 2.6, 21.46, Math.PI), glowMat(tx.board(['SHOW TIMES', 'read closely'], '#14213a'), 1, 0.7), 0, false);
  add(box(-23.75, -23.55, 1, 2.4, 13.2, 14.8), mats.metal); const led = new THREE.MeshBasicMaterial({ color: '#ff3020' }); add(box(-23.55, -23.5, 2.1, 2.2, 13.9, 14.1), led, 0, false);
  add(new THREE.CylinderGeometry(0.55, 0.55, 0.16, 20).rotateX(X).translate(-28.5, 2.2, 12.4), mats.metal); add(new THREE.CylinderGeometry(0.55, 0.55, 0.16, 20).rotateX(X).translate(-28.5, 1.7, 13.2), mats.metal);
  add(box(-12.8, -11.4, 0, 2, -27.8, -26.4), std('#4c6b52', 0.6, 0.3)); // transformer
  const cable = new THREE.CatmullRomCurve3([[-12.8, 1.6, -26.8], [-15, 0.3, -25], [-18, 0.15, -23.4], [-20.7, 1.2, -22.15], [-20.6, 2.9, -22.12], [-17.4, 2.9, -22.12]].map(p => new THREE.Vector3(...p as [number, number, number])));
  const cableM = new THREE.MeshBasicMaterial({ color: '#d9861a' }); add(new THREE.TubeGeometry(cable, 40, 0.05, 6), cableM, 0, false);
  lamps.push({ x: -19, y: 3.4, z: -23.6, color: '#ff9a3c', power: 45 }); let power = false; const pw = () => power;
  for (const [x, z] of [[-19, -10], [-19, 12], [-30, 10], [-38, 0]]) lamps.push({ x, y: 5.5, z, color: '#ffc88a', power: 120, on: pw });
  lamps.push({ x: -20, y: 2.5, z: 14, color: '#ff6a40', power: 16 });
  const screenC = document.createElement('canvas'); screenC.width = 512; screenC.height = 288; const screenT = new THREE.CanvasTexture(screenC), screenM = new THREE.MeshBasicMaterial({ map: screenT }); screenT.colorSpace = THREE.SRGBColorSpace; add(quad(19, 9, -49.4, 6, 0, X), screenM, 0, false);
  add(quad(18, 2.4, 25.95, 7.4, 25, -X), glowMat(tx.board(["RAFIQ'S GARAGE", 'రిపేర్ · PAINT · TUNING'], '#0a4a52', '#ffd26a', 1536, 220), 1.8, 0.8), 0, false);
  for (const [x, z] of [[33, 18], [33, 32], [43, 25]]) lamps.push({ x, y: 5.6, z, color: '#dff1ff', power: 110 }); const tube = new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 3.4, 3.6) }); add(mergeGeometries([18, 25, 32].map(z => box(30, 46, 6.2, 6.3, z - 0.1, z + 0.1)))!, tube, 0, false);
  add(quad(7, 1.8, 16.94, 5.2, -41, -X), glowMat(tx.board(["SALMA'S IRANI CAFE", 'చాయ్ · ఉస్మానియా'], '#6a1a12', '#ffe6b8', 1024, 260), 1.7, 0.8), 0, false); lamps.push({ x: 13.5, y: 3.6, z: -41, color: '#ffc06a', power: 80 });
  for (const z of [-47, -35]) { add(new THREE.CylinderGeometry(0.55, 0.55, 0.05, 16).translate(12.8, 0.75, z), std('#a5937a', 0.7)); add(new THREE.CylinderGeometry(0.05, 0.05, 0.75, 6).translate(12.8, 0.37, z), mats.metal); }
  const cloth: THREE.BufferGeometry[] = [], fruit: THREE.Matrix4[] = [], fc: THREE.Color[] = [], strings: number[] = [];
  for (let i = 0; i < 6; i++) for (const z of [31, 46]) {
    const x = -68 + i * 9.2; cloth.push(tinted(new THREE.ConeGeometry(3.4, 1.2, 4, 1, true).rotateY(Math.PI / 4).translate(x, 3.2, z), new THREE.Color(['#d8432f', '#f2a11f', '#0a7f86', '#c81e6f'][(i + (z > 40 ? 1 : 0)) % 4])));
    for (let k = 0; k < 44; k++) { fruit.push(new THREE.Matrix4().makeScale(0.1, 0.1, 0.1).setPosition(x - 1.7 + (k % 11) * 0.34, 1.07 + r() * 0.12, z - 0.8 + Math.floor(k / 11) * 0.5)); fc.push(new THREE.Color(['#e0641a', '#f2c21f', '#b3202a', '#5f9b2e'][(k % 11) >> 2])); }
    if (i % 2 === 0) lamps.push({ x, y: 2.7, z, color: '#ffc27a', power: 40 });
  }
  add(mergeGeometries(cloth)!, new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.9 })); const fi = inst(new THREE.SphereGeometry(1, 7, 6), std('#fff', 0.6), fruit); fc.forEach((c, i) => fi.setColorAt(i, c));
  const fairy: THREE.Matrix4[] = []; for (let l = 0; l < 7; l++) for (let i = 0; i <= 26; i++) { const t = i / 26; fairy.push(new THREE.Matrix4().setPosition(-74 + l * 9.2, 6.2 - Math.sin(t * Math.PI) * 1.4, 26 + t * 26)); } inst(new THREE.SphereGeometry(0.07, 5, 4), bulbs, fairy, 0).castShadow = false; void strings;
  add(quad(3.4, 1.7, -13, 2.6, 41.6, X), glowMat(tx.board(['PARCEL OFFICE', 'పార్సిల్'], '#7a2c12', '#ffe2b0', 512, 256), 1.5, 0.9), 0, false); add(box(-13.4, -13.05, 0, 3.6, 39.8, 43.4), mats.wood);

  // ---- Inside the Talkies and the garage ----
  const drape = (z0: number, z1: number) => { const g = new THREE.PlaneGeometry(z1 - z0, 11, 48, 1).rotateY(X).translate(-48.9, 6.2, (z0 + z1) / 2), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setX(i, -48.9 + Math.sin(p.getZ(i) * 5.5) * 0.22); g.computeVertexNormals(); return g; };
  add(mergeGeometries([drape(-20, -9.6), drape(9.6, 20)])!, new THREE.MeshStandardMaterial({ color: '#8c1226', roughness: 0.65, side: THREE.DoubleSide })); add(box(-49, -47.6, 10.7, 12.4, -20, 20), std('#6d0f20', 0.7)); add(box(-49.4, -45.6, 0, 0.7, -12, 12), mats.wood);
  const brass = std('#b98a3a', 0.35, 0.8), ribs: THREE.BufferGeometry[] = [], dado: THREE.BufferGeometry[] = [], sconce: THREE.BufferGeometry[] = [];
  for (let x = -44; x <= -28; x += 4) for (const s of [-1, 1]) { ribs.push(box(x - 0.25, x + 0.25, 0, 12, s * 21.4 - 0.2, s * 21.4 + 0.2)); sconce.push(box(x + 1.85, x + 2.15, 3.4, 4.1, s * 21.35 - 0.12, s * 21.35 + 0.12)); }
  for (const z of [-17, -9, 9, 17]) { ribs.push(box(-14.8, -14.5, 0, 12, z - 0.3, z + 0.3)); sconce.push(box(-14.75, -14.5, 3.2, 3.9, z + 1.4, z + 1.7)); } dado.push(box(-14.62, -14.5, 0, 1.2, -21.5, 21.5), box(-23.75, -23.63, 0, 1.2, -21.5, -3), box(-23.75, -23.63, 0, 1.2, 3, 21.5), box(-49.5, -24.2, 0, 1.2, 21.38, 21.5), box(-49.5, -24.2, 0, 1.2, -21.5, -21.38));
  add(mergeGeometries(ribs)!, brass); add(mergeGeometries(dado)!, mats.wood); const scM = new THREE.MeshBasicMaterial({ color: '#ffd08a' }); add(mergeGeometries(sconce)!, scM, 0, false);
  add(quad(4, 0.9, -15.35, 2.2, -6, -X), glowMat(tx.board(['TICKETS · టికెట్లు'], '#5a1420', '#ffe2ae', 1024, 220), 1.1, 0.8), 0, false);
  const tyre: THREE.Matrix4[] = []; for (const [x, z, n] of [[47.6, 13, 5], [46.4, 13.6, 4], [48.2, 36.4, 4], [28, 38.6, 3]]) for (let i = 0; i < n; i++) tyre.push(new THREE.Matrix4().makeRotationX(X).setPosition(x + (i % 2) * 0.05, 0.14 + i * 0.26, z)); inst(new THREE.TorusGeometry(0.36, 0.14, 8, 18), std('#141416', 0.9), tyre, 0);
  const drums: THREE.BufferGeometry[] = [], tools: THREE.BufferGeometry[] = []; for (const [x, z] of [[49, 20], [49, 21.2], [48.8, 22.4], [28.2, 11.2]]) drums.push(new THREE.CylinderGeometry(0.42, 0.42, 1.2, 16).translate(x, 0.6, z)); add(mergeGeometries(drums)!, std('#1c5f8a', 0.5, 0.4));
  for (let i = 0; i < 26; i++) tools.push(box(37 + i * 0.4, 37.12 + i * 0.4, 1.7 + (i % 3) * 0.1, 2.4 + (i % 4) * 0.12, 39.3, 39.42)); add(mergeGeometries(tools)!, std('#c4cace', 0.3, 0.9)); add(box(36.6, 47.6, 1.5, 3.1, 39.4, 39.48), std('#c9701a', 0.7));
  add(mergeGeometries([box(38, 44, 0, 0.12, 21, 21.7), box(38, 44, 0, 0.12, 23.2, 23.9), box(40.6, 41.4, 0, 3.4, 19.6, 20), box(40.6, 41.4, 0, 3.4, 24.9, 25.3)])!, std('#d9a21a', 0.5, 0.4));
  add(quad(1.5, 2.2, 49.44, 2.6, 16, -X, [0, 0.5, 0.25, 0.5]), posterM, 0, false); add(quad(1.5, 2.2, 49.44, 2.6, 34, -X, [0.75, 0, 0.25, 0.5]), posterM, 0, false);

  // ---- Stepwell ----
  const st: THREE.BufferGeometry[] = [], n = 16;
  for (let i = 0; i < n; i++) { const o = S.outer - (i * (S.outer - S.inner)) / n, o2 = S.outer - ((i + 1) * (S.outer - S.inner)) / n, y = -((i + 0.5) * S.depth) / n, h = S.depth / n;
    st.push(box(S.x - o, S.x + o, y - h, y, S.z - o, S.z - o2), box(S.x - o, S.x + o, y - h, y, S.z + o2, S.z + o), box(S.x - o, S.x - o2, y - h, y, S.z - o2, S.z + o2), box(S.x + o2, S.x + o, y - h, y, S.z - o2, S.z + o2)); }
  st.push(box(S.x - S.inner, S.x + S.inner, -9, -8, S.z - S.inner, S.z + S.inner), box(S.x - 2.6, S.x + 2.6, -8, -3.6, S.z - 6, S.z - 4.6));
  add(mergeGeometries(st.map(scaleBox))!, mats.stone, 1);
  const doorM = new THREE.MeshBasicMaterial({ color: '#2fd8c4' }); add(mergeGeometries([box(S.x - 1.4, S.x - 1.32, -8, -4.6, S.z - 4.6, S.z - 4.54), box(S.x + 1.32, S.x + 1.4, -8, -4.6, S.z - 4.6, S.z - 4.54), box(S.x - 1.4, S.x + 1.4, -4.68, -4.6, S.z - 4.6, S.z - 4.54)])!, doorM, 1, false); doorM.color.multiplyScalar(1.8);
  add(box(S.x - 1.3, S.x + 1.3, -8, -4.7, S.z - 4.62, S.z - 4.55), std('#1f2a2c', 0.4, 0.6), 1); lamps.push({ x: S.x, y: -4.5, z: S.z - 1.5, color: '#36e2d0', power: 60 });
  for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { add(mergeGeometries([new THREE.CylinderGeometry(0.35, 0.45, 4, 10).translate(S.x + a * 17.5, 2, S.z + b * 17.5), box(S.x + a * 17.5 - 0.7, S.x + a * 17.5 + 0.7, 4, 4.4, S.z + b * 17.5 - 0.7, S.z + b * 17.5 + 0.7)].map(g => g.toNonIndexed()))!, mats.stone); lamps.push({ x: S.x + a * 17.5, y: 4.8, z: S.z + b * 17.5, color: '#ffb765', power: 50 }); }
  // trees
  const trunk: THREE.BufferGeometry[] = [], leaf: THREE.Matrix4[] = []; const tree = (x: number, z: number) => { const h = 3 + r() * 2; trunk.push(new THREE.CylinderGeometry(0.16, 0.3, h, 7).translate(x, h / 2, z)); for (let k = 0; k < 9; k++) { const s = 0.9 + r() * 1.1; leaf.push(new THREE.Matrix4().makeRotationY(r() * 6).scale(new THREE.Vector3(s, s * 0.75, s)).setPosition(x + (r() - 0.5) * 3.4, h + r() * 1.9, z + (r() - 0.5) * 3.4)); } };
  for (let i = 0; i < 26; i++) { const x = -157 + r() * 62, z = -141 + r() * 70; if (Math.max(Math.abs(x - S.x), Math.abs(z - S.z)) > 21 && Math.hypot(x + 101, z + 76) > 4) tree(x, z); }
  for (const [x, z] of [[-70, -100], [-66, -76], [-20, -76], [-22, -102], [-60, -88], [-16, -88]]) tree(x, z);
  add(mergeGeometries(trunk)!, std('#4a3826')); inst(new THREE.IcosahedronGeometry(1, 1), std('#2c5a34', 0.95, 0, { flatShading: true }), leaf, 0);

  // ---- Clock tower and water tank ----
  const C = CLOCK, clk = [box(C.x - 3.5, C.x + 3.5, 0, 6, C.z - 3.5, C.z + 3.5), box(C.x - 2.7, C.x + 2.7, 6, 28, C.z - 2.7, C.z + 2.7), box(C.x - 3.3, C.x + 3.3, 28, 35, C.z - 3.3, C.z + 3.3), box(C.x - 3.8, C.x + 3.8, 27.4, 28, C.z - 3.8, C.z + 3.8), box(C.x - 3.8, C.x + 3.8, 35, 35.6, C.z - 3.8, C.z + 3.8)].map(g => scaleBox(g).toNonIndexed());
  clk.push(new THREE.SphereGeometry(3, 16, 10, 0, 7, 0, X).translate(C.x, 35.6, C.z).toNonIndexed(), new THREE.ConeGeometry(0.3, 3, 8).translate(C.x, 40, C.z).toNonIndexed()); add(mergeGeometries(clk)!, std('#d9c39a', 0.85, 0, { map: tx.stone() }));
  const faceT = tx.canvas(256, 256, c => { c.fillStyle = '#fff3d0'; c.beginPath(); c.arc(128, 128, 126, 0, 7); c.fill(); c.strokeStyle = '#2a1a0c'; c.lineWidth = 9; c.stroke(); c.lineWidth = 10; for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; c.beginPath(); c.moveTo(128 + Math.cos(a) * 92, 128 + Math.sin(a) * 92); c.lineTo(128 + Math.cos(a) * 112, 128 + Math.sin(a) * 112); c.stroke(); } });
  const faceM = glowMat(faceT, 1.7, 0.9); for (let i = 0; i < 4; i++) { const a = i * X; const g = new THREE.CircleGeometry(2.6, 28).translate(0, 31.5, 3.34).rotateY(a).translate(C.x, 0, C.z); add(g, faceM, 0, false); }
  lamps.push({ x: C.x + 6, y: 3, z: C.z + 6, color: '#ffc27a', power: 90 }, { x: C.x - 6, y: 3, z: C.z - 6, color: '#ffc27a', power: 90 });
  const T = TANK, tk: THREE.BufferGeometry[] = []; for (const a of [-5, 5]) for (const b of [-5, 5]) tk.push(new THREE.CylinderGeometry(0.45, 0.6, 18, 8).translate(T.x + a, 9, T.z + b)); for (const y of [6, 12]) tk.push(box(T.x - 5, T.x + 5, y, y + 0.4, T.z - 5.2, T.z - 4.8), box(T.x - 5, T.x + 5, y, y + 0.4, T.z + 4.8, T.z + 5.2), box(T.x - 5.2, T.x - 4.8, y, y + 0.4, T.z - 5, T.z + 5), box(T.x + 4.8, T.x + 5.2, y, y + 0.4, T.z - 5, T.z + 5));
  tk.push(new THREE.CylinderGeometry(8, 6, 3, 24).translate(T.x, 19.5, T.z), new THREE.CylinderGeometry(8, 8, 5, 24).translate(T.x, 23.5, T.z), new THREE.ConeGeometry(8.3, 2.4, 24).translate(T.x, 27.2, T.z)); add(mergeGeometries(tk)!, std('#9fb0b4', 0.8)); lamps.push({ x: T.x, y: 14, z: T.z + 10, color: '#cfe8ff', power: 120 });
  const beacon = new THREE.MeshBasicMaterial({ color: '#ff2a1a' }); add(new THREE.SphereGeometry(0.4, 8, 6).translate(T.x, 28.6, T.z), beacon, 0, false);

  // ---- Skyline beyond the ring road ----
  const far: THREE.BufferGeometry[] = []; const fr = rng(99);
  for (let i = 0; i < 1100; i++) { const x = -740 + fr() * 1140, z = -660 + fr() * 1380, w = 16 + fr() * 20, h = (12 + fr() ** 2 * 85) * (z > 190 ? 0.32 : 1); if (onLand(x, z, w / 2 + 14) || !onLand(x, z, 150) && z > -430 || (x > -215 && x < 215 && z > -440 && z < 0) || x > 190 || fr() < 0.45 || (z < -430 && z < -560)) continue; for (const [dx, dz, ry] of [[w / 2, 0, X], [-w / 2, 0, -X], [0, w / 2, 0], [0, -w / 2, Math.PI]]) far.push(tinted(quad(w, h, x + dx, h / 2, z + dz, ry, [Math.floor(fr() * 8) / 8, 0, Math.round(w / 4) / 8, h / 28]), tints[6])); }
  const ft = tx.facade(2), farM = new THREE.MeshStandardMaterial({ map: ft.map, emissiveMap: ft.glow, emissive: '#fff', vertexColors: true }); nightMats.push({ m: farM, k: 1.1, day: 0 }); add(mergeGeometries(far)!, farM, 0, false);
  const barrier = [box(-179.6, 179.6, 0, 0.18, -188, -187.6), box(179.4, 180, 0, 1.1, -188, -179.4), box(179.4, 180, 0, 1.1, 179.4, 499), box(-179.8, 180, 0, 1.1, 498.4, 499), box(-180, -179.4, 0, 1.1, 179.4, 499), box(-518.6, -179.4, 0, 1.1, 179.4, 180), box(-518.6, -518, 0, 1.1, -180, 180), box(-518.6, -179.4, 0, 1.1, -180, -179.4), box(-180, -179.4, 0, 1.1, -188, -179.4)]; add(mergeGeometries(barrier)!, conc);

  const kit = { add, box, quad, flat, std, glowMat, scaleBox, inst, tinted, lamps, nightMats, mats, group, zoneG, water: wet(std('#0c2a30', 0.12, 0.2), 2) }, landmarks = buildLandmarks(kit), uppal = buildUppal(kit); add(scaleUv(flat(HUSSAIN_SAGAR.x0 - 60, HUSSAIN_SAGAR.x1 + 60, HUSSAIN_SAGAR.z0, HUSSAIN_SAGAR.z1, 0.02), 13), landmarks.water, 1, false);

  // ---- Archive ----
  const A = ARCHIVE; add(scaleBox(box(A.x - 16, A.x + 16, -0.5, 0, A.z - 18, A.z + 18)), std('#6b6458', 0.35, 0.2, { map: tx.stone() }), 1);
  const line = new THREE.CatmullRomCurve3([[-11, -8], [-11, -11.5], [0, -11.5], [11, -11.5], [11, -8]].map(([x, z]) => new THREE.Vector3(A.x + x, 0.03, A.z + z)), false, 'catmullrom', 0.05);
  const pulse = { value: -1 }, open = { value: 0 }, lineM = new THREE.ShaderMaterial({ uniforms: { p: pulse, o: open }, vertexShader: 'varying float u; void main(){ u = uv.x; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'uniform float p, o; varying float u; void main(){ float g = p < 0. ? 0. : smoothstep(.12, 0., p - u) * step(u, p); vec3 c = vec3(.02,.1,.1) + vec3(.2,1.7,1.5) * max(g, o); gl_FragColor = vec4(c, 1.); }' }); add(new THREE.TubeGeometry(line, 80, 0.08, 6), lineM, 0, false);
  LEVERS.forEach(l => { add(box(l.x - 0.4, l.x + 0.4, 0, 1, l.z - 0.4, l.z + 0.4), mats.metal); add(box(l.x - 0.05, l.x + 0.05, 1, 1.9, l.z - 0.05, l.z + 0.05).translate(0, 0, 0), std('#d9861a', 0.4, 0.5)); lamps.push({ x: l.x, y: 3.5, z: l.z, color: '#ffb765', power: 35 }); });
  add(new THREE.CylinderGeometry(3, 3, 0.8, 40).rotateX(X).translate(A.x, 3.2, A.z - 17.6), std('#6d7a80', 0.3, 0.8)); const vaultM = new THREE.MeshBasicMaterial({ color: '#0f4a46' }); add(new THREE.TorusGeometry(2.4, 0.12, 8, 48).translate(A.x, 3.2, A.z - 17.1), vaultM, 0, false);
  add(quad(3.4, 3.4, A.x, 3.2, A.z - 17.14, 0), new THREE.MeshBasicMaterial({ map: tx.symbolTex('Ⅸ', '#ffb545'), transparent: true }), 0, false); lamps.push({ x: A.x, y: 5, z: A.z - 13, color: '#36e2d0', power: 70 }, { x: A.x, y: 5, z: A.z + 11, color: '#ffb765', power: 50 });

  // ---- Tickets and the marked pillar ----
  const tk2 = tx.canvas(256, 128, c => { c.fillStyle = '#ffd27a'; c.fillRect(0, 0, 256, 128); c.fillStyle = '#5a1420'; c.font = `800 44px ${tx.FONT}`; c.fillText('ADMIT 1', 28, 80); c.setLineDash([6, 6]); c.strokeStyle = '#5a1420'; c.lineWidth = 4; c.beginPath(); c.moveTo(216, 0); c.lineTo(216, 128); c.stroke(); });
  const ticketM = new THREE.MeshBasicMaterial({ map: tk2, side: THREE.DoubleSide, color: new THREE.Color(1.5, 1.5, 1.5) }), ticketMeshes = TICKETS.map(t => { const m = add(new THREE.PlaneGeometry(0.62, 0.31), ticketM, 0, false); m.position.set(t.x, groundY(t.x, t.z) + 0.9, t.z); return m; });
  const markM = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, color: new THREE.Color(1.8, 1.8, 1.8) }), marksM = [-1, 1].map(s => { const m = add(quad(1.7, 1.7, s * 1.13, 1.3, 0, s * X), markM, 0, false); m.visible = false; return m; });

  let night = 1; const sctx = screenC.getContext('2d')!;
  group.updateMatrixWorld(true);
  group.traverse(o => { if (o !== train && o.parent !== train && !o.userData.moves && !ticketMeshes.includes(o as THREE.Mesh<any, any>)) { o.matrixAutoUpdate = false; } });
  marksM.forEach(m => (m.matrixAutoUpdate = true));
  return {
    group, lamps, ticketMeshes,
    setNight(v) { night = v; for (const { m, k, day } of nightMats) { const i = day + (k - day) * v; if ('emissiveIntensity' in m) m.emissiveIntensity = i; else m.color.setScalar(1).multiplyScalar(i).multiply(baseColor(m)); } poolM.opacity = 0.34 * v; },
    setSymbol(i) { sym.map = symTex[i]; sym.needsUpdate = true; },
    setPillar(no) { const p = PILLARS.find(q => q.no === no); marksM.forEach(m => { m.visible = !!p; if (p) m.position.z = p.z; }); },
    setPower(on) { power = on; led.color.set(on ? '#30ff70' : '#ff3020'); cableM.color.set('#ffa030').multiplyScalar(on ? 2.2 : 1); },
    setTickets(have) { ticketMeshes.forEach((m, i) => (m.visible = !have.includes(i))); },
    setLever(started, now, isOpen) { open.value = isOpen ? 1 : 0; pulse.value = started ? (now - started) / 3500 : -1; if (pulse.value > 2.1) pulse.value = -1; vaultM.color.set('#36e2d0').multiplyScalar(isOpen ? 2.5 : 0.3); },
    train: trainState,
    tick(t, now, eye) {
      train.position.z = trainAt(now).z; Object.assign(trainState, trainAt(now)); landmarks.tick(t); if (eye) uppal.visible = Math.hypot(Math.max(UPPAL.x0 - eye.x, 0), Math.max(Math.abs(eye.z) - 420, 0)) < 280 && eye.x < 900; if (eye) for (const Z of ZONES) zoneG[Z.id].visible = Math.hypot(Math.max(Z.x0 - eye.x, 0, eye.x - Z.x1), Math.max(Z.z0 - eye.z, 0, eye.z - Z.z1)) < 300;
      ticketMeshes.forEach((m, i) => { m.rotation.y = t * 1.4 + i; m.position.y = groundY(TICKETS[i].x, TICKETS[i].z) + 0.9 + Math.sin(t * 2 + i) * 0.08; });
      beacon.color.setRGB(Math.sin(t * 3) > 0 ? 4 : 0.3, 0.1, 0.05); sym.opacity = 0.7 + 0.3 * Math.sin(t * 2.2);
      if (Math.floor(t * 12) !== lastF) { lastF = Math.floor(t * 12); drawScreen(t); }
    },
  };
  function baseColor(m: THREE.Material) { return (m.userData.base ??= m === lampM ? new THREE.Color('#ffc27a') : m === strip ? new THREE.Color('#36e2d0') : m === bulbs ? new THREE.Color('#ffd890') : new THREE.Color('#ffffff')) as THREE.Color; }
  function drawScreen(t: number) {
    sctx.fillStyle = power ? '#cfc4a8' : '#15130f'; sctx.fillRect(0, 0, 512, 288);
    if (power) { const n = 5 - (Math.floor(t) % 5); sctx.strokeStyle = '#2a2118'; sctx.lineWidth = 4; sctx.beginPath(); sctx.arc(256, 144, 105, 0, 7); sctx.moveTo(0, 144); sctx.lineTo(512, 144); sctx.moveTo(256, 0); sctx.lineTo(256, 288); sctx.stroke(); sctx.fillStyle = 'rgba(42,33,24,.3)'; sctx.beginPath(); sctx.moveTo(256, 144); sctx.arc(256, 144, 320, -X, -X + (t % 1) * 6.283); sctx.fill(); sctx.fillStyle = '#2a2118'; sctx.font = `800 150px ${tx.FONT}`; sctx.textAlign = 'center'; sctx.textBaseline = 'middle'; sctx.fillText(String(n), 256, 150); for (let i = 0; i < 7; i++) sctx.fillRect(Math.random() * 512, 0, 1, 288); }
    screenT.needsUpdate = true;
  }
}
let lastF = -1;
/** The train runs from end to end and waits ten seconds at each terminus. */
function trainAt(now: number) { const T = 40_000, p = (now % T) / T, leg = p < 0.5 ? p * 2 : 2 - p * 2, k = Math.max(0, Math.min(1, (leg - 0.125) / 0.75)), e = k * k * (3 - 2 * k); return { z: -140 + e * 280, v: k > 0 && k < 1 ? Math.sin(k * Math.PI) : 0 }; }
export { POIS };
