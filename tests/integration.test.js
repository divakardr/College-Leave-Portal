// Uses an isolated, uniquely named MySQL/MariaDB database. Never modifies the configured app database.
// All OTP delivery is forced to local console and intercepted only inside this test process.
import 'dotenv/config';
import test,{before,after} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {randomBytes} from 'node:crypto';
import mysql from 'mysql2/promise';
import bcrypt from 'bcryptjs';

process.env.NODE_ENV='test';process.env.EMAIL_TRANSPORT='console';process.env.SMS_PROVIDER='console';process.env.REQUIRE_MOBILE_OTP='true';
for(const key of ['JWT_SECRET','OTP_SECRET','DATA_ENCRYPTION_KEY'])process.env[key]=randomBytes(32).toString('hex');
const database=`leave_test_${Date.now()}_${randomBytes(4).toString('hex')}`;
process.env.DB_NAME=database;
let pool,server,base,origin,db,created=false;
const codes=new Map(),originalLog=console.log;
console.log=(...values)=>{
  const line=values.join(' ');
  const match=line.match(/\[LOCAL OTP\] id=([^ ]+) purpose=([^ ]+) (email|mobile)=[^ ]+ code=(\d+)/);
  if(match){const item=codes.get(match[1])||{};item[match[3]]=match[4];codes.set(match[1],item);return;}
  originalLog(...values);
};
before(async()=>{
  db=await mysql.createConnection({host:process.env.DB_HOST||'127.0.0.1',port:Number(process.env.DB_PORT||3306),user:process.env.DB_USER||'root',password:process.env.DB_PASSWORD||'',multipleStatements:true});
  await db.query("SET time_zone = '+00:00'");
  await db.query(`CREATE DATABASE \`${database}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);created=true;
  await db.query(`USE \`${database}\``);
  await db.query(await fs.readFile(new URL('../database/schema.sql',import.meta.url),'utf8'));
  const hash=await bcrypt.hash('Initial!Pass123',12);
  for(const [role,name,username,department,email] of [['admin','Test Administrator','testadmin',null,'admin@example.test'],['hod','CSE Reviewer','csehod','CSE','cse@example.test'],['hod','IT Reviewer','ithod','IT','it@example.test']]){
    await db.execute('INSERT INTO users(role,name,username,department,email,password_hash,is_verified) VALUES(?,?,?,?,?,?,1)',[role,name,username,department,email,hash]);
  }
  ({pool}=await import('../src/db.js'));const {app}=await import('../src/app.js');const {config}=await import('../src/config.js');origin=config.origin;
  await new Promise(resolve=>{server=app.listen(0,'127.0.0.1',resolve);});base=`http://127.0.0.1:${server.address().port}`;
});
after(async()=>{
  console.log=originalLog;
  if(server)await new Promise(resolve=>server.close(resolve));
  if(pool)await pool.end();
  if(db){if(created)await db.query(`DROP DATABASE \`${database}\``);await db.end();}
});
async function request(path,{method='GET',body,actor,headers={}}={}){
  const response=await fetch(base+'/api'+path,{method,headers:{Origin:origin,'X-Requested-With':'college-portal',...(body?{'Content-Type':'application/json'}:{}),...(actor?{Cookie:actor.cookie,'X-CSRF-Token':actor.csrf}:{}),...headers},body:body?JSON.stringify(body):undefined});
  const bytes=Buffer.from(await response.arrayBuffer());let data;
  try{data=JSON.parse(bytes.toString());}catch{data=null;}
  return {status:response.status,data,bytes,headers:response.headers};
}
async function login(role,identifier,password='Initial!Pass123'){
  const begin=await request('/auth/login',{method:'POST',body:{role,identifier,password,remember:true}});assert.equal(begin.status,200,JSON.stringify(begin.data));
  const verified=await request('/auth/verify-login-otp',{method:'POST',body:{challengeId:begin.data.challengeId,otp:codes.get(begin.data.challengeId).email}});
  assert.equal(verified.status,200,JSON.stringify(verified.data));
  return {cookie:verified.headers.get('set-cookie').split(';')[0],csrf:verified.data.csrfToken,user:verified.data.user};
}
async function registration(number){
  const body={name:`Student ${number}`,register_number:`REG${number}`,department:'CSE',date_of_birth:'2005-02-01',study_year:3,email:`student${number}@example.test`,phone:`987650000${number}`,parent_phone:'9876599999',native_address:'Chennai, Tamil Nadu',password:'Initial!Pass123',confirm_password:'Initial!Pass123'};
  const result=await request('/auth/register',{method:'POST',body});assert.equal(result.status,201,JSON.stringify(result.data));return result.data;
}
const verifyRegistration=(challenge,overrides={})=>request('/auth/verify-registration-otp',{method:'POST',body:{challengeId:challenge.challengeId,otp:codes.get(challenge.challengeId).email,mobileOtp:codes.get(challenge.challengeId).mobile,...overrides}});
const future=offset=>new Date(Date.now()+86400000*offset).toISOString().slice(0,10);

