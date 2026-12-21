const SERIES = ["#1D4ED8", "#0F766E", "#D97706", "#0284C7", "#7C3AED", "#DB2777"];

const num = (value) => {
	if (value === null || value === undefined || value === "") return null;
	const n = Number(value);
	return Number.isFinite(n) ? n : null;
};

const shortName = (value, max = 11) => {
	const text = String(value || "").trim();
	return text.length > max ? `${text.slice(0, max - 1)}…` : text;
};

export const chartSeriesFromModel = (model) => {
	const rows = model.rows || [];
	const stores = (model.stores || []).slice(0, 3);
	return [
		{
			name: "Queens / Carrefour",
			color: SERIES[0],
			values: rows.map((row) => num(row.queensValue)),
		},
		...stores.map((store, index) => ({
			name: store.name,
			color: SERIES[index + 1] || SERIES[SERIES.length - 1],
			values: rows.map((row) => {
				const cell = (row.cells || []).find((item) => item.storeId === store.id);
				return num(cell?.price);
			}),
		})),
	];
};

const maxOf = (series) =>
	Math.max(
		1,
		...series.flatMap((item) => item.values.filter((value) => value !== null)),
	);

const drawLegend = (doc, series, x, y, width) => {
	let cx = x;
	series.forEach((item) => {
		doc.rect(cx, y + 1, 8, 8).fill(item.color);
		doc.fillColor("#0F172A").font("DejaVu").fontSize(6).text(shortName(item.name, 22), cx + 11, y, {
			width: 88,
			lineBreak: false,
		});
		cx += 102;
		if (cx > x + width - 90) cx = x;
	});
};

export const drawGroupedPriceChart = (doc, { x, y, w, h, title, rows, series }) => {
	doc.roundedRect(x, y, w, h, 4).fill("#FFFFFF");
	doc.fillColor("#0F172A").font("DejaVu-Bold").fontSize(8).text(title, x + 10, y + 8, {
		width: w - 20,
	});
	drawLegend(doc, series, x + 10, y + 22, w - 20);

	const plotX = x + 40;
	const plotY = y + 40;
	const plotW = w - 52;
	const plotH = h - 78;
	const max = maxOf(series);
	doc.strokeColor("#CBD5E1").lineWidth(0.6);
	doc.moveTo(plotX, plotY).lineTo(plotX, plotY + plotH).stroke();
	doc.moveTo(plotX, plotY + plotH).lineTo(plotX + plotW, plotY + plotH).stroke();

	for (let tick = 0; tick <= 4; tick += 1) {
		const gy = plotY + plotH - (plotH * tick) / 4;
		doc.strokeColor("#E2E8F0").moveTo(plotX, gy).lineTo(plotX + plotW, gy).stroke();
		doc.fillColor("#64748B").font("DejaVu").fontSize(5.5).text(
			String(Math.round((max * tick) / 4)),
			x + 4,
			gy - 3,
			{ width: 32, align: "right", lineBreak: false },
		);
	}

	const count = Math.max(rows.length, 1);
	const groupW = plotW / count;
	const barW = Math.max(1.6, Math.min(7, (groupW - 3) / Math.max(series.length, 1)));

	rows.forEach((row, index) => {
		const gx = plotX + index * groupW + 1.5;
		series.forEach((item, seriesIndex) => {
			const value = item.values[index];
			if (value === null) return;
			const bh = Math.max(1, (value / max) * plotH);
			doc.rect(gx + seriesIndex * barW, plotY + plotH - bh, barW - 0.4, bh).fill(item.color);
		});
		const label = row.skuLabel || (groupW > 48 ? shortName(row.name, 16) : `#${row.no || index + 1}`);
		doc.fillColor("#334155").font("DejaVu").fontSize(5.4).text(label, gx - 1, plotY + plotH + 5, {
			width: Math.max(groupW - 1, 16),
			lineBreak: false,
		});
		if (row.skuLabel && groupW <= 90 && row.name && row.skuLabel !== row.name) {
			doc.fillColor("#64748B").font("DejaVu").fontSize(4.5).text(shortName(row.name, 9), gx - 1, plotY + plotH + 13, {
				width: Math.max(groupW - 1, 16),
				lineBreak: false,
			});
		} else if (!row.skuLabel && groupW <= 48) {
			doc.fillColor("#64748B").font("DejaVu").fontSize(4.5).text(shortName(row.name, 9), gx - 1, plotY + plotH + 13, {
				width: Math.max(groupW - 1, 16),
				lineBreak: false,
			});
		}
	});
};

