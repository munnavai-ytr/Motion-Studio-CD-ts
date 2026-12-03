"use client";

import { GoogleGenAI, ThinkingLevel, type GenerateContentResponse } from "@google/genai";
import {
  clearModelCooldown,
  decryptStoredGeminiKey,
  getModelCooldown,
  listStoredGeminiKeys,
  saveEncryptedGeminiKey,
  setModelCooldown,
  updateStoredGeminiKeyMeta,
  type ApiKeySummary,
  type DiscoveredModelInfo,
} from "./crypto";
import {
  ALLOWED_ANIMATIONS,
  ALLOWED_SOUND_EFFECTS,
  REFERENCE_STYLE_RESPONSE_SCHEMA,
  SCENE_PLAN_RESPONSE_SCHEMA,
  SCENE_PLAN_SCHEMA_VERSION,
  VOICE_TRANSCRIPT_RESPONSE_SCHEMA,
  validateReferenceStyleAnalysis,
  validateScenePlanV1,
  type ReferenceStyleAnalysis,
  type ScenePlanV1,
  type VoiceTranscriptResult,
} from "./scenePlan";
import type { SkillSnapshot } from "./skills";

export interface ClassifiedGeminiError {
  kind: "invalid_key" | "rate_limit" | "transient" | "other";
  retryAfterMs?: number;
  message: string;
}

export interface ExecutionMetadata {
  usedKeyId: string;
  usedKeyNickname: string;
  usedMaskedKey: string;
  usedModelId: string;
  attempts: number;
}

export class GeminiExecutionError extends Error {
  details: string;
  code: "no_keys" | "all_invalid" | "all_rate_limited" | "aborted" | "failed";
  retryAfterMs?: number;

  constructor(
    message: string,
    code: GeminiExecutionError["code"],
    details = "",
    retryAfterMs?: number
  ) {
    super(message);
    this.name = "GeminiExecutionError";
    this.code = code;
    this.details = details || message;
    this.retryAfterMs = retryAfterMs;
  }
}

export function stripModelPrefix(name: string): string {
  return name.startsWith("models/") ? name.slice(7) : name;
}

function parseRetryAfterMs(rawText: string): number {
  const secMatch = rawText.match(/retry(?:\s+in|\s+after)?\s*[:=]?\s*(\d+(?:\.\d+)?)\s*s/i);
  if (secMatch) {
    const secs = Number(secMatch[1]);
    if (Number.isFinite(secs) && secs > 0) {
      return Math.min(Math.max(Math.ceil(secs * 1000), 5000), 15 * 60 * 1000);
    }
  }
  return 60 * 1000;
}

export function classifyGeminiError(err: unknown): ClassifiedGeminiError {
  const msg =
    err instanceof Error
      ? err.message
      : typeof err === "string"
      ? err
      : JSON.stringify(err || "Unknown error");

  const status =
    typeof err === "object" && err !== null && "status" in err
      ? Number((err as { status?: unknown }).status)
      : undefined;

  const lower = msg.toLowerCase();

  if (
    status === 401 ||
    lower.includes("api_key_invalid") ||
    lower.includes("api key not valid") ||
    lower.includes("invalid api key") ||
    lower.includes("api key expired") ||
    (status === 403 &&
      (lower.includes("unauthenticated") ||
        lower.includes("api key") ||
        lower.includes("permission_denied")))
  ) {
    return {
      kind: "invalid_key",
      message: "Invalid or unauthorized API key rejected by Google.",
    };
  }

  if (
    status === 429 ||
    lower.includes("resource_exhausted") ||
    lower.includes("rate limit") ||
    lower.includes("quota") ||
    lower.includes("429")
  ) {
    return {
      kind: "rate_limit",
      retryAfterMs: parseRetryAfterMs(msg),
      message: "Usage limit reached for this model on this key.",
    };
  }

  if (
    status === 500 ||
    status === 502 ||
    status === 503 ||
    status === 504 ||
    lower.includes("unavailable") ||
    lower.includes("overloaded") ||
    lower.includes("timeout") ||
    lower.includes("failed to fetch") ||
    lower.includes("network")
  ) {
    return {
      kind: "transient",
      message: "Service temporarily unavailable.",
    };
  }

  return {
    kind: "other",
    message: msg,
  };
}

function isUsableGenerateContentModel(m: DiscoveredModelInfo): boolean {
  const id = m.id.toLowerCase();
  // Exclude non-planning media/embedding/tts models
  if (
    id.includes("embedding") ||
    id.includes("imagen") ||
    id.includes("veo") ||
    id.includes("lyria") ||
    id.includes("-tts") ||
    id.includes("-image") ||
    id.includes("aqa") ||
    id.includes("bisection") ||
    id.includes("decision") ||
    id.includes("transcribe")
  ) {
    return false;
  }
  if (m.supportedActions.length > 0) {
    return m.supportedActions.includes("generateContent");
  }
  return id.includes("gemini");
}

