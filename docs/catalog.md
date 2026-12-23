# Maintaining the catalog

[Back to the portfolio README](../README.md)

Operational reference for data rules, credentials, CLI workflows, and non-obvious behavior.

## Catalog validation

- Keep one field per column in `data/posts.csv`. Quote fields containing commas or line breaks and double any quote inside a quoted field. Malformed quotes and extra columns stop the import.
- Accepted dates: `YYYY-MM-DD`, US `M/D/YYYY`, or ISO timestamps with a time zone. Two-digit years mean 2000–2099. The gallery groups timestamps by UTC day. Invalid calendar dates fail validation.
- Leave unknown counts blank—zero is a known count. Imports and refreshes keep the higher known count for each metric independently.

## Syncing Posts from Google Sheets

**Content Tracker** is the primary workbook for both the local editor and sync (`Posts`, `People`, and `Content Creation - Shoots`). Set both `GOOGLE_SHEETS_SPREADSHEET_ID` and `GOOGLE_SHEETS_EDITOR_SPREADSHEET_ID` in the ignored `.env` to the Content Tracker ID for normal operation; omit the editor variable for read-only mode. GitHub Pages builds from committed files and needs no credentials.

### One-time service account setup

1. In [Google Cloud](https://console.cloud.google.com/apis/library/sheets.googleapis.com), enable the Google Sheets API.
2. Create a [service account](https://console.cloud.google.com/iam-admin/serviceaccounts) named `social-portfolio-reader` (skip project roles and delegation).
3. Share Content Tracker with the service account as **Editor** (for direct saves) or **Viewer** (read-only).
4. Under **Keys → Add key → Create new key → JSON**, save the key as `google-sheets.json` in the repo root (ignored by Git and Vite), run `chmod 600 google-sheets.json`, and set `GOOGLE_APPLICATION_CREDENTIALS` to its absolute path in `.env` (default fallback: `~/.config/social-portfolio/google-sheets.json`). Keep keys out of `public/`.
5. Set `GOOGLE_SHEETS_SPREADSHEET_ID` in `.env` to the ID between `/d/` and `/edit` in the sheet URL.

### Running sync

```sh
npm run sheets:sync                                     # live sync from Google Sheets
npm run sheets:sync -- --input /path/to/posts.csv       # offline CSV export (no credentials)
npm run posts:status                                    # missing covers, dates, metrics by upload
npm run posts:status -- --gallery                       # only gallery cards with no usable cover
```

- **What sync updates vs. preserves:** Matches existing rows by `post_id` and normalized URL (verifying `video_id` when present). Appends new uploads and updates roles, sponsors, shoot date, inclusion (`TRUE`/`FALSE`), and credits, while preserving local primary creator corrections, exact timestamps, and higher counts. Deleting a row in Sheets does not remove it locally.
- **Columns & privacy:** Only local catalog columns are copied; extra fields (`tagged_accounts`, live captions, shoot notes) stay in Sheets. Threads and Facebook Reels fall back to `Other`. Sync never writes to Sheets.
- **Manual counts (`views`, `likes`):** Whole numbers only (thousands separators like `12,345` work; abbreviations like `12K` fail validation). Blanks and `-1` preserve saved counts. To lower an overcount, fix both Sheets and `data/posts.csv`.
- **Publish date overrides:** A manual publish date in Sheets overrides a stored timestamp via `publish_date_override`. Clearing it in Sheets restores the stored timestamp; otherwise a blank publish date preserves the local date.

## Local cross-post editor

Run `npm run editor` and open [127.0.0.1:5173](http://127.0.0.1:5173/). It shares port 5173 with `npm run dev` (stop the other server first) and binds to loopback only. Restart after server code changes; check the terminal for per-step timing logs (`auth`, `lookup`, `validate`, `write`).

### Key behavior & caveats

- **Snapshot model:** Each load snapshots live Sheets + local CSV (including excluded/unsynced rows). External edits require clicking **Refresh**. Without Sheets access, browsing and local duplicate warnings still work.
- **Shoot matching & IDs:** An explicit shoot URL outranks a unique booking creator + date match; colliding bookings need an explicit URL. Proposed video IDs are `max(numeric IDs) + 1` and are not reserved—avoid running the Shoots Apps Script for the same upload. Adding a Posts row never updates `Content Creation - Shoots`, and [API writes do not trigger Apps Script `onEdit`](https://developers.google.com/apps-script/guides/triggers).
- **URL normalization:** Recognized platform links strip query strings and fragments (keeping `v` on YouTube watch URLs). Short links like `lnkd.in` cannot be matched to a destination URL without resolving them.
- **Single save vs. Upload queue:**
  - **Save to Google Sheets** runs an on-submit `/lookup` for blank date/views/likes, then writes to Sheets and triggers background cover download + WebP optimization.
  - **Add to Queue → Upload all** stages drafts locally (still counted in duplicate and next-ID checks), fetches metrics for all queued drafts in one `/lookup-batch` call (one Apify call for Instagram + parallel `yt-dlp` batches), then appends each row to Sheets.
- **Edits & write safety:** Single-upload edits only write changed cells and abort if the row moved or changed since load. **Edit video** updates changed appearances, roles, or sponsors across all rows sharing the `video_id` (including excluded rows), leaving posting creators, dates, metrics, and inclusion per upload. Saves serialize in one process—avoid concurrent manual edits in Sheets during a save.

### Offline saves

Loading the editor online once with write access caches a private snapshot in `.auth/editor/` (gitignored; contains shoot notes and contacts). Offline, the editor uses this snapshot to stage new uploads and edits.

- When Sheets is unreachable or rate-limited, saves queue locally and retry once every 15 seconds while `npm run editor` is running (closing the browser is fine; stopping the server pauses retries).
- Queued saves participate in duplicate and next-ID checks and appear in the gallery once confirmed and refreshed.
- **Conflict stops:** If a target row changed or a write could not be confirmed, automatic retries stop for that entry. Check `Posts` in Sheets first—never blindly replay an unconfirmed append. Copy any needed values, discard the pending entry, and reapply if needed. Wait for confirmed saves before running `npm run sheets:sync`.

### Testing direct Google Sheets saves on a separate copy

1. Make a copy of Content Tracker and share it with the service account (`client_email` in `google-sheets.json`) as **Editor**.
2. Set `GOOGLE_SHEETS_EDITOR_SPREADSHEET_ID` in `.env` to the copy's ID while keeping `GOOGLE_SHEETS_SPREADSHEET_ID` on the production workbook.
3. Restart `npm run editor` and verify the workbook ID suffix in the status bar before testing writes.
4. Restore `GOOGLE_SHEETS_EDITOR_SPREADSHEET_ID` to the production ID and restart when done.

Only the local save endpoints request Sheets write scope; browsing and sync request read-only scope. Revert sharing to **Viewer** to revoke write access.

## Creator profiles

Live sync regenerates `src/data/creator-profiles.json` from `People` even when no new uploads arrive. Only checked **Featured** profiles are exported, and a profile appears on the public Creators page only when it has an included video. CSV-only sync (`sheets:sync -- --input`) does not refresh People or existing creator credits.

- **Naming & renames:** `Source Name` anchors public creator URLs—keep it stable. Add a previous name to aliases before renaming; the editor protects referenced aliases and retains historical Instagram handles, but does not rewrite historical Posts or Shoots rows.
- **Credits:** `Posts → creator` sets the primary credit on new uploads (existing primary credits stay local). `posting_creators` lists all publishers (blank defaults to primary creator). `appearances` lists everyone on camera (blank removes extra appearances for that upload; unfeatured/unknown names stay private).
- **Affiliations:** Optional link to another People row; does not grant posting or appearance credit and is only exported when both profiles are featured.
- **Profile saves:** Require a live connection (never queued offline) and serialize with post saves. Unfeature profiles instead of deleting rows—the editor allocates the next ID from the highest existing People ID and cannot read Apps Script's private counter, so deleting the highest row can reuse an ID.
- **Portraits:** Store under `public/pfp/` (e.g. `/pfp/alberta.tech.jpg`).

## Refreshing public metrics

One command refreshes public metrics and missing publish dates across all supported platforms. YouTube, TikTok, X, and Facebook use local `yt-dlp`. When `APIFY_TOKEN` is set in `.env`, Instagram uses Apify (`apify/instagram-scraper`) for views, likes, and missing dates; otherwise Instagram falls back to `yt-dlp` for missing dates only. LinkedIn and Threads are skipped.

```sh
npm run metrics:refresh -- --plan              # dry-run: list due uploads, no network/writes
npm run metrics:refresh -- --missing --limit 5 # fill up to 5 gaps
npm run metrics:refresh                        # routine refresh of all due uploads
```

- **Execution & checkpointing:** Runs platforms concurrently in batches (25 URLs per `yt-dlp` batch; 50 per Apify batch). Validates and checkpoints `data/posts.csv` and `.auth/metrics-history.json` after each finished batch, then rebuilds `src/data/gallery.generated.json` at the end. Never writes to Sheets. If interrupted or rate-limited (rate limits stop only that platform), finished batches are preserved and remaining/failed uploads stay due.
- **Schedule:**

| Upload age | Time between successful checks |
| --- | --- |
| Never checked | Due immediately |
| Still missing supported data | 1 day |
| Under 7 days | 1 day |
| 7 to under 30 days | 7 days |
| 30 through 90 days | 30 days |
| Over 90 days | 90 days |

Age uses `publish_date_override` first, then the stored timestamp/date at midnight UTC. Missing data runs first, newest first, undated last. A successful check that still leaves a gap waits 24 hours before retrying (including with `--missing`).

- **Flags:**
  - `--plan` — list due IDs without requests or writes
  - `--limit N` — cap selection after sorting
  - `--missing` — only uploads with missing supported fields (still raises known counts)
  - `--days N` — only uploads published within the last `N` days
  - `--all` — bypass schedule timing while respecting other filters (e.g. `--all --days 30`, `--all --missing --plan`)
  - `--platform <youtube|tiktok|x|instagram|facebook>` — restrict to one platform
  - `--post <post_id>` — force a single upload, bypassing timing
- **Data rules:** Missing API values never erase saved data; existing dates and overrides are preserved; new timestamps are UTC; zero counts fill blanks. Failed lookups exit nonzero. Separate from `refresh:all` and the legacy tools below.

## Importing Instagram metrics

Import a Reel-scraper or Apify JSON export into `data/posts.csv`:

```sh
npm run metrics:instagram -- --input /absolute/path/to/reel-scraper.json
npm run build
```

Merges matching included Instagram posts (without overwriting known counts with unavailable values) and records matched post IDs in `.auth/metrics-history.json` so `metrics:refresh` skips them until due.

## Refreshing Instagram data (legacy Playwright)

Authenticated Playwright session fallback (requires `npx playwright install chromium`):

```sh
npm run refresh -- --login   # log in via browser window, then press Enter
npm run refresh              # updates data/refresh.json and public/thumbnails/
npm run import
```

Commit `data/refresh.json`, `public/thumbnails/`, and generated gallery data; keep `.auth/` uncommitted.

## Auto-downloading thumbnails (`yt-dlp`)

```sh
npm run refresh:all                                            # sync Sheets + auto-thumbnails + WebP variants + gallery status
npm run thumbnails:auto                                        # download missing covers (skips videos that already have one)
npm run thumbnails:auto -- --all-posts                         # fill missing covers per upload
npm run thumbnails:auto -- --dry-run --limit 5 --platform tiktok
```

Uses `i.ytimg.com` / oEmbed for YouTube and `yt-dlp` for TikTok, X, Facebook, and public Instagram posts. Existing thumbnails are never overwritten unless `--overwrite` is passed. Saving a new upload in `npm run editor` runs this automatically in the background.

Install `yt-dlp` on macOS once:

```sh
curl -L https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp_macos -o /opt/homebrew/bin/yt-dlp && chmod +x /opt/homebrew/bin/yt-dlp
```

### Optimized covers & format priority

- Keep exact `post_id` case and underscores in `public/thumbnails/<post_id>.<ext>`. Format priority when multiple exist: `JPG > JPEG > PNG > WebP`.
- `npm run thumbnails:optimize` generates responsive WebP variants (`384w`/`768w` portrait/square, `512w`/`1024w` landscape) in `public/thumbnails/responsive/` (also run automatically by `npm run editor` and `npm run thumbnails:auto`). `npm run import` attaches them as `srcset` for the grid while keeping the full-resolution cover for the modal.
- Keep original PNG sources in gitignored `originals/thumbnails/`; only `public/` is deployed.

### Fallback Instagram cover downloaders

Both save `public/thumbnails/<post_id>.jpg`, skip existing files, and accept `-- --headless`, `-- --limit 1`, and `-- --overwrite`:

```sh
npm run thumbnails                  # Trendsee (Playwright, one request at a time)
npm run thumbnails:fastvideosave    # FastVideoSave (Playwright, direct CDN save)
```

## Append-only CSV import

Merge an exported Posts CSV without touching existing local dates or metrics:

```sh
npm run posts:merge -- --input /absolute/path/to/new-posts.csv
npm run posts:status
```

Skips existing uploads and stops if a new URL collides with an existing `post_id`. Use `npm run import` when you only need to rebuild `src/data/gallery.generated.json`.
