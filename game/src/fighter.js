// Lantern Duel — one fighter: physics, move state machine, hitboxes.
// One job: what a fighter IS and how it moves. Hit resolution lives in game.js.

import { FLOOR_Y, GRAVITY, JUMP_VEL, MAX_HEALTH, MAX_METER, MOVES, SPECIAL_COST, WALK_SPEED, clamp } from './config.js';

let nextAttackId = 1;

export class Fighter {
  constructor(def, side) {
    this.def = def;
    this.side = side; // 0 = left fighter, 1 = right fighter
    this.x = side === 0 ? 380 : 900;
    this.y = FLOOR_Y;
    this.vx = 0;
    this.vy = 0;
    this.facing = side === 0 ? 1 : -1;
    this.health = MAX_HEALTH;
    this.meter = 0;
    this.roundsWon = 0;
    this.state = 'idle';
    this.stateFrame = 0;
    this.attackMove = null;
    this.attackFrame = 0;
    this.attackId = 0;
    this.attackHasHit = false;
    this.dashTimer = 0;
    this.dashDir = 0;
    this.lastTap = { dir: 0, frame: -99 };
    this.walkCycle = 0;
    this.flash = 0; // white hit-flash frames, drawn by render.js
    this.blockLow = false; // true while crouch-blocking (down + away, or down alone)
    this.hitstunFrames = 11;
    this.blockstunFrames = 10;
    this.events = [];
  }

  get defId() { return this.def.id; }
  get name() { return this.def.name; }
  get onGround() { return this.y >= FLOOR_Y; }
  get busy() { return ['attack', 'hitstun', 'blockstun', 'down', 'win', 'lose'].includes(this.state); }
  get crouching() { return this.state === 'crouch' || (this.state === 'block' && this.blockLow); }
  get blocking() { return this.state === 'block'; }
  get blockIsLow() { return this.blockLow; }

  hurtHeight() { return this.crouching || this.state === 'down' ? 62 : 112; }
  hurtWidth() { return 48; }

  hurtBox() {
    const h = this.hurtHeight();
    return { x: this.x - this.hurtWidth() / 2, y: this.y - h, w: this.hurtWidth(), h };
  }

  // The active attack's box, or null. Sweeps stay low, uppers reach high.
  attackBox() {
    if (this.state !== 'attack' || !this.attackMove) return null;
    const m = MOVES[this.attackMove];
    if (this.attackFrame < m.startup || this.attackFrame >= m.startup + m.active) return null;
    const dir = this.facing;
    const top = this.attackMove === 'sweep' ? this.y - 42
      : this.attackMove === 'upper' ? this.y - m.reach
      : this.y - 96;
    const height = this.attackMove === 'sweep' ? 42
      : this.attackMove === 'upper' ? m.reach
      : 58;
    return {
      x: dir === 1 ? this.x + 6 : this.x - 6 - m.range,
      y: top, w: m.range, h: height,
    };
  }

  // True while the fighter is holding a block that stops this move.
  // Sweeps (low) only lose to a crouch block; everything else loses to any block.
  isBlockingMove(moveName, crouchBlock) {
    if (this.state !== 'block') return false;
    if (moveName === 'sweep') return crouchBlock;
    return true;
  }

  startAttack(moveName) {
    this.state = 'attack';
    this.stateFrame = 0;
    this.attackMove = moveName;
    this.attackFrame = 0;
    this.attackId = nextAttackId++;
    this.attackHasHit = false;
    this.vx = 0;
    this.events.push({ type: moveName === 'special' ? 'special' : 'swing', move: moveName });
  }

  takeHit(move, attacker, blocked, crouchBlock) {
    const m = MOVES[move];
    const dmg = Math.max(1, Math.round(m.dmg * attacker.def.dmgMul));
    this.hitstunFrames = m.hitstun;
    this.blockstunFrames = m.blockstun;
    if (blocked) {
      this.health = Math.max(1, this.health - 1); // chip: never KOs on block
      this.meter = clamp(this.meter + 4, 0, MAX_METER);
      this.state = 'blockstun';
      this.stateFrame = 0;
      this.vx = attacker.facing * m.push * 0.6;
      this.events.push({ type: 'block', move });
      return { blocked: true, dmg: 1 };
    }
    this.health = Math.max(0, this.health - dmg);
    this.meter = clamp(this.meter + 3, 0, MAX_METER);
    attacker.meter = clamp(attacker.meter + m.meter, 0, MAX_METER);
    this.flash = 4;
    this.vx = attacker.facing * m.push;
    if (m.knockdown) {
      this.state = 'down';
      this.stateFrame = 0;
      this.vy = -6;
      this.events.push({ type: 'knockdown', move });
    } else if (m.launch) {
      this.vy = m.launch;
      this.state = 'hitstun';
      this.stateFrame = 0;
      this.events.push({ type: 'launch', move });
    } else {
      this.state = 'hitstun';
      this.stateFrame = 0;
      this.events.push({ type: 'hit', move, heavy: m.dmg >= 8 });
    }
    return { blocked: false, dmg };
  }