function scoreDiscoveredModel(
  model: DiscoveredModelInfo,
  task: "planning" | "multimodal"
): number {
  const id = model.id.toLowerCase();
  let score = 0;

  // Prefer newer Gemini versions dynamically from returned model IDs
  const verMatch = id.match(/gemini-(\d+(?:\.\d+)?)/);
  if (verMatch) {
    score += Number(verMatch[1]) * 100;
  }

  // Tier balancing
  if (id.includes("hydrogen") || id.includes("flash")) score += 45;
  if (id.includes("neon") || id.includes("pro")) {
    score += task === "planning" ? 40 : 32;
  }
  if (id.includes("lite")) score -= 12;
  if (id.includes("exp") || id.includes("experimental")) score -= 18;
  if (id.includes("live")) score -= 40;

  // Higher output token limit gives slightly higher suitability for structured JSON
  if (model.outputTokenLimit && model.outputTokenLimit >= 8192) score += 10;

  return score;
}

function supportsThinkingLevelParam(modelId: string): boolean {
  const lower = modelId.toLowerCase();
  return lower.startsWith("gemini-3") || lower.startsWith("gemini-4");
}

function isThinkingModelCapable(modelId: string): boolean {
  const lower = modelId.toLowerCase();
  return (
    (lower.includes("gemini-4-hydrogen") ||
      lower.includes("gemini-4-neon") ||
      lower.includes("gemini-4-argon") ||
      lower.includes("gemini-4-carbon") ||
      lower.startsWith("gemini-3")) &&
    !lower.includes("lite")
  );
}

/**
 * Calls free models.list() with user's key to verify validity and discover models.
 * Retries transient errors cleanly with exponential backoff; marks invalid only if Google rejects key.
 */
export async function verifyRawGeminiKey(rawKey: string): Promise<{
  health: "connected" | "invalid" | "unavailable";
  healthDetail: string;
  models: DiscoveredModelInfo[];
}> {
  const ai = new GoogleGenAI({ apiKey: rawKey.trim() });

  let lastErr: ClassifiedGeminiError | null = null;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      const pager = await ai.models.list({
        config: { pageSize: 100, queryBase: true },
      });

      const discovered: DiscoveredModelInfo[] = [];
      for (const m of pager.page || []) {
        if (!m.name) continue;
        const id = stripModelPrefix(m.name);
        discovered.push({
          id,
          displayName: m.displayName || id,
          description: m.description || "",
          supportedActions: m.supportedActions || [],
          inputTokenLimit: m.inputTokenLimit,
          outputTokenLimit: m.outputTokenLimit,
        });
      }

      const usable = discovered.filter(isUsableGenerateContentModel);
      return {
        health: "connected",
        healthDetail: `Connected · ${usable.length} models ready`,
        models: usable.length > 0 ? usable : discovered,
      };
    } catch (err) {
      const classified = classifyGeminiError(err);
      lastErr = classified;
      if (classified.kind === "invalid_key") {
        return {
          health: "invalid",
          healthDetail: classified.message,
          models: [],
        };
      }
      if (attempt < 2) {
        await new Promise((r) => setTimeout(r, 500 * Math.pow(2, attempt)));
      }
    }
  }

  return {
    health: "unavailable",
    healthDetail: lastErr?.message || "Service temporarily unavailable.",
    models: [],
  };
}

export async function verifyStoredKeyInBackground(
  keyId: string
): Promise<ApiKeySummary | null> {
  try {
    await updateStoredGeminiKeyMeta(keyId, {
      health: "checking",
      healthDetail: "Checking connection...",
    });
    const rawKey = await decryptStoredGeminiKey(keyId);
    const res = await verifyRawGeminiKey(rawKey);
    return await updateStoredGeminiKeyMeta(keyId, {
      health: res.health,
      healthDetail: res.healthDetail,
      discoveredModels: res.models,
      lastCheckedAt: Date.now(),
    });
  } catch {
    return await updateStoredGeminiKeyMeta(keyId, {
      health: "unavailable",
      healthDetail: "Could not verify key on this device.",
      lastCheckedAt: Date.now(),
    });
  }
}

