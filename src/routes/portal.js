import { odRouter } from './od.js';
import { Router } from 'express';
import bcrypt from 'bcryptjs';
import multer from 'multer';
import sharp from 'sharp';
import { pool,transaction,notify,audit } from '../db.js';
import { config } from '../config.js';
import { ensure } from '../errors.js';
import * as v from '../validation.js';
import { authenticate,authorize,safeUser } from '../middleware/auth.js';
import { list,detail,decide,scope,finalStatuses } from '../services/leaves.js';
import { leavePdf } from '../services/pdf.js';
import { assignCertificate } from '../services/certificates.js';

export const portal=Router();
portal.use(authenticate);
portal.use(odRouter);
portal.get('/dashboard',async(req,res)=>{
  const filter=scope(req.user);
  const [[stats]]=await pool.execute(`SELECT COUNT(*) AS total,COALESCE(SUM(l.status='PENDING'),0) AS pending_advisor,
    COALESCE(SUM(l.status='ADVISOR_APPROVED'),0) AS pending_hod,COALESCE(SUM(l.status='APPROVED'),0) AS approved,
    COALESCE(SUM(l.status IN ('REJECTED','ADVISOR_REJECTED')),0) AS rejected FROM leaves l WHERE ${filter.sql}`,filter.values);
  if(req.user.role!=='student'){
    const [[counts]]=await pool.execute(`SELECT COUNT(*) AS students FROM users WHERE role='student' ${req.user.role==='hod'?'AND department=?':req.user.role==='advisor'?'AND advisor_id=?':''}`,req.user.role==='hod'?[req.user.department]:req.user.role==='advisor'?[req.user.id]:[]);
    stats.students=Number(counts.students);
  }
  if(req.user.role==='admin'){
    const [[counts]]=await pool.execute("SELECT COUNT(*) AS hods FROM users WHERE role='hod'");stats.hods=Number(counts.hods);
  }
  const recent=await list(req.user,{limit:5});
  res.json({stats:Object.fromEntries(Object.entries(stats).map(([key,value])=>[key,Number(value)])),recent:recent.items});
});
portal.get('/leaves',async(req,res)=>res.json(await list(req.user,req.query)));
portal.get('/leaves/:id',async(req,res)=>res.json({leave:await detail(req.user,req.params.id)}));
portal.put('/leaves/:id/decision',authorize('advisor','hod'),async(req,res)=>res.json(await decide(req.user,req.params.id,req.body)));
portal.get('/leaves/:id/download',async(req,res)=>{
  const leave=await detail(req.user,req.params.id);
  ensure(finalStatuses.includes(leave.status),409,'A PDF is available after the final decision.');
  const [[student]]=await pool.execute('SELECT profile_image FROM users WHERE id=?',[leave.student_id]);
  leavePdf(res,{...leave,student_photo:student.profile_image});
});

portal.post('/leaves',authorize('student'),async(req,res)=>{
  const reason=v.text(req.body.reason,'Leave reason',3,160);
  const description=req.body.description?v.text(req.body.description,'Description',1,2000):'';
  const {start,end,days}=v.leaveDates(req.body.from_date,req.body.to_date,{timezone:config.college.timezone,allowPast:config.allowPast,maxDays:config.maxLeaveDays});
  const result=await transaction(async conn=>{
    // Serialize submissions per student so simultaneous overlapping requests cannot both succeed.
    const [[student]]=await conn.execute('SELECT id,department,advisor_id FROM users WHERE id=? FOR UPDATE',[req.user.id]);
    const [[hod]]=await conn.execute("SELECT id FROM users WHERE role='hod' AND department=? AND is_verified=1",[student.department]);
    ensure(hod,409,'Your department HOD has not been set up yet. Please contact the college office.');
    const [[advisor]]=await conn.execute("SELECT id FROM users WHERE id=? AND role='advisor' AND department=? AND is_verified=1",[student.advisor_id,student.department]);
    ensure(advisor,409,'Your HOD must assign you to a class advisor before you can apply. Contact your department.');
    const [overlaps]=await conn.execute("SELECT id FROM leaves WHERE student_id=? AND status IN ('PENDING','ADVISOR_APPROVED','APPROVED') AND from_date<=? AND to_date>=? LIMIT 1",[student.id,end,start]);
    ensure(!overlaps.length,409,'You already have a pending or approved request covering these dates.');
    const [[{submittedAt}]]=await conn.query('SELECT UTC_TIMESTAMP(3) AS submittedAt');
    const [inserted]=await conn.execute('INSERT INTO leaves(student_id,department,assigned_hod_id,assigned_advisor_id,reason,description,from_date,to_date,number_of_days,created_at) VALUES(?,?,?,?,?,?,?,?,?,?)',
      [student.id,student.department,hod.id,advisor.id,reason,description,start,end,days,submittedAt]);
    await assignCertificate(conn,inserted.insertId,submittedAt);
    await notify(conn,student.id,inserted.insertId,'Your leave request has been submitted to your class advisor.');
    await notify(conn,advisor.id,inserted.insertId,`${req.user.name} (${req.user.register_number}) submitted a new leave request.`);
    await audit(conn,student.id,'LEAVE_SUBMITTED',inserted.insertId);
    return {id:inserted.insertId,message:`Leave request submitted successfully and sent to your class advisor.`};
  });
  res.status(201).json(result);
});

