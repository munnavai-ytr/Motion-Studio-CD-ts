import { Type, type Schema } from "@google/genai";

export const SCENE_PLAN_SCHEMA_VERSION = "1.0" as const;

export const ALLOWED_ANIMATIONS = [
  "fade",
  "slide",
  "scale",
  "wipe",
  "typewriter",
  "stagger",
  "kinetic_text",
] as const;
export type AllowedAnimation = (typeof ALLOWED_ANIMATIONS)[number];

export const ALLOWED_TRANSITIONS = [
  "none",
  "fade",
  "slide",
  "scale",
  "wipe",
  "typewriter",
  "stagger",
  "kinetic_text",
] as const;
export type AllowedTransition = (typeof ALLOWED_TRANSITIONS)[number];

export const ALLOWED_LAYER_TYPES = [
  "text",
  "shape",
  "line",
  "background",
  "icon",
] as const;
export type AllowedLayerType = (typeof ALLOWED_LAYER_TYPES)[number];

export const ALLOWED_LAYER_ROLES = [
  "headline",
  "subheadline",
  "body",
  "caption",
  "accent",
  "backdrop",
] as const;
export type AllowedLayerRole = (typeof ALLOWED_LAYER_ROLES)[number];

export const ALLOWED_LAYER_POSITIONS = [
  "top",
  "center",
  "bottom",
  "left",
  "right",
  "full",
] as const;
export type AllowedLayerPosition = (typeof ALLOWED_LAYER_POSITIONS)[number];

export const ALLOWED_SOUND_EFFECTS = [
  "whoosh",
  "pop",
  "chime",
  "click",
  "rise",
  "thud",
  "sparkle",
  "subtle_tick",
] as const;
export type AllowedSoundEffect = (typeof ALLOWED_SOUND_EFFECTS)[number];

export interface ScenePlanLayer {
  id: string;
  type: AllowedLayerType;
  role: AllowedLayerRole;
  content: string;
  animation: AllowedAnimation;
  startOffset: number;
  duration: number;
  position: AllowedLayerPosition;
  color?: string;
}

export interface ScenePlanScene {
  id: string;
  index: number;
  startTime: number;
  endTime: number;
  purpose: string;
  backgroundColor: string;
  transitionIn: AllowedTransition;
  layers: ScenePlanLayer[];
}

export interface ScenePlanCaptionCue {
  id: string;
  startTime: number;
  endTime: number;
  text: string;
  highlightWords?: string[];
}

export interface ScenePlanSoundCue {
  id: string;
  type: AllowedSoundEffect;
  time: number;
  intensity: "soft" | "medium" | "strong";
  reason: string;
}

export interface ScenePlanGlobalStyle {
  backgroundColor: string;
  surfaceColor: string;
  primaryTextColor: string;
  secondaryTextColor: string;
  accentColor: string;
  englishFont: string;
  bengaliFont: string;
  headingFont: string;
  captionFont: string;
  pacing: "slow" | "balanced" | "fast";
  captionStyle: "minimal" | "bold" | "highlighted_keywords" | "custom";
  transitionStyle: AllowedAnimation;
}

export interface ScenePlanV1 {
  schemaVersion: "1.0";
  meta: {
    title: string;
    summary: string;
    aspectRatio: "9:16" | "1:1" | "16:9" | "4:5";
    durationSeconds: number;
    resolution: "720p" | "1080p";
    fps: 24 | 30 | 60;
  };
  styleTokens: ScenePlanGlobalStyle;
  scenes: ScenePlanScene[];
  captionCues: ScenePlanCaptionCue[];
  soundCues: ScenePlanSoundCue[];
}

export interface ReferenceStyleAnalysis {
  palette: {
    background: string;
    primaryText: string;
    secondaryText: string;
    accent: string;
  };
  typographyFeel: string;
  layoutComposition: string;
  motionPacing: "slow" | "balanced" | "fast";
  suggestedTransitions: AllowedAnimation[];
  captionLook: "minimal" | "bold" | "highlighted_keywords" | "custom";
  styleSummary: string;
}

export interface VoiceTimingSegment {
  text: string;
  startTime: number;
  endTime: number;
}

