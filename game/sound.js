// Retro 16-bit Cozy Pixel Web Audio synth cues for Scale Hopper.
let audioCtx = null;

function ensureCtx() {
  if (typeof window === 'undefined') return null;
  const Ctor = window.AudioContext || window.webkitAudioContext;
  if (!Ctor) return null;
  if (!audioCtx) audioCtx = new Ctor();
  if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
  return audioCtx;
}

function tone(ctx, freq, start, dur, type = 'square', gainPeak = 0.1, freqEnd = null) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  if (freqEnd) osc.frequency.exponentialRampToValueAtTime(freqEnd, start + dur);
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.linearRampToValueAtTime(gainPeak, start + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(start);
  osc.stop(start + dur + 0.02);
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
