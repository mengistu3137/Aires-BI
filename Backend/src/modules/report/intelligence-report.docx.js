import { bulletLines, formatAdvisory, parseMarkup, plainText } from "./intelligence-report.markup.js";
import { renderIntelligenceChartPngs } from "./intelligence-report.chart-png.js";
import {
	AlignmentType,
	BorderStyle,
	Document,
	Footer,
	Header,
	ImageRun,
	Packer,
	PageNumber,
	PageOrientation,
	Paragraph,
	Table,
	TableCell,
	TableLayoutType,
	TableRow,
	TextRun,
	VerticalAlign,
	WidthType,
} from "docx";

const FONT = "DejaVu Sans";

const line = (color = "CBD5E1", size = 4) => ({
	style: BorderStyle.SINGLE,
	size,
	color,
});

const borders = (color = "CBD5E1", size = 6) => ({
	top: line(color, size),
	bottom: line(color, size),
	left: line(color, size),
	right: line(color, size),
});

const tableBorders = {
	...borders("CBD5E1", 6),
	insideHorizontal: line("CBD5E1", 6),
	insideVertical: line("CBD5E1", 6),
};

const run = (text, { bold = false, color = "1E293B", size = 15, italics = false, font = FONT } = {}) =>
	new TextRun({ text: String(text ?? "—"), bold, italics, font, size, color });

const para = (text, opts = {}) =>
	new Paragraph({
		alignment: opts.align || AlignmentType.LEFT,
		spacing: { before: opts.before || 0, after: opts.after || 0 },
		children: [run(text, opts)],
	});

const displayUnit = (unit) => {
	const raw = String(unit || "").trim();
	if (!raw) return "—";
	if (/^kgs?$/i.test(raw)) return "1 Kg";
	if (/^pcs?$/i.test(raw) || /^pc$/i.test(raw) || /^crate$/i.test(raw)) return "1 Pc";
	return raw;
};

const cell = (text, opts = {}) =>
	new TableCell({
		width: opts.width ? { size: opts.width, type: WidthType.DXA } : undefined,
		columnSpan: opts.span,
		shading: opts.fill ? { type: "clear", fill: opts.fill } : undefined,
		margins: { top: opts.pad ?? 40, bottom: opts.pad ?? 40, left: 60, right: 60 },
		verticalAlign: VerticalAlign.CENTER,
		borders: opts.borders || borders(opts.border || "CBD5E1"),
		children: [
			new Paragraph({
				alignment: opts.align || AlignmentType.LEFT,
				children: [
					run(text, {
						bold: opts.bold,
						color: opts.color || (opts.fill === "003876" ? "FFFFFF" : "1E293B"),
						size: opts.size || 14,
						italics: opts.italics,
					}),
				],
			}),
		],
	});

const isQuiet = (value) =>
	/^(Out of Stock|OOS\s*[–-]\s*Out of Stock|Not Avail\.|Not Found|N\/F|N\/A|N\/A\s*[–-]\s*(Not Carried|Unit Mismatch)|—|-)$/i.test(
		String(value || "").trim(),
	);

const sectionTitle = (text) =>
	para(text, { bold: true, color: "003876", size: 18, before: 160, after: 80 });

