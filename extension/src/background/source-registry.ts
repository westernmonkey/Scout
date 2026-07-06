import { normalizeUrl } from "@shared/queue";
import type { RawQueueCandidate } from "@shared/types";
import { fetchWithTimeout } from "./fetch-utils";

export interface FeedSourceConfig {
  id: string;
  name: string;
  feedUrl: string;
  format: "simplify-json" | "speedyapply-md" | "zapply-md" | "jobright-md";
  queueSource: RawQueueCandidate["source"];
  priority: number;
}

/** Product & Healthcare-first internship feeds (priority order). */
export const TOP_FEED_SOURCES: FeedSourceConfig[] = [
  {
    id: "jobright-pm",
    name: "Jobright PM Internships 2026",
    feedUrl:
      "https://raw.githubusercontent.com/jobright-ai/2026-Product-Management-Internship/main/README.md",
    format: "jobright-md",
    queueSource: "jobright-pm",
    priority: 1,
  },
  {
    id: "zapply-healthcare",
    name: "Zapply Healthcare Jobs 2026",
    feedUrl:
      "https://raw.githubusercontent.com/zapplyjobs/New-Grad-Healthcare-Jobs-2026/main/README.md",
    format: "zapply-md",
    queueSource: "ziprecruiter",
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
    id: "zapply-internships",
    name: "Zapply Internships 2026",
    feedUrl: "https://raw.githubusercontent.com/zapplyjobs/Internships-2026/main/README.md",
    format: "zapply-md",
    queueSource: "jobright-feed",
    priority: 4,
  },
  {
    id: "simplify",
    name: "SimplifyJobs Summer2026",
    feedUrl:
      "https://raw.githubusercontent.com/SimplifyJobs/Summer2026-Internships/dev/.github/scripts/listings.json",
    format: "simplify-json",
    queueSource: "simplify",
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

const ATS_APPLY_HOST =
  /greenhouse\.io|lever\.co|ashbyhq\.com|myworkdayjobs\.com|smartrecruiters\.com|workable\.com|icims\.com|bamboohr\.com|oraclecloud\.com|amazon\.jobs|ashbyhq\.com/i;

function stripHtml(text: string): string {
  return text
    .replace(/<[^>]+>/g, " ")
    .replace(/\*\*/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function extractUrls(cell: string): string[] {
  const urls: string[] = [];
  const patterns = [/\((https?:\/\/[^)]+)\)/g, /href="(https?:\/\/[^"]+)"/g, /(https?:\/\/[^\s)]+)/g];
  for (const re of patterns) {
    let match: RegExpExecArray | null;
    while ((match = re.exec(cell)) !== null) {
      const url = match[1] ?? match[0];
      if (url && !urls.includes(url)) urls.push(url);
    }
  }
  return urls;
}

function pickApplyUrl(cells: string[]): string | undefined {
  for (const cell of cells) {
    for (const url of extractUrls(cell)) {
      if (ATS_APPLY_HOST.test(url)) return url;
    }
  }
  for (let i = cells.length - 1; i >= 0; i--) {
    const urls = extractUrls(cells[i]!);
    if (urls.length) return urls[urls.length - 1];
  }
  return undefined;
}

function extractCompanyName(cell: string): string {
  const strong = cell.match(/<strong>([^<]+)<\/strong>/i)?.[1];
  if (strong) return stripHtml(strong);
  const mdBold = cell.match(/\*\*\[([^\]]+)\]/);
  if (mdBold) return mdBold[1]!.trim();
  const mdPlain = cell.match(/\*\*([^*]+)\*\*/);
  if (mdPlain) return mdPlain[1]!.trim();
  return stripHtml(cell);
}

function parseMarkdownJobTable(md: string, source: FeedSourceConfig): RawQueueCandidate[] {
  const rows: RawQueueCandidate[] = [];
  for (const line of md.split("\n")) {
    if (!line.startsWith("|")) continue;
    if (/^\|\s*-+\s*\|/.test(line)) continue;
    const cells = line.split("|").map((c) => c.trim()).filter(Boolean);
    if (cells.length < 3) continue;
    if (/company/i.test(cells[0]!) && /(position|role|job title)/i.test(cells[1]!)) continue;
    if (cells[0] === "↳") continue;

    const company = extractCompanyName(cells[0] ?? "");
    const role = stripHtml(cells[1] ?? "");
    const location = stripHtml(cells[2] ?? "");
    const url = pickApplyUrl(cells.slice(3));
    if (!url || !role) continue;
    if (/jobright\.ai/i.test(url)) continue;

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

function parseJobrightMarkdown(md: string, source: FeedSourceConfig): RawQueueCandidate[] {
  const rows: RawQueueCandidate[] = [];
  for (const line of md.split("\n")) {
    if (!line.startsWith("|")) continue;
    if (/^\|\s*-+\s*\|/.test(line)) continue;
    const cells = line.split("|").map((c) => c.trim()).filter(Boolean);
    if (cells.length < 4) continue;
    if (/company/i.test(cells[0]!) && /job title/i.test(cells[1]!)) continue;
    if (cells[0] === "↳") continue;

    const company = extractCompanyName(cells[0] ?? "");
    const roleCell = cells[1] ?? "";
    const role = stripHtml(roleCell.replace(/\*\*\[([^\]]+)\]\([^)]+\)\*\*/g, "$1"));
    const location = stripHtml(cells[2] ?? "");
    const titleUrls = extractUrls(roleCell);
    const applyUrl = titleUrls.find((u) => !/jobright\.ai/i.test(u)) ?? titleUrls[0];
    if (!applyUrl || !role || /jobright\.ai/i.test(applyUrl)) continue;

    rows.push({
      source: source.queueSource,
      company,
      role,
      url: normalizeUrl(applyUrl),
      locations: location ? [location] : undefined,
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
    .filter((d) => d.url && d.is_visible !== false && d.active === true)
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
    if (source.format === "jobright-md") return parseJobrightMarkdown(body, source);
    if (source.format === "zapply-md" || source.format === "speedyapply-md") {
      return parseMarkdownJobTable(body, source);
    }
    return [];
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
