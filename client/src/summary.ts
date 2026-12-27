// One picture of how the match ended, to keep or to send to friends.
import { CREWS, ENDINGS, TASKS, crewScores, doneTasks } from '../../shared/operation.ts';
import type { UI } from './ui.ts';

export function drawSummary(ui: UI): HTMLCanvasElement {
  const op = ui.net.op, rows = op.shares.slice(0, 16), W = 1200, top = op.rules.crews ? 620 : 500, H = top + 90 + rows.length * 54 + 90, c = document.createElement('canvas'), g = c.getContext('2d')!, F = '"Bahnschrift", "Nirmala UI", "Segoe UI", sans-serif'; c.width = W; c.height = H;
  const say = (t: string, x: number, y: number, size: number, colour = '#f4e6c8', align: CanvasTextAlign = 'left', weight = 400, max = W - 140) => { g.font = `${weight} ${size}px ${F}`; g.fillStyle = colour; g.textAlign = align; g.fillText(t, x, y, max); };
  const sky = g.createLinearGradient(0, 0, 0, H); sky.addColorStop(0, '#2a1230'); sky.addColorStop(0.45, '#15101a'); sky.addColorStop(1, '#0b0810'); g.fillStyle = sky; g.fillRect(0, 0, W, H);
  // The arches and towers of Charminar, faint behind the title
  g.fillStyle = '#f4a62a'; g.globalAlpha = 0.16; for (const x of [800, 1060]) { g.fillRect(x, 70, 44, 260); g.beginPath(); g.arc(x + 22, 70, 26, Math.PI, 0); g.fill(); g.fillRect(x + 19, 20, 6, 40); } g.beginPath(); g.rect(844, 150, 216, 180); g.moveTo(1012, 330); g.arc(952, 262, 60, 0, Math.PI, true); g.lineTo(892, 330); g.closePath(); g.fill('evenodd'); g.globalAlpha = 1;
  g.fillStyle = '#f4a62a'; g.fillRect(0, 0, W, 10); say('NEXUS', 70, 110, 78, '#f4e6c8', 'left', 700); say(new Date().toLocaleDateString([], { dateStyle: 'long' }), 70, 150, 24, '#b9ab97');
  say(op.ending ? ENDINGS[op.ending].title : 'Operation in progress', 70, 240, 54, '#f4a62a', 'left', 700); say(`${doneTasks(op)} of ${TASKS.length} main tasks, ${op.side.length} side jobs, ${op.frags.length} fragments`, 70, 285, 26);
  op.awards.slice(0, 5).forEach((a, i) => { const x = 70 + i * 215; say(a.title, x, 365, 20, '#b9ab97', 'left', 400, 200); say(a.name, x, 400, 28, '#f4e6c8', 'left', 600, 200); });
  if (op.rules.crews) { const n = crewScores(op.shares); CREWS.forEach((w, i) => { const x = 70 + i * 540; g.fillStyle = '#ffffff12'; g.fillRect(x, 450, 520, 90); g.fillStyle = w.colour; g.fillRect(x, 450, 8, 90); say(w.name, x + 30, 505, 30, '#f4e6c8', 'left', 600, 330); say(String(n[i]), x + 495, 510, 44, w.colour, 'right', 700); }); }
  const cols: [string, number][] = [['Main', 640], ['Side', 750], ['Found', 860], ['Team', 970], ['Total', 1130]]; say('Player', 130, top, 20, '#b9ab97'); for (const [t, x] of cols) say(t, x, top, 20, '#b9ab97', 'right');
  rows.forEach((s, i) => { const y = top + 50 + i * 54; if (i === 0) { g.fillStyle = '#f4a62a26'; g.fillRect(50, y - 36, W - 100, 50); } say(String(i + 1), 95, y, 28, '#f4a62a', 'right', 700); g.fillStyle = s.coat; g.beginPath(); g.arc(126, y - 9, 10, 0, 7); g.fill(); say(s.name, 150, y, 28, s.crew === null ? '#f4e6c8' : CREWS[s.crew].colour, 'left', i ? 400 : 700, 400); [s.main, s.side, s.found, s.team, s.total].forEach((n, k) => say(String(n), cols[k][1], y, 28, '#f4e6c8', 'right', k === 4 ? 700 : 400)); });
  say('Beyond the Unknown', 70, H - 40, 22, '#b9ab97'); return c;
}
export function saveSummary(ui: UI) {
  drawSummary(ui).toBlob(b => { if (!b) return ui.toast('The picture could not be made.', true); const url = URL.createObjectURL(b), a = document.createElement('a'); a.href = url; a.download = `nexus-summary-${new Date().toISOString().slice(0, 10)}.png`; a.click(); setTimeout(() => URL.revokeObjectURL(url), 10_000); ui.toast('Summary saved to your downloads'); }, 'image/png');
}
