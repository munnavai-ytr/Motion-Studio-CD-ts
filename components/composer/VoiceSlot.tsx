"use client";

import * as React from "react";
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Loader2,
  Mic,
  Pause,
  Play,
  RotateCcw,
  Square,
  Trash2,
  Upload,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Textarea } from "@/components/ui/Input";
import { GeminiExecutionError, transcribeVoiceWithTiming } from "@/lib/geminiClient";
import { prepareVoiceAudioOnDevice } from "@/lib/mediaOnDevice";
import type { VoiceTranscriptResult } from "@/lib/scenePlan";
import { cn } from "@/lib/utils";

export interface VoiceRecordingState {
  fileName: string;
  durationSeconds: number;
  transcript: VoiceTranscriptResult;
  audioBlob?: Blob;
  usedKeyLabel?: string;
  usedModelId?: string;
}

export interface VoiceSlotProps {
  value: VoiceRecordingState | null;
  selectedVideoDuration: number;
  preferredModelId?: string;
  disabled?: boolean;
  onChange: (next: VoiceRecordingState | null) => void;
  onMatchVideoDuration: (seconds: number) => void;
}

function formatTimer(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const mm = Math.floor(s / 60);
  const ss = s % 60;
  return `${String(mm).padStart(2, "0")}:${String(ss).padStart(2, "0")}`;
}

