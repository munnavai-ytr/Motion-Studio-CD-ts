"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  Edit3,
  FileJson,
  History,
  MoreHorizontal,
  Play,
  RefreshCw,
  Share2,
  Sparkles,
  Trash2,
} from "lucide-react";
import { ScenePlanStoryboard } from "@/components/composer/ScenePlanStoryboard";
import { ScenePlanPlayer } from "@/components/player/ScenePlanPlayer";
import { useApp } from "@/components/providers/AppProviders";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Dialog } from "@/components/ui/Dialog";
import { Input, Textarea } from "@/components/ui/Input";
import { useToast } from "@/components/ui/Toast";
import {
  GeminiExecutionError,
  reviseScenePlanWithInstruction,
} from "@/lib/geminiClient";
import {
  deleteProjectRecord,
  duplicateProjectRecord,
  getLocalStorageEstimate,
  getMediaBlob,
  isQuotaExceededError,
  renameProjectRecord,
  restoreProjectVersionRecord,
  saveMediaBlob,
  saveProjectRecord,
  type LocalProjectRecord,
  type ProjectVersionRecord,
} from "@/lib/localDb";
import { exportScenePlanVideo } from "@/lib/videoExporter";
import { formatToolBytes } from "@/lib/videoToolsManager";

export interface ProjectResultViewProps {
  project: LocalProjectRecord;
  onProjectChange: (updated: LocalProjectRecord) => void;
  onBackToEditor: () => void;
}

const REVISION_EXAMPLES = [
  "Make the opening more dramatic.",
  "Use larger captions.",
  "Slow down the transitions.",
];

