// The map in numbers. Both the server and the client read this file.
export type Vec2 = { x: number; z: number };
export type Rect = { x0: number; x1: number; z0: number; z1: number };

export const EDGE = 179;
export const ROADS_X = [{ c: -170, w: 16 }, { c: -85, w: 12 }, { c: 0, w: 20 }, { c: 85, w: 12 }, { c: 170, w: 16 }];
export const ROADS_Z = [{ c: -170, w: 16 }, { c: -60, w: 12 }, { c: 60, w: 12 }, { c: 170, w: 16 }];
export const SIDEWALK = 3;

export const PILLARS = Array.from({ length: 11 }, (_, i) => ({ x: 0, z: -150 + i * 30, no: 41 + i }));

export const THEATRE: Rect = { x0: -50, x1: -14, z0: -22, z1: 22 };
export const THEATRE_PARTITION = -24;
export const CAFE: Rect = { x0: 17, x1: 34, z0: -50, z1: -32 };
export const GARAGE: Rect = { x0: 26, x1: 50, z0: 10, z1: 40 };
export const STEPWELL = { x: -126, z: -112, outer: 16, inner: 6, depth: 8 };
export const CLOCK = { x: -40, z: -92, h: 40 };
export const TANK = { x: -122, z: -18, h: 27 };
/** The archive is its own space, far from the city, reached by a fade. */
export const ARCHIVE = { x: 600, z: 0 };

export const SPAWN = { x: 12, z: -26 };
export const STEPWELL_DOOR = { x: STEPWELL.x, z: STEPWELL.z - 3.4 };
export const LEVERS = [{ x: ARCHIVE.x - 11, z: ARCHIVE.z - 8 }, { x: ARCHIVE.x + 11, z: ARCHIVE.z - 8 }];
export const ARCHIVE_ENTRY = { x: ARCHIVE.x, z: ARCHIVE.z + 15 };

export type PoiId = 'symbol' | 'cable' | 'poster' | 'breakers' | 'projector' | 'stepdoor' | 'exit' | 'leverA' | 'leverB' | 'vault'
  | 'salma' | 'rafiq' | 'depot' | 'trial' | 'office';
export const POIS: Record<PoiId, Vec2 & { r: number; label: string }> = {
  symbol: { x: -12.6, z: 0, r: 3.2, label: 'Look at the symbol on the shutter' },
  cable: { x: -12, z: -25, r: 2.6, label: 'Look at the humming transformer' },
  poster: { x: -18, z: 21, r: 2.8, label: 'Read the show-time board' },
  breakers: { x: -23, z: 14, r: 2.6, label: 'Open the breaker panel' },
  projector: { x: -28.5, z: 10, r: 3, label: 'Examine the projector' },
  stepdoor: { ...STEPWELL_DOOR, r: 3.2, label: 'Examine the sealed door' },
  exit: { ...ARCHIVE_ENTRY, r: 2.5, label: 'Return to the stepwell' },
  leverA: { ...LEVERS[0], r: 2.4, label: 'Pull the west lever' },
  leverB: { ...LEVERS[1], r: 2.4, label: 'Pull the east lever' },
  vault: { x: ARCHIVE.x, z: ARCHIVE.z - 13, r: 3, label: 'Open the vault' },
  salma: { x: 14.6, z: -41, r: 3, label: 'Talk to Salma' },
  rafiq: { x: 24, z: 12.5, r: 3, label: 'Talk to Rafiq' },
  depot: { x: -12, z: 40, r: 3.2, label: 'Take a delivery' },
  trial: { x: 170, z: 0, r: 9, label: 'Start the Ring Road time trial' },
  office: { x: 24, z: 38, r: 3, label: 'Garage ownership papers' },
};

/** Vehicles are repainted and tuned on the garage forecourt. */
export const GARAGE_ZONE: Rect = { x0: 10, x1: 50, z0: 8, z1: 42 };

export const DROPS: (Vec2 & { name: string })[] = [
  { x: -88, z: 130, name: 'Lakshmi Tailors' }, { x: 93, z: 110, name: 'Tank View Flats' },
  { x: 93, z: -110, name: 'Moti Pearl House' }, { x: -93, z: 20, name: 'Old Press Lane' },
  { x: 40, z: -68, name: 'Station Front' }, { x: 77, z: -10, name: 'Charminar Radio Repair' },
  { x: -40, z: 68, name: 'Night Pharmacy' }, { x: 160, z: 130, name: 'Ring Road Godown' },
  { x: -160, z: -40, name: 'West Gate Stores' }, { x: 130, z: -160, name: 'Exchange Colony' },
];