export function VoiceSlot({
  value,
  selectedVideoDuration,
  preferredModelId,
  disabled = false,
  onChange,
  onMatchVideoDuration,
}: VoiceSlotProps) {
  const fileInputRef = React.useRef<HTMLInputElement>(null);
  const abortRef = React.useRef<AbortController | null>(null);
  const mediaRecorderRef = React.useRef<MediaRecorder | null>(null);
  const streamRef = React.useRef<MediaStream | null>(null);
  const chunksRef = React.useRef<Blob[]>([]);
  const timerRef = React.useRef<number | null>(null);

  const [mode, setMode] = React.useState<
    "idle" | "recording" | "paused" | "preview" | "transcribing" | "error"
  >("idle");
  const [elapsedSec, setElapsedSec] = React.useState(0);
  const [recordedBlob, setRecordedBlob] = React.useState<Blob | null>(null);
  const [previewUrl, setPreviewUrl] = React.useState<string | null>(null);
  const [errorMessage, setErrorMessage] = React.useState("");

  const stopTimer = React.useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const stopMediaTracks = React.useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((tr) => tr.stop());
      streamRef.current = null;
    }
  }, []);

  React.useEffect(() => {
    return () => {
      abortRef.current?.abort();
      stopTimer();
      stopMediaTracks();
    };
  }, [stopTimer, stopMediaTracks]);

  React.useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const startTimer = React.useCallback(() => {
    stopTimer();
    timerRef.current = window.setInterval(() => {
      setElapsedSec((prev) => prev + 1);
    }, 1000);
  }, [stopTimer]);

  const processAudioBlob = async (blob: Blob, fileName: string) => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setErrorMessage("");
    setMode("transcribing");

    try {
      const prepared = await prepareVoiceAudioOnDevice(blob, fileName);
      if (controller.signal.aborted) return;

      const { transcript, meta } = await transcribeVoiceWithTiming({
        audioBase64: prepared.base64Data,
        mimeType: prepared.mimeType,
        durationSeconds: prepared.durationSeconds,
        preferredModelId,
        signal: controller.signal,
      });

      if (controller.signal.aborted) return;

      onChange({
        fileName,
        durationSeconds: prepared.durationSeconds || Math.max(1, Math.round(elapsedSec)),
        transcript,
        audioBlob: blob,
        usedKeyLabel: `${meta.usedKeyNickname} (${meta.usedMaskedKey})`,
        usedModelId: meta.usedModelId,
      });

      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
        setPreviewUrl(null);
      }
      setRecordedBlob(null);
      setMode("idle");
    } catch (err) {
      if (
        controller.signal.aborted ||
        (err instanceof GeminiExecutionError && err.code === "aborted") ||
        (err instanceof DOMException && err.name === "AbortError")
      ) {
        setMode("idle");
        return;
      }

      setMode("error");
      if (err instanceof GeminiExecutionError) {
        setErrorMessage(err.message);
      } else if (err instanceof Error && err.message.trim()) {
        setErrorMessage(err.message);
      } else {
        setErrorMessage("Couldn't transcribe this audio. Try another recording.");
      }
    }
  };

  /**
   * Requests microphone permission ONLY after user explicitly taps "Record voice".
   */
  const handleStartRecording = async () => {
    setErrorMessage("");
    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== "function"
    ) {
      setMode("error");
      setErrorMessage("Voice recording is not supported in this browser.");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      chunksRef.current = [];

      const mimeType =
        typeof MediaRecorder !== "undefined" &&
        MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
          ? "audio/webm;codecs=opus"
          : typeof MediaRecorder !== "undefined" &&
            MediaRecorder.isTypeSupported("audio/webm")
          ? "audio/webm"
          : "";

      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          chunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = () => {
        stopTimer();
        stopMediaTracks();
        const blob = new Blob(chunksRef.current, {
          type: recorder.mimeType || "audio/webm",
        });
        const nextUrl = URL.createObjectURL(blob);
        setRecordedBlob(blob);
        setPreviewUrl(nextUrl);
        setMode("preview");
      };

      setElapsedSec(0);
      recorder.start(250);
      setMode("recording");
      startTimer();
    } catch {
      stopMediaTracks();
      setMode("error");
      setErrorMessage(
        "Microphone access is needed to record your voice. Check your browser permissions."
      );
    }
  };

  const handlePauseResume = () => {
    const rec = mediaRecorderRef.current;
    if (!rec) return;
    if (rec.state === "recording" && typeof rec.pause === "function") {
      rec.pause();
      stopTimer();
      setMode("paused");
    } else if (rec.state === "paused" && typeof rec.resume === "function") {
      rec.resume();
      startTimer();
      setMode("recording");
    }
  };

  const handleStopRecording = () => {
    const rec = mediaRecorderRef.current;
    if (rec && rec.state !== "inactive") {
      rec.stop();
    } else {
      stopTimer();
      stopMediaTracks();
      setMode("idle");
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    void processAudioBlob(file, file.name);
  };

  const durationMismatch =
    value !== null &&
    value.durationSeconds > 0 &&
    value.durationSeconds > selectedVideoDuration + 0.5;

  return (
    <Card padding="md" className="flex flex-col gap-3">
      <input
        ref={fileInputRef}
        type="file"
        accept="audio/mpeg,audio/wav,audio/mp4,audio/ogg,audio/webm,.mp3,.wav,.m4a,.ogg,.webm"
        className="hidden"
        onChange={handleFileChange}
      />

      <div className="flex items-start gap-3">
        <div className="w-10 h-10 rounded-[10px] bg-[var(--bg-raised)] border border-[var(--border-subtle)] flex items-center justify-center shrink-0">
          <Mic className="h-[18px] w-[18px] text-[var(--text-secondary)]" strokeWidth={1.75} />
        </div>
        <div className="min-w-0">
          <p className="text-[14px] font-semibold text-[var(--text-primary)]">
            Voice Recording <span className="font-normal text-[var(--text-secondary)]">(Optional)</span>
          </p>
          <p className="text-[13px] leading-[1.5] text-[var(--text-secondary)]">
            Upload audio or record your voice on this device. Gemini detects timing cleanly and keeps your recording local.
          </p>
        </div>
      </div>

      {/* Empty trigger buttons */}
      {!value && mode === "idle" && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <Button
            variant="secondary"
            size="sm"
            disabled={disabled}
            onClick={() => fileInputRef.current?.click()}
            icon={<Upload className="h-4 w-4" strokeWidth={1.75} />}
          >
            Upload audio
          </Button>
          <Button
            variant="secondary"
            size="sm"
            disabled={disabled}
            onClick={() => void handleStartRecording()}
            icon={<Mic className="h-4 w-4" strokeWidth={1.75} />}
          >
            Record voice
          </Button>
        </div>
      )}

      {/* Active recording / paused UI */}
      {(mode === "recording" || mode === "paused") && (
        <div className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-raised)] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span
              className={cn(
                "w-3 h-3 rounded-full shrink-0",
                mode === "recording"
                  ? "bg-[var(--status-error)] animate-pulse"
                  : "bg-[var(--status-warning)]"
              )}
            />
            <div>
              <p className="text-[14px] font-semibold tabular-nums">
                {mode === "recording" ? "Recording..." : "Recording paused"} ·{" "}
                {formatTimer(elapsedSec)}
              </p>
              <p className="text-[12px] text-[var(--text-secondary)]">
                Speak clearly in English or Bengali
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <Button
              variant="secondary"
              size="sm"
              onClick={handlePauseResume}
              icon={
                mode === "recording" ? (
                  <Pause className="h-4 w-4" strokeWidth={1.75} />
                ) : (
                  <Play className="h-4 w-4" strokeWidth={1.75} />
                )
              }
            >
              {mode === "recording" ? "Pause" : "Resume"}
            </Button>
            <Button
              variant="destructive"
              size="sm"
              onClick={handleStopRecording}
              icon={<Square className="h-3.5 w-3.5" strokeWidth={2} />}
            >
              Stop
            </Button>
          </div>
        </div>
      )}

      {/* Post-recording local playback preview */}
      {mode === "preview" && previewUrl && recordedBlob && (
        <div className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-raised)] p-3.5 flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[13px] font-semibold">
              Recording preview ({formatTimer(elapsedSec)})
            </p>
            <span className="text-[12px] text-[var(--text-secondary)]">
              On this device
            </span>
          </div>
          <audio controls src={previewUrl} className="w-full h-10" />
          <div className="flex flex-wrap gap-2">
            <Button
              variant="primary"
              size="sm"
              onClick={() =>
                void processAudioBlob(
                  recordedBlob,
                  `voice-recording-${Date.now()}.webm`
                )
              }
            >
              Use recording
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                if (previewUrl) URL.revokeObjectURL(previewUrl);
                setPreviewUrl(null);
                setRecordedBlob(null);
                void handleStartRecording();
              }}
              icon={<RotateCcw className="h-3.5 w-3.5" strokeWidth={1.75} />}
            >
              Retake
            </Button>
            <Button
              variant="tertiary"
              size="sm"
              onClick={() => {
                if (previewUrl) URL.revokeObjectURL(previewUrl);
                setPreviewUrl(null);
                setRecordedBlob(null);
                setMode("idle");
              }}
            >
              Cancel
            </Button>
          </div>
        </div>
      )}

      {/* Transcribing state */}
      {mode === "transcribing" && (
        <div className="rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-raised)] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <Loader2 className="h-4 w-4 animate-spin text-[var(--accent)] shrink-0" strokeWidth={2} />
            <span className="text-[13px] text-[var(--text-primary)]">
              Detecting duration and transcribing timing cues with Gemini...
            </span>
          </div>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              abortRef.current?.abort();
              setMode("idle");
            }}
            className="w-full sm:w-auto shrink-0"
          >
            Cancel
          </Button>
        </div>
      )}

      {/* Error state */}
      {mode === "error" && (
        <div className="rounded-[10px] border border-[var(--status-error)]/40 bg-[var(--status-error-bg)] p-3.5 flex flex-col gap-2.5">
          <p className="flex items-start gap-2 text-[13px] text-[var(--status-error)]">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" strokeWidth={1.75} />
            <span>{errorMessage}</span>
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => fileInputRef.current?.click()}
            >
              Choose audio file
            </Button>
            <Button
              variant="tertiary"
              size="sm"
              onClick={() => {
                setMode("idle");
                setErrorMessage("");
              }}
            >
              Dismiss
            </Button>
          </div>
        </div>
      )}

      {/* Ready state with editable transcript + timing honesty + mismatch alert */}
      {value && mode === "idle" && (
        <div className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-raised)] p-3.5 flex flex-col gap-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pb-2.5 border-b border-[var(--border-subtle)]">
            <div className="flex items-start gap-2.5 min-w-0">
              <CheckCircle2
                className="h-4 w-4 text-[var(--status-success)] shrink-0 mt-0.5"
                strokeWidth={2}
              />
              <div className="min-w-0">
                <p className="text-[13px] font-semibold text-[var(--text-primary)] truncate">
                  Voice ready · {value.fileName}
                </p>
                <p className="text-[12px] text-[var(--text-secondary)] tabular-nums">
                  {value.durationSeconds.toFixed(1)}s ·{" "}
                  {value.transcript.detectedLanguage} ·{" "}
                  {value.transcript.timingGranularity === "word"
                    ? `Timing precision: Word-level (${
                        value.transcript.words?.length ?? 0
                      } words)`
                    : `Timing precision: Sentence-level (${value.transcript.segments.length} segments)`}
                  {value.usedModelId ? ` · ${value.usedModelId}` : ""}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <Button
                variant="secondary"
                size="sm"
                disabled={disabled}
                onClick={() => fileInputRef.current?.click()}
              >
                Replace
              </Button>
              <button
                type="button"
                disabled={disabled}
                onClick={() => onChange(null)}
                aria-label="Remove voice recording"
                className="focus-ring min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--status-error)]"
              >
                <Trash2 className="h-4 w-4" strokeWidth={1.75} />
              </button>
            </div>
          </div>

          {durationMismatch && (
            <div className="rounded-[10px] border border-[var(--status-warning)]/45 bg-[var(--status-warning)]/10 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="flex items-start gap-2 min-w-0">
                <AlertTriangle
                  className="h-4 w-4 text-[var(--status-warning)] shrink-0 mt-0.5"
                  strokeWidth={1.75}
                />
                <p className="text-[13px] leading-[1.55] text-[var(--text-primary)]">
                  Your voice recording ({value.durationSeconds.toFixed(1)}s) is longer than the selected video duration ({selectedVideoDuration}s). Narration will never be silently cut.
                </p>
              </div>
              <Button
                variant="secondary"
                size="sm"
                disabled={disabled}
                onClick={() =>
                  onMatchVideoDuration(Math.ceil(value.durationSeconds))
                }
                className="w-full sm:w-auto shrink-0"
              >
                Match voice duration ({Math.ceil(value.durationSeconds)}s)
              </Button>
            </div>
          )}

          <Textarea
            label="Detected transcript (editable)"
            badgeText={
              value.transcript.timingGranularity === "word"
                ? "Word timing"
                : "Sentence timing"
            }
            value={value.transcript.transcript}
            disabled={disabled}
            onChange={(e) =>
              onChange({
                ...value,
                transcript: {
                  ...value.transcript,
                  transcript: e.target.value,
                },
              })
            }
            className="min-h-[88px] bn-safe"
            helperText="You can fix spelling or Bengali words before generating the Scene Plan."
          />
        </div>
      )}
    </Card>
  );
}
