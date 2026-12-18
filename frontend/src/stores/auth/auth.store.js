import { create } from "zustand";
import { persist } from "zustand/middleware";

export const useAuthStore = create(
  persist(
    (set, get) => ({
      user: null,
      accessToken: null,
      isAuthenticated: false,
      isInitialized: false,

      // Active auditor context for field assignments
      activeAssignmentId: null,

      // Stashed Super Admin session so they can return after Sign in as User
      superAdminReturnSession: null,

      setAuth: ({ user, token }) => {
        if (!user || !token) {
          console.error("[Aires-BI AuthStore] setAuth called with invalid payload:", {
            user,
            token,
          });
          return;
        }

        set({
          user: user ?? null,
          accessToken: token ?? null,
          isAuthenticated: Boolean(user && token),
        });
      },

      /**
       * Switch into a full session as another user while keeping Super Admin
       * credentials available for a one-click return.
       */
      switchToUserSession: ({ user, token }) => {
        const state = get();
        const returnSession =
          state.superAdminReturnSession ||
          (state.user?.role === "SUPER_ADMIN" && state.accessToken
            ? { user: state.user, token: state.accessToken }
            : null);

        set({
          superAdminReturnSession: returnSession,
          user,
          accessToken: token,
          isAuthenticated: true,
          activeAssignmentId: null,
        });
      },

      clearSuperAdminReturnSession: () => set({ superAdminReturnSession: null }),

      setUser: (user) => set({ user }),
      setAccessToken: (accessToken) => set({ accessToken }),
      setActiveAssignmentId: (activeAssignmentId) => set({ activeAssignmentId }),

      updateUser: (updates) =>
        set((state) => ({
          user: state.user ? { ...state.user, ...updates } : null,
        })),

      clearAuth: () =>
        set({
          user: null,
          accessToken: null,
          isAuthenticated: false,
          activeAssignmentId: null,
          superAdminReturnSession: null,
        }),

      setInitialized: (isInitialized) => set({ isInitialized }),
    }),
    {
      name: "aires-bi-auth",
      partialize: (state) => ({
        user: state.user,
        accessToken: state.accessToken,
        isAuthenticated: state.isAuthenticated,
        activeAssignmentId: state.activeAssignmentId,
        superAdminReturnSession: state.superAdminReturnSession,
      }),
      onRehydrateStorage: () => (state) => {
        state?.setInitialized(true);
      },
    }
  )
);
