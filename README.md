# Social Video Work

Spencer Vilicic’s portfolio of short-form video work. Browse the gallery by creator or production role, compare uploads across platforms, and see the combined reach of each video. A video gets one gallery card even when it has several uploads.

## Run the site

Use **Node.js 22.13 or newer in the 22.x series** and **npm**. From the repository root, install the locked dependencies and start Vite.

```sh
npm ci
npm run dev
```

Open [localhost:5173](http://localhost:5173/) or the address Vite prints. The committed catalog and images are enough to run the site. Embedded videos need internet access. No Google credentials are required to develop, test or build the public site.

| Command | Purpose |
| --- | --- |
| `npm run lint` | Check TypeScript, React and accessibility rules |
| `npx tsc --noEmit` | Check types |
| `npm run validate` | Validate the catalog without writing files |
| `npm test` | Regenerate the gallery and run the Node tests |
| `npm run build` | Regenerate the gallery and build the static site in `dist/` |
| `npm run preview` | Serve the production build locally |

For local builds, use `npm run build`. Deployment runs `npm test` followed by `npm run bundle` so Vite uses the same generated gallery that passed the tests.

## How it works

- **Frontend** — React and TypeScript, bundled by Vite. [Custom CSS](src/styles.css) handles layout and theming. Font Awesome supplies icons. See [Editing the public site](#editing-the-public-site) for the component map.
- **Data** — The local editor writes to Google Sheets. A separate sync updates [the catalog](data/posts.csv) and featured creator profiles. The [importer](scripts/import-posts.mjs) groups uploads by `video_id` and generates the gallery JSON used by React. Visitors never connect to Sheets.
- **Media** — Thumbnails, creator portraits and brand logos live in [public/](public/). Videos play through platform embeds. Store experimental videos in the ignored `local-videos/` folder at the repository root. Vite copies everything in `public/` into the build, including Git-ignored files. Optional thumbnail tools use Playwright and require `npx playwright install chromium`.
- **Hosting** — Pushing to `main` triggers [GitHub Actions](.github/workflows/) to install dependencies, run lint, type checks and tests, then build from committed files and deploy `dist/` to GitHub Pages. For a new repository, select **Settings → Pages → Source → GitHub Actions**.

## Editing the public site

Run `npm run dev` and save a file to preview changes. You can edit the public site without opening the Sheets editor.

| What you want to change | Where to edit |
| --- | --- |
| Routing, navigation, filter state and footer links | [App.tsx](src/App.tsx) |
| Title and optional portfolio link | [config.ts](src/config.ts) |
| Page headers and totals | [SiteHeader.tsx](src/SiteHeader.tsx) |
| Filters, cards and thumbnails | [VideoGrid.tsx](src/VideoGrid.tsx) |
| Creator directory and portraits | [Creators.tsx](src/Creators.tsx) |
| Bio, contact link and brand list | [About.tsx](src/About.tsx) |
| Video details, credits and upload tabs | [VideoModal.tsx](src/VideoModal.tsx) |
| Platform embeds and playback | [Embed.tsx](src/Embed.tsx) and [player.ts](src/player.ts) |
| Creator lookups and site statistics | [catalog.ts](src/catalog.ts) |
| Date and count formatting, missing metrics | [gallery.ts](src/gallery.ts) |
| Colors, layout and mobile styles | [styles.css](src/styles.css) and [src/styles/](src/styles/) |

The header’s “Updated” date follows changes to included uploads’ views and likes. The importer compares each upload with the previous generated gallery and records the change time in `refreshedAt`. The site displays it in New York time. Commit the generated gallery with your catalog changes so rebuilds keep that date.

## Update the portfolio

1. Follow the [Sheets setup guide](docs/catalog.md#syncing-posts-from-google-sheets) once. Stop the dev server with Ctrl+C before starting `npm run editor`. The [local editor](docs/catalog.md#local-cross-post-editor) shares port 5173 with the site.
2. Add or edit uploads and wait for pending saves to reach Sheets. Run `npm run sheets:sync` to update the local catalog. Use `npm run posts:status` for a detailed list of missing covers, dates and metrics, or `npm run posts:status -- --gallery` for only videos with no usable gallery thumbnail.
3. New uploads auto-download and optimize responsive WebP thumbnails when saved in the editor (if `yt-dlp` is installed), or run `npm run refresh:all` to sync Sheets, download missing covers, generate responsive variants and check gallery coverage ([details](docs/catalog.md#auto-downloading-thumbnails-yt-dlp)). Stop the editor and run `npm run dev` to review the gallery.
4. Optionally [refresh public metrics and missing dates](docs/catalog.md#refreshing-public-metrics) across all platforms (`yt-dlp` plus Apify for Instagram when `APIFY_TOKEN` is set in `.env`). Run `npm run metrics:refresh -- --plan` to see what’s due, or `npm run metrics:refresh` to fetch, checkpoint `data/posts.csv`, and rebuild `src/data/gallery.generated.json` in one step. This updates the local catalog only.
5. Run the checks above. Review and commit the catalog, generated data, profiles and assets that changed. Push to `main` to publish.

The [catalog guide](docs/catalog.md) also covers [offline saves](docs/catalog.md#offline-saves), [creator credits](docs/catalog.md#creator-profiles), [CSV imports](docs/catalog.md#append-only-csv-import) and [Instagram metrics](docs/catalog.md#importing-instagram-metrics).

## Roadmap

### Near term

- Monitor full-catalog refreshes, reduce repeated lookups for hidden counts and investigate reliable Facebook metrics (Instagram now uses Apify when `APIFY_TOKEN` is set; Facebook remains date-only).
- Continue matching cross-posts and reuploads, and review who published each upload and who appeared on camera.
- Build an interactive creator collaboration graph. Select a connection to see shared videos, with each work counted once regardless of upload count.

### Ideas to explore

- Create and edit shoots in the local editor. Turn Google Calendar invitations into reviewable draft bookings with duplicate checks.
- Improve the hierarchy of video details and upload statistics in the public modal.
- Explore Astro for the wider photography and design portfolio. Test clean URLs on GitHub Pages while preserving existing hash links. Revisit whether files alone, local Decap CMS or Sanity best fit that workflow.
- Try transcript-based topic exploration using the prototype on `experiment/creator-word-cloud`.

See [Stable IDs in Content Tracker](docs/stable-ids.md) for Apps Script setup and backfill.
