"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

export interface ChipProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  selected?: boolean;
}

export function Chip({
  selected = false,
  className,
  children,
  type = "button",
  ...props
}: ChipProps) {
  return (
    <button
      type={type}
      aria-pressed={selected}
      className={cn(
        "focus-ring min-h-[44px] inline-flex items-center shrink-0 group",
        className
      )}
      {...props}
    >
      <span
        className={cn(
          "min-h-[34px] px-3.5 py-1.5 inline-flex items-center justify-center rounded-[8px] text-[13px] font-medium leading-[1.5] whitespace-nowrap transition-colors duration-140 ease-out border",
          selected
            ? "border-[var(--accent)] bg-[var(--accent-tint)] text-[var(--text-primary)]"
            : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] group-hover:text-[var(--text-primary)] group-hover:bg-[var(--bg-raised)]"
        )}
      >
        {children}
      </span>
    </button>
  );
}