const banner = (model) => {
	const stores = (model.stores || []).map((store) => store.name).join(", ") || "—";
	return new Table({
		width: { size: 100, type: WidthType.PERCENTAGE },
		rows: [
			new TableRow({
				children: [
					new TableCell({
						width: { size: 68, type: WidthType.PERCENTAGE },
						shading: { type: "clear", fill: "FFFFFF" },
						margins: { top: 80, bottom: 80, left: 80, right: 80 },
						borders: {
							top: line("FFFFFF", 2),
							left: line("FFFFFF", 2),
							right: line("FFFFFF", 2),
							bottom: line("004E9E", 16),
						},
						children: [
							para(model.title || "PRICE INTELLIGENCE & COMPETITOR ANALYSIS DASHBOARD", {
								bold: true,
								color: "003876",
								size: 26,
							}),
							para(model.subtitle || "Carrefour / Queen's Supermarket Ethiopia — Field Audit", {
								color: "64748B",
								size: 16,
								before: 40,
							}),
							para(`Target stores: ${stores}`, { color: "1E293B", size: 14, before: 40 }),
							para(`Audit window: ${model.auditWindow || "—"}`, { color: "1E293B", size: 14, before: 20 }),
						],
					}),
					new TableCell({
						width: { size: 32, type: WidthType.PERCENTAGE },
						shading: { type: "clear", fill: "FFFFFF" },
						margins: { top: 80, bottom: 80, left: 80, right: 80 },
						borders: {
							top: line("FFFFFF", 2),
							left: line("FFFFFF", 2),
							right: line("FFFFFF", 2),
							bottom: line("004E9E", 16),
						},
						children: [
							para(`AUDIT DATE: ${String(model.auditDateCompact || model.auditDate || "").toUpperCase()}`, {
								bold: true,
								color: "004E9E",
								size: 14,
								align: AlignmentType.RIGHT,
							}),
							para("Prepared by Aries Communication PLC", {
								bold: true,
								color: "003876",
								size: 13,
								before: 60,
								align: AlignmentType.RIGHT,
							}),
							para(`Platform: ${model.platform || "#Arise BI Intelligence"}`, {
								color: "64748B",
								size: 13,
								before: 20,
								align: AlignmentType.RIGHT,
							}),
						],
					}),
				],
			}),
		],
	});
};

const metaTable = (model) => {
	const pairs = [
		["Client Entity:", "Carrefour / Queen's Supermarket Ethiopia", "Field Auditors:", (model.auditors || []).join(", ") || "—"],
		[
			"Target Markets:",
			(model.stores || []).map((store) => store.name).join(", ") || "—",
			"Competitor Analysis:",
			(model.auditors || []).join(" & ") || "—",
		],
		["Audit Window:", model.auditWindow || model.periodName || "—", "Software & BI Lead:", "Aires Business Intelligence Platform"],
	];
	return new Table({
		width: { size: 100, type: WidthType.PERCENTAGE },
		borders: tableBorders,
		rows: pairs.map(
			(row) =>
				new TableRow({
					children: [
						cell(row[0], { bold: true, fill: "F8FAFC", color: "64748B", size: 14, width: 1800 }),
						cell(row[1], { fill: "FFFFFF", color: "1E293B", size: 14, width: 3200 }),
						cell(row[2], { bold: true, fill: "F8FAFC", color: "64748B", size: 14, width: 1800 }),
						cell(row[3], { fill: "FFFFFF", color: "1E293B", size: 14, width: 3200 }),
					],
				}),
		),
	});
};

const cardRow = (cards) =>
	new Table({
		width: { size: 100, type: WidthType.PERCENTAGE },
		rows: [
			new TableRow({
				children: cards.map(
					(card) =>
						new TableCell({
							width: { size: 25, type: WidthType.PERCENTAGE },
							shading: { type: "clear", fill: "F8FAFC" },
							margins: { top: 80, bottom: 80, left: 80, right: 80 },
							borders: {
								top: line("003876", 16),
								bottom: line("CBD5E1", 6),
								left: line("CBD5E1", 6),
								right: line("CBD5E1", 6),
							},
							children: [
								para(card.value, {
									bold: true,
									color: card.tone === "good" ? "0D8A4E" : card.tone === "alert" ? "E30613" : "003876",
									size: 22,
									align: AlignmentType.CENTER,
								}),
								para(card.label, { bold: true, color: "64748B", size: 12, before: 40, align: AlignmentType.CENTER }),
							],
						}),
				),
			}),
		],
	});

