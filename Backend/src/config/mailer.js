import "dotenv/config";
import fs from "fs";
import nodemailer from "nodemailer";

export const MAIL_FROM = process.env.MAIL_FROM || "donotreply@airescommunications.com";
const MAIL_FROM_NAME = process.env.MAIL_FROM_NAME || "Aires BI";
const SENDMAIL_PATH = process.env.SENDMAIL_PATH || "/usr/sbin/sendmail";

const isProduction = () => process.env.NODE_ENV === "production";

const resolveTransportKind = () => {
  if (process.env.SMTP_PASSWORD) return "smtp";
  if (
    isProduction() &&
    process.env.MAIL_USE_SENDMAIL !== "false" &&
    fs.existsSync(SENDMAIL_PATH)
  ) {
    return "sendmail";
  }
  return null;
};

let cached = null;

const getTransport = () => {
  if (cached) return cached;
  const kind = resolveTransportKind();

  if (kind === "smtp") {
    const port = Number(process.env.SMTP_PORT) || 465;
    cached = {
      kind,
      transport: nodemailer.createTransport({
        host: process.env.SMTP_HOST || "mail.airescommunications.com",
        port,
        secure: process.env.SMTP_SECURE ? process.env.SMTP_SECURE === "true" : port === 465,
        auth: {
          user: process.env.SMTP_USER || MAIL_FROM,
          pass: process.env.SMTP_PASSWORD,
        },
        connectionTimeout: 15000,
        greetingTimeout: 15000,
        socketTimeout: 20000,
      }),
    };
  } else if (kind === "sendmail") {
    cached = {
      kind,
      transport: nodemailer.createTransport({ sendmail: true, newline: "unix", path: SENDMAIL_PATH }),
    };
  }

  return cached;
};

export const isMailConfigured = () => Boolean(getTransport());

export const sendMail = async ({ to, subject, text, html }) => {
  const mailer = getTransport();
  if (!mailer) throw new Error("Email delivery is not configured.");

  const message = {
    from: { name: MAIL_FROM_NAME, address: MAIL_FROM },
    to,
    subject,
    text,
    html,
    headers: { "Auto-Submitted": "auto-generated" },
  };

  const info = await mailer.transport.sendMail(message);
  if (info.rejected?.length) throw new Error(`Recipient rejected: ${info.rejected.join(", ")}`);
  return { delivered: true };
};
