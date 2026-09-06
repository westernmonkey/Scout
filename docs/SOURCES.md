# External sources

Every network or library dependency Scout uses, with the doc URL and the file that calls it.

## Chrome extension APIs

| API | Docs | Used in |
|-----|------|---------|
| `chrome.storage.local` | https://developer.chrome.com/docs/extensions/reference/api/storage | `src/background/storage.ts`, `src/background/schools.ts` |
| `chrome.scripting` | https://developer.chrome.com/docs/extensions/reference/api/scripting | `src/background/tabs.ts` |
| `chrome.tabs` / `webNavigation` | https://developer.chrome.com/docs/extensions/reference/api/tabs | `src/background/tabs.ts`, `src/background/queue/build.ts` |
| `activeTab` | https://developer.chrome.com/docs/extensions/reference/api/activeTab | `manifest.config.ts` |

## PDF parsing

| Library | Docs | Used in |
|---------|------|---------|
| pdf.js (`pdfjs-dist`) | https://mozilla.github.io/pdf.js/api/ | `src/ui/pdf.ts` |

## Optional AI

| API | Docs | Used in |
|-----|------|---------|
| OpenRouter chat completions | https://openrouter.ai/docs/api-reference/chat-completion | `src/background/ai.ts` |

## Public internship feeds (fetched in the browser on Build Queue)

| Feed | Docs / source | Used in |
|------|---------------|---------|
| SimplifyJobs Summer 2026 listings.json | https://github.com/SimplifyJobs/Summer2026-Internships | `src/background/queue/feeds.ts`, `src/config.ts` |
| SimplifyJobs Summer 2027 listings.json | https://github.com/SimplifyJobs/Summer2027-Internships | `src/background/queue/feeds.ts`, `src/config.ts` |
| Jobright SWE README table | https://github.com/jobright-ai/2026-Software-Engineer-Internship | `src/background/queue/feeds.ts` |
| Jobright Data Analysis README | https://github.com/jobright-ai/2026-Data-Analysis-Internship | `src/background/queue/feeds.ts` |
| Jobright PM README table | https://github.com/jobright-ai/2026-Product-Management-Internship | `src/background/queue/feeds.ts` |
| Zapply Internships README | https://github.com/zapplyjobs/Internships-2026 | `src/background/queue/feeds.ts` |

## School list (fetched once for Education picker)

| Source | Docs | Used in |
|--------|------|---------|
| Hipo university-domains-list | https://github.com/Hipo/university-domains-list | `src/background/schools.ts` |

## ATS posting liveness (optional HEAD/GET checks while building queue)

| ATS | Docs | Used in |
|-----|------|---------|
| Greenhouse Job Board API | https://developers.greenhouse.io/job-board.html | `src/background/queue/liveness.ts` |
| Lever Postings API | https://github.com/lever/postings-api | `src/background/queue/liveness.ts` |
| Ashby Job Board API | https://developers.ashbyhq.com/docs/job-board-api | `src/background/queue/liveness.ts` |
| SmartRecruiters Postings | https://developers.smartrecruiters.com/docs/get-postings | `src/background/queue/liveness.ts` |

## Build tooling

| Tool | Docs |
|------|------|
| Vite | https://vitejs.dev/ |
| @crxjs/vite-plugin | https://crxjs.dev/vite-plugin |
| Vitest | https://vitest.dev/ |
| React 18 | https://react.dev/ |
