"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  Bookmark,
  Flag,
  Layers,
  RefreshCw,
  Search,
  WifiOff,
  X,
} from "lucide-react";
import { useIsMobile } from "@/hooks/use-mobile";
import { ScenePlanPlayer } from "@/components/player/ScenePlanPlayer";
import { useApp } from "@/components/providers/AppProviders";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Chip } from "@/components/ui/Chip";
import { Dialog } from "@/components/ui/Dialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { Textarea } from "@/components/ui/Input";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Skeleton } from "@/components/ui/Skeleton";
import { TemplateCard } from "@/components/ui/TemplateCard";
import { useToast } from "@/components/ui/Toast";
import {
  fetchSavedTemplateIds,
  getCachedTemplatesState,
  loadMorePublishedTemplates,
  loadPublishedTemplatesFirstPage,
  submitUserReport,
  toggleSavedTemplate,
  type ReportDoc,
  type TemplateCategory,
  type TemplateDoc,
} from "@/lib/firestore";
import type { ScenePlanV1 } from "@/lib/scenePlan";

type CategoryFilter = "All" | TemplateCategory;
type SortMode = "trending" | "new";

function timestampToMillis(ts: unknown): number {
  if (!ts) return 0;
  if (typeof ts === "number") return ts;
  if (
    typeof ts === "object" &&
    "toMillis" in ts &&
    typeof (ts as { toMillis?: () => number }).toMillis === "function"
  ) {
    return (ts as { toMillis: () => number }).toMillis();
  }
  if (
    typeof ts === "object" &&
    "seconds" in ts &&
    typeof (ts as { seconds?: number }).seconds === "number"
  ) {
    return (ts as { seconds: number }).seconds * 1000;
  }
  return 0;
}

