import { DEMO_SCRIPTS } from '../speech/demoScripts';
import { dateText, garmentLabel, LANGS } from '../state/prompts';
import type { Gaj } from '../state/useGaj';
import { Button, Card, tr } from './kit';
import TierBadge from './TierBadge';

function sameDay(a: number, b: number) {
  const x = new Date(a);
  const y = new Date(b);
  return x.toDateString() === y.toDateString();
}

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

  return (
    <main className="mx-auto flex max-w-xl flex-col gap-5 px-4 py-6">
      <header className="flex items-end justify-between gap-2">
        <div>
          <h1 className="text-5xl font-bold tracking-tight">Gaj · गज · ಗಜ</h1>
          <p className="mt-1 text-gray-300">{tr(lang, 'Haath-free naap book', 'Kai-free alate pustaka', 'Hands-free naap book')}</p>
        </div>
      </header>

      <TierBadge mic={gaj.mic} speaker={gaj.speaker} />

      <button
        type="button"
        onClick={onStart}
        className="min-h-[9rem] w-full rounded-3xl bg-amber-400 px-6 py-8 text-4xl font-extrabold text-gray-950 shadow-lg active:bg-amber-500"
      >
        🎙 {tr(lang, 'Naap shuru', 'Alate shuru · ಅಳತೆ ಶುರು', 'Start measuring')}
        <span className="mt-2 block text-lg font-semibold">
          {tr(lang, 'Ek tap. Phir sirf boliye.', 'Ondu tap. Nantara maatra heli.', 'One tap. Then just talk.')}
        </span>
      </button>

      <Card>
        <label className="block text-lg text-gray-300" htmlFor="lang">
          {tr(lang, 'Bhasha', 'Bhaashe · ಭಾಷೆ', 'Language')}
        </label>
        <select
          id="lang"
          value={lang}
          onChange={(e) => gaj.setLang(e.target.value as typeof lang)}
          className="mt-1 min-h-tap w-full rounded-xl border border-gray-600 bg-gray-800 px-3 text-xl"
        >
          {LANGS.map((l) => (
            <option key={l.code} value={l.code}>
              {l.label}
            </option>
          ))}
        </select>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <Button onClick={() => void gaj.toggleOnDevice()} disabled={!gaj.mic.apiPresent}>
            {gaj.mic.onDevice ? '✓ Offline mode on' : 'Offline mode'}
          </Button>
          {gaj.mic.onDeviceMessage && <p className="text-base text-gray-300">{gaj.mic.onDeviceMessage}</p>}
        </div>
      </Card>

      <Card>
        <h2 className="text-2xl font-bold">{tr(lang, 'Aaj', 'Ivattu · ಇವತ್ತು', 'Today')}</h2>
        {today.length === 0 ? (
          <p className="mt-2 text-gray-400">{tr(lang, 'Aaj koi trial ya delivery nahi.', 'Ivattu yaava trial athava delivery illa.', 'No trials or deliveries today.')}</p>
        ) : (
          <ul className="mt-2 flex flex-col gap-2">
            {today.map(({ o, kind }) => (
              <li key={o.id + kind} className="flex justify-between gap-2 rounded-xl bg-gray-800 px-3 py-2">
                <span>
                  <b>{o.customerName}</b> · {o.quantity} {garmentLabel(o.garment, lang)}
                </span>
                <span className={kind === 'trial' ? 'text-sky-300' : 'text-emerald-300'}>{kind}</span>
              </li>
            ))}
          </ul>
        )}
        {gaj.orders.some((o) => (o.deliveryDate ?? 0) > now) && (
          <p className="mt-3 text-base text-gray-400">
            Next delivery:{' '}
            {(() => {
              const next = gaj.orders
                .filter((o) => (o.deliveryDate ?? 0) > now)
                .sort((a, b) => a.deliveryDate! - b.deliveryDate!)[0]!;
              return `${next.customerName}, ${dateText(next.deliveryDate!)}`;
            })()}
          </p>
        )}
      </Card>

      <Card>
        <h2 className="text-2xl font-bold">{tr(lang, 'Demo (bina mic)', 'Demo (mic illade)', 'Demo (no mic needed)')}</h2>
        <p className="mt-1 text-base text-gray-400">
          Plays recorded-style utterances through the same pipeline as the microphone.
        </p>
        <div className="mt-3 flex flex-col gap-2">
          {DEMO_SCRIPTS[lang].map((s) => (
            <Button key={s.id} onClick={() => onDemo(s.id)}>
              ▶ {s.title}
            </Button>
          ))}
        </div>
      </Card>

      <Button variant="secondary" className="text-2xl" onClick={onCustomers}>
        📒 {tr(lang, 'Naap book', 'Alate pustaka', 'Naap book')} ({gaj.records.length})
      </Button>
    </main>
  );
}
