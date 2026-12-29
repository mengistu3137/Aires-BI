import ExcelJS from "exceljs";
import prisma from "../../config/db.js";
import ApiError from "../../utils/api-error.js";
import { createQueensPrice } from "./queens-price.service.js";

const HEADER_SCAN_ROWS = 15;
const MAX_ROWS = 5000;

const cellText = (cell) => {
  const value = cell?.value;
  if (value === null || value === undefined) return "";
  if (typeof value === "object") {
    if (value.result !== undefined) return String(value.result).trim();
    if (Array.isArray(value.richText)) return value.richText.map((part) => part.text).join("").trim();
    if (value.text !== undefined) return String(value.text).trim();
  }
  return String(value).trim();
};

/** Item codes are compared without spaces, case, or a trailing ".0" from numeric cells. */
export const normalizeCode = (value) =>
  String(value ?? "")
    .trim()
    .replace(/\.0+$/, "")
    .replace(/\s+/g, "")
    .toUpperCase();

const parsePrice = (text) => {
  const cleaned = String(text || "").replace(/,/g, "").replace(/[^\d.]/g, "");
  if (!cleaned) return null;
  const price = Number(cleaned);
  return Number.isFinite(price) && price > 0 ? Math.round(price * 100) / 100 : null;
};

const findColumns = (sheet) => {
  for (let rowNumber = 1; rowNumber <= Math.min(sheet.rowCount, HEADER_SCAN_ROWS); rowNumber += 1) {
    const row = sheet.getRow(rowNumber);
    let code = null;
    let name = null;
    let price = null;
    row.eachCell({ includeEmpty: false }, (cell, colNumber) => {
      const label = cellText(cell).toLowerCase();
      if (!label) return;
      if (code === null && /(item\s*code|barcode|^sku$|^code$)/.test(label)) code = colNumber;
      else if (name === null && /(article|product|item\s*name|description|^name$)/.test(label)) name = colNumber;
      else if (price === null && /price/.test(label)) price = colNumber;
    });
    if (code !== null && price !== null) return { headerRow: rowNumber, code, name, price };
  }
  return null;
};

export const parseBenchmarkWorkbook = async (buffer) => {
  const workbook = new ExcelJS.Workbook();
  try {
    await workbook.xlsx.load(buffer);
  } catch {
    throw new ApiError(400, "The file could not be read. Upload an Excel file (.xlsx).");
  }

  for (const sheet of workbook.worksheets) {
    const columns = findColumns(sheet);
    if (!columns) continue;

    const rows = [];
    for (let rowNumber = columns.headerRow + 1; rowNumber <= sheet.rowCount; rowNumber += 1) {
      const row = sheet.getRow(rowNumber);
      const itemCode = cellText(row.getCell(columns.code));
      const name = columns.name ? cellText(row.getCell(columns.name)) : "";
      const priceText = cellText(row.getCell(columns.price));
      if (!itemCode && !name && !priceText) continue;
      rows.push({ rowNumber, itemCode, name, priceText, price: parsePrice(priceText) });
      if (rows.length > MAX_ROWS) throw new ApiError(400, `The file has more than ${MAX_ROWS} rows.`);
    }
    if (rows.length) return { sheetName: sheet.name, rows };
  }

  throw new ApiError(
    400,
    'No price table was found. The sheet needs a header row with an "Item Code" column and a price column.',
  );
};

const loadProductIndex = async () => {
  const products = await prisma.product.findMany({
    select: { id: true, sku: true, barcode: true, name: true, active: true, frequency: true },
  });
  const index = new Map();
  for (const product of products) {
    for (const key of [product.id, product.sku, product.barcode]) {
      const code = normalizeCode(key);
      if (code && !index.has(code)) index.set(code, product);
    }
  }
  return index;
};

const currentPriceByProduct = async (productIds, at) => {
  if (!productIds.length) return new Map();
  const records = await prisma.queensPrice.findMany({
    where: {
      productId: { in: productIds },
      effectiveFrom: { lte: at },
      OR: [{ effectiveTo: null }, { effectiveTo: { gt: at } }],
    },
    orderBy: { effectiveFrom: "desc" },
    select: { productId: true, price: true },
  });
  const map = new Map();
  for (const record of records) {
    if (!map.has(record.productId)) map.set(record.productId, Number(record.price));
  }
  return map;
};

