"use client";

export interface ExtractedVideoFrames {
  durationSeconds: number;
  width: number;
  height: number;
  frames: {
    timestampSeconds: number;
    mimeType: "image/jpeg";
    base64Data: string;
  }[];
}

const VIDEO_EXT_RE = /\.(mp4|webm|mov|m4v)$/i;
const AUDIO_EXT_RE = /\.(mp3|wav|m4a|ogg|webm|aac|flac)$/i;

/**
 * Extracts 10 to 12 evenly spaced, downscaled JPEG frames from a local video file
 * strictly on-device without uploading the video to any server.
 */
export async function extractReferenceVideoFrames(
  file: File,
  targetFrames = 11
): Promise<ExtractedVideoFrames> {
  if (!file.type.startsWith("video/") && !VIDEO_EXT_RE.test(file.name)) {
    throw new Error("Unsupported video format. Choose an MP4 or WebM file.");
  }

  const clampedCount = Math.max(10, Math.min(12, targetFrames));
  const objectUrl = URL.createObjectURL(file);

  const video = document.createElement("video");
  video.muted = true;
  video.playsInline = true;
  video.preload = "auto";
  video.src = objectUrl;

  try {
    await new Promise<void>((resolve, reject) => {
      const onLoaded = () => resolve();
      const onError = () =>
        reject(new Error("Couldn't process this video. Try another file."));
      video.addEventListener("loadeddata", onLoaded, { once: true });
      video.addEventListener("error", onError, { once: true });
    });

    const duration = video.duration;
    if (!Number.isFinite(duration) || duration <= 0.2) {
      throw new Error("Couldn't read video duration from this file.");
    }

    const srcW = video.videoWidth || 640;
    const srcH = video.videoHeight || 360;
    const maxDim = 384;
    let outW = srcW;
    let outH = srcH;
    if (outW > maxDim || outH > maxDim) {
      if (outW >= outH) {
        outH = Math.max(1, Math.round((outH / outW) * maxDim));
        outW = maxDim;
      } else {
        outW = Math.max(1, Math.round((outW / outH) * maxDim));
        outH = maxDim;
      }
    }

    const canvas = document.createElement("canvas");
    canvas.width = outW;
    canvas.height = outH;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new Error("Browser canvas is unavailable for frame extraction.");
    }

    const frames: ExtractedVideoFrames["frames"] = [];
    for (let i = 0; i < clampedCount; i += 1) {
      const ts = Math.min(
        Math.max(0.05, ((i + 0.5) / clampedCount) * duration),
        Math.max(0.05, duration - 0.05)
      );

      await new Promise<void>((resolve, reject) => {
        const timer = window.setTimeout(() => {
          reject(new Error("Timed out reading frames from this video."));
        }, 6000);
        const onSeeked = () => {
          window.clearTimeout(timer);
          resolve();
        };
        const onErr = () => {
          window.clearTimeout(timer);
          reject(new Error("Failed to seek frame in video."));
        };
        video.addEventListener("seeked", onSeeked, { once: true });
        video.addEventListener("error", onErr, { once: true });
        video.currentTime = ts;
      });

      ctx.drawImage(video, 0, 0, outW, outH);
      const dataUrl = canvas.toDataURL("image/jpeg", 0.72);
      const commaIdx = dataUrl.indexOf(",");
      const base64Data = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
      frames.push({
        timestampSeconds: Number(ts.toFixed(2)),
        mimeType: "image/jpeg",
        base64Data,
      });
    }

    return {
      durationSeconds: Number(duration.toFixed(1)),
      width: srcW,
      height: srcH,
      frames,
    };
  } finally {
    video.removeAttribute("src");
    video.load();
    URL.revokeObjectURL(objectUrl);
  }
}

/**
 * Reads an audio file or recorded Blob on-device to detect duration & encode base64.
 */
export async function prepareVoiceAudioOnDevice(
  blob: Blob,
  fileName: string
): Promise<{
  durationSeconds: number;
  mimeType: string;
  base64Data: string;
}> {
  if (
    blob.type &&
    !blob.type.startsWith("audio/") &&
    blob.type !== "video/webm" &&
    !AUDIO_EXT_RE.test(fileName)
  ) {
    throw new Error("Unsupported audio format. Choose MP3, WAV, M4A, or WebM.");
  }

  if (blob.size > 25 * 1024 * 1024) {
    throw new Error("Audio file exceeds 25 MB.");
  }

  // Try AudioContext first (accurately computes duration even for MediaRecorder WebM)
  let durationSeconds = 0;
  try {
    const arrBuf = await blob.arrayBuffer();
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (AudioCtx) {
      const ctx = new AudioCtx();
      try {
        const decoded = await ctx.decodeAudioData(arrBuf.slice(0));
        if (Number.isFinite(decoded.duration) && decoded.duration > 0) {
          durationSeconds = Number(decoded.duration.toFixed(1));
        }
      } finally {
        await ctx.close().catch(() => {});
      }
    }
  } catch {
    // Fallback to HTMLAudioElement metadata below
  }

  if (!durationSeconds) {
    const objUrl = URL.createObjectURL(blob);
    try {
      const el = document.createElement("audio");
      el.preload = "metadata";
      el.src = objUrl;
      durationSeconds = await new Promise<number>((resolve) => {
        const done = () => {
          const d = el.duration;
          resolve(Number.isFinite(d) && d > 0 ? Number(d.toFixed(1)) : 0);
        };
        el.addEventListener("loadedmetadata", done, { once: true });
        el.addEventListener("error", () => resolve(0), { once: true });
      });
    } finally {
      URL.revokeObjectURL(objUrl);
    }
  }

  const base64Data = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const res = typeof reader.result === "string" ? reader.result : "";
      const commaIdx = res.indexOf(",");
      resolve(commaIdx >= 0 ? res.slice(commaIdx + 1) : res);
    };
    reader.onerror = () => reject(new Error("Could not read audio data."));
    reader.readAsDataURL(blob);
  });

  const mimeType =
    blob.type && blob.type.startsWith("audio/")
      ? blob.type.split(";")[0]
      : fileName.endsWith(".wav")
      ? "audio/wav"
      : fileName.endsWith(".m4a")
      ? "audio/mp4"
      : fileName.endsWith(".ogg")
      ? "audio/ogg"
      : fileName.endsWith(".webm")
      ? "audio/webm"
      : "audio/mpeg";

  return {
    durationSeconds,
    mimeType,
    base64Data,
  };
}
