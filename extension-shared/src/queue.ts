import type { QueueItem, QueueItemStatus, RawQueueCandidate } from "./types.js";

const TRACKING_PARAMS = [
  "utm_source",
  "utm_medium",
  "utm_campaign",
  "utm_content",
  "utm_term",
  "gh_src",
  "source",
  "ref",
  "lever-source",
];

export function normalizeUrl(url: string): string {
  const cleaned = url.trim().replace(/[.,;:!?]+$/, "");
  try {
    const u = new URL(cleaned);
    u.hash = "";
    for (const param of TRACKING_PARAMS) u.searchParams.delete(param);
    if (!u.searchParams.toString()) u.search = "";
    if (u.pathname.endsWith("/")) u.pathname = u.pathname.slice(0, -1);
    return u.toString();
  } catch {
    return cleaned.toLowerCase();
  }
}

function createQueueItem(candidate: RawQueueCandidate, createdAt = new Date().toISOString()): QueueItem {
  return {
    id: crypto.randomUUID(),
    source: candidate.source,
    company: candidate.company || "Unknown",
    role: candidate.role || "Internship",
    url: normalizeUrl(candidate.url),
    status: "pending",
    createdAt,
    locations: candidate.locations?.join(" ; "),
    sourceFeedUrl: candidate.sourceFeedUrl,
  };
}

function queueItemRank(item: QueueItem): number {
  if (item.submitted || item.notApplied) return 0;
  if (item.status === "opened" || item.status === "filled") return 1;
  if (item.status === "pending") return 2;
  return 3;
}

function pickPreferredQueueItem(a: QueueItem, b: QueueItem): QueueItem {
  const rankA = queueItemRank(a);
  const rankB = queueItemRank(b);
  if (rankA !== rankB) return rankA < rankB ? a : b;
  if (a.submitted && !b.submitted) return a;
  if (b.submitted && !a.submitted) return b;
  if (a.notApplied && !b.notApplied) return a;
  if (b.notApplied && !a.notApplied) return b;
  return a.createdAt <= b.createdAt ? a : b;
}

/** Collapse duplicate URLs in an existing queue, preserving applied/archive state. */
export function dedupeQueueItems(items: QueueItem[]): QueueItem[] {
  const byUrl = new Map<string, QueueItem>();
  const order: string[] = [];
  for (const item of items) {
    const key = normalizeUrl(item.url);
    if (!key) continue;
    const normalized = { ...item, url: key };
    const prev = byUrl.get(key);
    if (prev) {
      byUrl.set(key, pickPreferredQueueItem(prev, normalized));
    } else {
      byUrl.set(key, normalized);
      order.push(key);
    }
  }
  return order.map((key) => byUrl.get(key)!);
}

export function mergeQueueCandidates(...groups: RawQueueCandidate[][]): RawQueueCandidate[] {
  const seen = new Set<string>();
  const out: RawQueueCandidate[] = [];
  for (const item of groups.flat()) {
    const key = normalizeUrl(item.url);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push({ ...item, url: key });
  }
  return out;
}

/**
 * Merge freshly fetched candidates into an existing queue without losing applied/archive state.
 * Existing items win for the same URL; only unseen URLs are added.
 */
export function mergeQueueWithExisting(
  existing: QueueItem[],
  candidates: RawQueueCandidate[],
): { items: QueueItem[]; added: number } {
  const dedupedExisting = dedupeQueueItems(existing);
  const existingByUrl = new Map<string, QueueItem>();
  for (const item of dedupedExisting) {
    existingByUrl.set(normalizeUrl(item.url), item);
  }

  const result: QueueItem[] = [];
  const seen = new Set<string>();
  let added = 0;

  for (const candidate of candidates) {
    const key = normalizeUrl(candidate.url);
    if (!key || seen.has(key)) continue;
    seen.add(key);

    const prev = existingByUrl.get(key);
    if (prev) {
      result.push(prev);
      continue;
    }

    result.push(createQueueItem(candidate));
    added++;
  }

  for (const item of dedupedExisting) {
    const key = normalizeUrl(item.url);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    result.push(item);
  }

  return { items: result, added };
}

export function toQueueItems(candidates: RawQueueCandidate[]): QueueItem[] {
  const now = new Date().toISOString();
  return candidates.map((c) => createQueueItem(c, now));
}

export function queueCounts(items: QueueItem[]) {
  const count = (s: QueueItemStatus) => items.filter((i) => i.status === s).length;
  return {
    pending: count("pending"),
    opened: count("opened"),
    filled: count("filled"),
    skipped: count("skipped"),
    failed: count("failed"),
    total: items.length,
  };
}

export function nextPendingItem(items: QueueItem[]): QueueItem | null {
  return items.find((i) => i.status === "pending" && !i.submitted && !i.notApplied) ?? null;
}

export function parseManualUrls(text: string): RawQueueCandidate[] {
  const urls = text.match(/https?:\/\/[^\s<>"')]+/gi) ?? [];
  return urls.map((url) => ({
    source: "jobright" as const,
    company: "",
    role: "",
    url: normalizeUrl(url),
  }));
}
