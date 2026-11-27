import express from 'express';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { rateLimit } from 'express-rate-limit';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { config } from './config.js';
import { pool } from './db.js';
import { auth,login,forgotPassword } from './routes/auth.js';
import { portal } from './routes/portal.js';
import { AppError,errorHandler } from './errors.js';
import { today } from './validation.js';

export const app=express();
app.disable('x-powered-by');
if(config.trustProxy)app.set('trust proxy',config.trustProxy);
app.use((req,res,next)=>{req.requestId=randomUUID();res.setHeader('X-Request-Id',req.requestId);next();});
app.use(helmet({contentSecurityPolicy:{directives:{'default-src':["'self'"],'script-src':["'self'"],
  'style-src':["'self'"],'img-src':["'self'",'data:','blob:'],'connect-src':["'self'"],
  'upgrade-insecure-requests':config.production?[]:null}},crossOriginEmbedderPolicy:false}));
app.use(express.json({limit:'32kb'}));
app.use(cookieParser());
app.use('/api',(req,res,next)=>{
  res.setHeader('Cache-Control','no-store');
  // Same-origin deployment: no wildcard CORS and no cross-site browser writes.
  if(req.get('Origin') && req.get('Origin')!==config.origin)return next(new AppError(403,'This website origin is not allowed.'));
  if(!['GET','HEAD','OPTIONS'].includes(req.method) && req.get('X-Requested-With')!=='college-portal')return next(new AppError(403,'Invalid application request.'));
  next();
});
const testMode=process.env.NODE_ENV==='test';
const apiLimit=rateLimit({windowMs:15*60000,limit:testMode?5000:800,standardHeaders:'draft-8',legacyHeaders:false,
  message:{message:'Too many requests. Please wait a few minutes.'}});
const authLimit=rateLimit({windowMs:15*60000,limit:testMode?2000:40,standardHeaders:'draft-8',legacyHeaders:false,
  skip:req=>req.method==='GET',message:{message:'Too many authentication requests. Please wait 15 minutes.'}});
app.use('/api',apiLimit);
app.get('/api/health',async(req,res)=>{await pool.query('SELECT 1');res.json({status:'ok'});});
app.get('/api/config',async(req,res)=>{
  const [departments]=await pool.execute('SELECT code,name FROM departments ORDER BY name');
  res.json({college:config.college,departments,requireMobile:config.requireMobile,maxLeaveDays:config.maxLeaveDays,
    allowPast:config.allowPast,today:today(config.college.timezone),localOtp:config.emailTransport==='console' || (config.requireMobile && config.smsProvider==='console')});
});
app.use('/api/auth',authLimit,auth);
// Convenient role-specific aliases; the shared handlers still require OTP verification.
for(const role of ['advisor','hod','admin']){
  app.post(`/api/${role}/login`,authLimit,(req,res,next)=>{req.body.role=role;login(req,res).catch(next);});
  app.post(`/api/${role}/forgot-password`,authLimit,(req,res,next)=>{req.body.role=role;forgotPassword(req,res).catch(next);});
}
app.use('/api',portal);
app.use('/api',(req,res,next)=>next(new AppError(404,'API endpoint not found.')));
const publicPath=path.join(path.dirname(fileURLToPath(import.meta.url)),'../public');
app.use(express.static(publicPath,{index:'index.html',dotfiles:'deny',maxAge:0}));
app.use((req,res)=>res.status(404).type('html').send('<!doctype html><html lang="en"><meta charset="utf-8"><title>Page not found</title><h1>Page not found</h1><p><a href="/index.html">Return to the college portal</a></p></html>'));
app.use(errorHandler);
