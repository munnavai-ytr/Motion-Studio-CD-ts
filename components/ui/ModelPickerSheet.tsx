"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Check, Cpu, Search, Sparkles, X } from "lucide-react";
import { useIsMobile } from "@/hooks/use-mobile";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { Dialog } from "@/components/ui/Dialog";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import {
  getAllActiveCooldowns,
  listStoredGeminiKeys,
  type ApiKeySummary,
  type DiscoveredModelInfo,
  type ModelCooldownEntry,
} from "@/lib/crypto";
import { cn } from "@/lib/utils";

export interface ModelPickerSheetProps {
  open: boolean;
  selectedModelId: string; // "auto" or specific model id
  onClose: () => void;
  onSelectModel: (modelId: string) => void;
}

interface AggregatedModelRow {
  model: DiscoveredModelInfo;
  availableCount: number;
  cooldownUntilMs: number | null;
  unavailableReason?: string;
}

function formatRetryClock(untilMs: number): string {
  const diffSec = Math.max(1, Math.ceil((untilMs - Date.now()) / 1000));
  const timeStr = new Date(untilMs).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
  return `Retry in ${diffSec}s (${timeStr})`;
}

export function ModelPickerSheet({
  open,
  selectedModelId,
  onClose,
  onSelectModel,
}: ModelPickerSheetProps) {
  const isMobile = useIsMobile();
  const router = useRouter();

  const [keys, setKeys] = React.useState<ApiKeySummary[]>([]);
  const [cooldowns, setCooldowns] = React.useState<ModelCooldownEntry[]>([]);
  const [search, setSearch] = React.useState("");

  React.useEffect(() => {
    if (!open) return;
    let active = true;
    listStoredGeminiKeys()
      .then((list) => {
        if (!active) return;
        setKeys(list);
        setCooldowns(getAllActiveCooldowns());
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [open]);

  const aggregated = React.useMemo<AggregatedModelRow[]>(() => {
    const byId = new Map<
      string,
      {
        model: DiscoveredModelInfo;
        keyIds: string[];
        enabledConnectedKeyIds: string[];
      }
    >();

    for (const key of keys) {
      for (const m of key.discoveredModels) {
        const existing = byId.get(m.id);
        const isReadyKey = key.enabled && key.health !== "invalid" && key.health !== "unavailable";
        if (!existing) {
          byId.set(m.id, {
            model: m,
            keyIds: [key.id],
            enabledConnectedKeyIds: isReadyKey ? [key.id] : [],
          });
        } else {
          existing.keyIds.push(key.id);
          if (isReadyKey) existing.enabledConnectedKeyIds.push(key.id);
        }
      }
    }

    const rows: AggregatedModelRow[] = [];
    for (const entry of byId.values()) {
      let availableCount = 0;
      let soonestCooldown: number | null = null;

      for (const kid of entry.enabledConnectedKeyIds) {
        const cd = cooldowns.find(
          (c) => c.keyId === kid && c.modelId === entry.model.id
        );
        if (!cd) {
          availableCount += 1;
        } else if (!soonestCooldown || cd.untilMs < soonestCooldown) {
          soonestCooldown = cd.untilMs;
        }
      }

      let unavailableReason: string | undefined;
      if (entry.enabledConnectedKeyIds.length === 0) {
        unavailableReason = "Unavailable (enable or verify key)";
      } else if (availableCount === 0 && soonestCooldown) {
        unavailableReason = `Usage limit reached · ${formatRetryClock(
          soonestCooldown
        )}`;
      }

      rows.push({
        model: entry.model,
        availableCount,
        cooldownUntilMs: soonestCooldown,
        unavailableReason,
      });
    }

    return rows.sort((a, b) => {
      if ((a.availableCount > 0) !== (b.availableCount > 0)) {
        return a.availableCount > 0 ? -1 : 1;
      }
      return a.model.id.localeCompare(b.model.id);
    });
  }, [keys, cooldowns]);

  const q = search.trim().toLowerCase();
  const filteredRows = React.useMemo(() => {
    if (!q) return aggregated;
    return aggregated.filter(
      (r) =>
        r.model.id.toLowerCase().includes(q) ||
        r.model.displayName.toLowerCase().includes(q) ||
        r.model.description.toLowerCase().includes(q)
    );
  }, [aggregated, q]);

  const body = (
    <div className="flex flex-col gap-4">
      {/* Auto (Best model) */}
      <button
        type="button"
        onClick={() => {
          onSelectModel("auto");
          onClose();
        }}
        className={cn(
          "focus-ring w-full rounded-[12px] border p-4 text-left flex items-start justify-between gap-3 transition-colors duration-120",
          selectedModelId === "auto"
            ? "border-[var(--accent)] bg-[var(--accent-tint)]"
            : "border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-raised)]"
        )}
      >
        <div className="flex items-start gap-3 min-w-0">
          <div className="w-10 h-10 rounded-[9px] bg-[var(--bg-raised)] border border-[var(--border-subtle)] flex items-center justify-center shrink-0">
            <Sparkles className="h-[18px] w-[18px] text-[var(--accent)]" strokeWidth={1.75} />
          </div>
          <div className="min-w-0">
            <p className="text-[15px] font-semibold text-[var(--text-primary)]">
              Auto (Best model)
            </p>
            <p className="text-[13px] leading-[1.55] text-[var(--text-secondary)] mt-0.5">
              Picks the best available model from your own connected keys and falls back automatically on rate limits or transient errors.
            </p>
          </div>
        </div>
        {selectedModelId === "auto" && (
          <Check className="h-5 w-5 text-[var(--accent)] shrink-0 mt-1" strokeWidth={2} />
        )}
      </button>

      {aggregated.length > 6 && (
        <div className="relative flex items-center">
          <Search
            className="h-[18px] w-[18px] text-[var(--text-secondary)] absolute left-3.5 pointer-events-none"
            strokeWidth={1.75}
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search discovered models..."
            aria-label="Search discovered models"
            className="w-full min-h-[46px] pl-10 pr-10 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[14px] focus:outline-none focus:border-[var(--accent)]"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch("")}
              aria-label="Clear"
              className="focus-ring absolute right-1.5 min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-[8px] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              <X className="h-4 w-4" strokeWidth={1.75} />
            </button>
          )}
        </div>
      )}

      {aggregated.length === 0 ? (
        <EmptyState
          heading="No discovered models yet"
          description="Models are loaded dynamically from your own verified Gemini API keys. Add a key in Settings to browse models."
          actionLabel="Open Gemini API keys"
          onAction={() => {
            onClose();
            router.push("/settings?section=apiKeys");
          }}
        />
      ) : filteredRows.length === 0 ? (
        <EmptyState
          heading="No matching models"
          description="Try another search term."
          actionLabel="Clear search"
          onAction={() => setSearch("")}
        />
      ) : (
        <div className="flex flex-col gap-2">
          <span className="text-[12px] font-semibold text-[var(--text-secondary)]">
            Discovered from your API keys ({aggregated.length})
          </span>

          {filteredRows.map(({ model, availableCount, unavailableReason }) => {
            const isAvailable = availableCount > 0;
            const active = selectedModelId === model.id;
            return (
              <button
                key={model.id}
                type="button"
                disabled={!isAvailable}
                onClick={() => {
                  onSelectModel(model.id);
                  onClose();
                }}
                className={cn(
                  "focus-ring w-full rounded-[12px] border p-3.5 text-left flex items-start justify-between gap-3 transition-colors duration-120",
                  !isAvailable && "opacity-55 cursor-not-allowed bg-[var(--bg-raised)]/60 border-[var(--border-subtle)]",
                  isAvailable && active
                    ? "border-[var(--accent)] bg-[var(--accent-tint)]"
                    : isAvailable &&
                        "border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-raised)]"
                )}
              >
                <div className="flex items-start gap-3 min-w-0">
                  <Cpu
                    className="h-[18px] w-[18px] text-[var(--text-secondary)] shrink-0 mt-0.5"
                    strokeWidth={1.75}
                  />
                  <div className="min-w-0 flex flex-col gap-0.5">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <span className="text-[14px] font-semibold text-[var(--text-primary)] truncate">
                        {model.displayName}
                      </span>
                      <span className="text-[12px] font-mono text-[var(--text-secondary)] truncate">
                        {model.id}
                      </span>
                    </div>

                    {model.description && (
                      <p className="text-[12px] leading-[1.5] text-[var(--text-secondary)] line-clamp-2">
                        {model.description}
                      </p>
                    )}

                    <p
                      className={cn(
                        "text-[11px] font-medium tabular-nums mt-0.5",
                        isAvailable
                          ? "text-[var(--text-secondary)]"
                          : "text-[var(--status-error)]"
                      )}
                    >
                      {unavailableReason ||
                        [
                          model.inputTokenLimit
                            ? `In: ${Math.round(model.inputTokenLimit / 1000)}k`
                            : null,
                          model.outputTokenLimit
                            ? `Out: ${Math.round(model.outputTokenLimit / 1000)}k`
                            : null,
                          `${availableCount} ${availableCount === 1 ? "key ready" : "keys ready"}`,
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                    </p>
                  </div>
                </div>

                {active && isAvailable && (
                  <Check className="h-5 w-5 text-[var(--accent)] shrink-0 mt-0.5" strokeWidth={2} />
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );

  if (isMobile) {
    return (
      <BottomSheet
        open={open}
        onClose={onClose}
        title="Choose AI model"
        subtitle="Real availability from your encrypted keys"
        footer={
          <Button variant="secondary" fullWidth onClick={onClose}>
            Close
          </Button>
        }
      >
        {body}
      </BottomSheet>
    );
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Choose AI model"
      description="Real availability discovered from your encrypted Gemini API keys"
      maxWidthClass="max-w-[680px]"
      footer={
        <Button variant="secondary" onClick={onClose}>
          Close
        </Button>
      }
    >
      {body}
    </Dialog>
  );
}
