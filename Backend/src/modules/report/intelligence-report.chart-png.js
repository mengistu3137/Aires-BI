import zlib from "zlib";
import { chartSeriesFromModel } from "./intelligence-report.charts.js";

const FONT = {
	" ": ["00000", "00000", "00000", "00000", "00000", "00000", "00000"],
	"!": ["00100", "00100", "00100", "00100", "00100", "00000", "00100"],
	"'": ["00100", "00100", "01000", "00000", "00000", "00000", "00000"],
	"#": ["01010", "11111", "01010", "01010", "11111", "01010", "00000"],
	"%": ["11001", "11010", "00100", "01000", "01011", "10011", "00000"],
	"(": ["00010", "00100", "01000", "01000", "01000", "00100", "00010"],
	")": ["01000", "00100", "00010", "00010", "00010", "00100", "01000"],
	"+": ["00000", "00100", "00100", "11111", "00100", "00100", "00000"],
	",": ["00000", "00000", "00000", "00000", "00100", "00100", "01000"],
	"-": ["00000", "00000", "00000", "11111", "00000", "00000", "00000"],
	".": ["00000", "00000", "00000", "00000", "00000", "01100", "01100"],
	"/": ["00001", "00010", "00100", "01000", "10000", "00000", "00000"],
	":": ["00000", "01100", "01100", "00000", "01100", "01100", "00000"],
	0: ["01110", "10001", "10011", "10101", "11001", "10001", "01110"],
	1: ["00100", "01100", "00100", "00100", "00100", "00100", "01110"],
	2: ["01110", "10001", "00001", "00010", "00100", "01000", "11111"],
	3: ["11110", "00001", "00001", "01110", "00001", "00001", "11110"],
	4: ["00010", "00110", "01010", "10010", "11111", "00010", "00010"],
	5: ["11111", "10000", "11110", "00001", "00001", "10001", "01110"],
	6: ["00110", "01000", "10000", "11110", "10001", "10001", "01110"],
	7: ["11111", "00001", "00010", "00100", "01000", "01000", "01000"],
	8: ["01110", "10001", "10001", "01110", "10001", "10001", "01110"],
	9: ["01110", "10001", "10001", "01111", "00001", "00010", "01100"],
	A: ["01110", "10001", "10001", "11111", "10001", "10001", "10001"],
	B: ["11110", "10001", "10001", "11110", "10001", "10001", "11110"],
	C: ["01110", "10001", "10000", "10000", "10000", "10001", "01110"],
	D: ["11110", "10001", "10001", "10001", "10001", "10001", "11110"],
	E: ["11111", "10000", "10000", "11110", "10000", "10000", "11111"],
	F: ["11111", "10000", "10000", "11110", "10000", "10000", "10000"],
	G: ["01110", "10001", "10000", "10111", "10001", "10001", "01110"],
	H: ["10001", "10001", "10001", "11111", "10001", "10001", "10001"],
	I: ["01110", "00100", "00100", "00100", "00100", "00100", "01110"],
	J: ["00111", "00010", "00010", "00010", "00010", "10010", "01100"],
	K: ["10001", "10010", "10100", "11000", "10100", "10010", "10001"],
	L: ["10000", "10000", "10000", "10000", "10000", "10000", "11111"],
	M: ["10001", "11011", "10101", "10101", "10001", "10001", "10001"],
	N: ["10001", "11001", "10101", "10011", "10001", "10001", "10001"],
	O: ["01110", "10001", "10001", "10001", "10001", "10001", "01110"],
	P: ["11110", "10001", "10001", "11110", "10000", "10000", "10000"],
	Q: ["01110", "10001", "10001", "10001", "10101", "10010", "01101"],
	R: ["11110", "10001", "10001", "11110", "10100", "10010", "10001"],
	S: ["01111", "10000", "10000", "01110", "00001", "00001", "11110"],
	T: ["11111", "00100", "00100", "00100", "00100", "00100", "00100"],
	U: ["10001", "10001", "10001", "10001", "10001", "10001", "01110"],
	V: ["10001", "10001", "10001", "10001", "10001", "01010", "00100"],
	W: ["10001", "10001", "10001", "10101", "10101", "10101", "01010"],
	X: ["10001", "10001", "01010", "00100", "01010", "10001", "10001"],
	Y: ["10001", "10001", "01010", "00100", "00100", "00100", "00100"],
	Z: ["11111", "00001", "00010", "00100", "01000", "10000", "11111"],
};