const fieldAuditPriceTable = (model) => {
	const stores = (model.stores || []).slice(0, 3);
	const storeCount = Math.max(stores.length, 1);
	const total = 10680;
	const no = 420;
	const unit = 700;
	const queens = 1200;
	const variance = 900;
	const notes = 1600;
	let item = 1500;
	let storeW = Math.floor((total - (no + item + unit + queens + variance + notes)) / storeCount);
	while (storeW < 780 && item > 1100) {
		item -= 60;
		storeW = Math.floor((total - (no + item + unit + queens + variance + notes)) / storeCount);
	}
	const widths = [no, item, unit, queens, ...Array.from({ length: storeCount }, () => storeW), variance, notes];
	widths[1] += total - widths.reduce((sum, value) => sum + value, 0);
	const headers = [
		"#",
		"Product Name (SKU)",
		"Unit",
		"Carrefour / Queen's Benchmark",
		...stores.map((store) => store.name),
		"Var. vs Primary",
		"Substitute / Field Grade Notes",
	];
	const headerRow = new TableRow({
		tableHeader: true,
		children: headers.map((title, index) =>
			cell(title, {
				bold: true,
				fill: "003876",
				color: "FFFFFF",
				size: 11,
				width: widths[index],
				align: AlignmentType.CENTER,
			}),
		),
	});

	let category = "";
	let stripe = 0;
	const dataRows = [];
	for (const row of model.rows) {
		if (row.category !== category) {
			category = row.category;
			stripe = 0;
			dataRows.push(
				new TableRow({
					children: [
						cell(String(category).toUpperCase(), {
							bold: true,
							fill: "DBEAFE",
							color: "003876",
							size: 13,
							span: headers.length,
						}),
					],
				}),
			);
		}
		const alt = stripe % 2 === 0;
		stripe += 1;
		const cells = stores.map((store) => {
			const match = (row.cells || []).find((item) => item.storeId === store.id);
			return match?.label || "—";
		});
		const values = [
			String(row.no),
			row.name,
			displayUnit(row.unit),
			row.queens,
			...cells,
			row.primaryVarianceLabel || "—",
			row.stock || "—",
		];
		dataRows.push(
			new TableRow({
				children: values.map((value, index) => {
					const queensCol = index === 3;
					const varCol = index === values.length - 2;
					const notesCol = index === values.length - 1;
					const priceCol = index >= 3 && index < values.length - 2;
					const quiet = !queensCol && !varCol && index > 3 && isQuiet(value);
					const varianceColor = String(value).startsWith("-")
						? "0D8A4E"
						: String(value).startsWith("+")
							? "E30613"
							: "1E293B";
					const quietFill = /Unit Mismatch/i.test(String(value))
						? "FEF3C7"
						: /Out of Stock/i.test(String(value))
							? "FEE2E2"
							: quiet
								? "E2E8F0"
								: null;
					return cell(value, {
						bold: queensCol || varCol || index === 1 || priceCol || quiet,
						fill: queensCol ? (row.queensOverride ? "FEF9C3" : "EFF6FF") : quietFill || (alt ? "F8FAFC" : "FFFFFF"),
						color: queensCol
							? "003876"
							: varCol
								? varianceColor
								: quiet
									? /Unit Mismatch/i.test(String(value))
										? "B45309"
										: /Out of Stock/i.test(String(value))
											? "B91C1C"
											: "334155"
									: "1E293B",
						size: notesCol ? 11 : 12,
						width: widths[index],
						align: priceCol || varCol ? AlignmentType.RIGHT : index === 1 || notesCol ? AlignmentType.LEFT : AlignmentType.CENTER,
					});
				}),
			}),
		);
	}

	return new Table({
		width: { size: total, type: WidthType.DXA },
		columnWidths: widths,
		layout: TableLayoutType.FIXED,
		borders: tableBorders,
		rows: [headerRow, ...dataRows],
	});
};

const richRuns = (text, size = 16) => {
	const runs = parseMarkup(text);
	return (runs.length ? runs : [{ text: "—", bold: false, italic: false }]).map((part) =>
		run(part.text, { bold: part.bold, italics: part.italic, size, color: "1E293B" }),
	);
};

const bulletParagraphs = (text) => {
	const lines = bulletLines(text);
	if (!lines.length) return [para("—", { size: 16 })];
	return lines.map(
		(item) =>
			new Paragraph({
				spacing: { after: 80 },
				children: [run("•  ", { size: 16, color: "1E293B" }), ...richRuns(item)],
			}),
	);
};

