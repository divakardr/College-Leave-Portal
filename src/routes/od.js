import { Router } from 'express';
import multer from 'multer';
import sharp from 'sharp';
import { pool, transaction, notify, audit } from '../db.js';
import { config } from '../config.js';
import { AppError, ensure } from '../errors.js';
import * as v from '../validation.js';
import { authorize } from '../middleware/auth.js';
import { detail } from '../services/leaves.js';
import { assignCertificate } from '../services/certificates.js';

export const odRouter = Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 2 * 1024 * 1024, files: 2, fields: 6, parts: 10, fieldSize: 8000 }
}).fields([
  { name: 'offer_letter', maxCount: 1 },
  { name: 'permission_letter', maxCount: 1 }
]);
function receiveLetters(req, res, next) {
  upload(req, res, error => {
    if (!error) return next();
    next(new AppError(error.code === 'LIMIT_FILE_SIZE' ? 413 : 400,
      'Upload both letters as PDF, JPG or PNG, maximum 2 MB each.'));
  });
}
async function checkLetter(file, label) {
  ensure(file, 400, `${label} is required.`);
  const bytes = file.buffer;
  // Basic PDF type checks. This is not a malware scanner.
  if (/\.pdf$/i.test(file.originalname) && file.mimetype === 'application/pdf') {
    ensure(bytes.subarray(0, 5).toString() === '%PDF-' &&
      bytes.subarray(-1024).includes(Buffer.from('%%EOF')), 400, `${label}: choose a PDF exported correctly.`);
    return { bytes, mime: 'application/pdf' };
  }
  ensure(/\.(png|jpe?g)$/i.test(file.originalname) &&
    ['image/png', 'image/jpeg'].includes(file.mimetype), 400, `${label}: choose PDF, JPG or PNG.`);
  try {
    const picture = sharp(bytes, { limitInputPixels: 16000000, animated: false });
    const meta = await picture.metadata();
    ensure(['jpeg', 'png'].includes(meta.format), 400, 'Invalid image.');
    const clean = await picture.rotate().resize(2000, 2000, { fit: 'inside', withoutEnlargement: true })
      .jpeg({ quality: 90 }).toBuffer();
    ensure(clean.length <= 2 * 1024 * 1024, 400, 'Image is too large.');
    return { bytes: clean, mime: 'image/jpeg' };
  } catch {
    throw new AppError(400, `${label}: choose a readable image under 2 MB.`);
  }
}

odRouter.post('/od', authorize('student'), receiveLetters, async (req, res) => {
  ensure(req.body.formalities_confirmed === 'yes', 400,
    'Complete the college formalities and confirm before applying.');
  const reason = v.text(req.body.reason, 'OD reason', 3, 160);
  const organisation = v.text(req.body.organisation, 'Organisation / event', 2, 160);
  const description = v.text(req.body.description, 'OD details', 5, 2000);
  const { start, end, days } = v.leaveDates(req.body.from_date, req.body.to_date, {
    timezone: config.college.timezone, allowPast: config.allowPast, maxDays: config.maxLeaveDays
  });
  const offer = await checkLetter(req.files?.offer_letter?.[0], 'Offer / invitation letter');
  const permission = await checkLetter(req.files?.permission_letter?.[0], 'HOD permission letter');
  const result = await transaction(async conn => {
    const [[student]] = await conn.execute(
      'SELECT id,department,advisor_id FROM users WHERE id=? FOR UPDATE', [req.user.id]);
    const [[hod]] = await conn.execute(
      "SELECT id FROM users WHERE role='hod' AND department=? AND is_verified=1", [student.department]);
    ensure(hod, 409, 'Your department needs a HOD account first.');
    const [[advisor]] = await conn.execute(
      "SELECT id FROM users WHERE id=? AND role='advisor' AND department=? AND is_verified=1",
      [student.advisor_id, student.department]);
    ensure(advisor, 409, 'Ask your HOD to assign your Class Advisor first.');
    const [overlaps] = await conn.execute(
      "SELECT id FROM leaves WHERE student_id=? AND status IN ('PENDING','ADVISOR_APPROVED','APPROVED') AND from_date<=? AND to_date>=? LIMIT 1",
      [student.id, end, start]);
    ensure(!overlaps.length, 409, 'A pending or approved leave/OD already covers these dates.');
    const [[{ submittedAt }]] = await conn.query('SELECT UTC_TIMESTAMP(3) AS submittedAt');
    const [inserted] = await conn.execute(
      'INSERT INTO leaves(student_id,department,assigned_hod_id,assigned_advisor_id,reason,description,from_date,to_date,number_of_days,created_at) VALUES(?,?,?,?,?,?,?,?,?,?)',
      [student.id, student.department, hod.id, advisor.id, reason, description, start, end, days, submittedAt]);
    await conn.execute(
      'INSERT INTO od_requests(leave_id,organisation,confirmed_at,offer_data,offer_mime,permission_data,permission_mime) VALUES(?,?,?,?,?,?,?)',
      [inserted.insertId, organisation, submittedAt, offer.bytes, offer.mime, permission.bytes, permission.mime]);
    await assignCertificate(conn, inserted.insertId, submittedAt);
    await notify(conn, student.id, inserted.insertId, 'Your OD application was sent to your Class Advisor.');
    await notify(conn, advisor.id, inserted.insertId, `${req.user.name} submitted an OD application. Check both letters.`);
    await audit(conn, student.id, 'OD_SUBMITTED', inserted.insertId);
    return { id: inserted.insertId, message: 'OD submitted to your Class Advisor.' };
  });
  res.status(201).json(result);
});

odRouter.get('/od/:id/documents/:kind', async (req, res) => {
  ensure(['offer', 'permission'].includes(req.params.kind), 400, 'Invalid document type.');
  const leave = await detail(req.user, req.params.id); // Existing ownership/department checks.
  ensure(leave.application_type === 'OD', 404, 'OD application not found.');
  const key = req.params.kind;
  const [[record]] = await pool.execute(
    `SELECT ${key}_data AS bytes,${key}_mime AS mime FROM od_requests WHERE leave_id=?`, [leave.id]);
  ensure(record?.bytes, 404, 'Document not found.');
  const extension = record.mime === 'application/pdf' ? 'pdf' : 'jpg';
  res.setHeader('Content-Type', 'application/octet-stream');
  res.setHeader('Content-Disposition', `attachment; filename="OD-${leave.id}-${key}.${extension}"`);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'private, no-store');
  res.send(record.bytes);
});
