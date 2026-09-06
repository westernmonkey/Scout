// docs: Greenhouse https://developers.greenhouse.io/job-board.html
// docs: Lever https://github.com/lever/postings-api
// docs: Ashby https://developers.ashbyhq.com/docs/job-board-api
// docs: SmartRecruiters https://developers.smartrecruiters.com/docs/get-postings
import { fetchWithTimeout } from "./fetch-utils";

const GH_BOARD_RE = /(?:boards|job-boards)\.greenhouse\.io\/([^/]+)\/jobs\/(\d+)/i;
const GH_JID_RE = /[?&]gh_jid=(\d+)/i;
const LEVER_RE = /jobs\.lever\.co\/([^/]+)\/([a-f0-9-]+)/i;
const ASHBY_RE = /jobs\.ashbyhq\.com\/([^/]+)\/([a-f0-9-]+)/i;
const SR_RE = /jobs\.smartrecruiters\.com\/([^/]+)\/(\d+)/i;

async function isGreenhouseJobLive(url: string): Promise<boolean | null> {
  const match = url.match(GH_BOARD_RE);
  const jid = url.match(GH_JID_RE)?.[1];
  const slug = match?.[1];
  const jobId = match?.[2] ?? jid;
  if (!slug || !jobId) return null;
  try {
    const res = await fetchWithTimeout(`https://boards-api.greenhouse.io/v1/boards/${slug}/jobs/${jobId}`);
    return res.ok;
  } catch {
    return null;
  }
}

async function isLeverJobLive(url: string): Promise<boolean | null> {
  const match = url.match(LEVER_RE);
  if (!match) return null;
  const [, slug, postingId] = match;
  try {
    const res = await fetchWithTimeout(`https://api.lever.co/v0/postings/${slug}?mode=json`);
    if (!res.ok) return null;
    const data = (await res.json()) as Array<{ id: string }>;
    if (!Array.isArray(data)) return null;
    return data.some((p) => p.id === postingId);
  } catch {
    return null;
  }
}

async function isAshbyJobLive(url: string): Promise<boolean | null> {
  const match = url.match(ASHBY_RE);
  if (!match) return null;
  const [, slug, jobId] = match;
  try {
    const res = await fetchWithTimeout(`https://api.ashbyhq.com/posting-api/job-board/${slug}`);
    if (!res.ok) return null;
    const data = (await res.json()) as { jobs?: Array<{ id: string; jobUrl?: string }> };
    return (data.jobs ?? []).some((j) => j.id === jobId || (j.jobUrl ?? "").includes(jobId!));
  } catch {
    return null;
  }
}

async function isSmartRecruitersJobLive(url: string): Promise<boolean | null> {
  const match = url.match(SR_RE);
  if (!match) return null;
  const [, slug, ref] = match;
  try {
    const res = await fetchWithTimeout(`https://api.smartrecruiters.com/v1/companies/${slug}/postings/${ref}`);
    return res.ok;
  } catch {
    return null;
  }
}

export async function isJobPostingLive(url: string): Promise<boolean | null> {
  for (const check of [isGreenhouseJobLive, isLeverJobLive, isAshbyJobLive, isSmartRecruitersJobLive]) {
    const result = await check(url);
    if (result !== null) return result;
  }
  return null;
}
