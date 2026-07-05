import { normalizeUrl } from "@shared/queue";
import type { RawQueueCandidate } from "@shared/types";
import { fetchWithTimeout } from "./fetch-utils";

export interface FeedSourceConfig {
  id: string;
  name: string;
  feedUrl: string;
  format: "simplify-json" | "speedyapply-md" | "jobright-md";
  queueSource: RawQueueCandidate["source"];
  priority: number;
}

/** Top 5 upstream internship feeds (priority order). */
export const TOP_FEED_SOURCES: FeedSourceConfig[] = [
  {
    id: "simplify",
    name: "SimplifyJobs Summer2026",
    feedUrl:
      "https://raw.githubusercontent.com/SimplifyJobs/Summer2026-Internships/dev/.github/scripts/listings.json",
    format: "simplify-json",
    queueSource: "simplify",
    priority: 1,
  },
  {
    id: "speedyapply-swe",
    name: "SpeedyApply SWE 2026",
    feedUrl: "https://raw.githubusercontent.com/speedyapply/2026-SWE-College-Jobs/main/README.md",
    format: "speedyapply-md",
    queueSource: "speedyapply",
    priority: 2,
  },
  {
    id: "speedyapply-ai",
    name: "SpeedyApply AI 2026",
    feedUrl: "https://raw.githubusercontent.com/speedyapply/2026-AI-College-Jobs/main/README.md",
    format: "speedyapply-md",
    queueSource: "speedyapply-ai",
    priority: 3,
  },
  {
    id: "jobright-health",
    name: "Zapply Healthcare Internships",
    feedUrl:
      "https://raw.githubusercontent.com/ZapplyJobs/internships/main/README.md",
    format: "jobright-md",
    queueSource: "jobright-feed",
    priority: 4,
  },
  {
    id: "ziprecruiter-health",
    name: "ZipRecruiter Healthcare Intern Search",
    feedUrl: "https://www.ziprecruiter.com/jobs-search?search=healthcare+intern&location=United+States",
    format: "jobright-md",
    queueSource: "ziprecruiter",
    priority: 5,
  },
];

interface SimplifyListing {
  company_name?: string;
  title?: string;
  url?: string;
  locations?: string[];
  active?: boolean;
  is_visible?: boolean;
}

function parseSpeedyApplyMarkdown(md: string, source: FeedSourceConfig): RawQueueCandidate[] {
  const rows: RawQueueCandidate[] = [];
  const lines = md.split("\n");
  for (const line of lines) {
    if (!line.startsWith("|")) continue;
    if (/^\|\s*-+\s*\|/.test(line)) continue;
    const cells = line.split("|").map((c) => c.trim()).filter(Boolean);
    if (cells.length < 4) continue;
    if (/company/i.test(cells[0]!) && /position/i.test(cells[1]!)) continue;

    const company = cells[0] ?? "";
    const role = cells[1] ?? "";
    const location = cells[2] ?? "";
    const postingCell = cells.find((c) => /https?:\/\//.test(c)) ?? cells[3] ?? "";
    const urlMatch = postingCell.match(/\[.*?\]\((https?:\/\/[^)]+)\)|(https?:\/\/[^\s)]+)/);
    const url = urlMatch?.[1] ?? urlMatch?.[2];
    if (!url || !role) continue;

    rows.push({
      source: source.queueSource,
      company,
      role,
      url: normalizeUrl(url),
      locations: location ? [location] : undefined,
      sourceFeedUrl: source.feedUrl,
    });
  }
  return rows;
}

function parseZipRecruiterHtml(html: string, source: FeedSourceConfig): RawQueueCandidate[] {
  const rows: RawQueueCandidate[] = [];
  const linkRe = /href="(\/jobs\/[^"]+)"[^>]*>[\s\S]*?<[^>]+>([^<]{5,120})<\/a>/gi;
  let match: RegExpExecArray | null;
  while ((match = linkRe.exec(html)) !== null) {
    const path = match[1]!;
    const role = match[2]!.trim();
    if (!/intern|co-?op|new grad|entry level/i.test(role)) continue;
    rows.push({
      source: source.queueSource,
      company: "",
      role,
      url: normalizeUrl(`https://www.ziprecruiter.com${path}`),
      sourceFeedUrl: source.feedUrl,
    });
  }
  return rows;
}

async function fetchSimplifyJson(source: FeedSourceConfig): Promise<RawQueueCandidate[]> {
  const res = await fetchWithTimeout(source.feedUrl);
  if (!res.ok) return [];
  const listings = (await res.json()) as SimplifyListing[];
  return listings
    .filter((d) => d.url && d.is_visible !== false)
    .map((d) => ({
      source: source.queueSource,
      company: d.company_name ?? "",
      role: d.title ?? "",
      url: normalizeUrl(d.url!),
      locations: d.locations,
      sourceFeedUrl: source.feedUrl,
    }));
}

async function fetchFeedSource(source: FeedSourceConfig): Promise<RawQueueCandidate[]> {
  try {
    if (source.format === "simplify-json") {
      return await fetchSimplifyJson(source);
    }

    const res = await fetchWithTimeout(source.feedUrl, {
      headers: { Accept: "text/html,text/markdown,*/*", "User-Agent": "SimplifyClone/1.0" },
    });
    if (!res.ok) return [];

    const body = await res.text();
    if (source.id === "ziprecruiter-health") {
      return parseZipRecruiterHtml(body, source);
    }
    return parseSpeedyApplyMarkdown(body, source);
  } catch {
    return [];
  }
}

export async function fetchAllFeedCandidates(): Promise<{
  bySource: Record<string, RawQueueCandidate[]>;
  stats: Record<string, { scanned: number; kept: number }>;
}> {
  const sorted = [...TOP_FEED_SOURCES].sort((a, b) => a.priority - b.priority);
  const results = await Promise.all(sorted.map((s) => fetchFeedSource(s)));

  const bySource: Record<string, RawQueueCandidate[]> = {};
  const stats: Record<string, { scanned: number; kept: number }> = {};

  sorted.forEach((source, i) => {
    const rows = results[i] ?? [];
    bySource[source.id] = rows;
    stats[source.id] = { scanned: rows.length, kept: rows.length };
  });

  return { bySource, stats };
}

export function flattenFeedCandidates(bySource: Record<string, RawQueueCandidate[]>): RawQueueCandidate[] {
  const seen = new Set<string>();
  const out: RawQueueCandidate[] = [];
  for (const source of TOP_FEED_SOURCES.sort((a, b) => a.priority - b.priority)) {
    for (const row of bySource[source.id] ?? []) {
      const key = normalizeUrl(row.url);
      if (!key || seen.has(key)) continue;
      seen.add(key);
      out.push({ ...row, url: key });
    }
  }
  return out;
}
