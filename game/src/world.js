// The valley itself: terrain, resources, wolves, buildings, the day/night
// clock, weather, and every rule that makes the game survival. Pure logic —
// no drawing, no sound — so the screenshot autopilot can drive it headless.
import {
  CYCLE, DAY_LENGTH, DAYS_TO_WIN, FIRE, FOOD, NIGHT_LENGTH, PLAYER, RECIPES,
  RESOURCE, SCORE, WOLF, WORLD,
} from './config.js';
import { clamp, createRandom, dist2, angleTo, makeNoise } from './random.js';
import { canAfford, createInventory, payFor } from './craft.js';

export const EVENT_HIT = 1;
export const EVENT_OVER = 2;
export const EVENT_WIN = 4;
export const EVENT_DAWN = 8;
export const EVENT_NIGHT = 16;
export const EVENT_GATHER = 32;
export const EVENT_CRAFT = 64;
export const EVENT_WOLF_DIE = 128;
export const EVENT_HOWL = 256;
export const EVENT_EAT = 512;
export const EVENT_DENIED = 1024;
export const EVENT_CHOP = 2048;
export const EVENT_FIRE = 4096;
export const EVENT_SNARE = 8192;

const KIND_TREE = 'tree';
const KIND_ROCK = 'rock';
const KIND_BUSH = 'bush';
const KIND_HERB = 'herb';

function scatter(rand, count, margin, avoid, minGap) {
  const placed = [];
  let guard = 0;
  while (placed.length < count && guard < count * 40) {
    guard += 1;
    const x = rand.range(margin, WORLD.width - margin);
    const y = rand.range(margin, WORLD.height - margin);
    if (avoid && dist2(x, y, avoid.x, avoid.y) < avoid.r * avoid.r) continue;
    let ok = true;
    for (const p of placed) {
      if (dist2(x, y, p.x, p.y) < minGap * minGap) { ok = false; break; }
    }
    if (ok) placed.push({ x, y });
  }
  return placed;
}

export function createWorld(rand) {
  const noise = makeNoise(rand.int(1, 1e9));
  const spawn = { x: WORLD.width / 2, y: WORLD.height / 2 };
  const pond = { x: WORLD.width * 0.22, y: WORLD.height * 0.28, r: 150 };
  const state = {
    rand,
    noise,
    pond,
    spawn,
    time: 8, // seconds into the current cycle (day starts at dawn)
    day: 1,
    raining: false,
    rainTimer: 0,
    rainNext: rand.range(25, 60),
    nightSpawned: 0,
    nightExtraTimer: 0,
    over: false,
    won: false,
    player: {
      x: spawn.x, y: spawn.y, angle: -Math.PI / 2,
      hp: PLAYER.maxHealth, hunger: PLAYER.maxHunger,
      warmth: PLAYER.maxWarmth, stamina: PLAYER.maxStamina,
      swingTimer: 0, swingCooldown: 0, swingAngle: 0,
      torchLit: false, torchTime: 0, hurtFlash: 0, walkPhase: 0, moving: false,
      inv: createInventory(),
    },
    resources: [],
    wolves: [],
    buildings: [],
    particles: [],
    floaters: [],
    stats: { gathered: 0, crafted: 0, kills: 0, days: 0, score: 0 },
    message: '',
    messageTimer: 0,
  };

  for (const p of scatter(rand, 64, 70, { x: spawn.x, y: spawn.y, r: 220 }, 90)) {
    if (dist2(p.x, p.y, pond.x, pond.y) < (pond.r + 60) * (pond.r + 60)) continue;
    state.resources.push({ kind: KIND_TREE, x: p.x, y: p.y, hp: RESOURCE.treeHp, maxHp: RESOURCE.treeHp, r: 22, seed: rand.next() });
  }
  for (const p of scatter(rand, 30, 70, { x: spawn.x, y: spawn.y, r: 200 }, 110)) {
    if (dist2(p.x, p.y, pond.x, pond.y) < (pond.r + 50) * (pond.r + 50)) continue;
    state.resources.push({ kind: KIND_ROCK, x: p.x, y: p.y, hp: RESOURCE.rockHp, maxHp: RESOURCE.rockHp, r: 20, seed: rand.next() });
  }
  for (const p of scatter(rand, 26, 70, { x: spawn.x, y: spawn.y, r: 180 }, 120)) {
    if (dist2(p.x, p.y, pond.x, pond.y) < (pond.r + 50) * (pond.r + 50)) continue;
    state.resources.push({ kind: KIND_BUSH, x: p.x, y: p.y, hp: RESOURCE.bushHp, maxHp: RESOURCE.bushHp, r: 16, seed: rand.next(), regrow: 0 });
  }
  for (const p of scatter(rand, 22, 70, { x: spawn.x, y: spawn.y, r: 180 }, 120)) {
    if (dist2(p.x, p.y, pond.x, pond.y) < (pond.r + 40) * (pond.r + 40)) continue;
    state.resources.push({ kind: KIND_HERB, x: p.x, y: p.y, hp: 1, maxHp: 1, r: 12, seed: rand.next(), regrow: 0 });
  }
  // A few starter bushes near camp so day one is never a dead end.
  for (let i = 0; i < 3; i += 1) {
    const a = rand.range(0, Math.PI * 2);
    state.resources.push({ kind: KIND_BUSH, x: spawn.x + Math.cos(a) * 130, y: spawn.y + Math.sin(a) * 130, hp: 1, maxHp: 1, r: 16, seed: rand.next(), regrow: 0 });
  }
  return state;
}

