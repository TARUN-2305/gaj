import { useEffect, useRef, useState } from 'react';
import { GENERIC_SCHEMA, getSchema } from '../domain/schemas';
import { DEMO_SCRIPTS } from '../speech/demoScripts';
import { fieldLabel, garmentLabel, inches } from '../state/prompts';
import type { Gaj } from '../state/useGaj';
import { Button, Icon, Ruled, tr } from './kit';
import TierBadge from './TierBadge';

const PHASE: Record<string, [string, string, string]> = {
  IDLE: ['Ruka hua', 'Nintide', 'Stopped'],
  LISTENING: ['Sun raha hoon', 'Kelisikolluttide', 'Listening'],
  PARSING: ['Samajh raha hoon', 'Artha maadikolluttide', 'Understanding'],
  CLARIFY: ['Sawaal', 'Prashne', 'Question'],
  READBACK: ['Padh kar sunaya', 'Odi helide', 'Read back'],
  SAVED: ['Save ho gaya', 'Save aaytu', 'Saved'],
  RETRIEVING: ['Purana naap', 'Hindina alate', 'From the book'],
};

/** Colour marks state, and the word always says it too. */
const PHASE_TONE: Record<string, string> = {
  CLARIFY: 'text-alert',
  SAVED: 'text-ok',
};

