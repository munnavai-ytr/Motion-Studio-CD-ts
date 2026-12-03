"use client";

import * as React from "react";
import {
  AlertCircle,
  Bold,
  Download,
  Heading2,
  Heading3,
  List,
  ListOrdered,
  Play,
  Plus,
  Trash2,
  Upload,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProviders";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { Input, Textarea } from "@/components/ui/Input";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { useToast } from "@/components/ui/Toast";
import { SafeMarkdown } from "./SafeMarkdown";
import { triggerSkillMarkdownDownload } from "./SkillDetailModal";
import { SkillTestRunModal } from "./SkillTestRunModal";
import {
  DEFAULT_STYLE_PARAMS,
  parseSkillMarkdown,
  validateSkillDraft,
  type ParsedSkillDraft,
  type SkillCaptionStyle,
  type SkillData,
  type SkillPacing,
  type SkillStyleParams,
  type SkillTransitions,
} from "@/lib/skills";
import { savePersonalSkill } from "@/lib/localDb";

export interface SkillEditorModalProps {
  open: boolean;
  initialSkill?: SkillData | null;
  onClose: () => void;
  onSaved: (savedSkill: SkillData) => void;
}

interface EditorDraftState {
  name: string;
  description: string;
  version: string;
  tagsText: string;
  instructions: string;
  styleParams: SkillStyleParams;
  examplePrompts: string[];
}

function buildInitialDraft(skill?: SkillData | null): EditorDraftState {
  if (!skill) {
    return {
      name: "",
      description: "",
      version: "1.0.0",
      tagsText: "",
      instructions: "",
      styleParams: { ...DEFAULT_STYLE_PARAMS },
      examplePrompts: [],
    };
  }
  return {
    name: skill.name,
    description: skill.description,
    version: skill.version || "1.0.0",
    tagsText: (skill.tags || []).join(", "),
    instructions: skill.instructions,
    styleParams: { ...DEFAULT_STYLE_PARAMS, ...skill.styleParams },
    examplePrompts: [...(skill.examplePrompts || [])],
  };
}

function serializeDraft(d: EditorDraftState): string {
  return JSON.stringify(d);
}

export function SkillEditorModal({
  open,
  initialSkill,
  onClose,
  onSaved,
}: SkillEditorModalProps) {
  const { t } = useApp();
  const { showToast } = useToast();

  const [draft, setDraft] = React.useState<EditorDraftState>(() =>
    buildInitialDraft(initialSkill)
  );
  const [baselineSerialized, setBaselineSerialized] = React.useState<string>(
    () => serializeDraft(buildInitialDraft(initialSkill))
  );
  const [mdMode, setMdMode] = React.useState<"write" | "preview">("write");
  const [newExample, setNewExample] = React.useState("");
  const [validationErrors, setValidationErrors] = React.useState<string[]>([]);
  const [saving, setSaving] = React.useState(false);

  const [unsavedDialogOpen, setUnsavedDialogOpen] = React.useState(false);
  const [testRunOpen, setTestRunOpen] = React.useState(false);
  const [pendingImport, setPendingImport] =
    React.useState<ParsedSkillDraft | null>(null);

  const fileInputRef = React.useRef<HTMLInputElement>(null);
  const textareaRef = React.useRef<HTMLTextAreaElement>(null);

  React.useEffect(() => {
    if (!open) return;
    const init = buildInitialDraft(initialSkill);
    queueMicrotask(() => {
      setDraft(init);
      setBaselineSerialized(serializeDraft(init));
      setValidationErrors([]);
      setMdMode("write");
      setNewExample("");
      setPendingImport(null);
      setUnsavedDialogOpen(false);
    });
  }, [open, initialSkill]);

  const isDirty = serializeDraft(draft) !== baselineSerialized;

  const requestClose = () => {
    if (isDirty) {
      setUnsavedDialogOpen(true);
      return;
    }
    onClose();
  };

  const applyMarkdownInsertion = (prefix: string, placeholder: string) => {
    const el = textareaRef.current;
    if (!el) {
      setDraft((prev) => ({
        ...prev,
        instructions: prev.instructions
          ? `${prev.instructions}\n${prefix}${placeholder}`
          : `${prefix}${placeholder}`,
      }));
      return;
    }

    const start = el.selectionStart ?? draft.instructions.length;
    const end = el.selectionEnd ?? draft.instructions.length;
    const selected = draft.instructions.slice(start, end) || placeholder;
    const before = draft.instructions.slice(0, start);
    const after = draft.instructions.slice(end);
    const needsNewline =
      prefix !== "**" && before.length > 0 && !before.endsWith("\n");

    const inserted =
      prefix === "**"
        ? `**${selected}**`
        : `${needsNewline ? "\n" : ""}${prefix}${selected}`;

    const nextText = `${before}${inserted}${after}`;
    setDraft((prev) => ({ ...prev, instructions: nextText }));

    window.setTimeout(() => {
      el.focus();
      const cursor = before.length + inserted.length;
      el.setSelectionRange(cursor, cursor);
    }, 0);
  };

  const parsedTags = draft.tagsText
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 10);

  const handleSave = async () => {
    const payload: ParsedSkillDraft = {
      name: draft.name,
      description: draft.description,
      version: draft.version,
      tags: parsedTags,
      instructions: draft.instructions,
      styleParams: draft.styleParams,
      examplePrompts: draft.examplePrompts,
    };

    const errs = validateSkillDraft(payload);
    if (errs.length > 0) {
      setValidationErrors(errs);
      return;
    }

    setValidationErrors([]);
    setSaving(true);
    try {
      const saved = await savePersonalSkill({
        id: initialSkill?.id,
        createdAt: initialSkill?.createdAt,
        ...payload,
      });
      showToast(t.skills.editor.savedToast, "success");
      onSaved(saved);
      onClose();
    } catch {
      showToast(t.common.somethingWentWrong, "error");
    } finally {
      setSaving(false);
    }
  };

  const applyImportedDraft = (imported: ParsedSkillDraft) => {
    setDraft({
      name: imported.name,
      description: imported.description,
      version: imported.version,
      tagsText: imported.tags.join(", "),
      instructions: imported.instructions,
      styleParams: imported.styleParams,
      examplePrompts: imported.examplePrompts,
    });
    setValidationErrors([]);
    showToast(t.skills.editor.importedToast, "success");
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    try {
      const text = await file.text();
      const parsed = parseSkillMarkdown(text);
      if (!parsed.ok) {
        setValidationErrors(parsed.errors);
        return;
      }

      const hasExistingContent =
        Boolean(draft.name.trim()) ||
        Boolean(draft.description.trim()) ||
        Boolean(draft.instructions.trim());

      if (hasExistingContent) {
        setPendingImport(parsed.data);
      } else {
        applyImportedDraft(parsed.data);
      }
    } catch {
      setValidationErrors(["Could not read the selected SKILL.md file."]);
    }
  };

  const handleExportCurrent = () => {
    triggerSkillMarkdownDownload({
      name: draft.name || "Untitled Skill",
      description: draft.description,
      version: draft.version || "1.0.0",
      tags: parsedTags,
      instructions: draft.instructions,
      styleParams: draft.styleParams,
      examplePrompts: draft.examplePrompts,
    });
    showToast(t.skills.detail.exportedToast, "success");
  };

  const handleAddExample = () => {
    const trimmed = newExample.trim();
    if (!trimmed) return;
    if (draft.examplePrompts.length >= 10) return;
    setDraft((prev) => ({
      ...prev,
      examplePrompts: [...prev.examplePrompts, trimmed.slice(0, 160)],
    }));
    setNewExample("");
  };

  return (
    <>
      <Dialog
        open={open}
        onClose={requestClose}
        title={
          initialSkill
            ? t.skills.editor.editTitle
            : t.skills.editor.createTitle
        }
        description={t.skills.editor.subtitle}
        closeLabel={t.common.close}
        maxWidthClass="max-w-[780px]"
        footer={
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 w-full">
            <div className="flex items-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept=".md,.markdown,.txt,text/markdown,text/plain"
                onChange={(e) => void handleFileChange(e)}
                className="sr-only"
                aria-label={t.skills.editor.importMd}
              />
              <Button
                variant="secondary"
                size="sm"
                onClick={() => fileInputRef.current?.click()}
                icon={<Upload className="h-4 w-4" strokeWidth={1.75} />}
              >
                {t.skills.editor.importMd}
              </Button>
              <Button
                variant="tertiary"
                size="sm"
                onClick={handleExportCurrent}
                icon={<Download className="h-4 w-4" strokeWidth={1.75} />}
              >
                {t.skills.editor.exportMd}
              </Button>
            </div>

            <div className="flex flex-col-reverse sm:flex-row gap-2">
              <Button variant="secondary" onClick={requestClose}>
                {t.common.cancel}
              </Button>
              <Button
                variant="primary"
                loading={saving}
                onClick={() => void handleSave()}
              >
                {t.skills.editor.saveSkill}
              </Button>
            </div>
          </div>
        }
      >
        <div className="flex flex-col gap-5 pr-0.5">
          {validationErrors.length > 0 && (
            <div
              role="alert"
              className="rounded-[12px] border border-[var(--status-error)]/40 bg-[var(--status-error-bg)] p-3.5 flex flex-col gap-1.5 text-[13px] text-[var(--status-error)]"
            >
              {validationErrors.map((err, i) => (
                <div key={i} className="flex items-start gap-2">
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" strokeWidth={1.75} />
                  <span>{err}</span>
                </div>
              ))}
            </div>
          )}

          {/* Section 1 — Basic Information */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <div className="sm:col-span-2">
              <Input
                label={t.skills.editor.nameLabel}
                placeholder={t.skills.editor.namePlaceholder}
                value={draft.name}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, name: e.target.value }))
                }
                maxLength={120}
              />
            </div>
            <Input
              label={t.skills.editor.versionLabel}
              placeholder="1.0.0"
              value={draft.version}
              onChange={(e) =>
                setDraft((prev) => ({ ...prev, version: e.target.value }))
              }
              maxLength={32}
            />
          </div>

          <Input
            label={t.skills.editor.descLabel}
            placeholder={t.skills.editor.descPlaceholder}
            value={draft.description}
            onChange={(e) =>
              setDraft((prev) => ({ ...prev, description: e.target.value }))
            }
            maxLength={500}
          />

          <Input
            label={t.skills.editor.tagsLabel}
            helperText={t.skills.editor.tagsHelper}
            value={draft.tagsText}
            onChange={(e) =>
              setDraft((prev) => ({ ...prev, tagsText: e.target.value }))
            }
            placeholder="explainer, clean, bengali"
          />

          {/* Section 2 — Markdown Instructions with toolbar & preview */}
          <div className="flex flex-col gap-2">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <label
                htmlFor="skill-instructions-textarea"
                className="text-[14px] font-semibold text-[var(--text-primary)]"
              >
                {t.skills.editor.instructionsLabel}
              </label>
              <SegmentedControl
                ariaLabel={t.skills.editor.instructionsLabel}
                value={mdMode}
                onChange={setMdMode}
                options={[
                  { value: "write", label: t.skills.editor.writeTab },
                  { value: "preview", label: t.skills.editor.previewTab },
                ]}
              />
            </div>

            {mdMode === "write" ? (
              <div className="flex flex-col gap-2">
                <div className="flex flex-wrap items-center gap-1 p-1 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-raised)]">
                  <button
                    type="button"
                    onClick={() => applyMarkdownInsertion("## ", "Section Heading")}
                    aria-label="Heading 2"
                    className="focus-ring min-h-[38px] min-w-[38px] px-2.5 rounded-[8px] inline-flex items-center justify-center text-[13px] font-medium hover:bg-[var(--bg-surface)]"
                  >
                    <Heading2 className="h-4 w-4" strokeWidth={1.75} />
                  </button>
                  <button
                    type="button"
                    onClick={() => applyMarkdownInsertion("### ", "Subheading")}
                    aria-label="Heading 3"
                    className="focus-ring min-h-[38px] min-w-[38px] px-2.5 rounded-[8px] inline-flex items-center justify-center text-[13px] font-medium hover:bg-[var(--bg-surface)]"
                  >
                    <Heading3 className="h-4 w-4" strokeWidth={1.75} />
                  </button>
                  <button
                    type="button"
                    onClick={() => applyMarkdownInsertion("**", "bold emphasis")}
                    aria-label="Bold"
                    className="focus-ring min-h-[38px] min-w-[38px] px-2.5 rounded-[8px] inline-flex items-center justify-center text-[13px] font-medium hover:bg-[var(--bg-surface)]"
                  >
                    <Bold className="h-4 w-4" strokeWidth={1.75} />
                  </button>
                  <button
                    type="button"
                    onClick={() => applyMarkdownInsertion("- ", "Motion rule")}
                    aria-label="Bullet list"
                    className="focus-ring min-h-[38px] min-w-[38px] px-2.5 rounded-[8px] inline-flex items-center justify-center text-[13px] font-medium hover:bg-[var(--bg-surface)]"
                  >
                    <List className="h-4 w-4" strokeWidth={1.75} />
                  </button>
                  <button
                    type="button"
                    onClick={() => applyMarkdownInsertion("1. ", "Ordered step")}
                    aria-label="Numbered list"
                    className="focus-ring min-h-[38px] min-w-[38px] px-2.5 rounded-[8px] inline-flex items-center justify-center text-[13px] font-medium hover:bg-[var(--bg-surface)]"
                  >
                    <ListOrdered className="h-4 w-4" strokeWidth={1.75} />
                  </button>
                </div>

                <textarea
                  ref={textareaRef}
                  id="skill-instructions-textarea"
                  value={draft.instructions}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      instructions: e.target.value,
                    }))
                  }
                  placeholder={t.skills.editor.instructionsPlaceholder}
                  rows={7}
                  className="w-full min-h-[168px] px-3.5 py-3 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[14px] leading-[1.65] bn-safe focus:outline-none focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent)]/25"
                />
              </div>
            ) : (
              <div className="min-h-[168px] rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-raised)] p-4">
                {draft.instructions.trim() ? (
                  <SafeMarkdown content={draft.instructions} />
                ) : (
                  <p className="text-[13px] text-[var(--text-secondary)]">
                    {t.skills.editor.instructionsPlaceholder}
                  </p>
                )}
              </div>
            )}
          </div>

          {/* Section 3 — Structured Style Parameters */}
          <div className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-raised)] p-4 flex flex-col gap-4">
            <h3 className="text-[15px] font-semibold text-[var(--text-primary)]">
              {t.skills.editor.styleSection}
            </h3>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {(
                [
                  ["backgroundColor", t.skills.editor.backgroundColor],
                  ["primaryColor", t.skills.editor.primaryColor],
                  ["secondaryColor", t.skills.editor.secondaryColor],
                  ["accentColor", t.skills.editor.accentColor],
                ] as const
              ).map(([field, label]) => (
                <div key={field} className="flex flex-col gap-1.5">
                  <label className="text-[12px] font-medium text-[var(--text-secondary)]">
                    {label}
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      aria-label={label}
                      value={draft.styleParams[field]}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          styleParams: {
                            ...prev.styleParams,
                            [field]: e.target.value.toUpperCase(),
                          },
                        }))
                      }
                      className="w-10 h-10 rounded-[8px] border border-[var(--border-subtle)] bg-transparent cursor-pointer shrink-0"
                    />
                    <input
                      type="text"
                      aria-label={`${label} hex`}
                      value={draft.styleParams[field]}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          styleParams: {
                            ...prev.styleParams,
                            [field]: e.target.value,
                          },
                        }))
                      }
                      maxLength={7}
                      className="w-full min-w-0 min-h-[40px] px-2.5 rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[13px] font-mono"
                    />
                  </div>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Input
                label={t.skills.editor.englishFont}
                value={draft.styleParams.englishFont}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    styleParams: {
                      ...prev.styleParams,
                      englishFont: e.target.value,
                    },
                  }))
                }
              />
              <Input
                label={t.skills.editor.bengaliFont}
                value={draft.styleParams.bengaliFont}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    styleParams: {
                      ...prev.styleParams,
                      bengaliFont: e.target.value,
                    },
                  }))
                }
              />
              <Input
                label={t.skills.editor.headingFont}
                value={draft.styleParams.headingFont}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    styleParams: {
                      ...prev.styleParams,
                      headingFont: e.target.value,
                    },
                  }))
                }
              />
              <Input
                label={t.skills.editor.captionFont}
                value={draft.styleParams.captionFont}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    styleParams: {
                      ...prev.styleParams,
                      captionFont: e.target.value,
                    },
                  }))
                }
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="skill-pacing-select"
                  className="text-[13px] font-semibold"
                >
                  {t.skills.editor.pacing}
                </label>
                <select
                  id="skill-pacing-select"
                  value={draft.styleParams.pacing}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      styleParams: {
                        ...prev.styleParams,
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

              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="skill-caption-select"
                  className="text-[13px] font-semibold"
                >
                  {t.skills.editor.captionStyle}
                </label>
                <select
                  id="skill-caption-select"
                  value={draft.styleParams.captionStyle}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      styleParams: {
                        ...prev.styleParams,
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

              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="skill-transitions-select"
                  className="text-[13px] font-semibold"
                >
                  {t.skills.editor.transitions}
                </label>
                <select
                  id="skill-transitions-select"
                  value={draft.styleParams.transitions}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      styleParams: {
                        ...prev.styleParams,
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

          {/* Section 4 — Example Prompts */}
          <div className="flex flex-col gap-2.5">
            <label
              htmlFor="skill-example-input"
              className="text-[14px] font-semibold text-[var(--text-primary)]"
            >
              {t.skills.editor.examplePromptsLabel}
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                id="skill-example-input"
                type="text"
                value={newExample}
                onChange={(e) => setNewExample(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handleAddExample();
                  }
                }}
                placeholder="60s explainer about saving time with templates..."
                className="flex-1 min-h-[44px] px-3.5 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[14px]"
              />
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={handleAddExample}
                disabled={!newExample.trim() || draft.examplePrompts.length >= 10}
                icon={<Plus className="h-4 w-4" strokeWidth={1.75} />}
              >
                {t.skills.editor.addExample}
              </Button>
            </div>
            {draft.examplePrompts.length > 0 && (
              <ul className="flex flex-col gap-1.5">
                {draft.examplePrompts.map((ex, idx) => (
                  <li
                    key={idx}
                    className="flex items-center justify-between gap-2 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-raised)] pl-3.5 pr-1.5 py-1.5 text-[13px]"
                  >
                    <span className="truncate bn-safe">{ex}</span>
                    <button
                      type="button"
                      onClick={() =>
                        setDraft((prev) => ({
                          ...prev,
                          examplePrompts: prev.examplePrompts.filter(
                            (_, i) => i !== idx
                          ),
                        }))
                      }
                      aria-label={t.common.remove}
                      className="focus-ring min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-[8px] text-[var(--text-secondary)] hover:text-[var(--status-error)]"
                    >
                      <Trash2 className="h-4 w-4" strokeWidth={1.75} />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Section 5 — Live 8s Skill Test Run */}
          <div className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-raised)] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-col gap-0.5">
              <span className="text-[14px] font-semibold text-[var(--text-primary)]">
                {t.skills.editor.testRunLabel}
              </span>
              <span className="text-[13px] text-[var(--text-secondary)]">
                {t.skills.editor.testRunDisabledNote}
              </span>
            </div>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setTestRunOpen(true)}
              icon={<Play className="h-4 w-4" strokeWidth={1.75} />}
              className="shrink-0"
            >
              {t.skills.editor.testRunLabel}
            </Button>
          </div>
        </div>
      </Dialog>

      {/* Unsaved changes confirmation */}
      <Dialog
        open={unsavedDialogOpen}
        onClose={() => setUnsavedDialogOpen(false)}
        title={t.skills.editor.unsavedTitle}
        description={t.skills.editor.unsavedDesc}
        closeLabel={t.common.close}
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => setUnsavedDialogOpen(false)}
            >
              {t.skills.editor.continueEditing}
            </Button>
            <Button
              variant="destructive"
              onClick={() => {
                setUnsavedDialogOpen(false);
                onClose();
              }}
            >
              {t.skills.editor.discardChanges}
            </Button>
          </>
        }
      />

      {/* Import overwrite confirmation */}
      <Dialog
        open={Boolean(pendingImport)}
        onClose={() => setPendingImport(null)}
        title={t.skills.editor.importConfirmTitle}
        description={t.skills.editor.importConfirmDesc}
        closeLabel={t.common.close}
        footer={
          <>
            <Button variant="secondary" onClick={() => setPendingImport(null)}>
              {t.common.cancel}
            </Button>
            <Button
              variant="primary"
              onClick={() => {
                if (pendingImport) {
                  applyImportedDraft(pendingImport);
                }
                setPendingImport(null);
              }}
            >
              {t.common.confirm}
            </Button>
          </>
        }
      />

      <SkillTestRunModal
        open={testRunOpen}
        skillName={draft.name || "Untitled Skill"}
        skillDescription={draft.description}
        styleParams={draft.styleParams}
        examplePrompts={draft.examplePrompts}
        onClose={() => setTestRunOpen(false)}
      />
    </>
  );
}
