// All sound is synthesised. The context starts on the first user gesture.
import { clamp, storage } from './util.js';

const NOTE = (n) => 440 * 2 ** ((n - 69) / 12);
// Short original organ figures: [midi note, start beat, length]
const STINGS = {
  rally: [[60, 0, 0.4], [64, 0.5, 0.4], [67, 1, 0.4], [72, 1.5, 0.4], [69, 2, 0.4], [72, 2.5, 1.2], [64, 2.5, 1.2]],
  score: [[67, 0, 0.3], [71, 0.33, 0.3], [74, 0.66, 0.3], [79, 1, 1.4], [74, 1, 1.4], [71, 1, 1.4]],
  homer: [[60, 0, 0.3], [67, 0.33, 0.3], [72, 0.66, 0.3], [76, 1, 0.6], [74, 1.66, 0.3], [79, 2, 2.2], [76, 2, 2.2], [72, 2, 2.2]],
  strikeout: [[72, 0, 0.25], [70, 0.33, 0.25], [66, 0.66, 0.25], [65, 1, 0.9], [57, 1, 0.9]],
  side: [[65, 0, 0.45], [69, 0.5, 0.45], [72, 1, 0.45], [70, 1.5, 0.45], [67, 2, 1.3], [64, 2, 1.3], [60, 2, 1.3]],
  final: [[60, 0, 0.5], [65, 0.5, 0.5], [69, 1, 0.5], [72, 1.5, 0.9], [70, 2.5, 0.4], [77, 3, 2.4], [72, 3, 2.4], [69, 3, 2.4]],
};

// Crowd noise at real games peaks from 630 Hz to 1 kHz and falls away steeply above it. Plain filtered noise sits higher and reads as static.
// Each band flutters at the speed of speech, so the loop sounds like many mouths rather than one hiss. [centre Hz, Q, level]
const MOUTHS = [[430, 2.2, 0.8], [560, 2.6, 1], [680, 3, 1.15], [820, 3, 1], [1050, 3, 0.6], [1500, 3, 0.28], [2500, 2.5, 0.1]];
function fillCrowd(out, noise, rate) {
  const n = out.length; let seed = 9, power = 0;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (const [f, q, level] of MOUTHS) for (let v = 0; v < 2; v++) {
    const w = 2 * Math.PI * f * (0.94 + 0.12 * rnd()) / rate, al = Math.sin(w) / (2 * q), a0 = 1 + al, b = al / a0, a1 = -2 * Math.cos(w) / a0, a2 = (1 - al) / a0;
    const beats = Math.round((n / rate) * (4 + rnd() * 3)), env = Array.from({ length: beats }, () => rnd() ** 1.6 * level), from = Math.floor(rnd() * n);
    let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
    for (let i = 0; i < n; i++) {
      const x = noise[(i + from) % n], y = b * (x - x2) - a1 * y1 - a2 * y2; x2 = x1; x1 = x; y2 = y1; y1 = y;
      const p = (i / n) * beats, k = p | 0; out[i] += y * (env[k] + (env[(k + 1) % beats] - env[k]) * (p - k));
    }
  }
  for (let i = 0; i < n; i += 16) power += out[i] * out[i];
  const g = 0.2 / Math.sqrt(power / (n / 16)); for (let i = 0; i < n; i++) out[i] *= g;
}

