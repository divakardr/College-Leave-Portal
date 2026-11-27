import mysql from 'mysql2/promise';
import { config } from './config.js';
export const pool = mysql.createPool({ ...config.db, waitForConnections: true, connectionLimit: 10,
  charset: 'utf8mb4', timezone: 'Z', dateStrings: ['DATE'], supportBigNumbers: true, bigNumberStrings: true });
// mysql2's timezone option controls conversion; the SQL session must also use UTC.
// This keeps CURRENT_TIMESTAMP, OTP age checks and audit timestamps consistent on Windows too.
pool.on('connection', conn => { conn.query("SET time_zone = '+00:00'"); });
export async function transaction(work) {
  const conn = await pool.getConnection();
  try { await conn.beginTransaction(); const result = await work(conn); await conn.commit(); return result; }
  catch (error) { await conn.rollback(); throw error; }
  finally { conn.release(); }
}
export async function audit(conn, actorId, event, leaveId = null) {
  await conn.execute('INSERT INTO audit_events(actor_id,event,leave_id) VALUES(?,?,?)', [actorId, event, leaveId]);
}
export async function notify(conn, userId, leaveId, message) {
  await conn.execute('INSERT INTO notifications(user_id,leave_id,message) VALUES(?,?,?)', [userId, leaveId, message]);
}
