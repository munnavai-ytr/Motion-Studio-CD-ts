"use client";

/**
 * On-device encrypted storage for user Gemini API keys + per-(key, model) cooldowns.
 * Keys are encrypted via Web Crypto AES-GCM and stored in IndexedDB.
 * They are never transmitted to Motion Studio's backend.
 */

const DB_NAME = "motion-studio-local";
const DB_VERSION = 1;
const STORE_KEYS = "api_keys";
const STORE_CRYPTO = "device_secrets";
const MASTER_KEY_ID = "aes-gcm-device-key";
const COOLDOWN_STORAGE_KEY = "motion-studio-model-cooldowns-v1";
const PREFERRED_MODEL_KEY = "motion-studio-preferred-model-v1";

export type ApiKeyHealthStatus =
  | "checking"
  | "connected"
  | "invalid"
  | "unavailable";

export interface DiscoveredModelInfo {
  id: string;
  displayName: string;
  description: string;
  supportedActions: string[];
  inputTokenLimit?: number;
  outputTokenLimit?: number;
}

export interface StoredApiKeyRecord {
  id: string;
  nickname: string;
  maskedKey: string;
  iv: number[];
  ciphertext: number[];
  createdAt: number;
  enabled: boolean;
  priority: number;
  health?: ApiKeyHealthStatus;
  healthDetail?: string;
  lastCheckedAt?: number;
  discoveredModels?: DiscoveredModelInfo[];
}

export interface ApiKeySummary {
  id: string;
  nickname: string;
  maskedKey: string;
  createdAt: number;
  enabled: boolean;
  priority: number;
  health: ApiKeyHealthStatus;
  healthDetail?: string;
  lastCheckedAt?: number;
  discoveredModels: DiscoveredModelInfo[];
}

export interface ModelCooldownEntry {
  keyId: string;
  modelId: string;
  untilMs: number;
  reason: string;
  updatedAt: number;
}

function openLocalDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_KEYS)) {
        db.createObjectStore(STORE_KEYS, { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains(STORE_CRYPTO)) {
        db.createObjectStore(STORE_CRYPTO, { keyPath: "id" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function getOrCreateDeviceKey(db: IDBDatabase): Promise<CryptoKey> {
  const existing = await new Promise<{ id: string; key: CryptoKey } | undefined>(
    (resolve, reject) => {
      const tx = db.transaction(STORE_CRYPTO, "readonly");
      const req = tx.objectStore(STORE_CRYPTO).get(MASTER_KEY_ID);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    }
  );
  if (existing?.key) return existing.key;

  const key = await crypto.subtle.generateKey(
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"]
  );

  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_CRYPTO, "readwrite");
    tx.objectStore(STORE_CRYPTO).put({ id: MASTER_KEY_ID, key });
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });

  return key;
}

export function maskApiKey(rawKey: string): string {
  const trimmed = rawKey.trim();
  if (trimmed.length <= 8) return "••••••••";
  return `${trimmed.slice(0, 4)}••••${trimmed.slice(-4)}`;
}

function toSummary(rec: StoredApiKeyRecord): ApiKeySummary {
  return {
    id: rec.id,
    nickname: rec.nickname,
    maskedKey: rec.maskedKey,
    createdAt: rec.createdAt,
    enabled: rec.enabled,
    priority: rec.priority,
    health: rec.health ?? "checking",
    healthDetail: rec.healthDetail,
    lastCheckedAt: rec.lastCheckedAt,
    discoveredModels: Array.isArray(rec.discoveredModels)
      ? rec.discoveredModels
      : [],
  };
}

export async function saveEncryptedGeminiKey(
  rawKey: string,
  nickname = "Gemini Key"
): Promise<ApiKeySummary> {
  const trimmed = rawKey.trim();
  if (!trimmed) {
    throw new Error("API key cannot be empty.");
  }

  const db = await openLocalDb();
  const deviceKey = await getOrCreateDeviceKey(db);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encoded = new TextEncoder().encode(trimmed);
  const encrypted = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    deviceKey,
    encoded
  );

  const existingKeys = await listStoredGeminiKeys();
  const id = `key_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

  const record: StoredApiKeyRecord = {
    id,
    nickname:
      nickname.trim() ||
      (existingKeys.length === 0
        ? "Primary Gemini Key"
        : `Gemini Key ${existingKeys.length + 1}`),
    maskedKey: maskApiKey(trimmed),
    iv: Array.from(iv),
    ciphertext: Array.from(new Uint8Array(encrypted)),
    createdAt: Date.now(),
    enabled: true,
    priority: existingKeys.length + 1,
    health: "checking",
    discoveredModels: [],
  };

  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_KEYS, "readwrite");
    tx.objectStore(STORE_KEYS).put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });

  return toSummary(record);
}

export async function decryptStoredGeminiKey(id: string): Promise<string> {
  const db = await openLocalDb();
  const record = await new Promise<StoredApiKeyRecord | undefined>(
    (resolve, reject) => {
      const tx = db.transaction(STORE_KEYS, "readonly");
      const req = tx.objectStore(STORE_KEYS).get(id);
      req.onsuccess = () => resolve(req.result as StoredApiKeyRecord | undefined);
      req.onerror = () => reject(req.error);
    }
  );

  if (!record) {
    throw new Error("Stored API key not found.");
  }

  const deviceKey = await getOrCreateDeviceKey(db);
  const plainBuf = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: new Uint8Array(record.iv) },
    deviceKey,
    new Uint8Array(record.ciphertext)
  );
  return new TextDecoder().decode(plainBuf);
}

export async function updateStoredGeminiKeyMeta(
  id: string,
  patch: Partial<
    Pick<
      StoredApiKeyRecord,
      | "nickname"
      | "enabled"
      | "priority"
      | "health"
      | "healthDetail"
      | "lastCheckedAt"
      | "discoveredModels"
    >
  >
): Promise<ApiKeySummary | null> {
  const db = await openLocalDb();
  const existing = await new Promise<StoredApiKeyRecord | undefined>(
    (resolve, reject) => {
      const tx = db.transaction(STORE_KEYS, "readonly");
      const req = tx.objectStore(STORE_KEYS).get(id);
      req.onsuccess = () => resolve(req.result as StoredApiKeyRecord | undefined);
      req.onerror = () => reject(req.error);
    }
  );
  if (!existing) return null;

  const updated: StoredApiKeyRecord = {
    ...existing,
    ...patch,
  };

  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_KEYS, "readwrite");
    tx.objectStore(STORE_KEYS).put(updated);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });

  return toSummary(updated);
}

export async function listStoredGeminiKeys(): Promise<ApiKeySummary[]> {
  if (typeof window === "undefined" || !("indexedDB" in window)) return [];
  const db = await openLocalDb();
  const records = await new Promise<StoredApiKeyRecord[]>((resolve, reject) => {
    const tx = db.transaction(STORE_KEYS, "readonly");
    const req = tx.objectStore(STORE_KEYS).getAll();
    req.onsuccess = () => resolve((req.result || []) as StoredApiKeyRecord[]);
    req.onerror = () => reject(req.error);
  });
  return records.sort((a, b) => a.priority - b.priority).map(toSummary);
}

export async function reorderStoredGeminiKey(
  id: string,
  direction: "up" | "down"
): Promise<ApiKeySummary[]> {
  const list = await listStoredGeminiKeys();
  const idx = list.findIndex((k) => k.id === id);
  if (idx === -1) return list;

  const swapIdx = direction === "up" ? idx - 1 : idx + 1;
  if (swapIdx < 0 || swapIdx >= list.length) return list;

  const current = list[idx];
  const neighbor = list[swapIdx];

  await Promise.all([
    updateStoredGeminiKeyMeta(current.id, { priority: neighbor.priority }),
    updateStoredGeminiKeyMeta(neighbor.id, { priority: current.priority }),
  ]);

  return listStoredGeminiKeys();
}

export async function removeStoredGeminiKey(id: string): Promise<void> {
  const db = await openLocalDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_KEYS, "readwrite");
    tx.objectStore(STORE_KEYS).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  clearCooldownsForKey(id);
}

export async function clearAllStoredGeminiKeys(): Promise<void> {
  const db = await openLocalDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_KEYS, "readwrite");
    tx.objectStore(STORE_KEYS).clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  if (typeof window !== "undefined") {
    localStorage.removeItem(COOLDOWN_STORAGE_KEY);
  }
}

// ---------------------------------------------------------------------------
// Per-(Key, Model) Cooldown Tracker
// Never cools down an entire key for a single model's rate limit.
// ---------------------------------------------------------------------------
function readCooldownMap(): Record<string, ModelCooldownEntry> {
  if (typeof window === "undefined") return {};
  try {
    const raw = localStorage.getItem(COOLDOWN_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, ModelCooldownEntry>;
    const now = Date.now();
    const active: Record<string, ModelCooldownEntry> = {};
    for (const [k, entry] of Object.entries(parsed)) {
      if (entry && typeof entry.untilMs === "number" && entry.untilMs > now) {
        active[k] = entry;
      }
    }
    return active;
  } catch {
    return {};
  }
}

function writeCooldownMap(map: Record<string, ModelCooldownEntry>): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(COOLDOWN_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota issues for transient cooldowns
  }
}

export function setModelCooldown(
  keyId: string,
  modelId: string,
  untilMs: number,
  reason = "Usage limit reached"
): void {
  const map = readCooldownMap();
  map[`${keyId}::${modelId}`] = {
    keyId,
    modelId,
    untilMs,
    reason,
    updatedAt: Date.now(),
  };
  writeCooldownMap(map);
}

export function getModelCooldown(
  keyId: string,
  modelId: string
): ModelCooldownEntry | null {
  const map = readCooldownMap();
  const entry = map[`${keyId}::${modelId}`];
  if (!entry || entry.untilMs <= Date.now()) return null;
  return entry;
}

export function clearModelCooldown(keyId: string, modelId: string): void {
  const map = readCooldownMap();
  if (`${keyId}::${modelId}` in map) {
    delete map[`${keyId}::${modelId}`];
    writeCooldownMap(map);
  }
}

export function clearCooldownsForKey(keyId: string): void {
  const map = readCooldownMap();
  for (const k of Object.keys(map)) {
    if (map[k]?.keyId === keyId) {
      delete map[k];
    }
  }
  writeCooldownMap(map);
}

export function getActiveCooldownsForKey(keyId: string): ModelCooldownEntry[] {
  const map = readCooldownMap();
  return Object.values(map).filter(
    (entry) => entry.keyId === keyId && entry.untilMs > Date.now()
  );
}

export function getAllActiveCooldowns(): ModelCooldownEntry[] {
  return Object.values(readCooldownMap());
}

// Preferred Model Choice ("auto" | specific model id)
export function getPreferredModelId(): string {
  if (typeof window === "undefined") return "auto";
  return localStorage.getItem(PREFERRED_MODEL_KEY) || "auto";
}

export function setPreferredModelId(modelId: string): void {
  if (typeof window === "undefined") return;
  localStorage.setItem(PREFERRED_MODEL_KEY, modelId || "auto");
}
