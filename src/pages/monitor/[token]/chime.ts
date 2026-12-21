type AudioContextCtor = typeof AudioContext;

let context: AudioContext | null = null;

function audioContextCtor(): AudioContextCtor | undefined {
  if (typeof window === 'undefined') return undefined;
  return window.AudioContext
    || (window as Window & { webkitAudioContext?: AudioContextCtor }).webkitAudioContext;
}

/**
 * Must be called from a real tap: browsers only allow audio to start after a
 * gesture, and the monitor taps "Start monitoring" before any photo arrives.
 */
export function primeMonitorAudio(): void {
  const Ctor = audioContextCtor();
  if (!Ctor) return;
  try {
    if (!context) context = new Ctor();
    if (context.state === 'suspended') void context.resume();
  } catch {
    context = null;
  }
}

/** Short two-tone chime, generated in the browser — no audio files. */
export function playMonitorChime(): void {
  if (!context) return;
  const now = context.currentTime;

  [880, 1244].forEach((frequency, index) => {
    const start = now + index * 0.16;
    const oscillator = context!.createOscillator();
    const gain = context!.createGain();
    oscillator.type = 'sine';
    oscillator.frequency.setValueAtTime(frequency, start);
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(0.18, start + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.15);
    oscillator.connect(gain);
    gain.connect(context!.destination);
    oscillator.start(start);
    oscillator.stop(start + 0.16);
  });
}

export function vibrateForNewPhotos(): void {
  if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return;
  try {
    navigator.vibrate([200, 100, 200]);
  } catch {
    /* vibration is a bonus, never an error */
  }
}