export async function addAndVerifyGeminiKey(
  rawKey: string,
  nickname?: string,
  onVerified?: (updated: ApiKeySummary | null) => void
): Promise<ApiKeySummary> {
  const saved = await saveEncryptedGeminiKey(rawKey, nickname);
  void verifyStoredKeyInBackground(saved.id).then((updated) => {
    onVerified?.(updated);
  });
  return saved;
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException("Aborted", "AbortError"));
      return;
    }
    const timer = window.setTimeout(resolve, ms);
    signal?.addEventListener(
      "abort",
      () => {
        window.clearTimeout(timer);
        reject(new DOMException("Aborted", "AbortError"));
      },
      { once: true }
    );
  });
}

async function executeGeminiWithFallback<T>(opts: {
  preferredModelId?: string;
  task: "planning" | "multimodal";
  signal?: AbortSignal;
  run: (ai: GoogleGenAI, modelId: string, key: ApiKeySummary) => Promise<T>;
}): Promise<{ data: T; meta: ExecutionMetadata }> {
  const allKeys = await listStoredGeminiKeys();
  const enabledKeys = allKeys.filter((k) => k.enabled);

  if (enabledKeys.length === 0) {
    throw new GeminiExecutionError(
      "Add an enabled Gemini API key in Settings before running AI tasks.",
      "no_keys"
    );
  }

  // Ensure any checking/unavailable key without models attempts discovery first
  const hydratedKeys: ApiKeySummary[] = [];
  for (const k of enabledKeys) {
    if (k.health === "invalid") continue;
    if (k.discoveredModels.length === 0) {
      const verified = await verifyStoredKeyInBackground(k.id);
      if (verified && verified.health !== "invalid") {
        hydratedKeys.push(verified);
      }
    } else {
      hydratedKeys.push(k);
    }
  }

  if (hydratedKeys.length === 0) {
    throw new GeminiExecutionError(
      "All enabled Gemini API keys were rejected by Google. Update a valid key in Settings.",
      "all_invalid"
    );
  }

  const preferred = opts.preferredModelId && opts.preferredModelId !== "auto"
    ? opts.preferredModelId
    : null;

  // Build prioritized candidate pairs (key, model) excluding cooled-down (key, model)
  interface Candidate {
    key: ApiKeySummary;
    modelId: string;
  }

  const readyCandidates: Candidate[] = [];
  let soonestRetryMs: number | undefined;

  for (const key of hydratedKeys) {
    const usable = key.discoveredModels.filter(isUsableGenerateContentModel);
    const ranked = [...usable].sort(
      (a, b) => scoreDiscoveredModel(b, opts.task) - scoreDiscoveredModel(a, opts.task)
    );

    const orderedModels = preferred
      ? [
          ...ranked.filter((m) => m.id === preferred),
          ...ranked.filter((m) => m.id !== preferred),
        ]
      : ranked;

    for (const model of orderedModels) {
      const cd = getModelCooldown(key.id, model.id);
      if (cd) {
        const remaining = cd.untilMs - Date.now();
        if (remaining > 0 && (!soonestRetryMs || remaining < soonestRetryMs)) {
          soonestRetryMs = remaining;
        }
        continue;
      }
      readyCandidates.push({ key, modelId: model.id });
    }
  }

  if (readyCandidates.length === 0) {
    const secs = soonestRetryMs ? Math.max(1, Math.ceil(soonestRetryMs / 1000)) : 60;
    throw new GeminiExecutionError(
      `All available models are temporarily rate-limited. Try again in about ${secs} seconds or add another key.`,
      "all_rate_limited",
      `Soonest cooldown expires in ${secs}s.`,
      soonestRetryMs
    );
  }

  let attempts = 0;
  let lastErrorDetail = "";
  let sawRateLimit = false;
  let sawInvalidOnly = true;

  const skippedKeyIds = new Set<string>();

  for (const candidate of readyCandidates) {
    if (opts.signal?.aborted) {
      throw new GeminiExecutionError("Generation cancelled.", "aborted");
    }
    if (skippedKeyIds.has(candidate.key.id)) continue;

    attempts += 1;
    let rawKey: string;
    try {
      rawKey = await decryptStoredGeminiKey(candidate.key.id);
    } catch (e) {
      lastErrorDetail = e instanceof Error ? e.message : "Decryption failed";
      continue;
    }

    const ai = new GoogleGenAI({ apiKey: rawKey });

    // Up to 2 tries on same (key, model) ONLY for transient errors
    for (let retry = 0; retry < 2; retry += 1) {
      try {
        const result = await opts.run(ai, candidate.modelId, candidate.key);

        // Self-heal transient status & clear any stale cooldown
        clearModelCooldown(candidate.key.id, candidate.modelId);
        if (candidate.key.health !== "connected") {
          void updateStoredGeminiKeyMeta(candidate.key.id, {
            health: "connected",
            healthDetail: `Connected · ${candidate.key.discoveredModels.length} models ready`,
            lastCheckedAt: Date.now(),
          });
        }

        return {
          data: result,
          meta: {
            usedKeyId: candidate.key.id,
            usedKeyNickname: candidate.key.nickname,
            usedMaskedKey: candidate.key.maskedKey,
            usedModelId: candidate.modelId,
            attempts,
          },
        };
      } catch (err) {
        if (
          opts.signal?.aborted ||
          (err instanceof DOMException && err.name === "AbortError")
        ) {
          throw new GeminiExecutionError("Generation cancelled.", "aborted");
        }

        const classified = classifyGeminiError(err);
        lastErrorDetail = `${candidate.key.nickname} / ${candidate.modelId}: ${classified.message}`;

        if (classified.kind === "invalid_key") {
          skippedKeyIds.add(candidate.key.id);
          await updateStoredGeminiKeyMeta(candidate.key.id, {
            health: "invalid",
            healthDetail: classified.message,
            lastCheckedAt: Date.now(),
          });
          break; // Switch to next enabled key
        }

        sawInvalidOnly = false;

        if (classified.kind === "rate_limit") {
          sawRateLimit = true;
          const waitMs = classified.retryAfterMs ?? 60_000;
          setModelCooldown(
            candidate.key.id,
            candidate.modelId,
            Date.now() + waitMs,
            classified.message
          );
          if (!soonestRetryMs || waitMs < soonestRetryMs) {
            soonestRetryMs = waitMs;
          }
          break; // Do NOT mark key dead; move to next (key, model)!
        }

        if (classified.kind === "transient") {
          if (retry === 0) {
            await sleep(750, opts.signal);
            continue;
          }
          await updateStoredGeminiKeyMeta(candidate.key.id, {
            health: "unavailable",
            healthDetail: classified.message,
            lastCheckedAt: Date.now(),
          });
          break; // Switch to fallback
        }

        // Model-level unsupported feature / bad request fallback
        break;
      }
    }
  }

  if (sawInvalidOnly && skippedKeyIds.size > 0) {
    throw new GeminiExecutionError(
      "Your Gemini API key was rejected by Google. Check your key in Settings.",
      "all_invalid",
      lastErrorDetail
    );
  }

  if (sawRateLimit) {
    const secs = soonestRetryMs ? Math.ceil(soonestRetryMs / 1000) : 60;
    throw new GeminiExecutionError(
      `Usage limit reached across available models. Retry in ~${secs}s or add another API key.`,
      "all_rate_limited",
      lastErrorDetail,
      soonestRetryMs
    );
  }

  throw new GeminiExecutionError(
    "Couldn't complete AI request with the available keys.",
    "failed",
    lastErrorDetail
  );
}

