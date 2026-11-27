import { DEMO_SCRIPTS } from '../speech/demoScripts';
import { dateText, garmentLabel, LANGS, type Lang } from '../state/prompts';
import type { Gaj } from '../state/useGaj';
import { Button, Icon, Ruled, Screen, Section, tr } from './kit';
import TierBadge from './TierBadge';

const sameDay = (a: number, b: number) => new Date(a).toDateString() === new Date(b).toDateString();

const LANG_NOTE: Record<Lang, string> = {
  'hi-IN': 'lambai, chhaati, sawa, saadhe',
  'kn-IN': 'ಉದ್ದ, ಎದೆ, ಕಾಲು, ಮುಕ್ಕಾಲು',
  'en-IN': 'length, chest, and a quarter',
};

export default function HomeScreen({
  gaj,
  onStart,
  onDemo,
  onCustomers,
}: {
  gaj: Gaj;
  onStart: () => void;
  onDemo: (scriptId: string) => void;
  onCustomers: () => void;
}) {
  const { lang } = gaj;
  const now = Date.now();
  const today = gaj.orders.flatMap((o) => [
    ...(o.trialDate && sameDay(o.trialDate, now) ? [{ o, kind: 'trial' as const }] : []),
    ...(o.deliveryDate && sameDay(o.deliveryDate, now) ? [{ o, kind: 'delivery' as const }] : []),
  ]);
  const next = gaj.orders
    .filter((o) => (o.deliveryDate ?? 0) > now && !sameDay(o.deliveryDate!, now))
    .sort((a, b) => a.deliveryDate! - b.deliveryDate!)[0];

  return (
    <Screen>
      <header>
        <h1 className="text-4xl font-bold">
          Gaj <span className="font-semibold text-muted">गज ಗಜ</span>
        </h1>
        <p className="mt-1 text-muted">{tr(lang, 'Haath-free naap book', 'Kai-free alate pustaka', 'The hands-free naap book')}</p>
      </header>

      <button
        type="button"
        onClick={onStart}
        className="mt-8 flex w-full flex-col items-start gap-1 rounded-xl bg-tape px-6 py-7 text-left text-tape-ink transition-colors duration-150 hover:bg-tape/90"
      >
        <span className="flex items-center gap-3 font-display text-3xl font-bold">
          <Icon name="mic" />
          {tr(lang, 'Naap shuru', 'Alate shuru', 'Start measuring')}
        </span>
        <span className="text-lg">
          {tr(lang, 'Ek tap. Phir sirf boliye.', 'Ondu tap. Nantara maatra heli.', 'One tap. Then just talk.')}
        </span>
      </button>

      <div className="mt-4">
        <TierBadge mic={gaj.mic} speaker={gaj.speaker} health={gaj.health} lang={gaj.lang} />
      </div>

      <Section title={tr(lang, 'Bhasha', 'ಭಾಷೆ', 'Language')}>
        <div role="radiogroup" aria-label="Language" className="flex flex-col gap-2">
          {LANGS.map((l) => {
            const on = l.code === lang;
            return (
              <button
                key={l.code}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => gaj.setLang(l.code)}
                className={`flex min-h-tap items-center justify-between gap-3 rounded border px-4 py-2 text-left transition-colors duration-150 ${
                  on ? 'border-ink bg-surface' : 'border-line hover:border-muted'
                }`}
              >
                <span>
                  <span className="block text-lg font-semibold">{l.label}</span>
                  <span className="block text-muted">{LANG_NOTE[l.code]}</span>
                </span>
                {on && <Icon name="check" className="text-ink" />}
              </button>
            );
          })}
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2">
          <Button onClick={() => void gaj.toggleOnDevice()} disabled={!gaj.mic.apiPresent} aria-pressed={gaj.mic.onDevice}>
            {gaj.mic.onDevice && <Icon name="check" />}
            {tr(lang, 'Offline mode', 'Offline mode', 'Offline mode')}
          </Button>
          {gaj.mic.onDeviceMessage && <p className="text-muted">{gaj.mic.onDeviceMessage}</p>}
        </div>
      </Section>

      <Section title={tr(lang, 'Aaj', 'ಇವತ್ತು', 'Today')}>
        {today.length === 0 ? (
          <p className="text-muted">
            {tr(lang, 'Aaj koi trial ya delivery nahi.', 'Ivattu yaava trial athava delivery illa.', 'No trials or deliveries today.')}
          </p>
        ) : (
          <Ruled>
            {today.map(({ o, kind }) => (
              <li key={o.id + kind} className="flex items-baseline justify-between gap-3 py-3">
                <span>
                  <span className="font-semibold">{o.customerName}</span>
                  <span className="text-muted">
                    {' '}
                    · {o.quantity} {garmentLabel(o.garment, lang)}
                  </span>
                </span>
                <span className="font-semibold">{kind === 'trial' ? 'Trial' : 'Delivery'}</span>
              </li>
            ))}
          </Ruled>
        )}
        {next && (
          <p className="mt-3 text-muted">
            Next delivery: <span className="text-ink">{next.customerName}</span>, {dateText(next.deliveryDate!)}
          </p>
        )}
      </Section>

      <Section title={tr(lang, 'Demo, bina mic', 'Demo, mic illade', 'Demo, no microphone')}>
        <p className="mb-3 max-w-[60ch] text-muted">
          {tr(
            lang,
            'Pehle se likhe vaakya. Bilkul mic ki tarah chalte hain.',
            'Modale bareda vaakyagalu. Mic tarahave kelasa maaduttave.',
            'Recorded-style lines, sent through the same path as the microphone.',
          )}
        </p>
        <Ruled>
          {DEMO_SCRIPTS[lang].map((s) => (
            <li key={s.id}>
              <button
                type="button"
                onClick={() => onDemo(s.id)}
                className="flex min-h-tap w-full items-center gap-3 py-2 text-left text-lg hover:bg-surface"
              >
                <Icon name="play" className="text-muted" />
                <span className="flex-1">{s.title}</span>
                <span className="text-muted">{s.lines.length}</span>
              </button>
            </li>
          ))}
        </Ruled>
      </Section>

      <Section title={tr(lang, 'Naap book', 'ಅಳತೆ ಪುಸ್ತಕ', 'Naap book')}>
        <Button icon="book" onClick={onCustomers} className="w-full text-lg">
          <span className="flex-1">
            {gaj.records.length} {tr(lang, 'naap', 'alate', 'records')}
          </span>
        </Button>
      </Section>
    </Screen>
  );
}
