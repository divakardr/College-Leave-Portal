# V2 architecture and permissions

Node.js / Express serves a same-origin HTML/CSS/JS client and MySQL API. Common authentication logic supports student, advisor, hod and admin roles. Every login requires password and email OTP; recovery revokes sessions and pending challenges.

Student assignment: users.advisor_id points to an advisor selected by the student's department HOD. Multiple advisors per department are supported; each student has one current advisor. Study year is stored for identification. Assignment is explicit per student.

Leave submission captures assigned_advisor_id and assigned_hod_id. Existing records do not reroute when an account's display name changes. Names/remarks at decision time are stored in advisor_actions and hod_actions. Reads use student ownership, assigned advisor + department, assigned HOD + department, or Admin monitoring scope. PDF data is fetched through the same authorization scope; a private photo query occurs only after authorization.

Transitions:
- PENDING → ADVISOR_APPROVED or ADVISOR_REJECTED (assigned advisor only).
- ADVISOR_APPROVED → APPROVED or REJECTED (assigned HOD only).
- All other transitions rejected. Admin decision API returns 403.

Student locking prevents overlapping concurrent submissions and serializes advisor reassignment against submissions. Pending work blocks reassignment. A leave row lock and unique action key prevent duplicate decisions. Transactional per-day counters plus unique certificate constraints protect college-wide certificate numbering.

Admin controls HOD creation/editing. HOD controls advisor creation/editing and student assignment in their own department. Submitted department/user-role fields never grant extra privileges. Contact updates cannot change identity, role, department or student assignment.

Personal photos are limited to 2 MB and 16 million pixels, decoded by sharp, resized and re-encoded as JPEG. Authentication is required for photo access. Uploaded filenames are not used as filesystem paths.

Current student names, DOB/year and photo are displayed in PDFs; reviewer names/remarks are saved decision snapshots. PDFs are decision records, not digitally signed certificates.

Deployment requires HTTPS, production configuration, SMTP delivery, database backups and server-managed credentials. Real SMTP/Twilio delivery is not verified in the supplied test environment because no provider credentials are available.
