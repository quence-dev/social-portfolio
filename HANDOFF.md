# Development handoff

Last updated: 2026-12-07. This file records project state and decisions; verify the branch, working tree, and current integrations before acting. `README.md` contains the ongoing roadmap and command details.

## Current state

- `main` is the working React/Vite portfolio and deploys to GitHub Pages. The repo is `quence-dev/social-portfolio`. `origin/main` was last observed locally at `8511d60`; remote changes were not fetched during this handoff.
- The gallery has creator and role filters, sorting, five-column desktop layout, creator pages, About page, sponsor logos, aggregate and per-platform metrics, and a modal with platform-specific embedded posts. Creator routes use URL hashes. Local thumbnail assets are preferred over unreliable third-party embeds for the grid.
- The current importer validated 355 included uploads grouped into 196 videos on 2026-12-07. These counts will change as work is added. The CSV and imported metrics remain the production source of truth; Notion is not yet the production data source.
- As of this handoff, local lint, 15 Node tests, and production build passed using Node 22.14.0 and existing dependencies. A fresh `npm ci`, cloud checkout, external embeds, and live deployment were not tested in this pass.

## Notion experiment

`experiment/notion-gallery` is a separate branch, last observed locally and in its remote-tracking ref at `ac15dec`. It contains a test Notion tracker, a snapshot-based preview, and a refresh command that reads Notion through its API. A real local refresh was tested by the owner, including adding a TikTok post. The branch is an experiment, not a complete migration; inspect its latest files and history before reuse or merge. Its README documents the commands and `NOTION_API_KEY`.

The test tracker is [Test Shoot Tracker](https://app.notion.com/p/42cd123d33e8800e9ecbdddf73a05dc2). It has separate Shoots, Videos, and Posts databases linked as shoot → finished work → platform upload. The linked Notion workspace and API credential may not be available to a cloud session; request appropriate access when needed and never ask the user to paste a token into chat. The test was built with sample records, not the complete catalog.

Notion's date field lost seconds in the sample, so the experiment adds an `Exact publish timestamp` text field and rejects mismatches between it and the date field. Existing exact timestamps can be recovered from the source CSV where present. Before migrating, verify this behavior, retain exact values, and preserve missing values rather than inventing them.

## Next priorities

1. Keep the existing Sheets/CSV, metrics, and thumbnail pipeline working as a backup until migration is complete and verified. Decide explicitly when Notion becomes authoritative; avoid dual manual sources of truth.
2. Plan and test a lossless migration from the current catalog and shoot data into Notion. Preserve `video_id` / `post_id`, exclusions, original timestamps, metrics, roles, sponsors, thumbnails, cross-post/reupload groupings, and corrections. Verify counts and relationships before switching gallery generation.
3. Add a Creators table with names and platform-specific handles, usable in shoots and posts. Model primary posting account, shared posting accounts/coauthors, and appearances separately; appearing in a video must not imply the person posted it. Creators can share videos across their pages without duplicating the main gallery or global totals.
4. Make adding a video/post easier with a form; derive post IDs from URLs and display dates from exact timestamps where possible. Retain manual correction and validation. Social metrics and thumbnails cannot be assumed available from every platform; Apify imports are optional because credits are limited.
5. Explore converting Google Calendar shoot invitations into draft shoot records, with deduplication and review before relying on them.
6. Later: improve modal information hierarchy, social graph, transcript-based topic visualization, and consider Astro migration / clean GitHub Pages URLs on a separate branch. `experiment/creator-word-cloud` contains a fake-data interactive prototype. Decap, Sanity, or no CMS remain options for the broader portfolio; do not assume a migration decision has been made.

## Working preferences and boundaries

The owner wants a clear, editable site and as few manually maintained sources of truth as possible. The `README.md` roadmap lists further detail. Ask before publishing, pushing, or migrating/deleting production data unless the user has explicitly authorized the action. A local dev server should not be duplicated or left running when no longer needed. The current embeds remain in use; downloading and self-hosting the videos is on hold. Copying a video into a portfolio must not create duplicate public-post totals.

Keep `AGENTS.md` for stable project rules and commands. Update this handoff when branch status, decisions, tests, blockers, or next steps materially change; remove stale information rather than building an activity log. Keep the roadmap in `README.md` in sync with durable priorities.
