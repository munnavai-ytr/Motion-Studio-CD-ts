"use client";

import * as React from "react";
import {
  Maximize2,
  Minimize2,
  Pause,
  Play,
  Volume2,
  VolumeX,
} from "lucide-react";
import { LiveAudioController } from "@/lib/audioEngine";
import type { ScenePlanV1 } from "@/lib/scenePlan";
import {
  ensureRenderFontsLoaded,
  getCanvasDimensions,
  normalizeScenePlanForRender,
  renderScenePlanFrame,
  type RenderAspectRatio,
} from "@/lib/scenePlanRenderer";
import type { SkillSnapshot } from "@/lib/skills";
import { cn } from "@/lib/utils";

export interface ScenePlanPlayerProps {
  plan: ScenePlanV1;
  skillSnapshot?: SkillSnapshot | null;
  aspectRatio?: RenderAspectRatio;
  captionsEnabled?: boolean;
  soundEffectsEnabled?: boolean;
  voiceBlob?: Blob | null;
  posterDataUrl?: string;
  posterColor?: string;
  /** Feed preview mode: muted, low-res, auto-plays ONLY when visible & allowed */
  inlineFeedMode?: boolean;
  autoPlay?: boolean;
  className?: string;
}

function formatClock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const mm = Math.floor(s / 60);
  const ss = s % 60;
  return `${String(mm).padStart(2, "0")}:${String(ss).padStart(2, "0")}`;
}

