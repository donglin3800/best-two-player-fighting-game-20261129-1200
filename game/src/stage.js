// Lantern Duel — the stage: a floating lantern bridge at dusk.
// One job: draw everything behind the fighters, nothing else.

import { FLOOR_Y, VIEW_H, VIEW_W, mulberry32 } from './config.js';

export class Stage {
  constructor(seed = 7) {
    const rng = mulberry32(seed);
    // Lanterns hang at fixed spots so the scene is stable frame to frame.
    this.lanterns = [];
    for (let i = 0; i < 9; i++) {
      this.lanterns.push({
        x: 70 + i * 140 + rng() * 60,
        y: 84 + rng() * 120,
        r: 15 + rng() * 9,
        hue: rng() < 0.6 ? '255,176,58' : '255,110,70',
        sway: rng() * Math.PI * 2,
        speed: 0.008 + rng() * 0.01,
      });
    }
    this.motes = [];
    for (let i = 0; i < 46; i++) {
      this.motes.push({
        x: rng() * VIEW_W, y: rng() * VIEW_H,
        s: 1 + rng() * 2.2, v: 0.2 + rng() * 0.5,
        drift: (rng() - 0.5) * 0.4, warm: rng() < 0.7,
      });
    }
    this.peaks = [];
    for (let i = 0; i < 7; i++) {
      this.peaks.push({ x: i * 200 - 40 + rng() * 80, h: 120 + rng() * 130, w: 220 + rng() * 120 });
    }
  }

  draw(ctx, frame) {
    // Dusk sky.
    const sky = ctx.createLinearGradient(0, 0, 0, FLOOR_Y);
    sky.addColorStop(0, '#1b1440');
    sky.addColorStop(0.45, '#4b2358');
    sky.addColorStop(0.75, '#a83e4e');
    sky.addColorStop(1, '#e8703f');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, VIEW_W, FLOOR_Y + 4);

    // Moon with a soft halo.
    const mx = 1050, my = 110;
    const halo = ctx.createRadialGradient(mx, my, 10, mx, my, 130);
    halo.addColorStop(0, 'rgba(255,244,200,0.55)');
    halo.addColorStop(1, 'rgba(255,244,200,0)');
    ctx.fillStyle = halo;
    ctx.fillRect(mx - 130, my - 130, 260, 260);
    ctx.fillStyle = '#fff3c4';
    ctx.beginPath(); ctx.arc(mx, my, 46, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(214,178,110,0.5)';
    ctx.beginPath(); ctx.arc(mx - 14, my - 8, 9, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(mx + 12, my + 14, 6, 0, Math.PI * 2); ctx.fill();

    // Distant peaks.
    ctx.fillStyle = '#33204d';
    for (const p of this.peaks) {
      ctx.beginPath();
      ctx.moveTo(p.x - p.w / 2, FLOOR_Y);
      ctx.lineTo(p.x, FLOOR_Y - p.h);
      ctx.lineTo(p.x + p.w / 2, FLOOR_Y);
      ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = '#241636';
    ctx.fillRect(0, FLOOR_Y - 46, VIEW_W, 50);

    // Hanging paper lanterns, swaying gently.
    for (const L of this.lanterns) {
      const sway = Math.sin(frame * L.speed + L.sway) * 7;
      const x = L.x + sway;
      const y = L.y;
      const glow = ctx.createRadialGradient(x, y, 4, x, y, L.r * 3.2);
      glow.addColorStop(0, `rgba(${L.hue},0.5)`);
      glow.addColorStop(1, `rgba(${L.hue},0)`);
      ctx.fillStyle = glow;
      ctx.fillRect(x - L.r * 3.2, y - L.r * 3.2, L.r * 6.4, L.r * 6.4);
      ctx.strokeStyle = 'rgba(40,20,10,0.8)';
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(x, y - L.r - 26); ctx.lineTo(x, y - L.r); ctx.stroke();
      ctx.fillStyle = `rgb(${L.hue})`;
      ctx.beginPath(); ctx.ellipse(x, y, L.r, L.r * 1.15, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(120,30,10,0.55)';
      ctx.beginPath(); ctx.ellipse(x, y, L.r * 0.55, L.r * 1.15, 0, -Math.PI / 2.4, Math.PI / 2.4); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(x, y, L.r * 0.55, L.r * 1.15, 0, Math.PI - Math.PI / 2.4, Math.PI + Math.PI / 2.4); ctx.stroke();
      ctx.fillStyle = '#7a2d12';
      ctx.fillRect(x - 5, y - L.r * 1.15 - 4, 10, 5);
      ctx.fillRect(x - 5, y + L.r * 1.15 - 1, 10, 5);
    }

    // The bridge deck.
    const deck = ctx.createLinearGradient(0, FLOOR_Y, 0, VIEW_H);
    deck.addColorStop(0, '#6b4226');
    deck.addColorStop(0.12, '#4a2c17');
    deck.addColorStop(1, '#241407');
    ctx.fillStyle = deck;
    ctx.fillRect(0, FLOOR_Y, VIEW_W, VIEW_H - FLOOR_Y);
    ctx.strokeStyle = 'rgba(0,0,0,0.35)';
    ctx.lineWidth = 2;
    for (let x = 0; x < VIEW_W; x += 86) {
      ctx.beginPath(); ctx.moveTo(x, FLOOR_Y + 4); ctx.lineTo(x, VIEW_H); ctx.stroke();
    }
    ctx.fillStyle = '#8a5a34';
    ctx.fillRect(0, FLOOR_Y, VIEW_W, 6);
    // Rope rails.
    ctx.strokeStyle = '#c9a06a';
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(0, FLOOR_Y - 34); ctx.lineTo(VIEW_W, FLOOR_Y - 34); ctx.stroke();
    ctx.strokeStyle = 'rgba(0,0,0,0.4)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(0, FLOOR_Y - 30); ctx.lineTo(VIEW_W, FLOOR_Y - 30); ctx.stroke();

    // Drifting embers and petals.
    for (const m of this.motes) {
      const y = (m.y - frame * m.v * 0.4 + VIEW_H * 2) % (VIEW_H + 40) - 20;
      const x = (m.x + Math.sin(frame * 0.01 + m.y) * 8 + frame * m.drift * 0.1 + VIEW_W * 2) % VIEW_W;
      ctx.fillStyle = m.warm ? 'rgba(255,176,90,0.75)' : 'rgba(190,230,255,0.6)';
      ctx.beginPath(); ctx.arc(x, y, m.s, 0, Math.PI * 2); ctx.fill();
    }
  }
}
