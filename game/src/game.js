// Lantern Duel — the match: states, input, hit resolution, rounds, shots.
// One job: run the fight. Drawing lives in render.js, fighters in fighter.js.

import { Brain } from './ai.js';
import {
  CONTROLS, FIGHTERS, FLOOR_Y, MAX_HEALTH, MAX_METER, MOVES, PROJECTILE,
  ROUND_TIME, ROUNDS_TO_WIN, VIEW_H, VIEW_W, clamp, mulberry32,
} from './config.js';
import { Fighter } from './fighter.js';
import { SoundBank } from './audio.js';
import { Stage } from './stage.js';
import {
  drawBanner, drawFloats, drawFighter, drawHUD, drawHelp, drawProjectiles,
  drawSparks, drawTitle, titleButtons,
} from './render.js';

function boxesOverlap(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

export class Game {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.sound = new SoundBank();
    this.stage = new Stage(7);
    this.rng = mulberry32(20261129);
    this.a = new Fighter(FIGHTERS.bram, 0);
    this.b = new Fighter(FIGHTERS.wren, 1);
    this.brainA = new Brain(mulberry32(101));
    this.brainB = new Brain(mulberry32(202));
    this.mode = 'versus';
    this.state = 'title'; // title | help | intro | fight | roundEnd | matchEnd
    this.paused = false;
    this.frame = 0;
    this.round = 1;
    this.timer = ROUND_TIME;
    this.timerFrames = 0;
    this.banner = null;
    this.bannerUntil = 0;
    this.shownA = MAX_HEALTH;
    this.shownB = MAX_HEALTH;
    this.sparks = [];
    this.floats = [];
    this.shots = [];
    this.hitstop = 0;
    this.shake = 0;
    this.frozen = false;
    this.keys = new Set();
    this.pressed = new Set();
    this.demo = false;
    this.winner = null;
    this.roundWinner = null;
    this.onRoundEnd = null; // test hook
    this.onMatchEnd = null; // test hook
    this.attachInput();
  }

  attachInput() {
    window.addEventListener('keydown', (e) => {
      if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].includes(e.code)) e.preventDefault();
      if (!e.repeat) {
        this.keys.add(e.code);
        this.pressed.add(e.code);
        this.sound.ensure();
      }
      if (e.code === 'KeyM') this.sound.toggleMute();
      if (e.code === 'KeyP' || e.code === 'Escape') {
        if (['fight', 'intro', 'roundEnd'].includes(this.state)) this.paused = !this.paused;
      }
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => { this.keys.clear(); this.pressed.clear(); });
    this.canvas.addEventListener('pointerdown', (e) => {
      this.sound.ensure();
      const rect = this.canvas.getBoundingClientRect();
      const x = ((e.clientX - rect.left) / rect.width) * VIEW_W;
      const y = ((e.clientY - rect.top) / rect.height) * VIEW_H;
      this.click(x, y);
    });
  }

  click(x, y) {
    if (this.state === 'title') {
      for (const btn of titleButtons()) {
        if (x >= btn.x && x <= btn.x + btn.w && y >= btn.y && y <= btn.y + btn.h) {
          this.mode = btn.id === 'cpu' ? 'cpu' : 'versus';
          this.startMatch();
          return;
        }
      }
      return;
    }
    if (this.state === 'help') { this.state = 'title'; return; }
    if (this.state === 'matchEnd') { this.startMatch(); }
  }

  startMatch() {
    this.a.roundsWon = 0;
    this.b.roundsWon = 0;
    this.round = 1;
    this.winner = null;
    this.startRound();
  }

  startRound() {
    this.a.resetRound(380);
    this.b.resetRound(900);
    this.shots = [];
    this.sparks = [];
    this.floats = [];
    this.timer = ROUND_TIME;
    this.timerFrames = 0;
    this.shownA = MAX_HEALTH;
    this.shownB = MAX_HEALTH;
    this.hitstop = 0;
    this.shake = 0;
    this.state = 'intro';
    this.banner = { text: `ROUND ${this.round}`, sub: `${this.a.name}  vs  ${this.b.name}` };
    this.bannerUntil = this.frame + 55;
    this.introFightAt = this.frame + 95;
  }

  buildInput(map) {
    const k = this.keys;
    const p = this.pressed;
    return {
      left: k.has(map.left), right: k.has(map.right),
      jump: k.has(map.jump), down: k.has(map.down),
      light: k.has(map.light), heavy: k.has(map.heavy), special: k.has(map.special),
      leftPressed: p.has(map.left), rightPressed: p.has(map.right),
      jumpPressed: p.has(map.jump),
      lightPressed: p.has(map.light), heavyPressed: p.has(map.heavy),
      specialPressed: p.has(map.special),
    };
  }

  spawnSparks(x, y, color, n, size, star = true) {
    for (let i = 0; i < n; i++) {
      const ang = this.rng() * Math.PI * 2;
      const sp = 1 + this.rng() * 4;
      this.sparks.push({
        x, y, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp - 1,
        life: 10 + this.rng() * 10, maxLife: 20,
        size: size * (0.6 + this.rng() * 0.8), color,
        shape: star && i === 0 ? 'star' : 'dot', rot: this.rng() * Math.PI,
      });
    }
  }

  addFloat(x, y, text, color) {
    this.floats.push({ x, y, text, color, life: 42, maxLife: 42 });
  }

  resolveHit(att, def, move) {
    const m = MOVES[move];
    const contactX = def.x - att.facing * 10;
    const contactY = def.y - 80;
    const blocked = def.isBlockingMove(move, def.blockLow);
    const result = def.takeHit(move, att, blocked, def.blockLow);
    att.attackHasHit = true;
    if (blocked) {
      this.spawnSparks(contactX, contactY, '#bfe9ff', 6, 7);
      this.hitstop = Math.max(this.hitstop, 2);
      this.shake = Math.max(this.shake, 2);
    } else {
      const heavy = m.dmg >= 8;
      this.spawnSparks(contactX, contactY, heavy ? '#ff5a2a' : '#ffd76a', heavy ? 14 : 9, heavy ? 11 : 8);
      this.addFloat(def.x, def.y - 138, `-${result.dmg}`, heavy ? '#ff8a5a' : '#ffe9a8');
      this.hitstop = Math.max(this.hitstop, heavy ? 5 : 3);
      this.shake = Math.max(this.shake, m.shake);
      if (def.health <= 0) this.endRound(att, 'ko');
    }
    return result;
  }

  checkAttacks() {
    for (const [att, def] of [[this.a, this.b], [this.b, this.a]]) {
      if (att.attackHasHit) continue;
      const box = att.attackBox();
      if (!box) continue;
      if (def.state === 'down') continue;
      if (boxesOverlap(box, def.hurtBox())) this.resolveHit(att, def, att.attackMove);
    }
  }

  separateBodies() {
    const a = this.a, b = this.b;
    if (a.state === 'down' || b.state === 'down') return;
    if (!a.onGround || !b.onGround) return;
    const overlap = 44 - Math.abs(a.x - b.x);
    if (overlap > 0) {
      const push = overlap / 2;
      const dir = a.x < b.x ? -1 : 1;
      a.x = clamp(a.x + dir * push, 40, 1240);
      b.x = clamp(b.x - dir * push, 40, 1240);
    }
  }

  endRound(winner, kind) {
    if (this.state !== 'fight') return;
    this.state = 'roundEnd';
    this.roundWinner = winner;
    winner.roundsWon += 1;
    const loser = winner === this.a ? this.b : this.a;
    if (kind === 'ko') {
      loser.setLose(true);
      winner.setWin();
      this.banner = { text: 'K.O.!', sub: `${winner.name} takes round ${this.round}`, color: '#ff5a3c' };
      this.sound.ko();
    } else {
      loser.setLose(false);
      winner.setWin();
      this.banner = { text: 'TIME UP', sub: `${winner.name} takes round ${this.round} on health`, color: '#ffd76a' };
      this.sound.roundWin();
    }
    this.bannerUntil = this.frame + 110;
    this.roundEndAt = this.frame + 110;
    if (this.onRoundEnd) this.onRoundEnd({ winner: winner.defId, kind, round: this.round });
  }

  finishRound() {
    if (this.winner) return;
    if (this.roundWinner.roundsWon >= ROUNDS_TO_WIN) {
      this.winner = this.roundWinner;
      this.state = 'matchEnd';
      this.banner = { text: `${this.winner.name} WINS!`, sub: 'Press R or click to run it back', color: '#ffd76a' };
      this.bannerUntil = this.frame + 999999;
      this.sound.roundWin();
      if (this.onMatchEnd) this.onMatchEnd({ winner: this.winner.defId });
      return;
    }
    this.round += 1;
    this.startRound();
  }

  updateProjectiles() {
    for (const p of this.shots) {
      p.x += p.vx;
      p.life -= 1;
      const foe = p.owner === this.a ? this.b : this.a;
      if (foe.state !== 'down' && boxesOverlap(
        { x: p.x - p.r, y: p.y - p.r, w: p.r * 2, h: p.r * 2 }, foe.hurtBox())) {
        const blocked = foe.isBlockingMove('special', foe.blockLow);
        foe.takeHit('special', p.owner, blocked, foe.blockLow);
        this.spawnSparks(p.x, p.y, p.owner.def.glow, 16, 10);
        this.shake = Math.max(this.shake, 7);
        this.hitstop = Math.max(this.hitstop, 5);
        this.sound.explode();
        p.life = 0;
        if (foe.health <= 0) this.endRound(p.owner, 'ko');
      }
    }
    this.shots = this.shots.filter((p) => p.life > 0 && p.x > -40 && p.x < VIEW_W + 40);
  }

  consumeEvents(f) {
    const evs = f.events;
    f.events = [];
    for (const ev of evs) {
      if (ev.type === 'swing') this.sound.swing();
      else if (ev.type === 'hit') this.sound.hit(ev.heavy);
      else if (ev.type === 'launch' || ev.type === 'knockdown') this.sound.hit(true);
      else if (ev.type === 'block') this.sound.block();
      else if (ev.type === 'jump') this.sound.jump();
      else if (ev.type === 'dash') this.sound.dash();
      else if (ev.type === 'special') this.sound.special();
      else if (ev.type === 'projectile') {
        this.shots.push({
          x: f.x + f.facing * 46, y: f.y - 88,
          vx: f.facing * PROJECTILE.speed, r: PROJECTILE.radius,
          life: PROJECTILE.life, owner: f, color: f.def.glow,
        });
      }
    }
  }

  update() {
    this.frame += 1;
    if (this.frozen) return;
    if (this.paused) return;
    this.sound.musicTick();

    // Title / help navigation.
    if (this.state === 'title') {
      if (this.pressed.has('Digit1')) { this.mode = 'versus'; this.startMatch(); }
      else if (this.pressed.has('Digit2')) { this.mode = 'cpu'; this.startMatch(); }
      else if (this.pressed.has('KeyH')) this.state = 'help';
      else if (this.pressed.has('Enter')) this.startMatch();
      this.pressed.clear();
      return;
    }
    if (this.state === 'help') {
      if (this.pressed.size > 0) this.state = 'title';
      this.pressed.clear();
      return;
    }
    if (this.state === 'matchEnd') {
      if (this.pressed.has('KeyR') || this.pressed.has('Enter')) this.startMatch();
      this.pressed.clear();
      this.updateParticles();
      return;
    }

    if (this.hitstop > 0) {
      this.hitstop -= 1;
      this.updateParticles();
      this.pressed.clear();
      return;
    }

    if (this.state === 'intro') {
      if (this.frame >= this.introFightAt) {
        this.state = 'fight';
        this.banner = { text: 'FIGHT!', sub: '', color: '#ffd76a' };
        this.bannerUntil = this.frame + 34;
        this.sound.bell();
      }
      this.updateParticles();
      this.pressed.clear();
      return;
    }

    if (this.state === 'roundEnd') {
      if (this.frame >= this.roundEndAt) this.finishRound();
      this.updateParticles();
      this.pressed.clear();
      return;
    }

    // Fight.
    const inputA = this.demo ? this.brainA.decide(this.a, this.b, this.frame) : this.buildInput(CONTROLS.p1);
    const inputB = (this.mode === 'cpu' || this.demo)
      ? this.brainB.decide(this.b, this.a, this.frame)
      : this.buildInput(CONTROLS.p2);
    this.a.update(inputA, this.b, this.frame);
    this.b.update(inputB, this.a, this.frame);
    this.consumeEvents(this.a);
    this.consumeEvents(this.b);
    this.checkAttacks();
    this.separateBodies();
    this.updateProjectiles();
    // Hits resolved above push their own sound events; play those too.
    this.consumeEvents(this.a);
    this.consumeEvents(this.b);

    // Timer.
    this.timerFrames += 1;
    if (this.timerFrames >= 60) {
      this.timerFrames = 0;
      this.timer -= 1;
      if (this.timer <= 0) {
        const winner = this.a.health === this.b.health ? null : this.a.health > this.b.health ? this.a : this.b;
        if (winner) this.endRound(winner, 'time');
        else { // A dead-even draw: replay the round, no one scores.
          this.banner = { text: 'DRAW', sub: 'Round replayed', color: '#fff' };
          this.bannerUntil = this.frame + 90;
          this.state = 'roundEnd';
          this.roundEndAt = this.frame + 90;
          this.roundWinner = null;
          this.round -= 1; // finishRound adds it back
        }
      }
    }

    // Health bars ease toward the real value.
    this.shownA = lerpShown(this.shownA, this.a.health);
    this.shownB = lerpShown(this.shownB, this.b.health);
    this.updateParticles();
    if (this.shake > 0) this.shake *= 0.86;
    this.pressed.clear();
  }

  updateParticles() {
    for (const s of this.sparks) {
      s.x += s.vx; s.y += s.vy; s.vy += 0.25; s.life -= 1;
    }
    this.sparks = this.sparks.filter((s) => s.life > 0);
    for (const fl of this.floats) { fl.y -= 0.7; fl.life -= 1; }
    this.floats = this.floats.filter((fl) => fl.life > 0);
  }

  draw() {
    const ctx = this.ctx;
    ctx.save();
    ctx.clearRect(0, 0, VIEW_W, VIEW_H);
    if (this.shake > 0.4) {
      ctx.translate((this.rng() - 0.5) * this.shake, (this.rng() - 0.5) * this.shake);
    }
    this.stage.draw(ctx, this.frame);
    if (this.state === 'title') {
      drawFighter(ctx, idlePose(this.a, this.frame), this.frame);
      drawFighter(ctx, idlePose(this.b, this.frame), this.frame);
      drawTitle(ctx, this.frame, this.mode);
      ctx.restore();
      return;
    }
    if (this.state === 'help') {
      drawHelp(ctx);
      ctx.restore();
      return;
    }
    drawProjectiles(ctx, this.shots);
    // The fighter further back (higher y) draws first; ties go to P2 first.
    const order = this.a.y <= this.b.y ? [this.b, this.a] : [this.a, this.b];
    for (const f of order) drawFighter(ctx, f, this.frame);
    drawSparks(ctx, this.sparks);
    drawFloats(ctx, this.floats);
    drawHUD(ctx, { a: this.a, b: this.b, timer: this.timer, shownA: this.shownA, shownB: this.shownB });
    if (this.banner && this.frame <= this.bannerUntil) {
      drawBanner(ctx, this.banner.text, this.banner.sub, this.banner.color);
    }
    if (this.paused) {
      ctx.fillStyle = 'rgba(8,4,20,0.6)';
      ctx.fillRect(-20, -20, VIEW_W + 40, VIEW_H + 40);
      drawBanner(ctx, 'PAUSED', 'P to resume · M to mute', '#fff');
    }
    ctx.restore();
  }

  // Stage a deterministic moment for a screenshot, using the real fight
  // objects and the real hit path, then freeze the simulation so the
  // captured frame is exactly this moment.
  applyShot(name) {
    if (name === 'title') {
      this.state = 'title';
      this.mode = 'versus';
      this.frozen = true;
      return;
    }
    this.mode = 'versus';
    this.startMatch();
    this.state = 'fight';
    this.banner = null;
    if (name === 'clash') {
      this.a.health = 62; this.b.health = 55;
      this.shownA = 62; this.shownB = 55;
      this.timer = 47;
      this.a.x = 530; this.b.x = 640;
      this.a.facing = 1; this.b.facing = -1;
      this.a.startAttack('heavy');
      this.a.attackFrame = 10; // one frame into the active window
      this.b.state = 'idle'; // not blocking: the heavy lands clean
      this.resolveHit(this.a, this.b, 'heavy');
      this.b.flash = 0; // a frozen hit-flash would bleach the whole fighter white
      this.a.attackHasHit = false; // keep the pose; the hit already landed
    } else if (name === 'special') {
      this.a.health = 74; this.b.health = 48;
      this.shownA = 74; this.shownB = 48;
      this.timer = 33;
      this.a.x = 420; this.b.x = 830;
      this.a.facing = 1; this.b.facing = -1;
      this.a.state = 'attack'; this.a.attackMove = 'special'; this.a.attackFrame = 14;
      this.shots.push({
        x: 640, y: FLOOR_Y - 88, vx: PROJECTILE.speed, r: PROJECTILE.radius,
        life: 60, owner: this.a, color: this.a.def.glow,
      });
      this.b.state = 'hitstun'; this.b.stateFrame = 4; this.b.flash = 0;
      this.spawnSparks(700, FLOOR_Y - 90, '#ff7a2a', 16, 10);
      this.spawnSparks(760, FLOOR_Y - 70, '#ffd76a', 10, 8);
      this.addFloat(830, FLOOR_Y - 150, '-13', '#ff8a5a');
    } else if (name === 'ko') {
      this.a.health = 41; this.b.health = 0;
      this.shownA = 41; this.shownB = 0;
      this.timer = 12;
      this.a.roundsWon = 1; this.b.roundsWon = 0;
      this.a.x = 600; this.b.x = 760;
      this.a.setWin();
      this.b.setLose(true);
      this.round = 2;
      this.state = 'roundEnd';
      this.banner = { text: 'K.O.!', sub: 'BRAM takes round 2', color: '#ff5a3c' };
      this.bannerUntil = this.frame + 999999;
      this.spawnSparks(760, FLOOR_Y - 60, '#ff5a2a', 18, 11);
    }
    this.frozen = true;
  }
}

function lerpShown(shown, target) {
  if (Math.abs(shown - target) < 0.4) return target;
  return shown + (target - shown) * 0.12;
}

// A title-screen stand-in: the real fighter, idle, posed clear of the cards.
function idlePose(f, frame) {
  f.state = 'idle';
  f.stateFrame = frame;
  f.x = f.side === 0 ? 165 : 1115;
  f.y = FLOOR_Y;
  f.facing = f.side === 0 ? 1 : -1;
  return f;
}
