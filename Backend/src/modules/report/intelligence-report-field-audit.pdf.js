import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import PDFDocument from "pdfkit";
import { bulletLines, parseMarkup, plainText } from "./intelligence-report.markup.js";
import { drawIntelligenceGraphs } from "./intelligence-report.charts.js";

const fontsDir = path.join(path.dirname(fileURLToPath(import.meta.url)), "fonts");
const uploadsRoot = path.join(path.dirname(fileURLToPath(import.meta.url)), "../../uploads");

/** Light-mode Carrefour report identity from REPORT_SPEC. */
const C = {
	page: "#FFFFFF",
	header: "#FFFFFF",
	ink: "#1E293B",
	white: "#FFFFFF",
	muted: "#64748B",
	label: "#64748B",
	blue: "#004E9E",
	bluePill: "#004E9E",
	yellow: "#FEF9C3",
	blueCell: "#EFF6FF",
	rowAlt: "#F8FAFC",
	grid: "#CBD5E1",
	green: "#0D8A4E",
	red: "#E30613",
	section: "#F8FAFC",
	findingBorder: "#004E9E",
	recBorder: "#D97706",
	tableHead: "#003876",
	queensHead: "#003876",
	category: "#DBEAFE",
	quiet: "#334155",
	navy: "#003876",
	kpi: ["#003876", "#003876", "#003876", "#003876"],
};

const quietText = (value) => String(value || "").replace(/\s+/g, " ").trim();

const isQuiet = (value) =>
	/^(Out of Stock|OOS\s*[–-]\s*Out of Stock|Not Avail\.?|Not Found|N\/F|N\/A|N\/A\s*[–-]\s*(Not Carried|Unit Mismatch)|—|-)$/i.test(
		quietText(value),
	);

const displayQuiet = (value) => {
	const text = quietText(value);
	if (/^N\/F$/i.test(text) || /^Not Found$/i.test(text) || /^N\/A\s*[–-]\s*Not Carried$/i.test(text)) {
		return "N/A –\nNot Carried";
	}
	if (/^N\/A\s*[–-]\s*Unit Mismatch$/i.test(text)) return "N/A –\nUnit Mismatch";
	if (/^Out of Stock$/i.test(text) || /^OOS\s*[–-]\s*Out of Stock$/i.test(text)) return "OOS –\nOut of Stock";
	if (/^Not Avail\.?$/i.test(text)) return "Not Avail.";
	return text || "—";
};

const statusPill = (value) => {
	const text = quietText(value);
	if (/Unit Mismatch/i.test(text)) return { bg: "#FEF3C7", fg: "#B45309" };
	if (/Out of Stock/i.test(text)) return { bg: "#FEE2E2", fg: "#B91C1C" };
	if (/Not Carried/i.test(text) || isQuiet(text)) return { bg: "#E2E8F0", fg: "#334155" };
	return null;
};

const statusColor = (value, fallback) => {
	const pill = statusPill(value);
	return pill ? pill.fg : fallback;
};

const drawStatusPill = (doc, text, x, y, width, height) => {
	const pill = statusPill(text);
	if (!pill) return false;
	const label = quietText(text);
	let size = 5.2;
	doc.font("DejaVu-Bold").fontSize(size);
	while (doc.widthOfString(label) > width - 10 && size > 3.4) {
		size -= 0.2;
		doc.font("DejaVu-Bold").fontSize(size);
	}
	const pillW = Math.min(width - 4, Math.max(36, doc.widthOfString(label) + 8));
	const pillH = 11;
	const px = x + (width - pillW) / 2;
	const py = y + Math.max(3, (height - pillH) / 2);
	doc.roundedRect(px, py, pillW, pillH, 5).fill(pill.bg);
	doc.fillColor(pill.fg).font("DejaVu-Bold").fontSize(size).text(label, px + 2, py + 2.4, {
		width: pillW - 4,
		align: "center",
		lineBreak: false,
	});
	return true;
};

const displayUnit = (unit) => {
	const raw = String(unit || "").trim();
	if (!raw) return "—";
	if (/^kgs?$/i.test(raw)) return "1 Kg";
	if (/^pcs?$/i.test(raw) || /^pc$/i.test(raw)) return "1 Pc";
	if (/^crate$/i.test(raw)) return "1 Pc";
	return raw;
};

const displayCategory = (category) => {
	const key = String(category || "").toLowerCase();
	if (/veg/.test(key)) return "FRESH VEGETABLES";
	if (/fruit/.test(key)) return "FRESH FRUITS";
	if (/dairy|egg|milk|yog/.test(key)) return "DAIRY PRODUCTS & EGGS";
	if (/meat|poultry|chicken/.test(key)) return "MEAT & POULTRY PRODUCTS";
	return String(category || "General").toUpperCase();
};

