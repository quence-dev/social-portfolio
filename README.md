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

## How it works

- **Frontend** — React and TypeScript, bundled by Vite. Tailwind CSS and [custom styles](src/styles.css) handle layout. Font Awesome supplies icons. [App.tsx](src/App.tsx) contains the gallery, creator pages, hash routes and video modal.
- **Data** — The local editor writes to Google Sheets. A separate sync updates [the catalog](data/posts.csv) and featured creator profiles. The [importer](scripts/import-posts.mjs) groups uploads by `video_id` and generates the gallery JSON used by React. Visitors never connect to Sheets.
- **Media** — Thumbnails, creator portraits and brand logos live in [public/](public/). Videos play through platform embeds. Optional thumbnail tools use Playwright and require `npx playwright install chromium`.
- **Hosting** — Pushing to `main` triggers [GitHub Actions](.github/workflows/) to install dependencies, run lint, type checks and tests, then build from committed files and deploy `dist/` to GitHub Pages. For a new repository, select **Settings → Pages → Source → GitHub Actions**.

## Update the portfolio

1. Follow the [Sheets setup guide](docs/catalog.md#syncing-posts-from-google-sheets) once. Stop the dev server with Ctrl+C before starting `npm run editor`. The [local editor](docs/catalog.md#local-cross-post-editor) shares port 5173 with the site.
2. Add or edit uploads and wait for pending saves to reach Sheets. Run `npm run sheets:sync` to update the local catalog. Use `npm run posts:status` for a detailed list of missing covers, dates and metrics, or `npm run posts:status -- --gallery` for only videos with no usable gallery thumbnail.
3. New uploads auto-download thumbnails when saved in the editor (if `yt-dlp` is installed), or run `npm run thumbnails:auto` ([details](docs/catalog.md#auto-downloading-thumbnails-yt-dlp)), then run `npm run import`. Stop the editor and run `npm run dev` to review the gallery.
4. Optionally [refresh public metrics and missing dates](docs/catalog.md#previewing-public-metrics) with `yt-dlp`. Run `npm run metrics:refresh -- --plan` to see what’s due. Run `npm run metrics:refresh` to fetch a preview. Review the changes, run the printed `--apply` command and rebuild the gallery with `npm run import`. This updates the local catalog only.
5. Run the checks above. Review and commit the catalog, generated data, profiles and assets that changed. Push to `main` to publish.

The [catalog guide](docs/catalog.md) also covers [offline saves](docs/catalog.md#offline-saves), [creator credits](docs/catalog.md#creator-profiles), [CSV imports](docs/catalog.md#append-only-csv-import) and [Instagram metrics](docs/catalog.md#importing-instagram-metrics).

## Roadmap

### Near term

- Verify offline saves and recovery on a workbook copy.
- Verify full-catalog refreshes, reduce repeated lookups for hidden counts and investigate reliable Instagram and Facebook metrics. Both currently support date backfills only.
- Continue matching cross-posts and reuploads, and review who published each upload and who appeared on camera.
- Build an interactive creator collaboration graph. Select a connection to see shared videos, with each work counted once regardless of upload count.

### Ideas to explore

- Create and edit shoots in the local editor. Turn Google Calendar invitations into reviewable draft bookings with duplicate checks.
- Improve the hierarchy of video details and upload statistics in the public modal.
- Explore Astro for the wider photography and design portfolio. Test clean URLs on GitHub Pages while preserving existing hash links. Revisit whether files alone, local Decap CMS or Sanity best fit that workflow.
- Try transcript-based topic exploration using the prototype on `experiment/creator-word-cloud`.
