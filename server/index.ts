import { createServer } from 'node:http';
import type { IncomingMessage } from 'node:http';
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

const TYPES: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png' };
let vite: any = null;
const http = createServer((req, res) => {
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
wss.on('connection', (ws: WebSocket, req: IncomingMessage) => {
  let host: Host | null = null, link: (m: object) => void = () => {};
  let me: Player | null = null, alive = true, count = 0, since = Date.now();
  const send = (m: object) => { if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(m)); };
  ws.on('error', () => ws.close());
  // Notices a connection that died without saying so, such as a laptop leaving the Wi-Fi.
  ws.on('pong', () => { alive = true; }); const beat = setInterval(() => { if (!alive) return ws.terminate(); alive = false; ws.ping(); }, 10_000);
  ws.on('message', buf => {
    if (Date.now() - since > 1000) { count = 0; since = Date.now(); }
    if (++count > 80) return ws.close();
    let m: any;
    try { m = JSON.parse(buf.toString()); } catch { return; }
    if (!m || typeof m !== 'object') return;
    if (host) {
      if (m.t !== 'host') return;
      let reply: object; try { reply = game.op.command(host, m.a); } catch (e) { console.error('host', e); reply = { ok: false, msg: 'That did not work.' }; }
      return send({ t: 'reply', n: m.n, reply });
    }
    if (!me && m.t === 'control') {
      if (!(hostKey ? sameKey(m.key) : isHostPc(req))) { send({ t: 'denied', msg: hostKey ? 'To host, open the host link shown by the start window on the computer running the game.' : 'Only the computer running the game can host. Open http://localhost there.' }); return ws.close(); }
      host = { room: String(m.room ?? '').toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 24) || 'city', send }; game.op.hosts.add(host);
      return send({ t: 'hosting', room: host.room, now: Date.now(), links: addresses(), info: game.op.info(host) });
    }
    if (!me) {
      if (m.t !== 'hello') return;
      let token = typeof m.token === 'string' ? m.token : '', row = token ? game.store.byToken(token) : null;
      const coat = /^#[0-9a-f]{6}$/i.test(m.coat) ? m.coat : '#c8762b', name = cleanName(m.name);
      if (row && !game.op.allowed(row.id)) { send({ t: 'denied', msg: 'The host removed you from the room. Try again in a few minutes.' }); return ws.close(); }
      if (!row && m.resume) { send({ t: 'denied', gone: true, msg: 'Your progress is not on this server any more.' }); return ws.close(); }
      if (row) { row.name = name; row.coat = coat; game.store.save(row); } else ({ token, row } = game.store.create(name, coat));
      link = msg => { send(msg); if ((msg as any).t === 'kicked') ws.close(); };
      me = game.join(row, String(m.room ?? ''), link, String(m.session ?? '').slice(0, 40));
      send({ t: 'welcome', token, id: row.id, room: me.room, now: Date.now(), pose: me.pose, profile: game.profile(me), op: game.op.view(me.room, row.id) });
      return;
    }
    if (me.send !== link) return; // this connection was replaced
    if (m.t === 'move') game.move(me, m.pose);
    else if (m.t === 'bye') game.leave(me);
    else if (m.t === 'act') send({ t: 'reply', n: m.n, reply: game.act(me, String(m.kind), m.a) });
    else if (m.t === 'chat') game.chat(me, m.msg);
    else if (m.t === 'emote') game.emote(me, m.e);
    else if (m.t === 'board') send({ t: 'board', by: m.by, rows: game.board(me, m.by) });
  });
  ws.on('close', () => { clearInterval(beat); if (me) game.drop(me, link); if (host) game.op.hosts.delete(host); });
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
const stop = () => { if (ending) return; ending = true; for (const p of [...game.players.values()]) game.leave(p); game.op.saveAll(); store.close(); process.exit(0); };
process.on('SIGTERM', stop); process.on('SIGINT', stop);
