import * as THREE from 'three';
import { ARCHIVE, BOATS, DROPS, GARAGE, LAKES, LANDMARKS, NPCS, POIS, SPAWN, ROCK, SHORE, STEPWELL, THEATRE, TICKETS, TRIAL_GATES, WATER, clampLand, dist, groundY, hourAt, inArchive, npc, onWater, placeName, rainAt, rough } from '../../shared/world.ts';
import { Input } from './input.ts';
import type { LandmarkId, NpcId, PoiId, Vec2 } from '../../shared/world.ts';
import { VEHICLES, nextStyle, styleOf } from '../../shared/rules.ts';
import type { Peer, Pose, Profile, VehicleKind } from '../../shared/rules.ts';
import { buildCity } from './city.ts';
import { rayDistance, resolve } from './layout.ts';
import { Stage } from './stage.ts';
import type { Quality } from './stage.ts';
import { Person, Streets, VehicleModel, bubble, nameTag, standAt } from './actors.ts';
import { QUESTS, QUEST_KINDS } from '../../shared/quests.ts';
import { EMOJIS } from '../../shared/emotes.ts';
import { LINES, PASSERS } from './talk.ts';
import { openJob } from './jobs.ts';
import { openMap } from './map.ts';
import { nearestRoad, route } from './roads.ts';
import type { Surface } from './audio.ts';
import { FINALE, FRAGMENTS, PADS, PAD_HOLD, STORM, TASKS, doneTasks, riddlesOpen, task } from '../../shared/operation.ts';
import type { TermId } from '../../shared/operation.ts';
import { CELLS } from '../../shared/operation.ts';
import { Ops } from './ops.ts';
import { Terminal } from './term.ts';
import { finaleText, openOp, openVote, showEnding } from './opui.ts';
import { Control } from './host.ts';
import { Net } from './net.ts';
import { Sound } from './audio.ts';
import { UI, h, time } from './ui.ts';

const canvas = document.getElementById('view') as HTMLCanvasElement, stage = new Stage(canvas, (localStorage.getItem('nexus.quality') as Quality) || 'high'), city = buildCity(), streets = new Streets(), net = new Net(), sound = new Sound(), ui = new UI(net, sound);
const ops = new Ops(), term = new Terminal(ui, ops); let hosting: Control | null = null, first = false, endingShown = -1;
stage.scene.add(city.group, streets.group, ops.group);
const lerpA = (a: number, b: number, k: number) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k, clamp = THREE.MathUtils.clamp, params = new URLSearchParams(location.search), dev = import.meta.env.DEV;

// ---- State ----
const me = { x: SPAWN.x, y: 0, z: SPAWN.z, r: -Math.PI / 2, v: 0, vy: 0, hurt: 0 }, cam = { yaw: -Math.PI / 2, pitch: 0.16, dist: 4.4, idle: 9 };
type Ride = { kind: VehicleKind; s: number; x: number; y: number; vy: number; z: number; r: number; vx: number; vz: number; steer: number; model: VehicleModel; brake: boolean };
let ride: Ride | null = null, driving = false, riding = '', joined = false, photo = false, avatar = new Person('#c8762b'), trial: { gate: number; start: number } | null = null, slip = 0, stepT = 0, sentAt = 0, frozen = 0, busyAct = false;
stage.scene.add(avatar.root); avatar.root.visible = false;
const keys = new Set<string>(), peers = new Map<string, { peer: Peer; buf: { t: number; p: Pose }[]; person: Person; tag: THREE.Sprite; car: VehicleModel | null; x: number; z: number; r: number; v: number }>();
const under = () => inArchive(me.x), indoors = () => under() || [THEATRE, GARAGE].some(b => me.x > b.x0 && me.x < b.x1 && me.z > b.z0 && me.z < b.z1);

const people = NPCS.map(n => { const body = new Person(n.coat, n.seed, n.apron ?? ''); standAt(body, n.x, n.z, n.r); stage.scene.add(body.root); return { n, body, quietTill: 0, line: Math.floor(Math.random() * 3) }; });
const beam = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 40, 1, true).translate(0, 0.5, 0), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { c: { value: new THREE.Color() }, t: { value: 0 } }, vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'uniform vec3 c; uniform float t; varying vec2 u; void main(){ float a = pow(1. - u.y, 2.4) * (.55 + .25 * sin(u.y * 40. - t * 5.)); gl_FragColor = vec4(c, a); }' })); beam.visible = false; stage.scene.add(beam);
const head = new THREE.SpotLight('#ffe9c4', 0, 48, 0.5, 0.6, 1.3); stage.scene.add(head, head.target);

// ---- Input ----
let dragging = false; const input = new Input(ui, net); input.onShoot = () => void shoot(); input.onLook = (x, y) => { if (!joined) return; const k = photo ? 0.0011 : 0.0023; cam.yaw -= x * k; cam.pitch = clamp(cam.pitch + y * k, -0.75, 1.15); cam.idle = 0; };
canvas.addEventListener('click', () => { if (!joined || ui.busy) return; if (photo && document.pointerLockElement) return void shoot(); try { (canvas.requestPointerLock() as any)?.catch?.(() => {}); } catch { /* dragging still works */ } });
canvas.addEventListener('pointerdown', () => (dragging = true)); addEventListener('pointerup', () => (dragging = false));
addEventListener('mousemove', e => { if (!joined || ui.busy || !(document.pointerLockElement || dragging)) return; const k = (photo ? 0.0011 : 0.0023) * (document.pointerLockElement ? 1 : 1.8); cam.yaw -= e.movementX * k; cam.pitch = clamp(cam.pitch + e.movementY * k, -0.75, 1.15); cam.idle = 0; });
addEventListener('wheel', e => { if (!ui.busy) cam.dist = clamp(cam.dist + Math.sign(e.deltaY) * 0.5, 2.4, 9); }); addEventListener('blur', () => keys.clear());
addEventListener('keydown', e => {
  if (!joined) return;
  if (!ui.chatInput.hidden) { if (e.key === 'Enter') { if (ui.chatInput.value.trim()) net.chat(ui.chatInput.value); ui.chatInput.value = ''; } if (e.key === 'Enter' || e.key === 'Escape') { ui.chatInput.hidden = true; ui.chatInput.blur(); } e.stopPropagation(); return; }
  if (e.code === 'Tab') { e.preventDefault(); if (e.repeat) return; } if (ui.busy) { if (/^Digit[1-9]$/.test(e.code) && !(e.target instanceof HTMLInputElement) && ui.digit(Number(e.code[5]) - 1)) return e.preventDefault(); if (['Escape'].includes(e.key) || (e.code === 'KeyM' && document.querySelector('.mapview')) || (e.code === 'KeyB' && document.querySelector('.emo')) || (e.code === 'Tab' && document.querySelector('.panel.paper .board, .panel.paper .album'))) ui.close(); return; }
  if (['Space', 'ArrowUp', 'ArrowDown'].includes(e.code)) e.preventDefault(); if (e.repeat) return; keys.add(e.code);
  switch (e.code) { case 'KeyE': void use(); break; case 'KeyF': toggleRide(); break; case 'KeyV': if (driving || riding) ui.toast('You are already on the road.', true); else if (under()) ui.toast('No signal down here.', true); else ui.call(); break; case 'KeyC': setPhoto(!photo); break; case 'KeyL': ui.ranks(); break; case 'KeyH': sound.play('horn'); break; case 'KeyX': if (trial) { trial = null; void net.act('endtrial'); ui.toast('Race abandoned'); } else if (net.profile.job) void net.act('dropjob').then(r => ui.say(r)); break;
    case 'KeyM': showMap(); break; case 'KeyO': openOp(ui, w => setWay(w)); break; case 'KeyG': if (!photo) { first = !first; ui.toast(first ? 'First person. Press G to go back.' : 'Third person'); } break; case 'KeyB': ui.emotes(); break; case 'Digit1': case 'Digit2': case 'Digit3': case 'Digit4': case 'Digit5': case 'Digit6': case 'Digit7': case 'Digit8': net.emote(EMOJIS[Number(e.code[5]) - 1]); break;
    case 'Tab': ui.board(); break; case 'Enter': ui.chatInput.hidden = false; keys.clear(); document.exitPointerLock?.(); setTimeout(() => ui.chatInput.focus()); break; case 'Escape': photo ? setPhoto(false) : ui.menu(stage.quality); break; }
}, true);
addEventListener('keyup', e => keys.delete(e.code)); document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement && joined && !ui.busy && !photo && document.hasFocus()) ui.menu(stage.quality); });
ui.onOpBoard = () => openOp(ui, w => setWay(w)); ui.onClose = () => { term.close(); keys.clear(); sound.hush(); }; ui.onQuality = q => { localStorage.setItem('nexus.quality', q); stage.setQuality(q as Quality); };
const down = (...c: string[]) => c.some(k => keys.has(k));

