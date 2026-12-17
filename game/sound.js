// Retro 16-bit Cozy Pixel Web Audio synth SFX + Theme BGM sequencer for Scale Hopper.
const BGM_VOLUME = 0.34;
let audioCtx = null;
let bgmGain = null;
let musicEnabled = true;
let activeTheme = null;
let stepIdx = 0;
let nextNoteTime = 0;
let seqTimer = null;
let notesScheduled = 0;

function ensureCtx() {
  if (typeof window === 'undefined') return null;
  try {
    const Ctor = window.AudioContext || window.webkitAudioContext;
    if (!Ctor) return null;
    if (!audioCtx) audioCtx = new Ctor();
    if (!bgmGain && audioCtx) {
      bgmGain = audioCtx.createGain();
      bgmGain.gain.setValueAtTime(musicEnabled ? BGM_VOLUME : 0.0001, audioCtx.currentTime);
      bgmGain.connect(audioCtx.destination);
    }
    if (audioCtx.state === 'suspended') {
      audioCtx.resume().then(() => {
        if (audioCtx && audioCtx.state === 'running' && musicEnabled && activeTheme) {
          nextNoteTime = audioCtx.currentTime + 0.03;
          scheduleAhead();
        }
      }).catch(() => {});
    }
    return audioCtx;
  } catch {
    return null;
  }
}

export function unlockAudio() {
  const ctx = ensureCtx();
  if (!ctx) return;
  if (ctx.state !== 'running') {
    try {
      const buf = ctx.createBuffer(1, 1, 22050);
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.connect(ctx.destination);
      src.start(0);
    } catch {}
  }
  syncScheduler();
}

