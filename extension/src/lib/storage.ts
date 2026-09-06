import { emptyProfile, migrateProfile, type UserProfile } from "@shared/field-schema";
import type { ApplicationLogEntry, ScoutSettings, TelemetryEntry } from "@shared/messages";
import type { QueueItem, QueueItemStatus, QueueState } from "@shared/types";
import { dedupeQueueItems, normalizeUrl, queueCounts } from "@shared/queue";

export type { ScoutSettings };

const PROFILE_KEY = "userProfile";
const APP_LOG_KEY = "applicationLog";
const TELEMETRY_KEY = "telemetry";
const QUEUE_KEY = "internshipQueue";
const MANUAL_URLS_KEY = "manualJobrightUrls";
const LEARNED_PATTERNS_KEY = "learnedFillPatterns";
const RESUME_FILE_KEY = "storedResumeFile";
const MAX_RESUME_FILE_BYTES = 8 * 1024 * 1024;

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
  if (file.size > MAX_RESUME_FILE_BYTES) {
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
  await chrome.storage.local.set({ [RESUME_FILE_KEY]: stored });
  return stored;
}

export async function getResumeFile(): Promise<StoredResumeFile | null> {
  const data = await chrome.storage.local.get(RESUME_FILE_KEY);
  const stored = data[RESUME_FILE_KEY] as Partial<StoredResumeFile> | undefined;
  if (!stored?.fileName || !stored.base64) return null;
  return stored as StoredResumeFile;
}

export async function clearResumeFile(): Promise<void> {
  await chrome.storage.local.remove(RESUME_FILE_KEY);
}

export interface LearnedPattern {
  questionPattern: string;
  answerValue: string;
  fieldType: "text" | "select" | "checkbox" | "radio";
  confidence: number;
  source: "vision-learned" | "manual";
  learnedAt: string;
}

export async function getLearnedPatterns(): Promise<LearnedPattern[]> {
  const data = await chrome.storage.local.get(LEARNED_PATTERNS_KEY);
  return (data[LEARNED_PATTERNS_KEY] as LearnedPattern[]) ?? [];
}

export async function addLearnedPatterns(patterns: LearnedPattern[]): Promise<LearnedPattern[]> {
  const existing = await getLearnedPatterns();
  const merged = [...existing];
  for (const p of patterns) {
    const idx = merged.findIndex((e) => e.questionPattern === p.questionPattern);
    if (idx >= 0) {
      merged[idx] = p;
    } else {
      merged.push(p);
    }
  }
  await chrome.storage.local.set({ [LEARNED_PATTERNS_KEY]: merged.slice(-200) });
  return merged;
}

export async function clearLearnedPatterns(): Promise<void> {
  await chrome.storage.local.remove(LEARNED_PATTERNS_KEY);
}

const SETTINGS_KEY = "scoutSettings";

export const DEFAULT_SCOUT_SETTINGS: ScoutSettings = {
  healthcareFilterEnabled: false,
  fintechExcludeEnabled: false,
  targetCompanyBiasEnabled: false,
  usOnlyFilterEnabled: false,
};

export async function getSettings(): Promise<ScoutSettings> {
  const data = await chrome.storage.local.get(SETTINGS_KEY);
  const raw = (data[SETTINGS_KEY] as Partial<ScoutSettings> | undefined) ?? {};
  return { ...DEFAULT_SCOUT_SETTINGS, ...raw };
}

export async function saveSettings(settings: ScoutSettings): Promise<void> {
  await chrome.storage.local.set({ [SETTINGS_KEY]: { ...DEFAULT_SCOUT_SETTINGS, ...settings } });
}

export function emptyQueue(): QueueState {
  return { items: [], activeItemId: null, builtAt: null };
}

export async function getProfile(): Promise<UserProfile> {
  const data = await chrome.storage.local.get(PROFILE_KEY);
  return migrateProfile(data[PROFILE_KEY]);
}

export async function saveProfile(profile: UserProfile): Promise<void> {
  const next = { ...profile, updatedAt: new Date().toISOString() };
  await chrome.storage.local.set({ [PROFILE_KEY]: next });
}

export async function resetProfile(): Promise<UserProfile> {
  const profile = emptyProfile();
  await clearResumeFile();
  await saveProfile(profile);
  return profile;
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
  const data = await chrome.storage.local.get(APP_LOG_KEY);
  const entries = (data[APP_LOG_KEY] as ApplicationLogEntry[]) ?? [];
  entries.unshift({
    ...entry,
    id: crypto.randomUUID(),
    createdAt: new Date().toISOString(),
  });
  await chrome.storage.local.set({ [APP_LOG_KEY]: entries.slice(0, 200) });
}

export async function getApplicationLog(): Promise<ApplicationLogEntry[]> {
  const data = await chrome.storage.local.get(APP_LOG_KEY);
  return (data[APP_LOG_KEY] as ApplicationLogEntry[]) ?? [];
}

export async function logTelemetry(ats: string, event: string, detail: string): Promise<void> {
  const data = await chrome.storage.local.get(TELEMETRY_KEY);
  const entries = (data[TELEMETRY_KEY] as TelemetryEntry[]) ?? [];
  entries.unshift({ ts: new Date().toISOString(), ats, event, detail });
  await chrome.storage.local.set({ [TELEMETRY_KEY]: entries.slice(0, 500) });
}

export async function getTelemetry(): Promise<TelemetryEntry[]> {
  const data = await chrome.storage.local.get(TELEMETRY_KEY);
  return (data[TELEMETRY_KEY] as TelemetryEntry[]) ?? [];
}

export async function getQueue(): Promise<QueueState> {
  const data = await chrome.storage.local.get(QUEUE_KEY);
  const queue = (data[QUEUE_KEY] as QueueState) ?? emptyQueue();
  const items = dedupeQueueItems(queue.items);
  if (items.length !== queue.items.length) {
    const cleaned = { ...queue, items };
    await saveQueue(cleaned);
    return cleaned;
  }
  return { ...queue, items };
}

export async function saveQueue(queue: QueueState): Promise<void> {
  await chrome.storage.local.set({ [QUEUE_KEY]: queue });
}

export async function getManualUrls(): Promise<string[]> {
  const data = await chrome.storage.local.get(MANUAL_URLS_KEY);
  return (data[MANUAL_URLS_KEY] as string[]) ?? [];
}

export async function saveManualUrls(urls: string[]): Promise<void> {
  await chrome.storage.local.set({ [MANUAL_URLS_KEY]: urls });
}

export async function updateQueueItem(
  itemId: string,
  patch: Partial<QueueItem>,
): Promise<QueueState> {
  const queue = await getQueue();
  queue.items = queue.items.map((i) => (i.id === itemId ? { ...i, ...patch } : i));
  if (patch.status === "opened") queue.activeItemId = itemId;
  await saveQueue(queue);
  return queue;
}

export async function setQueueItems(items: QueueItem[], builtAt: string | null = new Date().toISOString()): Promise<QueueState> {
  const queue: QueueState = { items, activeItemId: null, builtAt };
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