const crcTable = (() => {
	const table = new Uint32Array(256);
	for (let i = 0; i < 256; i += 1) {
		let crc = i;
		for (let bit = 0; bit < 8; bit += 1) crc = crc & 1 ? 0xedb88320 ^ (crc >>> 1) : crc >>> 1;
		table[i] = crc >>> 0;
	}
	return table;
})();

const crc32 = (buffer) => {
	let crc = 0xffffffff;
	for (const byte of buffer) crc = crcTable[(crc ^ byte) & 0xff] ^ (crc >>> 8);
	return (crc ^ 0xffffffff) >>> 0;
};

const chunk = (type, data) => {
	const typeBuf = Buffer.from(type);
	const length = Buffer.alloc(4);
	length.writeUInt32BE(data.length);
	const crc = Buffer.alloc(4);
	crc.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])));
	return Buffer.concat([length, typeBuf, data, crc]);
};

const encodePng = (width, height, rgba) => {
	const raw = Buffer.alloc((width * 4 + 1) * height);
	for (let y = 0; y < height; y += 1) {
		raw[y * (width * 4 + 1)] = 0;
		rgba.copy(raw, y * (width * 4 + 1) + 1, y * width * 4, (y + 1) * width * 4);
	}
	const ihdr = Buffer.alloc(13);
	ihdr.writeUInt32BE(width, 0);
	ihdr.writeUInt32BE(height, 4);
	ihdr[8] = 8;
	ihdr[9] = 6;
	return Buffer.concat([
		Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
		chunk("IHDR", ihdr),
		chunk("IDAT", zlib.deflateSync(raw)),
		chunk("IEND", Buffer.alloc(0)),
	]);
};

const hex = (value) => {
	const text = String(value || "#000000").replace("#", "");
	return [parseInt(text.slice(0, 2), 16), parseInt(text.slice(2, 4), 16), parseInt(text.slice(4, 6), 16), 255];
};

const createCanvas = (width, height) => {
	const pixels = Buffer.alloc(width * height * 4, 255);
	const set = (x, y, color) => {
		if (x < 0 || y < 0 || x >= width || y >= height) return;
		const i = (y * width + x) * 4;
		pixels[i] = color[0];
		pixels[i + 1] = color[1];
		pixels[i + 2] = color[2];
		pixels[i + 3] = color[3];
	};
	const fillRect = (x, y, w, h, color) => {
		const [r, g, b, a] = hex(color);
		for (let yy = Math.max(0, y); yy < Math.min(height, y + h); yy += 1) {
			for (let xx = Math.max(0, x); xx < Math.min(width, x + w); xx += 1) set(xx, yy, [r, g, b, a]);
		}
	};
	const drawText = (text, x, y, color = "#1E293B", scale = 2) => {
		const ink = hex(color);
		String(text || "")
			.toUpperCase()
			.split("")
			.forEach((char, index) => {
				const glyph = FONT[char] || FONT[" "];
				glyph.forEach((row, gy) => {
					[...row].forEach((bit, gx) => {
						if (bit !== "1") return;
						for (let sy = 0; sy < scale; sy += 1) {
							for (let sx = 0; sx < scale; sx += 1) {
								set(x + index * (6 * scale) + gx * scale + sx, y + gy * scale + sy, ink);
							}
						}
					});
				});
			});
	};
	return { pixels, fillRect, drawText, width, height };
};

const shortCategory = (category) => {
	const key = String(category || "").toLowerCase();
	if (/veg/.test(key)) return "Vegetables";
	if (/fruit/.test(key)) return "Fruits";
	if (/dairy|egg|milk/.test(key)) return "Dairy";
	if (/meat/.test(key) && /poultry|chicken/.test(key)) return "Meat/Poultry";
	if (/poultry|chicken/.test(key)) return "Poultry";
	if (/meat/.test(key)) return "Meat";
	return String(category || "General");
};

