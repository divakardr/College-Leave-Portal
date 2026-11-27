import { config } from '../config.js';

export function certificateDay(value) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: config.college.timezone, year: 'numeric', month: '2-digit', day: '2-digit'
  }).formatToParts(new Date(value));
  const get = type => parts.find(part => part.type === type).value;
  return `${get('year')}${get('month')}${get('day')}`;
}

// Call inside the same transaction that inserts the leave application.
export async function assignCertificate(conn, leaveId, submittedAt) {
  const day = certificateDay(submittedAt);
  // The counter row is locked until commit, so concurrent submissions get distinct numbers.
  await conn.execute(`INSERT INTO certificate_counters(certificate_day,last_number)
    VALUES(?,1) ON DUPLICATE KEY UPDATE last_number=last_number+1`, [day]);
  const [[counter]] = await conn.execute(
    'SELECT last_number FROM certificate_counters WHERE certificate_day=? FOR UPDATE', [day]);
  const number = `${day}/${String(counter.last_number).padStart(2,'0')}`;
  await conn.execute(`INSERT INTO leave_certificates
    (leave_id,certificate_day,daily_number,certificate_number) VALUES(?,?,?,?)`,
    [leaveId,day,counter.last_number,number]);
  return number;
}
