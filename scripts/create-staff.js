import readline from 'node:readline/promises';
import { Writable } from 'node:stream';
import bcrypt from 'bcryptjs';
import { pool } from '../src/db.js';
import * as v from '../src/validation.js';
let muted=false;
const output=new Writable({write(chunk,encoding,callback){if(!muted)process.stdout.write(chunk,encoding);callback();}});
const input=readline.createInterface({input:process.stdin,output,terminal:process.stdin.isTTY});
const ask=async(question,hidden=false)=>{
  process.stdout.write(question);muted=hidden&&Boolean(process.stdin.isTTY);
  const answer=await input.question('');muted=false;if(hidden)process.stdout.write('\n');return answer;
};
try{
  const role=v.role(process.argv[2]);
  if(role==='advisor')throw new Error('HODs must create class advisors from their dashboard.');
  if(role==='student')throw new Error('Students must register through the portal.');
  if(role==='admin'){
    const [[existing]]=await pool.execute("SELECT id FROM users WHERE role='admin'");
    if(existing)throw new Error('The main administrator already exists. Use Forgot password on the Admin login page.');
  }
  console.log(`Create ${role==='admin'?'the main administrator':'a department HOD'}. There are no default passwords.`);
  const name=v.text(await ask('Full name: '),'Name',2,100);
  const username=v.username(await ask('Username: '));
  const email=v.email(await ask('Real email address (for login/reset OTP): '));
  let department=null;
  if(role==='hod'){
    const [departments]=await pool.execute('SELECT code,name FROM departments ORDER BY code');
    for(const dept of departments)console.log(`${dept.code}: ${dept.name}`);
    department=(await ask('Department code: ')).trim().toUpperCase();
    if(!departments.some(d=>d.code===department))throw new Error('Invalid department.');
  }
  console.log('Password: at least 10 characters, uppercase, lowercase, number and symbol.');
  const password=await ask('Password (hidden): ',true),confirmation=await ask('Confirm password (hidden): ',true);
  v.password(password,confirmation);
  await pool.execute('INSERT INTO users(role,name,username,email,department,password_hash,is_verified) VALUES(?,?,?,?,?,?,1)',
    [role,name,username,email,department,await bcrypt.hash(password,12)]);
  console.log(`${role.toUpperCase()} account created. Log in at /${role}-login.html with ${username}.`);
}catch(error){console.error(error.code==='ER_DUP_ENTRY'?'That username, email, HOD department or administrator already exists.':error.message);process.exitCode=1;}
finally{input.close();await pool.end();}