// ---- Vehicles ----
const came: Partial<Record<VehicleKind, number>> = {};
// ---- Boats: anyone may take one that is tied up ----
const moored = BOATS.map((b, s) => { const m = new VehicleModel('boat', b.paint, s); stage.scene.add(m.root); return m; }); let parked: Ride | null = null;
const taken = (s: number) => (ride?.kind === 'boat' && ride.s === s) || [...peers.values()].some(o => o.peer.pose.k === 'boat' && o.peer.pose.s === s);
/** The boat close enough to step into, or -1. */
const boatNear = () => (me.z > -178 ? -1 : BOATS.findIndex((b, s) => dist(b, me) < 7.5 && !taken(s)));
function board(s: number) { const b = BOATS[s]; parked = ride; ride = { kind: 'boat', s, x: b.x, y: 0, vy: 0, z: b.z, r: -Math.PI / 2, vx: 0, vz: 0, steer: 0, brake: false, model: new VehicleModel('boat', b.paint, s) }; stage.scene.add(ride.model.root); driving = true; photo && setPhoto(false); sound.play('door'); ui.toast(`You take the ${styleOf('boat', s).name}. Come back to the promenade to get out.`); }
function leaveBoat() { if (ride?.kind !== 'boat') return; stage.scene.remove(ride.model.root); ride = parked; parked = null; driving = false; }
function moorings(dt: number, t: number) { const c = stage.camera.position; moored.forEach((m, s) => { m.root.visible = Math.hypot(BOATS[s].x - c.x, BOATS[s].z - c.z) < 240 && !taken(s); if (!m.root.visible) return; m.place(BOATS[s].x, 0, BOATS[s].z, -Math.PI / 2, dt, t, 0); m.animate(dt, 0, 0, false); }); }
/** Keeps a boat on the lake and off the rock. Returns the direction it was pushed, if any. */
function clampWater(p: { x: number; z: number }): { x: number; z: number } | null {
  const x = clamp(p.x, WATER.x0, WATER.x1), z = clamp(p.z, WATER.z0, WATER.z1); let n = x !== p.x || z !== p.z ? { x: Math.sign(x - p.x), z: Math.sign(z - p.z) } : null; p.x = x; p.z = z;
  const d = Math.hypot(p.x - ROCK.x, p.z - ROCK.z); if (d < ROCK.r + 1.6) { n = { x: (p.x - ROCK.x) / (d || 1), z: (p.z - ROCK.z) / (d || 1) }; p.x = ROCK.x + n.x * (ROCK.r + 1.6); p.z = ROCK.z + n.z * (ROCK.r + 1.6); } return n;
}
ui.onCall = kind => {
  const v = net.profile.vehicles.find(q => q.kind === kind)!, near = nearestRoad(me), up = near.road.x0 === near.road.x1, side = up ? Math.sign(me.x - near.x) || 1 : Math.sign(me.z - near.z) || 1, off = side * (near.road.w / 2 - 2), best = { x: near.x + (up ? off : 0), z: near.z + (up ? 0 : off), r: up ? (side > 0 ? 0 : Math.PI) : side > 0 ? -Math.PI / 2 : Math.PI / 2, d: 0 };
  if (me.x > 190 && near.d > 25) for (let i = 0; i < 16; i++) { // no road close by, so it comes across country
    const a = me.r + Math.PI / 2 + (i * Math.PI) / 8, p = { x: me.x + Math.sin(a) * 3.4, z: me.z + Math.cos(a) * 3.4 }, q = { ...p }; clampLand(p); if (!resolve(p, groundY(p.x, p.z), 2, 1.4) && dist(p, q) < 0.1) { Object.assign(best, p, { r: me.r }); break; }
  }
  const by = groundY(best.x, best.z); resolve(best, by, 1.3, 1.4); best.d = dist(best, me);
  if (ride) stage.scene.remove(ride.model.root); const s = (came[kind] = nextStyle(kind, came[kind])), { name, type } = styleOf(kind, s), what = name === VEHICLES[kind].name ? name : `${type}: ${name}`; ride = { kind, s, y: by, vy: 0, x: best.x, z: best.z, r: best.r, vx: 0, vz: 0, steer: 0, brake: false, model: new VehicleModel(kind, v.paint, s) }; stage.scene.add(ride.model.root); sound.play('horn'); ui.toast(best.d > 8 ? `${what}, waiting ${Math.round(best.d)} m away` : `${what}, right here`);
};
function toggleRide() {
  if (riding) { if (peers.get(riding)?.peer.pose.k === 'boat' && me.z < SHORE) return ui.toast('Too deep. Wait until you reach the promenade.', true); riding = ''; if (onWater(me.x, me.z, 3)) { me.z = -185.6; clampLand(me); } me.y = groundY(me.x, me.z); resolve(me, me.y, 0.35); return; }
  if (driving && ride?.kind === 'boat') { if (ride.z < SHORE || Math.abs(ride.x) > 182) return ui.toast('Too deep. Bring the boat to the promenade first.', true); if (Math.hypot(ride.vx, ride.vz) > 7) return ui.toast('Slow down first.', true); sound.play('door'); leaveBoat(); Object.assign(me, { z: -185.6, y: 0, v: 0, vy: 0 }); clampLand(me); resolve(me, 0, 0.35); return; }
  if (driving && ride) { if (Math.hypot(ride.vx, ride.vz) > 7) return ui.toast('Slow down first.', true); driving = false; sound.play('door'); ride.vx = ride.vz = 0; const side = VEHICLES[ride.kind].radius + 0.75; me.x = ride.x + Math.cos(ride.r) * side; me.z = ride.z - Math.sin(ride.r) * side; if (resolve(me, 0, 0.35)) { me.x = ride.x - Math.cos(ride.r) * side; me.z = ride.z + Math.sin(ride.r) * side; resolve(me, 0, 0.35); } return; }
  if (ride && dist(me, ride) < 4.2) { driving = true; photo && setPhoto(false); sound.play('door'); return; }
  const b = boatNear(); if (b >= 0) return board(b);
  for (const [id, p] of peers) if (p.peer.pose.k && dist(p, me) < (p.peer.pose.k === 'boat' ? 7 : 5) && Math.abs(p.v) < 5) { riding = id; ui.toast(`Riding with ${p.peer.name}`); return; }
}
function drive(dt: number, r: Ride, rain: number) {
  const s = styleOf(r.kind, r.s), boat = r.kind === 'boat', own = net.profile.vehicles.find(q => q.kind === r.kind) ?? { engine: 0, grip: 0 }, land = boat ? 0 : rough(r.x, r.z), hold = land === 2 ? s.dirt : land ? Math.sqrt(s.dirt) : 1, air = !boat && r.y - groundY(r.x, r.z) > 0.12, top = s.top * (1 + own.engine * 0.07) * hold, acc = s.accel * (1 + own.engine * 0.12), fx = Math.sin(r.r), fz = Math.cos(r.r); let f = r.vx * fx + r.vz * fz, l = r.vx * fz - r.vz * fx;
  const gas = ui.busy ? 0 : clamp((down('KeyW', 'ArrowUp') ? 1 : 0) - (down('KeyS', 'ArrowDown') ? 1 : 0) + input.pedal, -1, 1), turn = ui.busy ? 0 : clamp((down('KeyA', 'ArrowLeft') ? 1 : 0) - (down('KeyD', 'ArrowRight') ? 1 : 0) - input.x * Math.abs(input.x), -1, 1), hand = !boat && !ui.busy && down('Space');
  r.brake = hand || (gas < 0 && f > 1); if (!air) { if (gas > 0) f += gas * acc * Math.max(0, 1 - (f / top) ** 2) * dt; else if (gas < 0) f += gas * (f > 0.5 ? (boat ? 7 : 26 * hold) : acc * 0.6 * Math.max(0, 1 + f / 9)) * dt; f -= f * (gas ? 0.05 : 0.45) * dt; if (hand) f -= Math.sign(f) * Math.min(Math.abs(f), 12 * dt); if (f > top) f -= (f - top) * Math.min(1, dt * 1.6);
  if (r.x > 180 && !boat) f -= 9.8 * ((groundY(r.x + fx, r.z + fz) - groundY(r.x - fx, r.z - fz)) / 2) * dt * (gas || Math.abs(f) > 1.5 ? 0.8 : 0); }
  r.steer += (turn - r.steer) * Math.min(1, dt * (turn ? 5.5 : 9)); const sp = Math.abs(f), rate = r.steer * s.turn * Math.min(1, sp / 6) * (1 - 0.6 * Math.min(1, sp / top)) * Math.sign(f || 1) * (hand ? 1.45 : 1); r.r += rate * dt * (air ? 0.15 : 1);
  const grip = (air ? 0.1 : hand ? 1.5 : 7.5) * (0.35 + 0.65 * hold) * s.grip * (1 - rain * s.wet) * (1 + own.grip * 0.13); l -= l * Math.min(1, grip * dt); slip = Math.max(0, Math.abs(l) - 2.2) / 6; const nx = Math.sin(r.r), nz = Math.cos(r.r); r.vx = nx * f + nz * l * (1); r.vz = nz * f - nx * l;
  // Momentum keeps pointing the old way while the body turns, which is what makes it drift
  const ox = fx * f + fz * l, oz = fz * f - fx * l, blend = Math.min(1, grip * dt); r.vx = ox + (nx * f - ox) * blend; r.vz = oz + (nz * f - oz) * blend;
  r.x += r.vx * dt; r.z += r.vz * dt; const long = r.kind === 'car' ? 1.15 : 0.7, rad = r.kind === 'car' ? 0.92 : r.kind === 'auto' ? 0.72 : 0.42; let hit = 0; const strike = (hx: number, hz: number, k = 1.3) => { const into = r.vx * hx + r.vz * hz; if (into < 0) { r.vx -= hx * into * k; r.vz -= hz * into * k; hit = Math.max(hit, -into); } };
  if (boat) { const n = clampWater(r); if (n) strike(n.x, n.z, 1.15); if (hit > 3) { input.buzz(60); sound.play('bump'); shake = Math.min(0.4, hit * 0.03); } Object.assign(me, { x: r.x, y: 0, z: r.z, r: r.r, v: r.vx * nx + r.vz * nz }); return; }
  for (const e of [long, -long]) { const p = { x: r.x + nx * e, z: r.z + nz * e }, q = { ...p }, n = resolve(p, r.y, rad, 1.4); if (n) { r.x += p.x - q.x; r.z += p.z - q.z; strike(n.nx, n.nz); } }
  for (const c of streets.cars) { const d = dist(c, r), R = rad + 1.35; if (d < R && d > 0.01) { const hx = (r.x - c.x) / d, hz = (r.z - c.z) / d; r.x = c.x + hx * R; r.z = c.z + hz * R; r.vx += Math.sin(c.r) * 2 * dt * 10; r.vz += Math.cos(c.r) * 2 * dt * 10; strike(hx, hz); } }
  const wx = r.x - STEPWELL.x, wz = r.z - STEPWELL.z, W = STEPWELL.outer + 1.4; if (Math.abs(wx) < W && Math.abs(wz) < W) { if (Math.abs(wx) > Math.abs(wz)) { r.x = STEPWELL.x + Math.sign(wx) * W; strike(Math.sign(wx), 0); } else { r.z = STEPWELL.z + Math.sign(wz) * W; strike(0, Math.sign(wz)); } }
  { const at = { x: r.x, z: r.z }; if (clampLand(at)) { const hx = at.x - r.x, hz = at.z - r.z, l = Math.hypot(hx, hz) || 1; r.x = at.x; r.z = at.z; strike(hx / l, hz / l); } }
  // Up and down: wheels follow the ground, and leave it when it drops away faster than they can fall
  const gy = groundY(r.x, r.z), was = r.y; r.vy -= 16 * dt; const ny = was + r.vy * dt; if (ny <= gy + 0.02) { if (r.vy < -6) hit = Math.max(hit, -r.vy - 2); r.y = gy; r.vy = dt > 0 ? clamp((gy - was) / dt, -9, 9) : 0; } else r.y = ny;
  if (hit > 3) { input.buzz(60); sound.play('bump'); shake = Math.min(0.5, hit * 0.03); }
  Object.assign(me, { x: r.x, y: r.y, z: r.z, r: r.r, v: r.vx * nx + r.vz * nz });
}
let shake = 0, rainNow = 0;
function surface(): Surface { if (under()) return 'metal'; if (indoors()) return 'tile'; if (Math.abs(me.x) < 178 && me.z < -178) return 'stone'; if (me.x > 181) return rough(me.x, me.z) ? 'grass' : 'road'; const r = nearestRoad(me); if (r.d < r.road.w / 2) return 'road'; return dist(me, STEPWELL) < 34 && dist(me, STEPWELL) > 18 ? 'grass' : 'stone'; }
function walk(dt: number) {
  const ix = ui.busy || frozen > 0 ? 0 : (down('KeyD', 'ArrowRight') ? 1 : 0) - (down('KeyA', 'ArrowLeft') ? 1 : 0) + input.x, iz = ui.busy || frozen > 0 ? 0 : (down('KeyW', 'ArrowUp') ? 1 : 0) - (down('KeyS', 'ArrowDown') ? 1 : 0) + input.y, go = Math.min(1, Math.hypot(ix, iz)), want = go ? (photo ? 1.6 * go : down('ShiftLeft', 'ShiftRight') || input.run ? 6.8 : 3.5 * go) : 0; me.v += (want - me.v) * Math.min(1, dt * (go ? 9 : 13)); if (me.v < 0.02) me.v = 0;
  if (go) me.r = lerpA(me.r, cam.yaw + Math.atan2(-ix, iz), Math.min(1, dt * 11)); if (me.hurt > 0) me.hurt -= dt; const slope = me.y < -0.1 ? 0.72 : 1; me.x += Math.sin(me.r) * me.v * slope * dt; me.z += Math.cos(me.r) * me.v * slope * dt;
  for (const c of streets.cars) { const d = dist(c, me); if (d < 1.55 && d > 0.01) { me.x = c.x + ((me.x - c.x) / d) * 1.55; me.z = c.z + ((me.z - c.z) / d) * 1.55; if (me.hurt <= 0) { sound.play('horn'); me.hurt = 1.5; } } } if (ride && dist(ride, me) < 1.25) { const d = dist(ride, me) || 1; me.x = ride.x + ((me.x - ride.x) / d) * 1.25; me.z = ride.z + ((me.z - ride.z) / d) * 1.25; }
  resolve(me, me.y, 0.35); resolve(me, me.y, 0.35); clampLand(me); const g = groundY(me.x, me.z); if (me.y > g + 0.01 || me.vy > 0) { me.vy -= 16 * dt; me.y = Math.max(g, me.y + me.vy * dt); if (me.y === g) me.vy = 0; if (g !== 0 && me.vy <= 0 && me.y - g < (g < 0 ? 0.6 : 0.18)) { me.y = g; me.vy = 0; } } else { me.y = g; if (!ui.busy && down('Space')) { me.vy = 5.2; me.y += 0.02; } }
  if (me.v > 1 && me.vy === 0 && (stepT += dt * (2.2 + me.v * 0.55)) > 1.9) { stepT = 0; sound.foot(surface(), me.v > 5, indoors() || me.y < -1 ? 0 : rainNow); }
}

