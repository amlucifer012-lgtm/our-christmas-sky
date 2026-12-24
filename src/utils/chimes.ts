/**
 * Lightweight offline celesta / music-box synthesizer using Web Audio API.
 * Produces warm bell-like Christmas starlight chimes with zero external assets.
 */

const CELESTA_NOTES = [
  523.25, // C5
  587.33, // D5
  659.25, // E5
  739.99, // F#5 (subtle Lydian sparkle)
  783.99, // G5
  880.0,  // A5
  987.77, // B5
  1046.5, // C6
  1174.66, // D6
  1318.51, // E6
  1567.98, // G6
  1760.0,  // A6
];

class ChimeEngine {
  private ctx: AudioContext | null = null;
  private lastHoverAt = 0;
  public enabled = true;

  private ensureContext(): AudioContext | null {
    if (!this.enabled) return null;
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      // Only resume silently; browsers unlock automatically after first click
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private playTone(
    freq: number,
    startOffset: number,
    duration: number,
    volume: number
  ) {
    const ctx = this.ensureContext();
    if (!ctx || ctx.state !== 'running') return;

    const now = ctx.currentTime + startOffset;

    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const gain = ctx.createGain();
    const overtoneGain = ctx.createGain();

    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(freq, now);

    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(freq * 2, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(volume, now + 0.018);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    overtoneGain.gain.setValueAtTime(0.0001, now);
    overtoneGain.gain.exponentialRampToValueAtTime(volume * 0.22, now + 0.01);
    overtoneGain.gain.exponentialRampToValueAtTime(0.0001, now + duration * 0.48);

    osc1.connect(gain);
    osc2.connect(overtoneGain);
    overtoneGain.connect(gain);
    gain.connect(ctx.destination);

    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + duration + 0.04);
    osc2.stop(now + duration * 0.55 + 0.04);
  }

  /** Ultra-gentle wind-chime whisper when hovering over a star */
  public playStarHover(noteIndex: number) {
    const now = performance.now();
    if (now - this.lastHoverAt < 180) return;
    this.lastHoverAt = now;
    const base = CELESTA_NOTES[Math.abs(noteIndex) % CELESTA_NOTES.length];
    this.playTone(base * 1.5, 0, 0.72, 0.02);
  }

  /** Soft sparkle note when selecting a star */
  public playStarSelect(noteIndex: number) {
    const ctx = this.ensureContext();
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().then(() => {
        const base = CELESTA_NOTES[Math.abs(noteIndex) % CELESTA_NOTES.length];
        this.playTone(base, 0, 1.45, 0.085);
        this.playTone(base * 1.5, 0.065, 1.15, 0.028);
      }).catch(() => {});
      return;
    }
    const base = CELESTA_NOTES[Math.abs(noteIndex) % CELESTA_NOTES.length];
    this.playTone(base, 0, 1.45, 0.085);
    this.playTone(base * 1.5, 0.065, 1.15, 0.028);
  }

  /** Ascending fairy-dust glissando when gliding from one star to another */
  public playStarTravel(noteIndex: number) {
    const idx = Math.abs(noteIndex) % (CELESTA_NOTES.length - 2);
    this.playTone(CELESTA_NOTES[idx] * 0.5, 0, 0.9, 0.038);
    this.playTone(CELESTA_NOTES[idx], 0.06, 1.2, 0.062);
    this.playTone(CELESTA_NOTES[idx + 2], 0.14, 1.55, 0.05);
  }

  /** Delicate twinkling shimmer when double-clicking sky to launch a shooting star */
  public playShootingStar() {
    this.playTone(1318.51, 0, 0.95, 0.035);
    this.playTone(1567.98, 0.05, 1.1, 0.028);
    this.playTone(1760.0, 0.11, 1.3, 0.022);
  }

  /** Soft cute pop when stacking snowballs together */
  public playSnowStack(tier: number) {
    const freqs = [440, 554.37, 659.25];
    const f = freqs[Math.min(2, Math.max(0, tier - 1))];
    this.playTone(f, 0, 0.45, 0.055);
    this.playTone(f * 1.5, 0.05, 0.6, 0.03);
  }

  /** Joyful little music-box flourish when a snowman comes alive! */
  public playSnowmanBorn(isGirl: boolean) {
    if (isGirl) {
      this.playTone(659.25, 0, 0.9, 0.055);
      this.playTone(783.99, 0.08, 0.95, 0.055);
      this.playTone(987.77, 0.16, 1.05, 0.055);
      this.playTone(1318.51, 0.25, 1.6, 0.055);
    } else {
      this.playTone(523.25, 0, 0.9, 0.055);
      this.playTone(659.25, 0.09, 0.95, 0.055);
      this.playTone(783.99, 0.18, 1.05, 0.055);
      this.playTone(1046.5, 0.28, 1.6, 0.055);
    }
  }

  /** Warm Christmas chord when marking a wish complete */
  public playWishGranted() {
    this.playTone(523.25, 0, 1.9, 0.065);
    this.playTone(659.25, 0.08, 1.8, 0.058);
    this.playTone(783.99, 0.16, 1.95, 0.055);
    this.playTone(1046.5, 0.25, 2.35, 0.052);
  }
}

export const chimes = new ChimeEngine();
