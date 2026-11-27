import type { SpeakerStatus } from '../speech/speaker';
import type { MicInfo } from '../state/useGaj';

const TIER: Record<number, string> = {
  1: 'Cloud speech',
  2: 'On-device speech',
  3: 'Typed input',
  4: 'Demo input',
};

const PROBLEM: Record<string, string> = {
  'no-api': 'This browser has no speech recognition. Type, or use a demo.',
  'not-allowed': 'Microphone is blocked. Type, or use a demo.',
  network: 'Speech service unreachable. Type, or use a demo.',
  'audio-capture': 'No microphone found. Type, or use a demo.',
  'language-not-supported': 'This browser cannot recognise this language. Type, or use a demo.',
};

/**
 * One quiet line: which input tier is active and which voice speaks. Problems
 * become a sentence in the alert colour, never just a colour.
 */
export default function TierBadge({ mic, speaker }: { mic: MicInfo; speaker: SpeakerStatus }) {
  const voice = speaker.ttsUnavailable
    ? 'no voice, text only'
    : speaker.voiceLang
      ? `voice ${speaker.voiceLang}${speaker.fallback ? ', romanised' : ''}`
      : null;
  return (
    <div role="status" className="text-muted">
      <p className="flex flex-wrap items-center gap-x-2">
        <span className="font-semibold text-ink">Tier {mic.tier}</span>
        <span>{TIER[mic.tier]}</span>
        {mic.listening && (
          <span className="inline-flex items-center gap-1.5 text-ink">
            <span className="listening-dot inline-block h-2.5 w-2.5 rounded-full bg-ink" aria-hidden="true" />
            listening
          </span>
        )}
      </p>
      {voice && <p>{voice.charAt(0).toUpperCase() + voice.slice(1)}</p>}
      {mic.failure && <p className="mt-1 font-semibold text-alert">{PROBLEM[mic.failure]}</p>}
    </div>
  );
}
