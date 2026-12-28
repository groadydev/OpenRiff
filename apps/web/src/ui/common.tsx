import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Icon, type IconName } from './icons';

export function IconButton({ icon, label, shortcut, on, className = '', ...rest }: {
  icon: IconName;
  label: string;
  shortcut?: string;
  /** For toggles: whether it is on. */
  on?: boolean;
  className?: string;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button type="button" className={`icon-button ${on ? 'on' : ''} ${className}`} aria-label={label}
      aria-pressed={on} title={shortcut ? `${label} (${shortcut})` : label} {...rest}>
      <Icon name={icon} />
    </button>
  );
}

export function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => ref.current?.showModal(), []);
  return (
    <dialog ref={ref} aria-label={title} onClose={onClose}
      onPointerDown={(e) => e.target === ref.current && ref.current.close()}>
      <div className="dialog-body">
        <header>
          <h2>{title}</h2>
          <IconButton icon="close" label="Close" onClick={() => ref.current?.close()} />
        </header>
        {children}
      </div>
    </dialog>
  );
}

/** A button that opens a small list of actions. */
export function Menu({ label, icon, children, text, className = '' }: {
  label: string; icon: IconName; text?: string; className?: string; children: (close: () => void) => ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: Event) => {
      if (e instanceof KeyboardEvent ? e.key === 'Escape' : !ref.current?.contains(e.target as Node)) setOpen(false);
    };
    addEventListener('pointerdown', away, true);
    addEventListener('keydown', away);
    return () => {
      removeEventListener('pointerdown', away, true);
      removeEventListener('keydown', away);
    };
  }, [open]);
  return (
    <div className={`menu ${className}`} ref={ref}>
      <button type="button" className={text ? 'button' : 'icon-button'} aria-label={text ? undefined : label}
        title={label} aria-expanded={open} onClick={() => setOpen(!open)}>
        <Icon name={icon} />{text}
      </button>
      {open && <div className="menu-list">{children(() => setOpen(false))}</div>}
    </div>
  );
}

/** Whether something being dragged is files, and not text or a link. */
export const hasFiles = (e: { dataTransfer: DataTransfer | null }) => !!e.dataTransfer?.types.includes('Files');

/** A text or number box that applies on Enter or when you leave it. */
export function Field({ value, onCommit, label, className, width, numeric }: {
  value: string; label: string; className?: string; width?: string; numeric?: boolean;
  onCommit: (v: string) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <input className={className} aria-label={label} title={label} style={{ width }} value={draft ?? value}
      inputMode={numeric ? 'decimal' : undefined} spellCheck={false}
      onFocus={(e) => e.target.select()}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => {
        if (draft !== null && draft !== value) onCommit(draft);
        setDraft(null);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.currentTarget.blur();
        if (e.key === 'Escape') {
          setDraft(null);
          const input = e.currentTarget;
          requestAnimationFrame(() => input.blur());
        }
      }} />
  );
}

/** Parses a typed number, accepting a decimal comma, and keeps it in range. */
export function readNumber(text: string, min: number, max: number): number | null {
  const n = parseFloat(text.replace(',', '.').replace('−', '-'));
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : null;
}

