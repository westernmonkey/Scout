import type { RawQueueCandidate } from "@shared/types";
import { ATS_BOARD_SLUGS, type AtsBoardConfig } from "./ats-slugs";
import { fetchWithTimeout, mapWithConcurrency } from "./fetch-utils";
import { isInternTitle, isPhdOpening, NON_US_TITLE_RE } from "./intern-title";
import { TARGET_COMPANIES } from "./target-companies";

/** Supported ATS / job-site platforms (top 10). */
export const ATS_PLATFORMS = [
  "greenhouse",
  "lever",
  "ashby",
  "workday",
  "workable",
  "wellfound",
  "smartrecruiters",
  "icims",
  "ziprecruiter",
  "bamboohr",
] as const;

export type AtsPlatformId = (typeof ATS_PLATFORMS)[number];

interface AtsJob {
  title: string;
  url: string;
  location?: string;
}

async function fetchGreenhouse(slug: string): Promise<AtsJob[]> {
  try {
    const res = await fetchWithTimeout(`https://boards-api.greenhouse.io/v1/boards/${slug}/jobs`);
    if (!res.ok) return [];
    const data = (await res.json()) as { jobs?: Array<{ title: string; absolute_url: string; location?: { name?: string } }> };
    return (data.jobs ?? []).map((j) => ({
      title: j.title,
      url: j.absolute_url,
      location: j.location?.name,
    }));
  } catch {
    return [];
  }
}

async function fetchLever(slug: string): Promise<AtsJob[]> {
  try {
    const res = await fetchWithTimeout(`https://api.lever.co/v0/postings/${slug}?mode=json`);
    if (!res.ok) return [];
    const data = (await res.json()) as Array<{ text: string; hostedUrl: string; categories?: { location?: string } }>;
    if (!Array.isArray(data)) return [];
    return data.map((j) => ({
      title: j.text,
      url: j.hostedUrl,
      location: j.categories?.location,
    }));
  } catch {
    return [];
  }
}

async function fetchAshby(slug: string): Promise<AtsJob[]> {
  try {
    const res = await fetchWithTimeout(`https://api.ashbyhq.com/posting-api/job-board/${slug}`);
    if (!res.ok) return [];
    const data = (await res.json()) as {
      jobs?: Array<{ title: string; jobUrl?: string; externalLink?: string; location?: string }>;
    };
    return (data.jobs ?? [])
      .map((j) => ({
        title: j.title,
        url: j.jobUrl || j.externalLink || "",
        location: j.location || "",
      }))
      .filter((j) => j.url && !NON_US_TITLE_RE.test(`${j.title} ${j.location}`));
  } catch {
    return [];
  }
}

async function fetchWorkday(config: NonNullable<AtsBoardConfig["workday"]>): Promise<AtsJob[]> {
  const { tenant, wdInstance, site } = config;
  const base = `https://${tenant}.${wdInstance}.myworkdayjobs.com/wday/cxs/${tenant}/${site}/jobs`;
  const jobs: AtsJob[] = [];
  let offset = 0;

  try {
    while (offset < 200) {
      const res = await fetchWithTimeout(base, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ appliedFacets: {}, limit: 20, offset, searchText: "intern" }),
      });
      if (!res.ok) break;
      const data = (await res.json()) as { jobPostings?: Array<{ title: string; externalPath: string; locationsText?: string }> };
      const batch = data.jobPostings ?? [];
      for (const job of batch) {
        jobs.push({
          title: job.title,
          url: `https://${tenant}.${wdInstance}.myworkdayjobs.com${job.externalPath}`,
          location: job.locationsText,
        });
      }
      if (batch.length < 20) break;
      offset += 20;
    }
  } catch {
    return [];
  }
  return jobs;
}

async function fetchSmartRecruiters(slug: string): Promise<AtsJob[]> {
  try {
    const res = await fetchWithTimeout(`https://api.smartrecruiters.com/v1/companies/${slug}/postings`);
    if (!res.ok) return [];
    const data = (await res.json()) as { content?: Array<{ name: string; ref: string; location?: { city?: string; region?: string } }> };
    return (data.content ?? []).map((j) => ({
      title: j.name,
      url: `https://jobs.smartrecruiters.com/${slug}/${j.ref}`,
      location: [j.location?.city, j.location?.region].filter(Boolean).join(", "),
    }));
  } catch {
    return [];
  }
}

async function fetchWorkable(slug: string): Promise<AtsJob[]> {
  try {
    const res = await fetchWithTimeout(`https://apply.workable.com/api/v1/widget/accounts/${slug}`);
    if (!res.ok) return [];
    const data = (await res.json()) as {
      jobs?: Array<{ title: string; shortlink: string; location?: { country?: string; city?: string } }>;
    };
    return (data.jobs ?? []).map((j) => ({
      title: j.title,
      url: j.shortlink.startsWith("http") ? j.shortlink : `https://apply.workable.com/j/${j.shortlink}`,
      location: [j.location?.city, j.location?.country].filter(Boolean).join(", "),
    }));
  } catch {
    return [];
  }
}

async function fetchBambooHr(subdomain: string): Promise<AtsJob[]> {
  try {
    const res = await fetchWithTimeout(`https://${subdomain}.bamboohr.com/careers/list`);
    if (!res.ok) return [];
    const data = (await res.json()) as {
      result?: Array<{ jobOpeningName: string; id: number; location?: { city?: string; state?: string } }>;
    };
    return (data.result ?? []).map((j) => ({
      title: j.jobOpeningName,
      url: `https://${subdomain}.bamboohr.com/careers/${j.id}`,
      location: [j.location?.city, j.location?.state].filter(Boolean).join(", "),
    }));
  } catch {
    return [];
  }
}

