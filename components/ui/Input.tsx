"use client";

import * as React from "react";
import { AlertCircle } from "lucide-react";
import { cn } from "@/lib/utils";

export interface InputProps
  extends React.InputHTMLAttributes<HTMLInputElement> {
  label: string;
  helperText?: string;
  error?: string;
  rightElement?: React.ReactNode;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  (
    {
      id,
      label,
      helperText,
      error,
      rightElement,
      className,
      disabled,
      readOnly,
      ...props
    },
    ref
  ) => {
    const generatedId = React.useId();
    const inputId = id ?? generatedId;
    const errorId = `${inputId}-error`;
    const helperId = `${inputId}-helper`;

    return (
      <div className="flex flex-col gap-1.5 w-full">
        <label
          htmlFor={inputId}
          className="text-[14px] font-semibold leading-[1.55] text-[var(--text-primary)]"
        >
          {label}
        </label>
        <div className="relative flex items-center">
          <input
            ref={ref}
            id={inputId}
            disabled={disabled}
            readOnly={readOnly}
            aria-invalid={error ? true : undefined}
            aria-describedby={
              error ? errorId : helperText ? helperId : undefined
            }
            className={cn(
              "w-full min-h-[48px] px-3.5 py-2.5 rounded-[10px] text-[14px] leading-[1.55]",
              "bg-[var(--bg-surface)] text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]",
              "border transition-colors duration-120 ease-out focus:outline-none",
              error
                ? "border-[var(--status-error)] focus:ring-2 focus:ring-[var(--status-error)]/30"
                : "border-[var(--border-subtle)] focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent)]/25",
              readOnly && "bg-[var(--bg-raised)] cursor-default",
              disabled && "opacity-50 cursor-not-allowed bg-[var(--bg-raised)]",
              rightElement && "pr-12",
              className
            )}
            {...props}
          />
          {rightElement && (
            <div className="absolute right-1.5 flex items-center">
              {rightElement}
            </div>
          )}
        </div>
        {error ? (
          <p
            id={errorId}
            role="alert"
            className="flex items-start gap-1.5 text-[13px] leading-[1.55] text-[var(--status-error)]"
          >
            <AlertCircle
              className="h-4 w-4 shrink-0 mt-0.5"
              strokeWidth={1.75}
            />
            <span>{error}</span>
          </p>
        ) : (
          helperText && (
            <p
              id={helperId}
              className="text-[13px] leading-[1.55] text-[var(--text-secondary)]"
            >
              {helperText}
            </p>
          )
        )}
      </div>
    );
  }
);

Input.displayName = "Input";

export interface TextareaProps
  extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  label: string;
  badgeText?: string;
  helperText?: string;
  error?: string;
}

export const Textarea = React.forwardRef<HTMLTextAreaElement, TextareaProps>(
  (
    {
      id,
      label,
      badgeText,
      helperText,
      error,
      className,
      disabled,
      readOnly,
      ...props
    },
    ref
  ) => {
    const generatedId = React.useId();
    const inputId = id ?? generatedId;
    const errorId = `${inputId}-error`;
    const helperId = `${inputId}-helper`;

    return (
      <div className="flex flex-col gap-1.5 w-full">
        <div className="flex items-center justify-between gap-2">
          <label
            htmlFor={inputId}
            className="text-[14px] font-semibold leading-[1.55] text-[var(--text-primary)]"
          >
            {label}
          </label>
          {badgeText && (
            <span className="text-[12px] leading-[1.5] text-[var(--text-secondary)]">
              {badgeText}
            </span>
          )}
        </div>
        <textarea
          ref={ref}
          id={inputId}
          disabled={disabled}
          readOnly={readOnly}
          aria-invalid={error ? true : undefined}
          aria-describedby={
            error ? errorId : helperText ? helperId : undefined
          }
          className={cn(
            "w-full min-h-[104px] px-3.5 py-3 rounded-[10px] text-[14px] leading-[1.65] resize-y",
            "bg-[var(--bg-surface)] text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]",
            "border transition-colors duration-120 ease-out focus:outline-none",
            error
              ? "border-[var(--status-error)] focus:ring-2 focus:ring-[var(--status-error)]/30"
              : "border-[var(--border-subtle)] focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent)]/25",
            readOnly && "bg-[var(--bg-raised)] cursor-default",
            disabled && "opacity-50 cursor-not-allowed bg-[var(--bg-raised)]",
            className
          )}
          {...props}
        />
        {error ? (
          <p
            id={errorId}
            role="alert"
            className="flex items-start gap-1.5 text-[13px] leading-[1.55] text-[var(--status-error)]"
          >
            <AlertCircle
              className="h-4 w-4 shrink-0 mt-0.5"
              strokeWidth={1.75}
            />
            <span>{error}</span>
          </p>
        ) : (
          helperText && (
            <p
              id={helperId}
              className="text-[13px] leading-[1.55] text-[var(--text-secondary)]"
            >
              {helperText}
            </p>
          )
        )}
      </div>
    );
  }
);

Textarea.displayName = "Textarea";
