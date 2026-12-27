import type { HostInfo, OpView } from '../../shared/operation.ts';
import type { BoardRow, Peer, Pose, Profile } from '../../shared/rules.ts';
export type Reply = { ok: boolean; msg?: string; [k: string]: any };
export class Net {
  private ws!: WebSocket; private n = 0; private waiting = new Map<number, (r: Reply) => void>(); offset = 0; id = ''; room = ''; profile!: Profile; op!: OpView; open = false;
  onProfile = (_: Profile) => {}; onPeers = (_: Peer[], __: number) => {}; onPlace = (_: number, __: number) => {}; onToast = (_: string) => {}; onChat = (_: { from: string; id: string; msg: string }) => {}; onBoard = (_: BoardRow[], __: string) => {}; onLost = (_: string) => {}; onOp = (_: OpView, __: OpView) => {}; onNews = (_: string) => {}; onSignal = (_: number, __: boolean) => {}; onInfo = (_: HostInfo) => {}; onLog = (_: number, __: string, ___: boolean) => {}; onEmote = (_: { from: string; id: string; e: string }) => {};
  now() { return Date.now() + this.offset; }
  join(name: string, coat: string, room: string): Promise<void> { return this.connect({ t: 'hello', token: localStorage.getItem('nexus.token') ?? '', name, coat, room }) as Promise<any>; }
  /** The host link carries a private key after the #, which browsers never send to servers or put in logs. */
  hostKey = (() => { const m = /^#host=([\w-]+)$/.exec(location.hash); if (m) { sessionStorage.setItem('nexus.host', m[1]); history.replaceState(null, '', location.pathname + location.search); } return sessionStorage.getItem('nexus.host') ?? ''; })();
  /** Opens the host's connection. */
  control(room: string): Promise<{ links: string[]; info: HostInfo }> { return this.connect({ t: 'control', room, key: this.hostKey }); }
  private connect(hello: object): Promise<any> {
    return new Promise((done, fail) => {
      const ws = (this.ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`)); let kicked = '';
      ws.onopen = () => ws.send(JSON.stringify(hello));
      ws.onerror = () => fail(new Error('Could not reach the game server.'));
      ws.onclose = () => { if (this.open) { this.open = false; this.waiting.forEach(w => w({ ok: false, msg: 'Connection lost.' })); this.waiting.clear(); this.onLost(kicked || 'The connection to the server was lost.'); } };
      ws.onmessage = e => { const m = JSON.parse(e.data); switch (m.t) {
        case 'welcome': localStorage.setItem('nexus.token', m.token); this.id = m.id; this.room = m.room; this.offset = m.now - Date.now(); this.profile = m.profile; this.op = m.op; this.open = true; done(null); break;
        case 'hosting': this.room = m.room; this.offset = m.now - Date.now(); this.op = m.info.op; this.open = true; done(m); break; case 'denied': fail(new Error(m.msg)); break;
        case 'op': { const old = this.op; this.op = m.op; this.onOp(m.op, old); break; } case 'news': this.onNews(m.msg); break; case 'signal': this.onSignal(m.v, m.danger); break; case 'info': { const old = this.op; this.op = m.info.op; this.onOp(m.info.op, old); this.onInfo(m.info); break; } case 'log': this.onLog(m.at, m.msg, m.warn); break;
        case 'profile': this.profile = m.profile; this.onProfile(m.profile); break; case 'peers': this.onPeers(m.peers, m.now); break; case 'place': this.onPlace(m.x, m.z); break; case 'toast': this.onToast(m.msg); break;
        case 'chat': this.onChat(m); break; case 'emote': this.onEmote(m); break; case 'board': this.onBoard(m.rows, m.by); break; case 'kicked': kicked = m.why ?? 'You joined from another window.'; break; case 'reply': this.waiting.get(m.n)?.(m.reply); this.waiting.delete(m.n); break; } };
    });
  }
  private send(m: object) { if (this.open && this.ws.readyState === 1) this.ws.send(JSON.stringify(m)); }
  move(pose: Pose) { this.send({ t: 'move', pose }); }
  chat(msg: string) { this.send({ t: 'chat', msg }); }
  emote(e: string) { this.send({ t: 'emote', e }); }
  board(by: string) { this.send({ t: 'board', by }); }
  act(kind: string, a: object = {}): Promise<Reply> { return this.ask({ t: 'act', kind, a }); }
  command(a: object): Promise<Reply> { return this.ask({ t: 'host', a }); }
  private ask(m: object): Promise<Reply> { return new Promise(r => { if (!this.open) return r({ ok: false, msg: 'Not connected.' }); const n = ++this.n; this.waiting.set(n, r); this.send({ ...m, n }); }); }
}
