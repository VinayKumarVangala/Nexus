// Storage. Money moves only through the ledger, and each reward can be paid only once.
import { DatabaseSync } from 'node:sqlite';
import { createHash, randomBytes, randomInt, randomUUID } from 'node:crypto';
import { newCase } from './case007.ts';
import type { CaseState } from './case007.ts';
import type { Category, Raw, Vehicle } from '../shared/rules.ts';
import type { QuestKind } from '../shared/quests.ts';

export type Row = {
  id: string; code: string; name: string; coat: string; tokens: number; xp: number; vehicles: Vehicle[]; paints: string[]; items: string[];
  tickets: number[]; photos: string[]; raw: Raw; case: CaseState; bestTrial: number | null; quests?: Partial<Record<QuestKind, number>>;
};
const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // no 0, O, 1, I or L, which look alike
const makeCode = () => Array.from({ length: 5 }, () => LETTERS[randomInt(LETTERS.length)]).join('');
export const cleanCode = (v: unknown) => String(v ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5);
const hash = (t: string) => createHash('sha256').update(t).digest('hex');

export class Store {
  db: DatabaseSync;
  constructor(file: string) {
    this.db = new DatabaseSync(file);
    this.db.exec(`
      PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;
      CREATE TABLE IF NOT EXISTS players (id TEXT PRIMARY KEY, token TEXT UNIQUE NOT NULL, name TEXT NOT NULL, tokens INTEGER NOT NULL DEFAULT 0 CHECK (tokens >= 0), data TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS ledger (n INTEGER PRIMARY KEY, player TEXT NOT NULL REFERENCES players(id), amount INTEGER NOT NULL, reason TEXT NOT NULL, other TEXT, at INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS rewards (player TEXT NOT NULL, key TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (player, key));
      CREATE TABLE IF NOT EXISTS daily (player TEXT NOT NULL, activity TEXT NOT NULL, day TEXT NOT NULL, count INTEGER NOT NULL, PRIMARY KEY (player, activity, day));
      CREATE TABLE IF NOT EXISTS garage (id INTEGER PRIMARY KEY CHECK (id = 1), owner TEXT, till INTEGER NOT NULL DEFAULT 0);
      INSERT OR IGNORE INTO garage (id, owner, till) VALUES (1, NULL, 0);
      CREATE TABLE IF NOT EXISTS rooms (name TEXT PRIMARY KEY, data TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
      CREATE INDEX IF NOT EXISTS ledger_player ON ledger (player);`);
    if (!(this.db.prepare('PRAGMA table_info(players)').all() as any[]).some(c => c.name === 'code')) this.db.exec('ALTER TABLE players ADD COLUMN code TEXT');
    this.db.exec('CREATE UNIQUE INDEX IF NOT EXISTS player_code ON players (code)');
    for (const r of this.db.prepare('SELECT id FROM players WHERE code IS NULL').all() as any[]) this.db.prepare('UPDATE players SET code = ? WHERE id = ?').run(this.freeCode(), r.id);
  }
  private freeCode(): string { for (;;) { const c = makeCode(); if (!this.db.prepare('SELECT 1 FROM players WHERE code = ?').get(c)) return c; } }
  /** All or nothing. */
  tx<T>(work: () => T): T {
    this.db.exec('BEGIN IMMEDIATE');
    try { const r = work(); this.db.exec('COMMIT'); return r; } catch (e) { this.db.exec('ROLLBACK'); throw e; }
  }
  create(name: string, coat: string): { token: string; row: Row } {
    const token = randomBytes(24).toString('hex'), id = randomUUID(), code = this.freeCode();
    const row: Row = { id, code, name, coat, tokens: 0, xp: 0, vehicles: (['car', 'bike'] as const).map(kind => ({ kind, paint: 'cream', engine: 0, grip: 0 })), paints: ['cream'],
      items: [], tickets: [], photos: [], raw: {}, case: newCase(), bestTrial: null };
    this.tx(() => {
      this.db.prepare('INSERT INTO players (id, token, code, name, data) VALUES (?, ?, ?, ?, ?)').run(id, hash(token), code, name, '{}');
      this.save(row);
      this.pay(row, 250, 'welcome');
    });
    return { token, row };
  }
  byToken(token: string): Row | null {
    const r = this.db.prepare('SELECT id, code, name, tokens, data FROM players WHERE token = ?').get(hash(token)) as any;
    return r ? this.read(r) : null;
  }
  private read(r: any): Row {
    const row: Row = { ...JSON.parse(r.data), id: r.id, code: r.code, name: r.name, tokens: r.tokens };
    // Progress saved before 0.4 may have no bike. Everyone has one now.
    if (Array.isArray(row.vehicles) && !row.vehicles.some(v => v?.kind === 'bike')) row.vehicles.push({ kind: 'bike', paint: 'cream', engine: 0, grip: 0 });
    return row;
  }
  byCode(code: string): Row | null { const r = this.db.prepare('SELECT id, code, name, tokens, data FROM players WHERE code = ?').get(cleanCode(code)) as any; return r ? this.read(r) : null; }
  /** Gives a player a new secret token, when they move to another browser. The old one stops working. */
  newToken(id: string): string { const token = randomBytes(24).toString('hex'); this.db.prepare('UPDATE players SET token = ? WHERE id = ?').run(hash(token), id); return token; }
  meta(key: string): string { return ((this.db.prepare('SELECT value FROM meta WHERE key = ?').get(key) as any)?.value as string) ?? ''; }
  setMeta(key: string, value: string) { this.db.prepare('INSERT INTO meta VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value').run(key, value); }
  save(row: Row) {
    const { id, code: _, name, tokens, ...data } = row;
    this.db.prepare('UPDATE players SET name = ?, data = ? WHERE id = ?').run(name, JSON.stringify(data), id);
  }
  close() { this.db.close(); }
  loadRoom(name: string): unknown { const r = this.db.prepare('SELECT data FROM rooms WHERE name = ?').get(name) as any; return r ? JSON.parse(r.data) : null; }
  saveRoom(name: string, data: unknown) { this.db.prepare('INSERT INTO rooms VALUES (?, ?) ON CONFLICT (name) DO UPDATE SET data = excluded.data').run(name, JSON.stringify(data)); }
  /** Adds or removes money and records why. Refuses to go below zero. */
  pay(row: Row, amount: number, reason: string, other: string | null = null): boolean {
    amount = Math.round(amount);
    const done = this.db.prepare('UPDATE players SET tokens = tokens + ? WHERE id = ? AND tokens + ? >= 0').run(amount, row.id, amount);
    if (!done.changes) return false;
    this.db.prepare('INSERT INTO ledger (player, amount, reason, other, at) VALUES (?, ?, ?, ?, ?)').run(row.id, amount, reason, other, Date.now());
    row.tokens += amount;
    return true;
  }
  /** True the first time only. */
  once(player: string, key: string): boolean {
    return this.db.prepare('INSERT OR IGNORE INTO rewards (player, key, at) VALUES (?, ?, ?)').run(player, key, Date.now()).changes > 0;
  }
  /** Counts an activity and returns how many times it was already done today. */
  countToday(player: string, activity: string, day = new Date().toISOString().slice(0, 10)): number {
    const r = this.db.prepare(`INSERT INTO daily VALUES (?, ?, ?, 1)
      ON CONFLICT (player, activity, day) DO UPDATE SET count = count + 1 RETURNING count`).get(player, activity, day) as any;
    return r.count - 1;
  }
  score(row: Row, c: Category, points: number) { row.raw[c] = (row.raw[c] ?? 0) + points; }
  garage() { return this.db.prepare('SELECT owner, till, (SELECT name FROM players WHERE id = owner) AS name FROM garage').get() as { owner: string | null; till: number; name: string | null }; }
  all(): Row[] {
    return (this.db.prepare('SELECT id, code, name, tokens, data FROM players').all() as any[]).map(r => this.read(r));
  }
  ledgerBalanced(id: string): boolean {
    const r = this.db.prepare('SELECT p.tokens AS t, COALESCE(SUM(l.amount), 0) AS s FROM players p LEFT JOIN ledger l ON l.player = p.id WHERE p.id = ?').get(id) as any;
    return r.t === r.s;
  }
}
