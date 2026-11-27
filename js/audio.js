// ClawTrainer sound: everything is synthesised live with WebAudio (no audio files).
// Music + machine sounds come out of the cabinet (a positional source, so it is spatial in VR);
// the arcade ambience is around you. The claw coil's hum scales with its voltage, as on a real
// machine, so a strong grip literally sounds stronger.

const N = (m) => 440 * 2 ** ((m - 69) / 12);

// Original tune, C major, I–vi–IV–V. 16th-note steps; 0 = rest.
const LEAD = [
  [72, 0, 76, 0, 79, 0, 76, 0, 77, 76, 74, 0, 72, 0, 0, 0],
  [69, 0, 72, 0, 76, 0, 74, 72, 71, 0, 72, 0, 69, 0, 0, 0],
  [69, 0, 72, 0, 77, 0, 76, 74, 72, 0, 74, 0, 76, 0, 0, 0],
  [74, 0, 71, 0, 67, 0, 71, 74, 79, 0, 77, 0, 76, 0, 74, 0],
  [72, 0, 76, 0, 79, 0, 84, 0, 83, 81, 79, 0, 76, 0, 0, 0],
  [76, 0, 79, 0, 83, 0, 81, 79, 76, 0, 74, 0, 71, 0, 0, 0],
  [72, 74, 76, 77, 79, 0, 81, 0, 77, 0, 76, 0, 74, 0, 72, 0],
  [71, 0, 74, 0, 79, 0, 77, 0, 76, 0, 74, 0, 71, 0, 67, 0],
];
const CHORDS = [[48, 60, 64, 67], [45, 57, 60, 64], [41, 53, 57, 60], [43, 55, 59, 62], [48, 60, 64, 67], [40, 52, 55, 59], [41, 53, 57, 60], [43, 55, 59, 62]];
const ARP = [0, 1, 2, 3, 2, 1, 0, 1, 2, 3, 2, 1, 0, 1, 2, 1];
const BASS_STEPS = { 0: 0, 3: 12, 6: 0, 8: 12, 10: 0, 14: 7 };
const PENTA = [72, 74, 76, 79, 81, 84, 86, 88];

