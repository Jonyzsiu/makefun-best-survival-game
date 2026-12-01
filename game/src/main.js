// Boot and the one loop: input is read every frame, the world advances in
// fixed 1/60 s steps, and the renderer paints what is there. The game moves
// between five screens: title, play, paused, game over and victory.
//
// ?seed=N fixes the valley. ?shot=start|day|night|end (with &seed=N) stages
// that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createGame, currentObjective, finalScore, stepWorld, EVENT_CHOP, EVENT_CRAFT, EVENT_DENIED, EVENT_DAWN, EVENT_EAT, EVENT_FIRE, EVENT_GATHER, EVENT_HIT, EVENT_HOWL, EVENT_NIGHT, EVENT_OVER, EVENT_SNARE, EVENT_WIN, EVENT_WOLF_DIE } from './world.js';
import { ACTION_CONFIRM, ACTION_COOK, ACTION_EAT, ACTION_MUTE, ACTION_PAUSE, ACTION_STOKE, createInput } from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './render.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall is dropped. */
const MAX_FRAME = 0.25;
const CYCLE = 155; // day + night, seconds (title-screen idle clock only)

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const game = createGame(seed);
const renderer = createRenderer(canvas);
const audio = createAudio();
// Debug handle for play-testing (read-only state inspection).
window.__emberfall = game;

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, game);
  const state = game.state;
  let painted = 0;
  function paint() {
    if (scene.screen === SCREEN_WIN || scene.screen === SCREEN_OVER) {
      renderer.drawEnd(state, scene.won === true, scene.best, scene.score ?? finalScore(state));
    } else {
      renderer.draw(state, scene.screen, scene.best, currentObjective(state), null, 0);
    }
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let elapsed = 0;
  // One-shot actions, read once per frame and handed to the next fixed step.
  let pendingActions = 0;

  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    game.reset();
    accumulator = 0;
    screen = SCREEN_PLAY;
    audio.unlock();
    announce('Playing. Survive to the dawn of day 6.');
  }

  function endGame(won) {
    const state = game.state;
    const score = finalScore(state);
    screen = won ? SCREEN_WIN : SCREEN_OVER;
    if (score > best) {
      best = score;
      saveBest(best);
    }
    if (won) audio.win();
    else audio.lose();
    announce(won ? `You survived! Score ${score}.` : `Game over. Score ${score}. Best ${best}.`);
  }

  function playEvents(events) {
    if (events & EVENT_CHOP) audio.chop();
    if (events & EVENT_GATHER) audio.pickup();
    if (events & EVENT_CRAFT) audio.craft();
    if (events & EVENT_DENIED) audio.denied();
    if (events & EVENT_EAT) audio.eat();
    if (events & EVENT_FIRE) audio.fireLit();
    if (events & EVENT_HIT) audio.hurt();
    if (events & EVENT_HOWL) audio.howl();
    if (events & EVENT_NIGHT) announce('Night falls. The wolves are out — stay by the fire.');
    if (events & EVENT_DAWN) audio.dawn();
    if (events & EVENT_SNARE) audio.snare();
    if (events & EVENT_WOLF_DIE) audio.wolfDie();
  }

  function handleScreenActions() {
    if (pendingActions & ACTION_MUTE) {
      announce(audio.toggleMute() ? 'Muted.' : 'Sound on.');
    }
    if (pendingActions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER || screen === SCREEN_WIN)) {
      startGame();
    } else if (pendingActions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (pendingActions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
    // Only the screen-level bits are consumed here; EAT / COOK / STOKE
    // stay pending for the next fixed step to pick up.
    pendingActions &= ~(ACTION_CONFIRM | ACTION_PAUSE | ACTION_MUTE);
  }

  function step() {
    const state = game.state;
    if (screen === SCREEN_TITLE) {
      // The valley idles behind the title: only its clock drifts.
      state.time += STEP;
      if (state.time >= CYCLE) state.time = 0;
      return;
    }
    const mouse = input.mouse();
    const rect = canvas.getBoundingClientRect();
    const camX = Math.max(0, Math.min(state.player.x - canvas.width / 2, 2600 - canvas.width));
    const camY = Math.max(0, Math.min(state.player.y - canvas.height / 2, 1900 - canvas.height));
    const move = input.moveVector();
    const actions = pendingActions;
    pendingActions = 0;
    const events = stepWorld(state, STEP, {
      mx: move.x,
      my: move.y,
      sprint: input.isSprinting(),
      swing: input.takeSwing(),
      aimX: camX + (mouse.x * canvas.width) / rect.width,
      aimY: camY + (mouse.y * canvas.height) / rect.height,
      crafts: input.takeCrafts(),
      eat: Boolean(actions & ACTION_EAT),
      cook: Boolean(actions & ACTION_COOK),
      stoke: Boolean(actions & ACTION_STOKE),
    });
    playEvents(events);
    if (events & EVENT_OVER) endGame(false);
    else if (events & EVENT_WIN) endGame(true);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    elapsed += dt;
    pendingActions |= input.takeActions();
    handleScreenActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      accumulator += dt;
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    const state = game.state;
    if (screen === SCREEN_OVER || screen === SCREEN_WIN) {
      renderer.drawEnd(state, screen === SCREEN_WIN, best, finalScore(state));
    } else {
      renderer.draw(state, screen, best, currentObjective(state), input.mouse(), elapsed);
    }
  }

  // Leaving the tab pauses a running game rather than letting wolves hunt unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Emberfall Vale. Press Space or click to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