export const TRIAL_GATES: Vec2[] = [
  { x: 170, z: 90 }, { x: 160, z: 170 }, { x: 0, z: 170 }, { x: -160, z: 170 },
  { x: -170, z: 0 }, { x: -160, z: -170 }, { x: 0, z: -170 }, { x: 160, z: -170 }, { x: 170, z: 0 },
];

export const TICKETS: (Vec2 & { film: string; note: string })[] = [
  { x: -30, z: -25, film: 'Raatri Express', note: 'Row F. Someone wrote "not this show" on the back.' },
  { x: -44.6, z: 0, film: 'Bhagyanagar Mallanna', note: 'First day, first show. Torn in a hurry.' },
  { x: -72, z: 40, film: 'Simha Garjana 2', note: 'Smells faintly of camphor and popcorn.' },
  { x: -126, z: -121, film: 'Neeti Chakram', note: 'Dry, although it was under water for years.' },
  { x: 46, z: 25, film: 'Turbo Tarak', note: 'Used as a bookmark in an engine manual.' },
  { x: -101, z: -76, film: 'Vennela Vana', note: 'A pressed jasmine is stuck to it.' },
  { x: 12, z: 156, film: 'Akhari Reelu', note: 'The show was cancelled. The ticket was still punched.' },
  { x: 156, z: -67.6, film: 'Dongala Circus', note: 'Admits one. Has clearly admitted several.' },
  { x: -160.6, z: 157, film: 'Prema.exe', note: 'Printed with tomorrow\'s date.' },
  { x: 77, z: 156, film: 'Bangaru Bullet', note: 'There is a phone number. It rings underground.' },
  { x: 15, z: -52.2, film: 'Chai Before War', note: 'Tea stain in the shape of a map.' },
  { x: 600, z: 11, film: 'Directorate Nine', note: 'No theatre name. No price. Seat 9.' },
];

export type LandmarkId = 'clock' | 'tank' | 'theatre' | 'stepwell' | 'metro' | 'charminar' | 'cyber' | 'thub' | 'buddha' | 'bridge' | 'golconda' | 'chowmahalla';
export const LANDMARKS: Record<LandmarkId, { x: number; y: number; z: number; name: string; max: number }> = {
  clock: { x: CLOCK.x, y: 32, z: CLOCK.z, name: 'Nizam Clock Tower', max: 120 },
  tank: { x: TANK.x, y: 24, z: TANK.z, name: 'The Old Water Tank', max: 110 },
  theatre: { x: -13, y: 10, z: 0, name: 'Sri Vaikunta Talkies', max: 60 },
  stepwell: { x: STEPWELL.x, y: -3, z: STEPWELL.z, name: 'The Stepwell', max: 40 },
  metro: { x: 0, y: 10, z: 120, name: 'Metro Line, Pillar 50', max: 60 },
  charminar: { x: 0, y: 26, z: 330, name: 'Charminar', max: 110 },
  cyber: { x: -337, y: 24, z: 0, name: 'Cyber Towers', max: 110 },
  thub: { x: -337, y: 14, z: 114, name: 'T-Hub', max: 100 },
  buddha: { x: 0, y: 14, z: -243, name: 'Buddha of Hussain Sagar', max: 170 },
  bridge: { x: -225, y: 24, z: 0, name: 'Durgam Cheruvu Cable Bridge', max: 110 },
  golconda: { x: 119, y: 16, z: 442, name: 'Golconda Fort', max: 110 },
  chowmahalla: { x: -119, y: 6, z: 452, name: 'Chowmahalla Palace', max: 80 },
};

export const dist = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.z - b.z);

/** Height of the ground, including the stepwell pit. */
export function groundY(x: number, z: number): number {
  const d = Math.max(Math.abs(x - STEPWELL.x), Math.abs(z - STEPWELL.z));
  if (d >= STEPWELL.outer) return 0;
  if (d <= STEPWELL.inner) return -STEPWELL.depth;
  return -STEPWELL.depth * (STEPWELL.outer - d) / (STEPWELL.outer - STEPWELL.inner);
}

