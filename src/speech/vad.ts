/**
 * Energy-based voice activity detection and WAV encoding. Pure and
 * deterministic, so it is unit-tested; the Web Audio plumbing lives in
 * capture.ts.
 *
 * The tailor speaks one phrase, pauses, measures, speaks again. We cut the
 * stream into those phrases: start when energy rises well above the room's
 * noise floor, end after a pause, keep a short pre-roll so first syllables
 * are not clipped.
 */

export interface VadOptions {
  sampleRate: number;
  frameMs?: number;
  /** speech must stay loud this long to start a phrase */
  startMs?: number;
  /** a pause this long ends the phrase */
  endSilenceMs?: number;
  preRollMs?: number;
  maxMs?: number;
  /** brief §11: discard segments shorter than 0.5 s */
  minMs?: number;
}

export type VadEvent = { type: 'start' } | { type: 'end'; samples: Float32Array; ms: number } | { type: 'discard' };

export function rms(x: Float32Array): number {
  let s = 0;
  for (let i = 0; i < x.length; i++) s += x[i]! * x[i]!;
  return x.length ? Math.sqrt(s / x.length) : 0;
}

export class Vad {
  readonly frameLen: number;
  private readonly o: Required<VadOptions>;
  private floor = 0.004;
  private loudFrames = 0;
  private quietFrames = 0;
  private speaking = false;
  private pending = new Float32Array(0);
  private preRoll: Float32Array[] = [];
  private chunks: Float32Array[] = [];
  private length = 0;
  level = 0;

  constructor(opts: VadOptions) {
    this.o = {
      frameMs: 20,
      startMs: 80,
      endSilenceMs: 750,
      preRollMs: 300,
      maxMs: 12_000,
      minMs: 500,
      ...opts,
    };
    this.frameLen = Math.round((this.o.sampleRate * this.o.frameMs) / 1000);
  }

  get isSpeaking(): boolean {
    return this.speaking;
  }

  reset(): void {
    this.speaking = false;
    this.loudFrames = this.quietFrames = 0;
    this.pending = new Float32Array(0);
    this.preRoll = [];
    this.chunks = [];
    this.length = 0;
  }

  /** Feed any number of samples; returns the events they caused. */
  push(input: Float32Array): VadEvent[] {
    const events: VadEvent[] = [];
    const buf = new Float32Array(this.pending.length + input.length);
    buf.set(this.pending);
    buf.set(input, this.pending.length);
    let i = 0;
    for (; i + this.frameLen <= buf.length; i += this.frameLen) {
      const ev = this.frame(buf.subarray(i, i + this.frameLen).slice());
      if (ev) events.push(ev);
    }
    this.pending = buf.slice(i);
    return events;
  }

  private frame(f: Float32Array): VadEvent | null {
    const e = rms(f);
    this.level = e;
    const startAt = Math.max(this.floor * 3.2, 0.012);
    const stayAt = Math.max(this.floor * 2, 0.008);
    const framesFor = (ms: number) => Math.max(1, Math.round(ms / this.o.frameMs));

    if (!this.speaking) {
      // track the room's noise floor while nobody is talking
      this.floor = Math.max(0.002, this.floor * 0.98 + e * 0.02);
      this.preRoll.push(f);
      if (this.preRoll.length > framesFor(this.o.preRollMs)) this.preRoll.shift();
      this.loudFrames = e > startAt ? this.loudFrames + 1 : 0;
      if (this.loudFrames >= framesFor(this.o.startMs)) {
        this.speaking = true;
        this.quietFrames = 0;
        this.chunks = [...this.preRoll];
        this.length = this.chunks.reduce((n, c) => n + c.length, 0);
        this.preRoll = [];
        return { type: 'start' };
      }
      return null;
    }

    this.chunks.push(f);
    this.length += f.length;
    this.quietFrames = e < stayAt ? this.quietFrames + 1 : 0;
    const ms = (this.length / this.o.sampleRate) * 1000;
    if (this.quietFrames >= framesFor(this.o.endSilenceMs) || ms >= this.o.maxMs) {
      const samples = new Float32Array(this.length);
      let off = 0;
      for (const c of this.chunks) {
        samples.set(c, off);
        off += c.length;
      }
      this.speaking = false;
      this.loudFrames = this.quietFrames = 0;
      this.chunks = [];
      this.length = 0;
      return ms < this.o.minMs ? { type: 'discard' } : { type: 'end', samples, ms: Math.round(ms) };
    }
    return null;
  }
}

export function downsample(x: Float32Array, from: number, to = 16_000): Float32Array {
  if (from === to) return x;
  const ratio = from / to;
  const n = Math.floor(x.length / ratio);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    // average the source samples that fold into this one (cheap low-pass)
    const a = Math.floor(i * ratio);
    const b = Math.min(x.length, Math.floor((i + 1) * ratio));
    let s = 0;
    for (let k = a; k < b; k++) s += x[k]!;
    out[i] = b > a ? s / (b - a) : x[a]!;
  }
  return out;
}

export function encodeWav(x: Float32Array, rate: number): ArrayBuffer {
  const buf = new ArrayBuffer(44 + x.length * 2);
  const v = new DataView(buf);
  const str = (o: number, s: string) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  str(0, 'RIFF');
  v.setUint32(4, 36 + x.length * 2, true);
  str(8, 'WAVE');
  str(12, 'fmt ');
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true); // PCM
  v.setUint16(22, 1, true); // mono
  v.setUint32(24, rate, true);
  v.setUint32(28, rate * 2, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  str(36, 'data');
  v.setUint32(40, x.length * 2, true);
  for (let i = 0; i < x.length; i++) {
    const s = Math.max(-1, Math.min(1, x[i]!));
    v.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  return buf;
}
