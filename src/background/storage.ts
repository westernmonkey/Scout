import { LIMITS, STORAGE_KEYS } from "../config";
import { DEFAULT_QUEUE_PREFERENCES } from "../core/messages";
import { emptyProfile, migrateProfile, type UserProfile } from "../core/profile";
import { dedupeQueueItems, normalizeUrl, queueCounts } from "../core/queue";
import type {
  ApplicationLogEntry,
  QueueItem,
  QueueItemStatus,
  QueuePreferences,
  QueueState,
} from "../core/types";

export interface StoredResumeFile {
  fileName: string;
  mimeType: string;
  base64: string;
  size: number;
  lastModified: number;
  savedAt: string;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunkSize = 0x8000;
  for (let offset = 0; offset < bytes.length; offset += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + chunkSize));
  }
  return btoa(binary);
}

export async function saveResumeFile(file: File): Promise<StoredResumeFile> {
  if (file.size > LIMITS.resumeFileBytes) {
    throw new Error("Resume must be 8 MB or smaller.");
  }
  const stored: StoredResumeFile = {
    fileName: file.name,
    mimeType: file.type || "application/octet-stream",
    base64: bytesToBase64(new Uint8Array(await file.arrayBuffer())),
    size: file.size,
    lastModified: file.lastModified,
    savedAt: new Date().toISOString(),
  };
  await chrome.storage.local.set({ [STORAGE_KEYS.resumeFile]: stored });
  return stored;
}

export async function getResumeFile(): Promise<StoredResumeFile | null> {
  const data = await chrome.storage.local.get(STORAGE_KEYS.resumeFile);
  const stored = data[STORAGE_KEYS.resumeFile] as Partial<StoredResumeFile> | undefined;
  if (!stored?.fileName || !stored.base64) return null;
  return stored as StoredResumeFile;
}

export async function getSettings(): Promise<QueuePreferences> {
  const data = await chrome.storage.local.get(STORAGE_KEYS.settings);
  const raw = (data[STORAGE_KEYS.settings] as Partial<QueuePreferences> & { companies?: unknown } | undefined) ?? {};
  return {
    ...DEFAULT_QUEUE_PREFERENCES,
    includeKeywords: raw.includeKeywords ?? [],
    excludeKeywords: raw.excludeKeywords ?? [],
    usOnly: Boolean(raw.usOnly),
  };
}

export async function saveSettings(settings: QueuePreferences): Promise<void> {
  await chrome.storage.local.set({
    [STORAGE_KEYS.settings]: { ...DEFAULT_QUEUE_PREFERENCES, ...settings },
  });
}

export async function getOpenRouterKey(): Promise<string> {
  const data = await chrome.storage.local.get(STORAGE_KEYS.openRouterKey);
  return (data[STORAGE_KEYS.openRouterKey] as string) ?? "";
}

export async function saveOpenRouterKey(key: string): Promise<void> {
  await chrome.storage.local.set({ [STORAGE_KEYS.openRouterKey]: key.trim() });
}

export function emptyQueue(): QueueState {
  return { items: [], activeItemId: null, builtAt: null };
}

export async function getProfile(): Promise<UserProfile> {
  const data = await chrome.storage.local.get(STORAGE_KEYS.profile);
  return migrateProfile(data[STORAGE_KEYS.profile]);
}

export async function saveProfile(profile: UserProfile): Promise<void> {
  const next = { ...profile, updatedAt: new Date().toISOString() };
  await chrome.storage.local.set({ [STORAGE_KEYS.profile]: next });
}

export async function exportProfileJson(): Promise<string> {
  const profile = await getProfile();
  return JSON.stringify(profile, null, 2);
}

export async function importProfileJson(json: string): Promise<UserProfile> {
  const parsed = migrateProfile(JSON.parse(json));
  await saveProfile(parsed);
  return parsed;
}

export async function logApplication(entry: Omit<ApplicationLogEntry, "id" | "createdAt">): Promise<void> {
  const data = await chrome.storage.local.get(STORAGE_KEYS.applicationLog);
  const entries = (data[STORAGE_KEYS.applicationLog] as ApplicationLogEntry[]) ?? [];
  entries.unshift({
    ...entry,
    id: crypto.randomUUID(),
    createdAt: new Date().toISOString(),
  });
  await chrome.storage.local.set({ [STORAGE_KEYS.applicationLog]: entries.slice(0, LIMITS.applicationLog) });
}

export async function getApplicationLog(): Promise<ApplicationLogEntry[]> {
  const data = await chrome.storage.local.get(STORAGE_KEYS.applicationLog);
  return (data[STORAGE_KEYS.applicationLog] as ApplicationLogEntry[]) ?? [];
}

export async function getQueue(): Promise<QueueState> {
  const data = await chrome.storage.local.get(STORAGE_KEYS.queue);
  const queue = (data[STORAGE_KEYS.queue] as QueueState) ?? emptyQueue();
  const items = dedupeQueueItems(queue.items);
  if (items.length !== queue.items.length) {
    const cleaned = { ...queue, items };
    await saveQueue(cleaned);
    return cleaned;
  }
  return { ...queue, items };
}

export async function saveQueue(queue: QueueState): Promise<void> {
  await chrome.storage.local.set({ [STORAGE_KEYS.queue]: queue });
}

export async function getManualUrls(): Promise<string[]> {
  const data = await chrome.storage.local.get(STORAGE_KEYS.manualUrls);
  return (data[STORAGE_KEYS.manualUrls] as string[]) ?? [];
}

export async function saveManualUrls(urls: string[]): Promise<void> {
  await chrome.storage.local.set({ [STORAGE_KEYS.manualUrls]: urls });
}

export async function updateQueueItem(itemId: string, patch: Partial<QueueItem>): Promise<QueueState> {
  const queue = await getQueue();
  queue.items = queue.items.map((i) => (i.id === itemId ? { ...i, ...patch } : i));
  if (patch.status === "opened") queue.activeItemId = itemId;
  await saveQueue(queue);
  return queue;
}

export function getQueueCounts(queue: QueueState) {
  return queueCounts(queue.items);
}

export async function findQueueItemByUrl(url: string): Promise<QueueItem | null> {
  const queue = await getQueue();
  const norm = normalizeUrl(url);
  return queue.items.find((i) => normalizeUrl(i.url) === norm) ?? null;
}

export async function syncQueueFromFill(
  jobUrl: string,
  result: { filled: number; failed: number; review: number },
): Promise<void> {
  const item = await findQueueItemByUrl(jobUrl);
  if (!item) return;
  let status: QueueItemStatus = "opened";
  if (result.filled > 0 && result.failed === 0) status = "filled";
  else if (result.failed > 0 && result.filled === 0) status = "failed";
  await updateQueueItem(item.id, { status });
}
