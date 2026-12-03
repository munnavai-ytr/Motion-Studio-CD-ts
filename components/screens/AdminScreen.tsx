"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  Pencil,
  Plus,
  RefreshCw,
  ShieldAlert,
  Trash2,
} from "lucide-react";
import type { DocumentData, QueryDocumentSnapshot } from "firebase/firestore";
import { useApp } from "@/components/providers/AppProviders";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Dialog } from "@/components/ui/Dialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { Input, Textarea } from "@/components/ui/Input";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { ScreenSkeleton } from "@/components/ui/Skeleton";
import { Tabs } from "@/components/ui/Tabs";
import { TemplateCard } from "@/components/ui/TemplateCard";
import { UploadSlot, type UploadSlotState } from "@/components/ui/UploadSlot";
import { useToast } from "@/components/ui/Toast";
import { SafeMarkdown } from "@/components/skills/SafeMarkdown";
import {
  deleteAdminTemplate,
  fetchAdminOfficialSkillsPage,
  fetchAdminOverviewCounts,
  fetchAdminReportsPage,
  fetchAdminTemplatesPage,
  saveAdminOfficialSkill,
  saveAdminTemplate,
  setAdminOfficialSkillStatus,
  setAdminTemplateStatus,
  updateAdminReportStatus,
  type OfficialSkillDoc,
  type ReportDoc,
  type TemplateAspectRatio,
  type TemplateCategory,
  type TemplateDoc,
} from "@/lib/firestore";
import {
  bumpSemver,
  DEFAULT_STYLE_PARAMS,
  normalizeStyleParams,
  validateScenePlanJson,
  validateSkillDraft,
  type SkillCaptionStyle,
  type SkillPacing,
  type SkillStyleParams,
  type SkillTransitions,
} from "@/lib/skills";
import { compressPosterImage } from "@/lib/imageCompress";

type AdminTab = "overview" | "templates" | "officialSkills" | "reports";

const DEFAULT_SCENE_PLAN = JSON.stringify(
  {
    version: "1.0",
    durationSeconds: 15,
    scenes: [
      {
        id: "scene-1",
        type: "title",
        durationSeconds: 4,
        headline: "Opening statement",
      },
      {
        id: "scene-2",
        type: "body",
        durationSeconds: 7,
        points: ["Key point one", "Key point two"],
      },
      {
        id: "scene-3",
        type: "outro",
        durationSeconds: 4,
        callToAction: "Learn more",
      },
    ],
  },
  null,
  2
);

interface TemplateDraftForm {
  id?: string;
  title: string;
  description: string;
  category: TemplateCategory;
  tagsText: string;
  officialSkillId: string;
  aspectRatio: TemplateAspectRatio;
  posterColor: string;
  posterDataUrl: string;
  posterFileName: string;
  posterUploadState: UploadSlotState;
  posterUploadError: string;
  trendingScore: string;
  featuredOrder: string;
  scenePlanText: string;
  status: "draft" | "published" | "unpublished";
}

interface OfficialSkillDraftForm {
  id?: string;
  name: string;
  description: string;
  version: string;
  tagsText: string;
  instructions: string;
  styleParams: SkillStyleParams;
  examplePrompts: string[];
  status: "draft" | "published" | "unpublished";
}

function emptyTemplateDraft(defaultSkillId = ""): TemplateDraftForm {
  return {
    title: "",
    description: "",
    category: "Explainer",
    tagsText: "",
    officialSkillId: defaultSkillId,
    aspectRatio: "9:16",
    posterColor: "#191D1A",
    posterDataUrl: "",
    posterFileName: "",
    posterUploadState: "empty",
    posterUploadError: "",
    trendingScore: "10",
    featuredOrder: "0",
    scenePlanText: DEFAULT_SCENE_PLAN,
    status: "draft",
  };
}

function templateToDraftForm(tpl: TemplateDoc): TemplateDraftForm {
  return {
    id: tpl.id,
    title: tpl.title,
    description: tpl.description,
    category: tpl.category,
    tagsText: (tpl.tags || []).join(", "),
    officialSkillId: tpl.officialSkillId,
    aspectRatio: tpl.aspectRatio,
    posterColor: tpl.posterColor || "#191D1A",
    posterDataUrl: tpl.posterDataUrl || "",
    posterFileName: tpl.posterDataUrl ? "Compressed poster" : "",
    posterUploadState: tpl.posterDataUrl ? "ready" : "empty",
    posterUploadError: "",
    trendingScore: String(tpl.trendingScore ?? 0),
    featuredOrder: String(tpl.featuredOrder ?? 0),
    scenePlanText: JSON.stringify(tpl.scenePlan || {}, null, 2),
    status: tpl.status,
  };
}

function emptyOfficialSkillDraft(): OfficialSkillDraftForm {
  return {
    name: "",
    description: "",
    version: "1.0.0",
    tagsText: "",
    instructions: "",
    styleParams: { ...DEFAULT_STYLE_PARAMS },
    examplePrompts: [],
    status: "draft",
  };
}

function officialSkillToDraftForm(sk: OfficialSkillDoc): OfficialSkillDraftForm {
  return {
    id: sk.id,
    name: sk.name,
    description: sk.description,
    version: sk.version,
    tagsText: (sk.tags || []).join(", "),
    instructions: sk.instructions,
    styleParams: normalizeStyleParams(sk.styleParams),
    examplePrompts: [...(sk.examplePrompts || [])],
    status: sk.status,
  };
}

