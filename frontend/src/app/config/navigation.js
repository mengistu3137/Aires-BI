import {
  LayoutDashboard,
  TrendingUp,
  Package,
  Store,
  ShieldCheck,
  Eye,
  Crown,
  BarChart3,
  Bell,
  Users,
  ClipboardList,
} from "lucide-react";
import { canRoleViewPage } from "@/permissions/permissions.js";

const QUEENS_STAFF = [
  "MANAGER",
  "QUEENS_MARKETING",
  "QUEENS_PURCHASING",
  "QUEENS_PRICE_CONTROLLER",
  "QUEENS_SOURCING",
];

const OFFICE = ["SUPER_ADMIN", "ADMIN", "AIRES_ANALYST", ...QUEENS_STAFF];
const WITH_FIELD = [...OFFICE, "FIELD_AUDITOR"];

export const NAVIGATION = [
  {
    id: "dashboard",
    label: "Dashboard",
    path: "/dashboard",
    icon: LayoutDashboard,
    iconSize: 18,
    roles: OFFICE,
  },
  {
    id: "progress",
    label: "Assignments & Progress",
    path: "/progress",
    icon: TrendingUp,
    iconSize: 18,
    roles: OFFICE,
  },
  {
    id: "products",
    label: "Products",
    path: "/products",
    icon: Package,
    iconSize: 18,
    roles: OFFICE,
  },
  {
    id: "stores",
    label: "Competitor Stores",
    path: "/stores",
    icon: Store,
    iconSize: 18,
    roles: OFFICE,
  },
  {
    id: "audits",
    label: "Audit Visits",
    path: "/audits",
    icon: ShieldCheck,
    iconSize: 18,
    roles: WITH_FIELD,
  },
  {
    id: "observations",
    label: "Observations",
    path: "/observations",
    icon: Eye,
    iconSize: 18,
    roles: OFFICE,
  },
  {
    id: "queens-prices",
    label: "Queens Prices",
    path: "/queens-prices",
    icon: Crown,
    iconSize: 18,
    roles: OFFICE,
  },
  {
    id: "price-analysis",
    label: "Price Analysis",
    path: "/price-analysis",
    icon: BarChart3,
    iconSize: 18,
    roles: OFFICE,
  },
  {
    id: "alerts",
    label: "Alerts",
    path: "/alerts",
    icon: Bell,
    iconSize: 18,
    roles: OFFICE,
  },
  {
    id: "users",
    label: "Manage Users",
    path: "/users",
    icon: Users,
    iconSize: 18,
    roles: ["SUPER_ADMIN", "ADMIN"],
  },
  {
    id: "login-audit",
    label: "Login History",
    path: "/login-history",
    icon: ClipboardList,
    iconSize: 18,
    roles: ["SUPER_ADMIN"],
  },
];

export const getNavigationForRole = (role) => {
  if (!role) return [];
  // Dynamically checks custom checkbox permissions saved in Privileges tab
  return NAVIGATION.filter((item) => canRoleViewPage(role, item.id));
};

export const resolveActiveNavigationId = (pathname) => {
  if (!pathname) return null;
  const exact = NAVIGATION.find((item) => item.path === pathname);
  if (exact) return exact.id;

  const prefixed = NAVIGATION.filter(
    (item) => pathname === item.path || pathname.startsWith(`${item.path}/`)
  ).sort((a, b) => b.path.length - a.path.length);

  if (prefixed.length > 0) return prefixed[0].id;
  return null;
};
