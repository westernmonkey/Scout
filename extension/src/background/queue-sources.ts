import type { RawQueueCandidate } from "@shared/types";
import { normalizeUrl } from "@shared/queue";
import { fetchDirectAtsCandidates } from "./direct-ats-sources";
import { isHealthcareCandidate, isUsLocation, shouldExcludeFromQueue } from "./healthcare-filter";
import { isInternTitle, isPhdOpening } from "./intern-title";
import { inferCompanyFromUrl, resolveTargetCompany } from "./target-companies";
import { isJobPostingLive } from "./job-liveness";
import { fetchAllFeedCandidates, TOP_FEED_SOURCES } from "./source-registry";
import { getSettings, type ScoutSettings } from "../lib/storage";

const RADAR_API = "http://127.0.0.1:8400/api/jobs?status=matched";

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

function withResolvedCompany(candidate: RawQueueCandidate): RawQueueCandidate {
  const resolved = resolveTargetCompany(candidate);
  if (!resolved) return candidate;
  return {
    ...candidate,
    company: candidate.company.trim() ? candidate.company : resolved.name,
  };
}

function prefilterCandidates(
  raw: RawQueueCandidate[],
  settings: ScoutSettings,
): { kept: RawQueueCandidate[]; scanned: number } {
  let scanned = 0;
  const kept: RawQueueCandidate[] = [];

  for (const c of raw) {
    scanned++;
    if (isPhdOpening(c.role)) continue;
    if (!isInternTitle(c.role)) continue;
    if (settings.usOnlyFilterEnabled && !isUsLocation(c.locations)) continue;
    if (settings.fintechExcludeEnabled && shouldExcludeFromQueue(c)) continue;
    if (
      settings.healthcareFilterEnabled
      && !isHealthcareCandidate({ company: c.company, role: c.role, url: c.url, source: c.source })
    ) {
      continue;
    }
    kept.push(withResolvedCompany(c));
  }

  return { kept, scanned };
}

function filterTargetCandidates(
  candidates: RawQueueCandidate[],
  settings: ScoutSettings,
): SourceFetchResult {
  const { kept, scanned } = prefilterCandidates(candidates, settings);
  return { candidates: kept, stats: { scanned, kept: kept.length } };
}

const WORKDAY_URL_RE =
  /^https?:\/\/([a-z0-9_-]+)\.(wd[0-9]+)\.myworkdayjobs\.com\/(?:[a-z]{2}-[A-Z]{2}\/)?([^/]+)\/job\/.*_([A-Z]+[0-9-]+[0-9]+)$/i;

async function isWorkdayJobAlive(url: string): Promise<boolean | null> {
  const match = url.match(WORKDAY_URL_RE);
  if (!match) return null;
  const [, tenant, wdInstance, site, reqId] = match;

  try {
    const res = await fetch(
      `https://${tenant}.${wdInstance}.myworkdayjobs.com/wday/cxs/${tenant}/${site}/jobs`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ appliedFacets: {}, limit: 20, offset: 0, searchText: reqId }),
      },
    );
    if (!res.ok) return null;
    const data = (await res.json()) as { jobPostings?: Array<{ bulletFields?: string[] }> };
    return (data.jobPostings ?? []).some((j) => (j.bulletFields ?? []).includes(reqId!));
  } catch {
    return null;
  }
}

async function isLikelyReachable(url: string, source: RawQueueCandidate["source"]): Promise<boolean> {
  if (source === "ats") return true;
  if (/jobright\.ai/i.test(url)) return false;

  const apiLive = await isJobPostingLive(url);
  if (apiLive !== null) return apiLive;

  const workdayAlive = await isWorkdayJobAlive(url);
  if (workdayAlive !== null) return workdayAlive;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), URL_CHECK_TIMEOUT_MS);

  try {
    const res = await fetch(url, { method: "GET", redirect: "follow", signal: controller.signal });
    if (res.status === 404 || res.status === 410) return false;
    if (res.status >= 500) return false;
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

async function verifyReachableCandidates(candidates: RawQueueCandidate[]): Promise<RawQueueCandidate[]> {
  const checks = await Promise.all(
    candidates.map(async (candidate) => ({
      candidate,
      ok: await isLikelyReachable(candidate.url, candidate.source),
    })),
  );
  return checks.filter((c) => c.ok).map((c) => c.candidate);
}

async function verifySourceResult(result: SourceFetchResult): Promise<SourceFetchResult> {
  const candidates = await verifyReachableCandidates(result.candidates);
  return {
    candidates,
    stats: { scanned: result.stats.scanned, kept: candidates.length },
  };
}

export async function fetchRadarCandidates(settings: ScoutSettings): Promise<SourceFetchResult> {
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
        locations: j.location ? [j.location] : undefined,
      }));
    return filterTargetCandidates(raw, settings);
  } catch {
    return { candidates: [], stats: { scanned: 0, kept: 0 } };
  }
}