export interface VoiceTimingWord {
  word: string;
  startTime: number;
  endTime: number;
}

export interface VoiceTranscriptResult {
  detectedLanguage: string;
  transcript: string;
  timingGranularity: "word" | "sentence";
  segments: VoiceTimingSegment[];
  words?: VoiceTimingWord[];
}

const HEX_COLOR_RE = /^#[0-9A-Fa-f]{6}$/;
const GRADIENT_RE = /(?:linear|radial|conic)-gradient\s*\(/i;

function isRecord(v: unknown): v is Record<string, unknown> {
  return Boolean(v) && typeof v === "object" && !Array.isArray(v);
}

function isFiniteNum(v: unknown): v is number {
  return typeof v === "number" && Number.isFinite(v);
}

function hasGradientText(obj: unknown): boolean {
  try {
    return GRADIENT_RE.test(JSON.stringify(obj));
  } catch {
    return false;
  }
}

export function validateReferenceStyleAnalysis(
  raw: unknown
): { ok: true; data: ReferenceStyleAnalysis } | { ok: false; errors: string[] } {
  const errors: string[] = [];
  if (!isRecord(raw)) {
    return { ok: false, errors: ["Style analysis response must be an object."] };
  }

  if (hasGradientText(raw)) {
    errors.push("Style analysis cannot contain CSS gradient strings.");
  }

  const pal = raw.palette;
  if (!isRecord(pal)) {
    errors.push("Missing 'palette' object.");
  } else {
    for (const key of ["background", "primaryText", "secondaryText", "accent"]) {
      const val = pal[key];
      if (typeof val !== "string" || !HEX_COLOR_RE.test(val.trim())) {
        errors.push(`palette.${key} must be a 6-digit hex color.`);
      }
    }
  }

  if (typeof raw.typographyFeel !== "string" || !raw.typographyFeel.trim()) {
    errors.push("typographyFeel is required.");
  }
  if (typeof raw.layoutComposition !== "string" || !raw.layoutComposition.trim()) {
    errors.push("layoutComposition is required.");
  }
  if (raw.motionPacing !== "slow" && raw.motionPacing !== "balanced" && raw.motionPacing !== "fast") {
    errors.push("motionPacing must be 'slow', 'balanced', or 'fast'.");
  }
  if (!Array.isArray(raw.suggestedTransitions) || raw.suggestedTransitions.length === 0) {
    errors.push("suggestedTransitions must contain at least one animation keyword.");
  } else {
    for (const tr of raw.suggestedTransitions) {
      if (!ALLOWED_ANIMATIONS.includes(tr as AllowedAnimation)) {
        errors.push(`Unsupported transition keyword '${String(tr)}'.`);
      }
    }
  }

  if (
    raw.captionLook !== "minimal" &&
    raw.captionLook !== "bold" &&
    raw.captionLook !== "highlighted_keywords" &&
    raw.captionLook !== "custom"
  ) {
    errors.push("captionLook must be minimal, bold, highlighted_keywords, or custom.");
  }

  if (typeof raw.styleSummary !== "string" || !raw.styleSummary.trim()) {
    errors.push("styleSummary is required.");
  }

  if (errors.length > 0) {
    return { ok: false, errors };
  }

  const p = pal as Record<string, string>;
  return {
    ok: true,
    data: {
      palette: {
        background: p.background.trim().toUpperCase(),
        primaryText: p.primaryText.trim().toUpperCase(),
        secondaryText: p.secondaryText.trim().toUpperCase(),
        accent: p.accent.trim().toUpperCase(),
      },
      typographyFeel: (raw.typographyFeel as string).trim(),
      layoutComposition: (raw.layoutComposition as string).trim(),
      motionPacing: raw.motionPacing as ReferenceStyleAnalysis["motionPacing"],
      suggestedTransitions: (raw.suggestedTransitions as AllowedAnimation[]).slice(0, 4),
      captionLook: raw.captionLook as ReferenceStyleAnalysis["captionLook"],
      styleSummary: (raw.styleSummary as string).trim(),
    },
  };
}

export function validateScenePlanV1(
  raw: unknown,
  opts?: {
    expectedDuration?: number;
    captionsEnabled?: boolean;
    soundEffectsEnabled?: boolean;
  }
): { ok: true; data: ScenePlanV1 } | { ok: false; errors: string[] } {
  const errors: string[] = [];

  if (!isRecord(raw)) {
    return { ok: false, errors: ["Scene Plan must be a JSON object."] };
  }

  if (raw.schemaVersion !== SCENE_PLAN_SCHEMA_VERSION) {
    errors.push(`schemaVersion must be "${SCENE_PLAN_SCHEMA_VERSION}".`);
  }

  if (hasGradientText(raw)) {
    errors.push("Gradients are not allowed in Scene Plans; use solid hex background colors.");
  }

  // Meta validation
  if (!isRecord(raw.meta)) {
    errors.push("Missing 'meta' object.");
  } else {
    if (typeof raw.meta.title !== "string" || !raw.meta.title.trim()) {
      errors.push("meta.title must be a non-empty string.");
    }
    if (typeof raw.meta.summary !== "string" || !raw.meta.summary.trim()) {
      errors.push("meta.summary must be a non-empty string.");
    }
    if (
      raw.meta.aspectRatio !== "9:16" &&
      raw.meta.aspectRatio !== "1:1" &&
      raw.meta.aspectRatio !== "16:9" &&
      raw.meta.aspectRatio !== "4:5"
    ) {
      errors.push("meta.aspectRatio must be 9:16, 1:1, 16:9, or 4:5.");
    }
    if (!isFiniteNum(raw.meta.durationSeconds) || raw.meta.durationSeconds <= 0) {
      errors.push("meta.durationSeconds must be a positive number.");
    }
    if (raw.meta.resolution !== "720p" && raw.meta.resolution !== "1080p") {
      errors.push("meta.resolution must be 720p or 1080p.");
    }
    if (raw.meta.fps !== 24 && raw.meta.fps !== 30 && raw.meta.fps !== 60) {
      errors.push("meta.fps must be 24, 30, or 60.");
    }
  }

  // Style tokens validation
  if (!isRecord(raw.styleTokens)) {
    errors.push("Missing 'styleTokens' object.");
  } else {
    for (const colorField of [
      "backgroundColor",
      "surfaceColor",
      "primaryTextColor",
      "secondaryTextColor",
      "accentColor",
    ]) {
      const val = raw.styleTokens[colorField];
      if (typeof val !== "string" || !HEX_COLOR_RE.test(val.trim())) {
        errors.push(`styleTokens.${colorField} must be a valid 6-digit hex color.`);
      }
    }
    for (const fontField of [
      "englishFont",
      "bengaliFont",
      "headingFont",
      "captionFont",
    ]) {
      if (
        typeof raw.styleTokens[fontField] !== "string" ||
        !(raw.styleTokens[fontField] as string).trim()
      ) {
        errors.push(`styleTokens.${fontField} must be a non-empty string.`);
      }
    }
    if (
      raw.styleTokens.pacing !== "slow" &&
      raw.styleTokens.pacing !== "balanced" &&
      raw.styleTokens.pacing !== "fast"
    ) {
      errors.push("styleTokens.pacing must be slow, balanced, or fast.");
    }
    if (
      raw.styleTokens.captionStyle !== "minimal" &&
      raw.styleTokens.captionStyle !== "bold" &&
      raw.styleTokens.captionStyle !== "highlighted_keywords" &&
      raw.styleTokens.captionStyle !== "custom"
    ) {
      errors.push("styleTokens.captionStyle is invalid.");
    }
    if (!ALLOWED_ANIMATIONS.includes(raw.styleTokens.transitionStyle as AllowedAnimation)) {
      errors.push(
        `styleTokens.transitionStyle must be one of: ${ALLOWED_ANIMATIONS.join(", ")}.`
      );
    }
  }

  // Scenes validation
  if (!Array.isArray(raw.scenes) || raw.scenes.length === 0) {
    errors.push("scenes must be a non-empty array.");
  } else {
    let prevEnd = -0.01;
    raw.scenes.forEach((sc, sIdx) => {
      if (!isRecord(sc)) {
        errors.push(`scenes[${sIdx}] must be an object.`);
        return;
      }
      if (typeof sc.id !== "string" || !sc.id.trim()) {
        errors.push(`scenes[${sIdx}].id is required.`);
      }
      if (!isFiniteNum(sc.startTime) || sc.startTime < 0) {
        errors.push(`scenes[${sIdx}].startTime must be >= 0.`);
      }
      if (!isFiniteNum(sc.endTime) || sc.endTime <= (sc.startTime as number)) {
        errors.push(`scenes[${sIdx}].endTime must be greater than startTime.`);
      }
      if (isFiniteNum(sc.startTime) && sc.startTime < prevEnd - 0.1) {
        errors.push(`scenes[${sIdx}].startTime overlaps previous scene.`);
      }
      if (isFiniteNum(sc.endTime)) {
        prevEnd = sc.endTime;
      }
      if (typeof sc.purpose !== "string" || !sc.purpose.trim()) {
        errors.push(`scenes[${sIdx}].purpose is required.`);
      }
      if (
        typeof sc.backgroundColor !== "string" ||
        !HEX_COLOR_RE.test(sc.backgroundColor.trim())
      ) {
        errors.push(`scenes[${sIdx}].backgroundColor must be a 6-digit hex color.`);
      }
      if (!ALLOWED_TRANSITIONS.includes(sc.transitionIn as AllowedTransition)) {
        errors.push(
          `scenes[${sIdx}].transitionIn must be one of: ${ALLOWED_TRANSITIONS.join(", ")}.`
        );
      }

      if (!Array.isArray(sc.layers) || sc.layers.length === 0) {
        errors.push(`scenes[${sIdx}].layers must be a non-empty array.`);
      } else {
        sc.layers.forEach((layer, lIdx) => {
          if (!isRecord(layer)) {
            errors.push(`scenes[${sIdx}].layers[${lIdx}] must be an object.`);
            return;
          }
          if (!ALLOWED_LAYER_TYPES.includes(layer.type as AllowedLayerType)) {
            errors.push(
              `scenes[${sIdx}].layers[${lIdx}].type must be one of: ${ALLOWED_LAYER_TYPES.join(", ")}.`
            );
          }
          if (!ALLOWED_LAYER_ROLES.includes(layer.role as AllowedLayerRole)) {
            errors.push(
              `scenes[${sIdx}].layers[${lIdx}].role must be one of: ${ALLOWED_LAYER_ROLES.join(", ")}.`
            );
          }
          if (typeof layer.content !== "string" || !layer.content.trim()) {
            errors.push(`scenes[${sIdx}].layers[${lIdx}].content is required.`);
          }
          if (!ALLOWED_ANIMATIONS.includes(layer.animation as AllowedAnimation)) {
            errors.push(
              `scenes[${sIdx}].layers[${lIdx}].animation must be one of: ${ALLOWED_ANIMATIONS.join(", ")}.`
            );
          }
          if (!isFiniteNum(layer.startOffset) || layer.startOffset < 0) {
            errors.push(`scenes[${sIdx}].layers[${lIdx}].startOffset must be >= 0.`);
          }
          if (!isFiniteNum(layer.duration) || layer.duration <= 0) {
            errors.push(`scenes[${sIdx}].layers[${lIdx}].duration must be > 0.`);
          }
          if (!ALLOWED_LAYER_POSITIONS.includes(layer.position as AllowedLayerPosition)) {
            errors.push(
              `scenes[${sIdx}].layers[${lIdx}].position must be one of: ${ALLOWED_LAYER_POSITIONS.join(", ")}.`
            );
          }
          if (
            layer.color !== undefined &&
            layer.color !== null &&
            layer.color !== "" &&
            (typeof layer.color !== "string" || !HEX_COLOR_RE.test(layer.color.trim()))
          ) {
            errors.push(
              `scenes[${sIdx}].layers[${lIdx}].color must be a 6-digit hex color if provided.`
            );
          }
        });
      }
    });

    if (
      opts?.expectedDuration &&
      isRecord(raw.meta) &&
      isFiniteNum(raw.meta.durationSeconds) &&
      Math.abs(raw.meta.durationSeconds - opts.expectedDuration) > 3
    ) {
      errors.push(
        `meta.durationSeconds (${raw.meta.durationSeconds}s) differs too far from target duration (${opts.expectedDuration}s).`
      );
    }
  }

  // Caption cues validation
  if (!Array.isArray(raw.captionCues)) {
    errors.push("captionCues must be an array.");
  } else {
    raw.captionCues.forEach((cue, cIdx) => {
      if (!isRecord(cue)) {
        errors.push(`captionCues[${cIdx}] must be an object.`);
        return;
      }
      if (!isFiniteNum(cue.startTime) || cue.startTime < 0) {
        errors.push(`captionCues[${cIdx}].startTime must be >= 0.`);
      }
      if (!isFiniteNum(cue.endTime) || cue.endTime <= (cue.startTime as number)) {
        errors.push(`captionCues[${cIdx}].endTime must be > startTime.`);
      }
      if (typeof cue.text !== "string" || !cue.text.trim()) {
        errors.push(`captionCues[${cIdx}].text must be non-empty.`);
      }
    });
    if (opts?.captionsEnabled === false && raw.captionCues.length > 0) {
      errors.push("captionCues must be empty when captions are disabled.");
    }
  }

  // Sound cues validation
  if (!Array.isArray(raw.soundCues)) {
    errors.push("soundCues must be an array.");
  } else {
    raw.soundCues.forEach((scue, idx) => {
      if (!isRecord(scue)) {
        errors.push(`soundCues[${idx}] must be an object.`);
        return;
      }
      if (!ALLOWED_SOUND_EFFECTS.includes(scue.type as AllowedSoundEffect)) {
        errors.push(
          `soundCues[${idx}].type must be one of the fixed synthesized sound types: ${ALLOWED_SOUND_EFFECTS.join(", ")}.`
        );
      }
      if (!isFiniteNum(scue.time) || scue.time < 0) {
        errors.push(`soundCues[${idx}].time must be >= 0.`);
      }
      if (
        scue.intensity !== "soft" &&
        scue.intensity !== "medium" &&
        scue.intensity !== "strong"
      ) {
        errors.push(`soundCues[${idx}].intensity must be soft, medium, or strong.`);
      }
    });
    if (opts?.soundEffectsEnabled === false && raw.soundCues.length > 0) {
      errors.push("soundCues must be empty when sound effects are disabled.");
    }
  }

  if (errors.length > 0) {
    return { ok: false, errors };
  }

  return { ok: true, data: raw as unknown as ScenePlanV1 };
}

export const REFERENCE_STYLE_RESPONSE_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    palette: {
      type: Type.OBJECT,
      properties: {
        background: { type: Type.STRING, description: "Hex color like #111412" },
        primaryText: { type: Type.STRING, description: "Hex color like #F2F4EF" },
        secondaryText: { type: Type.STRING, description: "Hex color like #A0A99F" },
        accent: { type: Type.STRING, description: "Hex color like #B8E36B" },
      },
      required: ["background", "primaryText", "secondaryText", "accent"],
    },
    typographyFeel: { type: Type.STRING },
    layoutComposition: { type: Type.STRING },
    motionPacing: { type: Type.STRING, enum: ["slow", "balanced", "fast"] },
    suggestedTransitions: {
      type: Type.ARRAY,
      items: { type: Type.STRING, enum: [...ALLOWED_ANIMATIONS] },
    },
    captionLook: {
      type: Type.STRING,
      enum: ["minimal", "bold", "highlighted_keywords", "custom"],
    },
    styleSummary: { type: Type.STRING },
  },
  required: [
    "palette",
    "typographyFeel",
    "layoutComposition",
    "motionPacing",
    "suggestedTransitions",
    "captionLook",
    "styleSummary",
  ],
};

