import { pool,transaction,notify,audit } from '../db.js';
import { ensure } from '../errors.js';
import * as v from '../validation.js';
export const finalStatuses=['APPROVED','REJECTED','ADVISOR_REJECTED'];
export function scope(user,alias='l') {
  if(user.role==='student')return {sql:`${alias}.student_id=?`,values:[user.id]};
  if(user.role==='advisor')return {sql:`${alias}.department=? AND ${alias}.assigned_advisor_id=?`,values:[user.department,user.id]};
  if(user.role==='hod')return {sql:`${alias}.department=? AND ${alias}.assigned_hod_id=?`,values:[user.department,user.id]};
  return {sql:'1=1',values:[]};
}
// Certificate day is already in the configured college timezone; SQL needs no timezone tables.
const monthStart="STR_TO_DATE(CONCAT(LEFT(c.certificate_day,6),'01'),'%Y%m%d')";
const monthlyDays = isOd => `COALESCE((
 SELECT SUM(DATEDIFF(LEAST(previous.to_date,LAST_DAY(${monthStart})),GREATEST(previous.from_date,${monthStart}))+1)
 FROM leaves previous
 JOIN hod_actions final_action ON final_action.leave_id=previous.id
 LEFT JOIN od_requests previous_od ON previous_od.leave_id=previous.id
 WHERE previous.student_id=l.student_id AND previous.id<>l.id
 AND previous.status='APPROVED' AND final_action.decision='APPROVED'
 AND final_action.action_date<=l.created_at AND previous.created_at<=l.created_at
 AND previous.from_date<=LAST_DAY(${monthStart}) AND previous.to_date>=${monthStart}
 AND previous_od.leave_id IS ${isOd ? 'NOT ' : ''}NULL
),0)`;
const detailSelect=`SELECT l.*,c.certificate_number,
 DATE_FORMAT(${monthStart},'%Y-%m') AS application_month,
 ${monthlyDays(false)} AS monthly_approved_days,
 ${monthlyDays(true)} AS monthly_od_days,
 CASE WHEN od.leave_id IS NULL THEN 'LEAVE' ELSE 'OD' END AS application_type,
 od.organisation,od.confirmed_at,
 s.name AS student_name,s.register_number,s.email,s.phone,s.parent_phone,
 s.native_address,s.date_of_birth,s.study_year,d.name AS department_name,
 h.hod_name,h.decision AS hod_decision,h.remarks AS hod_remarks,h.action_date AS hod_action_date,
 a.advisor_name,a.decision AS advisor_decision,a.remarks AS advisor_remarks,a.action_date AS advisor_action_date
 FROM leaves l JOIN users s ON s.id=l.student_id JOIN departments d ON d.code=l.department
 LEFT JOIN leave_certificates c ON c.leave_id=l.id
 LEFT JOIN od_requests od ON od.leave_id=l.id
 LEFT JOIN hod_actions h ON h.leave_id=l.id LEFT JOIN advisor_actions a ON a.leave_id=l.id`;
export async function detail(user,leaveId) {
 const filter=scope(user);
 const [[row]]=await pool.execute(`${detailSelect} WHERE l.id=? AND ${filter.sql}`,[v.id(leaveId),...filter.values]);
 ensure(row,404,'Leave request not found.');return row;
}
export async function list(user,query) {
 const {page,limit,offset}=v.pagination(query),filter=scope(user),conditions=[filter.sql],args=[...filter.values];
 if(query.status){ensure(['PENDING','ADVISOR_APPROVED',...finalStatuses].includes(query.status),400,'Invalid status filter.');conditions.push('l.status=?');args.push(query.status);}
 if(query.search){const term=v.text(query.search,'Search',1,80).replace(/[\\%_]/g,'');conditions.push('(s.name LIKE ? OR s.register_number LIKE ? OR l.reason LIKE ?)');args.push(...Array(3).fill(`%${term}%`));}
 const where=conditions.join(' AND ');
 const [[{total}]]=await pool.execute(`SELECT COUNT(*) AS total FROM leaves l JOIN users s ON s.id=l.student_id WHERE ${where}`,args);
 const [items]=await pool.query(`${detailSelect} WHERE ${where} ORDER BY l.created_at DESC,l.id DESC LIMIT ? OFFSET ?`,[...args,limit,offset]);
 return {items,total:Number(total),page,limit};
}
export async function decide(user,leaveId,body) {
 ensure(['advisor','hod'].includes(user.role),403,'Only the assigned advisor and HOD can decide leave.');
 const id=v.id(leaveId),decision=v.text(body.decision,'Decision'),remarks=v.text(body.remarks,'Remarks',3,1500);
 ensure(['APPROVED','REJECTED'].includes(decision),400,'Choose approve or reject.');
 return transaction(async conn=>{
  const filter=scope(user);
  const [[leave]]=await conn.execute(`SELECT l.* FROM leaves l WHERE l.id=? AND ${filter.sql} FOR UPDATE`,[id,...filter.values]);
  ensure(leave,404,'Leave request not found.');
  const advisor=user.role==='advisor';
  ensure(leave.status===(advisor?'PENDING':'ADVISOR_APPROVED'),409,'This request is not ready for your review or was already decided.');
  const status=advisor?`ADVISOR_${decision}`:decision;
  if(advisor)await conn.execute('INSERT INTO advisor_actions(leave_id,advisor_id,advisor_name,decision,remarks) VALUES(?,?,?,?,?)',[id,user.id,user.name,decision,remarks]);
  else await conn.execute('INSERT INTO hod_actions(leave_id,hod_id,hod_name,decision,remarks) VALUES(?,?,?,?,?)',[id,user.id,user.name,decision,remarks]);
  await conn.execute('UPDATE leaves SET status=? WHERE id=?',[status,id]);
  await notify(conn,leave.student_id,id,advisor?(decision==='APPROVED'?'Your class advisor approved your leave and forwarded it to the HOD.':'Your class advisor rejected your leave.'):`Your HOD ${decision.toLowerCase()} your leave. This is the final decision.`);
  if(advisor&&decision==='APPROVED')await notify(conn,leave.assigned_hod_id,id,'An advisor-approved request is ready for your final decision.');
  if(!advisor)await notify(conn,leave.assigned_advisor_id,id,`The HOD ${decision.toLowerCase()} a leave request you verified.`);
  const [[admin]]=await conn.query("SELECT id FROM users WHERE role='admin'");
  if(admin)await notify(conn,admin.id,id,`Leave #${id}: ${user.role} recorded ${decision.toLowerCase()}.`);
  await audit(conn,user.id,`${user.role.toUpperCase()}_${decision}`,id);
  return {status,message:advisor&&decision==='APPROVED'?'Verified and forwarded to HOD.':`Leave ${decision.toLowerCase()}.`};
 });
}
