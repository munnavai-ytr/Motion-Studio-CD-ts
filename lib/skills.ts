export type SkillPacing = "slow" | "balanced" | "fast";
export type SkillCaptionStyle =
  | "minimal"
  | "bold"
  | "highlighted_keywords"
  | "custom";
export type SkillTransitions = "smooth" | "dynamic" | "minimal" | "custom";

export interface SkillStyleParams {
  primaryColor: string;
  secondaryColor: string;
  backgroundColor: string;
  accentColor: string;
  englishFont: string;
  bengaliFont: string;
  headingFont: string;
  captionFont: string;
  pacing: SkillPacing;
  captionStyle: SkillCaptionStyle;
  transitions: SkillTransitions;
}

export interface SkillData {
  id: string;
  name: string;
  description: string;
  version: string;
  tags: string[];
  instructions: string;
  styleParams: SkillStyleParams;
  examplePrompts: string[];
  source: "official" | "personal";
  status?: "draft" | "published" | "unpublished";
  createdAt?: number;
  updatedAt?: number;
}

export interface SkillSnapshot {
  skillId: string;
  source: "official" | "personal";
  name: string;
  version: string;
  description: string;
  instructions: string;
  styleParams: SkillStyleParams;
  capturedAt: number;
}

export const DEFAULT_STYLE_PARAMS: SkillStyleParams = {
  primaryColor: "#F2F4EF",
  secondaryColor: "#A0A99F",
  backgroundColor: "#111412",
  accentColor: "#B8E36B",
  englishFont: "Inter",
  bengaliFont: "Noto Sans Bengali",
  headingFont: "Inter",
  captionFont: "Inter",
  pacing: "balanced",
  captionStyle: "bold",
  transitions: "smooth",
};

const HEX_COLOR_RE = /^#[0-9A-Fa-f]{6}$/;
const SEMVER_RE = /^\d+\.\d+\.\d+(?:-[a-zA-Z0-9.-]+)?$/;

const UNSAFE_PATTERNS: { pattern: RegExp; reason: string }[] = [
  {
    pattern: /<\s*script\b/i,
    reason: "Script tags (<script>) are not allowed. A Skill is creative data only.",
  },
  {
    pattern: /<\s*\/?\s*(iframe|object|embed|svg|style|link|meta|img|a|form|input|button)\b/i,
    reason: "HTML elements are not allowed in Skills. Use plain Markdown only.",
  },
  {
    pattern: /<[a-zA-Z][a-zA-Z0-9-]*(?:\s+[^>]*)?>/,
    reason: "Inline HTML tags are not allowed in Skills. Use code-free Markdown.",
  },
  {
    pattern: /(?:javascript|vbscript|data\s*:\s*text\/html)\s*:/i,
    reason: "Executable URI schemes (javascript:, vbscript:, data:text/html) are not allowed.",
  },
  {
    pattern: /\bon(?:click|load|error|mouseover|focus|blur|submit|change|input|keydown)\s*=/i,
    reason: "Event handler attributes are not allowed.",
  },
  {
    pattern: /```/,
    reason: "Code blocks (```) are not allowed. Skills use code-free Markdown instructions.",
  },
  {
    pattern: /\b(?:eval|Function)\s*\(|document\.cookie|window\.location/i,
    reason: "Executable script patterns are not allowed inside Skills.",
  },
];

export function detectUnsafeSkillContent(text: string): string | null {
  for (const rule of UNSAFE_PATTERNS) {
    if (rule.pattern.test(text)) {
      return rule.reason;
    }
  }
  return null;
}

function yamlQuote(val: string): string {
  const cleaned = val.replace(/\r?\n/g, " ").trim();
  const escaped = cleaned.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
  return `"${escaped}"`;
}

function unquoteYaml(val: string): string {
  const trimmed = val.trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    const inner = trimmed.slice(1, -1);
    if (trimmed.startsWith('"')) {
      return inner.replace(/\\"/g, '"').replace(/\\\\/g, "\\");
    }
    return inner.replace(/''/g, "'");
  }
  return trimmed;
}

