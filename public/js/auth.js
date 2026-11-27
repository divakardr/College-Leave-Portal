import {$,esc,state,api,bindForm,passwordField,errorBox,enhance,loginPage,dashboard} from './common.js';
const roleName=role=>({student:'Student',advisor:'Class Advisor',hod:'HOD',admin:'Admin'}[role]||'Student');
const choices=role=>`<div class="role-tabs" aria-label="Choose login role">${['student','advisor','hod','admin'].map(r=>`<a class="${role===r?'active':''}" href="${loginPage(r)}">${roleName(r)}</a>`).join('')}</div>`;
const field=(name,label,type='text',extra='')=>`<div class="field"><label for="${name}">${label}</label><input id="${name}" name="${name}" type="${type}" required ${extra}></div>`;
function wrap(title,subtitle,body,asideTitle='A simpler way to manage your leave.',asideBody='One secure place to apply, follow each review and keep your leave records.'){
  $('#main').innerHTML=`<div class="auth-wrap"><aside class="auth-aside"><div><div class="eyebrow">Campus, connected</div><h2>${asideTitle}</h2><p>${asideBody}</p></div><div class="aside-bottom"><ol><li>Sign in securely</li><li>Send your leave request</li><li>Track Class Advisor and HOD decisions</li></ol><p>Clear steps. Less paperwork.</p></div></aside><section class="auth-main"><h1>${title}</h1><p class="muted">${subtitle}</p>${body}</section></div>`;
  enhance($('#main'));
}
const save=data=>sessionStorage.setItem('college-challenge',JSON.stringify(data));
function read(){try{return JSON.parse(sessionStorage.getItem('college-challenge')||'null');}catch{return null;}}
function localHint(){return state.config.localOtp?'<div class="info-box">Local practice mode: find the generated verification codes in the terminal where the project is running.</div>':'';}
function timer(challenge){
  const render=()=>{
    const left=Math.max(0,Math.ceil((Date.parse(challenge.expiresAt)-Date.now())/1000));
    const wait=Math.max(0,Math.ceil((Date.parse(challenge.resendAt)-Date.now())/1000));
    const clock=$('#otp-clock'),button=$('#resend');
    if(clock)clock.textContent=left?`Expires in ${Math.floor(left/60)}:${String(left%60).padStart(2,'0')}`:'Code expired. Request a new code.';
    if(button&&!button.dataset.busy){button.disabled=wait>0;button.textContent=wait?`Resend in ${wait}s`:'Resend OTP';}
  };
  render();const interval=setInterval(render,1000);window.addEventListener('pagehide',()=>clearInterval(interval),{once:true});
  $('#resend').addEventListener('click',async()=>{
    const button=$('#resend');button.dataset.busy='1';button.disabled=true;const error=$('[data-error]');
    try{Object.assign(challenge,await api('/auth/resend-otp',{method:'POST',body:{challengeId:challenge.challengeId}}));save(challenge);error.classList.add('hidden');$('#otp').value='';if($('#mobileOtp'))$('#mobileOtp').value='';$('#sent-message').textContent='New codes sent. Use the newest codes.';}
    catch(e){error.textContent=e.message;error.classList.remove('hidden');}
    finally{delete button.dataset.busy;render();}
  });
}

