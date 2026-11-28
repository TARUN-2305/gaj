import { useState } from 'react';
import { useGaj } from './state/useGaj';
import CustomersTab from './ui/CustomersTab';
import { Icon, tr, type IconName } from './ui/kit';
import MeasureTab from './ui/MeasureTab';
import OrdersTab from './ui/OrdersTab';
import SettingsTab from './ui/SettingsTab';

type Tab = 'measure' | 'customers' | 'orders' | 'settings';

export default function App() {
  const gaj = useGaj();
  const [tab, setTab] = useState<Tab>('measure');
  const [demoId, setDemoId] = useState<string | null>(null);
  const { lang } = gaj;

  const tabs: Array<{ id: Tab; icon: IconName; label: string }> = [
    { id: 'measure', icon: 'mic', label: tr(lang, 'Naap', 'Alate', 'Measure') },
    { id: 'customers', icon: 'users', label: tr(lang, 'Grahak', 'Grahakaru', 'Customers') },
    { id: 'orders', icon: 'calendar', label: 'Orders' },
    { id: 'settings', icon: 'settings', label: tr(lang, 'Settings', 'Settings', 'Settings') },
  ];
  const title = tabs.find((t) => t.id === tab)!.label;

  return (
    <div className="flex min-h-screen flex-col bg-surface">
      <header className="sticky top-0 z-10 border-b border-line bg-paper/95 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-2xl items-center justify-between px-4">
          <p className="font-semibold">
            Gaj <span className="font-normal text-muted">· {title}</span>
          </p>
          {gaj.session.phase !== 'IDLE' && tab !== 'measure' && (
            <button type="button" onClick={() => setTab('measure')} className="rounded-full bg-ok/10 px-3 py-1 text-xs font-semibold text-ok">
              ● {tr(lang, 'Naap chal raha hai', 'Alate nadeyuttide', 'Measuring')}
            </button>
          )}
        </div>
      </header>

      <main className="mx-auto w-full max-w-2xl flex-1 px-4 pb-24 pt-4">
        {tab === 'measure' && <MeasureTab gaj={gaj} demoId={demoId} setDemoId={setDemoId} />}
        {tab === 'customers' && <CustomersTab gaj={gaj} />}
        {tab === 'orders' && <OrdersTab gaj={gaj} />}
        {tab === 'settings' && <SettingsTab gaj={gaj} />}
      </main>

      <nav className="fixed inset-x-0 bottom-0 z-10 border-t border-line bg-paper/95 backdrop-blur" aria-label="Sections">
        <div className="mx-auto grid max-w-2xl grid-cols-4">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              aria-current={tab === t.id ? 'page' : undefined}
              className={`flex min-h-[56px] flex-col items-center justify-center gap-0.5 text-xs ${tab === t.id ? 'text-accent' : 'text-muted hover:text-ink'}`}
            >
              <Icon name={t.icon} className="h-5 w-5" />
              {t.label}
            </button>
          ))}
        </div>
      </nav>
    </div>
  );
}