function tone(ctx, freq, start, dur, type = 'square', gainPeak = 0.1, freqEnd = null, dest = null) {
  if (!ctx || !freq || freq <= 0) return;
  try {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    if (freqEnd) osc.frequency.exponentialRampToValueAtTime(freqEnd, start + dur);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(gainPeak, start + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    osc.connect(gain);
    gain.connect(dest || ctx.destination);
    osc.start(start);
    osc.stop(start + dur + 0.02);
  } catch {}
}

// MIDI helper: 0 or null = rest
function midiHz(m) {
  return m ? 440 * Math.pow(2, (m - 69) / 12) : 0;
}

// 5 looping 16-bit themes matched to Overworld Map & Worlds 1–4
const BGM_THEMES = {
  // Overworld Adventure: 116 BPM C major warm exploration melody
  map: {
    bpm: 116,
    leadWave: 'triangle',
    bassWave: 'sine',
    leadGain: 0.34,
    bassGain: 0.38,
    lead: [72, 0, 76, 79, 81, 0, 79, 76, 74, 0, 77, 74, 72, 0, 71, 0, 72, 0, 76, 79, 84, 0, 81, 79, 77, 76, 74, 72, 74, 0, 67, 0],
    bass: [48, 0, 55, 0, 53, 0, 55, 0, 50, 0, 55, 0, 48, 0, 55, 0, 48, 0, 55, 0, 57, 0, 53, 0, 50, 0, 55, 0, 48, 0, 43, 0],
  },
  // World 1 Sunlit Meadow: 138 BPM G major upbeat platformer march
  meadow: {
    bpm: 138,
    leadWave: 'square',
    bassWave: 'triangle',
    leadGain: 0.22,
    bassGain: 0.36,
    lead: [79, 0, 83, 86, 91, 0, 86, 83, 84, 83, 81, 79, 81, 0, 78, 0, 79, 81, 83, 86, 88, 0, 86, 83, 84, 81, 78, 81, 79, 0, 74, 0],
    bass: [55, 0, 62, 0, 55, 0, 59, 0, 60, 0, 55, 0, 57, 0, 50, 0, 55, 0, 62, 0, 64, 0, 59, 0, 60, 0, 50, 0, 55, 0, 50, 0],
  },
  // World 2 Stormy Woods: 156 BPM D minor driving chase theme
  storm: {
    bpm: 156,
    leadWave: 'sawtooth',
    bassWave: 'triangle',
    leadGain: 0.18,
    bassGain: 0.38,
    lead: [74, 0, 77, 81, 86, 0, 81, 77, 76, 77, 79, 76, 74, 0, 73, 0, 74, 77, 81, 84, 86, 0, 84, 81, 79, 77, 76, 73, 74, 0, 69, 0],
    bass: [50, 50, 57, 50, 50, 50, 58, 50, 53, 53, 57, 53, 45, 45, 52, 45, 50, 50, 57, 50, 55, 55, 62, 55, 53, 52, 50, 45, 50, 0, 45, 0],
  },
  // World 3 Monster Kitchen: 128 BPM F major bouncy staccato kitchen tune
  kitchen: {
    bpm: 128,
    leadWave: 'triangle',
    bassWave: 'sine',
    leadGain: 0.32,
    bassGain: 0.36,
    lead: [77, 0, 81, 84, 86, 0, 84, 81, 79, 0, 81, 79, 77, 0, 72, 0, 77, 81, 84, 89, 86, 0, 84, 81, 82, 81, 79, 76, 77, 0, 0, 0],
    bass: [53, 0, 60, 0, 58, 0, 60, 0, 55, 0, 60, 0, 53, 0, 48, 0, 53, 0, 60, 0, 58, 0, 57, 0, 55, 0, 48, 0, 53, 0, 60, 0],
  },
  // World 4 Boss Castle: 166 BPM E minor heroic boss battle theme
  boss: {
    bpm: 166,
    leadWave: 'square',
    bassWave: 'sawtooth',
    leadGain: 0.2,
    bassGain: 0.24,
    lead: [76, 0, 79, 83, 88, 0, 83, 79, 81, 0, 79, 78, 76, 0, 71, 0, 76, 79, 83, 86, 88, 0, 91, 88, 86, 83, 81, 78, 76, 0, 75, 0],
    bass: [40, 52, 40, 52, 43, 55, 43, 55, 45, 57, 45, 57, 47, 59, 47, 59, 40, 52, 40, 52, 48, 60, 48, 60, 45, 57, 47, 59, 40, 52, 47, 0],
  },
};

function stopScheduler() {
  if (seqTimer) {
    clearInterval(seqTimer);
    seqTimer = null;
  }
}

function scheduleAhead() {
  if (!musicEnabled || !activeTheme) return;
  if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
  const ctx = ensureCtx();
  if (!ctx || !bgmGain || ctx.state !== 'running') return;
  const spec = BGM_THEMES[activeTheme];
  if (!spec) return;

  const stepDur = (60 / spec.bpm) / 2; // eighth-note pulse
  if (nextNoteTime < ctx.currentTime) nextNoteTime = ctx.currentTime + 0.04;

  while (nextNoteTime < ctx.currentTime + 0.22) {
    const i = stepIdx % spec.lead.length;
    const leadHz = midiHz(spec.lead[i]);
    const bassHz = midiHz(spec.bass[i]);
    if (leadHz) {
      tone(ctx, leadHz, nextNoteTime, stepDur * 0.86, spec.leadWave, spec.leadGain, null, bgmGain);
      notesScheduled += 1;
    }
    if (bassHz) {
      tone(ctx, bassHz, nextNoteTime, stepDur * 0.9, spec.bassWave, spec.bassGain, null, bgmGain);
      notesScheduled += 1;
    }
    nextNoteTime += stepDur;
    stepIdx = (stepIdx + 1) % spec.lead.length;
  }
}

function syncScheduler() {
  if (!musicEnabled || !activeTheme) {
    stopScheduler();
    return;
  }
  const ctx = ensureCtx();
  if (ctx && bgmGain) {
    try { bgmGain.gain.setTargetAtTime(BGM_VOLUME, ctx.currentTime, 0.04); } catch {}
  }
  if (!seqTimer && typeof setInterval === 'function') {
    if (ctx) nextNoteTime = ctx.currentTime + 0.05;
    scheduleAhead();
    seqTimer = setInterval(scheduleAhead, 80);
  }
}

export function setMusicEnabled(on) {
  musicEnabled = Boolean(on);
  if (!musicEnabled) {
    stopScheduler();
    if (audioCtx && bgmGain) {
      try { bgmGain.gain.setTargetAtTime(0.0001, audioCtx.currentTime, 0.03); } catch {}
    }
  } else {
    syncScheduler();
  }
}

export function setMusicTheme(theme) {
  const valid = theme && BGM_THEMES[theme] ? theme : null;
  if (valid === activeTheme) {
    syncScheduler();
    return;
  }
  activeTheme = valid;
  stepIdx = 0;
  if (audioCtx) nextNoteTime = audioCtx.currentTime + 0.05;
  syncScheduler();
}

export function getMusicTheme() {
  return musicEnabled ? activeTheme : null;
}

export function getAudioState() {
  return {
    state: audioCtx ? audioCtx.state : 'uninitialized',
    theme: getMusicTheme(),
    enabled: musicEnabled,
    notesScheduled,
  };
}

if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && audioCtx && musicEnabled && activeTheme) {
      nextNoteTime = audioCtx.currentTime + 0.06;
      syncScheduler();
    }
  });
}