export const drawVarianceChart = (doc, { x, y, w, h, title, rows, primaryName }) => {
	doc.roundedRect(x, y, w, h, 4).fill("#FFFFFF");
	doc.fillColor("#0F172A").font("DejaVu-Bold").fontSize(8).text(title, x + 10, y + 8, {
		width: w - 20,
	});
	doc.rect(x + 10, y + 22, 8, 8).fill("#16A34A");
	doc.fillColor("#0F172A").font("DejaVu").fontSize(6).text("Queens higher than primary", x + 21, y + 22, {
		lineBreak: false,
	});
	doc.rect(x + 150, y + 22, 8, 8).fill("#DC2626");
	doc.fillColor("#0F172A").font("DejaVu").fontSize(6).text("Queens cheaper than primary", x + 161, y + 22, {
		lineBreak: false,
	});

	const items = rows
		.map((row) => ({
			name: row.name,
			value: num(row.primaryVariance),
		}))
		.filter((row) => row.value !== null)
		.slice(0, 20);

	const plotX = x + 108;
	const plotY = y + 38;
	const plotW = w - 128;
	const plotH = h - 50;
	const maxAbs = Math.max(1, ...items.map((item) => Math.abs(item.value)));
	const mid = plotX + plotW / 2;
	doc.strokeColor("#94A3B8").lineWidth(0.7).moveTo(mid, plotY).lineTo(mid, plotY + plotH).stroke();

	const rowH = items.length ? plotH / items.length : plotH;
	items.forEach((item, index) => {
		const yy = plotY + index * rowH + 1;
		const barH = Math.max(3, rowH - 2);
		const barW = (Math.abs(item.value) / maxAbs) * (plotW / 2 - 4);
		const color = item.value >= 0 ? "#16A34A" : "#DC2626";
		if (item.value >= 0) doc.rect(mid, yy, barW, barH).fill(color);
		else doc.rect(mid - barW, yy, barW, barH).fill(color);
		doc.fillColor("#0F172A").font("DejaVu").fontSize(5.4).text(shortName(item.name, 22), x + 8, yy, {
			width: 98,
			lineBreak: false,
		});
		doc.fillColor(color).font("DejaVu-Bold").fontSize(5.5).text(
			`${item.value > 0 ? "+" : ""}${item.value.toFixed(2)}`,
			x + w - 48,
			yy,
			{ width: 40, align: "right", lineBreak: false },
		);
	});

	doc.fillColor("#64748B").font("DejaVu").fontSize(6).text(
		`Variance = Queens benchmark minus ${primaryName || "primary market"} (ETB)`,
		x + 10,
		y + h - 12,
		{ width: w - 20, lineBreak: false },
	);
};

export const drawIntelligenceGraphs = (doc, model, { left, width, pageTop = 28, dark = true } = {}) => {
	const rows = model.rows || [];
	const series = chartSeriesFromModel(model);
	const primaryName = model.primaryStore?.name || model.stores?.[0]?.name || "primary market";
	const landscape = width > 700;
	const categories = [...new Set(rows.map((row) => row.category || "General"))];
	const shortCategory = (category) => {
		const key = String(category || "").toLowerCase();
		if (/veg/.test(key)) return "Vegetables";
		if (/fruit/.test(key)) return "Fruits";
		if (/dairy|egg|milk/.test(key)) return "Dairy";
		if (/poultry|chicken/.test(key)) return "Poultry";
		if (/meat/.test(key)) return "Meat";
		return category;
	};
	const categoryRows = categories.map((category, index) => ({
		no: index + 1,
		name: shortCategory(category),
		skuLabel: shortCategory(category),
		category,
	}));
	const categorySeries = series.map((item) => ({
		...item,
		values: categories.map((category) => {
			const values = rows
				.map((row, rowIndex) => ((row.category || "General") === category ? item.values[rowIndex] : null))
				.filter((value) => value !== null);
			if (!values.length) return null;
			return Math.round((values.reduce((sum, value) => sum + value, 0) / values.length) * 100) / 100;
		}),
	}));
	const chartH = landscape ? 168 : 188;

	let y = pageTop;
	doc.rect(left, y, width, 22).fill("#F8FAFC");
	doc.rect(left, y, 5, 22).fill("#38BDF8");
	doc.fillColor("#0F172A").font("DejaVu-Bold").fontSize(8).text(
		"PRICE COMPARISON GRAPHS",
		left + 12,
		y + 7,
		{ width: width - 18, lineBreak: false },
	);
	y += 30;

	drawGroupedPriceChart(doc, {
		x: left,
		y,
		w: width,
		h: chartH,
		title: "Average price by category — Queens vs audited stores (ETB)",
		rows: categoryRows,
		series: categorySeries,
	});
	y += chartH + 10;

	const produceIndexes = rows
		.map((row, index) => ({ row, index }))
		.filter(({ row }) => !/meat|poultry|chicken/i.test(String(row.category || "")))
		.slice(0, 12);
	const skuSlice = produceIndexes.map(({ row }) => ({
		...row,
		skuLabel: `#${row.no}`,
	}));
	drawGroupedPriceChart(doc, {
		x: left,
		y,
		w: width,
		h: chartH,
		title: `Produce and dairy SKU prices — ${skuSlice[0]?.name || "items"} to ${skuSlice[skuSlice.length - 1]?.name || "items"}`,
		rows: skuSlice,
		series: series.map((item) => ({
			...item,
			values: produceIndexes.map(({ index }) => item.values[index]),
		})),
	});
	y += chartH + 10;

	const varianceH = landscape
		? Math.min(210, doc.page.height - y - 40)
		: Math.min(250, 52 + Math.min(rows.length, 20) * 9);
	drawVarianceChart(doc, {
		x: left,
		y,
		w: width,
		h: Math.max(140, varianceH),
		title: `Variance vs ${primaryName}`,
		rows: rows.slice(0, 20),
		primaryName,
	});

	return dark;
};
