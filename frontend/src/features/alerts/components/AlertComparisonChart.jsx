import React, { useMemo } from "react";
import {
	Bar,
	BarChart,
	CartesianGrid,
	Cell,
	ResponsiveContainer,
	Tooltip,
	XAxis,
	YAxis,
} from "recharts";
import { formatPrice } from "../utils/alert.utils.js";

const QUEENS_COLOR = "#A41821";
const COMPETITOR_COLORS = ["#017C4D", "#0F766E", "#FE7914", "#2563EB", "#7C3AED", "#0891B2"];

/**
 * Vertical bar chart: Queens benchmark vs each competitor store price.
 */
export const AlertComparisonChart = ({ alert, competitorPrices = [] }) => {
	const chartData = useMemo(() => {
		const rows = [];

		if (alert?.queensPrice != null) {
			rows.push({
				name: "Queens",
				fullLabel: "Queens benchmark",
				price: Number(alert.queensPrice),
				fill: QUEENS_COLOR,
				kind: "queens",
			});
		}

		competitorPrices.forEach((cp, index) => {
			const store = cp.storeName || "Store";
			const brand = cp.competitorName ? ` (${cp.competitorName})` : "";
			const label = `${store}${brand}`;
			rows.push({
				name: label.length > 22 ? `${label.slice(0, 20)}…` : label,
				fullLabel: label,
				price: Number(cp.price),
				fill: COMPETITOR_COLORS[index % COMPETITOR_COLORS.length],
				kind: "competitor",
			});
		});

		if (rows.length === 0 && alert?.competitorAveragePrice != null) {
			rows.push({
				name: "Competitor avg",
				fullLabel: "Competitor average",
				price: Number(alert.competitorAveragePrice),
				fill: COMPETITOR_COLORS[0],
				kind: "average",
			});
		}

		if (rows.length === 0 && alert?.competitorPrice != null) {
			rows.push({
				name: "Competitor",
				fullLabel: "Competitor price",
				price: Number(alert.competitorPrice),
				fill: COMPETITOR_COLORS[0],
				kind: "average",
			});
		}

		return rows.filter((r) => Number.isFinite(r.price) && r.price > 0);
	}, [alert, competitorPrices]);

	if (chartData.length === 0) {
		return (
			<p className="text-xs text-slate-500">
				No comparable price figures are available for this alert yet.
			</p>
		);
	}

	const height = Math.max(240, chartData.length * 44);

	return (
		<div className="w-full">
			<div style={{ width: "100%", height }}>
				<ResponsiveContainer>
					<BarChart
						layout="vertical"
						data={chartData}
						margin={{ top: 8, right: 16, left: 4, bottom: 8 }}
					>
						<CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#E2E8F0" />
						<XAxis
							type="number"
							tick={{ fontSize: 11, fill: "#64748B" }}
							tickFormatter={(v) => Number(v).toFixed(0)}
							axisLine={{ stroke: "#CBD5E1" }}
						/>
						<YAxis
							type="category"
							dataKey="name"
							width={118}
							tick={{ fontSize: 11, fill: "#334155" }}
							axisLine={false}
							tickLine={false}
						/>
						<Tooltip
							cursor={{ fill: "rgba(148, 163, 184, 0.12)" }}
							formatter={(value) => [formatPrice(value), "Price"]}
							labelFormatter={(_, payload) =>
								payload?.[0]?.payload?.fullLabel || ""
							}
							contentStyle={{
								borderRadius: 12,
								border: "1px solid #E2E8F0",
								fontSize: 12,
							}}
						/>
						<Bar dataKey="price" radius={[0, 6, 6, 0]} barSize={22}>
							{chartData.map((entry) => (
								<Cell key={`${entry.fullLabel}-${entry.price}`} fill={entry.fill} />
							))}
						</Bar>
					</BarChart>
				</ResponsiveContainer>
			</div>

			{alert?.priceIndex != null && (
				<p className="mt-2 text-[11px] text-slate-500">
					Price index{" "}
					<span className="font-mono font-bold text-slate-700">
						{Number(alert.priceIndex).toFixed(2)}
					</span>
					{alert?.targetIndex != null && (
						<>
							{" "}
							vs target{" "}
							<span className="font-mono font-bold text-slate-700">
								{Number(alert.targetIndex).toFixed(0)}%
							</span>
						</>
					)}
					. Index = (Queens ÷ competitor average) × 100.
				</p>
			)}
		</div>
	);
};
