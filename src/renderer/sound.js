// Every sound is made on the spot from simple tones, so there are no audio files.
import { settings } from './settings.js';

// [frequency, start in seconds, length, loudness, wave, frequency to slide to]
const SOUNDS = {
  click: [[620, 0, 0.045, 0.16, 'triangle', 480]],
  right: [[660, 0, 0.1, 0.4, 'triangle'], [990, 0.07, 0.2, 0.4, 'triangle']],
  wrong: [[210, 0, 0.13, 0.4, 'triangle', 170], [150, 0.11, 0.22, 0.4, 'triangle', 115]],
  drop: [[440, 0, 0.13, 0.4, 'sine', 300]],
  slide: [[360, 0, 0.04, 0.2, 'triangle']],
  tick: [[440, 0, 0.13, 0.45, 'triangle']],
  start: [[880, 0, 0.4, 0.42, 'triangle'], [1320, 0, 0.4, 0.18, 'sine']],
  low: [[1000, 0, 0.05, 0.2, 'square']],
  turn: [[523, 0, 0.12, 0.35, 'triangle'], [784, 0.1, 0.22, 0.35, 'triangle']],
  win: [[523, 0, 0.14, 0.38, 'triangle'], [659, 0.11, 0.14, 0.38, 'triangle'], [784, 0.22, 0.14, 0.38, 'triangle'], [1047, 0.33, 0.5, 0.42, 'triangle'], [1319, 0.33, 0.5, 0.18, 'sine']],
  okay: [[523, 0, 0.14, 0.36, 'triangle'], [659, 0.12, 0.3, 0.36, 'triangle']],
  lose: [[392, 0, 0.18, 0.36, 'triangle'], [330, 0.16, 0.18, 0.36, 'triangle'], [262, 0.32, 0.4, 0.36, 'triangle']],
};
let audio, out;
export function sound(name) {
  if (!settings.sound || !settings.volume) return;
  try {
    if (!audio) {
      audio = new AudioContext();
      out = audio.createGain();
      out.connect(audio.destination);
    }
    if (audio.state === 'suspended') audio.resume();
    out.gain.value = (settings.volume / 100) ** 1.6; // ears hear loudness on a curve
    for (const [from, delay, length, loud, wave, to] of SOUNDS[name]) {
      const at = audio.currentTime + 0.01 + delay, tone = audio.createOscillator(), shape = audio.createGain();
      tone.type = wave;
      tone.frequency.setValueAtTime(from, at);
      if (to) tone.frequency.exponentialRampToValueAtTime(to, at + length);
      shape.gain.setValueAtTime(0.0001, at);
      shape.gain.exponentialRampToValueAtTime(loud, at + 0.008);
      shape.gain.exponentialRampToValueAtTime(0.0001, at + length);
      tone.connect(shape).connect(out);
      tone.start(at);
      tone.stop(at + length + 0.02);
    }
  } catch {} // no speakers is no reason to stop a game
}
/** For answers worth 0 to 100. */
export const soundFor = (score) => sound(score >= 80 ? 'right' : score >= 40 ? 'drop' : 'wrong');
