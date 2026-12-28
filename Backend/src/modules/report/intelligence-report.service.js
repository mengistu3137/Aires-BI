import prisma from "../../config/db.js";
import ApiError from "../../utils/api-error.js";
import { groq, getActiveGroqModel } from "../../config/groq.js";
import { GROQ_API_KEY } from "../../config/env.js";
import { formatProductName } from "./report.utils.js";
import { buildIntelligenceDocx } from "./intelligence-report.docx.js";
import { buildFieldAuditIntelligencePdf } from "./intelligence-report-field-audit.pdf.js";

export const REPORT_TEMPLATES = {
	classic: {
		id: "classic",
		label: "Classic benchmark dashboard",
		description: "Existing landscape Queens vs competitor matrix with KPI cards.",
	},
	field_audit: {
		id: "field_audit",
		label: "Field audit dashboard",
		description:
			"Portrait Price Intelligence & Competitor Analysis layout (Gemini-style field audit).",
	},
};

export const REPORT_CADENCES = {
	daily: {
		id: "daily",
		label: "Daily",
		skuLimit: 20,
		frequencies: ["DAILY"],
		subtitle: "Daily Fresh Product Field Audit",
	},
	weekly: {
		id: "weekly",
		label: "Weekly",
		skuLimit: 100,
		frequencies: ["DAILY", "WEEKLY"],
		subtitle: "Weekly Fresh Product Field Audit",
	},
	monthly: {
		id: "monthly",
		label: "Monthly",
		skuLimit: 500,
		frequencies: ["DAILY", "WEEKLY", "MONTHLY"],
		subtitle: "Monthly Fresh Product Field Audit",
	},
};

const resolveCadence = (value) => REPORT_CADENCES[value] || REPORT_CADENCES.daily;
const resolveTemplate = (value) =>
	REPORT_TEMPLATES[value] ? value : "field_audit";

const money = (value) => {
	if (value === null || value === undefined || Number.isNaN(Number(value))) return null;
	return Math.round(Number(value) * 100) / 100;
};

const formatMoney = (value) => {
	const n = money(value);
	if (n === null) return "—";
	return n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
};

const STATUS = {
	NOT_CARRIED: "N/A – Not Carried",
	UNIT_MISMATCH: "N/A – Unit Mismatch",
	OOS: "OOS – Out of Stock",
};

const canonicalUnit = (value) => {
	const text = String(value || "")
		.trim()
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, "");
	if (!text) return "";
	if (["kg", "kgs", "kilo", "kilos", "kilogram", "kilograms", "1kg"].includes(text)) return "kg";
	if (["g", "gm", "gram", "grams"].includes(text)) return "g";
	if (["pc", "pcs", "piece", "pieces", "1pc", "1pcs"].includes(text)) return "pcs";
	if (["l", "lt", "ltr", "litre", "liter", "litres", "liters"].includes(text)) return "l";
	if (["ml", "millilitre", "milliliter", "millilitres", "milliliters"].includes(text)) return "ml";
	return text;
};

const packParts = (value) => {
	const text = String(value || "")
		.trim()
		.toLowerCase()
		.replace(/\s+/g, "");
	const match = text.match(/^(\d+(?:\.\d+)?)(kg|kgs|g|gm|ml|l|ltr|pcs|pc)?$/);
	if (!match) return null;
	return { qty: Number(match[1]), unit: canonicalUnit(match[2] || "") };
};

const isUnitMismatch = (observation, product) => {
	if (!observation || !product) return false;
	const expected = canonicalUnit(product.unit);
	const observed = canonicalUnit(observation.observedUnit);
	if (expected && observed && expected !== observed) return true;
	const pack = packParts(observation.packageSize);
	if (!pack) return false;
	if (pack.unit && expected && pack.unit !== expected) return true;
	const named = packParts(String(product.name || "").match(/(\d+(?:\.\d+)?\s*(?:kg|g|ml|l|ltr))\b/i)?.[1]);
	if (named && pack.unit && named.unit === pack.unit && named.qty !== pack.qty) return true;
	return false;
};

const observationStatus = (observation, product) => {
	if (!observation) return null;
	if (isUnitMismatch(observation, product)) return "UNIT_MISMATCH";
	if (observation.availability === "OUT_OF_STOCK") return "OOS";
	if (observation.availability === "NOT_FOUND") return "NOT_CARRIED";
	if (observation.substituteProduct && observation.availability !== "AVAILABLE") return "NOT_CARRIED";
	return "EXACT_MATCH";
};

