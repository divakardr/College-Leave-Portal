export const $=(selector,root=document)=>root.querySelector(selector);
export const $$=(selector,root=document)=>[...root.querySelectorAll(selector)];
export const esc=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
export const state={config:null,user:null,csrf:null,refresh:null};
export const icons={sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.4 1.4m11.2 11.2L19 19M5 19l1.4-1.4M17.6 6.4L19 5"/>',
  menu:'<path d="M4 6h16M4 12h16M4 18h16"/>',close:'<path d="m6 6 12 12M18 6 6 18"/>',bell:'<path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/>',
  grid:'<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  file:'<path d="M14 2H5v20h14V7zM14 2v6h5M8 12h8M8 16h6"/>',plus:'<path d="M12 4v16M4 12h16"/>',user:'<circle cx="12" cy="7" r="4"/><path d="M4 21v-3a8 8 0 0 1 16 0v3"/>',
  people:'<circle cx="9" cy="7" r="3"/><path d="M2 21v-3a7 7 0 0 1 14 0v3M16 4a3 3 0 0 1 0 6M19 14a5 5 0 0 1 3 5v2"/>',shield:'<path d="m12 2 9 4v7c0 4-9 9-9 9S3 17 3 13V6zM8 12l3 3 5-6"/>',
  logout:'<path d="M9 4H3v16h6M8 12h13m-5-5 5 5-5 5"/>',help:'<circle cx="12" cy="12" r="10"/><path d="M9 8a3 3 0 1 1 4 3c-1 1-1 1-1 3M12 17v1"/>',arrow:'<path d="M4 12h16m-6-6 6 6-6 6"/>',building:'<path d="M3 22V6l9-4 9 4v16M8 22v-6h8v6M7 8h2m6 0h2M7 12h2m6 0h2"/>'};
