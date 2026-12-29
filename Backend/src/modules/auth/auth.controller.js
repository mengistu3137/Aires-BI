import { authService } from "./auth.service.js";
import * as passwordResetService from "./password-reset.service.js";
import { describeClient } from "./client-info.js";
import { listSessionActivity, recordPageView } from "./login-activity.service.js";
import ApiError from "../../utils/api-error.js";

export const login = async (req, res, next) => {
  try {
    const client = await describeClient(req);
    const data = await authService.login(req.body, client);
    res.status(200).json({
      status: "success",
      message: "Login successful",
      data,
    });
  } catch (error) {
    next(error);
  }
};

export const logout = async (req, res, next) => {
  try {
    await authService.logout(req.user.id, req.user.sessionId);
    res.status(200).json({
      status: "success",
      message: "Logout successful. Session cleared.",
    });
  } catch (error) {
    next(error);
  }
};

export const getMe = async (req, res, next) => {
  try {
    const user = await authService.getMe(req.user.id);
    res.status(200).json({
      status: "success",
      data: { user },
    });
  } catch (error) {
    next(error);
  }
};

export const changePassword = async (req, res, next) => {
  try {
    const user = await authService.changePassword(req.user.id, req.body);
    res.status(200).json({
      status: "success",
      message: "Password updated",
      data: { user },
    });
  } catch (error) {
    next(error);
  }
};

export const forgotPassword = async (req, res, next) => {
  try {
    await passwordResetService.requestPasswordReset(req.body);
    res.status(200).json({
      status: "success",
      message: "If an account uses that email, password reset instructions have been sent.",
    });
  } catch (error) {
    next(error);
  }
};

export const verifyResetToken = async (req, res, next) => {
  try {
    const data = await passwordResetService.verifyPasswordResetToken(req.body);
    res.status(200).json({ status: "success", data });
  } catch (error) {
    next(error);
  }
};

export const resetPassword = async (req, res, next) => {
  try {
    await passwordResetService.resetPassword(req.body);
    res.status(200).json({
      status: "success",
      message: "Your password has been reset. Sign in with your new password.",
    });
  } catch (error) {
    next(error);
  }
};

export const listLoginAudit = async (req, res, next) => {
  try {
    const data = await authService.listLoginAudit(req.query);
    res.status(200).json({
      status: "success",
      data,
    });
  } catch (error) {
    next(error);
  }
};

export const recordPageActivity = async (req, res, next) => {
  try {
    const action = String(req.body?.action || "").trim().slice(0, 160);
    const path = String(req.body?.path || "").trim().slice(0, 200);
    if (!action) {
      return next(new ApiError(400, "Say which page was opened."));
    }
    await recordPageView({
      sessionId: req.user.sessionId,
      userId: req.user.id,
      action,
      path,
    });
    res.status(201).json({ status: "success" });
  } catch (error) {
    next(error);
  }
};

export const getLoginSessionActivity = async (req, res, next) => {
  try {
    const data = await listSessionActivity(req.params.sessionId);
    if (!data) {
      return next(new ApiError(404, "That sign-in was not found."));
    }
    res.status(200).json({ status: "success", data });
  } catch (error) {
    next(error);
  }
};

export const impersonate = async (req, res, next) => {
  try {
    const client = await describeClient(req);
    const data = await authService.signInAsUser(req.params.userId, req.user, client);
    res.status(200).json({
      status: "success",
      message: `Signed in as ${data.user.name}`,
      data,
    });
  } catch (error) {
    next(error);
  }
};

export const restoreSuperAdmin = async (req, res, next) => {
  try {
    const client = await describeClient(req);
    const data = await authService.restoreSuperAdmin(req.user, client);
    res.status(200).json({
      status: "success",
      message: "Returned to Super Admin session",
      data,
    });
  } catch (error) {
    next(error);
  }
};

export const authController = {
  login,
  logout,
  getMe,
  changePassword,
  forgotPassword,
  verifyResetToken,
  resetPassword,
  listLoginAudit,
  recordPageActivity,
  getLoginSessionActivity,
  impersonate,
  restoreSuperAdmin,
};