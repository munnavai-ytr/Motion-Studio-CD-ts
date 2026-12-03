"use client";

import * as React from "react";
import { AnimatePresence, motion } from "motion/react";
import { AlertCircle, CheckCircle2, Info, X } from "lucide-react";
import { cn } from "@/lib/utils";

export type ToastType = "info" | "success" | "error";

export interface ToastItem {
  id: string;
  message: string;
  type: ToastType;
}

interface ToastContextValue {
  showToast: (message: string, type?: ToastType) => void;
  dismissToast: (id: string) => void;
}

const ToastContext = React.createContext<ToastContextValue | null>(null);

export function useToast() {
  const ctx = React.useContext(ToastContext);
  if (!ctx) {
    throw new Error("useToast must be used inside ToastProvider");
  }
  return ctx;
}

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = React.useState<ToastItem[]>([]);

  const dismissToast = React.useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = React.useCallback(
    (message: string, type: ToastType = "info") => {
      const id = `toast_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev.slice(-2), { id, message, type }]);

      // Errors remain until dismissed when user action may be required; info/success auto-dismiss in 3.5s
      if (type !== "error") {
        window.setTimeout(() => {
          dismissToast(id);
        }, 3500);
      }
    },
    [dismissToast]
  );

  return (
    <ToastContext.Provider value={{ showToast, dismissToast }}>
      {children}
      <div
        aria-live="polite"
        aria-atomic="true"
        className="fixed z-50 left-1/2 -translate-x-1/2 bottom-[84px] md:bottom-6 w-[calc(100%-32px)] max-w-[420px] flex flex-col gap-2 pointer-events-none"
      >
        <AnimatePresence>
          {toasts.map((toast) => (
            <motion.div
              key={toast.id}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 8 }}
              transition={{ duration: 0.18, ease: "easeOut" }}
              role={toast.type === "error" ? "alert" : "status"}
              className={cn(
                "pointer-events-auto flex items-center justify-between gap-3 px-4 py-3 rounded-[12px]",
                "border bg-[var(--bg-surface)] text-[var(--text-primary)]",
                toast.type === "error"
                  ? "border-[var(--status-error)]/40"
                  : "border-[var(--border-subtle)]"
              )}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                {toast.type === "success" && (
                  <CheckCircle2
                    className="h-[18px] w-[18px] shrink-0 text-[var(--status-success)]"
                    strokeWidth={1.75}
                  />
                )}
                {toast.type === "error" && (
                  <AlertCircle
                    className="h-[18px] w-[18px] shrink-0 text-[var(--status-error)]"
                    strokeWidth={1.75}
                  />
                )}
                {toast.type === "info" && (
                  <Info
                    className="h-[18px] w-[18px] shrink-0 text-[var(--text-secondary)]"
                    strokeWidth={1.75}
                  />
                )}
                <p className="text-[14px] leading-[1.5] font-medium">
                  {toast.message}
                </p>
              </div>
              <button
                type="button"
                onClick={() => dismissToast(toast.id)}
                aria-label="Dismiss notification"
                className="focus-ring min-h-[36px] min-w-[36px] -mr-1.5 inline-flex items-center justify-center rounded-[8px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-raised)]"
              >
                <X className="h-4 w-4" strokeWidth={1.75} />
              </button>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  );
}
