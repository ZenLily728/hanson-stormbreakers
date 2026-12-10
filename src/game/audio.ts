export class AudioEngine {
  private context: AudioContext | null = null;
  private master: GainNode | null = null;
  private ocean: AudioBufferSourceNode | null = null;
  volume = 0.65;
  muted = false;

  async start() {
    if (!this.context) {
      this.context = new AudioContext();
      this.master = this.context.createGain();
      this.master.connect(this.context.destination);
      this.setVolume(this.volume);
      this.startOcean();
    }
    await this.context.resume();
  }
  setVolume(volume: number) {
    this.volume = volume;
    if (this.master && this.context) this.master.gain.setTargetAtTime(this.muted ? 0 : volume, this.context.currentTime, 0.03);
  }
  setMuted(muted: boolean) { this.muted = muted; this.setVolume(this.volume); }
  private noiseBuffer(seconds: number) {
    const ctx = this.context!;
    const buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * seconds), ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < data.length; i++) { last = last * 0.94 + (Math.random() * 2 - 1) * 0.06; data[i] = last * 3; }
    return buffer;
  }
  private startOcean() {
    const ctx = this.context!, source = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), gain = ctx.createGain();
    source.buffer = this.noiseBuffer(4); source.loop = true;
    filter.type = 'lowpass'; filter.frequency.value = 620; gain.gain.value = 0.16;
    source.connect(filter); filter.connect(gain); gain.connect(this.master!); source.start(); this.ocean = source;
  }
  private burst(duration: number, cutoff: number, gainValue: number) {
    if (!this.context || this.muted) return;
    const ctx = this.context, source = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), gain = ctx.createGain();
    source.buffer = this.noiseBuffer(duration); filter.type = 'lowpass'; filter.frequency.setValueAtTime(cutoff, ctx.currentTime);
    filter.frequency.exponentialRampToValueAtTime(90, ctx.currentTime + duration);
    gain.gain.setValueAtTime(gainValue, ctx.currentTime); gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
    source.connect(filter); filter.connect(gain); gain.connect(this.master!); source.start();
  }
  play(kind: 'cannon' | 'hit' | 'sink' | 'pickup' | 'repair') {
    if (!this.context || this.muted) return;
    if (kind === 'cannon') this.burst(0.42, 950, 0.6);
    if (kind === 'hit') this.burst(0.65, 1500, 0.75);
    if (kind === 'sink') { this.burst(1.5, 700, 0.7); this.tone(100, 35, 1.4, 0.25); }
    if (kind === 'pickup') { this.tone(520, 1040, 0.28, 0.18); setTimeout(() => this.tone(780, 1300, 0.22, 0.13), 90); }
    if (kind === 'repair') this.tone(260, 540, 0.45, 0.12);
  }
  private tone(from: number, to: number, duration: number, volume: number) {
    const ctx = this.context!, osc = ctx.createOscillator(), gain = ctx.createGain();
    osc.type = 'sine'; osc.frequency.setValueAtTime(from, ctx.currentTime); osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), ctx.currentTime + duration);
    gain.gain.setValueAtTime(volume, ctx.currentTime); gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
    osc.connect(gain); gain.connect(this.master!); osc.start(); osc.stop(ctx.currentTime + duration);
  }
  dispose() { this.ocean?.stop(); this.context?.close(); this.context = null; }
}