export const TRACK_LABELS = {
  DAILY: "Daily Fresh",
  WEEKLY: "Weekly Ultra",
  MONTHLY: "Monthly Sensitive",
  BI_YEARLY: "Bi-Yearly",
};

const buildReview = async (buffer, effectiveFrom, frequency) => {
  const { sheetName, rows } = await parseBenchmarkWorkbook(buffer);
  const index = await loadProductIndex();
  const at = effectiveFrom ? new Date(effectiveFrom) : new Date();

  const seen = new Map();
  const reviewed = rows.map((row) => {
    const code = normalizeCode(row.itemCode);
    const base = { rowNumber: row.rowNumber, itemCode: row.itemCode, fileName: row.name, price: row.price };
    if (!code) return { ...base, status: "INVALID", message: "Item code is missing." };
    if (row.price === null) return { ...base, status: "INVALID", message: `Price "${row.priceText}" is not a valid amount.` };
    if (seen.has(code)) {
      const first = seen.get(code);
      const same = first.price === row.price;
      return {
        ...base,
        status: same ? "DUPLICATE" : "INVALID",
        message: same
          ? `Repeated from row ${first.rowNumber}.`
          : `Row ${first.rowNumber} has the same item code with a different price (${first.price}).`,
      };
    }
    seen.set(code, row);

    const product = index.get(code);
    if (!product) return { ...base, status: "UNMATCHED", message: "No product has this item code." };
    if (!product.active) {
      return { ...base, status: "INACTIVE", productId: product.id, productName: product.name, message: "Product is inactive." };
    }
    if (frequency && product.frequency !== frequency) {
      return {
        ...base,
        status: "OTHER_TRACK",
        productId: product.id,
        productName: product.name,
        frequency: product.frequency,
        message: `This product is in ${TRACK_LABELS[product.frequency] || product.frequency}, not ${TRACK_LABELS[frequency]}.`,
      };
    }
    return {
      ...base,
      productId: product.id,
      productName: product.name,
      frequency: product.frequency,
      nameDiffers: Boolean(row.name) && row.name.toUpperCase().replace(/\s+/g, " ") !== product.name.toUpperCase().replace(/\s+/g, " "),
    };
  });

  const matchedIds = reviewed.filter((row) => row.productId && !row.status).map((row) => row.productId);
  const current = await currentPriceByProduct(matchedIds, at);
  for (const row of reviewed) {
    if (row.status) continue;
    const existing = current.get(row.productId);
    row.currentPrice = existing ?? null;
    if (existing !== undefined && existing === row.price) {
      row.status = "UNCHANGED";
      row.message = "The benchmark is already this price.";
    } else {
      row.status = existing === undefined ? "NEW" : "UPDATE";
    }
  }

  const count = (status) => reviewed.filter((row) => row.status === status).length;
  return {
    sheetName,
    track: frequency || null,
    trackLabel: frequency ? TRACK_LABELS[frequency] : null,
    summary: {
      total: reviewed.length,
      otherTrack: count("OTHER_TRACK"),
      newPrices: count("NEW"),
      updates: count("UPDATE"),
      unchanged: count("UNCHANGED"),
      unmatched: count("UNMATCHED"),
      duplicates: count("DUPLICATE"),
      invalid: count("INVALID"),
      inactive: count("INACTIVE"),
      nameDiffers: reviewed.filter((row) => row.nameDiffers).length,
    },
    rows: reviewed,
  };
};

export const previewBenchmarkImport = async ({ buffer, effectiveFrom, frequency }) =>
  buildReview(buffer, effectiveFrom, frequency);

export const applyBenchmarkImport = async ({ buffer, effectiveFrom, effectiveTo, source, notes, frequency }) => {
  const review = await buildReview(buffer, effectiveFrom, frequency);
  const results = { saved: 0, failed: [] };

  for (const row of review.rows) {
    if (row.status !== "NEW" && row.status !== "UPDATE") continue;
    try {
      await createQueensPrice({
        productId: row.productId,
        price: row.price,
        effectiveFrom,
        effectiveTo: effectiveTo || null,
        source: source || null,
        notes: notes || null,
      });
      results.saved += 1;
      row.status = "SAVED";
    } catch (error) {
      row.status = "FAILED";
      row.message = error.message;
      results.failed.push({ itemCode: row.itemCode, message: error.message });
    }
  }

  return { ...review, summary: { ...review.summary, saved: results.saved, failed: results.failed.length } };
};
