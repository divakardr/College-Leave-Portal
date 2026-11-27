import {$,$$,esc,state,api,toast,bindForm,errorBox,dialog,empty,heading,pager,date,avatar,passwordField,enhance,dashboard,icon} from './common.js';
import {leaveTable,wireLeaveButtons,viewLeave} from './leaves.js';

export async function renderDashboard(){
 const {stats,recent}=await api('/dashboard'),u=state.user;
 const pending=u.role==='advisor'?stats.pending_advisor:u.role==='hod'?stats.pending_hod:stats.pending_advisor+stats.pending_hod;
 const cards=[['Total applications',stats.total],['Awaiting Class Advisor',stats.pending_advisor],['Awaiting HOD',stats.pending_hod],['Approved',stats.approved],['Rejected',stats.rejected]];
 if(u.role!=='student')cards.push(['Students',stats.students]);
 const action=u.role==='student'?'<a class="btn" href="/apply-leave.html">+ Apply for leave</a>':u.role==='admin'?'<a class="btn" href="/leave-history.html">Monitor applications</a>':`<a class="btn" href="/leave-history.html?status=${u.role==='advisor'?'PENDING':'ADVISOR_APPROVED'}">Review requests (${pending})</a>`;
 $('#main').innerHTML=heading('Dashboard',u.role==='admin'?'Monitor the college. Final leave decisions belong to HODs.':'Student → Class Advisor → HOD',action)+
 `<div class="greeting-banner"><div><div class="eyebrow">${esc(u.role)} workspace</div><h2>Welcome, ${esc(u.name)}.</h2><p>${esc(u.department||'All departments')}</p></div></div><div class="stats">${cards.map(([label,n])=>`<div class="stat"><div class="stat-label">${label}</div><div class="value">${n}</div></div>`).join('')}</div><div class="card"><div class="card-header"><h2>Recent applications</h2><a href="/leave-history.html">View all</a></div>${leaveTable(recent)}</div><div class="live-note"><button id="refresh-dashboard" class="text-link">Refresh dashboard</button></div>`;
 wireLeaveButtons();$('#refresh-dashboard').onclick=()=>renderDashboard().catch(e=>toast(e.message,true));state.refresh=renderDashboard;
}
export async function renderProfile(){
 const {user:u}=await api('/profile');state.user=u;
 const student=u.role==='student',row=(label,value)=>`<div><dt>${label}</dt><dd>${esc(value||'—')}</dd></div>`;
 const photoUrl='/api/profile/photo?v='+Date.now();
 const photo=u.has_photo?`<img class="avatar large" src="${photoUrl}" alt="Your profile photo">`:avatar(u,true);
 $('#main').innerHTML=heading('My profile','Manage your photo and view your account details.')+`<div class="two-column"><section class="card form-card"><div class="profile-top">${photo}<div><h2>${esc(u.name)}</h2><p>${esc(
  u.role === 'advisor'
    ? 'Class Advisor'
    : u.role.toUpperCase()
)}</p></div></div><dl class="detail-grid">${row('Email',u.email)}${row(
  'Department',
  String(u.department || '').toUpperCase() === 'CYBER'
    ? 'Cyber Security'
    : u.department
)}${student?row('Register number',u.register_number)+row('Date of birth',date(u.date_of_birth))+row('Study year',u.study_year):row('Username',u.username)}</dl>
 ${student?`<div class="info-box">${u.advisor_id?'Your class advisor is assigned.':'Your HOD must assign a class advisor before you apply for leave.'}</div><form id="profile-form">${errorBox()}<p class="label-hint">Edit your personal details below. Contact your HOD for register number, department or class advisor changes. Your verified email cannot be changed here.</p>
 <div class="form-grid"><div class="field"><label for="name">Student Name</label><input id="name" name="name" value="${esc(u.name)}" required minlength="2" maxlength="100"></div>
 <div class="field"><label for="phone">Student Phone</label><input id="phone" name="phone" value="${esc(u.phone)}" required maxlength="25" ${state.config.requireMobile?'readonly title="Contact staff to change an SMS-verified number"':''}></div>
 <div class="field"><label for="date_of_birth">Date of Birth</label><input type="date" id="date_of_birth" name="date_of_birth" value="${esc(String(u.date_of_birth||'').slice(0,10))}" required></div>
 <div class="field"><label for="study_year">Study Year</label><input type="number" id="study_year" name="study_year" min="1" max="6" value="${esc(u.study_year)}" required></div>
</div><div class="field"><label for="parent_phone">Parent phone</label><input id="parent_phone" name="parent_phone" value="${esc(u.parent_phone)}" required maxlength="25"></div><div class="field"><label for="native_address">Native address</label><textarea id="native_address" name="native_address" required minlength="5" maxlength="600">${esc(u.native_address)}</textarea></div><button class="btn">Save changes</button></form>`:''}</section>
 <aside><div class="card pad"><h2>Profile photo</h2><p>JPG or PNG, maximum 2 MB. Students’ photos appear on their certificates.</p><form id="photo-form">${errorBox()}<div class="field"><label for="photo">Choose photo</label><input id="photo" type="file" accept="image/jpeg,image/png" required></div><button class="btn" type="submit">Upload photo</button></form></div><div class="divider"></div><a class="btn secondary" href="/forgot-password.html?role=${u.role}">Reset password</a></aside></div>`;
 const sidebar=$('.side-profile .avatar');if(sidebar&&u.has_photo){const img=document.createElement('img');img.className='avatar';img.src=photoUrl;img.alt='Your profile photo';sidebar.replaceWith(img);}
 if(student)bindForm($('#profile-form'),async body=>{toast((await api('/profile',{method:'PUT',body})).message);await renderProfile();});
 bindForm($('#photo-form'),async()=>{const file=$('#photo').files[0];if(!file||file.size>2*1024*1024)throw new Error('Choose an image no larger than 2 MB.');const form=new FormData();form.append('photo',file);toast((await api('/profile/photo',{method:'POST',form})).message);await renderProfile();});
}

