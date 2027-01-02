# Cardiff dashboard CLS follow-up
- [x] Confirm real-visitor CLS p75 0.3198 from 55 readings and reproduce late banners/navigation in the browser.
- [ ] Close the first-reveal timing gap and reserve the dashboard layout before church resolution and page loading.
- [ ] Recheck desktop and phone layout shifts, delayed requests and background refreshes.

# Whole-Bible tour and homepage update
- [x] Include the 365-day, 66-book plan in the personal tour, homepage example and reading-plan FAQ.
- [x] Expanded homepage FAQ checked at 1280px and 384px; all nine existing tour tests pass; build OK.

# Whole-Bible reading plan
- [x] Add all 66 books in a 365-day plan while preserving shorter plans and existing progress.
- [x] Loaded 2,920 private questions: eight for each of the 365 days; existing questions unchanged.
- [x] Desktop and 384px phone: selection, Genesis passage, two-question screen and all 365 days checked. Plan saves/check issuance mocked; no personal progress saved. All 315 tests pass; build OK.

# Personal Sermon Notes full visual refresh (2 Jan)
- [x] Warm navy-and-gold welcome, compact account details, and phone-friendly bottom navigation.
- [x] Refresh Notes, Reading, Trivia, Badges, and passage/check dialogs without changing access or scoring rules.
- [x] All four tabs, note-writing, passage/check dialogs, practice quiz, optional nickname form, no-church plan details, and phone bottom navigation checked with sample responses. All 310 regression tests pass; build OK. No real notes, scores, memberships, or payments changed.

# Optimise and update (31 Dec)
- [x] Speed: My Sermon Notes loads Bible Trivia, Reading Plan and Badges only when opened; small logo on sign-in, sign-up, Trust and My Sermon Notes.
- [x] My Sermon Notes polish and phone header (title on one line, icon-only sign out on phones).
- [x] Platform admins can remove a scoreboard nickname (Tenant Admin - Personal Notes); removed nicknames stay blocked and the person is told.
- [x] Search description mentions Bible reading.

Waiting on the owner: the dashboard's member count takes about a second for a church of 365 because every member is checked against all access rules; speeding it up means reorganising those rules.

# Bible reading plan, badges and scoreboard (My Sermon Notes)
- [x] Reading Plan tab: four plans, KJV passage reader, tick/untick, reading streak and progress.
- [x] Badges at 7/30/100 days for reading and Bible Trivia, with milestone-only sharing.
- [x] Opt-in nickname scoreboard (week and all time), visible only to people on it; leave anytime.
- [x] Rules checked with a rolled-back trial on two personal accounts; 289 tests pass; desktop and 384px phone checked with stand-in data, nothing saved.

Not built: free-month referral reward (discussed), offline ticking. Publishing is the owner's action.

# Audience growth
- [x] Home page labelled sample previews, personal benefits, saved plan display and FAQ; dedicated personal sign-up retained.
- [x] Public sitemap, robots guide and static app-level structured metadata validated; excludes tenant/private pages.
- [x] Reviewed quiz sharing and church recommendations without private data; explicit share/copy action, cancellation and manual fallback.
- [x] All 281 tests passed; desktop/384px phone previews, different sample plan pricing, FAQ, sign-up navigation, sample quiz share and admin recommendation checked. No real records or messages changed.

Search indexing, real audience gains and physical-device native sharing are not verified. An existing Badge-inside-paragraph warning appeared on Personal Notes and remains outside this growth change.
- [x] Direct demo booking link confirmed: https://domifortsolutions.com/book; added at the top of the home page, Contact & Support and getting-started FAQ.

# Dashboard layout stability (CLS)
- [x] Confirm worst page `/t/wci-cardiff`: real-visitor CLS p75 0.3251 from 53 readings.
- [x] Keep the initial dashboard layout hidden behind a stable loading display until church identity and its initial dashboard requests settle; retain content during later refreshes.
- [x] Reserve branding/book-cover space and preserve the profile prompt's space after automatic dismissal.
- [x] Browser: delayed banner request, desktop and mobile display, no overflow or runtime errors; measured load CLS upper bounds 0.0174 desktop and 0.0043 mobile. All 275 regression tests passed; build OK.

Real-visitor improvements require publishing and new traffic. Ordinary-member and Home Cell leader views were not separately browser-tested.

# My Sermon Notes installable + offline access
- [x] Dedicated My Sermon Notes name, home-screen icon, notes opening page and install instructions.
- [x] Device copies, offline reading/writing/moving, waiting status, automatic sync and both-version conflict handling.
- [x] Preserve plan checks and password-confirmed deletes; remove device copies on sign-out and warn about waiting changes.
- [x] 270 tests passed; browser checked writing offline and reconnecting with a mocked save, full offline reload in a production-style build, and 384px phone layout. No real notes were written or deleted.
- [x] Generated worker verified. Published-app installation on physical Android/iPhone was not tested; publishing remains the owner's action.

