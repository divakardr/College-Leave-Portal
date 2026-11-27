import { app } from './app.js';
import { config } from './config.js';
import { pool } from './db.js';
let server;
try {
  const [[version]]=await pool.query('SELECT version FROM portal_version WHERE version=2');
  if(!version)throw new Error('Use the V2 database. Run npm run db:setup with a new DB_NAME.');
  await pool.query('SELECT code FROM departments LIMIT 1');
  server=app.listen(config.port,config.host,()=>{
    console.log(`College Leave Portal: ${config.origin}`);
    console.log(`Listening on ${config.host}:${config.port}. Press Ctrl+C to stop.`);
    if(config.emailTransport==='console'||(config.requireMobile&&config.smsProvider==='console'))console.log('LOCAL PRACTICE MODE: generated OTPs are printed in this terminal. Configure SMTP/SMS for real delivery.');
  });
}catch(error){
  console.error(`Startup failed (${error.code||error.name}). Check your .env database settings, start MySQL, then run npm run db:setup.`);
  await pool.end();process.exit(1);
}
server.on('error',async error=>{console.error(`Server could not start: ${error.code}. Check PORT and HOST in .env.`);await pool.end();process.exit(1);});
async function cleanup(){
  try{
    await pool.execute('DELETE FROM sessions WHERE expires_at<UTC_TIMESTAMP(3)');
    await pool.execute('DELETE FROM otp_challenges WHERE created_at<DATE_SUB(UTC_TIMESTAMP(3), INTERVAL 1 HOUR)');
  }catch(error){console.error(`Expired record cleanup failed: ${error.code||error.name}`);}
}
const timer=setInterval(cleanup,10*60000);timer.unref();await cleanup();
for(const signal of ['SIGINT','SIGTERM'])process.on(signal,()=>{clearInterval(timer);server.close(async()=>{await pool.end();process.exit(0);});});