// ---------------------------------------------------------------------------
// 1. Reference Video Style Analysis (Style guidance ONLY, never copy content)
// ---------------------------------------------------------------------------
export async function analyzeReferenceVideoStyle(opts: {
  frames: { mimeType: "image/jpeg"; base64Data: string; timestampSeconds: number }[];
  preferredModelId?: string;
  signal?: AbortSignal;
}): Promise<{ style: ReferenceStyleAnalysis; meta: ExecutionMetadata }> {
  return executeGeminiWithFallback({
    preferredModelId: opts.preferredModelId,
    task: "multimodal",
    signal: opts.signal,
    run: async (ai, modelId) => {
      const parts = [
        ...opts.frames.map((f) => ({
          inlineData: {
            mimeType: f.mimeType,
            data: f.base64Data,
          },
        })),
        {
          text: [
            "Analyze ONLY the visual design style across these evenly spaced frames from a reference motion-graphics video.",
            "NEVER describe, copy, quote, or reproduce the original video's narrative content, brand names, people, or copyrighted material.",
            "Extract strictly visual style attributes:",
            "- palette (solid 6-digit hex colors: background, primaryText, secondaryText, accent; NO gradients)",
            "- typographyFeel (font weight/contrast personality)",
            "- layoutComposition (spacing, balance, alignment)",
            "- motionPacing ('slow', 'balanced', or 'fast')",
            `- suggestedTransitions (choose 1 to 3 ONLY from: ${ALLOWED_ANIMATIONS.join(", ")})`,
            "- captionLook ('minimal', 'bold', 'highlighted_keywords', or 'custom')",
            "- styleSummary (concise 1-2 sentence style summary for the user)",
          ].join("\n"),
        },
      ];

      const config: Record<string, unknown> = {
        responseMimeType: "application/json",
        responseSchema: REFERENCE_STYLE_RESPONSE_SCHEMA,
      };
      if (supportsThinkingLevelParam(modelId) && isThinkingModelCapable(modelId)) {
        config.thinkingConfig = { thinkingLevel: ThinkingLevel.LOW };
      }

      const res = await ai.models.generateContent({
        model: modelId,
        contents: { parts },
        config,
      });

      const rawText = (res.text || "").trim();
      const parsed = JSON.parse(stripJsonFences(rawText));
      const validated = validateReferenceStyleAnalysis(parsed);
      if (!validated.ok) {
        throw new Error(`Invalid style analysis: ${validated.errors.join("; ")}`);
      }
      return validated.data;
    },
  }).then(({ data, meta }) => ({ style: data, meta }));
}

