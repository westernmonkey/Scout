// docs: SimplifyJobs listings.json https://github.com/SimplifyJobs/Summer2026-Internships
// docs: Jobright / Zapply markdown tables from their public GitHub READMEs
import { FEED_SOURCES } from "../../config";
import { normalizeUrl } from "../../core/queue";
import type { QueueSource, RawQueueCandidate } from "../../core/types";
import { fetchWithTimeout } from "./fetch-utils";

interface SimplifyListing {
  company_name?: string;
  title?: string;
  url?: string;
  locations?: string[];
  active?: boolean;
  is_visible?: boolean;
  date_posted?: number;
  date_updated?: number;
}

const ATS_APPLY_HOST =
  /greenhouse\.io|lever\.co|ashbyhq\.com|myworkdayjobs\.com|smartrecruiters\.com|workable\.com|icims\.com|bamboohr\.com|oraclecloud\.com|amazon\.jobs|jobright\.ai/i;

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

function parsePostedDate(raw: string): string | undefined {
  const cleaned = stripHtml(raw);
  if (!cleaned) return undefined;
  const t = Date.parse(cleaned);
  if (Number.isNaN(t)) return undefined;
  return new Date(t).toISOString();
}

export function parseMarkdownJobTable(
  md: string,
  source: QueueSource,
  feedUrl: string,
): RawQueueCandidate[] {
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

    rows.push({
      source,
      company,
      role,
      url: normalizeUrl(url),
      locations: location ? [location] : undefined,
      sourceFeedUrl: feedUrl,
      postedAt: parsePostedDate(cells[cells.length - 1] ?? ""),
    });
  }
  return rows;
}

export function parseJobrightMarkdown(md: string, source: QueueSource, feedUrl: string): RawQueueCandidate[] {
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
    // Prefer ATS apply links when present; otherwise keep the Jobright title link.
    const applyUrl =
      titleUrls.find((u) => ATS_APPLY_HOST.test(u) && !/jobright\.ai/i.test(u)) ??
      titleUrls.find((u) => /jobright\.ai/i.test(u)) ??
      titleUrls[0];
    if (!applyUrl || !role) continue;

    rows.push({
      source,
      company,
      role,
      url: normalizeUrl(applyUrl),
      locations: location ? [location] : undefined,
      sourceFeedUrl: feedUrl,
      postedAt: parsePostedDate(cells[cells.length - 1] ?? ""),
    });
  }
  return rows;
}

async function fetchSimplifyJson(feedUrl: string, source: QueueSource): Promise<RawQueueCandidate[]> {
  const res = await fetchWithTimeout(feedUrl);
  if (!res.ok) return [];
  const listings = (await res.json()) as SimplifyListing[];
  return listings
    .filter((d) => d.url && d.is_visible !== false && d.active === true)
    .map((d) => ({
      source,
      company: d.company_name ?? "",
      role: d.title ?? "",
      url: normalizeUrl(d.url!),
      locations: d.locations,
      sourceFeedUrl: feedUrl,
      postedAt:
        typeof d.date_posted === "number"
          ? new Date(d.date_posted * 1000).toISOString()
          : typeof d.date_updated === "number"
            ? new Date(d.date_updated * 1000).toISOString()
            : undefined,
    }));
}

export async function fetchAllFeedCandidates(): Promise<{
  candidates: RawQueueCandidate[];
  scanned: number;
}> {
  const results = await Promise.all(
    FEED_SOURCES.map(async (source) => {
      try {
        if (source.format === "simplify-json") {
          return await fetchSimplifyJson(source.feedUrl, source.queueSource);
        }
        const res = await fetchWithTimeout(source.feedUrl, {
          headers: { Accept: "text/html,text/markdown,*/*" },
        });
        if (!res.ok) return [];
        const body = await res.text();
        if (source.format === "jobright-md") {
          return parseJobrightMarkdown(body, source.queueSource, source.feedUrl);
        }
        return parseMarkdownJobTable(body, source.queueSource, source.feedUrl);
      } catch {
        return [];
      }
    }),
  );

  const seen = new Set<string>();
  const candidates: RawQueueCandidate[] = [];
  let scanned = 0;
  for (const rows of results) {
    scanned += rows.length;
    for (const row of rows) {
      const key = normalizeUrl(row.url);
      if (!key || seen.has(key)) continue;
      seen.add(key);
      candidates.push({ ...row, url: key });
    }
  }
  return { candidates, scanned };
}
