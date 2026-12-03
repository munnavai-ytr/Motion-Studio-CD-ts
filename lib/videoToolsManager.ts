"use client";

import { ensureRenderFontsLoaded } from "./scenePlanRenderer";
import {
  detectExportCapabilities,
  type DeviceExportCapabilities,
} from "./videoExporter";

const FONT_CACHE_NAME = "motion-studio-font-cache-v1";
const TOOLS_META_KEY = "motion-studio-video-tools-meta-v1";

export type VideoToolInstallState =
  | "not_verified"
  | "verifying"
  | "ready"
  | "interrupted"
  | "error";

export interface VideoToolStatus {
  id: "typography_pack" | "browser_export_engine";
  name: string;
  description: string;
  installState: VideoToolInstallState;
  measuredBytes: number | null;
  sizeNote: string;
  verifiedAt: number | null;
  detailMessage: string;
  removable: boolean;
}

export interface VideoToolsSnapshot {
  plainNotice: string;
  tools: VideoToolStatus[];
  capabilities: DeviceExportCapabilities | null;
}

interface PersistedToolsMeta {
  fontsVerifiedAt?: number | null;
  fontsMeasuredBytes?: number | null;
  fontsInterrupted?: boolean;
  fontsError?: string;
  engineVerifiedAt?: number | null;
}

function readMeta(): PersistedToolsMeta {
  if (typeof window === "undefined") return {};
  try {
    const raw = localStorage.getItem(TOOLS_META_KEY);
    return raw ? (JSON.parse(raw) as PersistedToolsMeta) : {};
  } catch {
    return {};
  }
}

