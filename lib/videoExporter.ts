"use client";

import {
  Muxer as Mp4Muxer,
  ArrayBufferTarget as Mp4ArrayBufferTarget,
} from "mp4-muxer";
import {
  Muxer as WebmMuxer,
  ArrayBufferTarget as WebmArrayBufferTarget,
} from "webm-muxer";
import { renderOfflineMixAudioBuffer } from "./audioEngine";
import type { ScenePlanV1 } from "./scenePlan";
import {
  ensureRenderFontsLoaded,
  getCanvasDimensions,
  normalizeScenePlanForRender,
  renderScenePlanFrame,
  type RenderAspectRatio,
  type RenderResolution,
} from "./scenePlanRenderer";
import type { SkillSnapshot } from "./skills";
import type {
  RenderWorkerOutboundMessage,
  WorkerFontDescriptor,
} from "../workers/render.worker";

export type ComboKey = `${"720p" | "1080p"}_${24 | 30 | 60}`;

export interface ComboCapability {
  resolution: RenderResolution;
  fps: 24 | 30 | 60;
  supported: boolean;
  preferredFormat: "mp4" | "webm";
  videoCodec: string;
  audioCodec?: string;
  hardwareAccelerated: boolean;
  reason?: string;
}

export interface DeviceExportCapabilities {
  checkedAt: number;
  webCodecsAvailable: boolean;
  offscreenWorkerAvailable: boolean;
  mediaRecorderAvailable: boolean;
  h264SupportedAny: boolean;
  webmFallbackOnly: boolean;
  summaryMessage: string;
  matrix: Record<ComboKey, ComboCapability>;
}

export interface ExportVideoResult {
  blob: Blob;
  mimeType: string;
  ext: "mp4" | "webm";
  codecUsed: string;
  fallbackNote?: string;
  durationSeconds: number;
  totalFrames: number;
  width: number;
  height: number;
}

let cachedCapabilities: DeviceExportCapabilities | null = null;

function targetBitrate(res: RenderResolution, fps: 24 | 30 | 60): number {
  const base = res === "1080p" ? 6_000_000 : 3_200_000;
  return fps === 60 ? Math.round(base * 1.35) : base;
}

async function probeVideoCodec(
  codecs: string[],
  width: number,
  height: number,
  fps: number,
  bitrate: number
): Promise<{ codec: string; hardwareAccelerated: boolean } | null> {
  if (typeof VideoEncoder === "undefined" || !VideoEncoder.isConfigSupported) {
    return null;
  }

  for (const codec of codecs) {
    try {
      const res = await VideoEncoder.isConfigSupported({
        codec,
        width,
        height,
        bitrate,
        framerate: fps,
        hardwareAcceleration: "prefer-hardware",
      });
      if (res.supported) {
        return { codec, hardwareAccelerated: true };
      }
    } catch {
      // Try next profile
    }
  }

  for (const codec of codecs) {
    try {
      const res = await VideoEncoder.isConfigSupported({
        codec,
        width,
        height,
        bitrate,
        framerate: fps,
        hardwareAcceleration: "no-preference",
      });
      if (res.supported) {
        return { codec, hardwareAccelerated: false };
      }
    } catch {
      // Try next profile
    }
  }

  return null;
}

async function probeAudioCodec(
  codecs: string[],
  sampleRate: number,
  numberOfChannels: number
): Promise<string | undefined> {
  if (typeof AudioEncoder === "undefined" || !AudioEncoder.isConfigSupported) {
    return undefined;
  }
  for (const codec of codecs) {
    try {
      const res = await AudioEncoder.isConfigSupported({
        codec,
        sampleRate,
        numberOfChannels,
        bitrate: 128_000,
      });
      if (res.supported) return codec;
    } catch {
      // Next codec
    }
  }
  return undefined;
}

