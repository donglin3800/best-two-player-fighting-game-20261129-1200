// Lantern Duel — the CPU opponent. One job: turn a game state into inputs
// that look like a person playing: approach, poke, block, punish, retreat.

import { SPECIAL_COST } from './config.js';

export class Brain {
  constructor(seedFn) {
    this.rng = seedFn;
    this.nextThink = 0;
    this.plan = { left: false, right: false, jump: false, down: false, light: false, heavy: false, special: false };
    this.aggression = 0.55 + this.rng() * 0.25;
    this.patience = 0.4 + this.rng() * 0.3;
  }

  // Fresh input object every frame; pressed edges are set only on the
  // frame the plan changes, the way a keyboard would.
  decide(me, foe, frame) {
    const out = {
      left: false, right: false, jump: false, down: false,
      light: false, heavy: false, special: false,
      leftPressed: false, rightPressed: false, jumpPressed: false,
      lightPressed: false, heavyPressed: false, specialPressed: false,
    };
    if (frame < this.nextThink) return this.hold(out);
    this.nextThink = frame + 6 + Math.floor(this.rng() * 10);

    const dist = Math.abs(foe.x - me.x);
    const dirTo = foe.x > me.x ? 1 : -1;
    const foeAttacking = foe.state === 'attack';
    const foeStartup = foe.attackMove && foe.attackFrame < 9;
    const iAmFree = ['idle', 'walk', 'crouch', 'block'].includes(me.state);
    if (!iAmFree) return this.hold(out);

    // React to an incoming attack: block, jump away, or (rarely) trade.
    if (foeAttacking && foeStartup && dist < 170) {
      const roll = this.rng();
      if (roll < 0.45) {
        // Hold away to block; crouch-block if the foe is sweeping.
        this.plan = { left: dirTo === 1, right: dirTo === -1, jump: false, down: foe.attackMove === 'sweep', light: false, heavy: false, special: false };
        return this.emit(out, this.plan, true);
      }
      if (roll < 0.6) {
        this.plan = { left: dirTo === -1, right: dirTo === 1, jump: true, down: false, light: false, heavy: false, special: false };
        return this.emit(out, this.plan, true);
      }
    }

    // Punish a whiffed heavy: walk in and sweep.
    if (foe.state === 'attack' && foe.attackMove !== 'light' && dist < 130 && this.rng() < 0.5) {
      this.plan = { left: false, right: false, jump: false, down: true, light: false, heavy: true, special: false };
      return this.emit(out, this.plan, true);
    }

    if (dist > 120) {
      // Close the gap, sometimes with a hop or a dash-double-tap.
      const hop = this.rng() < 0.12;
      this.plan = { left: dirTo === -1, right: dirTo === 1, jump: hop, down: false, light: false, heavy: false, special: false };
      return this.emit(out, this.plan, true);
    }

    // In range: pick a move. Specials only when the meter is full and close.
    const roll = this.rng();
    if (me.meter >= SPECIAL_COST && dist < 260 && roll < 0.22) {
      this.plan = { left: false, right: false, jump: false, down: false, light: false, heavy: false, special: true };
    } else if (roll < this.aggression * 0.55) {
      this.plan = { left: false, right: false, jump: false, down: false, light: true, heavy: false, special: false };
    } else if (roll < this.aggression * 0.8) {
      this.plan = { left: false, right: false, jump: false, down: false, light: false, heavy: true, special: false };
    } else if (roll < this.aggression * 0.95) {
      this.plan = { left: false, right: false, jump: false, down: true, light: false, heavy: true, special: false };
    } else if (roll < this.aggression + this.patience * 0.4) {
      // Back off and breathe.
      this.plan = { left: dirTo === -1, right: dirTo === 1, jump: false, down: false, light: false, heavy: false, special: false };
    } else {
      // Stand and block for a beat.
      this.plan = { left: dirTo === 1, right: dirTo === -1, jump: false, down: false, light: false, heavy: false, special: false };
    }
    return this.emit(out, this.plan, true);
  }

  hold(out) {
    // Keep holding the current plan's directions, no new presses.
    out.left = this.plan.left; out.right = this.plan.right;
    out.jump = this.plan.jump; out.down = this.plan.down;
    return out;
  }

  emit(out, plan, fresh) {
    const prev = this.prevPlan ?? { left: false, right: false, jump: false, down: false, light: false, heavy: false, special: false };
    out.left = plan.left; out.right = plan.right;
    out.jump = plan.jump; out.down = plan.down;
    out.light = plan.light; out.heavy = plan.heavy; out.special = plan.special;
    if (fresh) {
      // Pressed edges only on false -> true, like a real keyboard.
      out.leftPressed = plan.left && !prev.left;
      out.rightPressed = plan.right && !prev.right;
      out.jumpPressed = plan.jump && !prev.jump;
      out.lightPressed = plan.light && !prev.light;
      out.heavyPressed = plan.heavy && !prev.heavy;
      out.specialPressed = plan.special && !prev.special;
    }
    this.prevPlan = { ...plan };
    return out;
  }
}