const categoryKey = (category) => displayCategory(category);

const storeColumnTitle = (store) => String(store.name || "Competitor");

const localProofPath = (proof) => {
	const value = String(proof || "").trim();
	if (!value) return null;
	const marker = value.includes("/uploads/") ? value.slice(value.indexOf("/uploads/") + "/uploads/".length) : null;
	const candidates = [
		value,
		marker ? path.join(uploadsRoot, marker) : null,
		path.join(uploadsRoot, value.replace(/^\/+/, "")),
	].filter(Boolean);
	return candidates.find((file) => fs.existsSync(file) && /\.(png|jpe?g|webp)$/i.test(file)) || null;
};

const pdfBuffer = (doc) =>
	new Promise((resolve, reject) => {
		const chunks = [];
		doc.on("data", (chunk) => chunks.push(chunk));
		doc.on("end", () => resolve(Buffer.concat(chunks)));
		doc.on("error", reject);
		doc.end();
	});

const paintPage = (doc) => {
	doc.save();
	doc.rect(0, 0, doc.page.width, doc.page.height).fill(C.page);
	doc.restore();
};

	/**
	 * A4 portrait Carrefour / Queens price intelligence report.
	 */
	export const buildFieldAuditIntelligencePdf = (model) => {
	const doc = new PDFDocument({
		size: "A4",
		layout: "portrait",
		margins: { top: 34, bottom: 34, left: 40, right: 40 },
		bufferPages: true,
		info: {
			Title: model.title,
			Subject: `Audit Date: ${model.auditDate}`,
			Author: "Aires Business Intelligence",
		},
	});

	doc.registerFont("DejaVu", path.join(fontsDir, "DejaVuSans.ttf"));
	doc.registerFont("DejaVu-Bold", path.join(fontsDir, "DejaVuSans-Bold.ttf"));
	doc.registerFont("DejaVu-Oblique", path.join(fontsDir, "DejaVuSans-Oblique.ttf"));

	paintPage(doc);
	doc.on("pageAdded", () => paintPage(doc));

	const left = 40;
	const width = doc.page.width - 80;
	const pageBottom = () => doc.page.height - 36;
	let y = 28;

	let matrixOpen = false;
	const ensureSpace = (needed) => {
		if (y + needed <= pageBottom()) return false;
		doc.addPage();
		y = 28;
		return true;
	};

	const cadenceLabel = model.cadenceLabel || "Daily";
	const skuCount = model.rows?.length || 0;
	const primary = model.primaryStore || model.stores?.[0] || null;
	const primaryName = primary?.name || "Fresh Corner";
	const stores = (model.stores || []).slice(0, 3);
	const overrideNames = (model.rows || [])
		.filter((row) => row.queensOverride)
		.map((row) => `${row.name} ${String(row.queens).replace(/,/g, "")}`)
		.slice(0, 10);
	const auditStamp = model.auditDateCompact || model.auditDate;

	const headerH = 86;
	doc.fillColor(C.navy).font("DejaVu-Bold").fontSize(13).text(
		"PRICE INTELLIGENCE & COMPETITOR ANALYSIS DASHBOARD",
		left,
		y,
		{ width: width - 168 },
	);
	doc.fillColor(C.muted).font("DejaVu").fontSize(7.2).text(
		model.subtitle || "Carrefour / Queen's Supermarket Ethiopia — Field Audit",
		left,
		y + 32,
		{ width: width - 168 },
	);
	doc.fillColor(C.ink).font("DejaVu").fontSize(6.6).text(
		`Target stores: ${stores.map((store) => store.name).join(", ") || "—"}`,
		left,
		y + 46,
		{ width: width - 168 },
	);
	doc.text(`Audit window: ${model.auditWindow || model.periodName || "—"}`, left, y + 58, {
		width: width - 168,
	});

	const pillW = 148;
	const pillH = 18;
	const pillX = left + width - pillW;
	doc.roundedRect(pillX, y + 2, pillW, pillH, 9).fill(C.bluePill);
	doc.fillColor(C.white).font("DejaVu-Bold").fontSize(6.8).text(
		`AUDIT DATE: ${String(auditStamp).toUpperCase()}`,
		pillX,
		y + 6.5,
		{ width: pillW, align: "center", lineBreak: false },
	);
	doc.fillColor(C.navy).font("DejaVu-Bold").fontSize(6.4).text(
		"Prepared by Aries Communication PLC",
		pillX - 8,
		y + 26,
		{ width: pillW + 8, align: "right" },
	);
	doc.fillColor(C.muted).font("DejaVu").fontSize(6.4).text(
		`Platform: ${model.platform || "#Arise BI Intelligence"}`,
		pillX - 8,
		y + 38,
		{ width: pillW + 8, align: "right" },
	);
	y += headerH;

	const metaRows = [
		[
			["Client Entity:", "Carrefour / Queen's Supermarket Ethiopia"],
			["Field Auditors:", (model.auditors || []).join(", ") || "—"],
		],
		[
			["Target Markets:", stores.map((s) => s.name).join(", ") || "—"],
			["Competitor Analysis:", (model.auditors || []).join(" & ") || "—"],
		],
		[
			["Audit Window:", model.auditWindow || model.periodName || "—"],
			["Software & BI Lead:", "Aires Business Intelligence Platform"],
		],
	];
	const metaRowH = 28;
	const metaH = metaRows.length * metaRowH;
	const colW = width / 2;
	doc.rect(left, y, width, metaH).fill(C.white);
	metaRows.forEach((pair) => {
		pair.forEach((cell, colIndex) => {
			const x = left + colIndex * colW;
			doc.rect(x, y, 92, metaRowH).fill("#F1F5F9");
			doc.fillColor(C.label).font("DejaVu-Bold").fontSize(6.6).text(cell[0], x + 6, y + 9, {
				width: 82,
			});
			doc.fillColor(C.ink).font("DejaVu").fontSize(6.6).text(cell[1], x + 98, y + 6, {
				width: colW - 106,
				height: metaRowH - 8,
			});
			doc.strokeColor("#E2E8F0").lineWidth(0.6).rect(x, y, colW, metaRowH).stroke();
		});
		y += metaRowH;
	});
	y += 8;

	const kpis = model.fieldKpis || [];
	const kpiGap = 6;
	const kpiW = (width - kpiGap * 3) / 4;
	const kpiH = 56;
	kpis.slice(0, 4).forEach((kpi, i) => {
		const x = left + i * (kpiW + kpiGap);
		doc.rect(x, y, kpiW, kpiH).fill("#F8FAFC");
		doc.rect(x, y, kpiW, 3).fill(C.navy);
		doc.strokeColor("#CBD5E1").lineWidth(0.7).rect(x, y, kpiW, kpiH).stroke();
		const kpiColor = kpi.tone === "good" ? C.green : kpi.tone === "alert" ? C.red : C.navy;
		doc.fillColor(kpiColor).font("DejaVu-Bold").fontSize(String(kpi.value).length > 14 ? 9.5 : 12).text(kpi.value, x + 4, y + 10, {
			width: kpiW - 8,
			align: "center",
		});
		doc.fillColor(C.label).font("DejaVu").fontSize(5.3).text(kpi.label, x + 6, y + 34, {
			width: kpiW - 12,
			align: "center",
		});
	});
	y += kpiH + 8;

	const assortment = model.assortment || {};
	const exactLabel =
		assortment.exactMatchAverage === null || assortment.exactMatchAverage === undefined
			? "No exact match"
			: `${assortment.exactMatchAverage > 0 ? "+" : ""}${Number(assortment.exactMatchAverage).toFixed(1)}%`;
	const assortmentLine = `Assortment: ${assortment.skuCount || skuCount} benchmark SKUs audited. Queens exclusivity ${Number(assortment.exclusivityRate || 0).toFixed(1)}% (${assortment.exclusiveCount || 0} SKUs not carried by the compared stores). Exact-match price difference vs Fresh Corner ${exactLabel} across ${assortment.exactMatchCount || 0} SKUs. Field verification coverage ${Number(assortment.verificationCoverage || 0).toFixed(1)}%. Substitute observations are kept out of these figures.`;
	doc.fillColor(C.ink).font("DejaVu").fontSize(6.4).text(model.executiveSummary || assortmentLine, left, y, { width });
	y = doc.y + 8;

	doc.rect(left, y, width, 28).fill(C.section);
	doc.rect(left, y, 5, 28).fill(C.blue);
	doc.fillColor(C.ink).font("DejaVu-Bold").fontSize(8).text(
		`1. ${String(cadenceLabel).toUpperCase()} FRESH PRODUCT PRICE COMPARISON MATRIX (ETB) — WITH UPDATED CARREFOUR BENCHMARK`,
		left + 12,
		y + 6,
		{ width: width - 18 },
	);
	y += 34;

	const legend = overrideNames.length
		? `Legend: Yellow Highlight = Today's ${auditStamp} Benchmark Override (${overrideNames.join(", ")}). Blue Highlight = standing Queens benchmark sheet value. Grey = N/A – Not Carried. Amber = N/A – Unit Mismatch. Red = OOS – Out of Stock. Variance uses exact-match prices only. Substitute items are listed in Annex I and are excluded from the price comparison.`
		: `Legend: Yellow Highlight = Queens/Carrefour benchmark override on this audit date. Blue Highlight = standing Queens benchmark sheet value. Grey = N/A – Not Carried. Amber = N/A – Unit Mismatch. Red = OOS – Out of Stock. Variance uses exact-match prices only. Substitute items are listed in Annex I and are excluded from the price comparison.`;
	doc.fillColor(C.muted).font("DejaVu-Oblique").fontSize(6.2).text(legend, left, y, { width });
	y = doc.y + 8;

	const colNo = 18;
	const colUnit = 32;
	const colQueens = 72;
	const colVar = 46;
	const colName = 86;
	const remaining = width - colNo - colName - colUnit - colQueens - colVar;
	const storeW = stores.length ? remaining / (stores.length + 1.15) : remaining / 2;
	const colNotes = remaining - storeW * stores.length;
	const columns = [
		{ key: "no", title: "#", width: colNo, align: "center" },
		{ key: "name", title: "Product Name (SKU)", width: colName, align: "left" },
		{ key: "unit", title: "Unit", width: colUnit, align: "center" },
		{ key: "queens", title: "Carrefour / Queen's Benchmark", width: colQueens, align: "center" },
		...stores.map((store) => ({
			key: store.id,
			title: storeColumnTitle(store),
			width: storeW,
			align: "center",
		})),
		{ key: "variance", title: "Var. vs Primary", width: colVar, align: "center" },
		{ key: "notes", title: "Substitute / Field Grade Notes", width: colNotes, align: "left" },
	];

	const drawTableHeader = () => {
		const h = 42;
		ensureSpace(h + 20);
		matrixOpen = true;
		let x = left;
		doc.rect(left, y, width, h).fill(C.tableHead);
		columns.forEach((col) => {
			if (col.key === "queens") doc.rect(x, y, col.width, h).fill(C.queensHead);
			doc.fillColor(C.white).font("DejaVu-Bold").fontSize(5.7).text(col.title, x + 2, y + 5, {
				width: col.width - 4,
				align: col.align,
				height: h - 6,
			});
			x += col.width;
		});
		y += h;
	};

	const drawCategory = (label) => {
		const h = 14;
		if (ensureSpace(h + 40) && matrixOpen) drawTableHeader();
		doc.rect(left, y, width, h).fill(C.category);
		doc.fillColor(C.navy).font("DejaVu-Bold").fontSize(6.6).text(label, left + 4, y + 3.4, {
			width: width - 8,
			lineBreak: false,
		});
		y += h;
	};

	drawTableHeader();
	let lastCategory = null;
	let categoryIndex = 0;
	const roman = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII"];
	const rows = model.rows || [];

	rows.forEach((row, rowIndex) => {
		const category = categoryKey(row.category);
		if (category !== lastCategory) {
			lastCategory = category;
			const tag = roman[categoryIndex] || String(categoryIndex + 1);
			categoryIndex += 1;
			const same = rows.filter((item) => categoryKey(item.category) === category);
			const from = same[0]?.no;
			const to = same[same.length - 1]?.no;
			const range = from && to ? ` (ITEMS ${from}–${to})` : "";
			drawCategory(`CATEGORY ${tag}: ${category}${range}`);
		}

		const values = {
			no: String(row.no),
			name: row.name,
			unit: displayUnit(row.unit),
			queens: row.queens,
			variance: row.primaryVarianceLabel || "—",
			notes: row.stock && row.stock !== "—" ? row.stock : "—",
		};
		stores.forEach((store) => {
			const cell = (row.cells || []).find((c) => c.storeId === store.id);
			values[store.id] = displayQuiet(cell?.label || "—");
		});

		doc.font("DejaVu-Bold").fontSize(6.7);
		const nameH = doc.heightOfString(String(values.name), { width: colName - 6 });
		doc.font("DejaVu").fontSize(5.9);
		const noteH = doc.heightOfString(String(values.notes), { width: colNotes - 6 });
		doc.font("DejaVu-Oblique").fontSize(5.5);
		const statusH = Math.max(
			0,
			...stores.map((store) =>
				doc.heightOfString(String(values[store.id] || "—"), { width: Math.max(12, storeW - 6), align: "center" }),
			),
		);
		const h = Math.max(26, nameH + 10, noteH + 10, statusH + 10);

		if (y + h > pageBottom()) {
			doc.addPage();
			y = 28;
			drawTableHeader();
		}

		const alt = rowIndex % 2 === 0;
		let x = left;
		columns.forEach((col) => {
			let fill = alt ? C.rowAlt : C.white;
			let textColor = C.ink;
			if (col.key === "queens") {
				fill = row.queensOverride ? C.yellow : C.blueCell;
				textColor = C.navy;
			}
			doc.rect(x, y, col.width, h).fill(fill);

			const cellText = String(values[col.key] ?? "—");
			const storeCol = stores.some((store) => store.id === col.key);
			if (col.key === "variance") {
				if (cellText.startsWith("-")) textColor = C.green;
				else if (cellText.startsWith("+")) textColor = C.red;
				else if (cellText === "Sub." || cellText === "N/A") textColor = C.blue;
			}

			if (storeCol && isQuiet(cellText) && drawStatusPill(doc, cellText, x, y, col.width, h)) {
				x += col.width;
				return;
			}

			doc.fillColor(textColor)
				.font(
					col.key === "name" || col.key === "no" || col.key === "queens" || col.key === "variance" || (!isQuiet(cellText) && storeCol)
						? "DejaVu-Bold"
						: "DejaVu",
				)
				.fontSize(col.key === "notes" ? 5.9 : 6.5)
				.text(cellText, x + 3, y + 4, {
					width: col.width - 6,
					align: storeCol || col.key === "queens" || col.key === "variance" ? "right" : col.align,
					height: h - 6,
				});
			x += col.width;
		});
		doc.strokeColor(C.grid).lineWidth(0.35).rect(left, y, width, h).stroke();
		y += h;
	});
	matrixOpen = false;

	const drawAnnex = () => {
		doc.addPage();
		y = 28;
		doc.rect(left, y, width, 22).fill(C.section);
		doc.rect(left, y, 5, 22).fill("#004E9E");
		doc.fillColor(C.ink).font("DejaVu-Bold").fontSize(7.2).text(
			"ANNEX I: MARKET ALTERNATIVE & SUBSTITUTE OBSERVATIONS (NON-COMPARATIVE)",
			left + 12,
			y + 6.5,
			{ width: width - 18 },
		);
		y += 28;
		doc.rect(left, y, width, 28).fill("#EFF6FF");
		doc.fillColor("#1E293B").font("DejaVu").fontSize(6.1).text(
			"Note: Substitute items below were recorded via Mystery Shopping for market awareness only and are excluded from Carrefour / Queen's direct price-index calculations.",
			left + 8,
			y + 6,
			{ width: width - 16 },
		);
		y += 34;

		const annexCols = [
			{ key: "sku", title: "Missing Benchmark SKU", width: width * 0.24 },
			{ key: "store", title: "Competitor Store", width: width * 0.22 },
			{ key: "substitute", title: "Observed Substitute Brand & Unit", width: width * 0.26 },
			{ key: "price", title: "Substitute Price (ETB)", width: width * 0.14 },
			{ key: "ref", title: "Receipt / Audit Ref", width: width * 0.14 },
		];
		const drawAnnexHeader = () => {
			let ax = left;
			doc.rect(left, y, width, 24).fill(C.tableHead);
			annexCols.forEach((col) => {
				doc.fillColor(C.white).font("DejaVu-Bold").fontSize(5.6).text(col.title, ax + 3, y + 5, {
					width: col.width - 6,
					height: 16,
				});
				ax += col.width;
			});
			y += 24;
		};
		drawAnnexHeader();
		const annexRows = (model.substitutes || []).length
			? model.substitutes
			: [{ sku: "—", store: "—", substitute: "No substitute observations were recorded.", price: "—", ref: "—" }];
		annexRows.forEach((row, index) => {
			doc.font("DejaVu").fontSize(6);
			const rh = Math.max(
				16,
				Math.max(...annexCols.map((col) => doc.heightOfString(String(row[col.key] || "—"), { width: col.width - 6 }))) + 6,
			);
			if (y + rh > pageBottom()) {
				doc.addPage();
				y = 28;
				drawAnnexHeader();
			}
			let ax = left;
			const alt = index % 2 === 0;
			annexCols.forEach((col) => {
				doc.rect(ax, y, col.width, rh).fill(alt ? C.rowAlt : C.white);
				doc.fillColor(C.ink).font(col.key === "price" ? "DejaVu-Bold" : "DejaVu").fontSize(6).text(
					String(row[col.key] || "—"),
					ax + 3,
					y + 4,
					{ width: col.width - 6, height: rh - 6 },
				);
				ax += col.width;
			});
			y += rh;
		});
	};

	drawAnnex();

	if (model.includeGraphs) {
		doc.addPage();
		y = 28;
		drawIntelligenceGraphs(doc, model, { left, width, pageTop: 28, dark: false });
	}

	doc.addPage();
	y = 28;
	doc.rect(left, y, width, 22).fill(C.section);
	doc.rect(left, y, 5, 22).fill(C.blue);
	doc.fillColor(C.ink).font("DejaVu-Bold").fontSize(8).text(
		"KEY MARKET INTELLIGENCE & STRATEGIC ADVISORY",
		left + 12,
		y + 6.5,
		{ width: width - 18, lineBreak: false },
	);
	y += 30;

	const findings = model.notes?.observations || model.notes?.advisory || "";
	const recs = [model.notes?.advisory, model.notes?.purchases].filter(Boolean).join("\n");
	const cards = [
		{
			title: `Market & Competitor Findings (${auditStamp})`,
			body: findings,
			accent: C.findingBorder,
			titleColor: C.ink,
		},
		{
			title: "Operational Recommendations & Timing",
			body: recs,
			accent: C.recBorder,
			titleColor: "#B45309",
		},
	];
	const cardW = (width - 8) / 2;
	const drawRich = (text, x, ty, maxWidth, size) => {
		const runs = parseMarkup(text);
		const source = runs.length ? runs : [{ text: plainText(text) || "—", bold: false, italic: false }];
		let cx = x;
		let cy = ty;
		const lineHeight = size + 2.4;
		source.forEach((run) => {
			doc.font(run.bold ? "DejaVu-Bold" : run.italic ? "DejaVu-Oblique" : "DejaVu").fontSize(size).fillColor(C.ink);
			String(run.text).split(/(\s+)/).forEach((word) => {
				if (!word) return;
				const wordWidth = doc.widthOfString(word);
				if (cx + wordWidth > x + maxWidth && cx > x) {
					cx = x;
					cy += lineHeight;
				}
				doc.text(word, cx, cy, { lineBreak: false });
				cx += wordWidth;
			});
		});
		return cy + lineHeight;
	};
	const measureCard = (card) => {
		const lines = bulletLines(card.body);
		const body = lines.length ? lines : [card.body || "—"];
		return (
			30 +
			body.reduce(
				(sum, line) => sum + doc.heightOfString(plainText(line), { width: cardW - 24, font: "DejaVu", fontSize: 6.5 }) + 5,
				0,
			)
		);
	};
	const cardH = Math.max(148, ...cards.map(measureCard));
	cards.forEach((card, i) => {
		const x = left + i * (cardW + 8);
		doc.roundedRect(x, y, cardW, cardH, 2).fill(C.white);
		doc.rect(x, y, 4, cardH).fill(card.accent);
		doc.fillColor(card.titleColor).font("DejaVu-Bold").fontSize(7.6).text(card.title, x + 12, y + 8, {
			width: cardW - 20,
		});
		let ty = doc.y + 6;
		const lines = bulletLines(card.body);
		for (const line of lines.length ? lines : [card.body || "—"]) {
			if (ty > y + cardH - 16) break;
			doc.fillColor(C.ink).font("DejaVu").fontSize(6.5).text("•", x + 12, ty, { lineBreak: false });
			ty = drawRich(line, x + 22, ty, cardW - 32, 6.5) + 3;
		}
	});

	doc.addPage();
	y = 28;
	doc.rect(left, y, width, 48).fill("#F8FAFC");
	doc.rect(left, y, width, 3).fill(C.navy);
	doc.strokeColor("#CBD5E1").rect(left, y, width, 48).stroke();
	doc.fillColor(C.navy).font("DejaVu-Bold").fontSize(12).text(
		"FIELD VERIFICATION & AUDIT EVIDENCE APPENDIX",
		left + 12,
		y + 10,
		{ width: width - 130 },
	);
	doc.fillColor(C.muted).font("DejaVu").fontSize(7).text(
		`Geo-Tagged Photos, Audio File Logs, Mystery Shopping Receipts & Benchmark Sheet — ${auditStamp}`,
		left + 12,
		y + 30,
		{ width: width - 130 },
	);
	doc.roundedRect(left + width - 96, y + 14, 82, 16, 8).fill(C.bluePill);
	doc.fillColor(C.white).font("DejaVu-Bold").fontSize(6.5).text("APPENDIX A–C", left + width - 96, y + 18, {
		width: 82,
		align: "center",
	});
	y += 58;

	doc.rect(left, y, width, 16).fill(C.section);
	doc.rect(left, y, 5, 16).fill(C.blue);
	doc.fillColor(C.ink).font("DejaVu-Bold").fontSize(7).text(
		"APPENDIX A: CLIENT BENCHMARK REFERENCE SHEET",
		left + 10,
		y + 4.5,
		{ width: width - 16, lineBreak: false },
	);
	y += 20;

	const proofImages = (model.notes?.evidence || [])
		.map((row) => localProofPath(row.proof))
		.filter(Boolean);
	if (proofImages[0]) {
		const imgH = 210;
		ensureSpace(imgH + 24);
		doc.rect(left, y, width, imgH).fill(C.white);
		try {
			doc.image(proofImages[0], left + 80, y + 8, { fit: [width - 160, imgH - 16], align: "center" });
		} catch {
			/* keep the white plate if the uploaded proof cannot be drawn */
		}
		y += imgH + 6;
	}

	const benchCols = [
		{ key: "no", title: "#", width: 24 },
		{ key: "name", title: "Product Name (SKU)", width: width * 0.38 },
		{ key: "unit", title: "Unit", width: 48 },
		{ key: "queens", title: "Queens / Carrefour Benchmark", width: width * 0.28 },
		{ key: "flag", title: "Sheet Status", width: width - 24 - width * 0.38 - 48 - width * 0.28 },
	];
	let bx = left;
	doc.rect(left, y, width, 16).fill(C.tableHead);
	benchCols.forEach((col) => {
		doc.fillColor(C.white).font("DejaVu-Bold").fontSize(6).text(col.title, bx + 3, y + 4, { width: col.width - 6 });
		bx += col.width;
	});
	y += 16;
	rows.forEach((row, index) => {
		const h = 15;
		if (y + h > pageBottom()) {
			doc.addPage();
			y = 28;
		}
		const values = {
			no: String(row.no),
			name: row.name,
			unit: displayUnit(row.unit),
			queens: row.queens,
			flag: row.queensOverride ? "Today override" : "Standing sheet",
		};
		bx = left;
		const alt = index % 2 === 0;
		benchCols.forEach((col) => {
			const fill = col.key === "queens" ? (row.queensOverride ? C.yellow : C.blueCell) : alt ? C.rowAlt : C.white;
			const color = col.key === "queens" ? C.navy : C.ink;
			doc.rect(bx, y, col.width, h).fill(fill);
			doc.fillColor(color).font(col.key === "queens" || col.key === "name" ? "DejaVu-Bold" : "DejaVu").fontSize(6.2).text(
				String(values[col.key]),
				bx + 3,
				y + 3.5,
				{ width: col.width - 6, lineBreak: false },
			);
			bx += col.width;
		});
		y += h;
	});
	y += 6;
	doc.fillColor(C.muted).font("DejaVu-Oblique").fontSize(6.2).text(
		`Figure A1: Client Benchmark Reference Sheet integrated with ${auditStamp} daily overrides${
			overrideNames.length ? ` (${overrideNames.join(", ")})` : ""
		}.`,
		left,
		y,
		{ width },
	);
	y = doc.y + 12;

	ensureSpace(40);
	doc.rect(left, y, width, 16).fill(C.section);
	doc.rect(left, y, 5, 16).fill(C.blue);
	doc.fillColor(C.ink).font("DejaVu-Bold").fontSize(7).text(
		"APPENDIX B: GEO-TAGGED FIELD PHOTOS & AUDIO RECORDING VERIFICATION LOG",
		left + 10,
		y + 4.5,
		{ width: width - 16, lineBreak: false },
	);
	y += 18;

	const eCols = [
		{ key: "location", title: "Location", width: width * 0.24 },
		{ key: "proof", title: "Media Type", width: width * 0.26 },
		{ key: "gps", title: "Timestamp & GPS Coordinates", width: width * 0.24 },
		{ key: "audio", title: "Security / Access Notes", width: width * 0.26 },
	];
	const drawEvidenceHeader = () => {
		ensureSpace(36);
		let ex = left;
		doc.rect(left, y, width, 20).fill(C.tableHead);
		eCols.forEach((col) => {
			doc.fillColor(C.white).font("DejaVu-Bold").fontSize(6).text(col.title, ex + 4, y + 5, {
				width: col.width - 8,
			});
			ex += col.width;
		});
		y += 20;
	};
	drawEvidenceHeader();

	const evidenceRows = (model.notes?.evidence || []).length
		? model.notes.evidence
		: [{ location: "—", proof: "No field evidence rows captured.", gps: "—", audio: "—" }];

	evidenceRows.forEach((row, index) => {
		const texts = {
			location: row.location || "—",
			proof: row.proof || "—",
			gps: row.gps || "—",
			audio: row.audio || "—",
		};
		doc.font("DejaVu").fontSize(6);
		const rh = Math.max(
			24,
			Math.max(...eCols.map((col) => doc.heightOfString(String(texts[col.key]), { width: col.width - 8 }))) + 8,
		);
		if (y + rh > pageBottom()) {
			doc.addPage();
			y = 28;
			drawEvidenceHeader();
		}
		let ex = left;
		const alt = index % 2 === 0;
		eCols.forEach((col) => {
			doc.rect(ex, y, col.width, rh).fill(alt ? C.rowAlt : C.white);
			doc.fillColor(C.ink).font("DejaVu").fontSize(6).text(String(texts[col.key]), ex + 4, y + 5, {
				width: col.width - 8,
				height: rh - 8,
			});
			ex += col.width;
		});
		y += rh;
	});

	y += 12;
	ensureSpace(70);
	doc.rect(left, y, width, 16).fill(C.section);
	doc.rect(left, y, 5, 16).fill(C.blue);
	doc.fillColor(C.ink).font("DejaVu-Bold").fontSize(7).text(
		"APPENDIX C: MYSTERY SHOPPING FISCAL INVOICES / ERCA VOUCHERS",
		left + 10,
		y + 4.5,
		{ width: width - 16, lineBreak: false },
	);
	y += 20;

	const invoices = (model.invoices || []).length
		? model.invoices
		: [
				{
					store: primaryName,
					invoiceNo: "not recorded",
					lines: [],
					totalEtb: null,
					note: plainText(model.notes?.purchases || "No mystery shopping fiscal invoice was recorded."),
				},
			];
	invoices.forEach((invoice) => {
		ensureSpace(48);
		doc.fillColor(C.ink).font("DejaVu-Bold").fontSize(6.6).text(
			`Store Name: ${invoice.store || "—"}`,
			left,
			y,
			{ width },
		);
		y = doc.y + 2;
		doc.fillColor(C.ink).font("DejaVu").fontSize(6.3).text(
			`FS/Invoice No.: ${invoice.invoiceNo || "not recorded"}`,
			left,
			y,
			{ width },
		);
		y = doc.y + 2;
		doc.fillColor(C.muted).font("DejaVu").fontSize(6.1).text(plainText(invoice.note || ""), left, y, { width });
		y = doc.y + 6;

		const rCols = [
			{ key: "name", title: "Itemized Weights & Prices", width: width * 0.4 },
			{ key: "unit", title: "Weight / Unit", width: width * 0.2 },
			{ key: "price", title: "Price (ETB)", width: width * 0.18 },
			{ key: "note", title: "Receipt Note", width: width * 0.22 },
		];
		ensureSpace(36);
		let rx = left;
		doc.rect(left, y, width, 16).fill(C.tableHead);
		rCols.forEach((col) => {
			doc.fillColor(C.white).font("DejaVu-Bold").fontSize(6).text(col.title, rx + 3, y + 4, { width: col.width - 6 });
			rx += col.width;
		});
		y += 16;
		const lines = (invoice.lines || []).length
			? invoice.lines
			: [{ name: "No itemized fiscal invoice lines recorded", unit: "—", price: "—", note: "—" }];
		lines.forEach((row, index) => {
			const rh = 16;
			if (y + rh > pageBottom()) {
				doc.addPage();
				y = 28;
			}
			rx = left;
			rCols.forEach((col) => {
				doc.rect(rx, y, col.width, rh).fill(index % 2 === 0 ? C.rowAlt : C.white);
				doc.fillColor(C.ink).font(col.key === "price" ? "DejaVu-Bold" : "DejaVu").fontSize(6.1).text(
					String(row[col.key] || "—"),
					rx + 3,
					y + 3.5,
					{ width: col.width - 6, align: col.key === "price" ? "right" : "left" },
				);
				rx += col.width;
			});
			y += rh;
		});
		y += 4;
		doc.fillColor(C.navy).font("DejaVu-Bold").fontSize(7).text(
			`Total ETB paid: ${invoice.totalEtb == null ? "—" : Number(invoice.totalEtb).toFixed(2)}`,
			left,
			y,
			{ width },
		);
		y += 16;
	});

	const range = doc.bufferedPageRange();
	for (let i = range.start; i < range.start + range.count; i += 1) {
		doc.switchToPage(i);
		doc.page.margins.bottom = 0;
		const fy = doc.page.height - 24;
		doc.fillColor(C.muted).font("DejaVu").fontSize(6.4).text(
			`Aires Business Intelligence Platform — Confidential Competitor Audit (${auditStamp})`,
			left,
			fy,
			{ width: width - 70, lineBreak: false },
		);
		doc.text(`Page ${i - range.start + 1} of ${range.count}`, left + width - 70, fy, {
			width: 70,
			align: "right",
			lineBreak: false,
		});
	}

	return pdfBuffer(doc);
};
