import type { ButtonHTMLAttributes, ReactNode } from 'react';
import type { Lang } from '../state/prompts';

/** Pick a UI string for the current language. */
export function tr(lang: Lang, hi: string, kn: string, en: string): string {
  return lang === 'hi-IN' ? hi : lang === 'kn-IN' ? kn : en;
}

const PATHS = {
  mic: (
    <>
      <rect x="9" y="2.5" width="6" height="12" rx="3" />
      <path d="M5 10.5v.5a7 7 0 0 0 14 0v-.5M12 18v3.5" />
    </>
  ),
  stop: <rect x="6.5" y="6.5" width="11" height="11" rx="1.5" />,
  speaker: <path d="M11 5 6.5 9H3v6h3.5l4.5 4zM15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13" />,
  users: <path d="M16 20v-1.5a3.5 3.5 0 0 0-3.5-3.5h-5A3.5 3.5 0 0 0 4 18.5V20M10 11.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM20 20v-1.5a3.5 3.5 0 0 0-2.5-3.35M15.5 4.65a3.5 3.5 0 0 1 0 6.7" />,
  calendar: <path d="M4 6h16v14H4zM4 10h16M8 3v4M16 3v4" />,
  settings: <path d="M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" />,
  back: <path d="M19 12H5M11 18l-6-6 6-6" />,
  play: <path d="M8 5v14l11-7z" />,
  keyboard: <path d="M3 7h18v10H3zM7 11h.01M11 11h.01M15 11h.01M8 14h8" />,
  trash: <path d="M4 7h16M9 7V4h6v3M6.5 7l1 13h9l1-13" />,
  download: <path d="M12 4v11M7 10l5 5 5-5M5 20h14" />,
  check: <path d="m5 12.5 4.5 4.5L19 7.5" />,
  search: <path d="M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-4-4" />,
  chevron: <path d="m9 6 6 6-6 6" />,
  refresh: <path d="M20 11a8 8 0 0 0-14.5-4.5L4 8M4 4v4h4M4 13a8 8 0 0 0 14.5 4.5L20 16M20 20v-4h-4" />,
  bell: <path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15zM10 20.5a2 2 0 0 0 4 0" />,
} as const;

export type IconName = keyof typeof PATHS;

export function Icon({ name, className = '' }: { name: IconName; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={`inline-block h-[1.15em] w-[1.15em] shrink-0 ${className}`}
    >
      {PATHS[name]}
    </svg>
  );
}

type Variant = 'primary' | 'secondary' | 'danger' | 'quiet';

const VARIANTS: Record<Variant, string> = {
  primary: 'bg-accent text-on-accent font-semibold hover:bg-accent/90',
  secondary: 'bg-paper text-ink border border-line hover:bg-surface',
  danger: 'bg-paper text-alert border border-alert/40 hover:bg-alert/10',
  quiet: 'bg-transparent text-accent hover:bg-surface',
};

export function Button({
  variant = 'secondary',
  icon,
  className = '',
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; icon?: IconName; children?: ReactNode }) {
  return (
    <button
      type="button"
      className={`inline-flex min-h-tap items-center justify-center gap-2 rounded px-4 py-2 text-sm transition-colors duration-150 disabled:opacity-40 ${VARIANTS[variant]} ${className}`}
      {...rest}
    >
      {icon && <Icon name={icon} />}
      {children}
    </button>
  );
}

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <section className={`rounded-lg border border-line bg-paper p-4 ${className}`}>{children}</section>;
}

export function SectionTitle({ children }: { children: ReactNode }) {
  return <h2 className="mb-2 mt-6 text-sm font-semibold uppercase tracking-wide text-muted">{children}</h2>;
}

/** A tappable list row. */
export function Row({ title, sub, right, onClick }: { title: ReactNode; sub?: ReactNode; right?: ReactNode; onClick?: () => void }) {
  const body = (
    <>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-semibold">{title}</span>
        {sub && <span className="block truncate text-sm text-muted">{sub}</span>}
      </span>
      {right && <span className="shrink-0 text-sm text-muted">{right}</span>}
      {onClick && <Icon name="chevron" className="text-muted" />}
    </>
  );
  return onClick ? (
    <button type="button" onClick={onClick} className="flex min-h-tap w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-surface">
      {body}
    </button>
  ) : (
    <div className="flex min-h-tap items-center gap-3 px-4 py-2.5">{body}</div>
  );
}

export function List({ children }: { children: ReactNode }) {
  return <div className="divide-y divide-line overflow-hidden rounded-lg border border-line bg-paper">{children}</div>;
}

export function BackBar({ title, onBack }: { title: ReactNode; onBack: () => void }) {
  return (
    <div className="mb-3 flex items-center gap-1">
      <button type="button" onClick={onBack} className="-ml-2 inline-flex min-h-tap min-w-tap items-center justify-center rounded text-accent hover:bg-surface" aria-label="Back">
        <Icon name="back" />
      </button>
      <h1 className="truncate text-xl">{title}</h1>
    </div>
  );
}
