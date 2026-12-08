// ============================================
// Pocket Beats — a tiny drum machine
// All sounds are generated with the Web Audio API.
// ============================================

const STEPS = 16;

// The instruments, top to bottom. Change names or colors here!
const TRACKS = [
  { id: 'kick',    name: 'Kick',     color: '#ff372cff' },
  { id: 'snare',   name: 'Snare',    color: '#ffa13cff' },
  { id: 'clap',    name: 'Clap',     color: '#faff5cff' },
  { id: 'hat',     name: 'Hi-Hat',   color: '#14ddd6ff' },
  { id: 'openhat', name: 'Open Hat', color: '#7ab01dff' },
  { id: 'tom',     name: 'Tom',      color: '#a70975ff' },
];

// pattern[trackIndex][step] = true / false
let pattern = TRACKS.map(() => Array(STEPS).fill(false));
// muted[trackIndex] = true means that instrument is silent
let muted = TRACKS.map(() => false);

// ---------- Audio setup ----------
let audio = null;
let noiseBuffer = null;

function initAudio() {
  if (audio) return;
  audio = new (window.AudioContext || window.webkitAudioContext)();
  // one second of white noise, reused by snare / clap / hats
  noiseBuffer = audio.createBuffer(1, audio.sampleRate, audio.sampleRate);
  const data = noiseBuffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
}

function noise(time, filterType, freq, length, volume) {
  const src = audio.createBufferSource();
  src.buffer = noiseBuffer;
  const filter = audio.createBiquadFilter();
  filter.type = filterType;
  filter.frequency.value = freq;
  const gain = audio.createGain();
  gain.gain.setValueAtTime(volume, time);
  gain.gain.exponentialRampToValueAtTime(0.001, time + length);
  src.connect(filter).connect(gain).connect(audio.destination);
  src.start(time);
  src.stop(time + length);
}

function tone(time, type, startFreq, endFreq, length, volume) {
  const osc = audio.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(startFreq, time);
  osc.frequency.exponentialRampToValueAtTime(endFreq, time + length);
  const gain = audio.createGain();
  gain.gain.setValueAtTime(volume, time);
  gain.gain.exponentialRampToValueAtTime(0.001, time + length);
  osc.connect(gain).connect(audio.destination);
  osc.start(time);
  osc.stop(time + length);
}

const SOUNDS = {
  kick:    t => tone(t, 'sine', 160, 40, 0.45, 1),
  snare:   t => { noise(t, 'highpass', 1200, 0.2, 0.6); tone(t, 'triangle', 220, 120, 0.1, 0.4); },
  clap:    t => { for (let i = 0; i < 3; i++) noise(t + i * 0.012, 'bandpass', 1400, 0.12, 0.8); },
  hat:     t => noise(t, 'highpass', 7500, 0.05, 0.35),
  openhat: t => noise(t, 'highpass', 7000, 0.35, 0.3),
  tom:     t => tone(t, 'sine', 220, 90, 0.3, 0.8),
};

// ---------- Build the grid ----------
const grid = document.getElementById('grid');
const pads = [];  // pads[trackIndex][step] = button element

TRACKS.forEach((track, t) => {
  const row = document.createElement('div');
  row.className = 'row';
  row.style.setProperty('--row-color', track.color);

  const name = document.createElement('button');
  name.className = 'row-name';
  name.textContent = track.name;
  name.addEventListener('click', () => { initAudio(); SOUNDS[track.id](audio.currentTime); });
  row.appendChild(name);

    const muteBtn = document.createElement('button');
  muteBtn.className = 'mute-btn';
  muteBtn.textContent = 'M';
  muteBtn.addEventListener('click', () => {
    muted[t] = !muted[t];
    muteBtn.classList.toggle('active', muted[t]);
    row.classList.toggle('muted', muted[t]);
  });
  row.appendChild(muteBtn);

  pads[t] = [];
  for (let s = 0; s < STEPS; s++) {
    const pad = document.createElement('button');
    pad.className = 'pad' + (s % 4 === 0 ? ' beat-start' : '');
    pad.setAttribute('aria-label', `${track.name} step ${s + 1}`);
    pad.addEventListener('click', () => {
      pattern[t][s] = !pattern[t][s];
      renderPads();
    });
    row.appendChild(pad);
    pads[t][s] = pad;
  }
  grid.appendChild(row);
});

function renderPads() {
  TRACKS.forEach((_, t) => {
    for (let s = 0; s < STEPS; s++) {
      pads[t][s].classList.toggle('on', pattern[t][s]);
    }
  });
}

// ---------- Sequencer (look-ahead scheduler) ----------
let bpm = 100;
let isPlaying = false;
let currentStep = 0;
let nextStepTime = 0;
let timerId = null;
const stepQueue = [];   // steps waiting to be shown on screen

function scheduler() {
  // schedule every step that falls in the next 0.1 seconds
  while (nextStepTime < audio.currentTime + 0.1) {
    TRACKS.forEach((track, t) => {
      if (pattern[t][currentStep] && !muted[t]) SOUNDS[track.id](nextStepTime);
    });
    stepQueue.push({ step: currentStep, time: nextStepTime });
    nextStepTime += 60 / bpm / 4;          // one step = a 16th note
    currentStep = (currentStep + 1) % STEPS;
  }
}

