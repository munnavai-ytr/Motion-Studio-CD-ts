/// <reference lib="webworker" />

import {
  Muxer as Mp4Muxer,
  ArrayBufferTarget as Mp4ArrayBufferTarget,
} from "mp4-muxer";
import {
  Muxer as WebmMuxer,
  ArrayBufferTarget as WebmArrayBufferTarget,
} from "webm-muxer";
import type { ScenePlanV1 } from "../lib/scenePlan";
import {
  normalizeScenePlanForRender,
  renderScenePlanFrame,
} from "../lib/scenePlanRenderer";
import type { SkillSnapshot } from "../lib/skills";

export interface WorkerFontDescriptor {
  family: string;
  weight: string;
  style: string;
  srcUrl?: string;
}

export interface RenderWorkerStartMessage {
  type: "start";
  jobId: string;
  plan: ScenePlanV1;
  skillSnapshot?: SkillSnapshot | null;
  width: number;
  height: number;
  fps: number;
  captionsEnabled: boolean;
  format: "mp4" | "webm";
  videoCodec: string;
  audioCodec?: string;
  bitrate: number;
  hardwareAcceleration: "prefer-hardware" | "no-preference";
  fonts?: WorkerFontDescriptor[];
  audio?: {
    sampleRate: number;
    numberOfChannels: number;
    channelData: Float32Array[];
  } | null;
}

export interface RenderWorkerCancelMessage {
  type: "cancel";
  jobId: string;
}

export type RenderWorkerInboundMessage =
  | RenderWorkerStartMessage
  | RenderWorkerCancelMessage;

export type RenderWorkerOutboundMessage =
  | { type: "progress"; jobId: string; framesDone: number; totalFrames: number }
  | {
      type: "complete";
      jobId: string;
      buffer: ArrayBuffer;
      mimeType: string;
      ext: "mp4" | "webm";
    }
  | { type: "cancelled"; jobId: string }
  | { type: "error"; jobId: string; message: string; isOom?: boolean };

const cancelledJobs = new Set<string>();

async function registerWorkerFonts(fonts?: WorkerFontDescriptor[]) {
  if (!fonts || !fonts.length || typeof FontFace === "undefined") return;
  const workerFonts = (
    self as unknown as { fonts?: FontFaceSet }
  ).fonts;
  if (!workerFonts) return;

  await Promise.allSettled(
    fonts.map(async (f) => {
      if (!f.srcUrl) return;
      const face = new FontFace(f.family, `url(${f.srcUrl})`, {
        weight: f.weight,
        style: f.style,
      });
      const loaded = await face.load();
      workerFonts.add(loaded);
    })
  );
}

