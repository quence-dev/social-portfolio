# Stable IDs in Content Tracker

## Local files

Google runs the installed script independently of Git. All `.gs` files are ignored. Keep a private backup of `StableIds.gs` and `OnEdit.gs` from `scripts/sheets/apps-script/`. Restore both on a new machine to regenerate Tracker.gs and run the spreadsheet simulation tests. Those tests skip when both files are absent. The shared URL and booking rules stay in Git.

A video edited from supplied footage may have no booking. Leave its shoot ID blank across all uploads. Preview counts these uploads separately when all rows have only the editor role, no shoot date or ID, and no matching booking URL. Conflicting links still go to review.

## Install or update

1. Run `npm run sheets:script` to generate `scripts/sheets/apps-script/Tracker.gs`. It contains the trigger, ID tools and shared URL and booking rules. Generation happens locally. Changes only reach Sheets when you paste the file.
2. Start on a workbook copy. In Extensions → Apps Script, replace the earlier StableIds file contents with the entire generated file. Remove the previous `onEdit` function and its `shootOnEdit…` helpers from the project. If those occupy their own file you can clear that file. Keep unrelated functions, including the People conversion tools. Save with just one `onEdit`. No extra trigger is needed.
3. Run `previewStableIds` and inspect the execution log. It reads People (`profile_id`), Content Creation - Shoots (`shoot_id`) and Posts (`shoot_id`). Resolve duplicate IDs or formula errors before continuing.
4. Pause edits, sorting and editor saves. Run `applyStableIds`, then preview again. Expect zero proposed changes. Review flagged Posts using the latest row numbers. Copy a verified shoot ID to all matching Posts rows for that video. Leave uncertain matches blank.
5. On the copy, add a name and a booking, then paste a fresh supported URL into that booking. Check that the new Posts row has the same shoot ID. Repeat steps 2–4 in the live workbook after verifying the copy. Refresh the local editor.

## Maintenance

Leave ID cells blank for new records. Enter Who and When before adding URLs. If a URL was entered too early, edit its cell again after completing the booking. Never copy IDs when duplicating a profile or booking. Sort entire rows. IDs stay fixed when names or dates change. Document properties reserve previously allocated numbers. Run preview and apply again after imports that bypass onEdit.

The backfill groups uploads by video_id, including excluded uploads. Existing IDs and matching post URLs take priority. Without either, a unique creator and date match can supply the link. Conflicts and missing matches go to review. The backfill preserves video IDs, post IDs, URLs, names and appearance credits.

Edit [post-url.mjs](../scripts/editor/post-url.mjs) for URL patterns and [booking.mjs](../scripts/editor/booking.mjs) for matching. Reinstall the generated Tracker.gs for the profile-aware appearance defaults. The trigger and editor use the same [People lookup](../scripts/people.mjs) for names, Instagram handles and aliases. Shows and companies remain posting creators. The initial cast comes from Other Actors, plus the primary creator for individuals. The trigger cleans tracking parameters on new Posts while keeping YouTube watch IDs. Existing URLs stay untouched. If a post link appears on multiple shoots, the trigger skips it and reports its post ID. Remove the incorrect link and edit the correct URL cell again to retry. IDs referenced only in Posts remain reserved even if the counter resets. Edit the two source files in `scripts/sheets/apps-script` for spreadsheet behavior. Run `npm test`, regenerate Tracker.gs and replace the installed code after changes.