// ---- Things you can use ----
type Target = { label: string; go: () => Promise<void> | void };
async function inspect(id: PoiId, then: () => void) { const r = await net.act('inspect', { id }); if (r.msg) ui.say(r, 'find'); if (r.ok) then(); }
function target(): Target | null {
  const p = net.profile, c = p.case, onWheels = driving; if (riding) return null; if (p.job && dist(me, DROPS[p.job.drop]) < 6) return { label: `Deliver to ${DROPS[p.job.drop].name}`, go: async () => void ui.say(await net.act('deliver'), 'coin') };
  if (!onWheels) { const o = operation(); if (o) return o; }
  if (onWheels) { if (dist(me, POIS.trial) < POIS.trial.r && !trial) return { label: POIS.trial.label, go: startTrial }; if (me.x > 8 && me.x < 50 && me.z > 8 && me.z < 42 && Math.abs(me.v) < 3) return { label: 'Work on this vehicle', go: () => ui.shop(ride!.kind) }; return null; }
  for (let i = 0; i < TICKETS.length; i++) if (!p.tickets.includes(i) && dist(me, TICKETS[i]) < 2) return { label: 'Pick up the old ticket', go: async () => { const r = await net.act('ticket', { i }); if (ui.say(r, 'find')) ui.toast(`"${TICKETS[i].note}"`); } };
  const acts: Partial<Record<PoiId, () => Target | null>> = {
    symbol: () => ({ label: POIS.symbol.label, go: () => inspect('symbol', () => ui.toast('Fresh paint, on a shutter nobody has opened since 1987.')) }), cable: () => ({ label: POIS.cable.label, go: () => inspect('cable', () => ui.toast('Someone is still feeding this building. The cable runs along the wall.')) }), poster: () => ({ label: POIS.poster.label, go: () => inspect('poster', () => ui.toast(`Shows at ${net.profile.case.showTimes?.map(t => `${t}:00`).join(', ')}.`)) }),
    breakers: () => ({ label: POIS.breakers.label, go: () => inspect('breakers', () => ui.breakers(() => city.setPower(true))) }), projector: () => c.stage === 'reel' || c.stage === 'entry' ? { label: c.stage === 'reel' ? 'Take the reel' : POIS.projector.label, go: async () => { const r = await net.act('reel'); if (ui.say(r, 'win')) ui.decode(); } } : { label: 'Study the reel', go: () => ui.decode() },
    stepdoor: () => ({ label: c.stage === 'archive' || c.stage === 'done' ? 'Go down to the archive' : POIS.stepdoor.label, go: async () => { if (c.stage === 'archive' || c.stage === 'done') ui.say(await net.act('door')); else ui.door(() => {}); } }), exit: () => ({ label: POIS.exit.label, go: async () => void ui.say(await net.act('exit')) }),
    leverA: () => (c.stage === 'archive' ? { label: POIS.leverA.label, go: async () => { sound.play('lever'); const r = await net.act('lever', { lever: 'A' }); ui.toast(r.msg, !r.ok); } } : null), leverB: () => (c.stage === 'archive' ? { label: POIS.leverB.label, go: async () => { sound.play('lever'); const r = await net.act('lever', { lever: 'B' }); ui.say(r, 'win'); if (r.ok) vaultOpen = true; } } : null),
    vault: () => (c.stage === 'done' ? null : { label: POIS.vault.label, go: async () => { const r = await net.act('vault'); if (ui.say(r, 'win')) setTimeout(() => ui.board(), 900); } }), trial: () => ({ label: 'The ring road race starts here. Bring a vehicle', go: () => ui.toast('Press V to call one.') }), office: () => ({ label: POIS.office.label, go: () => ui.office() }),
  };
  let best: Target | null = null, bd = 1e9; for (const id of Object.keys(acts) as PoiId[]) { const d = dist(me, POIS[id]); if (d < POIS[id].r && d < bd && !(id === 'stepdoor' && me.y > -6)) { const t = acts[id]!(); if (t) { best = t; bd = d; } } } if (best) return best;
  const who = people.map(q => ({ q, d: dist(me, q.n) })).filter(o => o.d < 3.3).sort((a, b) => a.d - b.d)[0]; if (who) return { label: `Talk to ${who.q.n.name}`, go: () => talkTo(who.q.n.id) };
  if (ride && dist(me, ride) < 4.2) return { label: '', go: toggleRide }; return null;
}
/** Things that belong to the shared operation. */
function operation(): Target | null {
  const op = net.op, n = doneTasks(op), act = (kind: string, a: object = {}, good: 'find' | 'win' | 'lever' = 'find') => async () => { const r = await net.act(kind, a); ui.say(r, good); };
  if (op.finale.phase === 'parts' && !op.finale.tuned && dist(me, FINALE) < 3.4) return { label: 'Tune your dial', go: () => term.open('last', stage.camera) };
  if (op.finale.phase === 'vote' && op.finale.tuned && dist(me, FINALE) < FINALE.r) return { label: 'Make your choice', go: () => openVote(ui) };
  for (const t of TASKS) if (!t.team && (op.steps[t.id] ?? 0) < t.steps.length && op.finale.phase !== 'done' && dist(me, t) < 2.6) return { label: n < t.after ? `${t.title}: still asleep` : `Use the terminal: ${t.title}`, go: () => term.open(t.id as TermId, stage.camera) };
  if (n >= task('cells').after && !op.steps.cells) { if (op.cells.includes(net.id)) { if (dist(me, task('cells')) < 4) return { label: 'Connect the power cell', go: act('op:drop', {}, 'win') }; } else if (CELLS.some((c, i) => op.cells[i] === 'here' && dist(me, c) < 2.4)) return { label: 'Lift the power cell', go: act('op:lift', {}, 'lever') }; }
  const i = FRAGMENTS.findIndex((f, k) => k < riddlesOpen(n, op.need.main) && !op.mine.includes(k) && dist(me, f) < 2.4); return i >= 0 ? { label: 'Take the fragment', go: act('op:search') } : null;
}
let vaultOpen = false;

