import React, { useState } from "react";
import * as Tooltip from "@radix-ui/react-tooltip";
import {
  AlertCircle,
  ArrowDownRight,
  ArrowUpRight,
  ChevronDown,
  HelpCircle,
  Inbox,
  Minus,
  RefreshCw,
} from "lucide-react";
import { useApp } from "@/context/AppContext";
import { formatDelta } from "@/i18n/formatters";
import { cn } from "@/lib/utils";

/* ---------- Surface Card ---------- */
export function Card({
  children,
  className,
  interactive = false,
  ...rest
}: React.HTMLAttributes<HTMLDivElement> & { interactive?: boolean }) {
  return (
    <div
      className={cn(
        "rounded-2xl bg-surface shadow-card transition-shadow duration-200 ease-apple",
        interactive && "hover:shadow-card-hover",
        className
      )}
      {...rest}
    >
      {children}
    </div>
  );
}

/* ---------- Page Header ---------- */
export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: string;
  eyebrow?: string;
  actions?: React.ReactNode;
}) {
  return (
    <header className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div className="max-w-3xl">
        <h1 className="text-[22px] font-semibold tracking-[-0.024em] text-ink sm:text-[24px]">
          {title}
        </h1>
        {description && (
          <p className="mt-1 text-[13.5px] leading-relaxed text-ink-secondary">{description}</p>
        )}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2.5">{actions}</div>}
    </header>
  );
}

/* ---------- Compact Info Disclosure ---------- */
export function InfoDisclosure({
  label,
  children,
  className,
}: {
  label: string;
  children: React.ReactNode;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div className={cn("inline-block max-w-full", className)}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-[12px] font-medium text-ink-tertiary transition-colors hover:bg-surface-subtle hover:text-ink"
      >
        <HelpCircle className="h-3.5 w-3.5 text-brand" />
        <span>{label}</span>
        <ChevronDown
          className={cn("h-3.5 w-3.5 transition-transform duration-150", open && "rotate-180")}
        />
      </button>
      {open && (
        <div className="mt-2 rounded-xl border border-hairline bg-surface-subtle/70 px-3.5 py-2.5 text-[12.5px] leading-relaxed text-ink-secondary">
          {children}
        </div>
      )}
    </div>
  );
}

/* ---------- Info Tooltip ---------- */
export function InfoTooltip({
  content,
  label,
}: {
  content: string;
  label?: string;
}) {
  const { t } = useApp();
  return (
    <Tooltip.Provider delayDuration={150}>
      <Tooltip.Root>
        <Tooltip.Trigger asChild>
          <button
            type="button"
            aria-label={label ?? t.common.details}
            className="inline-flex h-4 w-4 items-center justify-center rounded-full text-ink-tertiary transition-colors hover:text-ink"
          >
            <HelpCircle className="h-3.5 w-3.5" />
          </button>
        </Tooltip.Trigger>
        <Tooltip.Portal>
          <Tooltip.Content
            side="top"
            sideOffset={6}
            className="z-50 max-w-xs rounded-xl border border-hairline-strong bg-surface-elevated px-3.5 py-2.5 text-[12px] leading-relaxed text-ink shadow-elevated"
          >
            {content}
            <Tooltip.Arrow className="fill-surface-elevated" />
          </Tooltip.Content>
        </Tooltip.Portal>
      </Tooltip.Root>
    </Tooltip.Provider>
  );
}

/* ---------- Status Badge ---------- */
export type BadgeTone = "neutral" | "positive" | "warning" | "danger" | "info" | "brand";

const badgeStyles: Record<BadgeTone, string> = {
  neutral: "bg-surface-subtle text-ink-secondary border border-hairline",
  positive: "bg-semantic-positive-bg text-semantic-positive",
  warning: "bg-semantic-warning-bg text-semantic-warning",
  danger: "bg-semantic-danger-bg text-semantic-danger",
  info: "bg-glacier-mist text-glacier-ink",
  brand: "bg-brand-mist text-brand-ink",
};

export function Badge({
  children,
  tone = "neutral",
  className,
}: {
  children: React.ReactNode;
  tone?: BadgeTone;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11.5px] font-medium whitespace-nowrap",
        badgeStyles[tone],
        className
      )}
    >
      {children}
    </span>
  );
}

/* ---------- Button ---------- */
export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";

const buttonStyles: Record<ButtonVariant, string> = {
  primary:
    "bg-brand text-white hover:bg-brand-hover shadow-[0_1px_2px_rgba(0,0,0,0.2),inset_0_1px_0_rgba(255,255,255,0.2)] disabled:opacity-50",
  secondary:
    "bg-surface-subtle text-ink border border-hairline-strong hover:bg-titanium disabled:opacity-50",
  ghost: "text-ink-secondary hover:bg-surface-subtle hover:text-ink disabled:opacity-50",
  danger:
    "bg-semantic-danger text-white hover:opacity-90 shadow-sm disabled:opacity-50",
};

export function Button({
  variant = "secondary",
  size = "md",
  className,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: "sm" | "md";
}) {
  return (
    <button
      className={cn(
        "inline-flex items-center justify-center gap-2 rounded-xl font-medium transition-all duration-150 ease-apple active:scale-[0.985] cursor-pointer disabled:cursor-not-allowed",
        size === "sm" ? "h-8 px-3 text-[12.5px]" : "h-9 px-4 text-[13px]",
        buttonStyles[variant],
        className
      )}
      {...props}
    />
  );
}

