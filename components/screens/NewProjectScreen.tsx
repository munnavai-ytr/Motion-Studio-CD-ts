"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Cpu,
  KeyRound,
  Layers,
  Loader2,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Volume2,
  VolumeX,
  Captions,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProviders";
import {
  ReferenceVideoSlot,
  type ReferenceVideoState,
} from "@/components/composer/ReferenceVideoSlot";
import {
  VoiceSlot,
  type VoiceRecordingState,
} from "@/components/composer/VoiceSlot";
import {
  ProjectResultView,
} from "@/components/composer/ProjectResultView";
import { SkillSelector } from "@/components/skills/SkillSelector";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Dialog } from "@/components/ui/Dialog";
import { Textarea } from "@/components/ui/Input";
import { ModelPickerSheet } from "@/components/ui/ModelPickerSheet";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { useToast } from "@/components/ui/Toast";
import {
  getPreferredModelId,
  listStoredGeminiKeys,
  type ApiKeySummary,
} from "@/lib/crypto";
import {
  fetchPublishedOfficialSkillById,
  fetchPublishedTemplateById,
  type TemplateDoc,
} from "@/lib/firestore";
import {
  GeminiExecutionError,
  streamAndValidateScenePlan,
  type PlanningStage,
} from "@/lib/geminiClient";
import {
  clearComposerDraft,
  getMediaBlob,
  getPersonalSkillById,
  getProjectById,
  isQuotaExceededError,
  loadComposerDraft,
  saveComposerDraft,
  saveMediaBlob,
  saveProjectRecord,
  type LocalProjectRecord,
  type ProjectVersionRecord,
} from "@/lib/localDb";
import type { ScenePlanV1 } from "@/lib/scenePlan";
import { createSkillSnapshot, type SkillData } from "@/lib/skills";
import {
  detectExportCapabilities,
  exportScenePlanVideo,
  type ComboKey,
  type DeviceExportCapabilities,
} from "@/lib/videoExporter";
import { cn } from "@/lib/utils";

type ComposerAspect = "9:16" | "1:1" | "16:9" | "4:5";
type ComposerResolution = "720p" | "1080p";
type ComposerFps = 24 | 30 | 60;

const ASPECT_OPTIONS: { value: ComposerAspect; label: string; boxClass: string }[] = [
  { value: "9:16", label: "9:16", boxClass: "w-3 h-5" },
  { value: "1:1", label: "1:1", boxClass: "w-4 h-4" },
  { value: "16:9", label: "16:9", boxClass: "w-6 h-3.5" },
  { value: "4:5", label: "4:5", boxClass: "w-4 h-[19px]" },
];

const DURATION_PRESETS = [15, 30, 60] as const;

function deriveProjectTitle(
  describe: string,
  script: string,
  skill: SkillData | null
): string {
  const firstLine = (describe.trim() || script.trim())
    .split(/\r?\n/)[0]
    ?.trim();
  if (firstLine) {
    return firstLine.length > 56 ? `${firstLine.slice(0, 53)}...` : firstLine;
  }
  return skill ? `${skill.name} Video` : "Untitled Video";
}

function skillFromRecordSnapshot(rec: LocalProjectRecord): SkillData {
  const snap = rec.skillSnapshot;
  return {
    id: snap.skillId,
    name: snap.name,
    description: snap.description,
    version: snap.version,
    tags: [],
    instructions: snap.instructions,
    styleParams: snap.styleParams,
    examplePrompts: [],
    source: snap.source,
  };
}

