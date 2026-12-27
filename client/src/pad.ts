// The phone screen: a stick, a look area and buttons. It only sends touches; the computer runs the game.
import './pad.css';

const make = <K extends keyof HTMLElementTagNameMap>(tag: K, props: Record<string, any> = {}, ...kids: (Node | string)[]) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(props)) if (k.startsWith('aria-')) e.setAttribute(k, v); else (e as any)[k] = v; e.append(...kids); return e; };
type State = { mode: 'walk' | 'drive' | 'panel' | 'photo'; prompt: string; text: string | null; colour: string };
const root = document.getElementById('ui')!; document.body.classList.add('pad'); document.getElementById('view')!.remove();
let ws: WebSocket | null = null, code = '', paired = false, state: State = { mode: 'walk', prompt: '', text: null, colour: '#f4a62a' }, retry = 0;
const out = (d: object) => { if (paired && ws?.readyState === 1 && ws.bufferedAmount < 4096) ws.send(JSON.stringify({ t: 'p', d })); };

// ---- Pairing ----
const box = make('input', { type: 'text', id: 'code', maxLength: 5, autocomplete: 'off', autocapitalize: 'characters', spellcheck: false, inputMode: 'text', value: localStorage.getItem('nexus.pad') ?? '' }), note = make('p', { role: 'status' });
const link = make('a', { href: `/?play${location.search.replace(/^\?/, '&')}${location.hash}` }, 'Play on this device instead');
const form = make('form', { id: 'pair' }, make('h1', {}, 'NEXUS'), make('p', {}, 'This phone is your controller. Join the game on your computer first, then enter the player code shown at the top right of its screen.'), make('label', { htmlFor: 'code' }, 'Player code'), box, make('button', { type: 'submit' }, 'Connect'), note, link);
form.onsubmit = e => { e.preventDefault(); code = box.value.toUpperCase().replace(/[^A-Z0-9]/g, ''); if (code.length !== 5) { note.textContent = 'The code has five letters and numbers.'; return; } box.blur(); void document.documentElement.requestFullscreen?.().catch(() => {}); connect(); };
function connect() {
  clearTimeout(retry); if (ws) { ws.onclose = null; ws.close(); } note.textContent = 'Connecting…';
  const s = (ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`)); s.onopen = () => s.send(JSON.stringify({ t: 'pad', code }));
  s.onmessage = e => {
    const m = JSON.parse(e.data);
    if (m.t === 'padok') { paired = true; localStorage.setItem('nexus.pad', code); sessionStorage.setItem('nexus.pad', code); note.textContent = ''; who.textContent = m.name; root.replaceChildren(deck); draw(); }
    else if (m.t === 'padout') hear(m.d);
    else if (m.t === 'padno') { sessionStorage.removeItem('nexus.pad'); lose(m.msg); }
    else if (m.t === 'padwait' || m.t === 'padoff') { lose(m.msg ?? 'Waiting for your computer to join the city…'); again(); }
  };
  s.onclose = () => { if (s !== ws) return; lose('Connection lost. Trying again…'); again(); };
}
const again = () => { clearTimeout(retry); retry = window.setTimeout(connect, 1500); };
function lose(why: string) { paired = false; stick = null; setRun(false); sent = ''; knob(); root.replaceChildren(form); note.textContent = why; }

// ---- Controls ----
const hold = (el: HTMLElement, e: PointerEvent) => { try { el.setPointerCapture(e.pointerId); } catch { /* the finger already left */ } };
const who = make('b'), delay = make('span'), area = make('div', { id: 'area' }), base = make('div', { id: 'stick' }, make('i')), hint = make('p', { id: 'hint' });
/** A button that is held down for as long as the finger stays on it. */
function key(label: string, code: string, id = '') { const b = make('button', { type: 'button', id }, label); const up = (e: PointerEvent) => { if (!b.classList.contains('on')) return; b.classList.remove('on'); out({ k: 'up', c: code }); e.stopPropagation(); }; b.onpointerdown = e => { e.stopPropagation(); hold(b, e); b.classList.add('on'); navigator.vibrate?.(8); out({ k: 'down', c: code }); }; b.onpointerup = up; b.onpointercancel = up; return b; }
const use = key('Use', 'act', 'use'), jump = key('Jump', 'Space', 'jump'), ride = key('Get in', 'KeyF', 'ride'), gas = key('Go', 'KeyW', 'gas'), back = key('Brake', 'KeyS', 'back'), shut = key('Close', 'close', 'shut');
/** Tap to run, tap again to walk. Letting go of the stick also ends it. */
let run = false; const sprint = make('button', { type: 'button', id: 'sprint', 'aria-pressed': 'false' }, 'Sprint'); const setRun = (on: boolean) => { if (run === on) return; run = on; sprint.classList.toggle('on', on); sprint.setAttribute('aria-pressed', String(on)); flush(); };
sprint.onpointerdown = e => { e.stopPropagation(); navigator.vibrate?.(8); setRun(!run); };
const bar = make('div', { id: 'bar' }, ...([['Map', 'KeyM'], ['Operation', 'KeyO'], ['Call vehicle', 'KeyV'], ['Emoji', 'KeyB'], ['Chat', 'Enter'], ['Camera', 'KeyC'], ['Case', 'Tab'], ['View', 'KeyG'], ['Horn', 'KeyH'], ['Rankings', 'KeyL'], ['Menu', 'Escape']] as const).map(([t, c]) => { const b = make('button', { type: 'button' }, t); b.onclick = () => { out({ k: 'down', c }); out({ k: 'up', c }); }; return b; }));
const words = make('input', { type: 'text', maxLength: 160, autocomplete: 'off', 'aria-label': 'Text' }), write = make('form', { id: 'write' }, words, make('button', { type: 'submit' }, 'Done'));
words.oninput = () => out({ k: 'text', v: words.value }); write.onsubmit = e => { e.preventDefault(); out({ k: 'text', v: words.value }); out({ k: 'enter' }); words.blur(); };
const deck = make('div', { id: 'deck' }, area, base, make('div', { id: 'who' }, who, delay), bar, hint, use, sprint, jump, ride, gas, back, shut, write);

let stick: { id: number; x: number; y: number; dx: number; dy: number } | null = null, looks = new Map<number, { x: number; y: number; sx: number; sy: number; at: number; far: boolean }>(), lx = 0, ly = 0, sent = '', R = 62;
function knob() { base.classList.toggle('on', !!stick); if (stick) { base.style.left = `${stick.x}px`; base.style.top = `${stick.y}px`; } else { base.style.left = base.style.top = ''; } (base.firstChild as HTMLElement).style.transform = stick ? `translate(${stick.dx * R}px, ${stick.dy * R}px)` : ''; }
area.onpointerdown = e => { hold(area, e); if (!stick && e.clientX < innerWidth * 0.42) stick = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0 }; else looks.set(e.pointerId, { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, at: performance.now(), far: false }); knob(); };
area.onpointermove = e => {
  if (stick?.id === e.pointerId) { let x = (e.clientX - stick.x) / R, y = (e.clientY - stick.y) / R; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } stick.dx = x; stick.dy = y; knob(); flush(); return; }
  const p = looks.get(e.pointerId); if (!p) return; lx += e.clientX - p.x; ly += e.clientY - p.y; p.x = e.clientX; p.y = e.clientY; if (Math.hypot(p.x - p.sx, p.y - p.sy) > 9) p.far = true; flush();
};
const lift = (e: PointerEvent) => { if (stick?.id === e.pointerId) { stick = null; knob(); setRun(false); flush(); } const p = looks.get(e.pointerId); looks.delete(e.pointerId); if (p && e.type === 'pointerup' && !p.far && performance.now() - p.at < 350 && state.mode === 'panel') { navigator.vibrate?.(8); out({ k: 'tap' }); } };
area.onpointerup = lift; area.onpointercancel = lift;
let flushed = 0, later = 0;
/** Sends what moved at once, but never more than 100 times a second. */
function flush() {
  if (!paired || later) return; const wait = 10 - (performance.now() - flushed); if (wait > 0) { later = window.setTimeout(() => { later = 0; flush(); }, wait); return; } flushed = performance.now();
  const dead = (v: number) => (Math.abs(v) < 0.12 ? 0 : Math.round(v * 100) / 100), s = stick ? [dead(stick.dx), dead(-stick.dy)] : [0, 0], now = `${s.join()},${run ? 1 : 0}`;
  if (now !== sent) { sent = now; out({ k: 'stick', x: s[0], y: s[1], r: run ? 1 : 0 }); } if (lx || ly) { out({ k: 'look', x: Math.round(lx * 10) / 10, y: Math.round(ly * 10) / 10 }); lx = ly = 0; }
}
setInterval(() => { const [x, y, r] = sent.split(',').map(Number); out({ k: 'ping', at: performance.now(), x: x || 0, y: y || 0, r: r || 0 }); }, 500);

function hear(d: any) {
  if (d?.k === 'pong') delay.textContent = `${Math.round(performance.now() - d.at)} ms`;
  else if (d?.k === 'buzz') navigator.vibrate?.(d.ms);
  else if (d?.k === 'state') { if (d.s.text !== null && state.text === null) words.value = d.s.text; state = d.s; draw(); }
}
function draw() {
  if (state.mode !== 'walk') setRun(false); deck.dataset.mode = state.mode; deck.style.setProperty('--me', state.colour); use.textContent = state.mode === 'panel' ? 'Select' : state.mode === 'photo' ? 'Take picture' : state.prompt || 'Use'; use.classList.toggle('ready', !!state.prompt || state.mode !== 'walk');
  jump.textContent = state.mode === 'drive' ? 'Handbrake' : 'Jump'; ride.textContent = state.mode === 'drive' ? 'Get out' : 'Get in'; write.hidden = state.text === null;
  hint.textContent = state.mode === 'panel' ? 'Slide here to move the pointer. Tap to select. Left side scrolls and turns dials.' : '';
}
addEventListener('contextmenu', e => e.preventDefault()); document.addEventListener('visibilitychange', () => { if (document.hidden) { stick = null; setRun(false); looks.clear(); knob(); out({ k: 'stop' }); sent = ''; } });
root.append(form); code = sessionStorage.getItem('nexus.pad') ?? ''; if (code) { box.value = code; connect(); }
if (import.meta.env.DEV) (window as any).pad = { get state() { return state; }, get paired() { return paired; } };