export default function HomeScreen() {
  const { t, user, isOffline } = useApp();
  const router = useRouter();
  const isMobile = useIsMobile();
  const { showToast } = useToast();

  const cachedInit = React.useMemo(() => getCachedTemplatesState(), []);

  const [loading, setLoading] = React.useState(!cachedInit.loaded);
  const [refreshing, setRefreshing] = React.useState(false);
  const [loadingMore, setLoadingMore] = React.useState(false);
  const [templates, setTemplates] = React.useState<TemplateDoc[]>(
    cachedInit.items
  );
  const [hasMore, setHasMore] = React.useState(cachedInit.hasMore);
  const [savedIds, setSavedIds] = React.useState<string[]>([]);
  const [error, setError] = React.useState(false);

  const [searchInput, setSearchInput] = React.useState("");
  const [debouncedSearch, setDebouncedSearch] = React.useState("");
  const [category, setCategory] = React.useState<CategoryFilter>("All");
  const [sortMode, setSortMode] = React.useState<SortMode>("trending");

  const [previewTemplate, setPreviewTemplate] =
    React.useState<TemplateDoc | null>(null);
  const [activeFeedPreviewId, setActiveFeedPreviewId] = React.useState<
    string | null
  >(null);
  const cardElsRef = React.useRef<Map<string, HTMLDivElement>>(new Map());
  const visibilityRatiosRef = React.useRef<Map<string, number>>(new Map());
  const [reportOpen, setReportOpen] = React.useState(false);
  const [reportReason, setReportReason] =
    React.useState<ReportDoc["reason"]>("inappropriate");
  const [reportDetails, setReportDetails] = React.useState("");
  const [submittingReport, setSubmittingReport] = React.useState(false);

  React.useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchInput.trim().toLowerCase());
    }, 250);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  React.useEffect(() => {
    if (!user) return;
    let active = true;

    loadPublishedTemplatesFirstPage(false)
      .then((res) => {
        if (!active) return;
        setTemplates(res.items);
        setHasMore(res.hasMore);
        setError(false);
      })
      .catch(() => {
        if (active) setError(true);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    fetchSavedTemplateIds(user.uid)
      .then((ids) => {
        if (active) setSavedIds(ids);
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [user]);

  const handleRefresh = async () => {
    setRefreshing(true);
    setError(false);
    try {
      const res = await loadPublishedTemplatesFirstPage(true);
      setTemplates(res.items);
      setHasMore(res.hasMore);
    } catch {
      setError(true);
    } finally {
      setRefreshing(false);
      setLoading(false);
    }
  };

  const handleLoadMore = async () => {
    setLoadingMore(true);
    try {
      const res = await loadMorePublishedTemplates();
      setTemplates(res.items);
      setHasMore(res.hasMore);
    } catch {
      showToast(t.common.somethingWentWrong, "error");
    } finally {
      setLoadingMore(false);
    }
  };

  const handleUseTemplate = (tpl: TemplateDoc) => {
    setPreviewTemplate(null);
    const params = new URLSearchParams();
    params.set("templateId", tpl.id);
    if (tpl.officialSkillId) {
      params.set("skillId", tpl.officialSkillId);
      params.set("skillSource", "official");
    }
    router.push(`/new?${params.toString()}`);
  };

  const handleToggleSave = async (tplId: string) => {
    if (!user) return;
    const currentlySaved = savedIds.includes(tplId);
    try {
      const updated = await toggleSavedTemplate(user.uid, tplId, currentlySaved);
      setSavedIds(updated);
      showToast(
        currentlySaved ? t.home.templateUnsavedToast : t.home.templateSavedToast,
        "success"
      );
    } catch {
      showToast(t.common.somethingWentWrong, "error");
    }
  };

  const handleSubmitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !previewTemplate) return;
    setSubmittingReport(true);
    try {
      await submitUserReport({
        reporterUid: user.uid,
        targetType: "template",
        targetId: previewTemplate.id,
        reason: reportReason,
        details: reportDetails,
      });
      showToast(t.home.reportSubmittedToast, "success");
      setReportOpen(false);
      setReportDetails("");
    } catch {
      showToast(t.common.somethingWentWrong, "error");
    } finally {
      setSubmittingReport(false);
    }
  };

  const filteredTemplates = React.useMemo(() => {
    let list = templates;

    if (category !== "All") {
      list = list.filter((tpl) => tpl.category === category);
    }

    if (debouncedSearch) {
      list = list.filter(
        (tpl) =>
          tpl.title.toLowerCase().includes(debouncedSearch) ||
          tpl.description.toLowerCase().includes(debouncedSearch) ||
          tpl.officialSkillName.toLowerCase().includes(debouncedSearch) ||
          (tpl.tags || []).some((tag) =>
            tag.toLowerCase().includes(debouncedSearch)
          )
      );
    }

    const sorted = [...list].sort((a, b) => {
      if (sortMode === "new") {
        return (
          timestampToMillis(b.createdAt || b.updatedAt) -
          timestampToMillis(a.createdAt || a.updatedAt)
        );
      }
      // Trending: featured position does NOT replace trendingScore; keep trendingScore primary
      const scoreDiff = (b.trendingScore ?? 0) - (a.trendingScore ?? 0);
      if (scoreDiff !== 0) return scoreDiff;
      return (
        timestampToMillis(b.updatedAt || b.createdAt) -
        timestampToMillis(a.updatedAt || a.createdAt)
      );
    });

    return sorted;
  }, [templates, category, debouncedSearch, sortMode]);

  const categories: { value: CategoryFilter; label: string }[] = [
    { value: "All", label: t.home.categories.all },
    { value: "Explainer", label: t.home.categories.explainer },
    { value: "Product", label: t.home.categories.product },
    { value: "Quotes", label: t.home.categories.quotes },
    { value: "Social", label: t.home.categories.social },
    { value: "Documentary", label: t.home.categories.documentary },
  ];

  const hasActiveFilters = Boolean(debouncedSearch || category !== "All");

  // Strict single-visible-item feed autoplay via IntersectionObserver
  React.useEffect(() => {
    if (typeof window === "undefined" || !("IntersectionObserver" in window)) {
      return;
    }
    const ratios = visibilityRatiosRef.current;
    ratios.clear();

    const pickMostVisible = () => {
      let bestId: string | null = null;
      let bestRatio = 0.45; // Require strong viewport presence before starting preview
      for (const tpl of filteredTemplates) {
        const hasScenes =
          tpl.scenePlan &&
          Array.isArray((tpl.scenePlan as { scenes?: unknown[] }).scenes) &&
          (tpl.scenePlan as { scenes: unknown[] }).scenes.length > 0;
        if (!hasScenes) continue;
        const r = ratios.get(tpl.id) ?? 0;
        if (r > bestRatio) {
          bestRatio = r;
          bestId = tpl.id;
        }
      }
      setActiveFeedPreviewId(bestId);
    };

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const id = (entry.target as HTMLElement).dataset.templateId;
          if (!id) continue;
          ratios.set(id, entry.isIntersecting ? entry.intersectionRatio : 0);
        }
        pickMostVisible();
      },
      { threshold: [0, 0.25, 0.5, 0.75, 1] }
    );

    for (const el of cardElsRef.current.values()) {
      observer.observe(el);
    }

    return () => {
      observer.disconnect();
    };
  }, [filteredTemplates]);

  const previewSceneCount = Array.isArray(previewTemplate?.scenePlan?.scenes)
    ? previewTemplate.scenePlan.scenes.length
    : null;

  const previewValidPlan = React.useMemo(() => {
    const sp = previewTemplate?.scenePlan;
    if (
      sp &&
      typeof sp === "object" &&
      Array.isArray((sp as { scenes?: unknown[] }).scenes) &&
      (sp as { scenes: unknown[] }).scenes.length > 0
    ) {
      return sp as unknown as ScenePlanV1;
    }
    return null;
  }, [previewTemplate]);

  const previewBody = previewTemplate ? (
    <div className="flex flex-col gap-4">
      {previewValidPlan ? (
        <ScenePlanPlayer
          plan={previewValidPlan}
          aspectRatio={previewTemplate.aspectRatio}
          posterDataUrl={previewTemplate.posterDataUrl}
          posterColor={previewTemplate.posterColor}
        />
      ) : (
        <div
          style={
            !previewTemplate.posterDataUrl && previewTemplate.posterColor
              ? { backgroundColor: previewTemplate.posterColor }
              : undefined
          }
          className="w-full rounded-[12px] overflow-hidden border border-[var(--border-subtle)] bg-[var(--bg-raised)] aspect-video flex items-center justify-center"
        >
          {previewTemplate.posterDataUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={previewTemplate.posterDataUrl}
              alt={previewTemplate.title}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="flex flex-col items-center gap-2 p-4 text-center">
              <Layers className="h-6 w-6 text-[var(--text-secondary)]" strokeWidth={1.75} />
              <span className="text-[13px] text-[var(--text-secondary)]">
                {t.home.previewSlotLabel}
              </span>
            </div>
          )}
        </div>
      )}

      <div className="flex flex-col gap-1.5">
        <p className="text-[14px] leading-[1.65] text-[var(--text-primary)] bn-safe">
          {previewTemplate.description}
        </p>
        <p className="text-[13px] text-[var(--text-secondary)]">
          {previewTemplate.category} · {previewTemplate.aspectRatio} ·{" "}
          {previewTemplate.officialSkillName}
          {previewSceneCount !== null ? ` · ${previewSceneCount} scenes` : ""}
        </p>
        {previewTemplate.tags.length > 0 && (
          <p className="text-[12px] text-[var(--text-secondary)]">
            {previewTemplate.tags.join(" · ")}
          </p>
        )}
      </div>

      <Card raised padding="sm">
        <p className="text-[12px] leading-[1.55] text-[var(--text-secondary)]">
          {t.home.previewNotice}
        </p>
      </Card>

      {user && (
        <div className="pt-1 border-t border-[var(--border-subtle)]">
          {!reportOpen ? (
            <button
              type="button"
              onClick={() => setReportOpen(true)}
              className="focus-ring inline-flex items-center gap-1.5 text-[13px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] min-h-[44px]"
            >
              <Flag className="h-4 w-4" strokeWidth={1.75} />
              <span>{t.home.reportAction}</span>
            </button>
          ) : (
            <form onSubmit={handleSubmitReport} className="flex flex-col gap-3 pt-1">
              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="tpl-report-reason"
                  className="text-[13px] font-semibold"
                >
                  {t.home.reportReasonLabel}
                </label>
                <select
                  id="tpl-report-reason"
                  value={reportReason}
                  onChange={(e) =>
                    setReportReason(e.target.value as ReportDoc["reason"])
                  }
                  className="min-h-[44px] px-3 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[14px]"
                >
                  <option value="inappropriate">Inappropriate content</option>
                  <option value="copyright">Copyright concern</option>
                  <option value="broken">Broken template</option>
                  <option value="spam">Spam</option>
                  <option value="other">Other</option>
                </select>
              </div>
              <Textarea
                label={t.home.reportDetailsLabel}
                placeholder={t.home.reportDetailsPlaceholder}
                value={reportDetails}
                onChange={(e) => setReportDetails(e.target.value)}
                rows={2}
              />
              <div className="flex items-center gap-2">
                <Button
                  type="submit"
                  variant="secondary"
                  size="sm"
                  loading={submittingReport}
                >
                  {t.home.reportSubmit}
                </Button>
                <Button
                  type="button"
                  variant="tertiary"
                  size="sm"
                  onClick={() => setReportOpen(false)}
                >
                  {t.common.cancel}
                </Button>
              </div>
            </form>
          )}
        </div>
      )}
    </div>
  ) : null;

  const previewFooter = previewTemplate ? (
    <div className="flex items-center gap-2 w-full">
      <Button
        variant="primary"
        onClick={() => handleUseTemplate(previewTemplate)}
        className="flex-1"
      >
        {t.home.useTemplate}
      </Button>
      <Button
        variant="secondary"
        onClick={() => void handleToggleSave(previewTemplate.id)}
        icon={
          <Bookmark
            className="h-4 w-4"
            strokeWidth={1.75}
            fill={savedIds.includes(previewTemplate.id) ? "currentColor" : "none"}
          />
        }
      >
        {savedIds.includes(previewTemplate.id)
          ? t.home.saved
          : t.home.saveTemplate}
      </Button>
    </div>
  ) : null;

  return (
    <div className="flex flex-col gap-5">
      {/* Zone B — Heading */}
      <div className="flex items-start justify-between gap-3">
        <div className="flex flex-col gap-1 min-w-0">
          <h2 className="text-[24px] sm:text-[26px] font-semibold leading-[1.35] tracking-tight text-balance">
            {t.home.title}
          </h2>
          <p className="text-[14px] leading-[1.6] text-[var(--text-secondary)]">
            {t.home.subtitle}
          </p>
        </div>

        <button
          type="button"
          onClick={() => void handleRefresh()}
          disabled={refreshing || isOffline}
          aria-label={t.home.refreshFeed}
          className="focus-ring min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-raised)] disabled:opacity-45 shrink-0"
        >
          <RefreshCw
            className={refreshing ? "h-4 w-4 animate-spin" : "h-4 w-4"}
            strokeWidth={1.75}
          />
        </button>
      </div>

      {/* Offline Banner when offline */}
      {isOffline && (
        <Card raised padding="sm" className="flex items-start gap-2.5">
          <WifiOff
            className="h-[18px] w-[18px] text-[var(--status-warning)] shrink-0 mt-0.5"
            strokeWidth={1.75}
          />
          <div className="flex flex-col gap-0.5 text-[13px]">
            <span className="font-semibold text-[var(--text-primary)]">
              {t.home.offlineHeading}
            </span>
            <span className="text-[var(--text-secondary)]">
              {t.home.offlineDescription}
            </span>
          </div>
        </Card>
      )}

      {/* Zone C — Search */}
      <div className="relative flex items-center">
        <Search
          className="h-[18px] w-[18px] text-[var(--text-secondary)] absolute left-3.5 pointer-events-none"
          strokeWidth={1.75}
        />
        <input
          type="search"
          value={searchInput}
          onChange={(e) => setSearchInput(e.target.value)}
          placeholder={t.home.searchPlaceholder}
          aria-label={t.home.searchPlaceholder}
          className="w-full min-h-[48px] pl-10 pr-11 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[14px] text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] focus:outline-none focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent)]/25"
        />
        {searchInput && (
          <button
            type="button"
            onClick={() => setSearchInput("")}
            aria-label={t.common.clear}
            className="focus-ring absolute right-1.5 min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-[8px] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" strokeWidth={1.75} />
          </button>
        )}
      </div>

      {/* Zone D & E — Category Chips & Feed Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar -mx-1 px-1">
          {categories.map((cat) => (
            <Chip
              key={cat.value}
              selected={category === cat.value}
              onClick={() => setCategory(cat.value)}
            >
              {cat.label}
            </Chip>
          ))}
        </div>

        <SegmentedControl
          ariaLabel="Sort templates"
          value={sortMode}
          onChange={setSortMode}
          className="self-start sm:self-auto shrink-0"
          options={[
            { value: "trending", label: t.home.trending },
            { value: "new", label: t.home.newest },
          ]}
        />
      </div>

      {/* Zone F — Template Feed */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {[1, 2, 3].map((idx) => (
            <Card key={idx} padding="none" className="overflow-hidden flex flex-col">
              <Skeleton className="w-full aspect-video rounded-none" />
              <div className="p-4 flex flex-col gap-3">
                <Skeleton className="h-5 w-3/4" />
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-3 w-1/2" />
                <Skeleton className="h-10 w-full mt-1" />
              </div>
            </Card>
          ))}
        </div>
      ) : error && templates.length === 0 ? (
        <EmptyState
          heading={isOffline ? t.home.offlineHeading : t.home.errorHeading}
          description={
            isOffline ? t.home.offlineDescription : t.common.somethingWentWrong
          }
          actionLabel={t.common.retry}
          onAction={() => void handleRefresh()}
          secondaryActionLabel={t.nav.profile}
          onSecondaryAction={() => router.push("/profile")}
        />
      ) : templates.length === 0 ? (
        <EmptyState
          heading={t.home.emptyHeading}
          description={t.home.emptyDescription}
          actionLabel={t.home.emptyAction}
          onAction={() => router.push("/new")}
          secondaryActionLabel={t.home.secondaryAction}
          onSecondaryAction={() => router.push("/profile/skills")}
        />
      ) : filteredTemplates.length === 0 && hasActiveFilters ? (
        <EmptyState
          heading={t.home.noResultsHeading}
          description={t.home.noResultsDescription}
          actionLabel={t.home.clearFilters}
          onAction={() => {
            setSearchInput("");
            setCategory("All");
          }}
        />
      ) : (
        <div className="flex flex-col gap-6">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {filteredTemplates.map((tpl) => (
              <TemplateCard
                key={tpl.id}
                templateId={tpl.id}
                title={tpl.title}
                description={tpl.description}
                skillName={tpl.officialSkillName}
                aspectRatio={tpl.aspectRatio}
                posterColor={tpl.posterColor}
                posterDataUrl={tpl.posterDataUrl}
                scenePlan={tpl.scenePlan}
                autoPlayPreview={
                  activeFeedPreviewId === tpl.id && !previewTemplate
                }
                cardRef={(el) => {
                  if (el) {
                    cardElsRef.current.set(tpl.id, el);
                  } else {
                    cardElsRef.current.delete(tpl.id);
                  }
                }}
                saved={savedIds.includes(tpl.id)}
                previewSlotLabel={t.home.previewSlotLabel}
                useTemplateLabel={t.home.useTemplate}
                saveLabel={t.home.saveTemplate}
                savedLabel={t.home.saved}
                onPreview={() => {
                  setReportOpen(false);
                  setPreviewTemplate(tpl);
                }}
                onUseTemplate={() => handleUseTemplate(tpl)}
                onToggleSave={() => void handleToggleSave(tpl.id)}
              />
            ))}
          </div>

          {hasMore && (
            <div className="flex justify-center pt-1">
              <Button
                variant="secondary"
                loading={loadingMore}
                onClick={() => void handleLoadMore()}
              >
                {t.home.loadMore}
              </Button>
            </div>
          )}
        </div>
      )}

      {isMobile ? (
        <BottomSheet
          open={Boolean(previewTemplate)}
          onClose={() => setPreviewTemplate(null)}
          title={previewTemplate?.title || ""}
          subtitle={previewTemplate?.officialSkillName}
          closeLabel={t.common.close}
          footer={previewFooter}
        >
          {previewBody}
        </BottomSheet>
      ) : (
        <Dialog
          open={Boolean(previewTemplate)}
          onClose={() => setPreviewTemplate(null)}
          title={previewTemplate?.title || ""}
          description={previewTemplate?.officialSkillName}
          closeLabel={t.common.close}
          maxWidthClass="max-w-[640px]"
          footer={previewFooter}
        >
          {previewBody}
        </Dialog>
      )}
    </div>
  );
}
