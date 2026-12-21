import React from "react";
import { describeAlertCause } from "../utils/alert.utils.js";
import { AlertComparisonChart } from "./AlertComparisonChart.jsx";
import { AlertCompetitorPrices } from "./AlertCompetitorPrices.jsx";

export const AlertCauseSection = ({
	alert,
	competitorPrices = [],
	competitorsLoading = false,
}) => {
	const detail = describeAlertCause(alert);

	return (
		<div className="space-y-4">
			<div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
				<p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
					{detail.headline}
				</p>
				<p className="mt-2 text-sm text-slate-700">{detail.cause}</p>
				{detail.outcome && (
					<p className="mt-2 text-xs font-semibold text-slate-600">{detail.outcome}</p>
				)}
				{detail.message && (
					<div className="mt-3 rounded-xl border border-slate-100 bg-slate-50 px-3 py-2.5">
						<p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
							System message
						</p>
						<p className="mt-1 whitespace-pre-wrap text-xs text-slate-600">
							{detail.message}
						</p>
					</div>
				)}
			</div>

			<div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
				<p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
					What the system compared
				</p>
				<dl className="mt-2 divide-y divide-slate-100">
					{detail.compared.map((row) => (
						<div
							key={row.label}
							className="flex items-start justify-between gap-3 py-2.5"
						>
							<dt className="text-[11px] font-semibold text-slate-500">{row.label}</dt>
							<dd className="text-right font-mono text-xs font-bold text-slate-800">
								{row.value}
							</dd>
						</div>
					))}
				</dl>
			</div>

			<AlertCompetitorPrices
				competitorPrices={competitorPrices}
				isLoading={competitorsLoading}
			/>

			<div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
				<p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
					Price comparison graph
				</p>
				<p className="mt-1 text-[11px] text-slate-500">
					Queens (red) vs each competitor store’s approved price for this product.
				</p>
				<div className="mt-3">
					<AlertComparisonChart
						alert={alert}
						competitorPrices={competitorPrices}
					/>
				</div>
			</div>
		</div>
	);
};
