import {
  doc,
  getDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  collection,
  query,
  where,
  limit,
  startAfter,
  getDocs,
  getCountFromServer,
  serverTimestamp,
  type QueryDocumentSnapshot,
  type DocumentData,
  type Timestamp,
} from "firebase/firestore";
import type { User } from "firebase/auth";
import { db, handleFirestoreError, OperationType } from "./firebase";
import type { LanguageCode, ThemeMode } from "./i18n/types";
import {
  normalizeStyleParams,
  type SkillData,
  type SkillStyleParams,
} from "./skills";

export const FEED_PAGE_SIZE = 6;

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  photoURL?: string;
  preferredLanguage: LanguageCode;
  preferredTheme: ThemeMode;
  onboardingCompleted: boolean;
  createdAt?: Timestamp | unknown;
  updatedAt?: Timestamp | unknown;
}

export type TemplateCategory =
  | "Explainer"
  | "Product"
  | "Quotes"
  | "Social"
  | "Documentary";

export type TemplateAspectRatio = "9:16" | "1:1" | "16:9" | "4:5";

export interface TemplateDoc {
  id: string;
  title: string;
  description: string;
  category: TemplateCategory;
  tags: string[];
  officialSkillId: string;
  officialSkillName: string;
  aspectRatio: TemplateAspectRatio;
  scenePlan: Record<string, unknown>;
  posterColor?: string;
  posterDataUrl?: string;
  status: "draft" | "published" | "unpublished";
  trendingScore?: number;
  featuredOrder?: number;
  createdBy: string;
  createdAt?: Timestamp | unknown;
  updatedAt?: Timestamp | unknown;
}

export interface OfficialSkillDoc {
  id: string;
  name: string;
  description: string;
  instructions: string;
  tags: string[];
  version: string;
  status: "draft" | "published" | "unpublished";
  styleParams?: SkillStyleParams;
  examplePrompts?: string[];
  createdBy: string;
  createdAt?: Timestamp | unknown;
  updatedAt?: Timestamp | unknown;
}

export interface ReportDoc {
  id: string;
  reporterUid: string;
  targetType: "template" | "officialSkill";
  targetId: string;
  reason: "inappropriate" | "copyright" | "broken" | "spam" | "other";
  details: string;
  status: "open" | "reviewing" | "resolved" | "dismissed";
  createdAt?: Timestamp | unknown;
  updatedAt?: Timestamp | unknown;
}

export interface CursorPage<T> {
  items: T[];
  nextCursor: QueryDocumentSnapshot<DocumentData> | null;
  hasMore: boolean;
}

function clampString(val: string, maxLen: number): string {
  return val.trim().slice(0, maxLen);
}

export function officialSkillDocToSkillData(docData: OfficialSkillDoc): SkillData {
  return {
    id: docData.id,
    name: docData.name,
    description: docData.description,
    version: docData.version,
    tags: docData.tags || [],
    instructions: docData.instructions,
    styleParams: normalizeStyleParams(docData.styleParams),
    examplePrompts: docData.examplePrompts || [],
    source: "official",
    status: docData.status,
  };
}

// ---------------------------------------------------------------------------
// In-Memory Page Cache (Zero realtime listeners on public feeds)
// ---------------------------------------------------------------------------
interface FeedCacheState {
  templatesLoaded: boolean;
  templates: TemplateDoc[];
  templatesCursor: QueryDocumentSnapshot<DocumentData> | null;
  templatesHasMore: boolean;
  skillsLoaded: boolean;
  officialSkills: SkillData[];
  skillsCursor: QueryDocumentSnapshot<DocumentData> | null;
  skillsHasMore: boolean;
  savedIdsUid: string | null;
  savedTemplateIds: string[];
  templateById: Map<string, TemplateDoc>;
  skillById: Map<string, SkillData>;
}

const feedCache: FeedCacheState = {
  templatesLoaded: false,
  templates: [],
  templatesCursor: null,
  templatesHasMore: false,
  skillsLoaded: false,
  officialSkills: [],
  skillsCursor: null,
  skillsHasMore: false,
  savedIdsUid: null,
  savedTemplateIds: [],
  templateById: new Map(),
  skillById: new Map(),
};

export function invalidateFeedCaches(): void {
  feedCache.templatesLoaded = false;
  feedCache.templates = [];
  feedCache.templatesCursor = null;
  feedCache.templatesHasMore = false;
  feedCache.skillsLoaded = false;
  feedCache.officialSkills = [];
  feedCache.skillsCursor = null;
  feedCache.skillsHasMore = false;
  feedCache.templateById.clear();
  feedCache.skillById.clear();
}