// ---------------------------------------------------------------------------------------
// Genre styles. Each machine type gets music typical of where you'd meet it. All tunes are
// original: melodies are generated from each style's chords, scale and rhythm with a fixed seed.
const tri = (r, q = 'M') => q === 'm' ? [r, r + 3, r + 7] : q === '7' ? [r, r + 4, r + 7, r + 10] : q === 'm7' ? [r, r + 3, r + 7, r + 10] : q === 'M7' ? [r, r + 4, r + 7, r + 11] : [r, r + 4, r + 7];
const ch = (root, q) => ({ root, tones: tri(root + 12, q) });
const MAJ = [0, 2, 4, 5, 7, 9, 11], MIN = [0, 2, 3, 5, 7, 8, 10], PENT = [0, 2, 4, 7, 9];
export const STYLES = {
  arcade: { label: 'Classic arcade chiptune', fixed: true },
  kawaii: { label: 'Kawaii J-pop', bpm: 150, steps: 16, key: 65, scale: MAJ, range: [72, 89], lead: 'bell', bass: 'synth', drums: 'dance', arp: 'fast', seed: 7,
    chords: [ch(46), ch(48), ch(45, 'm'), ch(50, 'm'), ch(46), ch(48), ch(52 - 12 + 12, 'm'), ch(41)],
    rhythm: [[0, 3, 6, 8, 10, 12, 14], [0, 2, 3, 6, 8, 11, 12], [0, 3, 6, 8, 10, 13], [0, 2, 4, 6, 8, 12]],
    bassSteps: { 0: 0, 3: 0, 6: 12, 8: 0, 10: 12, 14: 0 }, kick: [0, 4, 8, 12], snare: [4, 12], hat: [2, 6, 10, 14] },
  carnival: { label: 'Carnival calliope waltz', bpm: 168, steps: 12, key: 67, scale: MAJ, range: [74, 91], lead: 'calliope', bass: 'tuba', drums: 'none', comp: 'oompah', seed: 3,
    chords: [ch(43), ch(43), ch(38, '7'), ch(38, '7'), ch(38, '7'), ch(38, '7'), ch(43), ch(43)],
    rhythm: [[0, 4, 6, 8], [0, 4, 8], [0, 2, 4, 6, 8, 10], [0, 4, 8]], kick: [0], snare: [], hat: [] },
  cpop: { label: 'C-pop (pentatonic, plucked strings)', bpm: 108, steps: 16, key: 62, scale: PENT, range: [69, 88], lead: 'pluck', bass: 'soft', drums: 'light', arp: 'pluck', seed: 11,
    chords: [ch(38), ch(47, 'm'), ch(43), ch(45), ch(38), ch(47, 'm'), ch(43), ch(45)],
    rhythm: [[0, 4, 6, 8, 12], [0, 2, 4, 8, 10, 12], [0, 4, 8, 11, 12], [0, 6, 8, 12]],
    bassSteps: { 0: 0, 6: 7, 8: 0, 12: 12 }, kick: [0, 10], snare: [8], hat: [4, 12] },
  eurodance: { label: 'Euro-dance', bpm: 136, steps: 16, key: 69, scale: MIN, range: [69, 88], lead: 'saw', bass: 'offbeat', drums: 'dance', arp: 'fast', seed: 5,
    chords: [ch(45, 'm'), ch(41), ch(48), ch(43), ch(45, 'm'), ch(41), ch(48), ch(43)],
    rhythm: [[0, 3, 6, 8, 11, 14], [0, 3, 6, 10, 12], [0, 2, 3, 6, 8, 11], [0, 6, 8, 12]],
    bassSteps: { 2: 0, 6: 0, 10: 0, 14: 0, 3: 12, 7: 12, 11: 12, 15: 12 }, kick: [0, 4, 8, 12], snare: [4, 12], hat: [2, 6, 10, 14] },
  lounge: { label: 'Vegas lounge swing', bpm: 116, steps: 16, swing: 0.64, key: 70, scale: MAJ, range: [70, 86], lead: 'vibes', bass: 'walk', drums: 'brush', seed: 13,
    chords: [ch(48, 'm7'), ch(41, '7'), ch(46, 'M7'), ch(43, '7'), ch(48, 'm7'), ch(41, '7'), ch(46, 'M7'), ch(46, 'M7')],
    rhythm: [[0, 6, 8, 14], [2, 4, 8, 12], [0, 6, 10, 12], [0, 8]], kick: [0], snare: [4, 12], hat: [0, 6, 8, 14] },
  gacha: { label: '8-bit gacha', bpm: 164, steps: 16, key: 62, scale: MAJ, range: [74, 93], lead: 'pulse', bass: 'nesTri', drums: 'nes', arp: 'fast', seed: 21,
    chords: [ch(38), ch(45), ch(47, 'm'), ch(43), ch(38), ch(45), ch(43), ch(45)],
    rhythm: [[0, 2, 4, 6, 8, 12], [0, 4, 6, 8, 10, 12, 14], [0, 2, 4, 8, 12], [0, 4, 8]],
    bassSteps: { 0: 0, 2: 12, 4: 0, 6: 12, 8: 0, 10: 12, 12: 0, 14: 12 }, kick: [0, 8], snare: [4, 12], hat: [2, 6, 10, 14] },
  ragtime: { label: 'Ragtime piano', bpm: 104, steps: 16, swing: 0.56, key: 60, scale: MAJ, range: [72, 91], lead: 'piano', bass: 'stride', drums: 'none', comp: 'stride', seed: 17,
    chords: [ch(48), ch(48, '7'), ch(41), ch(41, 'm'), ch(48), ch(43, '7'), ch(48), ch(43, '7')],
    rhythm: [[0, 3, 6, 8, 11, 14], [0, 2, 3, 6, 10, 12], [0, 3, 4, 6, 8, 11], [0, 4, 8]], kick: [], snare: [], hat: [] },
  darkwave: { label: 'Dark synthwave', bpm: 98, steps: 16, key: 62, scale: MIN, range: [62, 81], lead: 'dark', bass: 'drive', drums: 'tom', arp: 'slow', seed: 29,
    chords: [ch(38, 'm'), ch(46), ch(48), ch(45), ch(38, 'm'), ch(46), ch(41), ch(45)],
    rhythm: [[0, 8], [0, 6, 12], [0, 8, 10], [0, 4, 8, 12]],
    bassSteps: { 0: 0, 2: 0, 4: 0, 6: 0, 8: 0, 10: 0, 12: 0, 14: 0 }, kick: [0, 8], snare: [4, 12], hat: [] },
};

