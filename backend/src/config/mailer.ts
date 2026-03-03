import * as dotenv from "dotenv";
import nodemailer from "nodemailer";

dotenv.config();

const smtpHost = process.env.SMTP_HOST;
const smtpUser = process.env.SMTP_USER;
const smtpPass = process.env.SMTP_PASS;

if (!smtpHost || !smtpUser || !smtpPass) {
  console.warn(
    "[mailer] SMTP credentials are not fully configured. Email notifications will not be sent.",
  );
}

export const mailerTransporter = nodemailer.createTransport({
  host: smtpHost,
  port: Number(process.env.SMTP_PORT || 587),
  secure: process.env.SMTP_SECURE === "true",
  auth: smtpUser && smtpPass ? { user: smtpUser, pass: smtpPass } : undefined,
});

