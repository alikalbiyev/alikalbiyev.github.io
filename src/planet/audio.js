import { Vector3 } from 'three';
import musicUrl from '../assets/audio/willow-and-paper.mp3';
import villageUrl from '../assets/audio/village-sounds.mp3';
import { bridgeDeckHeight, isNearPath, pond, river } from './environment/landscape.js';

const preferenceKey = 'alis-world-sound';
const musicRegion = [0.5, 41.76];
const spriteDelay = 0.035;
const windRegion = [0.4, 8];
const waterRegion = [9.2, 8];
const waterRange = 0.29;
const waterSources = [{ up: pond.up, width: pond.radius }, ...river].map(({ up, width }) => ({
  up, width, audibleDot: Math.cos(width + waterRange) - 1e-12,
}));
const birdCalls = [[17.85, 0.94], [19, 1.01], [20.45, 0.68]];
const steps = { grass: [21.45, 0.115], dirt: [21.68, 0.118], wood: [21.91, 0.124] };

function soundEnabled() {
  try {
    return localStorage.getItem(preferenceKey) !== 'off';
  } catch {
    return true;
  }
}

function paperSound(context, duration, turn) {
  const buffer = context.createBuffer(1, Math.ceil(duration * context.sampleRate), context.sampleRate);
  const samples = buffer.getChannelData(0);
  let softened = 0;
  for (let i = 0; i < samples.length; i++) {
    const progress = i / samples.length;
    const noise = Math.random() * 2 - 1;
    softened += (noise - softened) * 0.19;
    const envelope = turn
      ? Math.sin(Math.PI * progress) ** 1.7 * (0.72 + 0.28 * Math.sin(progress * 29))
      : Math.min(progress * 16, 1) * (1 - progress) ** 3;
    samples[i] = (softened * 0.56 + (noise - softened) * 0.24) * envelope;
  }
  return buffer;
}