/** A game owns its world and can rebuild it from the same seed. */
export function createGame(seed) {
  let state = createWorld(createRandom(seed));
  return {
    get state() {
      return state;
    },
    reset() {
      state = createWorld(createRandom(seed));
    },
  };
}

export function isNight(state) {
  return state.time >= DAY_LENGTH;
}

/** 0 = deep night, 1 = bright noon. Used for lighting and the HUD dial. */
export function daylight(state) {
  if (!isNight(state)) {
    const t = state.time / DAY_LENGTH;
    return 0.55 + 0.45 * Math.sin(Math.PI * clamp(t, 0, 1));
  }
  const t = (state.time - DAY_LENGTH) / NIGHT_LENGTH;
  return 0.16 + 0.1 * Math.sin(Math.PI * clamp(t, 0, 1));
}

function nearestFire(state, x, y) {
  let best = null;
  let bestD = Infinity;
  for (const b of state.buildings) {
    if (b.kind !== 'fire') continue;
    const d = dist2(x, y, b.x, b.y);
    if (d < bestD) { bestD = d; best = b; }
  }
  return best ? { fire: best, dist: Math.sqrt(bestD) } : null;
}

function addFloater(state, x, y, text, color) {
  state.floaters.push({ x, y, text, color: color || '#fff', life: 1.1 });
}

function burst(state, x, y, color, n, speed) {
  for (let i = 0; i < n; i += 1) {
    const a = state.rand.range(0, Math.PI * 2);
    const s = state.rand.range(speed * 0.3, speed);
    state.particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: state.rand.range(0.3, 0.7), color, size: state.rand.range(2, 4.5) });
  }
}

function hurtPlayer(state, amount) {
  const p = state.player;
  p.hp = Math.max(0, p.hp - amount);
  p.hurtFlash = 0.5;
  if (p.hp <= 0) state.over = true;
}