export default function NewProjectScreen() {
  const { t, setActiveLongTask } = useApp();
  const router = useRouter();
  const { showToast } = useToast();

  // Workspace view mode
  const [viewMode, setViewMode] = React.useState<
    "composer" | "generating" | "result" | "error"
  >("composer");

  // Active project id & persistence metadata
  const [projectId, setProjectId] = React.useState<string | undefined>(undefined);
  const [projectCreatedAt, setProjectCreatedAt] = React.useState<number | undefined>(
    undefined
  );
  const [activeProject, setActiveProject] =
    React.useState<LocalProjectRecord | null>(null);

  // Composer inputs (NEVER wiped when Skill or template changes)
  const [selectedTemplate, setSelectedTemplate] = React.useState<TemplateDoc | null>(
    null
  );
  const [selectedSkill, setSelectedSkill] = React.useState<SkillData | null>(null);
  const [skillUnavailable, setSkillUnavailable] = React.useState(false);

  const [describe, setDescribe] = React.useState("");
  const [script, setScript] = React.useState("");
  const [referenceVideo, setReferenceVideo] =
    React.useState<ReferenceVideoState | null>(null);
  const [voice, setVoice] = React.useState<VoiceRecordingState | null>(null);

  // Video specs
  const [aspectRatio, setAspectRatio] = React.useState<ComposerAspect>("9:16");
  const [durationSeconds, setDurationSeconds] = React.useState<number>(30);
  const [customDurationMode, setCustomDurationMode] = React.useState(false);
  const [customDurationInput, setCustomDurationInput] = React.useState("30");
  const [soundEffectsEnabled, setSoundEffectsEnabled] = React.useState(true);
  const [captionsEnabled, setCaptionsEnabled] = React.useState(true);
  const [resolution, setResolution] = React.useState<ComposerResolution>("1080p");
  const [fps, setFps] = React.useState<ComposerFps>(30);
  const [preferredModelId, setPreferredModelId] = React.useState("auto");
  const [advancedOpen, setAdvancedOpen] = React.useState(false);

  // Capabilities probe
  const [exportCaps, setExportCaps] =
    React.useState<DeviceExportCapabilities | null>(null);

  // Modals / selectors
  const [selectorOpen, setSelectorOpen] = React.useState(false);
  const [modelPickerOpen, setModelPickerOpen] = React.useState(false);
  const [cancelConfirmOpen, setCancelConfirmOpen] = React.useState(false);

  // API key availability
  const [storedKeys, setStoredKeys] = React.useState<ApiKeySummary[]>([]);
  const [keysLoaded, setKeysLoaded] = React.useState(false);

  // Generation & render state
  const [hydrated, setHydrated] = React.useState(false);
  const [submitting, setSubmitting] = React.useState(false);
  const submittingRef = React.useRef(false);
  const abortControllerRef = React.useRef<AbortController | null>(null);

  type GenerationStageId = PlanningStage | "rendering" | "finalizing";
  const [planningStage, setPlanningStage] =
    React.useState<GenerationStageId>("understanding");
  const [sawRepairStage, setSawRepairStage] = React.useState(false);
  const [streamPreview, setStreamPreview] = React.useState("");
  const [renderFramesProgress, setRenderFramesProgress] = React.useState<{
    done: number;
    total: number;
  } | null>(null);

  const [projectTitle, setProjectTitle] = React.useState("");

  const [errorInfo, setErrorInfo] = React.useState<{
    message: string;
    details: string;
    code?: GeminiExecutionError["code"];
  } | null>(null);
  const [showErrorDetails, setShowErrorDetails] = React.useState(false);

  const refreshKeys = React.useCallback(async () => {
    const list = await listStoredGeminiKeys().catch(() => []);
    setStoredKeys(list);
    setKeysLoaded(true);
  }, []);

  React.useEffect(() => {
    let active = true;
    listStoredGeminiKeys()
      .then((list) => {
        if (!active) return;
        setStoredKeys(list);
        setKeysLoaded(true);
      })
      .catch(() => {
        if (active) setKeysLoaded(true);
      });
    void detectExportCapabilities(false).then((caps) => {
      if (!active) return;
      setExportCaps(caps);
    });
    const onFocus = () => {
      void refreshKeys();
    };
    window.addEventListener("focus", onFocus);
    return () => {
      active = false;
      window.removeEventListener("focus", onFocus);
      abortControllerRef.current?.abort();
    };
  }, [refreshKeys]);

  // Hydrate from URL params (`projectId`, `templateId`, `skillId`) or local draft
  React.useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const paramProjectId = params.get("projectId");
    const paramTemplateId = params.get("templateId");
    const paramSkillId = params.get("skillId");
    const paramSkillSource = params.get("skillSource");

    let active = true;

    const hydrate = async () => {
      const savedModel = getPreferredModelId();
      if (!active) return;
      setPreferredModelId(savedModel);

      if (paramProjectId) {
        const rec = await getProjectById(paramProjectId).catch(() => null);
        if (!active) return;
        if (rec) {
          setActiveProject(rec);
          setProjectId(rec.id);
          setProjectCreatedAt(rec.createdAt);
          setProjectTitle(rec.name);
          setDescribe(rec.describe || "");
          setScript(rec.script || "");
          setAspectRatio(rec.aspectRatio || "9:16");
          const dur = rec.durationSeconds || 30;
          setDurationSeconds(dur);
          setCustomDurationInput(String(dur));
          setCustomDurationMode(
            !DURATION_PRESETS.includes(dur as (typeof DURATION_PRESETS)[number])
          );
          setResolution(rec.resolution || "1080p");
          setFps(rec.fps || 30);
          setCaptionsEnabled(rec.captionsEnabled);
          setSoundEffectsEnabled(rec.soundEffectsEnabled);
          if (rec.preferredModelId) setPreferredModelId(rec.preferredModelId);
          if (rec.referenceVideoSummary) {
            setReferenceVideo(rec.referenceVideoSummary);
          }
          if (rec.voiceSummary) {
            const voiceBlob = rec.voiceSummary.voiceBlobId
              ? await getMediaBlob(rec.voiceSummary.voiceBlobId).catch(() => null)
              : null;
            if (!active) return;
            setVoice({
              ...rec.voiceSummary,
              audioBlob: voiceBlob || undefined,
            });
          }

          const snapshotSkill = skillFromRecordSnapshot(rec);
          setSelectedSkill(snapshotSkill);

          if (
            rec.status === "completed" ||
            (rec.versions && rec.versions.length > 0) ||
            rec.scenePlan
          ) {
            setViewMode("result");
          } else if (rec.status === "failed" && rec.lastError) {
            setErrorInfo({
              message: rec.lastError,
              details: rec.lastError,
              code: "failed",
            });
            setViewMode("composer");
          }
          setHydrated(true);
          return;
        }
      }

      // Restore auto-saved local draft or user's Video Defaults from Settings
      const draft = loadComposerDraft();
      let defaultSpecs: {
        aspectRatio?: ComposerAspect;
        durationSeconds?: number;
        resolution?: ComposerResolution;
        fps?: ComposerFps;
        captionsEnabled?: boolean;
        soundEffectsEnabled?: boolean;
      } | null = null;
      try {
        const rawDefs = localStorage.getItem("motion-studio-video-defaults");
        if (rawDefs) defaultSpecs = JSON.parse(rawDefs);
      } catch {
        // Ignore
      }

      if (draft && !paramProjectId) {
        setDescribe(draft.describe || "");
        setScript(draft.script || "");
        if (!paramTemplateId) {
          setAspectRatio(
            draft.aspectRatio || defaultSpecs?.aspectRatio || "9:16"
          );
        }
        const dur = draft.durationSeconds || defaultSpecs?.durationSeconds || 30;
        setDurationSeconds(dur);
        setCustomDurationInput(String(dur));
        setCustomDurationMode(
          !DURATION_PRESETS.includes(dur as (typeof DURATION_PRESETS)[number])
        );
        setResolution(draft.resolution || defaultSpecs?.resolution || "1080p");
        setFps(draft.fps || defaultSpecs?.fps || 30);
        setCaptionsEnabled(
          draft.captionsEnabled ?? defaultSpecs?.captionsEnabled ?? true
        );
        setSoundEffectsEnabled(
          draft.soundEffectsEnabled ?? defaultSpecs?.soundEffectsEnabled ?? true
        );
      } else if (defaultSpecs && !paramProjectId) {
        if (!paramTemplateId && defaultSpecs.aspectRatio) {
          setAspectRatio(defaultSpecs.aspectRatio);
        }
        if (defaultSpecs.durationSeconds) {
          setDurationSeconds(defaultSpecs.durationSeconds);
          setCustomDurationInput(String(defaultSpecs.durationSeconds));
          setCustomDurationMode(
            !DURATION_PRESETS.includes(
              defaultSpecs.durationSeconds as (typeof DURATION_PRESETS)[number]
            )
          );
        }
        if (defaultSpecs.resolution) setResolution(defaultSpecs.resolution);
        if (defaultSpecs.fps) setFps(defaultSpecs.fps);
        if (typeof defaultSpecs.captionsEnabled === "boolean") {
          setCaptionsEnabled(defaultSpecs.captionsEnabled);
        }
        if (typeof defaultSpecs.soundEffectsEnabled === "boolean") {
          setSoundEffectsEnabled(defaultSpecs.soundEffectsEnabled);
        }
      }

      // Load Skill or Template params cleanly without clearing text inputs
      let loadedSkill: SkillData | null = null;

      if (paramTemplateId) {
        const tpl = await fetchPublishedTemplateById(paramTemplateId).catch(
          () => null
        );
        if (!active) return;
        if (tpl && tpl.status === "published") {
          setSelectedTemplate(tpl);
          if (
            tpl.aspectRatio === "9:16" ||
            tpl.aspectRatio === "1:1" ||
            tpl.aspectRatio === "16:9" ||
            tpl.aspectRatio === "4:5"
          ) {
            setAspectRatio(tpl.aspectRatio);
          }
          if (!paramSkillId && tpl.officialSkillId) {
            const sk = await fetchPublishedOfficialSkillById(
              tpl.officialSkillId
            ).catch(() => null);
            if (!active) return;
            if (sk && sk.status === "published") {
              loadedSkill = sk;
            } else {
              setSkillUnavailable(true);
            }
          }
        }
      }

      const targetSkillId = paramSkillId || (!loadedSkill ? draft?.skillId : null);
      const targetSkillSource =
        paramSkillSource || (!paramSkillId ? draft?.skillSource : null);

      if (targetSkillId) {
        const sk =
          targetSkillSource === "personal"
            ? await getPersonalSkillById(targetSkillId).catch(() => null)
            : await fetchPublishedOfficialSkillById(targetSkillId).catch(
                () => null
              );
        if (!active) return;
        if (sk && (sk.source === "personal" || sk.status === "published")) {
          loadedSkill = sk;
        } else if (paramSkillId) {
          setSkillUnavailable(true);
        }
      }

      if (loadedSkill) {
        setSelectedSkill(loadedSkill);
        setSkillUnavailable(false);
      }
      setHydrated(true);
    };

    void hydrate();

    return () => {
      active = false;
    };
  }, []);

  // Auto-save composer draft locally (only when editing an unsaved or active composer)
  React.useEffect(() => {
    if (!hydrated || projectId) return;
    saveComposerDraft({
      templateId: selectedTemplate?.id,
      skillId: selectedSkill?.id,
      skillSource: selectedSkill?.source,
      describe,
      script,
      aspectRatio,
      durationSeconds,
      resolution,
      fps,
      captionsEnabled,
      soundEffectsEnabled,
      updatedAt: Date.now(),
    });
  }, [
    hydrated,
    projectId,
    selectedTemplate?.id,
    selectedSkill?.id,
    selectedSkill?.source,
    describe,
    script,
    aspectRatio,
    durationSeconds,
    resolution,
    fps,
    captionsEnabled,
    soundEffectsEnabled,
  ]);

  const handleSkillChosen = (skill: SkillData) => {
    // Switching Skills NEVER erases describe, script, voice, or reference video
    setSelectedSkill(skill);
    setSkillUnavailable(false);
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      params.set("skillId", skill.id);
      params.set("skillSource", skill.source);
      window.history.replaceState(null, "", `/new?${params.toString()}`);
    }
  };

  const handleResetDraft = () => {
    clearComposerDraft();
    setActiveProject(null);
    setProjectId(undefined);
    setProjectCreatedAt(undefined);
    setSelectedTemplate(null);
    setSelectedSkill(null);
    setSkillUnavailable(false);
    setDescribe("");
    setScript("");
    setReferenceVideo(null);
    setVoice(null);
    setAspectRatio("9:16");
    setDurationSeconds(30);
    setCustomDurationMode(false);
    setCustomDurationInput("30");
    setSoundEffectsEnabled(true);
    setCaptionsEnabled(true);
    setResolution("1080p");
    setFps(30);
    setErrorInfo(null);
    setViewMode("composer");
    if (typeof window !== "undefined") {
      window.history.replaceState(null, "", "/new");
    }
    showToast("Composer draft reset", "info");
  };

  // Readiness checks
  const usableKeys = storedKeys.filter((k) => k.enabled && k.health !== "invalid");
  const hasUsableKey = usableKeys.length > 0;
  const hasContentInput =
    Boolean(describe.trim()) || Boolean(script.trim()) || Boolean(voice);
  const canCreate = Boolean(selectedSkill) && hasUsableKey && hasContentInput;

  const isComboSupported = React.useCallback(
    (res: ComposerResolution, rate: ComposerFps): boolean => {
      if (!exportCaps) return true;
      const key: ComboKey = `${res}_${rate}`;
      return Boolean(exportCaps.matrix[key]?.supported);
    },
    [exportCaps]
  );

  // Effective supported (resolution, fps) derived safely without effect cascades
  const activeKey: ComboKey = `${resolution}_${fps}`;
  const fallbackSupported = React.useMemo<{
    res: ComposerResolution;
    fps: ComposerFps;
  } | null>(() => {
    if (!exportCaps || exportCaps.matrix[activeKey]?.supported) return null;
    if (exportCaps.matrix["720p_30"]?.supported) {
      return { res: "720p", fps: 30 };
    }
    if (exportCaps.matrix["720p_24"]?.supported) {
      return { res: "720p", fps: 24 };
    }
    return null;
  }, [exportCaps, activeKey]);

  React.useEffect(() => {
    if (!fallbackSupported) return;
    const id = window.setTimeout(() => {
      setResolution(fallbackSupported.res);
      setFps(fallbackSupported.fps);
    }, 0);
    return () => window.clearTimeout(id);
  }, [fallbackSupported]);

  const startGeneration = async () => {
    if (submittingRef.current || !selectedSkill) return;
    if (!hasUsableKey) {
      showToast(t.newProject.warnAddKey, "error");
      return;
    }
    if (!hasContentInput) {
      showToast(t.newProject.warnAddContent, "error");
      return;
    }

    submittingRef.current = true;
    setSubmitting(true);

    const controller = new AbortController();
    abortControllerRef.current = controller;

    const computedName = deriveProjectTitle(describe, script, selectedSkill);
    const snapshot = createSkillSnapshot(selectedSkill);

    let voiceBlobId: string | undefined = activeProject?.voiceSummary?.voiceBlobId;
    if (voice?.audioBlob) {
      try {
        const savedVoice = await saveMediaBlob(voice.audioBlob, voiceBlobId);
        voiceBlobId = savedVoice.id;
      } catch (err) {
        if (isQuotaExceededError(err)) {
          showToast(
            "Device storage is full. Clear old videos in Settings > Storage and Tools.",
            "error"
          );
          submittingRef.current = false;
          setSubmitting(false);
          return;
        }
      }
    }

    const baseRecordInput = {
      id: projectId,
      createdAt: projectCreatedAt,
      name: computedName,
      templateId: selectedTemplate?.id,
      templateTitle: selectedTemplate?.title,
      skillSnapshot: snapshot,
      describe: describe.trim(),
      script: script.trim(),
      aspectRatio,
      durationSeconds,
      resolution,
      fps,
      captionsEnabled,
      soundEffectsEnabled,
      preferredModelId,
      referenceVideoSummary: referenceVideo
        ? {
            fileName: referenceVideo.fileName,
            durationSeconds: referenceVideo.durationSeconds,
            styleAnalysis: referenceVideo.styleAnalysis,
            priority: referenceVideo.priority,
          }
        : undefined,
      voiceSummary: voice
        ? {
            fileName: voice.fileName,
            durationSeconds: voice.durationSeconds,
            transcript: voice.transcript,
            voiceBlobId,
          }
        : undefined,
    };

    let activeRecord: LocalProjectRecord;
    try {
      activeRecord = await saveProjectRecord({
        ...baseRecordInput,
        status: "processing",
      });
      setActiveProject(activeRecord);
      setProjectId(activeRecord.id);
      setProjectCreatedAt(activeRecord.createdAt);
      setProjectTitle(activeRecord.name);
      if (typeof window !== "undefined") {
        window.history.replaceState(
          null,
          "",
          `/new?projectId=${encodeURIComponent(activeRecord.id)}`
        );
      }
    } catch {
      submittingRef.current = false;
      setSubmitting(false);
      showToast(t.common.somethingWentWrong, "error");
      return;
    }

    setPlanningStage("understanding");
    setSawRepairStage(false);
    setStreamPreview("");
    setRenderFramesProgress(null);
    setErrorInfo(null);
    setShowErrorDetails(false);
    setViewMode("generating");

    const taskHref = `/new?projectId=${encodeURIComponent(activeRecord.id)}`;
    setActiveLongTask({
      title: computedName,
      stageLabel: t.newProject.stageUnderstanding,
      href: taskHref,
    });

    let builtPlan: ScenePlanV1 | null = null;
    let builtKeyLabel = "";
    let builtModelId = "";
    let builtRepaired = false;

    try {
      const { plan, meta, repaired } = await streamAndValidateScenePlan({
        input: {
          skillSnapshot: snapshot,
          describe: describe.trim(),
          script: script.trim(),
          aspectRatio,
          durationSeconds,
          resolution,
          fps,
          captionsEnabled,
          soundEffectsEnabled,
          referenceStyle: referenceVideo?.styleAnalysis ?? null,
          referencePriority: referenceVideo?.priority ?? "reference",
          voiceTranscript: voice?.transcript ?? null,
          preferredModelId,
        },
        signal: controller.signal,
        onStageChange: (st) => {
          setPlanningStage(st);
          if (st === "repairing") setSawRepairStage(true);
          const stageMsg =
            st === "understanding"
              ? t.newProject.stageUnderstanding
              : st === "planning"
              ? t.newProject.stagePlanning
              : st === "building"
              ? t.newProject.stageBuilding
              : t.newProject.stageRepairing;
          setActiveLongTask({
            title: computedName,
            stageLabel: stageMsg,
            href: taskHref,
          });
        },
        onStreamText: (txt) => {
          setStreamPreview(txt);
        },
      });

      if (controller.signal.aborted) return;

      builtPlan = plan;
      builtKeyLabel = `${meta.usedKeyNickname} (${meta.usedMaskedKey})`;
      builtModelId = meta.usedModelId;
      builtRepaired = repaired;

      // Persist valid Scene Plan before rendering starts so it is never lost on render OOM/cancel
      activeRecord = await saveProjectRecord({
        ...baseRecordInput,
        id: activeRecord.id,
        createdAt: activeRecord.createdAt,
        name: plan.meta.title || computedName,
        scenePlan: plan,
        usedKeyLabel: builtKeyLabel,
        usedModelId: builtModelId,
        repairedOnBuild: repaired,
        lastError: undefined,
        status: "planned",
      });
      setActiveProject(activeRecord);
      setProjectTitle(activeRecord.name);

      // Stage 4: Deterministic On-Device Render + Offline Audio Mix + MP4/WebM Export
      setPlanningStage("rendering");
      setRenderFramesProgress({
        done: 0,
        total: Math.max(1, Math.round(plan.meta.durationSeconds * fps)),
      });
      setActiveLongTask({
        title: activeRecord.name,
        stageLabel: "Rendering frames...",
        percent: 0,
        href: taskHref,
      });

      const exported = await exportScenePlanVideo({
        plan,
        skillSnapshot: snapshot,
        aspectRatio,
        resolution,
        fps,
        captionsEnabled,
        soundEffectsEnabled,
        voiceBlob: voice?.audioBlob ?? null,
        signal: controller.signal,
        onProgress: (framesDone, totalFrames) => {
          setRenderFramesProgress({ done: framesDone, total: totalFrames });
          const pct = Math.min(
            99,
            Math.round((framesDone / Math.max(1, totalFrames)) * 100)
          );
          setActiveLongTask({
            title: activeRecord.name,
            stageLabel: `Rendering frame ${framesDone} / ${totalFrames}`,
            percent: pct,
            href: taskHref,
          });
        },
      });

      if (controller.signal.aborted) return;

      setPlanningStage("finalizing");
      setActiveLongTask({
        title: activeRecord.name,
        stageLabel: "Saving video on this device...",
        percent: 100,
        href: taskHref,
      });

      const savedVideo = await saveMediaBlob(exported.blob);
      const existingVersions = activeRecord.versions || [];
      const nextNum =
        existingVersions.reduce((mx, v) => Math.max(mx, v.versionNumber), 0) +
        1;
      const newVersion: ProjectVersionRecord = {
        id: `v${nextNum}_${Date.now()}`,
        versionNumber: nextNum,
        createdAt: Date.now(),
        summary: plan.meta.summary || "Initial render",
        scenePlan: plan,
        videoBlobId: savedVideo.id,
        videoMimeType: exported.mimeType,
        videoExt: exported.ext,
        videoSizeBytes: exported.blob.size,
        codecUsed: exported.codecUsed,
        fallbackNote: exported.fallbackNote,
        usedKeyLabel: builtKeyLabel,
        usedModelId: builtModelId,
        repairedOnBuild: builtRepaired,
      };

      const completedRecord = await saveProjectRecord({
        ...baseRecordInput,
        id: activeRecord.id,
        createdAt: activeRecord.createdAt,
        name: plan.meta.title || computedName,
        scenePlan: plan,
        versions: [newVersion, ...existingVersions],
        activeVersionId: newVersion.id,
        usedKeyLabel: builtKeyLabel,
        usedModelId: builtModelId,
        repairedOnBuild: builtRepaired,
        lastError: undefined,
        status: "completed",
      });

      clearComposerDraft();
      setActiveProject(completedRecord);
      setViewMode("result");
      void refreshKeys();
    } catch (err) {
      if (
        controller.signal.aborted ||
        (err instanceof GeminiExecutionError && err.code === "aborted") ||
        (err instanceof DOMException && err.name === "AbortError")
      ) {
        await saveProjectRecord({
          ...baseRecordInput,
          id: activeRecord.id,
          createdAt: activeRecord.createdAt,
          scenePlan: builtPlan || activeRecord.scenePlan,
          status: builtPlan ? "planned" : "draft",
        }).catch(() => {});
        setViewMode(builtPlan ? "result" : "composer");
        return;
      }

      const rawMsg =
        err instanceof Error ? err.message : t.common.somethingWentWrong;
      const isQuota = isQuotaExceededError(err);
      const isOom = /memory|allocation|oom|out of memory/i.test(rawMsg);

      const friendlyMsg = isQuota
        ? "Device storage is full, so the rendered video could not be saved. Free space in Settings > Storage and Tools and recover from your saved Scene Plan."
        : isOom
        ? "Your device ran out of memory while encoding this video. Try lowering Resolution to 720p or 30 FPS — your Scene Plan is safely saved."
        : err instanceof GeminiExecutionError
        ? err.message
        : builtPlan
        ? `The rendering process stopped unexpectedly: ${rawMsg}`
        : rawMsg;

      const ge =
        err instanceof GeminiExecutionError
          ? err
          : new GeminiExecutionError(
              friendlyMsg,
              "failed",
              err instanceof Error ? err.stack || err.message : String(err)
            );

      const savedFailed = await saveProjectRecord({
        ...baseRecordInput,
        id: activeRecord.id,
        createdAt: activeRecord.createdAt,
        scenePlan: builtPlan || activeRecord.scenePlan,
        lastError: ge.message,
        status: builtPlan ? "planned" : "failed",
      }).catch(() => activeRecord);

      setActiveProject(savedFailed);
      setErrorInfo({
        message: friendlyMsg,
        details: ge.details,
        code: ge.code,
      });
      setViewMode("error");
      void refreshKeys();
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
      setActiveLongTask(null);
    }
  };

  const handleConfirmCancelGeneration = () => {
    setCancelConfirmOpen(false);
    abortControllerRef.current?.abort();
  };

  // ---------------------------------------------------------------------------
  // View 1: Generating Scene Plan & Rendering Video On-Device
  // ---------------------------------------------------------------------------
  if (viewMode === "generating") {
    const stages: { id: GenerationStageId; label: string }[] = [
      { id: "understanding", label: t.newProject.stageUnderstanding },
      { id: "planning", label: t.newProject.stagePlanning },
      { id: "building", label: t.newProject.stageBuilding },
      ...(sawRepairStage || planningStage === "repairing"
        ? [
            {
              id: "repairing" as GenerationStageId,
              label: t.newProject.stageRepairing,
            },
          ]
        : []),
      { id: "rendering", label: "Rendering video on this device..." },
      { id: "finalizing", label: "Finishing the final details..." },
    ];

    const activeIdx = stages.findIndex((s) => s.id === planningStage);
    const framePct = renderFramesProgress
      ? Math.min(
          100,
          Math.round(
            (renderFramesProgress.done /
              Math.max(1, renderFramesProgress.total)) *
              100
          )
        )
      : null;

    return (
      <div className="max-w-[780px] mx-auto flex flex-col gap-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-[22px] font-semibold leading-[1.35] truncate bn-safe">
              {projectTitle || deriveProjectTitle(describe, script, selectedSkill)}
            </h2>
            <p className="text-[13px] text-[var(--text-secondary)]">
              {selectedSkill?.name} · {aspectRatio} · {durationSeconds}s ·{" "}
              {resolution}
            </p>
          </div>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setCancelConfirmOpen(true)}
            className="w-full sm:w-auto shrink-0"
          >
            {t.newProject.cancelGeneration}
          </Button>
        </div>

        <Card padding="lg" className="flex flex-col gap-5">
          <div className="flex flex-col gap-3">
            {stages.map((st, idx) => {
              const isDone = idx < activeIdx;
              const isCurrent = idx === activeIdx;
              return (
                <div key={st.id} className="flex items-center gap-3">
                  {isDone ? (
                    <CheckCircle2
                      className="h-5 w-5 text-[var(--status-success)] shrink-0"
                      strokeWidth={2}
                    />
                  ) : isCurrent ? (
                    <Loader2
                      className="h-5 w-5 animate-spin text-[var(--accent)] shrink-0"
                      strokeWidth={2}
                    />
                  ) : (
                    <span className="w-5 h-5 rounded-full border border-[var(--border-subtle)] shrink-0" />
                  )}
                  <span
                    className={cn(
                      "text-[15px]",
                      isCurrent
                        ? "font-semibold text-[var(--text-primary)]"
                        : isDone
                        ? "text-[var(--text-secondary)]"
                        : "text-[var(--text-secondary)]/65"
                    )}
                  >
                    {st.label}
                  </span>
                </div>
              );
            })}
          </div>

          {planningStage === "rendering" && renderFramesProgress && (
            <div className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-raised)] p-4 flex flex-col gap-2">
              <div className="flex items-center justify-between text-[13px]">
                <span className="font-semibold">
                  Hardware-first on-device encoding
                </span>
                <span className="font-mono tabular-nums text-[var(--text-secondary)]">
                  {renderFramesProgress.done} / {renderFramesProgress.total}{" "}
                  frames ({framePct}%)
                </span>
              </div>
              <div className="h-2 rounded-full bg-[var(--bg-surface)] overflow-hidden border border-[var(--border-subtle)]">
                <div
                  className="h-full bg-[var(--accent)] transition-[width] duration-100"
                  style={{ width: `${framePct}%` }}
                />
              </div>
              {exportCaps?.webmFallbackOnly && (
                <p className="text-[12px] text-[var(--text-secondary)]">
                  H.264 MP4 is unavailable on this browser; automatically encoding in WebM.
                </p>
              )}
            </div>
          )}

          {planningStage !== "rendering" && planningStage !== "finalizing" && (
            <div className="flex flex-col gap-1.5">
              <span className="text-[12px] font-medium text-[var(--text-secondary)]">
                Live Gemini response stream
              </span>
              <pre className="rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-raised)] p-3.5 text-[12px] font-mono leading-[1.55] text-[var(--text-secondary)] max-h-[200px] overflow-y-auto whitespace-pre-wrap break-words bn-safe">
                {streamPreview
                  ? streamPreview
                  : "Waiting for first token from your Gemini key..."}
              </pre>
            </div>
          )}
        </Card>

        <Dialog
          open={cancelConfirmOpen}
          onClose={() => setCancelConfirmOpen(false)}
          title={t.newProject.cancelConfirmTitle}
          description={t.newProject.cancelConfirmDesc}
          footer={
            <>
              <Button
                variant="secondary"
                onClick={() => setCancelConfirmOpen(false)}
              >
                {t.newProject.keepGenerating}
              </Button>
              <Button
                variant="destructive"
                onClick={handleConfirmCancelGeneration}
              >
                {t.newProject.confirmCancelGeneration}
              </Button>
            </>
          }
        />
      </div>
    );
  }

  // ---------------------------------------------------------------------------
  // View 2: Error View
  // ---------------------------------------------------------------------------
  if (viewMode === "error" && errorInfo) {
    const showKeyShortcut =
      errorInfo.code === "no_keys" ||
      errorInfo.code === "all_invalid" ||
      errorInfo.code === "all_rate_limited";

    return (
      <div className="max-w-[720px] mx-auto flex flex-col gap-5">
        <Card padding="lg" className="flex flex-col gap-4">
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-[10px] bg-[var(--status-error-bg)] flex items-center justify-center shrink-0">
              <AlertCircle
                className="h-5 w-5 text-[var(--status-error)]"
                strokeWidth={1.75}
              />
            </div>
            <div className="min-w-0 flex flex-col gap-1">
              <h2 className="text-[20px] font-semibold leading-[1.35]">
                {t.newProject.errorHeading}
              </h2>
              <p className="text-[14px] leading-[1.6] text-[var(--text-secondary)]">
                {errorInfo.message}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2.5 pt-2">
            <Button
              variant="primary"
              size="sm"
              onClick={() => void startGeneration()}
              icon={<RefreshCw className="h-4 w-4" strokeWidth={1.75} />}
            >
              {t.common.retry}
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setViewMode("composer")}
            >
              {t.newProject.backToEditor}
            </Button>
            {activeProject?.scenePlan && (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setViewMode("result")}
              >
                Open saved Scene Plan
              </Button>
            )}
            {showKeyShortcut && (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => router.push("/settings?section=apiKeys")}
                icon={<KeyRound className="h-4 w-4" strokeWidth={1.75} />}
              >
                {t.newProject.openKeySettings}
              </Button>
            )}
          </div>

          {errorInfo.details && (
            <div className="pt-2 border-t border-[var(--border-subtle)] flex flex-col gap-2">
              <button
                type="button"
                onClick={() => setShowErrorDetails((v) => !v)}
                className="focus-ring self-start inline-flex items-center gap-1.5 text-[13px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                <span>{t.newProject.viewErrorDetails}</span>
                {showErrorDetails ? (
                  <ChevronUp className="h-4 w-4" strokeWidth={1.75} />
                ) : (
                  <ChevronDown className="h-4 w-4" strokeWidth={1.75} />
                )}
              </button>
              {showErrorDetails && (
                <pre className="rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-raised)] p-3 text-[12px] font-mono whitespace-pre-wrap break-words text-[var(--text-secondary)]">
                  {errorInfo.details}
                </pre>
              )}
            </div>
          )}
        </Card>
      </div>
    );
  }

  // ---------------------------------------------------------------------------
  // View 3: Finished Video Result & Version History Screen
  // ---------------------------------------------------------------------------
  if (viewMode === "result" && activeProject) {
    return (
      <ProjectResultView
        project={activeProject}
        onProjectChange={(updated) => setActiveProject(updated)}
        onBackToEditor={() => setViewMode("composer")}
      />
    );
  }

  // ---------------------------------------------------------------------------
  // View 4: Main New Project Composer
  // ---------------------------------------------------------------------------
  const hasAnyDraftContent =
    Boolean(selectedSkill) ||
    Boolean(describe.trim()) ||
    Boolean(script.trim()) ||
    Boolean(referenceVideo) ||
    Boolean(voice);

  return (
    <div className="max-w-[860px] mx-auto flex flex-col gap-6 pb-24 sm:pb-8">
      {/* Zone A — Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h2 className="text-[24px] sm:text-[26px] font-semibold leading-[1.35] tracking-tight text-balance">
            {t.newProject.title}
          </h2>
          <p className="text-[14px] leading-[1.6] text-[var(--text-secondary)]">
            {t.newProject.subtitle}
          </p>
        </div>

        {hasAnyDraftContent && (
          <Button
            variant="tertiary"
            size="sm"
            onClick={handleResetDraft}
            icon={<RotateCcw className="h-4 w-4" strokeWidth={1.75} />}
            className="self-start sm:self-auto"
          >
            {t.newProject.clearDraft}
          </Button>
        )}
      </div>

      {/* Zone B — Skill Selector First (Mandatory) */}
      <Card padding="md" className="flex flex-col gap-3">
        {selectedTemplate && (
          <div className="flex items-center gap-3 pb-3 border-b border-[var(--border-subtle)]">
            <div className="w-10 h-10 rounded-[9px] bg-[var(--bg-raised)] border border-[var(--border-subtle)] flex items-center justify-center shrink-0">
              <Layers className="h-[18px] w-[18px] text-[var(--text-secondary)]" strokeWidth={1.75} />
            </div>
            <div className="min-w-0">
              <p className="text-[12px] text-[var(--text-secondary)]">
                {t.newProject.preselectedTemplate}
              </p>
              <p className="text-[14px] font-semibold truncate">
                {selectedTemplate.title} · {selectedTemplate.aspectRatio}
              </p>
            </div>
          </div>
        )}

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-10 h-10 rounded-[9px] bg-[var(--accent-tint)] border border-[var(--accent)]/30 flex items-center justify-center shrink-0">
              <Sparkles className="h-[18px] w-[18px] text-[var(--accent)]" strokeWidth={1.75} />
            </div>
            <div className="min-w-0">
              <p className="text-[12px] text-[var(--text-secondary)]">
                {t.newProject.preselectedSkill}
              </p>
              {selectedSkill ? (
                <div className="flex flex-col">
                  <p className="text-[15px] font-semibold truncate">
                    {selectedSkill.name} · v{selectedSkill.version}
                  </p>
                  <p className="text-[12px] text-[var(--text-secondary)] line-clamp-1">
                    {selectedSkill.description}
                  </p>
                </div>
              ) : skillUnavailable ? (
                <p className="flex items-center gap-1.5 text-[13px] text-[var(--status-error)]">
                  <AlertCircle className="h-4 w-4 shrink-0" strokeWidth={1.75} />
                  <span>This Skill is currently unavailable. Choose another Skill.</span>
                </p>
              ) : (
                <p className="text-[14px] text-[var(--text-secondary)]">
                  No Skill selected yet — required first step
                </p>
              )}
            </div>
          </div>

          <Button
            variant={selectedSkill ? "secondary" : "primary"}
            size="sm"
            disabled={submitting}
            onClick={() => setSelectorOpen(true)}
            className="w-full sm:w-auto shrink-0"
          >
            {selectedSkill
              ? t.newProject.changeSkill
              : t.newProject.chooseSkill}
          </Button>
        </div>
      </Card>

      {/* Zone C — Stacked Describe (Optional) & Script Inputs */}
      <Card padding="md" className="flex flex-col gap-4">
        <Textarea
          label={t.newProject.describeLabel}
          placeholder={t.newProject.describePlaceholder}
          helperText={t.newProject.describeHelper}
          value={describe}
          disabled={submitting}
          onChange={(e) => setDescribe(e.target.value)}
          className="min-h-[86px] bn-safe"
        />

        <Textarea
          label={t.newProject.scriptLabel}
          badgeText={`${t.newProject.scriptBadge} · ${Array.from(script).length} chars`}
          placeholder={t.newProject.scriptPlaceholder}
          helperText={t.newProject.scriptHelper}
          value={script}
          disabled={submitting}
          onChange={(e) => setScript(e.target.value)}
          className="min-h-[144px] bn-safe"
        />
      </Card>

      {/* Zone D — Reference Video & Voice Slots (On-device) */}
      <div className="flex flex-col gap-4">
        <ReferenceVideoSlot
          value={referenceVideo}
          selectedSkill={selectedSkill}
          preferredModelId={preferredModelId}
          disabled={submitting}
          onChange={setReferenceVideo}
        />

        <VoiceSlot
          value={voice}
          selectedVideoDuration={durationSeconds}
          preferredModelId={preferredModelId}
          disabled={submitting}
          onChange={setVoice}
          onMatchVideoDuration={(sec) => {
            const clamped = Math.max(5, Math.min(180, sec));
            setDurationSeconds(clamped);
            setCustomDurationInput(String(clamped));
            setCustomDurationMode(
              !DURATION_PRESETS.includes(
                clamped as (typeof DURATION_PRESETS)[number]
              )
            );
            showToast(`Duration matched to ${clamped}s`, "success");
          }}
        />
      </div>

      {/* Zone E — Video Settings */}
      <Card padding="md" className="flex flex-col gap-5">
        <h3 className="text-[16px] font-semibold text-[var(--text-primary)]">
          {t.newProject.optionsTitle}
        </h3>

        {/* Aspect Ratio */}
        <div className="flex flex-col gap-2">
          <span className="text-[13px] font-semibold text-[var(--text-secondary)]">
            {t.newProject.aspectRatioLabel}
          </span>
          <div className="grid grid-cols-4 gap-2">
            {ASPECT_OPTIONS.map((opt) => {
              const active = aspectRatio === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  disabled={submitting}
                  aria-pressed={active}
                  onClick={() => setAspectRatio(opt.value)}
                  className={cn(
                    "focus-ring min-h-[68px] rounded-[10px] border p-2 flex flex-col items-center justify-center gap-1.5 transition-colors duration-120",
                    active
                      ? "border-[var(--accent)] bg-[var(--accent-tint)] text-[var(--text-primary)]"
                      : "border-[var(--border-subtle)] bg-[var(--bg-raised)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  )}
                >
                  <span
                    className={cn(
                      "rounded-[3px] border-2",
                      opt.boxClass,
                      active
                        ? "border-[var(--accent)]"
                        : "border-[var(--text-secondary)]"
                    )}
                  />
                  <span className="text-[12px] font-semibold tabular-nums">
                    {opt.label}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Duration */}
        <div className="flex flex-col gap-2">
          <span className="text-[13px] font-semibold text-[var(--text-secondary)]">
            {t.newProject.durationLabel}
          </span>
          <div className="flex flex-wrap items-center gap-2">
            {DURATION_PRESETS.map((sec) => {
              const active = !customDurationMode && durationSeconds === sec;
              return (
                <button
                  key={sec}
                  type="button"
                  disabled={submitting}
                  aria-pressed={active}
                  onClick={() => {
                    setCustomDurationMode(false);
                    setDurationSeconds(sec);
                    setCustomDurationInput(String(sec));
                  }}
                  className={cn(
                    "focus-ring min-h-[44px] px-4 rounded-[10px] border text-[13px] font-semibold tabular-nums transition-colors duration-120",
                    active
                      ? "border-[var(--accent)] bg-[var(--accent-tint)] text-[var(--text-primary)]"
                      : "border-[var(--border-subtle)] bg-[var(--bg-raised)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  )}
                >
                  {sec}s
                </button>
              );
            })}
            <button
              type="button"
              disabled={submitting}
              aria-pressed={customDurationMode}
              onClick={() => setCustomDurationMode(true)}
              className={cn(
                "focus-ring min-h-[44px] px-4 rounded-[10px] border text-[13px] font-semibold transition-colors duration-120",
                customDurationMode
                  ? "border-[var(--accent)] bg-[var(--accent-tint)] text-[var(--text-primary)]"
                  : "border-[var(--border-subtle)] bg-[var(--bg-raised)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              )}
            >
              Custom
            </button>

            {customDurationMode && (
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min={5}
                  max={180}
                  value={customDurationInput}
                  aria-label={t.newProject.customDurationLabel}
                  onChange={(e) => {
                    const val = e.target.value;
                    setCustomDurationInput(val);
                    const n = Number(val);
                    if (Number.isFinite(n) && n >= 5 && n <= 180) {
                      setDurationSeconds(Math.round(n));
                    }
                  }}
                  className="w-24 min-h-[44px] px-3 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[14px] tabular-nums focus:outline-none focus:border-[var(--accent)]"
                />
                <span className="text-[13px] text-[var(--text-secondary)]">
                  sec (5–180)
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Sound Effects & Captions */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            type="button"
            disabled={submitting}
            aria-pressed={soundEffectsEnabled}
            onClick={() => setSoundEffectsEnabled((v) => !v)}
            className={cn(
              "focus-ring min-h-[52px] rounded-[10px] border px-3.5 py-2.5 flex items-center justify-between gap-3 text-left transition-colors duration-120",
              soundEffectsEnabled
                ? "border-[var(--accent)] bg-[var(--accent-tint)]"
                : "border-[var(--border-subtle)] bg-[var(--bg-raised)]"
            )}
          >
            <span className="flex items-center gap-2.5 text-[14px] font-semibold">
              {soundEffectsEnabled ? (
                <Volume2 className="h-4 w-4 text-[var(--accent)]" strokeWidth={1.75} />
              ) : (
                <VolumeX
                  className="h-4 w-4 text-[var(--text-secondary)]"
                  strokeWidth={1.75}
                />
              )}
              <span>{t.newProject.soundEffectsLabel}</span>
            </span>
            <span className="text-[12px] font-semibold text-[var(--text-secondary)]">
              {soundEffectsEnabled ? "On" : "Off"}
            </span>
          </button>

          <button
            type="button"
            disabled={submitting}
            aria-pressed={captionsEnabled}
            onClick={() => setCaptionsEnabled((v) => !v)}
            className={cn(
              "focus-ring min-h-[52px] rounded-[10px] border px-3.5 py-2.5 flex items-center justify-between gap-3 text-left transition-colors duration-120",
              captionsEnabled
                ? "border-[var(--accent)] bg-[var(--accent-tint)]"
                : "border-[var(--border-subtle)] bg-[var(--bg-raised)]"
            )}
          >
            <span className="flex items-center gap-2.5 text-[14px] font-semibold">
              <Captions
                className={cn(
                  "h-4 w-4",
                  captionsEnabled
                    ? "text-[var(--accent)]"
                    : "text-[var(--text-secondary)]"
                )}
                strokeWidth={1.75}
              />
              <span>{t.newProject.captionsLabel}</span>
            </span>
            <span className="text-[12px] font-semibold text-[var(--text-secondary)]">
              {captionsEnabled ? "On" : "Off"}
            </span>
          </button>
        </div>
      </Card>

      {/* Zone F — Collapsible Advanced Settings */}
      <Card padding="md" className="flex flex-col gap-4">
        <button
          type="button"
          onClick={() => setAdvancedOpen((v) => !v)}
          className="focus-ring w-full flex items-center justify-between gap-3 min-h-[38px] text-left rounded-[8px]"
        >
          <span className="flex items-center gap-2 text-[14px] font-semibold text-[var(--text-primary)]">
            <SlidersHorizontal
              className="h-4 w-4 text-[var(--text-secondary)]"
              strokeWidth={1.75}
            />
            <span>{t.newProject.advancedSettings}</span>
            <span className="font-normal text-[12px] text-[var(--text-secondary)]">
              · {resolution} · {fps} FPS ·{" "}
              {preferredModelId === "auto" ? "Auto" : preferredModelId}
            </span>
          </span>
          {advancedOpen ? (
            <ChevronUp className="h-4 w-4 text-[var(--text-secondary)]" strokeWidth={1.75} />
          ) : (
            <ChevronDown className="h-4 w-4 text-[var(--text-secondary)]" strokeWidth={1.75} />
          )}
        </button>

        {advancedOpen && (
          <div className="flex flex-col gap-4 pt-3 border-t border-[var(--border-subtle)]">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="flex flex-col gap-1.5">
                <span className="text-[13px] font-semibold text-[var(--text-secondary)]">
                  {t.newProject.resolutionLabel}
                </span>
                <SegmentedControl
                  ariaLabel={t.newProject.resolutionLabel}
                  fullWidth
                  value={resolution}
                  onChange={setResolution}
                  options={[
                    {
                      value: "720p",
                      label: "720p",
                      disabled: !isComboSupported("720p", fps),
                      title: exportCaps?.matrix[`720p_${fps}` as ComboKey]?.reason,
                    },
                    {
                      value: "1080p",
                      label: "1080p",
                      disabled: !isComboSupported("1080p", fps),
                      title: exportCaps?.matrix[`1080p_${fps}` as ComboKey]?.reason,
                    },
                  ]}
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <span className="text-[13px] font-semibold text-[var(--text-secondary)]">
                  {t.newProject.fpsLabel}
                </span>
                <SegmentedControl
                  ariaLabel={t.newProject.fpsLabel}
                  fullWidth
                  value={String(fps) as "24" | "30" | "60"}
                  onChange={(v) => setFps(Number(v) as ComposerFps)}
                  options={[
                    {
                      value: "24",
                      label: "24 FPS",
                      disabled: !isComboSupported(resolution, 24),
                      title: exportCaps?.matrix[`${resolution}_24` as ComboKey]?.reason,
                    },
                    {
                      value: "30",
                      label: "30 FPS",
                      disabled: !isComboSupported(resolution, 30),
                      title: exportCaps?.matrix[`${resolution}_30` as ComboKey]?.reason,
                    },
                    {
                      value: "60",
                      label: "60 FPS",
                      disabled: !isComboSupported(resolution, 60),
                      title: exportCaps?.matrix[`${resolution}_60` as ComboKey]?.reason,
                    },
                  ]}
                />
              </div>
            </div>

            {exportCaps && (
              <p className="text-[12px] leading-[1.55] text-[var(--text-secondary)]">
                {exportCaps.matrix[`${resolution}_${fps}` as ComboKey]?.reason ||
                  exportCaps.summaryMessage}
              </p>
            )}

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-raised)] px-3.5 py-3">
              <div className="flex items-start gap-2.5 min-w-0">
                <Cpu className="h-4 w-4 text-[var(--accent)] shrink-0 mt-0.5" strokeWidth={1.75} />
                <div className="min-w-0">
                  <p className="text-[13px] font-semibold">
                    {t.newProject.modelLabel}
                  </p>
                  <p className="text-[12px] font-mono text-[var(--text-secondary)] truncate">
                    {preferredModelId === "auto"
                      ? t.newProject.autoModelLabel
                      : preferredModelId}
                  </p>
                </div>
              </div>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setModelPickerOpen(true)}
                className="w-full sm:w-auto shrink-0"
              >
                {t.newProject.changeModel}
              </Button>
            </div>
          </div>
        )}
      </Card>

      {/* Zone G — Readiness Summary + Single 52px Create Video CTA */}
      <Card padding="md" className="flex flex-col gap-4">
        <div className="flex flex-col gap-1">
          <h3 className="text-[14px] font-semibold text-[var(--text-primary)]">
            {t.newProject.readinessTitle}
          </h3>
          <p className="text-[13px] leading-[1.6] text-[var(--text-secondary)] tabular-nums">
            {[
              selectedSkill ? `${selectedSkill.name} v${selectedSkill.version}` : "No Skill selected",
              aspectRatio,
              `${durationSeconds}s`,
              `${resolution} · ${fps} FPS`,
              captionsEnabled ? "Captions on" : "Captions off",
              referenceVideo ? "Reference style attached" : null,
              voice ? `Voice ${voice.durationSeconds.toFixed(1)}s` : null,
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
        </div>

        {/* Concise inline readiness warnings */}
        {(!selectedSkill || (keysLoaded && !hasUsableKey) || !hasContentInput) && (
          <div className="flex flex-col gap-2">
            {!selectedSkill && (
              <p className="flex items-center gap-2 text-[13px] text-[var(--status-warning)]">
                <AlertCircle className="h-4 w-4 shrink-0" strokeWidth={1.75} />
                <span>{t.newProject.warnSelectSkill}</span>
              </p>
            )}
            {keysLoaded && !hasUsableKey && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-[var(--status-warning)]/40 bg-[var(--status-warning)]/10 px-3 py-2.5">
                <p className="flex items-center gap-2 text-[13px] text-[var(--text-primary)]">
                  <KeyRound className="h-4 w-4 text-[var(--status-warning)] shrink-0" strokeWidth={1.75} />
                  <span>{t.newProject.warnAddKey}</span>
                </p>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => router.push("/settings?section=apiKeys")}
                >
                  {t.newProject.openKeySettings}
                </Button>
              </div>
            )}
            {!hasContentInput && (
              <p className="flex items-center gap-2 text-[13px] text-[var(--text-secondary)]">
                <AlertCircle className="h-4 w-4 shrink-0" strokeWidth={1.75} />
                <span>{t.newProject.warnAddContent}</span>
              </p>
            )}
          </div>
        )}

        <Button
          variant="primary"
          fullWidth
          disabled={!canCreate || submitting}
          loading={submitting}
          onClick={() => void startGeneration()}
          className="min-h-[52px] text-[15px]"
        >
          {submitting ? t.newProject.creatingButton : t.newProject.createVideoButton}
        </Button>

        <p className="flex items-start gap-2 text-[12px] leading-[1.55] text-[var(--text-secondary)]">
          <ShieldCheck className="h-4 w-4 shrink-0 mt-0.5" strokeWidth={1.75} />
          <span>{t.newProject.onDeviceNote}</span>
        </p>
      </Card>

      <SkillSelector
        open={selectorOpen}
        selectedSkillId={selectedSkill?.id}
        onClose={() => setSelectorOpen(false)}
        onSelectSkill={handleSkillChosen}
      />

      <ModelPickerSheet
        open={modelPickerOpen}
        selectedModelId={preferredModelId}
        onClose={() => setModelPickerOpen(false)}
        onSelectModel={(id) => {
          setPreferredModelId(id);
        }}
      />
    </div>
  );
}
