import prisma from "../../config/db.js";
import ApiError from "../../utils/api-error.js";
import { groq, getActiveGroqModel } from "../../config/groq.js";
import { GROQ_API_KEY } from "../../config/env.js";
import { formatProductName } from "./report.utils.js";
import { buildIntelligencePdf } from "./intelligence-report.pdf.js";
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

const priceCell = (observation) => {
	if (!observation) return "—";
	if (observation.availability === "OUT_OF_STOCK") return "Out of Stock";
	if (observation.availability === "NOT_FOUND") return "N/F";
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

const noteFor = (observation) => {
	if (!observation) return "";
	const parts = [];
	if (observation.substituteProduct) parts.push(`Sub: ${observation.substituteProduct}`);
	if (observation.notes) parts.push(observation.notes);
	if (observation.availability === "OUT_OF_STOCK") parts.push("Out of stock");
	if (observation.availability === "NOT_FOUND" && !observation.substituteProduct) {
		parts.push("Not found");
	}
	return parts.join("; ");
};

const numericPrice = (observation) => {
	if (!observation || observation.availability !== "AVAILABLE") return null;
	const values = [observation.price, observation.ererPrice, observation.valenciaPrice]
		.map(money)
		.filter((value) => value !== null && value > 0);
	if (!values.length) return null;
	return Math.min(...values);
};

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
	const scopedProducts = (
		sortedProducts.length > 0 ? sortedProducts : [...products.values()].sort((a, b) => {
			const seq = (a.sortOrder > 0 ? a.sortOrder : 999999) - (b.sortOrder > 0 ? b.sortOrder : 999999);
			if (seq !== 0) return seq;
			return String(a.name).localeCompare(String(b.name));
		})
	).slice(0, cadenceConfig.skuLimit);

	const primaryStore =
		stores.find((store) => /fresh\s*corner/i.test(store.name || "")) ||
		stores.find((store) => /fresh/i.test(store.name || "")) ||
		stores[0] ||
		null;
	const pricedCount = (storeId) =>
		scopedProducts.reduce((count, product) => {
			const observation = latest.get(`${product.id}|${storeId}`);
			return count + (numericPrice(observation) !== null ? 1 : 0);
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
	const reportStores = templateId === "field_audit" ? rankedStores.slice(0, 3) : stores;

	const rows = scopedProducts.map((product, index) => {
			const queens = money(benchmarkByProduct.get(product.id)?.price);
			const cells = stores.map((store) => {
				const observation = latest.get(`${product.id}|${store.id}`) || null;
				return {
					storeId: store.id,
					label: priceCell(observation),
					price: numericPrice(observation),
					note: noteFor(observation),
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
				category: product.category || "General",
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
					if (primaryCell?.label === "N/F" || primaryCell?.label === "Out of Stock") {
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
	const gapCount = rows.filter((row) =>
		row.cells.some((cell) => cell.label === "Out of Stock" || cell.label === "N/F"),
	).length;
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
			gps: store.gps || "—",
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

	return {
		title:
			templateId === "field_audit"
				? "PRICE INTELLIGENCE & COMPETITOR ANALYSIS DASHBOARD"
				: "COMPETITOR PRICE INTELLIGENCE & BENCHMARK DASHBOARD",
		subtitle:
			templateId === "field_audit"
				? `Carrefour / Queen's Supermarket Ethiopia — ${cadenceConfig.subtitle} (SKUs 1–${rows.length})`
				: `Carrefour Ethiopia / Queens Supermarket Benchmark vs. ${stores.map((store) => store.name).join(", ") || "competitor stores"} | ${period.name}`,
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
		includeGraphs: Boolean(includeGraphs),
		fieldKpis: [
			{
				value: `${rows.length} SKUs`,
				label: `TRACKED ${String(cadenceConfig.label).toUpperCase()} FRESH ITEMS`,
			},
			{
				value: `${overrideCount} Override${overrideCount === 1 ? "" : "s"}`,
				label: "UPDATED BENCHMARK PRICES TODAY",
			},
			{
				value: receiptHint ? `${receiptHint} ETB` : `${gapCount} Gaps`,
				label: receiptHint ? "MYSTERY SHOPPING RECEIPTS" : "STOCK / AVAILABILITY GAPS",
			},
			{
				value: `${evidenceCount || [...latest.values()].length} ${evidenceCount ? "GPS & Logs" : "Captures"}`,
				label: evidenceCount ? "VERIFIED FIELD EVIDENCE FILES" : "VERIFIED PRICE CAPTURES",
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
		includeGraphs,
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

	const buffer =
		templateSlug === "field_audit"
			? await buildFieldAuditIntelligencePdf(model)
			: await buildIntelligencePdf(model);

	return {
		buffer,
		filename: `Competitor_Price_Intelligence_${templateSlug}_${cadenceSlug}_${slug}_${date}.pdf`,
		contentType: "application/pdf",
	};
};

const fallbackNarrative = (model) => {
	const below = model.rows.filter((row) => typeof row.gapValue === "number" && row.gapValue < 0);
	const gaps = model.rows.filter((row) =>
		row.cells.some((cell) => cell.label === "Out of Stock" || cell.label === "N/F" || cell.note),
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
		const stock = row.cells.some((cell) => cell.label === "Out of Stock" || cell.label === "N/F" || cell.note);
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
				.filter((line) => /Out of Stock|N\/F|Erer|Valencia|Sub:/.test(line))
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