# Broadcast On-Screen Alert management
- [x] Protect Personal Sermon Notes accounts, subscriptions and overrides from daily orphan cleanup, including expired plans; 16 tests passed and the job was deployed. Both current accounts qualify; no live cleanup/deletion was run.
- [x] Add draft and saved previews, edit, activate/deactivate and password-confirmed delete.
- [x] Check access policy and delete trigger, 166 tests, desktop/mobile preview, mocked editing/activation and password-prompt cancellation; no real alerts broadcast or deleted.

# Pastoral Care fixes
- [x] Add local pre-send previews to Direct Send, Bulk Members and Announcements; draft preservation and mobile layout checked without sends; all 161 tests pass.
- [x] Remove the two obsolete, unreferenced case screens.
- [x] Let pastoral staff record care for a church member; protect member links.
- [x] Show tenant-scoped pastoral history from Members for pastoral staff/admins.
- [x] Synchronise linked life-event case statuses.
- [x] Deliver assignment/reassignment bell alerts from saved changes; preserve email/SMS dispatch.
- [x] Run tests and check preview: member selection/history and status mapping passed. Real case save/reassignment email/SMS and life-event approval sequence still need owner testing; no live member records changed.

# Cases and life events harmonised
- [x] Remove the two unused pastoral screens (bulk assign, leader dashboard).
- [x] One shared set of labels, statuses and filters for cases and life events.
- [x] Life Events tab: search, stage, dates, CSV, print; totals count both lists.
- [x] One request form; staff can submit a life event for a member; saved in one step.
- [x] Member pastoral history shows life-event stage and links to it.

Outside this batch: configurable care categories.

# Pastor appointments
- [x] Admins set pastors' available times (weekly, one-off dates, days off).
- [x] Members book video or in-person appointments; pastoral staff can book for a member.
- [x] Cancel, record outcome, set video link / meeting place; bell alerts.

- [x] Pastors set their own days and times ("My times").
- [x] Email and text notices for booked, cancelled and changed appointments.
- [x] Private Jitsi Meet link created automatically for video bookings.

# Pastoral Care alerts by email and text, and reminders
- [x] Case status changes and new requests also go by email and text.
- [x] Life event alerts (review, final approval, not approved, approved, assignment updated) go by bell, email and text, sent by the server.
- [x] Appointment reminders to pastor and member: day before and about an hour before (bell, email, text).

Real email/text delivery not yet tried (it would message real people).