export async function renderNotifications(page=1){
  const data=await api('/notifications?page='+page);
  $('#main').innerHTML=heading('Notifications',`${data.unread} unread update${data.unread===1?'':'s'}. All your leave activity appears here.`,data.unread?'<button class="btn secondary" id="read-all">Mark all as read</button>':'')+
    `<div class="card">${data.items.length?data.items.map(n=>`<div class="notification ${n.is_read?'':'unread'}"><span class="round">${icon('bell')}</span><div class="message"><p>${esc(n.message)}</p><small>${date(n.created_at,true)} · ${n.is_read?'Read':'Unread'}</small></div><div class="actions">${n.leave_id?`<button class="btn secondary small" data-view-note="${esc(n.leave_id)}">View</button>`:''}${n.is_read?'':`<button class="btn ghost small" data-read="${esc(n.id)}">Mark read</button>`}</div></div>`).join(''):empty('You’re all caught up','Your notifications will appear here.')}<div class="pagination" data-pagination></div></div>`;
  if($('#read-all'))$('#read-all').onclick=()=>api('/notifications/read-all',{method:'PUT',body:{}}).then(()=>renderNotifications(page)).catch(e=>toast(e.message,true));
  $$('[data-read]').forEach(b=>b.onclick=()=>api(`/notifications/${b.dataset.read}/read`,{method:'PUT',body:{}}).then(()=>renderNotifications(page)).catch(e=>toast(e.message,true)));
  $$('[data-view-note]').forEach(b=>b.onclick=()=>viewLeave(b.dataset.viewNote).catch(e=>toast(e.message,true)));
  pager(data,p=>renderNotifications(p).catch(e=>toast(e.message,true)));state.refresh=()=>renderNotifications(page);
}