export function ProjectResultView({
  project,
  onProjectChange,
  onBackToEditor,
}: ProjectResultViewProps) {
  const router = useRouter();
  const { t, setActiveLongTask } = useApp();
  const { showToast } = useToast();

  const versions = React.useMemo(
    () =>
      [...(project.versions || [])].sort(
        (a, b) => b.versionNumber - a.versionNumber
      ),
    [project.versions]
  );

  const activeVersion: ProjectVersionRecord | undefined = React.useMemo(() => {
    if (versions.length === 0) return undefined;
    return (
      versions.find((v) => v.id === project.activeVersionId) || versions[0]
    );
  }, [versions, project.activeVersionId]);

  const activePlan = activeVersion?.scenePlan || project.scenePlan;

  // Rendered blob + voice blob URLs (always revoked deterministically)
  const [videoBlob, setVideoBlob] = React.useState<Blob | null>(null);
  const [videoUrl, setVideoUrl] = React.useState<string | null>(null);
  const [missingOutput, setMissingOutput] = React.useState(false);
  const [voiceBlob, setVoiceBlob] = React.useState<Blob | null>(null);
  const [playerMode, setPlayerMode] = React.useState<"video" | "live">("video");

  const [recovering, setRecovering] = React.useState(false);
  const [recoveryProgress, setRecoveryProgress] = React.useState<{
    done: number;
    total: number;
  } | null>(null);

  // "Make it better" revision state
  const [revisionPrompt, setRevisionPrompt] = React.useState("");
  const [revising, setRevising] = React.useState(false);
  const [revisionStageText, setRevisionStageText] = React.useState("");
  const [revisionProgress, setRevisionProgress] = React.useState<{
    done: number;
    total: number;
  } | null>(null);

  // Menus & dialogs
  const [moreOpen, setMoreOpen] = React.useState(false);
  const [renameOpen, setRenameOpen] = React.useState(false);
  const [renameInput, setRenameInput] = React.useState(project.name);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = React.useState(false);
  const [showStoryboard, setShowStoryboard] = React.useState(false);
  const [storageText, setStorageText] = React.useState<string | null>(null);

  const moreMenuRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    if (!moreOpen) return;
    const onDown = (e: MouseEvent) => {
      if (
        moreMenuRef.current &&
        !moreMenuRef.current.contains(e.target as Node)
      ) {
        setMoreOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMoreOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [moreOpen]);

  // Load active rendered video blob
  React.useEffect(() => {
    let active = true;
    let createdUrl: string | null = null;

    const loadBlob = async () => {
      setMissingOutput(false);
      setVideoBlob(null);
      setVideoUrl(null);

      if (!activeVersion?.videoBlobId) {
        setPlayerMode("live");
        if (project.status === "completed") {
          setMissingOutput(true);
        }
        return;
      }

      const blob = await getMediaBlob(activeVersion.videoBlobId).catch(
        () => null
      );
      if (!active) return;

      if (!blob) {
        setMissingOutput(true);
        setPlayerMode("live");
        return;
      }

      createdUrl = URL.createObjectURL(blob);
      setVideoBlob(blob);
      setVideoUrl(createdUrl);
      setPlayerMode("video");
    };

    void loadBlob();

    return () => {
      active = false;
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [activeVersion?.id, activeVersion?.videoBlobId, project.status]);

  // Load optional local voice recording blob
  React.useEffect(() => {
    let active = true;
    const bid = project.voiceSummary?.voiceBlobId;
    if (!bid) {
      Promise.resolve().then(() => {
        if (active) setVoiceBlob(null);
      });
      return () => {
        active = false;
      };
    }
    getMediaBlob(bid)
      .then((b) => {
        if (active) setVoiceBlob(b);
      })
      .catch(() => {
        if (active) setVoiceBlob(null);
      });
    return () => {
      active = false;
    };
  }, [project.voiceSummary?.voiceBlobId]);

  React.useEffect(() => {
    getLocalStorageEstimate()
      .then((est) => {
        if (est) setStorageText(formatToolBytes(est.usageBytes));
      })
      .catch(() => {});
  }, [project.updatedAt, versions.length]);

  const handleDownloadVideo = async () => {
    if (!videoBlob) {
      showToast(
        "Rendered file unavailable on this device. Tap 'Try to recover video' first.",
        "error"
      );
      return;
    }
    const ext = activeVersion?.videoExt || "mp4";
    const slug =
      project.name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "") || "motion-studio-video";
    const url = URL.createObjectURL(videoBlob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${slug}-v${activeVersion?.versionNumber || 1}.${ext}`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast(`Downloaded .${ext.toUpperCase()} video`, "success");
  };

  const handleShare = async () => {
    if (!videoBlob) {
      void handleDownloadVideo();
      return;
    }
    const ext = activeVersion?.videoExt || "mp4";
    const file = new File(
      [videoBlob],
      `${project.name.replace(/\s+/g, "-") || "video"}.${ext}`,
      { type: videoBlob.type || `video/${ext}` }
    );

    if (
      typeof navigator !== "undefined" &&
      typeof navigator.share === "function" &&
      typeof navigator.canShare === "function" &&
      navigator.canShare({ files: [file] })
    ) {
      try {
        await navigator.share({
          title: project.name,
          files: [file],
        });
        return;
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") return;
      }
    }

    // Honest fallback if OS/browser Share API doesn't support sharing local video files
    await handleDownloadVideo();
    showToast(
      "Direct file sharing isn't supported in this browser; downloaded instead.",
      "info"
    );
  };

  const handleRecoverVideo = async () => {
    if (!activePlan || recovering) return;
    setRecovering(true);
    setRecoveryProgress({ done: 0, total: 1 });
    setActiveLongTask({
      title: project.name,
      stageLabel: "Recovering video file...",
      href: `/new?projectId=${encodeURIComponent(project.id)}`,
    });

    try {
      const exported = await exportScenePlanVideo({
        plan: activePlan,
        skillSnapshot: project.skillSnapshot,
        aspectRatio: project.aspectRatio,
        resolution: project.resolution,
        fps: project.fps,
        captionsEnabled: project.captionsEnabled,
        soundEffectsEnabled: project.soundEffectsEnabled,
        voiceBlob,
        onProgress: (done, total) => {
          setRecoveryProgress({ done, total });
          const pct = Math.round((done / Math.max(1, total)) * 100);
          setActiveLongTask({
            title: project.name,
            stageLabel: `Rendering frame ${done} / ${total}`,
            percent: pct,
            href: `/new?projectId=${encodeURIComponent(project.id)}`,
          });
        },
      });

      const savedBlob = await saveMediaBlob(exported.blob);
      const nextVersions =
        versions.length > 0
          ? versions.map((v) =>
              v.id === activeVersion?.id
                ? {
                    ...v,
                    videoBlobId: savedBlob.id,
                    videoMimeType: exported.mimeType,
                    videoExt: exported.ext,
                    videoSizeBytes: exported.blob.size,
                    codecUsed: exported.codecUsed,
                    fallbackNote: exported.fallbackNote,
                  }
                : v
            )
          : [
              {
                id: `v1_${Date.now()}`,
                versionNumber: 1,
                createdAt: Date.now(),
                summary: activePlan.meta.summary || "Recovered video render",
                scenePlan: activePlan,
                videoBlobId: savedBlob.id,
                videoMimeType: exported.mimeType,
                videoExt: exported.ext,
                videoSizeBytes: exported.blob.size,
                codecUsed: exported.codecUsed,
                fallbackNote: exported.fallbackNote,
              },
            ];

      const updated = await saveProjectRecord({
        ...project,
        versions: nextVersions,
        activeVersionId: activeVersion?.id || nextVersions[0].id,
        status: "completed",
      });
      onProjectChange(updated);
      setMissingOutput(false);
      showToast("Video recovered and saved on this device.", "success");
    } catch (err) {
      if (isQuotaExceededError(err)) {
        showToast(
          "Device storage quota is full. Free space in Settings > Storage and Tools.",
          "error"
        );
      } else {
        showToast(
          err instanceof Error ? err.message : "Could not recover video.",
          "error"
        );
      }
    } finally {
      setRecovering(false);
      setRecoveryProgress(null);
      setActiveLongTask(null);
    }
  };

  const handleApplyRevision = async (e: React.FormEvent) => {
    e.preventDefault();
    const instruction = revisionPrompt.trim();
    if (!instruction || !activePlan || revising) return;

    setRevising(true);
    setRevisionProgress(null);
    setRevisionStageText("Updating Scene Plan with Gemini...");
    setActiveLongTask({
      title: project.name,
      stageLabel: "Revising Scene Plan...",
      href: `/new?projectId=${encodeURIComponent(project.id)}`,
    });

    try {
      const { plan: revisedPlan, meta, repaired } =
        await reviseScenePlanWithInstruction({
          previousPlan: activePlan,
          instruction,
          skillSnapshot: project.skillSnapshot,
          captionsEnabled: project.captionsEnabled,
          soundEffectsEnabled: project.soundEffectsEnabled,
          preferredModelId: project.preferredModelId,
        });

      setRevisionStageText("Rendering new version...");
      setRevisionProgress({ done: 0, total: 1 });

      const exported = await exportScenePlanVideo({
        plan: revisedPlan,
        skillSnapshot: project.skillSnapshot,
        aspectRatio: project.aspectRatio,
        resolution: project.resolution,
        fps: project.fps,
        captionsEnabled: project.captionsEnabled,
        soundEffectsEnabled: project.soundEffectsEnabled,
        voiceBlob,
        onProgress: (done, total) => {
          setRevisionProgress({ done, total });
          const pct = Math.round((done / Math.max(1, total)) * 100);
          setActiveLongTask({
            title: project.name,
            stageLabel: `Rendering revision ${done} / ${total}`,
            percent: pct,
            href: `/new?projectId=${encodeURIComponent(project.id)}`,
          });
        },
      });

      const savedBlob = await saveMediaBlob(exported.blob);
      const nextNum =
        versions.reduce((max, v) => Math.max(max, v.versionNumber), 0) + 1;
      const newVer: ProjectVersionRecord = {
        id: `v${nextNum}_${Date.now()}`,
        versionNumber: nextNum,
        createdAt: Date.now(),
        promptNote: instruction,
        summary: revisedPlan.meta.summary || instruction,
        scenePlan: revisedPlan,
        videoBlobId: savedBlob.id,
        videoMimeType: exported.mimeType,
        videoExt: exported.ext,
        videoSizeBytes: exported.blob.size,
        codecUsed: exported.codecUsed,
        fallbackNote: exported.fallbackNote,
        usedKeyLabel: `${meta.usedKeyNickname} (${meta.usedMaskedKey})`,
        usedModelId: meta.usedModelId,
        repairedOnBuild: repaired,
      };

      const updated = await saveProjectRecord({
        ...project,
        scenePlan: revisedPlan,
        versions: [newVer, ...versions],
        activeVersionId: newVer.id,
        usedKeyLabel: newVer.usedKeyLabel,
        usedModelId: newVer.usedModelId,
        repairedOnBuild: repaired,
        status: "completed",
      });

      onProjectChange(updated);
      setRevisionPrompt("");
      showToast(`Created version v${nextNum}`, "success");
    } catch (err) {
      if (isQuotaExceededError(err)) {
        showToast(
          "Device storage is full. Clear old videos in Settings > Storage and Tools before saving a new version.",
          "error"
        );
      } else if (err instanceof GeminiExecutionError) {
        showToast(err.message, "error");
      } else {
        showToast(
          err instanceof Error ? err.message : "Could not apply changes.",
          "error"
        );
      }
    } finally {
      setRevising(false);
      setRevisionStageText("");
      setRevisionProgress(null);
      setActiveLongTask(null);
    }
  };

  const handleRestoreVersion = async (ver: ProjectVersionRecord) => {
    const updated = await restoreProjectVersionRecord(project.id, ver.id);
    if (updated) {
      onProjectChange(updated);
      showToast(`Restored version v${ver.versionNumber}`, "success");
    }
  };

  const handleRenameSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const updated = await renameProjectRecord(project.id, renameInput);
    if (updated) {
      onProjectChange(updated);
      setRenameOpen(false);
      showToast("Project renamed", "success");
    }
  };

  const handleDuplicateProject = async () => {
    setMoreOpen(false);
    try {
      const copy = await duplicateProjectRecord(project.id);
      if (copy) {
        showToast("Project duplicated on this device", "success");
        router.push(`/new?projectId=${encodeURIComponent(copy.id)}`);
      }
    } catch (err) {
      if (isQuotaExceededError(err)) {
        showToast("Device storage quota exceeded while duplicating.", "error");
      } else {
        showToast(t.common.somethingWentWrong, "error");
      }
    }
  };

  const handleExportDetailsJson = () => {
    setMoreOpen(false);
    const payload = {
      id: project.id,
      name: project.name,
      createdAt: new Date(project.createdAt).toISOString(),
      aspectRatio: project.aspectRatio,
      durationSeconds: project.durationSeconds,
      resolution: project.resolution,
      fps: project.fps,
      skill: project.skillSnapshot,
      activeVersion: activeVersion
        ? {
            versionNumber: activeVersion.versionNumber,
            createdAt: new Date(activeVersion.createdAt).toISOString(),
            promptNote: activeVersion.promptNote,
            codecUsed: activeVersion.codecUsed,
            ext: activeVersion.videoExt,
          }
        : undefined,
      scenePlan: activePlan,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${project.name.replace(/\s+/g, "-") || "project"}-details.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast("Exported project JSON details", "success");
  };

  const handleDeleteConfirm = async () => {
    await deleteProjectRecord(project.id);
    setDeleteConfirmOpen(false);
    showToast("Project deleted", "success");
    router.push("/profile");
  };

  return (
    <div className="max-w-[920px] mx-auto flex flex-col gap-5 pb-12">
      {/* Zone A — Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => router.push("/profile")}
            aria-label="Back to projects"
            className="focus-ring min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] shrink-0"
          >
            <ArrowLeft className="h-4 w-4" strokeWidth={1.75} />
          </button>
          <div className="min-w-0">
            <h2 className="text-[20px] sm:text-[22px] font-semibold leading-[1.35] truncate bn-safe">
              {project.name}
            </h2>
            <p className="text-[12px] text-[var(--text-secondary)] tabular-nums">
              {project.skillSnapshot.name} · v
              {activeVersion?.versionNumber || 1} · {project.aspectRatio} ·{" "}
              {project.durationSeconds}s · {project.resolution}
              {activeVersion?.videoExt
                ? ` · ${activeVersion.videoExt.toUpperCase()}`
                : ""}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <Button
            variant="secondary"
            size="sm"
            onClick={onBackToEditor}
            icon={<Edit3 className="h-4 w-4" strokeWidth={1.75} />}
          >
            Edit inputs
          </Button>
        </div>
      </div>

      {/* Missing Output Banner if completed blob disappeared */}
      {missingOutput && (
        <Card
          padding="md"
          className="border-[var(--status-warning)]/40 bg-[var(--status-warning)]/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="flex items-start gap-2.5 min-w-0">
            <AlertTriangle
              className="h-5 w-5 text-[var(--status-warning)] shrink-0 mt-0.5"
              strokeWidth={1.75}
            />
            <div>
              <p className="text-[14px] font-semibold">
                Your project is complete, but the video file is unavailable.
              </p>
              <p className="text-[13px] text-[var(--text-secondary)]">
                Live engine preview works below, or you can re-render the video file locally.
              </p>
            </div>
          </div>
          <Button
            variant="primary"
            size="sm"
            loading={recovering}
            onClick={() => void handleRecoverVideo()}
            icon={<RefreshCw className="h-4 w-4" strokeWidth={1.75} />}
            className="w-full sm:w-auto shrink-0"
          >
            {recovering && recoveryProgress
              ? `Recovering ${recoveryProgress.done}/${recoveryProgress.total}`
              : "Try to recover video"}
          </Button>
        </Card>
      )}

      {/* Honest format fallback notice when WebM was auto-selected */}
      {activeVersion?.fallbackNote && (
        <div className="rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-raised)] px-3.5 py-2.5 text-[12px] leading-[1.55] text-[var(--text-secondary)]">
          {activeVersion.fallbackNote}
        </div>
      )}

      {/* Zone B — Video Player (Rendered Video + Toggle to Live Canvas Player) */}
      <div className="flex flex-col gap-2">
        {videoUrl && (
          <div className="flex items-center justify-between gap-2">
            <span className="text-[12px] text-[var(--text-secondary)]">
              {playerMode === "video"
                ? `Playing rendered ${
                    activeVersion?.videoExt?.toUpperCase() || "video"
                  } (${formatToolBytes(activeVersion?.videoSizeBytes ?? null)})`
                : "Playing live deterministic Canvas preview"}
            </span>
            <button
              type="button"
              onClick={() =>
                setPlayerMode((m) => (m === "video" ? "live" : "video"))
              }
              className="focus-ring text-[12px] font-medium text-[var(--accent)] hover:underline min-h-[32px] px-1"
            >
              {playerMode === "video"
                ? "Switch to live player"
                : "Play rendered file"}
            </button>
          </div>
        )}

        {playerMode === "video" && videoUrl ? (
          <div className="rounded-[14px] border border-[var(--border-subtle)] bg-[#111315] overflow-hidden flex items-center justify-center">
            <video
              key={videoUrl}
              src={videoUrl}
              controls
              playsInline
              className="w-full max-h-[480px] object-contain"
            />
          </div>
        ) : activePlan ? (
          <ScenePlanPlayer
            plan={activePlan}
            skillSnapshot={project.skillSnapshot}
            aspectRatio={project.aspectRatio}
            captionsEnabled={project.captionsEnabled}
            soundEffectsEnabled={project.soundEffectsEnabled}
            voiceBlob={voiceBlob}
          />
        ) : null}
      </div>

      {/* Zone C — Primary Actions */}
      <div className="flex flex-wrap items-center gap-2.5">
        <Button
          variant="primary"
          disabled={!videoBlob}
          onClick={() => void handleDownloadVideo()}
          icon={<Download className="h-4 w-4" strokeWidth={1.75} />}
          className="flex-1 sm:flex-initial min-w-[160px]"
        >
          Download video
          {activeVersion?.videoExt
            ? ` (${activeVersion.videoExt.toUpperCase()})`
            : ""}
        </Button>

        <Button
          variant="secondary"
          disabled={!videoBlob}
          onClick={() => void handleShare()}
          icon={<Share2 className="h-4 w-4" strokeWidth={1.75} />}
        >
          Share
        </Button>

        <div className="relative" ref={moreMenuRef}>
          <Button
            variant="secondary"
            onClick={() => setMoreOpen((v) => !v)}
            aria-expanded={moreOpen}
            aria-haspopup="menu"
            icon={<MoreHorizontal className="h-4 w-4" strokeWidth={1.75} />}
          >
            More
          </Button>

          {moreOpen && (
            <div
              role="menu"
              className="absolute right-0 mt-1.5 w-52 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1.5 z-40 shadow-sm"
            >
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setRenameInput(project.name);
                  setMoreOpen(false);
                  setRenameOpen(true);
                }}
                className="focus-ring w-full min-h-[44px] px-3 rounded-[8px] flex items-center gap-2.5 text-[13px] text-left hover:bg-[var(--bg-raised)]"
              >
                <Edit3 className="h-4 w-4 text-[var(--text-secondary)]" strokeWidth={1.75} />
                <span>Rename project</span>
              </button>

              <button
                type="button"
                role="menuitem"
                onClick={() => void handleDuplicateProject()}
                className="focus-ring w-full min-h-[44px] px-3 rounded-[8px] flex items-center gap-2.5 text-[13px] text-left hover:bg-[var(--bg-raised)]"
              >
                <Copy className="h-4 w-4 text-[var(--text-secondary)]" strokeWidth={1.75} />
                <span>Duplicate project</span>
              </button>

              <button
                type="button"
                role="menuitem"
                onClick={handleExportDetailsJson}
                className="focus-ring w-full min-h-[44px] px-3 rounded-[8px] flex items-center gap-2.5 text-[13px] text-left hover:bg-[var(--bg-raised)]"
              >
                <FileJson className="h-4 w-4 text-[var(--text-secondary)]" strokeWidth={1.75} />
                <span>Export details</span>
              </button>

              <div className="my-1 border-t border-[var(--border-subtle)]" />

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMoreOpen(false);
                  setDeleteConfirmOpen(true);
                }}
                className="focus-ring w-full min-h-[44px] px-3 rounded-[8px] flex items-center gap-2.5 text-[13px] text-left text-[var(--status-error)] hover:bg-[var(--status-error-bg)]"
              >
                <Trash2 className="h-4 w-4" strokeWidth={1.75} />
                <span>Delete project</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Zone D — "Make it better" Non-destructive Revision */}
      <Card padding="md" className="flex flex-col gap-3">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-[var(--accent)]" strokeWidth={1.75} />
          <h3 className="text-[16px] font-semibold">Make it better</h3>
        </div>

        <form onSubmit={handleApplyRevision} className="flex flex-col gap-3">
          <Textarea
            label="Ask for changes"
            placeholder="Tell the AI what you'd like to change..."
            value={revisionPrompt}
            disabled={revising}
            onChange={(e) => setRevisionPrompt(e.target.value)}
            rows={2}
            className="min-h-[76px] bn-safe"
          />

          <div className="flex flex-wrap gap-1.5">
            {REVISION_EXAMPLES.map((ex) => (
              <button
                key={ex}
                type="button"
                disabled={revising}
                onClick={() => setRevisionPrompt(ex)}
                className="focus-ring min-h-[34px] px-3 rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-raised)] text-[12px] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                {ex}
              </button>
            ))}
          </div>

          {revising && (
            <div className="rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-raised)] p-3 flex flex-col gap-2">
              <div className="flex items-center justify-between text-[13px]">
                <span className="font-medium">{revisionStageText}</span>
                {revisionProgress && (
                  <span className="tabular-nums text-[var(--text-secondary)]">
                    {revisionProgress.done} / {revisionProgress.total} frames
                  </span>
                )}
              </div>
              {revisionProgress && (
                <div className="h-1.5 rounded-full bg-[var(--bg-surface)] overflow-hidden">
                  <div
                    className="h-full bg-[var(--accent)] transition-[width] duration-100"
                    style={{
                      width: `${Math.min(
                        100,
                        Math.round(
                          (revisionProgress.done /
                            Math.max(1, revisionProgress.total)) *
                            100
                        )
                      )}%`,
                    }}
                  />
                </div>
              )}
            </div>
          )}

          <div className="flex justify-end">
            <Button
              type="submit"
              variant="primary"
              size="sm"
              loading={revising}
              disabled={!revisionPrompt.trim() || revising}
            >
              Apply changes
            </Button>
          </div>
        </form>
      </Card>

      {/* Zone E — Version History (Newest First, Non-destructive Restore) */}
      {versions.length > 0 && (
        <Card padding="md" className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <History className="h-4 w-4 text-[var(--accent)]" strokeWidth={1.75} />
              <h3 className="text-[16px] font-semibold">
                Version history ({versions.length})
              </h3>
            </div>
            <span className="text-[12px] text-[var(--text-secondary)]">
              Previous versions stay preserved
            </span>
          </div>

          <div className="flex flex-col gap-2.5">
            {versions.map((ver) => {
              const isCurrent = ver.id === activeVersion?.id;
              return (
                <div
                  key={ver.id}
                  className={
                    isCurrent
                      ? "rounded-[12px] border border-[var(--accent)] bg-[var(--accent-tint)] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      : "rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-raised)] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  }
                >
                  <div className="min-w-0 flex flex-col gap-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[14px] font-semibold tabular-nums">
                        v{ver.versionNumber}
                      </span>
                      {isCurrent && (
                        <span className="text-[11px] font-semibold uppercase tracking-wide text-[var(--accent)]">
                          Active
                        </span>
                      )}
                      <span className="text-[12px] text-[var(--text-secondary)] tabular-nums">
                        {new Date(ver.createdAt).toLocaleString()}
                      </span>
                    </div>
                    <p className="text-[13px] text-[var(--text-primary)] line-clamp-2 bn-safe">
                      {ver.promptNote || ver.summary}
                    </p>
                    <p className="text-[12px] text-[var(--text-secondary)] tabular-nums">
                      {[
                        ver.videoExt ? ver.videoExt.toUpperCase() : null,
                        ver.videoSizeBytes
                          ? formatToolBytes(ver.videoSizeBytes)
                          : null,
                        ver.usedModelId || null,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                  </div>

                  {!isCurrent && (
                    <div className="flex items-center gap-2 shrink-0">
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => void handleRestoreVersion(ver)}
                        icon={<Play className="h-3.5 w-3.5" strokeWidth={1.75} />}
                      >
                        Preview & restore
                      </Button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </Card>
      )}

      {/* Zone F — Project Details & Collapsible Storyboard */}
      <Card padding="md" className="flex flex-col gap-3">
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-[13px]">
          <div>
            <span className="text-[var(--text-secondary)]">Skill: </span>
            <span className="font-medium">
              {project.skillSnapshot.name} v{project.skillSnapshot.version}
            </span>
          </div>
          <div>
            <span className="text-[var(--text-secondary)]">Format: </span>
            <span className="font-medium tabular-nums">
              {project.aspectRatio} · {project.resolution} · {project.fps} FPS
            </span>
          </div>
          <div>
            <span className="text-[var(--text-secondary)]">Duration: </span>
            <span className="font-medium tabular-nums">
              {project.durationSeconds}s
            </span>
          </div>
          <div>
            <span className="text-[var(--text-secondary)]">Created: </span>
            <span className="font-medium tabular-nums">
              {new Date(project.createdAt).toLocaleDateString()}
            </span>
          </div>
          {storageText && (
            <div>
              <span className="text-[var(--text-secondary)]">
                Device storage used:{" "}
              </span>
              <span className="font-medium tabular-nums">{storageText}</span>
            </div>
          )}
          {activeVersion?.usedModelId && (
            <div>
              <span className="text-[var(--text-secondary)]">AI Model: </span>
              <span className="font-medium font-mono">
                {activeVersion.usedModelId}
              </span>
            </div>
          )}
        </div>

        {activePlan && (
          <div className="pt-2 border-t border-[var(--border-subtle)]">
            <button
              type="button"
              onClick={() => setShowStoryboard((v) => !v)}
              className="focus-ring flex items-center gap-2 text-[13px] font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] min-h-[38px]"
            >
              <span>Inspect scenes storyboard & JSON</span>
              {showStoryboard ? (
                <ChevronUp className="h-4 w-4" strokeWidth={1.75} />
              ) : (
                <ChevronDown className="h-4 w-4" strokeWidth={1.75} />
              )}
            </button>

            {showStoryboard && (
              <div className="mt-3">
                <ScenePlanStoryboard
                  plan={activePlan}
                  projectName={project.name}
                  usedKeyLabel={activeVersion?.usedKeyLabel || project.usedKeyLabel}
                  usedModelId={activeVersion?.usedModelId || project.usedModelId}
                  repairedOnBuild={activeVersion?.repairedOnBuild}
                  onRegenerate={() => void handleRecoverVideo()}
                  onBackToEditor={onBackToEditor}
                />
              </div>
            )}
          </div>
        )}
      </Card>

      {/* Rename Project Dialog */}
      <Dialog
        open={renameOpen}
        onClose={() => setRenameOpen(false)}
        title="Rename project"
        closeLabel={t.common.close}
        footer={
          <>
            <Button variant="secondary" onClick={() => setRenameOpen(false)}>
              {t.common.cancel}
            </Button>
            <Button
              variant="primary"
              disabled={!renameInput.trim()}
              onClick={(e) => void handleRenameSubmit(e)}
            >
              Save name
            </Button>
          </>
        }
      >
        <form onSubmit={handleRenameSubmit}>
          <Input
            label="Project name"
            value={renameInput}
            onChange={(e) => setRenameInput(e.target.value)}
            maxLength={120}
          />
        </form>
      </Dialog>

      {/* Delete Project Confirmation */}
      <Dialog
        open={deleteConfirmOpen}
        onClose={() => setDeleteConfirmOpen(false)}
        title="Delete this project?"
        description="This will remove the project and its associated saved files. This action cannot be undone."
        closeLabel={t.common.close}
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => setDeleteConfirmOpen(false)}
            >
              Keep project
            </Button>
            <Button
              variant="destructive"
              onClick={() => void handleDeleteConfirm()}
            >
              Delete project
            </Button>
          </>
        }
      />
    </div>
  );
}
