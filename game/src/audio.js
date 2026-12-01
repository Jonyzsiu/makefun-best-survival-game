// All sound is synthesized with the Web Audio API — no audio files, no
// network. The context is created lazily on the first user gesture.
export function createAudio() {
  let ctx = null;
  let master = null;
  let muted = false;

  function ensure() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      return ctx;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.4;
      master.connect(ctx.destination);
    } catch {
      ctx = null;
    }
    return ctx;
  }

  function tone(freq, dur, type, vol, slideTo) {
    const c = ensure();
    if (!c || muted) return;
    const osc = c.createOscillator();
    const gain = c.createGain();
    const now = c.currentTime;
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(1, slideTo), now + dur);
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(gain);
    gain.connect(master);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  function noise(dur, vol, filterFreq) {
    const c = ensure();
    if (!c || muted) return;
    const len = Math.max(1, Math.floor(c.sampleRate * dur));
    const buffer = c.createBuffer(1, len, c.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = c.createBufferSource();
    src.buffer = buffer;
    const filter = c.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = filterFreq;
    const gain = c.createGain();
    gain.gain.value = vol;
    src.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    src.start();
  }

  return {
    unlock() {
      ensure();
    },
    toggleMute() {
      muted = !muted;
      return muted;
    },
    isMuted() {
      return muted;
    },
    chop() {
      noise(0.09, 0.5, 900);
      tone(140, 0.08, 'triangle', 0.25, 70);
    },
    treeFall() {
      noise(0.35, 0.4, 500);
      tone(90, 0.3, 'sine', 0.3, 45);
    },
    pickup() {
      tone(660, 0.09, 'sine', 0.22, 990);
    },
    craft() {
      tone(523, 0.1, 'triangle', 0.25);
      setTimeout(() => tone(784, 0.14, 'triangle', 0.25), 90);
    },
    denied() {
      tone(180, 0.14, 'square', 0.12, 120);
    },
    swing() {
      noise(0.12, 0.22, 2400);
    },
    hitFlesh() {
      noise(0.1, 0.4, 700);
      tone(220, 0.1, 'sawtooth', 0.15, 110);
    },
    hurt() {
      tone(160, 0.25, 'sawtooth', 0.3, 60);
      noise(0.15, 0.3, 400);
    },
    wolfDie() {
      tone(300, 0.4, 'sawtooth', 0.2, 70);
    },
    howl() {
      tone(420, 0.9, 'sine', 0.12, 640);
      setTimeout(() => tone(520, 0.7, 'sine', 0.09, 700), 250);
    },
    eat() {
      tone(300, 0.08, 'sine', 0.2, 420);
      setTimeout(() => tone(340, 0.08, 'sine', 0.18, 460), 110);
    },
    snare() {
      tone(900, 0.06, 'square', 0.2, 300);
      noise(0.12, 0.35, 1200);
    },
    fireLit() {
      noise(0.4, 0.3, 800);
      tone(196, 0.3, 'triangle', 0.15, 294);
    },
    dawn() {
      [523, 659, 784].forEach((f, i) => setTimeout(() => tone(f, 0.35, 'sine', 0.16), i * 130));
    },
    win() {
      [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone(f, 0.4, 'triangle', 0.2), i * 160));
    },
    lose() {
      [392, 330, 262, 196].forEach((f, i) => setTimeout(() => tone(f, 0.5, 'triangle', 0.18), i * 200));
    },
    crackle() {
      noise(0.05, 0.12, 3000);
    },
  };
}
