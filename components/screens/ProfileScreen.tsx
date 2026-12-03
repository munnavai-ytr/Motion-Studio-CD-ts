"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  Bookmark,
  ChevronRight,
  HelpCircle,
  Info,
  Plus,
  Settings,
  Trash2,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProviders";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Chip } from "@/components/ui/Chip";
import { EmptyState } from "@/components/ui/EmptyState";
import { Skeleton } from "@/components/ui/Skeleton";
import { useToast } from "@/components/ui/Toast";
import { SkillCard } from "@/components/skills/SkillCard";
import { SkillDetailModal } from "@/components/skills/SkillDetailModal";
import { SkillEditorModal } from "@/components/skills/SkillEditorModal";
import { Dialog } from "@/components/ui/Dialog";
import {
  fetchPublishedTemplateById,
  fetchSavedTemplateIds,
  toggleSavedTemplate,
  type TemplateDoc,
} from "@/lib/firestore";
import {
  deleteProjectRecord,
  getLocalStorageEstimate,
  listPersonalSkillsPage,
  listProjectsPage,
  type LocalProjectRecord,
} from "@/lib/localDb";
import type { SkillData } from "@/lib/skills";

function formatStorageBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export default function ProfileScreen() {
  const { user, profile, t } = useApp();
  const router = useRouter();
  const { showToast } = useToast();

  const [projects, setProjects] = React.useState<LocalProjectRecord[]>([]);
  const [projectsCount, setProjectsCount] = React.useState(0);
  const [projectFilter, setProjectFilter] = React.useState<
    "all" | "completed" | "draft" | "failed"
  >("all");

  const [personalSkills, setPersonalSkills] = React.useState<SkillData[]>([]);
  const [personalSkillsCount, setPersonalSkillsCount] = React.useState(0);
  const [loadingSkills, setLoadingSkills] = React.useState(true);

  const [savedTemplates, setSavedTemplates] = React.useState<TemplateDoc[]>([]);
  const [savedCount, setSavedCount] = React.useState(0);
  const [loadingSaved, setLoadingSaved] = React.useState(true);

  const [storageEstimate, setStorageEstimate] = React.useState<string | null>(
    null
  );

  const [detailSkill, setDetailSkill] = React.useState<SkillData | null>(null);
  const [editorOpen, setEditorOpen] = React.useState(false);
  const [editingSkill, setEditingSkill] = React.useState<SkillData | null>(
    null
  );
  const [deleteProjectTarget, setDeleteProjectTarget] =
    React.useState<LocalProjectRecord | null>(null);

  const loadLocalAssets = React.useCallback(async () => {
    const [projRes, skillRes, storageRes] = await Promise.all([
      listProjectsPage({ pageSize: 12, offset: 0, statusFilter: projectFilter }),
      listPersonalSkillsPage({ pageSize: 4, offset: 0 }),
      getLocalStorageEstimate(),
    ]);
    setProjects(projRes.items);
    setProjectsCount(projRes.totalCount);
    setPersonalSkills(skillRes.items);
    setPersonalSkillsCount(skillRes.totalCount);
    setStorageEstimate(
      storageRes ? formatStorageBytes(storageRes.usageBytes) : null
    );
    setLoadingSkills(false);
  }, [projectFilter]);

  React.useEffect(() => {
    let active = true;

    Promise.all([
      listProjectsPage({ pageSize: 12, offset: 0, statusFilter: projectFilter }),
      listPersonalSkillsPage({ pageSize: 4, offset: 0 }),
      getLocalStorageEstimate(),
    ])
      .then(([projRes, skillRes, storageRes]) => {
        if (!active) return;
        setProjects(projRes.items);
        setProjectsCount(projRes.totalCount);
        setPersonalSkills(skillRes.items);
        setPersonalSkillsCount(skillRes.totalCount);
        setStorageEstimate(
          storageRes ? formatStorageBytes(storageRes.usageBytes) : null
        );
      })
      .finally(() => {
        if (active) setLoadingSkills(false);
      });

    return () => {
      active = false;
    };
  }, [projectFilter]);

  React.useEffect(() => {
    if (!user) return;
    let active = true;

    fetchSavedTemplateIds(user.uid)
      .then(async (ids) => {
        if (!active) return;
        setSavedCount(ids.length);
        const topIds = ids.slice(0, 6);
        const docs = await Promise.all(
          topIds.map((id) => fetchPublishedTemplateById(id).catch(() => null))
        );
        if (!active) return;
        setSavedTemplates(
          docs.filter(
            (d): d is TemplateDoc => Boolean(d && d.status === "published")
          )
        );
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoadingSaved(false);
      });

    return () => {
      active = false;
    };
  }, [user]);

  const handleUnsaveTemplate = async (templateId: string) => {
    if (!user) return;
    try {
      const updated = await toggleSavedTemplate(user.uid, templateId, true);
      setSavedCount(updated.length);
      setSavedTemplates((prev) => prev.filter((item) => item.id !== templateId));
      showToast(t.home.templateUnsavedToast, "success");
    } catch {
      showToast(t.common.somethingWentWrong, "error");
    }
  };

  const handleConfirmDeleteProject = async () => {
    if (!deleteProjectTarget) return;
    try {
      await deleteProjectRecord(deleteProjectTarget.id);
      setDeleteProjectTarget(null);
      await loadLocalAssets();
      showToast("Project deleted", "success");
    } catch {
      showToast(t.common.somethingWentWrong, "error");
    }
  };

  const displayName = profile?.displayName || user?.displayName || "Creator";
  const email = profile?.email || user?.email || "";
  const avatarUrl = profile?.photoURL || user?.photoURL || "";
  const initials = displayName.slice(0, 2).toUpperCase();

  return (
    <div className="flex flex-col gap-6">
      {/* Zone A — Profile identity */}
      <Card
        padding="md"
        className="flex flex-col sm:flex-row sm:items-center justify-between gap-4"
      >
        <div className="flex items-center gap-3.5 min-w-0">
          {avatarUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={avatarUrl}
              alt={displayName}
              referrerPolicy="no-referrer"
              className="w-14 h-14 rounded-[12px] object-cover border border-[var(--border-subtle)] shrink-0"
            />
          ) : (
            <span className="w-14 h-14 rounded-[12px] bg-[var(--bg-raised)] border border-[var(--border-subtle)] flex items-center justify-center text-[18px] font-semibold shrink-0">
              {initials}
            </span>
          )}
          <div className="min-w-0">
            <h2 className="text-[19px] font-semibold leading-[1.4] truncate">
              {displayName}
            </h2>
            <p className="text-[13px] leading-[1.5] text-[var(--text-secondary)] truncate">
              {email}
            </p>
          </div>
        </div>

        <Button
          variant="secondary"
          size="sm"
          onClick={() => router.push("/settings?section=account")}
          className="w-full sm:w-auto shrink-0"
        >
          {t.profile.editProfile}
        </Button>
      </Card>

      {/* Zone B — My Projects (On-Device IndexedDB) */}
      <section className="flex flex-col gap-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex items-center gap-2">
            <h3 className="text-[19px] font-semibold leading-[1.45]">
              {t.profile.myProjects}
            </h3>
            <span className="text-[13px] tabular-nums text-[var(--text-secondary)]">
              {projectsCount}
            </span>
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {(
              [
                { id: "all", label: "All" },
                { id: "completed", label: "Completed" },
                { id: "draft", label: "Drafts" },
                { id: "failed", label: "Failed" },
              ] as const
            ).map((f) => (
              <Chip
                key={f.id}
                selected={projectFilter === f.id}
                onClick={() => setProjectFilter(f.id)}
              >
                {f.label}
              </Chip>
            ))}
          </div>
        </div>

        {projects.length === 0 ? (
          <EmptyState
            heading={
              projectFilter === "all"
                ? t.profile.projectsEmptyHeading
                : `No ${projectFilter} projects`
            }
            description={
              projectFilter === "all"
                ? t.profile.projectsEmptyDescription
                : "Switch the filter above or create a new video."
            }
            actionLabel={
              projectFilter === "all"
                ? t.profile.projectsEmptyAction
                : "Show all projects"
            }
            onAction={() =>
              projectFilter === "all"
                ? router.push("/new")
                : setProjectFilter("all")
            }
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {projects.map((proj) => (
              <Card key={proj.id} padding="md" className="flex flex-col justify-between gap-3">
                <div className="flex flex-col gap-1 min-w-0">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-[15px] font-semibold truncate bn-safe">
                      {proj.name}
                    </p>
                    <span className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-secondary)] shrink-0">
                      {proj.status}
                    </span>
                  </div>
                  <p className="text-[13px] text-[var(--text-secondary)] truncate">
                    {proj.skillSnapshot.name} · v{proj.skillSnapshot.version}
                  </p>
                  <p className="text-[12px] text-[var(--text-secondary)] tabular-nums">
                    {proj.aspectRatio || "9:16"} · {proj.durationSeconds || 30}s
                    {proj.versions && proj.versions.length > 0
                      ? ` · v${proj.versions[0].versionNumber}`
                      : proj.scenePlan
                      ? ` · ${proj.scenePlan.scenes.length} scenes`
                      : ""}
                  </p>
                </div>

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--border-subtle)]">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() =>
                      router.push(`/new?projectId=${encodeURIComponent(proj.id)}`)
                    }
                    className="flex-1"
                  >
                    {proj.status === "completed"
                      ? "Open video"
                      : proj.scenePlan
                      ? "View plan"
                      : "Open draft"}
                  </Button>
                  <button
                    type="button"
                    onClick={() => setDeleteProjectTarget(proj)}
                    aria-label="Delete project"
                    className="focus-ring min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--status-error)]"
                  >
                    <Trash2 className="h-4 w-4" strokeWidth={1.75} />
                  </button>
                </div>
              </Card>
            ))}
          </div>
        )}
      </section>

      {/* Zone C — My Skills & Zone D — Saved Templates */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <h3 className="text-[19px] font-semibold leading-[1.45] truncate">
                {t.profile.mySkills}
              </h3>
              <span className="text-[13px] tabular-nums text-[var(--text-secondary)]">
                {personalSkillsCount}
              </span>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <Button
                variant="tertiary"
                size="sm"
                onClick={() => router.push("/profile/skills")}
              >
                {t.profile.viewAllSkills}
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setEditingSkill(null);
                  setEditorOpen(true);
                }}
                icon={<Plus className="h-4 w-4" strokeWidth={1.75} />}
              >
                {t.profile.createSkill}
              </Button>
            </div>
          </div>

          {loadingSkills ? (
            <Skeleton className="h-44 rounded-[14px]" />
          ) : personalSkills.length === 0 ? (
            <EmptyState
              heading={t.profile.skillsEmptyHeading}
              description={t.profile.skillsEmptyDescription}
              actionLabel={t.profile.createSkill}
              onAction={() => {
                setEditingSkill(null);
                setEditorOpen(true);
              }}
              secondaryActionLabel={t.profile.viewAllSkills}
              onSecondaryAction={() => router.push("/profile/skills")}
            />
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {personalSkills.map((sk) => (
                <SkillCard
                  key={sk.id}
                  skill={sk}
                  officialLabel={t.skills.officialLabel}
                  personalLabel={t.skills.personalLabel}
                  previewLabel={t.skills.previewAction}
                  primaryActionLabel={t.skills.detail.useThisSkill}
                  onPreview={() => setDetailSkill(sk)}
                  onPrimaryAction={() =>
                    router.push(
                      `/new?skillId=${encodeURIComponent(
                        sk.id
                      )}&skillSource=personal`
                    )
                  }
                />
              ))}
            </div>
          )}
        </section>

        <section className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-[19px] font-semibold leading-[1.45]">
              {t.profile.savedTemplates}
            </h3>
            <span className="text-[13px] tabular-nums text-[var(--text-secondary)]">
              {savedCount}
            </span>
          </div>

          {loadingSaved ? (
            <Skeleton className="h-44 rounded-[14px]" />
          ) : savedTemplates.length === 0 ? (
            <EmptyState
              heading={t.profile.savedEmptyHeading}
              description={t.profile.savedEmptyDescription}
              actionLabel={t.profile.savedEmptyAction}
              onAction={() => router.push("/")}
            />
          ) : (
            <div className="flex flex-col gap-2.5">
              {savedTemplates.map((tpl) => (
                <Card
                  key={tpl.id}
                  padding="sm"
                  className="flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      style={
                        !tpl.posterDataUrl && tpl.posterColor
                          ? { backgroundColor: tpl.posterColor }
                          : undefined
                      }
                      className="w-12 h-12 rounded-[9px] bg-[var(--bg-raised)] border border-[var(--border-subtle)] overflow-hidden shrink-0 flex items-center justify-center"
                    >
                      {tpl.posterDataUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={tpl.posterDataUrl}
                          alt={tpl.title}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <Bookmark
                          className="h-4 w-4 text-[var(--text-secondary)]"
                          strokeWidth={1.75}
                        />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="text-[14px] font-semibold truncate">
                        {tpl.title}
                      </p>
                      <p className="text-[12px] text-[var(--text-secondary)] truncate">
                        {tpl.officialSkillName} · {tpl.aspectRatio}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        const params = new URLSearchParams();
                        params.set("templateId", tpl.id);
                        if (tpl.officialSkillId) {
                          params.set("skillId", tpl.officialSkillId);
                          params.set("skillSource", "official");
                        }
                        router.push(`/new?${params.toString()}`);
                      }}
                    >
                      {t.common.edit === "Edit" ? "Use" : t.home.useTemplate}
                    </Button>
                    <button
                      type="button"
                      onClick={() => void handleUnsaveTemplate(tpl.id)}
                      aria-label={t.profile.removeSaved}
                      className="focus-ring min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-[10px] text-[var(--text-secondary)] hover:text-[var(--status-error)] hover:bg-[var(--bg-raised)]"
                    >
                      <Trash2 className="h-4 w-4" strokeWidth={1.75} />
                    </button>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Zone E — Real Usage Overview (Zero fabricated metrics) */}
      <section className="flex flex-col gap-3">
        <h3 className="text-[19px] font-semibold leading-[1.45]">
          {t.profile.usageTitle}
        </h3>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <Card padding="md" className="flex flex-col gap-1">
            <span className="text-[12px] text-[var(--text-secondary)]">
              {t.profile.usageProjects}
            </span>
            <span className="text-[22px] font-semibold tabular-nums">
              {projectsCount}
            </span>
          </Card>
          <Card padding="md" className="flex flex-col gap-1">
            <span className="text-[12px] text-[var(--text-secondary)]">
              {t.profile.usagePersonalSkills}
            </span>
            <span className="text-[22px] font-semibold tabular-nums">
              {personalSkillsCount}
            </span>
          </Card>
          <Card padding="md" className="flex flex-col gap-1">
            <span className="text-[12px] text-[var(--text-secondary)]">
              {t.profile.usageSavedTemplates}
            </span>
            <span className="text-[22px] font-semibold tabular-nums">
              {savedCount}
            </span>
          </Card>
          <Card padding="md" className="flex flex-col gap-1">
            <span className="text-[12px] text-[var(--text-secondary)]">
              {t.profile.usageLocalStorage}
            </span>
            <span className="text-[20px] font-semibold tabular-nums truncate">
              {storageEstimate ?? t.profile.usageStorageUnavailable}
            </span>
          </Card>
        </div>
      </section>

      {/* Zone F — Settings, Help, About */}
      <Card
        padding="none"
        className="overflow-hidden divide-y divide-[var(--border-subtle)]"
      >
        <button
          type="button"
          onClick={() => router.push("/settings")}
          className="focus-ring w-full min-h-[56px] px-4 sm:px-5 flex items-center justify-between gap-3 hover:bg-[var(--bg-raised)] text-left transition-colors duration-120"
        >
          <span className="flex items-center gap-3 text-[14px] font-medium">
            <Settings
              className="h-5 w-5 text-[var(--text-secondary)]"
              strokeWidth={1.75}
            />
            <span>{t.profile.settingsLink}</span>
          </span>
          <ChevronRight
            className="h-[18px] w-[18px] text-[var(--text-secondary)] shrink-0"
            strokeWidth={1.75}
          />
        </button>

        <button
          type="button"
          onClick={() => router.push("/settings?section=aboutLegal")}
          className="focus-ring w-full min-h-[56px] px-4 sm:px-5 flex items-center justify-between gap-3 hover:bg-[var(--bg-raised)] text-left transition-colors duration-120"
        >
          <span className="flex items-center gap-3 text-[14px] font-medium">
            <HelpCircle
              className="h-5 w-5 text-[var(--text-secondary)]"
              strokeWidth={1.75}
            />
            <span>{t.profile.helpLink}</span>
          </span>
          <ChevronRight
            className="h-[18px] w-[18px] text-[var(--text-secondary)] shrink-0"
            strokeWidth={1.75}
          />
        </button>

        <button
          type="button"
          onClick={() => router.push("/settings?section=aboutLegal")}
          className="focus-ring w-full min-h-[56px] px-4 sm:px-5 flex items-center justify-between gap-3 hover:bg-[var(--bg-raised)] text-left transition-colors duration-120"
        >
          <span className="flex items-center gap-3 text-[14px] font-medium">
            <Info
              className="h-5 w-5 text-[var(--text-secondary)]"
              strokeWidth={1.75}
            />
            <span>{t.profile.aboutLink}</span>
          </span>
          <ChevronRight
            className="h-[18px] w-[18px] text-[var(--text-secondary)] shrink-0"
            strokeWidth={1.75}
          />
        </button>
      </Card>

      <SkillDetailModal
        skill={detailSkill}
        open={Boolean(detailSkill)}
        onClose={() => setDetailSkill(null)}
        onEditSkill={(sk) => {
          setEditingSkill(sk);
          setEditorOpen(true);
        }}
        onDeleted={() => {
          void loadLocalAssets();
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
          void loadLocalAssets();
          if (detailSkill?.id === saved.id) {
            setDetailSkill(saved);
          }
        }}
      />

      <Dialog
        open={Boolean(deleteProjectTarget)}
        onClose={() => setDeleteProjectTarget(null)}
        title="Delete this project?"
        description="This removes the saved project and Scene Plan from this device."
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => setDeleteProjectTarget(null)}
            >
              {t.common.cancel}
            </Button>
            <Button
              variant="destructive"
              onClick={() => void handleConfirmDeleteProject()}
            >
              {t.common.delete}
            </Button>
          </>
        }
      />
    </div>
  );
}
