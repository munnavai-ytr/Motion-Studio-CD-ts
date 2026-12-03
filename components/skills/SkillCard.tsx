"use client";

import * as React from "react";
import { Check, Eye } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/utils";
import type { SkillData } from "@/lib/skills";

export interface SkillCardProps {
  skill: SkillData;
  selected?: boolean;
  officialLabel: string;
  personalLabel: string;
  previewLabel: string;
  primaryActionLabel: string;
  onPreview: () => void;
  onPrimaryAction: () => void;
}

export function SkillCard({
  skill,
  selected = false,
  officialLabel,
  personalLabel,
  previewLabel,
  primaryActionLabel,
  onPreview,
  onPrimaryAction,
}: SkillCardProps) {
  const { styleParams } = skill;
  const sourceText = skill.source === "official" ? officialLabel : personalLabel;

  return (
    <Card
      padding="md"
      className={cn(
        "flex flex-col gap-3 transition-colors duration-120",
        selected && "border-[var(--accent)] bg-[var(--accent-tint)]/35"
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          {/* Palette Thumbnail Preview */}
          <div
            aria-hidden="true"
            style={{ backgroundColor: styleParams.backgroundColor }}
            className="w-11 h-11 rounded-[10px] border border-[var(--border-subtle)] shrink-0 flex flex-col items-center justify-center p-1.5 gap-1"
          >
            <div className="w-full flex items-center gap-1">
              <span
                className="h-2.5 flex-1 rounded-[3px]"
                style={{ backgroundColor: styleParams.accentColor }}
              />
              <span
                className="h-2.5 w-2.5 rounded-[3px]"
                style={{ backgroundColor: styleParams.primaryColor }}
              />
            </div>
            <span
              className="h-1.5 w-full rounded-[2px]"
              style={{ backgroundColor: styleParams.secondaryColor }}
            />
          </div>

          <div className="min-w-0">
            <div className="flex items-center gap-2 min-w-0">
              <h3 className="text-[16px] font-semibold leading-[1.45] text-[var(--text-primary)] truncate">
                {skill.name}
              </h3>
              {selected && (
                <Check
                  className="h-4 w-4 text-[var(--accent)] shrink-0"
                  strokeWidth={2}
                />
              )}
            </div>
            <p className="text-[12px] leading-[1.5] text-[var(--text-secondary)]">
              {sourceText} · v{skill.version}
            </p>
          </div>
        </div>
      </div>

      <p className="text-[13px] leading-[1.6] text-[var(--text-secondary)] line-clamp-2">
        {skill.description}
      </p>

      {skill.tags.length > 0 && (
        <p className="text-[12px] leading-[1.5] text-[var(--text-secondary)] truncate">
          {skill.tags.slice(0, 4).join(" · ")}
        </p>
      )}

      <div className="mt-auto pt-1 flex items-center gap-2">
        <Button
          variant="primary"
          size="sm"
          onClick={onPrimaryAction}
          className="flex-1"
        >
          {primaryActionLabel}
        </Button>
        <Button
          variant="secondary"
          size="sm"
          onClick={onPreview}
          icon={<Eye className="h-4 w-4" strokeWidth={1.75} />}
        >
          {previewLabel}
        </Button>
      </div>
    </Card>
  );
}
