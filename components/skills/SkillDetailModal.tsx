"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  Copy,
  Download,
  Flag,
  Pencil,
  Play,
  Trash2,
} from "lucide-react";
import { useIsMobile } from "@/hooks/use-mobile";
import { useApp } from "@/components/providers/AppProviders";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { Dialog } from "@/components/ui/Dialog";
import { Button } from "@/components/ui/Button";
import { Textarea } from "@/components/ui/Input";
import { useToast } from "@/components/ui/Toast";
import { SafeMarkdown } from "./SafeMarkdown";
import { SkillTestRunModal } from "./SkillTestRunModal";
import { exportSkillToMarkdown, type SkillData } from "@/lib/skills";
import {
  deletePersonalSkill,
  duplicateOfficialToPersonal,
} from "@/lib/localDb";
import { submitUserReport, type ReportDoc } from "@/lib/firestore";

export interface SkillDetailModalProps {
  skill: SkillData | null;
  open: boolean;
  onClose: () => void;
  onUseSkill?: (skill: SkillData) => void;
  onEditSkill?: (skill: SkillData) => void;
  onDuplicated?: (newPersonalSkill: SkillData) => void;
  onDeleted?: (deletedId: string) => void;
}

export function triggerSkillMarkdownDownload(skill: Pick<
  SkillData,
  "name" | "description" | "version" | "tags" | "instructions" | "styleParams" | "examplePrompts"
>): void {
  const md = exportSkillToMarkdown(skill);
  const slug =
    skill.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "motion-skill";
  const blob = new Blob([md], { type: "text/markdown;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${slug}.SKILL.md`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function SkillDetailModal({
  skill,
  open,
  onClose,
  onUseSkill,
  onEditSkill,
  onDuplicated,
  onDeleted,
}: SkillDetailModalProps) {
  const isMobile = useIsMobile();
  const router = useRouter();
  const { t, user } = useApp();
  const { showToast } = useToast();

  const [duplicating, setDuplicating] = React.useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = React.useState(false);
  const [deleting, setDeleting] = React.useState(false);

  const [reportOpen, setReportOpen] = React.useState(false);
  const [reportReason, setReportReason] =
    React.useState<ReportDoc["reason"]>("inappropriate");
  const [reportDetails, setReportDetails] = React.useState("");
  const [submittingReport, setSubmittingReport] = React.useState(false);
  const [testRunOpen, setTestRunOpen] = React.useState(false);

  const handleModalClose = React.useCallback(() => {
    setDeleteConfirmOpen(false);
    setReportOpen(false);
    setReportDetails("");
    setTestRunOpen(false);
    onClose();
  }, [onClose]);

  if (!skill) return null;

  const isOfficial = skill.source === "official";
  const { styleParams } = skill;

  const handleUse = () => {
    if (onUseSkill) {
      onUseSkill(skill);
      return;
    }
    onClose();
    router.push(
      `/new?skillId=${encodeURIComponent(skill.id)}&skillSource=${skill.source}`
    );
  };

  const handleDuplicate = async () => {
    setDuplicating(true);
    try {
      const copy = await duplicateOfficialToPersonal(skill);
      showToast(t.skills.detail.duplicatedToast, "success");
      onDuplicated?.(copy);
    } catch {
      showToast(t.common.somethingWentWrong, "error");
    } finally {
      setDuplicating(false);
    }
  };

  const handleExport = () => {
    triggerSkillMarkdownDownload(skill);
    showToast(t.skills.detail.exportedToast, "success");
  };

  const handleDelete = async () => {
    setDeleting(true);
    try {
      await deletePersonalSkill(skill.id);
      showToast(t.skills.detail.deletedToast, "success");
      setDeleteConfirmOpen(false);
      onDeleted?.(skill.id);
      onClose();
    } catch {
      showToast(t.common.somethingWentWrong, "error");
    } finally {
      setDeleting(false);
    }
  };

  const handleSubmitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setSubmittingReport(true);
    try {
      await submitUserReport({
        reporterUid: user.uid,
        targetType: "officialSkill",
        targetId: skill.id,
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

  const subtitle = `${
    isOfficial ? t.skills.officialLabel : t.skills.personalLabel
  } · ${t.skills.detail.version} ${skill.version}`;

  const bodyContent = (
    <div className="flex flex-col gap-5">
      <p className="text-[14px] leading-[1.65] text-[var(--text-primary)] bn-safe">
        {skill.description}
      </p>

      {skill.tags.length > 0 && (
        <p className="text-[13px] leading-[1.55] text-[var(--text-secondary)]">
          {skill.tags.join(" · ")}
        </p>
      )}

      {/* Style Parameters summary */}
      <div className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-raised)] p-4 flex flex-col gap-3">
        <span className="text-[13px] font-semibold text-[var(--text-primary)]">
          {t.skills.detail.styleParams}
        </span>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {[
            { label: t.skills.editor.backgroundColor, color: styleParams.backgroundColor },
            { label: t.skills.editor.primaryColor, color: styleParams.primaryColor },
            { label: t.skills.editor.secondaryColor, color: styleParams.secondaryColor },
            { label: t.skills.editor.accentColor, color: styleParams.accentColor },
          ].map((sw) => (
            <div key={sw.label} className="flex items-center gap-2 min-w-0">
              <span
                aria-hidden="true"
                style={{ backgroundColor: sw.color }}
                className="w-6 h-6 rounded-[6px] border border-[var(--border-strong)] shrink-0"
              />
              <div className="min-w-0">
                <p className="text-[11px] text-[var(--text-secondary)] truncate">
                  {sw.label}
                </p>
                <p className="text-[12px] font-mono text-[var(--text-primary)] truncate">
                  {sw.color}
                </p>
              </div>
            </div>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-2 border-t border-[var(--border-subtle)] text-[13px]">
          <div>
            <span className="text-[var(--text-secondary)]">{t.skills.editor.pacing}: </span>
            <span className="font-medium capitalize">{styleParams.pacing}</span>
          </div>
          <div>
            <span className="text-[var(--text-secondary)]">{t.skills.editor.captionStyle}: </span>
            <span className="font-medium">{styleParams.captionStyle.replace("_", " ")}</span>
          </div>
          <div>
            <span className="text-[var(--text-secondary)]">{t.skills.editor.transitions}: </span>
            <span className="font-medium capitalize">{styleParams.transitions}</span>
          </div>
          <div>
            <span className="text-[var(--text-secondary)]">{t.skills.editor.englishFont}: </span>
            <span className="font-medium">{styleParams.englishFont}</span>
          </div>
          <div>
            <span className="text-[var(--text-secondary)]">{t.skills.editor.bengaliFont}: </span>
            <span className="font-medium">{styleParams.bengaliFont}</span>
          </div>
          <div>
            <span className="text-[var(--text-secondary)]">{t.skills.editor.headingFont}: </span>
            <span className="font-medium">{styleParams.headingFont}</span>
          </div>
        </div>
      </div>

      {/* Markdown Instructions */}
      <div className="flex flex-col gap-2">
        <h3 className="text-[15px] font-semibold text-[var(--text-primary)]">
          {t.skills.detail.instructions}
        </h3>
        <div className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
          <SafeMarkdown content={skill.instructions} />
        </div>
      </div>

      {/* Example Prompts */}
      {skill.examplePrompts && skill.examplePrompts.length > 0 && (
        <div className="flex flex-col gap-2">
          <h3 className="text-[15px] font-semibold text-[var(--text-primary)]">
            {t.skills.detail.examplePrompts}
          </h3>
          <ul className="flex flex-col gap-2">
            {skill.examplePrompts.map((prompt, idx) => (
              <li
                key={idx}
                className="rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-raised)] px-3.5 py-2.5 text-[13px] leading-[1.6] bn-safe"
              >
                {prompt}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Report inline panel for Official Skills */}
      {isOfficial && user && (
        <div className="pt-2 border-t border-[var(--border-subtle)]">
          {!reportOpen ? (
            <button
              type="button"
              onClick={() => setReportOpen(true)}
              className="focus-ring inline-flex items-center gap-1.5 text-[13px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] min-h-[44px] px-1"
            >
              <Flag className="h-4 w-4" strokeWidth={1.75} />
              <span>{t.home.reportAction}</span>
            </button>
          ) : (
            <form onSubmit={handleSubmitReport} className="flex flex-col gap-3 pt-1">
              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="skill-report-reason"
                  className="text-[13px] font-semibold"
                >
                  {t.home.reportReasonLabel}
                </label>
                <select
                  id="skill-report-reason"
                  value={reportReason}
                  onChange={(e) =>
                    setReportReason(e.target.value as ReportDoc["reason"])
                  }
                  className="min-h-[44px] px-3 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[14px]"
                >
                  <option value="inappropriate">Inappropriate content</option>
                  <option value="copyright">Copyright concern</option>
                  <option value="broken">Broken instructions or metadata</option>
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
  );

  const footerContent = (
    <div className="flex flex-col sm:flex-row sm:items-center gap-2 w-full">
      <Button
        variant="primary"
        onClick={handleUse}
        className="w-full sm:w-auto sm:flex-1"
      >
        {t.skills.detail.useThisSkill}
      </Button>

      {isOfficial ? (
        <Button
          variant="secondary"
          onClick={() => void handleDuplicate()}
          loading={duplicating}
          icon={<Copy className="h-4 w-4" strokeWidth={1.75} />}
          className="w-full sm:w-auto"
        >
          {t.skills.detail.duplicateToMySkills}
        </Button>
      ) : (
        <>
          {onEditSkill && (
            <Button
              variant="secondary"
              onClick={() => {
                onClose();
                onEditSkill(skill);
              }}
              icon={<Pencil className="h-4 w-4" strokeWidth={1.75} />}
              className="w-full sm:w-auto"
            >
              {t.skills.detail.editSkill}
            </Button>
          )}
          <Button
            variant="destructive"
            onClick={() => setDeleteConfirmOpen(true)}
            icon={<Trash2 className="h-4 w-4" strokeWidth={1.75} />}
            className="w-full sm:w-auto"
          >
            {t.skills.detail.deleteSkill}
          </Button>
        </>
      )}

      <Button
        variant="secondary"
        onClick={() => setTestRunOpen(true)}
        icon={<Play className="h-4 w-4" strokeWidth={1.75} />}
        className="w-full sm:w-auto"
      >
        {t.skills.editor.testRunLabel}
      </Button>

      <Button
        variant="tertiary"
        onClick={handleExport}
        icon={<Download className="h-4 w-4" strokeWidth={1.75} />}
        className="w-full sm:w-auto"
      >
        {t.skills.detail.exportSkillMd}
      </Button>
    </div>
  );

  return (
    <>
      {isMobile ? (
        <BottomSheet
          open={open}
          onClose={handleModalClose}
          title={skill.name}
          subtitle={subtitle}
          closeLabel={t.common.close}
          footer={footerContent}
        >
          {bodyContent}
        </BottomSheet>
      ) : (
        <Dialog
          open={open}
          onClose={handleModalClose}
          title={skill.name}
          description={subtitle}
          closeLabel={t.common.close}
          maxWidthClass="max-w-[720px]"
          footer={footerContent}
        >
          {bodyContent}
        </Dialog>
      )}

      <Dialog
        open={deleteConfirmOpen}
        onClose={() => setDeleteConfirmOpen(false)}
        title={t.skills.detail.deleteConfirmTitle}
        description={t.skills.detail.deleteConfirmDesc}
        closeLabel={t.common.close}
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => setDeleteConfirmOpen(false)}
            >
              {t.common.cancel}
            </Button>
            <Button
              variant="destructive"
              loading={deleting}
              onClick={() => void handleDelete()}
            >
              {t.common.delete}
            </Button>
          </>
        }
      />

      <SkillTestRunModal
        open={testRunOpen}
        skillName={skill.name}
        skillDescription={skill.description}
        styleParams={skill.styleParams}
        examplePrompts={skill.examplePrompts || []}
        onClose={() => setTestRunOpen(false)}
      />
    </>
  );
}
