# Social Video Work

Static portfolio gallery built from a local CSV catalog synced from Google Sheets.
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

The sync validates new uploads before appending them to the local catalog and preserves publish dates, exclusions and corrected primary credits. It rebuilds the CSV gallery using local thumbnails and reports missing data. To download Instagram covers separately, run `npm run thumbnails:fastvideosave`, then `npm run import` to pick up the files. Preview using `npm run dev`. Only columns in the local catalog are copied. Extra fields such as `tagged_accounts` stay in Sheets. Threads and Facebook Reels use the existing Other platform fallback. Sync never writes to Sheets.

### Optional manual counts

Add `views` and/or `likes` to Posts. Enter whole numbers per upload, including zero. Thousands separators like `12,345` work. Leave unavailable values blank. Both live sync and `sheets:sync -- --input` update matching post IDs and URLs even when no new uploads arrive. Missing columns, blanks and `-1` preserve saved counts. Abbreviations like `12K` stop the sync before saving.

Sync keeps the higher count for each metric independently. A stale Sheets value cannot lower a saved count. Zero fills an unknown count. To correct an overcount, fix both the sheet and the local CSV. The separate `posts:merge` command remains append-only.

## Local cross-post editor

Run `npm run editor` and open [the editor](http://127.0.0.1:5173/). It uses the same port as `npm run dev`. Stop the other server with Ctrl+C first. This separate Vite entry runs only on loopback. GitHub Pages gets the normal portfolio.

**Shoots** reads dated bookings from `Content Creation - Shoots`. Expand a booking and select **Add video** for a new finished work. Paste a public upload URL. The form uses the booking creator and date, defaults to videographer, and lets you edit roles, sponsors, appearances (Who plus Other Actors) and posting creators (Who). It proposes one more than the highest numeric video ID in Posts or the local CSV. Paste the prepared row into Posts and refresh before preparing another. The proposed ID is not reserved. Use one entry workflow per upload to avoid creating a second row through the Shoots Apps Script.

Progress counts each video with an included upload once. A saved shoot URL takes priority over a unique booking creator and date match. When two shoots share those details, an explicit URL is needed to distinguish them. A manual Posts paste does not update the shoot's URL cell.

**Posts** lets you add another upload to an existing video. You can also open the same cross-post form by selecting a linked thumbnail on Shoots.

1. Search by caption, creator, video ID, sponsor or upload URL. Filter by creator or date. Switch between shoot date and earliest known upload across included posts. Grid sorts newest first with undated videos last. Calendar opens the latest matching day. Use the arrows or month menu to jump between months with videos, then select a day to see its cards. Undated matches are available below the calendar. Each card represents one finished video in the generated local gallery. A count beside an icon means the platform has multiple uploads.
2. Select a video card. Click a post ID to copy it or use the arrow to open the upload in a new tab. Select **+ Add cross-post** at the end of the list and paste a direct Instagram, YouTube, TikTok, X, LinkedIn, Threads or Facebook Reel link. Check the detected ID and the existing upload links. A new ID on an existing platform is a valid re-upload. Short LinkedIn URLs cannot be matched to a different destination URL without resolving them.
3. Both forms accept optional likes and views. Use nonnegative whole numbers such as `12,345`, including zero. Leave unknown counts blank. Enter posting creators using comma-separated names from People. **Copy Posts row** prepares a tab-separated row using the current Posts headers. Paste into column A of a completely blank Posts row. Check the values before moving on. The editor never writes to Sheets.
4. Close the dialog and click **Refresh** after pasting. Refresh rereads Sheets for duplicate detection and captions. Run `npm run sheets:sync` to update the actual gallery cards and platform counts, then refresh again. Thumbnails still use the separate download workflow.

The editor reuses the sync credentials above with Viewer access. Each load checks local and live uploads, including excluded and unsynced rows. The check is a snapshot. Changes made after loading require a refresh. Without Sheets, browsing and local duplicate warnings still work. Cross-post copying requires a matching live post and video ID, plus the expected column names. The draft copies creator, shoot date, roles and sponsors from the first matching upload in gallery order. It sets include to TRUE and leaves publication date, captions and any unspecified metrics empty. Live captions stay out of the public catalog.

### Enabling direct Google Sheets saves later

No permission changes are needed for the preview. First test direct saves against a copy of the workbook.

1. In the spreadsheet, click **Share**, find the existing service account by its email and switch **Viewer** to **Editor**. Save the change. Reuse the current local key. No Google Cloud project IAM role change is needed. [Google Drive sharing](https://support.google.com/drive/answer/2494822?hl=en)
2. File access covers the workbook. Restrict edits to People, Shoots and other sensitive ranges using **Data → Protect sheets and ranges**. Keep the key on the local machine. For stronger isolation, use a separate writer account and leave the reader as Viewer. [Sheets scopes](https://developers.google.com/workspace/sheets/api/scopes)
3. Implement a local, same-origin save endpoint with an explicit confirmation. Only this handler should request `https://www.googleapis.com/auth/spreadsheets`. Keep browsing and `sheets:sync` on `spreadsheets.readonly`. Granting Editor alone does not enable saves.
4. Serialize local saves. Reread Posts and verify the video, URL, normalized upload ID and header order immediately before each append. Reject duplicate IDs or URLs. Look up the Posts table by its current metadata and use [appendCells with tableId](https://developers.google.com/workspace/sheets/api/guides/tables) in [spreadsheets.batchUpdate](https://developers.google.com/workspace/sheets/api/reference/rest/v4/spreadsheets/batchUpdate) with `fields: "userEnteredValue"`. Supply typed values including the ID and include checkbox. [API edits do not trigger Apps Script onEdit](https://developers.google.com/apps-script/guides/triggers).
5. Reread after a timeout before retrying. Test double submission, a concurrent manual edit and permissions failure. Check that the new row belongs to the table, existing cells stay intact and a subsequent sync adds just one upload. Separate writers can still race. Revert the account to Viewer when write access is no longer required.

## Creator profiles

Edit **People** in Sheets. Live sync regenerates `src/data/creator-profiles.json` even when there are no new uploads. Only checked **Featured** profiles are exported. A profile appears on the Creators page when it has an included video. Instagram is optional. Image paths point to files under `public/pfp/`, for example `/pfp/alberta.tech.jpg`.

- **Name** is the canonical catalog value. Keep **Source Name** stable for existing creator URLs. Aliases and Instagram handles help match old values. Add a previous name as an alias before renaming someone.
- **Posts → creator** supplies the primary credit on new uploads. Existing primary credits remain local to preserve corrections.
- **posting_creators** lists all publishers of this upload. For a collaboration, select everyone who posted it. For a different solo publisher, select just that account. Blank defaults to the primary creator.
- **appearances** adds featured people to the video’s creator pages. Blank removes additional appearances for this upload. Credits on other uploads of the same video still apply. Unmatched notes and unchecked appearances stay in Sheets.

Live sync refreshes both fields by post ID. A missing upload stays unchanged. A missing credit column stops the sync.

Use dropdown chips or comma-separated names. Sync never copies shoot notes or tagged accounts. The offline `--input` path only appends new posts and uses the saved profiles.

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
3. **Local editor preview available.** Run `npm run editor` to search, check duplicates and copy a cross-post row. See [Local cross-post editor](#local-cross-post-editor).
4. **Add direct saves after preview review.** Test an explicit, duplicate-checked table append on a copy of the spreadsheet. Keep gallery sync separate.
5. Verify a real cross-post end to end and review existing-row differences before adding any automatic updates.

### Existing roadmap

- Record shared posting accounts and coauthors for joint posts separately from appearances by creators or actors who did not post. Use these relationships for the future creator graph without duplicating gallery cards or totals.
- Add an entry form for new posts and videos to reduce cell-by-cell data entry.
- Automate fields where possible, including deriving post IDs from URLs and publish dates from exact timestamps.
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