export function renderAuth(page,role){
  if(page==='register'){
    wrap('Create your student account','Start with your college details. Your account will be activated after OTP verification.',`
      <form id="register-form">${errorBox()}<div class="form-grid">
      ${field('name','Student name','text','autocomplete="name" minlength="2" maxlength="100"')}
      ${field('register_number','Register number','text','autocomplete="off" minlength="3" maxlength="30"')}
      <div class="field span-2"><label for="department">Department</label><select id="department" name="department" required><option value="">Choose your department</option>${state.config.departments.map(d=>`<option value="${esc(d.code)}">${esc(d.name)}</option>`).join('')}</select></div>
      ${field('date_of_birth','Date of birth','date',`max="${state.config.today}"`)}
      <div class="field"><label for="study_year">Study year</label><select id="study_year" name="study_year" required><option value="">Choose year</option>${[1,2,3,4,5,6].map(y=>`<option value="${y}">Year ${y}</option>`).join('')}</select></div>
      ${field('email' ,'Email address','email','autocomplete="email" maxlength="190"')}
      ${field('phone','Student phone','tel','autocomplete="tel" placeholder="9876543210" maxlength="25"')}
      ${field('parent_phone','Parent phone','tel','placeholder="9876543210" maxlength="25"')}
      <div class="field"><label for="native_address">Native address</label><textarea id="native_address" name="native_address" required minlength="5" maxlength="600" rows="2" autocomplete="street-address"></textarea></div>
      ${passwordField('new_password','Password',true)}${passwordField('confirm_password','Confirm password',true)}
      <div class="span-2"><button type="submit" class="btn full">Create account & send OTP →</button></div></div></form>
      <p class="auth-bottom">Already registered? <a href="/student-login.html">Student login</a></p>`,
      'Your next leave starts here.','Register once. Keep every leave application and decision together.');
    bindForm($('#register-form'),async data=>{
      if(data.new_password!==data.confirm_password)throw new Error('Passwords do not match.');
      const response=await api('/auth/register',{method:'POST',body:{...data,password:data.new_password}});save(response);location.href='/verify-registration-otp.html';
    });return;
  }
  if(page==='login'){
    const flash=sessionStorage.getItem('college-flash');sessionStorage.removeItem('college-flash');
    wrap(`${roleName(role)} login`,'Welcome back. Continue with your account details.',`${choices(role)}${flash?`<div class="success-box">${esc(flash)}</div>`:''}
      <form id="login-form">${errorBox()}${field('identifier',role==='student'?'Email, phone or register number':'Username or email','text','autocomplete="username" maxlength="190"')}
      ${passwordField()}<div class="form-options"><label class="checkbox-label"><input type="checkbox" name="remember"> Remember me</label><a href="/forgot-password.html?role=${role}">Forgot password?</a></div>
      <button type="submit" class="btn full">Continue to verification →</button></form>
      ${role==='student'?'<p class="auth-bottom">New here? <a href="/register.html">Create a student account</a></p>':'<p class="auth-bottom">Use your registered staff account.</p>'}`);
    bindForm($('#login-form'),async data=>{const response=await api('/auth/login',{method:'POST',body:{...data,role,remember:data.remember==='on'}});save(response);location.href=`/${role}-login-otp.html`;});return;
  }
  if(page==='forgot'){
    wrap(`Reset your ${roleName(role)} password`,'Enter your registered details. We will send a code to the email saved in your account.',`
      <div class="role-tabs">${['student','advisor','hod','admin'].map(r=>`<a class="${r===role?'active':''}" href="/forgot-password.html?role=${r}">${roleName(r)}</a>`).join('')}</div>
      <form id="forgot-form">${errorBox()}${field('identifier',role==='student'?'Email, phone or register number':'Username or registered email','text','autocomplete="username" maxlength="190"')}
      <button type="submit" class="btn full">Send reset code →</button></form><p class="auth-bottom"><a href="${loginPage(role)}">Back to ${roleName(role)} login</a></p>`,
      'Let’s get you back in.','Your old password stays private. Use a verification code to choose a new one.');
    bindForm($('#forgot-form'),async data=>{const response=await api('/auth/forgot-password',{method:'POST',body:{...data,role}});save(response);location.href='/reset-password.html';});return;
  }
  const challenge=read();
  const expected=page==='verify'?'registration':page==='reset'?'reset':'login';
  if(!challenge||challenge.purpose!==expected){wrap('Start verification','Please request a new verification code.',`<a class="btn" href="${page==='verify'?'/register.html':page==='reset'?'/forgot-password.html':loginPage(role)}">Start again →</a>`);return;}
  role=challenge.role;
  const title=page==='verify'?'Verify your account':page==='reset'?'Choose a new password':`Verify ${roleName(role)} login`;
  wrap(title,page==='reset'?'If your account details matched, a reset code was sent to your registered email.':'Enter the newest code sent to your registered email.',`
    ${localHint()}<p id="sent-message" class="muted" aria-live="polite"></p><form id="otp-form">${errorBox()}
    ${field('otp','Email OTP','text','class="otp-input" inputmode="numeric" pattern="[0-9]{6}" minlength="6" maxlength="6" autocomplete="one-time-code" placeholder="000000"')}
    ${challenge.requiresMobile?field('mobileOtp','Mobile OTP','text','class="otp-input" inputmode="numeric" pattern="[0-9]{6}" minlength="6" maxlength="6" autocomplete="off" placeholder="000000"'):''}
    ${page==='reset'?passwordField('new_password','New password',true)+passwordField('confirm_password','Confirm new password',true):''}
    <div class="countdown"><span id="otp-clock" role="timer"></span><button type="button" class="text-link" id="resend">Resend OTP</button></div>
    <button type="submit" class="btn full">${page==='reset'?'Reset password':page==='verify'?'Verify account':'Verify & sign in'} →</button></form>
    <p class="auth-bottom"><a href="${page==='verify'?'/register.html':page==='reset'?`/forgot-password.html?role=${role}`:loginPage(role)}">Start again</a></p>`,
    'One small check. One secure account.','Codes expire after a few minutes and can only be used once.');
  timer(challenge);
  bindForm($('#otp-form'),async data=>{
    const body={...data,challengeId:challenge.challengeId};
    if(page==='reset'){
      if(data.new_password!==data.confirm_password)throw new Error('Passwords do not match.');body.password=data.new_password;
      await api('/auth/reset-password',{method:'POST',body});sessionStorage.removeItem('college-challenge');sessionStorage.setItem('college-flash','Password reset successfully. Log in with your new password.');location.href=loginPage(role);
    }else if(page==='verify'){
      await api('/auth/verify-registration-otp',{method:'POST',body});sessionStorage.removeItem('college-challenge');sessionStorage.setItem('college-flash','Account verified! You can now log in.');location.href='/student-login.html';
    }else{
      const response=await api('/auth/verify-login-otp',{method:'POST',body});sessionStorage.removeItem('college-challenge');location.href=dashboard(response.user.role);
    }
  });
}