portal.get('/profile',(req,res)=>res.json({user:safeUser(req.user)}));
portal.put('/profile',authorize('student'),async(req,res)=>{
  const parent=v.phone(req.body.parent_phone,config.countryCode),address=v.text(req.body.native_address,'Native address',5,600);
  const name=v.text(req.body.name??req.user.name,'Student name',2,100);
  const phone=v.phone(req.body.phone??req.user.phone,config.countryCode);
  ensure(!config.requireMobile||phone===req.user.phone,400,'Contact staff to change a mobile number verified by SMS.');
  const dob=v.dateOnly(req.body.date_of_birth??String(req.user.date_of_birth).slice(0,10));
  ensure(dob<v.today(config.college.timezone),400,'Date of birth must be in the past.');
  const year=Number(req.body.study_year??req.user.study_year);
  ensure(Number.isInteger(year)&&year>=1&&year<=6,400,'Study year must be from 1 to 6.');
  await transaction(async conn=>{
    await conn.execute('UPDATE users SET name=?,phone=?,date_of_birth=?,study_year=?,parent_phone=?,native_address=? WHERE id=?',
      [name,phone,dob,year,parent,address,req.user.id]);
    await audit(conn,req.user.id,'PROFILE_UPDATED',null);
  });
  res.json({message:'Profile updated.'});
});
const upload=multer({storage:multer.memoryStorage(),limits:{fileSize:2*1024*1024,files:1,fields:0}});
portal.post('/profile/photo',authorize('student','advisor','hod','admin'),upload.single('photo'),async(req,res)=>{
  ensure(req.file,400,'Choose a JPG or PNG photo.');
  ensure(['image/jpeg','image/png'].includes(req.file.mimetype),400,'Choose a JPG or PNG photo.');
  let photo;
  try {
    const pipeline=sharp(req.file.buffer,{limitInputPixels:16000000,animated:false});
    const metadata=await pipeline.metadata();
    ensure(['jpeg','png'].includes(metadata.format),400,'Choose a valid JPG or PNG photo.');
    photo=await pipeline.rotate().resize(384,384,{fit:'cover'}).jpeg({quality:85}).toBuffer();
  }catch{ensure(false,400,'The image could not be read. Choose a valid JPG or PNG smaller than 2 MB.');}
  await pool.execute('UPDATE users SET profile_image=? WHERE id=?',[photo,req.user.id]);
  res.json({message:'Profile photo updated.'});
});
portal.get('/profile/photo',async(req,res)=>{
  const [[user]]=await pool.execute('SELECT profile_image FROM users WHERE id=?',[req.user.id]);
  ensure(user?.profile_image,404,'No profile photo uploaded.');
  res.type('jpeg').send(user.profile_image);
});

