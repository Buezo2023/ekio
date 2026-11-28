import { forwardRef, useEffect, useId, useMemo, useRef, type ButtonHTMLAttributes, type HTMLAttributes, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Star, X } from 'lucide-react';
import { range, seededRandom } from '../lib/utils';

const FOCUSABLE = 'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

const prefersReducedMotion = () => typeof window !== 'undefined' && Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

export type ButtonVariant = 'primary' | 'lime' | 'coral' | 'ghost' | 'soft' | 'dark';
export type ButtonSize = 'sm' | 'md' | 'lg';

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: ReactNode;
  iconRight?: ReactNode;
  full?: boolean;
};

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'primary', size = 'md', icon, iconRight, full, className = '', children, ...props },
  ref,
) {
  return (
    <button
      ref={ref}
      className={`btn btn--${variant} btn--${size} ${full ? 'btn--full' : ''} ${className}`}
      {...props}
    >
      {icon && <span className="btn__icon">{icon}</span>}
      <span>{children}</span>
      {iconRight && <span className="btn__icon btn__icon--right">{iconRight}</span>}
    </button>
  );
});

export function Card({
  tone = 'paper',
  className = '',
  children,
  ...props
}: HTMLAttributes<HTMLDivElement> & { tone?: 'paper' | 'ink' | 'lime' | 'coral' | 'teal' | 'flat' }) {
  return (
    <div className={`card card--${tone} ${className}`} {...props}>
      {children}
    </div>
  );
}

export function Badge({
  tone = 'neutral',
  children,
  className = '',
}: {
  tone?: 'neutral' | 'lime' | 'coral' | 'teal' | 'gold' | 'ink' | 'outline';
  children: ReactNode;
  className?: string;
}) {
  return <span className={`badge badge--${tone} ${className}`}>{children}</span>;
}

export function ProgressRing({
  value,
  size = 120,
  stroke = 9,
  color = 'var(--ink)',
  track = 'rgba(138,168,178,.28)',
  children,
  className = '',
}: {
  value: number;
  size?: number;
  stroke?: number;
  color?: string;
  track?: string;
  children?: ReactNode;
  className?: string;
}) {
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(100, value));
  const offset = circumference - (clamped / 100) * circumference;
  return (
    <div className={`ring ${className}`} style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke={track} strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
          style={{ transition: 'stroke-dashoffset .8s cubic-bezier(.22,1,.36,1)' }}
        />
      </svg>
      <div className="ring__content">{children}</div>
    </div>
  );
}

export function Bar({
  value,
  color = 'var(--ink)',
  height = 8,
  className = '',
}: {
  value: number;
  color?: string;
  height?: number;
  className?: string;
}) {
  return (
    <div className={`bar ${className}`} style={{ height }}>
      <span style={{ width: `${Math.max(0, Math.min(100, value))}%`, background: color }} />
    </div>
  );
}

export function Stars({ value, size = 16, className = '' }: { value: number; size?: number; className?: string }) {
  return (
    <span className={`stars ${className}`} role="img" aria-label={`${value} de 3 estrellas`}>
      {range(3).map((index) => (
        <Star
          key={index}
          size={size}
          strokeWidth={index < value ? 2.25 : 1.75}
          className={index < value ? 'star star--on' : 'star'}
        />
      ))}
    </span>
  );
}

