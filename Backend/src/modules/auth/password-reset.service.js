import crypto from "crypto";
import prisma from "../../config/db.js";
import { CLIENT_URL } from "../../config/env.js";
import { isMailConfigured, sendMail } from "../../config/mailer.js";
import ApiError from "../../utils/api-error.js";
import { hashPassword } from "./auth.helpers.js";
import { buildPasswordResetEmail } from "./password-reset.email.js";

const RESET_TTL_MINUTES = 30;
const RESEND_COOLDOWN_MS = 60 * 1000;
const MAX_REQUESTS_PER_HOUR = 5;

const INVALID_LINK = "This password reset link is invalid or has expired. Please request a new one.";

const hashToken = (token) => crypto.createHash("sha256").update(token).digest("hex");

const appUrl = (path) => `${CLIENT_URL.replace(/\/+$/, "")}${path}`;

export const requestPasswordReset = async ({ email }) => {
  if (!isMailConfigured()) {
    console.error("[password-reset] Email delivery is not configured. Set SMTP_PASSWORD in Backend/.env.");
    throw new ApiError(
      503,
      process.env.NODE_ENV === "development"
        ? "Email delivery is not set up. Add SMTP_PASSWORD to Backend/.env and restart the backend."
        : "Password reset by email is not available right now. Contact an administrator.",
    );
  }

  const user = await prisma.user.findUnique({
    where: { email: email.trim().toLowerCase() },
  });
  if (!user || !user.active || !user.email) return;

  const now = new Date();
  const recent = await prisma.passwordResetToken.findMany({
    where: { userId: user.id, createdAt: { gte: new Date(now.getTime() - 60 * 60 * 1000) } },
    orderBy: { createdAt: "desc" },
    select: { createdAt: true },
  });
  if (recent.length >= MAX_REQUESTS_PER_HOUR) return;
  if (recent[0] && now.getTime() - recent[0].createdAt.getTime() < RESEND_COOLDOWN_MS) return;

  const token = crypto.randomBytes(32).toString("hex");
  const [, , created] = await prisma.$transaction([
    prisma.passwordResetToken.deleteMany({
      where: { userId: user.id, createdAt: { lt: new Date(now.getTime() - 24 * 60 * 60 * 1000) } },
    }),
    prisma.passwordResetToken.updateMany({
      where: { userId: user.id, usedAt: null },
      data: { usedAt: now },
    }),
    prisma.passwordResetToken.create({
      data: {
        userId: user.id,
        tokenHash: hashToken(token),
        expiresAt: new Date(now.getTime() + RESET_TTL_MINUTES * 60 * 1000),
      },
    }),
  ]);

  const message = buildPasswordResetEmail({
    name: user.name,
    email: user.email,
    resetUrl: appUrl(`/reset-password?token=${token}`),
    loginUrl: appUrl("/login"),
    expiresInMinutes: RESET_TTL_MINUTES,
  });

  try {
    await sendMail({ to: user.email, ...message });
  } catch (error) {
    console.error("[password-reset] Email delivery failed:", error.message);
    await prisma.passwordResetToken.deleteMany({ where: { id: created.id } }).catch(() => {});
    throw new ApiError(502, "The reset email could not be sent. Please try again or contact an administrator.");
  }
};

const findValidToken = async (token) => {
  const record = await prisma.passwordResetToken.findUnique({
    where: { tokenHash: hashToken(token) },
    include: { user: { select: { id: true, active: true } } },
  });
  if (!record || record.usedAt || record.expiresAt <= new Date() || !record.user?.active) {
    throw new ApiError(400, INVALID_LINK);
  }
  return record;
};

export const verifyPasswordResetToken = async ({ token }) => {
  await findValidToken(token);
  return { valid: true };
};

export const resetPassword = async ({ token, newPassword }) => {
  const record = await findValidToken(token);
  const passwordHash = await hashPassword(newPassword);
  const now = new Date();

  await prisma.$transaction(async (tx) => {
    const claimed = await tx.passwordResetToken.updateMany({
      where: { id: record.id, usedAt: null, expiresAt: { gt: now } },
      data: { usedAt: now },
    });
    if (claimed.count !== 1) throw new ApiError(400, INVALID_LINK);

    await tx.user.update({
      where: { id: record.userId },
      data: { passwordHash, mustChangePassword: false, passwordResetAt: now },
    });

    await tx.passwordResetToken.updateMany({
      where: { userId: record.userId, usedAt: null },
      data: { usedAt: now },
    });

    const openSessions = await tx.loginSession.findMany({
      where: { userId: record.userId, logoutAt: null },
      select: { id: true, loginAt: true },
    });
    for (const session of openSessions) {
      await tx.loginSession.update({
        where: { id: session.id },
        data: {
          logoutAt: now,
          durationSeconds: Math.max(0, Math.round((now.getTime() - session.loginAt.getTime()) / 1000)),
        },
      });
    }
  });

  return { success: true };
};
