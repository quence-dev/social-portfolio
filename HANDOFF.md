# Development handoff

Read [AGENTS.md](AGENTS.md) for project rules, the [README](README.md) for setup and priorities, and the [catalog guide](docs/catalog.md) for operational details. Check the current branch and working tree before editing. Preserve unrelated catalog and thumbnail changes.

## Current baseline

The Content Tracker cutover is complete on `main`. The local editor and the public site are separate Vite entries. The editor writes to Sheets, sync pulls changes into the repository, and Pages builds from committed files. No Notion integration or live database is required. Running sync alone does not publish changes.

| Area | Where to start | Behavior to preserve |
| --- | --- | --- |
| Gallery | [Component map](README.md#editing-the-public-site), `src/VideoModal.tsx`, `src/player.ts` | One card per work. Platform buttons select uploads. Loaded YouTube and TikTok players pause and stay mounted until modal close. Other embeds reload on switch. |
| Editor | `src/editor/main.tsx`, `Gallery.tsx`, `PreviewDialog.tsx`, `Shoots.tsx`, `VideoDetails.tsx`, `EditPost.tsx` | Sticky top bar with Posts/Shoots/People tabs (per-tab scroll memory), Sheets status/Refresh and Upload queue popover. Posts supports Grid, Calendar and Excluded views plus per-card hover `+` quick-add and queued badges. Single saves fetch metrics on submit; Upload all batches lookups via `/lookup-batch`. View shoot expands the linked booking. |
| Matching | `scripts/editor/editor-catalog.mjs`, `scripts/editor/editor-url.mjs` | Explicit shoot URLs outrank a unique creator/date match. Avoid guessing when bookings collide. Preserve platform ID case, underscores and meaningful query parameters. |
| Writes | `scripts/editor/editor.mjs`, `scripts/editor/editor-save.mjs`, `scripts/editor/editor-queue.mjs` | Recheck live headers, destination, duplicates and original rows. Edits to appearances, roles and sponsors apply across all uploads, including excluded ones. Dates, posting credits, counts and inclusion belong to each upload. |
| Sync | `scripts/sheets/sync-sheets-posts.mjs`, `scripts/merge-posts.mjs`, `scripts/sheets/sheets-people.mjs` | Match by post ID and normalized URL. Preserve local primary credit corrections, exact timestamps and higher counts. Missing metrics stay unknown. Live sync regenerates featured profiles. |
| Build | `scripts/import-posts.mjs`, `src/data/` | Regenerate rather than hand-edit the gallery. Review generated diffs after tests and builds. Check `npm run posts:status` for current coverage instead of relying on old counts. |

## Public metrics refresh

Run the [one-step metrics refresh](docs/catalog.md#refreshing-public-metrics) (`npm run metrics:refresh`) after Sheets sync. It runs platforms concurrently in batches—`yt-dlp` (25 URLs/batch) for YouTube, TikTok, X and Facebook, and Apify (`apify/instagram-scraper`, 50 URLs/batch) for Instagram when `APIFY_TOKEN` is set in `.env` (falling back to `yt-dlp` dates-only if unset). Each finished batch checkpoints `data/posts.csv` and `.auth/metrics-history.json`, and the run automatically rebuilds `src/data/gallery.generated.json` at the end. It never writes to Sheets or runs during deployment. Keep requests keyed by upload. For X, match `display_id` to the status because `id` can identify the attached video. Post views may differ from video plays.

The initial backfill recovered 148 publish dates, including six LinkedIn dates checked separately. `npm run metrics:instagram` also records imported post IDs in `.auth/metrics-history.json` so imported Apify datasets are skipped until due. Leave unavailable values blank. Use `--all --missing --plan` for current gaps on supported platforms and `npm run posts:status` for wider catalog coverage.

## Verification still needed

- **Offline recovery** — Verified end-to-end on a separate workbook copy (queued offline save survived restart, wrote once on reconnect, and stopped for review on a stale-row conflict). Use the [separate workbook copy steps](docs/catalog.md#testing-direct-google-sheets-saves-on-a-separate-copy) again after any future queue or save changes.
- **Next real upload** — Check the editor save, sync summary, cover selection, generated diff and local preview together. Never add fake uploads to production. Run sync only when a catalog update is intended.
- **Editor changes** — The public build does not bundle the editor. Check `npm run editor` separately, including a linked video, an empty shoot and a populated shoot. Stop the other server first. Both use port 5173.

## Remaining metrics work

- Successful checks that leave gaps use a 24-hour cooldown. Use `--all --missing --plan` to see gaps regardless of cooldown.
- Keep Facebook date-only until counts are reliable (views were consistently lower than saved values and likes were unavailable). Verify the meaning of each count against a small sample before enabling it.
- Keep LinkedIn manual. Monitor Apify credit usage on Instagram refreshes (`APIFY_TOKEN` in `.env`). Review aggregation terms before considering the official YouTube API.

## Constraints for future work

- The editor opens from local data and refreshes Sheets in the background, deferring updates during edits. The queue and last editor snapshot are private, per workbook, under `.auth/editor/`. Retries run in the editor server every 15 seconds. A conflict or uncertain write requires review. Never blindly replay an unconfirmed append. Keep credentials, cached drafts and private notes out of Git and public assets.
- For the proposed creator graph, distinguish the booking contact, publishing accounts and on-camera participants. A booking credit or Instagram tag alone does not establish an appearance. Audit historical defaults first. Use featured identities only and deduplicate collaborations by video ID. Creator totals may overlap. Site-wide totals count each included upload once.
- Google Calendar import, Astro, clean URLs and CMS choices remain exploratory. Keep current hash links and the static deployment working. Video self-hosting is on hold.

Update this file when the baseline, risks or next verification steps change. Keep durable priorities in the README and detailed procedures in the catalog guide.

## Step 10A

Live backfill verified. All 49 profiles and 120 bookings have unique IDs. 617 of 624 Posts matched independently. The seven edit-only uploads of video-0177 have no booking by design. See [Apps Script setup](docs/stable-ids.md) for the private script workflow. Profile credits still use names.

## Step 10B

People has Type and Affiliation dropdowns. The initial fill covered 39 individuals, six companies and four shows. The editor picker reads both. See [catalog guide](docs/catalog.md) for sync rules. The one-time table setup is complete.

## Step 10C

The local People tab supports new and existing profiles. See `src/editor/People.tsx` and `scripts/editor/editor-profiles.mjs`. Profile saves require a connection. A live test appended and renamed one unfeatured profile, preserving its ID. The editor retains historical Instagram handles and protects referenced aliases. The generated Tracker.gs needs reinstalling for the matching spreadsheet appearance defaults.