// ---- People, captions and bubbles ----
let hushTill = 0, passerAt = 12; const bubbles: { s: THREE.Sprite; id: string; till: number }[] = [];
const caption = (n: { name: string; job: string }, text: string) => ui.caption(n.name, n.job, text);
ui.onSpeak = (id, text) => { const q = people.find(o => o.n.id === id)!; q.body.gesture('talk', 0.8 + text.length * 0.055); sound.speak(text, q.n.pitch, q.n); };
ui.onRoute = w => setWay(w);
function talkTo(id: NpcId) {
  const p = net.profile, extra: { label: string; go: () => void }[] = []; const q = people.find(o => o.n.id === id)!; cam.idle = 0;
  if (id === 'salma') extra.push({ label: 'About that cinema...', go: () => ui.salma() }); if (id === 'rafiq') extra.push({ label: 'Show me the workshop', go: () => ui.shop(ride?.kind ?? 'car') });
  if (id === 'clerk') extra.push(p.job ? { label: 'I still have your parcel', go: () => { ui.close(); ui.toast(`Take it to ${DROPS[p.job!.drop].name}. Press X to give it up.`); } } : { label: 'Give me a parcel', go: async () => { ui.close(); const r = await net.act('job'); ui.say(r); if (r.ok && !ride) ui.toast('Press V to call your car.'); } });
  const kind = QUEST_KINDS.find(k => QUESTS[k].npc === id); if (kind) { const done = p.quests[kind] ?? 0; extra.push({ label: done === 0 ? 'You look like you need a hand' : done === 3 ? 'Shall we do that again?' : 'What is next?', go: () => void openJob(ui, kind, LINES[id].pitch!) }); }
  ui.talk(q.n, extra);
}
/** People turn to you as you come near, and call out now and then. */
function company(dt: number, t: number, rain: number) {
  let near: (typeof people)[number] | null = null, nd = 9.5; for (const q of people) { const d = dist(me, q.n); q.body.root.visible = Math.hypot(q.n.x - stage.camera.position.x, q.n.z - stage.camera.position.z) < 130; if (!q.body.root.visible) continue; const face = d < 9.5 ? Math.atan2(me.x - q.n.x, me.z - q.n.z) : q.n.r; q.body.root.rotation.y = lerpA(q.body.root.rotation.y, face, Math.min(1, dt * 4)); q.body.animate(dt, 0, '', t + q.n.seed); if (d < nd) { nd = d; near = q; } }
  if (!joined || ui.busy || photo || t < hushTill || Math.abs(me.v) > 9) return;
  if (near && t > near.quietTill) { const L = LINES[near.n.id], kind = QUEST_KINDS.find(k => QUESTS[k].npc === near!.n.id), roll = Math.random(), say = kind && net.profile.quests[kind] === 3 && roll < 0.5 ? L.finished! : rain > 0.3 && !indoors() && roll < 0.55 ? L.rain : stage.night > 0.6 && roll < 0.4 ? L.night : L.barks[near.line++ % L.barks.length]; near.quietTill = t + 26 + Math.random() * 12; hushTill = t + 3 + say.length * 0.07; caption(near.n, say); ui.onSpeak(near.n.id, say); return; }
  if (!near && !driving && !riding && t > passerAt && !under()) { const f = streets.feet.find(w => dist(w, me) < 4.5); if (f) { const say = PASSERS[Math.floor(Math.random() * PASSERS.length)]; passerAt = t + 22 + Math.random() * 20; hushTill = t + 3 + say.length * 0.06; ui.caption('Passer-by', '', say); sound.speak(say, 0.75 + Math.random() * 0.5, f); } }
}
function pop(id: string, text: string) { const old = bubbles.findIndex(b => b.id === id); if (old >= 0) drop(bubbles.splice(old, 1)[0]); const s = bubble(text); stage.scene.add(s); bubbles.push({ s, id, till: performance.now() + 3200 + text.length * 70 }); const who = id === net.id ? avatar : peers.get(id)?.person; if (who) who.gesture(text === '👋' || text === 'Hello!' ? 'wave' : text === '🙏' || text === 'Thank you' ? 'namaste' : ['🎉', '🔥', '❤️', '😂'].includes(text) ? 'cheer' : 'talk', 2.4); sound.play('pop', id === net.id ? undefined : peers.get(id)); }
function drop(b: { s: THREE.Sprite }) { stage.scene.remove(b.s); b.s.material.map?.dispose(); b.s.material.dispose(); }
function floatBubbles() { for (let i = bubbles.length - 1; i >= 0; i--) { const b = bubbles[i], o = b.id === net.id ? { x: me.x, z: me.z } : peers.get(b.id); if (!o || performance.now() > b.till) { drop(b); bubbles.splice(i, 1); continue; } const y = b.id === net.id ? avatar.root.position.y : peers.get(b.id)!.person.root.position.y; b.s.position.set(o.x, y + 2.35, o.z); b.s.visible = !(photo && b.id === net.id); } }