function rng(seed) { let x = seed * 2654435761 >>> 0; return () => ((x = (x ^ (x << 13)) >>> 0, x = (x ^ (x >>> 17)) >>> 0, x = (x ^ (x << 5)) >>> 0) / 4294967296); }
// Melody generator: chord tones on strong steps, mostly stepwise motion, AABA'-ish phrasing,
// half cadence at bar 4, home at bar 8.
function genMelody(st) {
  const R = rng(st.seed), [lo, hi] = st.range;
  const scale = []; for (let m = lo; m <= hi; m++) if (st.scale.includes(((m - st.key) % 12 + 12) % 12)) scale.push(m);
  const nearest = (m, set) => set.reduce((a, b) => Math.abs(b - m) < Math.abs(a - m) ? b : a);
  const bars = []; let cur = nearest((lo + hi) >> 1, scale);
  for (let b = 0; b < 8; b++) {
    if (b >= 4 && b <= 6) { bars.push(bars[b - 4].slice()); continue; } // repetition = hook
    const row = new Array(st.steps).fill(0), onsets = st.rhythm[b % st.rhythm.length].filter(x => x < st.steps);
    const tones = []; for (let m = lo; m <= hi; m++) if (st.chords[b].tones.some(t => (m - t) % 12 === 0)) tones.push(m);
    onsets.forEach((s, i) => {
      const strong = s % 4 === 0;
      if (strong || R() < 0.3) cur = nearest(cur + (R() < 0.5 ? -2 : 2) * (R() < 0.3 ? 2 : 1), tones);
      else { const k = scale.indexOf(nearest(cur, scale)); cur = scale[Math.max(0, Math.min(scale.length - 1, k + (R() < 0.5 ? -1 : 1)))]; }
      row[s] = cur;
    });
    if (b === 3) { const last = onsets[onsets.length - 1]; row[last] = nearest(cur, scale.filter(m => ((m - st.key) % 12 + 12) % 12 === 7)); }
    if (b === 7) { const last = onsets[onsets.length - 1]; row[last] = nearest(cur, scale.filter(m => ((m - st.key) % 12 + 12) % 12 === 0)); }
    bars.push(row);
  }
  return bars;
}
for (const k in STYLES) if (!STYLES[k].fixed) STYLES[k].melody = genMelody(STYLES[k]);

export class Sound {
  constructor() {
    this.ac = null;
    this.set = { on: true, music: 0.7, sfx: 0.9, amb: 0.5, voice: true };
    try { Object.assign(this.set, JSON.parse(localStorage.getItem('ct-sound') || '{}')); } catch {}
    this.mode = 'idle'; this.tempo = 1; this.step = 0; this.nextT = 0; this.roll = false;
    this.style = 'arcade';
  }
  setStyle(name) { if (STYLES[name] && name !== this.style) { this.style = name; this.step = 0; } }
  save() { try { localStorage.setItem('ct-sound', JSON.stringify(this.set)); } catch {} }

  // must be called from a user gesture
  unlock() {
    if (this.ac) { if (this.ac.state === 'suspended') this.ac.resume(); return; }
    let ac;
    try { ac = this.ac = new (window.AudioContext || window.webkitAudioContext)(); } catch { return; }
    const comp = ac.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4; comp.connect(ac.destination);
    this.master = ac.createGain(); this.master.connect(comp);
    // the cabinet speaker: positional
    const p = this.cab = ac.createPanner(); p.panningModel = 'HRTF'; p.distanceModel = 'inverse'; p.refDistance = 0.8; p.rolloffFactor = 1.2;
    this._pos(p, 0, 0.9, 0.3); p.connect(this.master);
    this.musicBus = ac.createGain(); this.musicBus.connect(p);
    this.duck = ac.createGain(); this.duck.connect(this.musicBus); // ducking under the grab
    this.sfxBus = ac.createGain(); this.sfxBus.connect(p);
    this.ambBus = ac.createGain(); this.ambBus.connect(this.master);
    const len = ac.sampleRate; const nb = this.noise = ac.createBuffer(1, len, ac.sampleRate); const d = nb.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this._continuous();
    this._ambience();
    this.apply();
    this.nextT = ac.currentTime + 0.1;
    this.timer = setInterval(() => this._schedule(), 25);
    document.addEventListener('visibilitychange', () => { if (!this.ac) return; document.hidden ? this.ac.suspend() : this.ac.resume(); });
  }

  apply() {
    if (!this.ac) return;
    const t = this.ac.currentTime, s = this.set;
    this.master.gain.setTargetAtTime(s.on ? 1 : 0, t, 0.05);
    this.musicBus.gain.setTargetAtTime(s.music * 0.9, t, 0.1);
    this.sfxBus.gain.setTargetAtTime(s.sfx, t, 0.05);
    this.ambBus.gain.setTargetAtTime(s.amb * 0.8, t, 0.2);
  }

  _pos(node, x, y, z) {
    if (node.positionX) { node.positionX.value = x; node.positionY.value = y; node.positionZ.value = z; } else node.setPosition(x, y, z);
  }

  // keep the listener at the camera (or headset)
  listen(cam) {
    if (!this.ac || !cam) return;
    const L = this.ac.listener, e = cam.matrixWorld.elements;
    const px = e[12], py = e[13], pz = e[14], fx = -e[8], fy = -e[9], fz = -e[10], ux = e[4], uy = e[5], uz = e[6];
    if (L.positionX) {
      const t = this.ac.currentTime;
      L.positionX.setTargetAtTime(px, t, 0.02); L.positionY.setTargetAtTime(py, t, 0.02); L.positionZ.setTargetAtTime(pz, t, 0.02);
      L.forwardX.setTargetAtTime(fx, t, 0.02); L.forwardY.setTargetAtTime(fy, t, 0.02); L.forwardZ.setTargetAtTime(fz, t, 0.02);
      L.upX.setTargetAtTime(ux, t, 0.02); L.upY.setTargetAtTime(uy, t, 0.02); L.upZ.setTargetAtTime(uz, t, 0.02);
    } else { L.setPosition(px, py, pz); L.setOrientation(fx, fy, fz, ux, uy, uz); }
  }

