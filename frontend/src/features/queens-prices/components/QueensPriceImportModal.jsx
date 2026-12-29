import React, { useMemo, useState } from "react";
import toast from "react-hot-toast";
import { useQueryClient } from "@tanstack/react-query";
import {
	applyQueensPriceImportRequest,
	previewQueensPriceImportRequest,
} from "@/services/api/queens-prices.api.js";
import { fromDateInputValue } from "../utils/queens-price.utils.js";

const DEFAULT_SOURCE = "Carfour Staff Ms Sara Tesema";
const DEFAULT_NOTES = "Updated based on data shared by Carefour Staff Ms Sara Tesema";

const TRACKS = [
	{ id: "DAILY", label: "Daily Fresh" },
	{ id: "WEEKLY", label: "Weekly Ultra" },
	{ id: "MONTHLY", label: "Monthly Sensitive" },
	{ id: "BI_YEARLY", label: "Bi-Yearly" },
];

const STATUS_STYLES = {
	OTHER_TRACK: "bg-purple-50 text-purple-700",
	NEW: "bg-emerald-50 text-emerald-700",
	UPDATE: "bg-blue-50 text-blue-700",
	UNCHANGED: "bg-slate-100 text-slate-600",
	UNMATCHED: "bg-amber-50 text-amber-700",
	DUPLICATE: "bg-slate-100 text-slate-600",
	INVALID: "bg-red-50 text-red-700",
	INACTIVE: "bg-red-50 text-red-700",
	SAVED: "bg-emerald-50 text-emerald-700",
	FAILED: "bg-red-50 text-red-700",
};

const STATUS_LABELS = {
	OTHER_TRACK: "Other track",
	NEW: "New price",
	UPDATE: "Update",
	UNCHANGED: "Unchanged",
	UNMATCHED: "Not found",
	DUPLICATE: "Duplicate",
	INVALID: "Invalid",
	INACTIVE: "Inactive",
	SAVED: "Saved",
	FAILED: "Failed",
};

const todayInput = () => {
	const now = new Date();
	return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};

const inputClass =
	"w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-medium text-slate-900 outline-hidden focus:border-[#A41821] focus:ring-1 focus:ring-[#A41821] disabled:bg-slate-100";

const SummaryTile = ({ label, value, tone = "text-slate-900" }) => (
	<div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
		<p className={`text-lg font-black ${tone}`}>{value}</p>
		<p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">{label}</p>
	</div>
);

