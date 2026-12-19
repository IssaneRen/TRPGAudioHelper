// One audio graph per scene. All sources, including delayed notes, leave with it.
const AudioEngine = window.AudioContext || window.webkitAudioContext;
const preference = 'story-house.sound';
let enabled = false;
try { enabled = !!AudioEngine && localStorage.getItem(preference) === 'on'; } catch {}
let context, noise, mix;
let story = '', scene = '';

function source(hz, textured = false) {
  if (!textured) {
    const osc = context.createOscillator();
    osc.frequency.value = hz;
    return {node:osc, out:osc};
  }
  if (!noise) {
    const rate = context.sampleRate;
    noise = context.createBuffer(2, rate, rate);
    for (let i = 0; i < 2; i++) {
      const data = noise.getChannelData(i);
      for (let j = 0; j < data.length; j++) data[j] = Math.random() * 2 - 1;
    }
  }
  const node = context.createBufferSource();
  node.buffer = noise;
  node.loop = true;
  const band = context.createBiquadFilter();
  band.type = 'bandpass';
  band.frequency.value = hz;
  node.connect(band);
  return {node, out:band};
}

function start(node, at) {
  const voices = mix.voices;
  voices.add(node);
  node.onended = () => voices.delete(node);
  if (node.buffer) node.start(at, Math.random() * node.buffer.duration);
  else node.start(at);
}

// A quick attack and a longer ring, or a filtered rustle with the same envelope.
function note(hz, peak, attack, length, delay = 0, textured = false) {
  const {node, out} = source(hz, textured);
  const at = context.currentTime + delay;
  const level = context.createGain();
  level.gain.setValueAtTime(0, at);
  level.gain.linearRampToValueAtTime(peak, at + attack);
  level.gain.exponentialRampToValueAtTime(0.00005, at + length);
  out.connect(level).connect(mix.bus);
  start(node, at);
  node.stop(at + length);
}

function fadeOut(seconds) {
  if (!mix) return;
  const now = context.currentTime;
  if (seconds) mix.bus.gain.setTargetAtTime(0, now, seconds / 6);
  else mix.bus.disconnect();
  for (const node of mix.voices) node.stop(now + seconds);
  mix = null;
}

function enter(cue) {
  fadeOut(0.8);
  const bus = context.createGain();
  bus.connect(context.destination);
  mix = {bus, voices:new Set(), last:new Map()};
  if (!cue || story !== 'ferry-clock') return;
  if (['pier', 'crossing', 'landing'].includes(scene)) {
    // Two close reeds and a faint overtone give the distant whistle its beat.
    note(146.83, 0.021, 0.55, 3.9, 0.4);
    note(147.5, 0.013, 0.48, 3.5, 0.4);
    note(293.66, 0.006, 0.5, 3.2, 0.42);
  } else if (scene === 'clock') {
    note(587.33, 0.026, 0.012, 2.9, 0.5);
    note(1388, 0.009, 0.008, 1.1, 0.5);
  }
}

function unlock() {
  if (!enabled || document.hidden) return enabled;
  try {
    context ??= new AudioEngine();
    if (context.state !== 'running') context.resume().catch(() => {});
    if (!mix) enter(true);
  } catch { enabled = false; }
  return enabled;
}

export const sound = {
  get enabled() { return enabled; },
  unlock,
  toggle() {
    enabled = !!AudioEngine && !enabled;
    if (enabled) unlock();
    else if (context) {
      fadeOut(0.12);
      const retired = context;
      context = noise = null;
      setTimeout(() => retired.close().catch(() => {}), 150);
    }
    try { localStorage.setItem(preference, enabled ? 'on' : 'off'); } catch {}
    return enabled;
  },
  scene(storyId, sceneId) {
    if (story === storyId && scene === sceneId) return;
    story = storyId;
    scene = sceneId;
    if (mix) enter(true);
  },
  effect(name) {
    if (!mix || document.hidden) return;
    const now = context.currentTime;
    if (now - (mix.last.get(name) ?? -1) < 0.35) return;
    mix.last.set(name, now);
    if (name === 'turn') {
      note(950, 0.065, 0.045, 0.29, 0, true);
      note(3100, 0.032, 0.033, 0.23, 0.06, true);
    } else if (name === 'clue') {
      note(131, 0.075, 0.005, 0.2);
      note(650, 0.15, 0.003, 0.11, 0, true);
      note(880, 0.024, 0.012, 0.73, 0.08);
    } else if (name === 'win' || name === 'lose') {
      const phrase = name === 'win' ? [440, 587.33, 739.99, 880] : [440, 349.23, 293.66];
      phrase.forEach((hz, i) => note(hz, 0.032, 0.035, 2.4, 0.35 + i * 0.28));
    }
  }
};

document.addEventListener('visibilitychange', () => {
  if (!context) return;
  if (document.hidden) {
    fadeOut(0);
    context.suspend().catch(() => {});
  } else {
    context.resume().catch(() => {});
    if (!mix) enter(false);
  }
});
