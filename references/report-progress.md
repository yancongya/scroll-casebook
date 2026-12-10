# Saved player-position deltas

The scheduler joins only matching BV and CID from adjacent daily captures. It
does not substitute video length for a completed marker, compare positions
without a pre-existing baseline, or treat jumps backward as negative watch time.
Number of comparison days and comparable parts are published alongside the
positive position deltas. Coverage gaps remain null, not zero.

Apply `patches/bili-history-cid.patch` to a trusted bili-cli source build to keep
the history API's `history.cid` as `site_cid`. The scheduled reader detects a
sibling binary named `bili-history-cid` next to its existing Bili CLI, otherwise
keeps history capture running and reports that no part-level baseline is available.
Historical snapshots without this field are not retroactively scored.

The daily job persists independent history, account-profile and followed-video
source states. Followed posts are filtered to the report date, not the delivery
date. An unavailable feed is different from a covered feed with zero posts.

`python casebook.py report cron ...` is the shared entry for daily and longer
reports. The previous `daily` command is a compatibility alias. Review and
course pipelines live under `python casebook.py study ...`; they do not use
the reporting ledger or the delivery receipt. Daily collection keeps the
optional favorites/watch-later evidence under a bounded time budget; missing
or incomplete reads do not become zero interactions and do not block history
rendering. Older, unclaimed report files are rebuilt after a pipeline update;
claimed/accepted receipts remain untouched.
