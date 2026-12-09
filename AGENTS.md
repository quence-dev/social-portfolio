# Agent instructions

Read `HANDOFF.md` for current status and next steps and `README.md` for detailed operating instructions. Check the current branch and `git status` before making changes. Preserve the user's work; do not commit or push unless authorized for the current task. The owner prefers commits after coherent groups of changes when authorized.

## Project

This is a static social-video portfolio: React, TypeScript, Vite, Tailwind CSS, and custom CSS. `src/App.tsx` contains the gallery, creator views, hash routing, statistics, and platform-specific embeds. `src/styles.css` owns custom layouts and styles; `src/types.ts` contains gallery types and `src/config.ts` contains site configuration. Creator aliases and handles live in `src/data/creator-profiles.json`. Static thumbnails, creator images, and brand logos live in `public/`.

On `main`, `data/posts.csv` is the source of truth. Each `video_id` identifies one finished work and may group multiple platform uploads or reuploads; each `post_id` identifies one upload. Do not collapse uploads or count the same work twice in the gallery. Preserve post ID case and underscores, metrics, sponsor metadata, exclusions, and missing values. Keep poster/coauthor/appearance distinctions: shoot creator and publishing account are not always the same. Missing metrics are unknown, not zero; Instagram partnership likes can be unavailable.

`scripts/import-posts.mjs` validates the CSV and writes `src/data/gallery.generated.json`, merging any `data/refresh.json` cache. The UI reads the generated data. The existing CSV/Sheets, metrics, and thumbnail workflows are the fallback until a Notion migration is complete and verified. Read `README.md` before modifying them. Prefer an Instagram thumbnail when available, and preserve cross-platform upload tabs and per-post metrics.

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

The separate `experiment/notion-gallery` branch has a prototype refresh requiring `NOTION_API_KEY`; it is not part of the `main` build. Supply it through the execution environment's secret mechanism only when needed. Do not print, commit, or put it into browser code. `.env` is ignored on `main`, but other `.env.*` names are not necessarily ignored; inspect ignore rules before creating secret files. Mac-specific paths and local Downloads files are not available in a fresh cloud checkout.

The GitHub Actions workflow builds Node 22 and deploys `main` to GitHub Pages on push or manual dispatch. Pushing `main` can deploy the site; get explicit authorization before pushing. Hash routes and `import.meta.env.BASE_URL` asset handling are intentional for the existing Pages deployment. Review deployment behavior before changing the Vite base path or routes.

## Production Notion build

`main` uses the tracked Notion gallery snapshot (`src/data/notion/gallery.generated.json`) as the production data source. Run `npm run notion:refresh` locally (with `NOTION_API_KEY` in the terminal or gitignored `.env`) to refresh the snapshot from Notion. `npm run build` and `npm run dev` use that snapshot without a Notion key; `npm run build:csv` and `npm run dev:csv` retain the CSV workflow as a fallback. GitHub Actions builds the committed snapshot without Notion credentials. Production Notion IDs use the `VIDEO` and `SHOOT` prefixes, with the legacy mapping recorded in `data/notion/video-id-map.csv`. Keep credentials out of files and logs.
