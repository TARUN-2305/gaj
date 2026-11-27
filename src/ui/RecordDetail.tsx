import { GENERIC_SCHEMA, getSchema } from '../domain/schemas';
import { fieldSpec } from '../state/session';
import { dateText, fieldLabel, garmentLabel, inches } from '../state/prompts';
import type { Gaj } from '../state/useGaj';
import { Button, Card, Header, tr } from './kit';

export default function RecordDetail({ gaj, id, onBack }: { gaj: Gaj; id: string; onBack: () => void }) {
  const { lang } = gaj;
  const r = gaj.records.find((x) => x.id === id);
  if (!r) {
    return (
      <main className="mx-auto max-w-xl px-4 py-4">
        <Header title="—" onBack={onBack} />
      </main>
    );
  }
  const schema = getSchema(r.garment) ?? GENERIC_SCHEMA;
  const keys = [
    ...schema.fields.map((f) => f.key),
    ...Object.keys(r.values).filter((k) => !schema.fields.some((f) => f.key === k)),
  ];
  const orders = gaj.orders.filter((o) => o.recordId === r.id);

  return (
    <main className="mx-auto flex max-w-xl flex-col gap-4 px-4 py-4">
      <Header title={r.customerName} onBack={onBack} />
      <p className="text-xl text-gray-300">
        <span className="text-amber-300">{garmentLabel(r.garment, lang)}</span>
        {r.area ? ` · ${r.area}` : ''} · {dateText(r.createdAt)} · Tier {r.tier}
      </p>

      <Button variant="primary" className="text-2xl" onClick={() => void gaj.readAloud(r)}>
        🔊 {tr(lang, 'Padh kar sunao', 'Odi heli', 'Read aloud')}
      </Button>

      <Card>
        <table className="w-full text-left">
          <thead>
            <tr className="text-base text-gray-400">
              <th className="py-1 font-normal">Field</th>
              <th className="py-1 font-normal">in</th>
              <th className="py-1 font-normal">Heard</th>
            </tr>
          </thead>
          <tbody>
            {keys.map((k) => {
              const f = fieldSpec(k, r.garment);
              const v = r.values[k];
              return (
                <tr key={k} className="border-t border-gray-800 align-top">
                  <td className="py-2 pr-2 text-xl">
                    {f ? fieldLabel(f, lang) : k}
                    {f && <span className="block text-base text-gray-500">{lang === 'kn-IN' ? f.labelKn : f.labelHi} · {f.labelEn}</span>}
                  </td>
                  <td className="py-2 pr-2 text-3xl font-bold tabular-nums">{v === undefined ? '—' : inches(v)}</td>
                  <td className="py-2 text-lg text-gray-300">{r.rawPhrases[k] ?? ''}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </Card>

      {r.notes.length > 0 && (
        <Card>
          <h2 className="text-xl font-bold">Notes</h2>
          <ul className="mt-2 list-inside list-disc text-xl">
            {r.notes.map((n, i) => (
              <li key={i}>{n}</li>
            ))}
          </ul>
        </Card>
      )}

      {orders.length > 0 && (
        <Card>
          <h2 className="text-xl font-bold">Orders</h2>
          <ul className="mt-2 flex flex-col gap-1 text-xl">
            {orders.map((o) => (
              <li key={o.id}>
                {o.quantity} {garmentLabel(o.garment, lang)}
                {o.trialDate ? ` · trial ${dateText(o.trialDate)}` : ''}
                {o.deliveryDate ? ` · delivery ${dateText(o.deliveryDate)}` : ''}
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Button
        variant="danger"
        className="mt-4"
        onClick={async () => {
          if (window.confirm(`Delete ${r.customerName}'s ${r.garment} record and its orders? This cannot be undone.`)) {
            await gaj.removeRecord(r.id);
            onBack();
          }
        }}
      >
        🗑 Delete record
      </Button>
    </main>
  );
}
