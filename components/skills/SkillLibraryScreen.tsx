"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Plus, Search, X } from "lucide-react";
import { useApp } from "@/components/providers/AppProviders";
import { Button } from "@/components/ui/Button";
import { Tabs } from "@/components/ui/Tabs";
import { EmptyState } from "@/components/ui/EmptyState";
import { Skeleton } from "@/components/ui/Skeleton";
import { SkillCard } from "./SkillCard";
import { SkillDetailModal } from "./SkillDetailModal";
import { SkillEditorModal } from "./SkillEditorModal";
import type { SkillData } from "@/lib/skills";
import {
  loadMorePublishedOfficialSkills,
  loadPublishedOfficialSkillsFirstPage,
} from "@/lib/firestore";
import { listPersonalSkillsPage } from "@/lib/localDb";

export default function SkillLibraryScreen() {
  const { t } = useApp();
  const router = useRouter();

  const [tab, setTab] = React.useState<"official" | "personal">("official");
  const [searchQuery, setSearchQuery] = React.useState("");
  const [debouncedQuery, setDebouncedQuery] = React.useState("");

  const [officialSkills, setOfficialSkills] = React.useState<SkillData[]>([]);
  const [officialHasMore, setOfficialHasMore] = React.useState(false);
  const [loadingOfficial, setLoadingOfficial] = React.useState(true);
  const [loadingMoreOfficial, setLoadingMoreOfficial] = React.useState(false);
  const [officialError, setOfficialError] = React.useState(false);

  const [personalSkills, setPersonalSkills] = React.useState<SkillData[]>([]);
  const [personalTotalCount, setPersonalTotalCount] = React.useState(0);
  const [personalHasMore, setPersonalHasMore] = React.useState(false);
  const [loadingPersonal, setLoadingPersonal] = React.useState(true);

  const [selectedDetail, setSelectedDetail] = React.useState<SkillData | null>(
    null
  );
  const [editorOpen, setEditorOpen] = React.useState(false);
  const [editingSkill, setEditingSkill] = React.useState<SkillData | null>(
    null
  );

  React.useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedQuery(searchQuery.trim().toLowerCase());
    }, 220);
    return () => window.clearTimeout(timer);
  }, [searchQuery]);

  React.useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const initialTab = params.get("tab");
    const shouldCreate = params.get("create") === "1";
    queueMicrotask(() => {
      if (initialTab === "personal") setTab("personal");
      if (shouldCreate) {
        setEditingSkill(null);
        setEditorOpen(true);
      }
    });
  }, []);

  const fetchOfficial = React.useCallback(async (force = false) => {
    setLoadingOfficial(true);
    setOfficialError(false);
    try {
      const res = await loadPublishedOfficialSkillsFirstPage(force);
      setOfficialSkills(res.items);
      setOfficialHasMore(res.hasMore);
    } catch {
      setOfficialError(true);
    } finally {
      setLoadingOfficial(false);
    }
  }, []);

  const fetchPersonal = React.useCallback(async (offset = 0, append = false) => {
    if (!append) setLoadingPersonal(true);
    try {
      const res = await listPersonalSkillsPage({ pageSize: 6, offset });
      setPersonalTotalCount(res.totalCount);
      setPersonalHasMore(res.hasMore);
      setPersonalSkills((prev) => (append ? [...prev, ...res.items] : res.items));
    } finally {
      if (!append) setLoadingPersonal(false);
    }
  }, []);

  React.useEffect(() => {
    let active = true;
    loadPublishedOfficialSkillsFirstPage(false)
      .then((res) => {
        if (!active) return;
        setOfficialSkills(res.items);
        setOfficialHasMore(res.hasMore);
        setOfficialError(false);
      })
      .catch(() => {
        if (active) setOfficialError(true);
      })
      .finally(() => {
        if (active) setLoadingOfficial(false);
      });

    listPersonalSkillsPage({ pageSize: 6, offset: 0 })
      .then((res) => {
        if (!active) return;
        setPersonalSkills(res.items);
        setPersonalTotalCount(res.totalCount);
        setPersonalHasMore(res.hasMore);
      })
      .finally(() => {
        if (active) setLoadingPersonal(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const handleLoadMoreOfficial = async () => {
    setLoadingMoreOfficial(true);
    try {
      const res = await loadMorePublishedOfficialSkills();
      setOfficialSkills(res.items);
      setOfficialHasMore(res.hasMore);
    } finally {
      setLoadingMoreOfficial(false);
    }
  };

  const filteredOfficial = React.useMemo(() => {
    if (!debouncedQuery) return officialSkills;
    return officialSkills.filter(
      (s) =>
        s.name.toLowerCase().includes(debouncedQuery) ||
        s.description.toLowerCase().includes(debouncedQuery) ||
        s.tags.some((tag) => tag.toLowerCase().includes(debouncedQuery))
    );
  }, [officialSkills, debouncedQuery]);

  const filteredPersonal = React.useMemo(() => {
    if (!debouncedQuery) return personalSkills;
    return personalSkills.filter(
      (s) =>
        s.name.toLowerCase().includes(debouncedQuery) ||
        s.description.toLowerCase().includes(debouncedQuery) ||
        s.tags.some((tag) => tag.toLowerCase().includes(debouncedQuery))
    );
  }, [personalSkills, debouncedQuery]);

  const activeItems = tab === "official" ? filteredOfficial : filteredPersonal;
  const isLoading = tab === "official" ? loadingOfficial : loadingPersonal;

  return (
    <div className="flex flex-col gap-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => router.push("/profile")}
            aria-label={t.common.back}
            className="focus-ring min-h-[44px] min-w-[44px] -ml-2 inline-flex items-center justify-center rounded-[10px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-raised)] shrink-0"
          >
            <ArrowLeft className="h-5 w-5" strokeWidth={1.75} />
          </button>
          <div className="min-w-0">
            <h2 className="text-[24px] sm:text-[26px] font-semibold leading-[1.35] tracking-tight">
              {t.skills.libraryTitle}
            </h2>
            <p className="text-[14px] leading-[1.6] text-[var(--text-secondary)]">
              {t.skills.librarySubtitle}
            </p>
          </div>
        </div>

        <Button
          variant="primary"
          size="md"
          onClick={() => {
            setEditingSkill(null);
            setEditorOpen(true);
          }}
          icon={<Plus className="h-[18px] w-[18px]" strokeWidth={1.75} />}
          className="w-full sm:w-auto shrink-0"
        >
          {t.skills.createSkill}
        </Button>
      </div>

      {/* Search */}
      <div className="relative flex items-center">
        <Search
          className="h-[18px] w-[18px] text-[var(--text-secondary)] absolute left-3.5 pointer-events-none"
          strokeWidth={1.75}
        />
        <input
          type="search"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder={t.skills.searchPlaceholder}
          aria-label={t.skills.searchPlaceholder}
          className="w-full min-h-[48px] pl-10 pr-10 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[14px] focus:outline-none focus:border-[var(--accent)]"
        />
        {searchQuery && (
          <button
            type="button"
            onClick={() => setSearchQuery("")}
            aria-label={t.common.clear}
            className="focus-ring absolute right-1.5 min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-[8px] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" strokeWidth={1.75} />
          </button>
        )}
      </div>

      {/* Tabs */}
      <Tabs
        ariaLabel={t.skills.libraryTitle}
        value={tab}
        onChange={(id) => setTab(id as "official" | "personal")}
        items={[
          {
            id: "official",
            label: t.skills.officialTab,
            count: officialSkills.length,
          },
          {
            id: "personal",
            label: t.skills.mySkillsTab,
            count: personalTotalCount,
          },
        ]}
      />

      {/* Content */}
      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          <Skeleton className="h-48 rounded-[14px]" />
          <Skeleton className="h-48 rounded-[14px]" />
          <Skeleton className="h-48 rounded-[14px] hidden lg:block" />
        </div>
      ) : tab === "official" && officialError ? (
        <EmptyState
          heading={t.common.somethingWentWrong}
          description={t.skills.emptyOfficialDescription}
          actionLabel={t.common.retry}
          onAction={() => void fetchOfficial(true)}
        />
      ) : activeItems.length === 0 ? (
        debouncedQuery ? (
          <EmptyState
            heading={t.skills.noSearchResults}
            description={t.home.noResultsDescription}
            actionLabel={t.common.clear}
            onAction={() => setSearchQuery("")}
          />
        ) : tab === "official" ? (
          <EmptyState
            heading={t.skills.emptyOfficialHeading}
            description={t.skills.emptyOfficialDescription}
            actionLabel={t.skills.createSkill}
            onAction={() => {
              setEditingSkill(null);
              setEditorOpen(true);
            }}
          />
        ) : (
          <EmptyState
            heading={t.skills.emptyPersonalHeading}
            description={t.skills.emptyPersonalDescription}
            actionLabel={t.skills.createSkill}
            onAction={() => {
              setEditingSkill(null);
              setEditorOpen(true);
            }}
          />
        )
      ) : (
        <div className="flex flex-col gap-5">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {activeItems.map((skill) => (
              <SkillCard
                key={skill.id}
                skill={skill}
                officialLabel={t.skills.officialLabel}
                personalLabel={t.skills.personalLabel}
                previewLabel={t.skills.previewAction}
                primaryActionLabel={t.skills.detail.useThisSkill}
                onPreview={() => setSelectedDetail(skill)}
                onPrimaryAction={() =>
                  router.push(
                    `/new?skillId=${encodeURIComponent(
                      skill.id
                    )}&skillSource=${skill.source}`
                  )
                }
              />
            ))}
          </div>

          {tab === "official" && officialHasMore && !debouncedQuery && (
            <Button
              variant="secondary"
              loading={loadingMoreOfficial}
              onClick={() => void handleLoadMoreOfficial()}
              className="self-center"
            >
              {t.common.loadMore}
            </Button>
          )}

          {tab === "personal" && personalHasMore && !debouncedQuery && (
            <Button
              variant="secondary"
              onClick={() => void fetchPersonal(personalSkills.length, true)}
              className="self-center"
            >
              {t.common.loadMore}
            </Button>
          )}
        </div>
      )}

      <SkillDetailModal
        skill={selectedDetail}
        open={Boolean(selectedDetail)}
        onClose={() => setSelectedDetail(null)}
        onEditSkill={(sk) => {
          setEditingSkill(sk);
          setEditorOpen(true);
        }}
        onDuplicated={(copy) => {
          setPersonalSkills((prev) => [copy, ...prev]);
          setPersonalTotalCount((c) => c + 1);
          setTab("personal");
          setSelectedDetail(copy);
        }}
        onDeleted={(deletedId) => {
          setPersonalSkills((prev) => prev.filter((s) => s.id !== deletedId));
          setPersonalTotalCount((c) => Math.max(0, c - 1));
        }}
      />

      <SkillEditorModal
        open={editorOpen}
        initialSkill={editingSkill}
        onClose={() => {
          setEditorOpen(false);
          setEditingSkill(null);
        }}
        onSaved={(saved) => {
          void fetchPersonal(0, false);
          setTab("personal");
          if (selectedDetail?.id === saved.id) {
            setSelectedDetail(saved);
          }
        }}
      />
    </div>
  );
}
