import { renderOd, odDetails } from './od.js';
import {$,$$,esc,state,api,toast,bindForm,errorBox,dialog,empty,heading,pager,badge,isFinal,date,leaveCode,icon} from './common.js';

export function leaveTable(items){
  if(!items.length)return empty('No leave requests here yet','Your requests and their latest decisions will appear here.');
  const staff=state.user.role!=='student';
  return `<div class="table-wrap"><table><thead><tr><th>${staff?'Student':'Application'}</th><th>Reason</th><th>From / To</th><th>Days</th>${staff?'<th>Prior Approved Days<br><small>Submission Month</small></th>':''}<th>Class Advisor / HOD</th><th>Status</th><th>Action</th></tr></thead><tbody>${items.map(l=>`<tr>
    <td><strong>${esc(staff?l.student_name:(l.certificate_number||leaveCode(l.id)))}</strong><small>${esc(staff?`${l.register_number} · ${l.department}`:date(l.created_at))}</small></td>
    <td><strong>${l.application_type === 'OD' ? 'OD' : 'Leave'}</strong><br>${esc(l.reason)}</td><td class="nowrap">${date(l.from_date)}<br><small>${date(l.to_date)}</small></td><td>${l.number_of_days}</td>${staff?`<td><strong>Leave: ${esc(l.monthly_approved_days ?? 0)}<br>OD: ${esc(l.monthly_od_days ?? 0)}</strong><small>${esc(l.application_month)}</small></td>`:''}
    <td><small>Class Advisor: ${esc(l.advisor_decision||'Pending')}<br>HOD: ${esc(l.hod_decision||(l.status==='ADVISOR_REJECTED'?'Not required':'Pending'))}</small></td>
    <td>${badge(l.status)}</td><td><div class="actions"><button class="btn secondary small" data-view="${esc(l.id)}">View</button>${isFinal(l.status)?`<a class="btn ghost small" href="/api/leaves/${esc(l.id)}/download">PDF ↓</a>`:''}</div></td></tr>`).join('')}</tbody></table></div>`;
}
export function wireLeaveButtons(root=document){$$('[data-view]',root).forEach(button=>button.addEventListener('click',()=>viewLeave(button.dataset.view).catch(e=>toast(e.message,true))));}
export async function viewLeave(id){
  const {leave:l}=await api(`/leaves/${encodeURIComponent(id)}`);
  const allowed=(state.user.role==='advisor'&&l.status==='PENDING')||(state.user.role==='hod'&&l.status==='ADVISOR_APPROVED');
  const row=(label,value)=>`<div><dt>${label}</dt><dd>${esc(value??'—')}</dd></div>`;
  dialog((l.certificate_number||leaveCode(l.id)),`${badge(l.status)}<dl class="detail-grid">${row('Student',l.student_name)}${row('Register number',l.register_number)}${row('Department',l.department_name)}${row('Email',l.email)}
    ${row('Student phone',l.phone)}${row('Parent phone',l.parent_phone)}${row('From date',date(l.from_date))}${row('To date',date(l.to_date))}${row('Calendar days',l.number_of_days)}${row('Submitted',date(l.created_at,true))}</dl>
    ${odDetails(l)}
    <div class="info-box"><strong>Previously Approved Leave: ${esc(l.monthly_approved_days ?? 0)} day(s); OD: ${esc(l.monthly_od_days ?? 0)} day(s) in ${esc(l.application_month)}</strong><br>Approved before this application was submitted. Counts only dates within that month, including approved future dates. This request, pending requests and rejected requests are excluded.</div>
    <div class="review-block"><h3>${esc(l.reason)}</h3><p class="preserve">${esc(l.description||'No additional description.')}</p></div>
    <div class="review-block"><h3>Class advisor review</h3><p>${esc(l.advisor_name||'Awaiting Class Advisor')} · ${esc(l.advisor_decision||'Pending')}</p><p class="preserve">${esc(l.advisor_remarks||'No remarks yet.')}</p><small>${date(l.advisor_action_date,true)}</small></div>
    <div class="review-block"><h3>HOD review</h3><p>${esc(l.hod_name||'HOD')} · ${esc(l.hod_decision||(l.status==='ADVISOR_REJECTED'?'Not required':'Pending'))}</p><p class="preserve">${esc(l.hod_remarks||'No remarks yet.')}</p><small>${date(l.hod_action_date,true)}</small></div>
    ${allowed?`<form id="decision-form">${errorBox()}<div class="field"><label for="remarks">Your remarks</label><textarea name="remarks" id="remarks" required minlength="3" maxlength="1500" placeholder="Explain your decision…"></textarea></div>
      <div class="field"><label for="decision">Decision</label><select id="decision" name="decision" required><option value="">Choose your decision</option><option value="APPROVED">Approve${state.user.role==='advisor'?' & forward to HOD':''}</option><option value="REJECTED">Reject</option></select></div>
      <button class="btn" type="submit">Save decision</button><p class="label-hint">A saved decision cannot be changed from this portal.</p></form>`:''}
    ${isFinal(l.status)?`<a class="btn" href="/api/leaves/${esc(l.id)}/download">Download decision PDF ↓</a>`:''}`);
  if(allowed)bindForm($('#decision-form'),async data=>{
    if(!confirm(`Confirm ${data.decision.toLowerCase()} for ${(l.certificate_number||leaveCode(l.id))}? Your remarks will be saved with this decision.`))return;
    const response=await api(`/leaves/${l.id}/decision`,{method:'PUT',body:data});$('#dialog').close();toast(response.message);if(state.refresh)await state.refresh();
  });
}
export async function renderLeaves(){
  const initial=new URLSearchParams(location.search).get('status')||'';
  $('#main').innerHTML=heading(state.user.role==='student'?'Leave history':'Leave requests','Follow every request from department review to the final decision.',state.user.role==='student'?'<a class="btn" href="/apply-leave.html">+ Apply for leave</a>':'')+
    `<div class="card"><form class="toolbar" id="filter-form"><input name="search" id="search" placeholder="Search name, register number or reason" aria-label="Search requests" maxlength="80"><select name="status" id="status-filter" aria-label="Filter by status"><option value="">All statuses</option>${Object.entries({PENDING:'Awaiting Class Advisor',ADVISOR_APPROVED:'Awaiting HOD',APPROVED:'Approved',ADVISOR_REJECTED:'Class Advisor rejected',REJECTED:'HOD rejected'}).map(([value,label])=>`<option value="${value}" ${initial===value?'selected':''}>${label}</option>`).join('')}</select><button type="submit" class="btn secondary">Filter</button></form><div id="table-area"></div><div class="pagination" data-pagination></div></div>`;
  let currentPage=1;
  async function load(page=currentPage){currentPage=page;const query=new URLSearchParams({page,search:$('#search').value.trim(),status:$('#status-filter').value});const data=await api('/leaves?'+query);$('#table-area').innerHTML=leaveTable(data.items);wireLeaveButtons($('#table-area'));pager(data,p=>load(p).catch(e=>toast(e.message,true)));}
  $('#filter-form').onsubmit=event=>{event.preventDefault();load(1).catch(e=>toast(e.message,true));};state.refresh=load;await load();
  const target=new URLSearchParams(location.search).get('view');if(target)await viewLeave(target);
}
export function renderApply(){
  if (new URLSearchParams(location.search).get('type') === 'od') return renderOd();
  const u=state.user;
  $('#main').innerHTML=heading('Apply for leave','Tell us when you need to be away. Your request goes to your class advisor.')+
    `<div class="two-column"><div class="card form-card"><form id="leave-form">${errorBox()}<div class="field"><label for="reason">Leave reason</label><select name="reason" id="reason" required><option value="">Choose a reason</option><option>Medical leave</option><option>Family function</option><option>Personal leave</option><option>Emergency leave</option><option>Other</option></select></div>
    <div class="form-grid"><div class="field"><label for="from_date">From date</label><input type="date" id="from_date" name="from_date" required ${state.config.allowPast?'':`min="${state.config.today}"`}></div><div class="field"><label for="to_date">To date</label><input type="date" id="to_date" name="to_date" required ${state.config.allowPast?'':`min="${state.config.today}"`}></div></div>
    <div class="info-box" id="days-note">Select your dates to calculate the number of days.</div><div class="field"><label for="description">Additional details <span class="muted">(optional)</span></label><textarea id="description" name="description" rows="4" maxlength="2000" placeholder="Anything your Class Advisor should know…"></textarea><span class="label-hint">Avoid sharing unnecessary private medical information.</span></div>
    <button type="submit" class="btn">Send leave request →</button></form></div><aside><div class="card pad"><h2>Your application</h2><div class="summary-line"><span>Student</span><strong>${esc(u.name)}</strong></div><div class="summary-line"><span>Register no.</span><strong>${esc(u.register_number)}</strong></div><div class="summary-line"><span>Department</span><strong>${esc(u.department)}</strong></div><div class="divider"></div><h3>What happens next?</h3><ol class="steps-list"><li><span class="round">1</span><div><strong>Department review</strong><small>Your Class Advisor checks your request.</small></div></li><li><span class="round">2</span><div><strong>Final decision</strong><small>HOD reviews Class Advisor-approved leave.</small></div></li><li><span class="round">3</span><div><strong>Download your record</strong><small>A PDF is available after the final decision.</small></div></li></ol></div></aside></div>`;
  $('#leave-form').insertAdjacentHTML('afterbegin', '<p><a class="btn secondary" href="/apply-leave.html?type=od">Apply for OD (On Duty)</a></p>');
  const update=()=>{const start=$('#from_date').value,end=$('#to_date').value;if(start)$('#to_date').min=start;const days=Math.round((Date.parse(end)-Date.parse(start))/86400000)+1;$('#days-note').textContent=Number.isFinite(days)&&days>0?`${days} calendar day${days===1?'':'s'} · Includes both the first and last day. Maximum ${state.config.maxLeaveDays} days.`:'Select a valid start and end date.';};
  $('#from_date').onchange=update;$('#to_date').onchange=update;
  bindForm($('#leave-form'),async data=>{const response=await api('/leaves',{method:'POST',body:data});sessionStorage.setItem('college-flash',response.message);location.href='/leave-history.html';});
}
