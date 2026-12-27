// Every image in the game is drawn here at start-up. There are no downloaded assets.
import * as THREE from 'three';
import { rng } from './layout.ts';

export const FONT = '"Nirmala UI", "Bahnschrift", "Segoe UI", sans-serif';
type Ctx = CanvasRenderingContext2D;
export function canvas(w: number, h: number, draw: (c: Ctx) => void, repeat = false, color = true) {
  const el = document.createElement('canvas'); el.width = w; el.height = h;
  draw(el.getContext('2d')!);
  const t = new THREE.CanvasTexture(el);
  if (color) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}
function grime(c: Ctx, w: number, h: number, r: () => number, n: number, a: number) {
  for (let i = 0; i < n; i++) { c.fillStyle = r() < 0.6 ? `rgba(20,16,12,${a * r()})` : `rgba(255,245,225,${a * 0.5 * r()})`; const s = 2 + r() * 26; c.fillRect(r() * w, r() * h, s * (0.3 + r()), s * r()); }
}

/** 8 x 8 windows, covering 32 m x 28 m of wall. */
export function facade(style: number) {
  const r = rng(40 + style), N = 8, W = 1024, cw = W / N, lit: string[] = [];
  const warm = ['#ffcf87', '#ffb45e', '#ffe2b0', '#ffd08a', '#bfe3ff', '#8fd0ff', '#ff9d6b'], cool = ['#dff1ff', '#bfe3ff', '#fff2d8', '#a9d8ff', '#ffffff'];
  for (let i = 0; i < N * N; i++) lit.push(r() < [0.36, 0.3, 0.5, 0.62][style] ? (style === 3 ? cool : warm)[Math.floor(r() * (style === 3 ? cool : warm).length)] : '');
  const paint = (c: Ctx, glow: boolean) => {
    const q = rng(90 + style);
    c.fillStyle = glow ? '#000' : ['#b9b0a2', '#c4bcae', '#6f7880', '#8fa3ad'][style]; c.fillRect(0, 0, W, W);
    if (!glow) grime(c, W, W, q, 900, 0.09);
    for (let j = 0; j < N; j++) {
      if (!glow) { c.fillStyle = 'rgba(0,0,0,.28)'; c.fillRect(0, j * cw + cw - 7, W, 7); c.fillStyle = 'rgba(255,255,255,.16)'; c.fillRect(0, j * cw, W, 3); }
      for (let i = 0; i < N; i++) {
        const x = i * cw, y = j * cw, on = lit[j * N + i];
        const [a, b, w, h] = style === 0 ? [30, 26, 68, 66] : style === 1 ? [18, 22, 92, 82] : style === 2 ? [6, 14, 116, 96] : [2, 9, 124, 112];
        if (glow) {
          if (!on) continue;
          c.fillStyle = on; c.globalAlpha = 0.5 + 0.5 * q(); c.fillRect(x + a, y + b, w, h); c.globalAlpha = 1;
          if (q() < 0.6) { c.fillStyle = 'rgba(20,8,0,.55)'; const side = q() < 0.5; c.fillRect(x + a + (side ? 0 : w * 0.6), y + b, w * 0.4, h); }
          if (q() < 0.35) { c.fillStyle = 'rgba(0,0,0,.75)'; c.beginPath(); c.arc(x + a + w * 0.5, y + b + h * 0.55, 8, 0, 7); c.fill(); c.fillRect(x + a + w * 0.5 - 13, y + b + h * 0.65, 26, h * 0.4); }
        } else { c.fillStyle = '#3a3630'; c.fillRect(x + a - 4, y + b - 4, w + 8, h + 8); c.fillStyle = style === 3 ? '#1c3a4a' : on ? '#5d5140' : '#141b22'; c.fillRect(x + a, y + b, w, h); }
        c.fillStyle = glow ? '#000' : '#2a2723'; c.fillRect(x + a + w / 2 - 2, y + b, 4, h);
        if (style === 0) { c.fillRect(x + a, y + b + h * 0.35, w, 3); if (!glow) { c.fillStyle = '#8d8171'; c.fillRect(x + a - 9, y + b - 12, w + 18, 7); } }
        if (style === 1) { for (let k = 0; k <= 11; k++) c.fillRect(x + 12 + k * 9.4, y + 74, 2.5, 38); c.fillRect(x + 10, y + 72, 108, 4); }
      }
    }
  };
  return { map: canvas(W, W, c => paint(c, false), true), glow: canvas(W, W, c => paint(c, true), true) };
}

