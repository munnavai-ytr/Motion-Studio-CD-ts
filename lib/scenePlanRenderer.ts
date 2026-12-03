import type {
  AllowedAnimation,
  AllowedTransition,
  ScenePlanLayer,
  ScenePlanScene,
  ScenePlanV1,
} from "./scenePlan";
import type { SkillSnapshot } from "./skills";

export type RenderAspectRatio = "9:16" | "1:1" | "16:9" | "4:5";
export type RenderResolution = "720p" | "1080p";

export type CanvasContext2DLike =
  | CanvasRenderingContext2D
  | OffscreenCanvasRenderingContext2D;

export interface RenderFrameOptions {
  width: number;
  height: number;
  captionsEnabled?: boolean;
  skillSnapshot?: SkillSnapshot | null;
  lowDetail?: boolean;
}

const BENGALI_CHAR_RE = /[\u0980-\u09FF]/;
const HEX_COLOR_RE = /^#[0-9A-Fa-f]{6}$/;

let cachedSansFamily = '"Inter", system-ui, sans-serif';
let cachedBengaliFamily = '"Noto Sans Bengali", "Inter", system-ui, sans-serif';

export function getResolvedFontFamilies(): {
  sans: string;
  bengali: string;
} {
  if (typeof window !== "undefined" && typeof document !== "undefined") {
    try {
      const style = getComputedStyle(document.documentElement);
      const inter = style.getPropertyValue("--font-inter").trim();
      const bn = style.getPropertyValue("--font-bengali").trim();
      if (inter) cachedSansFamily = `${inter}, "Inter", system-ui, sans-serif`;
      if (bn) cachedBengaliFamily = `${bn}, "Noto Sans Bengali", system-ui, sans-serif`;
    } catch {
      // Fallback to default family stack
    }
  }
  return {
    sans: cachedSansFamily,
    bengali: cachedBengaliFamily,
  };
}

export async function ensureRenderFontsLoaded(): Promise<void> {
  if (typeof document === "undefined" || !("fonts" in document)) return;
  const { sans, bengali } = getResolvedFontFamilies();
  const primaryInter = sans.split(",")[0]?.trim() || "Inter";
  const primaryBn = bengali.split(",")[0]?.trim() || "Noto Sans Bengali";

  await Promise.allSettled([
    document.fonts.load(`400 32px ${primaryInter}`),
    document.fonts.load(`600 40px ${primaryInter}`),
    document.fonts.load(`700 48px ${primaryInter}`),
    document.fonts.load(`400 32px ${primaryBn}`, "বাংলা মোশন স্টুডিও"),
    document.fonts.load(`600 40px ${primaryBn}`, "বাংলা মোশন স্টুডিও"),
    document.fonts.load(`700 48px ${primaryBn}`, "বাংলা মোশন স্টুডিও"),
  ]);
  await document.fonts.ready;
}

export function getCanvasDimensions(
  aspectRatio: RenderAspectRatio,
  resolution: RenderResolution | "preview"
): { width: number; height: number } {
  if (resolution === "preview") {
    switch (aspectRatio) {
      case "9:16":
        return { width: 320, height: 568 };
      case "1:1":
        return { width: 360, height: 360 };
      case "16:9":
        return { width: 480, height: 270 };
      case "4:5":
        return { width: 320, height: 400 };
    }
  }
  const shortSide = resolution === "1080p" ? 1080 : 720;
  switch (aspectRatio) {
    case "9:16":
      return shortSide === 1080
        ? { width: 1080, height: 1920 }
        : { width: 720, height: 1280 };
    case "1:1":
      return { width: shortSide, height: shortSide };
    case "16:9":
      return shortSide === 1080
        ? { width: 1920, height: 1080 }
        : { width: 1280, height: 720 };
    case "4:5":
      return shortSide === 1080
        ? { width: 1080, height: 1350 }
        : { width: 720, height: 900 };
  }
}

