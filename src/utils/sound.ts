// Lightweight Web Audio chimes for joyful Duolingo-style tactile feedback

let audioCtx: AudioContext | null = null;

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const AudioContextClass = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (AudioContextClass) {
      audioCtx = new AudioContextClass();
    }
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playTone(freq: number, startOffset: number, duration: number, type: OscillatorType = 'sine', volume = 0.08) {
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime + startOffset;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(volume, now + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration + 0.02);
}

export function playTapSound(enabled: boolean): void {
  if (!enabled) return;
  playTone(523.25, 0, 0.08, 'triangle', 0.05);
}

export function playCorrectSound(enabled: boolean): void {
  if (!enabled) return;
  playTone(587.33, 0, 0.14, 'triangle', 0.09);
  playTone(880, 0.09, 0.22, 'triangle', 0.09);
}

export function playWrongSound(enabled: boolean): void {
  if (!enabled) return;
  playTone(260, 0, 0.15, 'sawtooth', 0.045);
  playTone(215, 0.1, 0.2, 'sawtooth', 0.045);
}

export function playFanfareSound(enabled: boolean): void {
  if (!enabled) return;
  playTone(523.25, 0, 0.18, 'triangle', 0.08);
  playTone(659.25, 0.09, 0.18, 'triangle', 0.08);
  playTone(783.99, 0.18, 0.22, 'triangle', 0.08);
  playTone(1046.5, 0.28, 0.42, 'triangle', 0.1);
}
