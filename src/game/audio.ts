export class AudioEngine {
  private ctx: AudioContext | null = null;
  private introMaster: GainNode | null = null;
  private introCleanupTimer: number | null = null;
  public muted = false;

  public init(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
    } catch {
      this.ctx = null;
    }
  }

  private tone(
    freq: number,
    dur: number,
    type: OscillatorType = 'sine',
    vol = 0.2,
    delay = 0
  ): void {
    if (this.muted || !this.ctx) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.008, t0 + dur);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(t0);
    osc.stop(t0 + dur);
  }

  public stopIntro(): void {
    if (this.introCleanupTimer !== null) {
      window.clearTimeout(this.introCleanupTimer);
      this.introCleanupTimer = null;
    }
    if (!this.ctx || !this.introMaster) return;
    const master = this.introMaster;
    this.introMaster = null;
    try {
      const now = this.ctx.currentTime;
      master.gain.cancelScheduledValues(now);
      master.gain.setValueAtTime(Math.max(0.0001, master.gain.value), now);
      master.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);
      window.setTimeout(() => {
        try {
          master.disconnect();
        } catch {
          // ignore
        }
      }, 170);
    } catch {
      // ignore
    }
  }

  public introJingle(): void {
    if (this.muted) return;
    this.init();
    if (!this.ctx) return;
    const ctx = this.ctx;
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }
    this.stopIntro();

    const master = ctx.createGain();
    master.gain.setValueAtTime(0.88, ctx.currentTime);
    master.connect(ctx.destination);
    this.introMaster = master;

    const comp = ctx.createDynamicsCompressor();
    comp.threshold.setValueAtTime(-14, ctx.currentTime);
    comp.knee.setValueAtTime(12, ctx.currentTime);
    comp.ratio.setValueAtTime(4.5, ctx.currentTime);
    comp.attack.setValueAtTime(0.004, ctx.currentTime);
    comp.release.setValueAtTime(0.18, ctx.currentTime);
    comp.connect(master);

    // 1989 Stereo Plate/Hall Reverb IR
    const makeImpulse = (seconds: number, decay: number, gated = false): AudioBuffer => {
      const len = Math.max(1, Math.floor(ctx.sampleRate * seconds));
      const buf = ctx.createBuffer(2, len, ctx.sampleRate);
      for (let ch = 0; ch < 2; ch++) {
        const data = buf.getChannelData(ch);
        for (let i = 0; i < len; i++) {
          const p = i / len;
          const env = gated ? (p < 0.72 ? Math.pow(1 - p * 0.45, decay) : 0) : Math.pow(1 - p, decay);
          data[i] = (Math.random() * 2 - 1) * env;
        }
      }
      return buf;
    };

    const hallVerb = ctx.createConvolver();
    hallVerb.buffer = makeImpulse(1.4, 2.8, false);
    const hallSend = ctx.createGain();
    hallSend.gain.setValueAtTime(0.32, ctx.currentTime);
    hallVerb.connect(hallSend);
    hallSend.connect(comp);

    const gatedVerb = ctx.createConvolver();
    gatedVerb.buffer = makeImpulse(0.24, 1.4, true);
    const gatedSend = ctx.createGain();
    gatedSend.gain.setValueAtTime(0.52, ctx.currentTime);
    gatedVerb.connect(gatedSend);
    gatedSend.connect(comp);

    // Shared white noise buffer for whoosh & 80s electronic drums
    const noiseLen = Math.floor(ctx.sampleRate * 1.5);
    const noiseBuf = ctx.createBuffer(1, noiseLen, ctx.sampleRate);
    const nData = noiseBuf.getChannelData(0);
    for (let i = 0; i < noiseLen; i++) nData[i] = Math.random() * 2 - 1;

    const t0 = ctx.currentTime + 0.04;

    const playWhoosh = (at: number, dur: number) => {
      const src = ctx.createBufferSource();
      src.buffer = noiseBuf;
      const flt = ctx.createBiquadFilter();
      flt.type = 'bandpass';
      flt.Q.setValueAtTime(2.6, at);
      flt.frequency.setValueAtTime(240, at);
      flt.frequency.exponentialRampToValueAtTime(3400, at + dur * 0.65);
      flt.frequency.exponentialRampToValueAtTime(950, at + dur);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, at);
      g.gain.linearRampToValueAtTime(0.14, at + dur * 0.42);
      g.gain.exponentialRampToValueAtTime(0.0005, at + dur);
      src.connect(flt);
      flt.connect(g);
      g.connect(comp);
      g.connect(hallVerb);
      src.start(at);
      src.stop(at + dur + 0.05);
    };

    const playDX7Bell = (freq: number, at: number, dur: number, vol: number) => {
      const car = ctx.createOscillator();
      const mod = ctx.createOscillator();
      const modGain = ctx.createGain();
      const g = ctx.createGain();
      car.type = 'sine';
      mod.type = 'sine';
      car.frequency.setValueAtTime(freq, at);
      mod.frequency.setValueAtTime(freq * 3.5, at);
      modGain.gain.setValueAtTime(freq * 2.1, at);
      modGain.gain.exponentialRampToValueAtTime(Math.max(1, freq * 0.12), at + Math.min(0.28, dur));
      g.gain.setValueAtTime(0.0001, at);
      g.gain.linearRampToValueAtTime(vol, at + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0005, at + dur);
      mod.connect(modGain);
      modGain.connect(car.frequency);
      car.connect(g);
      g.connect(comp);
      g.connect(hallVerb);
      car.start(at);
      mod.start(at);
      car.stop(at + dur + 0.05);
      mod.stop(at + dur + 0.05);
    };

    const playSynthBrass = (
      freq: number,
      at: number,
      dur: number,
      vol: number,
      vibrato = false
    ) => {
      const o1 = ctx.createOscillator();
      const o2 = ctx.createOscillator();
      o1.type = 'sawtooth';
      o2.type = 'sawtooth';
      o1.frequency.setValueAtTime(freq * 0.996, at);
      o2.frequency.setValueAtTime(freq * 1.004, at);

      let lfo: OscillatorNode | null = null;
      if (vibrato && dur > 0.25) {
        lfo = ctx.createOscillator();
        const lfoGain = ctx.createGain();
        lfo.frequency.setValueAtTime(5.6, at);
        lfoGain.gain.setValueAtTime(0, at);
        lfoGain.gain.linearRampToValueAtTime(freq * 0.009, at + 0.18);
        lfo.connect(lfoGain);
        lfoGain.connect(o1.frequency);
        lfoGain.connect(o2.frequency);
        lfo.start(at);
        lfo.stop(at + dur + 0.06);
      }

      const flt = ctx.createBiquadFilter();
      flt.type = 'lowpass';
      flt.Q.setValueAtTime(2.2, at);
      flt.frequency.setValueAtTime(420, at);
      flt.frequency.exponentialRampToValueAtTime(Math.min(5400, freq * 6.5), at + 0.045);
      flt.frequency.exponentialRampToValueAtTime(Math.min(2800, freq * 3.4), at + dur);

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, at);
      g.gain.linearRampToValueAtTime(vol, at + 0.022);
      g.gain.setValueAtTime(vol * 0.88, Math.max(at + 0.03, at + dur - 0.09));
      g.gain.exponentialRampToValueAtTime(0.0005, at + dur);

      o1.connect(flt);
      o2.connect(flt);
      flt.connect(g);
      g.connect(comp);
      g.connect(hallVerb);
      o1.start(at);
      o2.start(at);
      o1.stop(at + dur + 0.05);
      o2.stop(at + dur + 0.05);
    };

    const playSlapBass = (freq: number, at: number, dur: number, vol = 0.26) => {
      const osc = ctx.createOscillator();
      const sub = ctx.createOscillator();
      osc.type = 'sawtooth';
      sub.type = 'triangle';
      osc.frequency.setValueAtTime(freq, at);
      sub.frequency.setValueAtTime(freq, at);

      const flt = ctx.createBiquadFilter();
      flt.type = 'lowpass';
      flt.Q.setValueAtTime(3.6, at);
      flt.frequency.setValueAtTime(1450, at);
      flt.frequency.exponentialRampToValueAtTime(210, at + Math.min(0.14, dur));

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, at);
      g.gain.linearRampToValueAtTime(vol, at + 0.007);
      g.gain.exponentialRampToValueAtTime(0.001, at + dur);

      osc.connect(flt);
      sub.connect(flt);
      flt.connect(g);
      g.connect(comp);
      osc.start(at);
      sub.start(at);
      osc.stop(at + dur + 0.03);
      sub.stop(at + dur + 0.03);
    };

    const playKick = (at: number, vol = 0.38) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(148, at);
      osc.frequency.exponentialRampToValueAtTime(44, at + 0.11);
      g.gain.setValueAtTime(vol, at);
      g.gain.exponentialRampToValueAtTime(0.001, at + 0.18);
      osc.connect(g);
      g.connect(comp);
      osc.start(at);
      osc.stop(at + 0.2);
    };

    const playSnare = (at: number, vol = 0.24) => {
      // 80s Gated-reverb snare crack
      const n = ctx.createBufferSource();
      n.buffer = noiseBuf;
      const hp = ctx.createBiquadFilter();
      hp.type = 'bandpass';
      hp.frequency.setValueAtTime(1750, at);
      hp.Q.setValueAtTime(0.9, at);
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(vol, at);
      ng.gain.exponentialRampToValueAtTime(0.001, at + 0.16);
      n.connect(hp);
      hp.connect(ng);
      ng.connect(comp);
      ng.connect(gatedVerb);
      n.start(at);
      n.stop(at + 0.18);

      const body = ctx.createOscillator();
      const bg = ctx.createGain();
      body.type = 'triangle';
      body.frequency.setValueAtTime(210, at);
      body.frequency.exponentialRampToValueAtTime(112, at + 0.08);
      bg.gain.setValueAtTime(vol * 0.75, at);
      bg.gain.exponentialRampToValueAtTime(0.001, at + 0.1);
      body.connect(bg);
      bg.connect(comp);
      body.start(at);
      body.stop(at + 0.12);
    };

    const playHat = (at: number, open = false, vol = 0.08) => {
      const n = ctx.createBufferSource();
      n.buffer = noiseBuf;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(7200, at);
      const g = ctx.createGain();
      const d = open ? 0.19 : 0.045;
      g.gain.setValueAtTime(vol, at);
      g.gain.exponentialRampToValueAtTime(0.0008, at + d);
      n.connect(hp);
      hp.connect(g);
      g.connect(comp);
      n.start(at);
      n.stop(at + d + 0.02);
    };

    const playChoirHook = (freq: number, at: number, dur: number, vol = 0.14) => {
      const o1 = ctx.createOscillator();
      const o2 = ctx.createOscillator();
      o1.type = 'sawtooth';
      o2.type = 'triangle';
      o1.frequency.setValueAtTime(freq * 0.997, at);
      o2.frequency.setValueAtTime(freq * 1.003, at);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1050, at);
      bp.Q.setValueAtTime(1.5, at);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, at);
      g.gain.linearRampToValueAtTime(vol, at + 0.035);
      g.gain.exponentialRampToValueAtTime(0.0008, at + dur);
      o1.connect(bp);
      o2.connect(bp);
      bp.connect(g);
      g.connect(comp);
      g.connect(hallVerb);
      o1.start(at);
      o2.start(at);
      o1.stop(at + dur + 0.04);
      o2.stop(at + dur + 0.04);
    };

    // Frequencies in Eb Major (118 BPM · 1989 French TV Ad)
    const Bb1 = 58.27;
    const C2 = 65.41;
    const Eb2 = 77.78;
    const G2 = 98.0;
    const Ab2 = 103.83;
    const Bb2 = 116.54;
    const Eb3 = 155.56;
    const F3 = 174.61;
    const G3 = 196.0;
    const Ab3 = 207.65;
    const Bb3 = 233.08;
    const C4 = 261.63;
    const D4 = 293.66;
    const Eb4 = 311.13;
    const F4 = 349.23;
    const G4 = 392.0;
    const Ab4 = 415.3;
    const Bb4 = 466.16;
    const C5 = 523.25;
    const D5 = 587.33;
    const Eb5 = 622.25;
    const F5 = 698.46;
    const G5 = 783.99;
    const Bb5 = 932.33;
    const D6 = 1174.66;
    const Eb6 = 1244.51;
    const F6 = 1396.91;

    // 1. 0.00s - 0.65s: Neon HOTEL logo shimmer + metallic whoosh
    playWhoosh(t0, 0.9);
    [Eb5, G5, Bb5, D6, F6].forEach((f, idx) => {
      playDX7Bell(f, t0 + 0.06 + idx * 0.09, 0.72, 0.09);
    });
    playKick(t0 + 0.56, 0.34);

    // 2. 0.60s - 1.95s: Opening Fanfare (G4 -> Bb4 -> Eb5 over Eb Major pad)
    playSynthBrass(Eb3, t0 + 0.60, 1.32, 0.09);
    playSynthBrass(Bb3, t0 + 0.60, 1.32, 0.08);
    playSynthBrass(G4, t0 + 0.60, 0.23, 0.14);
    playDX7Bell(G5, t0 + 0.60, 0.28, 0.08);

    playSynthBrass(Bb4, t0 + 0.85, 0.23, 0.15);
    playDX7Bell(Bb5, t0 + 0.85, 0.28, 0.08);

    playSynthBrass(Eb5, t0 + 1.10, 0.84, 0.18, true);
    playDX7Bell(Eb6, t0 + 1.10, 0.90, 0.09);
    playSnare(t0 + 1.10, 0.22);

    // Drum pickup fill into the 118 BPM groove
    playSnare(t0 + 1.72, 0.15);
    playSnare(t0 + 1.85, 0.19);
    playSnare(t0 + 1.97, 0.24);

    // 3. 2.03s - 4.45s: Upbeat 1989 Corporate Funk Groove (118 BPM)
    const beat = 60 / 118; // ~0.5085s
    const g0 = t0 + 2.04;

    // Drums: 4.5 beats of driving kick + gated snare + crisp 16th hats
    [0, 1.5, 2.0, 3.5, 4.0].forEach((b) => playKick(g0 + b * beat, 0.36));
    [1.0, 3.0, 4.25, 4.5].forEach((b, idx) =>
      playSnare(g0 + b * beat, idx >= 2 ? 0.22 : 0.26)
    );
    for (let s = 0; s < 18; s++) {
      const open = s % 4 === 2 && s > 4;
      playHat(g0 + s * (beat * 0.25), open, s % 2 === 0 ? 0.075 : 0.042);
    }

    // Slap bassline: Eb - Eb - Bb - C - Eb - G - Ab - Bb
    const bassSeq: [number, number, number][] = [
      [Eb2, 0.0, 0.22],
      [Eb2, 0.5, 0.22],
      [Bb1, 1.5, 0.22],
      [C2, 2.0, 0.22],
      [Eb2, 2.5, 0.22],
      [G2, 3.0, 0.22],
      [Ab2, 3.5, 0.22],
      [Bb2, 4.0, 0.35],
    ];
    bassSeq.forEach(([freq, b, d]) => playSlapBass(freq, g0 + b * beat, d, 0.27));

    // Off-beat Synth Brass Stabs (EbMaj7 -> AbMaj7 -> Bb7sus4)
    const stabs: { b: number; notes: number[]; dur: number }[] = [
      { b: 0.75, notes: [G3, Bb3, D4, Eb4], dur: 0.16 },
      { b: 1.75, notes: [G3, Bb3, D4, Eb4], dur: 0.16 },
      { b: 2.75, notes: [Ab3, C4, Eb4, G4], dur: 0.16 },
      { b: 3.75, notes: [Bb3, Eb4, F4, Ab4], dur: 0.22 },
    ];
    stabs.forEach((st) => {
      st.notes.forEach((n) => playSynthBrass(n, g0 + st.b * beat, st.dur, 0.075));
    });

    // Bright DX7 + Brass Lead Hook
    const lead: [number, number, number][] = [
      [Eb5, 0.0, 0.36],
      [G5, 1.0, 0.28],
      [F5, 1.75, 0.26],
      [Eb5, 2.5, 0.24],
      [Bb4, 3.0, 0.22],
      [C5, 3.5, 0.22],
      [D5, 4.0, 0.36],
    ];
    lead.forEach(([f, b, d]) => {
      playSynthBrass(f, g0 + b * beat, d, 0.11);
      playDX7Bell(f, g0 + b * beat, d + 0.12, 0.085);
    });

    // 4. 4.55s - 6.08s: Iconic "MB!" Harmonized Jingle Hook (Bb4 -> Eb5) + Triumphal EbMaj9 Finale
    const f0 = t0 + 4.58;
    playKick(f0, 0.38);
    playSnare(f0, 0.26);
    [Bb3, D4, F4, Ab4].forEach((n) => playSynthBrass(n, f0, 0.30, 0.08));
    playSlapBass(Bb1, f0, 0.30, 0.26);

    // "M..." (Bb4 harmonized)
    const mb1 = t0 + 4.94;
    playKick(mb1, 0.34);
    playSynthBrass(Bb4, mb1, 0.25, 0.15);
    playChoirHook(Bb4, mb1, 0.26, 0.15);
    playChoirHook(G4, mb1, 0.26, 0.10);
    playDX7Bell(Bb5, mb1, 0.35, 0.10);

    // "B!" (Eb5 harmonized + huge EbMaj9 synth brass & sparkle chord)
    const mb2 = t0 + 5.20;
    playKick(mb2, 0.42);
    playSnare(mb2, 0.28);
    playHat(mb2, true, 0.11);
    playSlapBass(Eb2, mb2, 0.72, 0.28);
    [Eb3, G3, Bb3, F4].forEach((n) => playSynthBrass(n, mb2, 0.90, 0.085));
    playSynthBrass(Eb5, mb2, 0.92, 0.18, true);
    playChoirHook(Eb5, mb2, 0.82, 0.16);
    playChoirHook(Bb4, mb2, 0.82, 0.11);
    [Eb5, G5, Bb5, Eb6].forEach((f, idx) => {
      playDX7Bell(f, mb2 + idx * 0.035, 0.88, 0.095);
    });

    this.introCleanupTimer = window.setTimeout(() => {
      this.introCleanupTimer = null;
      this.introMaster = null;
      try {
        master.disconnect();
      } catch {
        // ignore
      }
    }, 6400);
  }

  public sweep(): void {
    if (this.muted || !this.ctx) return;
    const t0 = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(90, t0);
    osc.frequency.exponentialRampToValueAtTime(420, t0 + 1.5);
    gain.gain.setValueAtTime(0.05, t0);
    gain.gain.exponentialRampToValueAtTime(0.004, t0 + 1.7);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(t0);
    osc.stop(t0 + 1.8);
  }

  public dice(): void {
    for (let i = 0; i < 6; i++) {
      this.tone(190 + Math.random() * 380, 0.045, 'square', 0.09, i * 0.055);
    }
  }

  public cash(): void {
    this.tone(880, 0.09, 'sine', 0.18, 0);
    this.tone(1320, 0.15, 'sine', 0.18, 0.09);
  }

  public build(): void {
    [320, 440, 620, 780].forEach((f, i) => {
      this.tone(f, 0.11, 'triangle', 0.22, i * 0.09);
    });
  }

  public err(): void {
    this.tone(175, 0.16, 'sawtooth', 0.15, 0);
    this.tone(135, 0.28, 'sawtooth', 0.15, 0.14);
  }

  public horn(): void {
    this.tone(440, 0.08, 'triangle', 0.12, 0);
    this.tone(554, 0.14, 'triangle', 0.12, 0.08);
  }

  public gavel(): void {
    this.tone(160, 0.08, 'triangle', 0.24, 0);
    this.tone(95, 0.12, 'sine', 0.28, 0.02);
  }

  public stamp(granted: boolean): void {
    this.tone(120, 0.10, 'square', 0.18, 0);
    if (granted) {
      this.tone(660, 0.14, 'triangle', 0.16, 0.08);
    } else {
      this.tone(165, 0.22, 'sawtooth', 0.14, 0.08);
    }
  }

  public sold(): void {
    [523, 659, 988].forEach((f, i) => {
      this.tone(f, 0.14, 'triangle', 0.18, i * 0.075);
    });
  }

  public firework(): void {
    const f = 540 + Math.random() * 680;
    this.tone(f, 0.09, 'sine', 0.08, 0);
    this.tone(f * 1.4, 0.12, 'triangle', 0.06, 0.04);
  }

  public win(): void {
    [523, 659, 784, 1047, 1319].forEach((f, i) => {
      this.tone(f, 0.35, 'triangle', 0.2, i * 0.14);
    });
  }
}
