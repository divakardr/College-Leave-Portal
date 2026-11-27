import nodemailer from 'nodemailer';
import { config } from '../config.js';
import { AppError } from '../errors.js';

const mailer = config.emailTransport === 'smtp' ? nodemailer.createTransport({
  host: process.env.EMAIL_HOST, port: Number(process.env.EMAIL_PORT || 587), secure: process.env.EMAIL_SECURE === 'true',
  requireTLS: process.env.EMAIL_SECURE !== 'true', auth: { user: process.env.EMAIL_USER, pass: process.env.EMAIL_PASSWORD },
  connectionTimeout: 10000, greetingTimeout: 10000, socketTimeout: 15000
}) : null;

export async function sendCodes({ challengeId, email, phone, emailCode, mobileCode, purpose }) {
  // Never return these codes in an HTTP response or expose a development OTP endpoint.
  // The console transport is explicit local-only delivery; production refuses it.
  try {
    if (config.emailTransport === 'console') {
      console.log(`[LOCAL OTP] id=${challengeId} purpose=${purpose} email=${email} code=${emailCode}`);
    } else {
      await mailer.sendMail({ from: process.env.EMAIL_FROM, to: email,
        subject: `${config.college.shortName}: ${purpose} verification code`,
        text: `Your ${purpose} verification code is ${emailCode}.\nIt expires in ${Math.ceil(config.otpTtl / 60)} minutes.\nDo not share this code. If you did not request it, ignore this message.\n${config.college.name}` });
    }
    if (!mobileCode) return;
    if (config.smsProvider === 'console') {
      console.log(`[LOCAL OTP] id=${challengeId} purpose=${purpose} mobile=${phone} code=${mobileCode}`);
    } else if (config.smsProvider === 'twilio') {
      const sid = process.env.SMS_ACCOUNT_SID;
      const body = new URLSearchParams({ To: phone, From: process.env.SMS_PHONE_NUMBER,
        Body: `${config.college.shortName}: your registration code is ${mobileCode}. Valid for ${Math.ceil(config.otpTtl / 60)} minutes. Do not share it.` });
      const response = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
        method: 'POST', headers: { Authorization: 'Basic ' + Buffer.from(`${sid}:${process.env.SMS_AUTH_TOKEN}`).toString('base64'),
          'Content-Type': 'application/x-www-form-urlencoded' }, body, signal: AbortSignal.timeout(15000)
      });
      if (!response.ok) throw new Error(`SMS provider rejected delivery (${response.status}).`);
    } else throw new Error('SMS is disabled.');
  } catch (error) {
    // Do not log provider response bodies, credentials, message bodies or OTPs in real delivery mode.
    console.error(`OTP delivery failed: ${error.code || error.name}`);
    throw new AppError(503, 'OTP delivery failed.');
  }
}
