import { QUEUE_PAGE, TIMEOUTS } from "../../config";
import {
  mergeQueueCandidates,
  mergeQueueWithExisting,
  nextPendingItem,
  normalizeUrl,
  parseManualUrls,
} from "../../core/queue";
import type { QueueItem, QueuePreferences, QueueState, RawQueueCandidate } from "../../core/types";
import {
  getManualUrls,
  getQueue,
  getSettings,
  saveManualUrls,
  saveQueue,
  updateQueueItem,
} from "../storage";
import { fetchAllFeedCandidates } from "./feeds";
import { isInternTitle, isPhdOpening, isUsLocation, matchesKeywords } from "./filters";
import { isJobPostingLive } from "./liveness";

function prefilter(raw: RawQueueCandidate[], settings: QueuePreferences): RawQueueCandidate[] {
  const include = settings.includeKeywords ?? [];
  const exclude = settings.excludeKeywords ?? [];
  const kept: RawQueueCandidate[] = [];

  for (const c of raw) {
    if (c.role && isPhdOpening(c.role)) continue;
    if (c.role && !isInternTitle(c.role)) continue;
    if (settings.usOnly && !isUsLocation(c.locations)) continue;
    const blob = `${c.company} ${c.role}`;
    if (!matchesKeywords(blob, include, exclude)) continue;
    kept.push(c);
  }
  return kept;
}

async function isLikelyReachable(url: string, source: RawQueueCandidate["source"]): Promise<boolean> {
  if (source === "manual") return true;
  if (/jobright\.ai/i.test(url)) return true;

  const apiLive = await isJobPostingLive(url);
  if (apiLive !== null) return apiLive;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), TIMEOUTS.urlCheckMs);
  try {
    const res = await fetch(url, { method: "GET", redirect: "follow", signal: controller.signal });
    if (res.status === 404 || res.status === 410 || res.status >= 500) return false;
    const body = (await res.text()).slice(0, 8000).toLowerCase();
    if (/no longer available|position (has )?been filled|job (is )?closed|posting (has )?expired|404 not found/.test(body)) {
      return false;
    }
    return res.ok;
  } catch {
    return false;
  } finally {
    clearTimeout(timeout);
  }
}

async function verifyReachable(candidates: RawQueueCandidate[]): Promise<RawQueueCandidate[]> {
  const checks = await Promise.all(
    candidates.map(async (candidate) => ({
      candidate,
      ok: await isLikelyReachable(candidate.url, candidate.source),
    })),
  );
  return checks.filter((c) => c.ok).map((c) => c.candidate);
}

function sortCandidates(candidates: RawQueueCandidate[]): RawQueueCandidate[] {
  return [...candidates].sort((a, b) => {
    const aTime = a.postedAt ? Date.parse(a.postedAt) : 0;
    const bTime = b.postedAt ? Date.parse(b.postedAt) : 0;
    if (aTime !== bTime) return bTime - aTime;
    const company = a.company.localeCompare(b.company);
    if (company !== 0) return company;
    return a.role.localeCompare(b.role);
  });
}

export async function buildQueueFromSources(): Promise<{
  queue: QueueState;
  added: number;
  sources: { feeds: number; manual: number };
  filterStats: {
    feeds: { scanned: number; kept: number };
    manual: { scanned: number; kept: number };
    totalScanned: number;
    totalKept: number;
  };
  resultsPageUrl: string;
}> {
  const settings = await getSettings();
  const manualUrls = await getManualUrls();

  const feedsFetched = await fetchAllFeedCandidates();
  const feedsFiltered = prefilter(feedsFetched.candidates, settings);
  const manualRaw = manualUrls.map((url) => ({
    source: "manual" as const,
    company: "",
    role: "",
    url: normalizeUrl(url),
  }));

  const feeds = await verifyReachable(feedsFiltered);
  const mergedRaw = sortCandidates(mergeQueueCandidates(feeds, manualRaw));
  const existing = await getQueue();
  const { items, added } = mergeQueueWithExisting(existing.items, mergedRaw);
  const queue: QueueState = {
    items,
    activeItemId: existing.activeItemId,
    builtAt: new Date().toISOString(),
  };
  await saveQueue(queue);

  const resultsPageUrl = chrome.runtime.getURL(QUEUE_PAGE);
  await chrome.tabs.create({ url: resultsPageUrl, active: true });

  return {
    queue,
    added,
    sources: {
      feeds: feeds.length,
      manual: manualRaw.length,
    },
    filterStats: {
      feeds: { scanned: feedsFetched.scanned, kept: feeds.length },
      manual: { scanned: manualRaw.length, kept: manualRaw.length },
      totalScanned: feedsFetched.scanned + manualRaw.length,
      totalKept: feeds.length + manualRaw.length,
    },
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

async function openQueueItem(item: QueueItem): Promise<{ item: QueueItem; tabId: number }> {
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
