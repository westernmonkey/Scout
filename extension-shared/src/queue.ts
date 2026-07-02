import type { QueueItem, QueueItemStatus, RawQueueCandidate } from "./types.js";

export function normalizeUrl(url: string): string {
  const cleaned = url.trim().replace(/[.,;:!?]+$/, "");
  try {
    const u = new URL(cleaned);
    u.hash = "";
    if (u.pathname.endsWith("/")) u.pathname = u.pathname.slice(0, -1);
    return u.toString();
  } catch {
    return cleaned.toLowerCase();
  }
}

export function mergeQueueCandidates(
  radar: RawQueueCandidate[],
  simplify: RawQueueCandidate[],
  manual: RawQueueCandidate[],
): RawQueueCandidate[] {
  const seen = new Set<string>();
  const out: RawQueueCandidate[] = [];
  for (const item of [...radar, ...simplify, ...manual]) {
    const key = normalizeUrl(item.url);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push({ ...item, url: key });
  }
  return out;
}

export function toQueueItems(candidates: RawQueueCandidate[]): QueueItem[] {
  const now = new Date().toISOString();
  return candidates.map((c) => ({
    id: crypto.randomUUID(),
    source: c.source,
    company: c.company || "Unknown",
    role: c.role || "Internship",
    url: c.url,
    status: "pending" as QueueItemStatus,
    createdAt: now,
  }));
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
  return items.find((i) => i.status === "pending") ?? null;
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
