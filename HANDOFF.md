# Development handoff

## Current state

Google Sheets supplies new uploads, featured profiles, appearances and posting credits through `npm run sheets:sync`. Blank credit cells clear the matching upload’s overrides. Existing entries retain local publish dates and primary creator corrections. Download thumbnails separately, run `npm run import`, and preview with `npm run dev`. The default Pages build uses the committed catalog. The sync matches posts by post ID and keeps the higher view and like counts independently. See README for authentication and publishing.

On `feature/local-cross-post-editor`, `npm run editor` opens a separate local preview on port 5173. The editor searches the generated gallery with live captions and checks duplicates against both the CSV and Posts. The existing Viewer credentials were sufficient to match all 218 local videos. It can copy a prepared row for manual pasting. No live writes or sharing changes have been made. See the README for the access and testing steps.

Shoots reads live bookings with Viewer access. Expand a shoot to draft a new video or open a linked video to add a cross-post. Both forms accept optional likes and views. Paste one row at a time into Posts and refresh. The editor cannot reserve an ID or write to Sheets.

## Next priorities

1. Review the cross-post preview and test pasting a row. Then add confirmed Google Sheets saves on a test copy, including retry and duplicate checks. Keep sync read-only.
2. Review how to sync edits to existing rows while preserving local metrics and creator credits.
3. Explore converting Google Calendar shoot invitations into draft shoot records, with deduplication and review before relying on them.
4. Later: improve modal information hierarchy, social graph, transcript-based topic visualization, and consider Astro migration / clean GitHub Pages URLs on a separate branch. `experiment/creator-word-cloud` contains a fake-data interactive prototype. Decap, Sanity, or no CMS remain options for the broader portfolio; do not assume a migration decision has been made.

## Working preferences and boundaries

The owner wants a clear, editable site and as few manually maintained sources of truth as possible. The `README.md` roadmap lists further detail. Ask before publishing, pushing, or migrating/deleting production data unless the user has explicitly authorized the action. A local dev server should not be duplicated or left running when no longer needed. The current embeds remain in use; downloading and self-hosting the videos is on hold. Copying a video into a portfolio must not create duplicate public-post totals.

Keep `AGENTS.md` for stable project rules and commands. Update this handoff when branch status, decisions, tests, blockers, or next steps materially change; remove stale information rather than building an activity log. Keep the roadmap in `README.md` in sync with durable priorities.
