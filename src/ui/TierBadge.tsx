import type { SpeakerStatus } from '../speech/speaker';
import type { MicInfo } from '../state/useGaj';

const TIER_LABEL: Record<number, string> = {
  1: 'Tier 1 · cloud speech',
  2: 'Tier 2 · on-device speech',
  3: 'Tier 3 · typed',
  4: 'Tier 4 · demo',
};

const FAILURE: Record<string, string> = {
  'no-api': 'no speech API in this browser',
  'not-allowed': 'microphone blocked',
  network: 'speech service unreachable',
  'audio-capture': 'no microphone',
  'language-not-supported': 'language not supported by this browser',
};

export default function TierBadge({ mic, speaker }: { mic: MicInfo; speaker: SpeakerStatus }) {
  return (
    <div className="flex flex-wrap items-center gap-2 text-base" role="status">
      <span className={`rounded-full px-3 py-1 font-semibold ${mic.tier <= 2 ? 'bg-emerald-700' : 'bg-sky-800'}`}>
        {TIER_LABEL[mic.tier]}
        {mic.listening && <span className="ml-2 inline-block h-3 w-3 animate-pulse rounded-full bg-red-400 align-middle" />}
      </span>
      {mic.failure && <span className="rounded-full bg-red-800 px-3 py-1">{FAILURE[mic.failure]}</span>}
      {speaker.ttsUnavailable && <span className="rounded-full bg-red-800 px-3 py-1">no voice output · text only</span>}
      {!speaker.ttsUnavailable && speaker.fallback && speaker.voiceLang && (
        <span className="rounded-full bg-gray-700 px-3 py-1">voice: {speaker.voiceLang} (romanised)</span>
      )}
    </div>
  );
}
