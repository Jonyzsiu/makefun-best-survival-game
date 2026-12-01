// Everything the player sees: the valley, its creatures and buildings, the
// day/night light, rain, and the HUD — all drawn on one canvas, all
// procedural. No images, no fonts from the network.
import { DAY_LENGTH, DAYS_TO_WIN, FIRE, NIGHT_LENGTH, PLAYER, RECIPES, VIEW, WORLD } from './config.js';
import { clamp } from './random.js';
import { daylight, isNight } from './world.js';
import { inventoryLines, recipeCostText } from './craft.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';
export const SCREEN_WIN = 'win';

const TAU = Math.PI * 2;

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  canvas.width = VIEW.width;
  canvas.height = VIEW.height;
  // Fixed decorations, seeded once so the valley looks the same every run.
  const decor = [];
  let s = 1234567;
  const drand = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
  for (let i = 0; i < 260; i += 1) {
    decor.push({ x: drand() * WORLD.width, y: drand() * WORLD.height, kind: drand() < 0.6 ? 'flower' : 'pebble', c: drand() });
  }
  const stars = [];
  for (let i = 0; i < 160; i += 1) {
    stars.push({ x: drand() * WORLD.width, y: drand() * WORLD.height, r: drand() * 1.6 + 0.5, tw: drand() * TAU });
  }
  const rain = [];
  for (let i = 0; i < 130; i += 1) rain.push({ x: drand() * VIEW.width, y: drand() * VIEW.height, v: 520 + drand() * 260 });

  function camera(state) {
    const p = state.player;
    return {
      x: clamp(p.x - VIEW.width / 2, 0, WORLD.width - VIEW.width),
      y: clamp(p.y - VIEW.height / 2, 0, WORLD.height - VIEW.height),
    };
  }

  function drawGround(state, cam) {
    ctx.fillStyle = '#5d7a3a';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    const cell = 90;
    const x0 = Math.max(0, Math.floor(cam.x / cell));
    const y0 = Math.max(0, Math.floor(cam.y / cell));
    const x1 = Math.min(Math.ceil(WORLD.width / cell), Math.ceil((cam.x + VIEW.width) / cell));
    const y1 = Math.min(Math.ceil(WORLD.height / cell), Math.ceil((cam.y + VIEW.height) / cell));
    for (let gy = y0; gy < y1; gy += 1) {
      for (let gx = x0; gx < x1; gx += 1) {
        const n = state.noise(gx * cell + 45, gy * cell + 45);
        if (n < 0.32) ctx.fillStyle = '#52702f';
        else if (n > 0.72) ctx.fillStyle = '#6d8a45';
        else continue;
        ctx.fillRect(gx * cell - cam.x, gy * cell - cam.y, cell, cell);
      }
    }
    // Camp clearing: worn dirt around the spawn.
    ctx.fillStyle = '#8a6b42';
    ctx.beginPath();
    ctx.ellipse(state.spawn.x - cam.x, state.spawn.y - cam.y, 150, 110, 0.3, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#7a5c38';
    ctx.beginPath();
    ctx.ellipse(state.spawn.x - cam.x, state.spawn.y - cam.y, 105, 74, 0.3, 0, TAU);
    ctx.fill();
    // The pond.
    ctx.fillStyle = '#3f6d8e';
    ctx.beginPath();
    ctx.ellipse(state.pond.x - cam.x, state.pond.y - cam.y, state.pond.r, state.pond.r * 0.72, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#4f83a8';
    ctx.beginPath();
    ctx.ellipse(state.pond.x - cam.x, state.pond.y - cam.y, state.pond.r * 0.78, state.pond.r * 0.55, 0, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = 'rgba(220,240,255,0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(state.pond.x - cam.x, state.pond.y - cam.y, state.pond.r * 0.6, state.pond.r * 0.4, 0, 0.4, 2.2);
    ctx.stroke();
    for (const d of decor) {
      const dx = d.x - cam.x;
      const dy = d.y - cam.y;
      if (dx < -10 || dy < -10 || dx > VIEW.width + 10 || dy > VIEW.height + 10) continue;
      if (d.kind === 'flower') {
        ctx.fillStyle = d.c < 0.5 ? '#e8e07a' : '#e8a2b8';
        ctx.beginPath();
        ctx.arc(dx, dy, 3, 0, TAU);
        ctx.fill();
      } else {
        ctx.fillStyle = '#7c8a6a';
        ctx.beginPath();
        ctx.arc(dx, dy, 2.5, 0, TAU);
        ctx.fill();
      }
    }
  }

  function drawTree(r, cam, t) {
    const x = r.x - cam.x;
    const y = r.y - cam.y;
    const sway = Math.sin(t * 0.9 + r.seed * 9) * 2;
    ctx.fillStyle = '#6b4a26';
    ctx.fillRect(x - 4, y - 6, 8, 16);
    const greens = ['#2f5d23', '#3a7029', '#2a5220'];
    for (let i = 0; i < 3; i += 1) {
      ctx.fillStyle = greens[i % 3];
      ctx.beginPath();
      ctx.arc(x + sway * (i + 1) * 0.3 - 8 + i * 8, y - 16 - i * 12, 15 - i * 2.5, 0, TAU);
      ctx.fill();
    }
    if (r.hp < r.maxHp) {
      ctx.fillStyle = '#fff';
      ctx.fillRect(x - 12, y - 52, 24, 4);
      ctx.fillStyle = '#e8a94e';
      ctx.fillRect(x - 12, y - 52, 24 * (r.hp / r.maxHp), 4);
    }
  }

  function drawRock(r, cam) {
    const x = r.x - cam.x;
    const y = r.y - cam.y;
    ctx.fillStyle = '#8b939c';
    ctx.beginPath();
    ctx.moveTo(x - 18, y + 8);
    ctx.lineTo(x - 10, y - 14);
    ctx.lineTo(x + 8, y - 16);
    ctx.lineTo(x + 18, y + 4);
    ctx.lineTo(x + 8, y + 12);
    ctx.lineTo(x - 12, y + 12);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#aab2bb';
    ctx.beginPath();
    ctx.moveTo(x - 10, y - 14);
    ctx.lineTo(x + 8, y - 16);
    ctx.lineTo(x + 12, y - 4);
    ctx.lineTo(x - 4, y - 2);
    ctx.closePath();
    ctx.fill();
    if (r.hp < r.maxHp) {
      ctx.fillStyle = '#fff';
      ctx.fillRect(x - 12, y - 26, 24, 4);
      ctx.fillStyle = '#e8a94e';
      ctx.fillRect(x - 12, y - 26, 24 * (r.hp / r.maxHp), 4);
    }
  }

  function drawBush(r, cam) {
    const x = r.x - cam.x;
    const y = r.y - cam.y;
    if (r.hp <= 0) {
      ctx.strokeStyle = '#3f5a26';
      ctx.lineWidth = 2;
      for (let i = 0; i < 4; i += 1) {
        const a = r.seed * 6 + i * 1.6;
        ctx.beginPath();
        ctx.moveTo(x, y + 4);
        ctx.lineTo(x + Math.cos(a) * 10, y + 4 - Math.abs(Math.sin(a)) * 10);
        ctx.stroke();
      }
      return;
    }
    ctx.fillStyle = '#2e5b22';
    ctx.beginPath();
    ctx.arc(x - 7, y, 10, 0, TAU);
    ctx.arc(x + 7, y, 10, 0, TAU);
    ctx.arc(x, y - 8, 11, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#d94f6a';
    for (let i = 0; i < 5; i += 1) {
      const a = r.seed * 10 + i * 1.3;
      ctx.beginPath();
      ctx.arc(x + Math.cos(a) * 9, y - 4 + Math.sin(a) * 6, 2.6, 0, TAU);
      ctx.fill();
    }
  }

  function drawHerb(r, cam) {
    const x = r.x - cam.x;
    const y = r.y - cam.y;
    if (r.hp <= 0) return;
    ctx.strokeStyle = '#7ec850';
    ctx.lineWidth = 2.5;
    for (let i = 0; i < 5; i += 1) {
      const a = -Math.PI / 2 + (i - 2) * 0.35;
      ctx.beginPath();
      ctx.moveTo(x, y + 4);
      ctx.lineTo(x + Math.cos(a) * 9, y + Math.sin(a) * 12);
      ctx.stroke();
    }
    ctx.fillStyle = '#c9a2e8';
    ctx.beginPath();
    ctx.arc(x, y - 8, 3, 0, TAU);
    ctx.fill();
  }

  function drawFire(b, cam, t) {
    const x = b.x - cam.x;
    const y = b.y - cam.y;
    ctx.fillStyle = '#7d838a';
    for (let i = 0; i < 7; i += 1) {
      const a = (i / 7) * TAU;
      ctx.beginPath();
      ctx.arc(x + Math.cos(a) * 20, y + Math.sin(a) * 14, 5.5, 0, TAU);
      ctx.fill();
    }
    ctx.strokeStyle = '#6b4a26';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(x - 12, y + 6);
    ctx.lineTo(x + 12, y - 4);
    ctx.moveTo(x + 12, y + 6);
    ctx.lineTo(x - 12, y - 4);
    ctx.stroke();
    if (b.lit && b.fuel > 0) {
      const flick = Math.sin(t * 11 + b.x) * 2 + Math.sin(t * 23) * 1.5;
      ctx.fillStyle = '#e8862e';
      ctx.beginPath();
      ctx.moveTo(x - 9, y + 4);
      ctx.quadraticCurveTo(x - 12, y - 14 + flick, x, y - 26 + flick);
      ctx.quadraticCurveTo(x + 12, y - 14 + flick, x + 9, y + 4);
      ctx.fill();
      ctx.fillStyle = '#f7d154';
      ctx.beginPath();
      ctx.moveTo(x - 5, y + 4);
      ctx.quadraticCurveTo(x - 6, y - 10 + flick, x, y - 17 + flick);
      ctx.quadraticCurveTo(x + 6, y - 10 + flick, x + 5, y + 4);
      ctx.fill();
    } else {
      ctx.strokeStyle = '#555';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x - 6, y - 8);
      ctx.lineTo(x + 6, y - 16);
      ctx.moveTo(x + 8, y - 6);
      ctx.lineTo(x - 2, y - 18);
      ctx.stroke();
    }
  }

  function drawWall(b, cam) {
    const x = b.x - cam.x;
    const y = b.y - cam.y;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(b.angle);
    ctx.fillStyle = '#8a5a2e';
    for (let i = -1; i <= 1; i += 1) ctx.fillRect(-26, i * 9 - 4, 52, 8);
    ctx.fillStyle = '#6b4423';
    ctx.fillRect(-26, -13, 5, 26);
    ctx.fillRect(21, -13, 5, 26);
    ctx.restore();
    if (b.hp < 42) {
      ctx.fillStyle = '#fff';
      ctx.fillRect(x - 20, y - 26, 40, 4);
      ctx.fillStyle = '#e05a4e';
      ctx.fillRect(x - 20, y - 26, 40 * (b.hp / 42), 4);
    }
  }

  function drawSnare(b, cam, t) {
    const x = b.x - cam.x;
    const y = b.y - cam.y;
    ctx.strokeStyle = '#c9b18a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, y, 16 + Math.sin(t * 3) * 1.5, 0, TAU);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x - 16, y);
    ctx.lineTo(x + 16, y);
    ctx.moveTo(x, y - 16);
    ctx.lineTo(x, y + 16);
    ctx.stroke();
  }

  function drawWolf(w, cam, night) {
    const x = w.x - cam.x;
    const y = w.y - cam.y;
    const bob = Math.sin(w.walkPhase) * 2;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(w.angle);
    // Tail, body, head — a dark four-legged shadow with pale eyes.
    ctx.fillStyle = '#23262e';
    ctx.beginPath();
    ctx.moveTo(-18, 0);
    ctx.lineTo(-30, -6 + bob);
    ctx.lineTo(-28, 4 + bob);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#2e323d';
    ctx.beginPath();
    ctx.ellipse(0, 0, 17, 10, 0, 0, TAU);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(16, 0, 9, 0, TAU);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(12, -7);
    ctx.lineTo(15, -14);
    ctx.lineTo(19, -7);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(20, -7);
    ctx.lineTo(23, -14);
    ctx.lineTo(26, -6);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#3a3f4c';
    ctx.beginPath();
    ctx.moveTo(24, 0);
    ctx.lineTo(30, -3);
    ctx.lineTo(30, 3);
    ctx.closePath();
    ctx.fill();
    // Legs.
    ctx.strokeStyle = '#23262e';
    ctx.lineWidth = 3.5;
    for (const [lx, ph] of [[-10, 0], [-2, Math.PI], [8, Math.PI], [14, 0]]) {
      const s = Math.sin(w.walkPhase + ph) * 4;
      ctx.beginPath();
      ctx.moveTo(lx, 6);
      ctx.lineTo(lx + s, 13);
      ctx.stroke();
    }
    // Eyes glow at night; pale by day.
    ctx.fillStyle = night ? '#ffd23e' : '#d8d8c8';
    ctx.beginPath();
    ctx.arc(20, -3, 1.8, 0, TAU);
    ctx.arc(20, 3, 1.8, 0, TAU);
    ctx.fill();
    ctx.restore();
    if (w.trappedTimer > 0) {
      ctx.strokeStyle = '#ffe08a';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(x, y, 20, 0, TAU);
      ctx.stroke();
    }
    if (w.hp < w.maxHp) {
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.fillRect(x - 16, y - 28, 32, 4);
      ctx.fillStyle = '#e05a4e';
      ctx.fillRect(x - 16, y - 28, 32 * (w.hp / w.maxHp), 4);
    }
  }

  function drawPlayer(state, cam, t, mouse) {
    const p = state.player;
    const x = p.x - cam.x;
    const y = p.y - cam.y;
    const bob = p.moving ? Math.abs(Math.sin(p.walkPhase)) * 2.5 : Math.sin(t * 2) * 1;
    ctx.save();
    ctx.translate(x, y - bob);
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.ellipse(0, 14 + bob, 14, 5, 0, 0, TAU);
    ctx.fill();
    // Cloak.
    ctx.fillStyle = '#7a4a2b';
    ctx.beginPath();
    ctx.moveTo(0, -16);
    ctx.quadraticCurveTo(13, -6, 12, 12);
    ctx.quadraticCurveTo(0, 16, -12, 12);
    ctx.quadraticCurveTo(-13, -6, 0, -16);
    ctx.fill();
    // Hood and face.
    ctx.fillStyle = '#5d3620';
    ctx.beginPath();
    ctx.arc(0, -8, 9, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#f2c9a0';
    ctx.beginPath();
    ctx.arc(Math.cos(p.angle) * 2, -8 + Math.sin(p.angle) * 2, 5.5, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#2b1a10';
    ctx.beginPath();
    ctx.arc(Math.cos(p.angle) * 3 - 1.5, -9 + Math.sin(p.angle) * 2, 1.2, 0, TAU);
    ctx.arc(Math.cos(p.angle) * 3 + 1.5, -9 + Math.sin(p.angle) * 2, 1.2, 0, TAU);
    ctx.fill();
    // Axe, swinging around the aim angle.
    const swing = p.swingTimer > 0 ? (0.28 - p.swingTimer) / 0.28 : 0;
    const axeAngle = p.swingTimer > 0
      ? p.swingAngle - 1.1 + swing * 2.2
      : p.angle - 0.5;
    const hx = Math.cos(axeAngle) * 20;
    const hy = Math.sin(axeAngle) * 20;
    ctx.strokeStyle = '#6b4a26';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, 2);
    ctx.lineTo(hx, hy);
    ctx.stroke();
    ctx.fillStyle = '#c8d0d8';
    ctx.beginPath();
    ctx.arc(hx, hy, 5, 0, TAU);
    ctx.fill();
    // Torch flame in the other hand.
    if (p.torchLit) {
      const tx = Math.cos(p.angle + 2.4) * 16;
      const ty = Math.sin(p.angle + 2.4) * 16;
      ctx.fillStyle = '#e8862e';
      ctx.beginPath();
      ctx.arc(tx, ty - 6 + Math.sin(t * 13) * 1.5, 5, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#f7d154';
      ctx.beginPath();
      ctx.arc(tx, ty - 6, 2.6, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
    // Aim reticle at the mouse.
    if (mouse && screen === SCREEN_PLAY) {
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(mouse.x, mouse.y, 9, 0, TAU);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(mouse.x - 13, mouse.y);
      ctx.lineTo(mouse.x - 5, mouse.y);
      ctx.moveTo(mouse.x + 5, mouse.y);
      ctx.lineTo(mouse.x + 13, mouse.y);
      ctx.moveTo(mouse.x, mouse.y - 13);
      ctx.lineTo(mouse.x, mouse.y - 5);
      ctx.moveTo(mouse.x, mouse.y + 5);
      ctx.lineTo(mouse.x, mouse.y + 13);
      ctx.stroke();
    }
  }

  function drawParticles(state, cam) {
    for (const pt of state.particles) {
      ctx.globalAlpha = clamp(pt.life * 2, 0, 1);
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x - cam.x, pt.y - cam.y, pt.size, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawFloaters(state, cam) {
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.textAlign = 'center';
    for (const f of state.floaters) {
      ctx.globalAlpha = clamp(f.life, 0, 1);
      ctx.fillStyle = f.color;
      ctx.strokeStyle = 'rgba(0,0,0,0.6)';
      ctx.lineWidth = 3;
      ctx.strokeText(f.text, f.x - cam.x, f.y - cam.y);
      ctx.fillText(f.text, f.x - cam.x, f.y - cam.y);
    }
    ctx.globalAlpha = 1;
  }

  function drawLight(state, cam, t) {
    const light = daylight(state);
    const dark = (1 - light) * 0.82;
    if (dark <= 0.02 && !state.raining) return;
    ctx.fillStyle = `rgba(8, 12, 34, ${dark.toFixed(3)})`;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    // Cut warm holes of light around fires and the torch. In daylight the
    // glow is faint; at night it is the whole point.
    const glowAlpha = clamp(dark * 2.5, 0.3, 1);
    ctx.globalCompositeOperation = 'lighter';
    const glow = (x, y, r, a) => {
      const g = ctx.createRadialGradient(x, y, 8, x, y, r);
      g.addColorStop(0, `rgba(255, 190, 90, ${a})`);
      g.addColorStop(0.55, `rgba(255, 140, 50, ${a * 0.45})`);
      g.addColorStop(1, 'rgba(255, 120, 40, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, TAU);
      ctx.fill();
    };
    for (const b of state.buildings) {
      if (b.kind === 'fire' && b.lit && b.fuel > 0) {
        glow(b.x - cam.x, b.y - cam.y, FIRE.lightRadius * (state.raining ? 0.8 : 1), 0.85 * glowAlpha);
      }
    }
    if (state.player.torchLit) glow(state.player.x - cam.x, state.player.y - cam.y, 150, 0.6 * glowAlpha);
    ctx.globalCompositeOperation = 'source-over';
    // Stars and the moon ride above the dark.
    if (isNight(state)) {
      const tw = t;
      for (const st of stars) {
        const sx = st.x - cam.x;
        const sy = st.y - cam.y;
        if (sx < 0 || sy < 0 || sx > VIEW.width || sy > VIEW.height) continue;
        ctx.globalAlpha = 0.4 + 0.6 * Math.abs(Math.sin(tw + st.tw));
        ctx.fillStyle = '#dfe8ff';
        ctx.beginPath();
        ctx.arc(sx, sy, st.r, 0, TAU);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      const mx = VIEW.width - 150;
      const my = 110;
      ctx.fillStyle = '#e8ecf5';
      ctx.beginPath();
      ctx.arc(mx, my, 26, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#c9cfdd';
      ctx.beginPath();
      ctx.arc(mx - 8, my - 5, 6, 0, TAU);
      ctx.arc(mx + 9, my + 8, 4, 0, TAU);
      ctx.fill();
    }
  }

  function drawRain() {
    ctx.strokeStyle = 'rgba(180, 200, 230, 0.4)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (const r of rain) {
      ctx.moveTo(r.x, r.y);
      ctx.lineTo(r.x - 4, r.y + 16);
    }
    ctx.stroke();
    for (const r of rain) {
      r.y += r.v / 60;
      r.x -= 2;
      if (r.y > VIEW.height) {
        r.y = -20;
        r.x = Math.random() * (VIEW.width + 40);
      }
    }
  }

  function bar(x, y, w, h, frac, fill, label, text) {
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(x - 1, y - 1, w + 2, h + 2);
    ctx.fillStyle = '#222';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = fill;
    ctx.fillRect(x, y, w * clamp(frac, 0, 1), h);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(label, x + 5, y + h - 4);
    if (text !== undefined) {
      ctx.textAlign = 'right';
      ctx.fillText(text, x + w - 5, y + h - 4);
    }
  }

  function drawHud(state, best, objective) {
    const p = state.player;
    ctx.textAlign = 'left';
    // Vital bars, top left.
    bar(16, 16, 220, 16, p.hp / PLAYER.maxHealth, p.hp > 30 ? '#c0392b' : '#e05a4e', 'Health', `${Math.ceil(p.hp)}`);
    bar(16, 36, 220, 16, p.hunger / PLAYER.maxHunger, '#d98a2b', 'Hunger', `${Math.ceil(p.hunger)}`);
    bar(16, 56, 220, 16, p.warmth / PLAYER.maxWarmth, '#3a9ad9', 'Warmth', `${Math.ceil(p.warmth)}`);
    bar(16, 76, 220, 10, p.stamina / PLAYER.maxStamina, '#7ec850', 'Stamina');
    // Day dial, top centre.
    const night = isNight(state);
    const frac = night ? (state.time - DAY_LENGTH) / NIGHT_LENGTH : state.time / DAY_LENGTH;
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.beginPath();
    ctx.arc(VIEW.width / 2, 34, 30, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = '#f2c14e';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(VIEW.width / 2, 34, 30, -Math.PI / 2, -Math.PI / 2 + frac * TAU);
    ctx.stroke();
    // Sun by day, moon by night, drawn — never an emoji.
    if (night) {
      ctx.fillStyle = '#e8ecf5';
      ctx.beginPath();
      ctx.arc(VIEW.width / 2, 34, 11, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#c9cfdd';
      ctx.beginPath();
      ctx.arc(VIEW.width / 2 - 3, 31, 3, 0, TAU);
      ctx.arc(VIEW.width / 2 + 4, 38, 2, 0, TAU);
      ctx.fill();
    } else {
      ctx.fillStyle = '#ffd76a';
      ctx.beginPath();
      ctx.arc(VIEW.width / 2, 34, 11, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = '#ffd76a';
      ctx.lineWidth = 2;
      for (let i = 0; i < 8; i += 1) {
        const a = (i / 8) * TAU;
        ctx.beginPath();
        ctx.moveTo(VIEW.width / 2 + Math.cos(a) * 14, 34 + Math.sin(a) * 14);
        ctx.lineTo(VIEW.width / 2 + Math.cos(a) * 18, 34 + Math.sin(a) * 18);
        ctx.stroke();
      }
    }
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 14px system-ui, sans-serif';
    ctx.fillText(`Day ${state.day} of ${DAYS_TO_WIN} — ${night ? 'Night' : 'Day'}`, VIEW.width / 2, 84);
    // Score, top right.
    ctx.textAlign = 'right';
    ctx.font = 'bold 16px system-ui, sans-serif';
    ctx.fillStyle = '#ffd76a';
    ctx.fillText(`Score ${state.stats.score}`, VIEW.width - 16, 30);
    ctx.fillStyle = '#fff';
    ctx.font = '13px system-ui, sans-serif';
    ctx.fillText(`Best ${best}   ·   Wolves driven off ${state.stats.kills}`, VIEW.width - 16, 50);
    ctx.fillText(`Wolves out: ${state.wolves.length}`, VIEW.width - 16, 68);
    // Objective line.
    ctx.textAlign = 'center';
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.fillStyle = '#ffe9b0';
    ctx.strokeStyle = 'rgba(0,0,0,0.7)';
    ctx.lineWidth = 4;
    ctx.strokeText(objective, VIEW.width / 2, 108);
    ctx.fillText(objective, VIEW.width / 2, 108);
    // Inventory + crafting, bottom.
    const lines = inventoryLines(p.inv);
    const slotW = 86;
    const totalW = lines.length * slotW + 10;
    let x = (VIEW.width - totalW) / 2;
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(x, VIEW.height - 66, totalW, 56);
    ctx.font = 'bold 13px system-ui, sans-serif';
    for (const line of lines) {
      ctx.textAlign = 'center';
      ctx.fillStyle = line.color;
      ctx.fillText('●', x + slotW / 2, VIEW.height - 48);
      ctx.fillStyle = '#fff';
      ctx.fillText(`${line.label} ${line.count}`, x + slotW / 2, VIEW.height - 28);
      x += slotW;
    }
    // Craft bar.
    const recipes = Object.keys(RECIPES);
    const cw = 210;
    const cx0 = (VIEW.width - recipes.length * cw - 10) / 2;
    ctx.font = '12px system-ui, sans-serif';
    recipes.forEach((name, i) => {
      const r = RECIPES[name];
      const afford = (p.inv.wood >= (r.wood || 0)) && (p.inv.stone >= (r.stone || 0)) && (p.inv.herb >= (r.herb || 0));
      const bx = cx0 + i * cw;
      ctx.fillStyle = afford ? 'rgba(20,40,20,0.75)' : 'rgba(0,0,0,0.55)';
      ctx.fillRect(bx, VIEW.height - 116, cw - 6, 44);
      ctx.strokeStyle = afford ? '#7ec850' : '#555';
      ctx.lineWidth = 1;
      ctx.strokeRect(bx, VIEW.height - 116, cw - 6, 44);
      ctx.fillStyle = afford ? '#b8e89a' : '#aaa';
      ctx.textAlign = 'left';
      ctx.fillText(`[${r.key}] ${r.label}`, bx + 8, VIEW.height - 99);
      ctx.fillStyle = '#ddd';
      ctx.fillText(recipeCostText(name), bx + 8, VIEW.height - 83);
    });
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.font = '12px system-ui, sans-serif';
    ctx.fillText('WASD move · mouse aim · click / Space swing · Shift sprint · E eat · C cook at fire · F stoke fire · P pause · M mute', VIEW.width / 2, VIEW.height - 124);
  }

  function panel(title, lines, accent) {
    ctx.fillStyle = 'rgba(10, 14, 24, 0.78)';
    const w = 620;
    const h = 130 + lines.length * 30;
    ctx.fillRect((VIEW.width - w) / 2, (VIEW.height - h) / 2, w, h);
    ctx.strokeStyle = accent || '#f2c14e';
    ctx.lineWidth = 2;
    ctx.strokeRect((VIEW.width - w) / 2, (VIEW.height - h) / 2, w, h);
    ctx.textAlign = 'center';
    ctx.fillStyle = accent || '#f2c14e';
    ctx.font = 'bold 40px Georgia, serif';
    ctx.fillText(title, VIEW.width / 2, (VIEW.height - h) / 2 + 62);
    ctx.fillStyle = '#fff';
    ctx.font = '17px system-ui, sans-serif';
    lines.forEach((line, i) => {
      ctx.fillText(line, VIEW.width / 2, (VIEW.height - h) / 2 + 108 + i * 30);
    });
  }

  let screen = SCREEN_TITLE;

  return {
    draw(state, nextScreen, best, objective, mouse, t) {
      screen = nextScreen;
      const cam = camera(state);
      const night = isNight(state);
      drawGround(state, cam);
      // Y-sorted draw: resources, buildings, wolves, player.
      const drawables = [];
      for (const r of state.resources) if (r.hp > 0 || r.kind === 'bush' || r.kind === 'herb') drawables.push({ y: r.y, fn: () => {
        if (r.kind === 'tree') drawTree(r, cam, t);
        else if (r.kind === 'rock') drawRock(r, cam);
        else if (r.kind === 'bush') drawBush(r, cam);
        else drawHerb(r, cam);
      } });
      for (const b of state.buildings) drawables.push({ y: b.y, fn: () => {
        if (b.kind === 'fire') drawFire(b, cam, t);
        else if (b.kind === 'wall') drawWall(b, cam);
        else drawSnare(b, cam, t);
      } });
      for (const w of state.wolves) drawables.push({ y: w.y, fn: () => drawWolf(w, cam, night) });
      drawables.push({ y: state.player.y, fn: () => drawPlayer(state, cam, t, mouse) });
      drawables.sort((a, b) => a.y - b.y);
      for (const d of drawables) d.fn();
      drawParticles(state, cam);
      drawFloaters(state, cam);
      drawLight(state, cam, t);
      if (state.raining) drawRain();
      // Hurt vignette.
      if (state.player.hurtFlash > 0) {
        ctx.fillStyle = `rgba(200, 30, 20, ${(state.player.hurtFlash * 0.5).toFixed(3)})`;
        ctx.fillRect(0, 0, VIEW.width, VIEW.height);
      }
      if (screen === SCREEN_PLAY || screen === SCREEN_PAUSED) drawHud(state, best, objective);
      if (screen === SCREEN_TITLE) {
        ctx.fillStyle = 'rgba(8, 12, 24, 0.45)';
        ctx.fillRect(0, 0, VIEW.width, VIEW.height);
        panel('EMBERFALL VALE', [
          'A lone forager. A cold valley. Five nights of wolves.',
          'Chop wood, gather berries, build a campfire — and hold the light.',
          'Survive to the dawn of Day 6.',
          '',
          'WASD move · mouse aim · click / Space swing · Shift sprint',
          '1 torch · 2 campfire · 3 wall · 4 snare · E eat · C cook · F stoke fire',
          '',
          'Press Space or click to begin',
        ], '#f2c14e');
      } else if (screen === SCREEN_PAUSED) {
        ctx.fillStyle = 'rgba(8, 12, 24, 0.55)';
        ctx.fillRect(0, 0, VIEW.width, VIEW.height);
        panel('PAUSED', ['The valley waits. Press P or Space to carry on.'], '#c9d4e8');
      }
    },
    drawEnd(state, won, best, score) {
      const cam = camera(state);
      drawGround(state, cam);
      drawLight(state, cam, 0);
      ctx.fillStyle = 'rgba(8, 12, 24, 0.6)';
      ctx.fillRect(0, 0, VIEW.width, VIEW.height);
      if (won) {
        panel('DAWN OF DAY 6', [
          'You survived Emberfall Vale. The wolves howl at an empty camp —',
          'you are already gone, warm, fed, and alive.',
          `Score ${score}   ·   Best ${Math.max(best, score)}`,
          `Days survived ${state.stats.days}   ·   Wolves driven off ${state.stats.kills}`,
          `Gathered ${state.stats.gathered}   ·   Built ${state.stats.crafted}`,
          '',
          'Press Space or click to play again',
        ], '#7ec850');
      } else {
        panel('THE VALE CLAIMS YOU', [
          `You fell on Day ${state.day}, ${isNight(state) ? 'in the dark' : 'in daylight'}.`,
          `Score ${score}   ·   Best ${Math.max(best, score)}`,
          `Days survived ${state.stats.days}   ·   Wolves driven off ${state.stats.kills}`,
          `Gathered ${state.stats.gathered}   ·   Built ${state.stats.crafted}`,
          '',
          'Press Space or click to try again',
        ], '#e05a4e');
      }
    },
  };
}
