# Development handoff

## Current state

Google Sheets supplies new uploads, featured profiles, appearances and posting credits through `npm run sheets:sync`. Blank credit cells clear the matching upload’s overrides. Existing entries retain local publish dates and primary creator corrections. Download thumbnails separately, run `npm run import`, and preview with `npm run dev`. The default Pages build uses the committed catalog. The sync matches posts by post ID and keeps the higher view and like counts independently. See README for authentication and publishing.

## Next priorities

1. Verify cross-post entry in Sheets and build the local visual cross-post editor.
2. Review how to sync edits to existing rows while preserving local metrics and creator credits.
3. Explore converting Google Calendar shoot invitations into draft shoot records, with deduplication and review before relying on them.
4. Later: improve modal information hierarchy, social graph, transcript-based topic visualization, and consider Astro migration / clean GitHub Pages URLs on a separate branch. `experiment/creator-word-cloud` contains a fake-data interactive prototype. Decap, Sanity, or no CMS remain options for the broader portfolio; do not assume a migration decision has been made.

## Working preferences and boundaries

The owner wants a clear, editable site and as few manually maintained sources of truth as possible. The `README.md` roadmap lists further detail. Ask before publishing, pushing, or migrating/deleting production data unless the user has explicitly authorized the action. A local dev server should not be duplicated or left running when no longer needed. The current embeds remain in use; downloading and self-hosting the videos is on hold. Copying a video into a portfolio must not create duplicate public-post totals.

Keep `AGENTS.md` for stable project rules and commands. Update this handoff when branch status, decisions, tests, blockers, or next steps materially change; remove stale information rather than building an activity log. Keep the roadmap in `README.md` in sync with durable priorities.
