"use client";

import * as React from "react";
import { Bookmark, Layers } from "lucide-react";
import { ScenePlanPlayer } from "@/components/player/ScenePlanPlayer";
import type { ScenePlanV1 } from "@/lib/scenePlan";
import { cn } from "@/lib/utils";
import { Button } from "./Button";
import { Card } from "./Card";

export interface TemplateCardProps {
  templateId?: string;
  title: string;
  description: string;
  skillName: string;
  aspectRatio: "9:16" | "1:1" | "16:9" | "4:5";
  posterColor?: string;
  posterDataUrl?: string;
  scenePlan?: Record<string, unknown>;
  autoPlayPreview?: boolean;
  cardRef?: (el: HTMLDivElement | null) => void;
  saved?: boolean;
  previewSlotLabel: string;
  useTemplateLabel: string;
  saveLabel: string;
  savedLabel: string;
  onUseTemplate: () => void;
  onToggleSave: () => void;
  onPreview?: () => void;
}

function asScenePlanV1(
  raw?: Record<string, unknown>
): ScenePlanV1 | null {
  if (!raw || typeof raw !== "object") return null;
  if (
    Array.isArray((raw as { scenes?: unknown[] }).scenes) &&
    (raw as { scenes: unknown[] }).scenes.length > 0
  ) {
    return raw as unknown as ScenePlanV1;
  }
  return null;
}

export function TemplateCard({
  templateId,
  title,
  description,
  skillName,
  aspectRatio,
  posterColor,
  posterDataUrl,
  scenePlan,
  autoPlayPreview = false,
  cardRef,
  saved = false,
  previewSlotLabel,
  useTemplateLabel,
  saveLabel,
  savedLabel,
  onUseTemplate,
  onToggleSave,
  onPreview,
}: TemplateCardProps) {
  const [imgFailed, setImgFailed] = React.useState(false);

  const ratioClass = {
    "9:16": "aspect-[9/16] max-h-[340px]",
    "1:1": "aspect-square",
    "16:9": "aspect-video",
    "4:5": "aspect-[4/5] max-h-[320px]",
  }[aspectRatio];

  const parsedPlan = React.useMemo(
    () => asScenePlanV1(scenePlan),
    [scenePlan]
  );
  const showPosterImg = Boolean(posterDataUrl && !imgFailed);

  return (
    <div ref={cardRef} data-template-id={templateId}>
      <Card padding="none" className="overflow-hidden flex flex-col h-full">
        {/* Live muted inline preview (one visible at a time) with poster shown first */}
        <button
          type="button"
          onClick={onPreview || onUseTemplate}
          aria-label={`${title} — ${previewSlotLabel}`}
          style={
            !showPosterImg && posterColor
              ? { backgroundColor: posterColor }
              : undefined
          }
          className={cn(
            "focus-ring relative w-full bg-[var(--bg-raised)] border-b border-[var(--border-subtle)]",
            "flex flex-col items-center justify-center overflow-hidden text-center group rounded-t-[13px]",
            ratioClass
          )}
        >
          {parsedPlan ? (
            <ScenePlanPlayer
              plan={parsedPlan}
              aspectRatio={aspectRatio}
              posterDataUrl={showPosterImg ? posterDataUrl : undefined}
              posterColor={posterColor}
              inlineFeedMode
              autoPlay={autoPlayPreview}
            />
          ) : showPosterImg ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={posterDataUrl}
              alt={title}
              referrerPolicy="no-referrer"
              loading="lazy"
              onError={() => setImgFailed(true)}
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="p-4 flex flex-col items-center justify-center gap-2">
              <div className="w-10 h-10 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]/90 flex items-center justify-center text-[var(--text-primary)]">
                <Layers className="h-[18px] w-[18px]" strokeWidth={1.75} />
              </div>
              <span className="text-[12px] leading-[1.5] text-[var(--text-secondary)]">
                {previewSlotLabel}
              </span>
            </div>
          )}
        </button>

        <div className="p-4 flex flex-col gap-3 flex-1">
          <div className="flex flex-col gap-1">
            <h3 className="text-[16px] font-semibold leading-[1.45] text-[var(--text-primary)]">
              {title}
            </h3>
            <p className="text-[13px] leading-[1.55] text-[var(--text-secondary)] line-clamp-2">
              {description}
            </p>
          </div>

          {/* Quiet unboxed metadata per zero-pill discipline */}
          <div className="flex items-center gap-2 text-[12px] leading-[1.5] text-[var(--text-secondary)]">
            <span className="truncate">{skillName}</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums shrink-0">{aspectRatio}</span>
          </div>

          <div className="mt-auto pt-1 flex items-center gap-2">
            <Button
              variant="primary"
              size="sm"
              onClick={onUseTemplate}
              className="flex-1"
            >
              {useTemplateLabel}
            </Button>
            <button
              type="button"
              onClick={onToggleSave}
              aria-label={saved ? savedLabel : saveLabel}
              aria-pressed={saved}
              className={cn(
                "focus-ring min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-[10px] border transition-colors duration-120",
                saved
                  ? "border-[var(--accent)] bg-[var(--accent-tint)] text-[var(--text-primary)]"
                  : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-raised)]"
              )}
            >
              <Bookmark
                className="h-[18px] w-[18px]"
                strokeWidth={1.75}
                fill={saved ? "currentColor" : "none"}
              />
            </button>
          </div>
        </div>
      </Card>
    </div>
  );
}
