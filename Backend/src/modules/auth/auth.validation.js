import { z } from "zod";

export const loginSchema = z.object({
  identifier: z
    .string({ required_error: "Identifier is required" })
    .min(3, "Identifier must be at least 3 characters (phone or email)"),
  password: z
    .string({ required_error: "Password is required" })
    .min(6, "Password must be at least 6 characters"),
});

export const updatePasswordSchema = z.object({
  currentPassword: z.string().min(1, "Current password is required"),
  newPassword: z.string().min(8, "New password must be at least 8 characters"),
});

const resetToken = z.string().regex(/^[a-f0-9]{64}$/, "Invalid password reset link");

export const forgotPasswordSchema = z.object({
  email: z.string().trim().max(254).email("Enter a valid email address"),
});

export const verifyResetTokenSchema = z.object({
  token: resetToken,
});

export const resetPasswordSchema = z.object({
  token: resetToken,
  newPassword: z
    .string()
    .min(8, "New password must be at least 8 characters")
    .max(72, "New password must be at most 72 characters"),
});