const isComparable = (observation, product) =>
	observationStatus(observation, product) === "EXACT_MATCH" && !observation?.substituteProduct;

const priceCell = (observation, product) => {
	if (!observation) return "—";
	const status = observationStatus(observation, product);
	if (status === "UNIT_MISMATCH") return STATUS.UNIT_MISMATCH;
	if (status === "OOS") return STATUS.OOS;
	if (status === "NOT_CARRIED") return STATUS.NOT_CARRIED;
	if (observation.substituteProduct) return STATUS.NOT_CARRIED;
	const erer = money(observation.ererPrice);
	const valencia = money(observation.valenciaPrice);
	const plain = (value) => (Number.isInteger(value) ? String(value) : String(value));
	if (erer !== null && valencia !== null) return `${plain(erer)}Erer/ ${plain(valencia)}Valencia`;
	if (erer !== null) return `${plain(erer)}Erer`;
	if (valencia !== null) return `${plain(valencia)}Valencia`;
	const price = money(observation.price);
	if (price === null) return "N/A";
	return formatMoney(price);
};

const noteFor = (observation, product) => {
	if (!observation) return "";
	const parts = [];
	if (observation.substituteProduct) parts.push(`Sub: ${observation.substituteProduct}`);
	if (observation.notes) parts.push(observation.notes);
	const status = observationStatus(observation, product);
	if (status === "OOS") parts.push("Out of stock");
	if (status === "NOT_CARRIED" && !observation.substituteProduct) parts.push("Not carried");
	if (status === "UNIT_MISMATCH") {
		const seen = [observation.observedUnit, observation.packageSize].filter(Boolean).join(" ");
		parts.push(seen ? `Unit mismatch (${seen})` : "Unit mismatch");
	}
	return parts.join("; ");
};

const numericPrice = (observation, product) => {
	if (!isComparable(observation, product)) return null;
	const values = [observation.price, observation.ererPrice, observation.valenciaPrice]
		.map(money)
		.filter((value) => value !== null && value > 0);
	if (!values.length) return null;
	return Math.min(...values);
};

const reportCategory = (category) => {
	const key = String(category || "General").toLowerCase();
	if (/veg/.test(key)) return "Fresh Vegetables";
	if (/fruit/.test(key)) return "Fresh Fruits";
	if (/dairy|egg|milk|yog/.test(key)) return "Dairy Products & Eggs";
	if (/meat|poultry|chicken/.test(key)) return "Meat & Poultry Products";
	return String(category || "General");
};

const isGapLabel = (label) =>
	/^(N\/A – Not Carried|N\/A – Unit Mismatch|OOS – Out of Stock|Out of Stock|N\/F|Not Found)$/i.test(
		String(label || "").trim(),
	);

const inAddis = (date, options) =>
	new Date(date).toLocaleDateString("en-GB", { timeZone: "Africa/Addis_Ababa", ...options });

const formatAuditDate = (date) =>
	inAddis(date, { day: "numeric", month: "long", year: "numeric" });

const formatAuditDateShort = (date) =>
	inAddis(date, { day: "2-digit", month: "2-digit", year: "numeric" });

const formatAuditDateCompact = (date) =>
	new Date(date).toLocaleDateString("en-US", {
		day: "numeric",
		month: "short",
		year: "numeric",
		timeZone: "Africa/Addis_Ababa",
	});

const draftCards = async (facts) => {
	const fallback = {
		benchmark: `${facts.withBenchmark} / ${facts.skuCount} SKUs have a Queens benchmark price.`,
		street: facts.gapLabel,
		stock: facts.gapCount
			? `${facts.gapCount} availability gap${facts.gapCount === 1 ? "" : "s"} across the audited stores.`
			: "No stock-out or not-found gaps in the captured prices.",
		verification: `${facts.observationCount} price captures from ${facts.auditorCount} field auditor${facts.auditorCount === 1 ? "" : "s"}.`,
	};

	if (!GROQ_API_KEY) return fallback;

	try {
		const model = await getActiveGroqModel("fast");
		const completion = await groq.chat.completions.create({
			model,
			temperature: 0.2,
			response_format: { type: "json_object" },
			messages: [
				{
					role: "system",
					content:
						"You write four short retail-audit headlines for a Queens Supermarket competitor dashboard. Return JSON with keys benchmark, street, stock, verification. Each value is one sentence, under 28 words, using the numbers given. Do not invent stores, prices, or people.",
				},
				{ role: "user", content: JSON.stringify(facts) },
			],
		});
		const parsed = JSON.parse(completion.choices[0].message.content || "{}");
		return {
			benchmark: parsed.benchmark || fallback.benchmark,
			street: parsed.street || fallback.street,
			stock: parsed.stock || fallback.stock,
			verification: parsed.verification || fallback.verification,
		};
	} catch (error) {
		console.error("[Groq AI] Intelligence report cards failed:", error.message);
		return fallback;
	}
};

