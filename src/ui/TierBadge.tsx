import type { SpeakerStatus } from '../speech/speaker';
import type { Health } from '../speech/serverSpeech';
import type { Lang } from '../state/prompts';
import { downloadNote, type MicInfo } from '../state/useGaj';

const PROBLEM: Record<string, string> = {
  'no-api': 'No speech service and no browser speech here. Type, or use a demo.',
  'not-allowed': 'Microphone is blocked. Allow it in the address bar, or type.',
  network: 'Speech service unreachable. Type, or use a demo.',
  'audio-capture': 'No microphone found. Type, or use a demo.',
  'language-not-supported': 'This browser cannot recognise this language. Type, or use a demo.',
};

/**
 * Which engine listens, which voice speaks, and anything still downloading.
 * Problems become a sentence in the alert colour, never just a colour.
 */
export default function TierBadge({
  mic,
  speaker,
  health,
  lang,
}: {
  mic: MicInfo;
  speaker: SpeakerStatus;
  health?: Health | null;
  lang?: Lang;
}) {
  const voice = speaker.ttsUnavailable
    ? 'no voice available, text only'
    : speaker.voiceName
      ? `${speaker.voiceName}${speaker.fallback ? ' (romanised)' : ''}`
      : null;
  const note = lang ? downloadNote(health ?? null, lang) : null;
  const sarvamProblem = health?.sarvam?.problem;
  return (
    <div role="status" className="text-muted">
      <p className="flex flex-wrap items-center gap-x-2">
        <span className="font-semibold text-ink">Tier {mic.tier}</span>
        <span>{mic.tier === 4 ? 'Demo input' : mic.label}</span>
        {mic.listening && (
          <span className="inline-flex items-center gap-1.5 text-ink">
            <span
              className="inline-block h-2.5 w-2.5 rounded-full bg-ink transition-transform duration-75"
              style={{ transform: `scale(${1 + Math.min(1.6, mic.level * 20)})` }}
              aria-hidden="true"
            />
            listening
          </span>
        )}
      </p>
      {voice && <p>Voice: {voice}</p>}
      {note && <p>{note}. Browser speech is used until it is ready.</p>}
      {sarvamProblem && <p className="font-semibold text-alert">{sarvamProblem}. Using open-source speech.</p>}
      {mic.failure && <p className="mt-1 font-semibold text-alert">{PROBLEM[mic.failure]}</p>}
    </div>
  );
}