function safeHex(val: string | undefined, fallback: string): string {
  if (val && HEX_COLOR_RE.test(val.trim())) return val.trim().toUpperCase();
  return fallback;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function easeOutCubic(t: number): number {
  const x = clamp(t, 0, 1);
  return 1 - Math.pow(1 - x, 3);
}

function easeInOutCubic(t: number): number {
  const x = clamp(t, 0, 1);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

function hexToRgba(hex: string, alpha: number): string {
  const h = safeHex(hex, "#141619").slice(1);
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${clamp(alpha, 0, 1)})`;
}

function splitGraphemes(text: string): string[] {
  if (typeof Intl !== "undefined" && "Segmenter" in Intl) {
    try {
      const seg = new Intl.Segmenter("bn", { granularity: "grapheme" });
      return Array.from(seg.segment(text), (s) => s.segment);
    } catch {
      // Fallback below
    }
  }
  return Array.from(text);
}

function containsBengali(text: string): boolean {
  return BENGALI_CHAR_RE.test(text);
}

function buildFontString(
  weight: number,
  sizePx: number,
  text: string,
  preferHeading?: string
): string {
  const { sans, bengali } = getResolvedFontFamilies();
  if (containsBengali(text)) {
    return `${weight} ${Math.round(sizePx)}px ${bengali}`;
  }
  if (preferHeading && preferHeading.toLowerCase().includes("mono")) {
    return `${weight} ${Math.round(sizePx)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  }
  return `${weight} ${Math.round(sizePx)}px ${sans}`;
}

/**
 * Deterministic normalization so missing Skill tokens or slightly irregular scene boundaries
 * always produce clean, valid frames without modifying caller state.
 */
export function normalizeScenePlanForRender(
  plan: ScenePlanV1,
  skillSnapshot?: SkillSnapshot | null
): ScenePlanV1 {
  const sp = skillSnapshot?.styleParams;
  const st = {
    backgroundColor: safeHex(
      plan.styleTokens?.backgroundColor || sp?.backgroundColor,
      "#111315"
    ),
    surfaceColor: safeHex(plan.styleTokens?.surfaceColor, "#1B1E22"),
    primaryTextColor: safeHex(
      plan.styleTokens?.primaryTextColor || sp?.primaryColor,
      "#F3F4F6"
    ),
    secondaryTextColor: safeHex(
      plan.styleTokens?.secondaryTextColor || sp?.secondaryColor,
      "#9CA3AF"
    ),
    accentColor: safeHex(
      plan.styleTokens?.accentColor || sp?.accentColor,
      "#5B8DEF"
    ),
    englishFont: plan.styleTokens?.englishFont || sp?.englishFont || "Inter",
    bengaliFont:
      plan.styleTokens?.bengaliFont || sp?.bengaliFont || "Noto Sans Bengali",
    headingFont: plan.styleTokens?.headingFont || sp?.headingFont || "Inter",
    captionFont: plan.styleTokens?.captionFont || sp?.captionFont || "Inter",
    pacing: plan.styleTokens?.pacing || sp?.pacing || "balanced",
    captionStyle:
      plan.styleTokens?.captionStyle || sp?.captionStyle || "minimal",
    transitionStyle: plan.styleTokens?.transitionStyle || "fade",
  };

  const durationSeconds = Math.max(
    1,
    Number(plan.meta?.durationSeconds) || 10
  );

  const scenes: ScenePlanScene[] = (plan.scenes || []).map((sc, idx) => ({
    ...sc,
    index: typeof sc.index === "number" ? sc.index : idx,
    backgroundColor: safeHex(sc.backgroundColor, st.backgroundColor),
    transitionIn: (sc.transitionIn || "fade") as AllowedTransition,
    layers: (sc.layers || []).map((layer, lIdx) => ({
      ...layer,
      id: layer.id || `layer_${idx}_${lIdx}`,
      color: layer.color ? safeHex(layer.color, st.primaryTextColor) : undefined,
      startOffset: Math.max(0, Number(layer.startOffset) || 0),
      duration: Math.max(0.25, Number(layer.duration) || 1.2),
    })),
  }));

  return {
    ...plan,
    meta: {
      ...plan.meta,
      durationSeconds,
    },
    styleTokens: st,
    scenes,
    captionCues: plan.captionCues || [],
    soundCues: plan.soundCues || [],
  };
}

function wrapTextLines(
  ctx: CanvasContext2DLike,
  text: string,
  maxWidth: number
): string[] {
  const paragraphs = text.replace(/\r\n/g, "\n").split("\n");
  const lines: string[] = [];

  for (const para of paragraphs) {
    const trimmed = para.trim();
    if (!trimmed) {
      lines.push("");
      continue;
    }
    const words = trimmed.split(/\s+/);
    let current = "";
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (ctx.measureText(candidate).width <= maxWidth) {
        current = candidate;
      } else {
        if (current) {
          lines.push(current);
          current = word;
        } else {
          // Grapheme-safe hard break for extra-long single tokens
          let chunk = "";
          for (const g of splitGraphemes(word)) {
            if (ctx.measureText(chunk + g).width > maxWidth && chunk) {
              lines.push(chunk);
              chunk = g;
            } else {
              chunk += g;
            }
          }
          current = chunk;
        }
      }
    }
    if (current) lines.push(current);
  }
  return lines;
}