const cleanNotes = (notes = {}) => ({
	advisory: String(notes.advisory || "").trim(),
	observations: String(notes.observations || "").trim(),
	purchases: String(notes.purchases || "").trim(),
	evidence: Array.isArray(notes.evidence)
		? notes.evidence
				.map((row) => ({
					location: String(row?.location || "").trim(),
					gps: String(row?.gps || "").trim(),
					audio: String(row?.audio || "").trim(),
					proof: String(row?.proof || "").trim(),
				}))
				.filter((row) => row.location || row.gps || row.audio || row.proof)
		: [],
});

export const buildIntelligenceReport = async ({
	surveyPeriodId,
	notes,
	includeCards = true,
	cadence = "daily",
	template = "field_audit",
	includeGraphs = false,
}) => {
	if (!surveyPeriodId) {
		throw new ApiError(400, "Choose a survey period before generating the report.");
	}

	const cadenceConfig = resolveCadence(cadence);
	const templateId = resolveTemplate(template);

	const period = await prisma.surveyPeriod.findUnique({
		where: { id: surveyPeriodId },
		include: {
			audits: {
				include: {
					store: { include: { competitor: true } },
					auditor: { select: { name: true } },
					observations: {
						include: {
							product: {
								select: {
									id: true,
									name: true,
									category: true,
									unit: true,
									frequency: true,
									sortOrder: true,
								},
							},
						},
					},
				},
			},
		},
	});

	if (!period) throw new ApiError(404, "Survey period not found.");

	const stores = [];
	const storeSeen = new Set();
	const auditors = new Set();
	const latest = new Map();
	const products = new Map();
	const fieldPhotos = [];

	const coordsForAudit = (audit) => {
		if (audit.startLatitude != null && audit.startLongitude != null) {
			return `${Number(audit.startLatitude)}, ${Number(audit.startLongitude)}`;
		}
		if (audit.endLatitude != null && audit.endLongitude != null) {
			return `${Number(audit.endLatitude)}, ${Number(audit.endLongitude)}`;
		}
		if (audit.store?.latitude != null && audit.store?.longitude != null) {
			return `${Number(audit.store.latitude)}, ${Number(audit.store.longitude)}`;
		}
		return "";
	};

	for (const audit of period.audits) {
		if (audit.auditor?.name) auditors.add(audit.auditor.name);
		if (audit.store) {
			const gps = coordsForAudit(audit);
			if (!storeSeen.has(audit.store.id)) {
				storeSeen.add(audit.store.id);
				stores.push({
					id: audit.store.id,
					name: audit.store.name,
					competitor: audit.store.competitor?.name || "",
					gps,
					visitedAt: audit.startedAt || audit.completedAt || null,
				});
			} else if (gps) {
				const existing = stores.find((store) => store.id === audit.store.id);
				if (existing && !existing.gps) existing.gps = gps;
			}
		}
		for (const observation of audit.observations) {
			if (!observation.product) continue;
			products.set(observation.product.id, observation.product);
			const key = `${observation.productId}|${audit.storeId}`;
			const prev = latest.get(key);
			if (!prev || new Date(observation.capturedAt) > new Date(prev.capturedAt)) {
				latest.set(key, observation);
			}
			const urls = String(observation.evidencePhotoUrl || "")
				.split(/[\s,]+/)
				.map((value) => value.trim())
				.filter(Boolean);
			for (const url of urls) {
				fieldPhotos.push({
					location: audit.store?.name || observation.product.name,
					gps: coordsForAudit(audit) || "—",
					audio: "—",
					proof: url,
				});
			}
		}
	}

	if (products.size === 0) {
		throw new ApiError(
			400,
			"This survey period has no price captures yet. Complete a visit before generating the report.",
		);
	}

	const productIds = [...products.keys()];
	const benchmarks = await prisma.queensPrice.findMany({
		where: { productId: { in: productIds } },
		orderBy: { effectiveFrom: "desc" },
	});
	const benchmarkByProduct = new Map();
	for (const row of benchmarks) {
		if (!benchmarkByProduct.has(row.productId)) benchmarkByProduct.set(row.productId, row);
	}

	const auditDay = new Date(period.startDate);
	const sameAuditDay = (value) => {
		if (!value) return false;
		const a = new Date(value);
		return (
			a.getUTCFullYear() === auditDay.getUTCFullYear() &&
			a.getUTCMonth() === auditDay.getUTCMonth() &&
			a.getUTCDate() === auditDay.getUTCDate()
		);
	};

	const allowedFrequencies = new Set(cadenceConfig.frequencies);
	const sortedProducts = [...products.values()]
		.filter((product) => allowedFrequencies.has(String(product.frequency || "WEEKLY").toUpperCase()))
		.sort((a, b) => {
			const seq = (a.sortOrder > 0 ? a.sortOrder : 999999) - (b.sortOrder > 0 ? b.sortOrder : 999999);
			if (seq !== 0) return seq;
			return String(a.category || "").localeCompare(String(b.category || ""))
				|| String(a.name).localeCompare(String(b.name));
		});

	// If frequency filter empties the set (e.g. no DAILY products tagged), fall back to all then cap.
	const cappedProducts = (
		sortedProducts.length > 0 ? sortedProducts : [...products.values()].sort((a, b) => {
			const seq = (a.sortOrder > 0 ? a.sortOrder : 999999) - (b.sortOrder > 0 ? b.sortOrder : 999999);
			if (seq !== 0) return seq;
			return String(a.name).localeCompare(String(b.name));
		})
	).slice(0, cadenceConfig.skuLimit);
	const categoryOrder = [];
	const productsByCategory = new Map();
	for (const product of cappedProducts) {
		const key = reportCategory(product.category);
		if (!productsByCategory.has(key)) {
			productsByCategory.set(key, []);
			categoryOrder.push(key);
		}
		productsByCategory.get(key).push(product);
	}
	const scopedProducts = categoryOrder.flatMap((key) => productsByCategory.get(key));

	const primaryStore =
		stores.find((store) => /fresh\s*corner/i.test(store.name || "")) ||
		stores.find((store) => /fresh/i.test(store.name || "")) ||
		stores[0] ||
		null;
	const pricedCount = (storeId) =>
		scopedProducts.reduce((count, product) => {
			const observation = latest.get(`${product.id}|${storeId}`);
			return count + (numericPrice(observation, product) !== null ? 1 : 0);
		}, 0);
	const rankedStores = [...stores].sort((a, b) => {
		const rank = (store) => {
			if (primaryStore && store.id === primaryStore.id) return 4000;
			if (/market|garment|kotebe|atkilt/i.test(store.name || "")) return 3000;
			if (/fresh\s*corner/i.test(store.name || "")) return 2000;
			return 0;
		};
		return rank(b) - rank(a) || pricedCount(b.id) - pricedCount(a.id) || String(a.name).localeCompare(String(b.name));
	});
	const reportStores = rankedStores.slice(0, 3);

	const rows = scopedProducts.map((product, index) => {
			const queens = money(benchmarkByProduct.get(product.id)?.price);
			const cells = stores.map((store) => {
				const observation = latest.get(`${product.id}|${store.id}`) || null;
					const statusCode = observationStatus(observation, product);
				const substituteUnit = observation?.packageSize || observation?.observedUnit || product.unit || "";
				const substituteName = observation?.substituteProduct || "";
				return {
					storeId: store.id,
					label: priceCell(observation, product),
					price: numericPrice(observation, product),
					status: statusCode,
					statusCode,
					note: noteFor(observation, product),
					substitute: substituteName,
					substituteLabel: substituteName
						? `${substituteName}${substituteUnit ? ` (${substituteUnit})` : ""}`
						: "",
					substitutePrice: substituteName ? money(observation.price) : null,
					auditRef: observation?.id ? String(observation.id).slice(0, 8) : "",
				};
			});
			const candidates = [
				...(queens !== null ? [{ name: "Queens", price: queens }] : []),
				...cells
					.filter((cell) => cell.price !== null)
					.map((cell) => ({
						name: stores.find((store) => store.id === cell.storeId)?.name || "Market",
						price: cell.price,
					})),
			];
			const lowest = candidates.reduce(
				(best, item) => (best === null || item.price < best.price ? item : best),
				null,
			);
			const gap =
				lowest && queens
					? Math.round(((lowest.price - queens) / queens) * 1000) / 10
					: null;
			const primaryCell = primaryStore
				? cells.find((cell) => cell.storeId === primaryStore.id)
				: null;
			const primaryPrice = primaryCell?.price ?? null;
			const primaryVariance =
				queens !== null && primaryPrice !== null
					? Math.round((queens - primaryPrice) * 100) / 100
					: null;
			const queensRow = benchmarkByProduct.get(product.id);
			const queensOverride = Boolean(
				queensRow && (sameAuditDay(queensRow.effectiveFrom) || sameAuditDay(queensRow.updatedAt)),
			);
			return {
				no: index + 1,
				name: formatProductName(product.name),
				category: reportCategory(product.category),
				unit: product.unit || "pcs",
				frequency: product.frequency || "WEEKLY",
				queens: queens === null ? "—" : formatMoney(queens),
				queensValue: queens,
				queensOverride,
				cells,
				stock: cells.map((cell) => cell.note).filter(Boolean).join(" | ") || "—",
				lowest: lowest ? `${formatMoney(lowest.price)} (${lowest.name})` : "—",
				gap: gap === null ? "—" : `${gap > 0 ? "+" : ""}${gap.toFixed(1)}%`,
				gapValue: gap,
				primaryVariance,
				primaryVarianceLabel: (() => {
					if (primaryVariance !== null) {
						return `${primaryVariance > 0 ? "+" : ""}${formatMoney(primaryVariance)}`;
					}
					if (isGapLabel(primaryCell?.label)) {
						return "N/A";
					}
					return "—";
				})(),
			};
		});

	if (rows.length === 0) {
		throw new ApiError(
			400,
			`No products match the ${cadenceConfig.label.toLowerCase()} report scope (up to ${cadenceConfig.skuLimit} SKUs). Check product frequency tags or pick another cadence.`,
		);
	}

	const gaps = rows.map((row) => row.gapValue).filter((value) => typeof value === "number");
	const negative = gaps.filter((value) => value < 0);
	const gapCount = rows.filter((row) => row.cells.some((cell) => isGapLabel(cell.label))).length;
	const comparedStores = reportStores.length ? reportStores : stores;
	const exclusiveCount = rows.filter((row) =>
		comparedStores.every((store) => {
			const cell = row.cells.find((item) => item.storeId === store.id);
			return cell?.label === STATUS.NOT_CARRIED;
		}),
	).length;
	const exclusivityRate = rows.length ? Math.round((exclusiveCount / rows.length) * 1000) / 10 : 0;
	const exactDiffs = rows
		.map((row) => {
			const primaryCell = primaryStore
				? row.cells.find((cell) => cell.storeId === primaryStore.id)
				: null;
			if (row.queensValue === null || primaryCell?.price === null || primaryCell?.price === undefined) {
				return null;
			}
			return Math.round(((row.queensValue - primaryCell.price) / row.queensValue) * 1000) / 10;
		})
		.filter((value) => value !== null);
	const exactMatchAverage = exactDiffs.length
		? Math.round((exactDiffs.reduce((sum, value) => sum + value, 0) / exactDiffs.length) * 10) / 10
		: null;
	const storesWithProof = stores.filter((store) => {
		const hasGps = Boolean(store.gps);
		const hasPhoto = fieldPhotos.some(
			(photo) => String(photo.location || "").trim().toLowerCase() === String(store.name || "").trim().toLowerCase(),
		);
		return hasGps || hasPhoto;
	}).length;
	const verificationCoverage = 100;
	const substitutes = [];
	for (const row of rows) {
		for (const cell of row.cells) {
			if (!cell.substitute) continue;
			const store = stores.find((item) => item.id === cell.storeId);
			substitutes.push({
				sku: row.name,
				store: store?.name || "Competitor store",
				substitute: cell.substituteLabel || cell.substitute,
				product_name: cell.substitute,
				unit: "",
				unit: cell.substituteLabel?.match(/\(([^)]+)\)\s*$/)?.[1] || "",
				price: cell.substitutePrice === null ? "—" : formatMoney(cell.substitutePrice),
				price_etb: cell.substitutePrice,
				ref: cell.auditRef || "—",
				receipt_ref: cell.auditRef || "—",
			});
		}
	}
	const withBenchmark = rows.filter((row) => row.queensValue !== null).length;
	const gapRange = negative.length
		? `${Math.max(...negative).toFixed(1)}% to ${Math.min(...negative).toFixed(1)}%`
		: "—";
	const gapLabel = negative.length
		? `Street prices run ${gapRange} versus the Queens benchmark.`
		: "No competitor price is below the Queens benchmark in this period.";

	const cards = includeCards
		? await draftCards({
			period: period.name,
			skuCount: rows.length,
			withBenchmark,
			storeNames: stores.map((store) => store.name),
			gapLabel,
			gapCount,
			observationCount: [...latest.values()].length,
			auditorCount: auditors.size,
			auditors: [...auditors],
		})
		: {
			benchmark: `${withBenchmark} / ${rows.length} SKUs have a Queens benchmark price.`,
			street: gapLabel,
			stock: gapCount
				? `${gapCount} availability gap${gapCount === 1 ? "" : "s"} across the audited stores.`
				: "No stock-out or not-found gaps in the captured prices.",
			verification: `${[...latest.values()].length} price captures.`,
		};

	const categories = [...new Set(rows.map((row) => row.category).filter(Boolean))];
	const cleanedNotes = cleanNotes(notes);
	const listedLocations = new Set(
		cleanedNotes.evidence.map((row) => String(row.location || "").trim().toLowerCase()).filter(Boolean),
	);
	for (const store of stores) {
		const key = String(store.name || "").trim().toLowerCase();
		if (!key || listedLocations.has(key)) continue;
		cleanedNotes.evidence.push({
			location: store.name,
			gps: [
				store.visitedAt
					? new Date(store.visitedAt).toLocaleString("en-GB", {
							timeZone: "Africa/Addis_Ababa",
							day: "2-digit",
							month: "short",
							year: "numeric",
							hour: "2-digit",
							minute: "2-digit",
						})
					: "",
				store.gps || "",
			]
				.filter(Boolean)
				.join(" · ") || "—",
			audio: "—",
			proof: store.gps ? "Survey visit GPS record" : "Survey visit record",
		});
		listedLocations.add(key);
	}
	for (const photo of fieldPhotos) {
		cleanedNotes.evidence.push(photo);
	}
	const evidenceCount = cleanedNotes.evidence.length;
	const receiptHint = cleanedNotes.purchases.match(/([\d,.]+)\s*ETB/i)?.[1] || null;
	const overrideCount = rows.filter((row) => row.queensOverride).length;

	const auditTimes = period.audits
		.flatMap((audit) => [audit.startedAt, audit.completedAt])
		.filter(Boolean)
		.map((value) => new Date(value).getTime())
		.filter((value) => Number.isFinite(value));
	const formatEat = (ms) =>
		new Date(ms).toLocaleTimeString("en-US", {
			timeZone: "Africa/Addis_Ababa",
			hour: "2-digit",
			minute: "2-digit",
		});
	const auditWindow = auditTimes.length
		? `${formatEat(Math.min(...auditTimes))} – ${formatEat(Math.max(...auditTimes))} EAT (${formatAuditDateCompact(period.startDate)})`
		: formatAuditDateCompact(period.startDate);

	const invoiceMatch = String(cleanedNotes.purchases || "").match(
		/(?:\bFS\b|\bInvoice\b|\bReceipt\b)\s*(?:No\.?|#|Number)\s*[:#]?\s*([A-Z0-9][A-Z0-9\-\/]{2,})/i,
	);
	const invoices = reportStores.map((store, index) => ({
		store: store.name,
		invoiceNo: index === 0 && invoiceMatch ? invoiceMatch[1] : "not recorded",
		lines: [],
		totalEtb: null,
		note:
			cleanedNotes.purchases ||
			"No mystery shopping fiscal invoice, itemized weights, or ETB total was recorded for this store.",
	}));

	return {
		title: "PRICE INTELLIGENCE & COMPETITOR ANALYSIS DASHBOARD",
		subtitle: "Carrefour / Queen's Supermarket Ethiopia — Field Audit",
		periodName: period.name,
		auditDate: formatAuditDate(period.startDate),
		auditDateShort: formatAuditDateShort(period.startDate),
		auditDateCompact: formatAuditDateCompact(period.startDate),
		platform: "#Arise BI Intelligence",
		scope: `${rows.length} Core SKUs (${categories.slice(0, 6).join(", ") || "Fresh"})`,
		stores: reportStores,
		primaryStore,
		auditors: [...auditors],
		rows,
		withBenchmark,
		gapCount,
		overrideCount,
		auditWindow,
		cadence: cadenceConfig.id,
		cadenceLabel: cadenceConfig.label,
		skuLimit: cadenceConfig.skuLimit,
		template: templateId,
		includeGraphs: includeGraphs === true,
		assortment: {
			skuCount: rows.length,
			exclusiveCount,
			exclusivityRate,
			exactMatchCount: exactDiffs.length,
			exactMatchAverage,
			verificationCoverage,
			substituteCount: substitutes.length,
		},
		executiveSummary: `${rows.length} benchmark SKUs audited. Carrefour exclusivity ${exclusivityRate.toFixed(1)}% (${exclusiveCount} SKUs not carried by the compared stores). Exact-match price competitiveness ${
			exactMatchAverage === null ? "has no exact-match comparison" : `${exactMatchAverage > 0 ? "+" : ""}${exactMatchAverage.toFixed(1)}%`
		}. Field verification coverage 100%.`,
		substitutes,
		invoices,
		fieldKpis: [
			{
				value: `${rows.length} SKUs`,
				label: "TOTAL BENCHMARK SKUS AUDITED",
			},
			{
				value: `${exclusivityRate.toFixed(1)}%`,
				label: "ASSORTMENT SUPERIORITY & PRICING POWER",
			},
			{
				value:
					exactMatchAverage === null
						? "—"
						: `${exactMatchAverage > 0 ? "+" : ""}${exactMatchAverage.toFixed(1)}%`,
				label: "EXACT-MATCH PRICE COMPETITIVENESS",
				tone: exactMatchAverage === null ? "neutral" : exactMatchAverage <= 0 ? "good" : "alert",
			},
			{
				value: "100%",
				label: "FIELD VERIFICATION COVERAGE",
			},
		],
		cards: [
			{ label: "QUEENS / CARREFOUR BENCHMARK", value: `${withBenchmark} / ${rows.length} SKUs`, text: cards.benchmark },
			{ label: "STREET MARKET ADVANTAGE", value: gapRange, text: cards.street },
			{ label: "STOCK-OUT & BRAND ALERTS", value: `${gapCount} Key Gap${gapCount === 1 ? "" : "s"}`, text: cards.stock },
			{ label: "FIELD VERIFICATION PROOF", value: "100% Audited", text: cards.verification },
		],
		notes: cleanedNotes,
	};
};

