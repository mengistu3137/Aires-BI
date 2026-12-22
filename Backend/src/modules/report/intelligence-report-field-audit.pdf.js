import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import PDFDocument from "pdfkit";
import { bulletLines, parseMarkup, plainText } from "./intelligence-report.markup.js";
import { drawIntelligenceGraphs } from "./intelligence-report.charts.js";

const fontsDir = path.join(path.dirname(fileURLToPath(import.meta.url)), "fonts");
const uploadsRoot = path.join(path.dirname(fileURLToPath(import.meta.url)), "../../uploads");

/** Visual system from the Dec 18 daily field-audit dashboard sample. */
const C = {
	page: "#0B1220",
	header: "#121A2B",
	ink: "#0F172A",
	white: "#FFFFFF",
	muted: "#94A3B8",
	label: "#475569",
	blue: "#38BDF8",
	bluePill: "#2563EB",
	yellow: "#FDE68A",
	blueCell: "#DBEAFE",
	rowAlt: "#0B1220",
	grid: "#334155",
	green: "#16A34A",
	red: "#DC2626",
	section: "#F8FAFC",
	findingBorder: "#38BDF8",
	recBorder: "#F59E0B",
	tableHead: "#1E293B",
	queensHead: "#1D4ED8",
	category: "#DBEAFE",
	quiet: "#94A3B8",
	kpi: ["#2563EB", "#D97706", "#059669", "#111827"],
};

const isQuiet = (value) =>
	/^(Out of Stock|Not Avail\.?|Not Found|N\/F|N\/A|—|-)$/i.test(String(value || "").trim());