  resetRound(x) {
    this.x = x;
    this.y = FLOOR_Y;
    this.vx = 0;
    this.vy = 0;
    this.facing = this.side === 0 ? 1 : -1;
    this.health = MAX_HEALTH;
    this.meter = 0;
    this.state = 'idle';
    this.stateFrame = 0;
    this.attackMove = null;
    this.attackId = 0;
    this.dashTimer = 0;
    this.flash = 0;
    this.blockLow = false;
  }

  setWin() { this.state = 'win'; this.stateFrame = 0; this.attackMove = null; }
  setLose(down) {
    this.state = down ? 'down' : 'lose';
    this.stateFrame = 0;
    this.attackMove = null;
  }

  update(input, foe, frame) {
    this.events = [];
    if (this.flash > 0) this.flash -= 1;
    const away = this.facing === 1 ? input.left : input.right;
    const toward = this.facing === 1 ? input.right : input.left;

    switch (this.state) {
      case 'idle':
      case 'walk':
      case 'crouch':
      case 'block': {
        // Face the foe whenever free to act.
        this.facing = foe.x >= this.x ? 1 : -1;
        if (input.down && this.onGround) {
          // Down alone is a crouch block; down + away is the same guard, lower.
          this.state = 'block';
          this.blockLow = true;
          this.stateFrame = 0;
          this.vx = 0;
        } else if (away && this.onGround) {
          this.state = 'block';
          this.blockLow = false;
          this.stateFrame = 0;
          this.vx = 0;
        } else if (toward || input.left || input.right) {
          // Double-tap to dash.
          const dir = input.left ? -1 : 1;
          if ((input.leftPressed || input.rightPressed) && this.lastTap.dir === dir && frame - this.lastTap.frame <= 14) {
            this.dashTimer = 11;
            this.dashDir = dir;
            this.events.push({ type: 'dash' });
          }
          if (input.leftPressed || input.rightPressed) this.lastTap = { dir, frame };
          if (this.dashTimer > 0) {
            this.dashTimer -= 1;
            this.vx = this.dashDir * WALK_SPEED * 2.6 * this.def.walkMul;
            this.state = 'walk';
          } else {
            this.vx = (input.left ? -1 : 1) * WALK_SPEED * this.def.walkMul;
            this.state = 'walk';
            this.walkCycle += 1;
          }
        } else {
          this.state = 'idle';
          this.vx *= 0.6;
        }
        if (input.jumpPressed && this.onGround) {
          this.vy = JUMP_VEL;
          this.y += this.vy;
          this.state = 'jump';
          this.stateFrame = 0;
          this.events.push({ type: 'jump' });
        } else if (!this.onGround) {
          this.state = 'jump';
        }
        if (this.onGround && !this.busy) {
          if (input.specialPressed && this.meter >= SPECIAL_COST) {
            this.meter -= SPECIAL_COST;
            this.startAttack('special');
          } else if (input.heavyPressed) {
            this.startAttack(input.down ? 'sweep' : input.jump ? 'upper' : 'heavy');
          } else if (input.lightPressed) {
            this.startAttack('light');
          }
        }
        break;
      }
      case 'jump': {
        this.vx = (input.left ? -1 : input.right ? 1 : 0) * WALK_SPEED * 0.9 * this.def.walkMul;
        break;
      }
      case 'attack': {
        this.attackFrame += 1;
        const m = MOVES[this.attackMove];
        if (this.attackMove === 'special' && this.attackFrame === m.startup) {
          this.events.push({ type: 'projectile', move: 'special' });
        }
        // A little forward drift on heavy and sweep so they close distance.
        if (this.attackMove === 'heavy' && this.attackFrame < m.startup) this.vx = this.facing * 1.1;
        else if (this.attackMove === 'sweep' && this.attackFrame < m.startup) this.vx = this.facing * 1.6;
        else this.vx *= 0.7;
        if (this.attackFrame >= m.startup + m.active + m.recovery) {
          this.state = 'idle';
          this.stateFrame = 0;
          this.attackMove = null;
        }
        break;
      }
      case 'hitstun': {
        this.vx *= 0.82;
        if (this.stateFrame >= (this.hitstunFrames ?? 11) && this.onGround) {
          this.state = 'idle';
          this.stateFrame = 0;
        }
        break;
      }
      case 'blockstun': {
        this.vx *= 0.82;
        if (this.stateFrame >= (this.blockstunFrames ?? 10)) {
          this.state = 'idle';
          this.stateFrame = 0;
        }
        break;
      }
      case 'down': {
        this.vx *= 0.8;
        if (this.stateFrame >= 46 && this.onGround) {
          this.state = 'idle';
          this.stateFrame = 0;
        }
        break;
      }
      case 'win':
      case 'lose': {
        this.vx = 0;
        break;
      }
    }

    // Gravity and floor.
    if (!this.onGround || this.vy !== 0) {
      this.vy += GRAVITY;
      this.y += this.vy;
      if (this.y >= FLOOR_Y) {
        this.y = FLOOR_Y;
        this.vy = 0;
        if (this.state === 'jump') { this.state = 'idle'; this.stateFrame = 0; }
      }
    }
    this.x = clamp(this.x + this.vx, 40, 1240);
    this.stateFrame += 1;
  }
}