export function createWorldAudio(button) {
  const AudioContext = window.AudioContext ?? window.webkitAudioContext;
  const positionUp = new Vector3();
  const voices = new Set();
  let enabled = soundEnabled();
  let exploring = false;
  let pagePresent = true;
  let context, master, beds, clickBuffer, turnBuffer;
  let music, village, musicLoop, windLoop, waterLoop, footstep;
  let requestedAssets = false;
  let birdTimer, pauseTimer, lastWaterSample = -Infinity;
  let waterLevel = 0;
  let firstBird = true;

  function wantsSound() {
    return exploring && enabled && pagePresent && !document.hidden;
  }

  function audible() {
    return wantsSound() && context?.state === 'running';
  }

  function showPreference() {
    button.setAttribute('aria-pressed', String(enabled));
    button.title = enabled ? 'Mute sound' : 'Enable sound';
  }

  function play(buffer, [offset, length], volume, { delay = 0, rate = 1, output = master } = {}) {
    if (!buffer) return null;
    const source = context.createBufferSource();
    const gain = context.createGain();
    source.buffer = buffer;
    source.playbackRate.value = rate;
    gain.gain.value = volume;
    source.connect(gain).connect(output);
    trackVoice(source, gain);
    source.start(context.currentTime + delay, offset, length);
    return source;
  }

  function trackVoice(source, gain) {
    voices.add(source);
    source.onended = () => {
      voices.delete(source);
      source.disconnect();
      gain.disconnect();
      if (source === footstep) footstep = null;
    };
  }

  function loop(buffer, [start, length], level) {
    const source = context.createBufferSource();
    const gain = context.createGain();
    source.buffer = buffer;
    source.loop = true;
    source.loopStart = start;
    source.loopEnd = start + length;
    gain.gain.value = level;
    source.connect(gain).connect(beds);
    source.start(0, start);
    return gain;
  }

  function sprite([start, length]) {
    return [start + spriteDelay, length];
  }

  function scheduleBird() {
    if (birdTimer || !village || !audible()) return;
    const delay = firstBird ? 2400 + Math.random() * 1800 : 6800 + Math.random() * 6800;
    birdTimer = setTimeout(() => {
      birdTimer = undefined;
      if (!audible()) return;
      firstBird = false;
      const call = birdCalls[Math.floor(Math.random() * birdCalls.length)];
      play(village, sprite(call), 0.115, { rate: 0.94 + Math.random() * 0.13, output: beds });
      scheduleBird();
    }, delay);
  }

  function beginBeds() {
    if (!audible()) return;
    if (music && !musicLoop) musicLoop = loop(music, musicRegion, 0.22);
    if (village && !windLoop) {
      windLoop = loop(village, sprite(windRegion), 0.17);
      waterLoop = loop(village, sprite(waterRegion), waterLevel);
    }
    scheduleBird();
  }

  async function load(url) {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`Audio request failed with status ${response.status}`);
    return context.decodeAudioData(await response.arrayBuffer());
  }

  function startLoading() {
    if (requestedAssets) return;
    requestedAssets = true;
    load(musicUrl).then(buffer => { music = buffer; beginBeds(); }).catch(() => {});
    load(villageUrl).then(buffer => { village = buffer; beginBeds(); }).catch(() => {});
  }

  function quiet() {
    clearTimeout(birdTimer);
    birdTimer = undefined;
    if (!context) return;
    master.gain.setValueAtTime(0, context.currentTime);
    for (const voice of voices) voice.stop();
    context.suspend().catch(() => {});
  }

  function sync() {
    clearTimeout(pauseTimer);
    if (!context) return Promise.resolve(false);
    if (!wantsSound()) {
      quiet();
      return Promise.resolve(false);
    }
    return context.resume().then(() => {
      if (!audible()) return false;
      master.gain.setValueAtTime(0.78, context.currentTime);
      startLoading();
      beginBeds();
      return true;
    }).catch(() => false);
  }

  function unlock() {
    if (!AudioContext || !wantsSound()) return Promise.resolve(false);
    if (!context) {
      try {
        context = new AudioContext();
        master = context.createGain();
        beds = context.createGain();
        beds.connect(master).connect(context.destination);
      } catch {
        return Promise.resolve(false);
      }
    }
    return sync();
  }

  function click() {
    if (!audible()) return;
    clickBuffer ??= paperSound(context, 0.064, false);
    play(clickBuffer, [0, clickBuffer.duration], 0.26, { rate: 0.95 + Math.random() * 0.10 });
  }

  function pageTurn(delay = 0) {
    if (!audible()) return;
    turnBuffer ??= paperSound(context, 0.29, true);
    play(turnBuffer, [0, turnBuffer.duration], 0.22, { delay });
  }

  function chime() {
    const time = context.currentTime;
    for (const [frequency, delay, volume] of [[587.33, 0, 0.063], [880, 0.053, 0.048], [1174.66, 0.105, 0.030]]) {
      const start = time + delay;
      const tone = context.createOscillator();
      const gain = context.createGain();
      tone.type = 'sine';
      tone.frequency.value = frequency;
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(volume, start + 0.022);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.30);
      tone.connect(gain).connect(master);
      trackVoice(tone, gain);
      tone.start(start);
      tone.stop(start + 0.31);
    }
  }

  function setExploring(active, withClick = false) {
    clearTimeout(pauseTimer);
    const playExit = !active && withClick && audible();
    if (playExit) click();
    exploring = active;
    button.hidden = !active || !AudioContext;
    if (beds) {
      beds.gain.cancelScheduledValues(context.currentTime);
      beds.gain.setValueAtTime(active ? 1 : 0, context.currentTime);
    }
    if (playExit) {
      stopFootsteps();
      pauseTimer = setTimeout(sync, 80);
    } else {
      sync();
    }
  }

  function updatePosition(position, force = false) {
    if (!force && (!audible() || context.currentTime - lastWaterSample < 0.2)) return;
    if (context) lastWaterSample = context.currentTime;
    positionUp.copy(position).normalize();
    let distance = waterRange;
    for (const { up, width, audibleDot } of waterSources) {
      if (positionUp.dot(up) < audibleDot) continue;
      distance = Math.min(distance, positionUp.angleTo(up) - width);
      if (distance <= 0) break;
    }
    const proximity = 1 - Math.max(0, distance) / waterRange;
    waterLevel = 0.32 * proximity ** 2;
    waterLoop?.gain.setTargetAtTime(waterLevel, context.currentTime, 0.15);
  }

  function stopFootsteps() {
    footstep?.stop();
    footstep = null;
  }

  function footfall(direction) {
    if (!village || !audible()) return;
    const surface = bridgeDeckHeight(direction) ? 'wood' : isNearPath(direction) ? 'dirt' : 'grass';
    stopFootsteps();
    footstep = play(village, sprite(steps[surface]), 0.26 + Math.random() * 0.055,
      { rate: 0.92 + Math.random() * 0.16 });
  }

  function enterBuilding(reducedMotion) {
    function playEntry() {
      if (!audible()) return;
      chime();
      pageTurn(reducedMotion ? 0 : 0.15);
      beds.gain.setTargetAtTime(0, context.currentTime, 0.085);
    }
    if (audible()) playEntry();
    else unlock().then(playEntry);
  }

  button.addEventListener('click', () => {
    enabled = !enabled;
    try { localStorage.setItem(preferenceKey, enabled ? 'on' : 'off'); } catch { /* Keep the in-memory preference. */ }
    showPreference();
    if (enabled) unlock().then(click);
    else sync();
  });
  document.addEventListener('visibilitychange', sync);
  window.addEventListener('pagehide', () => { pagePresent = false; sync(); });
  window.addEventListener('pageshow', () => { pagePresent = true; sync(); });
  window.addEventListener('storage', event => {
    if (event.key !== preferenceKey) return;
    enabled = soundEnabled();
    showPreference();
    sync();
  });
  showPreference();

  return {
    setExploring, updatePosition, footfall, stopFootsteps, enterBuilding,
    start: () => unlock().then(click),
    gesture: () => { if (!audible()) unlock(); },
    navigate: () => { click(); pageTurn(); },
  };
}