export const SYMBOLS = ['◬', '⌖', '⏣', '⍟', '⎔', '⟁'];
/** Shared clock: one full day lasts 24 real minutes and starts in the evening. */
export const DAY_MS = 24 * 60_000;
export function hourAt(ms: number) {
  const p = (ms % DAY_MS) / DAY_MS;
  // Night gets two thirds of the cycle, because the city looks its best then.
  return p < 0.66 ? (18.5 + (p / 0.66) * 11.5) % 24 : 6 + ((p - 0.66) / 0.34) * 12.5;
}
export function rainAt(ms: number) {
  const s = Math.sin(ms / 170_000) + 0.6 * Math.sin(ms / 67_000 + 2);
  return Math.max(0, Math.min(1, s * 0.9 + 0.35));
}

// ---- The wider city. Real places, brought closer together than they are in life. ----
export type Zone = { id: string; name: string; x0: number; x1: number; z0: number; z1: number; rx: { c: number; w: number }[]; rz: { c: number; w: number }[] };
export const ZONES: Zone[] = [
  { id: 'metro', name: 'Metro District', x0: -178, x1: 178, z0: -178, z1: 178, rx: ROADS_X, rz: ROADS_Z },
  { id: 'hitec', name: 'HITEC City', x0: -518, x1: -178, z0: -178, z1: 178, rx: [{ c: -510, w: 16 }, { c: -395, w: 16 }, { c: -280, w: 16 }, { c: -170, w: 16 }], rz: ROADS_Z },
  { id: 'old', name: 'Old City', x0: -178, x1: 178, z0: 178, z1: 498, rx: [{ c: -170, w: 16 }, { c: -70, w: 12 }, { c: 70, w: 12 }, { c: 170, w: 16 }], rz: [{ c: 170, w: 16 }, { c: 270, w: 12 }, { c: 390, w: 12 }, { c: 490, w: 16 }] },
];
export const BRIDGE = { x0: -272, x1: -178, half: 6 };
export const LAKES: Rect[] = [{ x0: -268, x1: -182, z0: -50, z1: -9 }, { x0: -268, x1: -182, z0: 9, z1: 50 }];
export const HUSSAIN_SAGAR: Rect = { x0: -178, x1: 178, z0: -420, z1: -188 };
/** Where a player may stand. Anything else is out of bounds. */
export const LAND: Rect[] = [{ x0: -517, x1: 179, z0: -179, z1: 179 }, { x0: -179, x1: 179, z0: -187, z1: 498 }, { x0: 583, x1: 617, z0: -19, z1: 19 }];
export const onLand = (x: number, z: number, m = 0) => LAND.some(r => x >= r.x0 - m && x <= r.x1 + m && z >= r.z0 - m && z <= r.z1 + m);
export function clampLand(p: Vec2): boolean {
  if (onLand(p.x, p.z)) return false;
  let best = 1e9, bx = p.x, bz = p.z;
  for (const r of LAND) { const x = Math.max(r.x0, Math.min(r.x1, p.x)), z = Math.max(r.z0, Math.min(r.z1, p.z)), d = Math.hypot(x - p.x, z - p.z); if (d < best) { best = d; bx = x; bz = z; } }
  p.x = bx; p.z = bz; return true;
}
export function placeName(x: number, z: number): string {
  if (x > 400) return 'The Archive';
  const near = (a: Vec2, r: number) => Math.hypot(a.x - x, a.z - z) < r;
  if (z < -178) return 'Hussain Sagar Promenade';
  if (x < -178) return Math.abs(z) < 8 && x > -274 ? 'Durgam Cheruvu Cable Bridge' : x > -274 && Math.abs(z) < 54 ? 'Durgam Cheruvu' : near(LANDMARKS.cyber, 58) ? 'Cyber Towers' : near(LANDMARKS.thub, 52) ? 'T-Hub' : 'HITEC City';
  if (z > 178) return near(LANDMARKS.charminar, 36) ? 'Charminar' : Math.abs(x) < 66 && z > 274 && z < 386 ? 'Laad Bazaar' : x > 74 && z > 394 ? 'Golconda Fort' : x < -74 && z > 394 ? 'Chowmahalla Palace' : 'Old City';
  if (x > THEATRE.x0 && x < THEATRE.x1 && z > THEATRE.z0 && z < THEATRE.z1) return 'Sri Vaikunta Talkies';
  if (x > GARAGE.x0 && x < GARAGE.x1 && z > GARAGE.z0 && z < GARAGE.z1) return "Rafiq's Garage";
  if (Math.max(Math.abs(x), Math.abs(z)) > 160) return 'Ring Road';
  if (near(STEPWELL, 34)) return 'Stepwell Park';
  if (x < -10 && x > -80 && z > 22 && z < 54) return 'Old Bazaar';
  if (x > -80 && x < -10 && z < -64) return 'Clock Square';
  return Math.abs(x) < 13 ? 'Metro Avenue' : 'Metro District';
}

