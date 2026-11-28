import { useEffect, useRef, useState } from 'react';
import { GENERIC_SCHEMA, getSchema } from '../domain/schemas';
import { DEMO_SCRIPTS } from '../speech/demoScripts';
import { dateText, fieldLabel, garmentLabel, inches } from '../state/prompts';
import type { Gaj } from '../state/useGaj';
import { Button, Card, Icon, List, Row, SectionTitle, tr } from './kit';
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

const sameDay = (a: number, b: number) => new Date(a).toDateString() === new Date(b).toDateString();

export default function MeasureTab({ gaj, demoId, setDemoId }: { gaj: Gaj; demoId: string | null; setDemoId: (id: string | null) => void }) {
  return gaj.session.phase === 'IDLE' ? (
    <Idle gaj={gaj} onDemo={setDemoId} />
  ) : (
    <Active gaj={gaj} demoId={demoId} onStop={() => setDemoId(null)} />
  );
}

function Idle({ gaj, onDemo }: { gaj: Gaj; onDemo: (id: string) => void }) {
  const { lang } = gaj;
  const now = Date.now();
  const today = gaj.orders.flatMap((o) => [
    ...(o.trialDate && sameDay(o.trialDate, now) ? [{ o, kind: 'Trial' }] : []),
    ...(o.deliveryDate && sameDay(o.deliveryDate, now) ? [{ o, kind: 'Delivery' }] : []),
  ]);
  return (
    <div>
      <Card className="flex flex-col items-center gap-3 py-8 text-center">
        <button
          type="button"
          onClick={() => void gaj.startSession(true)}
          className="flex h-20 w-20 items-center justify-center rounded-full bg-accent text-on-accent shadow-sm transition-transform hover:scale-105"
          aria-label={tr(lang, 'Naap shuru', 'Alate shuru', 'Start measuring')}
        >
          <Icon name="mic" className="h-8 w-8" />
        </button>
        <div>
          <p className="text-lg font-semibold">{tr(lang, 'Naap shuru', 'Alate shuru', 'Start measuring')}</p>
          <p className="text-sm text-muted">
            {tr(lang, 'Ek tap, phir sirf boliye', 'Ondu tap, nantara maatra heli', 'One tap, then just talk')}
          </p>
        </div>
        <TierBadge mic={gaj.mic} speaker={gaj.speaker} health={gaj.health} lang={lang} />
      </Card>

      <SectionTitle>{tr(lang, 'Aaj', 'Ivattu', 'Today')}</SectionTitle>
      {today.length === 0 ? (
        <p className="text-sm text-muted">{tr(lang, 'Aaj koi trial ya delivery nahi.', 'Ivattu yaava trial athava delivery illa.', 'No trials or deliveries today.')}</p>
      ) : (
        <List>
          {today.map(({ o, kind }) => (
            <Row key={o.id + kind} title={o.customerName} sub={`${o.quantity} ${garmentLabel(o.garment, lang)}`} right={kind} />
          ))}
        </List>
      )}

      <SectionTitle>{tr(lang, 'Demo (bina mic)', 'Demo (mic illade)', 'Demo (no microphone)')}</SectionTitle>
      <List>
        {DEMO_SCRIPTS[lang].map((s) => (
          <Row
            key={s.id}
            title={s.title}
            sub={`${s.lines.length} lines`}
            onClick={() => {
              onDemo(s.id);
              void gaj.startSession(false);
            }}
          />
        ))}
      </List>
    </div>
  );
}

