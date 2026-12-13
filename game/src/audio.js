// Synthesized sound: sea wind, steel, bowstrings, storm and tide.
// No audio files — every effect is built from oscillators and filtered noise.

let ctx = null;
let muted = false;
let ambience = null;

export function setMuted(value) { muted = value; if (muted && ambience) ambience.gain.value = 0; }
export function isMuted() { return muted; }

function ensure() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return ctx; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  return ctx;
}

function tone(freq, dur, type, vol, slideTo, delay) {
  if (muted || !ensure()) return;
  const t = ctx.currentTime + (delay || 0);
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type || 'sine';
  osc.frequency.setValueAtTime(freq, t);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t + dur);
  gain.gain.setValueAtTime(0, t);
  gain.gain.linearRampToValueAtTime(vol || 0.12, t + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(gain).connect(ctx.destination);
  osc.start(t); osc.stop(t + dur + 0.05);
}

function noise(dur, vol, filterFreq, delay, type) {
  if (muted || !ensure()) return;
  const t = ctx.currentTime + (delay || 0);
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource(); src.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = type || 'bandpass'; filter.frequency.value = filterFreq || 900; filter.Q.value = 0.8;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(vol || 0.1, t);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(filter).connect(gain).connect(ctx.destination);
  src.start(t);
}

export function startAmbience() {
  if (!ensure() || ambience) return;
  const len = ctx.sampleRate * 3;
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let last = 0;
  for (let i = 0; i < len; i++) {
    const white = Math.random() * 2 - 1;
    last = (last + 0.02 * white) / 1.02;
    data[i] = last * 3.2;
  }
  const src = ctx.createBufferSource(); src.buffer = buffer; src.loop = true;
  const filter = ctx.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = 420;
  const gain = ctx.createGain(); gain.gain.value = muted ? 0 : 0.035;
  const lfo = ctx.createOscillator(); lfo.frequency.value = 0.09;
  const lfoGain = ctx.createGain(); lfoGain.gain.value = 0.018;
  lfo.connect(lfoGain).connect(gain.gain);
  src.connect(filter).connect(gain).connect(ctx.destination);
  src.start(); lfo.start();
  ambience = gain;
}

export const sfx = {
  select() { tone(660, 0.07, 'triangle', 0.05); },
  move() { noise(0.16, 0.05, 500); tone(180, 0.12, 'sine', 0.03, 120); },
  sword() { noise(0.14, 0.14, 2600); tone(1180, 0.16, 'square', 0.035, 420); },
  bow() { noise(0.1, 0.09, 1800); tone(320, 0.18, 'triangle', 0.05, 90); },
  magic() { tone(880, 0.3, 'sawtooth', 0.045, 1760); tone(1320, 0.34, 'sine', 0.05, 660, 0.05); },
  thunder() { noise(0.4, 0.16, 240, 0, 'lowpass'); tone(70, 0.42, 'sine', 0.14, 38); },
  heal() { [523, 659, 784].forEach((f, i) => tone(f, 0.28, 'sine', 0.06, null, i * 0.09)); },
  hit() { noise(0.12, 0.13, 700); tone(140, 0.14, 'triangle', 0.1, 70); },
  crit() { noise(0.2, 0.18, 1200); tone(1560, 0.24, 'square', 0.05, 520); tone(90, 0.3, 'sine', 0.16, 45); },
  miss() { noise(0.14, 0.06, 2400); },
  death() { tone(392, 0.5, 'triangle', 0.09, 98); noise(0.35, 0.07, 380); },
  shield() { tone(1046, 0.2, 'sine', 0.05); tone(1568, 0.26, 'sine', 0.04, null, 0.06); },
  turn() { tone(494, 0.12, 'triangle', 0.05); tone(740, 0.16, 'triangle', 0.05, null, 0.09); },
  enemyTurn() { tone(330, 0.14, 'triangle', 0.05); tone(262, 0.18, 'triangle', 0.05, null, 0.1); },
  victory() { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.5, 'triangle', 0.08, null, i * 0.14)); },
  defeat() { [392, 330, 262, 196].forEach((f, i) => tone(f, 0.6, 'triangle', 0.08, null, i * 0.18)); },
  deny() { tone(196, 0.14, 'square', 0.045); },
};
