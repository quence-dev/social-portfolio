# Development handoff

## Current state

The Content Tracker Google workbook supplies new uploads, featured profiles, appearances and posting credits through `npm run sheets:sync`. Existing uploads sync roles, sponsors, shoot and publish dates, inclusion and credits. Blank publish dates fall back to local data. An explicit Sheets date can override an exact local timestamp without discarding it. Primary creator corrections remain local. Download thumbnails separately, run `npm run import`, and preview with `npm run dev`. The default Pages build uses the committed catalog. The sync matches posts by post ID and keeps the higher view and like counts independently. See README for authentication and publishing.

On `main`, `npm run editor` opens a loopback editor for adding new videos from Shoots and cross-posts from Posts. Both forms accept publish dates and support copy/paste and direct saves. Video details edits apply appearances, roles and sponsors across related uploads. A private snapshot and durable per-workbook queue in `.auth/editor/` support offline saves. The running editor retries pending writes and stops on conflicts or unconfirmed writes. Setting `GOOGLE_SHEETS_EDITOR_SPREADSHEET_ID` opts the editor into reading, appending and editing individual uploads in that workbook. Both local spreadsheet ID settings now point to Content Tracker. Sync remains read-only. Resume Elements is retired from this workflow. See README for testing and permissions. After a save, editor cards and upload lists refresh from included Posts rows. Local files supply thumbnails, cached dates and offline browsing. Public gallery updates still require sync.

## Next priorities

The switch to Content Tracker is complete locally. Posts, People and Shoots matched Resume Elements after the seven test rows were removed. At cutover the catalog held 402 uploads, 389 included across 218 videos. The next ID was video-0227. API and browser checks covered new video creation, cross-posting, editing, exclusions, duplicates and people chips. Use a separate copy for future test writes.

1. Restart the local editor after backend changes. Verify online and offline saves against a separate workbook copy. Never use fake posts for production testing.
2. Verify the next real upload through the editor, sync and thumbnail workflow.
3. Explore converting Google Calendar shoot invitations into draft shoot records, with deduplication and review before relying on them.
4. Later: improve modal information hierarchy, social graph, transcript-based topic visualization, and consider Astro migration / clean GitHub Pages URLs on a separate branch. `experiment/creator-word-cloud` contains a fake-data interactive prototype. Decap, Sanity, or no CMS remain options for the broader portfolio; do not assume a migration decision has been made.

## Working preferences and boundaries

The owner wants a clear, editable site and as few manually maintained sources of truth as possible. The `README.md` roadmap lists further detail. Ask before publishing, pushing, or migrating/deleting production data unless the user has explicitly authorized the action. A local dev server should not be duplicated or left running when no longer needed. The current embeds remain in use; downloading and self-hosting the videos is on hold. Copying a video into a portfolio must not create duplicate public-post totals.

Keep `AGENTS.md` for stable project rules and commands. Update this handoff when branch status, decisions, tests, blockers, or next steps materially change; remove stale information rather than building an activity log. Keep the roadmap in `README.md` in sync with durable priorities.
