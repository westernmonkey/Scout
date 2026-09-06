# Scout privacy

Scout is a local-first browser extension. It is designed so your application profile stays on your device.

## What Scout stores

| Data | Where | Leaves your machine? |
|------|--------|----------------------|
| Profile (name, email, education, work auth, EEO answers you enter) | `chrome.storage.local` | No, unless you export JSON or enable optional LLM |
| Resume file bytes | `chrome.storage.local` | Only if you use the optional local backend to parse PDF/DOC |
| Internship queue + apply history | `chrome.storage.local` | No |
| Learned fill patterns | `chrome.storage.local` | No |
| Queue filter settings | `chrome.storage.local` | No |

There is **no Scout account**, no cloud profile sync, and no telemetry phone-home to a Scout server.

## What Scout does on application pages

- Detects form fields on job sites and fills matched values from your local profile.
- **Never clicks Submit.** You review and submit the employer form yourself.
- Reads job listing feeds (e.g. public GitHub internship lists, ATS APIs) only when you build a queue, to discover open roles — not to upload your profile.

## Host permissions

The unpacked build currently requests broad page access (`http://*/*`, `https://*/*`) so content scripts can run inside employer application pages and nested ATS iframes (common on Greenhouse embeds). Queue building also uses specific hosts for public feeds and ATS APIs (see `extension/manifest.config.ts`).

**Why broad matches:** many employers host apply forms on custom domains or iframes; a short allowlist misses real applications.

**Chrome Web Store note:** a listed build may need a narrower host permission set and a privacy-policy URL. Document that tradeoff before publishing.

## Optional local backend

If you run `extension-backend` locally:

- Resume parsing and optional LLM essay suggestions go to `localhost` (default port `8787`).
- If you set `OPENROUTER_API_KEY`, essay/vision requests are sent to OpenRouter under **your** key. Scout does not provide a shared key.
- Turn the backend off and the extension still autofills from the local profile; only parsing/LLM features need it.

## What Scout is not

- Not affiliated with Greenhouse, Workday, Lever, Paycor, or Simplify.
- Not an auto-apply / mass-submit bot.
- Not a hosted SaaS profile vault.