export async function detectExportCapabilities(
  forceRefresh = false
): Promise<DeviceExportCapabilities> {
  if (cachedCapabilities && !forceRefresh) {
    return cachedCapabilities;
  }

  const webCodecsAvailable =
    typeof VideoEncoder !== "undefined" &&
    typeof VideoFrame !== "undefined" &&
    typeof VideoEncoder.isConfigSupported === "function";

  const offscreenWorkerAvailable =
    typeof Worker !== "undefined" && typeof OffscreenCanvas !== "undefined";

  const mediaRecorderAvailable =
    typeof MediaRecorder !== "undefined" &&
    typeof HTMLCanvasElement !== "undefined" &&
    "captureStream" in HTMLCanvasElement.prototype;

  const [aacCodec, opusCodec] = await Promise.all([
    probeAudioCodec(["mp4a.40.2"], 48000, 2),
    probeAudioCodec(["opus"], 48000, 2),
  ]);

  const h264Profiles = ["avc1.640028", "avc1.4d4028", "avc1.42E01F"];
  const webmProfiles = ["vp09.00.10.08", "vp8"];

  const combos: { resolution: RenderResolution; fps: 24 | 30 | 60 }[] = [
    { resolution: "720p", fps: 24 },
    { resolution: "720p", fps: 30 },
    { resolution: "720p", fps: 60 },
    { resolution: "1080p", fps: 24 },
    { resolution: "1080p", fps: 30 },
    { resolution: "1080p", fps: 60 },
  ];

  const matrix = {} as Record<ComboKey, ComboCapability>;
  let h264SupportedAny = false;
  let anyWebCodecsSupported = false;

  await Promise.all(
    combos.map(async ({ resolution, fps }) => {
      const key: ComboKey = `${resolution}_${fps}`;
      const width = resolution === "1080p" ? 1920 : 1280;
      const height = resolution === "1080p" ? 1080 : 720;
      const bitrate = targetBitrate(resolution, fps);

      if (webCodecsAvailable) {
        const h264 = await probeVideoCodec(
          h264Profiles,
          width,
          height,
          fps,
          bitrate
        );
        if (h264) {
          h264SupportedAny = true;
          anyWebCodecsSupported = true;
          matrix[key] = {
            resolution,
            fps,
            supported: true,
            preferredFormat: "mp4",
            videoCodec: h264.codec,
            audioCodec: aacCodec,
            hardwareAccelerated: h264.hardwareAccelerated,
            reason: h264.hardwareAccelerated
              ? "Hardware H.264 MP4 supported"
              : "H.264 MP4 supported",
          };
          return;
        }

        const vp = await probeVideoCodec(
          webmProfiles,
          width,
          height,
          fps,
          bitrate
        );
        if (vp) {
          anyWebCodecsSupported = true;
          matrix[key] = {
            resolution,
            fps,
            supported: true,
            preferredFormat: "webm",
            videoCodec: vp.codec,
            audioCodec: opusCodec,
            hardwareAccelerated: vp.hardwareAccelerated,
            reason: "H.264 MP4 unavailable; automatic WebM export",
          };
          return;
        }

        matrix[key] = {
          resolution,
          fps,
          supported: false,
          preferredFormat: "webm",
          videoCodec: "",
          hardwareAccelerated: false,
          reason: `${resolution} at ${fps} FPS is unsupported by this device's encoder.`,
        };
        return;
      }

      if (mediaRecorderAvailable) {
        // Fallback browser MediaRecorder works reliably up to 720p/30 or 1080p/30
        const tooHigh = resolution === "1080p" && fps === 60;
        matrix[key] = {
          resolution,
          fps,
          supported: !tooHigh,
          preferredFormat: "webm",
          videoCodec: "mediarecorder",
          hardwareAccelerated: false,
          reason: tooHigh
            ? "1080p 60 FPS requires WebCodecs support."
            : "Browser MediaRecorder WebM fallback",
        };
        return;
      }

      matrix[key] = {
        resolution,
        fps,
        supported: false,
        preferredFormat: "webm",
        videoCodec: "",
        hardwareAccelerated: false,
        reason: "No supported video encoder found on this browser.",
      };
    })
  );

  const webmFallbackOnly = !h264SupportedAny && (anyWebCodecsSupported || mediaRecorderAvailable);

  const summaryMessage = h264SupportedAny
    ? "Hardware H.264 MP4 export ready via WebCodecs."
    : webmFallbackOnly
    ? "H.264 MP4 is not supported on this browser; Motion Studio will automatically export in WebM."
    : "Live preview works on this device, though file export encoders are unavailable in this browser.";

  cachedCapabilities = {
    checkedAt: Date.now(),
    webCodecsAvailable,
    offscreenWorkerAvailable,
    mediaRecorderAvailable,
    h264SupportedAny,
    webmFallbackOnly,
    summaryMessage,
    matrix,
  };

  return cachedCapabilities;
}