export async function fetchFeedCandidates(
  settings: ScoutSettings,
): Promise<SourceFetchResult & { feedBreakdown: Record<string, SourceFetchStats> }> {
  const { bySource } = await fetchAllFeedCandidates();
  const feedBreakdown: Record<string, SourceFetchStats> = {};
  const keptAll: RawQueueCandidate[] = [];
  const seen = new Set<string>();

  for (const source of TOP_FEED_SOURCES) {
    const raw = bySource[source.id] ?? [];
    const { kept, scanned } = prefilterCandidates(raw, settings);
    feedBreakdown[source.id] = { scanned, kept: kept.length };
    for (const candidate of kept) {
      const key = normalizeUrl(candidate.url);
      if (!key || seen.has(key)) continue;
      seen.add(key);
      keptAll.push({ ...candidate, url: key });
    }
  }

  return {
    candidates: keptAll,
    stats: {
      scanned: Object.values(feedBreakdown).reduce((sum, s) => sum + s.scanned, 0),
      kept: keptAll.length,
    },
    feedBreakdown,
  };
}

export async function fetchManualCandidates(storedUrls: string[]): Promise<SourceFetchResult> {
  // Pasted direct links are intentional — keep them all, no intern/US/healthcare prefilter.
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
  return { candidates: raw, stats: { scanned: raw.length, kept: raw.length } };
}

export interface BuildCandidatesResult {
  radar: RawQueueCandidate[];
  feeds: RawQueueCandidate[];
  directAts: RawQueueCandidate[];
  manual: RawQueueCandidate[];
  filterStats: {
    radar: SourceFetchStats;
    feeds: SourceFetchStats;
    directAts: SourceFetchStats;
    manual: SourceFetchStats;
    feedBreakdown: Record<string, SourceFetchStats>;
    totalScanned: number;
    totalKept: number;
  };
}

export async function buildAllCandidates(manualUrls: string[]): Promise<BuildCandidatesResult> {
  const settings = await getSettings();
  const [radarFetched, feedsFetched, directAtsFetched] = await Promise.all([
    fetchRadarCandidates(settings),
    fetchFeedCandidates(settings),
    fetchDirectAtsCandidates(),
  ]);
  const manualFetched = await fetchManualCandidates(manualUrls);

  const [radarResult, feedsResult, directAtsResult, manualResult] = await Promise.all([
    verifySourceResult(radarFetched),
    verifySourceResult(feedsFetched),
    (async () => {
      const filtered = prefilterCandidates(directAtsFetched.candidates, settings);
      return verifySourceResult({
        candidates: filtered.kept,
        stats: { scanned: directAtsFetched.stats.scanned, kept: filtered.kept.length },
      });
    })(),
    // Manual pasted URLs are kept as-is (no liveness drop).
    Promise.resolve(manualFetched),
  ]);

  const filterStats = {
    radar: radarResult.stats,
    feeds: feedsResult.stats,
    directAts: directAtsResult.stats,
    manual: manualResult.stats,
    feedBreakdown: feedsFetched.feedBreakdown,
    totalScanned:
      radarResult.stats.scanned +
      feedsResult.stats.scanned +
      directAtsResult.stats.scanned +
      manualResult.stats.scanned,
    totalKept:
      radarResult.stats.kept +
      feedsResult.stats.kept +
      directAtsResult.stats.kept +
      manualResult.stats.kept,
  };

  return {
    radar: radarResult.candidates,
    feeds: feedsResult.candidates,
    directAts: directAtsResult.candidates,
    manual: manualResult.candidates,
    filterStats,
  };
}