# Public QR appointment booking
- [x] Verified email and optional phone booking for members and guests without an app account.
- [x] Church booking page and downloadable, printable QR code.
- [x] QR bookings in pastors' lists, cancellations, email/text confirmations and reminders.
- [x] Offer separate church registration after booking (owner's choice).
- [x] Check public booking privacy, 139 tests, temporary reservation/cancellation trial and mobile/desktop preview.

Real verification codes, confirmation emails and texts still need the owner's delivery test using contacts they control. Preview verification and saving were mocked to avoid messaging real people; open times and the signed-in QR download were checked live.

# Follow-up email and text alerts
- [x] Harmonise assignment, status and sign-post notifications from saved records.
- [x] Add daily overdue reminders for assigned team members (09:17 UTC).
- [x] Deploy, test recipients/privacy/delivery guards, and verify trigger wiring.

Real email/text delivery awaits an owner test with contacts they control; no real follow-up notices were sent during checks.

# Personal Sermon Notes (people without a church)
- [x] Personal sign-up, sign-in landing and notes area for accounts with no church.
- [x] Paid monthly plan through Stripe; notes become read-only when the plan lapses.
- [x] Platform admin sets the price (and trial length) in Tenant Admin → Pricing.
- [x] Personal notes and folders stay with the person after they join a church.
- [x] Tests, rolled-back database trial and preview check.

The plan is switched off until the owner sets the price and turns it on. Real sign-up, payment, renewal and cancellation have not been tried (no real charge was made); the no-church view was checked by a rolled-back database trial, not in the browser.

# Personal Sermon Notes: gaps
- [x] Show/hide password button on the `/notes` sign-up page.
- [x] Tenant Admin → Personal Notes: list of personal users with plan state; check plan again, end plan, keep plan going, delete account (password confirmed).
- [x] Tenant Admin → Personal Notes: override a person's access (grant, block, optional last day, admin note, remove override).
- [x] Expired plan: can read, print and delete notes; add, edit, move, new folder and rename folder are hidden (owner's choice: deleting stays allowed).

# App-wide gaps (found 26 Dec)
- [x] Module switches block Inventory, Reports Hub, Certificates pages; Church Unit tabs follow Attendance and Unit Tasks separately.
- [x] `/notes` resend confirmation email; `/my-notes` change password.
- [x] Extra-usage billing runs on a schedule (work out usage, then charge extra usage).
- [x] Replace the nine browser confirmation popups with the app's own confirmation box.
- [x] Remove the unused branding-move service.

Checked: resend, change password and the confirmation box in the preview (desktop and phone, nothing real sent or changed); usage refresh ran as the platform admin and found nothing to charge; outsiders refused. Not tried: a church with a module switched off seen as an ordinary member (covered by a test only), and a real extra-usage charge (no church has a pricing plan yet).

# Security fixes (27 Dec)
- [x] Audit helper closed to callers; member photos need current church membership; church filter added to four updates.
- [x] Scan warnings: archived children hidden from parents, removed members can't save their profile, no self-approved enrolment, driver seats 1–20, check-in search keeps names out of web addresses, join-decision checks access first, sign-up no longer reveals existing accounts, invitation limits, visit-location lookups throttled.
- [x] Reports officers keep reading all published announcements (owner's choice).

Checked by rolled-back database trials and automated tests; not tried in the signed-in screens (children check-in search, moving a child to Pre-teens, church sign-up with an existing email).

# Member profile photos
- [x] Display profile photos in the Members list, with initials as the fallback.
- [x] Require the admin's password before uploading or changing a member photo; refresh the directory after saving.
- [x] Test password cancellation, incorrect password and successful confirmation; check desktop and phone views without altering real photos.

Checked: 205 automated tests pass; desktop and phone display sample member photos and initials, request the admin password, and leave photos unchanged after cancellation. Successful upload/save covered by mocked tests; no real member photos changed.

# Profile photo enlargement
- [x] Click displayed profile photos to enlarge them on a transparent panel with a semi-transparent backdrop; preserve photo-upload controls.
- [x] Desktop and phone: transparent enlargement, close button, Escape, outside click and keyboard opening passed; admin photo-change password cancellation unchanged; all 205 tests pass. No real photos changed.

# App-wide tour guide optimisation
- [x] Fix spotlight alignment, keyboard controls, phone layout, completion and replay.
- [x] Reconnect missing targets or replace obsolete steps with real controls; refresh current-feature guides, including Personal Sermon Notes.
- [x] Run tour regression tests and desktop/phone browser checks (221 automated checks pass).

Checked the church-page guides using in-app navigation as the platform admin, My Profile with sample member data, and Personal Notes with a mocked active plan. Completion/replay writes were mocked; no real tour history, member data or payments changed. Ordinary-member and no-church subscriber accounts were not opened; role/access filtering is covered by tests. A pre-existing list-key warning on User Management remains outside this tour-only change.

# Landing page refresh
- [x] Refresh and consolidate features, add how-it-works and closing sections; keep personal sign-up dedicated and no pricing section.
- [x] Optimise logo, phone navigation and buttons; update title and share descriptions.
- [x] Desktop and 384px phone appearance, navigation and metadata checked; all 221 automated tests pass. No real sign-ups or payments made.

# Follow-up assignment recipients
- [x] Restrict new-task and reassignment bell, email and SMS alerts to the saved assignee; no alert for unassigned new tasks.
- [x] Test recipient rules, verify the saved database trigger and deploy the notice sender.

Checked: all 232 automated tests pass, including assigned/unassigned/reassignment cases. Live email/SMS delivery and a real task save were not exercised; no real notices were sent.

# Faster member loading
- [x] Member viewing rules work out the signed-in person's churches and roles once per request; three lookup indexes added.
- [ ] Offered, not started: the same treatment for the follow-up viewing rules, which are now the slowest part of a member read.

Checked: what each of 219 people can see is identical before and after (compared in a rolled-back trial, then again live). Full member read about 1.3 s to 0.08 s per person; WCI Cardiff admin Active count about 0.9 s to 0.19 s. Not timed through the dashboard page itself.

# Tour and landing page update
- [x] Explain Reading Plan, Bible Trivia and Badges & Scoreboard through visible tab targets in the personal tour.
- [x] Explain nickname moderation in the Tenant Admin tour; refresh homepage previews and FAQs.
- [x] Check updated personal tour and landing page on desktop and 384px phone; all 293 regression tests pass.

Checked: all three new personal-tour steps spotlight visible tabs, Finish and replay work, and homepage FAQs and personal sign-up links work without sideways scrolling. Tour history writes were mocked; no real tour history was changed. The Tenant Admin tour wording was updated but not opened as a platform admin in the browser.

# Personal Trivia and reading after joining a church
- [x] Church menu link "My Reading & Trivia" opens the personal Reading Plan, Bible Trivia and Badges page.
- [x] Notice on My Sermon Notes explains that Trivia scores, reading progress and badges stay there, free, and separate from church Trivia.

# Reading plan check questions (2 Jan)
- [x] Two server-marked "complete the verse" questions before a reading day counts; 3 tries a day (owner confirmed). Rules checked with a rolled-back trial; screen checked on desktop and 384px phone with stand-in questions; 310 tests pass. Real questions not answered in the browser; live app needs publishing.