// ---- The people you can meet ----
export type NpcId = 'salma' | 'rafiq' | 'clerk' | 'venkat' | 'zubeida' | 'yadgiri' | 'farhan' | 'latha' | 'nikhil' | 'basheer' | 'ananya' | 'imran' | 'lakshmi' | 'meera' | 'gopal' | 'suresh';
export type Npc = Vec2 & { id: NpcId; name: string; job: string; r: number; coat: string; apron?: string; seed: number; pitch: number };
export const NPCS: Npc[] = [
  { id: 'salma', name: 'Salma', job: 'Irani cafe owner', x: 15.2, z: -39, r: -1.6, coat: '#8a2b4a', apron: '#e8dcc0', seed: 5, pitch: 1.1 },
  { id: 'rafiq', name: 'Rafiq', job: 'Mechanic', x: 24.6, z: 12.6, r: -1.6, coat: '#2f5f8a', apron: '#3a3f44', seed: 8, pitch: 0.8 },
  { id: 'clerk', name: 'Prakash', job: 'Parcel clerk', x: -12.3, z: 38.4, r: 1.4, coat: '#a86a22', seed: 12, pitch: 0.95 },
  { id: 'venkat', name: 'Venkat', job: 'Second-hand bookseller', x: -52, z: 38.5, r: 0, coat: '#5a6b3a', seed: 21, pitch: 0.75 },
  { id: 'zubeida', name: 'Zubeida', job: 'Pearl merchant', x: -40, z: 352, r: 2.6, coat: '#0f6b5c', seed: 23, pitch: 1.05 },
  { id: 'yadgiri', name: 'Yadgiri', job: 'Street-light lineman', x: 34, z: -182, r: 0.2, coat: '#c96a1a', seed: 27, pitch: 0.85 },
  { id: 'farhan', name: 'Farhan', job: 'Delivery dispatcher', x: -180, z: 8, r: 1.4, coat: '#1f4e8c', seed: 29, pitch: 0.95 },
  { id: 'latha', name: 'Latha', job: 'Palace curator', x: -112, z: 436, r: 3.0, coat: '#7a2f6b', seed: 31, pitch: 1.15 },
  { id: 'nikhil', name: 'Nikhil', job: 'Tinkerer', x: -326, z: 90, r: 3.1, coat: '#3d3f8a', seed: 33, pitch: 1.05 },
  { id: 'basheer', name: 'Basheer', job: 'Fort guard', x: 108, z: 402, r: 3.1, coat: '#8a7a4a', seed: 35, pitch: 0.7 },
  { id: 'ananya', name: 'Ananya', job: 'Night-shift manager', x: -302, z: 8, r: 1.5, coat: '#2a6f7f', seed: 37, pitch: 1.2 },
  { id: 'imran', name: 'Imran', job: 'Biryani cook', x: 44, z: 312, r: -2.2, coat: '#e3ddd0', apron: '#ffffff', seed: 39, pitch: 0.85 },
  { id: 'lakshmi', name: 'Lakshmi', job: 'Flower seller', x: 13, z: 296, r: 2.8, coat: '#c81e6f', seed: 41, pitch: 1.2 },
  { id: 'meera', name: 'Meera', job: 'Traveller', x: 17, z: 352, r: -2.6, coat: '#d98a16', seed: 43, pitch: 1.25 },
  { id: 'gopal', name: 'Gopal', job: 'Boatman', x: -26, z: -183, r: 0.1, coat: '#4a6b7a', seed: 45, pitch: 0.7 },
  { id: 'suresh', name: 'Suresh', job: 'Security guard', x: -303, z: -9, r: 1.5, coat: '#3a4a6a', seed: 47, pitch: 0.8 },
];
export const npc = (id: NpcId) => NPCS.find(n => n.id === id)!;
