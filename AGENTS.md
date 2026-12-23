# Agent instructions

Read `HANDOFF.md` for current status and next steps and `README.md` for detailed operating instructions. Check the current branch and `git status` before making changes. Preserve the user's work; do not commit or push unless authorized for the current task. The owner prefers commits after coherent groups of changes when authorized.

## Planning changes

- Start with the owner's goal and check what the existing tools and workflow can already do. For data entry and automation, consider Google Sheets, Apps Script, and the local sync first.
- Prefer the simplest option that meets the goal. Minimize new accounts, dependencies, manual steps, and duplicate sources of truth.
- Before recommending a migration or new service, compare it with extending the current setup. Explain the specific benefit, setup effort, ongoing maintenance, and cost of each option.
- Test the smallest reversible change that would settle the main uncertainty. Revisit the recommendation if a simpler approach works.

## Project

This is a static social-video portfolio: React, TypeScript, Vite, and custom CSS. `src/App.tsx` handles hash routing and shared view state. See [Editing the public site](README.md#editing-the-public-site) for the gallery, creator, statistics and player components. `src/styles.css` and `src/styles/` own custom layouts and styles; `src/types.ts` contains gallery types and `src/config.ts` contains site configuration. Live Sheets sync generates `src/data/creator-profiles.json` from featured People. Keep unfeatured appearances and freeform notes private. Static thumbnails, creator images, and brand logos live in `public/`.

On `main`, `data/posts.csv` is the source of truth. Each `video_id` identifies one finished work and may group multiple platform uploads or reuploads; each `post_id` identifies one upload. Do not collapse uploads or count the same work twice in the gallery. Preserve post ID case and underscores, metrics, sponsor metadata, exclusions, and missing values. Keep poster/coauthor/appearance distinctions: shoot creator and publishing account are not always the same. Missing metrics are unknown, not zero; Instagram partnership likes can be unavailable.

`scripts/import-posts.mjs` validates the CSV and writes `src/data/gallery.generated.json`, merging any `data/refresh.json` cache. The UI reads the generated data. Use `npm run sheets:sync` to append uploads locally. Download covers separately and run `npm run import` again. Read `README.md` before modifying them. Prefer an Instagram thumbnail when available, and preserve cross-platform upload tabs and per-post metrics.

## Setup and checks

Use Node 22 (matching GitHub Actions) and the committed lockfile:

```sh
npm ci
npm run dev
npm run lint
npm test
npm run build
```

`npm test` and `npm run build` run `npm run import` first and may modify the tracked generated gallery. Review the diff; do not overwrite unrelated changes. `npm run validate` checks the catalog without writing the gallery. Run the checks appropriate to your changes. `npm run dev` starts Vite; check for existing local servers before starting another and stop any server you started when finished, unless the user asks to keep it running.

## Cloud and credentials

Normal installation, lint, tests, and builds require no project API keys. Package installation requires network access. Platform embeds, authenticated Instagram refreshes, and third-party thumbnail tools need external network/browser access and are not prerequisites for an ordinary build. Playwright workflows may require `npx playwright install chromium` and, for Instagram login, a local authenticated session. Never commit `.auth/`, `local-metrics.json`, credentials, or personal session data.

Keep `google-sheets.json`, `.env` (including optional `APIFY_TOKEN` for Instagram metrics refreshes), and all credentials private. Sheets sync and browsing use read-only scopes. Only the local editor save endpoint may request write scope for the explicitly configured editor workbook.

## Production build

`npm run dev` uses the generated CSV gallery. `npm run build` reimports the committed catalog. A push to main deploys that build to GitHub Pages without cloud credentials. Preserve hash routes and `import.meta.env.BASE_URL`. Preserve posting credits and appearances in the catalog.
