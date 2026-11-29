// Lantern Duel — everything the eye sees: fighters, sparks, HUD, banners.
// One job: draw a game state. It never changes the state.

import { FLOOR_Y, VIEW_H, VIEW_W, clamp, lerp } from './config.js';

function limb(ctx, x1, y1, x2, y2, w, color) {
  ctx.strokeStyle = color;
  ctx.lineWidth = w;
  ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
}

function ball(ctx, x, y, r, color) {
  ctx.fillStyle = color;
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
}

// How far the striking limb extends, 0..1, from the attack's phase.
function strikeProgress(f) {
  if (f.state !== 'attack' || !f.attackMove) return 0;
  const phases = { light: [4, 3, 8], heavy: [9, 4, 15], sweep: [11, 4, 19], upper: [7, 5, 17], special: [12, 6, 21] };
  const [s, a, r] = phases[f.attackMove] ?? [4, 3, 8];
  const t = f.attackFrame;
  if (t < s) return (t / s) * 0.55;
  if (t < s + a) return 1;
  return Math.max(0.15, 1 - (t - s - a) / r);
}

export function drawFighter(ctx, f, frame) {
  const d = f.def;
  const dir = f.facing;
  const x = f.x;
  const flash = f.flash > 0;
  const skin = flash ? '#ffffff' : d.skin;
  const cloth = flash ? '#ffffff' : d.cloth;
  const dark = flash ? '#dddddd' : d.clothDark;

  ctx.save();
  if (f.state === 'down' || (f.state === 'lose' && f.health <= 0)) {
    // Lying flat: draw the body rotated, head away from the winner.
    ctx.translate(x, FLOOR_Y - 8);
    ctx.rotate(dir * 0.06);
    limb(ctx, -46, 0, 30, -6, 26, cloth);
    ball(ctx, 42, -8, 13, skin);
    ctx.fillStyle = dark;
    ctx.fillRect(-52, -16, 18, 12);
    ctx.restore();
    return;
  }

  const crouch = f.crouching || f.state === 'block' ? 12 : 0;
  const bob = f.state === 'idle' ? Math.sin(frame * 0.06 + f.side * 2) * 2 : 0;
  const lean = f.state === 'hitstun' ? -0.22 * dir
    : f.state === 'attack' && f.attackMove === 'heavy' ? 0.18 * dir
    : f.state === 'walk' ? 0.08 * dir : 0;
  const hipY = f.y - 62 + crouch - bob;
  const hipX = x;
  const shoulderY = hipY - 36;
  const shoulderX = hipX + lean * 30;
  const headX = shoulderX + lean * 22;
  const headY = shoulderY - 20;

  // Special glow.
  if (f.state === 'attack' && f.attackMove === 'special') {
    const g = ctx.createRadialGradient(x, hipY - 40, 6, x, hipY - 40, 90);
    g.addColorStop(0, d.glow + 'aa');
    g.addColorStop(1, d.glow + '00');
    ctx.fillStyle = g;
    ctx.fillRect(x - 90, hipY - 130, 180, 180);
  }

  // Legs.
  const walkSwing = f.state === 'walk' ? Math.sin(f.walkCycle * 0.45) * 12 : 0;
  const frontFootX = x + dir * (16 + walkSwing);
  const backFootX = x - dir * (16 - walkSwing);
  const frontFootY = f.y;
  const backFootY = f.y;
  if (f.state === 'jump') {
    limb(ctx, hipX, hipY, x + dir * 10, f.y - 26, 13, dark);
    limb(ctx, hipX, hipY, x - dir * 12, f.y - 18, 13, dark);
  } else if (f.crouching || f.state === 'block') {
    limb(ctx, hipX, hipY, frontFootX, frontFootY, 14, dark);
    limb(ctx, hipX, hipY, backFootX, backFootY, 14, dark);
  } else {
    limb(ctx, hipX, hipY, frontFootX, frontFootY, 13, dark);
    limb(ctx, hipX, hipY, backFootX, backFootY, 13, dark);
  }
  // Feet.
  ball(ctx, frontFootX, frontFootY - 3, 6, '#2a160c');
  ball(ctx, backFootX, backFootY - 3, 6, '#2a160c');

  // Torso: a broad gi jacket, wider for Bram.
  const wide = d.id === 'bram' ? 30 : 24;
  ctx.fillStyle = cloth;
  ctx.beginPath();
  ctx.moveTo(shoulderX - wide * 0.62, shoulderY + 4);
  ctx.lineTo(shoulderX + wide * 0.62, shoulderY + 4);
  ctx.lineTo(hipX + wide * 0.5, hipY + 4);
  ctx.lineTo(hipX - wide * 0.5, hipY + 4);
  ctx.closePath(); ctx.fill();
  // Sash belt.
  ctx.fillStyle = d.sash;
  ctx.fillRect(hipX - wide * 0.52, hipY - 4, wide * 1.04, 7);
  // Flowing sash tail for Wren.
  if (d.id === 'wren') {
    const wave = Math.sin(frame * 0.08 + f.side) * 6;
    ctx.strokeStyle = d.sash;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(hipX - dir * 8, hipY);
    ctx.quadraticCurveTo(hipX - dir * 34, hipY + 12 + wave, hipX - dir * 52, hipY + 26 + wave * 2);
    ctx.stroke();
  }

  // Arms.
  const guardX = shoulderX + dir * 14;
  const guardY = shoulderY + 14;
  const ext = strikeProgress(f);
  const reach = f.attackMove === 'sweep' ? 62 : f.attackMove === 'upper' ? 30
    : f.attackMove === 'special' ? 66 : f.attackMove === 'heavy' ? 74 : 52;
  const punchX = shoulderX + dir * (18 + ext * reach);
  const punchY = f.attackMove === 'upper' ? shoulderY - 34 - ext * 26
    : f.attackMove === 'sweep' ? hipY + 16
    : shoulderY + 10;
  if (f.state === 'block') {
    limb(ctx, shoulderX, shoulderY, shoulderX + dir * 26, shoulderY + 2, 12, skin);
    limb(ctx, shoulderX, shoulderY, shoulderX + dir * 22, shoulderY + 16, 12, skin);
  } else if (f.state === 'attack') {
    limb(ctx, shoulderX, shoulderY, punchX, punchY, 13, skin);
    ball(ctx, punchX, punchY, 8, skin);
    limb(ctx, shoulderX, shoulderY, shoulderX - dir * 10, shoulderY + 20, 11, skin);
  } else if (f.state === 'win') {
    limb(ctx, shoulderX, shoulderY, shoulderX + dir * 8, shoulderY - 44, 12, skin);
    ball(ctx, shoulderX + dir * 8, shoulderY - 46, 8, skin);
    limb(ctx, shoulderX, shoulderY, shoulderX - dir * 16, shoulderY + 18, 11, skin);
  } else if (f.state === 'hitstun') {
    limb(ctx, shoulderX, shoulderY, shoulderX - dir * 22, shoulderY - 6, 11, skin);
    limb(ctx, shoulderX, shoulderY, shoulderX - dir * 14, shoulderY + 20, 11, skin);
  } else {
    limb(ctx, shoulderX, shoulderY, guardX, guardY, 11, skin);
    ball(ctx, guardX, guardY, 6, skin);
    limb(ctx, shoulderX, shoulderY, shoulderX - dir * 12, shoulderY + 18, 11, skin);
  }

  // Head.
  ball(ctx, headX, headY, 14, skin);
  if (d.id === 'bram') {
    // Topknot and spiky fringe.
    ctx.fillStyle = d.hair;
    ctx.beginPath(); ctx.arc(headX, headY - 6, 12, Math.PI, 0); ctx.fill();
    ctx.beginPath(); ctx.moveTo(headX - 12, headY - 8); ctx.lineTo(headX - 16, headY - 18); ctx.lineTo(headX - 6, headY - 12); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(headX + 2, headY - 14); ctx.lineTo(headX + 6, headY - 22); ctx.lineTo(headX + 10, headY - 12); ctx.closePath(); ctx.fill();
    ball(ctx, headX, headY - 16, 5, d.hair);
    ctx.strokeStyle = d.accent; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(headX - 13, headY - 4); ctx.lineTo(headX + 13, headY - 4); ctx.stroke();
  } else {
    // Long ponytail streaming behind.
    ctx.fillStyle = d.hair;
    ctx.beginPath(); ctx.arc(headX, headY - 5, 12, Math.PI, 0); ctx.fill();
    const wave = Math.sin(frame * 0.1 + f.side * 3) * 5;
    ctx.strokeStyle = d.hair;
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(headX - dir * 8, headY - 8);
    ctx.quadraticCurveTo(headX - dir * 34, headY + 6 + wave, headX - dir * 44, headY + 30 + wave);
    ctx.stroke();
    ctx.strokeStyle = d.accent; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(headX - 12, headY - 6); ctx.lineTo(headX + 12, headY - 6); ctx.stroke();
  }
  // Eye: one determined dot, facing the foe.
  ctx.fillStyle = '#1a1a1a';
  ball(ctx, headX + dir * 6, headY - 1, 2.2, '#1a1a1a');
  ctx.restore();
}

