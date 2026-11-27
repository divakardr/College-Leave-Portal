import fs from 'node:fs/promises';
import { randomBytes } from 'node:crypto';
try{await fs.access('.env');}catch{await fs.copyFile('.env.example','.env');}
let env=await fs.readFile('.env','utf8');
let generated=0;
for(const key of ['JWT_SECRET','OTP_SECRET','DATA_ENCRYPTION_KEY']){
  const expression=new RegExp(`^${key}=(.*)$`,'m');
  const existing=env.match(expression)?.[1]?.trim();
  if(!existing || existing==='GENERATE_WITH_NPM_RUN_SETUP'){
    const line=`${key}=${randomBytes(32).toString('hex')}`;
    env=expression.test(env)?env.replace(expression,line):env+'\n'+line+'\n';generated++;
  }
}
await fs.writeFile('.env',env,{mode:0o600});
console.log(`.env is ready (${generated} new secrets generated). Existing settings were kept.`);
console.log('Next: open .env, check DB_HOST/DB_PORT/DB_USER/DB_PASSWORD, start MySQL, then run npm run db:setup.');