export function normalizeStyleParams(
  input?: Partial<SkillStyleParams> | Record<string, unknown>
): SkillStyleParams {
  const raw = (input || {}) as Record<string, unknown>;
  const str = (key: keyof SkillStyleParams, fallback: string) => {
    const val = raw[key];
    return typeof val === "string" && val.trim() ? val.trim().slice(0, 64) : fallback;
  };
  const color = (key: keyof SkillStyleParams, fallback: string) => {
    const val = raw[key];
    return typeof val === "string" && HEX_COLOR_RE.test(val.trim())
      ? val.trim()
      : fallback;
  };

  const pacing =
    raw.pacing === "slow" || raw.pacing === "balanced" || raw.pacing === "fast"
      ? raw.pacing
      : DEFAULT_STYLE_PARAMS.pacing;

  const captionStyle =
    raw.captionStyle === "minimal" ||
    raw.captionStyle === "bold" ||
    raw.captionStyle === "highlighted_keywords" ||
    raw.captionStyle === "custom"
      ? raw.captionStyle
      : DEFAULT_STYLE_PARAMS.captionStyle;

  const transitions =
    raw.transitions === "smooth" ||
    raw.transitions === "dynamic" ||
    raw.transitions === "minimal" ||
    raw.transitions === "custom"
      ? raw.transitions
      : DEFAULT_STYLE_PARAMS.transitions;

  return {
    primaryColor: color("primaryColor", DEFAULT_STYLE_PARAMS.primaryColor),
    secondaryColor: color("secondaryColor", DEFAULT_STYLE_PARAMS.secondaryColor),
    backgroundColor: color("backgroundColor", DEFAULT_STYLE_PARAMS.backgroundColor),
    accentColor: color("accentColor", DEFAULT_STYLE_PARAMS.accentColor),
    englishFont: str("englishFont", DEFAULT_STYLE_PARAMS.englishFont),
    bengaliFont: str("bengaliFont", DEFAULT_STYLE_PARAMS.bengaliFont),
    headingFont: str("headingFont", DEFAULT_STYLE_PARAMS.headingFont),
    captionFont: str("captionFont", DEFAULT_STYLE_PARAMS.captionFont),
    pacing,
    captionStyle,
    transitions,
  };
}

export function exportSkillToMarkdown(
  skill: Pick<
    SkillData,
    "name" | "description" | "version" | "tags" | "instructions" | "styleParams" | "examplePrompts"
  >
): string {
  const style = normalizeStyleParams(skill.styleParams);
  const safeTags = (skill.tags || [])
    .map((t) => t.trim())
    .filter(Boolean)
    .slice(0, 10)
    .map(yamlQuote)
    .join(", ");

  const lines: string[] = [
    "---",
    `name: ${yamlQuote(skill.name)}`,
    `description: ${yamlQuote(skill.description)}`,
    `version: ${yamlQuote(skill.version || "1.0.0")}`,
    `tags: [${safeTags}]`,
    "style:",
    `  primaryColor: ${yamlQuote(style.primaryColor)}`,
    `  secondaryColor: ${yamlQuote(style.secondaryColor)}`,
    `  backgroundColor: ${yamlQuote(style.backgroundColor)}`,
    `  accentColor: ${yamlQuote(style.accentColor)}`,
    `  englishFont: ${yamlQuote(style.englishFont)}`,
    `  bengaliFont: ${yamlQuote(style.bengaliFont)}`,
    `  headingFont: ${yamlQuote(style.headingFont)}`,
    `  captionFont: ${yamlQuote(style.captionFont)}`,
    `  pacing: ${yamlQuote(style.pacing)}`,
    `  captionStyle: ${yamlQuote(style.captionStyle)}`,
    `  transitions: ${yamlQuote(style.transitions)}`,
    "---",
    "",
    "## Instructions",
    skill.instructions.trim(),
  ];

  const examples = (skill.examplePrompts || []).map((p) => p.trim()).filter(Boolean).slice(0, 10);
  if (examples.length > 0) {
    lines.push("", "## Example Prompts");
    for (const ex of examples) {
      lines.push(`- ${ex.replace(/\r?\n/g, " ")}`);
    }
  }

  lines.push("");
  return lines.join("\n");
}