export const icon=name=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name]||icons.file}</svg>`;
export async function api(path,{method='GET',body,form}={}){
  const headers={'X-Requested-With':'college-portal'};
  if(body!==undefined)headers['Content-Type']='application/json';
  if(state.csrf)headers['X-CSRF-Token']=state.csrf;
  let response;
  try{response=await fetch('/api'+path,{method,headers,credentials:'same-origin',body:form||(body===undefined?undefined:JSON.stringify(body))});}
  catch{throw new Error('Cannot reach the server. Check your connection and make sure npm start is running.');}
  const data=await response.json().catch(()=>({message:'The server returned an unexpected response.'}));
  if(!response.ok){const error=new Error(data.message||'The request failed.');error.status=response.status;throw error;}
  return data;
}
export function toast(message,error=false){const node=document.createElement('div');node.className='toast'+(error?' error':'');node.textContent=message;$('#toasts').append(node);setTimeout(()=>node.remove(),6500);}
export const dashboard=role=>`/${role}-dashboard.html`;
export const loginPage=role=>`/${role||'student'}-login.html`;
export const initials=name=>String(name||'').split(/\s+/).slice(0,2).map(x=>x[0]).join('').toUpperCase();
export const avatar=(user,large=false)=>user.has_photo?`<img class="avatar${large?' large':''}" src="/api/profile/photo" alt="Your profile photo">`:`<span class="avatar${large?' large':''}" aria-label="Profile initials">${esc(initials(user.name))}</span>`;
export const labels={PENDING:'Awaiting Class Advisor',ADVISOR_APPROVED:'Awaiting HOD',ADVISOR_REJECTED:'Class Advisor rejected',APPROVED:'Approved',REJECTED:'HOD rejected'};
export const badge=status=>`<span class="badge ${Object.hasOwn(labels,status)?status:''}">${esc(labels[status]||status)}</span>`;
export const isFinal=status=>['APPROVED','REJECTED','ADVISOR_REJECTED'].includes(status);
export function date(value,time=false){if(!value)return'—';const parsed=new Date(value.length===10?value+'T00:00:00Z':value);return parsed.toLocaleString('en-IN',{timeZone:value.length===10?'UTC':(state.config?.college.timezone||'Asia/Kolkata'),day:'2-digit',month:'short',year:'numeric',...(time?{hour:'2-digit',minute:'2-digit'}:{})});}
export const leaveCode=id=>`CL-${String(id).padStart(6,'0')}`;
export function passwordField(name='password',label='Password',confirm=false){return `<div class="field"><label for="${name}">${label}</label><div class="password-wrap"><input type="password" id="${name}" name="${name}" required ${confirm?'autocomplete="new-password" minlength="10" maxlength="72"':'autocomplete="current-password" maxlength="72"'}><button type="button" class="password-toggle" data-target="${name}" aria-label="Show ${label.toLowerCase()}" aria-pressed="false">Show</button></div>${name==='new_password'?'<span class="password-strength" id="strength">10+ characters, uppercase, lowercase, number and symbol.</span>':''}</div>`;}
export const errorBox=()=>'<div class="error-box hidden" data-error role="alert"></div>';
export function bindForm(form,action){form.addEventListener('submit',async event=>{
  event.preventDefault();const buttons=$$('button[type=submit]',form),error=$('[data-error]',form);buttons.forEach(b=>{b.disabled=true;b.dataset.label=b.textContent;b.textContent='Please wait…';});
  if(error){error.textContent='';error.classList.add('hidden');}
  try{await action(Object.fromEntries(new FormData(form)),form);}
  catch(err){if(error){error.textContent=err.message;error.classList.remove('hidden');error.scrollIntoView({block:'nearest'});}else toast(err.message,true);}
  finally{buttons.forEach(b=>{b.disabled=false;b.textContent=b.dataset.label;});}
});}
export function enhance(root=document){
  $$('.password-toggle',root).forEach(button=>button.addEventListener('click',()=>{const input=$('#'+button.dataset.target,root);const show=input.type==='password';input.type=show?'text':'password';button.textContent=show?'Hide':'Show';button.setAttribute('aria-pressed',String(show));button.setAttribute('aria-label',`${show?'Hide':'Show'} password`);}));
  const password=$('#new_password',root),strength=$('#strength',root);
  if(password&&strength)password.addEventListener('input',()=>{const value=password.value;const count=[value.length>=10,/[A-Z]/.test(value),/[a-z]/.test(value),/\d/.test(value),/[^a-zA-Z0-9]/.test(value)].filter(Boolean).length;
    strength.textContent=count===5?'Strong: all password requirements met.':'Use 10+ characters with uppercase, lowercase, number and symbol.';});
}
export function dialog(title,body){const node=$('#dialog');$('#dialog-title').textContent=title;$('#dialog-body').innerHTML=body;enhance(node);if(!node.open)node.showModal();return node;}
export const empty=(title,message)=>`<div class="empty"><div class="round">${icon('file')}</div><h3>${esc(title)}</h3><p>${esc(message)}</p></div>`;
export const loader=()=>'<div class="loading" role="status"><div class="spinner"></div><div>Loading your portal…</div></div>';
export function heading(title,subtitle,actions=''){return `<div class="page-heading"><div><h1>${esc(title)}</h1><p>${esc(subtitle)}</p></div>${actions?`<div class="actions">${actions}</div>`:''}</div>`;}
export function pager(data,onPage,root=document){const container=$('[data-pagination]',root);if(!container)return;const pages=Math.max(1,Math.ceil(data.total/data.limit));container.innerHTML=`<span>${data.total} record${data.total===1?'':'s'} · Page ${data.page} of ${pages}</span><div class="actions"><button class="btn secondary small" data-prev ${data.page<=1?'disabled':''}>Previous</button><button class="btn secondary small" data-next ${data.page>=pages?'disabled':''}>Next</button></div>`;
  $('[data-prev]',container).onclick=()=>onPage(data.page-1);$('[data-next]',container).onclick=()=>onPage(data.page+1);}
