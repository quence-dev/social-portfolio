# Development handoff

Read [AGENTS.md](AGENTS.md) for project rules, the [README](README.md) for setup and priorities, and the [catalog guide](docs/catalog.md) for operational details. Check the current branch and working tree before editing. Preserve unrelated catalog and thumbnail changes.

## Current baseline

The Content Tracker cutover is complete on `main`. The local editor and the public site are separate Vite entries. The editor writes to Sheets, sync pulls changes into the repository, and Pages builds from committed files. No Notion integration or live database is required. Running sync alone does not publish changes.

| Area | Where to start | Behavior to preserve |
| --- | --- | --- |
| Gallery | [Component map](README.md#editing-the-public-site), `src/VideoModal.tsx`, `src/player.ts` | One card per work. Platform buttons select uploads. Loaded YouTube and TikTok players pause and stay mounted until modal close. Other embeds reload on switch. |
| Editor | `src/editor/main.tsx`, `PreviewDialog.tsx`, `Shoots.tsx`, `VideoDetails.tsx`, `EditPost.tsx` | Posts supports grid and calendar. View shoot expands the linked booking. Shoots filters by booking creator, status and search. The plus tile adds another video. |
| Matching | `scripts/editor/editor-catalog.mjs`, `scripts/editor/editor-url.mjs` | Explicit shoot URLs outrank a unique creator/date match. Avoid guessing when bookings collide. Preserve platform ID case, underscores and meaningful query parameters. |
| Writes | `scripts/editor/editor.mjs`, `scripts/editor/editor-save.mjs`, `scripts/editor/editor-queue.mjs` | Recheck live headers, destination, duplicates and original rows. Edits to appearances, roles and sponsors apply across all uploads, including excluded ones. Dates, posting credits, counts and inclusion belong to each upload. |
| Sync | `scripts/sheets/sync-sheets-posts.mjs`, `scripts/merge-posts.mjs`, `scripts/sheets/sheets-people.mjs` | Match by post ID and normalized URL. Preserve local primary credit corrections, exact timestamps and higher counts. Missing metrics stay unknown. Live sync regenerates featured profiles. |
| Build | `scripts/import-posts.mjs`, `src/data/` | Regenerate rather than hand-edit the gallery. Review generated diffs after tests and builds. Check `npm run posts:status` for current coverage instead of relying on old counts. |

## Public metrics refresh

Run the [preview and apply workflow](docs/catalog.md#previewing-public-metrics) after Sheets sync. The local command uses public metadata from `yt-dlp`. It never writes to Sheets or runs during deployment. Keep requests keyed by upload. For X, match `display_id` to the status because `id` can identify the attached video. Post views may differ from video plays.

The initial backfill recovered 148 publish dates, including six LinkedIn dates checked separately. The missing-count run updated 39 of 40 uploads using the CLI and a separate local batch lookup. YouTube upload `youtube-UXvONj9HKYI` returned no like count. Leave unavailable values blank. Use `--all --missing --plan` for current gaps on supported platforms and `npm run posts:status` for wider catalog coverage.

## Verification still needed

- **Offline recovery** — Verified end-to-end on a separate workbook copy (queued offline save survived restart, wrote once on reconnect, and stopped for review on a stale-row conflict). Use the [separate workbook copy steps](docs/catalog.md#testing-direct-google-sheets-saves-on-a-separate-copy) again after any future queue or save changes.
- **Next real upload** — Check the editor save, sync summary, cover selection, generated diff and local preview together. Never add fake uploads to production. Run sync only when a catalog update is intended.
- **Editor changes** — The public build does not bundle the editor. Check `npm run editor` separately, including a linked video, an empty shoot and a populated shoot. Stop the other server first. Both use port 5173.

## Remaining metrics work

- Verify a full run of the standard CLI and a repeat run against the same local history. Check partial failures and rate limits. Consider batching to reduce process startup time while retaining per-upload identity checks and request pacing.
- Successful checks that leave gaps now use a 24-hour cooldown. Check repeated limited runs against local history. Use `--all --missing --plan` to see gaps regardless of cooldown.
- Keep Instagram and Facebook date-only until counts are reliable. Instagram views were unavailable. Facebook views were consistently lower than saved values and likes were unavailable. Verify the meaning of each count against a small sample before enabling it.
- Keep LinkedIn manual. If evaluating Apify for remaining gaps, check pricing and available credits, preview the estimated cost and enforce a spending cap before requests. No paid provider is configured. Review aggregation terms before considering the official YouTube API.

## Constraints for future work

- The queue and last editor snapshot are private, per workbook, under `.auth/editor/`. Retries run in the editor server every 15 seconds. A conflict or uncertain write requires review. Never blindly replay an unconfirmed append. Keep credentials, cached drafts and private notes out of Git and public assets.
- For the proposed creator graph, distinguish the booking contact, publishing accounts and on-camera participants. A booking credit or Instagram tag alone does not establish an appearance. Audit historical defaults first. Use featured identities only and deduplicate collaborations by video ID. Creator totals may overlap. Site-wide totals count each included upload once.
- Google Calendar import, Astro, clean URLs and CMS choices remain exploratory. Keep current hash links and the static deployment working. Video self-hosting is on hold.

Update this file when the baseline, risks or next verification steps change. Keep durable priorities in the README and detailed procedures in the catalog guide.

## Step 10A

Live backfill verified. All 49 profiles and 120 bookings have unique IDs. 617 of 624 Posts matched independently. The seven edit-only uploads of video-0177 have no booking by design. See [Apps Script setup](docs/stable-ids.md) for the private script workflow. Profile credits still use names.

## Step 10B

People has Type and Affiliation dropdowns. The initial fill covered 39 individuals, six companies and four shows. The editor picker reads both. See [catalog guide](docs/catalog.md) for sync rules. The one-time table setup is complete.

## Step 10C

The local People tab supports new and existing profiles. See `src/editor/People.tsx` and `scripts/editor/editor-profiles.mjs`. Profile saves require a connection. A live test appended and renamed one unfeatured profile, preserving its ID. The editor retains historical Instagram handles and protects referenced aliases. The generated Tracker.gs needs reinstalling for the matching spreadsheet appearance defaults.
