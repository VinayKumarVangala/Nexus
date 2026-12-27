// One file with everyone's progress. The host can download it, keep it, and load it on any computer.
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { gunzipSync, gzipSync } from 'node:zlib';
import { Store } from './store.ts';

const TABLES = {
  players: ['id', 'token', 'code', 'name', 'tokens', 'data'], ledger: ['player', 'amount', 'reason', 'other', 'at'], rewards: ['player', 'key', 'at'],
  daily: ['player', 'activity', 'day', 'count'], garage: ['owner', 'till'], rooms: ['name', 'data'],
} as const;
type Table = keyof typeof TABLES;
type Save = { app: 'nexus'; version: 1; at: number; tables: Record<Table, unknown[][]> };
export const SAVE_LIMIT = 20 * 1024 * 1024;
const sum = (s: string) => createHash('sha256').update(s).digest('hex');

export function exportSave(store: Store, at = Date.now()): Buffer {
  const tables = {} as Save['tables'];
  store.tx(() => { for (const [t, cols] of Object.entries(TABLES)) tables[t as Table] = (store.db.prepare(`SELECT ${cols.join(', ')} FROM ${t}`).all() as any[]).map(r => cols.map(c => r[c])); });
  const body = JSON.stringify({ app: 'nexus', version: 1, at, tables } satisfies Save);
  return gzipSync(JSON.stringify({ sum: sum(body), body }));
}
export function wipe(store: Store) { store.tx(() => clear(store)); }
function clear(store: Store) { store.db.exec("DELETE FROM ledger; DELETE FROM rewards; DELETE FROM daily; DELETE FROM rooms; UPDATE garage SET owner = NULL, till = 0; DELETE FROM players;"); }

/** Replaces all progress with the file's. Changes nothing if the file is damaged. */
export function importSave(store: Store, file: Buffer): { players: number; at: number } {
  const bad = () => new Error('This is not a NEXUS save file, or it is damaged.');
  let s: Save;
  try {
    const outer = JSON.parse(gunzipSync(file, { maxOutputLength: SAVE_LIMIT * 8 }).toString('utf8'));
    if (typeof outer.body !== 'string' || sum(outer.body) !== outer.sum) throw 0;
    s = JSON.parse(outer.body);
  } catch { throw bad(); }
  if (s?.app !== 'nexus' || typeof s.at !== 'number') throw bad();
  if (s.version !== 1) throw new Error('This save comes from a newer version of NEXUS. Update the game first.');
  try {
    store.tx(() => {
      clear(store);
      for (const [t, cols] of Object.entries(TABLES)) {
        const rows = s.tables[t as Table]; if (!Array.isArray(rows)) throw bad();
        const put = t === 'garage' ? store.db.prepare('UPDATE garage SET owner = ?, till = ?') : store.db.prepare(`INSERT INTO ${t} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`);
        for (const r of rows) { if (!Array.isArray(r) || r.length !== cols.length) throw bad(); put.run(...(r as any[])); }
      }
      // Every player must be readable, with money that matches its history.
      for (const p of store.all()) if (!Array.isArray(p.vehicles) || !Array.isArray(p.items) || !Array.isArray(p.tickets) || !Array.isArray(p.photos) || !Array.isArray(p.paints) || !p.case || !p.raw || typeof p.xp !== 'number' || !store.ledgerBalanced(p.id)) throw bad();
      for (const r of s.tables.rooms) { const d = JSON.parse(String(r[1])); if (!d?.season?.tally || !Array.isArray(d.season.cells) || !Array.isArray(d.zones) || !d.sky) throw bad(); }
    });
  } catch { throw bad(); }
  return { players: s.tables.players.length, at: s.at };
}

// "node server/saves.ts" writes the current progress to standard output, and "--erase" deletes it. The start script uses both.
if (import.meta.main) { const store = new Store(join(process.env.NEXUS_DATA ?? 'data', 'nexus.db')); if (process.argv.includes('--erase')) wipe(store); else process.stdout.write(exportSave(store)); store.close(); }
