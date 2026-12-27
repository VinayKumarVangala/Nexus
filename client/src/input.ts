// The phone and the gamepad both end up here, as movement, looking around, and the same keys a keyboard has.
import type { Net } from './net.ts';
import type { UI } from './ui.ts';

const CODES = new Set(['KeyW', 'KeyS', 'KeyF', 'KeyV', 'KeyC', 'KeyL', 'KeyH', 'KeyM', 'KeyO', 'KeyG', 'KeyB', 'Tab', 'Enter', 'Escape', 'Space', 'KeyE']);
/** Standard gamepad buttons, in order: A B X Y LB RB LT RT Back Start L3 R3 and the four arrows. */
const BUTTONS = ['act', 'Space', 'KeyF', 'KeyV', 'KeyC', 'KeyB', '', '', 'KeyM', 'Escape', 'KeyH', 'KeyG', 'KeyO', 'Tab', 'KeyL', 'Enter'];
export type Mode = 'walk' | 'drive' | 'panel' | 'photo';
const num = (v: unknown, m: number) => { const n = Number(v); return Number.isFinite(n) ? Math.max(-m, Math.min(m, n)) : 0; };

export class Input {
  x = 0; y = 0; pedal = 0; run = false; phone = false; onLook = (_: number, __: number) => {}; onShoot = () => {};
  private ui: UI; private net: Net; private px = 0; private py = 0; private prun = false; private heard = 0; private held = new Set<string>(); private was: boolean[] = []; private last = ''; private lastAt = 0; private dot = document.createElement('div'); private cx = innerWidth / 2; private cy = innerHeight / 2; private mode: Mode = 'walk'; private pad = false;
  constructor(ui: UI, net: Net) {
    this.ui = ui; this.net = net; this.dot.id = 'cursor'; this.dot.hidden = true; document.body.append(this.dot);
    net.onPhone = on => { this.phone = on; this.last = ''; this.release(); ui.phone = on; ui.stats(net.profile); ui.toast(on ? 'Your phone is connected.' : 'Your phone has disconnected.', !on); };
    net.onPad = d => this.hear(d); addEventListener('mousemove', e => { if (e.isTrusted && Math.hypot(e.movementX, e.movementY) > 2) this.dot.hidden = true; });
  }
  buzz(ms: number) { if (this.phone) this.net.send({ t: 'padout', d: { k: 'buzz', ms } }); if (this.pad) (navigator.getGamepads?.().find(Boolean) as any)?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms * 2, strongMagnitude: 0.7, weakMagnitude: 0.4 })?.catch?.(() => {}); }
  /** Lets go of everything, for when the phone goes quiet. */
  private release() { this.px = this.py = 0; this.prun = false; for (const c of [...this.held]) this.key('up', c); }
  private hear(d: any) {
    this.heard = performance.now(); if (!this.phone || !d) return;
    switch (d.k) {
      case 'ping': this.net.send({ t: 'padout', d: { k: 'pong', at: num(d.at, 1e12) } }); // falls through: the heartbeat repeats where the stick is
      case 'stick': this.px = num(d.x, 1); this.py = num(d.y, 1); this.prun = d.r === 1; break; case 'look': this.look(num(d.x, 400), num(d.y, 400), 1.6); break;
      case 'tap': if (this.ui.busy) this.tap(); break; case 'down': case 'up': this.key(d.k, String(d.c)); break; case 'stop': this.release(); break;
      case 'text': { const e = this.field(); if (e) { e.value = String(d.v ?? '').slice(0, e.maxLength > 0 ? e.maxLength : 160); e.dispatchEvent(new Event('input', { bubbles: true })); } break; }
      case 'enter': { const e = this.field(); if (e?.form) e.form.requestSubmit(); else if (e) this.press('keydown', 'Enter', e); break; }
    }
  }
  private field() { const e = document.activeElement; return e instanceof HTMLInputElement && e.type === 'text' ? e : null; }
  private press(type: string, code: string, at: Element = document.body) { at.dispatchEvent(new KeyboardEvent(type, { code, key: code.startsWith('Key') ? code[3].toLowerCase() : code, bubbles: true, cancelable: true })); }
  private key(dir: 'down' | 'up', code: string) {
    if (code === 'act') { if (dir === 'up') return; if (this.ui.busy) this.tap(); else if (this.mode === 'photo') this.onShoot(); else { const p = document.getElementById('prompt')!, k = !p.hidden && p.querySelector('kbd')?.textContent === 'F' ? 'KeyF' : 'KeyE'; this.press('keydown', k); this.press('keyup', k); } return; }
    if (code === 'close') { if (dir === 'down') this.press('keydown', 'Escape', this.field() ?? document.body); return; }
    if (!CODES.has(code)) return; if (dir === 'down') this.held.add(code); else this.held.delete(code); this.press(`key${dir}`, code);
  }
  private look(dx: number, dy: number, k: number) { if (!this.ui.busy) return this.onLook(dx * k, dy * k); this.dot.hidden = false; this.cx = Math.max(2, Math.min(innerWidth - 3, this.cx + dx * k * 1.5)); this.cy = Math.max(2, Math.min(innerHeight - 3, this.cy + dy * k * 1.5)); this.dot.style.transform = `translate(${this.cx}px, ${this.cy}px)`; const e = this.under(); this.dot.classList.toggle('hot', !!e?.closest('button, input, select, a, [role=button], canvas')); if (e) e.dispatchEvent(new PointerEvent('pointermove', this.at())); }
  private under() { return document.elementFromPoint(this.cx, this.cy); }
  private at() { return { bubbles: true, cancelable: true, composed: true, clientX: this.cx, clientY: this.cy, pointerId: 77, button: 0 }; }
  /** Presses whatever is under the pointer. */
  private tap() {
    const e = this.under(); if (!e) return; this.dot.hidden = false;
    if (e instanceof HTMLSelectElement) { e.selectedIndex = (e.selectedIndex + 1) % e.options.length; e.dispatchEvent(new Event('change', { bubbles: true })); return; }
    if (e instanceof HTMLInputElement && e.type === 'range') { const b = e.getBoundingClientRect(), lo = Number(e.min || 0), hi = Number(e.max || 100); this.slide(e, lo + ((this.cx - b.left - 8) / (b.width - 16)) * (hi - lo)); return; }
    if (e instanceof HTMLInputElement) e.focus(); for (const t of ['pointerdown', 'pointerup']) e.dispatchEvent(new PointerEvent(t, this.at())); if (e.isConnected) e.dispatchEvent(new MouseEvent('click', this.at()));
  }
  private slide(e: HTMLInputElement, v: number) { const old = e.value; e.value = String(v); if (e.value !== old) { e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); } }
  private carry = 0;
  /** With a window open, the stick scrolls it, zooms the map, or turns the dial under the pointer. */
  private scroll(dt: number) {
    const e = this.under(); if (!e || (!this.x && !this.y)) { this.carry = 0; return; }
    if (e instanceof HTMLInputElement && e.type === 'range') { const lo = Number(e.min || 0), hi = Number(e.max || 100), st = Number(e.step || 1); this.carry += (this.x * Math.abs(this.x) * (hi - lo) * 0.5 * dt) / st; const n = Math.trunc(this.carry); if (n) { this.carry -= n; this.slide(e, Number(e.value) + n * st); } return; }
    if (e instanceof HTMLCanvasElement && e.classList.contains('city')) { e.dispatchEvent(new WheelEvent('wheel', { ...this.at(), deltaY: -this.y * 900 * dt })); return; }
    for (let p: Element | null = e; p; p = p.parentElement) if (p.scrollHeight > p.clientHeight + 2 && /auto|scroll/.test(getComputedStyle(p).overflowY)) { p.scrollTop -= this.y * 900 * dt; return; }
  }
  /** Called once per frame, before the game moves. */
  update(dt: number, mode: Mode, colour: string) {
    this.mode = mode; const now = performance.now(); if (this.phone && now - this.heard > 2000 && (this.held.size || this.px || this.py || this.prun)) this.release();
    let gx = 0, gy = 0; this.pedal = 0; const g = navigator.getGamepads?.().find(q => q && q.connected && q.mapping === 'standard');
    if (g) {
      const dz = (v: number) => (Math.abs(v) < 0.16 ? 0 : (v - Math.sign(v) * 0.16) / 0.84); gx = dz(g.axes[0]); gy = -dz(g.axes[1]); const rx = dz(g.axes[2]), ry = dz(g.axes[3]); if (rx || ry) this.look(rx * Math.abs(rx) * 1100 * dt, ry * Math.abs(ry) * 800 * dt, 1);
      this.pedal = (g.buttons[7]?.value ?? 0) - (g.buttons[6]?.value ?? 0);
      g.buttons.forEach((b, i) => { if (b.pressed === !!this.was[i]) return; this.was[i] = b.pressed; this.pad = true; const c = i === 1 && mode === 'panel' && b.pressed ? 'close' : BUTTONS[i]; if (c) this.key(b.pressed ? 'down' : 'up', c); });
    }
    this.x = num(this.px + gx, 1); this.y = num(this.py + gy, 1); this.run = this.prun || Math.hypot(gx, gy) > 0.92; if (mode === 'panel') this.scroll(dt); else this.dot.hidden = true;
    if (this.phone && now - this.lastAt > 80) { const p = document.getElementById('prompt')!, s = { mode, prompt: p.hidden ? '' : [...p.childNodes].filter(n => n.nodeName !== 'KBD').map(n => n.textContent).join('').trim().slice(0, 60), text: this.field()?.value ?? null, colour }, sig = JSON.stringify({ ...s, text: s.text !== null }); if (sig !== this.last) { this.last = sig; this.lastAt = now; this.net.send({ t: 'padout', d: { k: 'state', s } }); } }
  }
}
