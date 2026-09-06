/** All constants in one place. */

export const VERSION = "0.2.0";

export const STORAGE_KEYS = {
  profile: "userProfile",
  settings: "scoutSettings",
  queue: "internshipQueue",
  manualUrls: "manualJobUrls",
  resumeFile: "storedResumeFile",
  applicationLog: "applicationLog",
  openRouterKey: "openRouterApiKey",
  schoolsCache: "usSchoolsCache",
} as const;

export const LIMITS = {
  resumeFileBytes: 8 * 1024 * 1024,
  applicationLog: 200,
  jdExcerpt: 4000,
  aiPromptExcerpt: 2500,
  aiMaxTokens: 220,
} as const;

export const TIMEOUTS = {
  fetchMs: 8000,
  urlCheckMs: 7000,
  injectWaitMs: 150,
  frameCacheMs: 90_000,
} as const;

export const MATCH = {
  confidenceAutofill: 0.72,
  confidenceReview: 0.45,
  schoolBigram: 0.8,
} as const;

export const QUEUE_PAGE = "src/ui/queue/index.html";

export const AI = {
  openRouterUrl: "https://openrouter.ai/api/v1/chat/completions",
  defaultModel: "openai/gpt-4o-mini",
} as const;

/** docs: https://github.com/Hipo/university-domains-list */
export const SCHOOLS_JSON_URL =
  "https://raw.githubusercontent.com/Hipo/university-domains-list/master/world_universities_and_domains.json";

/** Public internship feeds fetched in the browser when you click Build Queue. */
export const FEED_SOURCES = [
  {
    id: "simplify-2026",
    name: "SimplifyJobs Summer 2026",
    feedUrl:
      "https://raw.githubusercontent.com/SimplifyJobs/Summer2026-Internships/dev/.github/scripts/listings.json",
    format: "simplify-json" as const,
    queueSource: "simplify" as const,
  },
  {
    id: "simplify-2027",
    name: "SimplifyJobs Summer 2027",
    feedUrl:
      "https://raw.githubusercontent.com/SimplifyJobs/Summer2027-Internships/dev/.github/scripts/listings.json",
    format: "simplify-json" as const,
    queueSource: "simplify" as const,
  },
  {
    id: "jobright-swe",
    name: "Jobright SWE Internships",
    feedUrl:
      "https://raw.githubusercontent.com/jobright-ai/2026-Software-Engineer-Internship/main/README.md",
    format: "jobright-md" as const,
    queueSource: "jobright-swe" as const,
  },
  {
    id: "jobright-data",
    name: "Jobright Data Analysis Internships",
    feedUrl:
      "https://raw.githubusercontent.com/jobright-ai/2026-Data-Analysis-Internship/main/README.md",
    format: "jobright-md" as const,
    queueSource: "jobright-data" as const,
  },
  {
    id: "jobright-pm",
    name: "Jobright PM Internships",
    feedUrl:
      "https://raw.githubusercontent.com/jobright-ai/2026-Product-Management-Internship/main/README.md",
    format: "jobright-md" as const,
    queueSource: "jobright-pm" as const,
  },
  {
    id: "zapply-internships",
    name: "Zapply Internships",
    feedUrl: "https://raw.githubusercontent.com/zapplyjobs/Internships-2026/main/README.md",
    format: "zapply-md" as const,
    queueSource: "jobright-feed" as const,
  },
] as const;

export const ATS_HOST_PATTERNS: Array<{
  ats: string;
  hostRe: RegExp;
  frameRe?: RegExp;
}> = [
  { ats: "greenhouse", hostRe: /greenhouse\.io/i, frameRe: /greenhouse\.io/i },
  { ats: "lever", hostRe: /lever\.co/i, frameRe: /lever\.co/i },
  { ats: "ashby", hostRe: /ashbyhq\.com/i, frameRe: /ashbyhq\.com/i },
  { ats: "workday", hostRe: /myworkdayjobs\.com|workday\.com/i, frameRe: /myworkdayjobs\.com/i },
  { ats: "smartrecruiters", hostRe: /smartrecruiters\.com/i, frameRe: /smartrecruiters\.com/i },
  { ats: "icims", hostRe: /icims\.com/i, frameRe: /icims\.com/i },
  { ats: "taleo", hostRe: /taleo\.net/i },
  { ats: "bamboohr", hostRe: /bamboohr\.com/i },
  { ats: "workable", hostRe: /workable\.com/i },
  { ats: "jobvite", hostRe: /jobvite\.com/i },
  { ats: "recruitee", hostRe: /recruitee\.com/i },
  { ats: "paylocity", hostRe: /paylocity\.com/i },
  {
    ats: "paycor",
    hostRe: /recruitingbypaycor\.com|applytojob\.com|paycor\.com/i,
  },
];

/** Content-script match patterns for known ATS hosts (embeds + career pages). */
export const ATS_CONTENT_MATCHES = [
  "https://*.greenhouse.io/*",
  "https://boards.greenhouse.io/*",
  "https://job-boards.greenhouse.io/*",
  "https://*.lever.co/*",
  "https://jobs.lever.co/*",
  "https://*.ashbyhq.com/*",
  "https://jobs.ashbyhq.com/*",
  "https://*.myworkdayjobs.com/*",
  "https://*.smartrecruiters.com/*",
  "https://jobs.smartrecruiters.com/*",
  "https://*.icims.com/*",
  "https://*.taleo.net/*",
  "https://*.bamboohr.com/*",
  "https://*.workable.com/*",
  "https://apply.workable.com/*",
  "https://*.jobvite.com/*",
  "https://*.recruitee.com/*",
  "https://*.paylocity.com/*",
  "https://*.recruitingbypaycor.com/*",
  "https://*.applytojob.com/*",
];

export const QUEUE_HOST_PERMISSIONS = [
  "https://raw.githubusercontent.com/*",
  "https://boards-api.greenhouse.io/*",
  "https://api.lever.co/*",
  "https://api.ashbyhq.com/*",
  "https://api.smartrecruiters.com/*",
  "https://openrouter.ai/*",
];