// ---- Map and route ----
type Way = Vec2 & { name: string }; let way: Way | null = null, path: Vec2[] = [], pathAt = 0;
function setWay(w: Way | null) { way = w; pathAt = 0; if (w) ui.toast(`Route set: ${w.name}`); }
const heading = (): Way | null => trial ? null : way ?? (net.profile.job ? DROPS[net.profile.job.drop] : null);
function guide(t: number) { const g = heading(); if (way && dist(me, way) < 9) { ui.toast(`You have arrived: ${way.name}`); way = null; pathAt = 0; } if (t < pathAt) return; pathAt = t + 0.6; path = g && !under() ? route(me, g) : []; }
function showMap() { if (under()) return ui.toast('No map of this place exists.', true); openMap(ui, () => ({ x: me.x, z: me.z, r: me.r, goal: net.profile.job ? DROPS[net.profile.job.drop] : null, path, ride: ride && !driving ? ride : null, peers: [...peers.values()].map(o => ({ x: o.x, z: o.z, name: o.peer.name })), way }), setWay); }
async function use() { if (busyAct || photo) return; const t = target(); if (!t) return; busyAct = true; try { await t.go(); } finally { busyAct = false; } }
async function startTrial() { const r = await net.act('trial'); if (!r.ok) return void ui.say(r); trial = { gate: 0, start: performance.now() }; sound.play('horn'); ui.toast('Go! Follow the lights around the ring road.'); }
let gateBusy = false;
async function checkGate() { if (!trial || gateBusy || dist(me, TRIAL_GATES[trial.gate]) > 11) return; gateBusy = true; const r = await net.act('gate'); gateBusy = false; if (!r.ok || !trial) return; if (r.done) { ui.toast(`Lap time ${time(r.ms)}`); ui.say(r, 'win'); trial = null; } else { trial.gate = r.gate; sound.play('ok'); } }

// ---- Camera and photography ----
function setPhoto(on: boolean) { if (on && (driving || riding)) return ui.toast('Get out first.', true); photo = on; ui.show(!on); ui.finder(on, ''); }
function framed(): LandmarkId | null { for (const [id, l] of Object.entries(LANDMARKS)) { if (dist(me, l) > l.max) continue; const v = new THREE.Vector3(l.x, l.y, l.z).project(stage.camera); if (v.z < 1 && Math.abs(v.x) < 0.7 && Math.abs(v.y) < 0.75) return id as LandmarkId; } return null; }
function snap(w = 960, look?: { at: THREE.Vector3; to: THREE.Vector3; fov: number }) { const c = stage.camera, keep = { p: c.position.clone(), q: c.quaternion.clone(), f: c.fov }, vis = avatar.root.visible; if (look) { c.position.copy(look.at); c.lookAt(look.to); c.fov = look.fov; c.updateProjectionMatrix(); avatar.root.visible = false; } stage.render(under()); const o = document.createElement('canvas'), cw = Math.min(canvas.width, (canvas.height * 16) / 9), ch = (cw * 9) / 16; o.width = w; o.height = (w * 9) / 16; o.getContext('2d')!.drawImage(canvas, (canvas.width - cw) / 2, (canvas.height - ch) / 2, cw, ch, 0, 0, o.width, o.height); c.position.copy(keep.p); c.quaternion.copy(keep.q); c.fov = keep.f; c.updateProjectionMatrix(); avatar.root.visible = vis; return o.toDataURL('image/jpeg', 0.88); }
async function shoot() { const id = framed(), url = snap(); sound.play('shutter'); setPhoto(false); ui.photo(url, id ? LANDMARKS[id].name : 'Hyderabad'); if (id) ui.say(await net.act('photo', { id }), 'find'); }
// The old photograph is taken in clear afternoon light, whatever the weather is now
function caseFrame() { stage.update(0, last / 1000, 16.2, 0, new THREE.Vector3(-100, 0, -80), city.lamps, false); city.setNight(stage.night); ui.frame = snap(720, { at: new THREE.Vector3(STEPWELL.x - 11, 3.4, STEPWELL.z - 24), to: new THREE.Vector3(-88, 9, -56), fov: 58 }); }

