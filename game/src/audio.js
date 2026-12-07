// Senja Strikers — synthesized sound, no audio files.
// One job: whistle, kick thump and crowd cheer from WebAudio oscillators
// and filtered noise. Silent until the first user gesture unlocks audio.

export function createAudio() {
  let ctx = null;
  let enabled = true;

  function ensure() {
    if (!ctx) {
      try {
        ctx = new (window.AudioContext || window.webkitAudioContext)();
      } catch {
        ctx = null;
      }
    }
    if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  }

  function tone(freq, dur, type, gain, when = 0) {
    const ac = ensure();
    if (!ac || !enabled) return;
    const t = ac.currentTime + when;
    const o = ac.createOscillator();
    const g = ac.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(ac.destination);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  function noise(dur, gain, filterFreq) {
    const ac = ensure();
    if (!ac || !enabled) return;
    const t = ac.currentTime;
    const len = Math.floor(ac.sampleRate * dur);
    const buf = ac.createBuffer(1, len, ac.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ac.createBufferSource();
    src.buffer = buf;
    const f = ac.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = filterFreq;
    const g = ac.createGain();
    g.gain.value = gain;
    src.connect(f).connect(g).connect(ac.destination);
    src.start(t);
  }

  return {
    unlock() { ensure(); },
    setEnabled(v) { enabled = v; },
    kick() { tone(120, 0.09, 'sine', 0.25); noise(0.06, 0.12, 900); },
    whistle(blasts = 1) {
      for (let i = 0; i < blasts; i++) tone(2350, 0.28, 'square', 0.06, i * 0.38);
    },
    cheer() {
      noise(1.6, 0.5, 1100);
      tone(523, 0.5, 'triangle', 0.08);
      tone(659, 0.5, 'triangle', 0.08, 0.08);
      tone(784, 0.7, 'triangle', 0.1, 0.16);
    },
    save() { noise(0.5, 0.3, 1400); tone(392, 0.2, 'triangle', 0.08); },
  };
}