export interface ParsedSkillDraft {
  name: string;
  description: string;
  version: string;
  tags: string[];
  instructions: string;
  styleParams: SkillStyleParams;
  examplePrompts: string[];
}

export function validateSkillDraft(draft: ParsedSkillDraft): string[] {
  const errors: string[] = [];

  if (!draft.name.trim()) {
    errors.push("Skill name is required.");
  } else if (draft.name.trim().length > 120) {
    errors.push("Skill name must be 120 characters or fewer.");
  }

  if (!draft.description.trim()) {
    errors.push("Description is required.");
  } else if (draft.description.trim().length > 500) {
    errors.push("Description must be 500 characters or fewer.");
  }

  if (!draft.version.trim() || !SEMVER_RE.test(draft.version.trim())) {
    errors.push("Version must follow semantic versioning (for example, 1.0.0).");
  }

  if (!draft.instructions.trim()) {
    errors.push("Markdown instructions are required.");
  } else if (draft.instructions.length > 20000) {
    errors.push("Instructions must be 20,000 characters or fewer.");
  }

  if (draft.tags.length > 10) {
    errors.push("A maximum of 10 tags is allowed.");
  }

  if (draft.examplePrompts.length > 10) {
    errors.push("A maximum of 10 example prompts is allowed.");
  }

  const combinedText = [
    draft.name,
    draft.description,
    draft.instructions,
    ...draft.tags,
    ...draft.examplePrompts,
  ].join("\n");

  const unsafeReason = detectUnsafeSkillContent(combinedText);
  if (unsafeReason) {
    errors.push(unsafeReason);
  }

  return errors;
}

export type ParseSkillResult =
  | { ok: true; data: ParsedSkillDraft }
  | { ok: false; errors: string[] };