export function ScenePlanPlayer({
  plan,
  skillSnapshot,
  aspectRatio,
  captionsEnabled = true,
  soundEffectsEnabled = true,
  voiceBlob = null,
  posterDataUrl,
  posterColor,
  inlineFeedMode = false,
  autoPlay = false,
  className,
}: ScenePlanPlayerProps) {
  const containerRef = React.useRef<HTMLDivElement>(null);
  const canvasRef = React.useRef<HTMLCanvasElement>(null);
  const audioRef = React.useRef<LiveAudioController | null>(null);

  const normalizedPlan = React.useMemo(
    () => normalizeScenePlanForRender(plan, skillSnapshot),
    [plan, skillSnapshot]
  );

  const resolvedAspect: RenderAspectRatio =
    aspectRatio || normalizedPlan.meta.aspectRatio || "9:16";
  const duration = Math.max(0.5, normalizedPlan.meta.durationSeconds);

  const dims = React.useMemo(
    () =>
      getCanvasDimensions(
        resolvedAspect,
        inlineFeedMode ? "preview" : "720p"
      ),
    [resolvedAspect, inlineFeedMode]
  );

  const [fontsReady, setFontsReady] = React.useState(false);
  const [hasPaintedFrame, setHasPaintedFrame] = React.useState(false);
  const [isPlaying, setIsPlaying] = React.useState(false);
  const [currentTime, setCurrentTime] = React.useState(0);
  const [muted, setMuted] = React.useState(inlineFeedMode);
  const [volume, setVolume] = React.useState(0.85);
  const [isFullscreen, setIsFullscreen] = React.useState(false);
  const [tabHidden, setTabHidden] = React.useState(() =>
    typeof document !== "undefined" ? document.hidden : false
  );
  const [reduceMotionOrData, setReduceMotionOrData] = React.useState(() => {
    if (typeof window === "undefined") return false;
    const reduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;
    const conn = (
      navigator as unknown as { connection?: { saveData?: boolean } }
    ).connection;
    return Boolean(reduced || conn?.saveData);
  });

  const effectivePlaying = inlineFeedMode
    ? Boolean(autoPlay && !tabHidden && !reduceMotionOrData)
    : isPlaying;

  const timeRef = React.useRef(0);
  const playingRef = React.useRef(effectivePlaying);

  React.useEffect(() => {
    let active = true;
    ensureRenderFontsLoaded()
      .catch(() => {})
      .finally(() => {
        if (active) setFontsReady(true);
      });
    return () => {
      active = false;
    };
  }, []);

  React.useEffect(() => {
    if (typeof window === "undefined") return;
    const checkPrefs = () => {
      const reduced = window.matchMedia(
        "(prefers-reduced-motion: reduce)"
      ).matches;
      const conn = (
        navigator as unknown as { connection?: { saveData?: boolean } }
      ).connection;
      setReduceMotionOrData(Boolean(reduced || conn?.saveData));
    };

    const mql = window.matchMedia("(prefers-reduced-motion: reduce)");
    mql.addEventListener("change", checkPrefs);

    const onVis = () => {
      const hidden = document.hidden;
      setTabHidden(hidden);
      if (hidden && !inlineFeedMode && playingRef.current) {
        playingRef.current = false;
        setIsPlaying(false);
        audioRef.current?.pause();
      }
    };
    document.addEventListener("visibilitychange", onVis);

    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener("fullscreenchange", onFsChange);

    return () => {
      mql.removeEventListener("change", checkPrefs);
      document.removeEventListener("visibilitychange", onVis);
      document.removeEventListener("fullscreenchange", onFsChange);
    };
  }, [inlineFeedMode]);

  // Audio controller lifecycle for interactive player
  React.useEffect(() => {
    if (inlineFeedMode) return;
    const ctrl = new LiveAudioController();
    audioRef.current = ctrl;
    return () => {
      ctrl.dispose();
      audioRef.current = null;
    };
  }, [inlineFeedMode]);

  React.useEffect(() => {
    if (inlineFeedMode || !audioRef.current) return;
    void audioRef.current.loadVoiceBlob(voiceBlob || null);
  }, [voiceBlob, inlineFeedMode]);

  React.useEffect(() => {
    if (!audioRef.current) return;
    audioRef.current.setMuted(muted || inlineFeedMode);
    audioRef.current.setVolume(volume);
  }, [muted, volume, inlineFeedMode]);

  const paintAt = React.useCallback(
    (tSec: number) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext("2d", { alpha: false });
      if (!ctx) return;

      renderScenePlanFrame(ctx, normalizedPlan, tSec, {
        width: dims.width,
        height: dims.height,
        captionsEnabled,
        skillSnapshot,
        lowDetail: inlineFeedMode,
      });
      setHasPaintedFrame(true);
    },
    [
      normalizedPlan,
      dims.width,
      dims.height,
      captionsEnabled,
      skillSnapshot,
      inlineFeedMode,
    ]
  );

  // Paint initial poster/frame cleanly when plan or font readiness updates
  React.useEffect(() => {
    if (!fontsReady && inlineFeedMode) return;
    paintAt(timeRef.current);
  }, [fontsReady, paintAt, inlineFeedMode]);

  // Main deterministic animation loop
  React.useEffect(() => {
    playingRef.current = effectivePlaying;
    if (!effectivePlaying) return;

    let rafId = 0;
    let lastNow = performance.now();
    let lastDrawNow = 0;
    const minFrameMs = inlineFeedMode ? 50 : 16; // ~20fps on feed cards, ~60fps interactive

    const step = (now: number) => {
      if (!playingRef.current) return;
      const dt = Math.min(0.1, (now - lastNow) / 1000);
      lastNow = now;

      let nextT = timeRef.current + dt;
      if (nextT >= duration) {
        if (inlineFeedMode) {
          nextT = 0;
        } else {
          nextT = duration;
          timeRef.current = nextT;
          setCurrentTime(nextT);
          paintAt(nextT);
          playingRef.current = false;
          setIsPlaying(false);
          audioRef.current?.pause();
          return;
        }
      }

      timeRef.current = nextT;

      if (now - lastDrawNow >= minFrameMs) {
        lastDrawNow = now;
        paintAt(nextT);
        if (!inlineFeedMode) {
          setCurrentTime(nextT);
          audioRef.current?.tick(
            nextT,
            normalizedPlan.soundCues,
            soundEffectsEnabled
          );
        }
      }

      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [
    effectivePlaying,
    duration,
    inlineFeedMode,
    paintAt,
    normalizedPlan.soundCues,
    soundEffectsEnabled,
  ]);

  const togglePlay = React.useCallback(() => {
    if (inlineFeedMode) return;
    if (playingRef.current) {
      playingRef.current = false;
      setIsPlaying(false);
      audioRef.current?.pause();
    } else {
      if (timeRef.current >= duration - 0.05) {
        timeRef.current = 0;
        setCurrentTime(0);
      }
      playingRef.current = true;
      setIsPlaying(true);
      audioRef.current?.startFrom(timeRef.current);
    }
  }, [inlineFeedMode, duration]);

  const seekTo = React.useCallback(
    (nextSec: number) => {
      const clamped = Math.max(0, Math.min(duration, nextSec));
      timeRef.current = clamped;
      setCurrentTime(clamped);
      paintAt(clamped);
      if (playingRef.current) {
        audioRef.current?.startFrom(clamped);
      }
    },
    [duration, paintAt]
  );

  const toggleFullscreen = React.useCallback(async () => {
    const el = containerRef.current;
    if (!el) return;
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else if (el.requestFullscreen) {
        await el.requestFullscreen();
      }
    } catch {
      // Fullscreen denied or unavailable
    }
  }, []);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (inlineFeedMode) return;
    if (e.target instanceof HTMLInputElement && e.target.type !== "range") {
      return;
    }
    if (e.key === " " || e.key.toLowerCase() === "k") {
      e.preventDefault();
      togglePlay();
    } else if (e.key.toLowerCase() === "m") {
      e.preventDefault();
      setMuted((m) => !m);
    } else if (e.key.toLowerCase() === "f") {
      e.preventDefault();
      void toggleFullscreen();
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      seekTo(timeRef.current - 2);
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      seekTo(timeRef.current + 2);
    }
  };

  const aspectClass = {
    "9:16": "aspect-[9/16]",
    "1:1": "aspect-square",
    "16:9": "aspect-video",
    "4:5": "aspect-[4/5]",
  }[resolvedAspect];

  if (inlineFeedMode) {
    const showPosterOverlay =
      Boolean(posterDataUrl) && (!isPlaying || !hasPaintedFrame);
    return (
      <div
        style={posterColor ? { backgroundColor: posterColor } : undefined}
        className={cn(
          "relative w-full h-full overflow-hidden flex items-center justify-center bg-[var(--bg-raised)]",
          className
        )}
      >
        <canvas
          ref={canvasRef}
          width={dims.width}
          height={dims.height}
          className="w-full h-full object-contain pointer-events-none"
        />
        {showPosterOverlay && posterDataUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={posterDataUrl}
            alt={normalizedPlan.meta.title}
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover pointer-events-none"
          />
        )}
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      tabIndex={0}
      onKeyDown={handleKeyDown}
      className={cn(
        "focus-ring rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden flex flex-col",
        isFullscreen && "bg-black justify-center",
        className
      )}
    >
      {/* Video viewport */}
      <div
        onClick={togglePlay}
        role="button"
        aria-label={isPlaying ? "Pause preview" : "Play preview"}
        className={cn(
          "relative w-full bg-[#111315] flex items-center justify-center overflow-hidden cursor-pointer select-none",
          !isFullscreen && aspectClass,
          !isFullscreen && "max-h-[460px]",
          isFullscreen && "flex-1 min-h-0"
        )}
      >
        <canvas
          ref={canvasRef}
          width={dims.width}
          height={dims.height}
          className="max-w-full max-h-full w-auto h-full object-contain"
        />

        {!isPlaying && (
          <div
            aria-hidden="true"
            className="absolute inset-0 flex items-center justify-center bg-black/20"
          >
            <span className="w-14 h-14 rounded-full bg-[var(--bg-surface)]/95 border border-[var(--border-subtle)] text-[var(--text-primary)] flex items-center justify-center">
              <Play className="h-6 w-6 ml-0.5" strokeWidth={1.75} />
            </span>
          </div>
        )}
      </div>

      {/* Required Player Controls: Play/pause, Timeline, Current time / duration, Mute / volume, Fullscreen */}
      <div className="px-3.5 py-2.5 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] flex flex-col gap-2">
        <div className="flex items-center gap-3">
          <input
            type="range"
            min={0}
            max={duration}
            step={0.04}
            value={currentTime}
            aria-label="Timeline position"
            onChange={(e) => seekTo(Number(e.target.value))}
            className="flex-1 accent-[var(--accent)] h-2 cursor-pointer"
          />
        </div>

        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={togglePlay}
              aria-label={isPlaying ? "Pause" : "Play"}
              className="focus-ring min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-raised)] text-[var(--text-primary)] hover:bg-[var(--bg-surface)]"
            >
              {isPlaying ? (
                <Pause className="h-[18px] w-[18px]" strokeWidth={1.75} />
              ) : (
                <Play className="h-[18px] w-[18px]" strokeWidth={1.75} />
              )}
            </button>

            <span className="text-[12px] font-mono tabular-nums text-[var(--text-secondary)] px-1">
              {formatClock(currentTime)} / {formatClock(duration)}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setMuted((m) => !m)}
              aria-label={muted ? "Unmute audio" : "Mute audio"}
              className="focus-ring min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-[10px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-raised)]"
            >
              {muted || volume === 0 ? (
                <VolumeX className="h-[18px] w-[18px]" strokeWidth={1.75} />
              ) : (
                <Volume2 className="h-[18px] w-[18px]" strokeWidth={1.75} />
              )}
            </button>

            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={muted ? 0 : volume}
              aria-label="Master volume"
              onChange={(e) => {
                const v = Number(e.target.value);
                setVolume(v);
                if (v > 0 && muted) setMuted(false);
              }}
              className="hidden sm:block w-20 accent-[var(--accent)] h-1.5 cursor-pointer"
            />

            <button
              type="button"
              onClick={() => void toggleFullscreen()}
              aria-label={isFullscreen ? "Exit fullscreen" : "Fullscreen"}
              className="focus-ring min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-[10px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-raised)]"
            >
              {isFullscreen ? (
                <Minimize2 className="h-[18px] w-[18px]" strokeWidth={1.75} />
              ) : (
                <Maximize2 className="h-[18px] w-[18px]" strokeWidth={1.75} />
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