/** Runs on every animation frame while mounted. */
export function useFrame(fn: () => void) {
  const latest = useRef(fn);
  latest.current = fn;
  useEffect(() => {
    let id = requestAnimationFrame(function tick() {
      latest.current();
      id = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(id);
  }, []);
}

/** Fader position (0 to 1) to gain: fine control near 0 dB, silent at the bottom, +6 dB at the top. */
export const faderToGain = (x: number) => 2 * x ** 3;
export const gainToFader = (g: number) => Math.cbrt(g / 2);
export const formatDb = (g: number) => {
  if (g < 1e-4) return '−∞ dB';
  const db = Math.round(200 * Math.log10(g)) / 10;
  return `${db < 0 ? '−' : '+'}${Math.abs(db).toFixed(1)} dB`;
};

export function Fader({ gain, label, onChange }: { gain: number; label: string; onChange: (g: number) => void }) {
  const x = gainToFader(gain);
  return (
    <input type="range" className="fader" min={0} max={1} step={0.001} value={x}
      style={{ '--fill': `${x * 100}%` } as React.CSSProperties}
      aria-label={label} aria-valuetext={formatDb(gain)} title={`${label}: ${formatDb(gain)}. Double-click for 0 dB.`}
      onChange={(e) => {
        const g = faderToGain(+e.target.value);
        // Settle on exactly 0 dB when close.
        onChange(Math.abs(g - 1) < 0.02 ? 1 : g);
      }}
      onDoubleClick={() => onChange(1)} />
  );
}

/** A dial. Drag up or right for more, double-click to reset, or use the arrow keys. */
export function Knob({ value, onChange, label, text, caption, showText, min = -1, max = 1, reset = 0, step = 0, ends }: {
  value: number; onChange: (v: number) => void; label: string; text: string; caption?: string;
  /** Writes the value below the caption. */
  showText?: boolean;
  min?: number; max?: number; reset?: number;
  /** Size of each step, for whole-number dials. */
  step?: number;
  /** Letters at either end, e.g. for left and right. */
  ends?: [string, string];
}) {
  const range = max - min;
  const set = (v: number) => {
    const near = Math.abs(v - reset) < range * 0.02;
    onChange(Math.max(min, Math.min(max, near ? reset : step ? Math.round(v / step) * step : v)));
  };
  return (
    <div className={`knob ${caption ? 'captioned' : ''}`} role="slider" tabIndex={0} aria-label={label} aria-valuemin={min} aria-valuemax={max}
      aria-valuenow={value} aria-valuetext={text} title={`${label}: ${text}. Double-click to reset.`}
      onPointerDown={(e) => {
        const el = e.currentTarget;
        const from = { x: e.clientX, y: e.clientY };
        el.setPointerCapture(e.pointerId);
        el.onpointermove = (ev) => set(value + ((from.y - ev.clientY + ev.clientX - from.x) * range) / 160);
        el.onpointerup = el.onpointercancel = () => { el.onpointermove = null; };
      }}
      onDoubleClick={() => onChange(reset)}
      onKeyDown={(e) => {
        const by = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[e.key];
        if (!by) return;
        e.preventDefault();
        e.stopPropagation();
        const size = step || range / 40;
        onChange(Math.max(min, Math.min(max, Math.round((value + by * size) * 1000) / 1000)));
      }}>
      {ends && <span>{ends[0]}</span>}
      <i style={{ rotate: `${((value - min) / range) * 270 - 135}deg` }} />
      {ends && <span>{ends[1]}</span>}
      {caption && <small>{caption}</small>}
      {showText && <output>{text}</output>}
    </div>
  );
}

export function PanKnob({ pan, label, caption, onChange }: { pan: number; label: string; caption?: string; onChange: (pan: number) => void }) {
  const text = Math.abs(pan) < 0.01 ? 'Centre' : `${Math.round(Math.abs(pan) * 100)}% ${pan < 0 ? 'left' : 'right'}`;
  return <Knob value={pan} label={label} text={text} caption={caption} ends={caption ? undefined : ['L', 'R']} onChange={onChange} />;
}

/** Shows a level by scaling an element, falling slowly after a peak. */
export function Meter({ read, vertical }: { read: () => number; vertical?: boolean }) {
  const bar = useRef<HTMLDivElement>(null);
  const level = useRef(0);
  useFrame(() => {
    const db = 20 * Math.log10(Math.max(read(), 1e-5));
    const now = Math.min(1, Math.max(0, (db + 60) / 60));
    const next = Math.max(now, level.current - 0.02);
    if (next === level.current && next === 0) return;
    level.current = next;
    if (!bar.current) return;
    bar.current.style.transform = vertical ? `scaleY(${next})` : `scaleX(${next})`;
    bar.current.dataset.hot = String(db >= 0);
  });
  return <div className={`meter ${vertical ? 'vertical' : ''}`} aria-hidden="true"><div ref={bar} /></div>;
}
