// Tiny sound effects made with the browser's audio engine, so there are no files to download.
// Everything here is silent until the player has tapped something (browsers insist on that) and fails quietly.

let ctx;
function ac() {
  try {
    if (!ctx) {
      const A = window.AudioContext || window.webkitAudioContext;
      if (!A) return null;
      ctx = new A();
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  } catch { return null; }
}

function blip({ freq, ms = 60, type = 'square', gain = 0.05, slide = 0 }) {
  const c = ac();
  if (!c) return;
  try {
    const t = c.currentTime, end = t + ms / 1000;
    const o = c.createOscillator(), g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), end);
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, end);
    o.connect(g); g.connect(c.destination);
    o.start(t); o.stop(end + 0.02);
  } catch { /* no sound is fine */ }
}

// A clock: a soft tick-tock every second, and a sharper, rising tick for the last five.
export function tick(secondsLeft) {
  if (secondsLeft <= 5) blip({ freq: 1000 + (5 - secondsLeft) * 150, ms: 55, gain: 0.07 });
  else blip({ freq: secondsLeft % 2 ? 720 : 560, ms: 32, gain: 0.022 });
}
export const lock = () => blip({ freq: 520, ms: 110, type: 'triangle', gain: 0.09, slide: 300 });     // answer locked in
export const timeUp = () => blip({ freq: 220, ms: 380, type: 'sawtooth', gain: 0.06, slide: -120 }); // ran out of time
