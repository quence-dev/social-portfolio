# Social Video Work

Static portfolio gallery built from a manually maintained CSV catalog.
The project includes Tailwind CSS for fast utility-class changes, alongside the small custom stylesheet that owns the gallery and modal layout.

## Local development

```sh
npm install
npm run dev
```

### Notion experiment

This branch contains a small snapshot of the Notion test tracker in `data/notion-test.csv`. To preview the two sample videos, run:

```sh
node scripts/import-posts.mjs --input data/notion-test.csv --ignore-refresh
npm run dev
```

To refresh this sample from Notion, create a Notion API token with access to the test databases. In a terminal, enter it without displaying it or saving it to shell history:

```sh
read -s NOTION_API_KEY
export NOTION_API_KEY
npm run notion:test-refresh
```

The first command waits for you to paste the token and press Enter. Never commit or share the token. This experiment reads the three test databases, validates the results, and updates the sample and local gallery; it does not publish the site. Exact publish timestamps are stored in the Posts table's `Exact publish timestamp` text field because Notion's date field loses seconds. If you change a publish date, update both fields or clear the exact timestamp; the refresh rejects mismatches. To restore the complete catalog, run `npm run import`. The normal build always regenerates data from `data/posts.csv`.

`data/posts.csv` is the source of truth. Keep one row per public upload. A `video_id` groups cross-posts and re-uploads of the same finished work; `post_id` and `url` must stay unique. Set `include` to `TRUE` to publish a row. `shoot_date` is optional when it is unavailable.

Run the TypeScript-, React-, and accessibility-aware lint check before committing application or maintenance-script changes:

```sh
npm run lint
```

## Adding posts

Export your Posts sheet as a CSV and merge it into the local catalog. The export can contain existing posts too; their local publish dates and metrics are left untouched:

```sh
npm run posts:merge -- --input /absolute/path/to/new-posts.csv
```

The merge skips existing uploads and recognizes common Instagram, YouTube, TikTok, X/Twitter, and LinkedIn URL formats. It stops if a new URL uses an existing `post_id`. Short links that do not reveal a post ID (such as `lnkd.in`) cannot be matched to their destination automatically. Check what's still missing:

```sh
npm run posts:status
```

This validates the catalog, updates `src/data/gallery.generated.json`, and lists posts missing thumbnails, publish dates, views, or likes. Some missing likes are expected for posts where Instagram does not expose them. Add thumbnails as `public/thumbnails/<post_id>.jpg` and import metrics using the command below, then run the status command again. `npm run import` remains available when you only need to rebuild the gallery data.

## Creator profiles

`src/data/creator-profiles.json` maps the creator names currently used by the CSV to their display names, handles, and optional profile images. Creator cards and filters use the handle; individual creator pages show both the full name and handle. Profile images belong in `public/pfp/` and are referenced with paths such as `/pfp/alberta.tech.jpg`.

## Refreshing Instagram data

Install Playwright's Chromium once, then create a local, gitignored Instagram session:

```sh
npx playwright install chromium
npm run refresh -- --login
```

Log in through the browser window, then return to the terminal and press Enter. To collect currently available thumbnails, publish dates, views, and likes:

```sh
npm run refresh
npm run import
```

Commit the updated `data/refresh.json`, `public/thumbnails/`, and generated gallery data so the GitHub Pages deployment contains the cached results. The `.auth/` directory is intentionally never committed.

## Importing Instagram metrics

Use a Reel-scraper JSON export to update each matching Instagram post's upload timestamp, views, and likes in `data/posts.csv`.

```sh
npm run metrics:instagram -- --input /absolute/path/to/reel-scraper.json
npm run build
```

The import merges matching included Instagram posts and leaves all other catalog metrics untouched. It does not overwrite an existing metric with an unavailable API value.

## Downloading thumbnails with Trendsee

This uses the public Trendsee downloader to save each included Instagram thumbnail as `public/thumbnails/<post_id>.jpg`. It skips files already on disk and intentionally runs one request at a time.

