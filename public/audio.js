/* background music: public/music.mp3, looped, low by default */
window.BG = (() => {
  const DEFAULT_VOLUME = 0.25;
  const KEY = "dvx-volume";

  let volume = DEFAULT_VOLUME;
  try {
    const v = parseFloat(localStorage.getItem(KEY));
    if (!isNaN(v)) volume = Math.min(1, Math.max(0, v));
  } catch {}

  let ctx, master, analyser, freq;
  let audioEl = null;
  let started = false;
  let on = false;

  const curve = (v) => v * v; // loudness feels linear on the slider

  function setup() {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain();
    master.gain.value = 0;
    analyser = ctx.createAnalyser();
    analyser.fftSize = 256;
    analyser.smoothingTimeConstant = 0.6;
    freq = new Uint8Array(analyser.frequencyBinCount);
    master.connect(analyser);
    analyser.connect(ctx.destination);

    audioEl = new Audio("music.mp3");
    audioEl.loop = true;
    audioEl.preload = "auto";
    ctx.createMediaElementSource(audioEl).connect(master);
  }

  function start() {
    if (started) return setOn(true);
    started = true;
    setup();
    ctx.resume();
    audioEl.play().catch(() => {});
    setOn(true);
  }

  function setOn(v) {
    if (!started) return v && start();
    on = v;
    const t = ctx.currentTime;
    master.gain.cancelScheduledValues(t);
    master.gain.setValueAtTime(master.gain.value, t);
    if (v) {
      ctx.resume();
      audioEl.play().catch(() => {});
      master.gain.linearRampToValueAtTime(curve(volume), t + 1.2);
    } else {
      master.gain.linearRampToValueAtTime(0, t + 0.5);
      setTimeout(() => {
        if (on) return;
        audioEl.pause();
        ctx.suspend();
      }, 550);
    }
    document.dispatchEvent(new CustomEvent("bg:state", { detail: { on } }));
  }

  function setVolume(v) {
    volume = Math.min(1, Math.max(0, v));
    try { localStorage.setItem(KEY, String(volume)); } catch {}
    if (started && on) {
      const t = ctx.currentTime;
      master.gain.cancelScheduledValues(t);
      master.gain.setTargetAtTime(curve(volume), t, 0.05);
    }
  }

  // levels for the eq bars + beat glow; normalised so a low volume still moves them
  function levels() {
    if (!analyser || !on) return { bass: 0, bands: [0, 0, 0, 0] };
    analyser.getByteFrequencyData(freq);
    const gain = 0.6 / Math.max(0.2, volume);
    const avg = (a, b) => {
      let s = 0;
      for (let i = a; i < b; i++) s += freq[i];
      return Math.min(1, (s / (b - a) / 255) * gain);
    };
    return { bass: avg(1, 4), bands: [avg(1, 4), avg(4, 12), avg(12, 30), avg(30, 70)] };
  }

  return {
    start,
    toggle: () => setOn(!on),
    setVolume,
    levels,
    get on() { return on; },
    get volume() { return volume; },
  };
})();
