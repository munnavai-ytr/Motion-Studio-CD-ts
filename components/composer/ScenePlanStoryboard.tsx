"use client";

import * as React from "react";
import {
  Check,
  ChevronDown,
  ChevronUp,
  Code2,
  Copy,
  Edit3,
  Layers,
  MessageSquareText,
  Palette,
  RefreshCw,
  ShieldCheck,
  Volume2,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import type { ScenePlanV1 } from "@/lib/scenePlan";

export interface ScenePlanStoryboardProps {
  plan: ScenePlanV1;
  projectName: string;
  usedKeyLabel?: string;
  usedModelId?: string;
  repairedOnBuild?: boolean;
  onRegenerate: () => void;
  onBackToEditor: () => void;
}

export function ScenePlanStoryboard({
  plan,
  projectName,
  usedKeyLabel,
  usedModelId,
  repairedOnBuild = false,
  onRegenerate,
  onBackToEditor,
}: ScenePlanStoryboardProps) {
  const [showJson, setShowJson] = React.useState(false);
  const [copied, setCopied] = React.useState(false);

  const handleCopyJson = async () => {
    try {
      await navigator.clipboard.writeText(JSON.stringify(plan, null, 2));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard failures
    }
  };

  return (
    <div className="flex flex-col gap-5">
      {/* Header Summary Card */}
      <Card padding="lg" className="flex flex-col gap-4">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
          <div className="min-w-0 flex flex-col gap-1">
            <span className="text-[12px] font-semibold uppercase tracking-wide text-[var(--accent)]">
              Validated Scene Plan v{plan.schemaVersion} · Storyboard
            </span>
            <h2 className="text-[22px] font-semibold leading-[1.35] text-[var(--text-primary)] bn-safe">
              {plan.meta.title || projectName}
            </h2>
            <p className="text-[14px] leading-[1.65] text-[var(--text-secondary)] bn-safe">
              {plan.meta.summary}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <Button
              variant="secondary"
              size="sm"
              onClick={onBackToEditor}
              icon={<Edit3 className="h-4 w-4" strokeWidth={1.75} />}
            >
              Edit inputs
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={onRegenerate}
              icon={<RefreshCw className="h-4 w-4" strokeWidth={1.75} />}
            >
              Regenerate
            </Button>
          </div>
        </div>

        {/* Metadata bar: Specs + Attribution + Local storage truth */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 pt-3 border-t border-[var(--border-subtle)] text-[12px] text-[var(--text-secondary)] tabular-nums">
          <span>Aspect: {plan.meta.aspectRatio}</span>
          <span>Duration: {plan.meta.durationSeconds}s</span>
          <span>
            Output: {plan.meta.resolution} · {plan.meta.fps} FPS
          </span>
          <span>{plan.scenes.length} scenes</span>
          {usedModelId && (
            <span className="text-[var(--text-primary)] font-medium">
              Model: {usedModelId}
            </span>
          )}
          {usedKeyLabel && <span>Key: {usedKeyLabel}</span>}
          {repairedOnBuild && (
            <span className="text-[var(--accent)] font-medium">
              Auto-repaired schema
            </span>
          )}
        </div>

        <div className="rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-raised)] px-3.5 py-2.5 flex items-start gap-2.5 text-[12px] leading-[1.55] text-[var(--text-secondary)]">
          <ShieldCheck className="h-4 w-4 shrink-0 mt-0.5 text-[var(--text-primary)]" strokeWidth={1.75} />
          <span>
            Saved on this device in IndexedDB. Inspect every scene timing, layer, audio cue, and caption beat below.
          </span>
        </div>
      </Card>

      {/* Global Style Tokens */}
      <Card padding="md" className="flex flex-col gap-3">
        <div className="flex items-center gap-2">
          <Palette className="h-4 w-4 text-[var(--accent)]" strokeWidth={1.75} />
          <h3 className="text-[15px] font-semibold">Style tokens</h3>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
          {[
            { label: "Background", hex: plan.styleTokens.backgroundColor },
            { label: "Surface", hex: plan.styleTokens.surfaceColor },
            { label: "Primary Text", hex: plan.styleTokens.primaryTextColor },
            { label: "Secondary Text", hex: plan.styleTokens.secondaryTextColor },
            { label: "Accent", hex: plan.styleTokens.accentColor },
          ].map((c) => (
            <div
              key={c.label}
              className="flex items-center gap-2 rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-raised)] px-2.5 py-2"
            >
              <span
                className="w-5 h-5 rounded-[5px] border border-[var(--border-subtle)] shrink-0"
                style={{ backgroundColor: c.hex }}
              />
              <div className="min-w-0">
                <p className="text-[11px] text-[var(--text-secondary)] truncate">
                  {c.label}
                </p>
                <p className="text-[11px] font-mono text-[var(--text-primary)] truncate">
                  {c.hex}
                </p>
              </div>
            </div>
          ))}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[12px]">
          <div className="rounded-[8px] bg-[var(--bg-raised)] border border-[var(--border-subtle)] px-3 py-2">
            <span className="text-[var(--text-secondary)]">EN Font: </span>
            <span className="font-medium">{plan.styleTokens.englishFont}</span>
          </div>
          <div className="rounded-[8px] bg-[var(--bg-raised)] border border-[var(--border-subtle)] px-3 py-2">
            <span className="text-[var(--text-secondary)]">BN Font: </span>
            <span className="font-medium">{plan.styleTokens.bengaliFont}</span>
          </div>
          <div className="rounded-[8px] bg-[var(--bg-raised)] border border-[var(--border-subtle)] px-3 py-2">
            <span className="text-[var(--text-secondary)]">Pacing: </span>
            <span className="font-medium capitalize">{plan.styleTokens.pacing}</span>
          </div>
          <div className="rounded-[8px] bg-[var(--bg-raised)] border border-[var(--border-subtle)] px-3 py-2">
            <span className="text-[var(--text-secondary)]">Captions: </span>
            <span className="font-medium capitalize">
              {plan.styleTokens.captionStyle.replace(/_/g, " ")}
            </span>
          </div>
        </div>
      </Card>

      {/* Readable Scenes Storyboard */}
      <section className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Layers className="h-[18px] w-[18px] text-[var(--accent)]" strokeWidth={1.75} />
            <h3 className="text-[17px] font-semibold">
              Storyboard ({plan.scenes.length}{" "}
              {plan.scenes.length === 1 ? "scene" : "scenes"})
            </h3>
          </div>
        </div>

        <div className="flex flex-col gap-3">
          {plan.scenes.map((scene, idx) => (
            <Card key={scene.id || idx} padding="md" className="flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[var(--border-subtle)]">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className="w-6 h-6 rounded-[6px] border border-[var(--border-subtle)] shrink-0"
                    style={{ backgroundColor: scene.backgroundColor }}
                    title={`Background ${scene.backgroundColor}`}
                  />
                  <div className="min-w-0">
                    <p className="text-[14px] font-semibold text-[var(--text-primary)]">
                      Scene {idx + 1} · {scene.startTime.toFixed(1)}s –{" "}
                      {scene.endTime.toFixed(1)}s
                    </p>
                    <p className="text-[12px] text-[var(--text-secondary)] bn-safe">
                      {scene.purpose}
                    </p>
                  </div>
                </div>

                <div className="text-[12px] text-[var(--text-secondary)] shrink-0">
                  Transition: <span className="font-medium text-[var(--text-primary)]">{scene.transitionIn}</span>
                </div>
              </div>

              <div className="flex flex-col gap-2">
                {scene.layers.map((layer, lIdx) => (
                  <div
                    key={layer.id || lIdx}
                    className="rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-raised)] px-3 py-2.5 flex flex-col sm:flex-row sm:items-start justify-between gap-2"
                  >
                    <div className="min-w-0 flex flex-col gap-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-medium text-[var(--text-secondary)] uppercase tracking-wide">
                        <span>{layer.type}</span>
                        <span>·</span>
                        <span>{layer.role}</span>
                        <span>·</span>
                        <span>pos: {layer.position}</span>
                      </div>
                      <p className="text-[14px] leading-[1.65] text-[var(--text-primary)] bn-safe break-words">
                        {layer.content}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0 text-[12px] text-[var(--text-secondary)] tabular-nums">
                      {layer.color && (
                        <span
                          className="w-3.5 h-3.5 rounded-[3px] border border-[var(--border-subtle)] shrink-0"
                          style={{ backgroundColor: layer.color }}
                          title={layer.color}
                        />
                      )}
                      <span>{layer.animation}</span>
                      <span>·</span>
                      <span>
                        +{layer.startOffset.toFixed(1)}s ({layer.duration.toFixed(1)}s)
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          ))}
        </div>
      </section>

      {/* Caption & Sound Cues Grid */}
      {(plan.captionCues.length > 0 || plan.soundCues.length > 0) && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {plan.captionCues.length > 0 && (
            <Card padding="md" className="flex flex-col gap-3">
              <div className="flex items-center gap-2">
                <MessageSquareText
                  className="h-4 w-4 text-[var(--accent)]"
                  strokeWidth={1.75}
                />
                <h3 className="text-[15px] font-semibold">
                  Captions timeline ({plan.captionCues.length})
                </h3>
              </div>
              <div className="flex flex-col gap-2 max-h-[280px] overflow-y-auto pr-1">
                {plan.captionCues.map((cue, i) => (
                  <div
                    key={cue.id || i}
                    className="rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-raised)] px-3 py-2 flex items-start gap-3"
                  >
                    <span className="text-[12px] font-mono tabular-nums text-[var(--text-secondary)] shrink-0 pt-0.5">
                      {cue.startTime.toFixed(1)}s–{cue.endTime.toFixed(1)}s
                    </span>
                    <p className="text-[13px] leading-[1.65] text-[var(--text-primary)] bn-safe">
                      {cue.text}
                    </p>
                  </div>
                ))}
              </div>
            </Card>
          )}

          {plan.soundCues.length > 0 && (
            <Card padding="md" className="flex flex-col gap-3">
              <div className="flex items-center gap-2">
                <Volume2 className="h-4 w-4 text-[var(--accent)]" strokeWidth={1.75} />
                <h3 className="text-[15px] font-semibold">
                  Synthesized sound cues ({plan.soundCues.length})
                </h3>
              </div>
              <div className="flex flex-col gap-2 max-h-[280px] overflow-y-auto pr-1">
                {plan.soundCues.map((scue, i) => (
                  <div
                    key={scue.id || i}
                    className="rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-raised)] px-3 py-2 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-[13px] font-semibold text-[var(--text-primary)] capitalize">
                        {scue.type.replace(/_/g, " ")} ({scue.intensity})
                      </p>
                      <p className="text-[12px] text-[var(--text-secondary)] truncate">
                        {scue.reason}
                      </p>
                    </div>
                    <span className="text-[12px] font-mono tabular-nums text-[var(--text-secondary)] shrink-0">
                      {scue.time.toFixed(1)}s
                    </span>
                  </div>
                ))}
              </div>
            </Card>
          )}
        </div>
      )}

      {/* Collapsible Validated JSON */}
      <Card padding="md" className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setShowJson((v) => !v)}
            className="focus-ring flex items-center gap-2 text-[14px] font-semibold text-[var(--text-primary)] min-h-[38px] px-1 rounded-[8px]"
          >
            <Code2 className="h-4 w-4 text-[var(--text-secondary)]" strokeWidth={1.75} />
            <span>Scene Plan JSON</span>
            {showJson ? (
              <ChevronUp className="h-4 w-4 text-[var(--text-secondary)]" strokeWidth={1.75} />
            ) : (
              <ChevronDown className="h-4 w-4 text-[var(--text-secondary)]" strokeWidth={1.75} />
            )}
          </button>

          {showJson && (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => void handleCopyJson()}
              icon={
                copied ? (
                  <Check className="h-3.5 w-3.5 text-[var(--status-success)]" strokeWidth={2} />
                ) : (
                  <Copy className="h-3.5 w-3.5" strokeWidth={1.75} />
                )
              }
            >
              {copied ? "Copied" : "Copy JSON"}
            </Button>
          )}
        </div>

        {showJson && (
          <pre className="rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-raised)] p-3.5 text-[12px] font-mono leading-[1.6] overflow-x-auto max-h-[420px]">
            {JSON.stringify(plan, null, 2)}
          </pre>
        )}
      </Card>
    </div>
  );
}