export function drawSparks(ctx, sparks) {
  for (const s of sparks) {
    const t = s.life / s.maxLife;
    ctx.globalAlpha = Math.max(0, t);
    if (s.shape === 'star') {
      ctx.strokeStyle = s.color;
      ctx.lineWidth = 3;
      const r = s.size * (0.5 + t);
      ctx.beginPath();
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2 + s.rot;
        ctx.moveTo(s.x, s.y);
        ctx.lineTo(s.x + Math.cos(a) * r, s.y + Math.sin(a) * r);
      }
      ctx.stroke();
    } else {
      ctx.fillStyle = s.color;
      ctx.beginPath(); ctx.arc(s.x, s.y, Math.max(0.5, s.size * t), 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
}

export function drawProjectiles(ctx, shots) {
  for (const p of shots) {
    const g = ctx.createRadialGradient(p.x, p.y, 2, p.x, p.y, p.r * 2.4);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(0.35, p.color);
    g.addColorStop(1, p.color + '00');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r * 2.4, 0, Math.PI * 2); ctx.fill();
    ball(ctx, p.x, p.y, p.r * 0.7, '#fff6d8');
  }
}

export function drawFloats(ctx, floats) {
  ctx.textAlign = 'center';
  for (const fl of floats) {
    const t = fl.life / fl.maxLife;
    ctx.globalAlpha = Math.max(0, t);
    ctx.font = 'bold 26px system-ui, sans-serif';
    ctx.lineWidth = 5;
    ctx.strokeStyle = 'rgba(0,0,0,0.7)';
    ctx.strokeText(fl.text, fl.x, fl.y);
    ctx.fillStyle = fl.color;
    ctx.fillText(fl.text, fl.x, fl.y);
  }
  ctx.globalAlpha = 1;
}

function bar(ctx, x, y, w, h, frac, color, flip) {
  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  roundRect(ctx, x - 3, y - 3, w + 6, h + 6, 6); ctx.fill();
  ctx.fillStyle = '#3a0d0d';
  roundRect(ctx, x, y, w, h, 4); ctx.fill();
  const fw = Math.max(0, w * clamp(frac, 0, 1));
  const grad = ctx.createLinearGradient(x, y, x + w, y);
  grad.addColorStop(0, color);
  grad.addColorStop(1, '#ffd76a');
  ctx.fillStyle = grad;
  if (flip) { roundRect(ctx, x + w - fw, y, fw, h, 4); } else { roundRect(ctx, x, y, fw, h, 4); }
  ctx.fill();
  ctx.restore();
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function drawHUD(ctx, g) {
  const { a, b, timer, shownA, shownB } = g;
  ctx.textAlign = 'left';
  // Health bars.
  bar(ctx, 40, 26, 500, 22, shownA / 100, '#ff4d2e', false);
  bar(ctx, 740, 26, 500, 22, shownB / 100, '#2ec8e8', true);
  // Names and round pips.
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.fillStyle = '#fff';
  ctx.shadowColor = 'rgba(0,0,0,0.8)'; ctx.shadowBlur = 4;
  ctx.fillText(a.def.name, 44, 76);
  ctx.textAlign = 'right';
  ctx.fillText(b.def.name, 1236, 76);
  ctx.textAlign = 'left';
  for (let i = 0; i < 2; i++) {
    ctx.fillStyle = i < a.roundsWon ? '#ffd76a' : 'rgba(255,255,255,0.25)';
    ctx.beginPath(); ctx.arc(52 + i * 26, 92, 8, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = i < b.roundsWon ? '#ffd76a' : 'rgba(255,255,255,0.25)';
    ctx.beginPath(); ctx.arc(1228 - i * 26, 92, 8, 0, Math.PI * 2); ctx.fill();
  }
  // Timer.
  ctx.fillStyle = '#1c1030';
  ctx.beginPath(); ctx.arc(640, 44, 30, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#ffd76a'; ctx.lineWidth = 3; ctx.stroke();
  ctx.fillStyle = timer <= 10 ? '#ff5a3c' : '#fff';
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(String(Math.max(0, Math.ceil(timer))), 640, 53);
  ctx.textAlign = 'left';
  ctx.shadowBlur = 0;

  // Super meters.
  bar(ctx, 40, 668, 300, 14, a.meter / 100, a.def.glow, false);
  bar(ctx, 940, 668, 300, 14, b.meter / 100, b.def.glow, true);
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.fillStyle = a.meter >= 50 ? '#ffd76a' : 'rgba(255,255,255,0.65)';
  ctx.fillText(a.meter >= 50 ? 'SPECIAL READY  [H]' : 'SUPER', 44, 662);
  ctx.textAlign = 'right';
  ctx.fillStyle = b.meter >= 50 ? '#ffd76a' : 'rgba(255,255,255,0.65)';
  ctx.fillText(b.meter >= 50 ? 'SPECIAL READY  [/]' : 'SUPER', 1236, 662);
  ctx.textAlign = 'left';
}

export function drawBanner(ctx, text, sub, color = '#ffd76a') {
  ctx.save();
  ctx.textAlign = 'center';
  ctx.shadowColor = 'rgba(0,0,0,0.85)';
  ctx.shadowBlur = 18;
  ctx.font = '900 84px system-ui, sans-serif';
  ctx.lineWidth = 10;
  ctx.strokeStyle = 'rgba(20,8,4,0.9)';
  ctx.strokeText(text, VIEW_W / 2, 330);
  ctx.fillStyle = color;
  ctx.fillText(text, VIEW_W / 2, 330);
  if (sub) {
    ctx.font = 'bold 28px system-ui, sans-serif';
    ctx.strokeText(sub, VIEW_W / 2, 380);
    ctx.fillStyle = '#fff';
    ctx.fillText(sub, VIEW_W / 2, 380);
  }
  ctx.restore();
}

export function drawTitle(ctx, frame, mode) {
  ctx.save();
  ctx.fillStyle = 'rgba(12,6,28,0.45)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  ctx.shadowColor = 'rgba(0,0,0,0.9)'; ctx.shadowBlur = 16;
  ctx.font = '900 92px system-ui, sans-serif';
  ctx.fillStyle = '#ffd76a';
  ctx.fillText('LANTERN DUEL', VIEW_W / 2, 150);
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.fillStyle = '#fff';
  ctx.fillText('Two lantern-spirits. One bridge. Best of three rounds.', VIEW_W / 2, 196);
  ctx.shadowBlur = 0;

  // Fighter cards.
  card(ctx, 300, 250, 300, 250, '#c33d21', 'BRAM', 'Ember Brawler', 'Heavy hands, short fuse.', mode === 'cpu' ? 'P1 — YOU' : 'P1');
  card(ctx, 680, 250, 300, 250, '#0f7d7a', 'WREN', 'Tide Striker', 'Long legs, longer reach.', mode === 'cpu' ? 'CPU' : 'P2');
  ctx.font = 'bold 44px system-ui, sans-serif';
  ctx.fillStyle = '#ffd76a';
  ctx.fillText('VS', VIEW_W / 2, 390);

  // Mode buttons.
  const btns = titleButtons();
  for (const btn of btns) {
    const active = (mode === 'cpu' && btn.id === 'cpu') || (mode === 'versus' && btn.id === 'versus');
    ctx.fillStyle = active ? '#ffd76a' : 'rgba(255,255,255,0.14)';
    roundRect(ctx, btn.x, btn.y, btn.w, btn.h, 10); ctx.fill();
    ctx.strokeStyle = active ? '#7a4d00' : 'rgba(255,255,255,0.5)';
    ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = active ? '#241407' : '#fff';
    ctx.font = 'bold 24px system-ui, sans-serif';
    ctx.fillText(btn.label, btn.x + btn.w / 2, btn.y + 36);
  }
  ctx.font = '16px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.textAlign = 'center'; // card() above leaves alignment at 'left'
  ctx.fillText('P1 — A/D move · W jump · S block · F light · G heavy · H special (50 meter)', VIEW_W / 2, 618);
  ctx.fillText('P2 — ←/→ move · ↑ jump · ↓ block · , light · . heavy · / special', VIEW_W / 2, 642);
  ctx.fillText('↑+heavy uppercut · ↓+heavy sweep · double-tap a direction to dash', VIEW_W / 2, 666);
  ctx.fillText('Click a mode or press 1 / 2, then ENTER to fight.  M mutes, P pauses.', VIEW_W / 2, 692);
  ctx.restore();
}

export function titleButtons() {
  return [
    { id: 'versus', label: '2 PLAYERS', x: 390, y: 530, w: 220, h: 52 },
    { id: 'cpu', label: 'VS CPU', x: 670, y: 530, w: 220, h: 52 },
  ];
}

function card(ctx, x, y, w, h, color, name, title, blurb, tag) {
  ctx.fillStyle = 'rgba(10,6,24,0.6)';
  roundRect(ctx, x, y, w, h, 12); ctx.fill();
  ctx.strokeStyle = color; ctx.lineWidth = 3; ctx.stroke();
  ctx.fillStyle = color;
  ctx.font = '900 34px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(name, x + w / 2, y + 46);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 18px system-ui, sans-serif';
  ctx.fillText(title, x + w / 2, y + 76);
  ctx.font = '15px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  ctx.fillText(blurb, x + w / 2, y + 104);
  ctx.fillStyle = '#ffd76a';
  ctx.font = 'bold 16px system-ui, sans-serif';
  ctx.fillText(tag, x + w / 2, y + 226);
  ctx.textAlign = 'left';
}

export function drawHelp(ctx) {
  ctx.save();
  ctx.fillStyle = 'rgba(12,6,28,0.72)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd76a';
  ctx.font = '900 54px system-ui, sans-serif';
  ctx.fillText('HOW TO PLAY', VIEW_W / 2, 130);
  ctx.fillStyle = '#fff';
  ctx.font = '22px system-ui, sans-serif';
  const lines = [
    'First to take two rounds wins the match. 60 seconds a round.',
    'Block by holding away from your foe, or crouch-block with S / ↓.',
    'A sweep beats a standing block — crouch to stop it.',
    '↑ + heavy is a rising uppercut. It launches a foe clean off the bridge.',
    'At 50 meter, H / / throws a spirit fireball. It costs the whole bar.',
    'Double-tap a direction to dash. Hits freeze the action for a beat — that is hit-stop, not lag.',
  ];
  lines.forEach((line, i) => ctx.fillText(line, VIEW_W / 2, 210 + i * 44));
  ctx.font = 'bold 24px system-ui, sans-serif';
  ctx.fillStyle = '#ffd76a';
  ctx.fillText('Click anywhere or press ENTER to go back', VIEW_W / 2, 540);
  ctx.restore();
}
