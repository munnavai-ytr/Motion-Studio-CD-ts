"use client";

import * as React from "react";
import { AlertCircle, CheckCircle2, FileUp, Loader2, Trash2, RefreshCw } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "./Button";

export type UploadSlotState =
  | "empty"
  | "file_selected"
  | "processing"
  | "ready"
  | "failed"
  | "removing";

export interface UploadSlotProps {
  label: string;
  description: string;
  helperText?: string;
  accept: string;
  state: UploadSlotState;
  fileName?: string;
  fileSizeBytes?: number;
  errorMessage?: string;
  selectButtonLabel: string;
  replaceLabel?: string;
  removeLabel?: string;
  onDeviceNote?: string;
  onFileSelected: (file: File) => void;
  onRemove: () => void;
  disabled?: boolean;
}

function formatBytes(bytes?: number): string {
  if (!bytes || bytes <= 0) return "";
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function UploadSlot({
  label,
  description,
  helperText,
  accept,
  state,
  fileName,
  fileSizeBytes,
  errorMessage,
  selectButtonLabel,
  replaceLabel = "Replace",
  removeLabel = "Remove",
  onDeviceNote = "Stays on this device",
  onFileSelected,
  onRemove,
  disabled = false,
}: UploadSlotProps) {
  const inputRef = React.useRef<HTMLInputElement>(null);

  const handleTrigger = () => {
    if (disabled) return;
    inputRef.current?.click();
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onFileSelected(file);
    }
    e.target.value = "";
  };

  return (
    <div
      className={cn(
        "rounded-[14px] border p-4 bg-[var(--bg-surface)] flex flex-col gap-3",
        state === "failed"
          ? "border-[var(--status-error)]/50"
          : "border-[var(--border-subtle)]"
      )}
    >
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        onChange={handleFileChange}
        className="sr-only"
        aria-label={label}
        disabled={disabled}
      />

      <div className="flex flex-col gap-1">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[14px] font-semibold leading-[1.5] text-[var(--text-primary)]">
            {label}
          </span>
          <span className="text-[11px] font-medium text-[var(--text-secondary)]">
            {onDeviceNote}
          </span>
        </div>
        <p className="text-[13px] leading-[1.55] text-[var(--text-secondary)]">
          {description}
        </p>
      </div>

      {state === "empty" && (
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
          <Button
            variant="secondary"
            size="sm"
            onClick={handleTrigger}
            disabled={disabled}
            icon={<FileUp className="h-[18px] w-[18px]" strokeWidth={1.75} />}
          >
            {selectButtonLabel}
          </Button>
          {helperText && (
            <span className="text-[12px] leading-[1.5] text-[var(--text-secondary)]">
              {helperText}
            </span>
          )}
        </div>
      )}

      {(state === "file_selected" || state === "processing" || state === "removing") && (
        <div className="flex items-center justify-between gap-3 rounded-[10px] bg-[var(--bg-raised)] px-3.5 py-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <Loader2
              className="h-[18px] w-[18px] animate-spin text-[var(--accent)] shrink-0"
              strokeWidth={1.75}
            />
            <div className="min-w-0">
              <p className="text-[13px] font-medium truncate text-[var(--text-primary)]">
                {fileName || "Processing file on device..."}
              </p>
              <p className="text-[12px] text-[var(--text-secondary)]">
                {state === "removing"
                  ? "Removing..."
                  : state === "processing"
                  ? "Analyzing locally..."
                  : "Preparing local file..."}
              </p>
            </div>
          </div>
        </div>
      )}

      {state === "ready" && (
        <div className="flex flex-col gap-2.5">
          <div className="flex items-center justify-between gap-3 rounded-[10px] bg-[var(--bg-raised)] px-3.5 py-2.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <CheckCircle2
                className="h-[18px] w-[18px] text-[var(--status-success)] shrink-0"
                strokeWidth={1.75}
              />
              <div className="min-w-0">
                <p className="text-[13px] font-medium truncate text-[var(--text-primary)]">
                  {fileName}
                </p>
                {fileSizeBytes ? (
                  <p className="text-[12px] tabular-nums text-[var(--text-secondary)]">
                    {formatBytes(fileSizeBytes)}
                  </p>
                ) : null}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={handleTrigger}
              icon={<RefreshCw className="h-4 w-4" strokeWidth={1.75} />}
            >
              {replaceLabel}
            </Button>
            <Button
              variant="tertiary"
              size="sm"
              onClick={onRemove}
              icon={<Trash2 className="h-4 w-4" strokeWidth={1.75} />}
            >
              {removeLabel}
            </Button>
          </div>
        </div>
      )}

      {state === "failed" && (
        <div className="flex flex-col gap-2.5">
          <div className="flex items-start gap-2 text-[13px] leading-[1.5] text-[var(--status-error)]">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" strokeWidth={1.75} />
            <span>{errorMessage || "Couldn't read this file on your device."}</span>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="secondary" size="sm" onClick={handleTrigger}>
              {replaceLabel}
            </Button>
            <Button variant="tertiary" size="sm" onClick={onRemove}>
              {removeLabel}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