function Active({ gaj, demoId, onStop }: { gaj: Gaj; demoId: string | null; onStop: () => void }) {
  const { session: s, lang } = gaj;
  const d = s.draft;
  const shown = s.lastRecord && (s.phase === 'SAVED' || s.phase === 'RETRIEVING' || s.orderDraft) ? s.lastRecord : null;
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
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <span
          className={`rounded-full px-3 py-1 text-sm font-semibold ${
            asking ? 'bg-alert/10 text-alert' : s.phase === 'SAVED' ? 'bg-ok/10 text-ok' : 'bg-surface text-ink'
          }`}
        >
          {tr(lang, ...(PHASE[s.phase] ?? [s.phase, s.phase, s.phase]))}
        </span>
        <Button
          variant="danger"
          icon="stop"
          onClick={() => {
            gaj.stopSession();
            onStop();
          }}
        >
          {tr(lang, 'Band', 'Nillisi', 'Stop')}
        </Button>
      </div>
      <TierBadge mic={gaj.mic} speaker={gaj.speaker} health={gaj.health} lang={lang} />

      {s.prompt && (
        <Card className={asking ? 'border-alert/40 bg-alert/5' : ''}>
          <p className={`flex items-start gap-2 text-lg font-semibold ${asking ? 'text-alert' : ''}`} aria-live="assertive">
            {gaj.speaking && <Icon name="speaker" className="mt-1 text-muted" />}
            <span>{s.prompt.text}</span>
          </p>
          {s.prompt.speech !== s.prompt.text && <p className="mt-1 text-sm text-muted">{s.prompt.speech}</p>}
        </Card>
      )}

      {!name && !garment && <TryHint lang={lang} />}

      <Card className="bg-surface">
        <p className="text-xs font-semibold uppercase tracking-wide text-muted">{tr(lang, 'Suna', 'Kelisitu', 'Heard')}</p>
        <p className={`mt-0.5 text-lg ${gaj.interim ? 'text-muted' : ''}`}>{gaj.interim || gaj.heard || s.lastHeard || '…'}</p>
        {gaj.understood && gaj.understood !== gaj.heard && (
          <p className="mt-1 text-sm text-muted">
            {tr(lang, 'Samjha', 'Artha', 'Understood')}: <span className="font-semibold text-ink">{gaj.understood}</span>
          </p>
        )}
      </Card>

      <Card>
        <div className="flex items-baseline justify-between gap-2 border-b border-line pb-2">
          <h2 className="truncate text-xl">{name ?? tr(lang, 'Naam?', 'Hesaru?', 'Name?')}</h2>
          <span className="text-sm text-muted">{garment ? garmentLabel(garment, lang) : ''}</span>
        </div>
        {fields.length === 0 ? (
          <p className="pt-3 text-sm text-muted">
            {tr(lang, 'Naam aur naap yahan bharenge.', 'Hesaru mattu alate illi tumbuttade.', 'The name and measurements fill in here.')}
          </p>
        ) : (
          <dl className="grid grid-cols-2 gap-2 pt-3 sm:grid-cols-3">
            {fields.map((f) => {
              const v = values[f.key];
              const isPending = pendingField === f.key;
              return (
                <div
                  key={f.key}
                  className={`rounded px-3 py-2 ${s.changed.includes(f.key) ? 'bg-mark' : 'bg-surface'} ${isPending ? 'ring-1 ring-alert' : ''}`}
                >
                  <dt className={`text-xs ${isPending ? 'font-semibold text-alert' : 'text-muted'}`}>
                    {fieldLabel(f, lang)}
                    {f.required && v === undefined && <span className="text-alert"> *</span>}
                  </dt>
                  <dd className="num text-2xl font-semibold">{v === undefined ? <span className="text-line">–</span> : `${inches(v)}″`}</dd>
                </div>
              );
            })}
          </dl>
        )}
        {notes.length > 0 && (
          <ul className="mt-3 list-inside list-disc text-sm text-muted">
            {notes.map((n, k) => (
              <li key={k}>{n}</li>
            ))}
          </ul>
        )}
        {s.orderDraft && (
          <p className="mt-3 text-sm">
            Order: {s.orderDraft.quantity} {garmentLabel(s.orderDraft.garment, lang)}
            {s.orderDraft.trialDate ? ` · trial ${dateText(s.orderDraft.trialDate)}` : ''}
            {s.orderDraft.deliveryDate ? ` · delivery ${dateText(s.orderDraft.deliveryDate)}` : ''}
          </p>
        )}
      </Card>

      {script && (
        <Card>
          <div className="mb-2 flex items-center justify-between">
            <h3 className="text-sm font-semibold">{script.title}</h3>
            <span className="text-xs text-muted">
              {Math.min(i, script.lines.length)}/{script.lines.length}
            </span>
          </div>
          <Button
            variant="primary"
            icon="play"
            className="w-full"
            disabled={i >= script.lines.length}
            onClick={() => {
              const line = script.lines[i]!;
              setI(i + 1);
              void gaj.playDemo(line.transcript, line.confidence);
            }}
          >
            {i < script.lines.length ? script.lines[i]!.transcript : tr(lang, 'Script poori', 'Script mugiyitu', 'Script finished')}
          </Button>
        </Card>
      )}

      <TypedBox gaj={gaj} />
    </div>
  );
}

/** An example of what to say: clearly marked, never mistaken for data. */
function TryHint({ lang }: { lang: Gaj['lang'] }) {
  const lines =
    lang === 'kn-IN'
      ? ['Sunita akka, ravike', 'uddha hadinaidu, ede moovattaaru kaalu', 'aaytu']
      : lang === 'hi-IN'
        ? ['Sunita didi, blouse', 'lambai pandrah, chhaati sawa chhattis', 'ho gaya']
        : ['Sunita, blouse', 'length fifteen, chest thirty six and a quarter', 'done'];
  return (
    <div className="rounded-lg border border-dashed border-accent/50 bg-accent/5 px-4 py-3">
      <p className="text-xs font-semibold uppercase tracking-wide text-accent">
        {tr(lang, 'Udaharan: aise boliye', 'Udaaharane: heege heli', 'Example: try saying')}
      </p>
      <ol className="mt-1 space-y-0.5 text-sm">
        {lines.map((l, i) => (
          <li key={l}>
            <span className="text-muted">{i + 1}. </span>“{l}”
          </li>
        ))}
      </ol>
    </div>
  );
}

function TypedBox({ gaj }: { gaj: Gaj }) {
  const [text, setText] = useState('');
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (gaj.typedOpen) ref.current?.focus();
  }, [gaj.typedOpen]);
  return (
    <form
      className="flex gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (!text.trim()) return;
        void gaj.submitTyped(text);
        setText('');
      }}
    >
      <label className="relative flex-1">
        <span className="sr-only">Type instead</span>
        <Icon name="keyboard" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
        <input
          ref={ref}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={tr(gaj.lang, 'Ya likhiye…', 'Athava bareyiri…', 'Or type…')}
          className="min-h-tap w-full rounded border border-line bg-paper pl-10 pr-3 text-sm placeholder:text-muted"
        />
      </label>
      <Button variant="primary" type="submit">
        {tr(gaj.lang, 'Bhejo', 'Kalisi', 'Send')}
      </Button>
    </form>
  );
}
