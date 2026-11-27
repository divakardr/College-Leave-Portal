import {$,$$,esc,state,api,toast,icon,avatar,dashboard,loginPage,loader,heading} from './common.js';
import {renderAuth} from './auth.js';
import {renderLeaves,renderApply} from './leaves.js';
import {renderDashboard,renderProfile,renderNotifications,renderStudents,renderHods,renderDepartments,renderAudit,renderAdvisors} from './pages.js';

const page=document.body.dataset.page;
const requestedRole=new URLSearchParams(location.search).get('role')||document.body.dataset.role||'student';
const role=['student','advisor','hod','admin'].includes(requestedRole)?requestedRole:'student';
const publicPages=['home','help','register','login','verify','otp','forgot','reset'];
const titles={home:'Home',help:'Help',dashboard:'Dashboard',leaves:'Leave history',apply:'Apply for leave',profile:'My profile',notifications:'Notifications',students:'Students',hods:'Department HODs',departments:'Departments',audit:'Activity log',advisors:'Class advisors'};
function brand(){return `<a class="brand" href="/index.html"><span><strong>College Portal</strong><small>Student leave portal</small></span></a>`;}
function collegeBanner(){return `<a class="college-header-banner" href="/index.html" aria-label="College home"><img src="/assets/college-banner.png" alt="Sri Venkateswaraa College of Technology, Vadakal Campus"></a>`;}
function themeButton(){return `<button class="icon-btn" id="theme-toggle" aria-label="Switch light or dark theme">${icon('sun')}</button>`;}
function logoutButton(){return state.user ? `<button class="btn secondary small top-logout" id="top-logout">Log out</button>` : '';}
function attachLogout(){
  const button=$('#top-logout');if(!button)return;
  button.onclick=async()=>{button.disabled=true;try{await api('/auth/logout',{method:'POST',body:{}});sessionStorage.removeItem('college-challenge');sessionStorage.removeItem('college-flash');location.replace('/index.html');}catch(e){toast(e.message,true);button.disabled=false;}};
}
function publicShell(){
  $('#app').innerHTML=`<header class="topbar"><div class="container top-inner">${page==='home'?`<div class="home-masthead">${collegeBanner()}<p class="home-portal-title">Student Online<br><span>Leave Management</span></p></div>`:collegeBanner()}<nav class="nav" id="public-nav" aria-label="Main navigation"><a href="/index.html">Home</a><a href="/register.html">Register</a><a href="/student-login.html">Student Login</a><a href="/advisor-login.html">Class Advisor Login</a><a href="/hod-login.html">HOD Login</a><a href="/admin-login.html">Admin Login</a><a href="/help.html">Help</a></nav><div class="nav-controls">${themeButton()}${logoutButton()}<button class="icon-btn menu-btn" id="menu-toggle" aria-label="Open navigation" aria-expanded="false" aria-controls="public-nav">${icon('menu')}</button></div></div></header>
    <main id="main" class="container"></main><footer class="footer"><div class="container"><div><strong>${esc(state.config.college.name)}</strong><p>${esc(state.config.college.address)} · ${esc(state.config.college.email)}</p><p>${esc(state.config.college.phone)}</p></div><div class="footer-links"><a href="/help.html">Help & support</a><span>© ${new Date().getFullYear()} College Leave Portal</span></div></div></footer>`;
  attachLogout();
  $('#menu-toggle').onclick=()=>{const open=$('#public-nav').classList.toggle('open');$('#menu-toggle').setAttribute('aria-expanded',String(open));};
}
function appShell(){
  const u=state.user;
  const links=[['dashboard','grid','Overview',dashboard(u.role)],...(u.role==='student'?[['apply','plus','Apply for leave','/apply-leave.html']]:[]),['leaves','file',u.role==='student'?'Leave history':'Leave requests','/leave-history.html'],['notifications','bell','Notifications','/notifications.html'],['profile','user','My profile',`/profile.html?role=${u.role}`],...(u.role!=='student'?[['students','people','Students','/students.html']]:[]),...(['hod','admin'].includes(u.role)?[['advisors','people','Class advisors','/advisors.html']]:[]),...(u.role==='admin'?[['hods','shield','Department HODs','/hods.html'],['departments','building','Departments','/departments.html'],['audit','file','Activity log','/audit.html']]:[])];
  $('#app').innerHTML=`<div class="app-layout"><button class="mobile-scrim" id="scrim" aria-label="Close sidebar"></button><aside class="sidebar" id="sidebar">${brand()}<div class="label">${esc(u.role==='hod'?'Department':u.role)} workspace</div><nav class="side-nav" aria-label="Dashboard navigation">${links.map(([id,i,title,url])=>`<a class="${page===id?'active':''}" ${page===id?'aria-current="page"':''} href="${url}"><span class="nav-icon">${icon(i)}</span>${title}${id==='notifications'?'<span class="count-bubble" id="side-count">0</span>':''}</a>`).join('')}</nav><div class="side-bottom"><nav class="side-nav"><a href="/help.html"><span class="nav-icon">${icon('help')}</span>Help & support</a><a href="/forgot-password.html?role=${u.role}"><span class="nav-icon">${icon('shield')}</span>Reset password</a></nav><div class="side-profile">${avatar(u)}<div><strong>${esc(u.name)}</strong><small>${esc(u.department||'Main administrator')}</small></div></div></div></aside>
    <div class="app-main"><header class="app-top">${collegeBanner()}<button class="icon-btn menu-btn" id="menu-toggle" aria-label="Open sidebar" aria-expanded="false" aria-controls="sidebar">${icon('menu')}</button><div class="breadcrumb">College Portal &nbsp; / &nbsp; <b>${esc(titles[page]||'Workspace')}</b></div><div class="top-actions"><span class="role-chip">${esc(u.role)}</span><a class="icon-btn bell" href="/notifications.html" aria-label="Notifications" id="bell-link">${icon('bell')}<span class="notification-count hidden" id="bell-count">0</span></a>${themeButton()}${logoutButton()}</div></header><main id="main" class="content">${loader()}</main></div></div>`;
  const close=()=>{$('#sidebar').classList.remove('open');$('#scrim').classList.remove('open');$('#menu-toggle').setAttribute('aria-expanded','false');};
  $('#menu-toggle').onclick=()=>{const open=$('#sidebar').classList.toggle('open');$('#scrim').classList.toggle('open',open);$('#menu-toggle').setAttribute('aria-expanded',String(open));};$('#scrim').onclick=close;document.addEventListener('keydown',e=>{if(e.key==='Escape')close();});
  attachLogout();
}
function home(){
  const features=[['Easy application','Choose your dates and send your request in a few simple steps.'],['Class advisor verification','Your class advisor checks the request and adds clear remarks.'],['HOD final verification','Class Advisor-approved requests move to the HOD for a final decision.'],['Stay informed','Get in-app updates as your leave moves through each stage.'],['Keep your record','Download a PDF of your approved or rejected leave.']];
  $('#main').innerHTML=`<section class="hero"><div><div class="eyebrow">Online college leave management system</div><h1>Less paperwork.<br>More <em>peace of mind.</em></h1><p class="lead">Apply, Track and Manage Student Leave Digitally</p><div class="actions"><a href="/register.html" class="btn">Register as Student →</a><a href="/student-login.html" class="btn secondary">Student Login</a></div><p class="subnote">A clear path from your leave request to the final decision.</p></div><div class="flow-card"><div class="flow-head"><div><small>A CONNECTED CAMPUS</small><h3>Your leave, step by step.</h3></div><span class="round">↗</span></div><div class="flow-body"><div class="flow-row"><span class="round">01</span><div><strong>Apply in your own time</strong><p>Choose your dates, add a reason and send.</p></div></div><div class="flow-row"><span class="round">02</span><div><strong>Your department takes a look</strong><p>The request goes straight to your class advisor.</p></div></div><div class="flow-row"><span class="round">03</span><div><strong>Get a clear decision</strong><p>Track the review and download your record.</p></div></div></div><div class="flow-foot"><span class="dot"></span> Secure accounts · Department-wise review · One place</div></div></section><section class="feature-section"><div class="eyebrow">Designed around your college day</div><h2>Every step. All together.</h2><div class="feature-grid">${features.map(([title,body],i)=>`<article class="feature"><div class="index">0${i+1}</div><h3>${title}</h3><p>${body}</p></article>`).join('')}</div></section>`;
}
function help(){
 $('#main').innerHTML=`<div class="help-layout"><div class="eyebrow">Help & support</div><h1>Your leave, step by step.</h1><div class="help-grid">
 <section class="card pad"><h2>Student</h2><ol><li>Register and verify your OTP.</li><li>Ask your HOD to assign your class advisor.</li><li>Upload your photo in My profile.</li><li>Apply for leave and track both reviews.</li><li>Download your final decision PDF.</li></ol></section>
 <section class="card pad"><h2>Class Advisor</h2><ol><li>Use your separate Class Advisor login and email OTP.</li><li>Review only your assigned students.</li><li>Check parent contact and leave details.</li><li>Approve and forward to HOD, or reject with remarks.</li></ol></section>
 <section class="card pad"><h2>HOD</h2><ol><li>Create advisors in your department.</li><li>Assign students to advisors from Students.</li><li>Review advisor-approved requests.</li><li>Approve or reject as the final authority.</li></ol></section>
 <section class="card pad"><h2>Admin</h2><ol><li>Create one HOD per department.</li><li>Monitor all leave requests and staff.</li><li>Review the audit log.</li><li>Admin does not approve or reject leave.</li></ol></section></div>
 <div class="card pad"><h2>Password and OTP help</h2><p>Every role has Forgot password on its login page. Reset codes go to the saved email address. Check spam or use Resend OTP after the countdown. In local console mode, codes appear in the server terminal.</p><p>Saved decisions are final. Pending applications keep their assigned reviewers; finish them before changing a student’s advisor.</p></div>
 <div class="info-box">College office: ${esc(state.config.college.email)} · ${esc(state.config.college.phone)}</div></div>`;
}
function attachTheme(){const button=$('#theme-toggle');button.onclick=()=>{const next=document.documentElement.dataset.theme==='dark'?'light':'dark';document.documentElement.dataset.theme=next;try{localStorage.setItem('college-theme',next);}catch{}button.setAttribute('aria-label',`Switch to ${next==='dark'?'light':'dark'} theme`);};}
async function poll(){
  if(document.hidden)return;
  try{const data=await api('/notifications?limit=1');if($('#bell-count')){$('#bell-count').textContent=String(data.unread);$('#bell-count').classList.toggle('hidden',!data.unread);$('#side-count').textContent=String(data.unread);$('#bell-link').setAttribute('aria-label',`${data.unread} unread notifications`);}}
  catch(error){if(error.status===401){location.href=loginPage(state.user.role);}}
}
async function boot(){
  $('#app').innerHTML=loader();
  state.config=await api('/config');
  if(publicPages.includes(page)){
    try{const session=await api('/auth/session');state.user=session.user;state.csrf=session.csrfToken;}catch(error){if(error.status!==401)throw error;}
    publicShell();attachTheme();if(page==='home')home();else if(page==='help')help();else renderAuth(page,role);return;
  }
  try{const session=await api('/auth/session');state.user=session.user;state.csrf=session.csrfToken;}
  catch(error){if(error.status===401){location.href=loginPage(role);return;}throw error;}
  const permitted={apply:['student'],profile:['student','advisor','hod','admin'],students:['advisor','hod','admin'],advisors:['hod','admin'],hods:['admin'],departments:['admin'],audit:['admin']};
  if((page==='dashboard'&&document.body.dataset.role!==state.user.role)||(permitted[page]&&!permitted[page].includes(state.user.role))){location.href=dashboard(state.user.role);return;}
  appShell();attachTheme();
  const render={dashboard:renderDashboard,leaves:renderLeaves,apply:renderApply,profile:renderProfile,notifications:renderNotifications,students:renderStudents,hods:renderHods,departments:renderDepartments,audit:renderAudit,advisors:renderAdvisors}[page];
  if(render)await render();
  const flash=sessionStorage.getItem('college-flash');if(flash){sessionStorage.removeItem('college-flash');toast(flash);}
  await poll();const interval=setInterval(poll,15000);window.addEventListener('pagehide',()=>clearInterval(interval),{once:true});
}
$('#dialog-close').onclick=()=>$('#dialog').close();
$('#dialog').addEventListener('click',event=>{if(event.target===$('#dialog'))$('#dialog').close();});
boot().catch(error=>{$('#app').innerHTML=`<main class="error-page"><div class="eyebrow">College leave portal</div><h1>We couldn’t load this page.</h1><p>${esc(error.message)}</p><div class="actions"><button id="retry" class="btn">Try again</button><a class="btn secondary" href="/index.html">Home</a></div></main>`;$('#retry').onclick=()=>location.reload();});