export default function AdminScreen() {
  const { user, isAdmin, authReady, t } = useApp();
  const router = useRouter();
  const { showToast } = useToast();

  const [tab, setTab] = React.useState<AdminTab>("overview");
  const [loadedForUid, setLoadedForUid] = React.useState<string | null>(null);
  const [refreshing, setRefreshing] = React.useState(false);

  const [counts, setCounts] = React.useState({
    publishedTemplates: 0,
    totalTemplates: 0,
    officialSkills: 0,
    openReports: 0,
  });

  const [templates, setTemplates] = React.useState<TemplateDoc[]>([]);
  const [templatesCursor, setTemplatesCursor] =
    React.useState<QueryDocumentSnapshot<DocumentData> | null>(null);
  const [templatesHasMore, setTemplatesHasMore] = React.useState(false);

  const [officialSkills, setOfficialSkills] = React.useState<
    OfficialSkillDoc[]
  >([]);
  const [skillsCursor, setSkillsCursor] =
    React.useState<QueryDocumentSnapshot<DocumentData> | null>(null);
  const [skillsHasMore, setSkillsHasMore] = React.useState(false);
  const [allSkillOptions, setAllSkillOptions] = React.useState<
    OfficialSkillDoc[]
  >([]);

  const [reports, setReports] = React.useState<ReportDoc[]>([]);
  const [reportsCursor, setReportsCursor] =
    React.useState<QueryDocumentSnapshot<DocumentData> | null>(null);
  const [reportsHasMore, setReportsHasMore] = React.useState(false);

  // Template editor state
  const [tplEditorOpen, setTplEditorOpen] = React.useState(false);
  const [tplDraft, setTplDraft] = React.useState<TemplateDraftForm>(() =>
    emptyTemplateDraft()
  );
  const [tplErrors, setTplErrors] = React.useState<string[]>([]);
  const [savingTpl, setSavingTpl] = React.useState(false);
  const [deleteTargetTpl, setDeleteTargetTpl] =
    React.useState<TemplateDoc | null>(null);
  const [deletingTpl, setDeletingTpl] = React.useState(false);

  // Official Skill editor state
  const [skillEditorOpen, setSkillEditorOpen] = React.useState(false);
  const [skillDraft, setSkillDraft] = React.useState<OfficialSkillDraftForm>(
    () => emptyOfficialSkillDraft()
  );
  const [skillMdMode, setSkillMdMode] = React.useState<"write" | "preview">(
    "write"
  );
  const [newSkillExample, setNewSkillExample] = React.useState("");
  const [skillErrors, setSkillErrors] = React.useState<string[]>([]);
  const [savingSkill, setSavingSkill] = React.useState(false);

  const refreshAll = React.useCallback(async (uid: string) => {
    setRefreshing(true);
    try {
      const [c, tplPage, skPage, skOptions, repPage] = await Promise.all([
        fetchAdminOverviewCounts(),
        fetchAdminTemplatesPage(null),
        fetchAdminOfficialSkillsPage(null),
        fetchAdminOfficialSkillsPage(null, 50),
        fetchAdminReportsPage(null),
      ]);
      setCounts(c);
      setTemplates(tplPage.items);
      setTemplatesCursor(tplPage.nextCursor);
      setTemplatesHasMore(tplPage.hasMore);

      setOfficialSkills(skPage.items);
      setSkillsCursor(skPage.nextCursor);
      setSkillsHasMore(skPage.hasMore);
      setAllSkillOptions(skOptions.items);

      setReports(repPage.items);
      setReportsCursor(repPage.nextCursor);
      setReportsHasMore(repPage.hasMore);
      setLoadedForUid(uid);
    } catch {
      showToast(t.common.somethingWentWrong, "error");
    } finally {
      setRefreshing(false);
    }
  }, [showToast, t.common.somethingWentWrong]);

  React.useEffect(() => {
    if (!authReady || !user || !isAdmin) return;
    let active = true;

    Promise.all([
      fetchAdminOverviewCounts(),
      fetchAdminTemplatesPage(null),
      fetchAdminOfficialSkillsPage(null),
      fetchAdminOfficialSkillsPage(null, 50),
      fetchAdminReportsPage(null),
    ])
      .then(([c, tplPage, skPage, skOptions, repPage]) => {
        if (!active) return;
        setCounts(c);
        setTemplates(tplPage.items);
        setTemplatesCursor(tplPage.nextCursor);
        setTemplatesHasMore(tplPage.hasMore);

        setOfficialSkills(skPage.items);
        setSkillsCursor(skPage.nextCursor);
        setSkillsHasMore(skPage.hasMore);
        setAllSkillOptions(skOptions.items);

        setReports(repPage.items);
        setReportsCursor(repPage.nextCursor);
        setReportsHasMore(repPage.hasMore);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoadedForUid(user.uid);
      });

    return () => {
      active = false;
    };
  }, [authReady, user, isAdmin]);

  const loading = Boolean(
    authReady && user && isAdmin && loadedForUid !== user.uid
  );

  if (!authReady) {
    return (
      <div className="min-h-dvh bg-[var(--bg-canvas)] px-4 py-8 max-w-[1000px] mx-auto">
        <ScreenSkeleton />
      </div>
    );
  }

  // Non-admins (including signed-out visitors) see strictly "Not authorized"
  if (!user || !isAdmin) {
    return (
      <div className="min-h-dvh bg-[var(--bg-canvas)] text-[var(--text-primary)] flex items-center justify-center p-4">
        <Card
          padding="lg"
          className="max-w-md w-full text-center flex flex-col items-center gap-4"
        >
          <div className="w-11 h-11 rounded-[10px] bg-[var(--status-error-bg)] text-[var(--status-error)] flex items-center justify-center">
            <ShieldAlert className="h-5 w-5" strokeWidth={1.75} />
          </div>
          <div className="flex flex-col gap-1.5">
            <h1 className="text-[22px] font-semibold leading-[1.35]">
              {t.admin.notAuthorizedTitle}
            </h1>
            <p className="text-[14px] leading-[1.6] text-[var(--text-secondary)]">
              {t.admin.notAuthorizedDescription}
            </p>
          </div>
          <Button
            variant="primary"
            onClick={() => router.push("/")}
            className="w-full sm:w-auto"
          >
            {t.admin.backToHome}
          </Button>
        </Card>
      </div>
    );
  }

  // -------------------------------------------------------------------------
  // Handlers: Templates
  // -------------------------------------------------------------------------
  const openCreateTemplate = () => {
    const defaultSkill =
      allSkillOptions.find((s) => s.status === "published")?.id ||
      allSkillOptions[0]?.id ||
      "";
    setTplDraft(emptyTemplateDraft(defaultSkill));
    setTplErrors([]);
    setTplEditorOpen(true);
  };

  const openEditTemplate = (tpl: TemplateDoc) => {
    setTplDraft(templateToDraftForm(tpl));
    setTplErrors([]);
    setTplEditorOpen(true);
  };

  const handlePosterFile = async (file: File) => {
    setTplDraft((prev) => ({
      ...prev,
      posterUploadState: "processing",
      posterFileName: file.name,
      posterUploadError: "",
    }));
    try {
      const dataUrl = await compressPosterImage(file);
      setTplDraft((prev) => ({
        ...prev,
        posterDataUrl: dataUrl,
        posterUploadState: "ready",
        posterUploadError: "",
      }));
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Could not process poster image.";
      setTplDraft((prev) => ({
        ...prev,
        posterUploadState: "failed",
        posterUploadError: msg,
      }));
    }
  };

  const handleSaveTemplate = async (
    targetStatus: "draft" | "published" | "unpublished"
  ) => {
    const errs: string[] = [];
    if (!tplDraft.title.trim()) errs.push("Template title is required.");
    if (!tplDraft.description.trim()) errs.push("Description is required.");

    const chosenSkill = allSkillOptions.find(
      (s) => s.id === tplDraft.officialSkillId
    );
    if (!chosenSkill) {
      errs.push("Select an Official Skill before saving.");
    } else if (
      targetStatus === "published" &&
      chosenSkill.status !== "published"
    ) {
      errs.push(
        "The selected Official Skill must be published before publishing this template."
      );
    }

    const scenePlanRes = validateScenePlanJson(tplDraft.scenePlanText);
    if (!scenePlanRes.ok) {
      errs.push(scenePlanRes.error);
    }

    if (errs.length > 0 || !chosenSkill || !scenePlanRes.ok) {
      setTplErrors(errs);
      return;
    }

    setTplErrors([]);
    setSavingTpl(true);
    try {
      const tags = tplDraft.tagsText
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 10);

      await saveAdminTemplate({
        id: tplDraft.id,
        title: tplDraft.title,
        description: tplDraft.description,
        category: tplDraft.category,
        tags,
        officialSkillId: chosenSkill.id,
        officialSkillName: chosenSkill.name,
        aspectRatio: tplDraft.aspectRatio,
        scenePlan: scenePlanRes.data,
        posterColor: tplDraft.posterColor,
        posterDataUrl: tplDraft.posterDataUrl,
        status: targetStatus,
        trendingScore: Number(tplDraft.trendingScore) || 0,
        featuredOrder: Number(tplDraft.featuredOrder) || 0,
        adminUid: user.uid,
      });

      showToast("Template saved", "success");
      setTplEditorOpen(false);
      await refreshAll(user.uid);
    } catch {
      showToast(t.common.somethingWentWrong, "error");
    } finally {
      setSavingTpl(false);
    }
  };

  const handleToggleTemplateStatus = async (tpl: TemplateDoc) => {
    const next = tpl.status === "published" ? "unpublished" : "published";
    try {
      await setAdminTemplateStatus(tpl.id, next);
      showToast(
        next === "published" ? "Template published" : "Template unpublished",
        "success"
      );
      await refreshAll(user.uid);
    } catch {
      showToast(t.common.somethingWentWrong, "error");
    }
  };

  const handleConfirmDeleteTemplate = async () => {
    if (!deleteTargetTpl) return;
    setDeletingTpl(true);
    try {
      await deleteAdminTemplate(deleteTargetTpl.id);
      showToast("Template deleted", "success");
      setDeleteTargetTpl(null);
      await refreshAll(user.uid);
    } catch {
      showToast(t.common.somethingWentWrong, "error");
    } finally {
      setDeletingTpl(false);
    }
  };

  // -------------------------------------------------------------------------
  // Handlers: Official Skills
  // -------------------------------------------------------------------------
  const openCreateOfficialSkill = () => {
    setSkillDraft(emptyOfficialSkillDraft());
    setSkillErrors([]);
    setSkillMdMode("write");
    setNewSkillExample("");
    setSkillEditorOpen(true);
  };

  const openEditOfficialSkill = (sk: OfficialSkillDoc) => {
    setSkillDraft(officialSkillToDraftForm(sk));
    setSkillErrors([]);
    setSkillMdMode("write");
    setNewSkillExample("");
    setSkillEditorOpen(true);
  };

  const handleSaveOfficialSkill = async (
    targetStatus: "draft" | "published" | "unpublished"
  ) => {
    const tags = skillDraft.tagsText
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 10);

    const errs = validateSkillDraft({
      name: skillDraft.name,
      description: skillDraft.description,
      version: skillDraft.version,
      tags,
      instructions: skillDraft.instructions,
      styleParams: skillDraft.styleParams,
      examplePrompts: skillDraft.examplePrompts,
    });

    if (errs.length > 0) {
      setSkillErrors(errs);
      return;
    }

    setSkillErrors([]);
    setSavingSkill(true);
    try {
      await saveAdminOfficialSkill({
        id: skillDraft.id,
        name: skillDraft.name,
        description: skillDraft.description,
        version: skillDraft.version,
        tags,
        instructions: skillDraft.instructions,
        styleParams: skillDraft.styleParams,
        examplePrompts: skillDraft.examplePrompts,
        status: targetStatus,
        adminUid: user.uid,
      });
      showToast("Official Skill saved", "success");
      setSkillEditorOpen(false);
      await refreshAll(user.uid);
    } catch {
      showToast(t.common.somethingWentWrong, "error");
    } finally {
      setSavingSkill(false);
    }
  };

  const handleToggleSkillStatus = async (sk: OfficialSkillDoc) => {
    const next = sk.status === "published" ? "unpublished" : "published";
    try {
      await setAdminOfficialSkillStatus(sk.id, next);
      showToast(
        next === "published"
          ? "Official Skill published"
          : "Official Skill unpublished",
        "success"
      );
      await refreshAll(user.uid);
    } catch {
      showToast(t.common.somethingWentWrong, "error");
    }
  };

  // -------------------------------------------------------------------------
  // Handlers: Reports
  // -------------------------------------------------------------------------
  const handleReportAction = async (
    rep: ReportDoc,
    action: "reviewing" | "dismissed" | "resolved" | "unpublish"
  ) => {
    try {
      if (action === "unpublish") {
        if (rep.targetType === "template") {
          await setAdminTemplateStatus(rep.targetId, "unpublished");
        } else {
          await setAdminOfficialSkillStatus(rep.targetId, "unpublished");
        }
        await updateAdminReportStatus(rep.id, "resolved");
        showToast("Content unpublished and report resolved", "success");
      } else {
        await updateAdminReportStatus(rep.id, action);
        showToast(`Report marked ${action}`, "success");
      }
      await refreshAll(user.uid);
    } catch {
      showToast(t.common.somethingWentWrong, "error");
    }
  };

  const selectedSkillForPreview = allSkillOptions.find(
    (s) => s.id === tplDraft.officialSkillId
  );

  return (
    <div className="min-h-dvh bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <header className="h-[64px] border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 md:px-8 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-[18px] font-semibold truncate">{t.admin.title}</h1>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void refreshAll(user.uid)}
            disabled={refreshing}
            aria-label={t.home.refreshFeed}
            className="focus-ring min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-[10px] border border-[var(--border-subtle)] hover:bg-[var(--bg-raised)]"
          >
            <RefreshCw
              className={refreshing ? "h-4 w-4 animate-spin" : "h-4 w-4"}
              strokeWidth={1.75}
            />
          </button>
          <Button variant="secondary" size="sm" onClick={() => router.push("/")}>
            {t.admin.backToHome}
          </Button>
        </div>
      </header>

      <main className="max-w-[1160px] mx-auto px-4 md:px-8 py-6 flex flex-col gap-6">
        <p className="text-[14px] leading-[1.6] text-[var(--text-secondary)]">
          {t.admin.subtitle}
        </p>

        <Tabs
          ariaLabel={t.admin.title}
          value={tab}
          onChange={(id) => setTab(id as AdminTab)}
          items={[
            { id: "overview", label: t.admin.tabs.overview },
            {
              id: "templates",
              label: t.admin.tabs.templates,
              count: counts.totalTemplates,
            },
            {
              id: "officialSkills",
              label: t.admin.tabs.officialSkills,
              count: counts.officialSkills,
            },
            {
              id: "reports",
              label: t.admin.tabs.reports,
              count: counts.openReports,
            },
          ]}
        />

        {loading ? (
          <ScreenSkeleton />
        ) : tab === "overview" ? (
          <div className="flex flex-col gap-5">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <Card padding="md" className="flex flex-col gap-1">
                <span className="text-[13px] text-[var(--text-secondary)]">
                  {t.admin.overview.publishedTemplates}
                </span>
                <span className="text-[26px] font-semibold tabular-nums">
                  {counts.publishedTemplates}
                </span>
              </Card>
              <Card padding="md" className="flex flex-col gap-1">
                <span className="text-[13px] text-[var(--text-secondary)]">
                  {t.admin.overview.totalTemplates}
                </span>
                <span className="text-[26px] font-semibold tabular-nums">
                  {counts.totalTemplates}
                </span>
              </Card>
              <Card padding="md" className="flex flex-col gap-1">
                <span className="text-[13px] text-[var(--text-secondary)]">
                  {t.admin.overview.officialSkills}
                </span>
                <span className="text-[26px] font-semibold tabular-nums">
                  {counts.officialSkills}
                </span>
              </Card>
              <Card padding="md" className="flex flex-col gap-1">
                <span className="text-[13px] text-[var(--text-secondary)]">
                  {t.admin.overview.openReports}
                </span>
                <span className="text-[26px] font-semibold tabular-nums">
                  {counts.openReports}
                </span>
              </Card>
            </div>

            <Card raised padding="md">
              <p className="text-[13px] leading-[1.6] text-[var(--text-secondary)]">
                {t.admin.overview.snapshotNote}
              </p>
            </Card>
          </div>
        ) : tab === "templates" ? (
          <div className="flex flex-col gap-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <p className="text-[13px] text-[var(--text-secondary)]">
                Featured order and Trending score are stored separately.
              </p>
              <Button
                variant="primary"
                size="sm"
                onClick={openCreateTemplate}
                icon={<Plus className="h-4 w-4" strokeWidth={1.75} />}
                className="w-full sm:w-auto shrink-0"
              >
                {t.admin.createTemplate}
              </Button>
            </div>

            {templates.length === 0 ? (
              <EmptyState
                heading={t.admin.tabs.templates}
                description={t.admin.emptyTemplates}
                actionLabel={t.admin.createTemplate}
                onAction={openCreateTemplate}
              />
            ) : (
              <div className="flex flex-col gap-3">
                {templates.map((tpl) => (
                  <Card
                    key={tpl.id}
                    padding="md"
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        style={
                          !tpl.posterDataUrl && tpl.posterColor
                            ? { backgroundColor: tpl.posterColor }
                            : undefined
                        }
                        className="w-12 h-12 rounded-[9px] bg-[var(--bg-raised)] border border-[var(--border-subtle)] overflow-hidden shrink-0"
                      >
                        {tpl.posterDataUrl && (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={tpl.posterDataUrl}
                            alt={tpl.title}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="text-[15px] font-semibold truncate">
                          {tpl.title}
                        </p>
                        <p className="text-[13px] text-[var(--text-secondary)] truncate">
                          {tpl.category} · {tpl.aspectRatio} ·{" "}
                          {tpl.officialSkillName} ·{" "}
                          <span className="capitalize font-medium text-[var(--text-primary)]">
                            {tpl.status}
                          </span>
                          {tpl.featuredOrder ? ` · Featured #${tpl.featuredOrder}` : ""}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => openEditTemplate(tpl)}
                        icon={<Pencil className="h-4 w-4" strokeWidth={1.75} />}
                      >
                        {t.common.edit}
                      </Button>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => void handleToggleTemplateStatus(tpl)}
                        icon={
                          tpl.status === "published" ? (
                            <EyeOff className="h-4 w-4" strokeWidth={1.75} />
                          ) : (
                            <Eye className="h-4 w-4" strokeWidth={1.75} />
                          )
                        }
                      >
                        {tpl.status === "published"
                          ? t.admin.unpublishAction
                          : t.admin.publishAction}
                      </Button>
                      <button
                        type="button"
                        onClick={() => setDeleteTargetTpl(tpl)}
                        aria-label={t.admin.deleteTemplateAction}
                        className="focus-ring min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-[10px] border border-[var(--border-subtle)] text-[var(--status-error)] hover:bg-[var(--status-error-bg)]"
                      >
                        <Trash2 className="h-4 w-4" strokeWidth={1.75} />
                      </button>
                    </div>
                  </Card>
                ))}

                {templatesHasMore && templatesCursor && (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={async () => {
                      const next = await fetchAdminTemplatesPage(templatesCursor);
                      setTemplates((prev) => [...prev, ...next.items]);
                      setTemplatesCursor(next.nextCursor);
                      setTemplatesHasMore(next.hasMore);
                    }}
                    className="self-center"
                  >
                    {t.common.loadMore}
                  </Button>
                )}
              </div>
            )}
          </div>
        ) : tab === "officialSkills" ? (
          <div className="flex flex-col gap-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <p className="text-[13px] text-[var(--text-secondary)]">
                {t.admin.snapshotWarning}
              </p>
              <Button
                variant="primary"
                size="sm"
                onClick={openCreateOfficialSkill}
                icon={<Plus className="h-4 w-4" strokeWidth={1.75} />}
                className="w-full sm:w-auto shrink-0"
              >
                {t.admin.createOfficialSkill}
              </Button>
            </div>

            {officialSkills.length === 0 ? (
              <EmptyState
                heading={t.admin.tabs.officialSkills}
                description={t.admin.emptySkills}
                actionLabel={t.admin.createOfficialSkill}
                onAction={openCreateOfficialSkill}
              />
            ) : (
              <div className="flex flex-col gap-3">
                {officialSkills.map((sk) => (
                  <Card
                    key={sk.id}
                    padding="md"
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-[15px] font-semibold truncate">
                        {sk.name}
                      </p>
                      <p className="text-[13px] text-[var(--text-secondary)] truncate">
                        v{sk.version} ·{" "}
                        <span className="capitalize font-medium text-[var(--text-primary)]">
                          {sk.status}
                        </span>
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => openEditOfficialSkill(sk)}
                        icon={<Pencil className="h-4 w-4" strokeWidth={1.75} />}
                      >
                        {t.common.edit}
                      </Button>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => void handleToggleSkillStatus(sk)}
                      >
                        {sk.status === "published"
                          ? t.admin.unpublishAction
                          : t.admin.publishAction}
                      </Button>
                    </div>
                  </Card>
                ))}

                {skillsHasMore && skillsCursor && (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={async () => {
                      const next = await fetchAdminOfficialSkillsPage(skillsCursor);
                      setOfficialSkills((prev) => [...prev, ...next.items]);
                      setSkillsCursor(next.nextCursor);
                      setSkillsHasMore(next.hasMore);
                    }}
                    className="self-center"
                  >
                    {t.common.loadMore}
                  </Button>
                )}
              </div>
            )}
          </div>
        ) : reports.length === 0 ? (
          <EmptyState
            heading={t.admin.tabs.reports}
            description={t.admin.emptyReports}
          />
        ) : (
          <div className="flex flex-col gap-3">
            {reports.map((rep) => (
              <Card
                key={rep.id}
                padding="md"
                className="flex flex-col lg:flex-row lg:items-center justify-between gap-3"
              >
                <div className="min-w-0 flex flex-col gap-1">
                  <p className="text-[15px] font-semibold truncate">
                    {rep.targetType === "template" ? "Template" : "Official Skill"}{" "}
                    · {rep.reason}
                  </p>
                  <p className="text-[12px] font-mono text-[var(--text-secondary)] truncate">
                    ID: {rep.id} · Target: {rep.targetId} · Status:{" "}
                    <span className="uppercase">{rep.status}</span>
                  </p>
                  {rep.details && (
                    <p className="text-[13px] text-[var(--text-secondary)] bn-safe">
                      {rep.details}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {rep.status === "open" && (
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => void handleReportAction(rep, "reviewing")}
                    >
                      Review
                    </Button>
                  )}
                  <Button
                    variant="destructive"
                    size="sm"
                    onClick={() => void handleReportAction(rep, "unpublish")}
                  >
                    Unpublish content
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => void handleReportAction(rep, "resolved")}
                    icon={<CheckCircle2 className="h-4 w-4" strokeWidth={1.75} />}
                  >
                    Resolve
                  </Button>
                  <Button
                    variant="tertiary"
                    size="sm"
                    onClick={() => void handleReportAction(rep, "dismissed")}
                  >
                    Dismiss
                  </Button>
                </div>
              </Card>
            ))}

            {reportsHasMore && reportsCursor && (
              <Button
                variant="secondary"
                size="sm"
                onClick={async () => {
                  const next = await fetchAdminReportsPage(reportsCursor);
                  setReports((prev) => [...prev, ...next.items]);
                  setReportsCursor(next.nextCursor);
                  setReportsHasMore(next.hasMore);
                }}
                className="self-center"
              >
                {t.common.loadMore}
              </Button>
            )}
          </div>
        )}
      </main>

      {/* Template Create / Edit Dialog + Live Home Feed Preview */}
      <Dialog
        open={tplEditorOpen}
        onClose={() => setTplEditorOpen(false)}
        title={tplDraft.id ? t.admin.editTemplate : t.admin.createTemplate}
        closeLabel={t.common.close}
        maxWidthClass="max-w-[960px]"
        footer={
          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 w-full">
            <Button
              variant="secondary"
              onClick={() => setTplEditorOpen(false)}
            >
              {t.common.cancel}
            </Button>
            <Button
              variant="secondary"
              loading={savingTpl}
              onClick={() => void handleSaveTemplate("draft")}
            >
              {t.admin.saveDraftAction}
            </Button>
            <Button
              variant="primary"
              loading={savingTpl}
              onClick={() => void handleSaveTemplate("published")}
            >
              {t.admin.publishAction}
            </Button>
          </div>
        }
      >
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 pr-0.5">
          {/* Form Column */}
          <div className="lg:col-span-7 flex flex-col gap-4">
            {tplErrors.length > 0 && (
              <div
                role="alert"
                className="rounded-[12px] border border-[var(--status-error)]/40 bg-[var(--status-error-bg)] p-3 flex flex-col gap-1 text-[13px] text-[var(--status-error)]"
              >
                {tplErrors.map((err, i) => (
                  <div key={i} className="flex items-start gap-2">
                    <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" strokeWidth={1.75} />
                    <span>{err}</span>
                  </div>
                ))}
              </div>
            )}

            <Input
              label="Title"
              value={tplDraft.title}
              onChange={(e) =>
                setTplDraft((p) => ({ ...p, title: e.target.value }))
              }
              placeholder="e.g. Clean Product Launch Story"
              maxLength={120}
            />

            <Textarea
              label="Description"
              value={tplDraft.description}
              onChange={(e) =>
                setTplDraft((p) => ({ ...p, description: e.target.value }))
              }
              rows={2}
              maxLength={500}
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="admin-tpl-cat"
                  className="text-[14px] font-semibold"
                >
                  Category
                </label>
                <select
                  id="admin-tpl-cat"
                  value={tplDraft.category}
                  onChange={(e) =>
                    setTplDraft((p) => ({
                      ...p,
                      category: e.target.value as TemplateCategory,
                    }))
                  }
                  className="min-h-[48px] px-3 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[14px]"
                >
                  <option value="Explainer">Explainer</option>
                  <option value="Product">Product</option>
                  <option value="Quotes">Quotes</option>
                  <option value="Social">Social</option>
                  <option value="Documentary">Documentary</option>
                </select>
              </div>

              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="admin-tpl-ratio"
                  className="text-[14px] font-semibold"
                >
                  Aspect ratio
                </label>
                <select
                  id="admin-tpl-ratio"
                  value={tplDraft.aspectRatio}
                  onChange={(e) =>
                    setTplDraft((p) => ({
                      ...p,
                      aspectRatio: e.target.value as TemplateAspectRatio,
                    }))
                  }
                  className="min-h-[48px] px-3 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[14px]"
                >
                  <option value="9:16">9:16 (Vertical)</option>
                  <option value="1:1">1:1 (Square)</option>
                  <option value="16:9">16:9 (Widescreen)</option>
                  <option value="4:5">4:5 (Portrait)</option>
                </select>
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="admin-tpl-skill"
                className="text-[14px] font-semibold"
              >
                Official Skill
              </label>
              <select
                id="admin-tpl-skill"
                value={tplDraft.officialSkillId}
                onChange={(e) =>
                  setTplDraft((p) => ({
                    ...p,
                    officialSkillId: e.target.value,
                  }))
                }
                className="min-h-[48px] px-3 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[14px]"
              >
                <option value="">Select an Official Skill...</option>
                {allSkillOptions.map((sk) => (
                  <option key={sk.id} value={sk.id}>
                    {sk.name} (v{sk.version} · {sk.status})
                  </option>
                ))}
              </select>
            </div>

            <Input
              label="Tags (comma-separated)"
              value={tplDraft.tagsText}
              onChange={(e) =>
                setTplDraft((p) => ({ ...p, tagsText: e.target.value }))
              }
              placeholder="minimal, bold captions, launch"
            />

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <Input
                label="Trending score"
                type="number"
                value={tplDraft.trendingScore}
                onChange={(e) =>
                  setTplDraft((p) => ({ ...p, trendingScore: e.target.value }))
                }
              />
              <Input
                label="Featured position"
                type="number"
                value={tplDraft.featuredOrder}
                onChange={(e) =>
                  setTplDraft((p) => ({ ...p, featuredOrder: e.target.value }))
                }
              />
              <div className="flex flex-col gap-1.5">
                <label className="text-[14px] font-semibold">Fallback color</label>
                <input
                  type="color"
                  aria-label="Fallback poster color"
                  value={tplDraft.posterColor}
                  onChange={(e) =>
                    setTplDraft((p) => ({ ...p, posterColor: e.target.value }))
                  }
                  className="w-full h-[48px] rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] cursor-pointer p-1"
                />
              </div>
            </div>

            <UploadSlot
              label={t.admin.posterUploadLabel}
              description={t.admin.posterUploadHelper}
              accept="image/jpeg,image/png,image/webp"
              state={tplDraft.posterUploadState}
              fileName={tplDraft.posterFileName}
              errorMessage={tplDraft.posterUploadError}
              selectButtonLabel={t.common.selectFile}
              replaceLabel={t.common.replace}
              removeLabel={t.common.remove}
              onDeviceNote="Stored inline in template"
              onFileSelected={(file) => void handlePosterFile(file)}
              onRemove={() =>
                setTplDraft((p) => ({
                  ...p,
                  posterDataUrl: "",
                  posterFileName: "",
                  posterUploadState: "empty",
                  posterUploadError: "",
                }))
              }
            />

            <Textarea
              label={t.admin.scenePlanLabel}
              badgeText="JSON Schema Placeholder"
              value={tplDraft.scenePlanText}
              onChange={(e) =>
                setTplDraft((p) => ({ ...p, scenePlanText: e.target.value }))
              }
              rows={7}
              className="font-mono text-[13px]"
            />
          </div>

          {/* Live Home Feed Preview Column */}
          <div className="lg:col-span-5 flex flex-col gap-3">
            <span className="text-[14px] font-semibold text-[var(--text-primary)]">
              {t.admin.feedPreviewTitle}
            </span>
            <div className="rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-raised)] p-4">
              <TemplateCard
                title={tplDraft.title || "Untitled template"}
                description={
                  tplDraft.description || "Template description preview."
                }
                skillName={
                  selectedSkillForPreview?.name || "Select an Official Skill"
                }
                aspectRatio={tplDraft.aspectRatio}
                posterColor={tplDraft.posterColor}
                posterDataUrl={tplDraft.posterDataUrl}
                previewSlotLabel={t.home.previewSlotLabel}
                useTemplateLabel={t.home.useTemplate}
                saveLabel={t.home.saveTemplate}
                savedLabel={t.home.saved}
                onUseTemplate={() => {}}
                onToggleSave={() => {}}
              />
            </div>
          </div>
        </div>
      </Dialog>

      {/* Delete Template Confirmation Dialog */}
      <Dialog
        open={Boolean(deleteTargetTpl)}
        onClose={() => setDeleteTargetTpl(null)}
        title={t.admin.deleteTemplateAction}
        description={
          deleteTargetTpl
            ? `Permanently remove "${deleteTargetTpl.title}" from Firestore?`
            : undefined
        }
        closeLabel={t.common.close}
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => setDeleteTargetTpl(null)}
            >
              {t.common.cancel}
            </Button>
            <Button
              variant="destructive"
              loading={deletingTpl}
              onClick={() => void handleConfirmDeleteTemplate()}
            >
              {t.common.delete}
            </Button>
          </>
        }
      />

      {/* Official Skill Create / Edit Dialog */}
      <Dialog
        open={skillEditorOpen}
        onClose={() => setSkillEditorOpen(false)}
        title={
          skillDraft.id
            ? t.admin.editOfficialSkill
            : t.admin.createOfficialSkill
        }
        description={t.admin.snapshotWarning}
        closeLabel={t.common.close}
        maxWidthClass="max-w-[780px]"
        footer={
          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 w-full">
            <Button
              variant="secondary"
              onClick={() => setSkillEditorOpen(false)}
            >
              {t.common.cancel}
            </Button>
            <Button
              variant="secondary"
              loading={savingSkill}
              onClick={() => void handleSaveOfficialSkill("draft")}
            >
              {t.admin.saveDraftAction}
            </Button>
            <Button
              variant="primary"
              loading={savingSkill}
              onClick={() => void handleSaveOfficialSkill("published")}
            >
              {t.admin.publishAction}
            </Button>
          </div>
        }
      >
        <div className="flex flex-col gap-4 pr-0.5">
          {skillErrors.length > 0 && (
            <div
              role="alert"
              className="rounded-[12px] border border-[var(--status-error)]/40 bg-[var(--status-error-bg)] p-3 flex flex-col gap-1 text-[13px] text-[var(--status-error)]"
            >
              {skillErrors.map((err, i) => (
                <div key={i} className="flex items-start gap-2">
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" strokeWidth={1.75} />
                  <span>{err}</span>
                </div>
              ))}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label={t.skills.editor.nameLabel}
              value={skillDraft.name}
              onChange={(e) =>
                setSkillDraft((p) => ({ ...p, name: e.target.value }))
              }
              maxLength={120}
            />
            <div className="flex flex-col gap-1.5">
              <Input
                label={t.skills.editor.versionLabel}
                value={skillDraft.version}
                onChange={(e) =>
                  setSkillDraft((p) => ({ ...p, version: e.target.value }))
                }
                maxLength={32}
              />
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="tertiary"
                  size="sm"
                  onClick={() =>
                    setSkillDraft((p) => ({
                      ...p,
                      version: bumpSemver(p.version, "patch"),
                    }))
                  }
                >
                  + Patch
                </Button>
                <Button
                  type="button"
                  variant="tertiary"
                  size="sm"
                  onClick={() =>
                    setSkillDraft((p) => ({
                      ...p,
                      version: bumpSemver(p.version, "minor"),
                    }))
                  }
                >
                  + Minor
                </Button>
              </div>
            </div>
          </div>

          <Input
            label={t.skills.editor.descLabel}
            value={skillDraft.description}
            onChange={(e) =>
              setSkillDraft((p) => ({ ...p, description: e.target.value }))
            }
            maxLength={500}
          />

          <Input
            label={t.skills.editor.tagsLabel}
            value={skillDraft.tagsText}
            onChange={(e) =>
              setSkillDraft((p) => ({ ...p, tagsText: e.target.value }))
            }
            placeholder="explainer, clean, bengali"
          />

          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[14px] font-semibold">
                {t.skills.editor.instructionsLabel}
              </span>
              <SegmentedControl
                ariaLabel={t.skills.editor.instructionsLabel}
                value={skillMdMode}
                onChange={setSkillMdMode}
                options={[
                  { value: "write", label: t.skills.editor.writeTab },
                  { value: "preview", label: t.skills.editor.previewTab },
                ]}
              />
            </div>

            {skillMdMode === "write" ? (
              <Textarea
                label=""
                aria-label={t.skills.editor.instructionsLabel}
                value={skillDraft.instructions}
                onChange={(e) =>
                  setSkillDraft((p) => ({ ...p, instructions: e.target.value }))
                }
                rows={6}
                placeholder={t.skills.editor.instructionsPlaceholder}
              />
            ) : (
              <div className="min-h-[150px] rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-raised)] p-4">
                <SafeMarkdown content={skillDraft.instructions} />
              </div>
            )}
          </div>

          <div className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-raised)] p-4 flex flex-col gap-3">
            <span className="text-[14px] font-semibold">
              {t.skills.editor.styleSection}
            </span>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {(
                [
                  ["backgroundColor", t.skills.editor.backgroundColor],
                  ["primaryColor", t.skills.editor.primaryColor],
                  ["secondaryColor", t.skills.editor.secondaryColor],
                  ["accentColor", t.skills.editor.accentColor],
                ] as const
              ).map(([field, label]) => (
                <div key={field} className="flex flex-col gap-1">
                  <span className="text-[12px] text-[var(--text-secondary)]">
                    {label}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="color"
                      aria-label={label}
                      value={skillDraft.styleParams[field]}
                      onChange={(e) =>
                        setSkillDraft((p) => ({
                          ...p,
                          styleParams: {
                            ...p.styleParams,
                            [field]: e.target.value.toUpperCase(),
                          },
                        }))
                      }
                      className="w-9 h-9 rounded-[8px] border border-[var(--border-subtle)] cursor-pointer shrink-0"
                    />
                    <span className="text-[12px] font-mono">
                      {skillDraft.styleParams[field]}
                    </span>
                  </div>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="flex flex-col gap-1">
                <label className="text-[12px] font-semibold">
                  {t.skills.editor.pacing}
                </label>
                <select
                  value={skillDraft.styleParams.pacing}
                  onChange={(e) =>
                    setSkillDraft((p) => ({
                      ...p,
                      styleParams: {
                        ...p.styleParams,
                        pacing: e.target.value as SkillPacing,
                      },
                    }))
                  }
                  className="min-h-[44px] px-3 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[14px]"
                >
                  <option value="slow">Slow</option>
                  <option value="balanced">Balanced</option>
                  <option value="fast">Fast</option>
                </select>
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-[12px] font-semibold">
                  {t.skills.editor.captionStyle}
                </label>
                <select
                  value={skillDraft.styleParams.captionStyle}
                  onChange={(e) =>
                    setSkillDraft((p) => ({
                      ...p,
                      styleParams: {
                        ...p.styleParams,
                        captionStyle: e.target.value as SkillCaptionStyle,
                      },
                    }))
                  }
                  className="min-h-[44px] px-3 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[14px]"
                >
                  <option value="minimal">Minimal</option>
                  <option value="bold">Bold</option>
                  <option value="highlighted_keywords">Highlighted keywords</option>
                  <option value="custom">Custom</option>
                </select>
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-[12px] font-semibold">
                  {t.skills.editor.transitions}
                </label>
                <select
                  value={skillDraft.styleParams.transitions}
                  onChange={(e) =>
                    setSkillDraft((p) => ({
                      ...p,
                      styleParams: {
                        ...p.styleParams,
                        transitions: e.target.value as SkillTransitions,
                      },
                    }))
                  }
                  className="min-h-[44px] px-3 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[14px]"
                >
                  <option value="smooth">Smooth</option>
                  <option value="dynamic">Dynamic</option>
                  <option value="minimal">Minimal</option>
                  <option value="custom">Custom</option>
                </select>
              </div>
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <span className="text-[14px] font-semibold">
              {t.skills.editor.examplePromptsLabel}
            </span>
            <div className="flex gap-2">
              <input
                type="text"
                value={newSkillExample}
                onChange={(e) => setNewSkillExample(e.target.value)}
                placeholder="Add sample prompt..."
                className="flex-1 min-h-[44px] px-3 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[14px]"
              />
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={!newSkillExample.trim()}
                onClick={() => {
                  if (!newSkillExample.trim()) return;
                  setSkillDraft((p) => ({
                    ...p,
                    examplePrompts: [
                      ...p.examplePrompts,
                      newSkillExample.trim().slice(0, 160),
                    ],
                  }));
                  setNewSkillExample("");
                }}
              >
                {t.skills.editor.addExample}
              </Button>
            </div>
            {skillDraft.examplePrompts.length > 0 && (
              <ul className="flex flex-col gap-1.5">
                {skillDraft.examplePrompts.map((ex, i) => (
                  <li
                    key={i}
                    className="flex items-center justify-between gap-2 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-raised)] px-3 py-1.5 text-[13px]"
                  >
                    <span className="truncate">{ex}</span>
                    <button
                      type="button"
                      onClick={() =>
                        setSkillDraft((p) => ({
                          ...p,
                          examplePrompts: p.examplePrompts.filter(
                            (_, idx) => idx !== i
                          ),
                        }))
                      }
                      aria-label={t.common.remove}
                      className="focus-ring min-h-[36px] min-w-[36px] inline-flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--status-error)]"
                    >
                      <Trash2 className="h-4 w-4" strokeWidth={1.75} />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </Dialog>
    </div>
  );
}
