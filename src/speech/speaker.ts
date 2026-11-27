/**
 * Text-to-speech with a voice cascade:
 *   <lang> localService → any <lang> → en-IN → default
 * A hi-IN / kn-IN voice speaks the native-script line; any other voice speaks
 * the romanised line (an English voice cannot read ಕನ್ನಡ or देवनागरी).
 * If no voice resolves we never fail silently: beep, set ttsUnavailable, and
 * the prompt is on screen in large type anyway.
 */
import type { Lang, Prompt } from '../state/prompts';

export interface SpeakerStatus {
  ttsUnavailable: boolean;
  voiceName?: string;
  voiceLang?: string;
  /** the voice is not in the chosen language (e.g. Kannada → en-IN fallback) */
  fallback: boolean;
}

let voices: SpeechSynthesisVoice[] = [];
let ready: Promise<void> | null = null;
let status: SpeakerStatus = { ttsUnavailable: false, fallback: false };
const listeners = new Set<(s: SpeakerStatus) => void>();
// Chrome garbage-collects utterances mid-speech and never fires onend; hold them.
const live = new Set<SpeechSynthesisUtterance>();

const hasTTS = () => typeof window !== 'undefined' && 'speechSynthesis' in window;
const normLang = (l: string) => l.replace('_', '-').toLowerCase(); // Android reports kn_IN

export function onSpeakerStatus(cb: (s: SpeakerStatus) => void): () => void {
  listeners.add(cb);
  cb(status);
  return () => listeners.delete(cb);
}
function setStatus(s: SpeakerStatus) {
  status = s;
  listeners.forEach((cb) => cb(s));
}

/** getVoices() is [] on first call in Chrome: wait for voiceschanged, max 2 s. */
export function loadVoices(): Promise<void> {
  if (ready) return ready;
  ready = new Promise<void>((resolve) => {
    if (!hasTTS()) return resolve();
    const now = speechSynthesis.getVoices();
    if (now.length) {
      voices = now;
      return resolve();
    }
    const done = () => {
      voices = speechSynthesis.getVoices();
      resolve();
    };
    const t = setTimeout(done, 2000);
    speechSynthesis.addEventListener(
      'voiceschanged',
      () => {
        clearTimeout(t);
        done();
      },
      { once: true },
    );
  });
  return ready;
}

export function pickVoice(lang: Lang, list: SpeechSynthesisVoice[] = voices): SpeechSynthesisVoice | null {
  const want = lang.toLowerCase();
  const find = (p: (v: SpeechSynthesisVoice) => boolean) => list.find(p);
  return (
    find((v) => normLang(v.lang) === want && v.localService) ??
    find((v) => normLang(v.lang) === want) ??
    find((v) => normLang(v.lang) === 'en-in' && v.localService) ??
    find((v) => normLang(v.lang) === 'en-in') ??
    find((v) => v.default) ??
    list[0] ??
    null
  );
}

export function availableVoices(): SpeechSynthesisVoice[] {
  return voices;
}

let audioCtx: AudioContext | null = null;
export function beep(): void {
  try {
    audioCtx ??= new AudioContext();
    const o = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    o.frequency.value = 880;
    g.gain.value = 0.15;
    o.connect(g).connect(audioCtx.destination);
    o.start();
    o.stop(audioCtx.currentTime + 0.18);
  } catch {
    /* no audio at all: the on-screen prompt still stands */
  }
}

/** Chrome cuts long utterances off after ~15 s; speak sentence by sentence. */
function chunks(text: string): string[] {
  return text
    .split(/(?<=[.?!।])\s+/)
    .flatMap((s) => (s.length > 160 ? s.split(/(?<=,)\s+/) : [s]))
    .map((s) => s.trim())
    .filter(Boolean);
}

function speakOne(text: string, voice: SpeechSynthesisVoice): Promise<void> {
  return new Promise((resolve) => {
    const u = new SpeechSynthesisUtterance(text);
    u.voice = voice;
    u.lang = voice.lang;
    u.rate = 0.95;
    live.add(u);
    // onend sometimes never fires; never hang the session on it
    const guard = setTimeout(finish, 1500 + text.length * 110);
    function finish() {
      clearTimeout(guard);
      live.delete(u);
      resolve();
    }
    u.onend = finish;
    u.onerror = finish;
    speechSynthesis.speak(u);
  });
}

/** Speak a prompt; resolves when finished (or immediately if TTS is unavailable). */
export async function speak(prompt: Prompt, lang: Lang): Promise<void> {
  await loadVoices();
  const voice = hasTTS() ? pickVoice(lang) : null;
  if (!voice) {
    setStatus({ ttsUnavailable: true, fallback: false });
    beep();
    return;
  }
  const native = normLang(voice.lang).slice(0, 2) === lang.slice(0, 2);
  setStatus({
    ttsUnavailable: false,
    voiceName: voice.name,
    voiceLang: voice.lang,
    fallback: !native,
  });
  const text = native ? prompt.speech : prompt.text;
  if (speechSynthesis.speaking || speechSynthesis.pending) {
    speechSynthesis.cancel();
    // Chrome on Windows silently drops a speak() issued right after cancel()
    await new Promise((r) => setTimeout(r, 80));
  }
  speechSynthesis.resume(); // Chrome can be left paused after a tab switch
  for (const c of chunks(text)) await speakOne(c, voice);
}

/** The speech service is speaking: show its engine instead of a browser voice. */
export function reportServerVoice(label: string): void {
  setStatus({ ttsUnavailable: false, fallback: false, voiceName: label, voiceLang: label });
}

export function cancelSpeech(): void {
  if (hasTTS()) speechSynthesis.cancel();
}
