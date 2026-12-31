# Buddy suits v1

One, five and twelve distinct Grade 2 path lessons earn Comet Pilot
(comet), Dragon Scout (dragon) and Moon Mage (moon). Each ID doubles as
the permanent achievement key within v1. Count Scholar finish receipts
and completed, unskipped digital plan rows once per lesson UUID across
both routes. No clicks, progress flags alone, offline tasks or balances.
This uses Scholar's existing completion checks, not independent grading.

Only a new parent-approved suit grant may call home_base_suits_v1
(p_token, p_expected_profile). Null means no access. Success returns
{"version":1,"earned":["comet"]}. No names, raw progress or financial
details. Home Base requires a unique SIDNEY_SCHOLAR_PROFILES mapping
and pins the profile on import. Grant replacement invalidates stale
writes. Revoking stops future imports. Earned suits and selection stay.

After separate approval, install Scholar setup_buddy_suits.sql after
setup_family_ledger.sql and release Scholar first. Install Home Base
0123 and release Base next. Verify the existing UUID mapping, then
parents can reconnect with suit sharing checked. Neither app requires
the other release for existing features. To stop, revoke in Scholar
and disconnect in Base. Leave additive tables intact.

## Synthetic browser review

Run tests/profiles-serve.mjs and tests/path-browser.mjs with Playwright.
Open My path, choose Plus 10 and finish the practice set. A planned
learner's unpaid extra practice earns nothing. A free-choice learner's
saved finish returns to the path with the first award. Dismiss and
reload to see a single inline announcement. Verify the opt-in and
revoke controls separately with tests/home-base-link-browser.mjs.
Run tests/full-setup-db.mjs for the underlying receipt and grant checks.

| Phone | Tablet |
|---|---|
| ![Phone](suit-phone.png) | ![Tablet](suit-tablet.png) |
