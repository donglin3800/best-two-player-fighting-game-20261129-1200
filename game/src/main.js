// Lantern Duel — boot: canvas sizing, the frame loop, URL modes.
// One job: start the game and keep it ticking at 60fps.

import { VIEW_H, VIEW_W } from './config.js';
import { Game } from './game.js';

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const game = new Game(canvas);

function fitCanvas() {
  const scale = Math.min(window.innerWidth / VIEW_W, window.innerHeight / VIEW_H);
  canvas.style.width = `${Math.floor(VIEW_W * scale)}px`;
  canvas.style.height = `${Math.floor(VIEW_H * scale)}px`;
}
window.addEventListener('resize', fitCanvas);
fitCanvas();

const params = new URLSearchParams(location.search);
const shot = params.get('shot');
const demo = params.get('demo') === '1';
const cpu = params.get('cpu') === '1';
const seed = Number(params.get('seed') ?? 7);

if (demo) {
  // Both fighters driven by the CPU: a full match plays itself, used to
  // prove a round ends with a winner.
  game.demo = true;
  game.mode = 'cpu';
  game.startMatch();
} else if (cpu) {
  game.mode = 'cpu';
} else if (shot) {
  game.applyShot(shot);
}

if (status) {
  status.textContent = 'Lantern Duel: a two-player fighting game. P1 uses A D W S F G H, P2 uses the arrow keys and comma, period, slash.';
}

// Test hook: the screenshot and playtest scripts read the live game here.
window.__duel = game;

let last = 0;
function loop(t) {
  requestAnimationFrame(loop);
  // Fixed 60fps steps; a slow frame never fast-forwards the fight.
  if (t - last < 1000 / 60) return;
  last = t;
  game.update();
  game.draw();
}
requestAnimationFrame(loop);