export function createAudio() {
  let ctx = null, master, park, bedGain, riseGain, riseFilter, riseAt = 0, hush = 1, roarGain, roarFilter, organBus, noise, brown, crowd, muted = storage.get('muted', '0') === '1', ducked = false, bedLevel = 0;

  function init() {
    if (ctx) { if (ctx.state !== 'running' && ctx.state !== 'closed') ctx.resume()?.catch?.(() => {}); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try { ctx = new AC(); } catch { return; }
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 5;
    // The compressor lets the first instant of a hard hit through, so peaks are rounded off here instead of clipping.
    const round = ctx.createWaveShaper(), curve = new Float32Array(2049);
    for (let i = 0; i < 2049; i++) { const x = (i / 1024 - 1) * 2, m = Math.abs(x); curve[i] = Math.sign(x) * (m < 0.7 ? m : 0.7 + 0.28 * Math.tanh((m - 0.7) / 0.28)); }
    round.curve = curve; const half = ctx.createGain(); half.gain.value = 0.5; comp.connect(half).connect(round).connect(ctx.destination);
    master = ctx.createGain(); master.gain.value = muted ? 0 : 0.9; master.connect(comp);
    park = ctx.createGain(); park.connect(master); // the crowd's bed and rise, which make room for the bat
    const len = ctx.sampleRate * 4;
    noise = ctx.createBuffer(1, len, ctx.sampleRate); brown = ctx.createBuffer(1, len, ctx.sampleRate);
    const a = noise.getChannelData(0), b = brown.getChannelData(0);
    let s = 1234567, last = 0;
    for (let i = 0; i < len; i++) { s = (s * 1103515245 + 12345) & 0x7fffffff; a[i] = s / 0x3fffffff - 1; last = last * 0.985 + a[i] * 0.09; b[i] = last; }
    crowd = ctx.createBuffer(1, len, ctx.sampleRate); const c = crowd.getChannelData(0); fillCrowd(c, a, ctx.sampleRate);
    // crossfade the ends so the loops are seamless
    for (const d of [a, b, c]) for (let i = 0; i < 2000; i++) { const k = i / 2000; d[i] = d[i] * k + d[len - 2000 + i] * (1 - k); }
    const loop = (buf, rate, offset) => { const n = ctx.createBufferSource(); n.buffer = buf; n.loop = true; n.loopEnd = 4 - 2000 / ctx.sampleRate; n.playbackRate.value = rate; n.start(0, offset); return n; };
    const filt = (type, f, q) => { const n = ctx.createBiquadFilter(); n.type = type; n.frequency.value = f; n.Q.value = q; return n; };
    // crowd bed: low murmur, voices, and a slow swell between them
    bedGain = ctx.createGain(); bedGain.gain.value = 0; bedGain.connect(park);
    loop(brown, 0.8, 0).connect(filt('lowpass', 420, 0.3)).connect(bedGain);
    const voices = ctx.createGain(); voices.gain.value = 0.5;
    loop(crowd, 0.92, 1).connect(voices); voices.connect(bedGain);
    const lfo = ctx.createOscillator(), depth = ctx.createGain(); lfo.frequency.value = 0.13; depth.gain.value = 0.18; lfo.connect(depth).connect(voices.gain); lfo.start();
    // cheer layer
    roarGain = ctx.createGain(); roarGain.gain.value = 0; roarGain.connect(master); roarFilter = filt('lowpass', 1500, 0.3);
    const lots = ctx.createGain(), body = ctx.createGain(); lots.gain.value = 0.9; body.gain.value = 0.35;
    loop(crowd, 1.06, 2.2).connect(roarFilter); loop(crowd, 1.21, 0.6).connect(roarFilter); roarFilter.connect(lots).connect(roarGain); // two loops of different length, so it never repeats audibly
    loop(noise, 1, 0.4).connect(filt('bandpass', 760, 0.9)).connect(body).connect(roarGain);
    // the crowd rising with a ball in the air
    riseGain = ctx.createGain(); riseGain.gain.value = 0; riseFilter = filt('lowpass', 700, 0.3);
    loop(crowd, 1.13, 1.7).connect(riseFilter); riseFilter.connect(riseGain).connect(park);
    organBus = ctx.createGain(); organBus.gain.value = 0.1;
    const lp = filt('lowpass', 2300, 0.4), dl = ctx.createDelay(0.5), fb = ctx.createGain(); dl.delayTime.value = 0.17; fb.gain.value = 0.32;
    organBus.connect(lp); lp.connect(master); lp.connect(dl); dl.connect(fb); fb.connect(dl); fb.connect(master);
    setBed(bedLevel);
  }
  const ready = () => ctx && ctx.state !== 'closed' && !muted;

  function burst(type, freq, q, gain, decay, { buf = noise, delay = 0, to = 0, rate = 1, attack = 0.001 } = {}) {
    const t = ctx.currentTime + delay, n = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    n.buffer = buf; n.playbackRate.value = rate; f.type = type; f.frequency.setValueAtTime(freq, t); if (to) f.frequency.exponentialRampToValueAtTime(to, t + decay); f.Q.value = q;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(gain, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
    n.connect(f).connect(g).connect(master); n.start(t, (t * 1.37) % 3, attack + decay + 0.05);
  }
  function tone(type, f0, f1, gain, decay, delay = 0) {
    const t = ctx.currentTime + delay, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + decay);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(gain, t + 0.002); g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
    o.connect(g).connect(master); o.start(t); o.stop(t + decay + 0.03);
  }
  /** The crowd drops for a moment so the result of a swing is heard, then comes back. */
  function clear(to, hold) {
    const t = ctx.currentTime, g = park.gain;
    g.cancelScheduledValues(t); g.setTargetAtTime(to, t, 0.008); g.setTargetAtTime(1, t + hold, 0.16);
  }
  function setBed(v) { bedLevel = v; if (ctx) bedGain.gain.setTargetAtTime((ducked ? v * 0.25 : v) * hush, ctx.currentTime, 0.45); }

  let stingUntil = 0;
  return {
    unlock: init,
    get muted() { return muted; },
    toggleMute() { muted = !muted; storage.set('muted', muted ? '1' : '0'); if (ctx) master.gain.setTargetAtTime(muted ? 0 : 0.9, ctx.currentTime, 0.02); return muted; },
    bed: setBed,
    /** The park holds its breath: k = 1 is normal, lower is quieter. */
    hush(k) { if (k !== hush) { hush = k; setBed(bedLevel); } },
    /** 0..1, called every frame while a ball is in play: the crowd gets up as it carries. */
    rise(k) {
      if (!ctx) return;
      const v = ducked ? 0 : k;
      if (Math.abs(v - riseAt) < 0.03 && !(v === 0 && riseAt > 0)) return;
      riseAt = v; const t = ctx.currentTime;
      riseGain.gain.setTargetAtTime(0.5 * v, t, v ? 0.18 : 0.3); riseFilter.frequency.setTargetAtTime(700 + 2200 * v, t, 0.25);
    },
    duck(v) { ducked = v; setBed(bedLevel); if (ctx && v) roarGain.gain.setTargetAtTime(0, ctx.currentTime, 0.1); },
    crack(q) {
      if (!ready()) return;
      const k = clamp(q, 0, 1); clear(0.45, 0.12);
      // A real solid hit is a half-millisecond knock centred near 500 Hz with almost no ring, so the weight sits at 500 to 1000 Hz and dies fast.
      burst('highpass', 2600, 0.7, 0.5 + k * 0.5, 0.008);
      burst('bandpass', 620 + k * 240, 1.4, 2.2 + k * 1.6, 0.022 + k * 0.012);
      burst('bandpass', 1350 + k * 300, 2.2, 0.3 + k * 0.9, 0.03);
      tone('sine', 520 + k * 120, 430, 0.35 + k * 0.55, 0.045);
      tone('sine', 185, 90, 0.3 + k * 0.3, 0.07);
      if (k > 0.65) burst('bandpass', 900, 0.8, 0.2 * k, 0.2, { delay: 0.16 }); // slap back off the stands
      if (k < 0.3) burst('lowpass', 460, 1, 0.7, 0.09);
    },
    /** Extra weight for a squared-up ball: a chest thump and a bright ring on top of the crack. */
    barrel(k = 1) { if (!ready()) return; tone('sine', 120, 38, 0.95 * k, 0.26); burst('lowpass', 240, 1, 0.9 * k, 0.12, { buf: brown }); burst('bandpass', 2700, 2.2, 0.8 * k, 0.09); tone('triangle', 1480, 1180, 0.22 * k, 0.24); },
    /** Mistimed contact: wood with no life in it, and a buzz in the hands. */
    clunk(k = 1) { if (!ready()) return; clear(0.3, 0.22); burst('lowpass', 520, 2, 1.7 * k, 0.08); tone('square', 150, 105, 0.22 * k, 0.2); tone('triangle', 260, 170, 0.8 * k, 0.08); },
    /** Nothing but air. */
    miss() { if (ready()) { clear(0.25, 0.3); burst('bandpass', 420, 1.1, 1.9, 0.24, { to: 1900, attack: 0.05 }); burst('bandpass', 560, 1.1, 0.4, 0.7, { to: 280, attack: 0.15, delay: 0.12, rate: 0.7 }); } },
    tick() { if (ready()) { burst('bandpass', 2600, 6, 0.55, 0.03); tone('triangle', 1200, 800, 0.08, 0.03); } },
    glove(k = 0.7) { if (ready()) { burst('lowpass', 900, 1.2, 0.8 * k, 0.07, { to: 260 }); burst('bandpass', 1500 + 500 * Math.max(0, k - 0.7), 1.5, 0.5 * k, 0.025); tone('sine', 170, 70, 0.55 * k, 0.09); } },
    whoosh() { if (ready()) burst('bandpass', 420, 1.4, 0.34, 0.16, { to: 1500, attack: 0.05 }); },
    release() { if (ready()) burst('bandpass', 900, 1, 0.07, 0.1, { to: 1800, attack: 0.03 }); },
    thud() { if (ready()) { burst('lowpass', 300, 1, 1.1, 0.14); tone('sine', 110, 48, 0.6, 0.18); } },
    bounce(k = 0.5) { if (ready()) burst('lowpass', 420, 1, 0.45 * k, 0.05); },
    /** level 0..1, seconds = time to settle */
    cheer(level, seconds = 2) {
      if (!ready() || ducked) return;
      const t = ctx.currentTime, g = roarGain.gain;
      g.cancelScheduledValues(t); g.setValueAtTime(Math.max(0.0001, g.value), t);
      g.linearRampToValueAtTime(0.42 * level, t + 0.22 + 0.2 * level); g.setTargetAtTime(0, t + 0.5 + seconds * 0.45, seconds * 0.45);
      roarFilter.frequency.cancelScheduledValues(t); roarFilter.frequency.setTargetAtTime(1500 + 2500 * level, t, 0.15); roarFilter.frequency.setTargetAtTime(1500, t + seconds, 0.8);
      if (level > 0.65) for (let i = 0; i < 4; i++) { const d = 0.35 + Math.random() * seconds, f = 1700 + Math.random() * 700; tone('sine', f, f * 1.32, 0.028, 0.16, d); tone('sine', f * 1.32, f * 0.95, 0.024, 0.24, d + 0.16); } // whistles
    },
    /** The park claps in time: many hands, never quite together. */
    claps(beats = 7) {
      if (!ready() || ducked) return;
      for (let i = 0; i < beats; i++) for (let j = 0; j < 7; j++) burst('bandpass', 900 + Math.random() * 900, 1.1, 0.1 * Math.min(1, 0.4 + i * 0.15), 0.022, { delay: 0.1 + i * 0.36 + Math.abs(Math.random() + Math.random() - 1) * 0.07 });
    },
    /** falling "aww" */
    groan(level = 0.4) { if (ready() && !ducked) burst('bandpass', 620, 1.1, level, 1.1, { to: 260, attack: 0.18, rate: 0.7 }); },
    sting(name) {
      if (!ready() || ducked || ctx.currentTime < stingUntil) return;
      const beat = 0.27, t0 = ctx.currentTime + 0.05; let end = 0;
      for (const [n, at, len] of STINGS[name]) {
        const t = t0 + at * beat, d = len * beat; end = Math.max(end, t + d);
        [[1, 0.5], [2, 0.32], [3, 0.14], [4, 0.12], [0.5, 0.25]].forEach(([h, a]) => {
          const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'sine'; o.frequency.value = NOTE(n) * h; o.detune.value = Math.sin(n + h) * 4;
          g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(a, t + 0.012); g.gain.setValueAtTime(a, t + d); g.gain.linearRampToValueAtTime(0, t + d + 0.05);
          o.connect(g).connect(organBus); o.start(t); o.stop(t + d + 0.08);
        });
      }
      stingUntil = end;
    },
    ui(kind = 'move') { if (ready()) { if (kind === 'ok') { tone('triangle', 620, 620, 0.12, 0.06); tone('triangle', 930, 930, 0.12, 0.1, 0.06); } else tone('triangle', 760, 700, 0.09, 0.045); } },
    meter(good) { if (ready()) { tone('square', good ? 880 : 300, good ? 880 : 240, 0.05, 0.08); if (good) tone('square', 1318, 1318, 0.05, 0.12, 0.07); } },
  };
}
