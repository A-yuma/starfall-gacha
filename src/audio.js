// Synthesized Web Audio API sound effects (no external audio assets required)
window.GameAudio = (() => {
  let ctx = null;
  let muted = false;

  function getCtx() {
    if (muted) return null;
    if (!ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) ctx = new AudioCtx();
    }
    if (ctx && ctx.state === "suspended") {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function playTone(freq, duration, type = "sine", gainVal = 0.08, delay = 0) {
    const c = getCtx();
    if (!c) return;
    const now = c.currentTime + delay;
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(gainVal, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(c.destination);
    osc.start(now);
    osc.stop(now + duration);
  }

  return {
    isMuted: () => muted,
    toggleMute: () => {
      muted = !muted;
      return muted;
    },
    click: () => playTone(540, 0.06, "triangle", 0.06),
    hit: () => playTone(160, 0.07, "sawtooth", 0.05),
    crit: () => {
      playTone(420, 0.08, "square", 0.07);
      playTone(680, 0.11, "triangle", 0.07, 0.04);
    },
    skill: () => {
      playTone(392, 0.12, "triangle", 0.08);
      playTone(523, 0.14, "triangle", 0.08, 0.06);
      playTone(784, 0.22, "sine", 0.09, 0.12);
    },
    cashRegister: () => {
      // Classic "cha-ching!" sound
      playTone(987.77, 0.1, "sine", 0.1, 0);
      playTone(1318.51, 0.3, "sine", 0.12, 0.08);
    },
    gachaRoll: () => {
      [330, 392, 494, 587, 659].forEach((f, idx) => {
        playTone(f, 0.12, "sine", 0.07, idx * 0.06);
      });
    },
    gachaRainbow: () => {
      [523, 659, 784, 1046, 1318].forEach((f, idx) => {
        playTone(f, 0.26, "triangle", 0.1, idx * 0.08);
      });
    },
    levelUp: () => {
      playTone(440, 0.1, "triangle", 0.08, 0);
      playTone(554, 0.1, "triangle", 0.08, 0.07);
      playTone(659, 0.22, "triangle", 0.09, 0.14);
    },
  };
})();
