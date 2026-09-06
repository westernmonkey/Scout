# Chrome Web Store listing — Scout

Paste these fields into the Chrome Web Store developer dashboard.

## Basic info

| Field | Value |
|-------|--------|
| **Name** | Scout |
| **Summary** (≤132 chars) | Find internships, build a queue from public feeds, and autofill applications. You always click Submit. |
| **Category** | Productivity → Workflow & Planning |
| **Language** | English (United States) |
| **Homepage** | https://scout-extension.netlify.app |
| **Support URL** | https://github.com/westernmonkey/Simplify-Clone/issues |
| **Privacy policy** | https://scout-extension.netlify.app/privacy.html |

## Single purpose

Scout helps students find internship openings from public feeds, organize them in a local queue, and autofill known application forms from a local profile. The user always reviews and clicks Submit.

## Detailed description

```
Scout is a local-first Chrome extension for internship hunting.

• Build Queue from public SimplifyJobs, Jobright, and Zapply GitHub feeds (in your browser — no Scout server)
• Filter with include/exclude keywords and optional US-only
• Open the next role, scan the form, and autofill from your profile
• You always click Submit — Scout never auto-submits

Profile, resume, and queue stay in chrome.storage on your device. Export/import JSON if you switch machines. Optional OpenRouter essay suggestions use your own API key from your browser.

Autofill covers common ATS hosts (Greenhouse, Lever, Ashby, Workday, SmartRecruiters, iCIMS, Taleo, BambooHR, Workable, Jobvite, Recruitee, Paylocity, Paycor). For other career pages, open the form and use Scan.

Not affiliated with Greenhouse, Workday, Lever, Simplify, or Jobright.
```

## Screenshots (upload in order)

1. `store/screenshots/01-queue.png` — Queue results
2. `store/screenshots/02-education.png` — Education pickers
3. `store/screenshots/03-popup.png` — Extension popup
4. `store/screenshots/04-fill.png` — Autofill on a form

## Small promo tile

`store/promo-440x280.png` (440×280)

## Permission justifications

### activeTab
Inject and scan the currently open application tab when the user clicks Scan / Start Fill on non-whitelisted career pages.

### storage
Save the user profile, queue, preferences, resume bytes, and optional OpenRouter key locally.

### unlimitedStorage
Resume PDFs and parsed text can exceed the default 10 MB chrome.storage quota.

### scripting
Inject the content script into the active tab (and known ATS frames) to detect fields and fill values.

### webNavigation
Detect when an application page finishes loading so Scout can target the correct frame (e.g. Greenhouse iframe).

### Host permissions — ATS content scripts
`*.greenhouse.io`, `*.lever.co`, `*.ashbyhq.com`, `*.myworkdayjobs.com`, `*.smartrecruiters.com`, `*.icims.com`, `*.taleo.net`, `*.bamboohr.com`, `*.workable.com`, `*.jobvite.com`, `*.recruitee.com`, `*.paylocity.com`, `*.recruitingbypaycor.com`, `*.applytojob.com` — run the autofill content script on known application hosts.

### Host permissions — queue / optional AI
- `raw.githubusercontent.com` — fetch public internship feed JSON/markdown and the US school list
- `boards-api.greenhouse.io`, `api.lever.co`, `api.ashbyhq.com`, `api.smartrecruiters.com` — check whether a posting is still live
- `openrouter.ai` — optional essay suggestions only if the user saves their own API key

## Data use disclosure (store questionnaire)

| Question | Answer |
|----------|--------|
| Collects user data? | No (not to a Scout server). Data stays on device. |
| Personally identifiable info | Stored locally only in chrome.storage |
| Health / financial / auth info | No |
| Website content | Reads application form fields in the active tab to fill them; does not send page content to Scout |
| Remote code | No |
| Sale of data | No |
| Optional OpenRouter | User-provided key; essay prompt leaves the device only to OpenRouter under that key |

## Package

Upload `scout-0.3.0.zip` from `npm run zip` (contents of `dist/`).
