# Run V2 — simple Windows steps

## 1. Keep your old project

Do not paste V2 over your existing project. Extract this ZIP to:

D:\Codes\college-leave-portal-v2

package.json must be directly inside this folder. Your original project remains in D:\Codes\college-leave-portal.
This is a fresh V2 installation. Existing V1 accounts, pending requests and approvals stay in the original database; they are NOT imported or reinterpreted as advisor/HOD approvals.

## 2. Install and generate settings

Open Command Prompt:

```bat
cd /d D:\Codes\college-leave-portal-v2
npm install
npm run setup
```

Use Node.js 22 or newer. This creates .env with new random secrets. Keep these secrets private.

## 3. Configure MySQL

Start MySQL in XAMPP. Open .env in VS Code:

```env
DB_HOST=127.0.0.1
DB_PORT=3306
DB_USER=root
DB_PASSWORD=
DB_NAME=college_leave_v2
```

If your MySQL root account has a password, put that actual password in DB_PASSWORD. This is NOT your Gmail app password or portal login password. If MySQL uses another port, set DB_PORT accordingly.

Keep DB_NAME=college_leave_v2. Do not point V2 at the V1 database. The setup script refuses the original V1 users table.

## 4. Choose real Gmail or local testing

For real Gmail OTP, copy ONLY your working email settings from the old project's .env into the new .env:

```env
EMAIL_TRANSPORT=smtp
EMAIL_HOST=smtp.gmail.com
EMAIL_PORT=587
EMAIL_SECURE=false
EMAIL_USER=your-gmail-address@gmail.com
EMAIL_PASSWORD="your-google-app-password"
EMAIL_FROM="SVCT Leave Portal <your-gmail-address@gmail.com>"
REQUIRE_MOBILE_OTP=false
SMS_PROVIDER=disabled
```

Use actual sender credentials. EMAIL_USER is the sender; OTP goes to each user's registered email address. Do not copy the old DB_NAME or the entire old .env.

For testing without real email, keep EMAIL_TRANSPORT=console. Generated OTPs appear in the terminal; they do not arrive in email. SMS is disabled by default because no SMS provider account was configured. The original optional Twilio integration is retained; switching it on requires real provider credentials, an eligible sender/account and applicable charges. Never use console OTP on a public deployment.

## 5. Create the database

```bat
npm run db:setup
```

This creates V2 tables, departments and certificate counters. Do NOT run the old update-certificates.js script. Certificate numbering is already built in.

## 6. Create the main Admin

```bat
npm run create:admin
```

Enter the requested name, username, real email, password and confirmation. There are NO default passwords. Passwords need at least 10 characters with uppercase, lowercase, a number and a symbol. Hidden password input is normal: type it and press Enter.

## 7. Start the app

```bat
npm start
```

Open http://localhost:3000. Keep the terminal and MySQL running. Stop your old project first if it is already using port 3000.

## 8. Create HODs as Admin

Click Admin Login, enter the username/password you created, then verify the email OTP.
Open Department HODs → Add HOD. Enter name, username, department, real email and initial password. One HOD per department. Give the initial password to that HOD securely.
Admin monitors leave but has no approval button; this is intentional.

## 9. Create advisors as HOD

Log out of Admin. Click HOD Login and complete OTP.
Open Class advisors → Add advisor. Enter name, username, real email and initial password.
The department is automatically the HOD's department. One department can have several advisors.

## 10. Register students and assign their advisor

Students register with name, register number, department, DOB, study year, email, student phone, parent phone, address and password. Complete OTP verification.

Then the HOD opens Students, selects an advisor beside each student, and clicks Save assignment.
A student with no advisor cannot submit leave. Another department's HOD cannot assign that student.
To change an advisor later, finish any PENDING or ADVISOR_APPROVED applications first. Existing applications keep their original reviewers.

## 11. Upload personal photos

Log in as the person → My profile → Choose photo → Upload photo.
All roles support JPG/PNG up to 2 MB. Student photos appear in the PDF. A missing photo is clearly marked; it never uses another person's picture. Student profile details other than contact/address are read-only after registration in this release.

## 12. Test the new flow

1. Student: Apply for leave. The status is Awaiting advisor.
2. Assigned advisor: Advisor Login → Leave requests → View → enter remarks → Approve & forward to HOD.
3. Status becomes Awaiting HOD. It is not yet final approval.
4. Department HOD: Leave requests → View → enter remarks → Approve or Reject.
5. Student: Leave history → PDF.
6. Admin: monitor the same request and audit events.

Advisor rejection is final and produces a rejected decision PDF. HOD cannot bypass an advisor rejection or approve before advisor verification. Decisions cannot be edited after saving.

Certificate numbering is college-wide, not per student/department: YYYYMMDD/01, /02, etc. It resets each college-local day using COLLEGE_TIMEZONE=Asia/Kolkata and stays unchanged on later downloads. 100 is shown as /100. The PDF filename uses a hyphen because Windows filenames cannot contain /.

## Branding

- College name, short name, office contacts and address: .env; restart npm start after editing.
- Logo used on website and PDF: public/assets/logo.jpg. Replace with a real JPEG, keeping that filename.
- Website layout: public/css/style.css and public/css/responsive.css.
- Shared header/sidebar: public/js/app.js.
- Certificate layout: src/services/pdf.js.

## Common errors

- ER_ACCESS_DENIED_ERROR: check MySQL DB_USER and DB_PASSWORD, not Gmail credentials.
- ECONNREFUSED: start MySQL and check DB_PORT.
- ERR_INVALID_PACKAGE_CONFIG: package.json must be valid JSON without comments or extra commas.
- ENOENT: ensure all ZIP folders were extracted; do not copy only one file.
- EADDRINUSE: stop the old server with Ctrl+C, then start V2.
- OTP not in email: confirm EMAIL_TRANSPORT=smtp, real Gmail App Password, then restart the app; check spam.
- Cannot apply: ask the department HOD to assign a class advisor.
- No profile photo on certificate: upload it in Student → My profile, then download the PDF again.

No old data is deleted by this installation. To work with historical V1 records, run the original project with its original database. A historical-data migration is not included because old Admin decisions must not be represented as HOD decisions.