export const QueensPriceImportModal = ({ onClose }) => {
	const queryClient = useQueryClient();
	const [file, setFile] = useState(null);
	const [frequency, setFrequency] = useState("");
	const [effectiveFrom, setEffectiveFrom] = useState(todayInput());
	const [effectiveTo, setEffectiveTo] = useState("");
	const [source, setSource] = useState(DEFAULT_SOURCE);
	const [notes, setNotes] = useState(DEFAULT_NOTES);
	const [review, setReview] = useState(null);
	const [saved, setSaved] = useState(false);
	const [filter, setFilter] = useState("ALL");
	const [errorMessage, setErrorMessage] = useState("");
	const [busy, setBusy] = useState("");

	const payload = () => ({
		file,
		frequency,
		effectiveFrom: fromDateInputValue(effectiveFrom),
		effectiveTo: effectiveTo ? fromDateInputValue(effectiveTo) : "",
		source,
		notes,
	});

	const validate = () => {
		if (!frequency) return "Choose the track this price list updates.";
		if (!file) return "Attach the Excel price list (.xlsx).";
		if (!/\.xlsx$/i.test(file.name)) return "Upload the price list as an Excel file (.xlsx).";
		if (!effectiveFrom) return "Choose the Effective from date.";
		if (effectiveTo && effectiveTo <= effectiveFrom) return "Effective to must be after Effective from.";
		return "";
	};

	const resetReview = () => {
		setReview(null);
		setSaved(false);
		setFilter("ALL");
	};

	// One step: check every item code, save the new and changed prices, then list the rows that were not saved.
	const handleCheckAndSave = async () => {
		const problem = validate();
		setErrorMessage(problem);
		if (problem) return;
		setBusy("save");
		try {
			const checked = await previewQueensPriceImportRequest(payload());
			if (checked.summary.newPrices + checked.summary.updates === 0) {
				setReview(checked);
				setSaved(true);
				setFilter("SKIPPED");
				return;
			}
			const response = await applyQueensPriceImportRequest(payload());
			setReview(response.data);
			setSaved(true);
			setFilter(response.data.summary.saved === response.data.summary.total ? "ALL" : "SKIPPED");
			queryClient.invalidateQueries({ queryKey: ["queens-prices"] });
			queryClient.invalidateQueries({ queryKey: ["price-analysis"] });
			queryClient.invalidateQueries({ queryKey: ["dashboard"] });
			toast.success(response.message || "Benchmark prices saved");
		} catch (error) {
			setErrorMessage(error.message || "The prices could not be saved.");
		} finally {
			setBusy("");
		}
	};

	const downloadUnmatched = () => {
		const rows = review.rows.filter((row) => !["NEW", "UPDATE", "UNCHANGED", "SAVED"].includes(row.status));
		const csv = [
			"Row,Item Code,Article Name,Price,Status,Details",
			...rows.map((row) =>
				[row.rowNumber, row.itemCode, row.fileName, row.price ?? "", STATUS_LABELS[row.status], row.message || ""]
					.map((value) => `"${String(value).replace(/"/g, '""')}"`)
					.join(","),
			),
		].join("\n");
		const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
		const link = document.createElement("a");
		link.href = url;
		link.download = "queens-price-import-not-saved.csv";
		link.click();
		URL.revokeObjectURL(url);
	};

	const visibleRows = useMemo(() => {
		if (!review) return [];
		if (filter === "ALL") return review.rows;
		if (filter === "READY") return review.rows.filter((row) => ["NEW", "UPDATE", "SAVED"].includes(row.status));
		return review.rows.filter((row) => !["NEW", "UPDATE", "SAVED"].includes(row.status));
	}, [review, filter]);

	const summary = review?.summary;
	const skippedCount = summary ? summary.total - summary.newPrices - summary.updates - summary.unchanged : 0;

	return (
		<div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
			<div className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl bg-white shadow-xl">
				<div className="flex items-start justify-between border-b border-slate-200 px-6 py-4">
					<div>
						<h2 className="text-base font-black text-slate-900">Import benchmark prices</h2>
						<p className="mt-0.5 text-xs text-slate-500">
							Upload the Excel price list. Each Item Code is matched to a product, and the matched prices are saved together.
						</p>
					</div>
					<button type="button" onClick={onClose} className="cursor-pointer text-slate-400 hover:text-slate-700" aria-label="Close">
						✕
					</button>
				</div>

				<div className="flex-1 space-y-4 overflow-y-auto px-6 py-4">
					{errorMessage && (
						<div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-semibold text-[#A41821]">
							{errorMessage}
						</div>
					)}

					<div className="grid gap-4 sm:grid-cols-2">
						<div className="sm:col-span-2">
							<span className="mb-1.5 block text-xs font-bold text-slate-700">Which track does this price list update?</span>
							<div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Price track">
								{TRACKS.map((track) => (
									<button
										key={track.id}
										type="button"
										role="radio"
										aria-checked={frequency === track.id}
										disabled={Boolean(busy) || saved}
										onClick={() => {
											setFrequency(track.id);
											setErrorMessage("");
											resetReview();
										}}
										className={`cursor-pointer rounded-xl border px-3.5 py-2 text-xs font-bold transition disabled:cursor-default ${
											frequency === track.id
												? "border-[#A41821] bg-[#A41821] text-white"
												: "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
										}`}
									>
										{track.label}
									</button>
								))}
							</div>
							<span className="mt-1 block text-[11px] text-slate-500">Only products in the selected track are updated.</span>
						</div>
						<label className="block sm:col-span-2">
							<span className="mb-1.5 block text-xs font-bold text-slate-700">Excel price list (.xlsx)</span>
							<input
								type="file"
								accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
								disabled={Boolean(busy) || saved}
								onChange={(event) => {
									setFile(event.target.files?.[0] || null);
									resetReview();
								}}
								className="block w-full cursor-pointer text-xs text-slate-600 file:mr-3 file:cursor-pointer file:rounded-lg file:border-0 file:bg-slate-100 file:px-3 file:py-2 file:text-xs file:font-bold file:text-slate-700"
							/>
						</label>
						<label className="block">
							<span className="mb-1.5 block text-xs font-bold text-slate-700">Effective from</span>
							<input
								type="date"
								value={effectiveFrom}
								disabled={Boolean(busy) || saved}
								onChange={(event) => {
									setEffectiveFrom(event.target.value);
									resetReview();
								}}
								className={inputClass}
							/>
							<span className="mt-1 block text-[11px] text-slate-500">Supersedes the previous open benchmark.</span>
						</label>
						<label className="block">
							<span className="mb-1.5 block text-xs font-bold text-slate-700">Effective to (optional)</span>
							<input
								type="date"
								value={effectiveTo}
								disabled={Boolean(busy) || saved}
								onChange={(event) => {
									setEffectiveTo(event.target.value);
									resetReview();
								}}
								className={inputClass}
							/>
							<span className="mt-1 block text-[11px] text-slate-500">Leave blank to keep active indefinitely.</span>
						</label>
						<label className="block sm:col-span-2">
							<span className="mb-1.5 block text-xs font-bold text-slate-700">Price source reference</span>
							<input type="text" value={source} disabled={Boolean(busy) || saved} onChange={(event) => setSource(event.target.value)} className={inputClass} />
						</label>
						<label className="block sm:col-span-2">
							<span className="mb-1.5 block text-xs font-bold text-slate-700">Internal operational notes</span>
							<textarea rows={2} value={notes} disabled={Boolean(busy) || saved} onChange={(event) => setNotes(event.target.value)} className={inputClass} />
						</label>
					</div>

					{summary && (
						<div className="space-y-3">
							<div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
								<SummaryTile label="Rows in file" value={summary.total} />
								<SummaryTile label={saved ? "Saved" : "New prices"} value={saved ? summary.saved : summary.newPrices} tone="text-emerald-700" />
								<SummaryTile label="Updates" value={summary.updates} tone="text-blue-700" />
								<SummaryTile label="Unchanged" value={summary.unchanged} />
								<SummaryTile label="Not found" value={summary.unmatched} tone="text-amber-700" />
								<SummaryTile label="Other issues" value={summary.invalid + summary.duplicates + summary.inactive + (summary.otherTrack || 0) + (summary.failed || 0)} tone="text-red-700" />
							</div>
							{saved && (
								<p className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs font-semibold text-emerald-800">
									{TRACKS.find((track) => track.id === frequency)?.label}: {summary.saved || 0} price{(summary.saved || 0) === 1 ? "" : "s"} saved with effective date {effectiveFrom}.
									{summary.unchanged > 0 ? ` ${summary.unchanged} already had the same price.` : ""}
								</p>
							)}
							{summary.unmatched > 0 && (
								<div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
									<p className="font-bold">
										{summary.unmatched} item code{summary.unmatched === 1 ? " is" : "s are"} not in the database:
									</p>
									<p className="mt-1 font-mono leading-relaxed">
										{review.rows.filter((row) => row.status === "UNMATCHED").map((row) => row.itemCode).join(", ")}
									</p>
								</div>
							)}
							{summary.nameDiffers > 0 && (
								<p className="text-xs text-slate-500">
									{summary.nameDiffers} matched item{summary.nameDiffers === 1 ? " has" : "s have"} a different article name in the file. The item code match is used.
								</p>
							)}
							<div className="flex flex-wrap items-center gap-2">
								{[
									["ALL", "All rows"],
									["READY", saved ? "Saved" : "Will be saved"],
									["SKIPPED", "Not saved"],
								].map(([id, label]) => (
									<button
										key={id}
										type="button"
										onClick={() => setFilter(id)}
										className={`cursor-pointer rounded-lg px-3 py-1.5 text-xs font-bold ${filter === id ? "bg-slate-900 text-white" : "bg-slate-100 text-slate-600"}`}
									>
										{label}
									</button>
								))}
								{skippedCount + summary.unchanged > 0 && (
									<button type="button" onClick={downloadUnmatched} className="ml-auto cursor-pointer text-xs font-bold text-[#A41821] hover:underline">
										Download rows not saved
									</button>
								)}
							</div>
							<div className="max-h-72 overflow-auto rounded-xl border border-slate-200">
								<table className="w-full text-left text-xs">
									<thead className="sticky top-0 bg-slate-50 text-[10px] font-bold uppercase tracking-wider text-slate-500">
										<tr>
											<th className="px-3 py-2">Item code</th>
											<th className="px-3 py-2">Article in file</th>
											<th className="px-3 py-2">Matched product</th>
											<th className="px-3 py-2 text-right">Current</th>
											<th className="px-3 py-2 text-right">New price</th>
											<th className="px-3 py-2">Status</th>
										</tr>
									</thead>
									<tbody>
										{visibleRows.map((row) => (
											<tr key={`${row.rowNumber}-${row.itemCode}`} className="border-t border-slate-100">
												<td className="px-3 py-2 font-mono text-slate-700">{row.itemCode || "—"}</td>
												<td className="px-3 py-2 text-slate-700">{row.fileName || "—"}</td>
												<td className="px-3 py-2 text-slate-700">{row.productName || "—"}</td>
												<td className="px-3 py-2 text-right text-slate-500">{row.currentPrice != null ? row.currentPrice.toFixed(2) : "—"}</td>
												<td className="px-3 py-2 text-right font-bold text-slate-900">{row.price != null ? row.price.toFixed(2) : "—"}</td>
												<td className="px-3 py-2">
													<span className={`rounded-md px-2 py-0.5 text-[10px] font-bold ${STATUS_STYLES[row.status]}`}>{STATUS_LABELS[row.status]}</span>
													{row.message && <span className="ml-2 text-[11px] text-slate-500">{row.message}</span>}
												</td>
											</tr>
										))}
									</tbody>
								</table>
							</div>
						</div>
					)}
				</div>

				<div className="flex items-center justify-end gap-2 border-t border-slate-200 px-6 py-4">
					<button type="button" onClick={onClose} className="cursor-pointer rounded-xl border border-slate-200 px-4 py-2.5 text-xs font-bold text-slate-700">
						{saved ? "Close" : "Cancel"}
					</button>
					{!saved && (
						<button
							type="button"
							onClick={handleCheckAndSave}
							disabled={Boolean(busy)}
							className="cursor-pointer rounded-xl bg-[#A41821] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#7F1219] disabled:opacity-50"
						>
							{busy === "save" ? "Checking and saving..." : "Check and update prices"}
						</button>
					)}
				</div>
			</div>
		</div>
	);
};
