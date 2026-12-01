// Emberfall Vale — tuning constants. One place for every number the
// designers (us) fiddle with: world size, day length, costs, damage.
export const STEP = 1 / 60;

export const WORLD = { width: 2600, height: 1900 };

export const VIEW = { width: 1280, height: 720 };

export const DAY_LENGTH = 100; // seconds of daylight
export const NIGHT_LENGTH = 55; // seconds of night
export const CYCLE = DAY_LENGTH + NIGHT_LENGTH;
export const DAYS_TO_WIN = 5;

export const PLAYER = {
  radius: 16,
  speed: 175,
  sprintSpeed: 265,
  sprintDrain: 14, // stamina per second while sprinting
  sprintRegen: 10,
  axeRange: 72,
  axeArc: 1.9, // radians of swing arc
  axeDamage: 8,
  swingCooldown: 0.34,
  maxHealth: 100,
  maxHunger: 100,
  maxWarmth: 100,
  maxStamina: 100,
  hungerDrain: 0.55, // per second
  warmthNightDrain: 2.2,
  warmthDayRegen: 1.5,
  warmthFireRegen: 9,
  starveDamage: 3, // hp per second at 0 hunger
  freezeDamage: 2.5, // hp per second at 0 warmth
};

export const WOLF = {
  radius: 15,
  speed: 118,
  hp: 22,
  biteDamage: 9,
  biteCooldown: 1.1,
  // Wolves will not step inside a lit campfire's glow unless the player
  // is nearly dead (they smell weakness) or the fire has gone out.
  fireShyRadius: 235,
  fleeTime: 2.2, // seconds a torch swing scares one off for
};

export const RESOURCE = {
  treeHp: 3,
  rockHp: 3,
  bushHp: 1,
  bushRegrow: 55, // seconds before a picked bush berries again
  woodPerHit: 2,
  stonePerHit: 2,
  berriesPerBush: 3,
  herbsPerPlant: 2,
};

export const FIRE = {
  lightRadius: 240,
  maxFuel: 100,
  fuelDrainDay: 0.45,
  fuelDrainNight: 1.0,
  fuelDrainRain: 0.55, // extra drain while it rains
  feedWood: 3, // wood spent per stoking
  feedFuel: 42,
  relightWood: 2,
};

export const RECIPES = {
  torch: { wood: 2, herb: 1, label: 'Torch', key: '1', hint: 'light + scares wolves' },
  campfire: { wood: 8, stone: 4, label: 'Campfire', key: '2', hint: 'warmth + wolf ward' },
  wall: { wood: 4, label: 'Wooden wall', key: '3', hint: 'blocks wolves' },
  snare: { wood: 3, stone: 2, label: 'Snare trap', key: '4', hint: 'traps a wolf' },
};

export const FOOD = {
  berryHunger: 18,
  mealHunger: 46,
  mealHeal: 12,
  berriesPerMeal: 2,
};

export const SCORE = {
  perDay: 1000,
  perWolf: 60,
  perGather: 5,
  perCraft: 30,
  perHpLeft: 2,
};

export const BEST_KEY = 'emberfall-vale-best';
