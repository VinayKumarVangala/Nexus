import { createServer } from 'node:http';
import type { IncomingMessage } from 'node:http';
import { mkdirSync, createReadStream, existsSync, statSync } from 'node:fs';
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
const game = new Game(new Store(join(data, 'nexus.db')));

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
const addresses = () => (lan ? Object.values(networkInterfaces()).flatMap(l => l ?? []).filter(n => n.family === 'IPv4' && !n.internal).map(n => `http://${n.address}:${port}`) : []);
wss.on('connection', (ws: WebSocket, req: IncomingMessage) => {
  let host: Host | null = null;
  let me: Player | null = null, count = 0, since = Date.now();
  const send = (m: object) => { if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(m)); };
  ws.on('error', () => ws.close());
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
      if (!isHostPc(req)) { send({ t: 'denied', msg: 'Only the computer running the game can host. Open http://localhost there.' }); return ws.close(); }
      host = { room: String(m.room ?? '').toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 24) || 'city', send }; game.op.hosts.add(host);
      return send({ t: 'hosting', room: host.room, now: Date.now(), links: addresses(), info: game.op.info(host) });
    }
    if (!me) {
      if (m.t !== 'hello') return;
      let token = typeof m.token === 'string' ? m.token : '', row = token ? game.store.byToken(token) : null;
      const coat = /^#[0-9a-f]{6}$/i.test(m.coat) ? m.coat : '#c8762b', name = cleanName(m.name);
      if (row && !game.op.allowed(row.id)) { send({ t: 'denied', msg: 'The host removed you from the room. Try again in a few minutes.' }); return ws.close(); }
      if (row) { row.name = name; row.coat = coat; game.store.save(row); } else ({ token, row } = game.store.create(name, coat));
      me = game.join(row, String(m.room ?? ''), msg => { send(msg); if ((msg as any).t === 'kicked') ws.close(); });
      send({ t: 'welcome', token, id: row.id, room: me.room, now: Date.now(), profile: game.profile(me), op: game.op.view(me.room, row.id) });
      return;
    }
    if (m.t === 'move') game.move(me, m.pose);
    else if (m.t === 'act') send({ t: 'reply', n: m.n, reply: game.act(me, String(m.kind), m.a) });
    else if (m.t === 'chat') game.chat(me, m.msg);
    else if (m.t === 'emote') game.emote(me, m.e);
    else if (m.t === 'board') send({ t: 'board', by: m.by, rows: game.board(me, m.by) });
  });
  ws.on('close', () => { if (me) game.leave(me); if (host) game.op.hosts.delete(host); });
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
  if (lan) console.log(`To host: open http://localhost:${port} on this computer and choose "Host this room".`);
});