const substituteTable = (model) => {
	const headers = [
		"Missing Benchmark SKU",
		"Competitor Store",
		"Observed Substitute Brand & Unit",
		"Substitute Price (ETB)",
		"Receipt / Audit Ref",
	];
	const rows = (model.substitutes || []).length
		? model.substitutes
		: [{ sku: "—", store: "—", substitute: "No substitute observations were recorded.", price: "—", ref: "—" }];
	return new Table({
		width: { size: 100, type: WidthType.PERCENTAGE },
		borders: tableBorders,
		rows: [
			new TableRow({
				children: headers.map((title) =>
					cell(title, { bold: true, fill: "003876", color: "FFFFFF", size: 12, align: AlignmentType.CENTER }),
				),
			}),
			...rows.map(
				(row, index) =>
					new TableRow({
						children: [row.sku, row.store, row.substitute, row.price, row.ref].map((value, col) =>
							cell(value || "—", {
								bold: col === 3,
								fill: index % 2 === 0 ? "F8FAFC" : "FFFFFF",
								size: 12,
								align: col === 3 ? AlignmentType.RIGHT : AlignmentType.LEFT,
							}),
						),
					}),
			),
		],
	});
};

const simpleTable = (headers, rows, aligns = []) =>
	new Table({
		width: { size: 100, type: WidthType.PERCENTAGE },
		borders: tableBorders,
		rows: [
			new TableRow({
				tableHeader: true,
				children: headers.map((title) =>
					cell(title, { bold: true, fill: "003876", color: "FFFFFF", size: 12, align: AlignmentType.CENTER }),
				),
			}),
			...rows.map(
				(values, index) =>
					new TableRow({
						children: values.map((value, col) => {
							const item = value && typeof value === "object" ? value : { text: value };
							return cell(item.text || "—", {
								fill: item.fill || (index % 2 === 0 ? "F8FAFC" : "FFFFFF"),
								color: item.color || "1E293B",
								bold: Boolean(item.bold),
								size: 12,
								align: aligns[col] || AlignmentType.LEFT,
							});
						}),
					}),
			),
		],
	});

const chartImage = (png, height) =>
	new Paragraph({
		spacing: { before: 80, after: 120 },
		children: [
			new ImageRun({
				type: "png",
				data: png,
				transformation: { width: 640, height },
			}),
		],
	});

const footer = () =>
	new Footer({
		children: [
			new Paragraph({
				children: [
					run("Aires Business Intelligence Platform | Carrefour / Queen's Supermarket Ethiopia    Page ", {
						size: 14,
						color: "64748B",
					}),
					new TextRun({ children: [PageNumber.CURRENT], font: FONT, size: 14, color: "64748B" }),
					run(" of ", { size: 14, color: "64748B" }),
					new TextRun({ children: [PageNumber.TOTAL_PAGES], font: FONT, size: 14, color: "64748B" }),
				],
			}),
		],
	});

