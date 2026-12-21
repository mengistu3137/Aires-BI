import React from "react";
import { formatDateTime, formatPrice } from "../utils/alert.utils.js";

/**
 * Named competitor stores and their approved prices for this alert’s product/period.
 */
export const AlertCompetitorPrices = ({
	competitorPrices = [],
	isLoading = false,
}) => {
	return (
		<div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
			<div className="flex items-center justify-between gap-2">
				<p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
					Competitors in this comparison
				</p>
				<span className="text-[10px] text-slate-400">
					{isLoading
						? "Loading…"
						: `${competitorPrices.length} approved store${
								competitorPrices.length === 1 ? "" : "s"
							}`}
				</span>
			</div>

			<p className="mt-1 text-[11px] text-slate-500">
				These are competitor retail stores where field auditors collected an approved
				price for this product in the same survey period. Their average (and often the
				lowest) price is what the system compared to Queens.
			</p>

			{isLoading ? (
				<div className="mt-4 flex justify-center py-6">
					<div className="h-7 w-7 animate-spin rounded-full border-4 border-[#A41821] border-t-transparent" />
				</div>
			) : competitorPrices.length === 0 ? (
				<div className="mt-3 rounded-xl border border-dashed border-slate-200 bg-slate-50/50 px-4 py-6 text-center">
					<p className="text-xs font-medium text-slate-500">
						No approved competitor store prices were found for this product in the
						selected survey period.
					</p>
				</div>
			) : (
				<ul className="mt-3 divide-y divide-slate-100">
					{competitorPrices.map((cp) => (
						<li
							key={cp.storeId || cp.observationId}
							className="flex items-center justify-between gap-3 py-2.5"
						>
							<div className="min-w-0 flex-1">
								<p className="truncate text-sm font-semibold text-slate-800">
									{cp.storeName || "Unknown store"}
								</p>
								<p className="mt-0.5 truncate text-[11px] text-slate-500">
									{cp.competitorName || "Competitor"}
									{cp.area ? ` · ${cp.area}` : ""}
								</p>
							</div>
							<div className="shrink-0 text-right">
								<p className="font-mono text-sm font-black text-slate-800">
									{formatPrice(cp.price)}
								</p>
								{cp.capturedAt && (
									<p className="mt-0.5 text-[10px] text-slate-400">
										{formatDateTime(cp.capturedAt)}
									</p>
								)}
							</div>
						</li>
					))}
				</ul>
			)}

			<p className="mt-3 border-t border-slate-100 pt-2 text-[10px] text-slate-400">
				Only supervisor-approved observations are included.
			</p>
		</div>
	);
};