// ---------------------------------------------------------------------------
// 2. Voice Audio Transcription + Honest Timing Granularity
// ---------------------------------------------------------------------------
export async function transcribeVoiceWithTiming(opts: {
  audioBase64: string;
  mimeType: string;
  durationSeconds: number;
  preferredModelId?: string;
  signal?: AbortSignal;
}): Promise<{ transcript: VoiceTranscriptResult; meta: ExecutionMetadata }> {
  return executeGeminiWithFallback({
    preferredModelId: opts.preferredModelId,
    task: "multimodal",
    signal: opts.signal,
    run: async (ai, modelId) => {
      const parts = [
        {
          inlineData: {
            mimeType: opts.mimeType,
            data: opts.audioBase64,
          },
        },
        {
          text: [
            `Transcribe this audio recording accurately in its spoken language (including Bengali Unicode or English). Detected audio duration is approximately ${opts.durationSeconds.toFixed(1)} seconds.`,
            "Return JSON matching the schema:",
            "- detectedLanguage: language name",
            "- transcript: full readable transcript preserving natural punctuation",
            "- segments: array of sentence/phrase chunks with numeric startTime and endTime in seconds",
            "- words: optional array of word timings with word, startTime, endTime in seconds ONLY if you can reliably determine word-level timestamps; otherwise omit words.",
          ].join("\n"),
        },
      ];

      const config: Record<string, unknown> = {
        responseMimeType: "application/json",
        responseSchema: VOICE_TRANSCRIPT_RESPONSE_SCHEMA,
      };
      if (supportsThinkingLevelParam(modelId) && isThinkingModelCapable(modelId)) {
        config.thinkingConfig = { thinkingLevel: ThinkingLevel.LOW };
      }

      const res = await ai.models.generateContent({
        model: modelId,
        contents: { parts },
        config,
      });

      const parsed = JSON.parse(stripJsonFences((res.text || "").trim())) as {
        detectedLanguage?: string;
        transcript?: string;
        segments?: { text: string; startTime: number; endTime: number }[];
        words?: { word: string; startTime: number; endTime: number }[];
      };

      const rawTranscript = (parsed.transcript || "").trim();
      if (!rawTranscript) {
        throw new Error("Could not detect speech in this audio.");
      }

      const validSegments = Array.isArray(parsed.segments)
        ? parsed.segments.filter(
            (s) =>
              s &&
              typeof s.text === "string" &&
              typeof s.startTime === "number" &&
              typeof s.endTime === "number" &&
              s.endTime >= s.startTime
          )
        : [];

      const validWords = Array.isArray(parsed.words)
        ? parsed.words.filter(
            (w) =>
              w &&
              typeof w.word === "string" &&
              w.word.trim().length > 0 &&
              typeof w.startTime === "number" &&
              typeof w.endTime === "number" &&
              w.endTime >= w.startTime
          )
        : [];

      const hasWordTiming =
        validWords.length >= 2 ||
        (validWords.length === 1 && rawTranscript.split(/\s+/).length <= 2);

      return {
        detectedLanguage: (parsed.detectedLanguage || "Detected audio").trim(),
        transcript: rawTranscript,
        timingGranularity: hasWordTiming ? "word" : "sentence",
        segments:
          validSegments.length > 0
            ? validSegments
            : [
                {
                  text: rawTranscript,
                  startTime: 0,
                  endTime: Math.max(1, opts.durationSeconds || 5),
                },
              ],
        words: hasWordTiming ? validWords : undefined,
      };
    },
  }).then(({ data, meta }) => ({ transcript: data, meta }));
}