const drawGrouped = ({ title, rows, series, width = 1100, height = 360 }) => {
	const canvas = createCanvas(width, height);
	canvas.fillRect(0, 0, width, height, "#FFFFFF");
	canvas.drawText(title, 16, 12, "#003876", 2);
	series.forEach((item, index) => {
		const x = 16 + index * 268;
		canvas.fillRect(x, 40, 14, 14, item.color);
		canvas.drawText(String(item.name || "").slice(0, 20), x + 20, 40, "#1E293B", 2);
	});
	const plotX = 64;
	const plotY = 72;
	const plotW = width - 88;
	const plotH = height - 130;
	const max = Math.max(1, ...series.flatMap((item) => item.values.filter((value) => value !== null)));
	canvas.fillRect(plotX, plotY, 1, plotH, "#CBD5E1");
	canvas.fillRect(plotX, plotY + plotH, plotW, 1, "#CBD5E1");
	for (let tick = 0; tick <= 4; tick += 1) {
		const gy = plotY + plotH - Math.round((plotH * tick) / 4);
		canvas.fillRect(plotX, gy, plotW, 1, "#E2E8F0");
		canvas.drawText(String(Math.round((max * tick) / 4)), 8, gy - 6, "#64748B", 2);
	}
	const count = Math.max(rows.length, 1);
	const groupW = plotW / count;
	const barW = Math.max(3, Math.min(14, (groupW - 6) / Math.max(series.length, 1)));
	rows.forEach((row, index) => {
		const gx = plotX + index * groupW + 3;
		series.forEach((item, seriesIndex) => {
			const value = item.values[index];
			if (value === null || value === undefined) return;
			const bh = Math.max(2, Math.round((value / max) * plotH));
			canvas.fillRect(Math.round(gx + seriesIndex * barW), plotY + plotH - bh, Math.max(2, barW - 1), bh, item.color);
		});
		canvas.drawText(String(row.label || `#${index + 1}`).slice(0, 16), Math.round(gx), plotY + plotH + 10, "#334155", 2);
	});
	return encodePng(width, height, canvas.pixels);
};

const drawVariance = ({ title, rows, primaryName, width = 1100, height = 520 }) => {
	const canvas = createCanvas(width, height);
	canvas.fillRect(0, 0, width, height, "#FFFFFF");
	canvas.drawText(title, 16, 12, "#003876", 2);
	canvas.fillRect(16, 40, 14, 14, "#0D8A4E");
	canvas.drawText("Carrefour cheaper than competitor", 36, 40, "#1E293B", 2);
	canvas.fillRect(470, 40, 14, 14, "#E30613");
	canvas.drawText("Carrefour higher than competitor", 490, 40, "#1E293B", 2);
	const items = rows.filter((row) => row.value !== null && row.value !== undefined).slice(0, 20);
	const plotX = 220;
	const plotY = 72;
	const plotW = width - 300;
	const plotH = height - 110;
	const mid = plotX + plotW / 2;
	const maxAbs = Math.max(1, ...items.map((item) => Math.abs(item.value)));
	canvas.fillRect(Math.round(mid), plotY, 1, plotH, "#94A3B8");
	const rowH = items.length ? plotH / items.length : plotH;
	items.forEach((item, index) => {
		const yy = Math.round(plotY + index * rowH + 2);
		const barH = Math.max(6, Math.round(rowH - 4));
		const barW = Math.round((Math.abs(item.value) / maxAbs) * (plotW / 2 - 8));
		const color = item.value <= 0 ? "#0D8A4E" : "#E30613";
		if (item.value >= 0) canvas.fillRect(Math.round(mid), yy, barW, barH, color);
		else canvas.fillRect(Math.round(mid) - barW, yy, barW, barH, color);
		canvas.drawText(String(item.name || "").slice(0, 16), 16, yy, "#1E293B", 2);
		canvas.drawText(`${item.value > 0 ? "+" : ""}${item.value.toFixed(2)}`, width - 90, yy, color, 2);
	});
	canvas.drawText(`Variance = Carrefour minus ${String(primaryName || "primary").slice(0, 36)} (ETB)`, 16, height - 24, "#64748B", 2);
	return encodePng(width, height, canvas.pixels);
};

export const renderIntelligenceChartPngs = (model) => {
	const rows = model.rows || [];
	const series = chartSeriesFromModel(model).map((item) => ({
		...item,
		name: item.name === "Queens / Carrefour" ? "Carrefour / Queen's" : item.name,
	}));
	const categories = [...new Set(rows.map((row) => row.category || "General"))];
	const categoryRows = categories.map((category) => ({ label: shortCategory(category) }));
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
	const skuRows = rows.slice(0, 20).map((row) => ({ label: `#${row.no}` }));
	const skuSeries = series.map((item) => ({ ...item, values: item.values.slice(0, 20) }));
	const primaryName = model.primaryStore?.name || model.stores?.[0]?.name || "primary store";
	return {
		category: drawGrouped({
			title: "Average price by category - Carrefour vs audited stores (ETB)",
			rows: categoryRows,
			series: categorySeries,
		}),
		sku: drawGrouped({
			title: "SKU-level price comparison (ETB)",
			rows: skuRows,
			series: skuSeries,
			height: 380,
		}),
		variance: drawVariance({
			title: `Variance vs ${primaryName}`,
			rows: rows.map((row) => ({ name: row.name, value: row.primaryVariance })),
			primaryName,
		}),
	};
};
