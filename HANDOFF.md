# Development handoff

## Current state

Google Sheets supplies new uploads, featured profiles, appearances and posting credits through `npm run sheets:sync`. Existing uploads sync roles, sponsors, shoot and publish dates, inclusion and credits. Blank publish dates fall back to local data. An explicit Sheets date can override an exact local timestamp without discarding it. Primary creator corrections remain local. Download thumbnails separately, run `npm run import`, and preview with `npm run dev`. The default Pages build uses the committed catalog. The sync matches posts by post ID and keeps the higher view and like counts independently. See README for authentication and publishing.

On `feature/local-cross-post-editor`, `npm run editor` opens a loopback editor for adding new videos from Shoots and cross-posts from Posts. Both forms support copy/paste and confirmed direct saves. Setting `GOOGLE_SHEETS_EDITOR_SPREADSHEET_ID` opts the editor into reading, appending and editing individual uploads in that workbook. Sync keeps its original read-only target. See README for testing and permissions. After a save, editor cards and upload lists refresh from included Posts rows. Local files supply thumbnails, cached dates and offline browsing. Public gallery updates still require sync.

## Next priorities

The owner chose Content Tracker as the future primary workbook. Keep production sync on Resume Elements until the owner confirms the switch. Before switching, reconcile any newer rows, remove only the seven test uploads from Content Tracker with approval, and verify the next video ID. The standard Include checkboxes work with the existing reader and writer.

1. Direct saves passed API and browser tests on a separate workbook. The browser tests covered both forms, cancel, invalid counts, duplicate links and shoot progress. Seven test rows remain in the copy (two ending in `-TEST_Editor`, four containing `-TEST_UI_`, and `instagram-TEST_Chips`). Browser tests also covered immediate cross-posting from a new shoot card and the People picker. Unmatched posting credits can be saved but require a People entry before sync. A temporary import validated and repeat merge added zero rows. Keep sync on the original. Confirm before switching editor writes to production.
2. Existing upload editing and exclusion/restoration passed browser tests on instagram-TEST_Chips. A temporary copy of the project verified sync. Production refresh is pending. Expect ASUS on the excluded Instagram upload for video-0079 and date overrides for video-0176 and video-0186.
3. Explore converting Google Calendar shoot invitations into draft shoot records, with deduplication and review before relying on them.
4. Later: improve modal information hierarchy, social graph, transcript-based topic visualization, and consider Astro migration / clean GitHub Pages URLs on a separate branch. `experiment/creator-word-cloud` contains a fake-data interactive prototype. Decap, Sanity, or no CMS remain options for the broader portfolio; do not assume a migration decision has been made.

## Working preferences and boundaries

The owner wants a clear, editable site and as few manually maintained sources of truth as possible. The `README.md` roadmap lists further detail. Ask before publishing, pushing, or migrating/deleting production data unless the user has explicitly authorized the action. A local dev server should not be duplicated or left running when no longer needed. The current embeds remain in use; downloading and self-hosting the videos is on hold. Copying a video into a portfolio must not create duplicate public-post totals.

Keep `AGENTS.md` for stable project rules and commands. Update this handoff when branch status, decisions, tests, blockers, or next steps materially change; remove stale information rather than building an activity log. Keep the roadmap in `README.md` in sync with durable priorities.
