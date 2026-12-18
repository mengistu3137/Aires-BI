import { useMemo } from "react";
import { useAuthStore } from "@/stores/auth/auth.store.js";
import {
  logoutRequest,
  restoreSuperAdminRequest,
} from "@/services/api/auth.api.js";

export function useAuth() {
  const user = useAuthStore((state) => state.user);
  const accessToken = useAuthStore((state) => state.accessToken);
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const isInitialized = useAuthStore((state) => state.isInitialized);
  const activeAssignmentId = useAuthStore((state) => state.activeAssignmentId);
  const superAdminReturnSession = useAuthStore(
    (state) => state.superAdminReturnSession,
  );

  const setAuth = useAuthStore((state) => state.setAuth);
  const clearAuth = useAuthStore((state) => state.clearAuth);
  const setUser = useAuthStore((state) => state.setUser);
  const updateUser = useAuthStore((state) => state.updateUser);
  const setInitialized = useAuthStore((state) => state.setInitialized);
  const setActiveAssignmentId = useAuthStore((state) => state.setActiveAssignmentId);
  const switchToUserSession = useAuthStore((state) => state.switchToUserSession);
  const clearSuperAdminReturnSession = useAuthStore(
    (state) => state.clearSuperAdminReturnSession,
  );

  const logout = async () => {
    const token = useAuthStore.getState().accessToken;
    try {
      if (token) await logoutRequest(token);
    } catch {
      // Leave the app even if the sign-out record cannot be saved.
    }
    clearAuth();
  };

  const returnToSuperAdmin = async () => {
    const state = useAuthStore.getState();
    const stashed = state.superAdminReturnSession;
    if (!stashed?.token || !stashed?.user) {
      throw new Error("No Super Admin session is available to restore.");
    }

    const userToken = state.accessToken;
    try {
      if (userToken) await logoutRequest(userToken);
    } catch {
      // Continue restoring even if the signed-in-as session cannot be closed.
    }

    try {
      const res = await restoreSuperAdminRequest(stashed.token);
      const { token, user: adminUser } = res.data;
      setAuth({ user: adminUser, token });
      clearSuperAdminReturnSession();
      return adminUser;
    } catch {
      // Fallback if the API process has not picked up /restore-super-admin yet:
      // the stashed Super Admin JWT is still valid for API calls.
      setAuth({ user: stashed.user, token: stashed.token });
      clearSuperAdminReturnSession();
      return stashed.user;
    }
  };

  const role = user?.role;
  const isSuperAdmin = role === "SUPER_ADMIN";
  const isAiresAdmin = role === "ADMIN";
  const isAdmin = isSuperAdmin || isAiresAdmin;
  const isQueensAdmin = role === "MANAGER";
  const isManager = isQueensAdmin || isAdmin;
  const isAuditor = role === "FIELD_AUDITOR";

  // Only Aires Super Admin can open a full session as another user
  const canSignInAsUser = isSuperAdmin;
  const canReturnToSuperAdmin = Boolean(superAdminReturnSession?.token);

  return useMemo(
    () => ({
      user,
      accessToken,
      isAuthenticated,
      isInitialized,
      activeAssignmentId,
      role,

      // 4 Distinct Role Checks
      isSuperAdmin,
      isAiresAdmin,
      isAdmin,
      isQueensAdmin,
      isManager,
      isAuditor,

      canSignInAsUser,
      canReturnToSuperAdmin,
      superAdminReturnSession,
      switchToUserSession,
      returnToSuperAdmin,

      login: setAuth,
      logout,

      setUser,
      updateUser,
      setInitialized,
      setActiveAssignmentId,
    }),
    [
      user,
      accessToken,
      isAuthenticated,
      isInitialized,
      activeAssignmentId,
      role,
      isSuperAdmin,
      isAiresAdmin,
      isAdmin,
      isQueensAdmin,
      isManager,
      isAuditor,
      canSignInAsUser,
      canReturnToSuperAdmin,
      superAdminReturnSession,
      switchToUserSession,
      setAuth,
      setUser,
      updateUser,
      setInitialized,
      setActiveAssignmentId,
      clearAuth,
      clearSuperAdminReturnSession,
    ]
  );
}