// ---------------------------------------------------------------------------
// 3. Streaming Scene Plan Generation + Validation + Single Automatic Repair
// ---------------------------------------------------------------------------
export interface ScenePlanRequestInput {
  skillSnapshot: SkillSnapshot;
  describe: string;
  script: string;
  aspectRatio: "9:16" | "1:1" | "16:9" | "4:5";
  durationSeconds: number;
  resolution: "720p" | "1080p";
  fps: 24 | 30 | 60;
  captionsEnabled: boolean;
  soundEffectsEnabled: boolean;
  referenceStyle?: ReferenceStyleAnalysis | null;
  referencePriority?: "reference" | "skill";
  voiceTranscript?: VoiceTranscriptResult | null;
  preferredModelId?: string;
}

export type PlanningStage =
  | "understanding"
  | "planning"
  | "building"
  | "repairing";

function stripJsonFences(text: string): string {
  const trimmed = text.trim();
  if (trimmed.startsWith("```")) {
    return trimmed
      .replace(/^```(?:json)?\s*/i, "")
      .replace(/\s*```$/, "")
      .trim();
  }
  return trimmed;
}

function buildScenePlanPrompt(input: ScenePlanRequestInput): string {
  const stylePriority = input.referencePriority || "reference";
  const resolvedStyle =
    input.referenceStyle && stylePriority === "reference"
      ? {
          backgroundColor: input.referenceStyle.palette.background,
          primaryTextColor: input.referenceStyle.palette.primaryText,
          secondaryTextColor: input.referenceStyle.palette.secondaryText,
          accentColor: input.referenceStyle.palette.accent,
          pacing: input.referenceStyle.motionPacing,
          captionStyle: input.referenceStyle.captionLook,
          transitionHint: input.referenceStyle.suggestedTransitions[0] || "fade",
        }
      : {
          backgroundColor: input.skillSnapshot.styleParams.backgroundColor,
          primaryTextColor: input.skillSnapshot.styleParams.primaryColor,
          secondaryTextColor: input.skillSnapshot.styleParams.secondaryColor,
          accentColor: input.skillSnapshot.styleParams.accentColor,
          pacing: input.skillSnapshot.styleParams.pacing,
          captionStyle: input.skillSnapshot.styleParams.captionStyle,
          transitionHint: "fade",
        };

  return [
    `Create a strict versioned Scene Plan JSON (schemaVersion: "${SCENE_PLAN_SCHEMA_VERSION}") for a motion-graphics video.`,
    "",
    "STRICT TRUTH & HONESTY RULES:",
    "- Base every scene, headline, caption, and summary strictly on the user's Describe, Script, and Voice Transcript below.",
    "- NEVER invent fake statistics, brands, product claims, or fabricated story beats.",
    "- If the user input is very brief (such as a short greeting like 'hi'), generate a clean minimal Scene Plan that reflects only that brief input and honestly note in meta.summary what script or details would make it richer.",
    "- Preserve Bengali Unicode verbatim wherever Bengali appears in Script or Transcript; do not replace Bengali with English.",
    "- Gradient-free design: use ONLY flat solid 6-digit hex colors (#RRGGBB). Never include linear-gradient or radial-gradient.",
    `- Layer types MUST be from: text, shape, line, background, icon.`,
    `- Animations & transitions MUST be from: ${ALLOWED_ANIMATIONS.join(", ")} (scenes.transitionIn may also be "none").`,
    `- Sound effects MUST be from: ${ALLOWED_SOUND_EFFECTS.join(", ")}.`,
    `- Captions enabled: ${input.captionsEnabled ? "YES (populate captionCues synced to narration/scenes)" : "NO (captionCues MUST be empty array [])"}`,
    `- Sound effects enabled: ${input.soundEffectsEnabled ? "YES (populate soundCues from fixed types)" : "NO (soundCues MUST be empty array [])"}`,
    "",
    "VIDEO SPECS:",
    `- aspectRatio: ${input.aspectRatio}`,
    `- durationSeconds: ${input.durationSeconds} (scenes MUST fit cleanly from 0 to ${input.durationSeconds} with no gaps or overlaps)`,
    `- resolution: ${input.resolution}`,
    `- fps: ${input.fps}`,
    "",
    `SKILL RULES (Authoritative creative structure — "${input.skillSnapshot.name}" v${input.skillSnapshot.version}):`,
    input.skillSnapshot.instructions,
    "",
    "TARGET STYLE TOKENS:",
    `- backgroundColor: ${resolvedStyle.backgroundColor}`,
    `- primaryTextColor: ${resolvedStyle.primaryTextColor}`,
    `- secondaryTextColor: ${resolvedStyle.secondaryTextColor}`,
    `- accentColor: ${resolvedStyle.accentColor}`,
    `- englishFont: ${input.skillSnapshot.styleParams.englishFont}`,
    `- bengaliFont: ${input.skillSnapshot.styleParams.bengaliFont}`,
    `- headingFont: ${input.skillSnapshot.styleParams.headingFont}`,
    `- captionFont: ${input.skillSnapshot.styleParams.captionFont}`,
    `- pacing: ${resolvedStyle.pacing}`,
    `- captionStyle: ${resolvedStyle.captionStyle}`,
    `- preferredTransition: ${resolvedStyle.transitionHint}`,
    "",
    input.referenceStyle
      ? `REFERENCE VIDEO STYLE GUIDANCE (visual look only — content ignored): ${input.referenceStyle.styleSummary} | Typography feel: ${input.referenceStyle.typographyFeel} | Layout: ${input.referenceStyle.layoutComposition}`
      : "No reference video attached.",
    "",
    `USER DESCRIBE INPUT: ${input.describe.trim() || "(none provided)"}`,
    `USER SCRIPT INPUT: ${input.script.trim() || "(none provided)"}`,
    input.voiceTranscript
      ? `VOICE TRANSCRIPT (${input.voiceTranscript.timingGranularity}-level timing): ${input.voiceTranscript.transcript}\nTIMED SEGMENTS: ${JSON.stringify(input.voiceTranscript.segments)}`
      : "No voice recording attached.",
    "",
    "Output ONLY valid JSON matching the required Scene Plan schema.",
  ].join("\n");
}

