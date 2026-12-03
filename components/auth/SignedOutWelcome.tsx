"use client";

import * as React from "react";
import { Clapperboard, Globe, Layers, ShieldCheck } from "lucide-react";
import { useApp } from "@/components/providers/AppProviders";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { useToast } from "@/components/ui/Toast";

export default function SignedOutWelcome() {
  const { signInWithGoogle, t, language, setLanguage } = useApp();
  const { showToast } = useToast();
  const [signingIn, setSigningIn] = React.useState(false);

  const handleSignIn = async () => {
    if (signingIn) return;
    setSigningIn(true);
    try {
      await signInWithGoogle();
    } catch {
      showToast(t.auth.signInError, "error");
    } finally {
      setSigningIn(false);
    }
  };

  return (
    <div className="min-h-dvh bg-[var(--bg-canvas)] text-[var(--text-primary)] flex flex-col">
      {/* Compact Top Bar */}
      <header className="h-[60px] md:h-[64px] border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 md:px-8 flex items-center justify-between gap-4">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-[8px] bg-[var(--accent)] text-[var(--accent-fg)] flex items-center justify-center shrink-0">
            <Clapperboard className="h-[18px] w-[18px]" strokeWidth={1.75} />
          </div>
          <span className="text-[16px] font-semibold tracking-tight whitespace-nowrap">
            {t.appName}
          </span>
        </div>

        <button
          type="button"
          onClick={() => void setLanguage(language === "en" ? "bn" : "en")}
          aria-label={language === "en" ? "Switch to Bengali" : "Switch to English"}
          className="focus-ring min-h-[44px] px-3 rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-raised)] inline-flex items-center gap-2 text-[13px] font-medium whitespace-nowrap shrink-0"
        >
          <Globe className="h-4 w-4 text-[var(--text-secondary)]" strokeWidth={1.75} />
          <span>{language === "en" ? "বাংলা" : "English"}</span>
        </button>
      </header>

      {/* Main Welcome Content */}
      <main className="flex-1 flex items-center justify-center px-4 py-8 md:px-8">
        <div className="w-full max-w-[920px] grid grid-cols-1 md:grid-cols-2 gap-8 md:gap-10 items-center">
          {/* Copy & Sign In */}
          <div className="flex flex-col gap-5">
            <h1 className="text-[28px] sm:text-[32px] font-semibold leading-[1.3] tracking-tight text-[var(--text-primary)] text-balance">
              {t.auth.welcomeHeading}
            </h1>
            <p className="text-[15px] leading-[1.65] text-[var(--text-secondary)]">
              {t.auth.welcomeDescription}
            </p>

            <div className="pt-1 flex flex-col gap-3">
              <Button
                variant="primary"
                size="md"
                loading={signingIn}
                onClick={handleSignIn}
                className="w-full sm:w-auto"
              >
                {signingIn ? t.auth.signingIn : t.auth.signInWithGoogle}
              </Button>
              <p className="flex items-start gap-2 text-[13px] leading-[1.55] text-[var(--text-secondary)]">
                <ShieldCheck
                  className="h-4 w-4 shrink-0 mt-0.5 text-[var(--text-secondary)]"
                  strokeWidth={1.75}
                />
                <span>{t.auth.privacyNote}</span>
              </p>
            </div>
          </div>

          {/* Clean Structural Product Preview (no stock graphics, no fake stats) */}
          <Card padding="lg" className="flex flex-col gap-4">
            <div className="aspect-[16/10] rounded-[12px] bg-[var(--bg-raised)] border border-[var(--border-subtle)] p-4 flex flex-col justify-between">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-[12px] font-medium text-[var(--text-secondary)]">
                  <Layers className="h-4 w-4" strokeWidth={1.75} />
                  <span>9:16 · 16:9 · 1:1</span>
                </div>
                <span className="w-2.5 h-2.5 rounded-[4px] bg-[var(--accent)]" />
              </div>

              <div className="my-auto flex flex-col gap-2.5">
                <div className="h-3 w-3/4 rounded-[4px] bg-[var(--border-strong)]" />
                <div className="h-3 w-1/2 rounded-[4px] bg-[var(--border-subtle)]" />
              </div>

              <div className="grid grid-cols-3 gap-2 pt-2 border-t border-[var(--border-subtle)]">
                <div className="h-6 rounded-[6px] bg-[var(--bg-surface)] border border-[var(--border-subtle)]" />
                <div className="h-6 rounded-[6px] bg-[var(--accent-tint)] border border-[var(--accent)]/40" />
                <div className="h-6 rounded-[6px] bg-[var(--bg-surface)] border border-[var(--border-subtle)]" />
              </div>
            </div>

            <div className="flex items-center justify-between text-[13px] text-[var(--text-secondary)]">
              <span>{t.appName}</span>
              <span>Inter · Noto Sans Bengali</span>
            </div>
          </Card>
        </div>
      </main>
    </div>
  );
}
