/**
 * Client for the Gaj speech service (speech/ in this repo, /api behind nginx).
 * Every call fails soft: the controller then falls back to browser speech or
 * the typed box.
 */
import type { Lang, Prompt } from '../state/prompts';

export type Engine = 'sarvam' | 'local' | 'none';

export interface LangStatus {
  engine: Engine;
  local: { name: string | null; state: string; progress: number; error: string };
}

export interface Health {
  ok: boolean;
  sarvam: { key: 'set' | 'not set'; problem: string };
  agent?: { engine: string; note: string };
  /** the tool-calling agent (Groq); engine 'none' without a key */
  jarvis?: { engine: string; problem: string };
  asr: Record<Lang, LangStatus>;
  tts: Record<Lang, LangStatus>;
}

async function withTimeout<T>(ms: number, run: (signal: AbortSignal) => Promise<T>): Promise<T> {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), ms);
  try {
    return await run(ctl.signal);
  } finally {
    clearTimeout(t);
  }
}

export async function fetchHealth(): Promise<Health | null> {
  try {
    return await withTimeout(3000, async (signal) => {
      const r = await fetch('/api/health', { signal, cache: 'no-store' });
      return r.ok ? ((await r.json()) as Health) : null;
    });
  } catch {
    return null;
  }
}

export interface AsrResult {
  transcript: string;
  confidence: number;
  engine: Engine;
  ms: number;
}

export async function serverAsr(wav: Blob, lang: Lang): Promise<AsrResult> {
  return withTimeout(30_000, async (signal) => {
    const r = await fetch(`/api/asr?lang=${lang}`, {
      method: 'POST',
      body: wav,
      headers: { 'Content-Type': 'audio/wav' },
      signal,
    });
    if (!r.ok) throw new Error(`asr ${r.status}`);
    return (await r.json()) as AsrResult;
  });
}

export async function serverTts(p: Prompt, lang: Lang): Promise<{ audio: Blob; engine: string }> {
  return withTimeout(20_000, async (signal) => {
    const r = await fetch('/api/tts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: p.text, speech: p.speech, lang }),
      signal,
    });
    if (!r.ok) throw new Error(`tts ${r.status}`);
    return { audio: await r.blob(), engine: r.headers.get('X-Engine') ?? 'local' };
  });
}

let current: HTMLAudioElement | null = null;

/** Play a WAV and resolve when it has finished (or failed). */
export function playAudio(blob: Blob): Promise<void> {
  return new Promise((resolve) => {
    stopAudio();
    const url = URL.createObjectURL(blob);
    const el = new Audio(url);
    current = el;
    let guard: ReturnType<typeof setTimeout>;
    const done = () => {
      clearTimeout(guard);
      URL.revokeObjectURL(url);
      if (current === el) current = null;
      resolve();
    };
    el.onended = done;
    el.onerror = done;
    el.onloadedmetadata = () => {
      clearTimeout(guard);
      guard = setTimeout(done, (Number.isFinite(el.duration) ? el.duration * 1000 : 8000) + 1500);
    };
    guard = setTimeout(done, 15_000);
    el.play().catch(done);
  });
}

export function stopAudio(): void {
  if (current) {
    current.pause();
    current.onended?.(new Event('ended'));
  }
}
