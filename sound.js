// Simple built-in sound effects using the browser's Web Audio API.
// No MP3 files needed!

window.SoundFX = (function () {
  let ctx = null;
  let muted = false;

  function ensureContext() {
    if (!ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        ctx = new AudioCtx();
      }
    }
    if (ctx && ctx.state === "suspended") {
      ctx.resume();
    }
    return ctx;
  }

  function tone(freq, duration, type, volume, endFreq) {
    if (muted) return;
    const audio = ensureContext();
    if (!audio) return;

    const now = audio.currentTime;
    const osc = audio.createOscillator();
    const gain = audio.createGain();

    osc.type = type || "sine";
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq) {
      osc.frequency.exponentialRampToValueAtTime(endFreq, now + duration);
    }

    gain.gain.setValueAtTime(volume || 0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(gain);
    gain.connect(audio.destination);
    osc.start(now);
    osc.stop(now + duration);
  }

  return {
    isMuted() {
      return muted;
    },
    toggleMute() {
      muted = !muted;
      return muted;
    },
    starPlayer() {
      tone(520, 0.14, "triangle", 0.1, 880);
    },
    starAI() {
      tone(340, 0.12, "sine", 0.07, 470);
    },
    bonk() {
      tone(190, 0.22, "sawtooth", 0.08, 70);
    },
    win() {
      tone(523, 0.14, "triangle", 0.1, 659);
      setTimeout(() => tone(659, 0.14, "triangle", 0.1, 784), 120);
      setTimeout(() => tone(784, 0.28, "triangle", 0.11, 1046), 240);
    },
    lose() {
      tone(330, 0.18, "sine", 0.09, 260);
      setTimeout(() => tone(240, 0.3, "sine", 0.09, 160), 160);
    },
    unlock() {
      ensureContext();
    },
  };
})();