export default function SessionScreen({ gaj, demoId, onDone }: { gaj: Gaj; demoId: string | null; onDone: () => void }) {
  const { session: s, lang } = gaj;
  const d = s.draft;
  const shown =
    s.lastRecord && (s.phase === 'SAVED' || s.phase === 'RETRIEVING' || s.orderDraft) ? s.lastRecord : null;
  const garment = d?.garment ?? shown?.garment;
  const values = d?.values ?? shown?.values ?? {};
  const name = d?.customerName ?? shown?.customerName;
  const notes = d?.notes ?? shown?.notes ?? [];
  const schema = getSchema(garment);
  const fields = schema ? schema.fields : GENERIC_SCHEMA.fields.filter((f) => values[f.key] !== undefined);
  const pendingField = s.pending && 'field' in s.pending ? s.pending.field : null;
  const asking = s.phase === 'CLARIFY';
  const [i, setI] = useState(0);
  const script = demoId ? Object.values(DEMO_SCRIPTS).flat().find((x) => x.id === demoId) : undefined;

  return (
    <main className="mx-auto w-full max-w-xl px-4 pb-16 pt-4">
      <div className="flex items-center justify-between gap-3">
        <p className={`font-display text-xl font-semibold ${PHASE_TONE[s.phase] ?? ''}`}>
          {tr(lang, ...(PHASE[s.phase] ?? [s.phase, s.phase, s.phase]))}
        </p>
        <Button
          variant="danger"
          icon="stop"
          onClick={() => {
            gaj.stopSession();
            onDone();
          }}
        >
          {tr(lang, 'Band', 'Nillisi', 'Stop')}
        </Button>
      </div>
      <div className="mt-2">
        <TierBadge mic={gaj.mic} speaker={gaj.speaker} health={gaj.health} lang={gaj.lang} />
      </div>

      {/* What Gaj said. Always mirrored on screen; larger when there is no voice. */}
      {s.prompt && (
        <div className="mt-6" aria-live="assertive">
          <p
            className={`flex items-start gap-3 font-display font-semibold leading-tight ${
              gaj.speaker.ttsUnavailable ? 'text-2xl' : 'text-xl'
            } ${asking ? 'text-alert' : ''}`}
          >
            {gaj.speaking && <Icon name="speaker" className="mt-1 text-muted" />}
            <span>{s.prompt.text}</span>
          </p>
          {s.prompt.speech !== s.prompt.text && <p className="mt-1 text-lg text-muted">{s.prompt.speech}</p>}
        </div>
      )}

      {/* What Gaj heard, verbatim: proof without touching anything. */}
      <div className="mt-6 rounded bg-surface px-4 py-3">
        <p className="text-muted">{tr(lang, 'Suna', 'Kelisitu', 'Heard')}</p>
        <p className={`font-display text-2xl font-semibold ${gaj.interim ? 'text-muted' : ''}`}>
          {gaj.interim || s.lastHeard || '…'}
        </p>
      </div>

      {/* The page of the naap book. */}
      <section className="mt-8" aria-label="Measurements">
        <div className="flex items-baseline justify-between gap-3 border-b-2 border-ink pb-2">
          <h2 className="text-2xl">{name ?? tr(lang, 'Naam?', 'Hesaru?', 'Name?')}</h2>
          <span className="text-lg text-muted">{garment ? garmentLabel(garment, lang) : ''}</span>
        </div>

        {fields.length === 0 ? (
          <p className="mt-3 text-muted">
            {tr(lang, 'Boliye: "Sunita didi, blouse"', 'Heli: "Sunita akka, ravike"', 'Say: "Sunita, blouse"')}
          </p>
        ) : (
          <dl className="grid grid-cols-2">
            {fields.map((f) => {
              const v = values[f.key];
              const changed = s.changed.includes(f.key);
              const isPending = pendingField === f.key;
              const missing = f.required && v === undefined;
              return (
                <div key={f.key} className="border-b border-line py-3 pr-3 odd:border-r odd:pr-4 even:pl-4">
                  <dt className={`flex items-center gap-1.5 ${isPending ? 'font-semibold text-alert' : 'text-muted'}`}>
                    {fieldLabel(f, lang)}
                    {isPending && <span aria-label="asked now">?</span>}
                    {!isPending && missing && (
                      <span className="text-alert" title="required">
                        *<span className="sr-only">required</span>
                      </span>
                    )}
                  </dt>
                  <dd className="num mt-1 font-display text-3xl font-bold leading-none">
                    {v === undefined ? (
                      <span className="text-line">–</span>
                    ) : (
                      <span className={`-mx-1.5 inline-block rounded px-1.5 pt-1.5 ${changed ? 'bg-mark' : ''}`}>
                        {inches(v)}″
                      </span>
                    )}
                  </dd>
                </div>
              );
            })}
          </dl>
        )}

        {notes.length > 0 && (
          <div className="mt-4">
            <p className="text-muted">{tr(lang, 'Note', 'Tippani', 'Notes')}</p>
            <ul className="mt-1 list-inside list-disc text-lg">
              {notes.map((n, k) => (
                <li key={k}>{n}</li>
              ))}
            </ul>
          </div>
        )}
      </section>

      {script && (
        <section className="mt-10" aria-label="Demo script">
          <h2 className="mb-3 text-xl">{script.title}</h2>
          <Button
            variant="primary"
            icon="play"
            className="w-full text-lg"
            disabled={i >= script.lines.length}
            onClick={() => {
              const line = script.lines[i]!;
              setI(i + 1);
              void gaj.playDemo(line.transcript, line.confidence);
            }}
          >
            <span className="flex-1">
              {i < script.lines.length ? script.lines[i]!.transcript : tr(lang, 'Script poori', 'Script mugiyitu', 'Script finished')}
            </span>
          </Button>
          <Ruled className="mt-3">
            {script.lines.map((l, k) => (
              <li key={k}>
                <button
                  type="button"
                  className={`flex min-h-tap w-full items-baseline gap-3 py-2 text-left hover:bg-surface ${k < i ? 'text-muted' : ''}`}
                  onClick={() => {
                    setI(k + 1);
                    void gaj.playDemo(l.transcript, l.confidence);
                  }}
                >
                  <span className="num w-6 text-muted">{k + 1}</span>
                  <span className="flex-1">{l.transcript}</span>
                  <span className="num text-muted">{l.confidence.toFixed(2)}</span>
                </button>
              </li>
            ))}
          </Ruled>
        </section>
      )}

      <TypedBox gaj={gaj} />
    </main>
  );
}

/** Tier 3: always present, collapsed; opens itself when the mic can't be used. */
function TypedBox({ gaj }: { gaj: Gaj }) {
  const [text, setText] = useState('');
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (gaj.typedOpen) ref.current?.focus();
  }, [gaj.typedOpen]);
  return (
    <details
      className="mt-10 border-t border-line pt-2"
      open={gaj.typedOpen}
      onToggle={(e) => gaj.setTypedOpen((e.target as HTMLDetailsElement).open)}
    >
      <summary className="flex min-h-tap cursor-pointer items-center gap-2 text-lg">
        <Icon name="keyboard" className="text-muted" />
        {tr(gaj.lang, 'Likh kar boliye', 'Bardu heli', 'Type instead')}
      </summary>
      <form
        className="mt-2 flex gap-2"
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
          placeholder="chhaati chhattis, kamar tees"
          className="min-h-tap min-w-0 flex-1 rounded border border-muted bg-surface px-3 text-lg placeholder:text-muted"
          aria-label="Typed transcript"
        />
        <Button variant="primary" type="submit">
          {tr(gaj.lang, 'Bhejo', 'Kalisi', 'Send')}
        </Button>
      </form>
    </details>
  );
}
