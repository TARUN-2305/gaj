/**
 * Web Speech recognition wrapper.
 *
 * Known failure modes this works around (see brief §8):
 *  - `continuous = true` can silently stop delivering events while still
 *    "running". We use chained `continuous = false` sessions, restarted in the
 *    `end` handler, guarded by `userStopped`.
 *  - Chrome ends sessions after silence and periodically during speech: the
 *    restart loop is mandatory.
 *  - Repeated `no-speech` (3 in 10 s) → wait 2 s before restarting, so we are
 *    not request-limited.
 *  - `phrases` biasing is Chrome-only: wrapped, `phrases-not-supported` ignored.
 *  - While we speak a prompt the recogniser is suspended, so it never parses
 *    our own voice.
 */
import { FRACTION_WORDS } from '../domain/numbers';
import { GARMENTS } from '../domain/schemas';
import type { Lang } from '../state/prompts';

/* eslint-disable @typescript-eslint/no-explicit-any */
type AnyRec = any;

export interface RecEvent {
  transcript: string;
  confidence: number;
  isFinal: boolean;
  tier: 1 | 2;
}

export type RecFailure = 'no-api' | 'not-allowed' | 'network' | 'audio-capture' | 'language-not-supported';

export interface RecOptions {
  lang: Lang;
  onEvent: (e: RecEvent) => void;
  onFailure: (kind: RecFailure, detail?: string) => void;
  onListening?: (listening: boolean) => void;
}

export function speechApi(): AnyRec | undefined {
  if (typeof window === 'undefined') return undefined;
  const w = window as AnyRec;
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
}