/* ---------- KPI Card (macOS Pro Graphite Aesthetic) ---------- */
export function KpiCard({
  label,
  value,
  sublabel,
  deltaPct,
  deltaLabel,
  invertDelta = false,
  tooltip,
  accent = false,
  icon,
}: {
  label: string;
  value: string;
  sublabel?: string;
  deltaPct?: number | null;
  deltaLabel?: string;
  invertDelta?: boolean;
  tooltip?: string;
  accent?: boolean;
  icon?: React.ReactNode;
}) {
  const { language } = useApp();
  const hasDelta = deltaPct !== undefined && deltaPct !== null && !Number.isNaN(deltaPct);
  const isPositive = hasDelta ? (invertDelta ? deltaPct! <= 0 : deltaPct! >= 0) : null;

  return (
    <Card
      interactive
      className={cn(
        "p-5 flex flex-col justify-between min-h-[132px]",
        accent && "ring-1 ring-brand/30"
      )}
    >
      <div className="flex items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          {icon && (
            <span
              className={cn(
                "flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-hairline",
                accent
                  ? "bg-brand-mist text-brand border-brand/25"
                  : "bg-titanium/80 text-ink-secondary"
              )}
            >
              {icon}
            </span>
          )}
          <span className="truncate text-[13px] font-medium text-ink">{label}</span>
        </div>
        {tooltip && <InfoTooltip content={tooltip} label={label} />}
      </div>

      <div className="mt-4">
        <div className="flex flex-wrap items-baseline gap-2.5">
          <span className="text-[24px] sm:text-[26px] font-semibold tracking-[-0.026em] text-ink tabular-nums leading-none">
            {value}
          </span>
          {deltaPct !== undefined && (
            <span
              className={cn(
                "inline-flex items-center gap-0.5 text-[11.5px] font-medium tabular-nums",
                !hasDelta
                  ? "text-ink-tertiary"
                  : isPositive
                    ? "text-semantic-positive"
                    : "text-semantic-danger"
              )}
            >
              {!hasDelta ? (
                <Minus className="h-3 w-3" />
              ) : deltaPct! > 0 ? (
                <ArrowUpRight className="h-3.5 w-3.5" />
              ) : deltaPct! < 0 ? (
                <ArrowDownRight className="h-3.5 w-3.5" />
              ) : (
                <Minus className="h-3 w-3" />
              )}
              {formatDelta(deltaPct, language)}
            </span>
          )}
        </div>
        {(sublabel || deltaLabel) && (
          <p className="mt-2 text-[12px] text-ink-tertiary leading-relaxed">
            {sublabel ?? deltaLabel}
          </p>
        )}
      </div>
    </Card>
  );
}

/* ---------- Skeleton Loader ---------- */
export function Skeleton({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        "animate-pulse rounded-xl bg-surface-subtle border border-hairline/70",
        className
      )}
    />
  );
}

export function PageSkeleton() {
  const { t } = useApp();
  return (
    <div className="space-y-5" aria-busy="true" aria-label={t.common.loading}>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[1, 2, 3, 4].map((i) => (
          <Skeleton key={i} className="h-[132px] rounded-2xl" />
        ))}
      </div>
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <Skeleton className="h-[370px] rounded-2xl lg:col-span-8" />
        <Skeleton className="h-[370px] rounded-2xl lg:col-span-4" />
      </div>
      <Skeleton className="h-[260px] rounded-2xl" />
    </div>
  );
}

/* ---------- Empty State ---------- */
export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <Card className="flex flex-col items-center justify-center px-6 py-14 text-center">
      <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-surface-subtle text-ink-tertiary border border-hairline">
        <Inbox className="h-5 w-5" />
      </div>
      <h3 className="mt-4 text-[15px] font-semibold text-ink">{title}</h3>
      <p className="mt-1.5 max-w-md text-[13px] text-ink-secondary">{description}</p>
      {action && <div className="mt-5">{action}</div>}
    </Card>
  );
}

/* ---------- Error State ---------- */
export function ErrorState({
  title,
  message,
  onRetry,
}: {
  title?: string;
  message: string;
  onRetry?: () => void;
}) {
  const { t } = useApp();
  return (
    <Card className="flex flex-col items-center justify-center px-6 py-12 text-center border border-semantic-danger/25">
      <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-semantic-danger-bg text-semantic-danger">
        <AlertCircle className="h-5 w-5" />
      </div>
      <h3 className="mt-4 text-[15px] font-semibold text-ink">
        {title ?? t.common.loadErrorTitle}
      </h3>
      <p className="mt-1.5 max-w-md text-[13px] text-ink-secondary">{message}</p>
      {onRetry && (
        <Button variant="secondary" size="sm" onClick={onRetry} className="mt-5">
          <RefreshCw className="h-3.5 w-3.5" />
          {t.common.tryAgain}
        </Button>
      )}
    </Card>
  );
}

/* ---------- Section Heading ---------- */
export function SectionHeader({
  title,
  subtitle,
  action,
  tooltip,
}: {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
  tooltip?: string;
}) {
  return (
    <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
      <div>
        <div className="flex items-center gap-1.5">
          <h2 className="text-[15px] font-semibold tracking-[-0.014em] text-ink">{title}</h2>
          {tooltip && <InfoTooltip content={tooltip} />}
        </div>
        {subtitle && <p className="mt-0.5 text-[12.5px] text-ink-secondary">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}
