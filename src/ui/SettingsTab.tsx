import { useState } from 'react';
import * as store from '../state/db';
import { LANGS } from '../state/prompts';
import type { Gaj } from '../state/useGaj';
import { Button, Card, Icon, List, Row, SectionTitle, tr } from './kit';

export default function SettingsTab({ gaj }: { gaj: Gaj }) {
  const { lang, health } = gaj;
  const [pinMsg, setPinMsg] = useState('');
  const [newPin, setNewPin] = useState('');
  const state = (s?: { engine: string; local: { name: string | null; state: string; progress: number } }) =>
    !s ? 'unavailable' : s.engine === 'sarvam' ? 'Sarvam (cloud)' : s.local.state === 'ready' ? `${s.local.name}` : `${s.local.name} · ${s.local.state} ${Math.round(s.local.progress * 100)}%`;

  return (
    <div>
      <SectionTitle>{tr(lang, 'Bhasha', 'Bhaashe', 'Language')}</SectionTitle>
      <List>
        {LANGS.map((l) => (
          <button
            key={l.code}
            type="button"
            role="radio"
            aria-checked={l.code === lang}
            onClick={() => gaj.setLang(l.code)}
            className="flex min-h-tap w-full items-center justify-between px-4 py-2.5 text-left hover:bg-surface"
          >
            <span>{l.label}</span>
            {l.code === lang && <Icon name="check" className="text-accent" />}
          </button>
        ))}
      </List>

      <SectionTitle>Speech and AI</SectionTitle>
      <List>
        <Row title="Listening" sub={health ? state(health.asr[lang]) : 'Speech service not reachable, using browser speech'} />
        <Row
          title="Jarvis (tool-calling agent)"
          sub={health?.jarvis?.engine && health.jarvis.engine !== 'none' ? `${health.jarvis.engine}${health.jarvis.problem ? ` · ${health.jarvis.problem.slice(0, 80)}` : ''}` : 'Off: add GROQ_API_KEY to .env'}
        />
        <Row title="Understanding" sub={health?.agent?.engine && health.agent.engine !== 'none' ? `AI agent: ${health.agent.engine}` : 'AI agent: key not set (rule-based parser)'} />
        <Row title="Voice" sub={health ? state(health.tts[lang]) : 'Browser voice'} />
        <Row title="Sarvam key" sub={health?.sarvam.key === 'set' ? `Set${health.sarvam.problem ? ` · ${health.sarvam.problem}` : ''}` : 'Not set. Add SARVAM_API_KEY to .env for cloud speech and the AI agent.'} />
      </List>

      <SectionTitle>Data on this device</SectionTitle>
      <Card className="space-y-3">
        <p className="text-sm text-muted">Records stay in this browser. Export a copy, or erase everything.</p>
        <div className="flex flex-wrap gap-2">
          <Button
            icon="download"
            onClick={async () => {
              const json = await store.exportJson();
              const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
              const a = document.createElement('a');
              a.href = url;
              a.download = `gaj-naap-book-${new Date().toISOString().slice(0, 10)}.json`;
              a.click();
              setTimeout(() => URL.revokeObjectURL(url), 1000);
            }}
          >
            Export JSON
          </Button>
          <Button
            icon="refresh"
            onClick={async () => {
              if (window.confirm('Go back to the sample customers, orders and reminder? Everything else on this device is erased.')) await gaj.resetDemo();
            }}
          >
            Reset demo data
          </Button>
          <Button
            variant="danger"
            icon="trash"
            onClick={async () => {
              if (window.confirm('Delete every record, order and the PIN from this device? This cannot be undone.')) await gaj.wipe();
            }}
          >
            Erase all
          </Button>
        </div>
        <form
          className="flex flex-wrap items-center gap-2 border-t border-line pt-3"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!/^\d{4}$/.test(newPin)) {
              setPinMsg('The PIN needs 4 digits.');
              return;
            }
            await store.setPin(newPin);
            setNewPin('');
            setPinMsg('PIN set for the Customers tab.');
          }}
        >
          <input
            inputMode="numeric"
            maxLength={4}
            value={newPin}
            onChange={(e) => setNewPin(e.target.value.replace(/\D/g, ''))}
            placeholder="4-digit PIN"
            aria-label="New PIN"
            className="num min-h-tap w-32 rounded border border-line bg-paper px-3 text-sm"
          />
          <Button type="submit">Set PIN</Button>
          <Button
            variant="quiet"
            onClick={async () => {
              await store.clearPin();
              setPinMsg('PIN removed.');
            }}
          >
            Remove PIN
          </Button>
        </form>
        {pinMsg && <p className="text-sm">{pinMsg}</p>}
        <p className="text-xs text-muted">The PIN is a prototype privacy gate, not real security.</p>
      </Card>
    </div>
  );
}
