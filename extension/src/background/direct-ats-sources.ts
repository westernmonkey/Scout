import type { RawQueueCandidate } from "@shared/types";
import { ATS_BOARD_SLUGS, type AtsBoardConfig } from "./ats-slugs";
import { discoverBoardFromCareersPage } from "./careers-discovery";
import { isInternTitle, NON_US_TITLE_RE } from "./intern-title";
import { TARGET_COMPANIES } from "./target-companies";

interface AtsJob {
  title: string;
  url: string;
}

async function fetchGreenhouse(slug: string): Promise<AtsJob[]> {
  try {
    const res = await fetch(`https://boards-api.greenhouse.io/v1/boards/${slug}/jobs`);
    if (!res.ok) return [];
    const data = (await res.json()) as { jobs?: Array<{ title: string; absolute_url: string }> };
    return (data.jobs ?? []).map((j) => ({ title: j.title, url: j.absolute_url }));
  } catch {
    return [];
  }
}

async function fetchLever(slug: string): Promise<AtsJob[]> {
  try {
    const res = await fetch(`https://api.lever.co/v0/postings/${slug}?mode=json`);
    if (!res.ok) return [];
    const data = (await res.json()) as Array<{ text: string; hostedUrl: string }>;
    if (!Array.isArray(data)) return [];
    return data.map((j) => ({ title: j.text, url: j.hostedUrl }));
  } catch {
    return [];
  }
}

async function fetchAshby(slug: string): Promise<AtsJob[]> {
  try {
    const res = await fetch(`https://api.ashbyhq.com/posting-api/job-board/${slug}`);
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
      .filter((j) => j.url && !NON_US_TITLE_RE.test(`${j.title} ${j.location}`))
      .map(({ title, url }) => ({ title, url }));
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
    while (offset < 400) {
      const res = await fetch(base, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({
          appliedFacets: {},
          limit: 20,
          offset,
          searchText: "intern",
        }),
      });
      if (!res.ok) break;
      const data = (await res.json()) as {
        jobPostings?: Array<{ title: string; externalPath: string }>;
      };
      const batch = data.jobPostings ?? [];
      for (const job of batch) {
        const url = `https://${tenant}.${wdInstance}.myworkdayjobs.com${job.externalPath}`;
        jobs.push({ title: job.title, url });
      }
      if (batch.length < 20) break;
      offset += 20;
    }
  } catch {
    return [];
  }

  return jobs;
}

async function fetchBoardJobs(boards: AtsBoardConfig): Promise<AtsJob[]> {
  const fetches: Promise<AtsJob[]>[] = [];
  if (boards.greenhouse) fetches.push(fetchGreenhouse(boards.greenhouse));
  if (boards.lever) fetches.push(fetchLever(boards.lever));
  if (boards.ashby) fetches.push(fetchAshby(boards.ashby));
  if (boards.workday) fetches.push(fetchWorkday(boards.workday));
  const results = await Promise.all(fetches);
  return results.flat();
}

function keepInternJob(job: AtsJob, seen: Set<string>, companyName: string): RawQueueCandidate | null {
  if (!isInternTitle(job.title)) return null;
  if (seen.has(job.url)) return null;
  seen.add(job.url);
  return {
    source: "jobright",
    company: companyName,
    role: job.title,
    url: job.url,
  };
}

export async function fetchDirectAtsCandidates(): Promise<{
  candidates: RawQueueCandidate[];
  stats: { scanned: number; kept: number };
}> {
  const seen = new Set<string>();
  const candidates: RawQueueCandidate[] = [];
  let scanned = 0;
  const discovered = new Map<string, AtsBoardConfig>();

  for (const company of TARGET_COMPANIES) {
    let boards = ATS_BOARD_SLUGS[company.name];
    if (!boards) {
      if (!discovered.has(company.name)) {
        const found = await discoverBoardFromCareersPage(company);
        if (found) discovered.set(company.name, found);
      }
      boards = discovered.get(company.name);
    }
    if (!boards) continue;

    const jobs = await fetchBoardJobs(boards);
    for (const job of jobs) {
      scanned++;
      const candidate = keepInternJob(job, seen, company.name);
      if (candidate) candidates.push(candidate);
    }
  }

  return { candidates, stats: { scanned, kept: candidates.length } };
}
