import { describe, expect, it } from 'vitest';
import { downsample, encodeWav, Vad, type VadEvent } from './vad';

const RATE = 16_000;
const silence = (ms: number, amp = 0.001) =>
  Float32Array.from({ length: (RATE * ms) / 1000 }, (_, i) => amp * Math.sin(i * 0.37));
const tone = (ms: number, amp = 0.2) =>
  Float32Array.from({ length: (RATE * ms) / 1000 }, (_, i) => amp * Math.sin((2 * Math.PI * 220 * i) / RATE));

function run(...parts: Float32Array[]): VadEvent[] {
  const vad = new Vad({ sampleRate: RATE });
  return parts.flatMap((p) => vad.push(p));
}

describe('voice activity detection', () => {
  it('cuts one phrase between pauses, with pre-roll', () => {
    const ev = run(silence(1000), tone(900), silence(1000));
    expect(ev.map((e) => e.type)).toEqual(['start', 'end']);
    const end = ev[1] as Extract<VadEvent, { type: 'end' }>;
    // 900 ms speech + up to 300 ms pre-roll + the closing pause
    expect(end.ms).toBeGreaterThan(1400);
    expect(end.ms).toBeLessThan(2100);
  });

  it('two phrases → two utterances', () => {
    const ev = run(silence(800), tone(700), silence(1200), tone(700), silence(1200));
    expect(ev.filter((e) => e.type === 'end')).toHaveLength(2);
  });

  it('room noise alone never starts a phrase', () => {
    expect(run(silence(5000, 0.004))).toEqual([]);
  });

  it('a click (40 ms) does not start a phrase', () => {
    expect(run(silence(500), tone(40, 0.5), silence(1500))).toEqual([]);
  });

  it('a very long phrase is cut at 12 s and the rest starts a new one', () => {
    const ev = run(silence(500), tone(13_000));
    expect(ev.map((e) => e.type)).toEqual(['start', 'end', 'start']);
    expect((ev[1] as Extract<VadEvent, { type: 'end' }>).ms).toBe(12_000);
  });

  it('works when samples arrive in odd-sized chunks', () => {
    const vad = new Vad({ sampleRate: RATE });
    const all = new Float32Array([...silence(600), ...tone(800), ...silence(1000)]);
    const ev: VadEvent[] = [];
    for (let i = 0; i < all.length; i += 333) ev.push(...vad.push(all.subarray(i, i + 333)));
    expect(ev.map((e) => e.type)).toEqual(['start', 'end']);
  });
});

describe('audio encoding', () => {
  it('downsamples 48 kHz to 16 kHz', () => {
    expect(downsample(new Float32Array(48_000), 48_000).length).toBe(16_000);
  });

  it('writes a valid 16-bit mono WAV header', () => {
    const buf = encodeWav(new Float32Array([0, 0.5, -0.5, 1]), 16_000);
    const v = new DataView(buf);
    const tag = (o: number) => String.fromCharCode(...new Uint8Array(buf, o, 4));
    expect(tag(0)).toBe('RIFF');
    expect(tag(8)).toBe('WAVE');
    expect(v.getUint16(22, true)).toBe(1);
    expect(v.getUint32(24, true)).toBe(16_000);
    expect(v.getUint16(34, true)).toBe(16);
    expect(v.getUint32(40, true)).toBe(8);
    expect(v.getInt16(46, true)).toBe(16383);
  });
});