async function fetchWellfound(slug: string): Promise<AtsJob[]> {
  try {
    const res = await fetchWithTimeout(`https://wellfound.com/company/${slug}/jobs`, {
      headers: { Accept: "text/html", "User-Agent": "SimplifyClone/1.0" },
    });
    if (!res.ok) return [];
    const html = await res.text();
    const jobs: AtsJob[] = [];
    const re = /href="(\/jobs\/[^"]+)"[^>]*>[\s\S]*?<[^>]+>([^<]{5,120})<\/a>/gi;
    let match: RegExpExecArray | null;
    while ((match = re.exec(html)) !== null) {
      jobs.push({
        title: match[2]!.trim(),
        url: `https://wellfound.com${match[1]!}`,
      });
    }
    return jobs;
  } catch {
    return [];
  }
}

async function fetchIcims(config: NonNullable<AtsBoardConfig["icims"]>): Promise<AtsJob[]> {
  const { tenant } = config;
  try {
    const res = await fetchWithTimeout(
      `https://careers-${tenant}.icims.com/jobs/search?mode=xml&searchKeyword=intern&rows=50`,
      { headers: { Accept: "application/xml,text/xml,*/*" } },
    );
    if (!res.ok) return [];
    const xml = await res.text();
    const jobs: AtsJob[] = [];
    const blockRe = /<job>([\s\S]*?)<\/job>/gi;
    let block: RegExpExecArray | null;
    while ((block = blockRe.exec(xml)) !== null) {
      const chunk = block[1]!;
      const title = chunk.match(/<title><!\[CDATA\[([\s\S]*?)\]\]><\/title>|<title>([\s\S]*?)<\/title>/i)?.[1] ??
        chunk.match(/<title><!\[CDATA\[([\s\S]*?)\]\]><\/title>|<title>([\s\S]*?)<\/title>/i)?.[2] ??
        "";
      const link = chunk.match(/<url><!\[CDATA\[([\s\S]*?)\]\]><\/url>|<url>([\s\S]*?)<\/url>/i)?.[1] ??
        chunk.match(/<url><!\[CDATA\[([\s\S]*?)\]\]><\/url>|<url>([\s\S]*?)<\/url>/i)?.[2] ??
        "";
      const location = chunk.match(/<location><!\[CDATA\[([\s\S]*?)\]\]><\/location>|<location>([\s\S]*?)<\/location>/i)?.[1] ??
        chunk.match(/<location><!\[CDATA\[([\s\S]*?)\]\]><\/location>|<location>([\s\S]*?)<\/location>/i)?.[2];
      if (title && link) {
        jobs.push({ title: title.trim(), url: link.trim(), location: location?.trim() });
      }
    }
    return jobs;
  } catch {
    return [];
  }
}

async function fetchBoardJobs(boards: AtsBoardConfig): Promise<AtsJob[]> {
  const fetches: Promise<AtsJob[]>[] = [];
  if (boards.greenhouse) fetches.push(fetchGreenhouse(boards.greenhouse));
  if (boards.lever) fetches.push(fetchLever(boards.lever));
  if (boards.ashby) fetches.push(fetchAshby(boards.ashby));
  if (boards.workday) fetches.push(fetchWorkday(boards.workday));
  if (boards.smartrecruiters) fetches.push(fetchSmartRecruiters(boards.smartrecruiters));
  if (boards.workable) fetches.push(fetchWorkable(boards.workable));
  if (boards.bamboohr) fetches.push(fetchBambooHr(boards.bamboohr));
  if (boards.wellfound) fetches.push(fetchWellfound(boards.wellfound));
  if (boards.icims) fetches.push(fetchIcims(boards.icims));
  const results = await Promise.all(fetches);
  return results.flat();
}

function keepInternJob(job: AtsJob, seen: Set<string>, companyName: string): RawQueueCandidate | null {
  if (isPhdOpening(job.title)) return null;
  if (!isInternTitle(job.title)) return null;
  if (NON_US_TITLE_RE.test(`${job.title} ${job.location ?? ""}`)) return null;
  if (seen.has(job.url)) return null;
  seen.add(job.url);
  return {
    source: "ats",
    company: companyName,
    role: job.title,
    url: job.url,
    locations: job.location ? [job.location] : undefined,
    sourceFeedUrl: job.url,
  };
}

export async function fetchDirectAtsCandidates(): Promise<{
  candidates: RawQueueCandidate[];
  stats: { scanned: number; kept: number };
}> {
  const seen = new Set<string>();
  const candidates: RawQueueCandidate[] = [];
  let scanned = 0;

  const knownBoardCompanies = TARGET_COMPANIES.filter((c) => ATS_BOARD_SLUGS[c.name]);

  await mapWithConcurrency(knownBoardCompanies, 8, async (company) => {
    const boards = ATS_BOARD_SLUGS[company.name]!;
    const jobs = await fetchBoardJobs(boards);
    for (const job of jobs) {
      scanned++;
      const candidate = keepInternJob(job, seen, company.name);
      if (candidate) candidates.push(candidate);
    }
  });

  return { candidates, stats: { scanned, kept: candidates.length } };
}
