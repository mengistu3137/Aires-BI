import React from "react";

const escapeHtml = (text) =>
	String(text || "")
		.replace(/&/g, "&amp;")
		.replace(/</g, "&lt;")
		.replace(/>/g, "&gt;")
		.replace(/"/g, "&quot;");

const richHtml = (text) => escapeHtml(text).replace(/\*\*(.*?)\*\*/g, "<strong>$1</strong>");

const statusStyle = (label) => {
	const text = String(label || "");
	if (/Unit Mismatch/i.test(text)) return { background: "#FEF3C7", color: "#B45309" };
	if (/Out of Stock/i.test(text)) return { background: "#FEE2E2", color: "#B91C1C" };
	if (/Not Carried/i.test(text)) return { background: "#E2E8F0", color: "#334155" };
	return null;
};

const varianceColor = (label) => {
	const text = String(label || "");
	if (text.startsWith("-")) return "#0D8A4E";
	if (text.startsWith("+")) return "#E30613";
	return "#1E293B";
};

const displayUnit = (unit) => {
	const raw = String(unit || "").trim();
	if (!raw) return "—";
	if (/^kgs?$/i.test(raw)) return "1 Kg";
	if (/^pcs?$/i.test(raw) || /^pc$/i.test(raw) || /^crate$/i.test(raw)) return "1 Pc";
	return raw;
};

const Pill = ({ label }) => {
	const style = statusStyle(label);
	if (!style) {
		return <span style={{ fontWeight: 700 }}>{label || "—"}</span>;
	}
	return (
		<span
			style={{
				...style,
				borderRadius: 9999,
				padding: "2px 8px",
				fontSize: 10,
				fontWeight: 600,
				display: "inline-block",
			}}
		>
			{label}
		</span>
	);
};

const Rich = ({ text }) => <span dangerouslySetInnerHTML={{ __html: richHtml(text) }} />;

const SERIES = ["#003876", "#004E9E", "#D97706", "#0D8A4E"];

const numeric = (value) => {
	const n = Number(value);
	return Number.isFinite(n) ? n : null;
};

const shortCategory = (category) => {
	const key = String(category || "").toLowerCase();
	if (/veg/.test(key)) return "Vegetables";
	if (/fruit/.test(key)) return "Fruits";
	if (/dairy|egg|milk/.test(key)) return "Dairy";
	if (/meat/.test(key) && /poultry|chicken/.test(key)) return "Meat & Poultry";
	if (/poultry|chicken/.test(key)) return "Poultry";
	if (/meat/.test(key)) return "Meat";
	return String(category || "General");
};

const GroupedChart = ({ title, labels, series }) => {
	const width = 920;
	const height = 280;
	const plotX = 48;
	const plotY = 54;
	const plotW = 850;
	const plotH = 170;
	const max = Math.max(1, ...series.flatMap((item) => item.values.filter((value) => value !== null)));
	const groupW = plotW / Math.max(labels.length, 1);
	const barW = Math.max(2, Math.min(10, (groupW - 4) / Math.max(series.length, 1)));
	return (
		<div className="chart-card" style={{ border: "1px solid #CBD5E1", padding: 10, marginTop: 8, background: "#FFFFFF" }}>
			<svg viewBox={`0 0 ${width} ${height}`} width="100%" role="img" aria-label={title}>
				<text x="8" y="18" fill="#003876" fontSize="13" fontWeight="700">
					{title}
				</text>
				{series.map((item, index) => (
					<g key={item.name} transform={`translate(${8 + index * 220}, 28)`}>
						<rect width="10" height="10" fill={item.color} />
						<text x="14" y="9" fill="#1E293B" fontSize="10">
							{item.name}
						</text>
					</g>
				))}
				<line x1={plotX} y1={plotY} x2={plotX} y2={plotY + plotH} stroke="#CBD5E1" />
				<line x1={plotX} y1={plotY + plotH} x2={plotX + plotW} y2={plotY + plotH} stroke="#CBD5E1" />
				{labels.map((label, index) => {
					const gx = plotX + index * groupW + 2;
					return (
						<g key={`${label}-${index}`}>
							{series.map((item, seriesIndex) => {
								const value = item.values[index];
								if (value === null) return null;
								const bh = Math.max(1, (value / max) * plotH);
								return (
									<rect
										key={item.name}
										x={gx + seriesIndex * barW}
										y={plotY + plotH - bh}
										width={Math.max(1.5, barW - 0.6)}
										height={bh}
										fill={item.color}
									/>
								);
							})}
							<text x={gx} y={plotY + plotH + 14} fill="#334155" fontSize="8">
								{label}
							</text>
						</g>
					);
				})}
			</svg>
		</div>
	);
};

const VarianceChart = ({ rows, primaryName }) => {
	const items = rows.filter((row) => row.primaryVariance !== null && row.primaryVariance !== undefined).slice(0, 20);
	const width = 920;
	const rowH = 16;
	const height = 56 + items.length * rowH;
	const plotX = 180;
	const plotW = 640;
	const mid = plotX + plotW / 2;
	const maxAbs = Math.max(1, ...items.map((row) => Math.abs(row.primaryVariance)));
	return (
		<div className="chart-card" style={{ border: "1px solid #CBD5E1", padding: 10, marginTop: 8, background: "#FFFFFF" }}>
			<svg viewBox={`0 0 ${width} ${height}`} width="100%" role="img" aria-label={`Variance vs ${primaryName}`}>
				<text x="8" y="18" fill="#003876" fontSize="13" fontWeight="700">
					{`Variance vs ${primaryName || "primary store"}`}
				</text>
				<rect x="8" y="28" width="10" height="10" fill="#0D8A4E" />
				<text x="22" y="37" fill="#1E293B" fontSize="10">
					Carrefour cheaper than competitor
				</text>
				<rect x="250" y="28" width="10" height="10" fill="#E30613" />
				<text x="264" y="37" fill="#1E293B" fontSize="10">
					Carrefour higher than competitor
				</text>
				<line x1={mid} y1="48" x2={mid} y2={height - 8} stroke="#94A3B8" />
				{items.map((row, index) => {
					const y = 52 + index * rowH;
					const value = row.primaryVariance;
					const barW = (Math.abs(value) / maxAbs) * (plotW / 2 - 8);
					const color = value <= 0 ? "#0D8A4E" : "#E30613";
					return (
						<g key={row.no}>
							<text x="8" y={y + 10} fill="#1E293B" fontSize="9">
								{row.name}
							</text>
							<rect x={value >= 0 ? mid : mid - barW} y={y} width={barW} height="10" fill={color} />
							<text x={width - 70} y={y + 10} fill={color} fontSize="9" fontWeight="700">
								{`${value > 0 ? "+" : ""}${Number(value).toFixed(2)}`}
							</text>
						</g>
					);
				})}
			</svg>
		</div>
	);
};

export const IntelligenceReportPreview = ({ model }) => {
	if (!model) return null;
	const stores = (model.stores || []).slice(0, 3);
	const primary = model.primaryStore;
	const kpis = model.fieldKpis || [];
	const series = [
		{
			name: "Carrefour / Queen's",
			color: SERIES[0],
			values: (model.rows || []).map((row) => numeric(row.queensValue)),
		},
		...stores.map((store, index) => ({
			name: store.name,
			color: SERIES[index + 1] || SERIES[3],
			values: (model.rows || []).map((row) => {
				const cell = (row.cells || []).find((item) => item.storeId === store.id);
				return numeric(cell?.price);
			}),
		})),
	];
	const categories = [...new Set((model.rows || []).map((row) => row.category || "General"))];
	const categorySeries = series.map((item) => ({
		...item,
		values: categories.map((category) => {
			const values = (model.rows || [])
				.map((row, index) => ((row.category || "General") === category ? item.values[index] : null))
				.filter((value) => value !== null);
			if (!values.length) return null;
			return Math.round((values.reduce((sum, value) => sum + value, 0) / values.length) * 100) / 100;
		}),
	}));

	return (
		<div className="report-print-wrapper" style={{ background: "#FFFFFF", color: "#1E293B", padding: 16 }}>
			<div style={{ display: "flex", justifyContent: "space-between", gap: 16 }}>
				<div>
					<h1 style={{ margin: 0, color: "#003876", fontSize: 20 }}>
						PRICE INTELLIGENCE & COMPETITOR ANALYSIS DASHBOARD
					</h1>
					<p style={{ margin: "6px 0 0", color: "#64748B" }}>
						{model.subtitle || "Carrefour / Queen's Supermarket Ethiopia — Field Audit"}
					</p>
					<p style={{ margin: "4px 0 0", fontSize: 12 }}>
						Target stores: {stores.map((store) => store.name).join(", ") || "—"}
					</p>
					<p style={{ margin: "2px 0 0", fontSize: 12 }}>Audit window: {model.auditWindow || "—"}</p>
				</div>
				<div style={{ textAlign: "right" }}>
					<span
						style={{
							background: "#004E9E",
							color: "#FFFFFF",
							borderRadius: 9999,
							padding: "4px 10px",
							fontSize: 11,
							fontWeight: 700,
						}}
					>
						AUDIT DATE: {String(model.auditDateCompact || model.auditDate || "").toUpperCase()}
					</span>
					<p style={{ margin: "8px 0 0", color: "#003876", fontWeight: 700, fontSize: 12 }}>
						Prepared by Aries Communication PLC
					</p>
					<p style={{ margin: "2px 0 0", color: "#64748B", fontSize: 12 }}>
						Platform: {model.platform || "#Arise BI Intelligence"}
					</p>
				</div>
			</div>

			<table className="report-table" style={{ marginTop: 14, width: "100%", borderCollapse: "collapse" }}>
				<tbody>
					<tr>
						<th style={{ background: "#F8FAFC", color: "#64748B", textAlign: "left" }}>Client Entity</th>
						<td>Carrefour / Queen's Supermarket Ethiopia</td>
						<th style={{ background: "#F8FAFC", color: "#64748B", textAlign: "left" }}>Field Auditors</th>
						<td>{(model.auditors || []).join(", ") || "—"}</td>
					</tr>
					<tr>
						<th style={{ background: "#F8FAFC", color: "#64748B", textAlign: "left" }}>Target Markets</th>
						<td>{stores.map((store) => store.name).join(", ") || "—"}</td>
						<th style={{ background: "#F8FAFC", color: "#64748B", textAlign: "left" }}>Competitor Analysis</th>
						<td>{(model.auditors || []).join(" & ") || "—"}</td>
					</tr>
					<tr>
						<th style={{ background: "#F8FAFC", color: "#64748B", textAlign: "left" }}>Audit Window</th>
						<td>{model.auditWindow || "—"}</td>
						<th style={{ background: "#F8FAFC", color: "#64748B", textAlign: "left" }}>Software & BI Lead</th>
						<td>Aires Business Intelligence Platform</td>
					</tr>
				</tbody>
			</table>

			<div className="kpi-strip" style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 8, marginTop: 12 }}>
				{kpis.map((kpi) => (
					<div
						key={kpi.label}
						style={{
							background: "#F8FAFC",
							border: "1px solid #CBD5E1",
							borderTop: "3px solid #003876",
							padding: 10,
							textAlign: "center",
						}}
					>
						<div
							style={{
								fontWeight: 800,
								fontSize: 18,
								color: kpi.tone === "good" ? "#0D8A4E" : kpi.tone === "alert" ? "#E30613" : "#003876",
							}}
						>
							{kpi.value}
						</div>
						<div style={{ fontSize: 10, color: "#64748B", marginTop: 4 }}>{kpi.label}</div>
					</div>
				))}
			</div>
			<p style={{ fontSize: 12, marginTop: 10 }}>{model.executiveSummary}</p>

			<table className="report-table" style={{ width: "100%", borderCollapse: "collapse" }}>
				<thead>
					<tr>
						<th>#</th>
						<th>Product Name (SKU)</th>
						<th>Unit</th>
						<th>Carrefour / Queen's Benchmark</th>
						{stores.map((store) => (
							<th key={store.id}>{store.name}</th>
						))}
						<th>Var. vs Primary</th>
						<th>Substitute / Field Grade Notes</th>
					</tr>
				</thead>
				<tbody>
					{(model.rows || []).map((row, index) => {
						const prev = model.rows[index - 1];
						const showCategory = !prev || prev.category !== row.category;
						return (
							<React.Fragment key={`${row.no}-${row.name}`}>
								{showCategory && (
									<tr className="category-row">
										<td colSpan={6 + stores.length} style={{ background: "#DBEAFE", color: "#003876", fontWeight: 700 }}>
											{String(row.category || "General").toUpperCase()}
										</td>
									</tr>
								)}
								<tr>
									<td>{row.no}</td>
									<td>{row.name}</td>
									<td>{displayUnit(row.unit)}</td>
									<td
										style={{
											textAlign: "right",
											fontWeight: 700,
											background: row.queensOverride ? "#FEF9C3" : "#EFF6FF",
											color: "#003876",
										}}
									>
										{row.queens}
									</td>
									{stores.map((store) => {
										const cell = (row.cells || []).find((item) => item.storeId === store.id);
										return (
											<td key={store.id} style={{ textAlign: "right" }}>
												<Pill label={cell?.label || "—"} />
											</td>
										);
									})}
									<td style={{ textAlign: "right", fontWeight: 700, color: varianceColor(row.primaryVarianceLabel) }}>
										{row.primaryVarianceLabel || "—"}
									</td>
									<td>{row.stock || "—"}</td>
								</tr>
							</React.Fragment>
						);
					})}
				</tbody>
			</table>

			<h2 style={{ color: "#003876", fontSize: 14, borderLeft: "4px solid #004E9E", paddingLeft: 8, marginTop: 18 }}>
				ANNEX I: MARKET ALTERNATIVE & SUBSTITUTE OBSERVATIONS (NON-COMPARATIVE)
			</h2>
			<p style={{ background: "#EFF6FF", padding: 8, fontSize: 12 }}>
				Note: Substitute items below were recorded via Mystery Shopping for market awareness only and are excluded from
				Carrefour / Queen's direct price-index calculations.
			</p>
			<table className="report-table" style={{ width: "100%", borderCollapse: "collapse" }}>
				<thead>
					<tr>
						<th>Missing Benchmark SKU</th>
						<th>Competitor Store</th>
						<th>Observed Substitute Brand & Unit</th>
						<th>Substitute Price (ETB)</th>
						<th>Receipt / Audit Ref</th>
					</tr>
				</thead>
				<tbody>
					{(model.substitutes || []).length ? (
						model.substitutes.map((row, index) => (
							<tr key={`${row.sku}-${row.ref}-${index}`}>
								<td>{row.sku}</td>
								<td>{row.store}</td>
								<td>{row.substitute}</td>
								<td style={{ textAlign: "right", fontWeight: 700 }}>{row.price}</td>
								<td>{row.ref}</td>
							</tr>
						))
					) : (
						<tr>
							<td colSpan={5}>No substitute observations were recorded.</td>
						</tr>
					)}
				</tbody>
			</table>

			{model.includeGraphs ? (
				<>
					<h2 style={{ color: "#003876", fontSize: 14, borderLeft: "4px solid #004E9E", paddingLeft: 8, marginTop: 18 }}>
						PRICE COMPARISON GRAPHS
					</h2>
					<GroupedChart
						title="Average price by category — Carrefour / Queen's vs audited stores (ETB)"
						labels={categories.map(shortCategory)}
						series={categorySeries}
					/>
					<GroupedChart
						title="SKU-level comparison — Carrefour / Queen's vs audited stores (ETB)"
						labels={(model.rows || []).slice(0, 20).map((row) => `#${row.no}`)}
						series={series.map((item) => ({ ...item, values: item.values.slice(0, 20) }))}
					/>
					<VarianceChart rows={model.rows || []} primaryName={primary?.name} />
				</>
			) : null}

			<div className="finding-box" style={{ border: "1px solid #CBD5E1", padding: 10, marginTop: 16 }}>
				<strong style={{ color: "#003876" }}>Strategic Advisory</strong>
				<p style={{ fontSize: 12 }}>
					<Rich text={model.notes?.advisory || "—"} />
				</p>
				<strong style={{ color: "#003876" }}>Key Market Observations</strong>
				<p style={{ fontSize: 12, whiteSpace: "pre-wrap" }}>
					<Rich text={model.notes?.observations || "—"} />
				</p>
			</div>

			<h2 style={{ color: "#003876", fontSize: 14, marginTop: 18 }}>APPENDIX A: CLIENT BENCHMARK REFERENCE SHEET</h2>
			<table className="report-table" style={{ width: "100%", borderCollapse: "collapse" }}>
				<thead>
					<tr>
						<th>#</th>
						<th>Product Name (SKU)</th>
						<th>Unit</th>
						<th>Queens / Carrefour Benchmark</th>
						<th>Sheet Status</th>
					</tr>
				</thead>
				<tbody>
					{(model.rows || []).map((row) => (
						<tr key={`bench-${row.no}`}>
							<td>{row.no}</td>
							<td>{row.name}</td>
							<td>{displayUnit(row.unit)}</td>
							<td style={{ background: row.queensOverride ? "#FEF9C3" : "#EFF6FF", color: "#003876", fontWeight: 700 }}>
								{row.queens}
							</td>
							<td>{row.queensOverride ? "Override" : "Standing sheet"}</td>
						</tr>
					))}
				</tbody>
			</table>

			<h2 style={{ color: "#003876", fontSize: 14, marginTop: 18 }}>
				APPENDIX B: GEO-TAGGED FIELD PHOTOS & AUDIO RECORDING VERIFICATION LOG
			</h2>
			<table className="report-table" style={{ width: "100%", borderCollapse: "collapse" }}>
				<thead>
					<tr>
						<th>Location</th>
						<th>Media Type</th>
						<th>Timestamp & GPS Coordinates</th>
						<th>Security / Access Notes</th>
					</tr>
				</thead>
				<tbody>
					{(model.notes?.evidence || []).map((row, index) => (
						<tr key={`ev-${index}`}>
							<td>{row.location || "—"}</td>
							<td>{row.proof || "—"}</td>
							<td>{row.gps || "—"}</td>
							<td>{row.audio || "—"}</td>
						</tr>
					))}
				</tbody>
			</table>

			<h2 style={{ color: "#003876", fontSize: 14, marginTop: 18 }}>
				APPENDIX C: MYSTERY SHOPPING FISCAL INVOICES / ERCA VOUCHERS
			</h2>
			{(model.invoices || []).map((invoice) => (
				<div key={invoice.store} style={{ marginTop: 10 }}>
					<p style={{ margin: 0, fontWeight: 700 }}>Store Name: {invoice.store}</p>
					<p style={{ margin: "2px 0", fontSize: 12 }}>FS/Invoice No.: {invoice.invoiceNo || "not recorded"}</p>
					<p style={{ margin: "2px 0 8px", fontSize: 12, color: "#64748B" }}>
						<Rich text={invoice.note || ""} />
					</p>
					<table className="report-table" style={{ width: "100%", borderCollapse: "collapse" }}>
						<thead>
							<tr>
								<th>Itemized Weights & Prices</th>
								<th>Weight / Unit</th>
								<th>Price (ETB)</th>
								<th>Receipt Note</th>
							</tr>
						</thead>
						<tbody>
							{(invoice.lines || []).length ? (
								invoice.lines.map((line, index) => (
									<tr key={`${invoice.store}-${index}`}>
										<td>{line.name}</td>
										<td>{line.unit}</td>
										<td style={{ textAlign: "right", fontWeight: 700 }}>{line.price}</td>
										<td>{line.note}</td>
									</tr>
								))
							) : (
								<tr>
									<td>No itemized fiscal invoice lines recorded</td>
									<td>—</td>
									<td>—</td>
									<td>—</td>
								</tr>
							)}
						</tbody>
					</table>
					<p style={{ fontWeight: 700, color: "#003876" }}>
						Total ETB paid: {invoice.totalEtb == null ? "—" : Number(invoice.totalEtb).toFixed(2)}
					</p>
				</div>
			))}
		</div>
	);
};