/** Field aliases + garment names + fraction words for the language's scripts. */
export function biasPhrases(lang: Lang): string[] {
  const allowed =
    lang === 'hi-IN' ? /^[\p{Script=Latin}\p{Script=Devanagari}\s'-]+$/u
    : lang === 'kn-IN' ? /^[\p{Script=Latin}\p{Script=Kannada}\s'‌-]+$/u
    : /^[\p{Script=Latin}\s'-]+$/u;
  const all = new Set<string>();
  for (const g of GARMENTS) {
    g.aliases.forEach((a) => all.add(a));
    g.fields.forEach((f) => f.aliases.forEach((a) => all.add(a)));
  }
  FRACTION_WORDS.forEach((w) => all.add(w));
  return [...all].filter((p) => allowed.test(p)).slice(0, 300);
}

export class Recognizer {
  private rec: AnyRec | null = null;
  private opts: RecOptions | null = null;
  private userStopped = true;
  private suspended = false;
  private noSpeech: number[] = [];
  private networkErrors = 0;
  private phrasesSupported = true;
  private speechStart = 0;
  private restartTimer: ReturnType<typeof setTimeout> | null = null;
  processLocally = false;

  get running(): boolean {
    return !this.userStopped;
  }

  start(opts: RecOptions): void {
    this.opts = opts;
    if (!speechApi()) {
      opts.onFailure('no-api');
      return;
    }
    this.userStopped = false;
    this.suspended = false;
    this.networkErrors = 0;
    this.spawn(0);
  }

  stop(): void {
    this.userStopped = true;
    this.clearTimer();
    this.abort();
    this.opts?.onListening?.(false);
  }

  /** Pause while a prompt is being spoken. */
  suspend(): void {
    this.suspended = true;
    this.clearTimer();
    this.abort();
  }

  resume(): void {
    if (this.userStopped || !this.suspended) return;
    this.suspended = false;
    this.spawn(150);
  }

  /** Restart now with changed settings (language, on-device). */
  restart(opts?: Partial<RecOptions>): void {
    if (opts && this.opts) this.opts = { ...this.opts, ...opts };
    if (this.userStopped) return;
    this.abort();
    this.spawn(100);
  }

  private clearTimer() {
    if (this.restartTimer) clearTimeout(this.restartTimer);
    this.restartTimer = null;
  }

  private abort() {
    const r = this.rec;
    this.rec = null;
    if (r) {
      r.onend = null;
      r.onresult = null;
      r.onerror = null;
      try {
        r.abort();
      } catch {
        /* already stopped */
      }
    }
  }

  private spawn(delay: number) {
    this.clearTimer();
    this.restartTimer = setTimeout(() => this.create(), delay);
  }

  private create() {
    if (this.userStopped || this.suspended || !this.opts) return;
    const Api = speechApi();
    const opts = this.opts;
    const rec: AnyRec = new Api();
    rec.lang = opts.lang;
    rec.continuous = false;
    rec.interimResults = true;
    rec.maxAlternatives = 1;
    if (this.processLocally) {
      try {
        rec.processLocally = true;
      } catch {
        /* older Chrome */
      }
    }
    if (this.phrasesSupported) {
      try {
        const Phrase = (window as AnyRec).SpeechRecognitionPhrase;
        if (Phrase && 'phrases' in rec) {
          rec.phrases = biasPhrases(opts.lang).map((p) => new Phrase(p, 4.0));
        }
      } catch {
        this.phrasesSupported = false;
      }
    }

    rec.onstart = () => opts.onListening?.(true);
    rec.onspeechstart = () => {
      this.speechStart = performance.now();
    };
    rec.onresult = (ev: AnyRec) => {
      this.networkErrors = 0;
      for (let i = ev.resultIndex; i < ev.results.length; i++) {
        const res = ev.results[i];
        const alt = res[0];
        const transcript: string = (alt?.transcript ?? '').trim();
        if (!transcript) continue;
        if (res.isFinal) {
          // discard segments shorter than 0.5 s (clatter, a cough)
          const ms = this.speechStart ? performance.now() - this.speechStart : Infinity;
          if (ms < 500 && transcript.length < 4) continue;
          // Some engines report 0 when they have no estimate: treat as "not reported".
          const confidence = alt.confidence > 0 ? alt.confidence : 0.8;
          opts.onEvent({ transcript, confidence, isFinal: true, tier: this.processLocally ? 2 : 1 });
          this.speechStart = 0;
        } else {
          opts.onEvent({ transcript, confidence: alt.confidence ?? 0, isFinal: false, tier: this.processLocally ? 2 : 1 });
        }
      }
    };
    rec.onerror = (ev: AnyRec) => {
      const err: string = ev.error;
      if (err === 'no-speech') {
        const now = Date.now();
        this.noSpeech = [...this.noSpeech.filter((t) => now - t < 10_000), now];
      } else if (err === 'aborted') {
        /* we did that */
      } else if (err === 'phrases-not-supported') {
        this.phrasesSupported = false;
      } else if (err === 'not-allowed' || err === 'service-not-allowed') {
        this.userStopped = true;
        opts.onFailure('not-allowed', err);
      } else if (err === 'network') {
        // Chromium/Vivaldi have no Google speech keys and always fail here.
        this.networkErrors++;
        if (this.networkErrors >= 2) {
          this.userStopped = true;
          opts.onFailure('network');
        }
      } else if (err === 'audio-capture') {
        this.userStopped = true;
        opts.onFailure('audio-capture');
      } else if (err === 'language-not-supported') {
        if (this.processLocally) {
          this.processLocally = false; // fall back to Tier 1
          opts.onFailure('language-not-supported', 'on-device');
        } else {
          this.userStopped = true;
          opts.onFailure('language-not-supported');
        }
      }
    };
    rec.onend = () => {
      if (this.rec !== rec) return;
      this.rec = null;
      if (this.userStopped) {
        opts.onListening?.(false);
        return;
      }
      if (this.suspended) return;
      const backoff = this.noSpeech.length >= 3 ? 2000 : this.networkErrors ? 1000 : 50;
      if (backoff === 2000) this.noSpeech = [];
      this.spawn(backoff);
    };

    this.rec = rec;
    try {
      rec.start();
    } catch {
      this.spawn(300); // "already started" races
    }
  }
}

/**
 * Tier 2: on-device recognition. Chrome 139+ with an installed language pack
 * (Chrome lists hi-IN as supported; kn-IN is not on its published list).
 */
export async function enableOnDevice(lang: Lang): Promise<{ ok: boolean; status: string }> {
  const Api = speechApi();
  if (!Api) return { ok: false, status: 'no-api' };
  try {
    if (typeof Api.available === 'function') {
      const status: string = await Api.available({ langs: [lang], processLocally: true });
      if (status === 'available') return { ok: true, status };
      if (status === 'downloadable' || status === 'downloading') {
        const installed: boolean = await Api.install({ langs: [lang], processLocally: true });
        return { ok: !!installed, status: installed ? 'installed' : 'install-failed' };
      }
      return { ok: false, status };
    }
    if (typeof Api.availableOnDevice === 'function') {
      // earlier Chrome shape of the same API
      const status: string = await Api.availableOnDevice(lang);
      if (status === 'available') return { ok: true, status };
      if (status === 'downloadable') {
        const installed: boolean = await Api.installOnDevice(lang);
        return { ok: !!installed, status: installed ? 'installed' : 'install-failed' };
      }
      return { ok: false, status };
    }
  } catch (e) {
    return { ok: false, status: e instanceof Error ? e.message : 'error' };
  }
  return { ok: false, status: 'unsupported' };
}

/** Ask for the mic with noise handling on; the stream is released at once (no audio kept). */
export async function requestMic(): Promise<'ok' | 'denied' | 'unavailable'> {
  if (!navigator.mediaDevices?.getUserMedia) return 'unavailable';
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
    });
    stream.getTracks().forEach((t) => t.stop());
    return 'ok';
  } catch (e) {
    const name = e instanceof DOMException ? e.name : '';
    return name === 'NotAllowedError' || name === 'SecurityError' ? 'denied' : 'unavailable';
  }
}
