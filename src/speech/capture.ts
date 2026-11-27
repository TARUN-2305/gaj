/**
 * Microphone capture for the speech service: works in every modern browser
 * (Chrome, Edge, Firefox, Safari), unlike the Web Speech API.
 *
 * getUserMedia (echo cancellation, noise suppression, auto gain) → AudioWorklet
 * → VAD → one 16 kHz WAV per spoken phrase. Paused while Gaj is speaking so it
 * never transcribes its own voice. Audio is never stored: each phrase is sent,
 * transcribed, and dropped.
 */
import { downsample, encodeWav, Vad } from './vad';

export interface CaptureEvents {
  onUtterance: (wav: Blob, ms: number) => void;
  onSpeechStart?: () => void;
  onLevel?: (level: number) => void;
}

const WORKLET = `
class Tap extends AudioWorkletProcessor {
  process(inputs) {
    const ch = inputs[0] && inputs[0][0];
    if (ch) this.port.postMessage(ch.slice(0));
    return true;
  }
}
registerProcessor('gaj-tap', Tap);
`;

export class MicCapture {
  private ctx: AudioContext | null = null;
  private stream: MediaStream | null = null;
  private node: AudioNode | null = null;
  private vad: Vad | null = null;
  private paused = false;
  private lastLevelAt = 0;

  get active(): boolean {
    return !!this.ctx;
  }

  async start(ev: CaptureEvents): Promise<'ok' | 'denied' | 'unavailable'> {
    if (this.ctx) return 'ok';
    if (!navigator.mediaDevices?.getUserMedia || typeof AudioContext === 'undefined') return 'unavailable';
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 },
      });
    } catch (e) {
      const name = e instanceof DOMException ? e.name : '';
      return name === 'NotAllowedError' || name === 'SecurityError' ? 'denied' : 'unavailable';
    }
    const ctx = new AudioContext();
    this.ctx = ctx;
    const vad = new Vad({ sampleRate: ctx.sampleRate });
    this.vad = vad;
    const source = ctx.createMediaStreamSource(this.stream);

    const feed = (samples: Float32Array) => {
      if (this.paused) return;
      for (const e of vad.push(samples)) {
        if (e.type === 'start') ev.onSpeechStart?.();
        if (e.type === 'end') {
          const pcm16k = downsample(e.samples, ctx.sampleRate, 16_000);
          ev.onUtterance(new Blob([encodeWav(pcm16k, 16_000)], { type: 'audio/wav' }), e.ms);
        }
      }
      const now = performance.now();
      if (ev.onLevel && now - this.lastLevelAt > 80) {
        this.lastLevelAt = now;
        ev.onLevel(vad.level);
      }
    };

    try {
      const url = URL.createObjectURL(new Blob([WORKLET], { type: 'application/javascript' }));
      await ctx.audioWorklet.addModule(url);
      URL.revokeObjectURL(url);
      const node = new AudioWorkletNode(ctx, 'gaj-tap');
      node.port.onmessage = (m: MessageEvent<Float32Array>) => feed(m.data);
      source.connect(node);
      this.node = node;
    } catch {
      // very old engines: ScriptProcessor still works everywhere
      const node = ctx.createScriptProcessor(4096, 1, 1);
      node.onaudioprocess = (e) => feed(e.inputBuffer.getChannelData(0).slice());
      source.connect(node);
      node.connect(ctx.destination);
      this.node = node;
    }
    if (ctx.state === 'suspended') await ctx.resume();
    return 'ok';
  }

  /** Stop listening while Gaj speaks; drop any half-heard phrase. */
  pause(): void {
    this.paused = true;
    this.vad?.reset();
  }

  resume(): void {
    this.vad?.reset();
    this.paused = false;
  }

  stop(): void {
    this.node?.disconnect();
    this.stream?.getTracks().forEach((t) => t.stop());
    void this.ctx?.close();
    this.ctx = null;
    this.stream = null;
    this.node = null;
    this.vad = null;
  }
}
