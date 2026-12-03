"use client";

import * as React from "react";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "secondary" | "tertiary" | "destructive";
  size?: "md" | "sm";
  fullWidth?: boolean;
  loading?: boolean;
  icon?: React.ReactNode;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      className,
      variant = "primary",
      size = "md",
      fullWidth = false,
      loading = false,
      disabled,
      icon,
      children,
      type = "button",
      ...props
    },
    ref
  ) => {
    const isDisabled = disabled || loading;

    const variantStyles: Record<NonNullable<ButtonProps["variant"]>, string> = {
      primary:
        "bg-[var(--accent)] text-[var(--accent-fg)] border border-transparent hover:brightness-95 active:scale-[0.985]",
      secondary:
        "bg-[var(--bg-surface)] text-[var(--text-primary)] border border-[var(--border-subtle)] hover:bg-[var(--bg-raised)] active:scale-[0.985]",
      tertiary:
        "bg-transparent text-[var(--text-primary)] border border-transparent hover:bg-[var(--bg-raised)] active:scale-[0.985]",
      destructive:
        "bg-[var(--status-error-bg)] text-[var(--status-error)] border border-[var(--status-error)]/30 hover:bg-[var(--status-error)]/15 active:scale-[0.985]",
    };

    const sizeStyles: Record<NonNullable<ButtonProps["size"]>, string> = {
      md: "min-h-[48px] px-5 py-2.5 text-[14px] font-semibold rounded-[10px]",
      sm: "min-h-[44px] px-4 py-2 text-[14px] font-semibold rounded-[10px]",
    };

    return (
      <button
        ref={ref}
        type={type}
        disabled={isDisabled}
        aria-busy={loading || undefined}
        className={cn(
          "focus-ring inline-flex items-center justify-center gap-2 transition-[transform,background-color,border-color,opacity] duration-100 ease-out select-none",
          "disabled:opacity-45 disabled:pointer-events-none disabled:cursor-not-allowed",
          sizeStyles[size],
          variantStyles[variant],
          fullWidth && "w-full",
          className
        )}
        {...props}
      >
        {loading ? (
          <Loader2 className="h-[18px] w-[18px] animate-spin shrink-0" strokeWidth={1.75} />
        ) : (
          icon && <span className="shrink-0 inline-flex">{icon}</span>
        )}
        <span className="leading-[1.45]">{children}</span>
      </button>
    );
  }
);

Button.displayName = "Button";