function spawnWolf(state, far) {
  const p = state.player;
  let x;
  let y;
  for (let tries = 0; tries < 12; tries += 1) {
    const a = state.rand.range(0, Math.PI * 2);
    const d = far ? state.rand.range(650, 850) : state.rand.range(420, 600);
    x = clamp(p.x + Math.cos(a) * d, 60, WORLD.width - 60);
    y = clamp(p.y + Math.sin(a) * d, 60, WORLD.height - 60);
    if (dist2(x, y, p.x, p.y) > 380 * 380) break;
  }
  state.wolves.push({
    x, y, hp: WOLF.hp, maxHp: WOLF.hp, angle: 0, biteTimer: 0,
    fleeTimer: 0, trappedTimer: 0, stuckTimer: 0, walkPhase: state.rand.range(0, 6),
    seed: state.rand.next(),
  });
}

function tryCraft(state, name) {
  const p = state.player;
  const inv = p.inv;
  if (!canAfford(inv, name)) return EVENT_DENIED;
  if (name === 'torch') {
    payFor(inv, name);
    inv.torch += 1;
    p.torchLit = true;
    p.torchTime = 75;
    state.stats.crafted += 1;
    addFloater(state, p.x, p.y - 30, 'Torch lit', '#f2c14e');
    return EVENT_CRAFT | EVENT_FIRE;
  }
  if (name === 'campfire') {
    // One campfire at a time: stoke the old one instead of littering.
    const near = nearestFire(state, p.x, p.y);
    if (near && near.dist < 120) return EVENT_DENIED;
    payFor(inv, name);
    state.buildings.push({ kind: 'fire', x: p.x + Math.cos(p.angle) * 34, y: p.y + Math.sin(p.angle) * 34, fuel: FIRE.maxFuel, lit: true });
    state.stats.crafted += 1;
    addFloater(state, p.x, p.y - 30, 'Campfire built', '#f2a54e');
    return EVENT_CRAFT | EVENT_FIRE;
  }
  const place = (kind, hp) => {
    payFor(inv, name);
    state.buildings.push({ kind, x: p.x + Math.cos(p.angle) * 52, y: p.y + Math.sin(p.angle) * 52, hp, angle: p.angle, armed: kind === 'snare' });
    state.stats.crafted += 1;
    addFloater(state, p.x, p.y - 30, kind === 'wall' ? 'Wall raised' : 'Snare set', '#c9b18a');
    return EVENT_CRAFT;
  };
  if (name === 'wall') return place('wall', 42);
  if (name === 'snare') return place('snare', 1);
  return EVENT_DENIED;
}

