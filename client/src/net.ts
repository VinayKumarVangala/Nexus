import type { HostInfo, OpView } from '../../shared/operation.ts';
import type { BoardRow, Peer, Pose, Profile } from '../../shared/rules.ts';
export type Reply = { ok: boolean; msg?: string; [k: string]: any };
export class Net {
  private ws!: WebSocket; private n = 0; private waiting = new Map<number, (r: Reply) => void>(); offset = 0; id = ''; room = ''; profile!: Profile; op!: OpView; open = false;
  onProfile = (_: Profile) => {}; onPeers = (_: Peer[], __: number) => {}; onPlace = (_: number, __: number) => {}; onToast = (_: string) => {}; onChat = (_: { from: string; id: string; msg: string }) => {}; onBoard = (_: BoardRow[], __: string) => {}; onLost = (_: string) => {}; onLink = (_: boolean, __?: Pose) => {}; onWaiting = () => {}; onPad = (_: any) => {}; onPhone = (_: boolean) => {}; onOp = (_: OpView, __: OpView) => {}; onNews = (_: string) => {}; onSignal = (_: number, __: boolean) => {}; onInfo = (_: HostInfo) => {}; onLog = (_: number, __: string, ___: boolean) => {}; onEmote = (_: { from: string; id: string; e: string }) => {};
  now() { return Date.now() + this.offset; }
  join(name: string, coat: string, room: string, code = ''): Promise<void> { return this.connect({ t: 'hello', code, name, coat, room, session: this.session }) as Promise<any>; }
  /** The host link carries a private key after the #, which browsers never send to servers or put in logs. */
  /** Remembered in this browser, so every tab on the host's computer can host. */
  hostKey = (() => { const m = /^#host=([\w-]+)$/.exec(location.hash); if (m) { localStorage.setItem('nexus.host', m[1]); history.replaceState(null, '', location.pathname + location.search); } return localStorage.getItem('nexus.host') ?? ''; })();
  /** Opens the host's connection. */
  async control(room: string): Promise<{ links: string[]; info: HostInfo }> {
    try { return await this.connect({ t: 'control', room, key: this.hostKey }); }
    catch (e: any) { if (e.denied && this.hostKey) { this.hostKey = ''; localStorage.removeItem('nexus.host'); } throw e; }
  }
  private session = Array.from(crypto.getRandomValues(new Uint8Array(12)), b => b.toString(16).padStart(2, '0')).join(''); private hello: object = {}; private last = 0;
  constructor() {
    addEventListener('hashchange', () => { if (location.hash.startsWith('#host=')) location.reload(); }); // the host link, pasted into a tab that already shows the game
    addEventListener('pagehide', () => this.send({ t: 'bye' }));
    setInterval(() => { if (this.open && performance.now() - this.last > 6000) { this.ws.onclose = null; this.ws.close(); this.dropped(''); } }, 1000);
  }
  private dropped(why: string) {
    if (!this.open) return; this.open = false; this.waiting.forEach(w => w({ ok: false, msg: 'Connection lost.' })); this.waiting.clear(); if (why) this.onLost(why); else void this.comeBack();
  }
  /** Keeps trying for a minute and a half, then gives up. */
  private async comeBack() {
    this.onLink(false); const until = performance.now() + 90_000; let wait = 250;
    while (performance.now() < until) { try { const m = await this.connect({ ...this.hello, code: '', resume: true }); this.onLink(true, m.pose); return; } catch (e: any) { if (e.gone) return location.reload(); if (e.denied) return this.onLost(e.message); } await new Promise(r => setTimeout(r, wait)); wait = Math.min(3000, wait * 1.7); }
    this.onLost('The game server cannot be reached.');
  }
  private connect(hello: object): Promise<any> {
    if (this.ws && !this.open) { this.ws.onclose = null; this.ws.close(); } // stop waiting at the gate
    this.hello = hello; const token = localStorage.getItem('nexus.token') ?? '';
    return new Promise((done, fail) => {
      const ws = (this.ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`)); let kicked = '';
      const slow = setTimeout(() => { fail(new Error('The game server did not answer.')); ws.close(); }, 5000);
      ws.onopen = () => ws.send(JSON.stringify({ ...hello, token }));
      ws.onerror = () => fail(new Error('Could not reach the game server.'));
      ws.onclose = () => { clearTimeout(slow); fail(new Error('The game server closed the connection.')); if (ws === this.ws) this.dropped(kicked); };
      ws.onmessage = e => { const m = JSON.parse(e.data); this.last = performance.now(); clearTimeout(slow); switch (m.t) {
        case 'welcome': localStorage.setItem('nexus.token', m.token); this.id = m.id; this.room = m.room; this.offset = m.now - Date.now(); this.profile = m.profile; this.op = m.op; this.open = true; done(m); break;
        case 'hosting': this.room = m.room; this.offset = m.now - Date.now(); this.op = m.info.op; this.open = true; done(m); break; case 'denied': fail(Object.assign(new Error(m.msg), { denied: true, gone: !!m.gone })); break;
        case 'waiting': this.onWaiting(); break; case 'pad': this.onPad(m.d); break; case 'padon': this.onPhone(true); break; case 'padoff': this.onPhone(false); break; case 'op': { const old = this.op; this.op = m.op; this.onOp(m.op, old); break; } case 'news': this.onNews(m.msg); break; case 'signal': this.onSignal(m.v, m.danger); break; case 'info': { const old = this.op; this.op = m.info.op; this.onOp(m.info.op, old); this.onInfo(m.info); break; } case 'log': this.onLog(m.at, m.msg, m.warn); break;
        case 'profile': this.profile = m.profile; this.onProfile(m.profile); break; case 'peers': this.onPeers(m.peers, m.now); break; case 'place': this.onPlace(m.x, m.z); break; case 'toast': this.onToast(m.msg); break;
        case 'chat': this.onChat(m); break; case 'emote': this.onEmote(m); break; case 'board': this.onBoard(m.rows, m.by); break; case 'kicked': kicked = m.why ?? 'You joined from another window.'; break; case 'reply': this.waiting.get(m.n)?.(m.reply); this.waiting.delete(m.n); break; } };
    });
  }
  send(m: object) { if (this.open && this.ws.readyState === 1) this.ws.send(JSON.stringify(m)); }
  move(pose: Pose) { this.send({ t: 'move', pose }); }
  chat(msg: string) { this.send({ t: 'chat', msg }); }
  emote(e: string) { this.send({ t: 'emote', e }); }
  board(by: string) { this.send({ t: 'board', by }); }
  act(kind: string, a: object = {}): Promise<Reply> { return this.ask({ t: 'act', kind, a }); }
  command(a: object): Promise<Reply> { return this.ask({ t: 'host', a }); }
  private ask(m: object): Promise<Reply> { return new Promise(r => { if (!this.open) return r({ ok: false, msg: 'Not connected.' }); const n = ++this.n; this.waiting.set(n, r); this.send({ ...m, n }); }); }
}
