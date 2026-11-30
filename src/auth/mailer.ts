import nodemailer, { type Transporter } from "nodemailer";
import { isDevelopment } from "./auth.config.js";

export interface Mailer {
  sendPasswordResetOtp(input: {
    to: string;
    name: string;
    otp: string;
    ttlMinutes: number;
  }): Promise<void>;
}

let transporter: Transporter | null | undefined;

function getTransporter(): Transporter | null {
  if (transporter !== undefined) return transporter;

  const host = process.env.SMTP_HOST;
  transporter = host
    ? nodemailer.createTransport({
        host,
        port: Number(process.env.SMTP_PORT || 587),
        secure: process.env.SMTP_SECURE === "true",
        auth: process.env.SMTP_USER
          ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
          : undefined,
      })
    : null;

  return transporter;
}

/** Sends the OTP by SMTP. Without SMTP settings nothing is sent (the OTP is never logged here). */
export const smtpMailer: Mailer = {
  async sendPasswordResetOtp({ to, name, otp, ttlMinutes }) {
    const transport = getTransporter();

    if (!transport) {
      const note = "SMTP_HOST is not configured; password reset email was not sent.";
      if (isDevelopment()) console.warn(`[mail] ${note}`);
      else console.error(`[mail] ${note}`);
      return;
    }

    await transport.sendMail({
      from: process.env.MAIL_FROM || "AI Customer Support <no-reply@localhost>",
      to,
      subject: "Your password reset code",
      text:
        `Hi ${name},\n\n` +
        `Your password reset code is ${otp}. It expires in ${ttlMinutes} minutes.\n\n` +
        `If you did not request this, you can ignore this email.`,
    });
  },
};
