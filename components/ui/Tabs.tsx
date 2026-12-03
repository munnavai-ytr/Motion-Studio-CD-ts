"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

export interface TabItem {
  id: string;
  label: string;
  count?: number;
}

export interface TabsProps {
  items: TabItem[];
  value: string;
  onChange: (id: string) => void;
  ariaLabel?: string;
  className?: string;
}

export function Tabs({
  items,
  value,
  onChange,
  ariaLabel,
  className,
}: TabsProps) {
  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={cn(
        "flex items-center gap-1 border-b border-[var(--border-subtle)] overflow-x-auto no-scrollbar",
        className
      )}
    >
      {items.map((item) => {
        const isActive = item.id === value;
        return (
          <button
            key={item.id}
            role="tab"
            type="button"
            aria-selected={isActive}
            onClick={() => onChange(item.id)}
            className={cn(
              "focus-ring relative min-h-[44px] px-3.5 py-2.5 text-[14px] leading-[1.5] font-medium whitespace-nowrap shrink-0 transition-colors duration-120 ease-out",
              isActive
                ? "text-[var(--text-primary)] font-semibold"
                : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            )}
          >
            <span className="inline-flex items-center gap-1.5">
              <span>{item.label}</span>
              {typeof item.count === "number" && (
                <span className="text-[12px] tabular-nums text-[var(--text-secondary)]">
                  {item.count}
                </span>
              )}
            </span>
            {isActive && (
              <span
                aria-hidden="true"
                className="absolute bottom-0 left-2 right-2 h-[2px] rounded-full bg-[var(--accent)]"
              />
            )}
          </button>
        );
      })}
    </div>
  );
}
