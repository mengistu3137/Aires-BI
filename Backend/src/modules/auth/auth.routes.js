import { Router } from "express";
import * as authController from "./auth.controller.js";
import { validate } from "../../middlewares/validate.middleware.js";
import { loginSchema, updatePasswordSchema } from "./auth.validation.js";
import { authenticate, restrictTo } from "../../middlewares/auth.middleware.js";

const router = Router();

// POST /login
router.post("/login", validate(loginSchema), authController.login);

// POST /logout
router.post("/logout", authenticate, authController.logout);

// GET /me
router.get("/me", authenticate, authController.getMe);

// POST /change-password — required on the first sign-in with an issued password
router.post(
  "/change-password",
  authenticate,
  validate(updatePasswordSchema),
  authController.changePassword,
);

router.get(
  "/login-audit",
  authenticate,
  restrictTo("SUPER_ADMIN"),
  authController.listLoginAudit,
);

router.get(
  "/login-audit/:sessionId",
  authenticate,
  restrictTo("SUPER_ADMIN"),
  authController.getLoginSessionActivity,
);

router.post(
  "/activity",
  authenticate,
  authController.recordPageActivity,
);

// POST /impersonate/:userId — Super Admin opens a real session as that user
router.post(
    "/impersonate/:userId",
    authenticate,
    restrictTo("SUPER_ADMIN"),
    authController.impersonate
);

// POST /restore-super-admin — reopen Super Admin after sign-in-as (stashed admin token)
router.post(
    "/restore-super-admin",
    authenticate,
    restrictTo("SUPER_ADMIN"),
    authController.restoreSuperAdmin
);

export default router;