self.onmessage = async (ev: MessageEvent<RenderWorkerInboundMessage>) => {
  const msg = ev.data;
  if (!msg) return;

  if (msg.type === "cancel") {
    cancelledJobs.add(msg.jobId);
    return;
  }

  const jobId = msg.jobId;
  let videoEncoder: VideoEncoder | null = null;
  let audioEncoder: AudioEncoder | null = null;

  try {
    if (typeof OffscreenCanvas === "undefined") {
      throw new Error("OffscreenCanvas is not available in this worker.");
    }
    if (typeof VideoEncoder === "undefined") {
      throw new Error("WebCodecs VideoEncoder is unavailable in this worker.");
    }

    await registerWorkerFonts(msg.fonts);

    const plan = normalizeScenePlanForRender(msg.plan, msg.skillSnapshot);
    const totalFrames = Math.max(
      1,
      Math.round(plan.meta.durationSeconds * msg.fps)
    );
    const frameDurationUs = Math.round(1_000_000 / msg.fps);

    const canvas = new OffscreenCanvas(msg.width, msg.height);
    const ctx = canvas.getContext("2d", { alpha: false });
    if (!ctx) {
      throw new Error("Could not create 2D OffscreenCanvas context.");
    }

    const hasAudio =
      Boolean(msg.audio) &&
      Boolean(msg.audioCodec) &&
      typeof AudioEncoder !== "undefined" &&
      typeof AudioData !== "undefined";

    let mp4Target: Mp4ArrayBufferTarget | null = null;
    let mp4Muxer: Mp4Muxer<Mp4ArrayBufferTarget> | null = null;
    let webmTarget: WebmArrayBufferTarget | null = null;
    let webmMuxer: WebmMuxer<WebmArrayBufferTarget> | null = null;

    if (msg.format === "mp4") {
      mp4Target = new Mp4ArrayBufferTarget();
      mp4Muxer = new Mp4Muxer({
        target: mp4Target,
        video: {
          codec: "avc",
          width: msg.width,
          height: msg.height,
        },
        audio: hasAudio
          ? {
              codec: "aac",
              numberOfChannels: msg.audio!.numberOfChannels,
              sampleRate: msg.audio!.sampleRate,
            }
          : undefined,
        fastStart: "in-memory",
      });
    } else {
      webmTarget = new WebmArrayBufferTarget();
      webmMuxer = new WebmMuxer({
        target: webmTarget,
        video: {
          codec: msg.videoCodec.startsWith("vp09") ? "V_VP9" : "V_VP8",
          width: msg.width,
          height: msg.height,
        },
        audio: hasAudio
          ? {
              codec: "A_OPUS",
              numberOfChannels: msg.audio!.numberOfChannels,
              sampleRate: msg.audio!.sampleRate,
            }
          : undefined,
      });
    }

    let encoderFatalError: Error | null = null;

    videoEncoder = new VideoEncoder({
      output: (chunk, meta) => {
        if (mp4Muxer) {
          mp4Muxer.addVideoChunk(chunk, meta);
        } else if (webmMuxer) {
          webmMuxer.addVideoChunk(chunk, meta);
        }
      },
      error: (err) => {
        encoderFatalError =
          err instanceof Error ? err : new Error(String(err));
      },
    });

    videoEncoder.configure({
      codec: msg.videoCodec,
      width: msg.width,
      height: msg.height,
      bitrate: msg.bitrate,
      framerate: msg.fps,
      hardwareAcceleration: msg.hardwareAcceleration,
    });

    if (hasAudio && msg.audio && msg.audioCodec) {
      audioEncoder = new AudioEncoder({
        output: (chunk, meta) => {
          if (mp4Muxer) {
            mp4Muxer.addAudioChunk(chunk, meta);
          } else if (webmMuxer) {
            webmMuxer.addAudioChunk(chunk, meta);
          }
        },
        error: (err) => {
          encoderFatalError =
            err instanceof Error ? err : new Error(String(err));
        },
      });

      audioEncoder.configure({
        codec: msg.audioCodec,
        numberOfChannels: msg.audio.numberOfChannels,
        sampleRate: msg.audio.sampleRate,
        bitrate: 128_000,
      });
    }

    // Render and encode frames with tight queue backpressure to avoid mobile OOM
    for (let f = 0; f < totalFrames; f++) {
      if (cancelledJobs.has(jobId)) {
        cancelledJobs.delete(jobId);
        videoEncoder.close();
        audioEncoder?.close();
        (self as unknown as DedicatedWorkerGlobalScope).postMessage({
          type: "cancelled",
          jobId,
        } satisfies RenderWorkerOutboundMessage);
        return;
      }

      if (encoderFatalError) {
        throw encoderFatalError;
      }

      while (videoEncoder.encodeQueueSize > 8) {
        await new Promise((r) => setTimeout(r, 8));
        if (cancelledJobs.has(jobId)) break;
      }

      const timeSec = f / msg.fps;
      renderScenePlanFrame(ctx, plan, timeSec, {
        width: msg.width,
        height: msg.height,
        captionsEnabled: msg.captionsEnabled,
        skillSnapshot: msg.skillSnapshot,
      });

      const frame = new VideoFrame(canvas, {
        timestamp: f * frameDurationUs,
        duration: frameDurationUs,
      });

      const keyFrame = f % Math.max(1, Math.round(msg.fps * 2)) === 0;
      try {
        videoEncoder.encode(frame, { keyFrame });
      } finally {
        frame.close();
      }

      if (f % 4 === 0 || f === totalFrames - 1) {
        (self as unknown as DedicatedWorkerGlobalScope).postMessage({
          type: "progress",
          jobId,
          framesDone: f + 1,
          totalFrames,
        } satisfies RenderWorkerOutboundMessage);
      }
    }

    // Encode planar f32 audio chunks after video frames
    if (audioEncoder && msg.audio && msg.audio.channelData.length > 0) {
      const chCount = msg.audio.numberOfChannels;
      const sr = msg.audio.sampleRate;
      const totalSamples = msg.audio.channelData[0].length;
      const chunkSamples = Math.floor(sr * 0.1);

      for (let offset = 0; offset < totalSamples; offset += chunkSamples) {
        if (cancelledJobs.has(jobId)) break;
        const count = Math.min(chunkSamples, totalSamples - offset);
        const planar = new Float32Array(count * chCount);
        for (let c = 0; c < chCount; c++) {
          const src = msg.audio.channelData[c] || msg.audio.channelData[0];
          planar.set(src.subarray(offset, offset + count), c * count);
        }

        const audioData = new AudioData({
          format: "f32-planar",
          sampleRate: sr,
          numberOfFrames: count,
          numberOfChannels: chCount,
          timestamp: Math.round((offset / sr) * 1_000_000),
          data: planar,
        });
        try {
          audioEncoder.encode(audioData);
        } finally {
          audioData.close();
        }
      }
      await audioEncoder.flush();
      audioEncoder.close();
      audioEncoder = null;
    }

    await videoEncoder.flush();
    videoEncoder.close();
    videoEncoder = null;

    if (encoderFatalError) {
      throw encoderFatalError;
    }

    if (mp4Muxer && mp4Target) {
      mp4Muxer.finalize();
      const buffer = mp4Target.buffer;
      (self as unknown as DedicatedWorkerGlobalScope).postMessage(
        {
          type: "complete",
          jobId,
          buffer,
          mimeType: "video/mp4",
          ext: "mp4",
        } satisfies RenderWorkerOutboundMessage,
        [buffer]
      );
    } else if (webmMuxer && webmTarget) {
      webmMuxer.finalize();
      const buffer = webmTarget.buffer;
      (self as unknown as DedicatedWorkerGlobalScope).postMessage(
        {
          type: "complete",
          jobId,
          buffer,
          mimeType: "video/webm",
          ext: "webm",
        } satisfies RenderWorkerOutboundMessage,
        [buffer]
      );
    }
  } catch (err) {
    try {
      videoEncoder?.close();
      audioEncoder?.close();
    } catch {
      // Ignore cleanup failures
    }
    const msgText =
      err instanceof Error ? err.message : "Worker rendering stopped.";
    const isOom = /memory|allocation|oom|out of memory|quota/i.test(msgText);
    (self as unknown as DedicatedWorkerGlobalScope).postMessage({
      type: "error",
      jobId,
      message: isOom
        ? "Your device ran out of memory while encoding this video. Try 720p or 30 FPS."
        : msgText,
      isOom,
    } satisfies RenderWorkerOutboundMessage);
  }
};
