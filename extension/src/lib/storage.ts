import { emptyProfile, migrateProfile, type UserProfile } from "@shared/field-schema";
import type { ApplicationLogEntry, TelemetryEntry } from "@shared/messages";
import type { QueueItem, QueueItemStatus, QueueState } from "@shared/types";
import { queueCounts } from "@shared/queue";

const PROFILE_KEY = "userProfile";
const APP_LOG_KEY = "applicationLog";
const TELEMETRY_KEY = "telemetry";
const QUEUE_KEY = "internshipQueue";
const MANUAL_URLS_KEY = "manualJobrightUrls";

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
  return (data[QUEUE_KEY] as QueueState) ?? emptyQueue();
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
  const norm = url.split("#")[0]?.replace(/\/$/, "") ?? url;
  return queue.items.find((i) => i.url.replace(/\/$/, "") === norm) ?? null;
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