// ---- Network ----
let caseSig = '', oldPaint = '';
net.onProfile = p => { ui.stats(p); applyCase(p); if (ride) { const v = p.vehicles.find(q => q.kind === ride!.kind); if (v && v.paint !== oldPaint) { ride.model.setPaint(v.paint); oldPaint = v.paint; } } };
function applyCase(p: Profile) { const c = p.case, sig = `${c.stage}|${c.symbol}|${p.tickets.length}`; if (sig === caseSig) return; caseSig = sig; city.setSymbol(c.symbol ?? 0); city.setPower(c.stage !== 'entry'); city.setPillar(c.pillar ?? null); city.setTickets(p.tickets); if (c.phrase && !ui.frame) needFrame = true; }
let needFrame = false;
net.onPlace = (x, z) => { const far = Math.hypot(x - me.x, z - me.z) > 30; if (fadeTo?.mid && far) return; const go = () => { Object.assign(me, { x, z, y: groundY(x, z), v: 0, vy: 0 }); driving = false; riding = ''; if (far) { cam.yaw = inArchive(x) ? Math.PI : 0; me.r = cam.yaw; } }; if (!far) return go(); frozen = 1.4; fadeTo = { mid: go, t: 0 }; };
let fadeTo: { mid: (() => void) | null; t: number } | null = null;
net.onPeers = (list, t) => { net.offset += (t - Date.now() - net.offset) * 0.05; const seen = new Set<string>(); for (const p of list) { if (p.id === net.id) continue; seen.add(p.id); let o = peers.get(p.id); if (!o) { const person = new Person(p.coat, p.id.charCodeAt(0)), tag = nameTag(p.name); stage.scene.add(person.root, tag); peers.set(p.id, (o = { peer: p, buf: [], person, tag, car: null, x: p.pose.x, z: p.pose.z, r: p.pose.r, v: 0 })); ui.toast(`${p.name} is in the city`); } o.peer = p; o.buf.push({ t, p: p.pose }); if (o.buf.length > 12) o.buf.shift(); } for (const [id, o] of peers) if (!seen.has(id)) { stage.scene.remove(o.person.root, o.tag); if (o.car) stage.scene.remove(o.car.root); peers.delete(id); if (riding === id) riding = ''; } };
net.onOp = (op, old) => { term.changed(op.steps, stage.camera); ui.live(); if (op.finale.phase === 'vote' && old.finale.phase !== 'vote' && !hosting && op.finale.tuned) { term.close(); openVote(ui); } if (op.ending && endingShown !== op.no) { endingShown = op.no; if (old.finale.phase !== 'done') { sound.play('win'); term.close(); showEnding(ui, !!hosting); } } };
net.onNews = m => { ui.news(m); sound.play('find'); }; net.onSignal = (v, d) => { ui.signal(v, d); if (d && v < 45) sound.play('bad'); }; net.onInfo = i => hosting?.update(i); net.onLog = (at, m, w) => hosting?.note(at, m, w);
net.onToast = m => { ui.toast(m); sound.play('coin'); }; net.onChat = m => { ui.chat(m.from, m.msg); pop(m.id, m.msg); }; net.onEmote = m => { ui.chat(m.from, m.e); pop(m.id, m.e); }; net.onBoard = (r, by) => ui.showBoard(r, by); net.onLink = (up, pose) => { ui.offline = !up; keys.clear(); if (!up) return; ui.toast('You are back.'); if (joined) { net.onProfile(net.profile); net.onOp(net.op, net.op); if (pose && Math.hypot(pose.x - me.x, pose.z - me.z) > 8) net.onPlace(pose.x, pose.z); } }; net.onLost = m => { joined = false; ui.lost(m); };
function updatePeers(dt: number, t: number) {
  const at = net.now() - 130; for (const [id, o] of peers) { const b = o.buf; let i = b.length - 1; while (i > 0 && b[i - 1].t > at) i--; const n = b[i], q = b[Math.max(0, i - 1)], k = n.t === q.t ? 1 : clamp((at - q.t) / (n.t - q.t), 0, 1.4), jump = Math.hypot(n.p.x - q.p.x, n.p.z - q.p.z) > 30; o.x = jump ? n.p.x : q.p.x + (n.p.x - q.p.x) * k; o.z = jump ? n.p.z : q.p.z + (n.p.z - q.p.z) * k; o.r = q.p.r + Math.atan2(Math.sin(n.p.r - q.p.r), Math.cos(n.p.r - q.p.r)) * k; o.v = n.p.v; const y = q.p.y + (n.p.y - q.p.y) * k, kind = n.p.k;
    if (o.car && (o.car.kind !== kind || o.car.style !== n.p.s)) { stage.scene.remove(o.car.root); o.car = null; } if (kind && !o.car) { o.car = new VehicleModel(kind, n.p.p, n.p.s); stage.scene.add(o.car.root); } if (o.car) { o.car.place(o.x, y, o.z, o.r, dt, t, o.v); o.car.setPaint(n.p.p); o.car.animate(dt, o.v, clamp(Math.atan2(Math.sin(n.p.r - q.p.r), Math.cos(n.p.r - q.p.r)) * 8, -1, 1), false); }
    const host = n.p.on === net.id ? (driving ? ride?.model : null) : n.p.on ? peers.get(n.p.on)?.car : null; if (o.car) seat(o.person, o.car, 0); else if (host) seat(o.person, host, 1 + [...peers].filter(([, z]) => z.peer.pose.on === n.p.on).findIndex(([z]) => z === id)); else { o.person.root.position.set(o.x, y, o.z); o.person.root.rotation.set(0, o.r, 0); } o.person.animate(dt, o.v, kind || (host ? 'rider' : ''), t); o.tag.position.set(o.x, y + (kind || host ? 2.35 : 2.15), o.z); }
}
function seat(p: Person, car: VehicleModel, i: number) { const s = car.seats[Math.min(i, car.seats.length - 1)].clone(); const lean = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), car.leaning); s.applyQuaternion(lean).applyQuaternion(car.root.quaternion); p.root.position.copy(car.root.position).add(s); p.root.rotation.order = 'YXZ'; p.root.quaternion.copy(car.root.quaternion).multiply(lean); }