function swingAxe(state) {
  const p = state.player;
  p.swingTimer = 0.28;
  p.swingCooldown = PLAYER.swingCooldown;
  p.swingAngle = p.angle;
  let events = 0;
  const range = PLAYER.axeRange + 14;
  // Resources in the swing arc take a hit.
  for (const r of state.resources) {
    if (r.hp <= 0) continue;
    const d = Math.sqrt(dist2(p.x, p.y, r.x, r.y));
    if (d > range + r.r) continue;
    const a = angleTo(p.x, p.y, r.x, r.y);
    let diff = Math.abs(a - p.angle);
    if (diff > Math.PI) diff = Math.PI * 2 - diff;
    if (diff > PLAYER.axeArc / 2 + 0.35) continue;
    r.hp -= 1;
    events |= EVENT_CHOP;
    burst(state, r.x, r.y, r.kind === KIND_TREE ? '#8a5a2e' : r.kind === KIND_ROCK ? '#9aa3ad' : '#d94f6a', 6, 90);
    if (r.hp <= 0) {
      if (r.kind === KIND_TREE) {
        p.inv.wood += RESOURCE.woodPerHit;
        state.stats.gathered += RESOURCE.woodPerHit;
        addFloater(state, r.x, r.y - 20, `+${RESOURCE.woodPerHit} wood`, '#e0a458');
        burst(state, r.x, r.y, '#6b8f3e', 10, 120);
      } else if (r.kind === KIND_ROCK) {
        p.inv.stone += RESOURCE.stonePerHit;
        state.stats.gathered += RESOURCE.stonePerHit;
        addFloater(state, r.x, r.y - 20, `+${RESOURCE.stonePerHit} stone`, '#c8d0d8');
        burst(state, r.x, r.y, '#9aa3ad', 10, 120);
      } else if (r.kind === KIND_BUSH) {
        p.inv.berry += RESOURCE.berriesPerBush;
        state.stats.gathered += RESOURCE.berriesPerBush;
        r.regrow = RESOURCE.bushRegrow;
        addFloater(state, r.x, r.y - 20, `+${RESOURCE.berriesPerBush} berries`, '#ff7d92');
        burst(state, r.x, r.y, '#d94f6a', 10, 100);
      } else if (r.kind === KIND_HERB) {
        p.inv.herb += RESOURCE.herbsPerPlant;
        state.stats.gathered += RESOURCE.herbsPerPlant;
        r.regrow = RESOURCE.bushRegrow;
        addFloater(state, r.x, r.y - 20, `+${RESOURCE.herbsPerPlant} herbs`, '#a5e08a');
        burst(state, r.x, r.y, '#7ec850', 10, 100);
      }
      events |= EVENT_GATHER;
    }
  }
  // Wolves in the arc take a hit; a lit torch scares them off.
  for (const w of state.wolves) {
    const d = Math.sqrt(dist2(p.x, p.y, w.x, w.y));
    if (d > range + WOLF.radius) continue;
    const a = angleTo(p.x, p.y, w.x, w.y);
    let diff = Math.abs(a - p.angle);
    if (diff > Math.PI) diff = Math.PI * 2 - diff;
    if (diff > PLAYER.axeArc / 2 + 0.4) continue;
    w.hp -= PLAYER.axeDamage;
    burst(state, w.x, w.y, '#c0392b', 8, 140);
    if (p.torchLit) w.fleeTimer = WOLF.fleeTime;
    if (w.hp <= 0) {
      state.stats.kills += 1;
      events |= EVENT_WOLF_DIE;
      addFloater(state, w.x, w.y - 20, 'Wolf driven off!', '#ffd76a');
    } else {
      events |= EVENT_CHOP;
    }
  }
  state.wolves = state.wolves.filter((w) => w.hp > 0);
  return events;
}

