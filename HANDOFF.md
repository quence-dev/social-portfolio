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

## Verification still needed

- **Offline recovery** has automated and simulated coverage. Use a [separate workbook copy](docs/catalog.md#testing-direct-google-sheets-saves-on-a-separate-copy) for an end-to-end test. Change only `GOOGLE_SHEETS_EDITOR_SPREADSHEET_ID`, restart the editor and verify the suffix. Load online once, queue a save while disconnected, restart, reconnect and confirm exactly one write. Check a stale row stops for review. Resolve pending drafts before restoring the original setting and restarting.
- **Next real upload** — Check the editor save, sync summary, cover selection, generated diff and local preview together. Never add fake uploads to production. Run sync only when a catalog update is intended.
- **Editor changes** — The public build does not bundle the editor. Check `npm run editor` separately, including a linked video, an empty shoot and a populated shoot. Stop the other server first. Both use port 5173.

## Constraints for future work

- The queue and last editor snapshot are private, per workbook, under `.auth/editor/`. Retries run in the editor server every 15 seconds. A conflict or uncertain write requires review. Never blindly replay an unconfirmed append. Keep credentials, cached drafts and private notes out of Git and public assets.
- For the proposed creator graph, distinguish the booking contact, publishing accounts and on-camera participants. A booking credit or Instagram tag alone does not establish an appearance. Audit historical defaults first. Use featured identities only and deduplicate collaborations by video ID. Creator totals may overlap. Site-wide totals count each included upload once.
- Google Calendar import, Astro, clean URLs and CMS choices remain exploratory. Keep current hash links and the static deployment working. Video self-hosting is on hold.

Update this file when the baseline, risks or next verification steps change. Keep durable priorities in the README and detailed procedures in the catalog guide.
