import type { AtsBoardConfig } from "./ats-slugs";
import { CAREERS_PAGE_PATHS } from "./ats-slugs";
import type { TargetCompany } from "./target-companies";

const ATS_LINK_RE =
  /https?:\/\/[^"'<>\s]+(?:greenhouse\.io|lever\.co|ashbyhq\.com|myworkdayjobs\.com)[^"'<>\s]*/gi;

const GH_EMBED_RE = /boards\.greenhouse\.io\/embed\/job_board\/js\?for=([a-z0-9_-]+)/i;
const GH_BOARD_RE = /boards\.greenhouse\.io\/([a-z0-9_-]+)(?:\/jobs|\?|$)/i;
const LEVER_RE = /jobs\.lever\.co\/([a-z0-9_-]+)/i;
const LEVER_API_RE = /api\.lever\.co\/v0\/postings\/([a-z0-9_-]+)/i;
const ASHBY_RE = /jobs\.ashbyhq\.com\/([a-z0-9_-]+)/i;
const WORKDAY_RE = /([a-z0-9_-]+)\.(wd[0-9]+)\.myworkdayjobs\.com\/(?:en-US\/)?([^/?#\s]+)/i;

export async function discoverBoardFromCareersPage(
  company: TargetCompany,
): Promise<AtsBoardConfig | null> {
  for (const domain of company.domains) {
    for (const path of CAREERS_PAGE_PATHS) {
      const config = await scrapeCareersUrl(`https://www.${domain}${path}`);
      if (config) return config;
      const configBare = await scrapeCareersUrl(`https://${domain}${path}`);
      if (configBare) return configBare;
    }
  }
  return null;
}

const CAREERS_FETCH_TIMEOUT_MS = 3000;

async function scrapeCareersUrl(url: string): Promise<AtsBoardConfig | null> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), CAREERS_FETCH_TIMEOUT_MS);

  try {
    const res = await fetch(url, {
      headers: { Accept: "text/html", "User-Agent": "SimplifyClone/1.0" },
      redirect: "follow",
      signal: controller.signal,
    });
    if (!res.ok) return null;
    const html = await res.text();
    return parseAtsLinksFromHtml(html);
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

export function parseAtsLinksFromHtml(html: string): AtsBoardConfig | null {
  const config: AtsBoardConfig = {};
  const links = html.match(ATS_LINK_RE) ?? [];

  for (const link of links) {
    const ghEmbed = link.match(GH_EMBED_RE);
    if (ghEmbed?.[1]) config.greenhouse = ghEmbed[1];

    const ghBoard = link.match(GH_BOARD_RE);
    if (ghBoard?.[1] && ghBoard[1] !== "embed") config.greenhouse = ghBoard[1];

    const lever = link.match(LEVER_RE);
    if (lever?.[1]) config.lever = lever[1];

    const leverApi = link.match(LEVER_API_RE);
    if (leverApi?.[1]) config.lever = leverApi[1];

    const ashby = link.match(ASHBY_RE);
    if (ashby?.[1]) config.ashby = ashby[1];

    const wd = link.match(WORKDAY_RE);
    if (wd?.[1] && wd[2] && wd[3]) {
      config.workday = { tenant: wd[1], wdInstance: wd[2], site: wd[3] };
    }
  }

  if (config.greenhouse || config.lever || config.ashby || config.workday) return config;
  return null;
}
