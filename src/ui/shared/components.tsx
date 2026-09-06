import type { ButtonHTMLAttributes, HTMLAttributes, ReactNode } from "react";
import "./components.css";

type ButtonVariant = "primary" | "secondary" | "ghost" | "danger" | "icon";

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  block?: boolean;
  loading?: boolean;
  icon?: ReactNode;
}

export function Button({
  variant = "secondary",
  block,
  loading,
  icon,
  children,
  className = "",
  disabled,
  ...props
}: ButtonProps) {
  const cls = [
    "scout-btn",
    `scout-btn--${variant}`,
    block ? "scout-btn--block" : "",
    loading ? "scout-btn--loading" : "",
    className,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <button className={cls} disabled={disabled || loading} aria-busy={loading} {...props}>
      {loading && <Spinner size={14} />}
      {icon && !loading && <span className="scout-btn__icon">{icon}</span>}
      {children}
    </button>
  );
}

export function Card({ children, className = "", ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={`scout-card ${className}`.trim()} {...props}>
      {children}
    </div>
  );
}

export function Badge({
  children,
  tone = "default",
}: {
  children: ReactNode;
  tone?: "default" | "green" | "warn" | "muted" | "danger";
}) {
  return <span className={`scout-badge scout-badge--${tone}`}>{children}</span>;
}

export function Stat({
  value,
  label,
  icon,
  tone = "default",
}: {
  value: number | string;
  label: string;
  icon?: ReactNode;
  tone?: "default" | "green" | "muted";
}) {
  return (
    <div className={`scout-stat scout-stat--${tone}`}>
      {icon && <span className="scout-stat__icon">{icon}</span>}
      <b>{value}</b>
      <span>{label}</span>
    </div>
  );
}

export function Toast({
  message,
  action,
  onAction,
  tone = "default",
}: {
  message: string;
  action?: string;
  onAction?: () => void;
  tone?: "default" | "error" | "success";
}) {
  return (
    <div className={`scout-toast scout-toast--${tone} scout-animate-in`} role="status">
      <span>{message}</span>
      {action && onAction && (
        <button type="button" className="scout-toast__action" onClick={onAction}>
          {action}
        </button>
      )}
    </div>
  );
}

export function EmptyState({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="scout-empty">
      <p className="scout-empty__title">{title}</p>
      {children && <div className="scout-empty__body">{children}</div>}
    </div>
  );
}

export function Spinner({ size = 18 }: { size?: number }) {
  return (
    <span
      className="scout-spinner"
      style={{ width: size, height: size }}
      aria-hidden="true"
    />
  );
}

export function ProgressBar({ value, max }: { value: number; max: number }) {
  const pct = max > 0 ? Math.round((value / max) * 100) : 0;
  return (
    <div className="scout-progress" role="progressbar" aria-valuenow={value} aria-valuemin={0} aria-valuemax={max}>
      <div className="scout-progress__fill" style={{ width: `${pct}%` }} />
    </div>
  );
}

export function UrlChip({
  url,
  onCopy,
}: {
  url: string;
  onCopy?: () => void;
}) {
  return (
    <div className="scout-url-chip">
      <a href={url} target="_blank" rel="noreferrer" className="scout-url-chip__link">
        {url}
      </a>
      {onCopy && (
        <button type="button" className="scout-url-chip__copy" onClick={onCopy} title="Copy link" aria-label="Copy link">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <rect x="9" y="9" width="13" height="13" rx="2" />
            <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
          </svg>
        </button>
      )}
    </div>
  );
}