portal.get('/notifications',async(req,res)=>{
  const {page,limit,offset}=v.pagination(req.query);
  const [[counts]]=await pool.execute('SELECT COUNT(*) AS total,COALESCE(SUM(is_read=0),0) AS unread FROM notifications WHERE user_id=?',[req.user.id]);
  const [items]=await pool.query('SELECT id,leave_id,message,is_read,created_at FROM notifications WHERE user_id=? ORDER BY id DESC LIMIT ? OFFSET ?',[req.user.id,limit,offset]);
  res.json({items,page,limit,total:Number(counts.total),unread:Number(counts.unread)});
});
portal.put('/notifications/read-all',async(req,res)=>{
  await pool.execute('UPDATE notifications SET is_read=1 WHERE user_id=?',[req.user.id]);res.json({message:'All notifications marked as read.'});
});
portal.put('/notifications/:id/read',async(req,res)=>{
  const [result]=await pool.execute('UPDATE notifications SET is_read=1 WHERE id=? AND user_id=?',[v.id(req.params.id),req.user.id]);
  ensure(result.affectedRows,404,'Notification not found.');res.json({message:'Notification marked as read.'});
});

portal.get('/students',authorize('advisor','hod','admin'),async(req,res)=>{
  const {page,limit,offset}=v.pagination(req.query),args=[];
  let where="u.role='student'";
  if(req.user.role==='hod'){where+=' AND u.department=?';args.push(req.user.department);}
  if(req.user.role==='advisor'){where+=' AND u.advisor_id=?';args.push(req.user.id);}
  if(req.query.search){where+=' AND (u.name LIKE ? OR u.register_number LIKE ?)';args.push(...Array(2).fill(`%${v.text(req.query.search,'Search',1,80).replace(/[\\%_]/g,'')}%`));}
  const [[{total}]]=await pool.execute(`SELECT COUNT(*) AS total FROM users u WHERE ${where}`,args);
  const [items]=await pool.query(`SELECT u.id,u.name,u.register_number,u.department,u.email,u.phone,u.study_year,u.advisor_id,(SELECT name FROM users adv WHERE adv.id=u.advisor_id) AS advisor_name,u.created_at FROM users u WHERE ${where} ORDER BY u.name LIMIT ? OFFSET ?`,[...args,limit,offset]);
  res.json({items,total:Number(total),page,limit});
});
portal.get('/hods',authorize('admin'),async(req,res)=>{
  const [items]=await pool.execute("SELECT u.id,u.name,u.username,u.email,u.department,d.name AS department_name FROM users u JOIN departments d ON d.code=u.department WHERE u.role='hod' ORDER BY u.department");
  res.json({items});
});
portal.post('/hods',authorize('admin'),async(req,res)=>{
  const name=v.text(req.body.name,'HOD name',2,100),username=v.username(req.body.username),email=v.email(req.body.email),department=v.text(req.body.department,'Department',2,20);
  v.password(req.body.password,req.body.confirm_password);
  const [[dept]]=await pool.execute('SELECT code FROM departments WHERE code=?',[department]);ensure(dept,400,'Choose a valid department.');
  const hash=await bcrypt.hash(req.body.password,12);
  await transaction(async conn=>{
    await conn.execute("INSERT INTO users(role,name,username,department,email,password_hash,is_verified) VALUES('hod',?,?,?,?,?,1)",[name,username,department,email,hash]);
    await audit(conn,req.user.id,'HOD_CREATED');
  });
  res.status(201).json({message:'HOD account created. The HOD can log in and receive email OTPs.'});
});
portal.put('/hods/:id',authorize('admin'),async(req,res)=>{
  const name=v.text(req.body.name,'HOD name',2,100),email=v.email(req.body.email),id=v.id(req.params.id);
  await transaction(async conn=>{
    const [[hod]]=await conn.execute("SELECT id,email FROM users WHERE id=? AND role='hod' FOR UPDATE",[id]);ensure(hod,404,'HOD not found.');
    await conn.execute('UPDATE users SET name=?,email=?,token_version=token_version+1 WHERE id=?',[name,email,id]);
    await conn.execute('DELETE FROM sessions WHERE user_id=?',[id]);
    await conn.execute('UPDATE otp_challenges SET consumed_at=UTC_TIMESTAMP(3),payload=NULL WHERE user_id=? AND consumed_at IS NULL',[id]);
    await audit(conn,req.user.id,'HOD_UPDATED');
  });res.json({message:'HOD details updated. Existing HOD sessions have been signed out.'});
});
portal.get('/departments',authorize('admin'),async(req,res)=>{
  const [items]=await pool.execute(`SELECT d.code,d.name,h.name AS hod_name,h.email AS hod_email,
    (SELECT COUNT(*) FROM users s WHERE s.role='student' AND s.department=d.code) AS students
    FROM departments d LEFT JOIN users h ON h.role='hod' AND h.department=d.code ORDER BY d.name`);
  res.json({items});
});
portal.get('/audit',authorize('admin'),async(req,res)=>{
  const {page,limit,offset}=v.pagination(req.query);
  const [[{total}]]=await pool.execute('SELECT COUNT(*) AS total FROM audit_events');
  const [items]=await pool.query('SELECT a.id,a.event,a.leave_id,a.created_at,u.name AS actor_name,u.role FROM audit_events a LEFT JOIN users u ON u.id=a.actor_id ORDER BY a.id DESC LIMIT ? OFFSET ?',[limit,offset]);
  res.json({items,total:Number(total),page,limit});
});

