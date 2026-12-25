import confetti from "canvas-confetti";

const COLORS = ["#f5bd3d", "#f8f4e6", "#c1312a", "#2f6fd6"];
const MUTE_KEY = "photo-roulette:muted";

export const prefersCalm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

// ---- sound: short synthesized notes, so there are no audio files to download

let audio = null;
let muted = false;
try {
  muted = localStorage.getItem(MUTE_KEY) === "1";
} catch {
  // storage is blocked: sound stays on until the page is closed
}

// browsers allow sound only after the player touched the page
const unlock = () => {
  audio ??= window.AudioContext ? new AudioContext() : null;
  if (audio?.state === "suspended") audio.resume().catch(() => {});
};
window.addEventListener("pointerdown", unlock);
window.addEventListener("keydown", unlock);

export const isMuted = () => muted;

export function setMuted(value) {
  muted = value;
  try {
    localStorage.setItem(MUTE_KEY, value ? "1" : "0");
  } catch {
    // not saved, but it applies until the page is closed
  }
}

function note(frequency, { at = 0, length = 0.12, volume = 0.12, type = "triangle" } = {}) {
  if (muted || audio?.state !== "running" || document.hidden) return;
  const start = audio.currentTime + at;
  const oscillator = audio.createOscillator();
  const gain = audio.createGain();
  oscillator.type = type;
  oscillator.frequency.value = frequency;
  gain.gain.setValueAtTime(volume, start);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + length);
  oscillator.connect(gain).connect(audio.destination);
  oscillator.start(start);
  oscillator.stop(start + length);
}

const melody = (notes, step, options) =>
  notes.forEach((frequency, i) => note(frequency, { at: i * step, ...options }));

const vibrate = (pattern) => {
  if (!muted) navigator.vibrate?.(pattern);
};

export const sounds = {
  pick: () => {
    note(520, { length: 0.08 });
    vibrate(12);
  },
  join: () => melody([440, 660], 0.08),
  spin: () => note(880, { length: 0.035, volume: 0.05, type: "square" }),
  hurry: () => {
    note(330, { length: 0.09, volume: 0.1 });
    vibrate(20);
  },
  correct: () => {
    melody([523, 659, 784, 1047], 0.08, { length: 0.25 });
    vibrate([30, 40, 60]);
  },
  wrong: () => melody([247, 196], 0.14, { length: 0.22 }),
  land: () => melody([392, 587], 0.09, { length: 0.2 }),
  drum: (place) => note({ 3: 262, 2: 330, 1: 392 }[place], { length: 0.3, volume: 0.15 }),
  win: () => melody([523, 523, 659, 784, 659, 784, 1047], 0.13, { length: 0.35, volume: 0.14 }),
};

// ---- confetti

const burst = (options) => confetti({ colors: COLORS, disableForReducedMotion: true, ...options });

export const celebrateGuess = () =>
  burst({ particleCount: 70, spread: 75, startVelocity: 34, origin: { y: 0.45 }, ticks: 130 });

// Returns a function that stops whatever has not fired yet.
export function celebrateWin(isWinner) {
  const side = (x) =>
    burst({ particleCount: 80, spread: 65, angle: x ? 120 : 60, startVelocity: 48, origin: { x, y: 0.8 } });
  const timers = [setTimeout(side, 0, 0), setTimeout(side, 200, 1)];
  if (isWinner) {
    for (let i = 0; i < 6; i += 1) {
      const origin = { x: 0.15 + Math.random() * 0.7, y: 0.15 + Math.random() * 0.3 };
      timers.push(
        setTimeout(burst, 600 + i * 380, { particleCount: 45, spread: 360, startVelocity: 22, ticks: 90, origin })
      );
    }
  }
  return () => timers.forEach(clearTimeout);
}
