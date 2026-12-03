"use client";

import * as React from "react";
import { Plus, Search, X } from "lucide-react";
import { useIsMobile } from "@/hooks/use-mobile";
import { useApp } from "@/components/providers/AppProviders";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { Dialog } from "@/components/ui/Dialog";
import { Tabs } from "@/components/ui/Tabs";
import { Button } from "@/components/ui/Button";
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

export interface SkillSelectorProps {
  open: boolean;
  selectedSkillId?: string;
  onClose: () => void;
  onSelectSkill: (skill: SkillData) => void;
}

export function SkillSelector({
  open,
  selectedSkillId,
  onClose,
  onSelectSkill,
}: SkillSelectorProps) {
  const isMobile = useIsMobile();
  const { t } = useApp();

  const [tab, setTab] = React.useState<"official" | "personal">("official");
  const [searchQuery, setSearchQuery] = React.useState("");
  const [debouncedQuery, setDebouncedQuery] = React.useState("");

  const [officialSkills, setOfficialSkills] = React.useState<SkillData[]>([]);
  const [officialHasMore, setOfficialHasMore] = React.useState(false);
  const [loadingOfficial, setLoadingOfficial] = React.useState(false);
  const [loadingMoreOfficial, setLoadingMoreOfficial] = React.useState(false);

  const [personalSkills, setPersonalSkills] = React.useState<SkillData[]>([]);
  const [personalHasMore, setPersonalHasMore] = React.useState(false);
  const [loadingPersonal, setLoadingPersonal] = React.useState(false);

  const [previewSkill, setPreviewSkill] = React.useState<SkillData | null>(null);
  const [editorOpen, setEditorOpen] = React.useState(false);

  React.useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedQuery(searchQuery.trim().toLowerCase());
    }, 200);
    return () => window.clearTimeout(timer);
  }, [searchQuery]);

  React.useEffect(() => {
    if (!open) return;
    let active = true;

    queueMicrotask(() => {
      if (active) {
        setLoadingOfficial(true);
        setLoadingPersonal(true);
      }
    });

    loadPublishedOfficialSkillsFirstPage()
      .then((res) => {
        if (!active) return;
        setOfficialSkills(res.items);
        setOfficialHasMore(res.hasMore);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoadingOfficial(false);
      });

    listPersonalSkillsPage({ pageSize: 12, offset: 0 })
      .then((res) => {
        if (!active) return;
        setPersonalSkills(res.items);
        setPersonalHasMore(res.hasMore);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoadingPersonal(false);
      });

    return () => {
      active = false;
    };
  }, [open]);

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

  const handleLoadMorePersonal = async () => {
    const res = await listPersonalSkillsPage({
      pageSize: 12,
      offset: personalSkills.length,
    });
    setPersonalSkills((prev) => [...prev, ...res.items]);
    setPersonalHasMore(res.hasMore);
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

  const activeList = tab === "official" ? filteredOfficial : filteredPersonal;
  const isLoading = tab === "official" ? loadingOfficial : loadingPersonal;

  const content = (
    <div className="flex flex-col gap-4">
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
          className="w-full min-h-[46px] pl-10 pr-10 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[14px] focus:outline-none focus:border-[var(--accent)]"
        />
        {searchQuery && (
          <button
            type="button"
            onClick={() => setSearchQuery("")}
            aria-label={t.common.clear}
            className="focus-ring absolute right-1.5 min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-[8px] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" strokeWidth={1.75} />
          </button>
        )}
      </div>

      <div className="flex items-center justify-between gap-2">
        <Tabs
          ariaLabel={t.skills.selectorTitle}
          value={tab}
          onChange={(id) => setTab(id as "official" | "personal")}
          className="flex-1"
          items={[
            {
              id: "official",
              label: t.skills.officialTab,
              count: officialSkills.length,
            },
            {
              id: "personal",
              label: t.skills.mySkillsTab,
              count: personalSkills.length,
            },
          ]}
        />
        {tab === "personal" && (
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setEditorOpen(true)}
            icon={<Plus className="h-4 w-4" strokeWidth={1.75} />}
          >
            {t.skills.createSkill}
          </Button>
        )}
      </div>

      {isLoading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Skeleton className="h-40 rounded-[14px]" />
          <Skeleton className="h-40 rounded-[14px]" />
        </div>
      ) : activeList.length === 0 ? (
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
          />
        ) : (
          <EmptyState
            heading={t.skills.emptyPersonalHeading}
            description={t.skills.emptyPersonalDescription}
            actionLabel={t.skills.createFirstSkill}
            onAction={() => setEditorOpen(true)}
          />
        )
      ) : (
        <div className="flex flex-col gap-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {activeList.map((skill) => (
              <SkillCard
                key={skill.id}
                skill={skill}
                selected={selectedSkillId === skill.id}
                officialLabel={t.skills.officialLabel}
                personalLabel={t.skills.personalLabel}
                previewLabel={t.skills.previewAction}
                primaryActionLabel={t.skills.useAction}
                onPreview={() => setPreviewSkill(skill)}
                onPrimaryAction={() => {
                  onSelectSkill(skill);
                  onClose();
                }}
              />
            ))}
          </div>

          {tab === "official" && officialHasMore && !debouncedQuery && (
            <Button
              variant="secondary"
              size="sm"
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
              size="sm"
              onClick={() => void handleLoadMorePersonal()}
              className="self-center"
            >
              {t.common.loadMore}
            </Button>
          )}
        </div>
      )}
    </div>
  );

  return (
    <>
      {isMobile ? (
        <BottomSheet
          open={open}
          onClose={onClose}
          title={t.skills.selectorTitle}
          subtitle={t.skills.selectorSubtitle}
          closeLabel={t.common.close}
        >
          {content}
        </BottomSheet>
      ) : (
        <Dialog
          open={open}
          onClose={onClose}
          title={t.skills.selectorTitle}
          description={t.skills.selectorSubtitle}
          closeLabel={t.common.close}
          maxWidthClass="max-w-[760px]"
        >
          {content}
        </Dialog>
      )}

      <SkillDetailModal
        skill={previewSkill}
        open={Boolean(previewSkill)}
        onClose={() => setPreviewSkill(null)}
        onUseSkill={(sk) => {
          setPreviewSkill(null);
          onSelectSkill(sk);
          onClose();
        }}
        onDuplicated={(copy) => {
          setPersonalSkills((prev) => [copy, ...prev]);
          setPreviewSkill(copy);
          setTab("personal");
        }}
      />

      <SkillEditorModal
        open={editorOpen}
        onClose={() => setEditorOpen(false)}
        onSaved={(saved) => {
          setPersonalSkills((prev) => [saved, ...prev]);
          onSelectSkill(saved);
          onClose();
        }}
      />
    </>
  );
}
