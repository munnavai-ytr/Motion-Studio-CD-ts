"use client";

import * as React from "react";
import { Play } from "lucide-react";
import { ScenePlanPlayer } from "@/components/player/ScenePlanPlayer";
import { useApp } from "@/components/providers/AppProviders";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { Textarea } from "@/components/ui/Input";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { SCENE_PLAN_SCHEMA_VERSION, type ScenePlanV1 } from "@/lib/scenePlan";
import type { RenderAspectRatio } from "@/lib/scenePlanRenderer";
import type { SkillStyleParams } from "@/lib/skills";

export interface SkillTestRunModalProps {
  open: boolean;
  skillName: string;
  skillDescription: string;
  styleParams: SkillStyleParams;
  examplePrompts: string[];
  onClose: () => void;
}

function buildTestSamplePlan(opts: {
  skillName: string;
  skillDescription: string;
  promptText: string;
  aspectRatio: RenderAspectRatio;
  styleParams: SkillStyleParams;
}): ScenePlanV1 {
  const headline =
    opts.promptText.trim().split(/\r?\n/)[0]?.slice(0, 72) ||
    `${opts.skillName} Preview`;
  const sub =
    opts.skillDescription.trim().slice(0, 96) ||
    "Lightweight live Skill test preview";
  const sp = opts.styleParams;
  const animMain =
    sp.transitions === "dynamic"
      ? "kinetic_text"
      : sp.transitions === "minimal"
      ? "fade"
      : "slide";

  return {
    schemaVersion: SCENE_PLAN_SCHEMA_VERSION,
    meta: {
      title: `${opts.skillName} — Test Run`,
      summary: `8s lightweight Skill style test run (separated from saved projects).`,
      aspectRatio: opts.aspectRatio,
      durationSeconds: 8,
      resolution: "720p",
      fps: 30,
    },
    styleTokens: {
      backgroundColor: sp.backgroundColor,
      surfaceColor: "#1B1E22",
      primaryTextColor: sp.primaryColor,
      secondaryTextColor: sp.secondaryColor,
      accentColor: sp.accentColor,
      englishFont: sp.englishFont,
      bengaliFont: sp.bengaliFont,
      headingFont: sp.headingFont,
      captionFont: sp.captionFont,
      pacing: sp.pacing,
      captionStyle: sp.captionStyle,
      transitionStyle: sp.transitions === "dynamic" ? "slide" : "fade",
    },
    scenes: [
      {
        id: "test_s1",
        index: 0,
        startTime: 0,
        endTime: 2.8,
        purpose: "Skill opening frame",
        backgroundColor: sp.backgroundColor,
        transitionIn: "none",
        layers: [
          {
            id: "t1_badge",
            type: "text",
            role: "accent",
            content: `${opts.skillName} · Test`,
            position: "top",
            animation: "fade",
            startOffset: 0.05,
            duration: 0.6,
            color: sp.accentColor,
          },
          {
            id: "t1_head",
            type: "text",
            role: "headline",
            content: headline,
            position: "center",
            animation: animMain,
            startOffset: 0.15,
            duration: 1.0,
            color: sp.primaryColor,
          },
          {
            id: "t1_line",
            type: "line",
            role: "accent",
            content: "accent_rule",
            position: "bottom",
            animation: "wipe",
            startOffset: 0.25,
            duration: 0.8,
            color: sp.accentColor,
          },
        ],
      },
      {
        id: "test_s2",
        index: 1,
        startTime: 2.8,
        endTime: 5.6,
        purpose: "Style & typography showcase",
        backgroundColor: sp.backgroundColor,
        transitionIn: sp.transitions === "minimal" ? "fade" : "slide",
        layers: [
          {
            id: "t2_card",
            type: "shape",
            role: "backdrop",
            content: "card_frame",
            position: "center",
            animation: "scale",
            startOffset: 0.05,
            duration: 0.7,
            color: "#1B1E22",
          },
          {
            id: "t2_head",
            type: "text",
            role: "headline",
            content: sub,
            position: "center",
            animation: "stagger",
            startOffset: 0.2,
            duration: 1.0,
            color: sp.primaryColor,
          },
        ],
      },
      {
        id: "test_s3",
        index: 2,
        startTime: 5.6,
        endTime: 8,
        purpose: "Closing beat",
        backgroundColor: sp.backgroundColor,
        transitionIn: "fade",
        layers: [
          {
            id: "t3_icon",
            type: "icon",
            role: "accent",
            content: "check",
            position: "center",
            animation: "scale",
            startOffset: 0.1,
            duration: 0.6,
            color: sp.accentColor,
          },
          {
            id: "t3_head",
            type: "text",
            role: "headline",
            content: `বাংলা ও English Ready`,
            position: "center",
            animation: "fade",
            startOffset: 0.25,
            duration: 0.9,
            color: sp.primaryColor,
          },
        ],
      },
    ],
    captionCues: [
      {
        id: "tc_1",
        startTime: 0.4,
        endTime: 2.6,
        text: headline,
        highlightWords: headline.split(/\s+/).slice(0, 2),
      },
      {
        id: "tc_2",
        startTime: 3.1,
        endTime: 5.4,
        text: `Pacing: ${sp.pacing} · Captions: ${sp.captionStyle.replace(/_/g, " ")}`,
        highlightWords: [sp.pacing],
      },
      {
        id: "tc_3",
        startTime: 5.8,
        endTime: 7.7,
        text: "Test run complete — separate from production projects.",
        highlightWords: ["Test"],
      },
    ],
    soundCues: [
      {
        id: "ts_1",
        type: "whoosh",
        time: 0.2,
        intensity: "soft",
        reason: "Opening motion",
      },
      {
        id: "ts_2",
        type: "pop",
        time: 2.85,
        intensity: "soft",
        reason: "Mid scene transition",
      },
      {
        id: "ts_3",
        type: "chime",
        time: 5.7,
        intensity: "soft",
        reason: "Closing confirmation",
      },
    ],
  };
}

