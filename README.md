For the October OD, no-Section, banner and Logout update, read START_HERE.txt first. Existing users: npm run db:update; keep your old .env and database.

# College Leave Portal — V2

Student → Class Advisor → HOD (final decision). Admin monitors the college and creates department HODs.

Start with **docs/RUN_PROJECT.md**. Install this version in a NEW folder and use the NEW database `college_leave_v2`. V1 records are not automatically migrated or relabeled.

## Roles

| Role | Capabilities |
|---|---|
| Student | Register, verify OTP, upload photo, apply after advisor assignment, track decisions, download final PDFs |
| Class Advisor | Separate login, see assigned students, approve and forward to HOD or reject with remarks |
| HOD | Separate login, create/edit department advisors, assign students, make final leave decisions |
| Admin | Create/edit one HOD per department, monitor all requests/students/advisors, inspect notifications and audit log; cannot approve/reject |

## Included

- Four role logins with password plus email OTP; forgot/reset password for every role.
- SVCT logo, centered college header, dark/light theme, responsive pages and scrollable sidebar.
- Profile photo upload for all four roles; student DOB, study year.
- Database-backed daily certificate numbers such as `20260925/01`, assigned during submission.
- Table-style PDF matching the supplied reference: logo, student photo, DOB/year, advisor review and final HOD review. Normal records fit one page; long text continues onto numbered pages.
- Department and advisor ownership enforced server-side, immutable decisions, pending-request assignment guard, overlapping leave prevention, transactional counters and audit records.
- Login sessions in HttpOnly cookies, CSRF protection, password hashing, encrypted temporary registration data, expiring hashed OTPs, attempt limits and resend cooldowns.
- Email via SMTP; optional Twilio SMS delivery. Default setup uses email OTP printed to the console for local testing. Configure your own Gmail credentials for real email; no credentials are shipped.

## Commands

```bat
npm install
npm run setup
npm run db:setup
npm run create:admin
npm start
```

Configure `.env` BEFORE db:setup. Full steps and troubleshooting: docs/RUN_PROJECT.md.

Tests: `npm test`, `npm run test:integration`. The integration suite needs a MySQL account that can create/drop its uniquely named TEST database. It never drops the configured application database.

Sample certificate: output/Sample_Certificate.pdf. It contains fictional sample details.