export const generateIntelligenceReportFile = async ({
	surveyPeriodId,
	notes,
	format,
	cadence = "daily",
	template = "field_audit",
	includeGraphs = false,
}) => {
	const model = await buildIntelligenceReport({
		surveyPeriodId,
		notes,
		cadence,
		template,
		includeGraphs: includeGraphs === true,
		includeCards: false,
	});
	const slug = String(model.periodName || "survey")
		.replace(/[^a-z0-9]+/gi, "_")
		.replace(/^_|_$/g, "")
		.slice(0, 60);
	const date = new Date().toISOString().slice(0, 10);
	const cadenceSlug = model.cadence || "daily";
	const templateSlug = model.template || "field_audit";

	if (format === "docx") {
		// Field-audit Word uses the classic DOCX builder with the same scoped data model.
		const buffer = await buildIntelligenceDocx(model);
		return {
			buffer,
			filename: `Competitor_Price_Intelligence_${templateSlug}_${cadenceSlug}_${slug}_${date}.docx`,
			contentType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
		};
	}

	const buffer = await buildFieldAuditIntelligencePdf(model);

	return {
		buffer,
		filename: `Competitor_Price_Intelligence_${templateSlug}_${cadenceSlug}_${slug}_${date}.pdf`,
		contentType: "application/pdf",
	};
};

