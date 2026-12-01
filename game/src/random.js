// Seeded random numbers (mulberry32) plus a couple of helpers, so a
// screenshot seed always grows the same valley.
export function createRandom(seed) {
  let a = seed >>> 0;
  return {
    next() {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    },
    range(min, max) {
      return min + this.next() * (max - min);
    },
    int(min, max) {
      return Math.floor(this.range(min, max + 1));
    },
    pick(list) {
      return list[Math.floor(this.next() * list.length)];
    },
  };
}

/** A deterministic 2D value-noise field in [0, 1), for grass patches. */
export function makeNoise(seed) {
  const rand = createRandom(seed ^ 0x9e3779b9);
  const grid = [];
  const size = 64;
  for (let i = 0; i < size * size; i += 1) grid.push(rand.next());
  const smooth = (t) => t * t * (3 - 2 * t);
  return (x, y) => {
    const gx = ((x / 90) % size + size) % size;
    const gy = ((y / 90) % size + size) % size;
    const x0 = Math.floor(gx);
    const y0 = Math.floor(gy);
    const x1 = (x0 + 1) % size;
    const y1 = (y0 + 1) % size;
    const fx = smooth(gx - x0);
    const fy = smooth(gy - y0);
    const a = grid[y0 * size + x0];
    const b = grid[y0 * size + x1];
    const c = grid[y1 * size + x0];
    const d = grid[y1 * size + x1];
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
  };
}

export function clamp(v, min, max) {
  return v < min ? min : v > max ? v : v;
}

export function dist2(ax, ay, bx, by) {
  const dx = ax - bx;
  const dy = ay - by;
  return dx * dx + dy * dy;
}

export function angleTo(ax, ay, bx, by) {
  return Math.atan2(by - ay, bx - ax);
}
