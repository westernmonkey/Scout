# Chrome Web Store checklist

## Before you submit

1. Replace `https://scout-extension.netlify.app` everywhere if your Netlify URL differs (`store/LISTING.md`, `manifest.config.ts` `homepage_url`, website footer).
2. Deploy the site: drag `website/` into Netlify, or `npx netlify-cli deploy --prod --dir=website`.
3. Confirm https://YOUR-SITE.netlify.app/privacy.html loads.
4. `npm test && npm run screenshots && npm run zip`
5. Create/update GitHub Release `v0.3.0` with `scout-0.3.0.zip`.

## Developer account

1. Open https://chrome.google.com/webstore/devconsole
2. Pay the one-time $5 registration fee if you have not already.
3. **New item** → upload `scout-0.3.0.zip`.

## Listing fields

Copy from [LISTING.md](LISTING.md):

- Name, summary, detailed description
- Category: Productivity / Workflow & Planning
- Language: English
- Homepage, support URL, privacy policy URL
- Single purpose statement
- Permission justifications (paste when the dashboard asks)

## Graphics

Upload in order:

1. `screenshots/01-queue.png`
2. `screenshots/02-education.png`
3. `screenshots/03-popup.png`
4. `screenshots/04-fill.png`
5. Small promo tile: `promo-440x280.png`

Store icon: use `src/assets/icons/icon-128.png` (already in the zip).

## Privacy / data practices

Answer the questionnaire using the table in LISTING.md. Scout does **not** collect data to a Scout server.

## Submit

Save draft → **Submit for review**. First review often takes a few days. If rejected, fix the cited policy item and resubmit the same listing.

## After approval

- Share the Chrome Web Store URL on the Netlify landing page (replace the “Install” placeholder).
- Tag friends with the store link; do not invent ratings or user counts.
