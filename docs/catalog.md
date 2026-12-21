# Maintaining the catalog

[Back to the portfolio README](../README.md)

## Catalog validation

- Keep one field per column in `data/posts.csv`. Quote fields containing commas or line breaks and double any quote inside a quoted field. The Sheets reader allows omitted trailing cells. Malformed quotes and extra columns stop the import.
- Use `YYYY-MM-DD`, US month/day/year dates or ISO timestamps with a time zone. Two-digit years mean 2000–2099. The gallery groups timestamps by UTC day. Invalid calendar dates fail validation.
- Leave unknown counts blank. Instagram imports and cached refreshes retain the higher known count for each metric independently. Zero is a known count.

## Syncing Posts from Google Sheets

**Content Tracker** is the primary workbook for both the local editor and sync. Use its Posts, People and Content Creation - Shoots tabs. Set both spreadsheet ID variables in the private `.env` to the Content Tracker ID for normal operation. Omit the editor variable for read-only use. The GitHub Pages build uses the committed catalog and needs no Sheets credentials.

1. In [Google Cloud](https://console.cloud.google.com/apis/library/sheets.googleapis.com), select or create a project and enable the Google Sheets API.
2. Create a [service account](https://console.cloud.google.com/iam-admin/serviceaccounts) named `social-portfolio-reader`. Skip optional project roles and delegation.
3. Share Content Tracker with the service account as **Editor** for direct saves or **Viewer** for read-only access. This grants access to every tab in the file. Sync reads `Posts` and `People`.
4. Open the service account, choose **Keys → Add key → Create new key → JSON**. Save it as `google-sheets.json` in the project root, where Git and Vite ignore it. Run `chmod 600 google-sheets.json` and set `GOOGLE_APPLICATION_CREDENTIALS` to its absolute path in the ignored `.env`. Without this setting the script looks in `~/.config/social-portfolio/google-sheets.json`. Keep keys out of `public/`. Never paste the key into chat or commit it.
5. Set `GOOGLE_SHEETS_SPREADSHEET_ID` in `.env` to the part of the spreadsheet URL between `/d/` and `/edit`. Run `npm run sheets:sync`. Google’s library obtains a short-lived read-only token each run. The old `GOOGLE_SHEETS_ACCESS_TOKEN` fallback works when no key is configured or present.

Sync prints summary counts. Run `npm run posts:status` for missing fields and URLs by upload.

For an exported Posts tab, run `npm run sheets:sync -- --input /path/to/posts.csv` without Google credentials.

Sync validates the candidate catalog before saving. It appends new uploads and updates matching existing posts while preserving corrected primary credits. It rebuilds the CSV gallery using local thumbnails and reports missing data. To download Instagram covers separately, run `npm run thumbnails:fastvideosave`, then `npm run import` to pick up the files. Preview using `npm run dev`. Only columns in the local catalog are copied. Extra fields such as `tagged_accounts` stay in Sheets. Threads and Facebook Reels use the existing Other platform fallback. Sync never writes to Sheets.

### Optional manual counts

Add `views` and/or `likes` to Posts. Enter whole numbers per upload, including zero. Thousands separators like `12,345` work. Leave unavailable values blank. Both live sync and `sheets:sync -- --input` update matching post IDs and URLs even when no new uploads arrive. Missing columns, blanks and `-1` preserve saved counts. Abbreviations like `12K` stop the sync before saving.

Sync keeps the higher count for each metric independently. A stale Sheets value cannot lower a saved count. Zero fills an unknown count. To correct an overcount, fix both the sheet and the local CSV. The separate `posts:merge` command remains append-only.

## Local cross-post editor

Run `npm run editor` and open [the editor](http://127.0.0.1:5173/). It uses the same port as `npm run dev`. Stop the other server with Ctrl+C first. This separate Vite entry runs only on loopback. GitHub Pages gets the normal portfolio.

**Shoots** reads dated bookings from `Content Creation - Shoots`. Filter by booking creator or status, or search locations, people, appearances, sponsors, notes, dates and video IDs. Expand a booking and select **Add video** for the first video or the **+** tile after existing videos. Paste a public upload URL. The form uses the booking creator and date, defaults to videographer, and lets you edit roles, sponsors, appearances (Who plus Other Actors) and posting creators (Who). It proposes one more than the highest numeric video ID in Posts or the local CSV. The proposed ID is not reserved. Use one entry workflow per upload to avoid creating a second row through the Shoots Apps Script.

Progress counts each video with an included upload once. A saved shoot URL takes priority over a unique booking creator and date match. When two shoots share those details, an explicit URL is needed to distinguish them. Adding a Posts row does not update the shoot's URL cell.

**Posts** lets you add another upload to an existing video. You can also open the same cross-post form by selecting a linked thumbnail on Shoots.

1. Search by caption, creator, video ID, sponsor or upload URL. Filter by creator or date. Switch between shoot date and earliest known upload across included posts. Grid sorts newest first with undated videos last. Calendar opens the latest matching day. Use the arrows or month menu to jump between months with videos, then select a day to see its cards. Undated matches are available below the calendar. Each card groups the included Posts rows for one video ID. A count beside an icon means the platform has multiple uploads.
2. Select a video card. **View shoot** opens the linked booking in Shoots and clears filters so it is visible. Click a post ID to copy it or use the arrow to open the upload in a new tab. Select **+ Add** below the list and paste a direct Instagram, YouTube, TikTok, X, LinkedIn, Threads or Facebook Reel link. Both forms remove query parameters and fragments from recognized links, keeping the video ID parameter on YouTube watch links. Check the detected ID and the existing upload links. A new ID on an existing platform is a valid re-upload. Short LinkedIn URLs cannot be matched to a different destination URL without resolving them.
3. Both forms accept an optional publish date, likes and views. Use nonnegative whole numbers such as `12,345`, including zero. Leave unknown counts blank. For **Appearances** and **Posting creators**, search People by name or handle. Click a suggestion or use the arrow keys and Enter. Press Enter to keep freeform text, or paste multiple names separated by commas. Remove a chip with ×. Unknown appearances stay private. Add unknown posting creators to People before syncing. For new videos and cross-posts, **Save to Google Sheets** starts the save immediately. All saves show a running timer after three seconds. A success notice shows the elapsed time after Google acknowledges the write or a follow-up read verifies it. The editor terminal logs authentication, validation and write times in milliseconds. Restart the editor after server code changes.
4. Direct saves refresh the editor automatically. After an external edit, click **Refresh**. You can open a new card from its shoot and add cross-posts immediately. Download thumbnails separately and refresh to pick up new files.

The editor reuses the sync credentials above. By default it only reads Sheets. Each load checks local and live uploads, including excluded and unsynced rows. The check is a snapshot. Changes made after loading require a refresh. Without Sheets, browsing and local duplicate warnings still work. Adding a cross-post requires a matching live post and video ID, plus the expected column names. The draft copies creator, shoot date, appearances, roles and sponsors from the first included upload in sheet order. It sets include to TRUE and leaves captions and any unspecified dates or metrics empty. Live captions stay out of the public catalog.

### Offline saves

Load the editor online once with write access. The server caches its latest editor snapshot in the gitignored `.auth/editor/` directory. Keep this private as it contains shoot notes, contacts and upload data. Offline, you can use this snapshot to add uploads and edit existing ones. Without a snapshot, the local CSV still supports browsing.

The editor queues saves locally when Sheets is unreachable before a write or rate-limits it. Expand a pending entry above the gallery to inspect it. Leave `npm run editor` running to retry one pending save every 15 seconds. Closing the browser is fine. Stopping the server pauses retries until the next start with the same workbook. Pending uploads participate in local duplicate and next-ID checks. They appear in the gallery after Sheets confirms the write and the editor refreshes.

If a row or ID changed, or a write could not be confirmed, check Posts before retrying. The editor stops automatic retries for that entry. Copy any values you still need from the pending entry, discard it and reapply the change if necessary. Discarding only removes the local draft. Wait for confirmed saves before running `npm run sheets:sync`.

### Editing existing uploads

Open a video and choose **Edit** beside the upload. Review the fields before clicking **Save changes**. The edit starts immediately and shows the same progress and timed result as new uploads. Uncheck **Include** to hide an upload. Restore it from **Posts → Excluded uploads**. The editor only writes changed cells and refuses to save if the row moved or changed since loading. Refresh and reopen the upload if that happens.

- Choose **Edit video** above the upload list to change appearances, roles or sponsors across all uploads sharing the video ID, including excluded rows. Only changed fields are applied unless you explicitly align differing values with the first included upload. Shoot sponsors are editable defaults. Posting creators, dates, metrics and inclusion remain per upload.
- Sync matches the post ID and normalized URL. It checks the video ID when supplied. IDs, URLs, primary creator and group membership stay fixed. Deleting a row in Sheets does not remove it locally.
- Roles, sponsors, shoot date and explicit TRUE/FALSE inclusion sync to existing uploads. Blank sponsors and shoot dates clear those fields. Missing columns leave existing values untouched. A manual publish date can override a stored timestamp via the local `publish_date_override` column. Clearing that override in Sheets restores the timestamp. Otherwise a blank publish date keeps the local date.
- Counts use the higher value. The form shows Sheets values, so a blank count can still have a saved local value. Live sync also resolves posting creators and featured appearances against People. A CSV-only sync does not refresh existing people credits.
- Run `npm run sheets:sync` to rebuild the public catalog from the sync workbook. Review changes before committing. The separate `posts:merge` command remains append-only.

### Testing direct Google Sheets saves on a separate copy

1. Make a test copy of Content Tracker. Share the copy with the service account email (`client_email` in the local JSON key) as **Editor**. No project IAM change is needed. [Google Drive sharing](https://support.google.com/drive/answer/2494822?hl=en)
2. In the project’s private `.env`, set `GOOGLE_SHEETS_EDITOR_SPREADSHEET_ID` to the copy's ID between `/d/` and `/edit`. Keep `GOOGLE_SHEETS_SPREADSHEET_ID` unchanged. The editor now reads and saves to the copy. Sync still reads the original. Remove the editor variable to disable saves.
3. Restart `npm run editor` after changing the workbook. Verify the workbook ID suffix in the status and save form. Test **Shoots → Add video** and **Posts → + Add** with **Save to Google Sheets**. Check Posts for the new rows, dates, checkbox, credits and metrics. Confirm the editor shows the new card and platform icons. Only the public portfolio needs a separate sync.
4. After testing, restore the editor variable to the Content Tracker ID used by sync. Restart the editor and check the suffix. Use `npm run sheets:sync` separately to import saved rows. Download covers separately. Test rows in the copy stay there.

Editor access applies across the workbook. Protect sensitive ranges and unrelated tabs in Sheets. Only the local save handler requests write scope. Browsing and sync request read-only scope. Revert sharing to Viewer to revoke write access. [Sheets scopes](https://developers.google.com/workspace/sheets/api/scopes)

New uploads append to Posts. Upload edits update one Posts row. Video edits update changed fields across all related Posts rows. Neither changes Shoots. [API edits do not trigger Apps Script onEdit](https://developers.google.com/apps-script/guides/triggers). Saves queue in one editor process and recheck live details and duplicates. Avoid simultaneous manual edits or other writers during a save. If a save is unconfirmed, check Posts and refresh before retrying.

## Creator profiles

Open **People** in the local editor or edit the People table directly in Sheets. Search by name, handle or affiliation. Filter by type or visibility. Select a row to edit, or use **Add profile**. New profiles default to Individual and unfeatured. Enter the image path for an existing file under `public/pfp/` if needed. Display names can contain brackets, including a leading bracket. Commas separate names. The editor keeps the source name stable on rename and retains previous names and Instagram handles for matching. Update any credits using an alias before removing it. The editor checks Posts, Shoots, the local catalog and affiliations. It does not rewrite historical posts or bookings.

Profile saves need a live connection. They are serialized with post saves and never queued for automatic retries. Check Sheets and refresh after an uncertain response. Avoid concurrent edits in Sheets during saves. Unfeature profiles instead of deleting rows. The editor allocates the next ID from the highest existing People ID and cannot read Apps Script's private counter. Removing the highest row could allow that number to be reused.

Live sync regenerates `src/data/creator-profiles.json` even when there are no new uploads. Only checked **Featured** profiles are exported. A profile appears on the Creators page when it has an included video. Instagram is optional. Image paths point to files under `public/pfp/`, for example `/pfp/alberta.tech.jpg`.

When adding a row directly in Sheets, choose **Individual**, **Company**, or **Show** in **Type**. The initial fill covered existing rows only. **Affiliation** is optional and uses the Name dropdown from People. Update these selections after renaming a linked profile. The editor searches affiliations and displays them beside the name. Affiliation does not grant a posting or appearance credit. Sync exports the affiliation only when both profiles are featured. Older sheets without these columns still work.

- **Name** is the canonical catalog value. Keep **Source Name** stable for existing creator URLs. Aliases and Instagram handles help match old values. Add a previous name as an alias before renaming someone.
- **Posts → creator** supplies the primary credit on new uploads. Existing primary credits remain local to preserve corrections.
- **posting_creators** lists all publishers of this upload. For a collaboration, select everyone who posted it. For a different solo publisher, select just that account. Blank defaults to the primary creator.
- **appearances** lists everyone on camera, including any publishers who appear. Featured people receive the video on their creator pages. Blank removes additional appearances for this upload. Credits on other uploads of the same video still apply. Unmatched notes and unchecked appearances stay in Sheets.

Live sync refreshes both fields by post ID. A missing upload stays unchanged. A missing credit column stops the sync.

Use dropdown chips or comma-separated names. Sync never copies shoot notes or tagged accounts. With `sheets:sync -- --input`, the CSV can update existing fields and metrics but cannot refresh People or existing creator credits. Use [posts:merge](#append-only-csv-import) to append only.

## Previewing public metrics

After Sheets sync, use the existing locally installed `yt-dlp` to check public uploads. No account or API key is needed. Start small.

```sh
# Inspect the queue offline, then try a small live preview
npm run metrics:refresh -- --plan
npm run metrics:refresh -- --missing --limit 5
```

Review the printed changes. Run the exact `--apply` command printed at the end to apply the saved preview, then run `npm run import` and review the CSV and gallery diff. Previews live under ignored `.auth/`. Apply validates the updated catalog and stops if the source CSV has changed. It makes no network requests and never writes to Sheets. Applying one preview invalidates other previews of the old CSV.

For a routine refresh, run `npm run metrics:refresh` without filters. To discard a preview, skip the apply step. If sync or another edit changes the CSV, generate a fresh preview. If a run reports failures, the saved preview can still contain successful lookups. Review and apply those first, then retry the failed IDs with `--post` after any rate limit has cleared. With no changes there is no apply command.

After applying, check `git diff -- data/posts.csv` and `npm run metrics:refresh -- --missing --plan`. Review and commit the CSV and regenerated gallery together when ready to publish. Keep previews and history private. A blank publish date in Sheets preserves the local timestamp. The editor calendar can use the regenerated gallery date even when the individual Sheets edit field is blank.

Each invocation selects due uploads. It installs no background job. Included YouTube, TikTok and X uploads support views, likes and missing publish timestamps. Instagram and Facebook are eligible only when missing a publish date. LinkedIn and Threads are skipped.

| Upload age | Time between successful checks |
| --- | --- |
| Never checked | Due immediately |
| Still missing supported data | 1 day |
| Under 7 days | 1 day |
| 7 to under 30 days | 7 days |
| 30 through 90 days | 30 days |
| Over 90 days | 90 days |

Age uses the manual publish override first, then the stored timestamp or date at midnight UTC. Missing data comes first, newest first within each group, with undated rows last in their group. A real zero counts as known. After a successful lookup leaves a gap, even if no counts were returned, the upload waits 24 hours before retrying. This also applies to `--missing`.

Local history lives in ignored `.auth/metrics-history.json`, keyed by upload ID. Successful checks with unchanged counts are recorded after the run. Changed uploads count only once applied, using the lookup time. Failed requests stay due. The first run can be large because uploads without history are due immediately.

- `--plan` lists selected IDs without requests or writes. `--limit 5` caps the selection after sorting.
- `--missing` selects only gaps and can still raise known counts on those uploads. `--days 30` restricts selection to known publication times within the past 30 days.
- `--all` bypasses timing while respecting filters. Combine `--all --days 30` to force a check of recent uploads.
- `--platform` accepts `youtube`, `tiktok`, `x`, `instagram` or `facebook`. A specific `--post twitter-2018528334917877972` bypasses timing for that upload.
- Counts can fill blanks with zero. Missing values never erase saved data. Existing dates and overrides are preserved. New timestamps use UTC. A successful lookup may still lack some fields.
- Requests run sequentially with a pause and limited retries. Failed lookups produce a nonzero exit status. Rate limits stop the run. Review any partial preview before applying. This command is separate from `refresh:all` and the older Instagram tools below.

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

## Optimized covers

Keep the full-resolution WebP in `public/thumbnails/<post_id>.webp` and the corresponding PNG source in gitignored `originals/thumbnails/`. Only files under `public/` go into the Pages build. To restore a PNG, copy it back to `public/thumbnails/` and run `npm run import`. Check the generated paths before committing. A JPG, JPEG or PNG with the same post ID takes priority over a WebP.

Run `npm run thumbnails:optimize` to generate responsive WebP variants (`384w`/`768w` for portrait/square, `512w`/`1024w` for landscape) into `public/thumbnails/responsive/`. New covers downloaded via `npm run editor` or `npm run thumbnails:auto` generate these variants automatically, and `npm run import` attaches them as `srcset` for the gallery grid while keeping the full-resolution file in `public/thumbnails/` for the video modal.

## Auto-downloading thumbnails (`yt-dlp`)

`npm run thumbnails:auto` downloads missing covers into `public/thumbnails/<post_id>.jpg` across YouTube, TikTok, X/Twitter, Facebook, and public Instagram posts without third-party downloader websites. YouTube uses `i.ytimg.com` / oEmbed directly; other platforms use [`yt-dlp`](https://github.com/yt-dlp/yt-dlp).

By default, the downloader skips a video if any included upload already has a cover. Use `--all-posts` to fill missing covers per upload. Keep the exact case and underscores of each post ID. For multiple formats of the same upload, the gallery and editor prefer JPG, then JPEG, PNG and WebP.

Run `npm run refresh:all` to sync Sheets, download missing covers, generate responsive WebP variants, and report gallery cards still missing a cover. The final status check rebuilds the gallery. Public metrics refreshes run separately.

Install the standalone macOS binary once:

```sh
curl -L https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp_macos -o /opt/homebrew/bin/yt-dlp && chmod +x /opt/homebrew/bin/yt-dlp
```

Run a batch download (or dry run):

```sh
npm run thumbnails:auto
npm run thumbnails:auto -- --dry-run --limit 5 --platform tiktok
```

When saving a new upload URL in `npm run editor`, the local editor also triggers this downloader in the background after the Sheets write succeeds and logs the result (`Auto-thumbnail { status: 'saved', ... }`) in the editor terminal. Existing thumbnails are never overwritten unless `--overwrite` is passed.

## Downloading thumbnails with Trendsee

This uses the public Trendsee downloader to save each included Instagram thumbnail as `public/thumbnails/<post_id>.jpg`. It skips files already on disk and intentionally runs one request at a time.

```sh
npm run thumbnails
```

Pass `-- --headless` to keep the browser hidden, `-- --limit 1` to test one post, or `-- --overwrite` to replace existing image files.

## Downloading thumbnails with FastVideoSave

This alternative submits an Instagram URL to FastVideoSave and saves its returned CDN image directly as `public/thumbnails/<post_id>.jpg`, without using the browser Downloads folder.

```sh
npm run thumbnails:fastvideosave
```

It accepts the same `-- --headless`, `-- --limit 1`, and `-- --overwrite` options. It waits briefly for FastVideoSave to submit the URL automatically, then uses **Paste** only if the button is visible and the field is empty.

## Append-only CSV import

Export your Posts sheet as a CSV and merge it into the local catalog. The export can contain existing posts too; their local publish dates and metrics are left untouched:

```sh
npm run posts:merge -- --input /absolute/path/to/new-posts.csv
```

The merge skips existing uploads and recognizes common Instagram, YouTube, TikTok, X/Twitter, and LinkedIn URL formats. It stops if a new URL uses an existing `post_id`. Short links that do not reveal a post ID (such as `lnkd.in`) cannot be matched to their destination automatically. Check what's still missing:

```sh
npm run posts:status
```

This validates the catalog, updates `src/data/gallery.generated.json`, and lists posts missing thumbnails, publish dates, views, or likes. Some missing likes are expected for posts where Instagram does not expose them. Add thumbnails as `public/thumbnails/<post_id>.jpg` and import metrics using the [metrics importer](#importing-instagram-metrics), then run the status command again. `npm run import` remains available when you only need to rebuild the gallery data.

To focus on gallery cards with no thumbnail on any upload, use `npm run posts:status -- --gallery`.