  // ---------- building blocks ----------
  _env(g, t, a, peak, dec, sus = 0, rel = 0.05, dur = 0) {
    g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + a);
    if (dur) { g.gain.setTargetAtTime(Math.max(sus, 0.0001), t + a, dec); g.gain.setTargetAtTime(0.0001, t + dur, rel); }
    else g.gain.setTargetAtTime(0.0001, t + a, dec);
  }
  _osc(type, f, t, dur, vol, bus, { a = 0.004, dec = 0.08, sus = 0, glide = 0, det = 0, lp = 0, vib = 0, trem = 0 } = {}) {
    const ac = this.ac, o = ac.createOscillator(), g = ac.createGain();
    if (type === 'pulse') { // 12.5% pulse, the NES lead
      if (!this._pw) { const n = 32, re = new Float32Array(n), im = new Float32Array(n); for (let k = 1; k < n; k++) im[k] = (2 / (k * Math.PI)) * Math.sin(k * Math.PI * 0.125) * 2; this._pw = ac.createPeriodicWave(re, im); }
      o.setPeriodicWave(this._pw);
    } else o.type = type;
    o.frequency.setValueAtTime(f, t); o.detune.value = det;
    if (vib) { const l = ac.createOscillator(), lg = ac.createGain(); l.frequency.value = vib; lg.gain.value = 14; l.connect(lg).connect(o.detune); l.start(t); l.stop(t + dur + 0.5); }
    if (glide) o.frequency.exponentialRampToValueAtTime(glide, t + dur);
    let out = o;
    if (lp) { const fl = ac.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = lp; o.connect(fl); out = fl; }
    if (trem) { const tg = ac.createGain(), l = ac.createOscillator(), lg = ac.createGain(); l.frequency.value = trem; lg.gain.value = 0.35; tg.gain.value = 0.65; l.connect(lg).connect(tg.gain); out.connect(tg); out = tg; l.start(t); l.stop(t + dur + 0.5); }
    out.connect(g); g.connect(bus);
    this._env(g, t, a, vol, dec, sus, 0.04, sus ? dur : 0);
    o.start(t); o.stop(t + dur + 0.5);
  }
  _noise(t, dur, vol, bus, type = 'bandpass', f = 1000, q = 1, dec = 0.05) {
    const ac = this.ac, s = ac.createBufferSource(), fl = ac.createBiquadFilter(), g = ac.createGain();
    s.buffer = this.noise; s.loop = true; fl.type = type; fl.frequency.value = f; fl.Q.value = q;
    s.connect(fl).connect(g).connect(bus);
    this._env(g, t, 0.002, vol, dec);
    s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.3);
  }

  // ---------- music (lookahead scheduler) ----------
  _schedule() {
    const ac = this.ac; if (!ac || ac.state !== 'running') return;
    const st = STYLES[this.style];
    const spb = 60 / ((st.bpm || 126) * this.tempo) / 4, steps = st.steps || 16;
    while (this.nextT < ac.currentTime + 0.12) {
      // swing: delay every off-16th
      const sw = st.swing ? (this.step % 2 ? (st.swing - 0.5) * 2 * spb : 0) : 0;
      if (st.fixed) this._playStep(this.step, this.nextT, spb); else this._playStyle(st, this.step, this.nextT + sw, spb);
      this.nextT += spb; this.step = (this.step + 1) % (steps * 8);
    }
  }
  _playStep(st, t, spb) {
    const bar = (st >> 4) % 8, s = st % 16, ch = CHORDS[bar], bus = this.duck;
    const idle = this.mode === 'idle';
    // lead (melody rests in attract mode for the first half of the loop)
    const n = LEAD[bar][s];
    if (n && !(idle && bar < 4)) {
      let k = 1; while (k < 3 && s + k < 16 && !LEAD[bar][s + k]) k++;
      const d = k * spb * 0.92;
      this._osc('square', N(n), t, d, 0.05, bus, { a: 0.005, dec: 0.12, sus: 0.03, lp: 2600 });
      this._osc('triangle', N(n), t, d, 0.04, bus, { a: 0.005, dec: 0.15, sus: 0.025, det: 7 });
    }
    // arpeggio
    const an = ch[1 + (ARP[s] % 3)] + (ARP[s] === 3 ? 12 : 0) + 12;
    this._osc('square', N(an), t, spb * 0.6, idle ? 0.014 : 0.018, bus, { a: 0.002, dec: 0.04, lp: 4200 });
    // bass
    if (s in BASS_STEPS) {
      const bn = ch[0] + BASS_STEPS[s];
      this._osc('triangle', N(bn), t, spb * 1.6, 0.16, bus, { a: 0.004, dec: 0.18 });
      this._osc('sine', N(bn - 12), t, spb * 1.6, 0.08, bus, { a: 0.004, dec: 0.2 });
    }
    if (idle && s % 2) return;
    // drums
    if (s === 0 || s === 8 || (bar % 2 && s === 10)) this._osc('sine', 150, t, 0.16, 0.42, bus, { a: 0.002, dec: 0.09, glide: 42 });
    if (s === 4 || s === 12) { this._noise(t, 0.14, 0.16, bus, 'bandpass', 1900, 0.8, 0.06); this._osc('triangle', 190, t, 0.1, 0.06, bus, { dec: 0.04 }); }
    this._noise(t, 0.03, s % 2 ? 0.025 : 0.05, bus, 'highpass', 7500, 0.7, s % 4 === 2 ? 0.05 : 0.018);
    // suspense roll while the claw carries
    if (this.roll) { this._noise(t, 0.06, 0.06, this.sfxBus, 'bandpass', 2200, 0.9, 0.025); this._noise(t + spb / 2, 0.06, 0.05, this.sfxBus, 'bandpass', 2200, 0.9, 0.025); }
  }

  // ---------- genre player ----------
  _lead(kind, m, t, d, bus, v = 1) {
    const f = N(m);
    switch (kind) {
      case 'bell': this._osc('sine', f, t, d, 0.06 * v, bus, { dec: 0.25 }); this._osc('sine', f * 2, t, d, 0.025 * v, bus, { dec: 0.12 }); this._osc('sine', f * 3.01, t, d, 0.012 * v, bus, { dec: 0.06 }); break;
      case 'calliope': this._osc('square', f, t, d, 0.035 * v, bus, { a: 0.01, dec: 0.2, sus: 0.03, lp: 2200, vib: 6.5 }); this._osc('triangle', f * 2, t, d, 0.03 * v, bus, { a: 0.01, dec: 0.2, sus: 0.025, vib: 6.5 }); break;
      case 'pluck': this._osc('triangle', f * 1.012, t, d, 0.09 * v, bus, { a: 0.002, dec: 0.18, glide: f }); this._osc('sawtooth', f, t, d, 0.02 * v, bus, { a: 0.002, dec: 0.06, lp: 2400 }); break;
      case 'saw': this._osc('sawtooth', f, t, d, 0.035 * v, bus, { a: 0.005, dec: 0.15, sus: 0.025, lp: 3200, det: -9 }); this._osc('sawtooth', f, t, d, 0.035 * v, bus, { a: 0.005, dec: 0.15, sus: 0.025, lp: 3200, det: 9 }); break;
      case 'vibes': this._osc('sine', f, t, d * 1.6, 0.07 * v, bus, { a: 0.003, dec: 0.45, trem: 5.5 }); this._osc('sine', f * 4, t, 0.1, 0.01 * v, bus, { dec: 0.03 }); break;
      case 'pulse': this._osc('pulse', f, t, d, 0.05 * v, bus, { a: 0.002, dec: 0.12, sus: 0.035 }); break;
      case 'piano': this._osc('triangle', f, t, d * 1.5, 0.07 * v, bus, { a: 0.002, dec: 0.35 }); this._osc('square', f, t, d, 0.018 * v, bus, { a: 0.002, dec: 0.08, lp: 2600 }); break;
      case 'dark': this._osc('square', f, t, d, 0.04 * v, bus, { a: 0.03, dec: 0.4, sus: 0.03, lp: 1300, vib: 4 }); this._osc('sawtooth', f / 2, t, d, 0.015 * v, bus, { a: 0.05, dec: 0.4, sus: 0.012, lp: 900 }); break;
    }
  }
  _bass(kind, m, t, d, bus) {
    const f = N(m);
    switch (kind) {
      case 'synth': case 'offbeat': this._osc('sawtooth', f, t, d, 0.07, bus, { a: 0.003, dec: 0.09, lp: 700 }); this._osc('sine', f, t, d, 0.08, bus, { dec: 0.1 }); break;
      case 'tuba': this._osc('square', f, t, d, 0.07, bus, { a: 0.015, dec: 0.18, lp: 420 }); this._osc('sine', f, t, d, 0.1, bus, { dec: 0.2 }); break;
      case 'soft': this._osc('sine', f, t, d, 0.14, bus, { a: 0.01, dec: 0.3 }); break;
      case 'walk': this._osc('sine', f, t, d, 0.15, bus, { a: 0.004, dec: 0.25 }); this._osc('triangle', f * 2, t, 0.06, 0.03, bus, { dec: 0.03 }); break;
      case 'nesTri': this._osc('triangle', f, t, d, 0.16, bus, { a: 0.001, dec: 0.12, sus: 0.1 }); break;
      case 'stride': this._osc('triangle', f, t, d, 0.12, bus, { a: 0.002, dec: 0.25 }); this._osc('square', f, t, d, 0.02, bus, { dec: 0.06, lp: 900 }); break;
      case 'drive': this._osc('sawtooth', f, t, d, 0.08, bus, { a: 0.003, dec: 0.1, lp: 520 }); break;
    }
  }
  _drum(kit, what, t, bus) {
    if (kit === 'none') return;
    if (what === 'kick') { if (kit === 'brush') this._osc('sine', 90, t, 0.12, 0.18, bus, { dec: 0.06, glide: 50 }); else if (kit === 'tom') this._osc('sine', 120, t, 0.25, 0.4, bus, { dec: 0.12, glide: 50 }); else this._osc('sine', kit === 'dance' ? 170 : 150, t, 0.18, kit === 'nes' ? 0.25 : 0.45, bus, { a: 0.002, dec: 0.09, glide: 40 }); }
    else if (what === 'snare') {
      if (kit === 'brush') this._noise(t, 0.3, 0.05, bus, 'bandpass', 3000, 0.5, 0.12);
      else if (kit === 'dance') for (let i = 0; i < 3; i++) this._noise(t + i * 0.012, 0.08, 0.1, bus, 'bandpass', 1400, 0.9, 0.035);
      else if (kit === 'tom') { this._osc('sine', 160, t, 0.25, 0.25, bus, { dec: 0.12, glide: 90 }); this._noise(t, 0.12, 0.08, bus, 'bandpass', 1500, 0.8, 0.06); }
      else this._noise(t, 0.12, kit === 'nes' ? 0.12 : 0.1, bus, kit === 'nes' ? 'highpass' : 'bandpass', kit === 'nes' ? 2000 : 1900, 0.8, 0.05);
    } else if (what === 'hat') {
      if (kit === 'brush') this._noise(t, 0.08, 0.02, bus, 'highpass', 6000, 0.5, 0.05);
      else this._noise(t, 0.04, kit === 'dance' ? 0.05 : 0.03, bus, 'highpass', kit === 'nes' ? 9000 : 7500, 0.7, kit === 'dance' ? 0.045 : 0.02);
    }
  }
  _playStyle(st, step, t, spb) {
    const S = st.steps, bar = Math.floor(step / S) % 8, s = step % S, c = st.chords[bar], bus = this.duck, idle = this.mode === 'idle';
    // lead
    const n = st.melody[bar][s];
    if (n && !(idle && bar < 4)) { let k = 1; while (k < 4 && s + k < S && !st.melody[bar][s + k]) k++; this._lead(st.lead, n, t, k * spb * 0.9, bus); }
    // accompaniment
    if (st.comp === 'oompah') { // waltz: bass on 1, chord on 2 and 3
      if (s === 0) this._bass(st.bass, c.root, t, spb * 3, bus);
      if (s === 4 || s === 8) c.tones.slice(0, 3).forEach(m => this._lead('calliope', m, t, spb * 2, bus, 0.35));
    } else if (st.comp === 'stride') { // stride: bass on 1 & 3, chord on 2 & 4
      if (s === 0) this._bass('stride', c.root, t, spb * 3, bus);
      if (s === 8) this._bass('stride', c.root + 7, t, spb * 3, bus);
      if (s === 4 || s === 12) c.tones.forEach(m => this._lead('piano', m, t, spb * 2, bus, 0.3));
    } else if (st.bass === 'walk') { // walking bass: quarter notes, approach the next root
      if (s % 4 === 0) { const nxt = st.chords[(bar + 1) % 8].root, q = s / 4; const notes = [c.root, c.root + 4, c.root + 7, nxt + (nxt > c.root ? -1 : 1)]; this._bass('walk', notes[q], t, spb * 3.5, bus); }
      if (s === 6 || s === 14) c.tones.forEach(m => this._lead('vibes', m - 12, t, spb * 2, bus, 0.25));
    } else if (st.bassSteps && s in st.bassSteps) this._bass(st.bass, c.root + st.bassSteps[s], t, spb * (st.bass === 'soft' ? 3 : 1.5), bus);
    if (st.arp) {
      const every = st.arp === 'slow' ? 2 : 1;
      if (s % every === 0) { const tn = c.tones[(s / every) % c.tones.length] + 12; this._lead(st.arp === 'pluck' ? 'pluck' : st.lead === 'pulse' ? 'pulse' : 'bell', tn, t, spb * 0.8, bus, idle ? 0.2 : 0.28); }
    }
    if (idle && s % 2) return;
    if (st.kick.includes(s)) this._drum(st.drums, 'kick', t, bus);
    if (st.snare.includes(s)) this._drum(st.drums, 'snare', t, bus);
    if (st.hat.includes(s)) this._drum(st.drums, 'hat', t, bus);
    if (this.roll) this._noise(t, 0.06, 0.06, this.sfxBus, 'bandpass', 2200, 0.9, 0.025);
  }

  // ---------- continuous machine sounds ----------
  _continuous() {
    const ac = this.ac;
    const mk = (type, f, lp) => { const o = ac.createOscillator(), fl = ac.createBiquadFilter(), g = ac.createGain(); o.type = type; o.frequency.value = f; fl.type = 'lowpass'; fl.frequency.value = lp; g.gain.value = 0; o.connect(fl).connect(g).connect(this.sfxBus); o.start(); return { o, fl, g }; };
    this.gantry = mk('sawtooth', 90, 700); this.whine = mk('sine', 900, 4000);
    this.winch = mk('square', 140, 520);
    this.coil = mk('square', 120, 420); this.coil2 = mk('sine', 60, 400); // mains-frequency buzz
    const s = ac.createBufferSource(), fl = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = this.noise; s.loop = true; fl.type = 'bandpass'; fl.frequency.value = 2400; fl.Q.value = 2; g.gain.value = 0;
    s.connect(fl).connect(g).connect(this.sfxBus); s.start(); this.rattle = { g, fl };
  }

  // called every frame
  update({ speed = 0, winch = 0, load = 0, volt = 0, timeLeft = 99, phase = 'idle', cam = null }) {
    if (!this.ac) return;
    const t = this.ac.currentTime, k = 0.03;
    const sp = Math.min(1, speed / 0.25);
    this.gantry.g.gain.setTargetAtTime(sp * 0.05, t, k); this.gantry.o.frequency.setTargetAtTime(70 + sp * 120, t, k);
    this.whine.g.gain.setTargetAtTime(sp * 0.012, t, k); this.whine.o.frequency.setTargetAtTime(600 + sp * 900, t, k);
    const w = winch ? 1 : 0, up = winch > 0;
    this.winch.g.gain.setTargetAtTime(w * 0.04, t, k);
    this.winch.o.frequency.setTargetAtTime(up ? 175 - Math.min(40, load * 18) : 130, t, 0.06); // motor bogs under load
    this.rattle.g.gain.setTargetAtTime(w * 0.02 + sp * 0.01, t, k);
    const c = Math.min(1, (volt / 48) ** 2);
    this.coil.g.gain.setTargetAtTime(c * 0.07, t, 0.02); this.coil2.g.gain.setTargetAtTime(c * 0.09, t, 0.02);
    this.coil.fl.frequency.setTargetAtTime(250 + c * 900, t, 0.02);
    // music: hurry in the last 10 s, duck under the grab
    const aiming = phase === 'aim' || phase === 'shotX' || phase === 'shotZ';
    this.tempo = aiming && timeLeft <= 10 ? 1.25 : 1;
    const grab = ['drop', 'close', 'rise', 'carry', 'release', 'settle'].includes(phase);
    this.duck.gain.setTargetAtTime(grab ? 0.35 : this.mode === 'idle' ? 0.6 : 1, t, 0.15);
    this.roll = phase === 'rise' || phase === 'carry';
    if (aiming) {
      const sec = Math.ceil(timeLeft);
      if (sec !== this._lastSec && sec <= 5 && sec > 0) this.beep(sec === 1 ? 1320 : 1000);
      this._lastSec = sec;
    } else this._lastSec = null;
    if (cam) this.listen(cam);
  }

  // ---------- one-shot effects ----------
  coin() {
    if (!this.ac) return; const t = this.ac.currentTime, b = this.sfxBus;
    for (const [dt, f] of [[0, 1], [0.07, 0.94], [0.16, 1.05]]) for (const p of [2093, 3720, 5210, 6900]) this._osc('sine', p * f, t + dt, 0.25, 0.03 / (1 + dt * 4), b, { a: 0.001, dec: 0.07 });
    this._osc('sine', 180, t + 0.24, 0.15, 0.12, b, { dec: 0.05, glide: 90 }); // coin box
    this._osc('square', 1568, t + 0.3, 0.1, 0.035, b, { dec: 0.06, lp: 5000 });
    this._osc('square', 2093, t + 0.38, 0.18, 0.035, b, { dec: 0.1, lp: 5000 });
    this.mode = 'play';
  }
  beep(f = 1000) { if (!this.ac) return; this._osc('square', f, this.ac.currentTime, 0.09, 0.05, this.sfxBus, { dec: 0.05, lp: 4000 }); }
  clack() { // coil engages
    if (!this.ac) return; const t = this.ac.currentTime;
    this._noise(t, 0.05, 0.25, this.sfxBus, 'bandpass', 3200, 1.5, 0.015);
    this._osc('square', 220, t, 0.06, 0.08, this.sfxBus, { dec: 0.02, lp: 1200 });
  }
  thump() { if (!this.ac) return; const t = this.ac.currentTime; this._osc('sine', 110, t, 0.15, 0.2, this.sfxBus, { dec: 0.05, glide: 60 }); this._noise(t, 0.08, 0.06, this.sfxBus, 'lowpass', 600, 0.7, 0.04); }
  release() { // coil lets go + spring
    if (!this.ac) return; const t = this.ac.currentTime;
    this._noise(t, 0.05, 0.18, this.sfxBus, 'bandpass', 2200, 1.2, 0.02);
    this._osc('triangle', 520, t + 0.02, 0.3, 0.03, this.sfxBus, { dec: 0.12, glide: 380 });
  }
  prize() { // prize hits the chute + door flap, then fanfare
    if (!this.ac) return; const t = this.ac.currentTime, b = this.sfxBus;
    this._osc('sine', 90, t, 0.2, 0.3, b, { dec: 0.08, glide: 50 });
    for (let i = 0; i < 5; i++) this._noise(t + 0.08 + i * 0.035, 0.04, 0.08 / (1 + i), b, 'bandpass', 900, 2, 0.02);
    const f = [72, 76, 79, 84, 79, 84, 88];
    f.forEach((n, i) => { this._osc('square', N(n), t + 0.35 + i * 0.09, i === f.length - 1 ? 0.6 : 0.1, 0.05, b, { dec: i === f.length - 1 ? 0.3 : 0.07, lp: 5000 }); this._osc('triangle', N(n + 12), t + 0.35 + i * 0.09, 0.12, 0.03, b, { dec: 0.06 }); });
    for (let i = 0; i < 10; i++) this._osc('sine', 2600 + Math.random() * 2400, t + 1 + i * 0.05, 0.2, 0.015, b, { dec: 0.06 });
    this.say('Congratulations!');
  }
  lose(dropped) {
    if (!this.ac) return; const t = this.ac.currentTime + (dropped ? 0 : 0.1), b = this.sfxBus;
    if (dropped) this.thump();
    [[67, 0.25], [66, 0.25], [65, 0.25], [64, 0.6]].reduce((tt, [n, d]) => { this._osc('square', N(n - 12), tt, d, 0.045, b, { a: 0.01, dec: d * 0.6, sus: 0.03, lp: 1400 }); return tt + d * 0.8; }, t + 0.2);
    this.say('Try again!');
  }
  payout() { if (!this.ac) return; const t = this.ac.currentTime; [523, 659, 784, 1047].forEach((f, i) => this._osc('triangle', f, t + i * 0.07, 0.12, 0.05, this.sfxBus, { dec: 0.08 })); }
  idle() { this.mode = 'idle'; }

  say(text) {
    if (!this.set.on || !this.set.voice || !('speechSynthesis' in window)) return;
    try {
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text); u.pitch = 1.7; u.rate = 1.08; u.volume = Math.min(1, this.set.sfx);
      speechSynthesis.speak(u);
    } catch {}
  }

  // ---------- arcade ambience ----------
  _ambience() {
    const ac = this.ac;
    // crowd murmur: band-limited noise with slow swells
    const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(), lfo = ac.createOscillator(), lg = ac.createGain();
    s.buffer = this.noise; s.loop = true; f.type = 'bandpass'; f.frequency.value = 520; f.Q.value = 0.6; g.gain.value = 0.05;
    lfo.frequency.value = 0.13; lg.gain.value = 0.02; lfo.connect(lg).connect(g.gain);
    s.connect(f).connect(g).connect(this.ambBus); s.start(); lfo.start();
    const hum = ac.createOscillator(), hg = ac.createGain(); hum.type = 'sine'; hum.frequency.value = 58; hg.gain.value = 0.015; hum.connect(hg).connect(this.ambBus); hum.start();
    // neighbouring machines doing their thing
    const tick = () => {
      if (this.ac && this.ac.state === 'running') {
        const t = ac.currentTime, pan = ac.createStereoPanner(), g2 = ac.createGain();
        pan.pan.value = Math.random() < 0.5 ? -0.8 : 0.8; g2.gain.value = 0.35; g2.connect(pan).connect(this.ambBus);
        const r = Math.random();
        if (r < 0.55) { const n = 4 + Math.floor(Math.random() * 5), base = Math.random() < 0.5 ? 0 : 5; for (let i = 0; i < n; i++) this._osc('square', N(PENTA[(Math.random() * PENTA.length) | 0] + base), t + i * 0.09, 0.08, 0.03, g2, { dec: 0.05, lp: 3000 }); }
        else if (r < 0.8) { for (const p of [2093, 3720, 5210]) this._osc('sine', p, t, 0.2, 0.02, g2, { dec: 0.06 }); }
        else { this._osc('sawtooth', 220, t, 0.6, 0.02, g2, { dec: 0.3, glide: 660, lp: 1800 }); }
      }
      this.ambT = setTimeout(tick, 2500 + Math.random() * 6000);
    };
    this.ambT = setTimeout(tick, 1500);
  }
}
