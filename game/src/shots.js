// Deterministic screenshot scenes: each one plays the real rules forward
// from a fresh world for a fixed number of steps, steered by a simple
// autopilot, so every frame is what a real game looks like and the same
// seed always gives the same frame.
//
// start — dawn of day 1, title screen over a living valley.
// day   — mid-day gathering: wood in hand, a campfire already built.
// night — first night: wolves circling the firelight, torch in hand.
// end   — the dawn of day 6: the victory screen.
import { DAY_LENGTH, DAYS_TO_WIN, FIRE, NIGHT_LENGTH, RECIPES, STEP } from './config.js';
import { canAfford } from './craft.js';
import { currentObjective, finalScore, isNight, stepWorld } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './render.js';

const SAMPLE = STEP;

/** Nearest resource of any kind the autopilot still wants. */
function nearestWanted(state, kinds) {
  const p = state.player;
  let best = null;
  let bestD = Infinity;
  for (const r of state.resources) {
    if (r.hp <= 0 || !kinds.includes(r.kind)) continue;
    const d = (r.x - p.x) * (r.x - p.x) + (r.y - p.y) * (r.y - p.y);
    if (d < bestD) { bestD = d; best = r; }
  }
  return best;
}

function nearestWolf(state) {
  const p = state.player;
  let best = null;
  let bestD = Infinity;
  for (const w of state.wolves) {
    const d = (w.x - p.x) * (w.x - p.x) + (w.y - p.y) * (w.y - p.y);
    if (d < bestD) { bestD = d; best = w; }
  }
  return best;
}

function moveToward(state, tx, ty) {
  const p = state.player;
  const dx = tx - p.x;
  const dy = ty - p.y;
  const len = Math.hypot(dx, dy);
  if (len < 6) return { mx: 0, my: 0 };
  return { mx: dx / len, my: dy / len };
}

/**
 * One step of the autopilot. Day: gather wood and stone, build the
 * campfire, then stock food. Night: stand by the fire, swing at any wolf
 * that comes close, eat when hungry, stoke the fire when it runs low.
 */
export function autopilotControl(state) {
  const p = state.player;
  const control = {
    mx: 0, my: 0, sprint: false, swing: false,
    aimX: p.x, aimY: p.y, crafts: [], eat: false, cook: false, stoke: false,
  };
  const fire = state.buildings.find((b) => b.kind === 'fire');
  const night = isNight(state);

  if (p.hunger < 40 && p.inv.berry > 0) control.eat = true;
  if (p.hunger < 55 && p.inv.meal > 0) control.eat = true;
  if (fire && fire.lit && p.inv.berry >= 2 && p.inv.meal < 2) control.cook = true;
  if (fire && fire.lit && fire.fuel < 45 && p.inv.wood >= FIRE.feedWood) control.stoke = true;
  if (fire && !fire.lit && p.inv.wood >= FIRE.relightWood) control.stoke = true;

  if (!night && !fire && canAfford(p.inv, 'campfire')) {
    control.crafts.push('campfire');
    return control;
  }
  if (!night && !fire && p.inv.torch === 0 && canAfford(p.inv, 'torch')) {
    control.crafts.push('torch');
  }

  const wolf = nearestWolf(state);
  if (night && wolf) {
    const d = Math.hypot(wolf.x - p.x, wolf.y - p.y);
    const fx = fire ? fire.x : p.x;
    const fy = fire ? fire.y : p.y;
    const dFire = Math.hypot(p.x - fx, p.y - fy);
    if (d < 95) {
      control.aimX = wolf.x;
      control.aimY = wolf.y;
      control.swing = true;
      return control;
    }
    if (fire && dFire > 70) {
      const m = moveToward(state, fx, fy);
      control.mx = m.mx;
      control.my = m.my;
      control.aimX = wolf.x;
      control.aimY = wolf.y;
      return control;
    }
    // Hold position near the fire, facing the nearest wolf.
    control.aimX = wolf.x;
    control.aimY = wolf.y;
    return control;
  }

  if (!night) {
    // Fortify on later days: a couple of walls and a snare around the fire.
    const walls = state.buildings.filter((b) => b.kind === 'wall').length;
    const snares = state.buildings.filter((b) => b.kind === 'snare').length;
    if (fire && state.day >= 2 && walls < 2 && p.inv.wood > 24 && canAfford(p.inv, 'wall')) {
      control.crafts.push('wall');
      return control;
    }
    if (fire && state.day >= 2 && snares < 1 && p.inv.wood > 20 && canAfford(p.inv, 'snare')) {
      control.crafts.push('snare');
      return control;
    }
    // Gather: wood first until the fire is affordable, then stone, then food.
    const kinds = [];
    if (!fire) {
      if (p.inv.wood < RECIPES.campfire.wood + 2) kinds.push('tree');
      else if (p.inv.stone < RECIPES.campfire.stone + 2) kinds.push('rock');
      else kinds.push('tree', 'bush', 'herb');
    } else if (p.inv.berry < 6) kinds.push('bush', 'tree', 'herb');
    else if (p.inv.wood < 20) kinds.push('tree', 'rock');
    else kinds.push('bush', 'herb', 'tree');
    const target = nearestWanted(state, kinds);
    if (target) {
      const d = Math.hypot(target.x - p.x, target.y - p.y);
      if (d < 62) {
        control.aimX = target.x;
        control.aimY = target.y;
        control.swing = true;
      } else {
        const m = moveToward(state, target.x, target.y);
        control.mx = m.mx;
        control.my = m.my;
        control.sprint = d > 260 && p.stamina > 30;
        control.aimX = target.x;
        control.aimY = target.y;
      }
    }
  }
  return control;
}

/** Run the world forward `seconds` under the autopilot. */
function simulate(state, seconds) {
  const steps = Math.round(seconds / SAMPLE);
  for (let i = 0; i < steps; i += 1) {
    if (state.over || state.won) break;
    stepWorld(state, SAMPLE, autopilotControl(state));
  }
}

function resetWorld(world) {
  world.reset();
}

/**
 * Stage `name` in `world` and return the screen to draw and the best score
 * to show. Names: start, day, night, end.
 */
export function stageShot(name, world) {
  resetWorld(world);
  const state = world.state;
  if (name === 'start') {
    simulate(state, 6);
    return { screen: SCREEN_TITLE, best: 0 };
  }
  if (name === 'day') {
    simulate(state, 52);
    return { screen: SCREEN_PLAY, best: 0 };
  }
  if (name === 'night') {
    // Gather through day one, then fight the first night halfway in.
    simulate(state, DAY_LENGTH + NIGHT_LENGTH * 0.55);
    return { screen: SCREEN_PLAY, best: 0 };
  }
  // end: play the whole game out. The autopilot is good enough to win on
  // the fixed seed; if it falls, the game-over screen is the honest shot.
  simulate(state, DAYS_TO_WIN * (DAY_LENGTH + NIGHT_LENGTH) + 5);
  return {
    screen: state.won ? SCREEN_WIN : SCREEN_OVER,
    best: Math.max(finalScore(state), state.stats.score),
    won: state.won,
    score: finalScore(state),
  };
}
