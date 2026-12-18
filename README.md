# Social Video Work

Static portfolio gallery built from a local CSV catalog synced from Google Sheets. The saved Notion snapshot remains available as a fallback.
The project includes Tailwind CSS for fast utility-class changes, alongside the small custom stylesheet that owns the gallery and modal layout.

## Local development

```sh
npm install
npm run dev
```

Run `npm run sheets:sync` to append new uploads locally. Preview with `npm run dev`. Commit the CSV, generated gallery and new thumbnails together. GitHub Pages runs `npm run build`, which imports the committed CSV without contacting Google. The optional `posting_creators` and `appearances` lists preserve upload credits and creator-page membership. Keep one row per public upload. A `video_id` groups cross-posts and re-uploads of the same finished work; `post_id` and `url` must stay unique. Set `include` to `TRUE` to publish a row. `shoot_date` is optional when it is unavailable.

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

## Syncing Posts from Google Sheets

1. In [Google Cloud](https://console.cloud.google.com/apis/library/sheets.googleapis.com), select or create a project and enable the Google Sheets API.
2. Create a [service account](https://console.cloud.google.com/iam-admin/serviceaccounts) named `social-portfolio-reader`. Skip optional project roles and delegation.
3. Share the spreadsheet with the service account email as **Viewer**. This grants access to every tab in the file. Sync reads `Posts` and `People`.
4. Open the service account, choose **Keys → Add key → Create new key → JSON**. Save it as `google-sheets.json` in the project root, where Git and Vite ignore it. Run `chmod 600 google-sheets.json` and set `GOOGLE_APPLICATION_CREDENTIALS` to its absolute path in the ignored `.env`. Without this setting the script looks in `~/.config/social-portfolio/google-sheets.json`. Keep keys out of `public/`. Never paste the key into chat or commit it.
5. Set `GOOGLE_SHEETS_SPREADSHEET_ID` in `.env` to the part of the spreadsheet URL between `/d/` and `/edit`. Run `npm run sheets:sync`. Google’s library obtains a short-lived read-only token each run. The old `GOOGLE_SHEETS_ACCESS_TOKEN` fallback works when no key is configured or present.

For an exported Posts tab, run `npm run sheets:sync -- --input /path/to/posts.csv` without Google credentials.

The sync validates new uploads before appending them to the local catalog and preserves publish dates, exclusions and corrected primary credits. It rebuilds the CSV gallery using local thumbnails and reports missing data. To download Instagram covers separately, run `npm run thumbnails:fastvideosave`, then `npm run import` to pick up the files. Preview using `npm run dev:csv`. Only columns in the local catalog are copied. Extra fields such as `tagged_accounts` stay in Sheets. Threads and Facebook Reels use the existing Other platform fallback. Sync never writes to Sheets or the Notion snapshot.

### Optional manual counts

Add `views` and/or `likes` to Posts. Enter whole numbers per upload, including zero. Thousands separators like `12,345` work. Leave unavailable values blank. Both live sync and `sheets:sync -- --input` update matching post IDs and URLs even when no new uploads arrive. Missing columns, blanks and `-1` preserve saved counts. Abbreviations like `12K` stop the sync before saving.

Sync keeps the higher count for each metric independently. A stale Sheets value cannot lower a saved count. Zero fills an unknown count. To correct an overcount, fix both the sheet and the local CSV. The separate `posts:merge` command remains append-only.

## Creator profiles

Edit **People** in Sheets. Live sync regenerates `src/data/creator-profiles.json` even when there are no new uploads. Only checked **Featured** profiles are exported. A profile appears on the Creators page when it has an included video. Instagram is optional. Image paths point to files under `public/pfp/`, for example `/pfp/alberta.tech.jpg`.

- **Name** is the canonical catalog value. Keep **Source Name** stable for existing creator URLs. Aliases and Instagram handles help match old values. Add a previous name as an alias before renaming someone.
- **Posts → creator** supplies the primary credit on new uploads. Existing primary credits remain local to preserve corrections.
- **posting_creators** lists all publishers of this upload. For a collaboration, select everyone who posted it. For a different solo publisher, select just that account. Blank defaults to the primary creator.
- **appearances** adds featured people to the video’s creator pages. Blank removes additional appearances for this upload. Credits on other uploads of the same video still apply. Unmatched notes and unchecked appearances stay in Sheets.

Live sync refreshes both fields by post ID. A missing upload stays unchanged. A missing credit column stops the sync.

Use dropdown chips or comma-separated names. Sync never copies shoot notes or tagged accounts. The offline `--input` path only appends new posts and uses the saved profiles.

## Optional Notion fallback

With `NOTION_API_KEY` in the project’s gitignored `.env` file or set in your terminal, and access to the Notion databases, pull the latest data and update the local gallery. A terminal variable takes precedence over `.env`:

```sh
npm run notion:refresh
```

The refresh adds missing Notion embed blocks for new included posts, preserving existing page content. It validates and updates the tracked gallery snapshot at `src/data/notion/gallery.generated.json`, reports cards missing thumbnails, and writes a gitignored `data/notion/posts.csv` for the existing thumbnail tools. To add missing Instagram thumbnails and include them in the snapshot:

```sh
npm run thumbnails:fastvideosave -- --input data/notion/posts.csv
npm run notion:refresh
```

Run `npm run notion:dev` or `npm run notion:build` to use the saved snapshot without credentials. Both builds write to `dist/`. Refreshing Notion does not change the default gallery.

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

It accepts the same `-- --headless`, `-- --limit 1`, and `-- --overwrite` options. It waits briefly for FastVideoSave to submit the URL automatically, then uses **Paste** only if the button is visible and the field is empty.

## Downloading thumbnails with Snaplytics

Snaplytics is another alternative. It waits for its automatic verification and tries the returned **Download thumbnail faster** CDN link first, then its direct Instagram-data link if necessary. Images save directly under the matching post ID.

```sh
npm run thumbnails:snaplytics
```

It accepts the same `-- --headless`, `-- --limit 1`, and `-- --overwrite` options.

## Roadmap

### Sheets sync and local cross-post editor

1. **Working in Sheets.** Pasting a URL in `Content Creation - Shoots` → `URL(s)` appends an editable `Posts` row using Apps Script. It assigns the next `video-####`, skips duplicates, copies `Other Actors` to `tagged_accounts`, and shows a toast. Cross-posts share the finished video's ID.
2. **Verify `npm run sheets:sync` against live Sheets.** Check appended rows, preserved metrics and manually downloaded Instagram covers in the CSV preview.
3. **Build the local admin view.** Group finished videos by shoot date and show a local thumbnail, video ID, and existing platform uploads on each card. Add an **Add cross-post** action that previews the target video, detects the platform, and checks for duplicate URLs and post IDs.
4. **Save and preview separately.** Use a local process with Google authorization to append one row to the editable repost area with the selected Sheets video ID. Carry over applicable shared details, such as roles and sponsors, while keeping posting credit, publish date, and metrics specific to the new upload. Verify that retrying a save does not create a duplicate. Use the same sync command to refresh the local preview and keep credentials outside the public build.
5. Verify a real cross-post end to end and review existing-row differences before adding any automatic updates.

### Existing roadmap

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