function collectFontDescriptorsForWorker(): WorkerFontDescriptor[] {
  const out: WorkerFontDescriptor[] = [];
  if (typeof document === "undefined") return out;
  try {
    for (const sheet of Array.from(document.styleSheets)) {
      try {
        for (const rule of Array.from(sheet.cssRules || [])) {
          if (rule instanceof CSSFontFaceRule) {
            const fam = rule.style.getPropertyValue("font-family").replace(/["']/g, "").trim();
            const weight = rule.style.getPropertyValue("font-weight") || "400";
            const style = rule.style.getPropertyValue("font-style") || "normal";
            const src = rule.style.getPropertyValue("src") || "";
            const m = /url\(["']?([^"')]+)["']?\)/.exec(src);
            if (fam && m?.[1] && !m[1].startsWith("data:")) {
              out.push({
                family: fam,
                weight,
                style,
                srcUrl: new URL(m[1], window.location.href).href,
              });
            }
          }
        }
      } catch {
        // Ignore cross-origin CSS rules
      }
    }
  } catch {
    // Ignore
  }
  return out.slice(0, 24);
}

function audioBufferToWorkerPayload(buf: AudioBuffer | null) {
  if (!buf) return null;
  const channelData: Float32Array[] = [];
  for (let c = 0; c < buf.numberOfChannels; c++) {
    channelData.push(new Float32Array(buf.getChannelData(c)));
  }
  return {
    sampleRate: buf.sampleRate,
    numberOfChannels: buf.numberOfChannels,
    channelData,
  };
}

async function exportWithMainThreadWebCodecs(opts: {
  plan: ScenePlanV1;
  skillSnapshot?: SkillSnapshot | null;
  width: number;
  height: number;
  fps: 24 | 30 | 60;
  captionsEnabled: boolean;
  cap: ComboCapability;
  audioBuffer: AudioBuffer | null;
  signal?: AbortSignal;
  onProgress?: (framesDone: number, totalFrames: number) => void;
}): Promise<{ buffer: ArrayBuffer; mimeType: string; ext: "mp4" | "webm" }> {
  const plan = normalizeScenePlanForRender(opts.plan, opts.skillSnapshot);
  const totalFrames = Math.max(
    1,
    Math.round(plan.meta.durationSeconds * opts.fps)
  );
  const frameDurationUs = Math.round(1_000_000 / opts.fps);

  const canvas = document.createElement("canvas");
  canvas.width = opts.width;
  canvas.height = opts.height;
  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx) throw new Error("Could not create main-thread 2D canvas.");

  const hasAudio =
    Boolean(opts.audioBuffer) &&
    Boolean(opts.cap.audioCodec) &&
    typeof AudioEncoder !== "undefined" &&
    typeof AudioData !== "undefined";

  let mp4Target: Mp4ArrayBufferTarget | null = null;
  let mp4Muxer: Mp4Muxer<Mp4ArrayBufferTarget> | null = null;
  let webmTarget: WebmArrayBufferTarget | null = null;
  let webmMuxer: WebmMuxer<WebmArrayBufferTarget> | null = null;

  if (opts.cap.preferredFormat === "mp4") {
    mp4Target = new Mp4ArrayBufferTarget();
    mp4Muxer = new Mp4Muxer({
      target: mp4Target,
      video: { codec: "avc", width: opts.width, height: opts.height },
      audio: hasAudio
        ? {
            codec: "aac",
            numberOfChannels: opts.audioBuffer!.numberOfChannels,
            sampleRate: opts.audioBuffer!.sampleRate,
          }
        : undefined,
      fastStart: "in-memory",
    });
  } else {
    webmTarget = new WebmArrayBufferTarget();
    webmMuxer = new WebmMuxer({
      target: webmTarget,
      video: {
        codec: opts.cap.videoCodec.startsWith("vp09") ? "V_VP9" : "V_VP8",
        width: opts.width,
        height: opts.height,
      },
      audio: hasAudio
        ? {
            codec: "A_OPUS",
            numberOfChannels: opts.audioBuffer!.numberOfChannels,
            sampleRate: opts.audioBuffer!.sampleRate,
          }
        : undefined,
    });
  }

  let fatalError: Error | null = null;

  const videoEncoder = new VideoEncoder({
    output: (chunk, meta) => {
      mp4Muxer?.addVideoChunk(chunk, meta);
      webmMuxer?.addVideoChunk(chunk, meta);
    },
    error: (err) => {
      fatalError = err instanceof Error ? err : new Error(String(err));
    },
  });

  videoEncoder.configure({
    codec: opts.cap.videoCodec,
    width: opts.width,
    height: opts.height,
    bitrate: targetBitrate(opts.cap.resolution, opts.fps),
    framerate: opts.fps,
    hardwareAcceleration: opts.cap.hardwareAccelerated
      ? "prefer-hardware"
      : "no-preference",
  });

  let audioEncoder: AudioEncoder | null = null;
  if (hasAudio && opts.audioBuffer && opts.cap.audioCodec) {
    audioEncoder = new AudioEncoder({
      output: (chunk, meta) => {
        mp4Muxer?.addAudioChunk(chunk, meta);
        webmMuxer?.addAudioChunk(chunk, meta);
      },
      error: (err) => {
        fatalError = err instanceof Error ? err : new Error(String(err));
      },
    });
    audioEncoder.configure({
      codec: opts.cap.audioCodec,
      numberOfChannels: opts.audioBuffer.numberOfChannels,
      sampleRate: opts.audioBuffer.sampleRate,
      bitrate: 128_000,
    });
  }

  try {
    for (let f = 0; f < totalFrames; f++) {
      if (opts.signal?.aborted) {
        throw new DOMException("Export cancelled", "AbortError");
      }
      if (fatalError) throw fatalError;

      while (videoEncoder.encodeQueueSize > 8) {
        await new Promise((r) => setTimeout(r, 8));
      }

      renderScenePlanFrame(ctx, plan, f / opts.fps, {
        width: opts.width,
        height: opts.height,
        captionsEnabled: opts.captionsEnabled,
        skillSnapshot: opts.skillSnapshot,
      });

      const vf = new VideoFrame(canvas, {
        timestamp: f * frameDurationUs,
        duration: frameDurationUs,
      });
      try {
        videoEncoder.encode(vf, {
          keyFrame: f % Math.max(1, Math.round(opts.fps * 2)) === 0,
        });
      } finally {
        vf.close();
      }

      if (f % 4 === 0 || f === totalFrames - 1) {
        opts.onProgress?.(f + 1, totalFrames);
        // Yield cleanly to keep browser UI responsive
        await new Promise((r) => setTimeout(r, 0));
      }
    }

    if (audioEncoder && opts.audioBuffer) {
      const chCount = opts.audioBuffer.numberOfChannels;
      const sr = opts.audioBuffer.sampleRate;
      const totalSamples = opts.audioBuffer.length;
      const chunkSamples = Math.floor(sr * 0.1);

      for (let offset = 0; offset < totalSamples; offset += chunkSamples) {
        if (opts.signal?.aborted) break;
        const count = Math.min(chunkSamples, totalSamples - offset);
        const planar = new Float32Array(count * chCount);
        for (let c = 0; c < chCount; c++) {
          const src = opts.audioBuffer.getChannelData(c);
          planar.set(src.subarray(offset, offset + count), c * count);
        }
        const ad = new AudioData({
          format: "f32-planar",
          sampleRate: sr,
          numberOfFrames: count,
          numberOfChannels: chCount,
          timestamp: Math.round((offset / sr) * 1_000_000),
          data: planar,
        });
        try {
          audioEncoder.encode(ad);
        } finally {
          ad.close();
        }
      }
      await audioEncoder.flush();
      audioEncoder.close();
    }

    await videoEncoder.flush();
    videoEncoder.close();
    if (fatalError) throw fatalError;

    if (mp4Muxer && mp4Target) {
      mp4Muxer.finalize();
      return {
        buffer: mp4Target.buffer,
        mimeType: "video/mp4",
        ext: "mp4",
      };
    }
    webmMuxer!.finalize();
    return {
      buffer: webmTarget!.buffer,
      mimeType: "video/webm",
      ext: "webm",
    };
  } catch (err) {
    try {
      videoEncoder.close();
      audioEncoder?.close();
    } catch {
      // Ignore
    }
    throw err;
  }
}

async function exportWithMediaRecorderFallback(opts: {
  plan: ScenePlanV1;
  skillSnapshot?: SkillSnapshot | null;
  width: number;
  height: number;
  fps: 24 | 30 | 60;
  captionsEnabled: boolean;
  signal?: AbortSignal;
  onProgress?: (framesDone: number, totalFrames: number) => void;
}): Promise<{ blob: Blob; mimeType: string }> {
  const plan = normalizeScenePlanForRender(opts.plan, opts.skillSnapshot);
  const duration = Math.max(0.5, plan.meta.durationSeconds);
  const totalFrames = Math.max(1, Math.round(duration * opts.fps));

  const canvas = document.createElement("canvas");
  canvas.width = opts.width;
  canvas.height = opts.height;
  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx) throw new Error("Canvas context unavailable for export.");

  const stream = canvas.captureStream(opts.fps);
  const mimeType = MediaRecorder.isTypeSupported("video/webm;codecs=vp9")
    ? "video/webm;codecs=vp9"
    : MediaRecorder.isTypeSupported("video/webm;codecs=vp8")
    ? "video/webm;codecs=vp8"
    : "video/webm";

  const recorder = new MediaRecorder(stream, { mimeType });
  const chunks: Blob[] = [];
  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) chunks.push(ev.data);
  };

  return new Promise((resolve, reject) => {
    let rafId = 0;
    const startMs = performance.now();

    const cleanup = () => {
      if (rafId) cancelAnimationFrame(rafId);
      stream.getTracks().forEach((tr) => tr.stop());
    };

    const onAbort = () => {
      cleanup();
      if (recorder.state !== "inactive") recorder.stop();
      reject(new DOMException("Export cancelled", "AbortError"));
    };
    opts.signal?.addEventListener("abort", onAbort, { once: true });

    recorder.onstop = () => {
      opts.signal?.removeEventListener("abort", onAbort);
      cleanup();
      resolve({
        blob: new Blob(chunks, { type: mimeType }),
        mimeType: "video/webm",
      });
    };
    recorder.onerror = () => {
      opts.signal?.removeEventListener("abort", onAbort);
      cleanup();
      reject(new Error("Browser MediaRecorder stopped unexpectedly."));
    };

    recorder.start(250);

    const drawLoop = () => {
      if (opts.signal?.aborted) return;
      const elapsedSec = (performance.now() - startMs) / 1000;
      const t = Math.min(elapsedSec, duration);
      renderScenePlanFrame(ctx, plan, t, {
        width: opts.width,
        height: opts.height,
        captionsEnabled: opts.captionsEnabled,
        skillSnapshot: opts.skillSnapshot,
      });

      const approxFrame = Math.min(
        totalFrames,
        Math.round((t / duration) * totalFrames)
      );
      opts.onProgress?.(approxFrame, totalFrames);

      if (elapsedSec >= duration) {
        if (recorder.state !== "inactive") recorder.stop();
        return;
      }
      rafId = requestAnimationFrame(drawLoop);
    };

    drawLoop();
  });
}

