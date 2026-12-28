// The game's sounds, made on the spot (no audio files): a scale that climbs with each right move in a row.
let AC = null; // the audio context, opened on the first touch as browsers require
const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24]; // semitones of a five-note scale, over two octaves
function tone(semi, at, len, vol, type = 'sine') {
  if (gameState().q) return;
  try {
    AC = AC || new AudioContext();
    if (AC.state === 'suspended') AC.resume();
    const t = AC.currentTime + at,
      o = AC.createOscillator(),
      g = AC.createGain();
    o.type = type;
    o.frequency.value = 523.25 * 2 ** (semi / 12);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(g).connect(AC.destination);
    o.start(t);
    o.stop(t + len + 0.02);
  } catch (e) {} // no sound here: the game goes on without it
}
const noteAt = (n) => SCALE[Math.min(n, SCALE.length - 1)];
const SND = {
  pick: () => tone(-12, 0, 0.05, 0.06, 'triangle'),
  // n: how many right moves in a row before this one
  hit(n) {
    tone(noteAt(n), 0, 0.28, 0.14);
    tone(noteAt(n) + 12, 0.05, 0.22, 0.05, 'triangle');
  },
  miss: () => tone(-24, 0, 0.14, 0.09, 'triangle'),
  petal: (i) => tone(noteAt(i + 2), 0, 0.35, 0.1),
  win: () => [0, 4, 7, 12].forEach((s, i) => tone(s, i * 0.09, 0.5, 0.1)),
};
