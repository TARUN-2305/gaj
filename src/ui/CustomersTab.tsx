import { useEffect, useMemo, useState } from 'react';
import { nameSimilarity } from '../domain/names';
import { GENERIC_SCHEMA, getSchema } from '../domain/schemas';
import * as store from '../state/db';
import { dateText, fieldLabel, garmentLabel, inches } from '../state/prompts';
import { fieldSpec } from '../state/session';
import type { Gaj } from '../state/useGaj';
import { BackBar, Button, Card, Icon, List, Row, SectionTitle, tr } from './kit';

export default function CustomersTab({ gaj }: { gaj: Gaj }) {
  const [unlocked, setUnlocked] = useState<boolean | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  useEffect(() => {
    void store.hasPin().then((has) => setUnlocked(!has));
  }, []);
  if (unlocked === null) return null;
  if (!unlocked) return <PinGate onOk={() => setUnlocked(true)} />;
  if (open) return <Detail gaj={gaj} id={open} onBack={() => setOpen(null)} />;
  return <Customers gaj={gaj} onOpen={setOpen} />;
}

function Customers({ gaj, onOpen }: { gaj: Gaj; onOpen: (id: string) => void }) {
  const { lang } = gaj;
  const [q, setQ] = useState('');
  const shown = useMemo(() => {
    const sorted = [...gaj.records].sort((a, b) => b.createdAt - a.createdAt);
    const needle = q.trim().toLowerCase();
    if (!needle) return sorted;
    return sorted.filter(
      (r) =>
        r.customerName.toLowerCase().includes(needle) ||
        (r.area ?? '').toLowerCase().includes(needle) ||
        nameSimilarity(q, `${r.customerName} ${r.area ?? ''}`) >= 0.75,
    );
  }, [gaj.records, q]);

  return (
    <div>
      <label className="relative block">
        <span className="sr-only">Search customers</span>
        <Icon name="search" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={tr(lang, 'Naam ya jagah', 'Hesaru athava ooru', 'Search name or area')}
          className="min-h-tap w-full rounded border border-line bg-paper pl-10 pr-3 text-sm placeholder:text-muted"
        />
      </label>
      <SectionTitle>
        {shown.length} {tr(lang, 'naap', 'alate', shown.length === 1 ? 'record' : 'records')}
      </SectionTitle>
      {shown.length === 0 ? (
        <p className="text-sm text-muted">{tr(lang, 'Kuch nahi mila.', 'Enu sikkilla.', 'Nothing found.')}</p>
      ) : (
        <List>
          {shown.map((r) => (
            <Row
              key={r.id}
              title={r.customerName}
              sub={`${garmentLabel(r.garment, lang)}${r.area ? ` · ${r.area}` : ''}`}
              right={dateText(r.createdAt)}
              onClick={() => onOpen(r.id)}
            />
          ))}
        </List>
      )}
    </div>
  );
}

function Detail({ gaj, id, onBack }: { gaj: Gaj; id: string; onBack: () => void }) {
  const { lang } = gaj;
  const r = gaj.records.find((x) => x.id === id);
  if (!r) return <BackBar title="Not found" onBack={onBack} />;
  const schema = getSchema(r.garment) ?? GENERIC_SCHEMA;
  const keys = [...schema.fields.map((f) => f.key), ...Object.keys(r.values).filter((k) => !schema.fields.some((f) => f.key === k))];
  const orders = gaj.orders.filter((o) => o.recordId === r.id);
  return (
    <div>
      <BackBar title={r.customerName} onBack={onBack} />
      <p className="mb-3 text-sm text-muted">
        {garmentLabel(r.garment, lang)}
        {r.area ? ` · ${r.area}` : ''} · {dateText(r.createdAt)}
      </p>
      <div className="mb-4 flex gap-2">
        <Button variant="primary" icon="speaker" onClick={() => void gaj.readAloud(r)}>
          {tr(lang, 'Padh kar sunao', 'Odi heli', 'Read aloud')}
        </Button>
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
          {tr(lang, 'Mitao', 'Alisi', 'Delete')}
        </Button>
      </div>

      <List>
        {keys.map((k) => {
          const f = fieldSpec(k, r.garment);
          const v = r.values[k];
          return (
            <div key={k} className="flex items-center gap-3 px-4 py-2.5">
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{f ? fieldLabel(f, lang) : k}</p>
                {r.rawPhrases[k] && <p className="truncate text-xs text-muted">“{r.rawPhrases[k]}”</p>}
              </div>
              <p className="num text-xl font-semibold">{v === undefined ? <span className="text-line">–</span> : `${inches(v)}″`}</p>
            </div>
          );
        })}
      </List>

      {r.notes.length > 0 && (
        <>
          <SectionTitle>{tr(lang, 'Note', 'Tippani', 'Notes')}</SectionTitle>
          <Card>
            <ul className="list-inside list-disc text-sm">
              {r.notes.map((n, i) => (
                <li key={i}>{n}</li>
              ))}
            </ul>
          </Card>
        </>
      )}
      {orders.length > 0 && (
        <>
          <SectionTitle>Orders</SectionTitle>
          <List>
            {orders.map((o) => (
              <Row
                key={o.id}
                title={`${o.quantity} ${garmentLabel(o.garment, lang)}`}
                sub={[o.trialDate && `Trial ${dateText(o.trialDate)}`, o.deliveryDate && `Delivery ${dateText(o.deliveryDate)}`].filter(Boolean).join(' · ')}
              />
            ))}
          </List>
        </>
      )}
    </div>
  );
}

function PinGate({ onOk }: { onOk: () => void }) {
  const [pin, setPin] = useState('');
  const [bad, setBad] = useState(false);
  const press = async (digit: string) => {
    const next = (pin + digit).slice(0, 4);
    setPin(next);
    setBad(false);
    if (next.length === 4) {
      if (await store.checkPin(next)) onOk();
      else {
        setBad(true);
        setPin('');
      }
    }
  };
  return (
    <div className="mx-auto max-w-xs py-6 text-center">
      <p className="text-sm text-muted">Enter PIN</p>
      <p className="num mt-2 text-2xl tracking-[0.4em]" aria-live="polite">
        {'●'.repeat(pin.length).padEnd(4, '○')}
      </p>
      <p className="mt-1 h-5 text-sm text-alert">{bad ? 'Wrong PIN' : ''}</p>
      <div className="mt-3 grid grid-cols-3 gap-2">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', '⌫'].map((k) =>
          k === '' ? (
            <span key="blank" />
          ) : (
            <button
              key={k}
              type="button"
              aria-label={k === '⌫' ? 'Delete digit' : k}
              className="num min-h-[52px] rounded bg-surface text-lg hover:bg-line"
              onClick={() => (k === '⌫' ? setPin(pin.slice(0, -1)) : void press(k))}
            >
              {k}
            </button>
          ),
        )}
      </div>
    </div>
  );
}