export async function streamAndValidateScenePlan(opts: {
  input: ScenePlanRequestInput;
  signal?: AbortSignal;
  onStageChange: (stage: PlanningStage) => void;
  onStreamText: (text: string) => void;
}): Promise<{ plan: ScenePlanV1; meta: ExecutionMetadata; repaired: boolean }> {
  opts.onStageChange("understanding");

  return executeGeminiWithFallback({
    preferredModelId: opts.input.preferredModelId,
    task: "planning",
    signal: opts.signal,
    run: async (ai, modelId) => {
      const prompt = buildScenePlanPrompt(opts.input);

      const config: Record<string, unknown> = {
        responseMimeType: "application/json",
        responseSchema: SCENE_PLAN_RESPONSE_SCHEMA,
        systemInstruction:
          "You are Motion Studio's Scene Plan architect. Produce strict JSON Scene Plans using only user-provided content and fixed animation/sound vocabularies.",
      };
      if (supportsThinkingLevelParam(modelId) && isThinkingModelCapable(modelId)) {
        config.thinkingConfig = { thinkingLevel: ThinkingLevel.LOW };
      }

      const stream = await ai.models.generateContentStream({
        model: modelId,
        contents: prompt,
        config,
      });

      let rawAccumulated = "";
      let movedToPlanning = false;

      for await (const chunk of stream) {
        if (opts.signal?.aborted) {
          throw new DOMException("Aborted", "AbortError");
        }
        const c = chunk as GenerateContentResponse;
        const delta = c.text || "";
        if (delta) {
          if (!movedToPlanning) {
            movedToPlanning = true;
            opts.onStageChange("planning");
          }
          rawAccumulated += delta;
          opts.onStreamText(rawAccumulated);
        }
      }

      opts.onStageChange("building");

      const firstAttempt = parseAndValidatePlan(rawAccumulated, opts.input);
      if (firstAttempt.ok) {
        return { plan: firstAttempt.data, repaired: false };
      }

      // Automatic single repair attempt
      opts.onStageChange("repairing");
      const repairPrompt = [
        "Your previous Scene Plan JSON failed strict schema validation.",
        "Fix ONLY the listed errors and return the complete valid Scene Plan JSON.",
        "",
        "VALIDATION ERRORS:",
        ...firstAttempt.errors.map((e, i) => `${i + 1}. ${e}`),
        "",
        "PREVIOUS OUTPUT:",
        rawAccumulated.slice(0, 14000),
      ].join("\n");

      const repairRes = await ai.models.generateContent({
        model: modelId,
        contents: repairPrompt,
        config,
      });

      const repairedRaw = (repairRes.text || "").trim();
      const secondAttempt = parseAndValidatePlan(repairedRaw, opts.input);
      if (secondAttempt.ok) {
        return { plan: secondAttempt.data, repaired: true };
      }

      throw new GeminiExecutionError(
        "The AI could not produce a valid Scene Plan matching the required schema after automatic repair.",
        "failed",
        secondAttempt.errors.join("\n")
      );
    },
  }).then(({ data, meta }) => ({
    plan: data.plan,
    repaired: data.repaired,
    meta,
  }));
}

