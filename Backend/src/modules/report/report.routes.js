import { Router } from "express";
import { observationReportController } from "./report.controller.js";
import { authenticate, restrictTo } from "../../middlewares/auth.middleware.js";
import { validate } from "../../middlewares/validate.middleware.js";
import { observationReportQuerySchema } from "./report.validation.js";

const router = Router({ mergeParams: true });

router.use(authenticate);

// AI Executive Summary (JSON Preview)
router.get(
  "/ai-summary",
  restrictTo("ADMIN", "MANAGER"),
  validate(observationReportQuerySchema, "query"),
  observationReportController.getAiSummary
);

// AI Executive Word Document (.docx) Export
router.get(
  "/ai-docx",
  restrictTo("ADMIN", "MANAGER"),
  validate(observationReportQuerySchema, "query"),
  observationReportController.downloadAiDocxReport
);

// ========================================================
// REPORTS: /api/v1/reports/...
// Query: surveyPeriodId (required)
//        reportType (optional): FRESH_CORNER | ULTRA_SENSITIVE (omit = both)
//        storeId (optional)
// ========================================================
router.get(
  "/summary",
  restrictTo("ADMIN", "MANAGER"),
  validate(observationReportQuerySchema, "query"),
  observationReportController.getReportSummary,
);

router.get(
  "/pdf",
  restrictTo("ADMIN", "MANAGER"),
  validate(observationReportQuerySchema, "query"),
  observationReportController.downloadPdfReport,
);

// Super Admin always passes restrictTo; other roles need an explicit grant later via server privileges.
router.get(
  "/intelligence/draft",
  restrictTo("SUPER_ADMIN"),
  observationReportController.draftIntelligenceNotesHandler,
);

router.post(
  "/intelligence/preview",
  restrictTo("SUPER_ADMIN"),
  observationReportController.previewIntelligenceReport,
);

router.post(
  "/intelligence",
  restrictTo("SUPER_ADMIN"),
  observationReportController.downloadIntelligenceReport,
);

router.get(
  "/excel",
  restrictTo("ADMIN", "MANAGER"),
  validate(observationReportQuerySchema, "query"),
  observationReportController.downloadExcelReport,
);

export default router;
