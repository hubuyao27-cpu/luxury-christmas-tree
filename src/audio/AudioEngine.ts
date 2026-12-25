import { HOLIDAY_SONGS, midiToFreq, type HolidaySong } from './melodies';

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private masterGain: GainNode | null = null;
  private delayNode: DelayNode | null = null;
  private feedbackGain: GainNode | null = null;
  private freqBins: Uint8Array<ArrayBuffer> | null = null;

  private songIndex = 0;
  private noteIndex = 0;
  private nextNoteTime = 0;
  private schedulerTimer: number | null = null;
  private playing = false;
  private smoothedEnergy = 0;

  // Optional custom uploaded audio track
  private customAudioEl: HTMLAudioElement | null = null;
  private customSourceNode: MediaElementAudioSourceNode | null = null;
  private customTrackTitle: string | null = null;
  private customObjectUrl: string | null = null;

  private ensureContext(): AudioContext {
    if (!this.ctx) {
      this.ctx = new AudioContext();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.52;

      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 256;
      this.analyser.smoothingTimeConstant = 0.82;
      this.freqBins = new Uint8Array(new ArrayBuffer(this.analyser.frequencyBinCount));

      // Warm shimmer delay for music-box ambiance
      this.delayNode = this.ctx.createDelay(1.0);
      this.delayNode.delayTime.value = 0.28;
      this.feedbackGain = this.ctx.createGain();
      this.feedbackGain.gain.value = 0.26;

      this.delayNode.connect(this.feedbackGain);
      this.feedbackGain.connect(this.delayNode);
      this.delayNode.connect(this.masterGain);

      this.masterGain.connect(this.analyser);
      this.analyser.connect(this.ctx.destination);
    }
    return this.ctx;
  }

  public isPlaying(): boolean {
    return this.playing;
  }

  public getCurrentTrackName(): string {
    if (this.customTrackTitle) return this.customTrackTitle;
    return this.getCurrentSong().title;
  }

  public getCurrentSong(): HolidaySong {
    return HOLIDAY_SONGS[this.songIndex];
  }

  public async togglePlay(): Promise<boolean> {
    if (this.playing) {
      this.pause();
      return false;
    }
    await this.play();
    return true;
  }

  public async play(): Promise<void> {
    const ctx = this.ensureContext();
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }
    this.playing = true;

    if (this.customAudioEl) {
      await this.customAudioEl.play();
      return;
    }

    this.nextNoteTime = ctx.currentTime + 0.05;
    this.startScheduler();
  }

  public pause(): void {
    this.playing = false;
    this.stopScheduler();
    if (this.customAudioEl) {
      this.customAudioEl.pause();
    }
  }

  public nextSong(): string {
    this.clearCustomTrack();
    this.songIndex = (this.songIndex + 1) % HOLIDAY_SONGS.length;
    this.noteIndex = 0;
    if (this.playing && this.ctx) {
      this.nextNoteTime = this.ctx.currentTime + 0.06;
    }
    return this.getCurrentTrackName();
  }

  public async loadCustomAudioFile(file: File): Promise<string> {
    const ctx = this.ensureContext();
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }
    this.stopScheduler();
    this.clearCustomTrack();

    const url = URL.createObjectURL(file);
    const audio = new Audio(url);
    audio.loop = true;
    audio.crossOrigin = 'anonymous';

    const source = ctx.createMediaElementSource(audio);
    source.connect(this.masterGain!);

    this.customObjectUrl = url;
    this.customAudioEl = audio;
    this.customSourceNode = source;
    this.customTrackTitle = file.name.replace(/\.[^.]+$/, '').slice(0, 28);

    this.playing = true;
    await audio.play();
    return this.customTrackTitle;
  }

  private clearCustomTrack(): void {
    if (this.customAudioEl) {
      this.customAudioEl.pause();
      this.customAudioEl.src = '';
      this.customAudioEl = null;
    }
    if (this.customSourceNode) {
      this.customSourceNode.disconnect();
      this.customSourceNode = null;
    }
    if (this.customObjectUrl) {
      URL.revokeObjectURL(this.customObjectUrl);
      this.customObjectUrl = null;
    }
    this.customTrackTitle = null;
  }

  private startScheduler(): void {
    this.stopScheduler();
    this.schedulerTimer = window.setInterval(() => this.scheduleAhead(), 40);
  }

  private stopScheduler(): void {
    if (this.schedulerTimer !== null) {
      window.clearInterval(this.schedulerTimer);
      this.schedulerTimer = null;
    }
  }

  private scheduleAhead(): void {
    if (!this.playing || !this.ctx || this.customAudioEl) return;
    const song = this.getCurrentSong();
    const secPerBeat = 60 / song.bpm;

    while (this.nextNoteTime < this.ctx.currentTime + 0.18) {
      const note = song.notes[this.noteIndex];
      const dur = note.beats * secPerBeat;

      if (note.midi !== null) {
        this.triggerCelestaVoice(midiToFreq(note.midi), this.nextNoteTime, Math.max(0.25, dur * 1.15), 0.24);
      }
      if (note.harmony !== undefined) {
        this.triggerCelestaVoice(midiToFreq(note.harmony), this.nextNoteTime, Math.max(0.4, dur * 1.4), 0.13);
      }

      this.nextNoteTime += dur;
      this.noteIndex = (this.noteIndex + 1) % song.notes.length;
    }
  }

  private triggerCelestaVoice(freq: number, startTime: number, duration: number, peakGain: number): void {
    if (!this.ctx || !this.masterGain || !this.delayNode) return;

    const oscMain = this.ctx.createOscillator();
    const oscBell = this.ctx.createOscillator();
    const env = this.ctx.createGain();
    const bellGain = this.ctx.createGain();

    oscMain.type = 'sine';
    oscMain.frequency.setValueAtTime(freq, startTime);

    oscBell.type = 'triangle';
    oscBell.frequency.setValueAtTime(freq * 2, startTime);
    bellGain.gain.setValueAtTime(0.18, startTime);
    bellGain.gain.exponentialRampToValueAtTime(0.001, startTime + Math.min(0.35, duration));

    env.gain.setValueAtTime(0.0001, startTime);
    env.gain.linearRampToValueAtTime(peakGain, startTime + 0.015);
    env.gain.exponentialRampToValueAtTime(0.0008, startTime + duration);

    oscMain.connect(env);
    oscBell.connect(bellGain);
    bellGain.connect(env);

    env.connect(this.masterGain);
    env.connect(this.delayNode);

    oscMain.start(startTime);
    oscBell.start(startTime);
    oscMain.stop(startTime + duration + 0.04);
    oscBell.stop(startTime + duration + 0.04);
  }

  /**
   * Plays a soft crystalline firework sparkle shimmer if audio is currently active.
   */
  public playFireworkChime(): void {
    if (!this.playing || !this.ctx || !this.masterGain || !this.delayNode) return;
    const now = this.ctx.currentTime;

    // Soft warm low pulse
    const bass = this.ctx.createOscillator();
    const bassGain = this.ctx.createGain();
    bass.type = 'sine';
    bass.frequency.setValueAtTime(118, now);
    bass.frequency.exponentialRampToValueAtTime(48, now + 0.35);
    bassGain.gain.setValueAtTime(0.14, now);
    bassGain.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
    bass.connect(bassGain);
    bassGain.connect(this.masterGain);
    bass.start(now);
    bass.stop(now + 0.4);

    // Delicate high pentatonic starlight cascade
    const notes = [83, 86, 88, 91, 95];
    notes.forEach((midi, idx) => {
      this.triggerCelestaVoice(midiToFreq(midi), now + idx * 0.045, 0.55, 0.07);
    });
  }

  /**
   * Returns normalized smoothed musical energy in [0, 1] for 3D visual beat reactivity.
   */
  public getBeatEnergy(): number {
    if (!this.playing || !this.analyser || !this.freqBins) {
      this.smoothedEnergy *= 0.9;
      return this.smoothedEnergy;
    }

    this.analyser.getByteFrequencyData(this.freqBins);
    let sum = 0;
    const sampleBins = Math.min(32, this.freqBins.length);
    for (let i = 1; i < sampleBins; i++) {
      sum += this.freqBins[i];
    }
    const raw = Math.min(1, sum / (sampleBins * 115));
    this.smoothedEnergy = this.smoothedEnergy * 0.78 + raw * 0.22;
    return this.smoothedEnergy;
  }

  public dispose(): void {
    this.pause();
    this.clearCustomTrack();
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
