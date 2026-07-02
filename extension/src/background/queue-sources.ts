import type { RawQueueCandidate } from "@shared/types";
import { normalizeUrl } from "@shared/queue";
import { inferCompanyFromUrl, isTargetCompany, resolveTargetCompany } from "./target-companies";

const RADAR_API = "http://127.0.0.1:8400/api/jobs?status=matched";

const SIMPLIFY_FEEDS = [
  "https://raw.githubusercontent.com/SimplifyJobs/Summer2026-Internships/dev/.github/scripts/listings.json",
  "https://raw.githubusercontent.com/SimplifyJobs/Summer2026-Internships/dev/.github/scripts/listings-offseason.json",
];

const US_HINT = /remote|united states|usa|u\.s\.|,\s*[a-z]{2}\b|new york|san francisco|boston|chicago|austin|seattle|madison|overland park|san diego/i;
const NON_US = /canada|united kingdom|india|singapore|germany|france|australia|\buk\b|britain|ontario|quebec|british columbia|vancouver, bc|markham, on|germany|yeovil|crawley|bracknell|solihull|neukirchen|gloucester, uk/i;
const INTERN_HINT = /intern|co-?op|coop|new grad|entry level/i;

const ATS_HOST_RE = /(myworkdayjobs\.com|greenhouse\.io|lever\.co|smartrecruiters\.com|ashbyhq\.com)$/i;
const URL_CHECK_TIMEOUT_MS = 7000;

export interface SourceFetchStats {
  scanned: number;
  kept: number;
}

export interface SourceFetchResult {
  candidates: RawQueueCandidate[];
  stats: SourceFetchStats;
}

interface RadarJob {
  title?: string;
  company_name?: string;
  url?: string;
  location?: string;
}

interface SimplifyListing {
  id?: string;
  company_name?: string;
  title?: string;
  url?: string;
  locations?: string[];
  active?: boolean;
  is_visible?: boolean;
}

function withResolvedCompany(candidate: RawQueueCandidate): RawQueueCandidate {
  const resolved = resolveTargetCompany(candidate);
  if (!resolved) return candidate;
  return {
    ...candidate,
    company: candidate.company.trim() ? candidate.company : resolved.name,
  };
}

function filterTargetCandidates(candidates: RawQueueCandidate[]): SourceFetchResult {
  const filtered = candidates.filter((c) => isTargetCompany(c)).map(withResolvedCompany);
  return {
    candidates: filtered,
    stats: { scanned: candidates.length, kept: filtered.length },
  };
}

function isAtsHost(url: string): boolean {
  try {
    return ATS_HOST_RE.test(new URL(url).hostname.replace(/^www\./, ""));
  } catch {
    return false;
  }
}

async function isLikelyReachable(url: string): Promise<boolean> {
  if (!isAtsHost(url)) return true;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), URL_CHECK_TIMEOUT_MS);

  try {
    const res = await fetch(url, { method: "HEAD", redirect: "follow", signal: controller.signal });
    if (res.status === 404 || res.status === 410) return false;
    if (res.status >= 500) return false;
    return true;
  } catch {
    return false;
  } finally {
    clearTimeout(timeout);
  }
}

async function verifyReachableCandidates(candidates: RawQueueCandidate[]): Promise<RawQueueCandidate[]> {
  const checks = await Promise.all(candidates.map(async (candidate) => ({
    candidate,
    ok: await isLikelyReachable(candidate.url),
  })));
  return checks.filter((c) => c.ok).map((c) => c.candidate);
}

async function verifySourceResult(result: SourceFetchResult): Promise<SourceFetchResult> {
  const candidates = await verifyReachableCandidates(result.candidates);
  return {
    candidates,
    stats: {
      scanned: result.stats.scanned,
      kept: candidates.length,
    },
  };
}

export async function fetchRadarCandidates(): Promise<SourceFetchResult> {
  try {
    const res = await fetch(RADAR_API);
    if (!res.ok) return { candidates: [], stats: { scanned: 0, kept: 0 } };
    const jobs = (await res.json()) as RadarJob[];
    const raw = jobs
      .filter((j) => j.url)
      .map((j) => ({
        source: "radar" as const,
        company: j.company_name || "",
        role: j.title || "",
        url: normalizeUrl(j.url!),
      }));
    return filterTargetCandidates(raw);
  } catch {
    return { candidates: [], stats: { scanned: 0, kept: 0 } };
  }
}

function simplifyIsUs(locations: string[] | undefined): boolean {
  if (!locations?.length) return true;
  const joined = locations.join(" ; ");
  if (NON_US.test(joined)) return false;
  return US_HINT.test(joined) || !NON_US.test(joined);
}

export async function fetchSimplifyCandidates(): Promise<SourceFetchResult> {
  const raw: RawQueueCandidate[] = [];
  const seen = new Set<string>();
  let scanned = 0;

  for (const feed of SIMPLIFY_FEEDS) {
    try {
      const res = await fetch(feed);
      if (!res.ok) continue;
      const listings = (await res.json()) as SimplifyListing[];
      for (const d of listings) {
        if (d.active === false) continue;
        if (d.is_visible === false) continue;
        const title = d.title || "";
        const company = d.company_name || "";
        const url = d.url ? normalizeUrl(d.url) : "";
        if (!url || seen.has(url)) continue;
        if (!INTERN_HINT.test(title)) continue;
        scanned++;
        if (!isTargetCompany({ company, url })) continue;
        if (!simplifyIsUs(d.locations)) continue;
        seen.add(url);
        raw.push({ source: "simplify", company, role: title, url });
      }
    } catch {
      continue;
    }
  }
  return {
    candidates: raw.map(withResolvedCompany),
    stats: { scanned, kept: raw.length },
  };
}

export async function fetchManualCandidates(storedUrls: string[]): Promise<SourceFetchResult> {
  const raw = storedUrls.map((url) => {
    const normalized = normalizeUrl(url);
    const inferred = inferCompanyFromUrl(normalized);
    return {
      source: "jobright" as const,
      company: inferred,
      role: "",
      url: normalized,
    };
  });
  return filterTargetCandidates(raw);
}

export interface BuildCandidatesResult {
  radar: RawQueueCandidate[];
  simplify: RawQueueCandidate[];
  manual: RawQueueCandidate[];
  filterStats: {
    radar: SourceFetchStats;
    simplify: SourceFetchStats;
    manual: SourceFetchStats;
    totalScanned: number;
    totalKept: number;
  };
}

export async function buildAllCandidates(manualUrls: string[]): Promise<BuildCandidatesResult> {
  const [radarFetched, simplifyFetched] = await Promise.all([
    fetchRadarCandidates(),
    fetchSimplifyCandidates(),
  ]);
  const manualFetched = await fetchManualCandidates(manualUrls);

  const [radarResult, simplifyResult, manualResult] = await Promise.all([
    verifySourceResult(radarFetched),
    verifySourceResult(simplifyFetched),
    verifySourceResult(manualFetched),
  ]);

  const filterStats = {
    radar: radarResult.stats,
    simplify: simplifyResult.stats,
    manual: manualResult.stats,
    totalScanned:
      radarResult.stats.scanned + simplifyResult.stats.scanned + manualResult.stats.scanned,
    totalKept:
      radarResult.stats.kept + simplifyResult.stats.kept + manualResult.stats.kept,
  };

  return {
    radar: radarResult.candidates,
    simplify: simplifyResult.candidates,
    manual: manualResult.candidates,
    filterStats,
  };
}