export const buildIntelligenceDocx = async (model) => {
	const page = {
		size: { orientation: PageOrientation.PORTRAIT, width: 11906, height: 16838 },
		margin: { top: 680, bottom: 680, left: 794, right: 794 },
	};
	const charts = model.includeGraphs ? renderIntelligenceChartPngs(model) : null;
	const cards = (model.fieldKpis || []).map((kpi) => ({
		label: kpi.label,
		value: kpi.value,
		tone: kpi.tone,
	}));
	const benchmarkRows = (model.rows || []).map((row) => [
		String(row.no),
		row.name,
		displayUnit(row.unit),
		{ text: row.queens, fill: row.queensOverride ? "FEF9C3" : "EFF6FF", color: "003876", bold: true },
		row.queensOverride ? "Override" : "Standing sheet",
	].map((value) => (typeof value === "string" ? value : value)));
	const evidenceRows = (model.notes?.evidence || []).length
		? model.notes.evidence.map((row) => [row.location, row.proof, row.gps, row.audio])
		: [["—", "No field evidence rows captured.", "—", "—"]];
	const invoiceBlocks = (model.invoices || []).flatMap((invoice) => [
		para(`Store Name: ${invoice.store || "—"}`, { bold: true, size: 15, before: 80 }),
		para(`FS/Invoice No.: ${invoice.invoiceNo || "not recorded"}`, { size: 14 }),
		para(plainText(invoice.note || ""), { size: 13, color: "64748B", after: 60 }),
		simpleTable(
			["Itemized Weights & Prices", "Weight / Unit", "Price (ETB)", "Receipt Note"],
			(invoice.lines || []).length
				? invoice.lines.map((line) => [line.name, line.unit, line.price, line.note])
				: [["No itemized fiscal invoice lines recorded", "—", "—", "—"]],
			[AlignmentType.LEFT, AlignmentType.CENTER, AlignmentType.RIGHT, AlignmentType.LEFT],
		),
		para(`Total ETB paid: ${invoice.totalEtb == null ? "—" : Number(invoice.totalEtb).toFixed(2)}`, {
			bold: true,
			color: "003876",
			size: 15,
			before: 60,
		}),
	]);

	const doc = new Document({
		sections: [
			{
				properties: { page },
				headers: { default: new Header({ children: [new Paragraph("")] }) },
				footers: { default: footer() },
				children: [
					banner(model),
					new Paragraph({ spacing: { before: 140 } }),
					metaTable(model),
					new Paragraph({ spacing: { before: 140 } }),
					cardRow(cards),
					para(model.executiveSummary || "", { size: 15, color: "1E293B", before: 100, after: 80 }),
					sectionTitle("PRIMARY EXACT-MATCH PRICE COMPARISON MATRIX"),
					fieldAuditPriceTable(model),
					sectionTitle("ANNEX I: MARKET ALTERNATIVE & SUBSTITUTE OBSERVATIONS (NON-COMPARATIVE)"),
					new Table({
						width: { size: 100, type: WidthType.PERCENTAGE },
						rows: [
							new TableRow({
								children: [
									cell(
										"Note: Substitute items below were recorded via Mystery Shopping for market awareness only and are excluded from Carrefour / Queen's direct price-index calculations.",
										{ fill: "EFF6FF", color: "1E293B", size: 13 },
									),
								],
							}),
						],
					}),
					new Paragraph({ spacing: { before: 80 } }),
					substituteTable(model),
					...(charts
						? [
								sectionTitle("PRICE COMPARISON GRAPHS"),
								para("Green bars mark Carrefour cheaper than the competitor. Red bars mark Carrefour higher than the competitor.", {
									size: 13,
									color: "64748B",
								}),
								chartImage(charts.category, 210),
								chartImage(charts.sku, 220),
								chartImage(charts.variance, 300),
							]
						: []),
					sectionTitle("KEY MARKET INTELLIGENCE"),
					new Paragraph({
						spacing: { after: 80 },
						children: richRuns(formatAdvisory(model.notes?.advisory), 16),
					}),
					para("Key Market Observations", { bold: true, color: "003876", size: 16, before: 80, after: 60 }),
					...bulletParagraphs(model.notes?.observations),
					sectionTitle("APPENDIX A: CLIENT BENCHMARK REFERENCE SHEET"),
					simpleTable(
						["#", "Product Name (SKU)", "Unit", "Queens / Carrefour Benchmark", "Sheet Status"],
						benchmarkRows,
					),
					sectionTitle("APPENDIX B: GEO-TAGGED FIELD PHOTOS & AUDIO RECORDING VERIFICATION LOG"),
					simpleTable(
						["Location", "Media Type", "Timestamp & GPS Coordinates", "Security / Access Notes"],
						evidenceRows,
					),
					sectionTitle("APPENDIX C: MYSTERY SHOPPING FISCAL INVOICES / ERCA VOUCHERS"),
					...invoiceBlocks,
				],
			},
		],
	});

	return Packer.toBuffer(doc);
};
