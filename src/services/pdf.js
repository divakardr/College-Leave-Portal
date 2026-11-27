import PDFDocument from 'pdfkit';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {config} from '../config.js';
const root=path.join(path.dirname(fileURLToPath(import.meta.url)),'../..');
const date=(value,withTime=true)=>value?new Date(value).toLocaleString('en-IN',{timeZone:config.college.timezone,dateStyle:'medium',...(withTime?{timeStyle:'short'}:{})}):'Not applicable';
// Capitalize word initials without damaging initials such as DR, CSE or IDs.
const titleCase=value=>value==null?value:String(value).replace(/(^|[\s-])(\p{L})/gu,(_,gap,letter)=>gap+letter.toLocaleUpperCase('en-IN'));
export function leavePdf(res,leave){
 if(!leave.certificate_number)throw new Error('This application has no certificate number.');
 const number=leave.certificate_number;
 const doc=new PDFDocument({size:'A4',margin:42,bufferPages:true,info:{Title:`Leave application ${number}`,Author:config.college.name}});
 doc.registerFont('Regular',path.join(root,'assets/fonts/DejaVuSans.ttf'));
 doc.registerFont('Bold',path.join(root,'assets/fonts/DejaVuSans-Bold.ttf'));
 res.setHeader('Content-Type','application/pdf');res.setHeader('Content-Disposition',`attachment; filename="Leave-${number.replaceAll('/','-')}.pdf"`);doc.pipe(res);
 const navy='#27245d',ink='#243853',muted='#61738c',line='#d7e2ee',blue='#06a2dc';
 const left=42,width=511,bottom=755;
 let y=42;
 const newPage=()=>{doc.addPage();doc.fillColor(navy).font('Bold').fontSize(10).text(`${config.college.shortName} | Leave ${number}`,left,35,{width});doc.moveTo(left,55).lineTo(left+width,55).strokeColor(line).stroke();y=68;};
 const room=h=>{if(y+h>bottom)newPage();};
 doc.image(path.join(root,'public/assets/logo.jpg'),188,16,{fit:[220,60],align:'center',valign:'center'});
 doc.font('Bold').fontSize(11).fillColor(navy);
 const titleHeight=doc.heightOfString(config.college.name,{width,align:'center'});
 doc.text(config.college.name,left,84,{width,align:'center'});y=84+titleHeight+12;
 doc.moveTo(left,y).lineTo(left+width,y).strokeColor(blue).stroke();y+=16;
 doc.font('Bold').fontSize(18).fillColor(navy).text(leave.application_type === 'OD' ? 'ON DUTY APPLICATION' : 'LEAVE APPLICATION',left,y,{width,align:'center'});
 y+=29;
 const photoY=y,photoSize=52,photoX=left+width-photoSize-14;
 const label=leave.status==='APPROVED'?'APPROVED':'REJECTED';
 const badgeWidth=138,badgeX=(doc.page.width-badgeWidth)/2;
 doc.roundedRect(badgeX,y+7,badgeWidth,26,13).fill(leave.status==='APPROVED'?'#e5f5ed':'#fcebee');
 doc.font('Bold').fontSize(10).fillColor(leave.status==='APPROVED'?'#186641':'#962e42').text(label,badgeX,y+15,{width:badgeWidth,align:'center'});
 doc.font('Bold').fontSize(8).fillColor(muted).text('Final Status',badgeX,y+40,{width:badgeWidth,align:'center'});
 doc.font('Bold').fontSize(8).fillColor(muted).text('Certificate No.',left,y+10,{width:150});
 doc.font('Regular').fontSize(10).fillColor(ink).text(number,left,y+25,{width:150});
 if(leave.student_photo){
  doc.save().circle(photoX+photoSize/2,photoY+photoSize/2,photoSize/2).clip();
  doc.image(leave.student_photo,photoX,photoY,{cover:[photoSize,photoSize],align:'center',valign:'center'});doc.restore();
 }else{
  doc.circle(photoX+photoSize/2,photoY+photoSize/2,photoSize/2).fill('#f0f5fa');
  doc.font('Regular').fontSize(7).fillColor(muted).text('No Photo',photoX,photoY+25,{width:photoSize,align:'center'});
 }
 doc.circle(photoX+photoSize/2,photoY+photoSize/2,photoSize/2).strokeColor(line).stroke();
 doc.font('Bold').fontSize(8).fillColor(muted).text('Student Image',photoX-15,photoY+photoSize+5,{width:photoSize+30,align:'center'});
 y=photoY+photoSize+22;
 const section=title=>{room(67);doc.roundedRect(left,y,width,25,4).fill(navy);doc.font('Bold').fontSize(10).fillColor('white').text(title,left+12,y+7,{width:width-24});y+=31;};
 const row=(label,value)=>{
  const text=String(value??'Not applicable');
  // Wrap into measured lines and split long values across pages without clipping.
  doc.font('Regular').fontSize(9.5);
  const words=text.replace(/\r/g,'').split(/\s+/),lines=[];let current='';
  for(const word of words){
   if(doc.widthOfString(word)>337){if(current){lines.push(current);current='';}let part='';for(const char of word){if(doc.widthOfString(part+char)>337){lines.push(part);part='';}part+=char;}current=part;}
   else if(doc.widthOfString(current?current+' '+word:word)>337){lines.push(current);current=word;}else current=current?current+' '+word:word;
  }if(current||!lines.length)lines.push(current||'Not applicable');
  let first=true;
  while(lines.length){room(32);const count=Math.max(1,Math.floor((bottom-y-16)/14));const chunk=lines.splice(0,count);const h=Math.max(23,chunk.length*14+9);
   doc.font('Bold').fontSize(9).fillColor(muted).text(first?label:`${label} (cont.)`,left+12,y+6,{width:126});
   doc.font('Regular').fontSize(9.5).fillColor(ink);
   chunk.forEach((text,index)=>doc.text(text,left+149,y+6+index*14,{lineBreak:false}));
   y+=h;doc.moveTo(left,y).lineTo(left+width,y).strokeColor(line).stroke();first=false;
   if(lines.length)newPage();
  }
 };
 section('01  STUDENT & APPLICATION');
 if (leave.application_type === 'OD') {
  row('Organisation / Event',leave.organisation);
  row('College Formalities','Student confirmed completion before submission; letters require staff verification.');
 }
 row('Student Name',titleCase(leave.student_name));row('Register Number',leave.register_number);row('Department',titleCase(leave.department_name));
 row('Date of Birth',date(leave.date_of_birth,false));row('Study Year',leave.study_year||'—');
 row('Leave Period',`${date(leave.from_date,false)} to ${date(leave.to_date,false)} · ${leave.number_of_days} calendar day(s)`);
 row('Reason',leave.reason);if(leave.description)row('Additional Details',leave.description);row('Submitted On',date(leave.created_at));row('Prior Approved Days',`${leave.monthly_approved_days ?? 0} day(s) in ${leave.application_month || 'submission month'} (before this application)`);y+=10;
 row('Prior Approved OD',`${leave.monthly_od_days ?? 0} day(s) in ${leave.application_month || 'submission month'} (before this application)`);y+=10;
 section('02  CLASS ADVISOR VERIFICATION');row('Class Advisor',titleCase(leave.advisor_name));row('Decision & Date',`${leave.advisor_decision||'Not reviewed'} | ${date(leave.advisor_action_date)}`);row('Class Advisor Remarks',leave.advisor_remarks);y+=10;
 section('03  HOD FINAL VERIFICATION');row('HOD',titleCase(leave.hod_name));row('Decision & Date',leave.status==='ADVISOR_REJECTED'?'Not required: rejected by class advisor':`${leave.hod_decision||'Not reviewed'} | ${date(leave.hod_action_date)}`);row('HOD Remarks',leave.hod_remarks);y+=14;
 const note='Only APPROVED records indicate approved leave. This is a system-generated record. Staff should confirm the current application status in the authenticated college portal. No handwritten or digital signature is included.';
 room(53);doc.roundedRect(left,y,width,48,4).fill('#f0f5fa');doc.font('Regular').fontSize(8).fillColor(muted).text(note,left+12,y+10,{width:width-24});
 const range=doc.bufferedPageRange();for(let i=range.start;i<range.start+range.count;i++){doc.switchToPage(i);doc.page.margins.bottom=0;doc.moveTo(left,784).lineTo(left+width,784).strokeColor(line).stroke();doc.font('Regular').fontSize(7).fillColor(muted).text(`Generated: ${date(new Date())} (${config.college.timezone})`,left,792,{width:410,lineBreak:false});doc.text(`Page ${i+1} of ${range.count}`,468,792,{width:85,align:'right',lineBreak:false});}
 doc.end();
}
