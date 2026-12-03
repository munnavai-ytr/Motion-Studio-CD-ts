"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
  disabled?: boolean;
  title?: string;
}

export interface SegmentedControlProps<T extends string> {
  options: SegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  ariaLabel?: string;
  fullWidth?: boolean;
  className?: string;
}

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
  fullWidth = false,
  className,
}: SegmentedControlProps<T>) {
  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      className={cn(
        "inline-flex items-center p-1 rounded-[10px] bg-[var(--bg-raised)] border border-[var(--border-subtle)] gap-1",
        fullWidth && "w-full",
        className
      )}
    >
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            role="radio"
            aria-checked={active}
            disabled={opt.disabled}
            title={opt.title}
            onClick={() => {
              if (!opt.disabled) onChange(opt.value);
            }}
            className={cn(
              "focus-ring min-h-[38px] px-3.5 py-1.5 rounded-[8px] text-[13px] leading-[1.45] font-medium transition-colors duration-120 ease-out",
              fullWidth && "flex-1",
              opt.disabled
                ? "opacity-45 cursor-not-allowed text-[var(--text-secondary)] border border-transparent"
                : active
                ? "bg-[var(--bg-surface)] text-[var(--text-primary)] font-semibold border border-[var(--border-subtle)]"
                : "text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-transparent"
            )}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}