export function parseSkillMarkdown(rawText: string): ParseSkillResult {
  if (!rawText || !rawText.trim()) {
    return { ok: false, errors: ["The imported SKILL.md file is empty."] };
  }
  if (rawText.length > 60000) {
    return { ok: false, errors: ["SKILL.md exceeds the 60,000 character limit."] };
  }

  const unsafeTop = detectUnsafeSkillContent(rawText);
  if (unsafeTop) {
    return { ok: false, errors: [`Import rejected: ${unsafeTop}`] };
  }

  const normalized = rawText.replace(/\r\n/g, "\n");
  const fmMatch = normalized.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  if (!fmMatch) {
    return {
      ok: false,
      errors: [
        "Missing YAML header block. SKILL.md must start with '---', metadata fields (name, description, version, tags), and a closing '---'.",
      ],
    };
  }

  const frontmatterRaw = fmMatch[1];
  const bodyRaw = fmMatch[2].trim();

  const meta: Record<string, string> = {};
  const styleRaw: Record<string, string> = {};
  const tagsList: string[] = [];
  let currentSection: "root" | "style" | "tags" = "root";

  for (const line of frontmatterRaw.split("\n")) {
    if (!line.trim()) continue;

    if (currentSection === "style" && /^\s{2,}/.test(line)) {
      const idx = line.indexOf(":");
      if (idx > -1) {
        const key = line.slice(0, idx).trim();
        const val = unquoteYaml(line.slice(idx + 1));
        styleRaw[key] = val;
      }
      continue;
    }

    if (currentSection === "tags" && /^\s*-\s+/.test(line)) {
      const tagVal = unquoteYaml(line.replace(/^\s*-\s+/, ""));
      if (tagVal) tagsList.push(tagVal);
      continue;
    }

    currentSection = "root";
    const colonIdx = line.indexOf(":");
    if (colonIdx === -1) continue;

    const key = line.slice(0, colonIdx).trim();
    const rest = line.slice(colonIdx + 1).trim();

    if (key === "style" && !rest) {
      currentSection = "style";
      continue;
    }

    if (key === "tags") {
      if (!rest) {
        currentSection = "tags";
      } else if (rest.startsWith("[") && rest.endsWith("]")) {
        const inner = rest.slice(1, -1).trim();
        if (inner) {
          for (const part of inner.split(",")) {
            const clean = unquoteYaml(part);
            if (clean) tagsList.push(clean);
          }
        }
      } else {
        for (const part of rest.split(",")) {
          const clean = unquoteYaml(part);
          if (clean) tagsList.push(clean);
        }
      }
      continue;
    }

    meta[key] = unquoteYaml(rest);
  }

  // Split body into Instructions and optional Example Prompts
  let instructions = bodyRaw;
  const examplePrompts: string[] = [];

  const exampleHeaderMatch = bodyRaw.match(/\n##\s+Example Prompts\s*\n([\s\S]*)$/i);
  if (exampleHeaderMatch && exampleHeaderMatch.index !== undefined) {
    instructions = bodyRaw.slice(0, exampleHeaderMatch.index).trim();
    const examplesBlock = exampleHeaderMatch[1];
    for (const line of examplesBlock.split("\n")) {
      const trimmed = line.trim();
      if (trimmed.startsWith("- ") || trimmed.startsWith("* ")) {
        const promptText = trimmed.slice(2).trim();
        if (promptText) examplePrompts.push(promptText);
      }
    }
  }

  instructions = instructions.replace(/^##\s+Instructions\s*\n+/i, "").trim();

  // Validate color values explicitly if supplied in styleRaw
  const errors: string[] = [];
  for (const cKey of [
    "primaryColor",
    "secondaryColor",
    "backgroundColor",
    "accentColor",
  ]) {
    if (styleRaw[cKey] && !HEX_COLOR_RE.test(styleRaw[cKey])) {
      errors.push(`Style field '${cKey}' must be a 6-digit hex color like #B8E36B.`);
    }
  }

  const draft: ParsedSkillDraft = {
    name: meta.name || "",
    description: meta.description || "",
    version: meta.version || "1.0.0",
    tags: tagsList.slice(0, 10),
    instructions,
    styleParams: normalizeStyleParams(styleRaw),
    examplePrompts: examplePrompts.slice(0, 10),
  };

  errors.push(...validateSkillDraft(draft));

  if (errors.length > 0) {
    return { ok: false, errors };
  }

  return { ok: true, data: draft };
}

export function bumpSemver(
  version: string,
  mode: "patch" | "minor" = "patch"
): string {
  const match = version.trim().match(/^(\d+)\.(\d+)\.(\d+)/);
  if (!match) return "1.0.1";
  const major = Number(match[1]);
  const minor = Number(match[2]);
  const patch = Number(match[3]);
  if (mode === "minor") {
    return `${major}.${minor + 1}.0`;
  }
  return `${major}.${minor}.${patch + 1}`;
}

export function createSkillSnapshot(skill: SkillData): SkillSnapshot {
  return {
    skillId: skill.id,
    source: skill.source,
    name: skill.name,
    version: skill.version,
    description: skill.description,
    instructions: skill.instructions,
    styleParams: normalizeStyleParams(skill.styleParams),
    capturedAt: Date.now(),
  };
}

export function validateScenePlanJson(
  rawJson: string
): { ok: true; data: Record<string, unknown> } | { ok: false; error: string } {
  const trimmed = rawJson.trim();
  if (!trimmed) {
    return { ok: false, error: "Scene Plan JSON is required." };
  }
  const unsafe = detectUnsafeSkillContent(trimmed);
  if (unsafe) {
    return { ok: false, error: `Scene Plan rejected: ${unsafe}` };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    return { ok: false, error: "Invalid JSON syntax in Scene Plan." };
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return { ok: false, error: "Scene Plan must be a JSON object." };
  }
  const obj = parsed as Record<string, unknown>;
  const keys = Object.keys(obj);
  if (keys.length === 0) {
    return { ok: false, error: "Scene Plan cannot be an empty object." };
  }
  if (keys.length > 50) {
    return { ok: false, error: "Scene Plan exceeds 50 top-level properties." };
  }
  if ("scenes" in obj && !Array.isArray(obj.scenes)) {
    return { ok: false, error: "If present, 'scenes' in Scene Plan must be an array." };
  }
  return { ok: true, data: obj };
}