function getTransitionDuration(pacing: "slow" | "balanced" | "fast"): number {
  if (pacing === "slow") return 0.72;
  if (pacing === "fast") return 0.28;
  return 0.45;
}

function drawDeterministicIcon(
  ctx: CanvasContext2DLike,
  hint: string,
  cx: number,
  cy: number,
  size: number,
  color: string
) {
  const norm = hint.toLowerCase();
  const r = size * 0.42;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = Math.max(2, size * 0.08);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  if (norm.includes("check") || norm.includes("verify") || norm.includes("done")) {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx - r * 0.42, cy + r * 0.04);
    ctx.lineTo(cx - r * 0.08, cy + r * 0.36);
    ctx.lineTo(cx + r * 0.46, cy - r * 0.32);
    ctx.stroke();
  } else if (norm.includes("arrow") || norm.includes("next")) {
    ctx.beginPath();
    ctx.moveTo(cx - r * 0.65, cy);
    ctx.lineTo(cx + r * 0.6, cy);
    ctx.moveTo(cx + r * 0.16, cy - r * 0.45);
    ctx.lineTo(cx + r * 0.62, cy);
    ctx.lineTo(cx + r * 0.16, cy + r * 0.45);
    ctx.stroke();
  } else if (norm.includes("play") || norm.includes("video")) {
    ctx.beginPath();
    ctx.moveTo(cx - r * 0.4, cy - r * 0.55);
    ctx.lineTo(cx + r * 0.62, cy);
    ctx.lineTo(cx - r * 0.4, cy + r * 0.55);
    ctx.closePath();
    ctx.fill();
  } else if (norm.includes("clock") || norm.includes("time")) {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.moveTo(cx, cy - r * 0.52);
    ctx.lineTo(cx, cy);
    ctx.lineTo(cx + r * 0.38, cy + r * 0.2);
    ctx.stroke();
  } else if (norm.includes("quote") || norm.includes("note")) {
    ctx.beginPath();
    ctx.roundRect(cx - r * 0.58, cy - r * 0.58, r * 1.16, r * 1.16, r * 0.24);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx - r * 0.28, cy - r * 0.14);
    ctx.lineTo(cx + r * 0.28, cy - r * 0.14);
    ctx.moveTo(cx - r * 0.28, cy + r * 0.18);
    ctx.lineTo(cx + r * 0.18, cy + r * 0.18);
    ctx.stroke();
  } else {
    // 4-point clean geometric spark / diamond
    ctx.beginPath();
    ctx.moveTo(cx, cy - r);
    ctx.lineTo(cx + r * 0.28, cy - r * 0.28);
    ctx.lineTo(cx + r, cy);
    ctx.lineTo(cx + r * 0.28, cy + r * 0.28);
    ctx.lineTo(cx, cy + r);
    ctx.lineTo(cx - r * 0.28, cy + r * 0.28);
    ctx.lineTo(cx - r, cy);
    ctx.lineTo(cx - r * 0.28, cy - r * 0.28);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function getAnchorBox(
  position: ScenePlanLayer["position"],
  width: number,
  height: number,
  captionsActive: boolean
): { x: number; y: number; maxW: number; align: CanvasTextAlign } {
  const padX = Math.round(width * 0.085);
  const usableW = width - padX * 2;
  const bottomReserve = captionsActive ? height * 0.19 : height * 0.1;

  switch (position) {
    case "top":
      return { x: width / 2, y: height * 0.16, maxW: usableW, align: "center" };
    case "bottom":
      return {
        x: width / 2,
        y: height - bottomReserve - height * 0.09,
        maxW: usableW,
        align: "center",
      };
    case "left":
      return { x: padX, y: height * 0.44, maxW: usableW * 0.86, align: "left" };
    case "right":
      return {
        x: width - padX,
        y: height * 0.44,
        maxW: usableW * 0.86,
        align: "right",
      };
    case "full":
      return { x: width / 2, y: height * 0.42, maxW: usableW, align: "center" };
    case "center":
    default:
      return { x: width / 2, y: height * 0.44, maxW: usableW, align: "center" };
  }
}

function computeLayerMotion(
  anim: AllowedAnimation,
  rawProgress: number,
  width: number,
  height: number
): {
  alpha: number;
  dx: number;
  dy: number;
  scale: number;
  wipeRatio: number | null;
} {
  const p = easeOutCubic(clamp(rawProgress, 0, 1));
  switch (anim) {
    case "fade":
      return { alpha: p, dx: 0, dy: 0, scale: 1, wipeRatio: null };
    case "slide":
      return {
        alpha: clamp(p * 1.35, 0, 1),
        dx: 0,
        dy: (1 - p) * height * 0.045,
        scale: 1,
        wipeRatio: null,
      };
    case "scale":
      return {
        alpha: clamp(p * 1.4, 0, 1),
        dx: 0,
        dy: 0,
        scale: 0.88 + 0.12 * p,
        wipeRatio: null,
      };
    case "wipe":
      return {
        alpha: 1,
        dx: 0,
        dy: 0,
        scale: 1,
        wipeRatio: p,
      };
    case "kinetic_text":
      return {
        alpha: clamp(p * 1.6, 0, 1),
        dx: (1 - p) * width * 0.025,
        dy: (1 - p) * height * 0.02,
        scale: 0.94 + 0.06 * p,
        wipeRatio: null,
      };
    case "stagger":
    case "typewriter":
    default:
      return {
        alpha: clamp(p * 1.5, 0, 1),
        dx: 0,
        dy: (1 - p) * height * 0.015,
        scale: 1,
        wipeRatio: null,
      };
  }
}

function drawSceneContent(
  ctx: CanvasContext2DLike,
  plan: ScenePlanV1,
  scene: ScenePlanScene,
  localTime: number,
  opts: RenderFrameOptions & { captionsActive: boolean }
) {
  const { width, height, captionsActive } = opts;
  const st = plan.styleTokens;
  const isPortrait = height > width;
  const minDim = Math.min(width, height);

  // 1. Flat solid background (strictly gradient-free)
  ctx.fillStyle = safeHex(scene.backgroundColor, st.backgroundColor);
  ctx.fillRect(0, 0, width, height);

  // Subtle geometric framing line for editorial clarity
  if (!opts.lowDetail) {
    ctx.save();
    ctx.strokeStyle = hexToRgba(st.secondaryTextColor, 0.12);
    ctx.lineWidth = Math.max(1, minDim * 0.002);
    const inset = Math.round(minDim * 0.045);
    ctx.strokeRect(inset, inset, width - inset * 2, height - inset * 2);
    ctx.restore();
  }

  // Track vertical stack offsets per position bucket so multiple text layers in same slot never collide
  const roleOrder = {
    backdrop: 0,
    accent: 1,
    headline: 2,
    subheadline: 3,
    body: 4,
    caption: 5,
  } as const;

  const sortedLayers = [...scene.layers].sort(
    (a, b) => (roleOrder[a.role] ?? 3) - (roleOrder[b.role] ?? 3)
  );

  // Precompute stacked text geometry for centered/stacked layers
  let centerCursorOffset = 0;

  for (let i = 0; i < sortedLayers.length; i++) {
    const layer = sortedLayers[i];
    const animDur = clamp(
      layer.duration *
        (st.pacing === "fast" ? 0.55 : st.pacing === "slow" ? 0.95 : 0.75),
      0.22,
      2.0
    );
    const staggerDelay =
      layer.animation === "stagger" ? i * 0.14 : 0;
    const elapsed = localTime - (layer.startOffset + staggerDelay);
    if (elapsed < -0.02) continue;

    const progress = clamp(elapsed / animDur, 0, 1);
    const motion = computeLayerMotion(layer.animation, progress, width, height);
    const layerColor = safeHex(
      layer.color,
      layer.role === "accent"
        ? st.accentColor
        : layer.role === "subheadline" || layer.role === "body"
        ? st.secondaryTextColor
        : st.primaryTextColor
    );

    if (layer.type === "background") {
      ctx.save();
      ctx.globalAlpha = 0.24 * motion.alpha;
      ctx.fillStyle = safeHex(layer.color, st.surfaceColor);
      const pad = Math.round(minDim * 0.07);
      ctx.beginPath();
      ctx.roundRect(
        pad,
        pad,
        width - pad * 2,
        height - pad * 2,
        Math.round(minDim * 0.028)
      );
      ctx.fill();
      ctx.restore();
      continue;
    }

    if (layer.type === "shape") {
      const box = getAnchorBox(layer.position, width, height, captionsActive);
      const shapeW =
        layer.position === "full"
          ? width * 0.84
          : clamp(minDim * 0.72, 180, width * 0.84);
      const shapeH =
        layer.role === "backdrop"
          ? height * (isPortrait ? 0.34 : 0.44)
          : minDim * 0.12;
      const sx =
        box.align === "left"
          ? box.x
          : box.align === "right"
          ? box.x - shapeW
          : box.x - shapeW / 2;
      const sy = box.y - shapeH * 0.35 + motion.dy;

      ctx.save();
      ctx.globalAlpha =
        (layer.role === "backdrop" ? 0.85 : 0.22) * motion.alpha;
      ctx.fillStyle = safeHex(layer.color, st.surfaceColor);
      ctx.strokeStyle = hexToRgba(st.accentColor, 0.35);
      ctx.lineWidth = Math.max(1.5, minDim * 0.0028);
      ctx.translate(sx + shapeW / 2, sy + shapeH / 2);
      ctx.scale(motion.scale, motion.scale);
      ctx.beginPath();
      ctx.roundRect(
        -shapeW / 2,
        -shapeH / 2,
        shapeW,
        shapeH,
        Math.round(minDim * 0.022)
      );
      ctx.fill();
      ctx.stroke();
      ctx.restore();
      continue;
    }

    if (layer.type === "line") {
      const box = getAnchorBox(layer.position, width, height, captionsActive);
      const lineLen = minDim * 0.28 * easeOutCubic(progress);
      const yPos =
        layer.position === "top"
          ? height * 0.11
          : layer.position === "bottom"
          ? height * (captionsActive ? 0.76 : 0.86)
          : box.y - minDim * 0.08;
      const xStart =
        box.align === "left"
          ? box.x
          : box.align === "right"
          ? box.x - lineLen
          : box.x - lineLen / 2;

      ctx.save();
      ctx.globalAlpha = motion.alpha;
      ctx.strokeStyle = safeHex(layer.color, st.accentColor);
      ctx.lineWidth = Math.max(2.5, minDim * 0.006);
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(xStart, yPos + motion.dy);
      ctx.lineTo(xStart + lineLen, yPos + motion.dy);
      ctx.stroke();
      ctx.restore();
      continue;
    }

    if (layer.type === "icon") {
      const box = getAnchorBox(layer.position, width, height, captionsActive);
      const iconSize = minDim * 0.075;
      const ix =
        box.align === "left"
          ? box.x + iconSize * 0.5
          : box.align === "right"
          ? box.x - iconSize * 0.5
          : box.x;
      const iy =
        (layer.position === "center"
          ? height * 0.24
          : box.y - minDim * 0.09) + motion.dy;

      ctx.save();
      ctx.globalAlpha = motion.alpha;
      ctx.translate(ix, iy);
      ctx.scale(motion.scale, motion.scale);
      drawDeterministicIcon(ctx, layer.content, 0, 0, iconSize, layerColor);
      ctx.restore();
      continue;
    }

    // Text layer (Bengali-safe + grapheme-safe typewriter + multi-line wrapping)
    const rawText = (layer.content || "").trim();
    if (!rawText) continue;

    let displayText = rawText;
    if (layer.animation === "typewriter") {
      const graphemes = splitGraphemes(rawText);
      const visibleCount = Math.max(
        1,
        Math.round(graphemes.length * clamp(progress, 0, 1))
      );
      displayText = graphemes.slice(0, visibleCount).join("");
    }

    const isBengali = containsBengali(rawText);
    const baseSize =
      layer.role === "headline"
        ? minDim * (isPortrait ? 0.074 : 0.068)
        : layer.role === "subheadline"
        ? minDim * (isPortrait ? 0.044 : 0.041)
        : layer.role === "accent"
        ? minDim * 0.032
        : minDim * 0.036;

    const weight =
      layer.role === "headline" ? 700 : layer.role === "subheadline" ? 600 : 500;
    const fontStr = buildFontString(weight, baseSize, rawText, st.headingFont);
    ctx.font = fontStr;

    const anchor = getAnchorBox(layer.position, width, height, captionsActive);
    // Measure full text lines upfront so layout never jitters during typewriter
    const fullLines = wrapTextLines(ctx, rawText, anchor.maxW);
    const activeLines =
      layer.animation === "typewriter"
        ? wrapTextLines(ctx, displayText, anchor.maxW)
        : fullLines;

    // Generous 1.62 line height for Bengali matras/vowel signs, 1.32 for Latin
    const lineHeight = baseSize * (isBengali ? 1.62 : 1.32);
    const blockHeight = fullLines.length * lineHeight;

    let startY = anchor.y;
    if (layer.position === "center" || layer.position === "full") {
      startY = height * 0.34 + centerCursorOffset;
      centerCursorOffset += blockHeight + minDim * 0.035;
    } else if (layer.role === "subheadline") {
      startY += minDim * 0.09;
    } else if (layer.role === "body") {
      startY += minDim * 0.14;
    }

    ctx.save();
    ctx.globalAlpha = motion.alpha;
    ctx.font = fontStr;
    ctx.textAlign = anchor.align;
    ctx.textBaseline = "top";
    ctx.fillStyle = layerColor;

    if (motion.wipeRatio !== null) {
      const clipH = Math.max(2, (blockHeight + lineHeight * 0.35) * motion.wipeRatio);
      ctx.beginPath();
      ctx.rect(0, startY - lineHeight * 0.15, width, clipH);
      ctx.clip();
    }

    // Accent badge line when role === 'accent'
    if (layer.role === "accent" && activeLines.length === 1) {
      const tw = ctx.measureText(activeLines[0]).width;
      const padX = baseSize * 0.55;
      const padY = baseSize * 0.25;
      const pillW = tw + padX * 2;
      const pillH = lineHeight + padY * 1.1;
      const px =
        anchor.align === "center"
          ? anchor.x - pillW / 2
          : anchor.align === "right"
          ? anchor.x - pillW
          : anchor.x;
      ctx.fillStyle = hexToRgba(st.accentColor, 0.16);
      ctx.strokeStyle = hexToRgba(st.accentColor, 0.5);
      ctx.lineWidth = Math.max(1.25, minDim * 0.0022);
      ctx.beginPath();
      ctx.roundRect(
        px + motion.dx,
        startY - padY * 0.4 + motion.dy,
        pillW,
        pillH,
        Math.round(minDim * 0.014)
      );
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = st.accentColor;
    }

    const lineStagger = layer.animation === "stagger";
    activeLines.forEach((line, lIdx) => {
      if (!line) return;
      const lineAlpha = lineStagger
        ? clamp((elapsed - lIdx * 0.12) / 0.3, 0, 1)
        : 1;
      if (lineAlpha <= 0) return;

      const drawX = anchor.x + motion.dx;
      const drawY = startY + lIdx * lineHeight + motion.dy;
      ctx.save();
      ctx.globalAlpha = motion.alpha * lineAlpha;
      if (motion.scale !== 1) {
        ctx.translate(drawX, drawY + lineHeight * 0.5);
        ctx.scale(motion.scale, motion.scale);
        ctx.fillText(line, 0, -lineHeight * 0.5);
      } else {
        ctx.fillText(line, drawX, drawY);
      }
      ctx.restore();
    });

    ctx.restore();
  }
}

function drawCaptionOverlay(
  ctx: CanvasContext2DLike,
  plan: ScenePlanV1,
  timeSec: number,
  width: number,
  height: number
) {
  const cue = plan.captionCues.find(
    (c) => timeSec >= c.startTime && timeSec <= c.endTime
  );
  if (!cue || !cue.text.trim()) return;

  const st = plan.styleTokens;
  const minDim = Math.min(width, height);
  const text = cue.text.trim();
  const isBengali = containsBengali(text);
  const isBoldStyle =
    st.captionStyle === "bold" || st.captionStyle === "highlighted_keywords";

  const fontSize = minDim * (isBoldStyle ? 0.039 : 0.035);
  const weight = isBoldStyle ? 700 : 600;
  ctx.font = buildFontString(weight, fontSize, text, st.captionFont);

  const maxBoxW = width * 0.84;
  const lines = wrapTextLines(ctx, text, maxBoxW - minDim * 0.06).slice(0, 3);
  if (lines.length === 0) return;

  const lineHeight = fontSize * (isBengali ? 1.62 : 1.35);
  let longestLineW = 0;
  for (const line of lines) {
    longestLineW = Math.max(longestLineW, ctx.measureText(line).width);
  }

  const padX = minDim * 0.032;
  const padY = minDim * 0.02;
  const boxW = Math.min(maxBoxW, longestLineW + padX * 2);
  const boxH = lines.length * lineHeight + padY * 1.7;
  const boxX = (width - boxW) / 2;
  const boxY = height - minDim * 0.07 - boxH;

  // Fade gently at cue edges
  const edgeIn = clamp((timeSec - cue.startTime) / 0.14, 0, 1);
  const edgeOut = clamp((cue.endTime - timeSec) / 0.14, 0, 1);
  const cueAlpha = Math.min(edgeIn, edgeOut);

  ctx.save();
  ctx.globalAlpha = cueAlpha;

  ctx.fillStyle = hexToRgba("#0D0E10", 0.86);
  ctx.strokeStyle = hexToRgba(st.secondaryTextColor, 0.28);
  ctx.lineWidth = Math.max(1, minDim * 0.002);
  ctx.beginPath();
  ctx.roundRect(boxX, boxY, boxW, boxH, Math.round(minDim * 0.018));
  ctx.fill();
  ctx.stroke();

  ctx.font = buildFontString(weight, fontSize, text, st.captionFont);
  ctx.textBaseline = "top";

  const highlights = new Set(
    (cue.highlightWords || []).map((w) => w.trim().toLowerCase()).filter(Boolean)
  );

  lines.forEach((line, lIdx) => {
    const y = boxY + padY * 0.9 + lIdx * lineHeight;
    if (highlights.size === 0 || st.captionStyle === "minimal") {
      ctx.textAlign = "center";
      ctx.fillStyle = "#F5F7FA";
      ctx.fillText(line, width / 2, y);
      return;
    }

    // Highlight individual matching words cleanly with accent color
    const words = line.split(/(\s+)/);
    const totalW = ctx.measureText(line).width;
    let cursorX = (width - totalW) / 2;
    ctx.textAlign = "left";
    for (const token of words) {
      const stripped = token.replace(/[.,!?;:"'()।]/g, "").toLowerCase();
      ctx.fillStyle = highlights.has(stripped) ? st.accentColor : "#F5F7FA";
      ctx.fillText(token, cursorX, y);
      cursorX += ctx.measureText(token).width;
    }
  });

  ctx.restore();
}

/**
 * Pure deterministic render function: given a Scene Plan and a timestamp (seconds),
 * draws the exact deterministic video frame on the provided 2D canvas context.
 */
export function renderScenePlanFrame(
  ctx: CanvasContext2DLike,
  rawPlan: ScenePlanV1,
  timeSec: number,
  options: RenderFrameOptions
): void {
  const plan = normalizeScenePlanForRender(rawPlan, options.skillSnapshot);
  const { width, height } = options;
  const captionsEnabled = options.captionsEnabled !== false;
  const duration = Math.max(0.1, plan.meta.durationSeconds);
  const t = clamp(timeSec, 0, duration);

  const scenes = plan.scenes;
  if (scenes.length === 0) {
    ctx.fillStyle = plan.styleTokens.backgroundColor;
    ctx.fillRect(0, 0, width, height);
    return;
  }

  let activeIdx = scenes.findIndex(
    (sc) => t >= sc.startTime && t < sc.endTime
  );
  if (activeIdx === -1) {
    activeIdx = t >= scenes[scenes.length - 1].endTime ? scenes.length - 1 : 0;
  }

  const activeScene = scenes[activeIdx];
  const prevScene = activeIdx > 0 ? scenes[activeIdx - 1] : null;
  const transDur = getTransitionDuration(plan.styleTokens.pacing);
  const timeIntoScene = Math.max(0, t - activeScene.startTime);

  const inTransition =
    Boolean(prevScene) &&
    activeScene.transitionIn !== "none" &&
    timeIntoScene < transDur &&
    !options.lowDetail;

  if (inTransition && prevScene) {
    const tp = easeInOutCubic(timeIntoScene / transDur);
    drawSceneContent(ctx, plan, prevScene, prevScene.endTime - prevScene.startTime, {
      ...options,
      captionsActive: captionsEnabled && plan.captionCues.length > 0,
    });

    ctx.save();
    if (activeScene.transitionIn === "fade") {
      ctx.globalAlpha = tp;
    } else if (activeScene.transitionIn === "slide") {
      ctx.translate((1 - tp) * width, 0);
    } else if (activeScene.transitionIn === "wipe") {
      ctx.beginPath();
      ctx.rect(0, 0, width * tp, height);
      ctx.clip();
    } else if (activeScene.transitionIn === "scale") {
      ctx.globalAlpha = tp;
      ctx.translate(width / 2, height / 2);
      ctx.scale(0.92 + 0.08 * tp, 0.92 + 0.08 * tp);
      ctx.translate(-width / 2, -height / 2);
    } else {
      ctx.globalAlpha = tp;
    }

    drawSceneContent(ctx, plan, activeScene, timeIntoScene, {
      ...options,
      captionsActive: captionsEnabled && plan.captionCues.length > 0,
    });
    ctx.restore();
  } else {
    drawSceneContent(ctx, plan, activeScene, timeIntoScene, {
      ...options,
      captionsActive: captionsEnabled && plan.captionCues.length > 0,
    });
  }

  if (captionsEnabled && plan.captionCues.length > 0) {
    drawCaptionOverlay(ctx, plan, t, width, height);
  }
}
