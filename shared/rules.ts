// Prices, rewards and scoring. No case answers live here: those stay on the server.
import type { QuestKind } from './quests.ts';
import { BOATS } from './world.ts';
/** Boats belong to the lake. Nobody owns one. */
export type VehicleKind = 'car' | 'bike' | 'auto' | 'boat';
export const VEHICLES: Record<VehicleKind, { name: string; price: number; top: number; accel: number; turn: number; seats: number; radius: number }> = {
  car: { name: 'Car', price: 0, top: 31, accel: 13, turn: 2.0, seats: 4, radius: 1.25 },
  auto: { name: 'City Auto', price: 900, top: 21, accel: 10, turn: 2.7, seats: 3, radius: 1.0 },
  bike: { name: 'Bike', price: 0, top: 38, accel: 18, turn: 2.5, seats: 2, radius: 0.7 },
  boat: { name: 'Boat', price: 0, top: 20, accel: 7, turn: 1.2, seats: 4, radius: 1.1 },
};
export const FOR_SALE: VehicleKind[] = ['car', 'auto', 'bike'];
export type Style = { name: string; type: string; top: number; accel: number; turn: number; seats: number; grip: number; wet: number; tone: number; dirt: number };
/** A call brings one of these at random. `grip` holds the road, `wet` is how much of it rain takes away, `tone` is engine pitch, `dirt` is how well it copes off the road. */
export const STYLES: Record<VehicleKind, Style[]> = {
  car: [
    { name: 'Aravalli 4x4', type: 'Off-roader', top: 30, accel: 14, turn: 2.15, seats: 4, grip: 1, wet: 0.1, tone: 0.84, dirt: 1 },
    { name: 'Golconda', type: 'SUV', top: 32, accel: 13, turn: 1.95, seats: 4, grip: 1.12, wet: 0.24, tone: 0.92, dirt: 0.86 },
    { name: 'Musi GT', type: 'Sports car', top: 37, accel: 17, turn: 2.2, seats: 2, grip: 1.05, wet: 0.36, tone: 1.18, dirt: 0.55 },
  ],
  bike: [
    { name: 'Banjara 250', type: 'Off-road bike', top: 34, accel: 19, turn: 2.75, seats: 2, grip: 1, wet: 0.1, tone: 1.08, dirt: 1 },
    { name: 'Bijli 600R', type: 'Sports bike', top: 42, accel: 21, turn: 2.35, seats: 2, grip: 1.08, wet: 0.36, tone: 1.3, dirt: 0.55 },
    { name: 'Nampally 125', type: 'City bike', top: 33, accel: 16, turn: 2.8, seats: 2, grip: 1.05, wet: 0.28, tone: 0.95, dirt: 0.74 },
  ],
  auto: [{ name: 'City Auto', type: 'Auto', top: 21, accel: 10, turn: 2.7, seats: 3, grip: 1, wet: 0.32, tone: 1, dirt: 0.6 }],
  boat: BOATS.map((_, i) => [
    { name: 'speedboat', type: 'Speedboat', top: 21, accel: 8, turn: 1.25, seats: 4, grip: 0.2, wet: 0, tone: 0.9, dirt: 1 },
    { name: 'fishing boat', type: 'Fishing boat', top: 12, accel: 4.5, turn: 1.15, seats: 4, grip: 0.26, wet: 0, tone: 0.62, dirt: 1 },
    { name: 'swan boat', type: 'Swan boat', top: 6.5, accel: 3, turn: 1.2, seats: 2, grip: 0.34, wet: 0, tone: 0, dirt: 1 },
  ][i % 3]),
};
export const styleOf = (k: VehicleKind, s: number): Style => STYLES[k][s] ?? STYLES[k][0];
/** Picks a style at random, never the one that came last time. */
export const nextStyle = (k: VehicleKind, last: number | undefined, random = Math.random): number => { const n = STYLES[k].length; return n < 2 ? 0 : last === undefined ? Math.floor(random() * n) : (last + 1 + Math.floor(random() * (n - 1))) % n; };
export const PAINTS = [
  { id: 'cream', hex: '#e8dcc0', price: 0 }, { id: 'marigold', hex: '#f2a11f', price: 120 },
  { id: 'peacock', hex: '#0a7f86', price: 120 }, { id: 'chilli', hex: '#b3202a', price: 120 },
  { id: 'indigo', hex: '#2b2f78', price: 160 }, { id: 'graphite', hex: '#23262b', price: 160 },
  { id: 'rani', hex: '#c81e6f', price: 200 },
];
/** Won by closing Case 007, never sold. */
export const CASE_PAINT = { id: 'silver-nitrate', hex: '#9fb4c4' };
export const paintHex = (id: string) => (id === CASE_PAINT.id ? CASE_PAINT.hex : PAINTS.find(p => p.id === id)?.hex ?? '#e8dcc0');
export const TUNE_PRICES = [300, 700, 1500];
export const GARAGE_PRICE = 5000;
export const GARAGE_CUT = 0.2;
export const TRADE_DAILY_PAIR_LIMIT = 3;