function stepWolves(state, dt) {
  const p = state.player;
  const fire = nearestFire(state, p.x, p.y);
  const fireLit = fire && fire.fire.lit && fire.fire.fuel > 0;
  const fireR = fireLit ? FIRE.lightRadius : 0;
  for (const w of state.wolves) {
    w.walkPhase += dt * 9;
    w.biteTimer = Math.max(0, w.biteTimer - dt);
    if (w.fleeTimer > 0) {
      w.fleeTimer -= dt;
      const a = angleTo(p.x, p.y, w.x, w.y);
      w.x += Math.cos(a) * WOLF.speed * 1.25 * dt;
      w.y += Math.sin(a) * WOLF.speed * 1.25 * dt;
      w.angle = a;
      continue;
    }
    if (w.trappedTimer > 0) {
      w.trappedTimer -= dt;
      continue;
    }
    const dPlayer = Math.sqrt(dist2(w.x, w.y, p.x, p.y));
    const dFire = fire ? Math.sqrt(dist2(w.x, w.y, fire.fire.x, fire.fire.y)) : Infinity;
    // A lit fire holds them at the edge of its glow — unless the player
    // is nearly dead, when hunger beats fear.
    if (fireLit && dFire < fireR && p.hp > 25) {
      const a = angleTo(fire.fire.x, fire.fire.y, w.x, w.y);
      const target = fireR + 12;
      const tx = fire.fire.x + Math.cos(a) * target;
      const ty = fire.fire.y + Math.sin(a) * target;
      const da = angleTo(w.x, w.y, tx, ty);
      w.x += Math.cos(da) * WOLF.speed * 0.55 * dt;
      w.y += Math.sin(da) * WOLF.speed * 0.55 * dt;
      w.angle = angleTo(w.x, w.y, p.x, p.y);
      // Circle the fire, looking for a gap.
      w.x += Math.cos(a + Math.PI / 2) * WOLF.speed * 0.25 * dt;
      w.y += Math.sin(a + Math.PI / 2) * WOLF.speed * 0.25 * dt;
      continue;
    }
    // Torch light keeps them at arm's length.
    if (p.torchLit && dPlayer < 130 && p.hp > 15) {
      const a = angleTo(p.x, p.y, w.x, w.y);
      w.x += Math.cos(a) * WOLF.speed * 0.5 * dt;
      w.y += Math.sin(a) * WOLF.speed * 0.5 * dt;
      w.angle = a;
      continue;
    }
    const a = angleTo(w.x, w.y, p.x, p.y);
    w.angle = a;
    let blocked = false;
    for (const b of state.buildings) {
      if (b.kind !== 'wall') continue;
      const d = Math.sqrt(dist2(w.x + Math.cos(a) * WOLF.speed * dt, w.y + Math.sin(a) * WOLF.speed * dt, b.x, b.y));
      if (d < 30 + WOLF.radius) { blocked = true; break; }
    }
    if (!blocked) {
      w.x += Math.cos(a) * WOLF.speed * dt;
      w.y += Math.sin(a) * WOLF.speed * dt;
      w.stuckTimer = 0;
    } else {
      // Chew through the wall instead of standing there.
      w.stuckTimer += dt;
      if (w.stuckTimer > 0.8 && w.biteTimer <= 0) {
        w.biteTimer = WOLF.biteCooldown;
        for (const b of state.buildings) {
          if (b.kind === 'wall' && dist2(w.x, w.y, b.x, b.y) < 70 * 70) {
            b.hp -= 6;
            burst(state, b.x, b.y, '#8a5a2e', 5, 80);
            break;
          }
        }
      }
    }
    // Snares.
    for (const b of state.buildings) {
      if (b.kind === 'snare' && b.armed && dist2(w.x, w.y, b.x, b.y) < 26 * 26) {
        b.armed = false;
        w.trappedTimer = 5;
        w.hp -= 10;
        burst(state, w.x, w.y, '#e8c96a', 10, 130);
        addFloater(state, w.x, w.y - 20, 'Snared!', '#ffe08a');
        state._snareEvent = true;
        if (w.hp <= 0) {
          state.stats.kills += 1;
          state._wolfDieEvent = true;
        }
      }
    }
    // Bite.
    if (dPlayer < PLAYER.radius + WOLF.radius + 6 && w.biteTimer <= 0) {
      w.biteTimer = WOLF.biteCooldown;
      hurtPlayer(state, WOLF.biteDamage);
      state._hitEvent = true;
      burst(state, p.x, p.y, '#c0392b', 8, 120);
    }
  }
  state.wolves = state.wolves.filter((w) => w.hp > 0);
  state.buildings = state.buildings.filter((b) => !(b.kind === 'wall' && b.hp <= 0) && !(b.kind === 'snare' && !b.armed));
}

/**
 * Advance the world one fixed step. `control` carries the player's intent:
 * { mx, my, sprint, swing, aimX, aimY, crafts[], eat, cook, stoke, mute }.
 * Returns a bitmask of events for sound and announcements.
 */
