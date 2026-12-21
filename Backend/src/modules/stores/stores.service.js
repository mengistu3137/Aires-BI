import { randomUUID } from "node:crypto";
import prisma from "../../config/db.js";
import ApiError from "../../utils/api-error.js";

const normalizeName = (value) => String(value || "").trim().replace(/\s+/g, " ");

const findCompetitorByName = (name, client = prisma) =>
    client.competitor.findFirst({
        where: { name: { equals: normalizeName(name), mode: "insensitive" } },
    });

const competitorIdFromName = async (name, client = prisma) => {
    const base =
        normalizeName(name)
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, "-")
            .replace(/^-+|-+$/g, "") || "competitor";
    let id = base;
    while (await client.competitor.findUnique({ where: { id } })) {
        id = `${base}-${randomUUID().slice(0, 8)}`;
    }
    return id;
};

const createCompetitorFromName = async (name, type, client = prisma) => {
    const cleanName = normalizeName(name);
    return client.competitor.create({
        data: {
            id: await competitorIdFromName(cleanName, client),
            name: cleanName,
            type: ["FMCG", "FRESH", "BOTH"].includes(type) ? type : "FMCG",
            active: true,
        },
    });
};

const resolveExistingCompetitor = async (competitorId) => {
    if (!competitorId) return null;
    let competitor = await prisma.competitor.findUnique({
        where: { id: competitorId },
    });
    if (!competitor) {
        competitor = await prisma.competitor.findFirst({
            where: {
                OR: [
                    { name: { equals: competitorId, mode: "insensitive" } },
                    { name: { contains: competitorId, mode: "insensitive" } },
                ],
            },
        });
    }
    return competitor;
};

export const getAll = async (query = {}) => {
    const where = {};
    if (query.competitorId) where.competitorId = query.competitorId;
    if (query.type) where.type = query.type;

    // Supports ?active=true, ?active=false, and boolean values
    if (query.active !== undefined) {
        where.active = query.active === "true" || query.active === true;
    }

    return prisma.store.findMany({
        where,
        include: {
            competitor: { select: { id: true, name: true, type: true } },
            _count: { select: { assignments: true, audits: true } },
        },
        orderBy: { name: "asc" },
    });
};

export const getById = async (id) => {
    const store = await prisma.store.findUnique({
        where: { id },
        include: {
            competitor: true,
            _count: { select: { assignments: true, audits: true } },
        },
    });

    if (!store) {
        throw new ApiError(404, `Physical store '${id}' not found`);
    }

    return store;
};

export const create = async (payload) => {
    let competitor = null;

    if (payload.competitorName) {
        competitor = await findCompetitorByName(payload.competitorName);
        if (competitor && payload.createNewParent) {
            throw new ApiError(409, `Parent competitor business '${competitor.name}' already exists. Add a store branch under it instead.`);
        }
        if (!competitor) {
            competitor = await createCompetitorFromName(payload.competitorName, payload.type);
        }
    } else {
        competitor = await resolveExistingCompetitor(payload.competitorId);
    }

    if (!competitor) {
        throw new ApiError(404, `Competitor business '${payload.competitorId || payload.competitorName}' does not exist in database.`);
    }

    // Assign verified database UUID
    return prisma.store.create({
        data: {
            competitorId: competitor.id,
            name: payload.name.trim(),
            address: payload.address?.trim() || null,
            city: payload.city?.trim() || "Addis Ababa",
            area: payload.area?.trim() || null,
            type: payload.type || "FMCG",
            latitude: payload.latitude !== undefined && payload.latitude !== null ? Number(payload.latitude) : null,
            longitude: payload.longitude !== undefined && payload.longitude !== null ? Number(payload.longitude) : null,
            active: payload.active !== undefined ? Boolean(payload.active) : true,
        },
        include: { competitor: true },
    });
};

export const update = async (id, payload) => {
    const store = await getById(id);

    // Sanitize payload: strip relational objects to prevent Prisma unknown argument errors
    const data = {};
    if (payload.name !== undefined) data.name = payload.name.trim();
    if (payload.address !== undefined) data.address = payload.address?.trim() || null;
    if (payload.city !== undefined) data.city = payload.city?.trim() || "Addis Ababa";
    if (payload.area !== undefined) data.area = payload.area?.trim() || null;
    if (payload.type !== undefined) data.type = payload.type;
    if (payload.active !== undefined) data.active = Boolean(payload.active);
    if (payload.latitude !== undefined) data.latitude = payload.latitude !== null ? Number(payload.latitude) : null;
    if (payload.longitude !== undefined) data.longitude = payload.longitude !== null ? Number(payload.longitude) : null;

    return prisma.$transaction(async (tx) => {
        if (payload.competitorName) {
            const requestedName = normalizeName(payload.competitorName);
            const match = await findCompetitorByName(requestedName, tx);
            const current = await tx.competitor.findUnique({ where: { id: store.competitorId } });
            const selectedId = payload.competitorId || store.competitorId;

            if (match) {
                if (payload.parentAction === "rename" && match.id !== selectedId && match.id !== store.competitorId) {
                    throw new ApiError(409, `Parent competitor business '${match.name}' already exists.`);
                }
                if (
                    match.id === (payload.parentAction === "rename" ? store.competitorId : selectedId) &&
                    match.name !== requestedName &&
                    payload.parentAction !== "create"
                ) {
                    await tx.competitor.update({
                        where: { id: match.id },
                        data: { name: requestedName },
                    });
                }
                data.competitorId = payload.parentAction === "rename" ? store.competitorId : match.id;
            } else if (payload.parentAction === "create") {
                const created = await createCompetitorFromName(requestedName, payload.type || store.type, tx);
                data.competitorId = created.id;
            } else {
                const renameTarget = payload.parentAction === "rename"
                    ? current
                    : await tx.competitor.findUnique({ where: { id: selectedId } });
                const target = renameTarget || current;
                if (!target) {
                    throw new ApiError(404, "Parent competitor business was not found");
                }
                await tx.competitor.update({
                    where: { id: target.id },
                    data: { name: requestedName },
                });
                data.competitorId = target.id;
            }
        } else if (payload.competitorId) {
            let competitor = await tx.competitor.findUnique({
                where: { id: payload.competitorId },
            });
            if (!competitor) {
                competitor = await tx.competitor.findFirst({
                    where: {
                        OR: [
                            { name: { equals: payload.competitorId, mode: "insensitive" } },
                            { name: { contains: payload.competitorId, mode: "insensitive" } },
                        ],
                    },
                });
            }
            if (!competitor) {
                throw new ApiError(404, `Competitor business '${payload.competitorId}' does not exist in database.`);
            }
            data.competitorId = competitor.id;
        }

        return tx.store.update({
            where: { id },
            data,
            include: { competitor: true },
        });
    });
};

export const remove = async (id) => {
    const store = await getById(id);

    const hasAudits = (store._count?.audits || 0) > 0;
    const hasAssignments = (store._count?.assignments || 0) > 0;

    // Safety guard: Protect historical audit & assignment integrity
    if (hasAudits || hasAssignments) {
        const deactivatedStore = await prisma.store.update({
            where: { id },
            data: { active: false },
            include: { competitor: true },
        });

        return {
            deactivated: true,
            message: "Store has historical audit records. It was deactivated instead of permanently deleted to preserve audit trails.",
            store: deactivatedStore,
        };
    }

    await prisma.store.delete({ where: { id } });
    return {
        deleted: true,
        message: "Physical store location removed successfully.",
    };
};

export const storeService = {
    getAll,
    getById,
    create,
    update,
    remove,
};