import { mergeQueueCandidates, mergeQueueWithExisting, nextPendingItem, parseManualUrls } from "@shared/queue";
import type { QueueItem, QueueState } from "@shared/types";
import { buildAllCandidates } from "./queue-sources";
import { pruneExcludedQueueItems, sortByHealthcarePriority } from "./healthcare-filter";
import {
  getManualUrls,
  getQueue,
  getSettings,
  saveManualUrls,
  saveQueue,
  updateQueueItem,
} from "../lib/storage";

const RESULTS_PAGE = "src/queue-results/index.html";

export async function buildQueueFromSources(): Promise<{
  queue: QueueState;
  added: number;
  sources: { radar: number; feeds: number; directAts: number; manual: number };
  filterStats: {
    radar: { scanned: number; kept: number };
    feeds: { scanned: number; kept: number };
    directAts: { scanned: number; kept: number };
    manual: { scanned: number; kept: number };
    feedBreakdown: Record<string, { scanned: number; kept: number }>;
    totalScanned: number;
    totalKept: number;
  };
  resultsPageUrl: string;
}> {
  const settings = await getSettings();
  const manualUrls = await getManualUrls();
  const { radar, feeds, directAts, manual, filterStats } = await buildAllCandidates(manualUrls);
  const mergedRaw = mergeQueueCandidates(directAts, feeds, radar, manual);
  const merged =
    settings.healthcareFilterEnabled || settings.targetCompanyBiasEnabled
      ? sortByHealthcarePriority(mergedRaw)
      : mergedRaw;
  const existing = await getQueue();
  const { items, added: mergedAdded } = mergeQueueWithExisting(existing.items, merged);
  const pruned = settings.fintechExcludeEnabled ? pruneExcludedQueueItems(items) : items;
  const added = Math.min(mergedAdded, Math.max(0, pruned.length - existing.items.length));
  const queue: QueueState = {
    items: pruned,
    activeItemId: existing.activeItemId,
    builtAt: new Date().toISOString(),
  };
  await saveQueue(queue);

  const resultsPageUrl = chrome.runtime.getURL(RESULTS_PAGE);
  await chrome.tabs.create({ url: resultsPageUrl, active: true });

  return {
    queue,
    added,
    sources: {
      radar: radar.length,
      feeds: feeds.length,
      directAts: directAts.length,
      manual: manual.length,
    },
    filterStats,
    resultsPageUrl,
  };
}

export async function upsertManualUrlText(text: string): Promise<{ added: number; queue: QueueState }> {
  const parsed = parseManualUrls(text);
  const urls = parsed.map((p) => p.url);
  const existing = await getManualUrls();
  const merged = [...new Set([...existing, ...urls])];
  await saveManualUrls(merged);
  const built = await buildQueueFromSources();
  return { added: urls.length, queue: built.queue };
}

async function focusOrOpenTab(url: string): Promise<number> {
  const tabs = await chrome.tabs.query({});
  const match = tabs.find((t) => t.url && url.startsWith(t.url.split("#")[0]!));
  if (match?.id) {
    await chrome.tabs.update(match.id, { active: true });
    if (match.windowId) await chrome.windows.update(match.windowId, { focused: true });
    return match.id;
  }
  const tab = await chrome.tabs.create({ url, active: true });
  if (!tab.id) throw new Error("failed to open tab");
  return tab.id;
}

export async function openQueueItem(item: QueueItem): Promise<{ item: QueueItem; tabId: number }> {
  const tabId = await focusOrOpenTab(item.url);
  const updated = await updateQueueItem(item.id, {
    status: "opened",
    openedAt: new Date().toISOString(),
    tabId,
  });
  const opened = updated.items.find((i) => i.id === item.id)!;
  return { item: opened, tabId };
}

export async function openNextQueueItem(): Promise<{ item: QueueItem; tabId: number }> {
  const queue = await getQueue();
  const next = nextPendingItem(queue.items);
  if (!next) throw new Error("no pending internships in queue");
  return openQueueItem(next);
}

export async function skipQueueItem(itemId?: string): Promise<QueueState> {
  const queue = await getQueue();
  const target = itemId
    ? queue.items.find((i) => i.id === itemId)
    : queue.items.find((i) => i.id === queue.activeItemId) ?? nextPendingItem(queue.items);
  if (!target) return queue;
  await updateQueueItem(target.id, { status: "skipped" });
  return getQueue();
}

export async function openQueueItemById(itemId: string) {
  const queue = await getQueue();
  const item = queue.items.find((i) => i.id === itemId);
  if (!item) throw new Error("queue item not found");
  return openQueueItem(item);
}
