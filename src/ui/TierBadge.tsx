import type { SpeakerStatus } from '../speech/speaker';
import type { Health } from '../speech/serverSpeech';
import type { Lang } from '../state/prompts';
import { downloadNote, type MicInfo } from '../state/useGaj';

const PROBLEM: Record<string, string> = {
  'no-api': 'No speech engine available. Type below, or use a demo.',
  'not-allowed': 'Microphone is blocked. Allow it from the address bar.',
  network: 'Speech service unreachable. Type below, or use a demo.',
  'audio-capture': 'No microphone found.',
  'language-not-supported': 'This browser cannot recognise this language.',
};

/** A compact status chip line: what listens, what understands, what speaks. */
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
  const note = lang ? downloadNote(health ?? null, lang) : null;
  const agentOn = health?.agent && health.agent.engine !== 'none';
  const chip = 'rounded-full bg-surface px-2.5 py-1';
  return (
    <div role="status" className="space-y-1.5 text-xs text-muted">
      <div className="flex flex-wrap gap-1.5">
        <span className={`${chip} inline-flex items-center gap-1.5 text-ink`}>
          {mic.listening && <span className="h-2 w-2 rounded-full bg-ok" style={{ transform: `scale(${1 + Math.min(1.5, mic.level * 20)})` }} />}
          {mic.tier === 4 ? 'Demo input' : mic.label}
        </span>
        <span className={chip}>{agentOn ? 'AI agent: Sarvam' : 'AI agent: key not set'}</span>
        {speaker.voiceName && <span className={chip}>Voice: {speaker.voiceName}</span>}
        {speaker.ttsUnavailable && <span className={chip}>No voice</span>}
      </div>
      {note && <p>{note}. Using browser speech until ready.</p>}
      {health?.sarvam?.problem && <p className="text-alert">{health.sarvam.problem}. Using open-source speech.</p>}
      {mic.failure && <p className="text-alert">{PROBLEM[mic.failure]}</p>}
    </div>
  );
}
