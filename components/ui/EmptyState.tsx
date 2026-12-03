import * as React from "react";
import { cn } from "@/lib/utils";
import { Button } from "./Button";

export interface EmptyStateProps {
  heading: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
  secondaryActionLabel?: string;
  onSecondaryAction?: () => void;
  className?: string;
}

export function EmptyState({
  heading,
  description,
  actionLabel,
  onAction,
  secondaryActionLabel,
  onSecondaryAction,
  className,
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        "rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-5 py-10 sm:px-8 sm:py-12 text-center flex flex-col items-center justify-center gap-3",
        className
      )}
    >
      <h3 className="text-[19px] font-semibold leading-[1.45] text-[var(--text-primary)] max-w-md">
        {heading}
      </h3>
      <p className="text-[14px] leading-[1.6] text-[var(--text-secondary)] max-w-md">
        {description}
      </p>
      {(actionLabel || secondaryActionLabel) && (
        <div className="mt-2 flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 w-full sm:w-auto">
          {actionLabel && onAction && (
            <Button variant="primary" onClick={onAction} className="w-full sm:w-auto">
              {actionLabel}
            </Button>
          )}
          {secondaryActionLabel && onSecondaryAction && (
            <Button
              variant="secondary"
              onClick={onSecondaryAction}
              className="w-full sm:w-auto"
            >
              {secondaryActionLabel}
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