// Department-bound advisor accounts. No client-supplied department is trusted.
portal.get('/advisors',authorize('hod','admin'),async(req,res)=>{
 const [items]=await pool.execute(`SELECT id,name,username,email,department FROM users WHERE role='advisor' ${req.user.role==='hod'?'AND department=?':''} ORDER BY name`,req.user.role==='hod'?[req.user.department]:[]);
 res.json({items});
});
portal.post('/advisors',authorize('hod'),async(req,res)=>{
 const name=v.text(req.body.name,'Advisor name',2,100),username=v.username(req.body.username),email=v.email(req.body.email);
 v.password(req.body.password,req.body.confirm_password);
 const hash=await bcrypt.hash(req.body.password,12);
 await transaction(async conn=>{
  await conn.execute("INSERT INTO users(role,name,username,department,email,password_hash,is_verified) VALUES('advisor',?,?,?,?,?,1)",[name,username,req.user.department,email,hash]);
  await audit(conn,req.user.id,'ADVISOR_CREATED');
 });
 res.status(201).json({message:'Class advisor created for your department. Share the initial password securely.'});
});
portal.put('/advisors/:id',authorize('hod'),async(req,res)=>{
 const id=v.id(req.params.id),name=v.text(req.body.name,'Advisor name',2,100),email=v.email(req.body.email);
 await transaction(async conn=>{
  const [[advisor]]=await conn.execute("SELECT id FROM users WHERE id=? AND role='advisor' AND department=? FOR UPDATE",[id,req.user.department]);
  ensure(advisor,404,'Advisor not found in your department.');
  await conn.execute('UPDATE users SET name=?,email=?,token_version=token_version+1 WHERE id=?',[name,email,id]);
  await conn.execute('DELETE FROM sessions WHERE user_id=?',[id]);
  await conn.execute('UPDATE otp_challenges SET consumed_at=UTC_TIMESTAMP(3),payload=NULL WHERE user_id=? AND consumed_at IS NULL',[id]);
  await audit(conn,req.user.id,'ADVISOR_UPDATED');
 });res.json({message:'Advisor updated. Existing sessions have been signed out.'});
});
portal.put('/students/:id/advisor',authorize('hod'),async(req,res)=>{
 const id=v.id(req.params.id),advisorId=v.id(req.body.advisor_id);
 await transaction(async conn=>{
  const [[student]]=await conn.execute("SELECT id FROM users WHERE id=? AND role='student' AND department=? FOR UPDATE",[id,req.user.department]);
  ensure(student,404,'Student not found in your department.');
  const [[advisor]]=await conn.execute("SELECT id FROM users WHERE id=? AND role='advisor' AND department=? AND is_verified=1",[advisorId,req.user.department]);
  ensure(advisor,400,'Choose an advisor from your department.');
  const [[active]]=await conn.execute("SELECT id FROM leaves WHERE student_id=? AND status IN ('PENDING','ADVISOR_APPROVED') LIMIT 1",[id]);
  ensure(!active,409,'Finish this student’s pending leave requests before changing the advisor.');
  await conn.execute('UPDATE users SET advisor_id=? WHERE id=?',[advisorId,id]);
  await notify(conn,id,null,'Your HOD assigned your class advisor. You can now apply for leave.');
  await audit(conn,req.user.id,'STUDENT_ADVISOR_ASSIGNED');
 });res.json({message:'Class advisor assigned.'});
});
