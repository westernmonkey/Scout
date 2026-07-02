import type { RawQueueCandidate } from "@shared/types";
import { normalizeUrl } from "@shared/queue";

const RADAR_API = "http://127.0.0.1:8400/api/jobs?status=matched";

const SIMPLIFY_FEEDS = [
  "https://raw.githubusercontent.com/SimplifyJobs/Summer2026-Internships/dev/.github/scripts/listings.json",
  "https://raw.githubusercontent.com/SimplifyJobs/Summer2026-Internships/dev/.github/scripts/listings-offseason.json",
];

const HEALTH_HINTS = /health|medic|pharma|clinic|hospital|patient|biotech|biomed|care|dental|medicaid|medicare/i;
const US_HINT = /remote|united states|usa|u\.s\.|,\s*[a-z]{2}\b|new york|san francisco|boston|chicago|austin|seattle|madison/i;
const NON_US = /canada|united kingdom|india|singapore|germany|france|australia/i;
const INTERN_HINT = /intern|co-?op|coop|new grad|entry level/i;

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

export async function fetchRadarCandidates(): Promise<RawQueueCandidate[]> {
  try {
    const res = await fetch(RADAR_API);
    if (!res.ok) return [];
    const jobs = (await res.json()) as RadarJob[];
    return jobs
      .filter((j) => j.url)
      .map((j) => ({
        source: "radar" as const,
        company: j.company_name || "",
        role: j.title || "",
        url: normalizeUrl(j.url!),
      }));
  } catch {
    return [];
  }
}

function simplifyIsUs(locations: string[] | undefined): boolean {
  if (!locations?.length) return true;
  const joined = locations.join(" ; ");
  if (NON_US.test(joined)) return false;
  return US_HINT.test(joined) || !NON_US.test(joined);
}

export async function fetchSimplifyCandidates(): Promise<RawQueueCandidate[]> {
  const out: RawQueueCandidate[] = [];
  const seen = new Set<string>();

  for (const feed of SIMPLIFY_FEEDS) {
    try {
      const res = await fetch(feed);
      if (!res.ok) continue;
      const listings = (await res.json()) as SimplifyListing[];
      for (const d of listings) {
        if (d.active === false || d.is_visible === false) continue;
        const title = d.title || "";
        const company = d.company_name || "";
        if (!INTERN_HINT.test(title)) continue;
        if (!HEALTH_HINT.test(`${company} ${title}`)) continue;
        if (!simplifyIsUs(d.locations)) continue;
        const url = d.url ? normalizeUrl(d.url) : "";
        if (!url || seen.has(url)) continue;
        seen.add(url);
        out.push({ source: "simplify", company, role: title, url });
      }
    } catch {
      continue;
    }
  }
  return out;
}

export async function fetchManualCandidates(storedUrls: string[]): Promise<RawQueueCandidate[]> {
  return storedUrls.map((url) => ({
    source: "jobright" as const,
    company: "",
    role: "",
    url: normalizeUrl(url),
  }));
}

export async function buildAllCandidates(manualUrls: string[]): Promise<{
  radar: RawQueueCandidate[];
  simplify: RawQueueCandidate[];
  manual: RawQueueCandidate[];
}> {
  const [radar, simplify] = await Promise.all([
    fetchRadarCandidates(),
    fetchSimplifyCandidates(),
  ]);
  const manual = await fetchManualCandidates(manualUrls);
  return { radar, simplify, manual };
}
