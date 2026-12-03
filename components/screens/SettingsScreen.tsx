"use client";

import * as React from "react";
import {
  AlertCircle,
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Brain,
  Check,
  CheckCircle2,
  ChevronRight,
  Clock,
  Copy,
  Cpu,
  ExternalLink,
  Eye,
  EyeOff,
  Film,
  Globe,
  HardDrive,
  Info,
  KeyRound,
  Loader2,
  LogOut,
  Monitor,
  Moon,
  Palette,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Scale,
  Shield,
  Sun,
  Trash2,
  User as UserIcon,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProviders";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Dialog } from "@/components/ui/Dialog";
import { Input, Textarea } from "@/components/ui/Input";
import { ModelPickerSheet } from "@/components/ui/ModelPickerSheet";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { useToast } from "@/components/ui/Toast";
import {
  clearAllStoredGeminiKeys,
  getActiveCooldownsForKey,
  getPreferredModelId,
  listStoredGeminiKeys,
  removeStoredGeminiKey,
  reorderStoredGeminiKey,
  setPreferredModelId,
  updateStoredGeminiKeyMeta,
  type ApiKeySummary,
} from "@/lib/crypto";
import {
  addAndVerifyGeminiKey,
  verifyStoredKeyInBackground,
} from "@/lib/geminiClient";
import type { LanguageCode, ThemeMode } from "@/lib/i18n/types";
import {
  clearAllMediaBlobs,
  clearComposerDraft,
  getLocalStorageEstimate,
  getMediaBlobStats,
  wipeLocalWorkspaceData,
} from "@/lib/localDb";
import {
  detectExportCapabilities,
  type ComboKey,
  type DeviceExportCapabilities,
} from "@/lib/videoExporter";
import {
  formatToolBytes,
  getVideoToolsSnapshot,
  removeCachedTypographyPack,
  verifyAndCacheTypographyPack,
  verifyBrowserExportEngine,
  type VideoToolsSnapshot,
} from "@/lib/videoToolsManager";
import { cn } from "@/lib/utils";

export type SettingsCategoryId =
  | "account"
  | "apiKeys"
  | "models"
  | "videoDefaults"
  | "memory"
  | "storageTools"
  | "appearance"
  | "language"
  | "privacyData"
  | "aboutLegal"
  | "dangerZone";

interface CategoryDef {
  id: SettingsCategoryId;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
}

const CATEGORIES: CategoryDef[] = [
  { id: "account", icon: UserIcon },
  { id: "apiKeys", icon: KeyRound },
  { id: "models", icon: Cpu },
  { id: "videoDefaults", icon: Film },
  { id: "memory", icon: Brain },
  { id: "storageTools", icon: HardDrive },
  { id: "appearance", icon: Palette },
  { id: "language", icon: Globe },
  { id: "privacyData", icon: Shield },
  { id: "aboutLegal", icon: Info },
  { id: "dangerZone", icon: AlertTriangle },
];

const VIDEO_DEFAULTS_KEY = "motion-studio-video-defaults";
const BRAND_MEMORY_KEY = "motion-studio-brand-memory-v1";

interface VideoDefaultsPrefs {
  aspectRatio: "9:16" | "1:1" | "16:9" | "4:5";
  durationSeconds: 15 | 30 | 60;
  resolution: "720p" | "1080p";
  fps: 24 | 30 | 60;
  captionsEnabled: boolean;
  soundEffectsEnabled: boolean;
}

const DEFAULT_VIDEO_PREFS: VideoDefaultsPrefs = {
  aspectRatio: "9:16",
  durationSeconds: 30,
  resolution: "1080p",
  fps: 30,
  captionsEnabled: true,
  soundEffectsEnabled: true,
};

interface BrandMemoryPrefs {
  brandName: string;
  toneNotes: string;
  audienceNotes: string;
  signOff: string;
}

const DEFAULT_BRAND_MEMORY: BrandMemoryPrefs = {
  brandName: "",
  toneNotes: "",
  audienceNotes: "",
  signOff: "",
};

const THIRD_PARTY_LICENSES = [
  { name: "mp4-muxer", version: "^5.2.2", license: "MIT", role: "Client-side MP4 container muxing" },
  { name: "webm-muxer", version: "^5.1.4", license: "MIT", role: "Client-side WebM container fallback muxing" },
  { name: "next", version: "15.4.9", license: "MIT", role: "React application framework" },
  { name: "react / react-dom", version: "19.2.1", license: "MIT", role: "UI rendering library" },
  { name: "@google/genai", version: "^2.4.0", license: "Apache-2.0", role: "Gemini API client SDK" },
  { name: "firebase", version: "^13.4.0", license: "Apache-2.0", role: "Authentication & Firestore SDK" },
  { name: "motion", version: "^12.23.24", license: "MIT", role: "UI transitions" },
  { name: "lucide-react", version: "^0.553.0", license: "ISC", role: "Interface icons" },
  { name: "tailwindcss", version: "4.1.11", license: "MIT", role: "Utility CSS framework" },
  { name: "clsx / tailwind-merge / @hookform/resolvers", version: "Latest", license: "MIT", role: "Classname & validation helpers" },
  { name: "class-variance-authority", version: "^0.7.1", license: "Apache-2.0", role: "Component variant utility" },
  { name: "Inter & Noto Sans Bengali", version: "Google Fonts", license: "SIL OFL 1.1", role: "Latin & Bengali typography" },
] as const;

export default function SettingsScreen() {
  const {
    user,
    profile,
    t,
    theme,
    language,
    setTheme,
    setLanguage,
    updateProfile,
    signOutUser,
  } = useApp();
  const { showToast } = useToast();

  const [mobileSelected, setMobileSelected] =
    React.useState<SettingsCategoryId | null>(null);
  const [desktopSelected, setDesktopSelected] =
    React.useState<SettingsCategoryId>("account");

  // Account edit state
  const [draftDisplayName, setDraftDisplayName] = React.useState<string | null>(
    null
  );
  const displayName =
    draftDisplayName ?? profile?.displayName ?? user?.displayName ?? "";
  const [savingProfile, setSavingProfile] = React.useState(false);
  const [copiedUid, setCopiedUid] = React.useState(false);
  const [signOutConfirmOpen, setSignOutConfirmOpen] = React.useState(false);

  // API Keys state
  const [localKeys, setLocalKeys] = React.useState<ApiKeySummary[]>([]);
  const [newKeyInput, setNewKeyInput] = React.useState("");
  const [newKeyNickname, setNewKeyNickname] = React.useState("");
  const [showNewKey, setShowNewKey] = React.useState(false);
  const [addingKey, setAddingKey] = React.useState(false);
  const [addKeyError, setAddKeyError] = React.useState("");
  const [removeKeyTarget, setRemoveKeyTarget] =
    React.useState<ApiKeySummary | null>(null);
  const [clearKeysConfirmOpen, setClearKeysConfirmOpen] = React.useState(false);
  const [expandedKeyModels, setExpandedKeyModels] = React.useState<
    Record<string, boolean>
  >({});

  // Models state
  const [preferredModel, setPreferredModel] = React.useState("auto");
  const [modelPickerOpen, setModelPickerOpen] = React.useState(false);

  // Video Defaults state
  const [videoDefaults, setVideoDefaults] =
    React.useState<VideoDefaultsPrefs>(DEFAULT_VIDEO_PREFS);
  const [exportCaps, setExportCaps] =
    React.useState<DeviceExportCapabilities | null>(null);

  // Local Brand Memory state
  const [brandMemory, setBrandMemory] =
    React.useState<BrandMemoryPrefs>(DEFAULT_BRAND_MEMORY);

  // Storage & Video Tools state
  const [toolsSnapshot, setToolsSnapshot] =
    React.useState<VideoToolsSnapshot | null>(null);
  const [verifyingTypography, setVerifyingTypography] = React.useState(false);
  const [verifyingEngine, setVerifyingEngine] = React.useState(false);
  const typographyAbortRef = React.useRef<AbortController | null>(null);
  const [mediaBlobStats, setMediaBlobStats] = React.useState<{
    count: number;
    totalBytes: number;
  }>({ count: 0, totalBytes: 0 });
  const [storageEstimate, setStorageEstimate] = React.useState<{
    usageBytes: number;
    quotaBytes: number;
  } | null>(null);
  const [clearMediaConfirmOpen, setClearMediaConfirmOpen] =
    React.useState(false);

  // Danger Zone confirmation state
  const [wipeConfirmOpen, setWipeConfirmOpen] = React.useState(false);
  const [wipingAll, setWipingAll] = React.useState(false);

  const reloadKeys = React.useCallback(async () => {
    const list = await listStoredGeminiKeys();
    setLocalKeys(list);
  }, []);

  const reloadStorageAndTools = React.useCallback(async () => {
    const [snap, stats, est] = await Promise.all([
      getVideoToolsSnapshot().catch(() => null),
      getMediaBlobStats().catch(() => ({ count: 0, totalBytes: 0 })),
      getLocalStorageEstimate().catch(() => null),
    ]);
    if (snap) {
      setToolsSnapshot(snap);
      if (snap.capabilities) setExportCaps(snap.capabilities);
    }
    setMediaBlobStats(stats);
    setStorageEstimate(est);
  }, []);

  React.useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const sec = params.get("section");

    queueMicrotask(() => {
      setPreferredModel(getPreferredModelId());

      try {
        const rawDefaults = localStorage.getItem(VIDEO_DEFAULTS_KEY);
        if (rawDefaults) {
          const parsed = JSON.parse(rawDefaults) as Partial<VideoDefaultsPrefs>;
          setVideoDefaults((prev) => ({
            ...prev,
            aspectRatio: parsed.aspectRatio ?? prev.aspectRatio,
            durationSeconds:
              parsed.durationSeconds === 15 ||
              parsed.durationSeconds === 30 ||
              parsed.durationSeconds === 60
                ? parsed.durationSeconds
                : prev.durationSeconds,
            resolution: parsed.resolution ?? prev.resolution,
            fps: parsed.fps ?? prev.fps,
            captionsEnabled:
              typeof parsed.captionsEnabled === "boolean"
                ? parsed.captionsEnabled
                : prev.captionsEnabled,
            soundEffectsEnabled:
              typeof parsed.soundEffectsEnabled === "boolean"
                ? parsed.soundEffectsEnabled
                : prev.soundEffectsEnabled,
          }));
        }
      } catch {
        // Ignore malformed local defaults
      }

      try {
        const rawMemory = localStorage.getItem(BRAND_MEMORY_KEY);
        if (rawMemory) {
          const parsed = JSON.parse(rawMemory) as Partial<BrandMemoryPrefs>;
          setBrandMemory({
            brandName: parsed.brandName || "",
            toneNotes: parsed.toneNotes || "",
            audienceNotes: parsed.audienceNotes || "",
            signOff: parsed.signOff || "",
          });
        }
      } catch {
        // Ignore malformed local memory
      }

      if (!sec) return;
      if (sec === "about") {
        setDesktopSelected("aboutLegal");
        setMobileSelected("aboutLegal");
      } else if (CATEGORIES.some((c) => c.id === (sec as SettingsCategoryId))) {
        const id = sec as SettingsCategoryId;
        setDesktopSelected(id);
        setMobileSelected(id);
      }
    });
  }, []);

  React.useEffect(() => {
    let active = true;
    listStoredGeminiKeys()
      .then((list) => {
        if (active) setLocalKeys(list);
      })
      .catch(() => {});
    Promise.all([
      getVideoToolsSnapshot().catch(() => null),
      getMediaBlobStats().catch(() => ({ count: 0, totalBytes: 0 })),
      getLocalStorageEstimate().catch(() => null),
    ]).then(([snap, stats, est]) => {
      if (!active) return;
      if (snap) {
        setToolsSnapshot(snap);
        if (snap.capabilities) setExportCaps(snap.capabilities);
      } else {
        void detectExportCapabilities(false)
          .then((caps) => {
            if (active) setExportCaps(caps);
          })
          .catch(() => {});
      }
      setMediaBlobStats(stats);
      setStorageEstimate(est);
    });
    return () => {
      active = false;
      typographyAbortRef.current?.abort();
    };
  }, []);

  const handleCopyUserId = async () => {
    if (!user?.uid) return;
    try {
      await navigator.clipboard.writeText(user.uid);
      setCopiedUid(true);
      showToast(t.settings.account.userIdCopied, "success");
      window.setTimeout(() => setCopiedUid(false), 2000);
    } catch {
      showToast(t.common.somethingWentWrong, "error");
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!displayName.trim()) return;
    setSavingProfile(true);
    try {
      await updateProfile({ displayName: displayName.trim() });
      setDraftDisplayName(null);
      showToast(t.settings.account.profileSaved, "success");
    } catch {
      showToast(t.common.somethingWentWrong, "error");
    } finally {
      setSavingProfile(false);
    }
  };

  const handleThemeChange = async (mode: ThemeMode) => {
    try {
      await setTheme(mode);
      showToast(t.settings.appearance.savedToast, "success");
    } catch {
      showToast(t.common.somethingWentWrong, "error");
    }
  };

  const handleLanguageChange = async (lang: LanguageCode) => {
    try {
      await setLanguage(lang);
      showToast(
        lang === "bn" ? "ভাষা আপডেট হয়েছে" : "Language updated",
        "success"
      );
    } catch {
      showToast(t.common.somethingWentWrong, "error");
    }
  };

  const handleAddKey = async (e: React.FormEvent) => {
    e.preventDefault();
    const raw = newKeyInput.trim();
    if (!raw) {
      setAddKeyError("Paste a Gemini API key first.");
      return;
    }
    setAddKeyError("");
    setAddingKey(true);
    try {
      await addAndVerifyGeminiKey(raw, newKeyNickname.trim(), () => {
        void reloadKeys();
      });
      setNewKeyInput("");
      setNewKeyNickname("");
      await reloadKeys();
      showToast("Key saved on device. Verifying models...", "success");
    } catch {
      showToast(t.common.somethingWentWrong, "error");
    } finally {
      setAddingKey(false);
    }
  };

  const handleClearKeys = async () => {
    try {
      await clearAllStoredGeminiKeys();
      setLocalKeys([]);
      setClearKeysConfirmOpen(false);
      showToast(t.settings.apiKeys.keysCleared, "success");
    } catch {
      showToast(t.common.somethingWentWrong, "error");
    }
  };

  const handleRemoveSingleKey = async () => {
    if (!removeKeyTarget) return;
    try {
      await removeStoredGeminiKey(removeKeyTarget.id);
      setRemoveKeyTarget(null);
      await reloadKeys();
      showToast("API key removed", "success");
    } catch {
      showToast(t.common.somethingWentWrong, "error");
    }
  };

  const persistVideoDefaults = (next: VideoDefaultsPrefs, silent = false) => {
    setVideoDefaults(next);
    if (typeof window !== "undefined") {
      try {
        localStorage.setItem(VIDEO_DEFAULTS_KEY, JSON.stringify(next));
        if (!silent) {
          showToast("Default video settings saved", "success");
        }
      } catch {
        showToast(t.common.somethingWentWrong, "error");
      }
    }
  };

  const handleVerifyTypography = async () => {
    typographyAbortRef.current?.abort();
    const controller = new AbortController();
    typographyAbortRef.current = controller;
    setVerifyingTypography(true);
    try {
      const res = await verifyAndCacheTypographyPack(controller.signal);
      await reloadStorageAndTools();
      showToast(res.detailMessage, res.ok ? "success" : "info");
    } finally {
      setVerifyingTypography(false);
    }
  };

  const handlePauseTypography = () => {
    typographyAbortRef.current?.abort();
  };

  const handleRemoveTypographyCache = async () => {
    await removeCachedTypographyPack();
    await reloadStorageAndTools();
    showToast("Cached typography assets removed", "success");
  };

  const handleVerifyEngine = async () => {
    setVerifyingEngine(true);
    try {
      const res = await verifyBrowserExportEngine();
      await reloadStorageAndTools();
      showToast(res.detailMessage, res.ok ? "success" : "info");
    } finally {
      setVerifyingEngine(false);
    }
  };

  const handleClearMediaCache = async () => {
    try {
      await clearAllMediaBlobs();
      setClearMediaConfirmOpen(false);
      await reloadStorageAndTools();
      showToast("Rendered video & audio cache cleared", "success");
    } catch {
      showToast(t.common.somethingWentWrong, "error");
    }
  };

  const handleWipeAllLocalData = async () => {
    setWipingAll(true);
    try {
      await wipeLocalWorkspaceData();
      await clearAllStoredGeminiKeys();
      await removeCachedTypographyPack();
      if (typeof window !== "undefined") {
        localStorage.removeItem(VIDEO_DEFAULTS_KEY);
        localStorage.removeItem(BRAND_MEMORY_KEY);
      }
      setLocalKeys([]);
      setVideoDefaults(DEFAULT_VIDEO_PREFS);
      setBrandMemory(DEFAULT_BRAND_MEMORY);
      setWipeConfirmOpen(false);
      await reloadStorageAndTools();
      showToast("All local workspace data removed from this device", "success");
    } catch {
      showToast(t.common.somethingWentWrong, "error");
    } finally {
      setWipingAll(false);
    }
  };

  const renderCategoryContent = (categoryId: SettingsCategoryId) => {
    switch (categoryId) {
      case "account": {
        const avatarUrl = profile?.photoURL || user?.photoURL || "";
        const nameValue = profile?.displayName || user?.displayName || "Creator";
        const initials = nameValue.slice(0, 2).toUpperCase();

        return (
          <div className="flex flex-col gap-5">
            <h2 className="text-[22px] font-semibold leading-[1.35]">
              {t.settings.account.title}
            </h2>

            <Card padding="lg" className="flex flex-col gap-5">
              <div className="flex items-center gap-3.5">
                {avatarUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={avatarUrl}
                    alt={nameValue}
                    referrerPolicy="no-referrer"
                    className="w-14 h-14 rounded-[12px] object-cover border border-[var(--border-subtle)] shrink-0"
                  />
                ) : (
                  <span className="w-14 h-14 rounded-[12px] bg-[var(--bg-raised)] border border-[var(--border-subtle)] flex items-center justify-center text-[18px] font-semibold shrink-0">
                    {initials}
                  </span>
                )}
                <div className="min-w-0">
                  <p className="text-[16px] font-semibold truncate">{nameValue}</p>
                  <p className="text-[13px] text-[var(--text-secondary)] truncate">
                    {profile?.email || user?.email}
                  </p>
                </div>
              </div>

              <form onSubmit={handleSaveProfile} className="flex flex-col gap-4">
                <Input
                  label={t.settings.account.displayName}
                  value={displayName}
                  onChange={(e) => setDraftDisplayName(e.target.value)}
                  maxLength={100}
                />

                <Input
                  label={t.settings.account.email}
                  value={profile?.email || user?.email || ""}
                  readOnly
                />

                <div>
                  <Button
                    type="submit"
                    variant="primary"
                    size="sm"
                    loading={savingProfile}
                    disabled={
                      !displayName.trim() ||
                      displayName.trim() === (profile?.displayName || "")
                    }
                  >
                    {t.settings.account.saveProfile}
                  </Button>
                </div>
              </form>
            </Card>

            <Card padding="lg" className="flex flex-col gap-3">
              <div className="flex flex-col gap-1">
                <span className="text-[14px] font-semibold">
                  {t.settings.account.userId}
                </span>
                <code className="text-[13px] font-mono break-all rounded-[8px] bg-[var(--bg-raised)] border border-[var(--border-subtle)] px-3 py-2 text-[var(--text-primary)]">
                  {user?.uid}
                </code>
              </div>

              <p className="text-[13px] leading-[1.6] text-[var(--text-secondary)]">
                {t.settings.account.adminHelperNote}
              </p>

              <div>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={handleCopyUserId}
                  icon={
                    copiedUid ? (
                      <Check
                        className="h-4 w-4 text-[var(--status-success)]"
                        strokeWidth={1.75}
                      />
                    ) : (
                      <Copy className="h-4 w-4" strokeWidth={1.75} />
                    )
                  }
                >
                  {t.settings.account.copyUserId}
                </Button>
              </div>
            </Card>

            <Card padding="md" className="divide-y divide-[var(--border-subtle)]">
              <div className="py-2.5 flex items-center justify-between gap-4">
                <span className="text-[13px] text-[var(--text-secondary)]">
                  {t.settings.account.authMethod}
                </span>
                <span className="text-[13px] font-medium">
                  {t.settings.account.authMethodValue}
                </span>
              </div>
              <div className="py-2.5 flex items-center justify-between gap-4">
                <span className="text-[13px] text-[var(--text-secondary)]">
                  {t.settings.account.accountStatus}
                </span>
                <span className="text-[13px] font-medium text-[var(--status-success)]">
                  {t.settings.account.accountStatusVerified}
                </span>
              </div>
            </Card>

            <div>
              <Button
                variant="destructive"
                size="sm"
                onClick={() => setSignOutConfirmOpen(true)}
                icon={<LogOut className="h-4 w-4" strokeWidth={1.75} />}
              >
                {t.settings.account.signOut}
              </Button>
            </div>
          </div>
        );
      }

      case "apiKeys": {
        return (
          <div className="flex flex-col gap-5">
            <div className="flex flex-col gap-1">
              <h2 className="text-[22px] font-semibold leading-[1.35]">
                {t.settings.apiKeys.title}
              </h2>
              <p className="text-[14px] leading-[1.6] text-[var(--text-secondary)]">
                {t.settings.apiKeys.description}
              </p>
            </div>

            <Card padding="lg" className="flex flex-col gap-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-[15px] font-semibold">Add API key</h3>
                <a
                  href="https://aistudio.google.com/apikey"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="focus-ring inline-flex items-center gap-1 text-[13px] font-medium text-[var(--accent)] hover:underline"
                >
                  <span>Get key</span>
                  <ExternalLink className="h-3.5 w-3.5" strokeWidth={1.75} />
                </a>
              </div>

              <form onSubmit={handleAddKey} className="flex flex-col gap-3.5">
                <Input
                  label="Nickname (optional)"
                  placeholder="e.g. Personal Free Tier or Studio Key"
                  value={newKeyNickname}
                  onChange={(e) => setNewKeyNickname(e.target.value)}
                  maxLength={60}
                />

                <Input
                  label={t.onboarding.step2InputLabel}
                  type={showNewKey ? "text" : "password"}
                  placeholder="AIza..."
                  value={newKeyInput}
                  onChange={(e) => {
                    setNewKeyInput(e.target.value);
                    if (addKeyError) setAddKeyError("");
                  }}
                  error={addKeyError}
                  helperText="Saved encrypted immediately and verified in the background with a free model-list check."
                  autoComplete="off"
                  spellCheck={false}
                  rightElement={
                    <button
                      type="button"
                      onClick={() => setShowNewKey((v) => !v)}
                      aria-label={showNewKey ? "Hide API key" : "Show API key"}
                      className="focus-ring min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-[8px] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                    >
                      {showNewKey ? (
                        <EyeOff className="h-[18px] w-[18px]" strokeWidth={1.75} />
                      ) : (
                        <Eye className="h-[18px] w-[18px]" strokeWidth={1.75} />
                      )}
                    </button>
                  }
                />

                <div>
                  <Button
                    type="submit"
                    variant="primary"
                    size="sm"
                    loading={addingKey}
                    icon={<Plus className="h-4 w-4" strokeWidth={1.75} />}
                  >
                    Save & verify key
                  </Button>
                </div>
              </form>
            </Card>

            <Card padding="lg" className="flex flex-col gap-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-[15px] font-semibold">
                  {t.settings.apiKeys.storedKeysHeading}
                </h3>
                <span className="text-[12px] tabular-nums text-[var(--text-secondary)]">
                  {localKeys.length}
                </span>
              </div>

              {localKeys.length === 0 ? (
                <p className="text-[14px] leading-[1.6] text-[var(--text-secondary)]">
                  {t.settings.apiKeys.noKeysYet}
                </p>
              ) : (
                <div className="flex flex-col gap-3">
                  {localKeys.map((k, idx) => {
                    const cooldowns = getActiveCooldownsForKey(k.id);
                    const isModelsExpanded = Boolean(expandedKeyModels[k.id]);
                    const allModelsCooling =
                      k.discoveredModels.length > 0 &&
                      cooldowns.length >= k.discoveredModels.length;

                    return (
                      <div
                        key={k.id}
                        className={cn(
                          "rounded-[12px] border p-3.5 flex flex-col gap-3",
                          !k.enabled
                            ? "opacity-60 border-[var(--border-subtle)] bg-[var(--bg-raised)]/50"
                            : "border-[var(--border-subtle)] bg-[var(--bg-raised)]"
                        )}
                      >
                        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2.5">
                          <div className="min-w-0 flex flex-col gap-1">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-[14px] font-semibold truncate">
                                #{idx + 1} · {k.nickname}
                              </span>
                              <span className="text-[12px] font-mono text-[var(--text-secondary)]">
                                {k.maskedKey}
                              </span>
                            </div>

                            <div className="flex items-center gap-1.5 text-[12px] font-medium">
                              {k.health === "checking" && (
                                <>
                                  <Loader2
                                    className="h-3.5 w-3.5 animate-spin text-[var(--accent)] shrink-0"
                                    strokeWidth={1.75}
                                  />
                                  <span className="text-[var(--text-secondary)]">
                                    Checking connection...
                                  </span>
                                </>
                              )}
                              {k.health === "connected" && !allModelsCooling && (
                                <>
                                  <CheckCircle2
                                    className="h-3.5 w-3.5 text-[var(--status-success)] shrink-0"
                                    strokeWidth={1.75}
                                  />
                                  <span className="text-[var(--status-success)]">
                                    Connected · {k.discoveredModels.length} models
                                    {cooldowns.length > 0
                                      ? ` (${cooldowns.length} cooling down)`
                                      : ""}
                                  </span>
                                </>
                              )}
                              {k.health === "connected" && allModelsCooling && (
                                <>
                                  <Clock
                                    className="h-3.5 w-3.5 text-[var(--status-warning)] shrink-0"
                                    strokeWidth={1.75}
                                  />
                                  <span className="text-[var(--status-warning)]">
                                    Usage limit reached · Retry at{" "}
                                    {new Date(
                                      Math.min(...cooldowns.map((c) => c.untilMs))
                                    ).toLocaleTimeString()}
                                  </span>
                                </>
                              )}
                              {k.health === "invalid" && (
                                <>
                                  <AlertCircle
                                    className="h-3.5 w-3.5 text-[var(--status-error)] shrink-0"
                                    strokeWidth={1.75}
                                  />
                                  <span className="text-[var(--status-error)]">
                                    Invalid API key
                                  </span>
                                </>
                              )}
                              {k.health === "unavailable" && (
                                <>
                                  <AlertCircle
                                    className="h-3.5 w-3.5 text-[var(--status-warning)] shrink-0"
                                    strokeWidth={1.75}
                                  />
                                  <span className="text-[var(--status-warning)]">
                                    Unavailable (will retry automatically)
                                  </span>
                                </>
                              )}
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              disabled={idx === 0}
                              aria-label="Move priority up"
                              onClick={async () => {
                                const updated = await reorderStoredGeminiKey(
                                  k.id,
                                  "up"
                                );
                                setLocalKeys(updated);
                              }}
                              className="focus-ring min-h-[38px] min-w-[38px] inline-flex items-center justify-center rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] disabled:opacity-35"
                            >
                              <ArrowUp className="h-4 w-4" strokeWidth={1.75} />
                            </button>
                            <button
                              type="button"
                              disabled={idx === localKeys.length - 1}
                              aria-label="Move priority down"
                              onClick={async () => {
                                const updated = await reorderStoredGeminiKey(
                                  k.id,
                                  "down"
                                );
                                setLocalKeys(updated);
                              }}
                              className="focus-ring min-h-[38px] min-w-[38px] inline-flex items-center justify-center rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] disabled:opacity-35"
                            >
                              <ArrowDown className="h-4 w-4" strokeWidth={1.75} />
                            </button>
                            <button
                              type="button"
                              aria-label="Refresh connection"
                              onClick={() => {
                                void verifyStoredKeyInBackground(k.id).then(() =>
                                  reloadKeys()
                                );
                              }}
                              className="focus-ring min-h-[38px] min-w-[38px] inline-flex items-center justify-center rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-raised)]"
                            >
                              <RefreshCw className="h-4 w-4" strokeWidth={1.75} />
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                await updateStoredGeminiKeyMeta(k.id, {
                                  enabled: !k.enabled,
                                });
                                await reloadKeys();
                              }}
                              className="focus-ring min-h-[38px] px-2.5 rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[12px] font-medium"
                            >
                              {k.enabled ? "Enabled" : "Disabled"}
                            </button>
                            <button
                              type="button"
                              aria-label={t.common.remove}
                              onClick={() => setRemoveKeyTarget(k)}
                              className="focus-ring min-h-[38px] min-w-[38px] inline-flex items-center justify-center rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--status-error)]"
                            >
                              <Trash2 className="h-4 w-4" strokeWidth={1.75} />
                            </button>
                          </div>
                        </div>

                        {(k.discoveredModels.length > 0 || cooldowns.length > 0) && (
                          <div className="pt-2 border-t border-[var(--border-subtle)] flex flex-col gap-2">
                            {cooldowns.length > 0 && (
                              <div className="flex flex-col gap-1">
                                {cooldowns.map((cd) => (
                                  <p
                                    key={cd.modelId}
                                    className="text-[12px] text-[var(--status-warning)] tabular-nums"
                                  >
                                    Model{" "}
                                    <span className="font-mono font-semibold">
                                      {cd.modelId}
                                    </span>{" "}
                                    usage limit reached · Retry at{" "}
                                    {new Date(cd.untilMs).toLocaleTimeString()} (other
                                    models remain active)
                                  </p>
                                ))}
                              </div>
                            )}

                            {k.discoveredModels.length > 0 && (
                              <button
                                type="button"
                                onClick={() =>
                                  setExpandedKeyModels((prev) => ({
                                    ...prev,
                                    [k.id]: !prev[k.id],
                                  }))
                                }
                                className="focus-ring text-left text-[12px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] w-fit"
                              >
                                {isModelsExpanded
                                  ? "Hide discovered models"
                                  : `Show ${k.discoveredModels.length} discovered models`}
                              </button>
                            )}

                            {isModelsExpanded && (
                              <div className="flex flex-wrap gap-1.5">
                                {k.discoveredModels.map((m) => {
                                  const cooling = cooldowns.some(
                                    (c) => c.modelId === m.id
                                  );
                                  return (
                                    <span
                                      key={m.id}
                                      className={cn(
                                        "text-[11px] font-mono px-2 py-1 rounded-[6px] border",
                                        cooling
                                          ? "border-[var(--status-warning)]/40 text-[var(--status-warning)]"
                                          : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]"
                                      )}
                                    >
                                      {m.id}
                                      {cooling ? " (cooldown)" : ""}
                                    </span>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}

                  <div className="pt-1">
                    <Button
                      variant="destructive"
                      size="sm"
                      onClick={() => setClearKeysConfirmOpen(true)}
                      icon={<Trash2 className="h-4 w-4" strokeWidth={1.75} />}
                    >
                      {t.settings.apiKeys.removeAllKeys}
                    </Button>
                  </div>
                </div>
              )}
            </Card>

            <Card raised padding="md">
              <p className="text-[13px] leading-[1.6] text-[var(--text-secondary)]">
                {t.settings.apiKeys.localSecurityNote}
              </p>
            </Card>
          </div>
        );
      }

      case "models": {
        return (
          <div className="flex flex-col gap-5">
            <div className="flex flex-col gap-1">
              <h2 className="text-[22px] font-semibold leading-[1.35]">
                {t.settings.categories.models}
              </h2>
              <p className="text-[14px] leading-[1.6] text-[var(--text-secondary)]">
                Choose how Motion Studio selects models discovered from your own keys.
              </p>
            </div>

            <Card padding="lg" className="flex flex-col gap-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="min-w-0">
                  <span className="text-[13px] text-[var(--text-secondary)]">
                    Default planning & analysis model
                  </span>
                  <p className="text-[16px] font-semibold truncate">
                    {preferredModel === "auto"
                      ? "Auto (Best model)"
                      : preferredModel}
                  </p>
                </div>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setModelPickerOpen(true)}
                >
                  Choose model
                </Button>
              </div>
              <p className="text-[13px] leading-[1.6] text-[var(--text-secondary)] border-t border-[var(--border-subtle)] pt-3">
                Auto picks the best verified model available on your keys and switches to the next healthy model or key on rate limits or transient outages.
              </p>
            </Card>
          </div>
        );
      }

      case "videoDefaults": {
        const resOptions: {
          value: "720p" | "1080p";
          label: string;
          disabled?: boolean;
          title?: string;
        }[] = (["720p", "1080p"] as const).map((r) => {
          const cap = exportCaps?.matrix[`${r}_${videoDefaults.fps}` as ComboKey];
          return {
            value: r,
            label: r,
            disabled: cap ? !cap.supported : false,
            title: cap && !cap.supported ? cap.reason : undefined,
          };
        });

        const fpsOptions: {
          value: string;
          label: string;
          disabled?: boolean;
          title?: string;
        }[] = ([24, 30, 60] as const).map((f) => {
          const cap = exportCaps?.matrix[`${videoDefaults.resolution}_${f}` as ComboKey];
          return {
            value: String(f),
            label: `${f} FPS`,
            disabled: cap ? !cap.supported : false,
            title: cap && !cap.supported ? cap.reason : undefined,
          };
        });

        return (
          <div className="flex flex-col gap-5">
            <div className="flex flex-col gap-1">
              <h2 className="text-[22px] font-semibold leading-[1.35]">
                {t.settings.categories.videoDefaults}
              </h2>
              <p className="text-[14px] leading-[1.6] text-[var(--text-secondary)]">
                Set the starting format, duration, quality, and audio toggles for new projects.
              </p>
            </div>

            <Card padding="lg" className="flex flex-col gap-5">
              <div className="flex flex-col gap-2">
                <span className="text-[13px] font-medium text-[var(--text-secondary)]">
                  Default aspect ratio
                </span>
                <SegmentedControl<"9:16" | "1:1" | "16:9" | "4:5">
                  ariaLabel="Default aspect ratio"
                  fullWidth
                  value={videoDefaults.aspectRatio}
                  onChange={(aspectRatio) =>
                    persistVideoDefaults({ ...videoDefaults, aspectRatio })
                  }
                  options={[
                    { value: "9:16", label: "9:16" },
                    { value: "1:1", label: "1:1" },
                    { value: "16:9", label: "16:9" },
                    { value: "4:5", label: "4:5" },
                  ]}
                />
              </div>

              <div className="flex flex-col gap-2">
                <span className="text-[13px] font-medium text-[var(--text-secondary)]">
                  Default duration
                </span>
                <SegmentedControl<string>
                  ariaLabel="Default duration"
                  fullWidth
                  value={String(videoDefaults.durationSeconds)}
                  onChange={(val) =>
                    persistVideoDefaults({
                      ...videoDefaults,
                      durationSeconds: Number(val) as 15 | 30 | 60,
                    })
                  }
                  options={[
                    { value: "15", label: "15s" },
                    { value: "30", label: "30s" },
                    { value: "60", label: "60s" },
                  ]}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="flex flex-col gap-2">
                  <span className="text-[13px] font-medium text-[var(--text-secondary)]">
                    Default resolution
                  </span>
                  <SegmentedControl<"720p" | "1080p">
                    ariaLabel="Default resolution"
                    fullWidth
                    value={videoDefaults.resolution}
                    onChange={(resolution) =>
                      persistVideoDefaults({ ...videoDefaults, resolution })
                    }
                    options={resOptions}
                  />
                </div>

                <div className="flex flex-col gap-2">
                  <span className="text-[13px] font-medium text-[var(--text-secondary)]">
                    Default frame rate
                  </span>
                  <SegmentedControl<string>
                    ariaLabel="Default frame rate"
                    fullWidth
                    value={String(videoDefaults.fps)}
                    onChange={(val) =>
                      persistVideoDefaults({
                        ...videoDefaults,
                        fps: Number(val) as 24 | 30 | 60,
                      })
                    }
                    options={fpsOptions}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <button
                  type="button"
                  onClick={() =>
                    persistVideoDefaults({
                      ...videoDefaults,
                      captionsEnabled: !videoDefaults.captionsEnabled,
                    })
                  }
                  className={cn(
                    "focus-ring min-h-[48px] px-3.5 py-2.5 rounded-[10px] border flex items-center justify-between gap-3 text-left",
                    videoDefaults.captionsEnabled
                      ? "border-[var(--accent)] bg-[var(--accent-tint)]"
                      : "border-[var(--border-subtle)] bg-[var(--bg-raised)]"
                  )}
                >
                  <span className="text-[13px] font-medium">Captions on by default</span>
                  <span className="text-[12px] font-semibold">
                    {videoDefaults.captionsEnabled ? "On" : "Off"}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    persistVideoDefaults({
                      ...videoDefaults,
                      soundEffectsEnabled: !videoDefaults.soundEffectsEnabled,
                    })
                  }
                  className={cn(
                    "focus-ring min-h-[48px] px-3.5 py-2.5 rounded-[10px] border flex items-center justify-between gap-3 text-left",
                    videoDefaults.soundEffectsEnabled
                      ? "border-[var(--accent)] bg-[var(--accent-tint)]"
                      : "border-[var(--border-subtle)] bg-[var(--bg-raised)]"
                  )}
                >
                  <span className="text-[13px] font-medium">Sound effects on by default</span>
                  <span className="text-[12px] font-semibold">
                    {videoDefaults.soundEffectsEnabled ? "On" : "Off"}
                  </span>
                </button>
              </div>
            </Card>

            {exportCaps && (
              <Card raised padding="md" className="flex flex-col gap-1.5">
                <span className="text-[13px] font-semibold text-[var(--text-primary)]">
                  Detected encoder support on this browser
                </span>
                <p className="text-[13px] leading-[1.6] text-[var(--text-secondary)]">
                  {exportCaps.summaryMessage}
                </p>
              </Card>
            )}
          </div>
        );
      }

      case "memory": {
        const handleSaveMemory = (e: React.FormEvent) => {
          e.preventDefault();
          try {
            localStorage.setItem(BRAND_MEMORY_KEY, JSON.stringify(brandMemory));
            showToast("Creative memory saved on this device", "success");
          } catch {
            showToast(t.common.somethingWentWrong, "error");
          }
        };

        const handleClearMemory = () => {
          localStorage.removeItem(BRAND_MEMORY_KEY);
          setBrandMemory(DEFAULT_BRAND_MEMORY);
          showToast("Creative memory cleared", "success");
        };

        return (
          <div className="flex flex-col gap-5">
            <div className="flex flex-col gap-1">
              <h2 className="text-[22px] font-semibold leading-[1.35]">
                {t.settings.categories.memory}
              </h2>
              <p className="text-[14px] leading-[1.6] text-[var(--text-secondary)]">
                Store reusable brand cues, audience context, and sign-off notes locally on this device.
              </p>
            </div>

            <Card padding="lg">
              <form onSubmit={handleSaveMemory} className="flex flex-col gap-4">
                <Input
                  label="Channel or brand name"
                  placeholder="e.g. Dhaka Roast Lab"
                  value={brandMemory.brandName}
                  onChange={(e) =>
                    setBrandMemory((prev) => ({
                      ...prev,
                      brandName: e.target.value,
                    }))
                  }
                  maxLength={100}
                />

                <Textarea
                  label="Default tone & visual reminders"
                  placeholder="e.g. Crisp minimal typography, calm editorial pacing, avoid slang..."
                  value={brandMemory.toneNotes}
                  onChange={(e) =>
                    setBrandMemory((prev) => ({
                      ...prev,
                      toneNotes: e.target.value,
                    }))
                  }
                  rows={3}
                  maxLength={500}
                />

                <Input
                  label="Target audience"
                  placeholder="e.g. Young founders & creators in Bangladesh"
                  value={brandMemory.audienceNotes}
                  onChange={(e) =>
                    setBrandMemory((prev) => ({
                      ...prev,
                      audienceNotes: e.target.value,
                    }))
                  }
                  maxLength={200}
                />

                <Input
                  label="Preferred closing sign-off / CTA"
                  placeholder="e.g. Follow for weekly breakdowns"
                  value={brandMemory.signOff}
                  onChange={(e) =>
                    setBrandMemory((prev) => ({
                      ...prev,
                      signOff: e.target.value,
                    }))
                  }
                  maxLength={160}
                />

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <Button type="submit" variant="primary" size="sm">
                    Save memory
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={handleClearMemory}
                  >
                    Clear notes
                  </Button>
                </div>
              </form>
            </Card>

            <Card raised padding="md">
              <p className="text-[13px] leading-[1.6] text-[var(--text-secondary)]">
                Brand memory is stored locally in your browser and never uploaded to Firebase.
              </p>
            </Card>
          </div>
        );
      }

      case "storageTools": {
        return (
          <div className="flex flex-col gap-5">
            <div className="flex flex-col gap-1">
              <h2 className="text-[22px] font-semibold leading-[1.35]">
                {t.settings.categories.storageTools}
              </h2>
              <p className="text-[14px] leading-[1.6] text-[var(--text-secondary)]">
                Manage browser-cached typography, verify hardware video export capabilities, and inspect local storage usage.
              </p>
            </div>

            {toolsSnapshot && (
              <Card raised padding="md">
                <p className="text-[13px] leading-[1.65] text-[var(--text-primary)]">
                  {toolsSnapshot.plainNotice}
                </p>
              </Card>
            )}

            {/* Browser Video Tools */}
            <Card padding="lg" className="flex flex-col gap-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-[16px] font-semibold">Browser video tools</h3>
                <button
                  type="button"
                  onClick={() => void reloadStorageAndTools()}
                  className="focus-ring min-h-[36px] px-2.5 rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-raised)] text-[12px] font-medium inline-flex items-center gap-1.5"
                >
                  <RefreshCw className="h-3.5 w-3.5" strokeWidth={1.75} />
                  <span>Refresh</span>
                </button>
              </div>

              <div className="flex flex-col gap-3">
                {toolsSnapshot?.tools.map((tool) => {
                  const isTypo = tool.id === "typography_pack";
                  const busy = isTypo ? verifyingTypography : verifyingEngine;
                  const stateLabel = busy
                    ? "Verifying..."
                    : tool.installState === "ready"
                    ? "Ready"
                    : tool.installState === "interrupted"
                    ? "Paused / Interrupted"
                    : tool.installState === "error"
                    ? "Unavailable"
                    : "Not verified yet";

                  return (
                    <div
                      key={tool.id}
                      className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-raised)] p-4 flex flex-col gap-3"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                        <div className="min-w-0 flex flex-col gap-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-[14px] font-semibold text-[var(--text-primary)]">
                              {tool.name}
                            </span>
                            <span
                              className={cn(
                                "text-[11px] font-semibold px-2 py-0.5 rounded-[6px] border",
                                tool.installState === "ready" && !busy
                                  ? "border-[var(--status-success)]/40 text-[var(--status-success)]"
                                  : tool.installState === "error"
                                  ? "border-[var(--status-error)]/40 text-[var(--status-error)]"
                                  : "border-[var(--border-subtle)] text-[var(--text-secondary)]"
                              )}
                            >
                              {stateLabel}
                            </span>
                          </div>
                          <p className="text-[13px] leading-[1.55] text-[var(--text-secondary)]">
                            {tool.description}
                          </p>
                          <p className="text-[12px] text-[var(--text-secondary)] tabular-nums">
                            {tool.sizeNote} · {tool.detailMessage}
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {isTypo ? (
                          busy ? (
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={handlePauseTypography}
                              icon={<Pause className="h-3.5 w-3.5" strokeWidth={1.75} />}
                            >
                              Pause verification
                            </Button>
                          ) : (
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={() => void handleVerifyTypography()}
                              icon={<Play className="h-3.5 w-3.5" strokeWidth={1.75} />}
                            >
                              {tool.installState === "interrupted"
                                ? "Resume & verify"
                                : tool.installState === "ready"
                                ? "Re-verify fonts"
                                : "Verify & cache fonts"}
                            </Button>
                          )
                        ) : (
                          <Button
                            variant="secondary"
                            size="sm"
                            loading={verifyingEngine}
                            onClick={() => void handleVerifyEngine()}
                            icon={<RefreshCw className="h-3.5 w-3.5" strokeWidth={1.75} />}
                          >
                            {tool.installState === "ready"
                              ? "Re-check codecs"
                              : "Verify export engine"}
                          </Button>
                        )}

                        {tool.removable &&
                          (tool.installState === "ready" ||
                            tool.installState === "interrupted" ||
                            (tool.measuredBytes ?? 0) > 0) && (
                            <Button
                              variant="destructive"
                              size="sm"
                              onClick={() => void handleRemoveTypographyCache()}
                              icon={<Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />}
                            >
                              Remove cache
                            </Button>
                          )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </Card>

            {/* IndexedDB Media Storage */}
            <Card padding="lg" className="flex flex-col gap-4">
              <div className="flex flex-col gap-1">
                <h3 className="text-[16px] font-semibold">On-device project storage</h3>
                <p className="text-[13px] leading-[1.6] text-[var(--text-secondary)]">
                  Rendered MP4/WebM files and recorded voice tracks stored in browser IndexedDB.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[13px]">
                <div className="rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-raised)] px-3.5 py-3 flex flex-col gap-0.5">
                  <span className="text-[var(--text-secondary)]">Stored media blobs</span>
                  <span className="text-[16px] font-semibold tabular-nums">
                    {mediaBlobStats.count} file{mediaBlobStats.count === 1 ? "" : "s"} ·{" "}
                    {formatToolBytes(mediaBlobStats.totalBytes)}
                  </span>
                </div>
                <div className="rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-raised)] px-3.5 py-3 flex flex-col gap-0.5">
                  <span className="text-[var(--text-secondary)]">Browser storage quota</span>
                  <span className="text-[16px] font-semibold tabular-nums">
                    {storageEstimate
                      ? `${formatToolBytes(storageEstimate.usageBytes)} / ${formatToolBytes(
                          storageEstimate.quotaBytes
                        )}`
                      : "Unavailable"}
                  </span>
                </div>
              </div>

              <div>
                <Button
                  variant="destructive"
                  size="sm"
                  disabled={mediaBlobStats.count === 0}
                  onClick={() => setClearMediaConfirmOpen(true)}
                  icon={<Trash2 className="h-4 w-4" strokeWidth={1.75} />}
                >
                  Clear rendered media cache
                </Button>
              </div>
            </Card>
          </div>
        );
      }

      case "appearance": {
        return (
          <div className="flex flex-col gap-5">
            <div className="flex flex-col gap-1">
              <h2 className="text-[22px] font-semibold leading-[1.35]">
                {t.settings.appearance.title}
              </h2>
              <p className="text-[14px] leading-[1.6] text-[var(--text-secondary)]">
                {t.settings.appearance.description}
              </p>
            </div>

            <SegmentedControl<ThemeMode>
              ariaLabel={t.settings.appearance.title}
              fullWidth
              value={theme}
              onChange={(m) => void handleThemeChange(m)}
              options={[
                { value: "light", label: t.settings.appearance.light },
                { value: "dark", label: t.settings.appearance.dark },
                { value: "system", label: t.settings.appearance.system },
              ]}
            />

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {(
                [
                  { id: "light" as const, icon: Sun, label: t.settings.appearance.light },
                  { id: "dark" as const, icon: Moon, label: t.settings.appearance.dark },
                  {
                    id: "system" as const,
                    icon: Monitor,
                    label: t.settings.appearance.system,
                  },
                ]
              ).map((item) => {
                const Icon = item.icon;
                const active = theme === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => void handleThemeChange(item.id)}
                    className={cn(
                      "focus-ring min-h-[56px] rounded-[12px] border p-4 flex items-center gap-3 text-left transition-colors duration-120",
                      active
                        ? "border-[var(--accent)] bg-[var(--accent-tint)]"
                        : "border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-raised)]"
                    )}
                  >
                    <Icon className="h-5 w-5 shrink-0" strokeWidth={1.75} />
                    <span className="text-[14px] font-semibold">{item.label}</span>
                  </button>
                );
              })}
            </div>

            <Card raised padding="md" className="flex flex-col gap-1.5">
              <span className="text-[14px] font-semibold">
                {t.settings.appearance.previewTitle}
              </span>
              <p className="text-[13px] leading-[1.6] text-[var(--text-secondary)]">
                {t.settings.appearance.previewBody}
              </p>
            </Card>
          </div>
        );
      }

      case "language": {
        return (
          <div className="flex flex-col gap-5">
            <div className="flex flex-col gap-1">
              <h2 className="text-[22px] font-semibold leading-[1.35]">
                {t.settings.language.title}
              </h2>
              <p className="text-[14px] leading-[1.6] text-[var(--text-secondary)]">
                {t.settings.language.description}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {(
                [
                  {
                    id: "en" as const,
                    label: t.settings.language.english,
                    sample: "Motion Studio",
                  },
                  {
                    id: "bn" as const,
                    label: t.settings.language.bengali,
                    sample: "মোশন স্টুডিও",
                  },
                ]
              ).map((item) => {
                const active = language === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => void handleLanguageChange(item.id)}
                    className={cn(
                      "focus-ring min-h-[72px] rounded-[14px] border p-4 flex items-center justify-between gap-3 text-left transition-colors duration-120",
                      active
                        ? "border-[var(--accent)] bg-[var(--accent-tint)]"
                        : "border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-raised)]"
                    )}
                  >
                    <div className="flex flex-col gap-0.5">
                      <span className="text-[15px] font-semibold leading-[1.5]">
                        {item.label}
                      </span>
                      <span className="text-[13px] leading-[1.55] text-[var(--text-secondary)]">
                        {item.sample}
                      </span>
                    </div>
                    {active && (
                      <Check
                        className="h-5 w-5 text-[var(--accent)] shrink-0"
                        strokeWidth={2}
                      />
                    )}
                  </button>
                );
              })}
            </div>

            <Card raised padding="md">
              <p className="text-[13px] leading-[1.65] text-[var(--text-secondary)]">
                {t.settings.language.bengaliNote}
              </p>
            </Card>
          </div>
        );
      }

      case "privacyData": {
        return (
          <div className="flex flex-col gap-5">
            <div className="flex flex-col gap-1">
              <h2 className="text-[22px] font-semibold leading-[1.35]">
                {t.settings.categories.privacyData}
              </h2>
              <p className="text-[14px] leading-[1.6] text-[var(--text-secondary)]">
                See where each part of your Motion Studio workspace lives and manage local privacy.
              </p>
            </div>

            <Card padding="lg" className="flex flex-col gap-3">
              <h3 className="text-[15px] font-semibold">Stays strictly on this device</h3>
              <ul className="text-[13px] leading-[1.7] text-[var(--text-secondary)] list-disc pl-5 flex flex-col gap-1">
                <li>Projects, Scene Plans, version snapshots, and rendered MP4/WebM files (IndexedDB)</li>
                <li>Reference video frames (sampled locally in memory) and voice recordings</li>
                <li>Your personal Skills and composer auto-saved drafts</li>
                <li>Gemini API keys (encrypted with WebCrypto AES-GCM before storage; never sent to our backend)</li>
              </ul>
            </Card>

            <Card padding="lg" className="flex flex-col gap-3">
              <h3 className="text-[15px] font-semibold">Stored in your Firebase account</h3>
              <ul className="text-[13px] leading-[1.7] text-[var(--text-secondary)] list-disc pl-5 flex flex-col gap-1">
                <li>Google profile (display name, email, avatar) & preferences (theme, language)</li>
                <li>Bookmarked template IDs and any content reports you submit</li>
                <li>Public templates & Official Skills curated by workspace admins</li>
              </ul>
            </Card>

            <Card padding="md" className="flex flex-wrap items-center gap-2.5">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  clearComposerDraft();
                  showToast("Composer draft cleared", "success");
                }}
              >
                Clear composer draft
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setDesktopSelected("apiKeys");
                  setMobileSelected("apiKeys");
                }}
              >
                Review Gemini API keys
              </Button>
            </Card>
          </div>
        );
      }

      case "aboutLegal": {
        const items = [
          { title: t.settings.about.termsTitle, body: t.settings.about.termsBody },
          { title: t.settings.about.privacyTitle, body: t.settings.about.privacyBody },
          {
            title: t.settings.about.aiDisclosureTitle,
            body: t.settings.about.aiDisclosureBody,
          },
          { title: t.settings.about.supportTitle, body: t.settings.about.supportBody },
        ];

        return (
          <div className="flex flex-col gap-5">
            <h2 className="text-[22px] font-semibold leading-[1.35]">
              {t.settings.about.title}
            </h2>

            <Card padding="md" className="flex items-center justify-between gap-4">
              <span className="text-[14px] text-[var(--text-secondary)]">
                {t.settings.about.versionLabel}
              </span>
              <span className="text-[14px] font-semibold tabular-nums">
                {t.settings.about.versionValue}
              </span>
            </Card>

            <div className="flex flex-col gap-3">
              {items.map((item) => (
                <Card key={item.title} padding="md" className="flex flex-col gap-1.5">
                  <h3 className="text-[15px] font-semibold leading-[1.5]">
                    {item.title}
                  </h3>
                  <p className="text-[13px] leading-[1.65] text-[var(--text-secondary)]">
                    {item.body}
                  </p>
                </Card>
              ))}

              {/* Dedicated Third-party Licenses Card */}
              <Card padding="md" className="flex flex-col gap-3">
                <div className="flex items-center gap-2">
                  <Scale className="h-4 w-4 text-[var(--accent)]" strokeWidth={1.75} />
                  <h3 className="text-[15px] font-semibold leading-[1.5]">
                    {t.settings.about.licensesTitle}
                  </h3>
                </div>
                <p className="text-[13px] leading-[1.6] text-[var(--text-secondary)]">
                  {t.settings.about.licensesBody}
                </p>
                <div className="divide-y divide-[var(--border-subtle)] rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-raised)]">
                  {THIRD_PARTY_LICENSES.map((pkg) => (
                    <div
                      key={pkg.name}
                      className="px-3 py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-[12px]"
                    >
                      <div className="min-w-0">
                        <span className="font-mono font-semibold text-[var(--text-primary)]">
                          {pkg.name}
                        </span>{" "}
                        <span className="text-[var(--text-secondary)]">
                          ({pkg.version}) — {pkg.role}
                        </span>
                      </div>
                      <span className="font-semibold text-[var(--text-primary)] shrink-0">
                        {pkg.license}
                      </span>
                    </div>
                  ))}
                </div>
              </Card>
            </div>
          </div>
        );
      }

      case "dangerZone": {
        return (
          <div className="flex flex-col gap-5">
            <div className="flex flex-col gap-1">
              <h2 className="text-[22px] font-semibold leading-[1.35] text-[var(--status-error)]">
                {t.settings.categories.dangerZone}
              </h2>
              <p className="text-[14px] leading-[1.6] text-[var(--text-secondary)]">
                Permanently remove all locally stored projects, personal Skills, rendered videos, voice files, and encrypted Gemini API keys from this browser.
              </p>
            </div>

            <Card
              padding="lg"
              className="border-[var(--status-error)]/40 flex flex-col gap-4"
            >
              <div className="flex flex-col gap-1.5">
                <h3 className="text-[15px] font-semibold text-[var(--status-error)]">
                  Reset local workspace on this device
                </h3>
                <p className="text-[13px] leading-[1.6] text-[var(--text-secondary)]">
                  This clears IndexedDB projects, versions, personal Skills, cached font assets, video defaults, brand memory, and encrypted Gemini API keys. Your Google account sign-in and Firebase saved template IDs are not deleted.
                </p>
              </div>
              <div>
                <Button
                  variant="destructive"
                  size="sm"
                  onClick={() => setWipeConfirmOpen(true)}
                  icon={<Trash2 className="h-4 w-4" strokeWidth={1.75} />}
                >
                  Delete all local workspace data
                </Button>
              </div>
            </Card>
          </div>
        );
      }
    }
  };

  return (
    <div className="max-w-[1000px] mx-auto">
      {/* Mobile View */}
      <div className="md:hidden">
        {mobileSelected === null ? (
          <div className="flex flex-col gap-4">
            <h2 className="text-[24px] font-semibold leading-[1.35]">
              {t.settings.title}
            </h2>
            <Card
              padding="none"
              className="overflow-hidden divide-y divide-[var(--border-subtle)]"
            >
              {CATEGORIES.map((cat) => {
                const Icon = cat.icon;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setMobileSelected(cat.id)}
                    className={cn(
                      "focus-ring w-full min-h-[56px] px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-[var(--bg-raised)] transition-colors duration-120",
                      cat.id === "dangerZone" && "text-[var(--status-error)]"
                    )}
                  >
                    <span className="flex items-center gap-3 min-w-0">
                      <Icon
                        className={cn(
                          "h-5 w-5 shrink-0",
                          cat.id === "dangerZone"
                            ? "text-[var(--status-error)]"
                            : "text-[var(--text-secondary)]"
                        )}
                        strokeWidth={1.75}
                      />
                      <span className="text-[14px] font-medium leading-[1.5]">
                        {t.settings.categories[cat.id]}
                      </span>
                    </span>
                    <ChevronRight
                      className="h-[18px] w-[18px] text-[var(--text-secondary)] shrink-0"
                      strokeWidth={1.75}
                    />
                  </button>
                );
              })}
            </Card>
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            <button
              type="button"
              onClick={() => setMobileSelected(null)}
              className="focus-ring min-h-[44px] -ml-2 px-2 rounded-[8px] inline-flex items-center gap-2 text-[14px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] w-fit"
            >
              <ArrowLeft className="h-[18px] w-[18px]" strokeWidth={1.75} />
              <span>{t.settings.backToList}</span>
            </button>
            {renderCategoryContent(mobileSelected)}
          </div>
        )}
      </div>

      {/* Desktop View */}
      <div className="hidden md:grid md:grid-cols-[240px_1fr] gap-8 items-start">
        <nav
          aria-label={t.settings.title}
          className="flex flex-col gap-1 rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2"
        >
          {CATEGORIES.map((cat) => {
            const Icon = cat.icon;
            const active = desktopSelected === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setDesktopSelected(cat.id)}
                className={cn(
                  "focus-ring min-h-[44px] px-3 py-2 rounded-[10px] flex items-center gap-2.5 text-left text-[14px] transition-colors duration-120",
                  active
                    ? "bg-[var(--bg-raised)] text-[var(--text-primary)] font-semibold"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-raised)]/60 font-medium",
                  cat.id === "dangerZone" && "text-[var(--status-error)]"
                )}
              >
                <Icon className="h-[18px] w-[18px] shrink-0" strokeWidth={1.75} />
                <span className="leading-[1.45]">
                  {t.settings.categories[cat.id]}
                </span>
              </button>
            );
          })}
        </nav>

        <div className="min-w-0">{renderCategoryContent(desktopSelected)}</div>
      </div>

      <ModelPickerSheet
        open={modelPickerOpen}
        selectedModelId={preferredModel}
        onClose={() => setModelPickerOpen(false)}
        onSelectModel={(modelId) => {
          setPreferredModelId(modelId);
          setPreferredModel(modelId);
          showToast("Default model updated", "success");
        }}
      />

      {/* Sign Out Confirmation */}
      <Dialog
        open={signOutConfirmOpen}
        onClose={() => setSignOutConfirmOpen(false)}
        title={t.settings.account.signOut}
        description={t.auth.privacyNote}
        closeLabel={t.common.close}
        footer={
          <>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setSignOutConfirmOpen(false)}
            >
              {t.common.cancel}
            </Button>
            <Button
              variant="destructive"
              size="sm"
              onClick={() => {
                setSignOutConfirmOpen(false);
                void signOutUser();
              }}
            >
              {t.settings.account.signOut}
            </Button>
          </>
        }
      />

      {/* Remove Single Key Confirmation */}
      <Dialog
        open={Boolean(removeKeyTarget)}
        onClose={() => setRemoveKeyTarget(null)}
        title="Remove API key?"
        description={
          removeKeyTarget
            ? `Remove "${removeKeyTarget.nickname}" (${removeKeyTarget.maskedKey}) from this device?`
            : undefined
        }
        closeLabel={t.common.close}
        footer={
          <>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setRemoveKeyTarget(null)}
            >
              {t.common.cancel}
            </Button>
            <Button
              variant="destructive"
              size="sm"
              onClick={() => void handleRemoveSingleKey()}
            >
              {t.common.remove}
            </Button>
          </>
        }
      />

      {/* Clear All API Keys Confirmation */}
      <Dialog
        open={clearKeysConfirmOpen}
        onClose={() => setClearKeysConfirmOpen(false)}
        title={t.settings.apiKeys.removeAllKeys}
        description={t.settings.apiKeys.localSecurityNote}
        closeLabel={t.common.close}
        footer={
          <>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setClearKeysConfirmOpen(false)}
            >
              {t.common.cancel}
            </Button>
            <Button
              variant="destructive"
              size="sm"
              onClick={() => void handleClearKeys()}
            >
              {t.common.remove}
            </Button>
          </>
        }
      />

      {/* Clear Cached Media Blobs Confirmation */}
      <Dialog
        open={clearMediaConfirmOpen}
        onClose={() => setClearMediaConfirmOpen(false)}
        title="Clear rendered media cache?"
        description="This removes exported video and voice blobs cached in IndexedDB to free device storage. Project Scene Plans remain intact and can be re-rendered."
        closeLabel={t.common.close}
        footer={
          <>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setClearMediaConfirmOpen(false)}
            >
              {t.common.cancel}
            </Button>
            <Button
              variant="destructive"
              size="sm"
              onClick={() => void handleClearMediaCache()}
            >
              Clear cache
            </Button>
          </>
        }
      />

      {/* Wipe All Local Workspace Confirmation */}
      <Dialog
        open={wipeConfirmOpen}
        onClose={() => {
          if (!wipingAll) setWipeConfirmOpen(false);
        }}
        title="Delete all local workspace data?"
        description="All projects, rendered videos, voice recordings, personal Skills, and encrypted Gemini API keys on this browser will be permanently removed."
        closeLabel={t.common.close}
        footer={
          <>
            <Button
              variant="secondary"
              size="sm"
              disabled={wipingAll}
              onClick={() => setWipeConfirmOpen(false)}
            >
              {t.common.cancel}
            </Button>
            <Button
              variant="destructive"
              size="sm"
              loading={wipingAll}
              onClick={() => void handleWipeAllLocalData()}
            >
              Delete local data
            </Button>
          </>
        }
      />
    </div>
  );
}