export async function renderStudents(){
 const canAssign=state.user.role==='hod';
 const advisors=canAssign?(await api('/advisors')).items:[];
 $('#main').innerHTML=heading('Students',canAssign?'Assign each student to a class advisor from your department.':'Students within your access scope.')+'<div class="card"><form class="toolbar" id="student-filter"><input id="student-search" aria-label="Search students" placeholder="Name or register number" maxlength="80"><button class="btn secondary">Search</button></form><div id="student-table"></div><div class="pagination" data-pagination></div></div>';
 async function load(page=1){
  const data=await api('/students?'+new URLSearchParams({page,search:$('#student-search').value}));
  $('#student-table').innerHTML=data.items.length?`<div class="table-wrap"><table><thead><tr><th>Student</th><th>Register no.</th><th>Department</th><th>Study year</th><th>Email</th><th>Class Advisor</th></tr></thead><tbody>${data.items.map(u=>`<tr><td>${esc(u.name)}</td><td>${esc(u.register_number)}</td><td>${esc(u.department)}</td><td>${esc(u.study_year)}</td><td>${esc(u.email)}</td><td>${canAssign?`<select aria-label="Class Advisor for ${esc(u.name)}" id="advisor-${u.id}"><option value="">Choose advisor</option>${advisors.map(a=>`<option value="${a.id}" ${String(u.advisor_id)===String(a.id)?'selected':''}>${esc(a.name)}</option>`).join('')}</select><button class="btn secondary small" data-assign="${u.id}">Save assignment</button>`:esc(u.advisor_name||'Not assigned')}</td></tr>`).join('')}</tbody></table></div>`:empty('No students found','Students appear after verifying their registration.');
  $$('[data-assign]').forEach(b=>b.onclick=async()=>{try{b.disabled=true;const advisor_id=$('#advisor-'+b.dataset.assign).value;if(!advisor_id)throw new Error('Choose an advisor.');toast((await api('/students/'+b.dataset.assign+'/advisor',{method:'PUT',body:{advisor_id}})).message);await load(page);}catch(e){toast(e.message,true);}finally{b.disabled=false;}});
  pager(data,p=>load(p).catch(e=>toast(e.message,true)));
 }
 $('#student-filter').onsubmit=e=>{e.preventDefault();load().catch(e=>toast(e.message,true));};await load();
}
export async function renderAdvisors(){
 const {items}=await api('/advisors'),editable=state.user.role==='hod';
 $('#main').innerHTML=heading('Class advisors','Each advisor sees assigned students and reviews their leave first.',editable?'<button class="btn" id="add-advisor">+ Add advisor</button>':'')+`<div class="card"><div class="table-wrap"><table><thead><tr><th>Name</th><th>Department</th><th>Username</th><th>Email</th>${editable?'<th>Action</th>':''}</tr></thead><tbody>${items.map(a=>`<tr><td>${esc(a.name)}</td><td>${esc(a.department)}</td><td>${esc(a.username)}</td><td>${esc(a.email)}</td>${editable?`<td><button class="btn secondary small" data-advisor="${a.id}">Edit</button></td>`:''}</tr>`).join('')}</tbody></table></div>${!items.length?empty('No advisors yet','The department HOD can create advisor accounts here.'):''}</div>`;
 function form(advisor){dialog(advisor?'Edit advisor':'Create class advisor',`<form id="advisor-form">${errorBox()}<div class="field"><label for="advisor-name">Name</label><input id="advisor-name" name="name" required minlength="2" maxlength="100" value="${esc(advisor?.name||'')}"></div><div class="field"><label for="advisor-email">Email for OTP and recovery</label><input id="advisor-email" name="email" type="email" required maxlength="190" value="${esc(advisor?.email||'')}"></div>${advisor?'':`<div class="field"><label for="advisor-username">Username</label><input id="advisor-username" name="username" required pattern="[a-zA-Z0-9_.-]{3,60}"></div>${passwordField('new_password','Initial password',true)}${passwordField('confirm_password','Confirm password',true)}`}<p class="label-hint">Department: ${esc(state.user.department)}. Share initial passwords securely. Advisors can reset them through email OTP.</p><button class="btn">Save advisor</button></form>`);
 bindForm($('#advisor-form'),async data=>{const response=await api('/advisors'+(advisor?'/'+advisor.id:''),{method:advisor?'PUT':'POST',body:{...data,password:data.new_password}});$('#dialog').close();toast(response.message);await renderAdvisors();});}
 if(editable){$('#add-advisor').onclick=()=>form(null);$$('[data-advisor]').forEach(b=>b.onclick=()=>form(items.find(a=>String(a.id)===b.dataset.advisor)));}
}
function hodForm(hod){
  dialog(hod?'Edit HOD details':'Create a department HOD',`<form id="hod-form">${errorBox()}<div class="field"><label for="hod_name">HOD name</label><input name="name" id="hod_name" required minlength="2" maxlength="100" value="${esc(hod?.name||'')}"></div><div class="field"><label for="hod_email">Email for login & password recovery</label><input type="email" name="email" id="hod_email" required maxlength="190" value="${esc(hod?.email||'')}"></div>
    ${hod?'<div class="info-box">Updating these details signs out existing sessions. Department and username stay fixed to preserve leave routing.</div>':`<div class="field"><label for="username">Username</label><input id="username" name="username" required pattern="[a-zA-Z0-9_.-]{3,60}" autocomplete="off"></div><div class="field"><label for="department">Department</label><select id="department" name="department" required><option value="">Select department</option>${state.config.departments.map(d=>`<option value="${esc(d.code)}">${esc(d.name)}</option>`).join('')}</select></div>${passwordField('new_password','Initial password',true)}${passwordField('confirm_password','Confirm initial password',true)}<p class="label-hint">Give the initial password to the HOD securely. They can use Forgot password to choose a new one.</p>`}
    <button class="btn" type="submit">${hod?'Save changes':'Create HOD account'}</button></form>`);
  bindForm($('#hod-form'),async data=>{
    if(!hod&&data.new_password!==data.confirm_password)throw new Error('Passwords do not match.');
    const response=await api('/hods'+(hod?`/${hod.id}`:''),{method:hod?'PUT':'POST',body:{...data,password:data.new_password}});
    $('#dialog').close();toast(response.message);await renderHods();
  });
}
export async function renderHods(){
  const {items}=await api('/hods');
  $('#main').innerHTML=heading('Department HODs','One HOD account per department. Each HOD sees only their department.', '<button class="btn" id="add-hod">+ Add HOD</button>')+
    `<div class="card">${items.length?`<div class="table-wrap"><table><thead><tr><th>HOD name</th><th>Department</th><th>Username</th><th>Email</th><th>Action</th></tr></thead><tbody>${items.map(h=>`<tr><td><strong>${esc(h.name)}</strong></td><td>${esc(h.department)}</td><td>${esc(h.username)}</td><td>${esc(h.email)}</td><td><button class="btn secondary small" data-edit="${h.id}">Edit</button></td></tr>`).join('')}</tbody></table></div>`:empty('Set up your first HOD','Add an HOD for each department before students apply for leave.')}</div><div class="info-box">HODs can reset their passwords from <a href="/forgot-password.html?role=hod">HOD password recovery</a>. The code is sent to their saved email address.</div>`;
  $('#add-hod').onclick=()=>hodForm(null);$$('[data-edit]').forEach(b=>b.onclick=()=>hodForm(items.find(h=>String(h.id)===b.dataset.edit)));
}
export async function renderDepartments(){
  const {items}=await api('/departments');$('#main').innerHTML=heading('Departments','Review department coverage and HOD assignments.')+
    `<div class="card"><div class="table-wrap"><table><thead><tr><th>Department</th><th>Code</th><th>HOD</th><th>HOD email</th><th>Students</th></tr></thead><tbody>${items.map(d=>`<tr><td><strong>${esc(d.name)}</strong></td><td>${esc(d.code)}</td><td>${esc(d.hod_name||'Not assigned')}</td><td>${esc(d.hod_email||'—')}</td><td>${d.students}</td></tr>`).join('')}</tbody></table></div></div><div class="live-note">Use Department HODs to add missing HOD accounts.</div>`;
}
export async function renderAudit(page=1){
  const data=await api('/audit?page='+page);$('#main').innerHTML=heading('Activity log','A record of account activity and leave decisions.')+
    `<div class="card">${data.items.length?`<div class="table-wrap"><table><thead><tr><th>Event</th><th>Person</th><th>Role</th><th>Leave ID</th><th>Time</th></tr></thead><tbody>${data.items.map(a=>`<tr><td>${esc(a.event.replaceAll('_',' '))}</td><td>${esc(a.actor_name||'System')}</td><td>${esc(a.role||'—')}</td><td>${esc(a.leave_id||'—')}</td><td>${date(a.created_at,true)}</td></tr>`).join('')}</tbody></table></div>`:empty('No activity yet','Account activity and leave decisions will appear here.')}<div class="pagination" data-pagination></div></div>`;
  pager(data,p=>renderAudit(p).catch(e=>toast(e.message,true)));
}
