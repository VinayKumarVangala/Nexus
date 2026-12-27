import { createServer } from 'node:http';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { mkdirSync, createReadStream, existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { networkInterfaces } from 'node:os';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { WebSocketServer } from 'ws';
import type { WebSocket } from 'ws';
import { Game } from './game.ts';
import type { Player } from './game.ts';
import { openGround } from '../client/src/layout.ts';
import type { Host } from './operation.ts';
import { SAVE_LIMIT, exportSave, importSave, wipe } from './saves.ts';
import { Store } from './store.ts';

const lan = process.argv.includes('--lan'), dev = process.argv.includes('--dev');
const port = Number(process.env.PORT ?? 4173), root = resolve(import.meta.dirname, '..'), dist = join(root, 'dist');
const data = process.env.NEXUS_DATA ?? join(root, 'data');
mkdirSync(data, { recursive: true });
const store = new Store(join(data, 'nexus.db')), game = new Game(store);
/** In a container every visitor seems to come from the same address, so the host proves who they are with a private key instead. */
const keyFile = join(data, 'host-key.txt'), hostKey = process.argv.includes('--host-key') ? readKey() : '';
function readKey() {
  const old = existsSync(keyFile) ? readFileSync(keyFile, 'utf8').trim() : ''; if (/^[\w-]{24,}$/.test(old)) return old;
  const key = randomBytes(24).toString('base64url'); writeFileSync(keyFile, key, { mode: 0o600 }); return key;
}
const sameKey = (v: unknown) => { const a = Buffer.from(String(v ?? '')), b = Buffer.from(hostKey); return a.length === b.length && timingSafeEqual(a, b); };

// On a network, players wait until the host starts a match. After a crash the match simply goes on.
const match = game.op.match, waiting = new Set<() => void>();
function count() { const r = store.db.prepare('SELECT COUNT(*) AS n FROM players').get() as any; match.players = r.n; match.at = Number(store.meta('at')) || 0; }
match.open = !lan || store.meta('open') === '1'; count();
function setOpen(on: boolean) { match.open = on; store.setMeta('open', on ? '1' : '0'); if (!on) store.setMeta('at', String(Date.now())); count(); if (on) for (const go of [...waiting]) go(); }
/** Ends the match for everyone. Progress is written first, or thrown away if the host said so. */
function endMatch(keep: boolean) {
  const why = keep ? 'The host ended the match. Your progress is saved.' : 'The host ended the match without saving.';
  for (const p of [...game.players.values()]) { store.save(p.row); p.send({ t: 'kicked', why }); game.leave(p); }
  if (keep) game.op.saveAll(); else wipe(store); game.op.forget(); setOpen(false);
}
function matchCommand(a: any) {
  if (a.do === 'end') { if (!match.open) return { ok: false, msg: 'No match is running.' }; endMatch(a.keep !== false); return { ok: true, msg: a.keep !== false ? 'Match ended. Progress is saved.' : 'Match ended. Nothing was saved.' }; }
  if (match.open) return { ok: false, msg: 'End the current match first.' };
  if (a.do === 'new') { wipe(store); game.op.forget(); game.op.setRules(a.rules); }
  setOpen(true); return { ok: true, msg: a.do === 'new' ? 'A new match has started' : 'The match goes on' };
}
/** The host's save file: GET downloads it, POST loads one. The custom header keeps other web sites out. */
function saveFile(req: IncomingMessage, res: ServerResponse) {
  const say = (code: number, body: object) => { res.writeHead(code, { 'content-type': 'application/json' }).end(JSON.stringify(body)); }, key = req.headers['x-nexus-host'];
  if (key === undefined || !(hostKey ? sameKey(key) : isHostPc(req))) return say(403, { ok: false, msg: 'Only the host can do that.' });
  if (req.method === 'GET') { game.saveAll(); const file = exportSave(store); res.writeHead(200, { 'content-type': 'application/octet-stream', 'cache-control': 'no-store', 'content-length': file.length }).end(file); return; }
  if (req.method !== 'POST') return say(405, { ok: false });
  if (match.open) return say(409, { ok: false, msg: 'End the current match first.' });
  const parts: Buffer[] = []; let size = 0;
  req.on('data', (b: Buffer) => { size += b.length; if (size > SAVE_LIMIT) { say(413, { ok: false, msg: 'That file is too large.' }); req.destroy(); } else parts.push(b); });
  req.on('end', () => {
    if (size > SAVE_LIMIT || match.open) return;
    try { const r = importSave(store, Buffer.concat(parts)); game.op.forget(); store.setMeta('at', String(r.at)); count(); say(200, { ok: true, players: r.players, msg: `Loaded ${r.players} ${r.players === 1 ? 'player' : 'players'}` }); }
    catch (e) { say(400, { ok: false, msg: (e as Error).message }); }
  });
}

const TYPES: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png' };
let vite: any = null;
const http = createServer((req, res) => {
  if (req.url === '/save') return saveFile(req, res);
  if (vite) return vite.middlewares(req, res);
  let path = '/';
  try { path = decodeURIComponent(new URL(req.url ?? '/', 'http://x').pathname); } catch { /* fall through to the home page */ }
  let file = normalize(join(dist, path));
  if (!(file + sep).startsWith(dist + sep)) { res.writeHead(403).end(); return; }
  if (!existsSync(file) || statSync(file).isDirectory()) file = join(dist, 'index.html');
  if (!existsSync(file)) { res.writeHead(503).end('Run "npm run build" first.'); return; }
  res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' });
  createReadStream(file).pipe(res);
});
if (dev) {
  const { createServer: createVite } = await import('vite');
  vite = await createVite({ root: join(root, 'client'), configFile: join(root, 'vite.config.ts'), server: { middlewareMode: true, hmr: false }, appType: 'spa' });
}

const wss = new WebSocketServer({ noServer: true, maxPayload: 8192 });
http.on('upgrade', (req, socket, head) => {
  // Only pages served by this same server may connect.
  const origin = req.headers.origin;
  let same = !origin;
  try { same ||= new URL(origin!).host === req.headers.host; } catch { /* not a valid origin */ }
  if (req.url !== '/ws' || !same) { socket.destroy(); return; }
  wss.handleUpgrade(req, socket, head, ws => wss.emit('connection', ws, req));
});

const cleanName = (v: unknown) => String(v ?? '').replace(/[^\p{L}\p{N}\p{M} _.-]/gu, '').trim().slice(0, 18) || 'Traveller';
/** Only a browser on this same computer, opened as localhost, may host. */
const isHostPc = (req: IncomingMessage) => ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress ?? '') && /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(req.headers.host ?? '');
const given = (process.env.NEXUS_LINKS ?? '').split(',').map(s => s.trim()).filter(s => /^https?:\/\/[\w.:-]+$/.test(s));
const addresses = () => given.length || hostKey ? given : (lan ? Object.values(networkInterfaces()).flatMap(l => l ?? []).filter(n => n.family === 'IPv4' && !n.internal).map(n => `http://${n.address}:${port}`) : []);
/** Counts wrong player codes in the last minute, for the whole server. */
let wrong: number[] = [];
const guesses = (add: boolean) => { wrong = wrong.filter(t => Date.now() - t < 60_000); if (add) wrong.push(Date.now()); return wrong.length; };
wss.on('connection', (ws: WebSocket, req: IncomingMessage) => {
  let phoneOf: Player | null = null; // set when this connection is a phone used as a controller
  let host: Host | null = null, link: (m: object) => void = () => {}, waiter: (() => void) | null = null;
  let me: Player | null = null, alive = true, count = 0, since = Date.now();
  const send = (m: object) => { if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(m)); };
  const toPhone = (m: object) => { if ((m as any).t !== 'padout') phoneOf = null; send(m); };
  function enter(m: any) {
    let token = typeof m.token === 'string' ? m.token : '', row = token ? game.store.byToken(token) : null;
    if (m.code) { // a returning player on another browser
      const refuse = (msg: string) => { send({ t: 'denied', msg }); ws.close(); };
      if (guesses(false) > 12) return refuse('Too many wrong codes. Wait a minute.');
      row = game.store.byCode(m.code); if (!row) { guesses(true); return refuse('No player has that code.'); }
      const there = game.players.get(row.id); if (there && !there.away) return refuse('That player is in the city right now.'); if (there) game.leave(there);
      token = game.store.newToken(row.id);
    }
    const coat = /^#[0-9a-f]{6}$/i.test(m.coat) ? m.coat : '#c8762b', name = cleanName(m.name);
    if (row && !game.op.allowed(row.id)) { send({ t: 'denied', msg: 'The host removed you from the room. Try again in a few minutes.' }); return ws.close(); }
    if (!row && m.resume) { send({ t: 'denied', gone: true, msg: 'Your progress is not on this server any more.' }); return ws.close(); }
    if (row) { row.name = name; row.coat = coat; game.store.save(row); } else ({ token, row } = game.store.create(name, coat));
    link = msg => { send(msg); if ((msg as any).t === 'kicked') ws.close(); };
    me = game.join(row, String(m.room ?? ''), link, String(m.session ?? '').slice(0, 40));
    send({ t: 'welcome', token, id: row.id, room: me.room, now: Date.now(), phone: !!me.pad, pose: me.pose, profile: game.profile(me), op: game.op.view(me.room, row.id) });
  }
  ws.on('error', () => ws.close());
  // Notices a connection that died without saying so, such as a laptop leaving the Wi-Fi.
  ws.on('pong', () => { alive = true; }); const beat = setInterval(() => { if (!alive) return ws.terminate(); alive = false; ws.ping(); }, 10_000);
  ws.on('message', buf => {
    if (Date.now() - since > 1000) { count = 0; since = Date.now(); }
    if (++count > (phoneOf ? 400 : 80)) return ws.close();
    let m: any;
    try { m = JSON.parse(buf.toString()); } catch { return; }
    if (!m || typeof m !== 'object') return;
    if (host) {
      if (m.t !== 'host') return;
      let reply: object; try { reply = ['continue', 'new', 'end'].includes(m.a?.do) ? matchCommand(m.a) : game.op.command(host, m.a); } catch (e) { console.error('host', e); reply = { ok: false, msg: 'That did not work.' }; }
      return send({ t: 'reply', n: m.n, reply });
    }
    if (phoneOf) { if (m.t === 'p' && phoneOf.pad === toPhone) phoneOf.send({ t: 'pad', d: m.d }); return; }
    if (!me && !waiter && m.t === 'pad') {
      if (guesses(false) > 12) return send({ t: 'padno', msg: 'Too many wrong codes. Wait a minute.' });
      const row = store.byCode(m.code); if (!row) { guesses(true); return send({ t: 'padno', msg: 'No player has that code.' }); }
      const p = game.players.get(row.id); if (!p) return send({ t: 'padwait' });
      p.pad?.({ t: 'padno', msg: 'Another phone has taken over.' }); p.pad = toPhone; phoneOf = p; p.send({ t: 'padon' }); return send({ t: 'padok', name: row.name });
    }
    if (!me && m.t === 'control') {
      if (!(hostKey ? sameKey(m.key) : isHostPc(req))) { send({ t: 'denied', msg: hostKey ? 'This page does not have the host key. Copy the whole host link from the start window, including the part after #host=, and open it here.' : 'Only the computer running the game can host. Open http://localhost there.' }); return ws.close(); }
      host = { room: String(m.room ?? '').toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 24) || 'city', send }; game.op.hosts.add(host);
      return send({ t: 'hosting', room: host.room, now: Date.now(), links: addresses(), info: game.op.info(host) });
    }
    if (!me) {
      if (m.t !== 'hello' || waiter) return;
      if (!match.open) { send({ t: 'waiting' }); waiting.add((waiter = () => { waiting.delete(waiter!); waiter = null; enter(m); })); return; }
      return enter(m);
    }
    if (me.send !== link) return; // this connection was replaced
    if (m.t === 'move') game.move(me, m.pose);
    else if (m.t === 'padout') me.pad?.({ t: 'padout', d: m.d });
    else if (m.t === 'bye') game.leave(me);
    else if (m.t === 'act') send({ t: 'reply', n: m.n, reply: game.act(me, String(m.kind), m.a) });
    else if (m.t === 'chat') game.chat(me, m.msg);
    else if (m.t === 'emote') game.emote(me, m.e);
    else if (m.t === 'board') send({ t: 'board', by: m.by, rows: game.board(me, m.by) });
  });
  ws.on('close', () => { clearInterval(beat); if (phoneOf?.pad === toPhone) { phoneOf.pad = null; phoneOf.send({ t: 'padoff' }); } if (waiter) waiting.delete(waiter); if (me) game.drop(me, link); if (host) game.op.hosts.delete(host); });
});
setInterval(() => {
  const rooms = new Set([...game.players.values()].map(p => p.room));
  for (const room of rooms) { const msg = { t: 'peers', now: Date.now(), peers: game.peers(room) }; for (const p of game.inRoom(room)) p.send(msg); for (const h of game.op.hosts) if (h.room === room) h.send(msg); }
  for (const h of game.op.hosts) if (!rooms.has(h.room)) h.send({ t: 'peers', now: Date.now(), peers: [] });
}, 66);
setInterval(() => { try { game.op.tick(); } catch (e) { console.error('tick', e); } }, 1000);

openGround(0, 0); // works out the walkable city once, before anyone is waiting
http.listen(port, lan ? '0.0.0.0' : '127.0.0.1', () => {
  console.log(`NEXUS is running: http://localhost:${port}`);
  for (const a of addresses()) console.log(`Friends on your network: ${a}`);
  if (lan && !hostKey) console.log(`To host: open http://localhost:${port} on this computer and choose "Host this room".`);
});
/** Saves everything before the program ends, so stopping the container never loses progress. */
let ending = false;
const stop = () => { if (ending) return; ending = true; for (const p of [...game.players.values()]) { store.save(p.row); game.leave(p); } game.op.saveAll(); if (lan) setOpen(false); store.close(); process.exit(0); };
process.on('SIGTERM', stop); process.on('SIGINT', stop);
