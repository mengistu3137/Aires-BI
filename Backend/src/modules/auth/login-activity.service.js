import prisma from "../../config/db.js";

const RULES = [
  { test: /\/auth\/activity$/, skip: true },
  { test: /\/auth\/(logout|login$|me$|login-audit)/, skip: true },
  { test: /\/location-permission$/, skip: true },
  { test: /\/reports\/intelligence$/, methods: { POST: ["EXPORT", "Exported the competitor price report"], GET: ["EXPORT", "Prepared the competitor report"] } },
  { test: /\/reports\/(pdf|excel|ai-docx)/, methods: { GET: ["EXPORT", "Exported a report"] } },
  { test: /\/price-analysis\/export/, methods: { GET: ["EXPORT", "Exported the price analysis"] } },
  { test: /\/queens-prices/, methods: { POST: ["CHANGE", "Added a Queens price"], PATCH: ["CHANGE", "Updated a Queens price"], PUT: ["CHANGE", "Updated a Queens price"], DELETE: ["CHANGE", "Removed a Queens price"] } },
  { test: /\/products/, methods: { POST: ["CHANGE", "Added a product"], PATCH: ["CHANGE", "Edited a product"], PUT: ["CHANGE", "Edited a product"], DELETE: ["CHANGE", "Deleted a product"] } },
  { test: /\/users/, methods: { POST: ["CHANGE", "Created a user"], PATCH: ["CHANGE", "Updated a user"], PUT: ["CHANGE", "Updated a user"], DELETE: ["CHANGE", "Removed a user"] } },
  { test: /\/observations/, methods: { POST: ["CHANGE", "Saved an observation"], PATCH: ["CHANGE", "Updated an observation"] } },
  { test: /\/audits/, methods: { POST: ["CHANGE", "Updated an audit visit"], PATCH: ["CHANGE", "Updated an audit visit"] } },
  { test: /\/assignments|\/dispatch/, methods: { POST: ["CHANGE", "Dispatched a survey"], PATCH: ["CHANGE", "Updated an assignment"], PUT: ["CHANGE", "Updated an assignment"], DELETE: ["CHANGE", "Removed an assignment"] } },
  { test: /\/stores/, methods: { POST: ["CHANGE", "Added a store"], PATCH: ["CHANGE", "Edited a store"], DELETE: ["CHANGE", "Removed a store"] } },
  { test: /\/alerts/, methods: { POST: ["CHANGE", "Updated an alert"], PATCH: ["CHANGE", "Updated an alert"] } },
  { test: /\/survey-periods|\/surveys\/periods/, methods: { POST: ["CHANGE", "Created a survey period"], PATCH: ["CHANGE", "Updated a survey period"], PUT: ["CHANGE", "Updated a survey period"], DELETE: ["CHANGE", "Removed a survey period"] } },
  { test: /\/price-analysis\/(calculate|recalculate)/, methods: { POST: ["CHANGE", "Recalculated the price analysis"] } },
  { test: /\/price-analysis\/apply-recommendation/, methods: { POST: ["CHANGE", "Applied a recommended price"] } },
  { test: /\/price-analysis\/request-recalculation/, methods: { POST: ["CHANGE", "Requested a price recalculation"] } },
  { test: /\/impersonate/, methods: { POST: ["CHANGE", "Signed in as another user"] } },
  { test: /\/restore-super-admin/, methods: { POST: ["CHANGE", "Returned to Super Admin"] } },
  { test: /\/auth\/change-password/, methods: { POST: ["CHANGE", "Changed their password"] } },
];

const VERB = { POST: "Saved", PATCH: "Updated", PUT: "Updated", DELETE: "Removed" };

export const describeRequest = (req) => {
  const path = (req.originalUrl || "").split("?")[0];
  const method = req.method;
  for (const rule of RULES) {
    if (!rule.test.test(path)) continue;
    if (rule.skip) return null;
    const match = rule.methods?.[method];
    if (match) return { kind: match[0], action: match[1], path };
    return null;
  }
  if (!VERB[method]) return null;
  const segment = path.split("/").filter(Boolean)[2] || "a record";
  return { kind: "CHANGE", action: `${VERB[method]} ${segment.replace(/-/g, " ")}`, path };
};

export const recordActivity = async ({ sessionId, userId, kind, action, path }) => {
  if (!sessionId || !userId || !action) return;
  await prisma.loginActivity.create({
    data: { sessionId, userId, kind, action, path: path || null },
  });
};

export const recordPageView = async ({ sessionId, userId, action, path }) => {
  if (!sessionId || !userId || !action) return;
  const last = await prisma.loginActivity.findFirst({
    where: { sessionId },
    orderBy: { createdAt: "desc" },
  });
  if (last?.kind === "PAGE" && last.path === path) return;
  await recordActivity({ sessionId, userId, kind: "PAGE", action, path });
};

export const watchRequestActivity = (req, res) => {
  const sessionId = req.user?.sessionId;
  const userId = req.user?.id;
  if (!sessionId || !userId) return;
  res.on("finish", () => {
    if (res.statusCode >= 400) return;
    const described = describeRequest(req);
    if (!described) return;
    recordActivity({ sessionId, userId, ...described }).catch(() => {});
  });
};

export const listSessionActivity = async (sessionId) => {
  const session = await prisma.loginSession.findUnique({
    where: { id: sessionId },
    include: {
      user: { select: { id: true, name: true, email: true, role: true } },
      activities: { orderBy: { createdAt: "asc" } },
    },
  });
  if (!session) return null;
  return {
    id: session.id,
    name: session.user?.name || "Unknown",
    email: session.user?.email || null,
    role: session.user?.role || null,
    loginAt: session.loginAt,
    logoutAt: session.logoutAt,
    stillSignedIn: !session.logoutAt,
    osName: session.osName,
    osVersion: session.osVersion,
    browserName: session.browserName,
    activities: session.activities.map((item) => ({
      id: item.id,
      kind: item.kind,
      action: item.action,
      path: item.path,
      createdAt: item.createdAt,
    })),
  };
};
