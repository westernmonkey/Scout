# Scout

Local-first Chrome/Brave extension that maps your profile onto internship application forms on major ATS sites (Greenhouse, Workday, Lever, Paycor/Newton, and generic HTML). **You always click Submit** — Scout never auto-submits.

Scout is **not** Greenhouse (that is the employer ATS) and **not** Simplify Copilot (a commercial autofill product). Scout is free, inspectable, and stores your profile on your machine.

## Privacy first

- Profile and resume bytes live in `chrome.storage.local` — no Scout account.
- Optional LLM answers require a **self-hosted** local backend and your own API key.
- See [PRIVACY.md](PRIVACY.md) for host permissions and data handling.

## Layout

```
extension-shared/   profile schema, field matcher, queue types
extension-backend/  local API for resume parsing + optional LLM answers
extension/          MV3 extension (React + Vite)
```

## Setup

```bash
cd extension-shared && npm install && npm run build && npm test
cd ../extension-backend && npm install && npm run dev
cd ../extension && npm install && npm run build
```

Load `extension/dist` as an unpacked extension in Chrome or Brave (`chrome://extensions` → Developer mode → Load unpacked).

## Usage

1. Open **Profile** (options) and fill your details — first install starts empty.
2. **Build Queue** — optional local radar, public internship feeds, direct ATS boards, and pasted URLs.
3. **Open Next** — opens the application page.
4. **Start Fill** — scans and fills matched fields; review anything left over.
5. Attach resume if needed, finish remaining fields yourself, then **you** submit.

Queue specialty filters (healthcare bias, fintech exclude, US-only, target-company sort) are **off by default**. Enable them under Profile → Queue filters.

## Backend env (optional)

Self-host only. The extension does not ship with a shared API key.

```bash
OPENROUTER_API_KEY=...
LLM_MODEL=openai/gpt-4o-mini
PORT=8787
```

## License

MIT — see [LICENSE](LICENSE).
