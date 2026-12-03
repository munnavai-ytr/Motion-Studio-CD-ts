"use client";

import * as React from "react";
import {
  AlertCircle,
  ArrowLeftRight,
  CheckCircle2,
  Film,
  Loader2,
  Palette,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Upload,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { analyzeReferenceVideoStyle, GeminiExecutionError } from "@/lib/geminiClient";
import { extractReferenceVideoFrames } from "@/lib/mediaOnDevice";
import type { ReferenceStyleAnalysis } from "@/lib/scenePlan";
import type { SkillData } from "@/lib/skills";
import { cn } from "@/lib/utils";

export interface ReferenceVideoState {
  fileName: string;
  durationSeconds: number;
  styleAnalysis: ReferenceStyleAnalysis;
  priority: "reference" | "skill";
  usedKeyLabel?: string;
  usedModelId?: string;
}

export interface ReferenceVideoSlotProps {
  value: ReferenceVideoState | null;
  selectedSkill: SkillData | null;
  preferredModelId?: string;
  disabled?: boolean;
  onChange: (next: ReferenceVideoState | null) => void;
}

export function ReferenceVideoSlot({
  value,
  selectedSkill,
  preferredModelId,
  disabled = false,
  onChange,
}: ReferenceVideoSlotProps) {
  const inputRef = React.useRef<HTMLInputElement>(null);
  const abortRef = React.useRef<AbortController | null>(null);

  const [stage, setStage] = React.useState<"idle" | "extracting" | "analyzing" | "error">("idle");
  const [errorMessage, setErrorMessage] = React.useState("");

  React.useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const handleFile = async (file: File) => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setErrorMessage("");
    setStage("extracting");

    try {
      const extracted = await extractReferenceVideoFrames(file, 11);
      if (controller.signal.aborted) return;

      setStage("analyzing");
      const { style, meta } = await analyzeReferenceVideoStyle({
        frames: extracted.frames,
        preferredModelId,
        signal: controller.signal,
      });

      if (controller.signal.aborted) return;

      onChange({
        fileName: file.name,
        durationSeconds: extracted.durationSeconds,
        styleAnalysis: style,
        priority: value?.priority ?? "reference",
        usedKeyLabel: `${meta.usedKeyNickname} (${meta.usedMaskedKey})`,
        usedModelId: meta.usedModelId,
      });
      setStage("idle");
    } catch (err) {
      if (
        controller.signal.aborted ||
        (err instanceof GeminiExecutionError && err.code === "aborted") ||
        (err instanceof DOMException && err.name === "AbortError")
      ) {
        setStage("idle");
        return;
      }

      setStage("error");
      if (err instanceof GeminiExecutionError) {
        setErrorMessage(err.message);
      } else if (err instanceof Error && err.message.trim()) {
        setErrorMessage(err.message);
      } else {
        setErrorMessage("Couldn't process this video. Try another file.");
      }
    }
  };

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (file) {
      void handleFile(file);
    }
  };

  const handleCancelProcessing = () => {
    abortRef.current?.abort();
    setStage("idle");
  };

  const hasVisualConflict = React.useMemo(() => {
    if (!value || !selectedSkill) return false;
    const sp = selectedSkill.styleParams;
    const ref = value.styleAnalysis;
    return (
      sp.backgroundColor.toUpperCase() !== ref.palette.background.toUpperCase() ||
      sp.accentColor.toUpperCase() !== ref.palette.accent.toUpperCase() ||
      sp.pacing !== ref.motionPacing ||
      sp.captionStyle !== ref.captionLook
    );
  }, [value, selectedSkill]);

  return (
    <Card padding="md" className="flex flex-col gap-3">
      <input
        ref={inputRef}
        type="file"
        accept="video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov"
        className="hidden"
        onChange={handleFileInputChange}
      />

      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <div className="w-10 h-10 rounded-[10px] bg-[var(--bg-raised)] border border-[var(--border-subtle)] flex items-center justify-center shrink-0">
            <Film className="h-[18px] w-[18px] text-[var(--text-secondary)]" strokeWidth={1.75} />
          </div>
          <div className="min-w-0">
            <p className="text-[14px] font-semibold text-[var(--text-primary)]">
              Reference Video <span className="font-normal text-[var(--text-secondary)]">(Optional)</span>
            </p>
            <p className="text-[13px] leading-[1.5] text-[var(--text-secondary)]">
              Analyzed on this device for visual style only. Never copies video content or leaves your browser except sampled frames sent to your Gemini key.
            </p>
          </div>
        </div>
      </div>

      {/* Processing state */}
      {(stage === "extracting" || stage === "analyzing") && (
        <div className="rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-raised)] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <Loader2 className="h-4 w-4 animate-spin text-[var(--accent)] shrink-0" strokeWidth={2} />
            <span className="text-[13px] text-[var(--text-primary)]">
              {stage === "extracting"
                ? "Sampling 10–12 frames on this device..."
                : "Reading visual style with Gemini..."}
            </span>
          </div>
          <Button
            variant="secondary"
            size="sm"
            onClick={handleCancelProcessing}
            className="w-full sm:w-auto shrink-0"
          >
            Cancel
          </Button>
        </div>
      )}

      {/* Error state */}
      {stage === "error" && (
        <div className="rounded-[10px] border border-[var(--status-error)]/40 bg-[var(--status-error-bg)] p-3.5 flex flex-col gap-2.5">
          <p className="flex items-start gap-2 text-[13px] text-[var(--status-error)]">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" strokeWidth={1.75} />
            <span>{errorMessage || "Couldn't process this video. Try another file."}</span>
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="secondary"
              size="sm"
              disabled={disabled}
              onClick={() => inputRef.current?.click()}
              icon={<RefreshCw className="h-3.5 w-3.5" strokeWidth={1.75} />}
            >
              Try another file
            </Button>
            <Button
              variant="tertiary"
              size="sm"
              onClick={() => {
                setStage("idle");
                setErrorMessage("");
              }}
            >
              Dismiss
            </Button>
          </div>
        </div>
      )}

      {/* Empty trigger */}
      {!value && stage === "idle" && (
        <button
          type="button"
          disabled={disabled}
          onClick={() => inputRef.current?.click()}
          className={cn(
            "focus-ring w-full rounded-[12px] border border-dashed border-[var(--border-subtle)] bg-[var(--bg-raised)]/60 hover:bg-[var(--bg-raised)] px-4 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-left transition-colors duration-120",
            disabled && "opacity-50 pointer-events-none"
          )}
        >
          <div className="flex items-center gap-3 min-w-0">
            <Upload className="h-[18px] w-[18px] text-[var(--text-secondary)] shrink-0" strokeWidth={1.75} />
            <div className="min-w-0">
              <p className="text-[14px] font-medium text-[var(--text-primary)]">
                Choose a reference video from this device
              </p>
              <p className="text-[12px] text-[var(--text-secondary)]">
                MP4, WebM, or MOV · Extracts frames locally, never uploaded to a server
              </p>
            </div>
          </div>
          <span className="text-[13px] font-semibold text-[var(--accent)] shrink-0">
            Select video
          </span>
        </button>
      )}

      {/* Ready state with Style Found summary */}
      {value && stage === "idle" && (
        <div className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-raised)] p-3.5 flex flex-col gap-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pb-2.5 border-b border-[var(--border-subtle)]">
            <div className="flex items-start gap-2.5 min-w-0">
              <CheckCircle2
                className="h-4 w-4 text-[var(--status-success)] shrink-0 mt-0.5"
                strokeWidth={2}
              />
              <div className="min-w-0">
                <p className="text-[13px] font-semibold text-[var(--text-primary)] truncate">
                  Reference ready · {value.fileName}
                </p>
                <p className="text-[12px] text-[var(--text-secondary)] tabular-nums">
                  {value.durationSeconds.toFixed(1)}s video
                  {value.usedModelId ? ` · Analyzed via ${value.usedModelId}` : ""}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <Button
                variant="secondary"
                size="sm"
                disabled={disabled}
                onClick={() => inputRef.current?.click()}
              >
                Replace
              </Button>
              <button
                type="button"
                disabled={disabled}
                onClick={() => onChange(null)}
                aria-label="Remove reference video"
                className="focus-ring min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--status-error)]"
              >
                <Trash2 className="h-4 w-4" strokeWidth={1.75} />
              </button>
            </div>
          </div>

          {/* Style Found card */}
          <div className="flex flex-col gap-2.5">
            <div className="flex items-center gap-1.5 text-[13px] font-semibold text-[var(--text-primary)]">
              <Palette className="h-4 w-4 text-[var(--accent)]" strokeWidth={1.75} />
              <span>Style found</span>
            </div>

            <p className="text-[13px] leading-[1.6] text-[var(--text-primary)]">
              {value.styleAnalysis.styleSummary}
            </p>

            {/* Palette swatches */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {[
                { label: "Background", hex: value.styleAnalysis.palette.background },
                { label: "Primary", hex: value.styleAnalysis.palette.primaryText },
                { label: "Secondary", hex: value.styleAnalysis.palette.secondaryText },
                { label: "Accent", hex: value.styleAnalysis.palette.accent },
              ].map((sw) => (
                <div
                  key={sw.label}
                  className="flex items-center gap-2 rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5"
                >
                  <span
                    className="w-4 h-4 rounded-[4px] border border-[var(--border-subtle)] shrink-0"
                    style={{ backgroundColor: sw.hex }}
                  />
                  <div className="min-w-0">
                    <p className="text-[11px] text-[var(--text-secondary)] leading-tight">
                      {sw.label}
                    </p>
                    <p className="text-[11px] font-mono text-[var(--text-primary)] truncate">
                      {sw.hex}
                    </p>
                  </div>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[12px]">
              <div className="rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2">
                <span className="text-[var(--text-secondary)]">Typography: </span>
                <span className="text-[var(--text-primary)] font-medium">
                  {value.styleAnalysis.typographyFeel}
                </span>
              </div>
              <div className="rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2">
                <span className="text-[var(--text-secondary)]">Pacing: </span>
                <span className="text-[var(--text-primary)] font-medium capitalize">
                  {value.styleAnalysis.motionPacing}
                </span>
              </div>
              <div className="rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2">
                <span className="text-[var(--text-secondary)]">Transitions: </span>
                <span className="text-[var(--text-primary)] font-medium">
                  {value.styleAnalysis.suggestedTransitions.join(", ")}
                </span>
              </div>
            </div>

            <p className="flex items-start gap-1.5 text-[12px] text-[var(--text-secondary)]">
              <ShieldCheck className="h-4 w-4 shrink-0 mt-0.5" strokeWidth={1.75} />
              <span>
                Style guidance only — original video content, names, and narration are never copied.
              </span>
            </p>
          </div>

          {/* Conflict Resolution with Skill */}
          {selectedSkill && (
            <div className="rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="min-w-0">
                <p className="text-[12px] font-semibold text-[var(--text-primary)]">
                  {hasVisualConflict
                    ? "Visual style differs from your selected Skill"
                    : "Visual priority rule"}
                </p>
                <p className="text-[12px] leading-[1.55] text-[var(--text-secondary)] mt-0.5">
                  {value.priority === "reference"
                    ? `Reference look leads colors & pacing; "${selectedSkill.name}" rules govern content safety and structure.`
                    : `"${selectedSkill.name}" style leads colors & pacing; reference layout informs framing.`}
                </p>
              </div>
              <Button
                variant="secondary"
                size="sm"
                disabled={disabled}
                onClick={() =>
                  onChange({
                    ...value,
                    priority: value.priority === "reference" ? "skill" : "reference",
                  })
                }
                icon={<ArrowLeftRight className="h-3.5 w-3.5" strokeWidth={1.75} />}
                className="w-full sm:w-auto shrink-0"
              >
                {value.priority === "reference"
                  ? "Use Skill style instead"
                  : "Use Reference look instead"}
              </Button>
            </div>
          )}
        </div>
      )}
    </Card>
  );
}