function parseAndValidatePlan(
  rawText: string,
  input: ScenePlanRequestInput
): { ok: true; data: ScenePlanV1 } | { ok: false; errors: string[] } {
  const cleaned = stripJsonFences(rawText);
  if (!cleaned) {
    return { ok: false, errors: ["Model returned an empty response."] };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(cleaned);
  } catch (err) {
    return {
      ok: false,
      errors: [
        `Malformed JSON syntax: ${
          err instanceof Error ? err.message : "parse error"
        }`,
      ],
    };
  }

  return validateScenePlanV1(parsed, {
    expectedDuration: input.durationSeconds,
    captionsEnabled: input.captionsEnabled,
    soundEffectsEnabled: input.soundEffectsEnabled,
  });
}

// ---------------------------------------------------------------------------
// 4. Scene Plan Revision ("Make it better") — Non-destructive Version Bump
// ---------------------------------------------------------------------------
export async function reviseScenePlanWithInstruction(opts: {
  previousPlan: ScenePlanV1;
  instruction: string;
  skillSnapshot: SkillSnapshot;
  captionsEnabled: boolean;
  soundEffectsEnabled: boolean;
  preferredModelId?: string;
  signal?: AbortSignal;
}): Promise<{ plan: ScenePlanV1; meta: ExecutionMetadata; repaired: boolean }> {
  const targetInput: ScenePlanRequestInput = {
    skillSnapshot: opts.skillSnapshot,
    describe: opts.instruction,
    script: "",
    aspectRatio: opts.previousPlan.meta.aspectRatio,
    durationSeconds: opts.previousPlan.meta.durationSeconds,
    resolution: opts.previousPlan.meta.resolution,
    fps: opts.previousPlan.meta.fps,
    captionsEnabled: opts.captionsEnabled,
    soundEffectsEnabled: opts.soundEffectsEnabled,
    preferredModelId: opts.preferredModelId,
  };

  return executeGeminiWithFallback({
    preferredModelId: opts.preferredModelId,
    task: "planning",
    signal: opts.signal,
    run: async (ai, modelId) => {
      const prompt = [
        "Revise the existing Scene Plan JSON according to the creator's change request below.",
        "RULES:",
        "- Keep all factual script content and Bengali Unicode intact unless the change request edits wording.",
        "- Respect schemaVersion \"1.0\", flat hex colors (no gradients), fixed animations, and fixed soundCues.",
        `- Keep durationSeconds (${opts.previousPlan.meta.durationSeconds}s), aspectRatio (${opts.previousPlan.meta.aspectRatio}), resolution (${opts.previousPlan.meta.resolution}), and fps (${opts.previousPlan.meta.fps}) unless explicitly instructed otherwise.`,
        `- Captions enabled: ${opts.captionsEnabled ? "YES" : "NO (captionCues must be [])"}`,
        `- Sound effects enabled: ${opts.soundEffectsEnabled ? "YES" : "NO (soundCues must be [])"}`,
        "",
        `CREATOR REVISION REQUEST: ${opts.instruction.trim()}`,
        "",
        `SKILL REFERENCE (${opts.skillSnapshot.name}):`,
        opts.skillSnapshot.instructions.slice(0, 2000),
        "",
        "EXISTING SCENE PLAN JSON:",
        JSON.stringify(opts.previousPlan),
      ].join("\n");

      const config: Record<string, unknown> = {
        responseMimeType: "application/json",
        responseSchema: SCENE_PLAN_RESPONSE_SCHEMA,
      };
      if (supportsThinkingLevelParam(modelId) && isThinkingModelCapable(modelId)) {
        config.thinkingConfig = { thinkingLevel: ThinkingLevel.LOW };
      }

      const res = await ai.models.generateContent({
        model: modelId,
        contents: prompt,
        config,
      });

      const raw = (res.text || "").trim();
      const first = parseAndValidatePlan(raw, targetInput);
      if (first.ok) {
        return { plan: first.data, repaired: false };
      }

      const repairRes = await ai.models.generateContent({
        model: modelId,
        contents: [
          "Fix ONLY these JSON Scene Plan validation errors and return valid JSON:",
          ...first.errors.map((e, i) => `${i + 1}. ${e}`),
          "",
          raw.slice(0, 14000),
        ].join("\n"),
        config,
      });

      const repairedRaw = (repairRes.text || "").trim();
      const second = parseAndValidatePlan(repairedRaw, targetInput);
      if (second.ok) {
        return { plan: second.data, repaired: true };
      }

      throw new GeminiExecutionError(
        "Couldn't apply this revision cleanly to the Scene Plan.",
        "failed",
        second.errors.join("\n")
      );
    },
  }).then(({ data, meta }) => ({
    plan: data.plan,
    repaired: data.repaired,
    meta,
  }));
}