const displayQuiet = (value) => {
	const text = String(value || "").trim();
	if (/^N\/F$/i.test(text)) return "Not Found";
	if (/^Not Avail\.?$/i.test(text)) return "Not Avail.";
	return text || "—";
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

const storeColumnTitle = (store, primary) => {
	if (primary && store.id === primary.id) return "Fresh\nCorner (VAT\nIncl.)";
	if (/fresh\s*corner/i.test(store.name || "")) return "Fresh\nCorner (VAT\nIncl.)";
	const short = String(store.name || "Market")
		.replace(/\s+-\s+.*$/, "")
		.replace(/Vegetable\s+/i, "")
		.trim();
	return short || store.name;
};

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
 * Letter portrait daily dashboard matching the Dec 18 Price Intelligence sample.
 */
export const buildFieldAuditIntelligencePdf = (model) => {
	const doc = new PDFDocument({
		size: "LETTER",
		layout: "portrait",
		margins: { top: 28, bottom: 32, left: 28, right: 28 },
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

	const left = 28;
	const width = doc.page.width - 56;
	const pageBottom = () => doc.page.height - 30;
	let y = 26;

	let matrixOpen = false;
	const ensureSpace = (needed) => {
		if (y + needed <= pageBottom()) return false;
		doc.addPage();
		y = 26;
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

	const headerH = 78;
	doc.roundedRect(left, y, width, headerH, 4).fill(C.header);
	doc.fillColor(C.white).font("DejaVu-Bold").fontSize(15).text(
		"PRICE INTELLIGENCE & COMPETITOR",
		left + 14,
		y + 12,
		{ width: width - 188, lineBreak: false },
	);
	doc.text("ANALYSIS DASHBOARD", left + 14, y + 30, { width: width - 188, lineBreak: false });
	doc.fillColor("#CBD5E1").font("DejaVu").fontSize(7.2).text(
		`Carrefour / Queen's Supermarket Ethiopia — ${cadenceLabel} Fresh Product Field Audit (SKUs 1–${skuCount})`,
		left + 14,
		y + 50,
		{ width: width - 188 },
	);

	const pillW = 148;
	const pillH = 18;
	const pillX = left + width - pillW - 12;
	doc.roundedRect(pillX, y + 14, pillW, pillH, 9).fill(C.bluePill);
	doc.fillColor(C.white).font("DejaVu-Bold").fontSize(6.8).text(
		`AUDIT DATE: ${String(auditStamp).toUpperCase()}`,
		pillX,
		y + 18.5,
		{ width: pillW, align: "center", lineBreak: false },
	);
	doc.fillColor(C.muted).font("DejaVu").fontSize(6.6).text(
		`Platform: ${model.platform || "#Arise BI Intelligence"}`,
		pillX - 10,
		y + 38,
		{ width: pillW + 10, align: "right" },
	);
	y += headerH + 8;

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
		doc.roundedRect(x, y, kpiW, kpiH, 3).fill(C.white);
		doc.fillColor(C.kpi[i] || C.ink).font("DejaVu-Bold").fontSize(String(kpi.value).length > 14 ? 9.5 : 12).text(kpi.value, x + 4, y + 8, {
			width: kpiW - 8,
			align: "center",
		});
		doc.fillColor(C.label).font("DejaVu").fontSize(5.5).text(kpi.label, x + 6, y + 34, {
			width: kpiW - 12,
			align: "center",
		});
	});
	y += kpiH + 8;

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
		? `Legend: Yellow Highlight = Today's ${auditStamp} Benchmark Override (${overrideNames.join(", ")}). Blue Highlight = standing Queens benchmark sheet value. Grey Highlight = out of stock / not found. Variance = Benchmark minus Fresh Corner (negative means Carrefour/Queen's is cheaper).`
		: `Legend: Yellow Highlight = Queens/Carrefour benchmark override on this audit date. Blue Highlight = standing Queens benchmark sheet value. Grey Highlight = out of stock / not found. Variance = Benchmark minus Fresh Corner (negative means Carrefour/Queen's is cheaper).`;
	doc.fillColor("#E2E8F0").font("DejaVu-Oblique").fontSize(6.2).text(legend, left, y, { width });
	y = doc.y + 8;

	const colNo = 18;
	const colUnit = 36;
	const colQueens = 58;
	const colVar = 48;
	const colName = 92;
	const remaining = width - colNo - colName - colUnit - colQueens - colVar;
	const storeW = stores.length ? remaining / (stores.length + 1.2) : remaining / 2;
	const colNotes = remaining - storeW * stores.length;
	const columns = [
		{ key: "no", title: "#", width: colNo, align: "center" },
		{ key: "name", title: "Product Name (SKU)", width: colName, align: "left" },
		{ key: "unit", title: "Unit", width: colUnit, align: "center" },
		{ key: "queens", title: "Carrefour /\nQueen's\nBenchmark", width: colQueens, align: "center" },
		...stores.map((store) => ({
			key: store.id,
			title: storeColumnTitle(store, primary),
			width: storeW,
			align: "center",
		})),
		{ key: "variance", title: "Var. vs\nFresh\nCorner", width: colVar, align: "center" },
		{ key: "notes", title: "Substitute / Field\nGrade Notes", width: colNotes, align: "left" },
	];

	const drawTableHeader = () => {
		const h = 34;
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
		doc.fillColor("#1D4ED8").font("DejaVu-Bold").fontSize(6.6).text(label, left + 4, y + 3.4, {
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
			variance:
				row.primaryVarianceLabel === "N/A" && row.queens && row.queens !== "—"
					? "Sub."
					: row.primaryVarianceLabel || "—",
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
		const h = Math.max(24, nameH + 10, noteH + 10);

		if (y + h > pageBottom()) {
			doc.addPage();
			y = 26;
			drawTableHeader();
		}

		const alt = rowIndex % 2 === 1;
		let x = left;
		columns.forEach((col) => {
			let fill = alt ? C.rowAlt : C.white;
			let textColor = alt ? C.white : C.ink;
			if (col.key === "queens") {
				fill = row.queensOverride ? C.yellow : C.blueCell;
				textColor = row.queensOverride ? "#92400E" : "#1D4ED8";
			}
			doc.rect(x, y, col.width, h).fill(fill);

			const cellText = String(values[col.key] ?? "—");
			if (col.key === "variance") {
				if (cellText.startsWith("+")) textColor = C.green;
				else if (cellText.startsWith("-")) textColor = C.red;
				else if (cellText === "Sub." || cellText === "N/A") textColor = C.blue;
			} else if (col.key !== "queens" && isQuiet(cellText)) {
				textColor = C.quiet;
			}

			doc.fillColor(textColor)
				.font(
					col.key === "name" || col.key === "no" || col.key === "queens" || col.key === "variance"
						? "DejaVu-Bold"
						: isQuiet(cellText)
							? "DejaVu-Oblique"
							: "DejaVu",
				)
				.fontSize(col.key === "notes" ? 5.9 : 6.7)
				.text(cellText, x + 3, y + 5, {
					width: col.width - 6,
					align: col.align,
					height: h - 7,
				});
			x += col.width;
		});
		doc.strokeColor(C.grid).lineWidth(0.35).rect(left, y, width, h).stroke();
		y += h;
	});
	matrixOpen = false;

	if (model.includeGraphs) {
		doc.addPage();
		y = 26;
		drawIntelligenceGraphs(doc, model, { left, width, pageTop: 26, dark: true });
	}

	doc.addPage();
	y = 26;
	doc.rect(left, y, width, 22).fill(C.section);
	doc.rect(left, y, 5, 22).fill(C.blue);
	doc.fillColor(C.ink).font("DejaVu-Bold").fontSize(8).text(
		"2. KEY MARKET INTELLIGENCE, TAX STRUCTURE & OPERATIONAL RECOMMENDATIONS",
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
	y = 26;
	doc.roundedRect(left, y, width, 48, 4).fill(C.header);
	doc.fillColor(C.white).font("DejaVu-Bold").fontSize(12).text(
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
			y = 26;
		}
		const values = {
			no: String(row.no),
			name: row.name,
			unit: displayUnit(row.unit),
			queens: row.queens,
			flag: row.queensOverride ? "Today override" : "Standing sheet",
		};
		bx = left;
		const alt = index % 2 === 1;
		benchCols.forEach((col) => {
			const fill = col.key === "queens" ? (row.queensOverride ? C.yellow : C.blueCell) : alt ? C.rowAlt : C.white;
			const color =
				col.key === "queens"
					? row.queensOverride
						? "#92400E"
						: "#1D4ED8"
					: alt
						? C.white
						: C.ink;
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
	doc.fillColor("#CBD5E1").font("DejaVu-Oblique").fontSize(6.2).text(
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
		{ key: "location", title: "Location / Site", width: width * 0.24 },
		{ key: "proof", title: "Evidence File / Media Type", width: width * 0.26 },
		{ key: "gps", title: "Timestamp & Coordinates", width: width * 0.24 },
		{ key: "audio", title: "Audit Verification Details", width: width * 0.26 },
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
			y = 26;
			drawEvidenceHeader();
		}
		let ex = left;
		const alt = index % 2 === 1;
		eCols.forEach((col) => {
			doc.rect(ex, y, col.width, rh).fill(alt ? C.rowAlt : C.white);
			doc.fillColor(alt ? C.white : C.ink).font("DejaVu").fontSize(6).text(String(texts[col.key]), ex + 4, y + 5, {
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
		`APPENDIX C: MYSTERY SHOPPING PURCHASE RECEIPTS (${/fresh/i.test(primaryName) ? "FRESH CORNER" : primaryName.toUpperCase()})`,
		left + 10,
		y + 4.5,
		{ width: width - 16, lineBreak: false },
	);
	y += 20;

	const purchaseText = plainText(
		model.notes?.purchases || "No mystery shopping receipt lines were entered for this audit.",
	);
	doc.fillColor("#E2E8F0").font("DejaVu").fontSize(6.3).text(purchaseText, left, y, { width });
	y = doc.y + 8;

	const receiptRows = rows
		.map((row) => {
			const cell = (row.cells || []).find((item) => item.storeId === primary?.id);
			return {
				name: row.name,
				unit: displayUnit(row.unit),
				price: displayQuiet(cell?.label || "—"),
				note: cell?.note || "—",
			};
		})
		.filter((row) => row.price && row.price !== "—");

	const rCols = [
		{ key: "name", title: "Product Description", width: width * 0.4 },
		{ key: "unit", title: "Unit", width: width * 0.14 },
		{ key: "price", title: "Fresh Corner Price (ETB)", width: width * 0.22 },
		{ key: "note", title: "Field / Receipt Note", width: width * 0.24 },
	];
	ensureSpace(36);
	let rx = left;
	doc.rect(left, y, width, 16).fill(C.tableHead);
	rCols.forEach((col) => {
		doc.fillColor(C.white).font("DejaVu-Bold").fontSize(6).text(col.title, rx + 3, y + 4, { width: col.width - 6 });
		rx += col.width;
	});
	y += 16;
	(receiptRows.length ? receiptRows : [{ name: "—", unit: "—", price: "—", note: "No Fresh Corner prices captured." }]).forEach(
		(row, index) => {
			doc.font("DejaVu").fontSize(6);
			const rh = Math.max(16, doc.heightOfString(String(row.note), { width: rCols[3].width - 6 }) + 6);
			if (y + rh > pageBottom()) {
				doc.addPage();
				y = 26;
			}
			rx = left;
			const alt = index % 2 === 1;
			rCols.forEach((col) => {
				doc.rect(rx, y, col.width, rh).fill(alt ? C.rowAlt : C.white);
				doc.fillColor(alt ? C.white : isQuiet(row[col.key]) ? C.quiet : C.ink)
					.font(col.key === "price" ? "DejaVu-Bold" : "DejaVu")
					.fontSize(6.1)
					.text(String(row[col.key]), rx + 3, y + 3.5, { width: col.width - 6, height: rh - 5 });
				rx += col.width;
			});
			y += rh;
		},
	);

	const range = doc.bufferedPageRange();
	for (let i = range.start; i < range.start + range.count; i += 1) {
		doc.switchToPage(i);
		doc.page.margins.bottom = 0;
		const fy = doc.page.height - 22;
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
