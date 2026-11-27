import { useEffect, useRef, useState } from 'react';
import { GENERIC_SCHEMA, getSchema } from '../domain/schemas';
import { DEMO_SCRIPTS } from '../speech/demoScripts';
import { fieldLabel, garmentLabel, inches } from '../state/prompts';
import type { Gaj } from '../state/useGaj';
import { Button, Card, tr } from './kit';
import TierBadge from './TierBadge';

const PHASE_LABEL: Record<string, [string, string, string]> = {
  IDLE: ['Ruka hua', 'Nintide', 'Stopped'],
  LISTENING: ['Sun raha hoon', 'Kelisikolluttide', 'Listening'],
  PARSING: ['Samajh raha hoon…', 'Artha maadikolluttide…', 'Understanding…'],
  CLARIFY: ['Sawaal', 'Prashne', 'Question'],
  READBACK: ['Padh kar sunaya', 'Odi helide', 'Read back'],
  SAVED: ['Save ho gaya', 'Save aaytu', 'Saved'],
  RETRIEVING: ['Purana naap', 'Hindina alate', 'Retrieved'],
};

export default function SessionScreen({ gaj, demoId, onDone }: { gaj: Gaj; demoId: string | null; onDone: () => void }) {
  const { session: s, lang } = gaj;
  const d = s.draft;
  const shown =
    s.lastRecord && (s.phase === 'SAVED' || s.phase === 'RETRIEVING' || s.orderDraft) ? s.lastRecord : null;
  const garment = d?.garment ?? shown?.garment;
  const schema = getSchema(garment) ?? GENERIC_SCHEMA;
  const values = d?.values ?? shown?.values ?? {};
  const name = d?.customerName ?? shown?.customerName;
  const notes = d?.notes ?? shown?.notes ?? [];
  const fields = getSchema(garment)
    ? schema.fields
    : schema.fields.filter((f) => values[f.key] !== undefined);
  const phaseText = PHASE_LABEL[s.phase] ?? [s.phase, s.phase, s.phase];
  const [i, setI] = useState(0);
  const script = demoId ? Object.values(DEMO_SCRIPTS).flat().find((x) => x.id === demoId) : undefined;

  return (
    <main className="mx-auto flex max-w-xl flex-col gap-4 px-4 py-4">
      <div className="flex items-center justify-between gap-2">
        <span
          className={`rounded-full px-4 py-1 text-xl font-bold ${
            s.phase === 'CLARIFY' ? 'bg-orange-600' : s.phase === 'SAVED' ? 'bg-emerald-700' : s.phase === 'READBACK' ? 'bg-sky-700' : 'bg-gray-700'
          }`}
        >
          {tr(lang, ...phaseText)}
        </span>
        <Button variant="danger" onClick={() => { gaj.stopSession(); onDone(); }}>
          ■ {tr(lang, 'Band', 'Nillisi', 'Stop')}
        </Button>
      </div>
      <TierBadge mic={gaj.mic} speaker={gaj.speaker} />

      {/* the current spoken prompt, always mirrored as text */}
      {s.prompt && (
        <Card className={`${gaj.speaking ? 'border-amber-400' : ''} ${gaj.speaker.ttsUnavailable ? 'border-red-500' : ''}`}>
          <p className={`${gaj.speaker.ttsUnavailable ? 'text-4xl' : 'text-3xl'} font-bold leading-snug`} aria-live="assertive">
            {gaj.speaking ? '🔊 ' : ''}
            {s.prompt.text}
          </p>
          {s.prompt.speech !== s.prompt.text && <p className="mt-2 text-2xl text-gray-300">{s.prompt.speech}</p>}
        </Card>
      )}

      {/* what was heard, verbatim and large: proof without touching anything */}
      <div className="min-h-[3.5rem] rounded-2xl bg-black px-4 py-3">
        <p className="text-base uppercase tracking-wide text-gray-500">{tr(lang, 'Suna', 'Kelisitu', 'Heard')}</p>
        <p className={`text-3xl ${gaj.interim ? 'text-gray-400 italic' : 'text-white'}`}>{gaj.interim || s.lastHeard || '…'}</p>
      </div>

      <Card>
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="text-3xl font-bold">{name ?? tr(lang, 'Naam?', 'Hesaru?', 'Name?')}</h2>
          <span className="text-2xl text-amber-300">{garment ? garmentLabel(garment, lang) : '—'}</span>
        </div>
        {fields.length === 0 ? (
          <p className="mt-2 text-gray-400">{tr(lang, '"Sunita didi, blouse" boliye', '"Sunita akka, ravike" heli', 'Say e.g. "Sunita, blouse"')}</p>
        ) : (
          <dl className="mt-3 grid grid-cols-2 gap-2">
            {fields.map((f) => {
              const v = values[f.key];
              const changed = s.changed.includes(f.key);
              return (
                <div
                  key={f.key}
                  className={`rounded-xl px-3 py-2 ${changed ? 'bg-amber-900 ring-2 ring-amber-400' : 'bg-gray-800'} ${
                    s.pending && 'field' in s.pending && s.pending.field === f.key ? 'ring-2 ring-orange-500' : ''
                  }`}
                >
                  <dt className="text-lg text-gray-300">
                    {fieldLabel(f, lang)}
                    {f.required && v === undefined && <span className="ml-1 text-orange-400">•</span>}
                  </dt>
                  <dd className="text-4xl font-bold tabular-nums">{v === undefined ? '—' : `${inches(v)}″`}</dd>
                </div>
              );
            })}
          </dl>
        )}
        {notes.length > 0 && (
          <ul className="mt-3 list-inside list-disc text-xl text-gray-300">
            {notes.map((n, k) => (
              <li key={k}>📝 {n}</li>
            ))}
          </ul>
        )}
      </Card>

      {script && (
        <Card>
          <h3 className="text-xl font-bold">▶ {script.title}</h3>
          <Button
            variant="primary"
            className="mt-2 w-full text-2xl"
            disabled={i >= script.lines.length}
            onClick={() => {
              const line = script.lines[i]!;
              setI(i + 1);
              void gaj.playDemo(line.transcript, line.confidence);
            }}
          >
            {i < script.lines.length ? `Play next: “${script.lines[i]!.transcript}”` : 'Script finished'}
          </Button>
          <ol className="mt-2 flex flex-col gap-1 text-lg">
            {script.lines.map((l, k) => (
              <li key={k}>
                <button
                  type="button"
                  className={`min-h-tap w-full rounded-lg px-2 text-left ${k < i ? 'text-gray-500' : 'text-gray-200'} hover:bg-gray-800`}
                  onClick={() => {
                    setI(k + 1);
                    void gaj.playDemo(l.transcript, l.confidence);
                  }}
                >
                  {k + 1}. {l.transcript} <span className="text-gray-500">({l.confidence})</span>
                </button>
              </li>
            ))}
          </ol>
        </Card>
      )}

      <TypedBox gaj={gaj} />
    </main>
  );
}

/** Tier 3: always present, collapsed; auto-expands when the mic can't be used. */
function TypedBox({ gaj }: { gaj: Gaj }) {
  const [text, setText] = useState('');
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (gaj.typedOpen) ref.current?.focus();
  }, [gaj.typedOpen]);
  return (
    <details open={gaj.typedOpen} onToggle={(e) => gaj.setTypedOpen((e.target as HTMLDetailsElement).open)}>
      <summary className="min-h-tap cursor-pointer py-3 text-xl text-amber-300">
        ⌨ {tr(gaj.lang, 'Likh kar boliye (Tier 3)', 'Bardu heli (Tier 3)', 'Type instead (Tier 3)')}
      </summary>
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (!text.trim()) return;
          void gaj.submitTyped(text);
          setText('');
        }}
      >
        <input
          ref={ref}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="chhaati chhattis, kamar tees…"
          className="min-h-tap flex-1 rounded-xl border border-gray-600 bg-gray-800 px-3 text-xl"
          aria-label="Typed transcript"
        />
        <Button variant="primary" type="submit">
          ↵
        </Button>
      </form>
    </details>
  );
}