let shownStep = -1;
function drawPlayhead() {
  while (stepQueue.length && stepQueue[0].time <= audio.currentTime) {
    shownStep = stepQueue.shift().step;
  }
  TRACKS.forEach((_, t) => {
    for (let s = 0; s < STEPS; s++) pads[t][s].classList.toggle('current', s === shownStep && isPlaying);
  });
  if (isPlaying) requestAnimationFrame(drawPlayhead);
}

const playBtn = document.getElementById('play');

function togglePlay() {
  initAudio();
  audio.resume();
  isPlaying = !isPlaying;
  if (isPlaying) {
    currentStep = 0;
    nextStepTime = audio.currentTime + 0.05;
    stepQueue.length = 0;
    timerId = setInterval(scheduler, 25);
    requestAnimationFrame(drawPlayhead);
    playBtn.textContent = '■';
    playBtn.classList.add('playing');
  } else {
    clearInterval(timerId);
    shownStep = -1;
    drawPlayhead();
    playBtn.textContent = '▶';
    playBtn.classList.remove('playing');
  }
}

playBtn.addEventListener('click', togglePlay);
document.addEventListener('keydown', e => {
  if (e.code === 'Space' && e.target.tagName !== 'INPUT') {
    e.preventDefault();
    togglePlay();
  }
});

// ---------- Tempo ----------
const bpmInput = document.getElementById('bpm');
const bpmValue = document.getElementById('bpm-value');
bpmInput.addEventListener('input', () => {
  bpm = parseInt(bpmInput.value, 10);
  bpmValue.textContent = bpm;
});

function setBpm(value) {
  bpm = value;
  bpmInput.value = value;
  bpmValue.textContent = value;
}

// ---------- Presets ----------
// Each string is 16 steps: x = hit, . = silence
const PRESETS = {
  boombap: {
    bpm: 90,
    kick:    'x......x..x.....',
    snare:   '....x.......x...',
    clap:    '................',
    hat:     'x.x.x.x.x.x.x.x.',
    openhat: '..............x.',
    tom:     '................',
  },
  house: {
    bpm: 124,
    kick:    'x...x...x...x...',
    snare:   '................',
    clap:    '....x.......x...',
    hat:     'x.x.x.x.x.x.x.x.',
    openhat: '..x...x...x...x.',
    tom:     '................',
  },
  trap: {
    bpm: 140,
    kick:    'x.....x....x....',
    snare:   '........x.......',
    clap:    '........x.......',
    hat:     'xxxxxxxxx.xxxxxx',
    openhat: '................',
    tom:     '.............xxx',
  },
  YigitsBeat: {
  bpm: 140,
  kick:    'x......x..x.....',
  snare:   '........x.......',
  clap:    '........x.......',
  hat:     'x.x.x.xxx.x.xxxx',
  openhat: '...........x....',
  tom:     '..............x.',
},
};

function loadPreset(name) {
  const p = PRESETS[name];
  pattern = TRACKS.map(track => [...p[track.id]].map(c => c === 'x'));
  setBpm(p.bpm);
  renderPads();
}

document.querySelectorAll('[data-preset]').forEach(btn => {
  btn.addEventListener('click', () => loadPreset(btn.dataset.preset));
});

document.getElementById('clear').addEventListener('click', () => {
  pattern = TRACKS.map(() => Array(STEPS).fill(false));
  renderPads();
});

// how likely each instrument is to hit on a random beat
const RANDOM_CHANCE = { kick: 0.25, snare: 0.12, clap: 0.08, hat: 0.55, openhat: 0.1, tom: 0.08 };
document.getElementById('random').addEventListener('click', () => {
  pattern = TRACKS.map(track =>
    Array.from({ length: STEPS }, () => Math.random() < RANDOM_CHANCE[track.id])
  );
  pattern[0][0] = true;  // always start with a kick
  renderPads();
});
// ---------- Share link ----------
// Turns the beat into text like: 140_x...x..._....x...
function beatToText() {
  const rows = pattern.map(row => row.map(on => on ? 'x' : '.').join(''));
  return bpm + '_' + rows.join('_');
}

const shareBtn = document.getElementById('share');
shareBtn.addEventListener('click', () => {
  const link = location.origin + location.pathname + '#' + beatToText();
  navigator.clipboard.writeText(link);
  shareBtn.textContent = '✅ Copied!';
  setTimeout(() => shareBtn.textContent = '🔗 Share', 1500);
});

// If the link has a beat after #, load it. Otherwise load my preset.
function loadFromLink() {
  const parts = location.hash.slice(1).split('_');
  if (parts.length !== TRACKS.length + 1) return false;   // wrong shape
  if (parts.slice(1).some(row => row.length !== STEPS)) return false;

  setBpm(parseInt(parts[0], 10) || 100);
  pattern = TRACKS.map((_, t) => [...parts[t + 1]].map(c => c === 'x'));
  renderPads();
  return true;
}

if (!loadFromLink()) loadPreset('YigitsBeat');