export function SkillTestRunModal({
  open,
  skillName,
  skillDescription,
  styleParams,
  examplePrompts,
  onClose,
}: SkillTestRunModalProps) {
  const { t } = useApp();
  const defaultPrompt =
    examplePrompts[0] || "Launch teaser for a calm focus workspace app";
  const [customPrompt, setCustomPrompt] = React.useState<string | null>(null);
  const [aspectRatio, setAspectRatio] =
    React.useState<RenderAspectRatio>("16:9");
  const [customPlan, setCustomPlan] = React.useState<ScenePlanV1 | null>(null);

  const prompt = customPrompt ?? defaultPrompt;

  const activePlan = React.useMemo(() => {
    if (!open) return null;
    if (customPlan) return customPlan;
    return buildTestSamplePlan({
      skillName,
      skillDescription,
      promptText: defaultPrompt,
      aspectRatio,
      styleParams,
    });
  }, [
    open,
    customPlan,
    skillName,
    skillDescription,
    defaultPrompt,
    aspectRatio,
    styleParams,
  ]);

  const handleClose = () => {
    setCustomPrompt(null);
    setCustomPlan(null);
    onClose();
  };

  const handleRunTest = (e: React.FormEvent) => {
    e.preventDefault();
    setCustomPlan(
      buildTestSamplePlan({
        skillName,
        skillDescription,
        promptText: prompt,
        aspectRatio,
        styleParams,
      })
    );
  };

  return (
    <Dialog
      open={open}
      onClose={handleClose}
      title={`Test run · ${skillName || "Skill"}`}
      description="Runs an 8-second live engine sample using this Skill's colors, typography, and pacing. Test runs are not saved to My Projects."
      closeLabel={t.common.close}
      maxWidthClass="max-w-[680px]"
    >
      <div className="flex flex-col gap-4">
        <form onSubmit={handleRunTest} className="flex flex-col gap-3">
          <Textarea
            label="Sample prompt (English or বাংলা)"
            value={prompt}
            onChange={(e) => setCustomPrompt(e.target.value)}
            rows={2}
            className="min-h-[72px] bn-safe"
          />

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <SegmentedControl<RenderAspectRatio>
              ariaLabel="Test aspect ratio"
              value={aspectRatio}
              onChange={(ratio) => {
                setAspectRatio(ratio);
                setCustomPlan(
                  buildTestSamplePlan({
                    skillName,
                    skillDescription,
                    promptText: prompt,
                    aspectRatio: ratio,
                    styleParams,
                  })
                );
              }}
              options={[
                { value: "16:9", label: "16:9" },
                { value: "9:16", label: "9:16" },
                { value: "1:1", label: "1:1" },
              ]}
            />

            <Button
              type="submit"
              variant="primary"
              size="sm"
              icon={<Play className="h-4 w-4" strokeWidth={1.75} />}
            >
              Generate test preview
            </Button>
          </div>
        </form>

        {activePlan && (
          <ScenePlanPlayer
            plan={activePlan}
            aspectRatio={aspectRatio}
            captionsEnabled
            soundEffectsEnabled
          />
        )}
      </div>
    </Dialog>
  );
}
