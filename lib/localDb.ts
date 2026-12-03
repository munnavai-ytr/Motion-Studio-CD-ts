"use client";

import type { SkillData, SkillSnapshot } from "./skills";
import { normalizeStyleParams } from "./skills";
import type {
  ReferenceStyleAnalysis,
  ScenePlanV1,
  VoiceTranscriptResult,
} from "./scenePlan";

const DB_NAME = "motion-studio-workspace";
const DB_VERSION = 2;
const STORE_SKILLS = "personal_skills";
const STORE_PROJECTS = "projects";
const STORE_MEDIA_BLOBS = "media_blobs";
const COMPOSER_DRAFT_KEY = "motion-studio-composer-draft-v1";

export interface StoredMediaBlobRecord {
  id: string;
  mimeType: string;
  sizeBytes: number;
  blob: Blob;
  createdAt: number;
}

export interface ProjectVersionRecord {
  id: string;
  versionNumber: number;
  createdAt: number;
  promptNote?: string;
  summary: string;
  scenePlan: ScenePlanV1;
  videoBlobId?: string;
  videoMimeType?: string;
  videoExt?: "mp4" | "webm";
  videoSizeBytes?: number;
  codecUsed?: string;
  fallbackNote?: string;
  usedKeyLabel?: string;
  usedModelId?: string;
  repairedOnBuild?: boolean;
}

export interface LocalProjectRecord {
  id: string;
  name: string;
  templateId?: string;
  templateTitle?: string;
  skillSnapshot: SkillSnapshot;
  describe: string;
  script: string;
  aspectRatio: "9:16" | "1:1" | "16:9" | "4:5";
  durationSeconds: number;
  resolution: "720p" | "1080p";
  fps: 24 | 30 | 60;
  captionsEnabled: boolean;
  soundEffectsEnabled: boolean;
  preferredModelId?: string;
  referenceVideoSummary?: {
    fileName: string;
    durationSeconds: number;
    styleAnalysis: ReferenceStyleAnalysis;
    priority: "reference" | "skill";
  };
  voiceSummary?: {
    fileName: string;
    durationSeconds: number;
    transcript: VoiceTranscriptResult;
    voiceBlobId?: string;
  };
  scenePlan?: ScenePlanV1;
  versions?: ProjectVersionRecord[];
  activeVersionId?: string;
  usedKeyLabel?: string;
  usedModelId?: string;
  repairedOnBuild?: boolean;
  lastError?: string;
  createdAt: number;
  updatedAt: number;
  status: "draft" | "processing" | "planned" | "completed" | "failed";
}

export interface ComposerDraft {
  templateId?: string;
  skillId?: string;
  skillSource?: "official" | "personal";
  describe: string;
  script: string;
  aspectRatio: "9:16" | "1:1" | "16:9" | "4:5";
  durationSeconds: number;
  resolution: "720p" | "1080p";
  fps: 24 | 30 | 60;
  captionsEnabled: boolean;
  soundEffectsEnabled: boolean;
  updatedAt: number;
}

export function isQuotaExceededError(err: unknown): boolean {
  if (!err) return false;
  if (
    typeof DOMException !== "undefined" &&
    err instanceof DOMException &&
    (err.name === "QuotaExceededError" ||
      err.name === "NS_ERROR_DOM_QUOTA_REACHED" ||
      err.code === 22)
  ) {
    return true;
  }
  const msg = err instanceof Error ? err.message : String(err);
  return /quota|storage.*full|disk.*full/i.test(msg);
}

function openWorkspaceDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_SKILLS)) {
        db.createObjectStore(STORE_SKILLS, { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains(STORE_PROJECTS)) {
        db.createObjectStore(STORE_PROJECTS, { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains(STORE_MEDIA_BLOBS)) {
        db.createObjectStore(STORE_MEDIA_BLOBS, { keyPath: "id" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

// ---------------------------------------------------------------------------
// Local Media Blobs (Rendered Videos & Voice Recordings — IndexedDB)
// ---------------------------------------------------------------------------
export async function saveMediaBlob(
  blob: Blob,
  id?: string
): Promise<StoredMediaBlobRecord> {
  const db = await openWorkspaceDb();
  const blobId =
    id || `blob_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const record: StoredMediaBlobRecord = {
    id: blobId,
    mimeType: blob.type || "application/octet-stream",
    sizeBytes: blob.size,
    blob,
    createdAt: Date.now(),
  };

  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_MEDIA_BLOBS, "readwrite");
    tx.objectStore(STORE_MEDIA_BLOBS).put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });

  return record;
}

export async function getMediaBlob(id: string): Promise<Blob | null> {
  if (typeof window === "undefined" || !("indexedDB" in window) || !id) {
    return null;
  }
  const db = await openWorkspaceDb();
  const rec = await new Promise<StoredMediaBlobRecord | undefined>(
    (resolve, reject) => {
      const tx = db.transaction(STORE_MEDIA_BLOBS, "readonly");
      const req = tx.objectStore(STORE_MEDIA_BLOBS).get(id);
      req.onsuccess = () =>
        resolve(req.result as StoredMediaBlobRecord | undefined);
      req.onerror = () => reject(req.error);
    }
  );
  return rec?.blob ?? null;
}

export async function deleteMediaBlob(id: string): Promise<void> {
  if (typeof window === "undefined" || !("indexedDB" in window) || !id) {
    return;
  }
  const db = await openWorkspaceDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_MEDIA_BLOBS, "readwrite");
    tx.objectStore(STORE_MEDIA_BLOBS).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function getMediaBlobStats(): Promise<{
  count: number;
  totalBytes: number;
}> {
  if (typeof window === "undefined" || !("indexedDB" in window)) {
    return { count: 0, totalBytes: 0 };
  }
  const db = await openWorkspaceDb();
  const all = await new Promise<StoredMediaBlobRecord[]>((resolve, reject) => {
    const tx = db.transaction(STORE_MEDIA_BLOBS, "readonly");
    const req = tx.objectStore(STORE_MEDIA_BLOBS).getAll();
    req.onsuccess = () =>
      resolve((req.result || []) as StoredMediaBlobRecord[]);
    req.onerror = () => reject(req.error);
  });
  let totalBytes = 0;
  for (const item of all) {
    totalBytes += item.sizeBytes || item.blob?.size || 0;
  }
  return { count: all.length, totalBytes };
}

export async function clearAllMediaBlobs(): Promise<void> {
  if (typeof window === "undefined" || !("indexedDB" in window)) return;
  const db = await openWorkspaceDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_MEDIA_BLOBS, "readwrite");
    tx.objectStore(STORE_MEDIA_BLOBS).clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function wipeLocalWorkspaceData(): Promise<void> {
  if (typeof window === "undefined") return;
  clearComposerDraft();
  if (!("indexedDB" in window)) return;
  const db = await openWorkspaceDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(
      [STORE_SKILLS, STORE_PROJECTS, STORE_MEDIA_BLOBS],
      "readwrite"
    );
    tx.objectStore(STORE_SKILLS).clear();
    tx.objectStore(STORE_PROJECTS).clear();
    tx.objectStore(STORE_MEDIA_BLOBS).clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export interface PaginatedResult<T> {
  items: T[];
  totalCount: number;
  hasMore: boolean;
}

export async function listPersonalSkillsPage(opts?: {
  pageSize?: number;
  offset?: number;
  search?: string;
}): Promise<PaginatedResult<SkillData>> {
  if (typeof window === "undefined" || !("indexedDB" in window)) {
    return { items: [], totalCount: 0, hasMore: false };
  }
  const pageSize = opts?.pageSize ?? 6;
  const offset = opts?.offset ?? 0;
  const q = (opts?.search ?? "").trim().toLowerCase();

  const db = await openWorkspaceDb();
  const all = await new Promise<SkillData[]>((resolve, reject) => {
    const tx = db.transaction(STORE_SKILLS, "readonly");
    const req = tx.objectStore(STORE_SKILLS).getAll();
    req.onsuccess = () => resolve((req.result || []) as SkillData[]);
    req.onerror = () => reject(req.error);
  });

  const sorted = all
    .map((s) => ({
      ...s,
      source: "personal" as const,
      styleParams: normalizeStyleParams(s.styleParams),
    }))
    .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));

  const filtered = q
    ? sorted.filter(
        (s) =>
          s.name.toLowerCase().includes(q) ||
          s.description.toLowerCase().includes(q) ||
          s.tags.some((t) => t.toLowerCase().includes(q))
      )
    : sorted;

  const items = filtered.slice(offset, offset + pageSize);
  return {
    items,
    totalCount: filtered.length,
    hasMore: offset + items.length < filtered.length,
  };
}

export async function getPersonalSkillById(
  id: string
): Promise<SkillData | null> {
  if (typeof window === "undefined" || !("indexedDB" in window)) return null;
  const db = await openWorkspaceDb();
  const rec = await new Promise<SkillData | undefined>((resolve, reject) => {
    const tx = db.transaction(STORE_SKILLS, "readonly");
    const req = tx.objectStore(STORE_SKILLS).get(id);
    req.onsuccess = () => resolve(req.result as SkillData | undefined);
    req.onerror = () => reject(req.error);
  });
  return rec
    ? {
        ...rec,
        source: "personal",
        styleParams: normalizeStyleParams(rec.styleParams),
      }
    : null;
}

export async function savePersonalSkill(
  input: Omit<SkillData, "id" | "source" | "createdAt" | "updatedAt"> & {
    id?: string;
    createdAt?: number;
  }
): Promise<SkillData> {
  const db = await openWorkspaceDb();
  const now = Date.now();
  const id =
    input.id || `skill_${now}_${Math.random().toString(36).slice(2, 7)}`;

  const record: SkillData = {
    id,
    name: input.name.trim(),
    description: input.description.trim(),
    version: input.version.trim() || "1.0.0",
    tags: input.tags.slice(0, 10),
    instructions: input.instructions.trim(),
    styleParams: normalizeStyleParams(input.styleParams),
    examplePrompts: input.examplePrompts.slice(0, 10),
    source: "personal",
    createdAt: input.createdAt || now,
    updatedAt: now,
  };

  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_SKILLS, "readwrite");
    tx.objectStore(STORE_SKILLS).put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });

  return record;
}

export async function deletePersonalSkill(id: string): Promise<void> {
  const db = await openWorkspaceDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_SKILLS, "readwrite");
    tx.objectStore(STORE_SKILLS).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function duplicateOfficialToPersonal(
  official: SkillData
): Promise<SkillData> {
  return savePersonalSkill({
    name: `${official.name} (Copy)`.slice(0, 120),
    description: official.description,
    version: official.version || "1.0.0",
    tags: [...official.tags],
    instructions: official.instructions,
    styleParams: normalizeStyleParams(official.styleParams),
    examplePrompts: [...(official.examplePrompts || [])],
  });
}

// ---------------------------------------------------------------------------
// Local Projects (IndexedDB)
// ---------------------------------------------------------------------------
export async function listProjectsPage(opts?: {
  pageSize?: number;
  offset?: number;
  statusFilter?: "all" | "completed" | "draft" | "failed";
}): Promise<PaginatedResult<LocalProjectRecord>> {
  if (typeof window === "undefined" || !("indexedDB" in window)) {
    return { items: [], totalCount: 0, hasMore: false };
  }
  const pageSize = opts?.pageSize ?? 6;
  const offset = opts?.offset ?? 0;
  const statusFilter = opts?.statusFilter ?? "all";

  const db = await openWorkspaceDb();
  const all = await new Promise<LocalProjectRecord[]>((resolve, reject) => {
    const tx = db.transaction(STORE_PROJECTS, "readonly");
    const req = tx.objectStore(STORE_PROJECTS).getAll();
    req.onsuccess = () => resolve((req.result || []) as LocalProjectRecord[]);
    req.onerror = () => reject(req.error);
  });

  const sorted = all.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  const filtered =
    statusFilter === "all"
      ? sorted
      : statusFilter === "completed"
      ? sorted.filter((p) => p.status === "completed")
      : statusFilter === "failed"
      ? sorted.filter((p) => p.status === "failed")
      : sorted.filter(
          (p) =>
            p.status === "draft" ||
            p.status === "planned" ||
            p.status === "processing"
        );

  const items = filtered.slice(offset, offset + pageSize);
  return {
    items,
    totalCount: filtered.length,
    hasMore: offset + items.length < filtered.length,
  };
}

export async function getProjectById(
  id: string
): Promise<LocalProjectRecord | null> {
  if (typeof window === "undefined" || !("indexedDB" in window)) return null;
  const db = await openWorkspaceDb();
  const rec = await new Promise<LocalProjectRecord | undefined>(
    (resolve, reject) => {
      const tx = db.transaction(STORE_PROJECTS, "readonly");
      const req = tx.objectStore(STORE_PROJECTS).get(id);
      req.onsuccess = () =>
        resolve(req.result as LocalProjectRecord | undefined);
      req.onerror = () => reject(req.error);
    }
  );
  return rec || null;
}

export async function saveProjectRecord(
  input: Omit<LocalProjectRecord, "id" | "createdAt" | "updatedAt"> & {
    id?: string;
    createdAt?: number;
  }
): Promise<LocalProjectRecord> {
  const db = await openWorkspaceDb();
  const now = Date.now();
  const id =
    input.id || `proj_${now}_${Math.random().toString(36).slice(2, 7)}`;

  const record: LocalProjectRecord = {
    ...input,
    id,
    createdAt: input.createdAt || now,
    updatedAt: now,
  };

  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_PROJECTS, "readwrite");
    tx.objectStore(STORE_PROJECTS).put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });

  return record;
}

export async function renameProjectRecord(
  id: string,
  name: string
): Promise<LocalProjectRecord | null> {
  const existing = await getProjectById(id);
  if (!existing) return null;
  return saveProjectRecord({
    ...existing,
    name: name.trim() || existing.name,
  });
}

export async function restoreProjectVersionRecord(
  projectId: string,
  versionId: string
): Promise<LocalProjectRecord | null> {
  const existing = await getProjectById(projectId);
  if (!existing || !existing.versions) return null;
  const target = existing.versions.find((v) => v.id === versionId);
  if (!target) return null;

  return saveProjectRecord({
    ...existing,
    activeVersionId: target.id,
    scenePlan: target.scenePlan,
    usedKeyLabel: target.usedKeyLabel,
    usedModelId: target.usedModelId,
    repairedOnBuild: target.repairedOnBuild,
    status: "completed",
  });
}

export async function duplicateProjectRecord(
  id: string
): Promise<LocalProjectRecord | null> {
  const existing = await getProjectById(id);
  if (!existing) return null;

  const newVoiceBlobId = existing.voiceSummary?.voiceBlobId
    ? await (async () => {
        const vb = await getMediaBlob(existing.voiceSummary!.voiceBlobId!);
        if (!vb) return undefined;
        const saved = await saveMediaBlob(vb);
        return saved.id;
      })()
    : undefined;

  const clonedVersions: ProjectVersionRecord[] | undefined = existing.versions
    ? await Promise.all(
        existing.versions.map(async (ver) => {
          let clonedVideoBlobId: string | undefined;
          if (ver.videoBlobId) {
            const blob = await getMediaBlob(ver.videoBlobId);
            if (blob) {
              const saved = await saveMediaBlob(blob);
              clonedVideoBlobId = saved.id;
            }
          }
          return {
            ...ver,
            videoBlobId: clonedVideoBlobId,
          };
        })
      )
    : undefined;

  const newId = `proj_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const now = Date.now();
  return saveProjectRecord({
    ...existing,
    id: newId,
    createdAt: now,
    name: `${existing.name} (Copy)`.slice(0, 120),
    voiceSummary: existing.voiceSummary
      ? {
          ...existing.voiceSummary,
          voiceBlobId: newVoiceBlobId,
        }
      : undefined,
    versions: clonedVersions,
  });
}

export async function deleteProjectRecord(id: string): Promise<void> {
  const existing = await getProjectById(id).catch(() => null);
  const blobIdsToDelete: string[] = [];
  if (existing?.voiceSummary?.voiceBlobId) {
    blobIdsToDelete.push(existing.voiceSummary.voiceBlobId);
  }
  if (existing?.versions) {
    for (const v of existing.versions) {
      if (v.videoBlobId) blobIdsToDelete.push(v.videoBlobId);
    }
  }

  for (const bid of blobIdsToDelete) {
    await deleteMediaBlob(bid).catch(() => {});
  }

  const db = await openWorkspaceDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_PROJECTS, "readwrite");
    tx.objectStore(STORE_PROJECTS).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

// ---------------------------------------------------------------------------
// Composer Draft Auto-Save (Local)
// ---------------------------------------------------------------------------
export function saveComposerDraft(draft: ComposerDraft): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(COMPOSER_DRAFT_KEY, JSON.stringify(draft));
  } catch {
    // Ignore storage limits
  }
}

export function loadComposerDraft(): ComposerDraft | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(COMPOSER_DRAFT_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as ComposerDraft;
  } catch {
    return null;
  }
}

export function clearComposerDraft(): void {
  if (typeof window === "undefined") return;
  localStorage.removeItem(COMPOSER_DRAFT_KEY);
}

export async function getLocalStorageEstimate(): Promise<{
  usageBytes: number;
  quotaBytes: number;
} | null> {
  if (
    typeof navigator === "undefined" ||
    !navigator.storage ||
    typeof navigator.storage.estimate !== "function"
  ) {
    return null;
  }
  try {
    const est = await navigator.storage.estimate();
    if (typeof est.usage === "number") {
      return {
        usageBytes: est.usage,
        quotaBytes: typeof est.quota === "number" ? est.quota : 0,
      };
    }
    return null;
  } catch {
    return null;
  }
}