export function Modal({
  open,
  onClose,
  title,
  eyebrow,
  children,
  size = 'md',
  footer,
}: {
  open: boolean;
  onClose: () => void;
  title?: string;
  eyebrow?: string;
  children: ReactNode;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  footer?: ReactNode;
}) {
  const dialogRef = useRef<HTMLDivElement | null>(null);
  // Parents pass a new onClose on every render: read it through a ref so the
  // focus handling below runs once per opening (not on every keystroke).
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!open) return;
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const appRoot = document.getElementById('root');
    // The dialog is portaled outside #root: make the page behind it unreachable.
    appRoot?.setAttribute('inert', '');
    const dialog = dialogRef.current;
    const focusables = () => [...(dialog?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? [])].filter((element) => element.offsetParent !== null);
    (dialog?.querySelector<HTMLElement>('[autofocus]') ?? focusables()[0] ?? dialog)?.focus();

    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onCloseRef.current();
        return;
      }
      if (event.key !== 'Tab') return;
      const items = focusables();
      if (!items.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    window.addEventListener('keydown', handleKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', handleKey);
      document.body.style.overflow = previous;
      appRoot?.removeAttribute('inert');
      opener?.focus();
    };
  }, [open]);

  if (!open) return null;
  return createPortal(
    <div className="modal-overlay" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <div ref={dialogRef} className={`modal modal--${size}`} role="dialog" aria-modal="true" aria-label={title ?? 'Ventana'} tabIndex={-1}>
        <div className="modal__head">
          <div>
            {eyebrow && <div className="eyebrow">{eyebrow}</div>}
            {title && <h2 className="modal__title">{title}</h2>}
          </div>
          <button className="icon-btn" onClick={onClose} aria-label="Cerrar">
            <X size={20} />
          </button>
        </div>
        <div className="modal__body">{children}</div>
        {footer && <div className="modal__footer">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}

export function Segmented<T extends string | number>({
  value,
  options,
  onChange,
  label,
}: {
  value: T;
  options: { value: T; label: string; hint?: string }[];
  onChange: (value: T) => void;
  label?: string;
}) {
  return (
    <div className="segmented" role="radiogroup" aria-label={label}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          role="radio"
          aria-checked={option.value === value}
          className={option.value === value ? 'segmented__item is-active' : 'segmented__item'}
          onClick={() => onChange(option.value)}
        >
          <span>{option.label}</span>
          {option.hint && <small>{option.hint}</small>}
        </button>
      ))}
    </div>
  );
}

export function Toggle({
  checked,
  onChange,
  label,
  hint,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  hint?: string;
}) {
  const id = useId();
  return (
    <label className="toggle-row">
      <span>
        <strong id={`${id}-label`}>{label}</strong>
        {hint && <small id={`${id}-hint`}>{hint}</small>}
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-labelledby={`${id}-label`}
        aria-describedby={hint ? `${id}-hint` : undefined}
        className={checked ? 'toggle is-on' : 'toggle'}
        onClick={() => onChange(!checked)}
      >
        <span />
      </button>
    </label>
  );
}

/**
  * Identidad de ekio + nombre del programa.
 */
export function Logo({ compact = false, onBlue = false }: { compact?: boolean; onBlue?: boolean }) {
  return (
    <span className={`logo ${compact ? 'logo--compact' : ''} ${onBlue ? 'logo--on-blue' : ''}`}>
      <img className="logo__shield" src={onBlue ? '/brand/ekio-symbol-white.svg' : '/brand/ekio-symbol-color.svg'} width={210} height={200} alt="ekio" />
      <span className="logo__text">
        <span className="logo__product">ekio</span>
        <small>Entrena tu voz</small>
      </span>
    </span>
  );
}

export function Confetti({ count = 34 }: { count?: number }) {
  // A seeded sequence keeps render pure while still looking random.
  const pieces = useMemo(() => {
    const random = seededRandom(count * 7919);
    return range(count).map((index) => ({
      id: index,
      left: random() * 100,
      delay: random() * 0.9,
      duration: 2.4 + random() * 1.8,
      rotate: random() * 360,
      color: ['var(--wca-gold)', 'var(--wca-blue)', 'var(--wca-slate)', 'var(--wca-gold)', '#ffffff'][index % 5],
      size: 6 + random() * 8,
    }));
  }, [count]);
  if (prefersReducedMotion()) return null;
  return (
    <div className="confetti" aria-hidden="true">
      {pieces.map((piece) => (
        <span
          key={piece.id}
          style={{
            left: `${piece.left}%`,
            animationDelay: `${piece.delay}s`,
            animationDuration: `${piece.duration}s`,
            background: piece.color,
            width: piece.size,
            height: piece.size * 0.45,
            transform: `rotate(${piece.rotate}deg)`,
          }}
        />
      ))}
    </div>
  );
}

