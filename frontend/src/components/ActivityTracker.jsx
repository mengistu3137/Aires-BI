import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { NAVIGATION } from "@/app/config/navigation.js";
import { useAuth } from "@/hooks/useAuth.js";
import { recordPageActivityRequest } from "@/services/api/auth.api.js";

const pageLabel = (pathname) => {
  const match = NAVIGATION.filter(
    (item) => pathname === item.path || pathname.startsWith(`${item.path}/`),
  ).sort((a, b) => b.path.length - a.path.length)[0];
  return match?.label || "a page";
};

let lastSentPath = "";

export const ActivityTracker = () => {
  const location = useLocation();
  const { isAuthenticated, isImpersonating } = useAuth();

  useEffect(() => {
    if (!isAuthenticated || isImpersonating) return;
    const path = location.pathname;
    if (!path || path === "/login" || path === "/change-password") return;
    if (lastSentPath === path) return;
    lastSentPath = path;
    recordPageActivityRequest({
      action: `Opened ${pageLabel(path)}`,
      path,
    }).catch(() => {});
  }, [location.pathname, isAuthenticated, isImpersonating]);

  return null;
};
