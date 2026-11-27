import fs from 'node:fs';
import {once} from 'node:events';
for(const key of ['JWT_SECRET','OTP_SECRET','DATA_ENCRYPTION_KEY'])process.env[key]='b'.repeat(64);
process.env.COLLEGE_NAME='SRI VENKATESWARAA COLLEGE OF TECHNOLOGY';
process.env.EMAIL_TRANSPORT='console';process.env.SMS_PROVIDER='disabled';process.env.REQUIRE_MOBILE_OTP='false';
const {leavePdf}=await import('../src/services/pdf.js');
fs.mkdirSync('output',{recursive:true});
const sharp=(await import('sharp')).default;
// A fictional avatar used only for layout QA; real certificates use the student's uploaded photo.
const student_photo=await sharp(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="160" height="160"><rect width="160" height="160" fill="#ccebf5"/><circle cx="80" cy="58" r="28" fill="#243853"/><ellipse cx="80" cy="151" rx="58" ry="58" fill="#243853"/></svg>')).png().toBuffer();
const fixture={student_photo,application_month:'2026-09',monthly_approved_days:0,id:1,certificate_number:'20260925/01',student_name:'Example Student',register_number:'REG2026001',department_name:'Cyber Security',date_of_birth:'2005-02-01',study_year:3,from_date:'2026-09-26',to_date:'2026-09-28',number_of_days:3,reason:'Personal leave',created_at:new Date('2026-09-25T04:30:00Z'),status:'APPROVED',advisor_name:'Example Class Advisor',advisor_decision:'APPROVED',advisor_remarks:'Verified with parent and forwarded to the HOD.',advisor_action_date:new Date('2026-09-25T04:35:00Z'),hod_name:'Example HOD',hod_decision:'APPROVED',hod_remarks:'Leave approved. Resume classes on the next working day.',hod_action_date:new Date('2026-09-25T04:40:00Z')};
for(const long of [false,true]){const out=fs.createWriteStream(`output/${long?'Long_Remarks_Test':'Sample_Certificate'}.pdf`);out.setHeader=()=>{};leavePdf(out,long?{...fixture,description:'Additional information. '.repeat(85),advisor_remarks:'Verified details. '.repeat(80),hod_remarks:'Final review. '.repeat(110)}:fixture);await once(out,'finish');}
console.log('Generated normal and long-content PDF fixtures.');

const rejected=fs.createWriteStream('output/Rejected_Certificate_Test.pdf');rejected.setHeader=()=>{};leavePdf(rejected,{...fixture,status:'ADVISOR_REJECTED',advisor_decision:'REJECTED',advisor_remarks:'Please discuss the requested dates with your class advisor.',hod_name:null,hod_decision:null,hod_remarks:null,hod_action_date:null});await once(rejected,'finish');