test('V2 authentication, staff management and two-stage approval',async t=>{
 let student,student2,hod,otherHod,admin,advisor,otherAdvisor,leaveId;
 const decision={decision:'APPROVED',remarks:'Reviewed and verified.'};
 await t.test('Registration validates DOB/year and verifies both OTPs',async()=>{
  const challenge=await registration(1);
  assert.equal((await verifyRegistration(challenge,{otp:'000000'})).status,400);
  assert.equal((await verifyRegistration(challenge)).status,201);
  assert.equal((await verifyRegistration(challenge)).status,400);
  assert.equal((await verifyRegistration(await registration(2))).status,201);
  student=await login('student','REG1');student2=await login('student','REG2');
  hod=await login('hod','csehod');otherHod=await login('hod','ithod');admin=await login('admin','testadmin');
  assert.equal(student.user.study_year,3);assert.equal(student.user.date_of_birth,'2005-02-01');
 });
 await t.test('Only Admin creates HODs; only HOD creates department-bound advisors',async()=>{
  const body={name:'Class Advisor',username:'advisor1',email:'advisor1@example.test',password:'Initial!Pass123',confirm_password:'Initial!Pass123',department:'IT'};
  assert.equal((await request('/advisors',{method:'POST',actor:admin,body})).status,403);
  assert.equal((await request('/advisors',{method:'POST',actor:student,body})).status,403);
  assert.equal((await request('/advisors',{method:'POST',actor:hod,body})).status,201);
  advisor=await login('advisor','advisor1');assert.equal(advisor.user.department,'CSE');
  assert.equal((await request('/advisors',{method:'POST',actor:hod,body:{...body,username:'advisor2',email:'advisor2@example.test'}})).status,201);
  otherAdvisor=await login('advisor','advisor2');
  const hbody={...body,name:'ECE Head',username:'ecehod',email:'ecehod@example.test',department:'ECE'};
  assert.equal((await request('/hods',{method:'POST',actor:hod,body:hbody})).status,403);
  assert.equal((await request('/hods',{method:'POST',actor:admin,body:hbody})).status,201);
 });
 await t.test('HOD assigns students; foreign department and CSRF writes are blocked',async()=>{
  const body={advisor_id:advisor.user.id};
  assert.equal((await request('/leaves',{method:'POST',actor:student,body:{reason:'Personal leave',from_date:future(5),to_date:future(5)}})).status,409);
  assert.equal((await request(`/students/${student.user.id}/advisor`,{method:'PUT',actor:otherHod,body})).status,404);
  assert.equal((await request(`/students/${student.user.id}/advisor`,{method:'PUT',actor:admin,body})).status,403);
  assert.equal((await request(`/students/${student.user.id}/advisor`,{method:'PUT',actor:hod,body,headers:{'X-CSRF-Token':'bad'}})).status,403);
  for(const actor of [student,student2])assert.equal((await request(`/students/${actor.user.id}/advisor`,{method:'PUT',actor:hod,body})).status,200);
  assert.equal((await request('/students',{actor:advisor})).data.total,2);
  assert.equal((await request('/students',{actor:otherAdvisor})).data.total,0);
 });
 await t.test('Concurrent overlapping applications create exactly one leave and stable certificate',async()=>{
  const body={reason:'Medical leave',from_date:future(5),to_date:future(6)};
  const result=await Promise.all([request('/leaves',{method:'POST',actor:student,body}),request('/leaves',{method:'POST',actor:student,body})]);
  assert.deepEqual(result.map(r=>r.status).sort(),[201,409]);leaveId=result.find(r=>r.status===201).data.id;
  const record=(await request(`/leaves/${leaveId}`,{actor:student})).data.leave;
  assert.match(record.certificate_number,/^\d{8}\/01$/);
  assert.equal(String(record.assigned_advisor_id),String(advisor.user.id));
  assert.equal((await request(`/leaves/${leaveId}`,{actor:student2})).status,404);
  assert.equal((await request(`/leaves/${leaveId}`,{actor:otherAdvisor})).status,404);
  assert.equal((await request(`/leaves/${leaveId}`,{actor:otherHod})).status,404);
  assert.equal((await request(`/leaves/${leaveId}/download`,{actor:student})).status,409);
  assert.equal((await request(`/students/${student.user.id}/advisor`,{method:'PUT',actor:hod,body:{advisor_id:otherAdvisor.user.id}})).status,409);
 });
 await t.test('Admin is read-only for decisions; HOD cannot skip advisor; decisions are single-use',async()=>{
  assert.equal((await request(`/leaves/${leaveId}/decision`,{method:'PUT',actor:admin,body:decision})).status,403);
  assert.equal((await request(`/leaves/${leaveId}/decision`,{method:'PUT',actor:hod,body:decision})).status,409);
  assert.equal((await request(`/leaves/${leaveId}/decision`,{method:'PUT',actor:otherAdvisor,body:decision})).status,404);
  assert.equal((await request(`/leaves/${leaveId}/decision`,{method:'PUT',actor:advisor,body:{...decision,remarks:''}})).status,400);
  const responses=await Promise.all([request(`/leaves/${leaveId}/decision`,{method:'PUT',actor:advisor,body:decision}),request(`/leaves/${leaveId}/decision`,{method:'PUT',actor:advisor,body:decision})]);
  assert.deepEqual(responses.map(r=>r.status).sort(),[200,409]);
  assert.equal((await request(`/leaves/${leaveId}`,{actor:student})).data.leave.status,'ADVISOR_APPROVED');
  assert.equal((await request(`/leaves/${leaveId}/decision`,{method:'PUT',actor:admin,body:decision})).status,403);
  assert.equal((await request(`/leaves/${leaveId}/decision`,{method:'PUT',actor:hod,body:decision})).status,200);
  assert.equal((await request(`/leaves/${leaveId}/decision`,{method:'PUT',actor:hod,body:decision})).status,409);
  const pdf=await request(`/leaves/${leaveId}/download`,{actor:student});assert.equal(pdf.status,200);assert.equal(pdf.bytes.subarray(0,4).toString(),'%PDF');
  assert.equal((await request('/audit',{actor:admin})).status,200);assert.equal((await request('/audit',{actor:advisor})).status,403);
 });
 await t.test('Advisor and HOD rejection are both final; daily numbers continue',async()=>{
  for(const [offset,rejectAt] of [[10,'advisor'],[15,'hod']]){
   const r=await request('/leaves',{method:'POST',actor:student,body:{reason:'Personal leave',from_date:future(offset),to_date:future(offset)}});assert.equal(r.status,201);
   const id=r.data.id;
   assert.equal((await request(`/leaves/${id}/decision`,{method:'PUT',actor:advisor,body:{...decision,decision:rejectAt==='advisor'?'REJECTED':'APPROVED'}})).status,200);
   if(rejectAt==='hod')assert.equal((await request(`/leaves/${id}/decision`,{method:'PUT',actor:hod,body:{...decision,decision:'REJECTED'}})).status,200);
   const record=(await request(`/leaves/${id}`,{actor:student})).data.leave;
   assert.equal(record.status,rejectAt==='advisor'?'ADVISOR_REJECTED':'REJECTED');
   assert(record.certificate_number.endsWith(rejectAt==='advisor'?'/02':'/03'));
   assert.equal((await request(`/leaves/${id}/download`,{actor:student})).status,200);
  }
 });
 await t.test('Different students submitting together get unique consecutive certificate numbers',async()=>{
  const results=await Promise.all([student,student2].map(actor=>request('/leaves',{method:'POST',actor,body:{reason:'Concurrent daily numbering',from_date:future(25),to_date:future(25)}})));
  assert.deepEqual(results.map(r=>r.status),[201,201]);
  const numbers=[];for(let i=0;i<2;i++){const result=await request(`/leaves/${results[i].data.id}`,{actor:[student,student2][i]});numbers.push(result.data.leave.certificate_number);}
  assert.equal(new Set(numbers).size,2);assert.deepEqual(numbers.map(n=>n.split('/')[1]).sort(),['04','05']);
 });
 await t.test('All four roles can upload their own photo; invalid images are rejected',async()=>{
  const sharp=(await import('sharp')).default;const photo=await sharp({create:{width:20,height:20,channels:3,background:'#3399aa'}}).png().toBuffer();
  for(const actor of [student,advisor,hod,admin]){
   const form=new FormData();form.append('photo',new Blob([photo],{type:'image/png'}),'photo.png');
   const response=await fetch(base+'/api/profile/photo',{method:'POST',headers:{Origin:origin,Cookie:actor.cookie,'X-CSRF-Token':actor.csrf,'X-Requested-With':'college-portal'},body:form});assert.equal(response.status,200,await response.text());
   assert.equal((await request('/profile',{actor})).data.user.has_photo,true);
   assert.equal((await request('/profile/photo',{actor})).status,200);
  }
  const form=new FormData();form.append('photo',new Blob(['not an image'],{type:'image/png'}),'fake.png');
  const r=await fetch(base+'/api/profile/photo',{method:'POST',headers:{Origin:origin,Cookie:admin.cookie,'X-CSRF-Token':admin.csrf,'X-Requested-With':'college-portal'},body:form});assert.equal(r.status,400);
 });
 await t.test('Students edit own profile with validation; identity and role cannot be overwritten',async()=>{
  const body={name:'Updated Student',phone:'9876500001',date_of_birth:'2004-03-12',study_year:4,parent_phone:'9876599999',native_address:'Updated Chennai address',role:'admin',email:'attacker@example.test',department:'IT',register_number:'CHANGED'};
  assert.equal((await request('/profile',{method:'PUT',actor:student,body})).status,200);
  const profile=(await request('/profile',{actor:student})).data.user;
  assert.equal((await request('/profile',{method:'PUT',actor:student,body:{...body,phone:'9876500011'}})).status,400);
  assert.equal(profile.name,'Updated Student');assert.equal(profile.study_year,4);assert.equal(profile.class_section,undefined);assert.equal(profile.date_of_birth,'2004-03-12');
  assert.equal(profile.role,'student');assert.equal(profile.register_number,'REG1');assert.equal(profile.department,'CSE');assert.equal(profile.email,'student1@example.test');
  assert.equal((await request('/profile',{actor:student2})).data.user.name,'Student 2');
  assert.equal((await request('/profile',{method:'PUT',actor:student,body:{...body,study_year:7}})).status,400);
  assert.equal((await request('/profile',{method:'PUT',actor:student,body:{...body,date_of_birth:'2099-01-01'}})).status,400);
  assert.equal((await request('/profile',{method:'PUT',actor:advisor,body})).status,403);
 });
 await t.test('Monthly counts use submission month, exclude current/rejected/pending/later decisions and other students',async()=>{
  const inserted=[];
  async function fixture(from,to,status,submitted,approvedAt,owner=student.user.id){
   const [r]=await db.execute('INSERT INTO leaves(student_id,department,assigned_hod_id,assigned_advisor_id,reason,description,from_date,to_date,number_of_days,created_at,status) VALUES(?,?,?,?,?,?,?,?,DATEDIFF(?,?)+1,?,?)',[owner,'CSE',hod.user.id,advisor.user.id,'Monthly test','',from,to,to,from,submitted,status]);inserted.push(r.insertId);
   if(approvedAt)await db.execute('INSERT INTO hod_actions(leave_id,hod_id,hod_name,decision,remarks,action_date) VALUES(?,?,?,?,?,?)',[r.insertId,hod.user.id,'HOD',status==='REJECTED'?'REJECTED':'APPROVED','Test decision',approvedAt]);
   return r.insertId;
  }
  const target=await fixture('2024-09-26','2024-09-26','APPROVED','2024-09-25 04:30:00','2024-09-25 04:40:00');
  await db.execute('INSERT INTO leave_certificates(leave_id,certificate_day,daily_number,certificate_number) VALUES(?,?,?,?)',[target,'20240925',1,'20240925/01']);
  await fixture('2024-08-30','2024-09-02','APPROVED','2024-08-28 00:00:00','2024-08-29 00:00:00');
  await fixture('2024-09-30','2024-10-02','APPROVED','2024-09-20 00:00:00','2024-09-21 00:00:00');
  await fixture('2024-09-05','2024-09-06','REJECTED','2024-09-01 00:00:00','2024-09-02 00:00:00');
  await fixture('2024-09-07','2024-09-08','PENDING','2024-09-01 00:00:00',null);
  await fixture('2024-09-09','2024-09-10','APPROVED','2024-09-01 00:00:00','2024-09-26 00:00:00');
  await fixture('2024-09-11','2024-09-12','APPROVED','2024-09-01 00:00:00','2024-09-02 00:00:00',student2.user.id);
  for(const actor of [advisor,hod,student]){const l=(await request(`/leaves/${target}`,{actor})).data.leave;assert.equal(Number(l.monthly_approved_days),3);assert.equal(l.application_month,'2024-09');}
  const zero=await fixture('2024-10-05','2024-10-05','PENDING','2024-10-01 00:00:00',null,student2.user.id);
  await db.execute('INSERT INTO leave_certificates(leave_id,certificate_day,daily_number,certificate_number) VALUES(?,?,?,?)',[zero,'20241001',1,'20241001/01']);
  assert.equal(Number((await request(`/leaves/${zero}`,{actor:hod})).data.leave.monthly_approved_days),0);
  assert.equal((await request(`/leaves/${target}`,{actor:otherHod})).status,404);
 });
 await t.test('OD requires documents and declaration, restricts downloads, calculates days and follows approvals',async()=>{
  const sample=await request(`/leaves/${leaveId}/download`,{actor:student});assert.equal(sample.status,200);const pdf=sample.bytes;
  const sharp=(await import('sharp')).default;
  const png=await sharp({create:{width:40,height:50,channels:3,background:'#aaccee'}}).png().toBuffer();
  async function submit({actor=student,confirm='yes',missing=false,bad=false,large=false,csrf=true,offset=60}={}){
   const form=new FormData();
   for(const [k,v] of Object.entries({reason:'Internship',organisation:'Example Organisation',description:'Approved college internship activity',from_date:future(offset),to_date:future(offset+2),formalities_confirmed:confirm}))form.append(k,v);
   form.append('offer_letter',new Blob([large?Buffer.alloc(2*1024*1024+1):bad?Buffer.from('fake pdf'):pdf],{type:'application/pdf'}),'offer.pdf');
   if(!missing)form.append('permission_letter',new Blob([png],{type:'image/png'}),'permission.png');
   const response=await fetch(base+'/api/od',{method:'POST',headers:{Origin:origin,Cookie:actor.cookie,'X-Requested-With':'college-portal','X-CSRF-Token':csrf?actor.csrf:'wrong'},body:form});
   return {status:response.status,data:await response.json()};
  }
  assert.equal((await submit({confirm:'no'})).status,400);
  assert.equal((await submit({missing:true})).status,400);
  assert.equal((await submit({bad:true})).status,400);
  assert.equal((await submit({large:true})).status,413);
  assert.equal((await submit({csrf:false})).status,403);
  assert.equal((await submit({actor:hod})).status,403);
  const created=await submit();assert.equal(created.status,201,JSON.stringify(created));const id=created.data.id;
  assert.equal((await submit()).status,409);
  const record=(await request('/leaves/'+id,{actor:advisor})).data.leave;
  assert.equal(record.application_type,'OD');assert.equal(record.number_of_days,3);assert.equal(record.organisation,'Example Organisation');assert.equal(record.offer_data,undefined);
  for(const actor of [student,advisor,hod,admin]){
   const f=await request(`/od/${id}/documents/offer`,{actor});assert.equal(f.status,200);assert.deepEqual(f.bytes,pdf);assert.match(f.headers.get('content-disposition'),/^attachment/);
   assert.equal((await request(`/od/${id}/documents/permission`,{actor})).status,200);
  }
  for(const actor of [student2,otherAdvisor,otherHod])assert.equal((await request(`/od/${id}/documents/offer`,{actor})).status,404);
  assert.equal((await request(`/od/${id}/documents/offer`)).status,401);
  assert.equal((await request(`/leaves/${id}/decision`,{method:'PUT',actor:hod,body:decision})).status,409);
  assert.equal((await request(`/leaves/${id}/decision`,{method:'PUT',actor:advisor,body:decision})).status,200);
  assert.equal((await request(`/leaves/${id}/decision`,{method:'PUT',actor:hod,body:decision})).status,200);
  const out=await request(`/leaves/${id}/download`,{actor:student});assert.equal(out.status,200);await fs.mkdir(new URL('../output/',import.meta.url),{recursive:true});await fs.writeFile(new URL('../output/OD_QA.pdf',import.meta.url),out.bytes);
  // Controlled historical dates prove OD and ordinary leave totals remain separate.
  await db.execute("UPDATE leaves SET from_date='2024-09-15',to_date='2024-09-17',created_at='2024-09-10 00:00:00' WHERE id=?",[id]);
  await db.execute("UPDATE hod_actions SET action_date='2024-09-11 00:00:00' WHERE leave_id=?",[id]);
  const [[target]]=await db.query("SELECT leave_id FROM leave_certificates WHERE certificate_number='20240925/01'");
  const totals=(await request(`/leaves/${target.leave_id}`,{actor:hod})).data.leave;
  assert.equal(Number(totals.monthly_od_days),3);assert.equal(Number(totals.monthly_approved_days),3);
 });
 await t.test('Logout invalidates the server session',async()=>{
  const actor=await login('admin','testadmin');
  assert.equal((await request('/auth/logout',{method:'POST',body:{},actor})).status,200);
  assert.equal((await request('/auth/session',{actor})).status,401);
 });
 await t.test('OD schema update is safe to repeat and preserves records',async()=>{
  const [[before]]=await db.query('SELECT COUNT(*) AS count FROM leaves');
  const sql=await fs.readFile(new URL('../database/od-update.sql',import.meta.url),'utf8');
  await db.query(sql);await db.query(sql);
  const [[after]]=await db.query('SELECT COUNT(*) AS count FROM leaves');
  assert.equal(before.count,after.count);
 });
 await t.test('Password recovery works for all roles and revokes previous sessions',async()=>{
  for(const [role,identifier,actor] of [['student','REG1',student],['advisor','advisor1',advisor],['hod','csehod',hod],['admin','testadmin',admin]]){
   const begin=await request('/auth/forgot-password',{method:'POST',body:{role,identifier}});assert.equal(begin.status,200);
   const body={challengeId:begin.data.challengeId,otp:'000000',password:'Changed!Pass456',confirm_password:'Changed!Pass456'};
   assert.equal((await request('/auth/reset-password',{method:'POST',body})).status,400);body.otp=codes.get(begin.data.challengeId).email;
   assert.equal((await request('/auth/reset-password',{method:'POST',body})).status,200);
   assert.equal((await request('/auth/session',{actor})).status,401);
   assert.equal((await login(role,identifier,'Changed!Pass456')).user.role,role);
  }
 });
});
