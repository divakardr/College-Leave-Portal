import 'dotenv/config';
import nodemailer from 'nodemailer';
const e=process.env;
let mailer;
try {
 if(e.EMAIL_TRANSPORT!=='smtp')throw new Error('Set EMAIL_TRANSPORT=smtp in .env first.');
 for(const key of ['EMAIL_HOST','EMAIL_USER','EMAIL_PASSWORD','EMAIL_FROM'])if(!e[key])throw new Error(`Add ${key} to .env.`);
 mailer=nodemailer.createTransport({host:e.EMAIL_HOST,port:Number(e.EMAIL_PORT||587),secure:e.EMAIL_SECURE==='true',requireTLS:e.EMAIL_SECURE!=='true',auth:{user:e.EMAIL_USER,pass:e.EMAIL_PASSWORD},connectionTimeout:10000,greetingTimeout:10000,socketTimeout:15000});
 await mailer.verify();
 console.log('SMTP connection and sign-in succeeded. Now use portal login or registration to test real OTP delivery. Check the recipient inbox and spam folder.');
 console.log('This check did not send an email; successful authentication does not guarantee inbox delivery.');
} catch(error) {
 const code=error.code;
 console.error(code?`Email check failed: ${code}.`:error.message);
 if(code==='EAUTH')console.error('Check the Gmail address and its Google App Password, not your normal Gmail password.');
 else if(code)console.error('Check EMAIL_HOST, EMAIL_PORT, EMAIL_SECURE, internet access and firewall settings.');
 process.exitCode=1;
} finally {mailer?.close();}
