# Scout privacy

Scout is a local-first browser extension. Your application profile stays on your device.

**Hosted copy:** https://scout-extension.netlify.app/privacy.html  
**Support:** https://github.com/westernmonkey/Simplify-Clone/issues

## What Scout stores

| Data | Where | Leaves your machine? |
|------|--------|----------------------|
| Profile (name, email, education, work auth, EEO answers you enter) | `chrome.storage.local` | No, unless you export JSON or enable optional OpenRouter |
| Resume file bytes | `chrome.storage.local` | No (PDF text is extracted in the Options page) |
| Internship queue + apply history | `chrome.storage.local` | No |
| Queue preferences | `chrome.storage.local` | No |
| OpenRouter API key (optional) | `chrome.storage.local` | Used only to call OpenRouter from your browser |

There is **no Scout account**, no cloud profile sync, and no Scout backend.

## What Scout does on application pages

- Detects form fields on known ATS hosts and fills matched values from your local profile.
- **Never clicks Submit.** You review and submit yourself.
- When you Build Queue, your browser fetches public internship feeds (GitHub raw files) and may check posting liveness via public ATS APIs. Your profile is not uploaded. A US school list is fetched once for the Education picker and cached locally.

## Host permissions

Content scripts run on known ATS host patterns (Greenhouse, Lever, Ashby, Workday, SmartRecruiters, iCIMS, Taleo, BambooHR, Workable, Jobvite, Recruitee, Paylocity, Paycor). For career pages on other domains, use **activeTab** + Scan after opening the page.

Queue building uses:

- `https://raw.githubusercontent.com/*` (public internship lists)
- Public ATS APIs listed in [docs/SOURCES.md](docs/SOURCES.md)
- `https://openrouter.ai/*` only if you set an API key

## Optional OpenRouter

If you save an OpenRouter key in Profile:

- Essay suggestions are sent to OpenRouter under **your** key from your browser.
- Scout does not provide a shared key.
- Leave the key blank and autofill still works; only AI essay suggestions need it.

## What Scout is not

- Not affiliated with Greenhouse, Workday, Lever, Paycor, or Simplify.
- Not an auto-apply / mass-submit bot.
- Not a hosted SaaS profile vault.
