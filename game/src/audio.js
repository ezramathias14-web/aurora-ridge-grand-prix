// Synthesised sound, no audio files: a sawtooth engine whose pitch follows
// speed, filtered noise for skids, and beeps for the countdown and the finish.
// Everything starts on the first key press or click, so a browser never
// complains, and M mutes it all.
export function createAudio() {
  return { ctx: null, engine: null, engineGain: null, skid: null, skidGain: null, muted: false, started: false };
}

function ensure(audio) {
  if (audio.started) return Boolean(audio.ctx);
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return false;
    audio.ctx = new Ctx();
    audio.engine = audio.ctx.createOscillator();
    audio.engine.type = 'sawtooth';
    audio.engine.frequency.value = 55;
    audio.engineGain = audio.ctx.createGain();
    audio.engineGain.gain.value = 0;
    const filter = audio.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 900;
    audio.engine.connect(filter);
    filter.connect(audio.engineGain);
    audio.engineGain.connect(audio.ctx.destination);
    audio.engine.start();
    // Skid noise: a looped noise buffer through a band-pass.
    const len = audio.ctx.sampleRate;
    const buffer = audio.ctx.createBuffer(1, len, audio.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
    audio.skid = audio.ctx.createBufferSource();
    audio.skid.buffer = buffer;
    audio.skid.loop = true;
    const band = audio.ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = 1100;
    audio.skidGain = audio.ctx.createGain();
    audio.skidGain.gain.value = 0;
    audio.skid.connect(band);
    band.connect(audio.skidGain);
    audio.skidGain.connect(audio.ctx.destination);
    audio.skid.start();
    audio.started = true;
    return true;
  } catch {
    return false;
  }
}

/** Call on the first gesture; afterwards `update` drives the engine sound. */
export function startAudio(audio) {
  if (ensure(audio) && audio.ctx.state === 'suspended') audio.ctx.resume().catch(() => {});
}

export function updateAudio(audio, speed, topSpeed, drifting, racing) {
  if (!audio.started || audio.muted || !racing) {
    if (audio.engineGain) audio.engineGain.gain.value = 0;
    if (audio.skidGain) audio.skidGain.gain.value = 0;
    return;
  }
  const ratio = Math.max(0, Math.min(1, speed / topSpeed));
  audio.engine.frequency.value = 55 + ratio * 165;
  audio.engineGain.gain.value = 0.045 + ratio * 0.03;
  audio.skidGain.gain.value = drifting ? 0.05 : 0;
}

export function beep(audio, high) {
  if (!ensure(audio) || audio.muted) return;
  try {
    const osc = audio.ctx.createOscillator();
    const gain = audio.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = high ? 880 : 440;
    gain.gain.value = 0.12;
    osc.connect(gain);
    gain.connect(audio.ctx.destination);
    osc.start();
    osc.stop(audio.ctx.currentTime + 0.18);
  } catch {
    // Sound is garnish: a failure never stops the race.
  }
}

export function fanfare(audio) {
  if (!ensure(audio) || audio.muted) return;
  try {
    [523, 659, 784, 1047].forEach((freq, i) => {
      const osc = audio.ctx.createOscillator();
      const gain = audio.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.value = freq;
      gain.gain.value = 0.1;
      osc.connect(gain);
      gain.connect(audio.ctx.destination);
      const t = audio.ctx.currentTime + i * 0.14;
      osc.start(t);
      osc.stop(t + 0.22);
    });
  } catch {
    // As above.
  }
}