/**
 * Complete on-device render + audio mix + hardware-first MP4 export
 * (with automatic WebM fallback and honest notification).
 */
export async function exportScenePlanVideo(opts: {
  plan: ScenePlanV1;
  skillSnapshot?: SkillSnapshot | null;
  aspectRatio: RenderAspectRatio;
  resolution: RenderResolution;
  fps: 24 | 30 | 60;
  captionsEnabled: boolean;
  soundEffectsEnabled: boolean;
  voiceBlob?: Blob | null;
  masterVolume?: number;
  signal?: AbortSignal;
  onProgress?: (framesDone: number, totalFrames: number) => void;
}): Promise<ExportVideoResult> {
  await ensureRenderFontsLoaded();

  const caps = await detectExportCapabilities(false);
  const key: ComboKey = `${opts.resolution}_${opts.fps}`;
  let cap = caps.matrix[key];

  // Auto-step down if chosen combo unsupported
  if (!cap?.supported) {
    const fallbackCap =
      caps.matrix["720p_30"]?.supported
        ? caps.matrix["720p_30"]
        : caps.matrix["720p_24"];
    if (!fallbackCap?.supported) {
      throw new Error(
        cap?.reason ||
          "This browser cannot encode video files locally. Live preview remains available."
      );
    }
    cap = fallbackCap;
  }

  const { width, height } = getCanvasDimensions(
    opts.aspectRatio,
    cap.resolution
  );
  const plan = normalizeScenePlanForRender(opts.plan, opts.skillSnapshot);
  const durationSeconds = plan.meta.durationSeconds;
  const totalFrames = Math.max(1, Math.round(durationSeconds * cap.fps));

  // Offline audio render
  const audioBuffer = await renderOfflineMixAudioBuffer({
    durationSeconds,
    soundCues: plan.soundCues,
    soundEffectsEnabled: opts.soundEffectsEnabled,
    voiceBlob: opts.voiceBlob,
    masterVolume: opts.masterVolume ?? 0.9,
  }).catch(() => null);

  if (opts.signal?.aborted) {
    throw new DOMException("Export cancelled", "AbortError");
  }

  const fallbackNote =
    cap.preferredFormat === "webm"
      ? "H.264 MP4 is not supported on this device/browser; automatically exported in WebM format."
      : cap.resolution !== opts.resolution || cap.fps !== opts.fps
      ? `Adjusted automatically to ${cap.resolution} at ${cap.fps} FPS for device encoder compatibility.`
      : undefined;

  // Path 1: Dedicated Web Worker + OffscreenCanvas + WebCodecs
  if (
    caps.webCodecsAvailable &&
    caps.offscreenWorkerAvailable &&
    cap.videoCodec &&
    cap.videoCodec !== "mediarecorder"
  ) {
    try {
      const workerResult = await new Promise<{
        buffer: ArrayBuffer;
        mimeType: string;
        ext: "mp4" | "webm";
      }>((resolve, reject) => {
        const worker = new Worker(
          new URL("../workers/render.worker.ts", import.meta.url)
        );
        const jobId = `job_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

        const onAbort = () => {
          worker.postMessage({ type: "cancel", jobId });
          setTimeout(() => worker.terminate(), 120);
          reject(new DOMException("Export cancelled", "AbortError"));
        };
        opts.signal?.addEventListener("abort", onAbort, { once: true });

        worker.onmessage = (ev: MessageEvent<RenderWorkerOutboundMessage>) => {
          const m = ev.data;
          if (!m || m.jobId !== jobId) return;
          if (m.type === "progress") {
            opts.onProgress?.(m.framesDone, m.totalFrames);
          } else if (m.type === "complete") {
            opts.signal?.removeEventListener("abort", onAbort);
            worker.terminate();
            resolve({
              buffer: m.buffer,
              mimeType: m.mimeType,
              ext: m.ext,
            });
          } else if (m.type === "cancelled") {
            opts.signal?.removeEventListener("abort", onAbort);
            worker.terminate();
            reject(new DOMException("Export cancelled", "AbortError"));
          } else if (m.type === "error") {
            opts.signal?.removeEventListener("abort", onAbort);
            worker.terminate();
            reject(new Error(m.message));
          }
        };

        worker.onerror = (err) => {
          opts.signal?.removeEventListener("abort", onAbort);
          worker.terminate();
          reject(
            new Error(err.message || "Worker render thread could not start.")
          );
        };

        const audioPayload = audioBufferToWorkerPayload(audioBuffer);
        const transferables: Transferable[] = audioPayload
          ? audioPayload.channelData.map((arr) => arr.buffer)
          : [];

        worker.postMessage(
          {
            type: "start",
            jobId,
            plan,
            skillSnapshot: opts.skillSnapshot,
            width,
            height,
            fps: cap.fps,
            captionsEnabled: opts.captionsEnabled,
            format: cap.preferredFormat,
            videoCodec: cap.videoCodec,
            audioCodec: cap.audioCodec,
            bitrate: targetBitrate(cap.resolution, cap.fps),
            hardwareAcceleration: cap.hardwareAccelerated
              ? "prefer-hardware"
              : "no-preference",
            fonts: collectFontDescriptorsForWorker(),
            audio: audioPayload,
          },
          transferables
        );
      });

      return {
        blob: new Blob([workerResult.buffer], { type: workerResult.mimeType }),
        mimeType: workerResult.mimeType,
        ext: workerResult.ext,
        codecUsed: cap.videoCodec,
        fallbackNote,
        durationSeconds,
        totalFrames,
        width,
        height,
      };
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        throw err;
      }
      // Fall through cleanly to main-thread WebCodecs if Worker instantiation/OffscreenCanvas threw
    }
  }

  // Path 2: Chunked Main-Thread WebCodecs
  if (
    caps.webCodecsAvailable &&
    cap.videoCodec &&
    cap.videoCodec !== "mediarecorder"
  ) {
    const mainRes = await exportWithMainThreadWebCodecs({
      plan,
      skillSnapshot: opts.skillSnapshot,
      width,
      height,
      fps: cap.fps,
      captionsEnabled: opts.captionsEnabled,
      cap,
      audioBuffer,
      signal: opts.signal,
      onProgress: opts.onProgress,
    });
    return {
      blob: new Blob([mainRes.buffer], { type: mainRes.mimeType }),
      mimeType: mainRes.mimeType,
      ext: mainRes.ext,
      codecUsed: cap.videoCodec,
      fallbackNote,
      durationSeconds,
      totalFrames,
      width,
      height,
    };
  }

  // Path 3: MediaRecorder Canvas Stream WebM fallback
  const recRes = await exportWithMediaRecorderFallback({
    plan,
    skillSnapshot: opts.skillSnapshot,
    width,
    height,
    fps: cap.fps,
    captionsEnabled: opts.captionsEnabled,
    signal: opts.signal,
    onProgress: opts.onProgress,
  });

  return {
    blob: recRes.blob,
    mimeType: recRes.mimeType,
    ext: "webm",
    codecUsed: "mediarecorder-webm",
    fallbackNote:
      fallbackNote ||
      "WebCodecs is unavailable in this browser; exported via MediaRecorder in WebM format.",
    durationSeconds,
    totalFrames,
    width,
    height,
  };
}
