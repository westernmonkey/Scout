# Scout

Local-first Chrome/Brave extension that maps your profile onto internship application forms.
**You always click Submit** — Scout never auto-submits.

Scout stores your profile on your machine. Build Queue runs in your browser against public GitHub internship feeds. There is no Scout server.

## Layout

```
src/
  config.ts              constants, feed URLs, host lists
  core/                  pure TypeScript (no chrome.*), unit tested
    types.ts             DetectedField, FillPlan, QueueItem, preferences
    profile.ts           UserProfile, emptyProfile, migrateProfile
    matcher.ts           field label → profile value
    queue.ts             normalizeUrl, dedupe, merge
    resume-text.ts       resume text → skills / education / work
    education-options.ts degree/discipline pickers + school normalize
    text.ts              normalize(), tokenOverlap(), bigramSimilarity()
    messages.ts          extension message protocol
  background/
    index.ts             service worker message router
    storage.ts           chrome.storage.local wrappers
    schools.ts           US school list cache (Education picker)
    tabs.ts              inject content script, pick ATS iframe
    ai.ts                optional OpenRouter essay suggestions (your key)
    queue/
      build.ts           Build Queue orchestration
      feeds.ts           public GitHub internship feeds
      filters.ts         intern title / US / keyword filters
      liveness.ts        is this posting still open?
      fetch-utils.ts     fetch with timeout + concurrency
  content/
    index.ts             content-script message handler
    site.ts              which ATS is this page
    detect.ts            find form fields (per-ATS adapters)
    fill.ts              write values into fields
    dom.ts               shadow-DOM aware query helpers
  ui/
    popup/               Build Queue, Scan, Fill
    options/             Profile + preferences
    queue/               results list
    pdf.ts               PDF → text via pdf.js (in Options)
    shared/              buttons, icons, CSS
docs/SOURCES.md          every external API with doc links
```

## Setup

```bash
npm install
npm test
npm run build
```

Load `dist/` as an unpacked extension in Chrome or Brave (`chrome://extensions` → Developer mode → Load unpacked).

## Usage

1. Open **Profile**, upload a resume, and confirm Education with pickers (school / degree / major / GPA / dates).
2. Optionally set include/exclude keywords under Profile → Queue.
3. **Build Queue** — fetches SimplifyJobs + Jobright (+ Zapply) feeds from your browser.
4. **Open Next** → **Start Fill** — review fields, then **you** submit.

## Optional AI

Add your own OpenRouter API key under Profile → Skills & optional AI. Essay suggestions call OpenRouter from your browser. No key = feature off.

## Publish zip

```bash
npm run zip
```

Produces `scout-0.3.0.zip` for GitHub Releases or the Chrome Web Store.

Store listing kit (screenshots, copy, Netlify site): see [store/CHECKLIST.md](store/CHECKLIST.md). Landing page lives in `website/` — deploy with Netlify (`netlify.toml`).

## License

MIT — see [LICENSE](LICENSE).