export function getCachedTemplatesState() {
  return {
    loaded: feedCache.templatesLoaded,
    items: feedCache.templates,
    hasMore: feedCache.templatesHasMore,
  };
}

export function getCachedOfficialSkillsState() {
  return {
    loaded: feedCache.skillsLoaded,
    items: feedCache.officialSkills,
    hasMore: feedCache.skillsHasMore,
  };
}

// ---------------------------------------------------------------------------
// User Profile & Admin Check
// ---------------------------------------------------------------------------
export async function ensureUserProfile(
  user: User,
  defaults?: { language?: LanguageCode; theme?: ThemeMode }
): Promise<UserProfile> {
  const path = `users/${user.uid}`;
  const ref = doc(db, "users", user.uid);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      return snap.data() as UserProfile;
    }

    const displayName = clampString(
      user.displayName || user.email?.split("@")[0] || "Creator",
      100
    );
    const email = clampString(user.email || "", 254);
    const photoURL = user.photoURL
      ? clampString(user.photoURL, 500)
      : undefined;

    const payload: Record<string, unknown> = {
      uid: user.uid,
      displayName,
      email,
      preferredLanguage: defaults?.language ?? "en",
      preferredTheme: defaults?.theme ?? "system",
      onboardingCompleted: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (photoURL) {
      payload.photoURL = photoURL;
    }

    await setDoc(ref, payload);
    const created = await getDoc(ref);
    return (created.exists() ? created.data() : payload) as UserProfile;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateUserProfileFields(
  uid: string,
  updates: Partial<
    Pick<
      UserProfile,
      "displayName" | "preferredLanguage" | "preferredTheme" | "onboardingCompleted"
    >
  >
): Promise<void> {
  const path = `users/${uid}`;
  const ref = doc(db, "users", uid);
  const safeUpdates: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };

  if (typeof updates.displayName === "string") {
    const cleaned = clampString(updates.displayName, 100);
    if (!cleaned) throw new Error("Display name cannot be empty.");
    safeUpdates.displayName = cleaned;
  }
  if (
    updates.preferredLanguage === "en" ||
    updates.preferredLanguage === "bn"
  ) {
    safeUpdates.preferredLanguage = updates.preferredLanguage;
  }
  if (
    updates.preferredTheme === "system" ||
    updates.preferredTheme === "light" ||
    updates.preferredTheme === "dark"
  ) {
    safeUpdates.preferredTheme = updates.preferredTheme;
  }
  if (typeof updates.onboardingCompleted === "boolean") {
    safeUpdates.onboardingCompleted = updates.onboardingCompleted;
  }

  try {
    await updateDoc(ref, safeUpdates);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function checkIsAdmin(uid: string): Promise<boolean> {
  try {
    const snap = await getDoc(doc(db, "admins", uid));
    return snap.exists();
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------------------
// Public Cursor-Paginated Feeds (Page Size 6, Cached in Memory)
// ---------------------------------------------------------------------------
export async function loadPublishedTemplatesFirstPage(
  forceRefresh = false
): Promise<{ items: TemplateDoc[]; hasMore: boolean }> {
  if (feedCache.templatesLoaded && !forceRefresh) {
    return {
      items: feedCache.templates,
      hasMore: feedCache.templatesHasMore,
    };
  }

  const path = "templates";
  try {
    const q = query(
      collection(db, "templates"),
      where("status", "==", "published"),
      limit(FEED_PAGE_SIZE)
    );
    const snap = await getDocs(q);
    const items = snap.docs.map((d) => d.data() as TemplateDoc);
    for (const t of items) feedCache.templateById.set(t.id, t);

    feedCache.templates = items;
    feedCache.templatesCursor = snap.docs[snap.docs.length - 1] ?? null;
    feedCache.templatesHasMore = snap.docs.length === FEED_PAGE_SIZE;
    feedCache.templatesLoaded = true;

    return { items, hasMore: feedCache.templatesHasMore };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function loadMorePublishedTemplates(): Promise<{
  items: TemplateDoc[];
  hasMore: boolean;
}> {
  if (!feedCache.templatesCursor) {
    return { items: feedCache.templates, hasMore: false };
  }
  const path = "templates";
  try {
    const q = query(
      collection(db, "templates"),
      where("status", "==", "published"),
      startAfter(feedCache.templatesCursor),
      limit(FEED_PAGE_SIZE)
    );
    const snap = await getDocs(q);
    const nextItems = snap.docs.map((d) => d.data() as TemplateDoc);
    const existingIds = new Set(feedCache.templates.map((t) => t.id));
    for (const item of nextItems) {
      feedCache.templateById.set(item.id, item);
      if (!existingIds.has(item.id)) {
        feedCache.templates.push(item);
      }
    }
    feedCache.templatesCursor = snap.docs[snap.docs.length - 1] ?? null;
    feedCache.templatesHasMore = snap.docs.length === FEED_PAGE_SIZE;

    return {
      items: [...feedCache.templates],
      hasMore: feedCache.templatesHasMore,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchPublishedTemplateById(
  id: string
): Promise<TemplateDoc | null> {
  const cached = feedCache.templateById.get(id);
  if (cached) return cached;
  const path = `templates/${id}`;
  try {
    const snap = await getDoc(doc(db, "templates", id));
    if (!snap.exists()) return null;
    const data = snap.data() as TemplateDoc;
    feedCache.templateById.set(id, data);
    return data;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function loadPublishedOfficialSkillsFirstPage(
  forceRefresh = false
): Promise<{ items: SkillData[]; hasMore: boolean }> {
  if (feedCache.skillsLoaded && !forceRefresh) {
    return {
      items: feedCache.officialSkills,
      hasMore: feedCache.skillsHasMore,
    };
  }
  const path = "officialSkills";
  try {
    const q = query(
      collection(db, "officialSkills"),
      where("status", "==", "published"),
      limit(FEED_PAGE_SIZE)
    );
    const snap = await getDocs(q);
    const items = snap.docs.map((d) =>
      officialSkillDocToSkillData(d.data() as OfficialSkillDoc)
    );
    for (const s of items) feedCache.skillById.set(s.id, s);

    feedCache.officialSkills = items;
    feedCache.skillsCursor = snap.docs[snap.docs.length - 1] ?? null;
    feedCache.skillsHasMore = snap.docs.length === FEED_PAGE_SIZE;
    feedCache.skillsLoaded = true;

    return { items, hasMore: feedCache.skillsHasMore };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function loadMorePublishedOfficialSkills(): Promise<{
  items: SkillData[];
  hasMore: boolean;
}> {
  if (!feedCache.skillsCursor) {
    return { items: feedCache.officialSkills, hasMore: false };
  }
  const path = "officialSkills";
  try {
    const q = query(
      collection(db, "officialSkills"),
      where("status", "==", "published"),
      startAfter(feedCache.skillsCursor),
      limit(FEED_PAGE_SIZE)
    );
    const snap = await getDocs(q);
    const nextItems = snap.docs.map((d) =>
      officialSkillDocToSkillData(d.data() as OfficialSkillDoc)
    );
    const existingIds = new Set(feedCache.officialSkills.map((s) => s.id));
    for (const s of nextItems) {
      feedCache.skillById.set(s.id, s);
      if (!existingIds.has(s.id)) {
        feedCache.officialSkills.push(s);
      }
    }
    feedCache.skillsCursor = snap.docs[snap.docs.length - 1] ?? null;
    feedCache.skillsHasMore = snap.docs.length === FEED_PAGE_SIZE;
    return {
      items: [...feedCache.officialSkills],
      hasMore: feedCache.skillsHasMore,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchPublishedOfficialSkillById(
  id: string
): Promise<SkillData | null> {
  const cached = feedCache.skillById.get(id);
  if (cached) return cached;
  const path = `officialSkills/${id}`;
  try {
    const snap = await getDoc(doc(db, "officialSkills", id));
    if (!snap.exists()) return null;
    const data = officialSkillDocToSkillData(snap.data() as OfficialSkillDoc);
    feedCache.skillById.set(id, data);
    return data;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

// ---------------------------------------------------------------------------
// Saved Templates per User
// ---------------------------------------------------------------------------
export async function fetchSavedTemplateIds(
  uid: string,
  forceRefresh = false
): Promise<string[]> {
  if (feedCache.savedIdsUid === uid && !forceRefresh) {
    return feedCache.savedTemplateIds;
  }
  const path = `users/${uid}/savedTemplates`;
  try {
    const q = query(
      collection(db, "users", uid, "savedTemplates"),
      where("userId", "==", uid),
      limit(100)
    );
    const snap = await getDocs(q);
    const ids = snap.docs.map((d) => d.id);
    feedCache.savedIdsUid = uid;
    feedCache.savedTemplateIds = ids;
    return ids;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function toggleSavedTemplate(
  uid: string,
  templateId: string,
  currentlySaved: boolean
): Promise<string[]> {
  const path = `users/${uid}/savedTemplates/${templateId}`;
  const ref = doc(db, "users", uid, "savedTemplates", templateId);
  try {
    if (currentlySaved) {
      await deleteDoc(ref);
      feedCache.savedTemplateIds = feedCache.savedTemplateIds.filter(
        (id) => id !== templateId
      );
    } else {
      await setDoc(ref, {
        templateId,
        userId: uid,
        savedAt: serverTimestamp(),
      });
      if (!feedCache.savedTemplateIds.includes(templateId)) {
        feedCache.savedTemplateIds = [...feedCache.savedTemplateIds, templateId];
      }
    }
    feedCache.savedIdsUid = uid;
    return feedCache.savedTemplateIds;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// ---------------------------------------------------------------------------
// User Reports
// ---------------------------------------------------------------------------
export async function submitUserReport(input: {
  reporterUid: string;
  targetType: "template" | "officialSkill";
  targetId: string;
  reason: ReportDoc["reason"];
  details: string;
}): Promise<void> {
  const id = `rep_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const path = `reports/${id}`;
  try {
    await setDoc(doc(db, "reports", id), {
      id,
      reporterUid: input.reporterUid,
      targetType: input.targetType,
      targetId: input.targetId,
      reason: input.reason,
      details: clampString(input.details, 1000),
      status: "open",
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

// ---------------------------------------------------------------------------
// Admin Operations (Paginated + Enforced by Firestore Rules)
// ---------------------------------------------------------------------------
export async function fetchAdminOverviewCounts(): Promise<{
  publishedTemplates: number;
  totalTemplates: number;
  officialSkills: number;
  openReports: number;
}> {
  try {
    const [pubTpl, allTpl, allSkills, openRep] = await Promise.all([
      getCountFromServer(
        query(collection(db, "templates"), where("status", "==", "published"))
      ),
      getCountFromServer(collection(db, "templates")),
      getCountFromServer(collection(db, "officialSkills")),
      getCountFromServer(
        query(collection(db, "reports"), where("status", "==", "open"))
      ),
    ]);
    return {
      publishedTemplates: pubTpl.data().count,
      totalTemplates: allTpl.data().count,
      officialSkills: allSkills.data().count,
      openReports: openRep.data().count,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, "admin/counts");
  }
}

export async function fetchAdminTemplatesPage(
  cursor?: QueryDocumentSnapshot<DocumentData> | null
): Promise<CursorPage<TemplateDoc>> {
  const path = "templates";
  try {
    const q = cursor
      ? query(
          collection(db, "templates"),
          startAfter(cursor),
          limit(FEED_PAGE_SIZE)
        )
      : query(collection(db, "templates"), limit(FEED_PAGE_SIZE));
    const snap = await getDocs(q);
    return {
      items: snap.docs.map((d) => d.data() as TemplateDoc),
      nextCursor: snap.docs[snap.docs.length - 1] ?? null,
      hasMore: snap.docs.length === FEED_PAGE_SIZE,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchAdminOfficialSkillsPage(
  cursor?: QueryDocumentSnapshot<DocumentData> | null,
  pageSize = FEED_PAGE_SIZE
): Promise<CursorPage<OfficialSkillDoc>> {
  const path = "officialSkills";
  try {
    const q = cursor
      ? query(
          collection(db, "officialSkills"),
          startAfter(cursor),
          limit(pageSize)
        )
      : query(collection(db, "officialSkills"), limit(pageSize));
    const snap = await getDocs(q);
    return {
      items: snap.docs.map((d) => d.data() as OfficialSkillDoc),
      nextCursor: snap.docs[snap.docs.length - 1] ?? null,
      hasMore: snap.docs.length === pageSize,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchAdminReportsPage(
  cursor?: QueryDocumentSnapshot<DocumentData> | null
): Promise<CursorPage<ReportDoc>> {
  const path = "reports";
  try {
    const q = cursor
      ? query(
          collection(db, "reports"),
          startAfter(cursor),
          limit(FEED_PAGE_SIZE)
        )
      : query(collection(db, "reports"), limit(FEED_PAGE_SIZE));
    const snap = await getDocs(q);
    return {
      items: snap.docs.map((d) => d.data() as ReportDoc),
      nextCursor: snap.docs[snap.docs.length - 1] ?? null,
      hasMore: snap.docs.length === FEED_PAGE_SIZE,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveAdminOfficialSkill(input: {
  id?: string;
  name: string;
  description: string;
  instructions: string;
  tags: string[];
  version: string;
  status: "draft" | "published" | "unpublished";
  styleParams: SkillStyleParams;
  examplePrompts: string[];
  adminUid: string;
}): Promise<OfficialSkillDoc> {
  const isNew = !input.id;
  const id =
    input.id || `oskill_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const path = `officialSkills/${id}`;
  const ref = doc(db, "officialSkills", id);

  try {
    if (isNew) {
      await setDoc(ref, {
        id,
        name: clampString(input.name, 120),
        description: clampString(input.description, 500),
        instructions: clampString(input.instructions, 20000),
        tags: input.tags.slice(0, 10).map((t) => clampString(t, 80)),
        version: clampString(input.version, 32),
        status: input.status,
        styleParams: input.styleParams,
        examplePrompts: input.examplePrompts
          .slice(0, 10)
          .map((p) => clampString(p, 80)),
        createdBy: input.adminUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        name: clampString(input.name, 120),
        description: clampString(input.description, 500),
        instructions: clampString(input.instructions, 20000),
        tags: input.tags.slice(0, 10).map((t) => clampString(t, 80)),
        version: clampString(input.version, 32),
        status: input.status,
        styleParams: input.styleParams,
        examplePrompts: input.examplePrompts
          .slice(0, 10)
          .map((p) => clampString(p, 80)),
        updatedAt: serverTimestamp(),
      });
    }
    invalidateFeedCaches();
    const snap = await getDoc(ref);
    return snap.data() as OfficialSkillDoc;
  } catch (error) {
    handleFirestoreError(
      error,
      isNew ? OperationType.CREATE : OperationType.UPDATE,
      path
    );
  }
}

export async function setAdminOfficialSkillStatus(
  id: string,
  status: "draft" | "published" | "unpublished"
): Promise<void> {
  const path = `officialSkills/${id}`;
  try {
    await updateDoc(doc(db, "officialSkills", id), {
      status,
      updatedAt: serverTimestamp(),
    });
    invalidateFeedCaches();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function saveAdminTemplate(input: {
  id?: string;
  title: string;
  description: string;
  category: TemplateCategory;
  tags: string[];
  officialSkillId: string;
  officialSkillName: string;
  aspectRatio: TemplateAspectRatio;
  scenePlan: Record<string, unknown>;
  posterColor?: string;
  posterDataUrl?: string;
  status: "draft" | "published" | "unpublished";
  trendingScore?: number;
  featuredOrder?: number;
  adminUid: string;
}): Promise<TemplateDoc> {
  const isNew = !input.id;
  const id =
    input.id || `tpl_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const path = `templates/${id}`;
  const ref = doc(db, "templates", id);

  const sharedFields: Record<string, unknown> = {
    title: clampString(input.title, 120),
    description: clampString(input.description, 500),
    category: input.category,
    tags: input.tags.slice(0, 10).map((t) => clampString(t, 80)),
    officialSkillId: input.officialSkillId,
    officialSkillName: clampString(input.officialSkillName, 120),
    aspectRatio: input.aspectRatio,
    scenePlan: input.scenePlan,
    posterColor: clampString(input.posterColor || "#191D1A", 32),
    posterDataUrl: input.posterDataUrl || "",
    status: input.status,
    trendingScore: typeof input.trendingScore === "number" ? input.trendingScore : 0,
    featuredOrder: typeof input.featuredOrder === "number" ? input.featuredOrder : 0,
    updatedAt: serverTimestamp(),
  };

  try {
    if (isNew) {
      await setDoc(ref, {
        id,
        ...sharedFields,
        createdBy: input.adminUid,
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, sharedFields);
    }
    invalidateFeedCaches();
    const snap = await getDoc(ref);
    return snap.data() as TemplateDoc;
  } catch (error) {
    handleFirestoreError(
      error,
      isNew ? OperationType.CREATE : OperationType.UPDATE,
      path
    );
  }
}

export async function setAdminTemplateStatus(
  id: string,
  status: "draft" | "published" | "unpublished"
): Promise<void> {
  const path = `templates/${id}`;
  try {
    await updateDoc(doc(db, "templates", id), {
      status,
      updatedAt: serverTimestamp(),
    });
    invalidateFeedCaches();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteAdminTemplate(id: string): Promise<void> {
  const path = `templates/${id}`;
  try {
    await deleteDoc(doc(db, "templates", id));
    invalidateFeedCaches();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function updateAdminReportStatus(
  reportId: string,
  status: ReportDoc["status"]
): Promise<void> {
  const path = `reports/${reportId}`;
  try {
    await updateDoc(doc(db, "reports", reportId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}