export const VOICE_TRANSCRIPT_RESPONSE_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    detectedLanguage: { type: Type.STRING },
    transcript: { type: Type.STRING },
    segments: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          text: { type: Type.STRING },
          startTime: { type: Type.NUMBER },
          endTime: { type: Type.NUMBER },
        },
        required: ["text", "startTime", "endTime"],
      },
    },
    words: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          word: { type: Type.STRING },
          startTime: { type: Type.NUMBER },
          endTime: { type: Type.NUMBER },
        },
        required: ["word", "startTime", "endTime"],
      },
    },
  },
  required: ["detectedLanguage", "transcript", "segments"],
};

export const SCENE_PLAN_RESPONSE_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    schemaVersion: { type: Type.STRING, enum: ["1.0"] },
    meta: {
      type: Type.OBJECT,
      properties: {
        title: { type: Type.STRING },
        summary: { type: Type.STRING },
        aspectRatio: { type: Type.STRING, enum: ["9:16", "1:1", "16:9", "4:5"] },
        durationSeconds: { type: Type.NUMBER },
        resolution: { type: Type.STRING, enum: ["720p", "1080p"] },
        fps: { type: Type.INTEGER },
      },
      required: ["title", "summary", "aspectRatio", "durationSeconds", "resolution", "fps"],
    },
    styleTokens: {
      type: Type.OBJECT,
      properties: {
        backgroundColor: { type: Type.STRING },
        surfaceColor: { type: Type.STRING },
        primaryTextColor: { type: Type.STRING },
        secondaryTextColor: { type: Type.STRING },
        accentColor: { type: Type.STRING },
        englishFont: { type: Type.STRING },
        bengaliFont: { type: Type.STRING },
        headingFont: { type: Type.STRING },
        captionFont: { type: Type.STRING },
        pacing: { type: Type.STRING, enum: ["slow", "balanced", "fast"] },
        captionStyle: {
          type: Type.STRING,
          enum: ["minimal", "bold", "highlighted_keywords", "custom"],
        },
        transitionStyle: { type: Type.STRING, enum: [...ALLOWED_ANIMATIONS] },
      },
      required: [
        "backgroundColor",
        "surfaceColor",
        "primaryTextColor",
        "secondaryTextColor",
        "accentColor",
        "englishFont",
        "bengaliFont",
        "headingFont",
        "captionFont",
        "pacing",
        "captionStyle",
        "transitionStyle",
      ],
    },
    scenes: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING },
          index: { type: Type.INTEGER },
          startTime: { type: Type.NUMBER },
          endTime: { type: Type.NUMBER },
          purpose: { type: Type.STRING },
          backgroundColor: { type: Type.STRING },
          transitionIn: { type: Type.STRING, enum: [...ALLOWED_TRANSITIONS] },
          layers: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                id: { type: Type.STRING },
                type: { type: Type.STRING, enum: [...ALLOWED_LAYER_TYPES] },
                role: { type: Type.STRING, enum: [...ALLOWED_LAYER_ROLES] },
                content: { type: Type.STRING },
                animation: { type: Type.STRING, enum: [...ALLOWED_ANIMATIONS] },
                startOffset: { type: Type.NUMBER },
                duration: { type: Type.NUMBER },
                position: { type: Type.STRING, enum: [...ALLOWED_LAYER_POSITIONS] },
                color: { type: Type.STRING },
              },
              required: [
                "id",
                "type",
                "role",
                "content",
                "animation",
                "startOffset",
                "duration",
                "position",
              ],
            },
          },
        },
        required: [
          "id",
          "index",
          "startTime",
          "endTime",
          "purpose",
          "backgroundColor",
          "transitionIn",
          "layers",
        ],
      },
    },
    captionCues: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING },
          startTime: { type: Type.NUMBER },
          endTime: { type: Type.NUMBER },
          text: { type: Type.STRING },
          highlightWords: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
        },
        required: ["id", "startTime", "endTime", "text"],
      },
    },
    soundCues: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING },
          type: { type: Type.STRING, enum: [...ALLOWED_SOUND_EFFECTS] },
          time: { type: Type.NUMBER },
          intensity: { type: Type.STRING, enum: ["soft", "medium", "strong"] },
          reason: { type: Type.STRING },
        },
        required: ["id", "type", "time", "intensity", "reason"],
      },
    },
  },
  required: ["schemaVersion", "meta", "styleTokens", "scenes", "captionCues", "soundCues"],
};
