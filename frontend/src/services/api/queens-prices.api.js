import { apiClient } from "../client.js";

/**
 * List Queens prices across products with filters and pagination
 */
export const listQueensPricesRequest = async (params = {}) => {
  const response = await apiClient.get("/queens-prices", { params });
  return response.data;
};

/**
 * Get a single Queens price by ID
 */
export const getQueensPriceByIdRequest = async (id) => {
  const response = await apiClient.get(`/queens-prices/${id}`);
  return response.data;
};

/**
 * Get current (active) Queens price for a product
 * Returns null if no active price exists (404 handled gracefully)
 */
export const getCurrentQueensPriceRequest = async (productId) => {
  try {
    const response = await apiClient.get(`/products/${productId}/queens-prices/current`);
    return response.data;
  } catch (error) {
    if (error?.response?.status === 404) {
      return { data: null };
    }
    throw error;
  }
};

/**
 * Get Queens price effective at a specific date
 */
export const getQueensPriceAtDateRequest = async ({ productId, date }) => {
  const response = await apiClient.get(`/products/${productId}/queens-prices/at`, {
    params: { date },
  });
  return response.data;
};

/**
 * Get full history for a product
 */
export const getProductQueensPriceHistoryRequest = async ({ productId, params = {} }) => {
  const response = await apiClient.get(`/products/${productId}/queens-prices`, { params });
  return response.data;
};

/**
 * Create a new Queens price
 */
export const createQueensPriceRequest = async (payload) => {
  const response = await apiClient.post("/queens-prices", payload);
  return response.data;
};

/**
 * Update a Queens price
 */
export const updateQueensPriceRequest = async ({ id, payload }) => {
  const response = await apiClient.patch(`/queens-prices/${id}`, payload);
  return response.data;
};

/**
 * Delete a Queens price (ADMIN only, scheduled records only)
 */
export const deleteQueensPriceRequest = async (id) => {
  const response = await apiClient.delete(`/queens-prices/${id}`);
  return response.data;
};

const importForm = ({ file, frequency, effectiveFrom, effectiveTo, source, notes }) => {
  const form = new FormData();
  form.append("file", file);
  form.append("frequency", frequency);
  form.append("effectiveFrom", effectiveFrom);
  if (effectiveTo) form.append("effectiveTo", effectiveTo);
  form.append("source", source || "");
  form.append("notes", notes || "");
  return form;
};

// Let the browser set the multipart boundary instead of the default JSON content type.
const multipart = { headers: { "Content-Type": undefined }, timeout: 120 * 1000 };

/** Match the item codes in an Excel price list against products without saving. */
export const previewQueensPriceImportRequest = async (payload) => {
  const response = await apiClient.post("/queens-prices/import/preview", importForm(payload), multipart);
  return response.data?.data;
};

/** Save benchmark prices for every matched item in the Excel price list. */
export const applyQueensPriceImportRequest = async (payload) => {
  const response = await apiClient.post("/queens-prices/import", importForm(payload), multipart);
  return response.data;
};