// ---- Main loop ----
let last = performance.now(), hourFix = dev && params.has('hour') ? Number(params.get('hour')) : null, rainFix = dev && params.has('rain') ? Number(params.get('rain')) : null; const focus = new THREE.Vector3(), camAt = new THREE.Vector3();
function frame(nowMs: number) {
  requestAnimationFrame(frame); const dt = Math.min(0.05, (nowMs - last) / 1000); last = nowMs; step(dt, nowMs / 1000);
}
function step(dt: number, t: number) {
  if (joined) input.update(dt, ui.busy ? 'panel' : driving ? 'drive' : photo ? 'photo' : 'walk', net.profile.coat);
  const online = joined || !!hosting, now = online ? net.now() : Date.now(), hour = hourFix ?? (online ? net.op.sky.hour : null) ?? hourAt(now), rain = rainFix ?? (online ? net.op.sky.rain : null) ?? rainAt(now), un = under(); if (frozen > 0) frozen -= dt;
  streets.update(now, dt, stage.camera.position, rain); rainNow = rain; city.tick(t, now, stage.camera.position); company(dt, t, rain);
  if (hosting) updatePeers(dt, t); moorings(dt, t);
  if (!hosting && !term.id) for (const o of peers.values()) o.person.root.visible = o.tag.visible = true;
  if (online) ops.update(net.op, t, dt, joined ? me : { x: stage.camera.position.x, z: stage.camera.position.z }, joined ? net.id : '', id => (id === net.id ? { x: me.x, y: me.y, z: me.z, r: me.r } : peers.has(id) ? { x: peers.get(id)!.x, y: peers.get(id)!.person.root.position.y, z: peers.get(id)!.z, r: peers.get(id)!.r } : null));
  if (joined) {
    updatePeers(dt, t); if (riding) { const o = peers.get(riding); if (!o || !o.car) { riding = ''; clampLand(me); me.y = groundY(me.x, me.z); resolve(me, me.y, 0.35); } else { Object.assign(me, { x: o.x, y: o.car.root.position.y, z: o.z, r: o.r, v: o.v }); seat(avatar, o.car, 1); } } else if (driving && ride) drive(dt, ride, rain); else { slip = 0; walk(dt); }
    if (!driving) leaveBoat(); if (parked) parked.model.place(parked.x, parked.y, parked.z, parked.r, dt, t, 0); if (ride) { ride.model.place(ride.x, ride.y, ride.z, ride.r, dt, t, driving ? me.v : 0); ride.model.animate(dt, driving ? me.v : 0, driving ? ride.steer : 0, driving && ride.brake); } if (driving && ride) seat(avatar, ride.model, 0); else if (!riding) { avatar.root.position.set(me.x, me.y, me.z); avatar.root.rotation.set(0, me.r, 0); } avatar.animate(dt, me.v, driving && ride ? ride.kind : riding ? 'rider' : '', t); avatar.root.visible = !photo && !term.id && !(first && !driving && !riding); void checkGate(); guide(t); floatBubbles();
    if (nowMsDiff(t) > 0.066 && !fadeTo?.mid) {
      // Stay quiet during a fade, so the old position is never sent after a teleport
      sentAt = t; net.move({ x: me.x, y: me.y, z: me.z, r: me.r, v: me.v, k: driving && ride ? ride.kind : '', s: driving && ride ? ride.s : 0, p: '', on: riding }); }
  }
  // Camera
  const c = stage.camera, wheels = driving || !!riding; cam.idle += dt; const fp = photo || (first && !wheels); if (hosting) { const hide = hosting.camera(c, dt, focus); Object.assign(me, { x: focus.x, y: focus.y, z: focus.z }); for (const [id, o] of peers) { o.person.root.visible = id !== hide; o.tag.visible = id !== hide; const k = Math.max(1, c.position.distanceTo(o.tag.position) / 14); o.tag.scale.set(1.7 * k, 0.354 * k, 1); (o.tag.material as THREE.SpriteMaterial).depthTest = false; } } else if (term.id) { focus.set(me.x, me.y, me.z); term.camera(c, dt); for (const o of peers.values()) o.person.root.visible = o.tag.visible = dist(o, term.at) > 3.5; } else if (!joined) { const a = t * 0.035; c.position.set(7.5 + Math.sin(a) * 3, 3.2, 21 + Math.cos(a) * 3); c.lookAt(-14, 6.2, -1); focus.set(0, 0, 0); }
  else { if (wheels && cam.idle > 1.1 && Math.abs(me.v) > 2) cam.yaw = lerpA(cam.yaw, me.r + (me.v < -2 ? Math.PI : 0), Math.min(1, dt * 2.6)), (cam.pitch += (0.17 - cam.pitch) * Math.min(1, dt * 1.5)); focus.set(me.x, me.y, me.z); const eye = camAt.set(me.x, me.y + (fp ? 1.62 : wheels ? 1.45 : 1.55), me.z), cp = Math.cos(cam.pitch), dir = new THREE.Vector3(-Math.sin(cam.yaw) * cp, Math.sin(cam.pitch), -Math.cos(cam.yaw) * cp); let d = fp ? 0 : wheels ? 6.6 + Math.min(2.4, Math.abs(me.v) * 0.07) : cam.dist; const side = fp || wheels ? 0 : 0.42; eye.x -= Math.cos(cam.yaw) * side; eye.z += Math.sin(cam.yaw) * side; if (side && rayDistance({ x: me.x, y: eye.y, z: me.z }, { x: -Math.cos(cam.yaw), y: 0, z: Math.sin(cam.yaw) }, 0.7) < 0.7) { eye.x = me.x; eye.z = me.z; } d = Math.max(fp ? 0 : 0.5, rayDistance(eye, dir, d + 0.3) - 0.3); c.position.copy(eye).addScaledVector(dir, d); const g = groundY(c.position.x, c.position.z) + 0.22; if (c.position.y < g) c.position.y = g; shake *= Math.exp(-dt * 7); c.position.y += (Math.random() - 0.5) * shake; if (fp) c.lookAt(eye.x - dir.x, eye.y - dir.y, eye.z - dir.z); else c.lookAt(eye); }
  const fov = photo ? 38 : 62 + (wheels ? Math.min(14, Math.abs(me.v) * 0.42) : 0); if (!hosting && !term.id && Math.abs(c.fov - fov) > 0.05) { c.fov += (fov - c.fov) * Math.min(1, dt * 6); c.updateProjectionMatrix(); }
  if (fadeTo) { fadeTo.t += dt; if (fadeTo.mid && fadeTo.t > 0.55) { fadeTo.mid(); fadeTo.mid = null; } stage.fade = fadeTo.t < 0.55 ? fadeTo.t / 0.55 : Math.max(0, 1 - (fadeTo.t - 0.7) / 0.7); if (fadeTo.t > 1.45) { stage.fade = 0; fadeTo = null; } }
  stage.update(dt, t, hour, rain, focus, city.lamps, un); city.setNight(un ? 1 : stage.night); const cs = joined ? net.profile.case : null; city.setLever(cs?.leverAt ?? 0, now, vaultOpen || cs?.stage === 'done');
  const lit = driving && ride && stage.night > 0.3; head.intensity = lit ? 260 : 0; if (lit) { const f = [Math.sin(ride!.r), Math.cos(ride!.r)]; head.position.set(ride!.x + f[0] * 1.9, ride!.y + 0.95, ride!.z + f[1] * 1.9); head.target.position.set(ride!.x + f[0] * 16, driving && ride!.kind === 'boat' ? 0.1 : groundY(ride!.x + f[0] * 16, ride!.z + f[1] * 16) + 0.1, ride!.z + f[1] * 16); }
  const goal = trial ? TRIAL_GATES[trial.gate] : joined && net.profile.job ? DROPS[net.profile.job.drop] : null; beam.visible = !!goal; if (goal) { const r = trial ? 6 : 2.4; beam.position.set(goal.x, groundY(goal.x, goal.z), goal.z); beam.scale.set(r, trial ? 14 : 34, r); (beam.material as THREE.ShaderMaterial).uniforms.c.value.set(trial ? '#ff9a2a' : '#2fe0c8'); (beam.material as THREE.ShaderMaterial).uniforms.t.value = t; }
  const wheel = driving && ride ? ride.kind : '', shore = Math.min(me.z < -150 && Math.abs(me.x) < 195 ? Math.max(0, me.z + 188) : 1e3, ...LAKES.map(l => Math.hypot(Math.max(l.x0 - me.x, 0, me.x - l.x1), Math.max(l.z0 - me.z, 0, me.z - l.z1)))), ear = joined ? me : hosting ? focus : { x: c.position.x, z: c.position.z };
  sound.update({ rain, inside: online && indoors(), under: un, rpm: wheel ? Math.abs(me.v) / styleOf(wheel, ride!.s).top : 0, tone: wheel ? styleOf(wheel, ride!.s).tone : 1, load: driving && (down('KeyW', 'ArrowUp') || input.pedal > 0) ? 1 : 0, skid: driving ? Math.min(1, slip) : 0, speed: wheel === 'boat' ? 0 : Math.abs(me.v), kind: wheel === 'boat' ? (styleOf(wheel, ride!.s).tone ? 'auto' : '') : wheel, night: stage.night, x: ear.x, z: ear.z, yaw: joined ? cam.yaw : hosting ? hosting.yaw : 0, cars: HEARD(), train: city.train, crowds: CROWDS, water: Math.max(0, 1 - shore / 34), surface: 'stone' });
  if (needFrame && joined && !un && !fadeTo) { needFrame = false; caseFrame(); } stage.render(un); if (joined) hud(hour, rain, goal);
}
const CROWDS = [{ x: -40, z: 40, k: 0.5 }, { x: 0, z: 336, k: 0.75 }, { x: LANDMARKS.cyber.x + 34, z: 0, k: 0.32 }, { x: LANDMARKS.stadium.x, z: LANDMARKS.stadium.z, k: 0.45 }];
const HEARD = () => [...streets.cars.map(o => ({ x: o.x, z: o.z, v: 7, kind: o.model.kind as string })), ...[...peers.values()].filter(o => o.peer.pose.k).map(o => ({ x: o.x, z: o.z, v: o.v, kind: o.peer.pose.k === 'boat' ? 'auto' : (o.peer.pose.k as string) }))];
const nowMsDiff = (t: number) => t - sentAt;
/** Progress of a team mission you are standing in. */
function mission(): (string | HTMLElement)[] | null {
  const op = net.op, n = doneTasks(op); if (!op.steps.pads && n >= task('pads').after && PADS.some(p => dist(p, me) < 34) && op.finale.phase !== 'done') { const on = op.pads.filter(Boolean).length; return [`Stand on the plates: ${on} of ${op.padsNeed}`, h('b', {}, on >= op.padsNeed ? `${Math.max(0, PAD_HOLD - op.hold)} s` : 'waiting')]; }
  if (!op.steps.storm && n >= task('storm').after && dist(me, STORM) < STORM.r && op.finale.phase !== 'done') return ['Stand in the ring', h('b', {}, `${Math.round((op.charge / STORM.need) * 100)}%`)]; if (op.cells.includes(net.id)) return ['You carry a power cell.', h('b', {}, `Charminar, ${Math.round(dist(me, task('cells')))} m`)]; return null;
}
function hud(hour: number, rain: number, goal: { x: number; z: number } | null) {
  const p = net.profile, hh = Math.floor(hour), mm = Math.floor((hour % 1) * 6) * 10, name = placeName(me.x, me.z), g = heading();
  ui.text('place', [h('b', {}, name), h('span', {}, `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}${under() ? '' : rain > 0.5 ? ', heavy rain' : rain > 0.1 ? ', rain' : ''}${peers.size ? `, ${peers.size + 1} players` : ''}`), way && g ? h('em', {}, `${g.name}, ${Math.round(path.slice(1).reduce((n, q, i) => n + dist(q, path[i]), 0))} m`) : null]);
  const t = ui.busy || photo ? null : target(), near = !driving && !riding && [...peers.values()].some(o => o.peer.pose.k && dist(o, me) < (o.peer.pose.k === 'boat' ? 7 : 5) && Math.abs(o.v) < 5), bn = driving || riding ? -1 : boatNear(), car = !driving && !riding && ride && dist(me, ride) < 4.2; ui.text('prompt', t?.label ? [h('kbd', {}, 'E'), t.label] : !ui.busy && !photo && car ? [h('kbd', {}, 'F'), `${ride!.kind === 'bike' ? 'Get on' : 'Get in'} the ${styleOf(ride!.kind, ride!.s).name}`] : !ui.busy && !photo && bn >= 0 ? [h('kbd', {}, 'F'), `Take the ${styleOf('boat', bn).name}`] : !ui.busy && !photo && driving && ride?.kind === 'boat' && ride.z > SHORE && Math.abs(ride.x) < 182 && Math.abs(me.v) < 7 ? [h('kbd', {}, 'F'), 'Step ashore'] : !ui.busy && !photo && near ? [h('kbd', {}, 'F'), 'Ride along'] : null);
  ui.text('speed', driving ? [h('b', {}, String(Math.round(Math.abs(me.v) * 3.6))), 'km/h'] : null); const job = p.job; ui.text('task', trial ? [`Gate ${trial.gate + 1} of ${TRIAL_GATES.length}`, h('b', {}, time(performance.now() - trial.start))] : job ? [`Parcel for ${DROPS[job.drop].name}, ${Math.round(dist(me, DROPS[job.drop]))} m`, h('b', {}, job.endsAt > net.now() ? time(job.endsAt - net.now()) : 'late')] : mission());
  const op = net.op; ui.text('op', op.ending ? [`Operation ${op.no} is over`] : [h('span', {}, `Main ${doneTasks(op)} of ${op.need.main}`), h('span', {}, `Side ${op.side.length} of ${op.need.side}`), op.finale.phase !== 'locked' ? h('b', {}, finaleText(op)) : null]);
  if (photo) { const id = framed(); ui.finder(true, `${id ? LANDMARKS[id].name : 'Nothing of note in frame'}. Click to take the picture, C to put it away.`); }
  const dots: { x: number; z: number; c: string; r?: number; edge?: boolean }[] = under() ? [] : [...Object.values(LANDMARKS).map(l => ({ x: l.x, z: l.z, c: '#f4a62a', r: 8 })), ...TASKS.filter(q => doneTasks(net.op) >= q.after && (net.op.steps[q.id] ?? 0) < q.steps.length).map(q => ({ x: q.x, z: q.z, c: '#ffe14a', r: 8 })), ...(net.op.finale.phase !== 'locked' && net.op.finale.phase !== 'done' ? [{ x: FINALE.x, z: FINALE.z, c: '#ffffff', r: 11, edge: true }] : []), ...NPCS.map(n => ({ x: n.x, z: n.z, c: QUEST_KINDS.some(k => QUESTS[k].npc === n.id) ? '#2fd0bc' : ['salma', 'rafiq', 'clerk'].includes(n.id) ? '#ff7a5a' : '#d9a0ff', r: 6 })), { ...POIS.trial, c: '#ff7a5a', r: 7 }]; for (const o of peers.values()) dots.push({ x: o.x, z: o.z, c: '#7dff9a', r: 7, edge: true }); if (me.z < -90 && me.x < 250) BOATS.forEach((b, s) => { if (!taken(s)) dots.push({ x: b.x, z: b.z, c: '#59b7ff', r: 6 }); }); if (way) dots.push({ x: way.x, z: way.z, c: '#ffe14a', r: 9, edge: true }); if (ride && !driving) dots.push({ x: ride.x, z: ride.z, c: '#59b7ff', r: 6, edge: true }); if (goal) dots.push({ ...goal, c: trial ? '#ff9a2a' : '#2fe0c8', r: 10, edge: true }); ui.minimap(me.x, me.z, cam.yaw, me.r, dots, path);
}
ui.join(localStorage.getItem('nexus.name') ?? '', localStorage.getItem('nexus.coat') ?? '', async (name, coat, room, code) => {
  sound.start(); const fresh = !localStorage.getItem('nexus.token'); await net.join(name, coat, room, code); ui.phone = false; net.onWaiting = () => ui.waitingNote('Waiting for the host to start the match…'); localStorage.setItem('nexus.name', name); localStorage.setItem('nexus.coat', coat); stage.scene.remove(avatar.root); avatar = new Person(coat, net.id.charCodeAt(0)); stage.scene.add(avatar.root); term.coat = coat; joined = true; endingShown = net.op.ending ? net.op.no : -1; ui.show(true); ui.stats(net.profile); applyCase(net.profile); if (fresh || !net.profile.xp) ui.intro();
}, net.hostKey || ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname) ? async room => {
  sound.start(); const r = await net.control(room); hosting = new Control(ui, canvas, r.info, r.links, id => { const o = peers.get(id); return o ? { x: o.x, y: o.person.root.position.y, z: o.z, r: o.r, v: o.v, wheels: !!o.car || !!o.peer.pose.on } : null; }); endingShown = r.info.op.ending ? r.info.op.no : -1; document.body.classList.add('hosting');
} : null);
if (dev) (window as any).nexus = { term, ops, peerMap: peers, get hosting() { return hosting; }, talkTo, showMap, setWay, sound, city, get peers() { return peers; }, get way() { return way; }, me, cam, stage, net, ui, keys, streets, step, target, use, toggleRide, get ride() { return ride; }, board, get moored() { return moored; }, get driving() { return driving; }, set hour(v: number) { hourFix = v; }, set rain(v: number) { rainFix = v; }, go(x: number, z: number) { me.x = x; me.z = z; me.y = groundY(x, z); }, ARCHIVE };
requestAnimationFrame(frame);