export function stepWorld(state, dt, control) {
  if (state.over || state.won) return 0;
  let events = 0;
  const p = state.player;
  const night = isNight(state);
  const wasNight = state._wasNight ?? false;

  // --- clock, weather, day/night edges ---
  state.time += dt;
  if (state.time >= CYCLE) {
    state.time -= CYCLE;
    state.day += 1;
    state.nightSpawned = 0;
    state._wasNight = false;
    state.rainNext = state.rand.range(20, 70);
    // Dawn: the pack melts back into the woods. The day belongs to you.
    if (state.wolves.length > 0) {
      for (const w of state.wolves) burst(state, w.x, w.y, '#5a6a8a', 6, 70);
      state.wolves = [];
      addFloater(state, p.x, p.y - 44, 'The wolves melt into the woods', '#9fb4d8');
    }
    if (state.day > DAYS_TO_WIN) {
      state.won = true;
      state.stats.days = DAYS_TO_WIN;
      return EVENT_WIN | EVENT_DAWN;
    }
    events |= EVENT_DAWN;
  }
  if (!wasNight && night) {
    // Night falls: the pack comes out.
    const count = 2 + state.day;
    for (let i = 0; i < count; i += 1) spawnWolf(state, true);
    state.nightSpawned = count;
    state.nightExtraTimer = 18;
    events |= EVENT_NIGHT | EVENT_HOWL;
  }
  state._wasNight = night;
  if (night && state.nightSpawned < 3 + state.day) {
    state.nightExtraTimer -= dt;
    if (state.nightExtraTimer <= 0) {
      spawnWolf(state, false);
      state.nightSpawned += 1;
      state.nightExtraTimer = 20;
    }
  }
  // Rain rolls in during the day.
  if (!state.raining) {
    state.rainNext -= dt;
    if (state.rainNext <= 0 && !night) {
      state.raining = true;
      state.rainTimer = state.rand.range(18, 45);
    }
  } else {
    state.rainTimer -= dt;
    if (state.rainTimer <= 0) {
      state.raining = false;
      state.rainNext = state.rand.range(30, 80);
    }
  }

  // --- player movement ---
  const speed = control.sprint && p.stamina > 1 && (control.mx !== 0 || control.my !== 0)
    ? PLAYER.sprintSpeed : PLAYER.speed;
  if (control.sprint && (control.mx !== 0 || control.my !== 0)) p.stamina = Math.max(0, p.stamina - PLAYER.sprintDrain * dt);
  else p.stamina = Math.min(PLAYER.maxStamina, p.stamina + PLAYER.sprintRegen * dt);
  p.moving = control.mx !== 0 || control.my !== 0;
  if (p.moving) p.walkPhase += dt * 10;
  p.x = clamp(p.x + control.mx * speed * dt, 30, WORLD.width - 30);
  p.y = clamp(p.y + control.my * speed * dt, 30, WORLD.height - 30);
  // Aim follows the mouse (world space) when it moves, else the walk dir.
  if (control.aimX !== undefined && (control.aimX !== p.x || control.aimY !== p.y)) {
    p.angle = angleTo(p.x, p.y, control.aimX, control.aimY);
  } else if (p.moving) {
    p.angle = Math.atan2(control.my, control.mx);
  }
  // Push out of solid things.
  for (const r of state.resources) {
    if (r.hp <= 0) continue;
    const rr = r.r + PLAYER.radius - 2;
    const d2 = dist2(p.x, p.y, r.x, r.y);
    if (d2 < rr * rr && d2 > 0.01) {
      const d = Math.sqrt(d2);
      p.x = r.x + ((p.x - r.x) / d) * rr;
      p.y = r.y + ((p.y - r.y) / d) * rr;
    }
  }
  for (const b of state.buildings) {
    if (b.kind === 'snare') continue;
    const rr = (b.kind === 'fire' ? 20 : 28) + PLAYER.radius - 4;
    const d2 = dist2(p.x, p.y, b.x, b.y);
    if (d2 < rr * rr && d2 > 0.01) {
      const d = Math.sqrt(d2);
      p.x = b.x + ((p.x - b.x) / d) * rr;
      p.y = b.y + ((p.y - b.y) / d) * rr;
    }
  }
  // The pond is cold and deep: wading is not allowed.
  const pd = Math.sqrt(dist2(p.x, p.y, state.pond.x, state.pond.y));
  if (pd < state.pond.r + PLAYER.radius) {
    const a = angleTo(state.pond.x, state.pond.y, p.x, p.y);
    p.x = state.pond.x + Math.cos(a) * (state.pond.r + PLAYER.radius);
    p.y = state.pond.y + Math.sin(a) * (state.pond.r + PLAYER.radius);
  }

  // --- axe ---
  p.swingTimer = Math.max(0, p.swingTimer - dt);
  p.swingCooldown = Math.max(0, p.swingCooldown - dt);
  p.hurtFlash = Math.max(0, p.hurtFlash - dt);
  if (control.swing && p.swingCooldown <= 0) {
    events |= swingAxe(state);
  }

  // --- crafting / eating / cooking / stoking ---
  for (const name of control.crafts || []) events |= tryCraft(state, name);
  if (control.eat) {
    if (p.inv.berry > 0 && p.hunger < PLAYER.maxHunger) {
      p.inv.berry -= 1;
      p.hunger = Math.min(PLAYER.maxHunger, p.hunger + FOOD.berryHunger);
      events |= EVENT_EAT;
      addFloater(state, p.x, p.y - 30, '+18 food', '#ff9db0');
    } else if (p.inv.meal > 0) {
      p.inv.meal -= 1;
      p.hunger = Math.min(PLAYER.maxHunger, p.hunger + FOOD.mealHunger);
      p.hp = Math.min(PLAYER.maxHealth, p.hp + FOOD.mealHeal);
      events |= EVENT_EAT;
      addFloater(state, p.x, p.y - 30, 'Ate a meal +46', '#ffd76a');
    } else {
      events |= EVENT_DENIED;
    }
  }
  const fireNear = nearestFire(state, p.x, p.y);
  if (control.cook && fireNear && fireNear.dist < 110 && fireNear.fire.lit && fireNear.fire.fuel > 0) {
    if (p.inv.berry >= FOOD.berriesPerMeal) {
      p.inv.berry -= FOOD.berriesPerMeal;
      p.inv.meal += 1;
      events |= EVENT_CRAFT | EVENT_EAT;
      addFloater(state, p.x, p.y - 30, 'Cooked a meal', '#ffd76a');
    } else {
      events |= EVENT_DENIED;
    }
  }
  if (control.stoke && fireNear && fireNear.dist < 110) {
    const f = fireNear.fire;
    if (f.lit && f.fuel > 0 && p.inv.wood >= FIRE.feedWood) {
      p.inv.wood -= FIRE.feedWood;
      f.fuel = Math.min(FIRE.maxFuel, f.fuel + FIRE.feedFuel);
      events |= EVENT_FIRE;
      addFloater(state, f.x, f.y - 26, 'Fire stoked', '#f2a54e');
    } else if (!f.lit && p.inv.wood >= FIRE.relightWood) {
      p.inv.wood -= FIRE.relightWood;
      f.lit = true;
      f.fuel = 50;
      events |= EVENT_FIRE;
      addFloater(state, f.x, f.y - 26, 'Fire relit', '#f2a54e');
    } else {
      events |= EVENT_DENIED;
    }
  }

  // --- needs: hunger, warmth, regen ---
  p.hunger = Math.max(0, p.hunger - PLAYER.hungerDrain * dt);
  const nearLitFire = fireNear && fireNear.fire.lit && fireNear.fire.fuel > 0 && fireNear.dist < FIRE.lightRadius;
  if (night) {
    if (nearLitFire) p.warmth = Math.min(PLAYER.maxWarmth, p.warmth + PLAYER.warmthFireRegen * dt);
    else p.warmth = Math.max(0, p.warmth - PLAYER.warmthNightDrain * dt * (state.raining ? 1.4 : 1));
  } else {
    p.warmth = Math.min(PLAYER.maxWarmth, p.warmth + PLAYER.warmthDayRegen * dt * (state.raining ? 0.4 : 1));
  }
  if (p.hunger <= 0) hurtPlayer(state, PLAYER.starveDamage * dt);
  if (p.warmth <= 0) hurtPlayer(state, PLAYER.freezeDamage * dt);
  if (p.hunger > 60 && p.warmth > 40 && p.hp > 0) {
    p.hp = Math.min(PLAYER.maxHealth, p.hp + 1.5 * dt);
  }
  if (state.over) return events | EVENT_OVER;

  // --- torch burn ---
  if (p.torchLit) {
    p.torchTime -= dt;
    if (p.torchTime <= 0) {
      p.inv.torch -= 1;
      if (p.inv.torch > 0) p.torchTime = 75;
      else p.torchLit = false;
    }
  } else if (p.inv.torch > 0 && night) {
    p.torchLit = true;
    p.torchTime = 75;
  }

  // --- campfires burn down ---
  for (const b of state.buildings) {
    if (b.kind !== 'fire' || !b.lit) continue;
    let drain = night ? FIRE.fuelDrainNight : FIRE.fuelDrainDay;
    if (state.raining) drain += FIRE.fuelDrainRain;
    b.fuel -= drain * dt;
    if (b.fuel <= 0) {
      b.fuel = 0;
      b.lit = false;
      addFloater(state, b.x, b.y - 26, 'The fire died!', '#9aa3ad');
    }
  }

  // --- bushes regrow ---
  for (const r of state.resources) {
    if ((r.kind === KIND_BUSH || r.kind === KIND_HERB) && r.hp <= 0 && r.regrow > 0) {
      r.regrow -= dt;
      if (r.regrow <= 0) r.hp = r.maxHp;
    }
  }

  // --- wolves ---
  stepWolves(state, dt);
  if (state._hitEvent) { events |= EVENT_HIT; state._hitEvent = false; }
  if (state._snareEvent) { events |= EVENT_SNARE; state._snareEvent = false; }
  if (state._wolfDieEvent) { events |= EVENT_WOLF_DIE; state._wolfDieEvent = false; }
  if (state.over) return events | EVENT_OVER;

  // --- particles & floaters ---
  for (const pt of state.particles) {
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.vy += 60 * dt;
    pt.life -= dt;
  }
  state.particles = state.particles.filter((pt) => pt.life > 0);
  for (const f of state.floaters) {
    f.y -= 34 * dt;
    f.life -= dt;
  }
  state.floaters = state.floaters.filter((f) => f.life > 0);

  // --- message timer ---
  if (state.messageTimer > 0) state.messageTimer -= dt;

  // --- score ---
  state.stats.days = state.day - 1;
  state.stats.score = state.stats.days * SCORE.perDay
    + state.stats.kills * SCORE.perWolf
    + state.stats.gathered * SCORE.perGather
    + state.stats.crafted * SCORE.perCraft;
  return events;
}

/** Objective line for the HUD, so the player always knows the next job. */
export function currentObjective(state) {
  const p = state.player;
  if (state.won) return 'You survived the Vale!';
  if (state.over) return 'The Vale claims another wanderer…';
  const fire = nearestFire(state, p.x, p.y);
  const hasFire = fire && fire.fire.lit && fire.fire.fuel > 0;
  if (!hasFire && (p.inv.wood < RECIPES.campfire.wood || p.inv.stone < RECIPES.campfire.stone)) {
    return isNight(state)
      ? 'Night! Chop wood & stone — build a campfire (2)'
      : `Gather ${RECIPES.campfire.wood} wood & ${RECIPES.campfire.stone} stone to build a campfire (2)`;
  }
  if (!hasFire) return 'Build a campfire (2) before nightfall';
  if (isNight(state)) return 'Hold the firelight — the wolves are out';
  if (p.hunger < 45) return 'Eat berries (E) or cook a meal at the fire (C)';
  return `Day ${state.day} of ${DAYS_TO_WIN} — gather, build, and be ready for night`;
}

/** Final score shown on the end screens. */
export function finalScore(state) {
  const bonus = state.won ? Math.round(state.player.hp) * SCORE.perHpLeft : 0;
  return state.stats.score + bonus;
}