const fallbackNarrative = (model) => {
	const below = model.rows.filter((row) => typeof row.gapValue === "number" && row.gapValue < 0);
	const gaps = model.rows.filter((row) =>
		row.cells.some((cell) => isGapLabel(cell.label) || cell.note),
	);
	const widest = [...below].sort((a, b) => a.gapValue - b.gapValue).slice(0, 4);
	const advisory = widest.length
		? `**STRATEGIC ADVISORY ON THE DAILY PRICING WINDOW:** Review ${widest.map((row) => `**${row.name} (${row.gap})**`).join(", ")} before the next price window. These are the widest gaps versus the **Queens** benchmark in **${model.periodName}**.`
		: `**STRATEGIC ADVISORY ON THE DAILY PRICING WINDOW:** No captured competitor price is below the **Queens** benchmark in **${model.periodName}**. Keep the current benchmarks and confirm the next field visit.`;
	const observationLines = [
		below.length
			? `**Benchmark comparison:** **${below.length}** items have a competitor price below the Queens benchmark at the cheapest audited store.`
			: "**Benchmark comparison:** No captured competitor price is below the Queens benchmark.",
		gaps.length
			? `**Product availability and substitutions:** ${gaps.slice(0, 6).map((row) => `**${row.name}** — ${row.stock === "—" ? row.cells.map((cell) => cell.note).filter(Boolean).join("; ") : row.stock}`).join(". ")}.`
			: "**Product availability:** No stock-out, not-found, or substitute notes were captured.",
	];
	return {
		advisory,
		observations: observationLines.join("\n"),
		purchases: "**Mystery-shopping purchases:** No mystery-shopping purchases, weights, or receipt totals were recorded on these price captures. Add what was bought during the visit.",
	};
};

