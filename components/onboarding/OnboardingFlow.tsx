"use client";

import * as React from "react";
import {
  AlertCircle,
  CheckCircle2,
  Clapperboard,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  RefreshCw,
  Wrench,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProviders";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { useToast } from "@/components/ui/Toast";
import { addAndVerifyGeminiKey } from "@/lib/geminiClient";
import {
  prepareAllVideoTools,
  type VideoToolsSnapshot,
} from "@/lib/videoToolsManager";

export default function OnboardingFlow() {
  const { t, updateProfile } = useApp();
  const { showToast } = useToast();

  const [step, setStep] = React.useState<1 | 2 | 3>(1);
  const [apiKey, setApiKey] = React.useState("");
  const [showKey, setShowKey] = React.useState(false);
  const [keyError, setKeyError] = React.useState("");
  const [saving, setSaving] = React.useState(false);

  const [checkingTools, setCheckingTools] = React.useState(false);
  const [toolStatusText, setToolStatusText] = React.useState("");
  const [toolsSnapshot, setToolsSnapshot] =
    React.useState<VideoToolsSnapshot | null>(null);

  const runToolPrep = React.useCallback(async () => {
    setCheckingTools(true);
    try {
      const snap = await prepareAllVideoTools((msg) => setToolStatusText(msg));
      setToolsSnapshot(snap);
    } catch {
      setToolsSnapshot(null);
    } finally {
      setCheckingTools(false);
    }
  }, []);

  const enterStep3 = React.useCallback(() => {
    setStep(3);
    void runToolPrep();
  }, [runToolPrep]);

  const handleSaveKeyAndContinue = async () => {
    const trimmed = apiKey.trim();
    if (!trimmed) {
      setKeyError(t.onboarding.step2EmptyError);
      return;
    }
    setKeyError("");
    setSaving(true);
    try {
      await addAndVerifyGeminiKey(trimmed, "Primary Gemini Key");
      setApiKey("");
      enterStep3();
    } catch {
      showToast(t.common.somethingWentWrong, "error");
    } finally {
      setSaving(false);
    }
  };

  const handleFinish = async () => {
    setSaving(true);
    try {
      await updateProfile({ onboardingCompleted: true });
    } catch {
      showToast(t.common.somethingWentWrong, "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-dvh bg-[var(--bg-canvas)] text-[var(--text-primary)] flex flex-col">
      <header className="h-[60px] md:h-[64px] border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 md:px-8 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-[8px] bg-[var(--accent)] text-[var(--accent-fg)] flex items-center justify-center shrink-0">
            <Clapperboard className="h-[18px] w-[18px]" strokeWidth={1.75} />
          </div>
          <span className="text-[16px] font-semibold whitespace-nowrap">
            {t.appName}
          </span>
        </div>
        <span className="text-[13px] font-medium tabular-nums text-[var(--text-secondary)]">
          {t.onboarding.stepLabel} {step} / 3
        </span>
      </header>

      <main className="flex-1 flex items-center justify-center px-4 py-8">
        <div className="w-full max-w-[520px]">
          {/* Step Progress Bar */}
          <div className="grid grid-cols-3 gap-2 mb-6" aria-hidden="true">
            {[1, 2, 3].map((idx) => (
              <div
                key={idx}
                className={
                  idx <= step
                    ? "h-1 rounded-full bg-[var(--accent)]"
                    : "h-1 rounded-full bg-[var(--border-subtle)]"
                }
              />
            ))}
          </div>

          {step === 1 && (
            <Card padding="lg" className="flex flex-col gap-5">
              <div className="aspect-[16/9] rounded-[12px] bg-[var(--bg-raised)] border border-[var(--border-subtle)] p-4 flex flex-col justify-between">
                <div className="flex items-center justify-between">
                  <span className="text-[12px] font-medium text-[var(--text-secondary)]">
                    {t.appName}
                  </span>
                  <span className="w-2.5 h-2.5 rounded-[4px] bg-[var(--accent)]" />
                </div>
                <div className="flex flex-col gap-2 my-auto">
                  <div className="h-3 w-2/3 rounded-[4px] bg-[var(--border-strong)]" />
                  <div className="h-3 w-1/2 rounded-[4px] bg-[var(--border-subtle)]" />
                </div>
                <div className="h-2 rounded-full bg-[var(--bg-surface)] overflow-hidden border border-[var(--border-subtle)]">
                  <div className="h-full w-1/3 bg-[var(--accent)]" />
                </div>
              </div>

              <div className="flex flex-col gap-2">
                <h1 className="text-[26px] font-semibold leading-[1.35] text-balance">
                  {t.onboarding.step1Heading}
                </h1>
                <p className="text-[14px] leading-[1.65] text-[var(--text-secondary)]">
                  {t.onboarding.step1Description}
                </p>
              </div>

              <Button
                variant="primary"
                fullWidth
                onClick={() => setStep(2)}
              >
                {t.onboarding.step1Primary}
              </Button>
            </Card>
          )}

          {step === 2 && (
            <Card padding="lg" className="flex flex-col gap-5">
              <div className="w-11 h-11 rounded-[10px] bg-[var(--bg-raised)] border border-[var(--border-subtle)] flex items-center justify-center">
                <KeyRound className="h-5 w-5 text-[var(--text-primary)]" strokeWidth={1.75} />
              </div>

              <div className="flex flex-col gap-2">
                <h1 className="text-[26px] font-semibold leading-[1.35] text-balance">
                  {t.onboarding.step2Heading}
                </h1>
                <p className="text-[14px] leading-[1.65] text-[var(--text-secondary)]">
                  {t.onboarding.step2Description}
                </p>
              </div>

              <div className="flex flex-col gap-2">
                <Input
                  label={t.onboarding.step2InputLabel}
                  type={showKey ? "text" : "password"}
                  value={apiKey}
                  onChange={(e) => {
                    setApiKey(e.target.value);
                    if (keyError) setKeyError("");
                  }}
                  placeholder={t.onboarding.step2InputPlaceholder}
                  helperText={t.onboarding.step2Helper}
                  error={keyError}
                  autoComplete="off"
                  spellCheck={false}
                  rightElement={
                    <button
                      type="button"
                      onClick={() => setShowKey((v) => !v)}
                      aria-label={showKey ? "Hide API key" : "Show API key"}
                      className="focus-ring min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-[8px] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                    >
                      {showKey ? (
                        <EyeOff className="h-[18px] w-[18px]" strokeWidth={1.75} />
                      ) : (
                        <Eye className="h-[18px] w-[18px]" strokeWidth={1.75} />
                      )}
                    </button>
                  }
                />

                <a
                  href="https://aistudio.google.com/apikey"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="focus-ring inline-flex items-center gap-1.5 text-[13px] font-medium text-[var(--accent)] hover:underline w-fit min-h-[44px]"
                >
                  <span>{t.onboarding.step2GetKeyLink}</span>
                  <ExternalLink className="h-3.5 w-3.5" strokeWidth={1.75} />
                </a>
              </div>

              <p className="text-[13px] leading-[1.6] text-[var(--text-secondary)] rounded-[10px] bg-[var(--bg-raised)] border border-[var(--border-subtle)] p-3">
                {t.onboarding.step2LocalNote}
              </p>

              <div className="flex flex-col gap-2.5 pt-1">
                <Button
                  variant="primary"
                  fullWidth
                  loading={saving}
                  onClick={handleSaveKeyAndContinue}
                >
                  {saving ? t.onboarding.saving : t.onboarding.step2Primary}
                </Button>
                <Button
                  variant="tertiary"
                  fullWidth
                  disabled={saving}
                  onClick={enterStep3}
                >
                  {t.onboarding.step2Secondary}
                </Button>
              </div>
            </Card>
          )}

          {step === 3 && (
            <Card padding="lg" className="flex flex-col gap-5">
              <div className="w-11 h-11 rounded-[10px] bg-[var(--bg-raised)] border border-[var(--border-subtle)] flex items-center justify-center">
                <Wrench className="h-5 w-5 text-[var(--text-primary)]" strokeWidth={1.75} />
              </div>

              <div className="flex flex-col gap-2">
                <h1 className="text-[26px] font-semibold leading-[1.35] text-balance">
                  {t.onboarding.step3Heading}
                </h1>
                <p className="text-[14px] leading-[1.65] text-[var(--text-secondary)]">
                  {toolsSnapshot?.plainNotice || t.onboarding.step3Description}
                </p>
              </div>

              <div className="rounded-[12px] bg-[var(--bg-raised)] border border-[var(--border-subtle)] p-4 flex flex-col gap-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[13px] font-semibold text-[var(--text-primary)] flex items-center gap-2">
                    {checkingTools ? (
                      <Loader2 className="h-4 w-4 animate-spin text-[var(--accent)] shrink-0" strokeWidth={1.75} />
                    ) : toolsSnapshot?.tools.every((tool) => tool.installState === "ready") ? (
                      <CheckCircle2 className="h-4 w-4 text-[var(--status-success)] shrink-0" strokeWidth={1.75} />
                    ) : (
                      <AlertCircle className="h-4 w-4 text-[var(--status-warning)] shrink-0" strokeWidth={1.75} />
                    )}
                    <span>
                      {checkingTools
                        ? toolStatusText || t.common.loading
                        : t.onboarding.step3StatusBadge}
                    </span>
                  </span>

                  <button
                    type="button"
                    disabled={checkingTools}
                    onClick={() => void runToolPrep()}
                    className="focus-ring min-h-[36px] px-2.5 rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[12px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] inline-flex items-center gap-1.5 disabled:opacity-50"
                  >
                    <RefreshCw className="h-3.5 w-3.5" strokeWidth={1.75} />
                    <span>Recheck</span>
                  </button>
                </div>

                {toolsSnapshot ? (
                  <div className="flex flex-col gap-2 pt-1 border-t border-[var(--border-subtle)]">
                    {toolsSnapshot.tools.map((tool) => (
                      <div key={tool.id} className="flex flex-col gap-0.5 text-[12px]">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-medium text-[var(--text-primary)]">
                            {tool.name}
                          </span>
                          <span
                            className={
                              tool.installState === "ready"
                                ? "font-semibold text-[var(--status-success)]"
                                : "font-semibold text-[var(--status-warning)]"
                            }
                          >
                            {tool.installState === "ready" ? "Ready" : tool.installState}
                          </span>
                        </div>
                        <span className="text-[var(--text-secondary)]">
                          {tool.detailMessage} · {tool.sizeNote}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-[13px] leading-[1.6] text-[var(--text-secondary)]">
                    {t.onboarding.step3ModuleNote}
                  </p>
                )}
              </div>

              <Button
                variant="primary"
                fullWidth
                loading={saving}
                onClick={handleFinish}
              >
                {saving ? t.onboarding.saving : t.onboarding.step3Primary}
              </Button>
            </Card>
          )}
        </div>
      </main>
    </div>
  );
}
