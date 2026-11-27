October 16 update: 7 unit tests and 14 integration scenarios passed (15 Node test entries including parent). OD PDF rendered and visually checked. JavaScript syntax checks passed. Current browser visual QA blocked by Chromium launch SIGSEGV; older browser results below refer only to the previous version.

# Validation report — 25 September 2026

Executed against the supplied V2 source:

- JavaScript syntax checks passed.
- 7 validation unit tests passed.
- 9 integration scenarios plus their enclosing test passed against an isolated MariaDB 10.11 test database (10 test-runner results).
- Browser checks passed with Chromium at 1440px and 390px widths.

Integration covered registration with email/mobile OTP, replay rejection, four-role login, Admin-only HOD creation, HOD-only advisor creation, server-selected advisor department, student assignment and department boundaries, CSRF rejection, unassigned submission blocking, overlapping concurrent requests, stable certificate numbering, concurrent cross-student numbering, advisor ownership, HOD stage ordering, Admin decision denial, duplicate decisions, both rejection paths, PDF download permissions, per-role profile photos, fake-image rejection, audit access, password recovery and session revocation.

Browser checks covered all four login/OTP journeys, public pages, role dashboards, profile, students, leave history, notifications, HOD/advisor management pages, department and audit pages, mobile navigation, sidebar scrolling, and horizontal overflow. No browser JavaScript errors were recorded. UI management pages were loaded; create/update authorization and mutations were exercised through the API integration suite.

PDF validation: rendered a normal one-page certificate and a three-page long-content record. Inspected layout and confirmed extracted text remains above the footer region. Long remarks wrap and continue instead of truncating. Example data is fictional; no student photo is invented.

Not exercised: live Gmail SMTP, live SMS provider delivery, a public production deployment, or import of historical V1 data. Configure your own working SMTP credentials. V1-to-V2 migration is intentionally not included; old reviewer decisions keep their original meaning in the original database.