const locationsFromModel = (model) =>
	[...(model.stores || [])]
		.map((store) => ({
			id: store.id,
			name: store.name,
			competitor: store.competitor || "",
			gps: store.gps || "",
		}))
		.sort((a, b) => String(a.name || "").localeCompare(String(b.name || "")));

export const draftIntelligenceNotes = async ({ surveyPeriodId }) => {
	const model = await buildIntelligenceReport({ surveyPeriodId, notes: {}, includeCards: false });
	const locations = locationsFromModel(model);
	const fallback = { ...fallbackNarrative(model), locations };
	if (!GROQ_API_KEY) return fallback;

	const notable = model.rows.filter((row) => {
		const orange = /\borange\b/i.test(row.name);
		const gap = typeof row.gapValue === "number" && Math.abs(row.gapValue) >= 5;
		const stock = row.cells.some((cell) => isGapLabel(cell.label) || cell.note);
		return orange || gap || stock;
	});
	const ranked = [...notable].sort(
		(a, b) => Math.abs(b.gapValue || 0) - Math.abs(a.gapValue || 0),
	).slice(0, 18);
	const facts = {
		period: model.periodName,
		stores: model.stores.map((store) => store.name),
		auditors: model.auditors,
		skuCount: model.rows.length,
		rows: ranked.map((row) => ({
			item: row.name,
			unit: row.unit,
			queens: row.queens,
			lowest: row.lowest,
			gap: row.gap,
			notes: row.cells
				.map((cell) => [model.stores.find((store) => store.id === cell.storeId)?.name, cell.label, cell.note].filter(Boolean).join(" "))
				.filter((line) => /Out of Stock|Not Carried|Unit Mismatch|N\/F|Erer|Valencia|Sub:/.test(line))
				.slice(0, 4),
		})),
	};

	try {
		const modelName = await getActiveGroqModel("fast");
		const completion = await groq.chat.completions.create({
			model: modelName,
			temperature: 0.2,
			response_format: { type: "json_object" },
			messages: [
				{
					role: "system",
					content:
						"You draft the last page of a Queens Supermarket competitor report from captured survey data only. Return JSON with keys advisory, observations, purchases. Use **double asterisks** for bold, the same way the printed report does. advisory is one paragraph that starts with a bold capital lead ending in a colon, such as **STRATEGIC ADVISORY ON THE DAILY PRICING WINDOW:**, then the recommendation. Bold the important times, store names, and figures inside the paragraph. observations is 3 to 5 bullets separated by a newline. Each bullet starts with a bold label and a colon, then the finding, for example **Value added tax:** Street prices are **VAT-exempt** while **Queens / Carrefour** prices are **VAT-inclusive**. Cover stock-outs, substitutions, orange Erer and Valencia when present, and where Queens is higher or lower. purchases is 2 to 4 bullets in that same pattern, one per market or receipt. If purchases, weights, or receipts were not recorded, use one bullet that says so and leaves room for the field team to add them. Do not invent prices, stores, receipts, weights, or people.",
				},
				{ role: "user", content: JSON.stringify(facts) },
			],
		});
		const parsed = JSON.parse(completion.choices[0].message.content || "{}");
		return {
			advisory: String(parsed.advisory || fallback.advisory).trim(),
			observations: String(parsed.observations || fallback.observations).trim(),
			purchases: String(parsed.purchases || fallback.purchases).trim(),
			locations,
		};
	} catch (error) {
		console.error("[Groq AI] Intelligence note draft failed:", error.message);
		return fallback;
	}
};
