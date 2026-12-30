# Family money and stars

Open **Parent → Money → Assign money or stars** to configure an unfinished
activity in today’s saved plan or select a lesson from its course. A lesson
assignment pays once for that child. A today-only assignment applies to that
specific activity, takes priority over a lesson assignment here, and is removed
if a parent rebuilds that unfinished part of the plan.

A blank money field uses Scholar’s usual rate. Enter 0 to make the activity
unpaid. Custom money awards have their own amounts. Stars use a separate
balance and are credited in Home Base when a parent refreshes its wallet.
Save or remove an assignment with the parent password. A completed activity
keeps its original receipt when a parent later edits an assignment.

From Home Base, connect each student and opt in to sharing money and stars
history in the Scholar approval window. Earlier links can share plan progress
and wallet totals. The history option allows Home Base parents to import
each dated receipt, including activity titles and manual adjustment reasons.
Only the selected student is shared. Imported records remain in Home Base
when the parent disconnects. Disconnect from either app to prevent further
reads with the link.

Use Home Base to record each purchase or cash payout once. The Scholar
balance includes school earnings and adjustments. It excludes transactions
recorded in Home Base. Use Scholar’s adjustment control for correcting
Scholar records. Children can see their own balances.

## Database rollout

Apply `scripts/setup_family_ledger.sql` after `setup_home_base.sql` and the
plan and wallet setup scripts, then deploy Scholar. The original connection
and completion RPCs keep their existing signatures. Standard awards and
adjustments keep their existing table checks and receipt IDs. Custom money
and stars are stored beside those records. Balances and history combine
both kinds of entries. The new history RPC
`read_home_base_wallet` uses a separately approved token and paginates from
the last timestamp and record ID. It returns a balance and entry count for
each page, with a stable Scholar profile ID and immutable record IDs for
reconciliation in Home Base.

On an existing database, replace `child_week_report(uuid, date)` with its
current definition from `scripts/setup_reports.sql` after applying the
ledger schema. Its Earned total uses the combined wallet when available and
still reads standard earnings on older database setups.
