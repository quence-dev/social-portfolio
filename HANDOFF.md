# Development handoff

Read [AGENTS.md](AGENTS.md) for project rules, the [README](README.md) for setup and priorities, and the [catalog guide](docs/catalog.md) for operational details. Check the current branch and working tree before editing. Preserve unrelated catalog and thumbnail changes.

## Current baseline

The Content Tracker cutover is complete on `main`. The local editor and the public site are separate Vite entries. The editor writes to Sheets, sync pulls changes into the repository, and Pages builds from committed files. No Notion integration or live database is required. Running sync alone does not publish changes.

| Area | Where to start | Behavior to preserve |
| --- | --- | --- |
| Gallery | `src/App.tsx`, `src/player.ts`, `src/styles.css` | One card per work. Platform buttons select uploads. Loaded YouTube and TikTok players pause and stay mounted until modal close. Other embeds reload on switch. |
| Editor | `src/editor/main.tsx`, `Shoots.tsx`, `VideoDetails.tsx`, `EditPost.tsx` | Posts supports grid and calendar. View shoot expands the linked booking. Shoots filters by booking creator, status and search. The plus tile adds another video. |
| Matching | `scripts/editor-catalog.mjs`, `scripts/editor-url.mjs` | Explicit shoot URLs outrank a unique creator/date match. Avoid guessing when bookings collide. Preserve platform ID case, underscores and meaningful query parameters. |
| Writes | `scripts/editor.mjs`, `scripts/editor-save.mjs`, `scripts/editor-queue.mjs` | Recheck live headers, destination, duplicates and original rows. Edits to appearances, roles and sponsors apply across all uploads, including excluded ones. Dates, posting credits, counts and inclusion belong to each upload. |
| Sync | `scripts/sync-sheets-posts.mjs`, `scripts/merge-posts.mjs`, `scripts/sheets-people.mjs` | Match by post ID and normalized URL. Preserve local primary credit corrections, exact timestamps and higher counts. Missing metrics stay unknown. Live sync regenerates featured profiles. |
| Build | `scripts/import-posts.mjs`, `src/data/` | Regenerate rather than hand-edit the gallery. Review generated diffs after tests and builds. Check `npm run posts:status` for current coverage instead of relying on old counts. |

## Public metrics experiment

See the [preview and apply workflow](docs/catalog.md#previewing-public-metrics). One live preview per supported platform and an X apply on a disposable copy passed. The command now selects due uploads using local history. Inspect the first run with `--plan` and use `--all` to bypass timing. Full-catalog coverage remains unverified. Keep Instagram and Facebook date-only. X matches the status via `display_id`.

## Verification still needed

- **Offline recovery** has automated and simulated coverage. Use a [separate workbook copy](docs/catalog.md#testing-direct-google-sheets-saves-on-a-separate-copy) for an end-to-end test. Change only `GOOGLE_SHEETS_EDITOR_SPREADSHEET_ID`, restart the editor and verify the suffix. Load online once, queue a save while disconnected, restart, reconnect and confirm exactly one write. Check a stale row stops for review. Resolve pending drafts before restoring the original setting and restarting.
- **Next real upload** — Check the editor save, sync summary, cover selection, generated diff and local preview together. Never add fake uploads to production. Run sync only when a catalog update is intended.
- **Editor changes** — The public build does not bundle the editor. Check `npm run editor` separately, including a linked video, an empty shoot and a populated shoot. Stop the other server first. Both use port 5173.

## Planned metrics refresh

The proposed `npm run metrics:refresh` command is not implemented. Run it locally after `sheets:sync` and before building. Keep thumbnails independent. Reuse the Instagram JSON importer and existing catalog validation. Keep API credentials in the private local environment. Do not write to Sheets or fetch on page load.

1. Start with [FxTwitter](https://github.com/FxEmbed/FxEmbed/wiki/Status-Fetch-API) for X. This unofficial API needs no key. Pace requests and distinguish post views from video plays.
2. Batch public URLs through Apify’s [Instagram Reel Scraper](https://apify.com/apify/instagram-reel-scraper/pricing) and [TikTok Video Scraper](https://apify.com/clockworks/tiktok-video-scraper/pricing). Verify the response fields on a small sample. Map Instagram `videoPlayCount` and `likesCount`, TikTok `playCount` and `diggCount`, and available publication timestamps.
3. Estimate credits before submitting, enforce a configurable ceiling and disable paid extras. At the researched free-tier rates, 213 Reels and 138 TikToks cost about $0.97 per pass against [Apify’s shared $5 monthly credit](https://apify.com/pricing). Recheck prices and remaining credits before relying on that estimate.
4. Support `--missing`, `--platform instagram`, `--days 30` and `--all`. Track the last successful refresh per included post ID. On each invocation, prioritize missing metrics, then refresh uploads under 7 days old daily, 7–29 days weekly, 30–89 days monthly and older uploads quarterly. Back off on blocked or hidden metrics to avoid wasting credits.
5. Preserve higher manual counts, zeroes and existing timestamps. Leave unavailable metrics unknown. Validate changes before saving, rebuild the gallery and report failures. Test repeat runs, partial failures, budget limits and independent counts for cross-posts with fixtures.

Leave LinkedIn manual. Before using [YouTube batch statistics](https://developers.google.com/youtube/data/reference/rest/v3/videos/batchGetStats), resolve [YouTube’s restrictions on aggregation across channel owners](https://developers.google.com/youtube/terms/developer-policies) for public portfolio totals.

## Constraints for future work

- The queue and last editor snapshot are private, per workbook, under `.auth/editor/`. Retries run in the editor server every 15 seconds. A conflict or uncertain write requires review. Never blindly replay an unconfirmed append. Keep credentials, cached drafts and private notes out of Git and public assets.
- For the proposed creator graph, distinguish the booking contact, publishing accounts and on-camera participants. A booking credit or Instagram tag alone does not establish an appearance. Audit historical defaults first. Use featured identities only and deduplicate collaborations by video ID. Creator totals may overlap. Site-wide totals count each included upload once.
- Google Calendar import, Astro, clean URLs and CMS choices remain exploratory. Keep current hash links and the static deployment working. Video self-hosting is on hold.

Update this file when the baseline, risks or next verification steps change. Keep durable priorities in the README and detailed procedures in the catalog guide.