function writeMeta(patch: Partial<PersistedToolsMeta>): void {
  if (typeof window === "undefined") return;
  try {
    const next = { ...readMeta(), ...patch };
    localStorage.setItem(TOOLS_META_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage limits
  }
}

export function formatToolBytes(bytes: number | null): string {
  if (bytes === null || bytes <= 0) return "0 KB";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

async function measureCachedFontBytes(): Promise<number | null> {
  if (typeof window === "undefined" || !("caches" in window)) return null;
  try {
    const hasCache = await caches.has(FONT_CACHE_NAME);
    if (!hasCache) return null;
    const cache = await caches.open(FONT_CACHE_NAME);
    const keys = await cache.keys();
    let total = 0;
    for (const req of keys) {
      const resp = await cache.match(req);
      if (!resp) continue;
      const cl = resp.headers.get("content-length");
      if (cl && Number.isFinite(Number(cl))) {
        total += Number(cl);
      } else {
        try {
          const buf = await resp.clone().arrayBuffer();
          total += buf.byteLength;
        } catch {
          // Opaque response size cannot be read
        }
      }
    }
    return total > 0 ? total : null;
  } catch {
    return null;
  }
}

export async function verifyAndCacheTypographyPack(
  signal?: AbortSignal
): Promise<{
  ok: boolean;
  measuredBytes: number | null;
  detailMessage: string;
}> {
  if (typeof window === "undefined") {
    return {
      ok: false,
      measuredBytes: null,
      detailMessage: "Only runs in the browser.",
    };
  }

  writeMeta({ fontsInterrupted: true, fontsError: undefined });

  try {
    if (signal?.aborted) {
      throw new DOMException("Verification paused", "AbortError");
    }

    await ensureRenderFontsLoaded();

    if (signal?.aborted) {
      throw new DOMException("Verification paused", "AbortError");
    }

    let loadedFaces = 0;
    let hasBengali = false;
    let hasInter = false;
    if (typeof document !== "undefined" && document.fonts) {
      for (const face of document.fonts) {
        if (face.status === "loaded") {
          loadedFaces += 1;
          const fam = face.family.toLowerCase();
          if (fam.includes("bengali")) hasBengali = true;
          if (fam.includes("inter")) hasInter = true;
        }
      }
    }

    let measuredBytes: number | null = null;
    if ("caches" in window && typeof document !== "undefined") {
      try {
        const cache = await caches.open(FONT_CACHE_NAME);
        const fontUrls = new Set<string>();

        for (const sheet of Array.from(document.styleSheets)) {
          try {
            for (const rule of Array.from(sheet.cssRules || [])) {
              if (rule instanceof CSSFontFaceRule) {
                const src = rule.style.getPropertyValue("src") || "";
                const matches = src.matchAll(/url\(["']?([^"')]+)["']?\)/g);
                for (const m of matches) {
                  if (m[1] && !m[1].startsWith("data:")) {
                    fontUrls.add(new URL(m[1], window.location.href).href);
                  }
                }
              }
            }
          } catch {
            // Ignore cross-origin stylesheet restrictions
          }
        }

        for (const url of fontUrls) {
          if (signal?.aborted) break;
          const existing = await cache.match(url);
          if (!existing) {
            const resp = await fetch(url, { signal });
            if (resp.ok) {
              await cache.put(url, resp);
            }
          }
        }
        measuredBytes = await measureCachedFontBytes();
      } catch {
        // Optional Cache API
      }
    }

    if (signal?.aborted) {
      throw new DOMException("Verification paused", "AbortError");
    }

    const detail = `Verified ${loadedFaces} active font face${loadedFaces === 1 ? "" : "s"} (${
      hasInter ? "Inter ready" : "Sans fallback"
    }, ${hasBengali ? "Noto Sans Bengali ready" : "System Bengali fallback"}).`;

    writeMeta({
      fontsVerifiedAt: Date.now(),
      fontsMeasuredBytes: measuredBytes,
      fontsInterrupted: false,
      fontsError: undefined,
    });

    return {
      ok: true,
      measuredBytes,
      detailMessage: detail,
    };
  } catch (err) {
    const aborted = err instanceof DOMException && err.name === "AbortError";
    const msg =
      err instanceof Error ? err.message : "Could not verify font assets.";
    writeMeta({
      fontsInterrupted: aborted,
      fontsError: aborted ? "Paused before verification finished." : msg,
    });
    return {
      ok: false,
      measuredBytes: null,
      detailMessage: aborted
        ? "Verification paused — tap Resume to finish."
        : msg,
    };
  }
}

export async function removeCachedTypographyPack(): Promise<void> {
  if (typeof window !== "undefined" && "caches" in window) {
    await caches.delete(FONT_CACHE_NAME).catch(() => {});
  }
  writeMeta({
    fontsVerifiedAt: null,
    fontsMeasuredBytes: null,
    fontsInterrupted: false,
    fontsError: undefined,
  });
}

export async function verifyBrowserExportEngine(): Promise<{
  ok: boolean;
  capabilities: DeviceExportCapabilities;
  detailMessage: string;
}> {
  const caps = await detectExportCapabilities(true);
  let workerReady = caps.offscreenWorkerAvailable;

  if (workerReady && typeof Worker !== "undefined") {
    try {
      const worker = new Worker(
        new URL("../workers/render.worker.ts", import.meta.url)
      );
      worker.terminate();
    } catch {
      workerReady = false;
    }
  }

  writeMeta({ engineVerifiedAt: Date.now() });

  const detail = [
    caps.h264SupportedAny
      ? "Hardware H.264 MP4 available (WebCodecs + mp4-muxer)"
      : caps.webCodecsAvailable
      ? "WebM fallback active via WebCodecs + webm-muxer (H.264 unavailable)"
      : caps.mediaRecorderAvailable
      ? "Browser MediaRecorder WebM fallback active (WebCodecs unavailable)"
      : "No video encoder detected in this browser",
    workerReady
      ? "Background Worker + OffscreenCanvas ready"
      : "Main-thread chunked render fallback",
  ].join(" · ");

  return {
    ok: caps.webCodecsAvailable || caps.mediaRecorderAvailable,
    capabilities: caps,
    detailMessage: detail,
  };
}

export async function getVideoToolsSnapshot(): Promise<VideoToolsSnapshot> {
  const meta = readMeta();
  const caps = await detectExportCapabilities(false);
  const cachedFontBytes = await measureCachedFontBytes();

  const fontBytes = cachedFontBytes ?? meta.fontsMeasuredBytes ?? null;
  const fontsReady = Boolean(meta.fontsVerifiedAt && !meta.fontsInterrupted);

  const fontStatus: VideoToolStatus = {
    id: "typography_pack",
    name: "Canvas Typography Pack (Inter & Noto Sans Bengali)",
    description:
      "Preloads and verifies English and Bengali font faces for deterministic Canvas framing and vowel-safe shaping.",
    installState: meta.fontsError
      ? meta.fontsInterrupted
        ? "interrupted"
        : "error"
      : fontsReady
      ? "ready"
      : meta.fontsInterrupted
      ? "interrupted"
      : "not_verified",
    measuredBytes: fontBytes,
    sizeNote:
      fontBytes !== null
        ? `${formatToolBytes(fontBytes)} cached`
        : "Browser font cache (managed automatically)",
    verifiedAt: meta.fontsVerifiedAt ?? null,
    detailMessage: meta.fontsError
      ? meta.fontsError
      : fontsReady
      ? "Verified and ready for Canvas rendering."
      : "Verify font faces before exporting to guarantee crisp Bengali shaping.",
    removable: true,
  };

  const engineReady =
    Boolean(meta.engineVerifiedAt) &&
    (caps.webCodecsAvailable || caps.mediaRecorderAvailable);

  const engineStatus: VideoToolStatus = {
    id: "browser_export_engine",
    name: "On-Device Render & Muxer Engine",
    description:
      "Uses built-in Canvas 2D, WebAudio, WebCodecs hardware encoding, and lightweight bundled mp4-muxer / webm-muxer modules.",
    installState:
      !caps.webCodecsAvailable && !caps.mediaRecorderAvailable
        ? "error"
        : engineReady
        ? "ready"
        : "not_verified",
    measuredBytes: null,
    sizeNote: "Bundled · 0 MB extra native download",
    verifiedAt: meta.engineVerifiedAt ?? null,
    detailMessage: caps.summaryMessage,
    removable: false,
  };

  return {
    plainNotice:
      "Motion Studio renders and mixes video natively with browser Canvas 2D, WebAudio, and WebCodecs. No heavy external binaries or multi-hundred-MB downloads are required.",
    tools: [fontStatus, engineStatus],
    capabilities: caps,
  };
}

export async function prepareAllVideoTools(
  onStatus?: (message: string) => void
): Promise<VideoToolsSnapshot> {
  onStatus?.("Verifying Inter & Noto Sans Bengali typography...");
  await verifyAndCacheTypographyPack();
  onStatus?.("Probing device WebCodecs & worker capabilities...");
  await verifyBrowserExportEngine();
  return getVideoToolsSnapshot();
}