export function playCue(kind) {
  const ctx = ensureCtx();
  if (!ctx) return;
  const now = ctx.currentTime;
  if (kind === 'jump') {
    tone(ctx, 290, now, 0.13, 'square', 0.08, 620);
  } else if (kind === 'shrink') {
    tone(ctx, 640, now, 0.12, 'triangle', 0.12, 310);
    tone(ctx, 480, now + 0.06, 0.1, 'sine', 0.08, 240);
  } else if (kind === 'grow') {
    tone(ctx, 220, now, 0.16, 'triangle', 0.14, 520);
    tone(ctx, 330, now + 0.07, 0.15, 'square', 0.08, 660);
  } else if (kind === 'smash' || kind === 'bossBoom') {
    tone(ctx, 140, now, 0.18, 'sawtooth', 0.15, 52);
    tone(ctx, 92, now + 0.05, 0.2, 'square', 0.13, 38);
    tone(ctx, 740, now + 0.08, 0.12, 'triangle', 0.09, 1080);
  } else if (kind === 'heal') {
    tone(ctx, 523.25, now, 0.1, 'sine', 0.11);
    tone(ctx, 659.25, now + 0.06, 0.12, 'sine', 0.11);
    tone(ctx, 783.99, now + 0.12, 0.18, 'triangle', 0.12);
  } else if (kind === 'pass') {
    tone(ctx, 660, now, 0.1, 'triangle', 0.12);
    tone(ctx, 990, now + 0.07, 0.16, 'triangle', 0.12);
  } else if (kind === 'bonk' || kind === 'wallBonk') {
    tone(ctx, 175, now, 0.16, 'sawtooth', 0.12, 85);
    tone(ctx, 110, now + 0.04, 0.14, 'square', 0.09, 65);
  } else if (kind === 'thunder') {
    tone(ctx, 98, now, 0.34, 'sawtooth', 0.08, 42);
    tone(ctx, 68, now + 0.08, 0.36, 'triangle', 0.09, 34);
  } else if (kind === 'pour') {
    tone(ctx, 410, now, 0.08, 'sine', 0.1, 690);
    tone(ctx, 560, now + 0.04, 0.09, 'triangle', 0.08, 760);
  } else if (kind === 'serve') {
    tone(ctx, 880, now, 0.12, 'triangle', 0.12);
    tone(ctx, 1174.66, now + 0.08, 0.2, 'sine', 0.11);
  } else if (kind === 'reflect') {
    tone(ctx, 740, now, 0.08, 'square', 0.1, 1320);
    tone(ctx, 1046.5, now + 0.05, 0.15, 'triangle', 0.12, 1560);
  } else if (kind === 'equip') {
    tone(ctx, 360, now, 0.06, 'square', 0.08, 540);
  } else if (kind === 'beastGrowl') {
    tone(ctx, 118, now, 0.22, 'sawtooth', 0.14, 58);
    tone(ctx, 84, now + 0.08, 0.22, 'square', 0.11, 44);
  } else if (kind === 'overcharge') {
    tone(ctx, 420, now, 0.14, 'sawtooth', 0.12, 135);
    tone(ctx, 280, now + 0.08, 0.14, 'square', 0.1, 90);
  } else if (kind === 'lost') {
    [392, 349.23, 311.13, 220].forEach((f, i) => {
      tone(ctx, f, now + i * 0.14, 0.26, 'sawtooth', 0.09);
    });
  } else if (kind === 'won') {
    [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => {
      tone(ctx, f, now + i * 0.09, 0.25, 'triangle', 0.12);
    });
  }
}
