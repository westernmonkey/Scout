# Simplify-Clone

Browser extension that autofills internship application forms on major ATS sites. You click Submit.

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

Load `extension/dist` as an unpacked extension in Brave or Chrome.

## Usage

1. Open **Profile** in the extension and save your details.
2. **Build Queue** — pulls from optional local radar API, Simplify feeds, and pasted URLs.
3. **Open Next** — opens the application page.
4. **Start Fill** — scans and fills matched fields.
5. Upload resume and finish remaining fields yourself, then submit.

## Backend env (optional)

```bash
OPENROUTER_API_KEY=...
LLM_MODEL=openai/gpt-4o-mini
PORT=8787
```
