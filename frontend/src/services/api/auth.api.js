import { apiClient } from "../client.js";

export const logoutRequest = async (token) => {
  const response = await apiClient.post(
    "/auth/logout",
    {},
    token ? { headers: { Authorization: `Bearer ${token}` } } : undefined,
  );
  return response.data;
};

export const loginRequest = async (credentials) => {
  const response = await apiClient.post("/auth/login", credentials);
  return response.data;
};

export const getCurrentUserRequest = async () => {
  const response = await apiClient.get("/auth/me");
  return response.data;
};

export const getLoginAuditRequest = async ({ page = 1, limit = 20 } = {}) => {
  const response = await apiClient.get("/auth/login-audit", { params: { page, limit } });
  return response.data;
};

export const getLoginSessionActivityRequest = async (sessionId) => {
  const response = await apiClient.get(`/auth/login-audit/${sessionId}`);
  return response.data;
};

export const recordPageActivityRequest = async ({ action, path }) => {
  const response = await apiClient.post("/auth/activity", { action, path });
  return response.data;
};

export const changePasswordRequest = async ({ currentPassword, newPassword }) => {
  const response = await apiClient.post("/auth/change-password", {
    currentPassword,
    newPassword,
  });
  return response.data;
};

/**
 * Super Admin generates session token on behalf of a target user
 */
export const impersonateUserRequest = async (userId) => {
  const response = await apiClient.post(`/auth/impersonate/${userId}`);
  return response.data;
};