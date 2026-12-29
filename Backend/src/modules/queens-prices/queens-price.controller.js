import multer from "multer";
import ApiError from "../../utils/api-error.js";
import { queensPriceService } from "./queens-price.service.js";
import { applyBenchmarkImport, previewBenchmarkImport } from "./queens-price-import.service.js";

export const createQueensPrice = async (req, res, next) => {
  try {
    const priceRecord = await queensPriceService.createQueensPrice(req.body);
    res.status(201).json({
      status: "success",
      message: "Queens benchmark price created successfully",
      data: priceRecord,
    });
  } catch (error) {
    next(error);
  }
};

export const getQueensPriceById = async (req, res, next) => {
  try {
    const priceRecord = await queensPriceService.getQueensPriceById(
      req.params.id,
    );
    res.status(200).json({
      status: "success",
      data: priceRecord,
    });
  } catch (error) {
    next(error);
  }
};

export const listQueensPrices = async (req, res, next) => {
  try {
    const result = await queensPriceService.listQueensPrices(req.query);
    res.status(200).json({
      status: "success",
      data: result.data,
      meta: result.meta,
    });
  } catch (error) {
    next(error);
  }
};

export const getCurrentQueensPrice = async (req, res, next) => {
  try {
    const priceRecord = await queensPriceService.getCurrentQueensPrice(
      req.params.productId,
    );

    if (!priceRecord) {
      return res.status(404).json({
        status: "fail",
        message: `No active benchmark price found for product [${req.params.productId}]`,
      });
    }

    res.status(200).json({
      status: "success",
      data: priceRecord,
    });
  } catch (error) {
    next(error);
  }
};

export const getQueensPriceAtDate = async (req, res, next) => {
  try {
    const priceRecord = await queensPriceService.getQueensPriceAtDate(
      req.params.productId,
      req.query.date,
    );

    if (!priceRecord) {
      return res.status(404).json({
        status: "fail",
        message: `No benchmark price was effective for product [${req.params.productId}] on date [${req.query.date}]`,
      });
    }

    res.status(200).json({
      status: "success",
      data: priceRecord,
    });
  } catch (error) {
    next(error);
  }
};

export const getProductQueensPriceHistory = async (req, res, next) => {
  try {
    const result = await queensPriceService.getProductQueensPriceHistory(
      req.params.productId,
      req.query,
    );

    res.status(200).json({
      status: "success",
      data: result.data,
      meta: result.meta,
    });
  } catch (error) {
    next(error);
  }
};

export const updateQueensPrice = async (req, res, next) => {
  try {
    const updated = await queensPriceService.updateQueensPrice(
      req.params.id,
      req.body,
    );
    res.status(200).json({
      status: "success",
      message: "Queens benchmark price updated successfully",
      data: updated,
    });
  } catch (error) {
    next(error);
  }
};

export const deleteQueensPrice = async (req, res, next) => {
  try {
    const result = await queensPriceService.deleteQueensPrice(req.params.id);
    res.status(200).json({
      status: "success",
      message: result.message,
    });
  } catch (error) {
    next(error);
  }
};

const uploadSpreadsheet = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
}).single("file");

/** Accepts the spreadsheet upload and normalizes the form fields that come with it. */
export const receiveImportFile = (req, res, next) => {
  uploadSpreadsheet(req, res, (error) => {
    if (error) return next(new ApiError(400, error.message || "The file could not be uploaded."));
    if (!req.file) return next(new ApiError(400, "Attach an Excel file (.xlsx)."));
    if (!/\.xlsx$/i.test(req.file.originalname || "")) {
      return next(new ApiError(400, "Upload the price list as an Excel file (.xlsx)."));
    }
    const text = (value) => (typeof value === "string" ? value.trim() : "");
    req.importInput = {
      buffer: req.file.buffer,
      effectiveFrom: text(req.body.effectiveFrom),
      effectiveTo: text(req.body.effectiveTo) || null,
      source: text(req.body.source).slice(0, 255),
      notes: text(req.body.notes).slice(0, 1000),
      frequency: text(req.body.frequency).toUpperCase(),
    };
    if (!["DAILY", "WEEKLY", "MONTHLY", "BI_YEARLY"].includes(req.importInput.frequency)) {
      return next(new ApiError(400, "Choose the track: Daily Fresh, Weekly Ultra, Monthly Sensitive, or Bi-Yearly."));
    }
    if (!req.importInput.effectiveFrom || Number.isNaN(new Date(req.importInput.effectiveFrom).getTime())) {
      return next(new ApiError(400, "Choose a valid Effective from date."));
    }
    if (
      req.importInput.effectiveTo &&
      !(new Date(req.importInput.effectiveTo) > new Date(req.importInput.effectiveFrom))
    ) {
      return next(new ApiError(400, "Effective to must be after Effective from."));
    }
    next();
  });
};

export const previewQueensPriceImport = async (req, res, next) => {
  try {
    const data = await previewBenchmarkImport(req.importInput);
    res.status(200).json({ status: "success", data });
  } catch (error) {
    next(error);
  }
};

export const applyQueensPriceImport = async (req, res, next) => {
  try {
    const data = await applyBenchmarkImport(req.importInput);
    res.status(200).json({
      status: "success",
      message: `${data.summary.saved} benchmark price${data.summary.saved === 1 ? "" : "s"} saved`,
      data,
    });
  } catch (error) {
    next(error);
  }
};

export const queensPriceController = {
  createQueensPrice,
  getQueensPriceById,
  listQueensPrices,
  getCurrentQueensPrice,
  getQueensPriceAtDate,
  getProductQueensPriceHistory,
  updateQueensPrice,
  deleteQueensPrice,
  receiveImportFile,
  previewQueensPriceImport,
  applyQueensPriceImport,
};