```sh
npm run thumbnails
```

Pass `-- --headless` to keep the browser hidden, `-- --limit 1` to test one post, or `-- --overwrite` to replace existing image files.

## Downloading thumbnails with Toolzin

Toolzin is available as a separate explicit option. It opens the **Reels** tab, uses the returned **Save Thumbnail** link, and saves the image itself rather than using the browser Downloads folder—so it is named correctly from the start.

```sh
npm run thumbnails:toolzin
```

It accepts the same `-- --headless`, `-- --limit 1`, and `-- --overwrite` options. Here, `--limit` is the number of new thumbnails to save—existing files are skipped without consuming it. It processes one public post at a time and retries the same post after 120 seconds only when Toolzin displays its request-limit message.

## Downloading thumbnails with FastVideoSave

This alternative submits an Instagram URL to FastVideoSave and saves its returned CDN image directly as `public/thumbnails/<post_id>.jpg`, without using the browser Downloads folder.

```sh
npm run thumbnails:fastvideosave
```

It accepts the same `-- --headless`, `-- --limit 1`, and `-- --overwrite` options. It waits briefly for FastVideoSave to submit the URL automatically, then uses its **Paste** button if needed.

## Downloading thumbnails with Snaplytics

Snaplytics is another alternative. It waits for its automatic verification and tries the returned **Download thumbnail faster** CDN link first, then its direct Instagram-data link if necessary. Images save directly under the matching post ID.

```sh
npm run thumbnails:snaplytics
```

It accepts the same `-- --headless`, `-- --limit 1`, and `-- --overwrite` options.

## Roadmap

- Keep the existing CSV, Sheets export, thumbnail, and metrics import workflow working as a backup until the Notion migration is complete and verified.
- Migrate the existing shoot, video, and post catalog into Notion, preserving IDs, metrics, timestamps, thumbnails, exclusions, and cross-post relationships; generate gallery data from Notion.
- Record shared posting accounts and coauthors for joint posts separately from appearances by creators or actors who did not post. Use these relationships for the future creator graph without duplicating gallery cards or totals.
- Add an entry form for new posts and videos to reduce cell-by-cell data entry.
- Automate fields where possible, including deriving post IDs from URLs and publish dates from exact timestamps.
- Create a creators table with each person's name and platform handles. Link creators to shoots and posts as posting accounts, coauthors, or appearances rather than using Notion workspace users.
- Explore importing Google Calendar shoot invitations as draft shoot records that can be completed later.
- Continue identifying cross-posts and re-uploads, linking each upload with the same `video_id`. Improve the modal presentation and clarify aggregated versus per-upload statistics.
- Visualize creator collaborations. Distinguish posting accounts, coauthors, tags, and confirmed appearances; allow one video to appear on multiple creator pages without duplicating gallery cards or site-wide totals.
- Continue simplifying the import workflow for Sheets exports, thumbnails, and metrics.
- Explore migrating to Astro on a separate branch as part of the broader photography and design portfolio rebuild. Preserve the social gallery, React interactions, existing imports, metrics, and embeds.
- Use clean, path-based URLs on GitHub Pages, including creator routes. If using Astro, generate the pages at build time; otherwise consider generated route entry files. Preserve existing hash links and verify direct links and refreshes.
- Decide how to manage portfolio content as the site grows: use files without a CMS if the collection stays small, try self-hosted Decap CMS with its local backend and existing Git workflow, or explore hosted Sanity CMS. Consider hosted authentication for Decap if editing from other devices becomes useful. Keep the Sheets workflow for social posts unless a change makes it simpler.
- Explore a transcript-based topic or word-frequency visualization, possibly weighting terms by how many videos mention them. A fake-data prototype lives on the `experiment/creator-word-cloud` branch.

## Deploying

Push `main`. The included GitHub Actions workflow builds the site and deploys it to GitHub Pages. In the repository’s **Settings → Pages**, set the deployment source to **GitHub Actions** once.