/** Ground-floor shops: 8 bays, 32 m x 4 m. */
export function shops() {
  const W = 2048, H = 256, b = W / 8, kinds = [1, 0, 2, 1, 0, 1, 2, 0], glows = ['', '#ffd79a', '#bfe9ff'];
  const goods = ['#d8432f', '#f2a11f', '#2e9b66', '#2b6fb8', '#e8dcc0', '#c81e6f'];
  const paint = (c: Ctx, glow: boolean) => {
    const r = rng(7); c.fillStyle = glow ? '#000' : '#7d7467'; c.fillRect(0, 0, W, H);
    for (let i = 0; i < 8; i++) {
      const x = i * b, k = kinds[i];
      if (k === 0) { // rolled shutter
        if (!glow) { c.fillStyle = ['#5a6d74', '#7a5a3c', '#46614f'][i % 3]; c.fillRect(x + 14, 60, b - 28, H - 60); c.fillStyle = 'rgba(0,0,0,.3)'; for (let y = 64; y < H; y += 9) c.fillRect(x + 14, y, b - 28, 3); }
        continue;
      }
      const g = c.createLinearGradient(0, 56, 0, H); g.addColorStop(0, glows[k]); g.addColorStop(1, glow ? '#3d2205' : '#6b4a22');
      c.fillStyle = g; c.fillRect(x + 12, 58, b - 24, H - 58);
      for (let s = 0; s < 3; s++) for (let g2 = 0; g2 < 13; g2++) { c.fillStyle = goods[Math.floor(r() * goods.length)]; c.globalAlpha = glow ? 0.55 : 1; const h = 14 + r() * 18; c.fillRect(x + 20 + g2 * 16.4, 118 + s * 46 - h, 12, h); c.globalAlpha = 1; }
      c.fillStyle = glow ? '#120a02' : '#3a2a18'; for (let s = 0; s < 3; s++) c.fillRect(x + 14, 118 + s * 46, b - 28, 5);
      c.fillRect(x + b * 0.6, 150, 34, H - 150);
    }
    if (!glow) grime(c, W, H, r, 300, 0.12);
  };
  return { map: canvas(W, H, c => paint(c, false), true), glow: canvas(W, H, c => paint(c, true), true) };
}

const NEON = ['#ff3d7f', '#ffb020', '#27e0c8', '#59b7ff', '#ff5a36', '#b98cff', '#9dff6a'];
export const SIGNS_H = [['చాయ్', 'IRANI CHAI'], ['బిర్యానీ', 'DUM BIRYANI'], ['మందులు', '24H PHARMACY'], ['పుస్తకాలు', 'BOOKS'], ['నగలు', 'MOTI PEARLS'], ['బట్టలు', 'SILK HOUSE'],
  ['హోటల్', 'HOTEL MEGHA'], ['రేడియో', 'RADIO REPAIR'], ['స్వీట్స్', 'SWEETS'], ['ఫోటో', 'STUDIO NITRATE'], ['పాన్', 'PAAN PALACE'], ['టైలర్స్', 'LAKSHMI TAILORS'],
  ['ఇడ్లీ', 'TIFFIN CENTRE'], ['గడియారాలు', 'WATCH WORKS'], ['పూలు', 'FLOWERS'], ['మొబైల్', 'MOBILE BAZAAR']];
