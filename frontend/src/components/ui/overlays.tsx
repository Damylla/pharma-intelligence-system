import React from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { X, CheckCircle2, AlertCircle, Info } from "lucide-react";
import { useApp } from "@/context/AppContext";
import { cn } from "@/lib/utils";
import { Card, SectionHeader } from "./primitives";

export function ChartCard({
  title,
  subtitle,
  tooltip,
  action,
  children,
  className,
}: {
  title: string;
  subtitle?: string;
  tooltip?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <Card className={cn("p-5 sm:p-6", className)}>
      <SectionHeader title={title} subtitle={subtitle} tooltip={tooltip} action={action} />
      {children}
    </Card>
  );
}

export function ModalDialog({
  open,
  onOpenChange,
  title,
  description,
  children,
  maxWidth = "max-w-lg",
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  children: React.ReactNode;
  maxWidth?: string;
}) {
  const { t } = useApp();
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/35 backdrop-blur-[2px]" />
        <Dialog.Content
          className={cn(
            "fixed left-1/2 top-1/2 z-50 w-[calc(100%-2rem)] -translate-x-1/2 -translate-y-1/2 rounded-2xl bg-surface-elevated p-6 shadow-elevated border border-hairline max-h-[88vh] overflow-y-auto",
            maxWidth
          )}
        >
          <div className="flex items-start justify-between gap-4">
            <div>
              <Dialog.Title className="text-[17px] font-semibold tracking-[-0.018em] text-ink">
                {title}
              </Dialog.Title>
              {description && (
                <Dialog.Description className="mt-1 text-[13px] text-ink-secondary">
                  {description}
                </Dialog.Description>
              )}
            </div>
            <Dialog.Close asChild>
              <button
                aria-label={t.common.close}
                className="rounded-lg p-1.5 text-ink-tertiary hover:bg-surface-subtle hover:text-ink transition-colors"
              >
                <X className="h-4 w-4" />
              </button>
            </Dialog.Close>
          </div>
          <div className="mt-5">{children}</div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

export function Toaster() {
  const { toasts, dismissToast, t } = useApp();
  if (!toasts.length) return null;

  return (
    <div
      aria-live="polite"
      className="fixed bottom-5 right-5 z-[60] flex w-full max-w-sm flex-col gap-2.5 px-4 sm:px-0"
    >
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className="flex items-start gap-3 rounded-2xl border border-hairline bg-surface-elevated p-4 shadow-elevated"
        >
          {toast.variant === "success" ? (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-semantic-positive" />
          ) : toast.variant === "error" ? (
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-semantic-danger" />
          ) : (
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-semantic-info" />
          )}
          <div className="flex-1 text-[13px]">
            <p className="font-medium text-ink">{toast.title}</p>
            {toast.description && (
              <p className="mt-0.5 text-[12px] text-ink-secondary">{toast.description}</p>
            )}
          </div>
          <button
            onClick={() => dismissToast(toast.id)}
            aria-label={t.common.close}
            className="text-ink-tertiary hover:text-ink"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
}

export const chartTooltipStyle: React.CSSProperties = {
  backgroundColor: "var(--bg-surface-elevated)",
  border: "1px solid var(--border-strong)",
  borderRadius: "12px",
  boxShadow: "var(--shadow-elevated)",
  fontSize: "12.5px",
  color: "var(--text-primary)",
  padding: "10px 12px",
};
