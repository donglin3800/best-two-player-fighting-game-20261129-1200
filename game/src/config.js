// Lantern Duel — tuning, controls, colours and move data.
// One job: every number the rest of the game reads, in one place.

export const VIEW_W = 1280;
export const VIEW_H = 720;
export const FLOOR_Y = 578;
export const GRAVITY = 0.75;
export const WALK_SPEED = 3.4;
export const JUMP_VEL = -13.5;
export const ROUND_TIME = 60;
export const ROUNDS_TO_WIN = 2;
export const MAX_HEALTH = 100;
export const MAX_METER = 100;
export const SPECIAL_COST = 50;

// P1: left side of the keyboard. P2: right side, around the arrows.
export const CONTROLS = {
  p1: {
    left: 'KeyA', right: 'KeyD', jump: 'KeyW', down: 'KeyS',
    light: 'KeyF', heavy: 'KeyG', special: 'KeyH',
  },
  p2: {
    left: 'ArrowLeft', right: 'ArrowRight', jump: 'ArrowUp', down: 'ArrowDown',
    light: 'Comma', heavy: 'Period', special: 'Slash',
  },
};

export const FIGHTERS = {
  bram: {
    id: 'bram',
    name: 'BRAM',
    title: 'Ember Brawler',
    skin: '#e8b48a',
    cloth: '#c33d21',
    clothDark: '#8e2a15',
    accent: '#ffb03a',
    sash: '#f7d774',
    hair: '#3a1c10',
    glow: '#ff7a2a',
    // Bram hits a touch harder up close, walks a touch slower.
    walkMul: 0.94,
    dmgMul: 1.08,
    blurb: 'A kiln-worker who fights like a furnace door slamming shut.',
  },
  wren: {
    id: 'wren',
    name: 'WREN',
    title: 'Tide Striker',
    skin: '#f0c9a0',
    cloth: '#0f7d7a',
    clothDark: '#0a5452',
    accent: '#7fe7dc',
    sash: '#bfe9ff',
    hair: '#12262e',
    glow: '#37c8e8',
    // Wren reaches further and moves faster, but each hit lands lighter.
    walkMul: 1.08,
    dmgMul: 0.94,
    blurb: 'A crane-fisher whose kicks arrive before the splash does.',
  },
};

// startup / active / recovery in frames at 60fps, range in px from the
// fighter's centre, damage before the fighter's dmgMul.
export const MOVES = {
  light:  { startup: 4,  active: 3,  recovery: 8,  range: 78,  reach: 46, dmg: 4,  hitstun: 11, blockstun: 7,  push: 2.2, meter: 7,  shake: 0, launch: 0, knockdown: false, low: false },
  heavy:  { startup: 9,  active: 4,  recovery: 15, range: 96,  reach: 52, dmg: 8,  hitstun: 15, blockstun: 10, push: 4.5, meter: 11, shake: 5, launch: 0, knockdown: false, low: false },
  sweep:  { startup: 11, active: 4,  recovery: 19, range: 108, reach: 40, dmg: 6,  hitstun: 18, blockstun: 10, push: 3.5, meter: 10, shake: 4, launch: 0, knockdown: true,  low: true },
  upper:  { startup: 7,  active: 5,  recovery: 17, range: 66,  reach: 96, dmg: 9,  hitstun: 16, blockstun: 11, push: 3.0, meter: 12, shake: 5, launch: -11, knockdown: false, low: false },
  special:{ startup: 12, active: 6,  recovery: 21, range: 150, reach: 60, dmg: 13, hitstun: 20, blockstun: 14, push: 7.0, meter: 0,  shake: 8, launch: 0, knockdown: false, low: false },
};

export const PROJECTILE = { speed: 9.5, radius: 16, life: 95, dmg: 13 };

// Seeded RNG so staged screenshots and demo fights play the same every run.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
export function lerp(a, b, t) { return a + (b - a) * t; }
