import { GENERIC_SCHEMA, getSchema } from '../domain/schemas';
import { dateText, fieldLabel, garmentLabel, inches } from '../state/prompts';
import { fieldSpec } from '../state/session';
import type { Gaj } from '../state/useGaj';
import { Button, Screen, Section, TopBar, tr } from './kit';

export default function RecordDetail({ gaj, id, onBack }: { gaj: Gaj; id: string; onBack: () => void }) {
  const { lang } = gaj;
  const r = gaj.records.find((x) => x.id === id);
  if (!r) {
    return (
      <Screen>
        <TopBar title="Not found" onBack={onBack} backLabel="Naap book" />
      </Screen>
    );
  }
  const schema = getSchema(r.garment) ?? GENERIC_SCHEMA;
  const keys = [
    ...schema.fields.map((f) => f.key),
    ...Object.keys(r.values).filter((k) => !schema.fields.some((f) => f.key === k)),
  ];
  const orders = gaj.orders.filter((o) => o.recordId === r.id);

  return (
    <Screen>
      <TopBar title={r.customerName} onBack={onBack} backLabel="Naap book" />
      <p className="mt-1 text-lg text-muted">
        <span className="text-ink">{garmentLabel(r.garment, lang)}</span>
        {r.area ? ` · ${r.area}` : ''} · {dateText(r.createdAt)} · Tier {r.tier}
      </p>

      <Button variant="primary" icon="speaker" className="mt-6 w-full text-lg" onClick={() => void gaj.readAloud(r)}>
        {tr(lang, 'Padh kar sunao', 'Odi heli', 'Read aloud')}
      </Button>

      <table className="mt-8 w-full border-t-2 border-ink text-left">
        <caption className="sr-only">Measurements in inches, with the words heard</caption>
        <thead className="sr-only">
          <tr>
            <th>Field and words heard</th>
            <th>Inches</th>
          </tr>
        </thead>
        <tbody>
          {keys.map((k) => {
            const f = fieldSpec(k, r.garment);
            const v = r.values[k];
            return (
              <tr key={k} className="border-b border-line align-top">
                <th scope="row" className="py-3 pr-3 font-normal">
                  <span className="block text-lg font-semibold">
                    {f ? fieldLabel(f, lang) : k}
                    {f && (
                      <span className="font-normal text-muted">
                        {' '}
                        {lang === 'kn-IN' ? f.labelKn : f.labelHi} · {f.labelEn}
                      </span>
                    )}
                  </span>
                  {r.rawPhrases[k] && (
                    <span className="mt-0.5 block break-words italic text-muted">“{r.rawPhrases[k]}”</span>
                  )}
                </th>
                <td className="num whitespace-nowrap py-3 text-right font-display text-3xl font-bold">
                  {v === undefined ? <span className="text-line">–</span> : `${inches(v)}″`}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>

      {r.notes.length > 0 && (
        <Section title={tr(lang, 'Note', 'Tippani', 'Notes')}>
          <ul className="list-inside list-disc text-lg">
            {r.notes.map((n, i) => (
              <li key={i}>{n}</li>
            ))}
          </ul>
        </Section>
      )}

      {orders.length > 0 && (
        <Section title="Orders">
          <ul className="divide-y divide-line border-y border-line">
            {orders.map((o) => (
              <li key={o.id} className="py-3 text-lg">
                <span className="font-semibold">
                  {o.quantity} {garmentLabel(o.garment, lang)}
                </span>
                <span className="text-muted">
                  {o.trialDate ? ` · trial ${dateText(o.trialDate)}` : ''}
                  {o.deliveryDate ? ` · delivery ${dateText(o.deliveryDate)}` : ''}
                </span>
              </li>
            ))}
          </ul>
        </Section>
      )}

      <div className="mt-14 border-t border-line pt-6">
        <Button
          variant="danger"
          icon="trash"
          onClick={async () => {
            if (window.confirm(`Delete ${r.customerName}'s ${r.garment} record and its orders? This cannot be undone.`)) {
              await gaj.removeRecord(r.id);
              onBack();
            }
          }}
        >
          {tr(lang, 'Ye naap mitao', 'Ee alate alisi', 'Delete this record')}
        </Button>
      </div>
    </Screen>
  );
}