/** 4 x 4 wide signs. */
export const signsWide = () => canvas(2048, 1024, c => {
  c.fillStyle = '#07070a'; c.fillRect(0, 0, 2048, 1024); c.textAlign = 'center'; c.textBaseline = 'middle';
  SIGNS_H.forEach(([te, en], i) => {
    const x = (i % 4) * 512, y = Math.floor(i / 4) * 256, col = NEON[i % NEON.length], solid = i % 3 === 1;
    c.save(); c.translate(x, y); c.fillStyle = solid ? col : '#0d0c12'; c.fillRect(6, 6, 500, 244);
    c.strokeStyle = solid ? '#1a0d06' : col; c.lineWidth = 7; c.strokeRect(20, 20, 472, 216);
    c.fillStyle = solid ? '#1a0d06' : '#fff7ea'; c.shadowColor = col; c.shadowBlur = solid ? 0 : 9;
    c.font = `700 104px ${FONT}`; c.fillText(te, 256, 102, 440); c.fillStyle = solid ? '#1a0d06' : col; c.font = `600 48px ${FONT}`; c.fillText(en, 256, 194, 430); c.restore();
  });
});
/** 8 tall signs side by side. */
export const signsTall = () => canvas(1024, 1024, c => {
  c.fillStyle = '#07070a'; c.fillRect(0, 0, 1024, 1024); c.textAlign = 'center'; c.textBaseline = 'middle';
  ['LODGE', 'CINEMA', 'హోటల్', 'JEWELS', 'DENTAL', 'CAFE', 'BAR & FAMILY', 'XEROX STD'].forEach((t, i) => {
    const col = NEON[(i * 3 + 1) % NEON.length]; c.save(); c.translate(i * 128 + 64, 512); c.strokeStyle = col; c.lineWidth = 6; c.strokeRect(-54, -500, 108, 1000);
    c.rotate(-Math.PI / 2); c.fillStyle = '#fff7ea'; c.shadowColor = col; c.shadowBlur = 10; c.font = `700 84px ${FONT}`; c.fillText(t, 0, 4, 900); c.restore();
  });
});
const FILMS = [['RAATRI EXPRESS', '#7a1220', '#ffb020'], ['BHAGYANAGAR MALLANNA', '#0b4a52', '#ffd9a0'], ['NEETI CHAKRAM', '#3a1a5a', '#ff6d9a'], ['BANGARU BULLET', '#8a4a08', '#fff0c0'], ['AKHARI REELU', '#101820', '#9fd8e8'], ['DONGALA CIRCUS', '#123c22', '#ffd23f'], ['PREMA.EXE', '#5a0f3c', '#8ff0ff'], ['CHAI BEFORE WAR', '#40210c', '#f6dfb8']];
/** 4 x 2 hand-painted film posters for films that do not exist. */
export const posters = () => canvas(2048, 1536, c => {
  FILMS.forEach(([name, bg, fg], i) => {
    const r = rng(300 + i), x = (i % 4) * 512, y = Math.floor(i / 4) * 768; c.save(); c.translate(x, y); c.beginPath(); c.rect(0, 0, 512, 768); c.clip();
    c.fillStyle = bg; c.fillRect(0, 0, 512, 768); c.fillStyle = fg;
    c.globalAlpha = 0.16; for (let k = 0; k < 22; k++) { c.beginPath(); c.moveTo(256, 330); const a = k * 0.571; c.lineTo(256 + Math.cos(a) * 900, 330 + Math.sin(a) * 900); c.lineTo(256 + Math.cos(a + 0.24) * 900, 330 + Math.sin(a + 0.24) * 900); c.fill(); } c.globalAlpha = 1;
    c.beginPath(); c.arc(256, 300, 150, 0, 7); c.fill(); c.fillStyle = '#120c0c'; // hero in silhouette
    c.beginPath(); c.ellipse(256, 235, 50, 62, 0, 0, 7); c.fill(); c.beginPath(); c.moveTo(110, 560); c.quadraticCurveTo(130, 330, 256, 310); c.quadraticCurveTo(382, 330, 402, 560); c.fill();
    if (i % 2) { c.fillRect(212, 226, 88, 14); c.fillRect(206, 178, 100, 20); } else { c.beginPath(); c.moveTo(218, 262); c.quadraticCurveTo(256, 246, 294, 262); c.lineWidth = 11; c.strokeStyle = fg; c.stroke(); }
    c.fillStyle = bg; c.fillRect(0, 540, 512, 228); c.fillStyle = fg; c.textAlign = 'center'; c.font = `800 74px ${FONT}`;
    name.split(' ').forEach((w, k) => c.fillText(w, 256, 622 + k * 72, 470)); c.font = `600 24px ${FONT}`; c.fillText('70MM  ·  DTS  ·  HOUSEFUL', 256, 744);
    grime(c, 512, 768, r, 120, 0.16); c.restore();
  });
});
export const marquee = () => canvas(2048, 512, c => {
  c.fillStyle = '#1a0608'; c.fillRect(0, 0, 2048, 512); c.textAlign = 'center'; c.textBaseline = 'middle';
  for (let i = 0; i < 64; i++) for (const y of [22, 490]) { c.fillStyle = i % 2 ? '#ffd27a' : '#7a4a14'; c.beginPath(); c.arc(16 + i * 32, y, 9, 0, 7); c.fill(); }
  c.shadowColor = '#ff3b2f'; c.shadowBlur = 14; c.fillStyle = '#ffd9a8'; c.font = `800 200px ${FONT}`; c.fillText('శ్రీ వైకుంఠ టాకీస్', 1024, 190, 1850);
  c.fillStyle = '#ff6a4d'; c.font = `700 92px ${FONT}`; c.fillText('SRI VAIKUNTA TALKIES', 1024, 380, 1700);
});
export const board = (lines: string[], bg = '#0c3b34', fg = '#fff4dc', w = 1024, h = 512) => canvas(w, h, c => {
  c.fillStyle = bg; c.fillRect(0, 0, w, h); c.strokeStyle = fg; c.lineWidth = 8; c.strokeRect(16, 16, w - 32, h - 32); c.fillStyle = fg; c.textAlign = 'center'; c.textBaseline = 'middle';
  const s = (h - 60) / lines.length; lines.forEach((t, i) => { c.font = `700 ${Math.min(s * 0.72, 130)}px ${FONT}`; c.fillText(t, w / 2, 34 + s * (i + 0.5), w - 80); });
});
export const asphalt = () => canvas(1024, 1024, c => {
  const r = rng(5); c.fillStyle = '#3a3b3e'; c.fillRect(0, 0, 1024, 1024);
  for (let i = 0; i < 26000; i++) { const v = 30 + r() * 62; c.fillStyle = `rgba(${v},${v},${v + 3},.5)`; c.fillRect(r() * 1024, r() * 1024, 1 + r() * 2, 1 + r() * 2); }
  for (let i = 0; i < 9; i++) { c.fillStyle = `rgba(24,24,27,${0.2 + r() * 0.3})`; c.fillRect(r() * 900, r() * 900, 60 + r() * 220, 40 + r() * 120); }
  c.strokeStyle = 'rgba(12,12,14,.75)'; for (let i = 0; i < 16; i++) { c.lineWidth = 1 + r() * 2; c.beginPath(); let x = r() * 1024, y = r() * 1024; c.moveTo(x, y); for (let k = 0; k < 14; k++) c.lineTo(x += (r() - 0.5) * 80, y += (r() - 0.4) * 60); c.stroke(); }
}, true);
export const paving = () => canvas(512, 512, c => {
  const r = rng(6); for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { const v = 96 + r() * 34; c.fillStyle = `rgb(${v + 6},${v},${v - 10})`; c.fillRect(i * 64 + 1.5, j * 64 + 1.5, 61, 61); }
  grime(c, 512, 512, r, 400, 0.2);
}, true);
export const stone = () => canvas(512, 512, c => {
  const r = rng(8); c.fillStyle = '#4a4238'; c.fillRect(0, 0, 512, 512);
  for (let j = 0; j < 8; j++) for (let i = -1; i < 5; i++) { const v = 105 + r() * 40; c.fillStyle = `rgb(${v + 14},${v},${v - 20})`; c.fillRect(i * 128 + (j % 2) * 64 + 3, j * 64 + 3, 122, 58); }
  grime(c, 512, 512, r, 700, 0.22);
}, true);
export const glowDot = () => canvas(128, 128, c => { const g = c.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, '#fff'); g.addColorStop(0.25, 'rgba(255,255,255,.42)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, 128, 128); });
export const symbolTex = (s: string, col = '#58ffe0') => canvas(256, 256, c => { c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = col; c.shadowColor = col; c.shadowBlur = 26; c.font = '190px "Segoe UI Symbol", "Cambria Math", sans-serif'; c.fillText(s, 128, 138); });
