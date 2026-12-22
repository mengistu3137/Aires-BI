import { z } from "zod";

export const STORE_TYPES = ["FMCG", "FRESH", "BOTH"];

export const createStoreSchema = z.object({
    id: z.string().optional(),
    competitorId: z.string().min(1).optional(),
    competitorName: z.string().trim().min(2, "Parent competitor name must be at least 2 characters").optional(),
    createNewParent: z.boolean().optional(),
    name: z.string({ required_error: "Store name is required" }).min(2),
    address: z.string().nullable().optional(),
    city: z.string().default("Addis Ababa"),
    area: z.string().nullable().optional(),
    type: z.enum(STORE_TYPES).default("FMCG"),
    latitude: z.number().nullable().optional(),
    longitude: z.number().nullable().optional(),
    active: z.boolean().default(true),
}).refine((data) => Boolean(data.competitorId || data.competitorName), {
    message: "Choose an existing parent competitor or enter a new parent competitor name",
    path: ["competitorName"],
});

export const updateStoreSchema = z.object({
    competitorId: z.string().min(1).optional(),
    competitorName: z.string().trim().min(2, "Parent competitor name must be at least 2 characters").optional(),
    parentAction: z.enum(["rename", "create"]).optional(),
    name: z.string().min(2).optional(),
    address: z.string().nullable().optional(),
    city: z.string().optional(),
    area: z.string().nullable().optional(),
    type: z.enum(STORE_TYPES).optional(),
    latitude: z.number().nullable().optional(),
    longitude: z.number().nullable().optional(),
    active: z.boolean().optional(),
});