export const REWARD = { ticket: { t: 60, xp: 80 }, photo: { t: 120, xp: 120 }, delivery: { t: 180, xp: 90 }, trial: { t: 220, xp: 120 }, case007: { t: 1500, xp: 2500 } };
export const MEDALS = { gold: 50_000, silver: 57_000, bronze: 70_000 };

/** Doing the same job again on the same day pays less each time. */
export const repeatPay = (timesToday: number) => [1, 0.5, 0.25][timesToday] ?? 0.1;
export const levelOf = (xp: number) => 1 + Math.floor(Math.sqrt(xp / 100));
export const xpFor = (level: number) => 100 * (level - 1) ** 2;

export type Category = 'mystery' | 'missions' | 'discovery' | 'business' | 'collab' | 'competitive' | 'weekly';
export const CATEGORIES: Record<Category, { name: string; weight: number; k: number }> = {
  mystery: { name: 'Mystery', weight: 0.25, k: 100 },
  missions: { name: 'Missions', weight: 0.2, k: 20 },
  discovery: { name: 'Discovery', weight: 0.15, k: 12 },
  business: { name: 'Business', weight: 0.15, k: 10 },
  collab: { name: 'Teamwork', weight: 0.1, k: 8 },
  competitive: { name: 'Racing', weight: 0.1, k: 6 },
  weekly: { name: 'Taking part', weight: 0.05, k: 2 },
};
export const CATEGORY_IDS = Object.keys(CATEGORIES) as Category[];
export type Raw = Partial<Record<Category, number>>;
export const categoryScore = (c: Category, raw: number) => Math.round((100_000 * CATEGORIES[c].weight * raw) / (raw + CATEGORIES[c].k));
export const totalScore = (raw: Raw) => CATEGORY_IDS.reduce((s, c) => s + categoryScore(c, raw[c] ?? 0), 0);

export const shiftWord = (word: string, by: number) =>
  word.replace(/[A-Z]/g, ch => String.fromCharCode(65 + ((((ch.charCodeAt(0) - 65 + by) % 26) + 26) % 26)));

// ---- What travels between client and server ----
export type Stage = 'entry' | 'reel' | 'decode' | 'locate' | 'archive' | 'done';
export type Scene = { slot: number; cue: number; cipher: string; image: string };
/** Everything a player has earned the right to know about the case. */
export type CaseView = {
  stage: Stage; hints: number; symbol?: number; cable?: boolean; showTimes?: number[]; rules?: [string, string][];
  scenes?: Scene[]; phrase?: string[]; pillar?: number; leverAt?: number;
};
export type Vehicle = { kind: VehicleKind; paint: string; engine: number; grip: number };
export type Job = { drop: number; pay: number; endsAt: number };
export type Profile = { code: string;
  id: string; name: string; coat: string; tokens: number; xp: number; vehicles: Vehicle[]; paints: string[]; items: string[];
  tickets: number[]; photos: string[]; raw: Raw; case: CaseView; job: Job | null; bestTrial: number | null;
  garage: { owner: string | null; mine: boolean; till: number }; quests: Partial<Record<QuestKind, number>>;
};
/** x, y, z, heading, speed, vehicle ('' when on foot), its style, paint, seat owner id */
export type Pose = { x: number; y: number; z: number; r: number; v: number; k: VehicleKind | ''; s: number; p: string; on: string };
export type Peer = { id: string; name: string; coat: string; pose: Pose };
export type BoardRow = { name: string; level: number; score: number; you: boolean; parts: Record<Category, number> };
export const CIRCUITS = ['Exhaust Fan', 'Exchange Line', 'Booth Lights', 'Lamp House', 'Sound Rack'];
